# FlipOrder

FlipOrder gives event crews a way to move a check-in desk while guests are still arriving. Rehearse which signs to turn first, see where a guest would get stuck, then hand the working sequence to volunteers one step at a time.

Start with a blank layout, import a floor plan or paste a sign list from a spreadsheet. The app ships without preloaded venues. The signpost on the opening screen is interactive. Drag to rotate it or click an individual panel to flip it.

## Try it locally

Use Node.js 22.14 or later and npm. On Windows, open `start-local.cmd` in the extracted project directory. The first launch installs dependencies. Alternatively, run the following commands from the project root.

```sh
npm ci
npm run dev
```

Open the local URL shown by Vite. Keep the terminal open. No Netlify login, API key, hosted database or deploy is needed. Local runs use the official `@netlify/database-dev` emulator in the ignored `.fliporder/` directory. Run one server per checkout.

## Plan a changeover

1. Choose **New layout** and name the layout in the top bar. Place the destinations that will remain open. Add signs and choose a current and target next stop for each. A sign can point to another sign. Drag markers or use the arrow keys to move them.
2. Alternatively, choose **Import**. A PNG, JPG or WebP stays in the browser as a floor plan for manual placement. For CSV, TSV or pasted rows, use three columns in the order `Sign,Current,Target`. Each row defines a sign. Any next stop with no matching sign row becomes a destination. Use consistent spelling and capitalization. Check the inferred destinations and reposition points as needed.
3. Compare **Current** and **Target**, then choose **Rehearse changes**. Rearrange the order by dragging or using the up and down buttons. **Test order** plays through the changes and stops if a route loops. **Use working order** calculates and replays a connected sequence.
4. Print the sign sheets or choose **Start crew run** in the full application. Open **Invite crew** and use **Crew view** to test a second tab. The crew sees a schematic with marker coordinates. The uploaded image stays on the original device.
5. Confirm a change from the crew tab. The coordinator view updates within a polling interval. Either tab can pause the run. Only the coordinator can resume after checking the signs.

Layouts save to the current browser. Export downloads a three-column sign list, which excludes floor plans, marker positions, unused destinations and rehearsal order. Clear a draft from **My layouts** when finished.

## What Netlify does

The work tool is the shared checklist. Netlify Database holds the authoritative plan, next sign, revision and history. A browser cannot unlock the next sign by advancing its local rehearsal. The function runs on Netlify and the client never receives a database connection string.

| Component                                   | Responsibility                                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/planner.mjs` and `shared/venue.mjs` | Validate the graph, follow each route and count viable sequences. Browser and server use the same code.                                                                                                       |
| `netlify/functions/crew.mjs`                | Handle POST requests to `/api/crew` using `@netlify/database`. The Netlify function configuration limits requests by IP and domain.                                                                           |
| `server/crew.mjs`                           | Validate the whole sequence at creation. On each write, lock the run, check role and revision, recheck the next sign, and commit the updated row and its event together. Return a fresh snapshot on conflict. |
| `netlify/database/migrations/`              | Define the Postgres tables, state constraints, expiry index and unique event revisions.                                                                                                                       |
| `src/live.jsx`                              | Visible runs poll every 5 seconds, then every 30 seconds after 90 seconds of inactivity. Errors retry at 15 seconds. After 30 minutes away, refresh to resume. Hidden and completed runs stop polling.        |
| `vite.config.mjs`                           | Run the same transaction handler against the local emulator during development and local preview.                                                                                                             |

Editing, comparing orders and rehearsing are local. A shared run starts only after explicit confirmation. The coordinator and volunteer links grant access to anyone possessing them. Use the invite link for volunteers. Share the coordinator URL only with a trusted coordinator. Links are kept in URL fragments and sent in POST bodies. Postgres stores hashes of the link secrets. The creating browser retains recent links in local storage for the Runs menu. Use location labels without personal information. The activity log identifies only the role that took each action. Runs become inaccessible after 24 hours. The next run creation deletes expired data.

## What the planner checks

Each sign points to one next stop before the move and one after it. For every set of flipped signs, the planner follows arrows from every starting point until it reaches a desk, a missing destination or a repeated sign. It memoizes the number of working continuations for each set. A map supports 1–16 open destinations, up to 32 signs and up to 12 changes per rehearsal. For 12 changes the planner checks at most 4,096 sets to count up to 479,001,600 possible orders. Unchanged signs remain in the routes and require no task.

All listed destinations must stay open. The venue drawing is schematic. A connected route describes the signs at a particular step. It cannot verify sight lines, walking distances, an individual guest's movement during a flip, or whether a volunteer physically turned a sign. Confirm the actual direction on site. Pause and reconcile the signs if conditions differ. This tool is for ordinary event wayfinding only.

## Local checks

```sh
npm test
npm run build
npm run preview
```

The tests exercise the SQL migration and transactions against an isolated emulator, including competing confirmations, role checks, expiry and invalid requests. A separate brute-force verifier checks the solver against 1,000 generated layouts. Supply another seed with `node test/verify.mjs 42`.

To take the planner to a venue without internet, use `npm run offline` and open `offline/FlipOrder.html`. Editing, rehearsals and print sheets work in the standalone file. Shared runs require the full app with its server.

### Verify simultaneous confirmations

The local emulator serializes transactions. To exercise independent connections, supply an isolated loopback PostgreSQL database URL in `FLIPORDER_TEST_URL` (host `127.0.0.1`) and run `node test/concurrency.mjs`. The test creates a disposable schema, locks the run on a third connection, waits for both confirmation sessions to block, then releases the lock. It checks for one success, one conflict, one event and one step of progress. It drops its schema afterward.

## Frontend credits

CSS 3D transforms and Motion animate the interactive signpost and rehearsal. SVG renders the directions. Lucide supplies icons and the interface uses DM Sans and IBM Plex Mono. Third-party licenses are in [the bundled notices](public/third-party-notices.txt).

## Final deployment

Keep development local and connect the repository to Netlify only when the final build is ready. Connecting a repository or pushing to an already connected production branch can trigger a deploy.

1. Run the local checks above. Review the crew workflow in two tabs.
2. In the intended credit-based Netlify team, import the GitHub repository and select `main`. Keep the project root as the base. The checked-in `netlify.toml` sets the build command, publish directory and functions directory. A static file upload would omit the API.
3. Netlify detects the Database dependency and applies the migration. Verify the database and function in the deploy log. Never commit credentials or put a database URL in the browser bundle.
4. On the final URL, repeat the two-tab check, verify a fresh private window can rehearse without login, and confirm a reload restores progress. Check team usage after the test. Keep production unchanged during judging.

See [Netlify Database setup](https://docs.netlify.com/build/data-and-storage/netlify-database/getting-started/), [database usage](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/) and [Netlify Unwrapped rules](https://www.netlify.com/unwrapped/rules/).
