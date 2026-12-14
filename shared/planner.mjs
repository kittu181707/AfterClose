// Same module can run in a browser and in a server-side function. No I/O.
// A row describes one sign and its next stop in each of two configurations.
// Desks listed in openDesks must remain open throughout the change.
export const MAX_SIGNS = 32;
export const MAX_CHANGES = 12;
function id(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 100)
    throw new TypeError("Use non-empty names of at most 100 characters.");
  return value.trim();
}
export function buildPlanner({ openDesks, signs }) {
  if (!Array.isArray(openDesks) || !openDesks.length)
    throw new TypeError("Add an open desk.");
  if (!Array.isArray(signs) || !signs.length || signs.length > MAX_SIGNS)
    throw new RangeError("Provide between 1 and " + MAX_SIGNS + " signs.");
  const desks = new Set(openDesks.map(id));
  if (desks.size !== openDesks.length) throw new TypeError("Duplicate desk.");
  const graph = new Map(),
    bits = new Map();
  for (const row of signs) {
    const name = id(row.name),
      from = id(row.from),
      to = id(row.to);
    if (desks.has(name) || graph.has(name))
      throw new TypeError("Duplicate location: " + name);
    graph.set(name, { from, to });
    if (from !== to) bits.set(name, 1 << bits.size);
  }
  if (bits.size > MAX_CHANGES)
    throw new RangeError(
      "Split the move into batches of up to " + MAX_CHANGES + " changes.",
    );
  const all = (1 << bits.size) - 1;
  function maskFor(flips) {
    if (!Array.isArray(flips))
      throw new TypeError("Expected an array of changed sign names.");
    let mask = 0;
    for (const name of flips) {
      const bit = bits.get(name);
      if (!bit || mask & bit)
        throw new TypeError("Unknown, unchanged or repeated sign: " + name);
      mask |= bit;
    }
    return mask;
  }
  function trace(start, mask) {
    const path = [],
      seen = new Set();
    let here = start;
    while (true) {
      path.push(here);
      if (desks.has(here)) return { status: "open", path };
      if (seen.has(here)) return { status: "loop", path };
      if (!graph.has(here)) return { status: "missing", path };
      seen.add(here);
      const row = graph.get(here);
      here = mask & bits.get(here) ? row.to : row.from;
    }
  }
  function routes(mask) {
    return Array.from(graph.keys(), (s) => trace(s, mask));
  }
  const cache = new Map();
  // All histories that reach the same mask have identical possible next steps.
  function count(mask) {
    if (cache.has(mask)) return cache.get(mask);
    let value = 0;
    if (routes(mask).every((r) => r.status === "open")) {
      if (mask === all) value = 1;
      else
        for (const bit of bits.values())
          if (!(mask & bit)) value += count(mask | bit);
    }
    cache.set(mask, value);
    return value;
  }
  function candidates(mask) {
    return Array.from(bits)
      .filter(([, bit]) => !(mask & bit) && count(mask | bit) > 0)
      .map(([name]) => name);
  }
  // confirmed describes a snapshot, order of items is irrelevant. For history use replay().
  function plan(confirmed = []) {
    let mask = maskFor(confirmed);
    const failures = routes(mask).filter((r) => r.status !== "open");
    const total = Array.from(bits.values())
      .filter((b) => !(mask & b))
      .reduce((a, b, i) => a * (i + 1), 1);
    const valid = count(mask);
    const choices = valid ? candidates(mask) : [];
    const order = [];
    if (valid)
      while (mask !== all) {
        const next = candidates(mask)[0];
        order.push(next);
        mask |= bits.get(next);
      }
    return {
      valid,
      total,
      choices,
      order: valid ? order : null,
      failures,
      targetFailures: routes(all).filter((r) => r.status !== "open"),
    };
  }
  function replay(order) {
    maskFor(order);
    let mask = 0;
    const states = [{ changed: null, routes: routes(mask) }];
    for (const name of order) {
      mask |= bits.get(name);
      states.push({ changed: name, routes: routes(mask) });
    }
    const firstFailure = states.findIndex((s) =>
      s.routes.some((r) => r.status !== "open"),
    );
    return {
      states,
      firstFailure: firstFailure < 0 ? null : firstFailure,
      complete: mask === all,
    };
  }
  return { plan, replay, snapshot: (flips = []) => routes(maskFor(flips)) };
}
