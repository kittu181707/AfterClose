import {
  sources,
  summary,
  verdictLabel,
  assessed,
  description,
} from "./verdict.js";

export const issueUrl = (repo, id) =>
  "https://github.com/" + repo + "/issues/" + id;
export const replyUrl = (repo, c) =>
  issueUrl(repo, c.issue) + "#issuecomment-" + c.id;
export const releaseUrl = (repo, tag) =>
  "https://github.com/" + repo + "/releases/tag/" + encodeURIComponent(tag);
const literal = (text) =>
  text.replace(/[\r\n]+/g, " ").replace(/[\\`*_<>\[\]~|@#]/g, "\\$&");
export function reopenNote(item) {
  const citations = sources(item);
  const excerpts = citations.length ? citations : item.replies.slice(0, 2);
  const lines = [
    "### Follow-up on [#" +
      item.id +
      "](" +
      issueUrl(item.repo, item.id) +
      ") · " +
      literal(item.title),
    "**" +
      (assessed(item) ? verdictLabel(item.verdict) : description(item)) +
      "** — " +
      literal(summary(item)),
  ];
  const versions = new Map();
  for (const c of item.replies) {
    if (
      c.kind !== "report" &&
      !(
        item.verdict?.value === "still_broken" &&
        citations.some((s) => s.key === c.key)
      )
    )
      continue;
    for (const r of c.releases || []) {
      versions.set(
        r.tag,
        "- [v" +
          r.version +
          "](" +
          releaseUrl(item.repo, r.tag) +
          ") · [report](" +
          replyUrl(item.repo, c) +
          ")",
      );
    }
  }
  if (versions.size)
    lines.push(
      "**Versions mentioned in reports after closure**\n" +
        [...versions.values()].join("\n"),
    );
  for (const c of excerpts) {
    lines.push(
      "> " +
        literal(c.quote || c.body.slice(0, 200)) +
        "\n\n[Source · " +
        c.at.slice(0, 10) +
        "](" +
        replyUrl(item.repo, c) +
        ")",
    );
  }
  if (item.verdict?.value === "still_broken")
    lines.push("Could we revisit this issue in light of these reports?");
  return lines.join("\n\n");
}
