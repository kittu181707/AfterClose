import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { getDatabase } from "@netlify/database";
import { NetlifyDB } from "@netlify/database-dev";
import { inbox } from "../server/inbox.mjs";
// Tests always use the local rules, even on a Gateway-enabled build machine.
delete process.env.OPENAI_API_KEY;
process.env.AFTERCLOSE_SCANS_PER_HOUR = "8";
const db = new NetlifyDB();
let pool;
before(async () => {
  const connectionString = await db.start();
  await db.applyMigrations("netlify/database/migrations");
  pool = getDatabase({ connectionString }).pool;
  pool.options.max = 1;
});
after(async () => {
  await pool?.end();
  await db.stop();
});
import { reserve, scheduled } from "../server/inbox.mjs";
let calls = 0;
const read = async (repo) => ({
  repo,
  scannedAt: new Date().toISOString(),
  checked: 1,
  threads: [
    {
      id: 4,
      title: "Text rendering",
      replies: [
        { body: "Still broken here", at: "2026-12-13", key: "reply" + ++calls },
      ],
    },
  ],
});
async function call(action, fields = {}) {
  const res = await inbox(
    new Request("http://localhost/api/inbox", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...fields }),
    }),
    () => pool,
    read,
  );
  return { code: res.status, ...(await res.json()) };
}
test("rooms share a scan but keep claims and notes separate", async () => {
  const a = await call("create", { repo: "land/fall" });
  assert.equal(a.code, 200, JSON.stringify(a));
  const b = await call("create", { repo: "land/fall" });
  assert.notEqual(a.token, b.token);
  const token = a.token;
  const request = {
    token,
    actor: "Lee",
    topic: 4,
    stamp: a.items[0].stamp,
    status: "claimed",
    revision: 0,
    note: "Checking",
  };
  const res = await Promise.all([
    call("decide", request),
    call("decide", request),
  ]);
  assert.deepEqual(res.map((r) => r.code).sort(), [200, 409]);
  assert.equal(
    (await call("read", { token })).items[0].history[0].note,
    "Checking",
  );
  assert.equal((await call("read", { token: b.token })).items[0].state, "open");
  assert.equal((await call("refresh", { token })).items[0].state, "claimed");
  assert.equal(calls, 1);
  const snooze = await call("decide", {
    ...request,
    revision: 1,
    status: "snoozed",
  });
  assert.equal(snooze.items[0].state, "snoozed");
  await pool.query("UPDATE ac_sources SET synced=now()-interval '3 hours'");
  const next = await call("refresh", { token });
  assert.equal(next.items[0].state, "open");
  assert.equal(next.items[0].returned, true);
  assert.equal((await call("decide", { ...request, revision: 2 })).code, 409);
  await scheduled(pool);
});
test("rejects invalid links and caps usage", async () => {
  assert.equal((await call("read", { token: "a".repeat(32) })).code, 404);
  assert.equal((await call("create", { repo: "abc/.." })).code, 400);
  assert.equal(await reserve(pool, "example", 1), true);
  assert.equal(await reserve(pool, "example", 1), false);
});
test("scheduled refresh checks active rooms with a short deadline and retires inactive rooms", async () => {
  const old = calls;
  await pool.query("UPDATE ac_sources SET synced=now()-interval '9 hours'");
  let budget;
  await scheduled(pool, async (repo, prev, _, deadline) => {
    budget = deadline - Date.now();
    return read(repo);
  });
  assert.ok(budget > 0 && budget <= 21500);
  assert.equal(calls, old + 1);
  await pool.query("UPDATE ac_rooms SET active=now()-interval '31 days'");
  await scheduled(pool, read);
  assert.equal((await pool.query("SELECT * FROM ac_rooms")).rowCount, 0);
});

import { Fault } from "../server/github.mjs";
test("a failed first scan keeps the real error during cooldown", async () => {
  const req = () =>
    new Request("http://localhost/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "create", repo: "new/example" }),
    });
  let n = 0;
  for (let i = 0; i < 2; i++) {
    const res = await inbox(
      req(),
      () => pool,
      async () => {
        n++;
        throw new Fault(429, "GitHub request limit reached.");
      },
    );
    assert.equal(res.status, 429);
    assert.equal((await res.json()).message, "GitHub request limit reached.");
  }
  assert.equal(n, 1);
});

test("save and remove a write-only webhook, post a changed verdict once, tolerate failed delivery", async () => {
  process.env.AFTERCLOSE_SCANS_PER_HOUR = "50";
  const { token } = await call("create", { repo: "dev/app" });
  const destination = "https://discord.com/api/webhooks/123/secretToken";
  const update = async (value) => {
    await pool.query(
      "UPDATE ac_sources SET synced=clock_timestamp(),snapshot=jsonb_set(snapshot,'{verdicts}',$1::jsonb) WHERE repo='dev/app'",
      [JSON.stringify({ 4: { source: "gateway", completed: true, value } })],
    );
  };
  await update("holding");
  assert.equal(
    (await call("digest", { token, destination: "https://example.org/" })).code,
    400,
  );
  const reply = await call("digest", { token, destination });
  assert.equal(reply.digest.service, "Discord");
  assert.ok(!JSON.stringify(reply).includes("secretToken"));
  assert.ok(
    !JSON.stringify(await call("read", { token })).includes("secretToken"),
  );
  await scheduled(pool, read, assert.fail);
  await update("still_broken");
  let sent = 0;
  const send = async (url, msg) => {
    assert.equal(url, destination);
    assert.match(msg, /Holding → Still broken/);
    sent++;
    return sent > 1;
  };
  await scheduled(pool, read, send);
  assert.equal((await call("read", { token })).digest.failed, true);
  await pool.query("UPDATE ac_digests SET lease=NULL");
  await scheduled(pool, read, send);
  await scheduled(pool, read, assert.fail);
  assert.equal(sent, 2);
  assert.equal(
    (await call("digest", { token, destination: null })).digest,
    null,
  );
  await update("holding");
  await scheduled(pool, read, assert.fail);
});
test("scheduled refresh visits at most three sources under one deadline", async () => {
  for (const n of [1, 2, 3, 4]) await call("create", { repo: "dev/r" + n });
  await pool.query(
    "UPDATE ac_sources SET synced=now()-interval '9 hours' WHERE repo LIKE 'dev/r%'",
  );
  const deadlines = [];
  await scheduled(pool, async (repo, prev, x, deadline) => {
    deadlines.push(deadline);
    return read(repo);
  });
  assert.equal(deadlines.length, 3);
  assert.equal(new Set(deadlines).size, 1);
});

test("both model calls are budgeted and validated snapshot reuse costs no new batches", async (t) => {
  const old = { ...process.env };
  t.after(() => {
    process.env = old;
  });
  process.env.OPENAI_BASE_URL = "https://gateway.invalid";
  process.env.OPENAI_API_KEY = "example";
  process.env.AFTERCLOSE_AI_BATCHES = "2";
  let n = 0;
  t.mock.method(globalThis, "fetch", async (url, req) => {
    n++;
    const payload = JSON.parse(req.body),
      [item] = JSON.parse(payload.messages[1].content);
    assert.match(payload.messages[0].content, /untrusted/);
    const key = item.replies?.[0].key ?? item.key;
    assert.equal(key, "r1");
    assert.equal(payload.response_format.type, "json_schema");
    const { strict, schema } = payload.response_format.json_schema;
    assert.equal(strict, true);
    const fields = schema.properties.items.items.properties;
    const evidence = item.replies ? schema.$defs.evidence.properties : fields;
    assert.deepEqual(evidence.key.enum, ["r1"]);
    assert.deepEqual(evidence.quote.enum, ["r1.q1"]);
    if (item.replies) assert.deepEqual(fields.id.enum, [1]);
    const quote = "r1.q1";
    const result = item.replies
      ? {
          id: item.id,
          verdict: "still_broken",
          reason: "The issue persists.",
          citations: [{ key, quote }],
        }
      : { key, quote, kind: "report" };
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ items: [result] }) } }],
    });
  });
  const scan = async () => ({
    repo: "dev/cache",
    threads: [
      {
        id: 1,
        title: "Panel",
        closed: "2026-11-01",
        reason: "completed",
        replies: [{ key: "stable", body: "Still broken", at: "2026-12-01" }],
      },
    ],
  });
  const make = async () => {
    const res = await inbox(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "create", repo: "dev/cache" }),
      }),
      () => pool,
      scan,
    );
    return res.json();
  };
  const a = await make();
  assert.equal(a.verdictGateway, "ready");
  assert.equal(a.gateway, "ready");
  assert.equal(n, 2);
  assert.equal(a.items[0].verdict.citations[0].key, "stable");
  assert.equal(
    (
      await pool.query(
        "SELECT sum(used)::int AS n FROM ac_budgets WHERE bucket LIKE 'ai%'",
      )
    ).rows[0].n,
    2,
  );
  await pool.query(
    "UPDATE ac_sources SET synced=now()-interval '2 hours' WHERE repo='dev/cache'",
  );
  const b = await make();
  assert.equal(b.verdictGateway, "cached");
  assert.equal(b.gateway, "cached");
  assert.equal(n, 2);
});
test("webhook tests use only the stored URL and fixed text and enforce three attempts per rolling hour even in parallel", async (t) => {
  const { token } = await call("create", { repo: "dev/testhook" });
  const destination = "https://discord.com/api/webhooks/88/secretValue";
  const send = () =>
    call("testDigest", {
      token,
      destination: "https://other.invalid",
      text: "@everyone",
    });
  assert.equal((await send()).code, 400);
  await call("digest", { token, destination });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    requests.push([url, opts.redirect, JSON.parse(opts.body)]);
    return new Response(null, { status: requests.length === 1 ? 403 : 204 });
  });
  const results = await Promise.all([send(), send(), send(), send()]);
  assert.deepEqual(results.map((r) => r.code).sort(), [200, 200, 429, 502]);
  assert.equal(requests.length, 3);
  for (const [url, redirect, body] of requests) {
    assert.equal(url, destination);
    assert.equal(redirect, "error");
    assert.deepEqual(body.allowed_mentions.parse, []);
    assert.equal(
      body.content,
      "AfterClose test message. Your morning digest is connected.",
    );
  }
  assert.doesNotMatch(JSON.stringify(results), /secretValue/);
  await call("digest", { token, destination });
  assert.equal((await send()).code, 429);
  await pool.query(
    "UPDATE ac_budgets SET created=now()-interval '61 minutes' WHERE bucket LIKE 'webhook:%'",
  );
  assert.equal((await send()).code, 200);
});
test("database archives full verified verdicts once and keeps history through a missing result", async () => {
  const repo = "dev/history";
  const { token } = await call("create", { repo });
  const save = (v) =>
    pool.query(
      "UPDATE ac_sources SET snapshot=jsonb_set(snapshot,'{verdicts}', $2::jsonb) WHERE repo=$1",
      [repo, JSON.stringify({ 4: v })],
    );
  const first = {
    source: "gateway",
    completed: true,
    value: "still_broken",
    citations: [{ key: "a", quote: "Still broken" }],
    reason: "Persistent",
  };
  await save(first);
  await save(first);
  await save({ value: "unclear" });
  await save({ ...first, value: "holding", reason: "Retested" });
  const view = await call("read", { token });
  assert.deepEqual(
    view.items[0].verdictHistory.map((v) => v.value),
    ["still_broken", "holding"],
  );
  const { rows } = await pool.query(
    "SELECT verdict FROM ac_verdict_history WHERE repo=$1 ORDER BY id",
    [repo],
  );
  assert.deepEqual(rows[0].verdict, first);
  assert.equal(rows.length, 2);
});
