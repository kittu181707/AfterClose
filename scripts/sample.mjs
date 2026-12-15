import { localSignal, categories } from "../server/signals.mjs";
import { replyUrl } from "../src/reopen.js";

export function collect(sample, { repo, threads }) {
  for (const t of threads)
    for (const c of t.replies) {
      if (sample.size >= 100) return;
      const url = replyUrl(repo, { ...c, issue: t.id });
      sample.set(url, {
        url,
        title: t.title,
        closure: t.reason,
        closed: t.closed,
        posted: c.at,
        body: c.body,
        label: "",
      });
    }
}
export function compare(rows) {
  if (
    !Array.isArray(rows) ||
    rows.length !== 100 ||
    new Set(rows.map((r) => r.url)).size !== 100 ||
    rows.some((r) => !r.body || !r.url || !categories.includes(r.label))
  )
    throw Error(
      "Provide 100 distinct comments, each hand-labeled with " +
        categories.join(", ") +
        ".",
    );
  const misses = [];
  for (const { url, body, label } of rows) {
    const predicted = localSignal(body);
    if (predicted !== label) misses.push({ url, body, label, predicted });
  }
  return {
    classifier: "localSignal",
    total: rows.length,
    correct: rows.length - misses.length,
    misses,
  };
}
