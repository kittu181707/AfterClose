// Run against an isolated PostgreSQL server on loopback, never the production DB.
import { getDatabase } from "@netlify/database";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { crewAPI } from "../server/crew.mjs";
import { examples } from "../src/examples.js";
const url = new URL(process.env.FLIPORDER_TEST_URL);
assert.equal(url.hostname, "127.0.0.1");
const schema = "test_" + randomUUID().replaceAll("-", "");
url.searchParams.set(
  "options",
  "-c search_path=" + schema + " -c statement_timeout=8000",
);
const pool = getDatabase({ connectionString: url.href }).pool;
async function call(action, fields) {
  const response = await crewAPI(
    new Request("http://localhost/api/crew", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...fields }),
    }),
    () => pool,
  );
  return { status: response.status, ...(await response.json()) };
}
const guard = await pool.connect();
try {
  await guard.query("CREATE SCHEMA " + schema);
  assert.equal(
    (await guard.query("select current_schema() as name")).rows[0].name,
    schema,
  );
  await guard.query(
    await readFile(
      "netlify/database/migrations/202612130001_create_runs.sql",
      "utf8",
    ),
  );
  const start = await call("start", { layout: examples[0] });
  assert.equal(start.status, 201);
  await guard.query("BEGIN");
  await guard.query("SELECT id FROM flip_runs FOR UPDATE");
  const pending = Promise.all(
    [start.crew, start.token].map((token) =>
      call("confirm", { token, sign: start.run.sequence[0], revision: 0 }),
    ),
  );
  let waiting = 0;
  try {
    for (let i = 0; i < 80 && waiting < 2; i++) {
      await wait(25);
      await guard.query("SELECT pg_stat_clear_snapshot()");
      const result = await guard.query(
        "SELECT count(distinct pid)::int as n FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND wait_event_type='Lock' AND query LIKE '%flip_runs%FOR UPDATE%' AND cardinality(pg_blocking_pids(pid))>0",
      );
      waiting = result.rows[0].n;
    }
  } finally {
    await guard.query("ROLLBACK");
  }
  const replies = await pending;
  assert.equal(
    waiting,
    2,
    "Both sessions must be waiting for the same locked run",
  );
  assert.deepEqual(replies.map((x) => x.status).sort(), [200, 409]);
  const { run } = await call("read", { token: start.token });
  assert.equal(run.progress, 1);
  assert.equal(run.events.filter((e) => e.action === "confirm").length, 1);
  console.log(
    "Postgres verified two blocked sessions, one successful confirmation and one rejected duplicate.",
  );
} finally {
  await guard.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
  guard.release();
  await pool.end();
}
