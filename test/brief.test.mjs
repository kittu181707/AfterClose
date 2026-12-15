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
