import { getDatabase } from "@netlify/database";

let cached;
export function getPool() {
  if (cached && cached.connectionString === cached.db.connectionString)
    return cached.pool;
  const db = getDatabase();
  const { pool } = db;
  pool.on("error", (err) => {
    // pg removes disconnected idle clients and reconnects on demand.
    console.warn("Database idle client disconnected", err.code || err.name);
  });
  const previous = cached;
  cached = { db, pool, connectionString: db.connectionString };
  if (previous) void previous.pool.end().catch(() => {});
  return pool;
}

export async function closePool() {
  const current = cached;
  cached = undefined;
  await current?.pool.end();
}
