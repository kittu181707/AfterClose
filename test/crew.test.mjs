import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { getDatabase } from "@netlify/database";
import { NetlifyDB } from "@netlify/database-dev";
import { crewAPI } from "../server/crew.mjs";
import { readFileSync } from "node:fs";
const venue = JSON.parse(readFileSync(new URL("./demo.json", import.meta.url)));
const layout = {
  ...venue,
  title: "Badge pickup",
  signs: venue.signs.map((s) => ({ ...s, location: "Station " + s.name })),
};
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
const call = async (action, params = {}) => {
  const response = await crewAPI(
    new Request("http://localhost/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...params }),
    }),
    () => pool,
  );
  return { status: response.status, ...(await response.json()) };
};
test("a crew cannot issue a broken sequence, skip a step or confirm twice", async () => {
  assert.equal(
    (await call("start", { layout, sequence: ["A", "B", "C"] })).status,
    400,
  );
  const start = await call("start", { layout });
  assert.equal(start.status, 201, JSON.stringify(start));
  const token = start.crew;
  assert.equal(
    (await call("confirm", { token, revision: 0, sign: "A" })).status,
    409,
  );
  const responses = await Promise.all(
    [1, 2].map(() => call("confirm", { token, revision: 0, sign: "C" })),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  const { run } = await call("read", { token: start.token });
  assert.equal(run.progress, 1);
  assert.equal(run.events.length, 2);
  assert.equal(run.events[0].actor, "crew");
  assert.equal(run.events[0].sign, "C");
  assert.equal(
    (await call("pause", { token, revision: 1 })).run.state,
    "paused",
  );
  assert.equal(
    (await call("confirm", { token, revision: 2, sign: "B" })).status,
    409,
  );
  assert.equal((await call("resume", { token, revision: 2 })).status, 403);
  assert.equal(
    (await call("resume", { token: start.token, revision: 2 })).run.state,
    "active",
  );
  assert.equal(
    (await call("confirm", { token, revision: 3, sign: "B" })).status,
    200,
  );
  assert.equal(
    (await call("confirm", { token, revision: 4, sign: "A" })).run.state,
    "complete",
  );
  assert.equal(
    (await call("confirm", { token, revision: 5, sign: "A" })).status,
    409,
  );
});
test("private sessions and expiry", async () => {
  const a = await call("start", { layout }),
    b = await call("start", { layout });
  assert.notEqual(a.token, b.token);
  assert.equal((await call("read", { token: "o".repeat(32) })).status, 404);
  assert.equal((await call("read", { token: a.crew })).run.role, "crew");
  assert.equal((await call("read", { token: b.token })).run.progress, 0);
  await pool.query("UPDATE flip_runs SET expires_at=now()-interval '1 minute'");
  assert.equal((await call("read", { token: b.token })).status, 404);
});
test("a new layout gets a computed order, unchanged signs are skipped and input is normalized", async () => {
  const next = structuredClone(layout);
  next.title = "  Lunch ticket exchange  ";
  next.signs[1].to = next.openDesks[1];
  next.signs.push({ name: "K", location: "Cafeteria", from: "A", to: "A" });
  const opened = await call("start", {
    layout: next,
    sequence: ["B", "A", "C"],
  });
  assert.equal(opened.status, 201);
  assert.equal(opened.run.layout.title, "Lunch ticket exchange");
  assert.deepEqual(opened.run.sequence, ["B", "A", "C"]);
  assert.equal(
    (await call("confirm", { token: opened.crew, revision: 0, sign: "B" })).run
      .progress,
    1,
  );
  next.signs[1].to = "A";
  assert.match(
    (await call("start", { layout: next })).message,
    /goes in circles/,
  );
  next.signs[0].name = "b";
  assert.equal((await call("start", { layout: next })).status, 400);
});
test("invalid requests never acquire a database connection", async () => {
  for (const [method, type, body, status] of [
    ["GET", "application/json", undefined, 405],
    ["POST", "text/plain", "{}", 415],
    ["POST", "application/json", "{", 400],
    ["POST", "application/json", "x".repeat(16385), 413],
    ["POST", "application/json", '{"action":"read","token":"bad"}', 400],
  ]) {
    const response = await crewAPI(
      new Request("http://localhost/api/crew", {
        method,
        headers: { "Content-Type": type },
        body,
      }),
      () => assert.fail("Unexpected database access"),
    );
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});
