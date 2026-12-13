import { buildPlanner } from "../shared/planner.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const fixture = JSON.parse(
  readFileSync(new URL("./demo.json", import.meta.url)),
);
const ordinary = buildPlanner(fixture);
assert.equal(ordinary.plan().valid, 1);
assert.deepEqual(ordinary.plan().order, ["C", "B", "A"]);
assert.equal(ordinary.replay(["A", "B", "C"]).firstFailure, 1);
assert.equal(ordinary.replay(["C", "A", "B"]).firstFailure, 2);
assert.equal(ordinary.plan(["C"]).valid, 1);
assert.deepEqual(ordinary.plan(["C"]).choices, ["B"]);
assert.throws(() => ordinary.replay(["A", "A"]));
assert.throws(() => ordinary.plan(["unknown"]));
assert.throws(() =>
  buildPlanner({ ...fixture, signs: [...fixture.signs, fixture.signs[0]] }),
);
const modified = structuredClone(fixture);
modified.signs[1].to = "East";
assert.equal(buildPlanner(modified).plan().valid, 3);
modified.signs[1].to = "A";
assert.equal(buildPlanner(modified).plan().valid, 0);
assert.equal(buildPlanner(modified).plan().targetFailures[0].status, "loop");
modified.signs[1].to = "Neverland";
assert.equal(buildPlanner(modified).plan().valid, 0);
assert.equal(buildPlanner(modified).plan().targetFailures[0].status, "missing");
const extended = structuredClone(fixture);
extended.signs.push(
  { name: "D", from: "E", to: "C" },
  { name: "E", from: "B", to: "D" },
);
assert.equal(buildPlanner(extended).plan().valid, 10);
// Independent check: grow the set of nodes that can reach a desk.
// Enumerate all permutations without using the planner's bitmasks or route tracing.
function reachesDesks(edges, open) {
  const reached = new Set(open);
  let before;
  do {
    before = reached.size;
    for (const [name, next] of edges) if (reached.has(next)) reached.add(name);
  } while (before !== reached.size);
  return reached.size === open.length + edges.size;
}
function* permutations(rest) {
  if (!rest.length) {
    yield [];
    return;
  }
  for (const name of rest)
    for (const tail of permutations(rest.filter((n) => n !== name)))
      yield [name, ...tail];
}
let orders = 0;
function compare(input) {
  const { openDesks, signs } = input;
  const initial = new Map(signs.map((r) => [r.name, r.from]));
  const target = new Map(signs.map((r) => [r.name, r.to]));
  const nodes = signs.filter((r) => r.from !== r.to).map((r) => r.name);
  const good = [];
  let total = 0;
  for (const order of permutations(nodes)) {
    orders++;
    total++;
    let ok = reachesDesks(initial, openDesks);
    const edges = new Map(initial);
    for (const n of order) {
      if (!ok) break;
      edges.set(n, target.get(n));
      ok = reachesDesks(edges, openDesks);
    }
    if (ok) good.push(order);
  }
  const p = buildPlanner(input),
    result = p.plan();
  assert.equal(result.total, total);
  assert.equal(result.valid, good.length);
  assert.deepEqual(
    new Set(result.choices),
    new Set(good.filter((v) => v.length).map((v) => v[0])),
  );
  if (good.length) {
    assert(
      good.some((v) => JSON.stringify(v) === JSON.stringify(result.order)),
    );
    assert.equal(p.replay(result.order).firstFailure, null);
    assert(p.replay(result.order).complete);
  } else assert.equal(result.order, null);
  return good.length;
}
// Supply the printed seed to reproduce a run, or omit it for fresh inputs.
let seed =
  process.argv[2] === undefined
    ? randomBytes(4).readUInt32LE()
    : Number(process.argv[2]) >>> 0;
console.log("Seed", seed);
const random = (n) =>
  Math.floor(
    ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296) * n,
  );
const sample = (a) => a[random(a.length)];
function tree(names, desks) {
  const placed = [...desks],
    waiting = [...names],
    edges = new Map();
  while (waiting.length) {
    const name = waiting.splice(random(waiting.length), 1)[0];
    edges.set(name, sample(placed));
    placed.push(name);
  }
  return edges;
}
const cases = [100, 110, 170, 200, 200, 180, 32, 8];
let valid = 0,
  invalid = 0;
for (let n = 1; n <= cases.length; n++)
  for (let k = 0; k < cases[n - 1]; k++) {
    const names = Array.from(
      { length: n },
      (_, j) => "sign-" + j + "-" + random(10000000),
    );
    const openDesks = Array.from(
      { length: 1 + random(3) },
      (_, i) => "counter " + i + " " + random(10000000),
    );
    const start = tree(names, openDesks),
      goal = tree(names, openDesks);
    const signs = names.map((name) => ({
      name,
      from: start.get(name),
      to: goal.get(name),
    }));
    if (k % 5 === 0) {
      const r = sample(signs);
      r.to = k % 10 === 0 ? r.name : "unlisted desk";
    }
    if (compare({ signs, openDesks })) valid++;
    else invalid++;
  }
console.log({ generatedLayouts: valid + invalid, valid, invalid, orders });
console.log("All checks passed.");
