import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

// Dev and preview only. All queries stay on the machine running Vite.
// Production routes requests directly to the Netlify Function.
function attach(server) {
  let session;
  async function open() {
    const [{ NetlifyDB }, { getDatabase }, { inbox }] = await Promise.all([
      import("@netlify/database-dev"),
      import("@netlify/database"),
      import("./server/inbox.mjs"),
    ]);
    const db = new NetlifyDB({ directory: resolve(".afterclose") });
    const connectionString = await db.start();
    await db.applyMigrations(resolve("netlify/database/migrations"));
    const pool = getDatabase({ connectionString }).pool;
    // The local emulator is a single Postgres connection.
    pool.options.max = 1;
    server.httpServer?.once("close", async () => {
      await pool.end();
      await db.stop();
    });
    return (req) => inbox(req, () => pool);
  }
  server.middlewares.use("/api/inbox", async (req, res) => {
    try {
      session ??= open();
      const handler = await session;
      const response = await handler(
        new Request("http://localhost/api/inbox", {
          method: req.method,
          headers: req.headers,
          body: req.method === "POST" ? req : undefined,
          duplex: "half",
        }),
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch (e) {
      session = undefined;
      console.error(e);
      res.writeHead(503);
      res.end("Local database unavailable.");
    }
  });
}
export default defineConfig({
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.afterclose/**",
        "**/.netlify/**",
      ],
    },
  },
  plugins: [
    react(),
    {
      name: "local-inbox",
      apply: "serve",
      configureServer: attach,
      configurePreviewServer: attach,
    },
  ],
  build: { target: "es2022" },
});
