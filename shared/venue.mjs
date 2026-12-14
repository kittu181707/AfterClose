import { buildPlanner } from "./planner.mjs";
function label(value, max) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > max ||
    /[\u0000-\u001f]/u.test(value)
  )
    throw Error("Check the location names and length limits.");
  return value.trim();
}

export function validate(input) {
  if (
    !Array.isArray(input?.openDesks) ||
    !input.openDesks.length ||
    input.openDesks.length > 16 ||
    !Array.isArray(input.signs)
  )
    throw Error("Use 1–16 open destinations and at least one sign.");
  const venue = {
    title: label(input.title, 50),
    openDesks: input.openDesks.map((n) => label(n, 32)),
    signs: input.signs.map((s) => ({
      name: label(s.name, 32),
      location: label(s.location, 32),
      from: label(s.from, 32),
      to: label(s.to, 32),
    })),
  };
  const names = [...venue.openDesks, ...venue.signs.map((s) => s.name)].map(
    (n) => n.toLowerCase(),
  );
  if (new Set(names).size !== names.length)
    throw Error("Give every sign and destination a unique name.");
  if (input.positions !== undefined) {
    if (
      !Array.isArray(input.positions) ||
      input.positions.length !== names.length ||
      !input.positions.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
      )
    )
      throw Error("Check map coordinates.");
    venue.positions = input.positions;
  }
  const plan = buildPlanner(venue).plan();
  for (const [type, err] of [
    ["Current", plan.failures[0]],
    ["Target", plan.targetFailures[0]],
  ]) {
    if (err)
      throw Error(
        type +
          " route " +
          err.path.join(" → ") +
          (err.status === "loop"
            ? " goes in circles."
            : " has an unknown stop."),
      );
  }
  if (!plan.valid) throw Error("No complete sequence connects every route.");
  if (!plan.order.length) throw Error("Change a target to create a move.");
  return venue;
}
