export function verdictLabel(verdict) {
  const { value, completed } = verdict || {};
  if (value === "still_broken")
    return completed ? "Still broken" : "Still being reported";
  return value === "holding" ? "Holding" : "Unclear";
}
export function sources(item) {
  return (item.verdict?.citations || []).flatMap(({ key, quote }) => {
    const c = item.replies.find((r) => r.key === key);
    return c ? [{ ...c, quote }] : [];
  });
}
export function summary(item) {
  const count = item.replies.length;
  return (
    item.verdict?.reason ||
    count +
      (count === 1 ? " reply" : " replies") +
      " after closure. No verified AI verdict yet."
  );
}
