# FlipOrder

FlipOrder gives event crews a way to move a check-in desk while guests are still arriving. Rehearse which signs to turn first, see where a guest would get stuck, then hand the working sequence to volunteers one step at a time.

![FlipOrder showing how two signs send arriving guests in a loop](docs/rehearsal.png)

Select **Guided demo** in the full app to follow the complete workflow, from a failed rehearsal to a real shared run. Drag the 3D venue to rotate it, switch to **2D view** for a flat map, or use the list and keyboard to move signs. The 2D map also loads if WebGL is unavailable. Reduced motion keeps guests stationary until you opt into movement.

## Try it locally

Use Node.js 22.14 or later and npm. On Windows, open `start-local.cmd` in the extracted project directory. The first launch installs dependencies. Alternatively, run the following commands from the project root.

```sh
npm ci
npm run dev
```

Open the local URL shown by Vite. Keep the terminal open. No Netlify login, API key, hosted database or deploy is needed. Local runs use the official `@netlify/database-dev` emulator in the ignored `.fliporder/` directory. Run one server per checkout.

## See the problem in under a minute

1. Open **Badge pickup** and press **Test order**. Turning A first sends guests from A to B and back. Guests coming from C get stuck too.
2. Press **Fix and replay**. This layout has one working order out of six. Flip C, then B, then A. Every starting point still reaches a desk after each change.
3. Press **Start crew run** and **Start shared run**. Use **Invite crew → Crew view** to open a volunteer tab. In a local demo, both tabs use the same computer. On a deployed site, a volunteer can scan the QR code on a phone.
4. Confirm C in the volunteer tab. Allow five seconds for the coordinator to update or use the refresh icon. Choose **Test duplicate protection**. This resends C with the previous revision. The server rejects the repeat and leaves the next task at B.
5. Pause the run from the volunteer tab. Only the coordinator can resume. Finish B and A, then reload to see the saved activity log.

Try **Edit layout** and set B's target to **East Desk**. Three orders now work. Set B's target to A instead and the editor flags a loop in the target layout. The three example venues provide inputs only. Every count, step, route and rejection is computed from the current data.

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

Each sign points to one next stop before the move and one after it. For every set of flipped signs, the planner follows arrows from every starting point until it reaches a desk, a missing destination or a repeated sign. It memoizes the number of working continuations for each set. With eight changed signs this covers at most 256 sets and 40,320 possible orders. Unchanged signs remain in the routes and require no task.

Both desks must stay staffed. The venue drawing is schematic. A connected route describes the signs at a particular step. It cannot verify sight lines, walking distances, an individual guest's movement during a flip, or whether a volunteer physically turned a sign. Confirm the actual direction on site. Pause and reconcile the signs if conditions differ. This tool is for ordinary event wayfinding only.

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

Three.js renders the venue, Motion animates sign changes and list reordering, and Radix UI handles placement and keyboard focus for the venue picker. Third-party licenses are in [the bundled notices](public/third-party-notices.txt).

## Final deployment

Keep development local and connect the repository to Netlify only when the final build is ready. Connecting a repository or pushing to an already connected production branch can trigger a deploy.

1. Run the local checks above. Review the crew workflow in two tabs.
2. In the intended credit-based Netlify team, import the GitHub repository and select `main`. Keep the project root as the base. The checked-in `netlify.toml` sets the build command, publish directory and functions directory. A static file upload would omit the API.
3. Netlify detects the Database dependency and applies the migration. Verify the database and function in the deploy log. Never commit credentials or put a database URL in the browser bundle.
4. On the final URL, repeat the two-tab check, verify a fresh private window can rehearse without login, and confirm a reload restores progress. Check team usage after the test. Keep production unchanged during judging.

See [Netlify Database setup](https://docs.netlify.com/build/data-and-storage/netlify-database/getting-started/), [database usage](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/) and [Netlify Unwrapped rules](https://www.netlify.com/unwrapped/rules/).
