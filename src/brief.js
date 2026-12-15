export function firstPeriod(data, previous, now = Date.now()) {
  for (const [period, since] of [
    ["day", now - 86400000],
    ["previous", Date.parse(previous)],
    ["week", now - 7 * 86400000],
  ]) {
    if (briefItems(data, since).length) return period;
  }
  return "all";
}
export function sampleCounts(item) {
  return {
    count: item.replies.length,
    authors: new Set(item.replies.map((c) => c.author)).size,
    partial: item.threads.some((t) => t.sampled || t.replyCount > 24),
  };
}
// The time window only includes comments that were actually posted in it.
// Never attach the overall thread label to an unrelated newer comment.
export function briefItems(data, since) {
  return data.items
    .flatMap((item) => {
      if (item.state !== "open") return [];
      const replies = item.replies.filter((r) => Date.parse(r.at) > since);
      if (!replies.length) return [];
      const lead =
        replies.find((c) => c.kind === "report") ||
        replies.find((c) => c.kind === "evidence") ||
        replies[0];
      return [{ item, lead, count: replies.length }];
    })
    .sort(
      (a, b) =>
        Number(b.item.verdict?.value === "still_broken") -
          Number(a.item.verdict?.value === "still_broken") ||
        Number(!!b.item.returned) - Number(!!a.item.returned) ||
        Number(b.lead.kind === "report") - Number(a.lead.kind === "report") ||
        Date.parse(b.item.latest) - Date.parse(a.item.latest),
    );
}

export const forgetExpired = (rooms, token) =>
  rooms.filter((r) => r.token !== token);
