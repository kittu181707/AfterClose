# AfterClose

**Issue closed. Problem solved?** AfterClose is a shared morning inbox for bug reports on closed GitHub issues.

[Open AfterClose](https://afterclose-app.netlify.app/) · [How to use it](#how-to-use-it) · [Architecture](#architecture) · [Run locally](#run-locally)

## The problem

A maintainer closes a bug. Weeks later, someone posts a new reproduction on a duplicate. Another person confirms the fix on macOS but still sees the bug on Windows. Neither thread appears in the open issue queue. To decide whether to reopen the issue, the team has to piece together replies, release dates and past decisions.

## What we built

AfterClose finds replies posted after closure, groups related reports and shows the original evidence beside each assessment. A team can claim investigations, leave notes and return to a reviewed issue when new evidence arrives. GitHub access is read-only. You can start without signing in.

![AfterClose home page with an empty field for a repository or closed issue](docs/home.png)

## How to use it

1. **Scan** a public repository like `owner/repo` or paste a closed issue URL. For a focused first scan, try [openai/codex#34871](https://github.com/openai/codex/issues/34871). The app has no preloaded reports. A scan uses GitHub or a recent shared snapshot. It can return an empty inbox.
2. **Check the evidence.** The overview counts assessed closures across the scan, including reviewed items. Use **Timeline** to see when reports arrived and **Evidence** to check the original replies. **Verdict history** shows previous assessments. A release date alone cannot establish whether a fix shipped.
3. **Decide together.** Open **Share** and send the workspace link to a teammate you trust. Claim an investigation, add a note, defer it for 24 hours with **Later** or mark it reviewed. A change in the sampled replies brings a review back. **Copy reopen note** prepares Markdown with citations. You decide whether to post it.
4. **Come back tomorrow.** Open **Today** for a read-only summary across this browser’s saved workspaces. In a workspace, **Since your last visit** shows new replies, changed verdicts and returning reviews. The first visit sets a baseline. Copy a **Morning brief** with source links and no team notes, or connect a [digest](#morning-digest).

![A Codex investigation with two linked quotes, review controls and a timeline](docs/investigation.png)

*This screenshot uses a saved scan of [#34871](https://github.com/openai/codex/issues/34871) with its Gateway assessment. You can compare the [first quote](https://github.com/openai/codex/issues/34871#issuecomment-7717367585) and [second quote](https://github.com/openai/codex/issues/34871#issuecomment-7427291397) with GitHub. Live results can change.*

**Unclaimed** filters the open queue. **Mine** matches your last saved display name, ignoring case. Use **J** and **K** to navigate, **/** to search and **Esc** to close a dialog.

## Architecture

```mermaid
flowchart TD
  UI["React inbox on Netlify"] -->|POST /api/inbox| API["Netlify Function"]
  API -->|Read and update reviews| DB[("Netlify Database")]
  API --> Scan["Shared scan and assessment"]
  Cron["Scheduled Function · daily at 02:00 UTC"] --> Scan
  Scan -->|Read public issues, replies and releases| GH["GitHub API"]
  Scan -->|Request labels and assessments| AI["Netlify AI Gateway"]
  Scan -->|Store snapshots and validated verdicts| DB
  Cron -->|Compare saved verdicts| DB
  Cron -->|Send changes| Hook["Slack or Discord"]
  API -->|Test saved webhook| Hook
```

## How Netlify powers AfterClose

- [Netlify Database](https://docs.netlify.com/build/data-and-storage/netlify-database/) provides Postgres through `@netlify/database`. Check the deploy log for the [migrations](netlify/database/migrations) and verify the project has a database. AfterClose uses the six `ac_` tables. The first migration belongs to the earlier repository history.
- [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/) supplies `OPENAI_BASE_URL` and `OPENAI_API_KEY` to the function when enabled. Leave personal OpenAI overrides unset to use Netlify's managed credentials. The server sends the issue title, closure reason, comment key and cleaned excerpt to `gpt-4.1-mini`. The model selects numbered excerpts. The server resolves each reference only in its own reply and validates the literal text. It accepts only known categories and exact quotes. The exact-match check verifies the quotation. A maintainer still has to assess the conclusion.
- [Inbox function](netlify/functions/inbox.mjs) handles `POST /api/inbox`. Public scans are shared across workspaces for 20 minutes. A database lease prevents parallel scans of the same source. Separate review histories use transactions, revision numbers and fingerprints of the displayed replies to reject stale edits.
- [Scheduled function](netlify/functions/refresh.mjs) runs daily at 02:00 UTC (07:30 IST). It cleans up expired data and refreshes up to three eligible sources older than eight hours with workspace activity in the last three days. Opening a stale workspace also requests a refresh. Visible tabs check the database every 30 seconds and pause after two idle minutes.

On the first uncached scan of a new source with AI configured, the inbox opens with rule-based reply labels. The browser then requests AI labels and verdicts for that same snapshot. If interrupted, reopen the workspace or choose **Finish AI review**. Scheduled scans and subsequent refreshes run both steps together.

**Assess more** checks up to eight remaining investigations using the saved replies, with no new GitHub requests. It uses the same daily AI budget as a scan, skips verified results and leaves the scan time alone. Only one scan or assessment can run on a source at a time.

A duplicate joins its original when a contributor identifies the same-repository issue in a supported phrase. The verdict call can also flag up to two pairs of possible duplicates per batch. Each suggestion needs exact quotes on both sides. Suggestions never combine issues or change a review.

## Morning digest

Open **Share** and save a [Slack incoming webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) or [Discord channel webhook](https://docs.discord.com/developers/resources/webhook). Select **Send test message** to send a fixed confirmation. The server checks Slack’s `ok` response or waits for Discord to return a message ID. It saves separate timestamps for the last confirmed test and the last delivered digest. Tests are limited to three attempts per workspace in a rolling hour.

Anyone with the workspace link can manage delivery. The server stores the webhook URL as a secret-bearing text value in Netlify Database. Restrict database access. The inbox API returns the service, failure status and receipt times. Replace the webhook to rotate it.

The daily job has 24 seconds for cleanup, scans and delivery. It checks up to 30 eligible subscriptions active in the past three days. Only changed Gateway verdicts since the saved baseline are sent, with public issue links. New issues, unavailable assessments, review notes and commenter text are excluded. Redirects are refused. Slack uses plain text and Discord disables mentions. Failed deliveries can retry on a later run and may repeat a partially delivered batch.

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

After deployment, open **Scan details** using the timestamp beside **Follow-ups**. Check the scan time, coverage, GitHub access and Gateway status. **GitHub · Authenticated** means GitHub accepted a token-bearing repository request during that scan. A cached workspace retains the previous scan’s status. To configure a token, use a [fine-grained GitHub personal access token](https://github.com/settings/personal-access-tokens/new) with only public repositories selected and no added permissions. Store it in Netlify as `AFTERCLOSE_GITHUB_TOKEN` for Functions. Rotate it before expiry. To verify live AI, find a reply labeled **AI Gateway · matched excerpt** and compare it with the original. Verify a shared review in a second browser and inspect the scheduled function logs.

## Limits and privacy

| Server environment variable | Default | Purpose |
| --- | --- | --- |
| `AFTERCLOSE_GITHUB_TOKEN` | Unset | Optional read-only token for public GitHub data. Keep it server-side and grant no private access. |
| `AFTERCLOSE_SCANS_PER_HOUR` | 3 without a token, 24 with one | Site-wide hourly budget for uncached scan attempts, including scheduled scans. |
| `AFTERCLOSE_AI_BATCHES` | 50 | Site-wide daily batch budget. Use 0 for rules only. |

Each scan can use two independently budgeted Gateway calls. One labels up to 14 replies. The other assesses up to eight changed investigations using up to eight recent replies each, with closure dates and reasons. **Still broken** is reserved for issues marked completed. Other closure reasons use **Still being reported**. **Holding** indicates reported success. **Unclear** covers insufficient or conflicting evidence. A decisive verdict requires a matching quote from after the cited issue closed. Only a verified AI assessment can say **Unclear**. Until then the card, brief and investigation show a reply label such as **Still happening**. Netlify Database caches validated verdicts by reply fingerprint and stores each verified assessment with the source until the source is removed. Existing snapshots start with their last saved verdict. The database cannot reconstruct older assessments. Matched excerpts are reused while their keys stay unchanged. These limits bound requests. Actual Netlify usage also depends on tokens, function execution, database use, traffic and deployment activity.

A repository scan searches up to 100 recently updated closed issues and reads up to 12 new or changed comment pages, plus a limited number of explicit parent links. It reuses unchanged threads. Each thread keeps up to 24 recent nonempty human replies posted after the latest closure. Long threads are sampled. Old activity, unrecognized duplicate wording and comments outside the scan can be missed. A scan also checks up to 120 recent releases. The timeline marks the earliest matching stable release as a sample when coverage does not extend back to closure. Version links require a matching published stable tag after closure and before or at the reply, at least as high as the first comparable stable release after closure. A link establishes timing only. It cannot establish whether a release shipped a fix or whether a mentioned version is affected. Search results and labels can change. Open the source before reopening an issue.

**Treat a workspace link as a shared edit key.** Anyone with it can read notes and make decisions. Display names are self-reported. The token travels in the URL fragment and request body. The database stores its hash. Recent links and display names stay in browser storage. Inactive workspaces expire during scheduled cleanup after 30 days. Keep sensitive information out of notes.

<details>
<summary>How to measure the fallback classifier</summary>

Export 100 unique, cleaned post-closure excerpts to a new file. Use the optional `--gh` switch with an authenticated GitHub CLI for read-only public API requests at higher quotas. Add repositories if the live sample is too small.

```sh
node scripts/export-comments.mjs labels.json --gh openai/codex vercel/next.js microsoft/TypeScript react/react nodejs/node rust-lang/rust python/cpython
node scripts/score.mjs labels.json
```

Before scoring, fill each empty `label` by hand. Use `report` for persistence or recurrence, `confirmed` for explicit success, `evidence` for reproduction details or workarounds, `request` for questions or requests, and `other` for the rest. Keep the excerpts unchanged. The second command compares your labels with `localSignal`, prints the correct count and lists every miss. It does not evaluate AI verdicts. The sample reflects the selected repositories and scan limits.

</details>

[Third-party notices](public/third-party-notices.txt)
