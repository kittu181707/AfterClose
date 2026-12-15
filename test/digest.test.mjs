import test from "node:test";
import assert from "node:assert/strict";
import { provider, sendDigest, changes } from "../server/digest.mjs";
const slack = "https://hooks.slack.com/services/T01/B02/test",
  discord = "https://discord.com/api/webhooks/12/test";
test("strict webhook paths, no redirects, no mentions", async (t) => {
  for (const bad of [
    "http://hooks.slack.com/services/a/b/c",
    slack + "?key=x",
    slack + "/extra",
    slack + "#x",
    slack.replace("com", "com.evil"),
    discord.replace("discord", "user@discord"),
    discord + "/..",
    discord + "\n",
    "https://discord.com/api/webhooks/12/..",
    null,
    17,
  ])
    assert.equal(provider(bad), undefined);
  assert.equal(provider(slack), "Slack");
  assert.equal(provider(discord), "Discord");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls++;
    assert.equal(opts.redirect, "error");
    const body = JSON.parse(opts.body);
    if (url === discord + "?wait=true")
      assert.deepEqual(body.allowed_mentions, { parse: [] });
    else {
      assert.equal(body.blocks[0].text.type, "plain_text");
      assert.equal(body.text, undefined);
    }
    return new Response(null, { status: 302 });
  });
  for (const url of [slack, discord, "https://example.org/"])
    assert.equal(await sendDigest(url, "@everyone <!channel>", 3000), false);
  assert.equal(calls, 2);
});
test("only changed validated outcomes with issue links, no titles, user comments or notes", () => {
  const old = { value: "holding", source: "gateway" };
  const item = {
    ...old,
    value: "still_broken",
    completed: false,
    reason: "@everyone",
  };
  const lines = changes(
    {
      repo: "a/b",
      verdicts: { 1: item, 2: old, 3: { value: "unclear" }, 4: item },
    },
    { 1: old, 2: old, 3: old },
  );
  assert.deepEqual(lines, [
    "#1 · Holding → Still being reported\nhttps://github.com/a/b/issues/1",
  ]);
});
test("delivery requires a receipt from the provider, not just HTTP success", async (t) => {
  const responses = [
    new Response(null, { status: 204 }),
    Response.json({}),
    Response.json({ id: "654321" }),
    new Response("error"),
    new Response("ok\n"),
  ];
  const destinations = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    destinations.push(url);
    return responses.shift();
  });
  for (const [url, ok] of [
    [discord, false],
    [discord, false],
    [discord, true],
    [slack, false],
    [slack, true],
  ]) {
    assert.equal(await sendDigest(url, "AfterClose", 1500), ok);
    assert.equal(
      destinations.at(-1),
      url === discord ? url + "?wait=true" : url,
    );
  }
});
