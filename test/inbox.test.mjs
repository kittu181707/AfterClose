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
