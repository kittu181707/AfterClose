import test from "node:test";
import assert from "node:assert/strict";
import { assess, validateVerdict } from "../server/verdicts.mjs";
import { groupThreads } from "../server/signals.mjs";
import { briefItems } from "../src/brief.js";
import { sources, summary, verdictLabel } from "../src/verdict.js";
const thread = (id = 1, key = "a", reason = "completed") => ({
  id,
  title: "Panel",
  closed: "2026-12-01",
  reason,
  replies: [{ key, at: "2026-12-02", body: "Still broken here", id: 1 }],
});
const result = (id = 1, key = "a") => ({
  id,
  verdict: "still_broken",
  reason: "The reporter still sees it.",
  citations: [{ key, quote: "Still broken" }],
});
const ok = async () => true;
test("rejects unknown, missing, pre-closure, cross-thread and fabricated evidence", () => {
  const t = thread();
  Object.assign(t.replies[0], { closed: t.closed, reason: t.reason });
  for (const patch of [
    { id: 2 },
    { verdict: "error" },
    { reason: 42 },
    { citations: [] },
    { citations: [{ key: "a", quote: "Still Broken" }] },
    { citations: [null] },
    result(1, "b"),
  ]) {
    assert.equal(validateVerdict(t, { ...result(), ...patch }), undefined);
  }
  for (const at of ["2026-12-01", "2026-11-01", ""]) {
    t.replies[0].at = at;
    assert.equal(validateVerdict(t, result()), undefined);
  }
});
test("one bounded call validates evidence, caches by stamp, and tracks flips", async () => {
  const d = {
    threads: Array.from({ length: 9 }, (_, i) => thread(i + 1, "k" + i)),
  };
  let calls = 0;
  await assess(
    d,
    {},
    async () => ++calls,
    Infinity,
    async (batch, timeout, prompt) => {
      assert.equal(batch.length, 8);
      assert.match(prompt, /untrusted/);
      assert.equal(batch[0].closed, "2026-12-01");
      return { items: batch.map((i) => result(i.id, i.replies[0].key)) };
    },
  );
  assert.equal(calls, 1);
  assert.equal(d.verdicts[9].value, "unclear");
  const copy = { threads: [thread(1, "k0")] };
  await assess(copy, d, assert.fail, Infinity, assert.fail);
  assert.equal(copy.verdictGateway, "cached");
  const next = { threads: [thread(1, "edited")] };
  next.threads[0].replies[0].body = "Works now";
  await assess(next, copy, ok, Infinity, async () => ({
    items: [
      {
        ...result(),
        verdict: "holding",
        reason: "Retest succeeded",
        citations: [{ key: "edited", quote: "Works now" }],
      },
    ],
  }));
  assert.ok(Date.parse(next.verdicts[1].changedAt));
  assert.ok(!copy.verdicts[1].changedAt);
  assert.equal(next.verdicts[1].previous, "still_broken");
  assert.equal(verdictLabel(next.verdicts[1]), "Holding");
  assert.equal(sources(groupThreads(next)[0])[0].issue, 1);
});
test("unknown AI outcome always shows counts and no citations", async () => {
  for (const [status, run, reserve, deadline] of [
    ["invalid", async () => ({ items: [result(1, "bad")] }), ok, Infinity],
    ["limited", assert.fail, async () => false, Infinity],
    [
      "unavailable",
      () => {
        throw Error();
      },
      ok,
      Infinity,
    ],
    ["disabled", null, assert.fail, Infinity],
    ["deferred", assert.fail, assert.fail, Date.now()],
  ]) {
    const d = { threads: [thread()] };
    await assess(d, {}, reserve, deadline, run);
    assert.equal(d.verdictGateway, status);
    const item = groupThreads(d)[0];
    assert.equal(verdictLabel(item.verdict), "");
    assert.match(summary(item), /1 reply/);
    assert.deepEqual(sources(item), []);
  }
});
test("non-completed closures avoid failed fix claims and rank first in both lists", async () => {
  for (const reason of ["duplicate", "not_planned", "closed"]) {
    const d = { threads: [thread(2, "b"), thread(1, "a", reason)] };
    await assess(d, {}, ok, Infinity, async () => ({
      items: [{ ...result(), reason: "The fix failed" }],
    }));
    const items = groupThreads(d).map((x) => ({ ...x, state: "open" }));
    assert.equal(items[0].id, 1);
    assert.equal(verdictLabel(items[0].verdict), "Still being reported");
    assert.doesNotMatch(summary(items[0]), /fix/);
    assert.equal(briefItems({ items: items.reverse() }, 0)[0].item.id, 1);
  }
});

import { suggestions } from "../server/verdicts.mjs";
test("possible duplicates need two distinct investigations and two exact quotes, never merge", async () => {
  const data = { threads: [thread(), thread(2, "b")] };
  const left = { id: 1, citation: { key: "a", quote: "Still broken" } },
    right = { id: 2, citation: { key: "b", quote: "Still broken" } };
  await assess(data, {}, ok, Infinity, async (batch) => {
    assert.deepEqual(
      suggestions(batch, [
        { left, right: left },
        { left, right: { ...right, citation: left.citation } },
        { left, right: { ...right, citation: { key: "b", quote: "made up" } } },
      ]),
      [],
    );
    return {
      items: [result(), result(2, "b")],
      pairs: [
        { left, right },
        { left: right, right: left },
      ],
    };
  });
  assert.deepEqual(data.pairs, [
    [
      { id: 1, ...left.citation },
      { id: 2, ...right.citation },
    ],
  ]);
  assert.equal(groupThreads(data).length, 2);
  const next = { threads: [thread(), thread(2, "edited")] };
  await assess(next, data, ok, Infinity, null);
  assert.deepEqual(next.pairs, []);
});
import { description, gatewayStatus } from "../src/verdict.js";
test("distinguish an assessed unclear outcome from every reply fallback", () => {
  const i = { replies: [{ kind: "report" }], verdict: { value: "unclear" } };
  assert.equal(description(i), "Reply label · Still happening");
  i.verdict.source = "gateway";
  assert.equal(description(i), "Overall verdict · Unclear");
  for (const s of [
    "ready",
    "cached",
    "partial",
    "invalid",
    "limited",
    "deferred",
    "unavailable",
    "disabled",
  ])
    for (const v of [true, false])
      assert.doesNotMatch(gatewayStatus(s, v), new RegExp(s, "i"));
});
test("a rejected batch cannot starve the ninth issue", async () => {
  const data = {
    threads: Array.from({ length: 9 }, (_, i) => thread(1 + i, "k" + i)),
  };
  await assess(data, {}, ok, Infinity, async () => ({ items: [] }));
  let ids;
  await assess({ ...data }, data, ok, Infinity, async (batch) => {
    ids = batch.map((i) => i.id);
    return { items: [] };
  });
  assert.equal(ids[0], 9);
});
