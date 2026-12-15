export const types = {
  report: "Still happening",
  evidence: "New evidence",
  confirmed: "Success reported",
  request: "Follow-up",
  other: "Discussion",
};
export const assessed = (item) => item.verdict?.source === "gateway";
export function leadReply(item) {
  return item.replies.find((r) => r.kind === item.kind) || item.replies[0];
}
export function description(item) {
  return assessed(item)
    ? "Overall verdict · " + verdictLabel(item.verdict)
    : "Reply label · " + types[leadReply(item)?.kind || "other"];
}
export function gatewayStatus(state, verdict = false) {
  const subject = verdict ? "verdicts" : "reply labels";
  return (
    {
      ready: verdict
        ? "AI assessed this batch of investigations."
        : "AI labeled this batch of replies.",
      cached: "Reused verified " + subject + " from the last scan.",
      partial: "Only some " + subject + " passed verification.",
      invalid: "No " + subject + " passed verification.",
      limited: "The daily AI budget has been used up.",
      deferred: "The scan ran out of time for " + subject + ".",
      unavailable: "AI Gateway couldn’t return " + subject + ".",
      disabled: "AI Gateway isn’t configured for " + subject + ".",
      "no replies": "There were no replies to assess.",
      pending: "AI is checking " + subject + ".",
    }[state] || "No " + subject + " were recorded."
  );
}
export function verdictLabel(verdict) {
  if (verdict?.source !== "gateway") return "";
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
    (assessed(item) && item.verdict.reason) ||
    count +
      (count === 1 ? " reply" : " replies") +
      " after closure. No verified AI verdict yet."
  );
}
