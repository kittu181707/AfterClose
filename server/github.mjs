import {
  mentionedVersions,
  stableReleases,
  versionEvidence,
} from "./releases.mjs";
import { createHash } from "node:crypto";

export class Fault extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function parseRepo(value) {
  const name = String(value || "")
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/issues\/([1-9]\d{0,8})\/?(?:#issuecomment-\d+)?$/i, "#$1")
    .replace(/\/$/, "")
    .replace(/\.git$/i, "")
    .toLowerCase();
  if (
    !/^[a-z\d][a-z\d-]{0,38}\/[a-z\d._-]{1,100}(?:#[1-9]\d{0,8})?$/.test(
      name,
    ) ||
    /\/\.{1,2}(?:#|$)/.test(name)
  )
    throw new Fault(
      400,
      "Enter a public GitHub repository as owner/repository.",
    );
  return name;
}
export const hash = (s) => createHash("sha256").update(s).digest("hex");
export const clean = (s) =>
  String(s || "")
    .replace(
      /<!--[\s\S]*?-->|(?:<\/|(?<![\w$])<|<(?=[a-z]+(?:\s[^<>]*)?>[^<>]*<\/))(?:a|abbr|b|blockquote|br|code|del|details|div|em|h[1-6]|hr|i|img|ins|kbd|li|ol|p|pre|s|span|strong|sub|summary|sup|table|tbody|td|th|thead|tr|u|ul)(?:\s+[^<>]*)?\s*\/?>|!\[[^\]]*\]\([^)]+\)|^>.*$/gim,
      " ",
    )
    .replace(/https?:\/\/\S+/g, "[link]")
    .replace(/\S+@\S+\.\S+/g, "[email]")
    .replace(/\b(?:gh[pousr]_|github_pat_|sk-)[\w-]{10,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim();
export async function github(path, timeout = 11000, reportAccess) {
  const token = process.env.AFTERCLOSE_GITHUB_TOKEN;
  let response;
  try {
    response = await fetch("https://api.github.com" + path, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "AfterClose-review",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      signal: AbortSignal.timeout(timeout),
      redirect: "error",
    });
  } catch {
    throw new Fault(503, "GitHub did not respond. Try again shortly.");
  }
  if (response.status === 401 && token)
    throw new Fault(
      503,
      "GitHub rejected the server token. The site owner needs to renew it.",
    );
  if ([404, 422].includes(response.status))
    throw new Fault(
      404,
      "No public repository found. Check the spelling or try another repository.",
    );
  if ([403, 429].includes(response.status))
    throw new Fault(
      429,
      "GitHub request limit reached. Try again after the rate limit resets.",
    );
  if (!response.ok)
    throw new Fault(
      502,
      "GitHub didn’t respond to this request. Try again later.",
    );
  // Persist only the authentication mode of a successful GitHub response.
  reportAccess?.(token ? "Authenticated" : "Anonymous");
  return response.json();
}
function simplify(i) {
  return {
    id: i.number,
    title: clean(i.title).slice(0, 180) || "Untitled issue",
    reason: i.state_reason || "closed",
    closed: i.closed_at,
    updated: i.updated_at,
    count: i.comments,
  };
}
function reference(repo, i, comments) {
  if (i.reason !== "duplicate") return;
  for (const c of comments) {
    if (
      !["OWNER", "COLLABORATOR", "MEMBER", "CONTRIBUTOR"].includes(
        c.author_association,
      )
    )
      continue;
    const m = c.body
      ?.replace(/^>.*$/gm, "")
      .match(
        /(?:duplicate of|tracking (?:this )?in|tracked (?:by|in)|we(?:'re| are) using)\s+(?:\[)?(?:#|https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/)(\d+)\b/i,
      );
    if (m && (!m[1] || m[1].toLowerCase() === repo) && +m[2] !== i.id)
      return { parent: +m[2], reference: c.id };
  }
}
// A cleaned excerpt can join words across markup, line breaks or redactions.
// Keep only offsets of literal spans. Never store the original unredacted body.
function literalSpans(raw, body) {
  if (!body || raw.includes(body)) return null;
  const spans = [];
  let start = 0;
  for (const word of body.matchAll(/\S+/g)) {
    const end = word.index + word[0].length;
    if (raw.includes(body.slice(start, end))) continue;
    if (word.index > start) spans.push([start, word.index - 1]);
    start = raw.includes(word[0]) ? word.index : end + 1;
  }
  if (start < body.length) spans.push([start, body.length]);
  return spans;
}
export function exactQuote(reply, quote) {
  return (
    typeof quote === "string" &&
    quote.trim().length >= 6 &&
    quote.length <= 200 &&
    (reply.spans
      ? reply.spans.some(([start, end]) =>
          reply.body.slice(start, end).includes(quote),
        )
      : reply.body.includes(quote))
  );
}
export function thread(repo, i, comments) {
  const replies = comments
    .filter(
      (c) =>
        c.created_at > i.closed &&
        c.user?.type === "User" &&
        !/\[bot\]$/i.test(c.user.login),
    )
    .map((c) => {
      const full = clean(c.body);
      const versions = mentionedVersions(full);
      const body = full.slice(0, 720);
      return {
        id: c.id,
        author: c.user.login,
        at: c.created_at,
        body,
        versions,
        spans: literalSpans(c.body, body),
        key: hash([c.id, c.updated_at, body].join("|")).slice(0, 20),
      };
    })
    .filter((c) => c.body)
    .sort((a, b) => b.at.localeCompare(a.at));
  return {
    ...i,
    ...reference(repo, i, comments),
    sampled: comments.length < i.count,
    replies: replies.slice(0, 24),
    replyCount: replies.length,
    authors: new Set(replies.map((c) => c.author)).size,
  };
}
export async function scan(
  value,
  prev = {},
  reader = github,
  deadline = Infinity,
) {
  const get = (path, reportAccess, timeout = 11000) => {
    const remaining = deadline - Date.now();
    if (remaining < 500)
      throw new Fault(503, "GitHub scan timed out. Please retry.");
    return reader(path, Math.min(timeout, remaining), reportAccess);
  };
  const [repo, focus] = parseRepo(value).split("#");
  const q = encodeURIComponent(
    "repo:" + repo + " is:issue is:closed comments:>0",
  );
  // Only public repositories are eligible, even with an optional higher-quota token.
  let githubAccess;
  const meta = await get("/repos/" + repo, (mode) => {
    githubAccess = mode;
  });
  if (meta.private !== false || meta.full_name.toLowerCase() !== repo)
    throw new Fault(404, "Only public repositories can be reviewed.");
  const releasePath = "/repos/" + repo + "/releases?per_page=30";
  const releases = Promise.resolve()
    .then(() => get(releasePath))
    .catch(() => null);
  const direct = focus
    ? await get("/repos/" + repo + "/issues/" + focus)
    : null;
  if (direct && (direct.pull_request || !direct.closed_at))
    throw new Fault(400, "Choose a closed issue or enter just the repository.");
  const search = direct
    ? { items: [direct] }
    : await get(
        "/search/issues?q=" + q + "&sort=updated&order=desc&per_page=100",
      );
  const pool = search.items
    .filter(
      (i) =>
        !i.pull_request &&
        i.closed_at &&
        (focus || i.updated_at > i.closed_at) &&
        i.repository_url?.toLowerCase() ===
          "https://api.github.com/repos/" + repo,
    )
    .map(simplify);
  const threads = [],
    visited = new Set(),
    old = prev.threads || [];
  let calls = 0,
    failed = 0,
    err;
  async function inspect(i) {
    if (visited.has(i.id)) return;
    visited.add(i.id);
    const original = old.find((x) => x.id === i.id);
    if (
      !original?.stale &&
      original?.replies.every(
        (c) => Array.isArray(c.versions) && c.spans !== undefined,
      ) &&
      original?.updated === i.updated &&
      original.closed === i.closed &&
      original.count === i.count
    ) {
      threads.push(original);
      return;
    }
    try {
      calls++;
      // Balance the pages so 101 comments yields 50 recent comments, not just one.
      const page = Math.max(1, Math.ceil(i.count / 100));
      const size = page === 1 ? 100 : Math.ceil(i.count / page);
      const comments = await get(
        `/repos/${repo}/issues/${i.id}/comments?per_page=${size}&page=${page}`,
      );
      threads.push(thread(repo, i, comments));
    } catch (e) {
      failed++;
      err = e;
      if (original) threads.push({ ...original, stale: true });
    }
  }
  // Bound enrichment requests. Reuse unchanged threads so successive runs can go deeper.
  let j = 0;
  while (j < pool.length && threads.length < 36 && calls < 12) {
    if (err?.status === 429 || Date.now() >= deadline) break;
    const width = Math.min(4, 12 - calls, 36 - threads.length);
    await Promise.all(pool.slice(j, j + width).map(inspect));
    j += width;
  }
  if (pool.length && !calls && !threads.length)
    throw new Fault(503, "Scan timed out. Please try again.");
  if (failed && failed === calls)
    throw err?.status === 404
      ? new Fault(503, "GitHub didn’t return the comment pages.")
      : err;
  const parents = [
    ...new Set(
      threads.map((t) => t.parent).filter((id) => id && !visited.has(id)),
    ),
  ].slice(0, 3);
  await Promise.all(
    parents.map(async (id) => {
      try {
        const i = await get("/repos/" + repo + "/issues/" + id);
        if (i.state === "closed" && !i.pull_request) await inspect(simplify(i));
      } catch {
        failed++;
      }
    }),
  );
  let page = await releases,
    stable = stableReleases(page),
    complete = Array.isArray(page) && page.length < 30;
  // A late page failure must not discard already matched versions.
  const oldest = Math.min(
    ...threads.filter((t) => t.replies.length).map((t) => Date.parse(t.closed)),
  );
  for (
    let n = 2;
    n <= 4 && page?.length === 30 && deadline - Date.now() > 12000;
    n++
  ) {
    if (
      !Number.isFinite(oldest) ||
      stable.some((r) => Date.parse(r.at) <= oldest)
    )
      break;
    try {
      page = await get(releasePath + "&page=" + n, undefined, 4000);
      stable = stableReleases(page)
        .concat(stable)
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      complete = Array.isArray(page) && page.length < 30;
    } catch {
      break;
    }
  }
  for (const t of threads) {
    const first = stable.find((r) => Date.parse(r.at) > Date.parse(t.closed));
    t.firstRelease = first
      ? {
          ...first,
          covered:
            complete ||
            stable.some((r) => Date.parse(r.at) <= Date.parse(t.closed)),
        }
      : null;
    for (const c of t.replies)
      c.releases = versionEvidence(stable, t.closed, c);
  }
  return {
    repo,
    focus,
    githubAccess,
    scannedAt: new Date().toISOString(),
    checked: search.items.length,
    failed,
    incomplete:
      !!search.incomplete_results ||
      (j < pool.length && Date.now() >= deadline),
    threads: threads.sort((a, b) => b.updated.localeCompare(a.updated)),
  };
}
