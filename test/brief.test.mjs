import test from "node:test";
import assert from "node:assert/strict";
import { briefItems } from "../src/brief.js";
test("morning brief uses only in-window evidence on open items and prioritizes resurfaced issues", () => {
  const closed = {
    state: "reviewed",
    replies: [{ at: "2026-10-23", kind: "report" }],
  };
  const open = {
    state: "open",
    replies: [
      { at: "2026-10-22", kind: "confirmed" },
      { at: "2026-10-21", kind: "report" },
    ],
  };
  const fresh = {
    state: "open",
    returned: true,
    replies: [{ at: "2026-10-23", kind: "evidence" }],
  };
  const rows = briefItems(
    { items: [open, closed, fresh] },
    Date.parse("2026-10-21"),
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].item, fresh);
  assert.equal(rows[1].lead.kind, "confirmed");
  assert.equal(rows[1].count, 1);
});

import { firstPeriod, sampleCounts, forgetExpired } from "../src/brief.js";
test("start on the first populated brief period", () => {
  const now = Date.parse("2026-12-15"),
    data = { items: [{ state: "open", replies: [{ at: "2026-12-12" }] }] };
  assert.equal(firstPeriod(data, null, now), "week");
  assert.equal(firstPeriod(data, "2026-12-10", now), "previous");
  assert.equal(firstPeriod(data, null, now + 7 * 86400000), "all");
  assert.equal(firstPeriod(data, null, Date.parse("2026-12-12T07:00Z")), "day");
  assert.equal(firstPeriod({ items: [] }, null, now), "all");
});
test("only forget the expired link and count authors in the same sample as replies", () => {
  assert.deepEqual(
    forgetExpired([{ token: "keep" }, { token: "old" }], "old"),
    [{ token: "keep" }],
  );
  assert.deepEqual(
    sampleCounts({
      replies: [{ author: "X" }, { author: "X" }],
      threads: [{ replyCount: 33 }],
    }),
    { count: 2, authors: 1, partial: true },
  );
});
