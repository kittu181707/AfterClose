# AfterClose

[![Watch the AfterClose demo showing a real GitHub issue scan and team review](docs/demo.jpg)](docs/demo.md)

**[▶ Watch the demo · 1:49](docs/demo.md)**

**Issue closed. Problem solved?** I built AfterClose to give maintainers a morning inbox for bug reports that keep coming in after a GitHub issue closes.

[Open AfterClose](https://afterclose-app.netlify.app/) · [Try the demo issue](#try-the-demo-issue) · [Architecture](#architecture) · [Run locally](#run-locally)

## The problem

When I close a GitHub issue, it disappears from my list of open bugs. People can still reply weeks later. Someone might confirm that the fix worked on one platform, while another person posts steps to reproduce the bug on a thread I closed as a duplicate.

If I only check open issues before stand-up, I miss both updates. To decide whether to reopen the bug, I have to track down the related threads, compare the versions people tested and find out whether a teammate is already investigating.

## What I built

I group the original issue, linked duplicates and replies posted after closure into one investigation. I can follow a quote back to GitHub, claim the investigation and leave a note for a teammate. If the replies change after I mark it reviewed, it comes back to the inbox.

I kept GitHub access read-only. **Copy reopen note** gives me a Markdown draft with source links. I decide whether to post it.

![AfterClose home page with a field for a public GitHub repository or closed issue](docs/home.png)

## Try the demo issue

I started with [openai/codex#8445](https://github.com/openai/codex/issues/8445), a report about a VS Code panel going blank. A contributor linked it to the original issue, [#8197](https://github.com/openai/codex/issues/8197). **340 days after the original closed**, someone attached a screenshot and wrote [“Still happening”](https://github.com/openai/codex/issues/8197#issuecomment-7679762752).

1. Open [AfterClose](https://afterclose-app.netlify.app/), paste the URL below and select **Scan**. No sign-in is required.

   ```text
   https://github.com/openai/codex/issues/8445
   ```

2. Look for **#8197** in the investigation opened from **#8445**. Open **Timeline** to see when each issue closed and when the reports arrived. A release date tells me when a version came out. It can’t tell me whether that version included a fix.
3. Open **Evidence** and compare a highlighted excerpt with the GitHub comment. Select the timestamp beside **Follow-ups** to see how many replies have a verified AI excerpt.
4. Choose **Morning brief** and **All open follow-ups**. Copy the summary to see what I’d take to stand-up. It includes the source links and leaves out team notes.

![AfterClose showing the Codex duplicate, original issue, quoted reports and timeline](docs/investigation.png)

*When I scanned the duplicate on December 15, AfterClose found 26 replies across two threads and flagged the issue as **Still broken**. I’d retest the extension before reopening it. Results can change as people reply.*

## The next morning

I open **Today** to see what changed across the workspaces saved in this browser. It reads the most recent scans without starting new ones. When I open a workspace, **Since your last visit** shows new replies, changes in verdicts and reviewed issues that came back. The first visit sets the baseline.

- **Unclaimed** shows work the team can pick up. **Mine** matches the display name I last saved. **Later** puts an investigation aside for 24 hours.
- **Share** gives a teammate the same inbox. Anyone with the link can read notes and change decisions, so I share it only with people I trust.
- I use **J** and **K** to move between issues, **/** to search and **Esc** to close a dialog.

## How I use Netlify

### Netlify AI Gateway

A reply like “Still happening” matters because of where and when it was posted. I send the issue title, closure reason and cleaned excerpts to `gpt-4.1-mini` through [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/). One pass labels individual replies. A second weighs reports of the bug against replies from people who tried the fix.

I require a direct quote for a decisive verdict. The [server checks](server/verdicts.mjs) that each quote occurs in the cited reply and that the reply came after its issue closed. If the check fails, the inbox keeps the reply label. **Unclear** means the model assessed the evidence and couldn’t settle the question.

I show the replies first on a new scan while the AI review runs. **Finish AI review** resumes an interrupted first pass. **Assess more** reviews up to eight more investigations from the saved scan without another GitHub request.

### Netlify Database

I use [Netlify Database](https://docs.netlify.com/build/data-and-storage/netlify-database/) to let teams share a public scan while keeping their decisions in separate workspaces. Postgres stores the replies, verdict history, claims and notes. When someone saves a review, I check both the revision and the set of replies they saw. If either has changed, I ask them to review the update first.

### Netlify Functions

The [inbox function](netlify/functions/inbox.mjs) handles `POST /api/inbox`. I reuse public scans for 20 minutes and use a database lease to keep two scans of the same source from running at once.

The [scheduled function](netlify/functions/refresh.mjs) runs daily at 02:00 UTC (07:30 IST). It refreshes up to three eligible sources with recent workspace activity and checks whether any verdicts changed.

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

<details>
<summary>How I handle duplicates, scan coverage and retries</summary>

I group a duplicate with its original when a contributor explicitly links the two issues in the same repository using a [recognized phrase](server/github.mjs). The model can suggest up to two other pairs in a batch with quotes from each side. Those suggestions never merge investigations.

A repository scan samples recently updated closed issues. Long threads can be incomplete. Opening a stale workspace requests a refresh. Visible tabs check the database every 30 seconds and pause after two idle minutes. The daily function considers sources older than eight hours with activity in the last three days.

</details>

<details>
<summary>Set up a Slack or Discord digest</summary>

In **Share**, save a [Slack incoming webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) or [Discord channel webhook](https://docs.discord.com/developers/resources/webhook). **Send test message** checks the saved destination. I record a successful test separately from a delivered digest.

The daily message includes changed verdicts and public issue links. It excludes team notes and comment text. If delivery fails, the job can retry on a later run.

Anyone with the workspace link can manage delivery. The server stores the webhook URL in Netlify Database and keeps it out of inbox responses. Restrict database access and replace the webhook if it’s exposed.

</details>

## Run locally

Use Node.js 22.14 or newer and npm. On Windows, you can also open `start-local.cmd`.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. On the first request, the local API starts the Netlify Database emulator, applies the [migrations](netlify/database/migrations) and stores data in `.afterclose/`. GitHub scans need an internet connection. Without Gateway credentials, the inbox uses rule-based reply labels.

```sh
npm test
npm run build
npm run preview
```

I test quote validation, conflicting edits, returning reviews, expired links, budgets and webhook delivery with local databases and controlled responses. Preview serves the production UI with a local API. The daily schedule runs on Netlify.

## Deploy on Netlify

1. Import the repository from GitHub using the repository root. [`netlify.toml`](netlify.toml) builds the app, publishes `dist` and bundles the functions.
2. Check the deploy log for the database migrations. Enable AI Gateway and let Netlify supply `OPENAI_BASE_URL` and `OPENAI_API_KEY`.
3. For authenticated GitHub reads, set `AFTERCLOSE_GITHUB_TOKEN` for Functions. I use a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with only public repositories selected and no added permissions.
4. Run a fresh scan and open **Scan details**. Look for **GitHub · Authenticated** and the AI coverage counts. A reused scan shows the status from the original request.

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
