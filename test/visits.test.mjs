import test from "node:test";
import assert from "node:assert/strict";
import {
  visitSnapshot,
  changesSince,
  changeText,
  inQueue,
  readToday,
} from "../src/visits.js";
const i = {
  id: 1,
  state: "reviewed",
  stamp: "before",
  history: [{ actor: "Alex", status: "reviewed" }],
  replies: [{ id: 5, at: "2026-01-01" }],
  verdict: { source: "gateway", value: "holding" },
};
const data = { scannedAt: "2026-02-01", items: [i] };
test("first visit, unchanged, reviewed return, reply edits and a verdict flip", () => {
  assert.equal(changesSince(data, null), null);
  const before = visitSnapshot(data);
  assert.deepEqual(changesSince(data, before), []);
  const item = {
    ...i,
    state: "open",
    returned: true,
    stamp: "now",
    verdict: { source: "gateway", changedAt: "2026-02-03", value: "unclear" },
    replies: [
      { id: 5, at: "2026-01-01" },
      { id: 6, at: "2026-02-02" },
    ],
  };
  const now = { ...data, items: [item] };
  const rows = changesSince(now, before);
  assert.equal(
    changeText(rows),
    "1 new reply · 1 verdict changed · 1 back after review",
  );
  assert.match(changeText(rows, true), /changed to Unclear/);
  const seen = visitSnapshot(now, before);
  item.stamp = "edited";
  assert.deepEqual(changesSince(now, seen), []);
  item.history = [{ status: "claimed", actor: "Alex" }];
  assert.equal(changesSince(now, before)[0].returned, false);
  assert(inQueue(item, "unclaimed", ""));
  item.state = "claimed";
  assert(inQueue(item, "mine", " alex "));
  assert(!inQueue(item, "mine", ""));
  assert(!inQueue(item, "mine", "other"));
  assert(!inQueue(item, "unclaimed", ""));
});
test("Today only reads saved links and isolates expired workspaces", async () => {
  const results = {};
  await readToday(
    ["a", "b", "c"].map((token) => ({ token, ...visitSnapshot(data) })),
    async (req) => {
      assert.equal(req.action, "read");
      if (req.token === "b") throw { status: 404 };
      if (req.token === "c") throw { status: 503 };
      return data;
    },
    (r, row) => (results[r.token] = row),
  );
  assert.deepEqual(results.a.rows, []);
  assert(results.b.expired);
  assert(!results.c.expired);
  assert(results.c.error);
});
