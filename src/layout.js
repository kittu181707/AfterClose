import { validate } from "../shared/venue.mjs";
import { MAX_SIGNS } from "../shared/planner.mjs";
export function uid() {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")
  );
}
export function blank() {
  return { id: uid(), title: "", nodes: [], image: "" };
}
export function clean(doc) {
  const names = new Map(doc.nodes.map((n) => [n.id, n.name.trim()]));
  const ends = doc.nodes.filter((n) => !n.sign),
    signs = doc.nodes.filter((n) => n.sign);
  if (!doc.title.trim()) throw Error("Name this layout in the top bar.");
  if (!ends.length) throw Error("Place an open destination on the map.");
  if (!signs.length) throw Error("Add the signs that direct people there.");
  if ([...names.values()].some((n) => !n))
    throw Error("Name each point on the map.");
  return validate({
    title: doc.title,
    openDesks: ends.map((n) => names.get(n.id)),
    signs: signs.map((n) => {
      if (!names.get(n.from) || !names.get(n.to))
        throw Error("Choose both directions for " + names.get(n.id) + ".");
      return {
        name: names.get(n.id),
        location: n.location?.trim() || names.get(n.id),
        from: names.get(n.from),
        to: names.get(n.to),
      };
    }),
    positions: [...ends, ...signs].map((n) => [n.x, n.y]),
  });
}
// Generate a schematic only when the source has no coordinates. Lay out points
// by distance to their current destination. The operator can reposition any point.
export function fromLayout(layout) {
  const points = [
    ...layout.openDesks.map((name) => ({ name, sign: false })),
    ...layout.signs.map((s) => ({ ...s, sign: true })),
  ];
  const index = new Map(points.map((n) => [n.name, { ...n, id: uid() }]));
  const groups = new Map();
  for (const p of index.values()) {
    let hop = p,
      level = 0;
    while (hop?.sign && level < points.length) {
      hop = index.get(hop.from);
      level++;
    }
    if (!groups.has(level)) groups.set(level, []);
    groups.get(level).push(p);
  }
  const levels = [...groups.keys()].sort((a, b) => a - b);
  for (const [level, group] of groups) {
    group.forEach((n, i) => {
      n.x =
        0.5 +
        (0.5 - levels.indexOf(level) / Math.max(1, groups.size - 1)) * 0.72;
      n.y = (i + 1) / (group.length + 1);
    });
  }
  return {
    ...blank(),
    title: layout.title,
    nodes: [...index.values()].map((n, i) => {
      const [x, y] = layout.positions?.[i] ?? [n.x, n.y];
      return {
        ...n,
        x,
        y,
        from: index.get(n.from)?.id || "",
        to: index.get(n.to)?.id || "",
      };
    }),
  };
}
function cells(line, delim) {
  const out = [];
  let value = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === delim) {
      out.push(value.trim());
      value = "";
    } else value += c;
  }
  if (quoted) throw Error("Close the quotation marks in your spreadsheet.");
  return [...out, value.trim()];
}
export function importSheet(text, title) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (!lines.length) throw Error("Paste your sign list first.");
  const delim = lines[0].includes("\t") ? "\t" : ",";
  const rows = lines.map((l) => cells(l, delim));
  if (
    /^(sign|name|location)$/i.test(rows[0][0]) &&
    /^(from|current|before)$/i.test(rows[0][1])
  )
    rows.shift();
  if (!rows.length || rows.length > MAX_SIGNS)
    throw Error("Import 1–" + MAX_SIGNS + " signs at a time.");
  const names = new Set(),
    ends = new Set();
  const signs = rows.map(([name, from, to, ...extra], i) => {
    if (extra.length || !name || !from || !to)
      throw Error(
        "Row " +
          (i + 1) +
          " needs exactly three columns. Check the sign and its two directions.",
      );
    if (names.has(name)) throw Error("Duplicate sign on row " + (i + 1) + ".");
    if ([name, from, to].some((s) => s.length > 32))
      throw Error("Keep names to 32 characters or less.");
    names.add(name);
    return { name, location: "", from, to };
  });
  for (const { from, to } of signs)
    for (const n of [from, to]) if (!names.has(n)) ends.add(n);
  if (ends.size > 16 || !ends.size)
    throw Error("Check the sign references. Include 1–16 open destinations.");
  if (
    new Set([...names, ...ends].map((n) => n.toLowerCase())).size !==
    names.size + ends.size
  )
    throw Error("Match capitalization throughout your list.");
  return fromLayout({ title: title.slice(0, 50), openDesks: [...ends], signs });
}
