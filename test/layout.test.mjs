import test from "node:test";
import assert from "node:assert/strict";
import { blank, importSheet, fromLayout, clean } from "../src/layout.js";
import { buildPlanner } from "../shared/planner.mjs";
import { validate } from "../shared/venue.mjs";
test("new documents have no sign or venue data", () => {
  const a = blank();
  assert.deepEqual(a.nodes, []);
  assert.equal(a.title, "");
  assert.equal(a.image, "");
  assert.notEqual(a.id, blank().id);
});
test("quoted names, TSV and coordinates survive layout conversion", () => {
  const doc = importSheet(
    'Sign,Current,Target\n"Port, East",Deck,Wharf\nDeck,Gate,Wharf',
    "Festival",
  );
  doc.nodes[0].x = 0.4;
  const map = clean(doc);
  assert.equal(map.signs[0].name, "Port, East");
  assert.deepEqual(clean(fromLayout(map)), map);
  assert.equal(
    clean(importSheet("Sign\tCurrent\tTarget\nBalcony\tInfo\tExit", "Hall"))
      .signs.length,
    1,
  );
  assert.throws(() => validate({ ...map, positions: [[0, 2]] }), /coordinates/);
});
test("partial changes expose new loops and the computed order works", () => {
  const venue = clean(
    importSheet(
      "North,Exit,South\nSouth,North,Help\nWest,North,North",
      "Floor",
    ),
  );
  const solver = buildPlanner(venue);
  assert.equal(solver.replay(["North", "South"]).firstFailure, 1);
  assert.deepEqual(solver.plan().order, ["South", "North"]);
  assert.equal(solver.plan().valid, 1);
});
test("flag malformed lists, duplicates and cycles before starting a run", () => {
  for (const s of [
    "West,Hall",
    "West,Hall,Desk\nWest,Desk,Hall",
    "West,Hall,HALL",
    '"West,Hall,Desk',
  ])
    assert.throws(() => importSheet(s, "Floor"));
  const bad = importSheet("Left,Right,Info\nRight,Left,Info", "Floor");
  assert.ok(bad.nodes.every((n) => n.x >= 0 && n.x <= 1));
  assert.throws(() => clean(bad), /circles/);
});
test("counts all twelve-change orders on 32 signs and rejects a thirteenth change", () => {
  const data = Array.from(
    { length: 32 },
    (_, i) => "Point " + i + ",East," + (i < 12 ? "West" : "East"),
  ).join("\n");
  const venue = clean(importSheet(data, "Conference"));
  assert.equal(buildPlanner(venue).plan().valid, 479001600);
  venue.signs[12].to = "West";
  assert.throws(() => validate(venue), /batches/);
});
