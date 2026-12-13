import { randomUUID, randomBytes, createHash } from "node:crypto";
import { validate } from "../shared/venue.mjs";
import { buildPlanner } from "../shared/planner.mjs";
const issue = () => randomBytes(24).toString("base64url");
const digest = (key) => createHash("sha256").update(key).digest("hex");
const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
const fail = (message, status = 400) => json({ message }, status);
const isToken = (key) =>
  typeof key === "string" && /^[a-zA-Z0-9_-]{32}$/.test(key);
const actions = ["start", "read", "confirm", "pause", "resume"];
async function record(client, run, action, actor, name) {
  await client.query(
    "INSERT INTO flip_events (run_id, revision, action, actor, sign_name) VALUES ($1,$2,$3,$4,$5)",
    [run.id, run.revision, action, actor, name ?? null],
  );
}
async function present(client, run, role) {
  const { rows } = await client.query(
    "SELECT revision, action, actor, sign_name AS sign, recorded_at AS time FROM flip_events WHERE run_id=$1 ORDER BY revision DESC",
    [run.id],
  );
  return {
    layout: run.layout,
    sequence: run.sequence,
    progress: run.progress,
    revision: run.revision,
    state: run.state,
    events: rows,
    role,
    expiresAt: run.expires_at,
  };
}
async function operate(client, body) {
  const { action, token, revision, sign } = body;
  if (action === "start") {
    let layout;
    try {
      layout = validate(body.layout);
    } catch (e) {
      return fail(e.message);
    }
    const solver = buildPlanner(layout);
    const sequence = body.sequence ?? solver.plan().order;
    try {
      const test = solver.replay(sequence);
      if (!test.complete || test.firstFailure !== null)
        return fail("Rehearse a complete loop-free sequence before starting.");
    } catch {
      return fail("Unknown or repeated sign in the sequence.");
    }
    const owner = issue(),
      crew = issue();
    await client.query("DELETE FROM flip_runs WHERE expires_at <= now()");
    const {
      rows: [run],
    } = await client.query(
      "INSERT INTO flip_runs (id,manager_hash,crew_hash,layout,sequence) VALUES ($1,$2,$3,$4,$5) RETURNING *",
      [
        randomUUID(),
        digest(owner),
        digest(crew),
        JSON.stringify(layout),
        JSON.stringify(sequence),
      ],
    );
    await record(client, run, "start", "coordinator");
    return json(
      { run: await present(client, run, "coordinator"), token: owner, crew },
      201,
    );
  }
  const key = digest(token);
  // Serialize modifications to one run. Reads get a consistent snapshot.
  const {
    rows: [run],
  } = await client.query(
    "SELECT * FROM flip_runs WHERE (manager_hash=$1 OR crew_hash=$1) AND expires_at>now()" +
      (action === "read" ? "" : " FOR UPDATE"),
    [key],
  );
  if (!run) return fail("Run not found or expired. Ask for a fresh link.", 404);
  const role = run.manager_hash === key ? "coordinator" : "crew";
  if (action === "read") return json({ run: await present(client, run, role) });
  if (role === "crew" && action === "resume")
    return fail("Only the coordinator can resume the run.", 403);
  const conflict = async (message) =>
    json({ message, run: await present(client, run, role) }, 409);
  if (revision !== run.revision)
    return conflict(
      "That version is outdated. Nothing was changed. Review the latest task.",
    );
  const task = run.sequence[run.progress];
  if (!task || run.state === "complete")
    return conflict("Every sign has already been confirmed.");
  if (run.state === "paused" && action !== "resume")
    return conflict(
      "This run is paused. Check the signs with the coordinator.",
    );
  if (action === "resume" && run.state !== "paused")
    return conflict("This run is already active.");
  if (action === "confirm") {
    if (task !== sign)
      return conflict("Out of order. The next task is sign " + task + ".");
    const plan = buildPlanner(run.layout).plan(
      run.sequence.slice(0, run.progress),
    );
    if (!plan.choices.includes(task))
      return conflict("This change would break a route. Check the layout.");
  }
  const progress = run.progress + Number(action === "confirm");
  const state =
    action === "pause"
      ? "paused"
      : progress === run.sequence.length
        ? "complete"
        : "active";
  const update = await client.query(
    "UPDATE flip_runs SET progress=$1,state=$2,revision=revision+1 WHERE id=$3 AND revision=$4 RETURNING *",
    [progress, state, run.id, revision],
  );
  if (!update.rows.length) throw Error("Lost revision lock");
  const changed = update.rows[0];
  await record(client, changed, action, role, task);
  return json({ run: await present(client, changed, role) });
}
export async function crewAPI(request, getPool) {
  if (request.method !== "POST") return fail("POST requests only.", 405);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail("Send JSON.", 415);
  if (Number(request.headers.get("content-length")) > 16384)
    return fail("This layout is too large.", 413);
  let body;
  try {
    const data = await request.text();
    if (data.length > 16384) return fail("This layout is too large.", 413);
    body = JSON.parse(data);
  } catch {
    return fail("Invalid JSON.");
  }
  if (!actions.includes(body?.action)) return fail("Unknown operation.");
  if (body.action !== "start" && !isToken(body.token))
    return fail("Invalid run link.", 400);
  let client;
  try {
    client = await getPool().connect();
    await client.query(
      body.action === "read"
        ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY"
        : "BEGIN",
    );
    const response = await operate(client, body);
    await client.query(response.ok ? "COMMIT" : "ROLLBACK");
    return response;
  } catch (e) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    console.error("Crew transaction unavailable", e.code ?? e.name);
    return fail(
      "Could not reach the shared run. Refresh before confirming another sign.",
      503,
    );
  } finally {
    client?.release();
  }
}
