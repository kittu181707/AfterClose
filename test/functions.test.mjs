import test from "node:test";
import assert from "node:assert/strict";
import { NetlifyDB } from "@netlify/database-dev";
import inbox, { config as api } from "../netlify/functions/inbox.mjs";
import refresh, { config as timer } from "../netlify/functions/refresh.mjs";
import { closePool, getPool } from "../server/database.mjs";
test("production entrypoints use the configured database and release scheduled connections", async () => {
  const db = new NetlifyDB();
  const old = { ...process.env };
  try {
    process.env.NETLIFY_DB_URL = await db.start();
    process.env.NETLIFY_DB_DRIVER = "server";
    await db.applyMigrations("netlify/database/migrations");
    assert.equal(api.path, "/api/inbox");
    assert.equal(timer.schedule, "17 * * * *");
    const pool = getPool();
    const request = () =>
      new Request("https://example.invalid/api/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "read", token: "z".repeat(32) }),
      });
    assert.equal((await inbox(request())).status, 404);
    assert.equal(getPool(), pool);
    await refresh();
    assert.notEqual(getPool(), pool);
    assert.equal((await inbox(request())).status, 404);
  } finally {
    await closePool();
    await db.stop();
    process.env = old;
  }
});
