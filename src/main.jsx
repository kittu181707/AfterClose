import React, { useState, useMemo, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ArrowRight,
  Play,
  Pause,
  Plus,
  History,
  Map,
  MapPinned,
  Route,
  SlidersHorizontal,
  HelpCircle,
  Shuffle,
  RotateCcw,
  CheckCircle2,
  TriangleAlert,
  GripVertical,
  ArrowLeft,
  Database,
  Printer,
  Share2,
  ArrowUpRight,
  LoaderCircle,
  Signpost,
  Layers,
  Undo2,
} from "lucide-react";
import { examples } from "./examples";
import { buildPlanner } from "../shared/planner.mjs";
import { validate } from "../shared/venue.mjs";
import { Stage, Walkthrough } from "./Stage";
import * as Popover from "@radix-ui/react-popover";
import { motion, MotionConfig } from "motion/react";
import { CirclePlay } from "lucide-react";
import { Editor, Guide, Start, Share, Runs, Orders, Modal } from "./Dialogs";
import { RunPanel, useLive, request } from "./live";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";

const offline = import.meta.env.MODE === "offline";
function stored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem("fo:" + key)) ?? fallback;
    if (key === "saved") return value.map(validate);
    if (key === "runs")
      return value.filter(
        (r) =>
          typeof r?.token === "string" &&
          typeof r.crew === "string" &&
          typeof r.title === "string",
      );
    return value;
  } catch {
    return fallback;
  }
}
function store(key, data) {
  try {
    localStorage.setItem("fo:" + key, JSON.stringify(data));
  } catch {}
}
const changed = (l) =>
  l.signs.filter((s) => s.from !== s.to).map((s) => s.name);
function initials() {
  try {
    return validate(stored("layout", examples[0]));
  } catch {
    return examples[0];
  }
}
function OrderRow({ sign, i, move, last, canMove, status }) {
  const [over, hover] = useState(false);
  return (
    <motion.div
      layout="position"
      transition={{ type: "spring", stiffness: 360, damping: 32 }}
      className={"signrow " + status + (over ? " over" : "")}
      draggable={canMove}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
      onDragOver={(e) => {
        if (canMove) {
          e.preventDefault();
          hover(true);
        }
      }}
      onDragLeave={() => hover(false)}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        if (canMove) move(Number(e.dataTransfer.getData("text/plain")), i);
      }}
    >
      <GripVertical className="grip" />
      <b className="tag">{sign.name}</b>
      <div className="signtext">
        <strong>{sign.location}</strong>
        <span>
          {sign.from}
          <ArrowRight />
          {sign.to}
        </span>
      </div>
      {canMove ? (
        <div className="move">
          <button
            disabled={!i}
            aria-label={"Move " + sign.name + " up"}
            onClick={() => move(i, i - 1)}
          >
            <ChevronUp />
          </button>
          <button
            disabled={last}
            aria-label={"Move " + sign.name + " down"}
            onClick={() => move(i, i + 1)}
          >
            <ChevronDown />
          </button>
        </div>
      ) : status === "broken" ? (
        <TriangleAlert />
      ) : status === "ready" ? (
        <CheckCircle2 />
      ) : (
        <small className="number">{String(i + 1).padStart(2, "0")}</small>
      )}
    </motion.div>
  );
}
function SignSheets({ order, layout }) {
  return (
    <div className="printout">
      {order.map((id, i) => {
        const row = layout.signs.find((r) => r.name === id);
        return (
          <section key={id}>
            <h2>
              FlipOrder / {layout.title} • {i + 1} of {order.length}
            </h2>
            <p>
              Replace sign {id} at {row.location}{" "}
              {i
                ? "after the preceding step is confirmed"
                : "to start the move"}
              . Check the actual direction before posting.
            </p>
            <div className="poster">
              <span>{id}</span>
              <b>{layout.title}</b>
              <strong>To {row.to}</strong>
            </div>
          </section>
        );
      })}
    </div>
  );
}
function App() {
  const [tour, setTour] = useState(false);
  const [layout, put] = useState(initials),
    [order, reorder] = useState(() => changed(layout)),
    [step, go] = useState(0),
    [auto, play] = useState(false);
  const [menu, show] = useState(false),
    [modal, open] = useState(""),
    [focus, highlight] = useState(null);
  const [busy, working] = useState(false),
    [error, fail] = useState("");
  const [token, connect] = useState(() =>
      offline ? "" : location.hash.slice(1),
    ),
    [sessions, session] = useState(() => stored("runs", []));

  const live = useLive(token);
  const run = live.run,
    venue = run?.layout ?? layout,
    seq = run?.sequence ?? order,
    stage = run?.progress ?? step;
  const solver = useMemo(() => buildPlanner(venue), [venue]),
    plan = solver.plan();
  const results = solver.replay(seq),
    routes = results.states[stage].routes;
  const broken = routes.filter((r) => r.status !== "open"),
    problem = broken[0];
  const finished = seq.length === stage,
    changedIDs = seq.slice(0, stage);
  const loop = problem?.path.slice(problem.path.indexOf(problem.path.at(-1)));
  const history = (Array.isArray(sessions) ? sessions : []).filter(
    (s) => new Date(s.expires) > new Date(),
  );
  const crew = history.find((s) => s.token === token)?.crew;

  const moveTo = (i) => {
    play(false);
    highlight(null);
    go(i);
  };
  function setOrder(ids) {
    moveTo(0);
    reorder(ids);
  }
  function launch(v) {
    setTour(false);
    put(v);
    store("layout", v);
    setOrder(changed(v));
    open("");
    show(false);
  }
  function navigate(key = "") {
    if (!key) setTour(false);
    if (key) location.hash = key;
    else if (!offline && location.hash)
      window.history.pushState(null, "", location.pathname);
    connect(key);
    open("");
    show(false);
    setOrder(changed(layout));
  }
  useEffect(() => {
    const onHash = () => {
      if (offline) return;
      connect(location.hash.slice(1));
      play(false);
      open("");
      highlight(null);
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
    };
  }, []);
  useEffect(() => {
    if (!auto) return;
    if (problem || finished) {
      play(false);
      return;
    }
    const timer = setTimeout(() => go(step + 1), step ? 1250 : 300);
    return () => clearTimeout(timer);
  }, [auto, step, Boolean(problem), finished]);
  function move(from, to) {
    if (!Number.isInteger(from) || !order[from] || !order[to]) return;
    const ids = [...order];
    ids.splice(to, 0, ...ids.splice(from, 1));
    setOrder(ids);
  }
  function flip(id) {
    if (changedIDs.includes(id)) {
      moveTo(seq.indexOf(id));
      return;
    }
    if (problem) return;
    const next = seq.filter((n) => n !== id);
    next.splice(step, 0, id);
    reorder(next);
    moveTo(step + 1);
  }
  function guide() {
    setOrder(plan.order);
    play(true);
  }
  const goodOrder = results.firstFailure === null ? seq : plan.order;
  function showModal(k) {
    fail("");
    play(false);
    show(false);
    open(offline && ["start", "runs"].includes(k) ? "offline" : k);
  }
  const close = () => {
    if (!busy) open("");
  };
  async function start() {
    working(true);
    fail("");
    try {
      const data = await request("start", { layout, sequence: goodOrder });
      const items = [
        {
          token: data.token,
          crew: data.crew,
          expires: data.run.expiresAt,
          title: layout.title,
        },
        ...history,
      ].slice(0, 30);
      session(items);
      store("runs", items);
      navigate(data.token);
    } catch (e) {
      fail(e.message);
    } finally {
      working(false);
    }
  }
  const tabs = (
    <nav>
      <button className={!token ? "active" : ""} onClick={() => navigate()}>
        <Map />
        Planner
      </button>
      <button
        onClick={() => showModal("runs")}
        className={token ? "active" : ""}
      >
        <History />
        {offline ? "Offline preview" : "Runs"}
      </button>
    </nav>
  );
  const canEdit = !auto && stage === 0;
  const targetDesks = [
    ...new Set(results.states.at(-1).routes.map((p) => p.path.at(-1))),
  ];
  const oldDesks = [
    ...new Set(results.states[0].routes.map((p) => p.path.at(-1))),
  ];
  const subtitle =
    oldDesks.length === 1 &&
    targetDesks.length === 1 &&
    oldDesks[0] !== targetDesks[0] ? (
      <>
        Redirect guests from <b>{oldDesks[0]}</b> to <b>{targetDesks[0]}</b>.
        Turn the wrong sign first and they’ll walk in circles.
      </>
    ) : (
      <>
        Change {seq.length} sign{seq.length === 1 ? "" : "s"} while keeping a
        route to an open desk.
      </>
    );
  const state = run
    ? run.state === "complete"
      ? "Run complete"
      : run.state === "paused"
        ? "Run paused"
        : "Live run"
    : problem
      ? "Loop detected"
      : finished
        ? "Rehearsal complete"
        : auto
          ? "Testing order"
          : stage
            ? "Rehearsal paused"
            : "Rehearsal";
  return (
    <>
      <header>
        <div className="shell top">
          <button className="brand" onClick={() => navigate()}>
            <img src="/mark.svg" width="34" alt="" />
            FlipOrder
          </button>
          {tabs}
          <div className="tools">
            <button
              className="plain help"
              onClick={() => showModal("help")}
              aria-label="How it works"
            >
              <HelpCircle />
              <span>How it works</span>
            </button>
            <button
              className="secondary new"
              onClick={() => {
                navigate();
                showModal("new");
              }}
            >
              <Plus />
              New layout
            </button>
          </div>
        </div>
      </header>
      {token && !run ? (
        <main className="shell loading">
          {live.problem ? (
            <>
              <p>{live.problem}</p>
              <button className="secondary" onClick={live.refresh}>
                Try again
              </button>
              <button className="textbtn" onClick={() => navigate()}>
                Back to planner
              </button>
            </>
          ) : (
            <>
              <LoaderCircle className="spin" /> Opening shared run…
            </>
          )}
        </main>
      ) : (
        <main className="shell">
          {!run && (
            <section className="heading">
              <div>
                <h1>
                  Move the desk. <span>Keep guests moving.</span>
                </h1>
                <p>{subtitle}</p>
              </div>
              {!tour && (
                <button
                  className="tourstart"
                  onClick={() => {
                    put(examples[0]);
                    setOrder(changed(examples[0]));
                    setTour(true);
                  }}
                >
                  <CirclePlay />
                  Guided demo
                </button>
              )}
            </section>
          )}
          {tour && (!run || run.role === "coordinator") && (
            <Walkthrough
              offline={offline}
              run={run}
              live={live}
              available={crew}
              open={showModal}
              exit={() => setTour(false)}
              problem={problem}
              stage={stage}
              finished={finished}
              auto={auto}
              plan={plan}
              fix={guide}
              test={() => play(true)}
            />
          )}
          <section className={"intro " + (run ? "inrun" : "")}>
            <div>
              {run && (
                <button className="textbtn back" onClick={() => navigate()}>
                  <ArrowLeft />
                  Back to planner
                </button>
              )}
              <div className="layoutmenu">
                {run ? (
                  <div className="layoutname">
                    <h1>{venue.title}</h1>
                    <span className="pill">{run.role}</span>
                  </div>
                ) : (
                  <Popover.Root open={menu} onOpenChange={show}>
                    <Popover.Trigger asChild>
                      <button className="layoutname" aria-expanded={menu}>
                        <MapPinned />
                        <span>{venue.title}</span>
                        <ChevronDown />
                      </button>
                    </Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Content
                        align="start"
                        sideOffset={6}
                        className="popup"
                        aria-label="Select layout"
                      >
                        <div className="micro">Sample venues</div>
                        {examples.map((e) => (
                          <button key={e.title} onClick={() => launch(e)}>
                            <MapPinned />
                            <span>
                              {e.title}
                              <small>{e.signs.length} signs</small>
                            </span>
                          </button>
                        ))}
                        {stored("saved", []).length > 0 && (
                          <div className="micro">Your layouts</div>
                        )}
                        {stored("saved", []).map((e) => (
                          <button key={e.title} onClick={() => launch(e)}>
                            <Map />
                            <span>
                              {e.title}
                              <small>{e.signs.length} signs</small>
                            </span>
                          </button>
                        ))}
                      </Popover.Content>
                    </Popover.Portal>
                  </Popover.Root>
                )}
              </div>
              {run && (
                <p>Verify the sign on site before confirming each step.</p>
              )}
            </div>
            <div className="actions">
              {run ? (
                <>
                  <button className="secondary" onClick={() => window.print()}>
                    <Printer />
                    Print signs
                  </button>
                  {crew && (
                    <button
                      className="primary"
                      onClick={() => showModal("share")}
                    >
                      <Share2 />
                      Invite crew
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    className="secondary"
                    onClick={() => showModal("edit")}
                  >
                    <SlidersHorizontal />
                    Edit layout
                  </button>
                  <button
                    className="primary"
                    onClick={() => showModal("start")}
                  >
                    <Signpost />
                    Start crew run
                    <ArrowUpRight />
                  </button>
                </>
              )}
            </div>
          </section>
          <div className="workspace">
            <div className="board panel">
              <Stage
                layout={venue}
                routes={routes}
                flipped={changedIDs}
                active={run ? seq[stage] : stage ? seq[stage - 1] : null}
                obscured={Boolean(modal)}
                onFlip={run || auto ? undefined : flip}
                mode={state}
                focus={focus}
                header={
                  <span className="mapbadge">
                    <Layers />
                    {venue.signs.length} signs · {venue.openDesks.length} desks
                  </span>
                }
              />
              <div className={"timeline " + (problem ? "isbad" : "")}>
                <div className="health" role="status">
                  <div className="health-icon">
                    {problem ? <TriangleAlert /> : <CheckCircle2 />}
                  </div>
                  <div>
                    <strong>
                      {problem
                        ? loop.join(" → ") + " loop"
                        : finished
                          ? "All signs updated"
                          : routes.length +
                            " of " +
                            routes.length +
                            " routes connected"}
                    </strong>
                    <p>
                      {problem
                        ? broken.length +
                          " of " +
                          routes.length +
                          " starting points lead into this loop."
                        : run
                          ? run.state === "complete"
                            ? "The final routes are connected."
                            : "Showing the last confirmed layout."
                          : finished
                            ? "Every step kept the routes connected."
                            : stage
                              ? "Every sign still leads to an open desk."
                              : "Click a sign to flip it, or test the order."}
                    </p>
                  </div>
                </div>
                {!run && (
                  <div className="playback">
                    <button
                      aria-label="Reset rehearsal"
                      title="Reset rehearsal"
                      disabled={!stage && !auto}
                      onClick={() => moveTo(0)}
                      className="icon"
                    >
                      <RotateCcw />
                    </button>
                    <div className="steps">
                      {results.states.map((s, i) => (
                        <button
                          key={i}
                          aria-label={i ? "Step " + i : "Initial state"}
                          title={i ? "Step " + i : "Initial state"}
                          disabled={i > (results.firstFailure ?? seq.length)}
                          className={stage === i ? "current" : ""}
                          onClick={() => moveTo(i)}
                        >
                          {i || "Start"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            {run ? (
              <RunPanel live={live} />
            ) : (
              <aside className="panel right">
                <div className="row">
                  <h2>Flip order</h2>
                  <span className="counter">
                    {stage} / {seq.length}
                  </span>
                </div>
                <p className="rightcopy">
                  {problem
                    ? "This order sends guests back and forth."
                    : finished
                      ? "This sequence works at every step."
                      : auto
                        ? "Checking the routes after each change…"
                        : stage
                          ? "Continue the rehearsal or go back to start."
                          : "Drag signs or use the arrows to reorder."}
                </p>
                <div className="sequence">
                  {seq.map((id, i) => (
                    <OrderRow
                      key={id}
                      sign={venue.signs.find((s) => s.name === id)}
                      move={move}
                      last={i === seq.length - 1}
                      canMove={canEdit}
                      i={i}
                      status={
                        problem && stage === i + 1
                          ? "broken"
                          : i < stage
                            ? "ready"
                            : ""
                      }
                    />
                  ))}
                </div>
                <div className="panelactions">
                  {problem ? (
                    <>
                      <button className="primary full" onClick={guide}>
                        <Shuffle />
                        Fix and replay
                      </button>
                      <button
                        className="secondary full"
                        onClick={() => moveTo(stage - 1)}
                      >
                        <Undo2 />
                        Undo last flip
                      </button>
                    </>
                  ) : finished ? (
                    <>
                      <button
                        className="primary full"
                        onClick={() => showModal("start")}
                      >
                        <Signpost />
                        Start crew run
                      </button>
                      <button
                        className="secondary full"
                        onClick={() => moveTo(0)}
                      >
                        <RotateCcw />
                        Reset rehearsal
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="primary full"
                        onClick={() => play(!auto)}
                      >
                        {auto ? <Pause /> : <Play fill="currentColor" />}
                        {auto
                          ? "Pause test"
                          : stage
                            ? "Continue test"
                            : "Test order"}
                      </button>
                      <button
                        className="secondary full"
                        disabled={auto}
                        onClick={guide}
                      >
                        <Route />
                        Find working order
                      </button>
                    </>
                  )}
                </div>
                <button className="insight" onClick={() => showModal("orders")}>
                  <span>
                    <b>
                      {plan.valid.toLocaleString()} of{" "}
                      {plan.total.toLocaleString()}
                    </b>{" "}
                    {plan.total === 1
                      ? "order avoids loops"
                      : "orders avoid loops"}
                  </span>
                  <ChevronRight />
                </button>
              </aside>
            )}
          </div>
          <section className="inspector panel">
            <div className="row">
              <h2>
                <Route />
                Route inspector
              </h2>
              <button className="plain" onClick={() => window.print()}>
                <Printer />
                Print signs
              </button>
            </div>
            <div className="routegrid">
              {routes.map((r, i) => (
                <button
                  key={i}
                  className={
                    "path " +
                    (r.status !== "open" ? "isbad " : "") +
                    (focus === r.path[0] ? "picked" : "")
                  }
                  aria-pressed={r.path[0] === focus}
                  onClick={() =>
                    highlight(focus === r.path[0] ? null : r.path[0])
                  }
                >
                  <div>
                    <span>{venue.signs[i].location}</span>
                    {r.status === "open" ? <CheckCircle2 /> : <TriangleAlert />}
                  </div>
                  <span className="traces">
                    {r.path.map((n, j) => (
                      <React.Fragment key={j}>
                        {j > 0 && <ArrowRight />}
                        <b>{n}</b>
                      </React.Fragment>
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </section>
          <footer>
            <span>
              <Database />
              {offline
                ? "Offline rehearsal"
                : import.meta.env.DEV
                  ? "Netlify Database · Local"
                  : "Netlify Database"}
              {run ? " · v" + run.revision : ""}
            </span>
            <span>
              {run
                ? "Private link · 24-hour access"
                : "Rehearsals stay on this device"}
            </span>
          </footer>
          <SignSheets order={goodOrder} layout={venue} />
        </main>
      )}
      {modal === "offline" && (
        <Modal title="Offline rehearsal" close={close}>
          <p>
            This file works without a connection. You can edit a venue, test the
            order and print sign sheets.
          </p>
          <p>
            Shared runs use Netlify Database. For a local demo, extract the
            project ZIP, run <b>start-local.cmd</b> on Windows and open the crew
            link in another tab.
          </p>
          <button className="primary full" onClick={close}>
            Back to rehearsal
          </button>
        </Modal>
      )}
      {modal === "help" && <Guide close={close} />}
      {(modal === "edit" || modal === "new") && (
        <Editor
          layout={layout}
          create={modal === "new"}
          close={close}
          save={(v) => {
            store(
              "saved",
              [
                v,
                ...stored("saved", []).filter((l) => l.title !== v.title),
              ].slice(0, 20),
            );
            launch(v);
          }}
        />
      )}
      {modal === "orders" && (
        <Orders
          solver={solver}
          choose={(v) => {
            setOrder(v);
            close();
          }}
          close={close}
        />
      )}
      {modal === "start" && (
        <Start
          close={close}
          busy={busy}
          error={error}
          corrected={results.firstFailure !== null}
          order={goodOrder}
          submit={start}
        />
      )}
      {modal === "share" && crew && (
        <Share
          close={close}
          url={location.origin + location.pathname + "#" + crew}
        />
      )}
      {modal === "runs" && (
        <Runs
          items={history}
          close={close}
          open={(item) => navigate(item.token)}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);
