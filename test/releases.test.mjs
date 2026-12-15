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
  assert.equal(r.body.length, 720);
  assert.equal(r.releases[0].version, "2.10.0");
  const second = await scan("app/www#3", s, reader);
  assert.deepEqual(second.threads[0].replies[0].releases, []);
  assert.equal(n, 2);
});
