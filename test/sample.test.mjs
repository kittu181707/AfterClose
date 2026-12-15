import test from "node:test";
import assert from "node:assert/strict";
import { collect, compare } from "../scripts/sample.mjs";
test("blinded, unique and complete hand labels required, misses included", () => {
  const sample = new Map();
  const replies = Array.from({ length: 102 }, (_, id) => ({
    id,
    body: "Still broken",
    kind: "report",
    author: "a",
  }));
  collect(sample, { repo: "a/b", threads: [{ id: 3, replies }] });
  const rows = [...sample.values()];
  assert.equal(rows.length, 100);
  assert.equal(rows[0].kind, undefined);
  assert.equal(rows[0].label, "");
  assert.throws(() => compare(rows));
  const labeled = rows.map((r, i) => ({ ...r, label: i ? "report" : "other" }));
  assert.equal(compare(labeled).misses[0].url, rows[0].url);
  assert.throws(() => compare(labeled.slice(1)));
  assert.throws(() => compare(Array(100).fill(labeled[0])));
});
