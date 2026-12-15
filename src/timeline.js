import { assessed, verdictLabel, types } from "./verdict.js";
import { issueUrl, replyUrl, releaseUrl } from "./reopen.js";

export function coverage(items) {
  const counts = {
    holding: 0,
    still_broken: 0,
    unclear: 0,
    assessed: 0,
    total: items.length,
  };
  for (const i of items)
    if (assessed(i)) {
      counts.assessed++;
      counts[i.verdict.value]++;
    }
  return counts;
}
export function timeline(item) {
  const events = [];
  for (const t of item.threads) {
    events.push({
      at: t.closed,
      text: "Closed #" + t.id,
      url: issueUrl(item.repo, t.id),
    });
    const r = t.firstRelease;
    if (r)
      events.push({
        at: r.at,
        text:
          (r.covered
            ? "First stable release after #" + t.id + " closed"
            : "Earliest stable release found after #" +
              t.id +
              " in this sample") +
          " · " +
          r.tag,
        url: releaseUrl(item.repo, r.tag),
        release: true,
      });
  }
  for (const c of item.replies)
    events.push({
      at: c.at,
      text: (types[c.kind] || "Reply") + " · @" + c.author,
      url: replyUrl(item.repo, c),
    });
  let last = "";
  for (const v of item.verdictHistory || []) {
    const label = verdictLabel(v);
    if (!label) continue;
    events.push({
      at: v.at,
      text: !last
        ? "Verdict recorded · " + label
        : last !== label
          ? last + " → " + label
          : "Reassessed · " + label,
      reason: v.reason,
      verdict: true,
    });
    last = label;
  }
  return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
