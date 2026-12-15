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
        Number(!!b.item.returned) - Number(!!a.item.returned) ||
        Number(b.lead.kind === "report") - Number(a.lead.kind === "report") ||
        Date.parse(b.item.latest) - Date.parse(a.item.latest),
    );
}
