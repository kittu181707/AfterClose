import test from "node:test";
import assert from "node:assert/strict";
import { scan, thread } from "../server/github.mjs";
import {
  mentionedVersions,
  stableReleases,
  versionEvidence,
} from "../server/releases.mjs";
const release = (tag_name, day) => ({
  tag_name,
  published_at: "2026-02-" + day,
});
test("version matching needs a named, stable tag released between closure and comment", () => {
  const versions = mentionedVersions(
    "v2.10.0 2.9.1, 2.8.0 2.11.0 2.12.0 2.13.0 2.14.0 9.8.7-rc1 127.0.0.1 2.9.1.",
  );
  assert.deepEqual(versions, [
    "2.10.0",
    "2.9.1",
    "2.8.0",
    "2.11.0",
    "2.12.0",
    "2.13.0",
    "2.14.0",
  ]);
  const releases = stableReleases([
    release("v2.10.0", 14),
    release("v2.9.1", 12),
    release("v2.8.0", 13),
    release("v2.11.0", 20),
    { ...release("v2.12.0", 14), prerelease: true },
    { ...release("v2.13.0", 14), draft: true },
    release("v2.14.0", 10),
  ]);
  const reply = { at: "2026-02-15", versions };
  assert.deepEqual(
    versionEvidence(releases, "2026-02-11", reply).map((x) => x.tag),
    ["v2.9.1", "v2.10.0"],
  );
  assert.deepEqual(versionEvidence([], "2026-02-11", reply), []);
  assert.equal(
    stableReleases([release("rust-v0.177.4", 14)])[0].version,
    "0.177.4",
  );
});
test("a late version survives truncation and an optional release failure clears its badge", async () => {
  let n = 0;
  const reader = async (path) => {
    if (path === "/repos/app/www")
      return { private: false, full_name: "app/www" };
    if (path.includes("releases")) {
      assert.match(path, /releases\?per_page=30$/);
      if (++n === 2) throw Error();
      return [release("v2.10.0", 12)];
    }
    if (path.includes("comments?"))
      return [
        {
          id: 1,
          user: { type: "User", login: "a" },
          created_at: "2026-02-16",
          body: "Still broken " + "a".repeat(800) + " on v2.10.0",
        },
      ];
    return {
      number: 3,
      title: "Panel",
      closed_at: "2026-02-11",
      updated_at: "2026-02-16",
      comments: 1,
      repository_url: "https://api.github.com/repos/app/www",
    };
  };
  const s = await scan("app/www#3", {}, reader);
  const r = s.threads[0].replies[0];
  assert.equal(s.threads[0].firstRelease.version, "2.10.0");
  assert(s.threads[0].firstRelease.covered);
  assert.equal(r.body.length, 720);
  assert.equal(r.releases[0].version, "2.10.0");
  const second = await scan("app/www#3", s, reader);
  assert.equal(second.threads[0].firstRelease, null);
  assert.deepEqual(second.threads[0].replies[0].releases, []);
  assert.equal(n, 2);
});
test("an older release page can establish the first release and missing pages keep sample links", async () => {
  let fail = false;
  const get = async (path) => {
    if (path === "/repos/a/r") return { private: false, full_name: "a/r" };
    if (path.endsWith("page=2")) {
      if (fail) throw Error();
      return [release("v1.0.1", 12), release("v1.0.0", 10)];
    }
    if (path.includes("releases?"))
      return Array.from({ length: 30 }, (_, i) => release("v2.0." + i, 13));
    if (path.includes("comments?"))
      return [
        {
          id: 2,
          user: { type: "User", login: "a" },
          created_at: "2026-02-14",
          body: "Still happens in v2.0.0",
        },
      ];
    return {
      number: 2,
      closed_at: "2026-02-11",
      updated_at: "2026-02-14",
      comments: 1,
      repository_url: "https://api.github.com/repos/a/r",
    };
  };
  const first = (await scan("a/r#2", {}, get)).threads[0];
  assert.equal(first.firstRelease.version, "1.0.1");
  assert(first.firstRelease.covered);
  fail = true;
  const next = (await scan("a/r#2", {}, get)).threads[0];
  assert(!next.firstRelease.covered);
  assert.equal(next.replies[0].releases[0].version, "2.0.0");
});
