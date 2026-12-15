import { configure, deliver, testDigest } from "./digest.mjs";
import { assess } from "./verdicts.mjs";
import { randomBytes } from "node:crypto";
import { Fault, hash, parseRepo, scan } from "./github.mjs";
import { analyze, groupThreads } from "./signals.mjs";
const ttl = 20 * 60 * 1000;
export async function reserve(pool, name, limit, period = 86400000) {
  if (!Number.isInteger(limit) || limit <= 0) return false;
  const { rowCount } = await pool.query(
    "INSERT INTO ac_budgets(bucket,used) VALUES ($1,1) ON CONFLICT(bucket) DO UPDATE SET used=ac_budgets.used+1 WHERE ac_budgets.used<$2 RETURNING used",
    [name + Math.floor(Date.now() / period), limit],
  );
  return !!rowCount;
}
const chargeAI = (pool) =>
  reserve(pool, "ai", Number(process.env.AFTERCLOSE_AI_BATCHES ?? 50));

async function runAI(pool, data, previous, deadline, withLabels = true) {
  const charge = () => chargeAI(pool);
  await Promise.all([
    assess(data, previous, charge, deadline),
    withLabels && analyze(data, previous, charge, undefined, deadline),
  ]);
}

// The scan clock belongs to GitHub. An AI-only pass must never postpone a refresh.
export async function assessMore(pool, repo, finish = false) {
  const {
    rows: [src],
  } = await pool.query(
    "UPDATE ac_sources SET lease=now()+interval '60 seconds' WHERE repo=$1 AND snapshot IS NOT NULL AND (lease IS NULL OR lease<now()) RETURNING snapshot, lease::text AS ticket",
    [repo],
  );
  if (!src)
    throw new Fault(
      409,
      "Another scan or assessment is running. Try again shortly.",
    );
  try {
    const prior = src.snapshot;
    // Several clients may open the same new scan. Only its first finisher spends a batch.
    if (finish && !prior.pendingAI) return;
    if (!finish && prior.pendingAI)
      throw new Fault(409, "Finish the initial assessment first.");
    if (groupThreads(prior).every((i) => i.verdict?.source === "gateway"))
      return;
    const data = { ...prior };
    delete data.pendingAI;
    await runAI(pool, data, prior, Date.now() + 24000, finish);
    const result = await pool.query(
      "UPDATE ac_sources SET snapshot=$2,lease=NULL WHERE repo=$1 AND lease=$3::timestamptz",
      [repo, JSON.stringify(data), src.ticket],
    );
    if (!result.rowCount)
      throw new Fault(409, "The scan changed. Check the latest results.");
    // A digest can become due even without a new GitHub scan.
    await pool.query(
      "UPDATE ac_digests d SET attempted=NULL FROM ac_rooms r WHERE r.repo=$1 AND d.room=r.id",
      [repo],
    );
  } finally {
    await pool.query(
      "UPDATE ac_sources SET lease=NULL WHERE repo=$1 AND lease=$2::timestamptz",
      [repo, src.ticket],
    );
  }
}
export async function sync(
  pool,
  repo,
  reader = scan,
  deadline = Date.now() + 50000,
  progressive = false,
) {
  const {
    rows: [src],
  } = await pool.query(
    "INSERT INTO ac_sources (repo,lease) VALUES ($1,now()+interval '100 seconds') ON CONFLICT(repo) DO UPDATE SET lease=excluded.lease,error=NULL WHERE (ac_sources.lease IS NULL OR ac_sources.lease<now()) AND (ac_sources.synced IS NULL OR ac_sources.synced<now()-interval '20 minutes') RETURNING *",
    [repo],
  );
  if (!src) {
    const {
      rows: [cached],
    } = await pool.query(
      "SELECT snapshot,error FROM ac_sources WHERE repo=$1",
      [repo],
    );
    if (!cached?.snapshot && cached?.error)
      throw new Fault(
        /limit|budget/i.test(cached.error) ? 429 : 503,
        cached.error,
      );
    if (!cached?.snapshot)
      throw new Fault(409, "A scan is running. Try again in a minute.");
    return;
  }
  try {
    if (
      !(await reserve(
        pool,
        "scans",
        Number(
          process.env.AFTERCLOSE_SCANS_PER_HOUR ??
            (process.env.AFTERCLOSE_GITHUB_TOKEN ? 24 : 3),
        ),
        3600000,
      ))
    )
      throw new Fault(
        429,
        "The hourly scan budget is used up. Previously scanned workspaces are still available.",
      );
    const data = await reader(
      repo,
      src.snapshot || {},
      undefined,
      deadline - 2500,
    );
    if (
      progressive &&
      !src.snapshot &&
      process.env.OPENAI_BASE_URL &&
      process.env.OPENAI_API_KEY &&
      data.threads.some((t) => t.replies.length)
    ) {
      // Only the interactive first scan can pause here. The scheduler always finishes both stages.
      await analyze(data, {}, undefined, null);
      data.pendingAI = true;
      data.gateway = data.verdictGateway = "pending";
    } else await runAI(pool, data, src.snapshot || {}, deadline);
    await pool.query(
      "UPDATE ac_sources SET snapshot=$2,synced=now(),lease=NULL,error=NULL WHERE repo=$1",
      [repo, JSON.stringify(data)],
    );
  } catch (e) {
    const problem =
      e instanceof Fault
        ? e
        : new Fault(503, "Scan interrupted. Please try again.");
    await pool.query(
      "UPDATE ac_sources SET lease=now()+interval '30 seconds',error=$2 WHERE repo=$1",
      [repo, problem.message],
    );
    if (problem.status === 404) {
      // Stop serving cached content when the source is no longer public.
      await pool.query(
        "UPDATE ac_sources SET snapshot=NULL,synced=NULL WHERE repo=$1",
        [repo],
      );
    }
    if (!src.snapshot || problem.status === 404) throw problem;
  }
}
export async function scheduled(pool, reader = scan, send) {
  const deadline = Date.now() + 24000;
  // Leave enough time for a provider receipt after scheduled refreshes.
  const scanDeadline = deadline - 4500;
  await pool.query(
    "DELETE FROM ac_budgets WHERE created<now()-interval '2 days'",
  );
  await pool.query(
    "DELETE FROM ac_rooms WHERE active<now()-interval '30 days'",
  );
  await pool.query(
    "DELETE FROM ac_sources WHERE touched<now()-interval '1 day' AND NOT EXISTS(SELECT 1 FROM ac_rooms WHERE repo=ac_sources.repo)",
  );
  const { rows: sources } = await pool.query(
    "SELECT repo FROM ac_sources s WHERE synced<now()-interval '8 hours' AND (lease IS NULL OR lease<now()) AND EXISTS(SELECT 1 FROM ac_rooms WHERE repo=s.repo AND active>now()-interval '3 days') ORDER BY touched ASC LIMIT 3",
  );
  for (const next of sources) {
    if (scanDeadline - Date.now() < 4500) break;
    await pool.query("UPDATE ac_sources SET touched=now() WHERE repo=$1", [
      next.repo,
    ]);
    try {
      await sync(pool, next.repo, reader, scanDeadline);
    } catch (e) {
      if (!(e instanceof Fault)) throw e;
    }
  }
  await deliver(pool, deadline, send);
}
async function fetchRoom(pool, id) {
  const {
    rows: [data],
  } = await pool.query(
    "SELECT s.*, CASE WHEN d.room IS NULL THEN NULL ELSE jsonb_build_object('service', CASE WHEN d.destination LIKE 'https://hooks.slack.com/%' THEN 'Slack' ELSE 'Discord' END, 'failed',d.failed,'testedAt',d.tested_at,'deliveredAt',d.delivered_at) END digest FROM ac_rooms r JOIN ac_sources s ON r.repo=s.repo LEFT JOIN ac_digests d ON d.room=r.id WHERE r.id=$1",
    [id],
  );
  if (!data)
    throw new Fault(
      404,
      "This workspace has expired or the link is incomplete.",
    );
  return data;
}
async function view(pool, id) {
  const { repo, snapshot, synced, error, digest } = await fetchRoom(pool, id);
  if (!snapshot)
    throw new Fault(404, error || "The source is no longer public.");
  const { rows } = await pool.query(
    "SELECT topic,actor,note,status,stamp,revision,changed,until_at FROM ac_decisions WHERE room=$1 ORDER BY revision DESC",
    [id],
  );
  // Keep full evidence server-side. Send the chronological outcomes for visible issues.
  const groups = groupThreads(snapshot);
  const { rows: events } = await pool.query(
    "SELECT topic,recorded_at AS at,verdict->>'value' AS value,(verdict->>'completed')::boolean AS completed,verdict->>'reason' AS reason FROM ac_verdict_history WHERE repo=$1 AND topic=ANY($2::bigint[]) ORDER BY id",
    [repo, groups.map((i) => i.id)],
  );
  const timelines = new Map(groups.map((i) => [i.id, []]));
  for (const { topic, ...v } of events)
    timelines.get(Number(topic)).push({ ...v, source: "gateway" });
  const items = groups.map((item) => {
    const history = rows.filter((x) => x.topic === item.id).slice(0, 12),
      d = history[0];
    const returned = !!d && d.stamp !== item.stamp;
    const state =
      !d ||
      returned ||
      (d.status === "snoozed" && new Date(d.until_at) <= new Date())
        ? "open"
        : d.status;
    return {
      ...item,
      verdictHistory: timelines.get(item.id),
      history,
      state,
      returned,
      revision: d?.revision || 0,
    };
  });
  const { threads, verdicts, ...info } = snapshot;
  return {
    ...info,
    items,
    error,
    digest,
    inspected: threads.length,
    nextScan: new Date(+new Date(synced) + ttl).toISOString(),
  };
}
const safe = (v, n) =>
  typeof v === "string"
    ? v
        .trim()
        .replace(/[\u0000-\u001f]/g, " ")
        .slice(0, n)
    : "";
async function operate(pool, body, reader) {
  const { action, token } = body;
  if (action === "create") {
    const repo = parseRepo(body.repo);
    await sync(pool, repo, reader, undefined, body.progressive === true);
    const key = randomBytes(24).toString("base64url"),
      id = hash(key);
    await pool.query("INSERT INTO ac_rooms(id,repo) VALUES($1,$2)", [id, repo]);
    return { token: key, ...(await view(pool, id)) };
  }
  if (typeof token !== "string" || !/^[a-zA-Z0-9_-]{32}$/.test(token))
    throw new Fault(400, "Invalid workspace link.");
  const id = hash(token);
  const room = await fetchRoom(pool, id);
  await pool.query(
    "UPDATE ac_rooms SET active=now() WHERE id=$1 AND active<now()-interval '1 hour'",
    [id],
  );
  if (action === "refresh") await sync(pool, room.repo, reader);
  else if (action === "finish") await assessMore(pool, room.repo, true);
  else if (action === "assess") await assessMore(pool, room.repo);
  else if (action === "testDigest") await testDigest(pool, id);
  else if (action === "digest")
    await configure(pool, id, body.destination, room.snapshot);
  else if (action === "decide") {
    const actor = safe(body.actor, 40),
      note = safe(body.note, 500);
    if (
      !["open", "claimed", "reviewed", "snoozed"].includes(body.status) ||
      !actor ||
      !Number.isInteger(body.revision) ||
      body.revision < 0
    )
      throw new Fault(400, "Check the action and your display name.");
    // Compare both the evidence version and review revision inside one transaction.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const {
        rows: [current],
      } = await client.query(
        "SELECT snapshot FROM ac_sources WHERE repo=$1 FOR UPDATE",
        [room.repo],
      );
      if (!current.snapshot)
        throw new Fault(404, "The source is no longer public.");
      const item = groupThreads(current.snapshot).find(
        (x) => x.id === body.topic,
      );
      const {
        rows: [last],
      } = await client.query(
        "SELECT max(revision) AS rev FROM ac_decisions WHERE room=$1 AND topic=$2",
        [id, body.topic],
      );
      if (
        !item ||
        item.stamp !== body.stamp ||
        (last.rev || 0) !== body.revision
      )
        throw new Fault(
          409,
          "This investigation changed. Review the latest activity first.",
        );
      await client.query(
        "INSERT INTO ac_decisions(room,topic,stamp,status,revision,actor,note,until_at) VALUES ($1,$2,$3,$4,$5,$6,$7,CASE WHEN $4='snoozed' THEN now()+interval '24 hours' END)",
        [id, item.id, item.stamp, body.status, body.revision + 1, actor, note],
      );
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } else if (action !== "read") throw new Fault(400, "Unknown action.");
  return view(pool, id);
}
const reply = (status, data) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
export async function inbox(req, getPool, reader = scan) {
  if (req.method !== "POST") return reply(405, { message: "POST required." });
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415, { message: "Expected JSON." });
  const s = await req.text();
  if (s.length > 4096) return reply(413, { message: "Request too large." });
  let body;
  try {
    body = JSON.parse(s);
    if (!body?.action) throw Error();
  } catch {
    return reply(400, { message: "Invalid request." });
  }
  try {
    return reply(200, await operate(getPool(), body, reader));
  } catch (e) {
    if (e instanceof Fault) return reply(e.status, { message: e.message });
    console.error("Inbox unavailable", e.name, e.code);
    return reply(503, {
      message: "Couldn’t reach the workspace database. Please try again.",
    });
  }
}
