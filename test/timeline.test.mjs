import test from "node:test";
import assert from "node:assert/strict";
import { timeline, coverage } from "../src/timeline.js";
test("assessment counts exclude placeholders and include reviewed closures", () => {
  const items = ["still_broken", "unclear", "holding"].map((value) => ({
    state: "reviewed",
    verdict: { source: "gateway", value },
  }));
  items.push({ verdict: { value: "unclear" } });
  assert.deepEqual(coverage(items), {
    holding: 1,
    still_broken: 1,
    unclear: 1,
    assessed: 3,
    total: 4,
  });
});
test("timeline orders reports, release and every recorded assessment", () => {
  const rows = timeline({
    repo: "o/r",
    threads: [
      {
        id: 4,
        closed: "2026-04-01",
        firstRelease: { tag: "team/1.0", at: "2026-04-03", covered: false },
      },
    ],
    replies: [
      { id: 55, author: "a", issue: 4, kind: "report", at: "2026-04-02" },
    ],
    verdictHistory: ["still_broken", "holding", "holding"].map((value, i) => ({
      source: "gateway",
      value,
      completed: true,
      at: "2026-04-0" + (4 + i),
    })),
  });
  assert.equal(rows.length, 6);
  assert.match(rows[1].url, /issuecomment-55/);
  assert.match(rows[2].text, /sample/);
  assert.match(rows[2].url, /team%2F1.0/);
  assert.match(rows[4].text, /Still broken → Holding/);
  assert.match(rows[5].text, /Reassessed/);
});
