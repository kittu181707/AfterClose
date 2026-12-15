import { Fault } from "./github.mjs";

const slack =
  /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/;
const discord =
  /^https:\/\/discord\.com\/api\/webhooks\/[0-9]+\/[A-Za-z0-9_.-]+$/;
export function provider(url) {
  if (
    typeof url !== "string" ||
    url.length > 512 ||
    /[\s\\]/.test(url) ||
    /\/\.{1,2}$/.test(url)
  )
    return;
  if (slack.test(url)) return "Slack";
  if (discord.test(url)) return "Discord";
}
// Three rolling, atomic slots. Replacing a destination doesn't reset the limit.
export async function testDigest(pool, id) {
  const {
    rows: [saved],
  } = await pool.query("SELECT destination FROM ac_digests WHERE room=$1", [
    id,
  ]);
  if (!provider(saved?.destination))
    throw new Fault(400, "Save a valid webhook before sending a test.");
  for (let slot = 0; slot < 3; slot++) {
    const { rowCount } = await pool.query(
      "INSERT INTO ac_budgets(bucket,used) VALUES($1,1) ON CONFLICT(bucket) DO UPDATE SET created=now() WHERE ac_budgets.created <= now()-interval '1 hour' RETURNING used",
      ["webhook:" + id + ":" + slot],
    );
    if (!rowCount) continue;
    if (
      !(await sendDigest(
        saved.destination,
        "AfterClose test message. Your morning digest is connected.",
        5000,
      ))
    )
      throw new Fault(
        502,
        "Test delivery failed. Check the saved webhook and try again.",
      );
    const receipt = await pool.query(
      "UPDATE ac_digests SET tested_at=now() WHERE room=$1 AND destination=$2",
      [id, saved.destination],
    );
    if (!receipt.rowCount)
      throw new Fault(
        409,
        "The saved webhook changed during the test. Check the current connection.",
      );
    return;
  }
  throw new Fault(
    429,
    "Three test messages per workspace per hour. Try again later.",
  );
}
function current(snapshot) {
  return Object.fromEntries(
    Object.entries(snapshot?.verdicts || {})
      .filter(([, v]) => v.source === "gateway")
      .map(([id, v]) => [id, { value: v.value, completed: v.completed }]),
  );
}

export async function configure(pool, id, url, snapshot) {
  if (url === null) {
    await pool.query("DELETE FROM ac_digests WHERE room=$1", [id]);
    return;
  }
  if (!provider(url))
    throw new Fault(400, "Use a Slack or Discord incoming webhook URL.");
  await pool.query(
    "INSERT INTO ac_digests(room,destination,baseline) VALUES($1,$2,$3) ON CONFLICT(room) DO UPDATE SET destination=excluded.destination,baseline=excluded.baseline,failed=false,lease=NULL,attempted=NULL,tested_at=NULL,delivered_at=NULL",
    [id, url, JSON.stringify(current(snapshot))],
  );
}
const label = (v) =>
  v.value === "still_broken"
    ? v.completed
      ? "Still broken"
      : "Still being reported"
    : v.value === "holding"
      ? "Holding"
      : "Unclear";
export function changes(snapshot, baseline) {
  const now = current(snapshot);
  return Object.entries(now).flatMap(([id, v]) => {
    const was = baseline[id];
    if (!was || was.value === v.value) return [];
    return [
      "#" +
        id +
        " · " +
        label(was) +
        " → " +
        label(v) +
        "\nhttps://github.com/" +
        snapshot.repo +
        "/issues/" +
        id,
    ];
  });
}
export async function sendDigest(url, text, timeout) {
  const service = provider(url);
  if (!service) return false;
  const payload =
    service === "Discord"
      ? { content: text, allowed_mentions: { parse: [] }, flags: 4 }
      : {
          blocks: [{ type: "section", text: { type: "plain_text", text } }],
          unfurl_links: false,
          unfurl_media: false,
        };
  try {
    // Discord can return 204 even when it didn't store the message.
    const endpoint = service === "Discord" ? url + "?wait=true" : url;
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) return false;
    if (service === "Slack") return (await response.text()).trim() === "ok";
    const receipt = await response.json();
    return typeof receipt?.id === "string" && /^\d+$/.test(receipt.id);
  } catch {
    return false;
  }
}

// Compare with the last delivered snapshot so intervening manual scans count too.
// Claim one workspace at a time. Never log a webhook URL, even on transport errors.
export async function deliver(pool, deadline, send = sendDigest) {
  for (let i = 0; i < 30 && deadline - Date.now() > 900; i++) {
    const {
      rows: [row],
    } = await pool.query(
      "UPDATE ac_digests d SET lease=now()+interval '2 minutes',attempted=now() FROM (SELECT x.room,s.snapshot FROM ac_digests x JOIN ac_rooms r ON x.room=r.id JOIN ac_sources s ON r.repo=s.repo WHERE (x.lease IS NULL OR x.lease<now()) AND (x.attempted IS NULL OR x.attempted<s.synced OR x.failed) AND s.snapshot IS NOT NULL AND r.active>now()-interval '3 days' ORDER BY x.attempted ASC NULLS FIRST LIMIT 1 FOR UPDATE OF x SKIP LOCKED) q WHERE d.room=q.room RETURNING d.room,d.destination,d.baseline,q.snapshot",
    );
    if (!row) break;
    const { snapshot, baseline, destination, room } = row;
    const lines = changes(snapshot, baseline);
    let ok = true,
      text = "AfterClose · " + snapshot.repo;
    for (const line of lines) {
      if (text.length + line.length > 1900) {
        if (
          deadline - Date.now() < 750 ||
          !(await send(
            destination,
            text,
            Math.min(3000, deadline - Date.now()),
          ))
        ) {
          ok = false;
          break;
        }
        text = "AfterClose · " + snapshot.repo;
      }
      text += "\n\n" + line;
    }
    if (ok && lines.length)
      ok =
        deadline - Date.now() > 750 &&
        (await send(destination, text, Math.min(3000, deadline - Date.now())));
    await pool.query(
      "UPDATE ac_digests SET baseline=CASE WHEN $3 THEN $4 ELSE baseline END,failed=NOT $3,delivered_at=CASE WHEN $3 AND $5 THEN now() ELSE delivered_at END,lease=CASE WHEN $3 THEN NULL ELSE now()+interval '1 hour' END WHERE room=$1 AND destination=$2 AND lease IS NOT NULL",
      [
        room,
        destination,
        ok,
        JSON.stringify({ ...baseline, ...current(snapshot) }),
        lines.length > 0,
      ],
    );
  }
}
