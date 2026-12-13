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
// Every authored layout, including examples, goes through this validator.
export function validate(input) {
  if (
    input?.openDesks?.length !== 2 ||
    !Array.isArray(input.openDesks) ||
    !Array.isArray(input.signs)
  )
    throw Error("Add two open desks and at least one sign.");
  const venue = {
    title: label(input.title, 50),
    openDesks: input.openDesks.map((n) => label(n, 22)),
    signs: input.signs.map((s) => ({
      name: label(s.name, 4),
      location: label(s.location, 32),
      from: label(s.from, 22),
      to: label(s.to, 22),
    })),
  };
  const names = [...venue.openDesks, ...venue.signs.map((s) => s.name)].map(
    (n) => n.toLowerCase(),
  );
  if (new Set(names).size !== names.length)
    throw Error("Give every sign and desk a unique name.");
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
