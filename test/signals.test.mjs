import test from "node:test";
import assert from "node:assert/strict";
import { parseRepo, scan, thread } from "../server/github.mjs";
import {
  analyze,
  groupThreads,
  localSignal,
  validateResults,
} from "../server/signals.mjs";
const a = {
  id: 32,
  closed: "2026-02-14",
  count: 4,
  reason: "duplicate",
  title: "Panel",
};
const comment = (id, body, at = "2026-12-01") => ({
  id,
  body,
  created_at: at,
  user: { type: "User", login: "reporter" },
});
const follow = [
  {
    ...comment(1, "We are using [#9] to track this", "2026-02-13"),
    author_association: "MEMBER",
  },
  comment(2, "Still happening"),
  { ...comment(3, "Ping"), user: { type: "Bot" } },
  comment(4, "> Still happening\nConfirmed fixed on Linux", "2026-12-03"),
];
test("only public GitHub paths accepted", () => {
  assert.equal(parseRepo("https://github.com/Netlify/cli/"), "netlify/cli");
  for (const invalid of [
    "foo/..",
    "bad",
    "ftp://github.com/foo/bar",
    "abc/a?q",
    "https://example.com/org/repo",
  ])
    assert.throws(() => parseRepo(invalid));
});
test("deduplicates only explicitly linked issues and filters replies", async () => {
  const t = thread("app/www", a, follow);
  assert.equal(t.parent, 9);
  assert.equal(t.replies.length, 2);
  assert.equal(
    thread("app/www", a, [comment(5, "duplicate of #3")]).parent,
    undefined,
  );
  const root = thread("app/www", { ...a, id: 9, reason: "completed" }, [
    comment(9, "Test case"),
  ]);
  const data = await analyze({ repo: "app/www", threads: [t, root] });
  const groups = groupThreads(data);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].replies[0].kind, "confirmed");
  assert.equal(groups[0].kind, "report");
  assert.equal(groups[0].threads.length, 2);
  assert.equal(localSignal("still broken"), "report");
});
test("refuses invented evidence, survives failed AI and caches supported evidence", async () => {
  const batch = [{ key: "1", body: "Still broken here" }];
  assert.equal(
    validateResults(batch, [
      { key: "1", kind: "report", quote: "Invented here" },
    ]).size,
    0,
  );
  const run = () => ({
    threads: [thread("app/www", a, [comment(9, "Still broken here")])],
  });
  const off = await analyze(
    run(),
    {},
    async () => true,
    async () => {
      throw Error();
    },
  );
  assert.equal(off.gateway, "unavailable");
  const on = await analyze(
    run(),
    off,
    async () => true,
    (b) =>
      validateResults(b, [
        { key: b[0].key, kind: "report", quote: "Still broken" },
      ]),
  );
  const cached = await analyze(
    run(),
    on,
    async () => assert.fail(),
    () => {},
  );
  assert.equal(cached.threads[0].replies[0].source, "gateway");
});
test("avoids refetching unchanged discussions", async () => {
  let calls = 0;
  const get = async (path) =>
    path.includes("/comments?")
      ? (calls++, follow)
      : path.startsWith("/search")
        ? {
            items: [
              {
                number: 32,
                title: "Panel",
                closed_at: a.closed,
                updated_at: "2026-12-04",
                comments: 4,
                repository_url: "https://api.github.com/repos/app/www",
              },
            ],
          }
        : { private: false, full_name: "app/www" };
  const data = await scan("app/www", {}, get);
  await scan("app/www", data, get);
  assert.equal(calls, 1);
});
test("a closed issue link follows a documented duplicate to its parent", async () => {
  const reader = async (path) => {
    if (path === "/repos/app/www")
      return { private: false, full_name: "app/www" };
    if (path.includes("comments?"))
      return path.includes("32/")
        ? follow
        : [comment(30, "A new reproduction")];
    const number = Number(path.split("/").at(-1));
    return {
      number,
      title: "Title",
      state: "closed",
      state_reason: number === 32 ? "duplicate" : "completed",
      closed_at: a.closed,
      updated_at: "2026-12-05",
      comments: 4,
      repository_url: "https://api.github.com/repos/app/www",
    };
  };
  const data = await scan("https://github.com/app/www/issues/32", {}, reader);
  assert.equal(data.focus, "32");
  assert.equal(data.threads.length, 2);
  assert.equal(groupThreads(await analyze(data))[0].id, 9);
});
test("normalizes Gateway URLs and matches exact excerpts from the response", async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  process.env.OPENAI_API_KEY = "test-placeholder";
  const results = [];
  t.mock.method(globalThis, "fetch", async (url, req) => {
    const payload = JSON.parse(req.body);
    const batch = JSON.parse(payload.messages[1].content);
    results.push([url, req.headers.Authorization, payload.model, batch.length]);
    const items = [
      { key: batch[0].key, kind: "evidence", quote: "Reproduction steps" },
      { key: batch[1].key, kind: "confirmed", quote: "made up" },
    ];
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ items }) } }],
    });
  });
  for (const url of [
    "https://gateway.invalid/",
    "https://gateway.invalid/v1/",
  ]) {
    process.env.OPENAI_BASE_URL = url;
    const result = await analyze(
      {
        threads: [
          thread("app/www", a, [
            comment(8, "Reproduction steps included"),
            comment(9, "Still broken"),
          ]),
        ],
      },
      {},
      async () => true,
    );
    assert.equal(result.gateway, "partial");
    assert.deepEqual(
      result.threads[0].replies.map((c) => c.source),
      ["gateway", "rules"],
    );
    assert.deepEqual(results.at(-1), [
      "https://gateway.invalid/v1/chat/completions",
      "Bearer test-placeholder",
      "gpt-4.1-mini",
      2,
    ]);
  }
});
test("a near-expired scan skips AI without charging a batch", async () => {
  const result = await analyze(
    { threads: [thread("app/www", a, follow)] },
    {},
    () => assert.fail(),
    () => assert.fail(),
    Date.now() + 1000,
  );
  assert.equal(result.gateway, "deferred");
  assert.equal(result.threads[0].replies[0].source, "rules");
});
test("handles a one-comment overflow on a long thread and respects deadlines", async () => {
  const reader = async (path) => {
    if (path === "/repos/app/www")
      return { private: false, full_name: "app/www" };
    if (path.includes("comments?")) {
      assert.match(path, /per_page=51&page=2$/);
      return Array.from({ length: 50 }, (_, i) =>
        comment(i + 52, "Still broken"),
      );
    }
    return {
      number: 32,
      title: "Panel",
      state: "closed",
      closed_at: a.closed,
      updated_at: "2026-12-02",
      comments: 101,
      repository_url: "https://api.github.com/repos/app/www",
    };
  };
  const result = await scan("app/www#32", {}, reader);
  assert.equal(result.threads[0].sampled, true);
  assert.equal(result.threads[0].replies.length, 24);
  await assert.rejects(
    scan("app/www#32", {}, reader, Date.now() - 1),
    /timed out/,
  );
});

import { clean } from "../server/github.mjs";
test("negated reports and mixed outcomes", () => {
  for (const s of [
    "I no longer see the same problem",
    "This doesn't happen to me anymore",
    "I can't reproduce this anymore",
    "Thanks, works great now!",
  ])
    assert.equal(localSignal(s), "confirmed", s);
  for (const s of [
    "Still broken in 2.3",
    "Same issue here",
    "Fixed for some, still broken for me",
    "Works now on Linux, still broken on Mac",
  ])
    assert.equal(localSignal(s), "report", s);
  assert.equal(localSignal("This is not a regression."), "other");
  assert.equal(
    localSignal(
      "The version-only regression did not reproduce in an isolated CLI sandbox.",
    ),
    "evidence",
  );
  assert.equal(
    localSignal(
      "Regression didn't reproduce here but it is still broken on Windows.",
    ),
    "report",
  );
});
test("keep generics and comparisons when stripping HTML", () => {
  assert.equal(clean("before<b>bold</b> after"), "before bold after");
  assert.equal(
    clean("<p>Array<string> Map<A> if x < y && y > 1</p><!--ignore-->"),
    "Array<string> Map<A> if x < y && y > 1",
  );
  assert.equal(
    clean("<details open><summary>Title</summary><br/>text</details>"),
    "Title text",
  );
});

test("quotes cannot bridge redactions or normalized line breaks", () => {
  const [r] = thread("app/www", a, [
    comment(3, "Still broken\nwith new build https://example.org/ details"),
  ]).replies;
  const check = (quote) =>
    validateResults([r], [{ key: r.key, kind: "report", quote }]).size;
  assert.equal(check("Still broken with"), 0);
  assert.equal(check("[link] details"), 0);
  assert.equal(check("with new build"), 1);
  assert.equal(check("Still broken"), 1);
});

import { completion, excerpts } from "../server/signals.mjs";
test("numbered excerpts remain literal and resolve only against their own key", async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  process.env.OPENAI_BASE_URL = "https://gateway.invalid";
  process.env.OPENAI_API_KEY = "example";
  const batch = [
    { key: "a", body: "First observation. Still broken here." },
    { key: "b", body: "Second observation." },
  ];
  assert.equal(excerpts(batch[0]).q2, "Still broken here.");
  t.mock.method(globalThis, "fetch", async (_, req) => {
    const input = JSON.parse(JSON.parse(req.body).messages[1].content);
    assert.equal(input[0].body["r1.q2"], "Still broken here.");
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [
                { key: "r1", quote: "r1.q2", kind: "report" },
                { key: "r2", quote: "r1.q2", kind: "report" },
              ],
            }),
          },
        },
      ],
    });
  });
  const result = validateResults(
    batch,
    (await completion(batch, 2000, "untrusted")).items,
  );
  assert.equal(result.size, 1);
  assert.equal(result.get("a").quote, "Still broken here.");
});
