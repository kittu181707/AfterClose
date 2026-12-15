import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { scan } from "../server/github.mjs";

test("landing page starts empty and only scans a user-supplied source", async () => {
  const src = await readFile(
    new URL("../src/main.jsx", import.meta.url),
    "utf8",
  );
  assert.match(src, /\[input, type\] = useState\(""\)/);
  assert.match(src, /load\(input\)/);
  assert.doesNotMatch(
    src,
    /Try an example|openai\/codex|34871|load\(EXAMPLE\)/i,
  );
});
test("a successful GitHub scan exposes only its access mode and rejects expired credentials", async (t) => {
  const old = process.env.AFTERCLOSE_GITHUB_TOKEN;
  t.after(() => {
    if (old === undefined) delete process.env.AFTERCLOSE_GITHUB_TOKEN;
    else process.env.AFTERCLOSE_GITHUB_TOKEN = old;
  });
  let reject = false;
  const headers = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    headers.push([
      url,
      opts.method || "GET",
      opts.headers.Authorization,
      opts.redirect,
    ]);
    if (reject) return new Response("private error details", { status: 401 });
    if (url.includes("/releases?")) return Response.json([]);
    if (url.includes("/search/")) return Response.json({ items: [] });
    return Response.json({ private: false, full_name: "example/project" });
  });
  delete process.env.AFTERCLOSE_GITHUB_TOKEN;
  assert.equal((await scan("example/project")).githubAccess, "Anonymous");
  assert.ok(headers.every(([, , auth]) => auth === undefined));
  headers.length = 0;
  process.env.AFTERCLOSE_GITHUB_TOKEN = "fixture-only";
  const data = await scan("example/project");
  assert.equal(data.githubAccess, "Authenticated");
  assert.ok(
    headers.length >= 2 &&
      headers.every(
        ([url, method, auth, redirect]) =>
          url.startsWith("https://api.github.com/") &&
          method === "GET" &&
          auth === "Bearer fixture-only" &&
          redirect === "error",
      ),
  );
  assert.doesNotMatch(JSON.stringify(data), /fixture-only|Bearer/);
  reject = true;
  await assert.rejects(
    scan("example/project"),
    (e) =>
      e.status === 503 &&
      e.message.includes("rejected") &&
      !/fixture-only|private error/.test(e.message),
  );
});
