// Do not extrapolate from a version threshold to an unpublished tag.
export function mentionedVersions(text) {
  const matches = text.matchAll(
    /(?<![\w.+-])v?(\d{1,6}\.\d{1,6}(?:\.\d{1,6})?)(?![\w+-]|\.\w)/gi,
  );
  return [...new Set(Array.from(matches, (m) => m[1]))].slice(0, 32);
}

function compare(a, b) {
  const left = a.split(".").map(Number),
    right = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff) return diff;
  }
  return 0;
}
export function stableReleases(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .flatMap((r) => {
      if (!r || r.draft || r.prerelease || !Date.parse(r.published_at))
        return [];
      const match =
        /^([a-z][\w.-]*[-/])?v?(\d{1,6}\.\d{1,6}(?:\.\d{1,6})?)$/i.exec(
          r.tag_name,
        );
      return match
        ? [
            {
              tag: r.tag_name,
              series: match[1] || "",
              version: match[2],
              at: r.published_at,
            },
          ]
        : [];
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
export function versionEvidence(releases, closed, reply) {
  const first = releases.find((r) => Date.parse(r.at) > Date.parse(closed));
  if (!first) return [];
  return releases.filter(
    (r) =>
      r.series === first.series &&
      reply.versions?.includes(r.version) &&
      Date.parse(r.at) > Date.parse(closed) &&
      Date.parse(r.at) <= Date.parse(reply.at) &&
      compare(r.version, first.version) >= 0,
  );
}
