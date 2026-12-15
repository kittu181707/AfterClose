import test from "node:test";
import assert from "node:assert/strict";
import { reopenNote } from "../src/reopen.js";
const item = {
  repo: "app/www",
  id: 4,
  title: "Panel",
  history: [{ note: "private" }],
  verdict: {
    source: "gateway",
    value: "still_broken",
    completed: true,
    reason: "Persistence reported.",
    citations: [{ key: "reply", quote: "Still broken" }],
  },
  replies: [
    {
      issue: 8,
      id: 45,
      key: "reply",
      kind: "report",
      at: "2026-12-12",
      body: "Still broken @all [link](hidden)",
      releases: [{ tag: "v1.2.3", version: "1.2.3" }],
    },
  ],
};
test("copyable Markdown cites the correct thread and excludes notes", () => {
  const text = reopenNote(item);
  for (const part of [
    "**Still broken**",
    "issues/8#issuecomment-45",
    "releases/tag/v1.2.3",
    "> Still broken",
    "issues/4",
  ])
    assert.ok(text.includes(part));
  assert.doesNotMatch(text, /private|@all/);
});
test("fallback notes label uncertainty and escape comment Markdown", () => {
  const text = reopenNote({ ...item, verdict: null });
  assert.doesNotMatch(text, /Unclear/);
  assert.match(text, /Reply label · Still happening/);
  assert.ok(text.includes("\\@all \\[link\\]"));
  assert.doesNotMatch(text, /revisit/);
});
