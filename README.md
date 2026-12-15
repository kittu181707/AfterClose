# AfterClose

A maintainer closes a GitHub issue. Weeks later, someone posts a reproduction on a duplicate, someone else reports a regression on the original, and neither thread is in the open queue.

AfterClose gives maintainers a shared morning inbox for those replies. Netlify AI Gateway compares post-closure reports, prioritizes issues that still look broken and links each decisive verdict to its evidence. It reads public GitHub issues and keeps the team's review history in Netlify Database. You can use it without signing in or granting GitHub write access.

## Try a real investigation

1. Select **Try an example** to scan [openai/codex#34871](https://github.com/openai/codex/issues/34871), or paste a public repository or closed issue URL. The [follow-up on version 0.177.4](https://github.com/openai/codex/issues/34871#issuecomment-7717367585) describes readable Arabic replies alongside reversed drafts and status text. Results come from live or recently cached GitHub data.
2. Check the verdict against its linked quotes. **Copy reopen note** prepares Markdown with evidence and source links for your review. AfterClose never posts it. The summary counts assessed closures across the current scan, including reviewed items. Follow the timeline to a reply or open verdict history to compare earlier assessments. Open its timestamp to verify the source. A duplicate joins its original when a contributor identifies the same-repository issue in a supported phrase.
3. Select **Share**, open the link in another tab and claim the investigation. Add a team note and refresh the other tab. Decisions stay in the workspace.
4. Mark it reviewed or choose **Later** for 24 hours. A change to the sampled reply set brings it back to the inbox.
5. On your next visit, open **Morning brief**. Choose the last 24 hours, last seven days, all open follow-ups or the period since the last scan seen on this browser. Copy a short brief with GitHub comment links. Team notes are excluded.

**Since your last visit** compares the current sample to the one this browser last saw in that workspace. It shows newly observed replies, changed AI verdicts and reviews that returned. The first visit sets a baseline. **Today** reads the last saved scans across this browser’s workspace links without starting a scan. Opening a workspace can refresh it. **Unclaimed** shows the open queue. **Mine** shows active claims matching your last saved display name, ignoring case. Shared names can match more than one person.

On the first uncached scan of a new source with AI configured, the inbox opens with rule-based reply labels. The browser then requests AI labels and verdicts for that same snapshot. If interrupted, reopen the workspace or choose **Finish AI review**. Scheduled scans and subsequent refreshes run both steps together.

**Assess more** checks up to eight remaining investigations using the saved replies, with no new GitHub requests. It uses the same daily AI budget as a scan, skips verified results and leaves the scan time alone. Only one scan or assessment can run on a source at a time.

Use **J** and **K** to navigate the list and **/** to search. The landing illustration supports dragging and respects reduced motion. The application ships with no preloaded reports.

## Run locally

Use Node.js 22.14 or newer and npm. On Windows, double-click `start-local.cmd` or run the commands below.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The local API starts the Netlify Database emulator on first use, applies SQL migrations and stores its data in `.afterclose/`. GitHub scans require internet access. When Gateway credentials are absent, labels use local rules.

```sh
npm test
npm run build
npm run preview
```

Tests use local databases and controlled responses, including invalid model output, concurrent decisions, resurfacing, expiry, scan budgets and the Netlify function handlers. Preview serves the production UI with a local API. The daily schedule runs on Netlify.

## Deploy on Netlify

Import this repository from GitHub with the repository root as base. The checked-in [Netlify configuration](netlify.toml) runs `npm run build`, publishes `dist` and bundles the functions in `netlify/functions`. A static upload of the build folder alone will have no inbox API.

- [Netlify Database](https://docs.netlify.com/build/data-and-storage/netlify-database/) provides Postgres through `@netlify/database`. Check the deploy log for the [migrations](netlify/database/migrations) and verify the project has a database. AfterClose uses the six `ac_` tables. The first migration belongs to the earlier repository history.
- [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/) supplies `OPENAI_BASE_URL` and `OPENAI_API_KEY` to the function when enabled. Leave personal OpenAI overrides unset to use Netlify's managed credentials. The server sends the issue title, closure reason, comment key and cleaned excerpt to `gpt-4.1-mini`. The model selects numbered excerpts. The server resolves each reference only in its own reply and validates the literal text. It accepts only known categories and exact quotes. The exact-match check verifies the quotation. A maintainer still has to assess the conclusion.
- [Inbox function](netlify/functions/inbox.mjs) handles `POST /api/inbox`. Public scans are shared across workspaces for 20 minutes. A database lease prevents parallel scans of the same source. Separate review histories use transactions, revision numbers and fingerprints of the displayed replies to reject stale edits.
- [Scheduled function](netlify/functions/refresh.mjs) runs daily at 02:00 UTC (07:30 IST). It cleans up expired data and refreshes up to three eligible sources older than eight hours with workspace activity in the last three days. Opening a stale workspace also requests a refresh. Visible tabs check the database every 30 seconds and pause after two idle minutes.

After deployment, open **Scan details** using the clock beside **Follow-ups**. Check the scan time, coverage, GitHub access and Gateway status. **GitHub · Authenticated** means GitHub accepted a token-bearing repository request during that scan. A cached workspace retains the previous scan’s status. To configure a token, use a [fine-grained GitHub personal access token](https://github.com/settings/personal-access-tokens/new) with only public repositories selected and no added permissions. Store it in Netlify as `AFTERCLOSE_GITHUB_TOKEN` for Functions. Rotate it before expiry. To verify live AI, find a reply labeled **AI Gateway · matched excerpt** and compare it with the original. Verify a shared review in a second browser and inspect the scheduled function logs.

## Morning digest and possible duplicates

Open **Share** to save or remove a Slack incoming webhook or Discord channel webhook. Anyone with the workspace link can configure delivery. The server stores the URL in Netlify Database as a secret-bearing text value. Restrict database access. The inbox API returns the service name and failure flag only. Rotation requires replacing the webhook. Select **Send test message** to check the saved destination with fixed text. The limit is three attempts per workspace in a rolling hour.

The daily job has 24 seconds for cleanup, scans and delivery. It checks up to 30 eligible subscriptions active in the past three days. Only changed Gateway verdicts since the saved baseline are sent, with public issue links. New issues, unavailable assessments, review notes and commenter text are excluded. Redirects are refused. Slack uses plain text and Discord disables mentions. Failed deliveries can retry on a later run and may repeat a partially delivered batch.

The verdict call can also flag up to two pairs of possible duplicates per batch. Each suggestion needs exact quotes on both sides. These suggestions never combine issues or change a review.

## Measure the fallback classifier

Export 100 unique, cleaned post-closure excerpts to a new file. Use the optional `--gh` switch with an authenticated GitHub CLI for read-only public API requests at higher quotas. Add repositories if the live sample is too small.

```sh
node scripts/export-comments.mjs labels.json --gh openai/codex vercel/next.js microsoft/TypeScript react/react nodejs/node rust-lang/rust python/cpython
node scripts/score.mjs labels.json
```

Before scoring, fill each empty `label` by hand. Use `report` for persistence or recurrence, `confirmed` for explicit success, `evidence` for reproduction details or workarounds, `request` for questions or requests, and `other` for the rest. Keep the excerpts unchanged. The second command compares your labels with `localSignal`, prints the correct count and lists every miss. It does not evaluate AI verdicts. The sample reflects the selected repositories and scan limits.

## Limits and privacy

| Server environment variable | Default | Purpose |
| --- | --- | --- |
| `AFTERCLOSE_GITHUB_TOKEN` | Unset | Optional read-only token for public GitHub data. Keep it server-side and grant no private access. |
| `AFTERCLOSE_SCANS_PER_HOUR` | 3 without a token, 24 with one | Site-wide hourly budget for uncached scan attempts, including scheduled scans. |
| `AFTERCLOSE_AI_BATCHES` | 50 | Site-wide daily batch budget. Use 0 for rules only. |

Each scan can use two independently budgeted Gateway calls. One labels up to 14 replies. The other assesses up to eight changed investigations using up to eight recent replies each, with closure dates and reasons. **Still broken** is reserved for issues marked completed. Other closure reasons use **Still being reported**. **Holding** indicates reported success. **Unclear** covers insufficient or conflicting evidence. A decisive verdict requires a matching quote from after the cited issue closed. Only a verified AI assessment can say **Unclear**. Until then the card, brief and investigation show a reply label such as **Still happening**. Netlify Database caches validated verdicts by reply fingerprint and stores each verified assessment with the source until the source is removed. Existing snapshots start with their last saved verdict. The database cannot reconstruct older assessments. Matched excerpts are reused while their keys stay unchanged. These limits bound requests. Actual Netlify usage also depends on tokens, function execution, database use, traffic and deployment activity.

A repository scan searches up to 100 recently updated closed issues and reads up to 12 new or changed comment pages, plus a limited number of explicit parent links. It reuses unchanged threads. Each thread keeps up to 24 recent nonempty human replies posted after the latest closure. Long threads are sampled. Old activity, unrecognized duplicate wording and comments outside the scan can be missed. A scan also checks up to 120 recent releases. The timeline marks the earliest matching stable release as a sample when coverage does not extend back to closure. Version links require a matching published stable tag after closure and before or at the reply, at least as high as the first comparable stable release after closure. A link establishes timing only. It cannot establish whether a release shipped a fix or whether a mentioned version is affected. Search results and labels can change. Open the source before reopening an issue.

**Treat a workspace link as a shared edit key.** Anyone with it can read notes and make decisions. Display names are self-reported. The token travels in the URL fragment and request body. The database stores its hash. Recent links and display names stay in browser storage. Inactive workspaces expire during scheduled cleanup after 30 days. Keep sensitive information out of notes.

[Third-party notices](public/third-party-notices.txt)
