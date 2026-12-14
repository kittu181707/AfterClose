import React, { useState, useMemo, useEffect } from "react";
import { motion } from "motion/react";
import {
  Play,
  RotateCcw,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  GripVertical,
  Printer,
  Check,
  Pause,
  TriangleAlert,
  Route,
  Users,
} from "lucide-react";
import { buildPlanner } from "../shared/planner.mjs";
import { Board } from "./Map";
import { Modal, Start } from "./Dialogs";
import { RunPanel } from "./live";
import { fromLayout } from "./layout";
const count = (n) => n.toLocaleString("en-US");
export function Rehearse({ layout, doc, live, start, busy, error, remember }) {
  const run = live.run;
  const solver = useMemo(() => buildPlanner(layout), [layout]);
  const plan = useMemo(() => solver.plan(), [solver]);
  const [order, set] = useState(
    () =>
      run?.sequence ??
      doc?.order ??
      layout.signs.filter((s) => s.from !== s.to).map((s) => s.name),
  );
  const [step, go] = useState(0),
    [auto, play] = useState(false),
    [selected, select] = useState(""),
    [modal, open] = useState(""),
    [over, hover] = useState(-1);
  const seq = run?.sequence ?? order,
    i = run?.progress ?? step,
    replay = solver.replay(seq),
    routes = replay.states[i].routes;
  const bad = routes.filter((r) => r.status !== "open"),
    problem = bad[0],
    finished = i === seq.length,
    active = seq.slice(0, i);
  const safe = replay.firstFailure === null ? seq : plan.order;
  const map = useMemo(
    () =>
      run
        ? fromLayout(layout)
        : {
            ...doc,
            nodes: doc.nodes.map((n) => ({ ...n, name: n.name.trim() })),
          },
    [!!run, layout, doc],
  );
  const focus = routes.find(
    (r) => r.path[0] === map.nodes.find((n) => n.id === selected)?.name,
  );
  const details = (name) => layout.signs.find((s) => s.name === name);
  const close = () => {
    if (!busy) open("");
  };
  function jump(j) {
    go(j);
    play(false);
    select("");
  }
  function sort(next) {
    set(next);
    remember(next);
    jump(0);
  }
  function move(a, b) {
    if (a < 0 || b < 0 || a >= seq.length || b >= seq.length || a === b) return;
    const next = [...seq];
    next.splice(b, 0, ...next.splice(a, 1));
    sort(next);
  }
  function fix() {
    sort(plan.order);
    play(true);
  }
  useEffect(() => {
    if (!auto) return;
    if (problem || finished) {
      play(false);
      return;
    }
    const t = setTimeout(() => go(step + 1), step ? 1350 : 600);
    return () => clearTimeout(t);
  }, [auto, step, !!problem, finished]);
  return (
    <>
      <section className="canvas">
        <Board
          doc={map}
          active={active}
          bad={bad.map((r) => r.path[0])}
          focus={focus?.path}
          selected={selected}
          select={(id) => select(id === selected ? "" : id)}
        />
        <div
          className={"banner " + (problem ? "alarm" : "")}
          aria-live="polite"
        >
          {problem ? <TriangleAlert /> : <Check />}
          <div>
            <strong>
              {problem
                ? "Loop after turning " + seq[i - 1]
                : finished && replay.firstFailure !== null
                  ? "Earlier step creates a loop"
                  : finished
                    ? "All changes complete"
                    : i
                      ? "Turned " + seq[i - 1]
                      : "Current directions"}
            </strong>
            <small>
              {problem
                ? problem.path.join(" → ")
                : focus
                  ? focus.path.join(" → ")
                  : routes.length +
                    " of " +
                    routes.length +
                    " routes connected"}
            </small>
          </div>
        </div>
        {!run && (
          <div className="transport">
            <button title="Reset" aria-label="Reset" onClick={() => jump(0)}>
              <RotateCcw />
            </button>
            <input
              aria-label="Rehearsal step"
              type="range"
              min="0"
              max={seq.length}
              value={i}
              onChange={(e) => jump(+e.target.value)}
            />
            <span>
              {i} / {seq.length}
            </span>
            <button
              aria-label="Next sign"
              disabled={finished}
              onClick={() => jump(i + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </section>
      {run ? (
        <RunPanel live={live} />
      ) : (
        <aside className="inspect">
          <div className="scroll">
            <div className="eyebrow">Rehearsal</div>
            <h2>Flip order</h2>
            <p>
              {problem
                ? "This order sends guests in circles. Move a sign or use the calculated order."
                : finished && replay.firstFailure !== null
                  ? "An earlier step creates a loop. Use the working order to fix it."
                  : finished
                    ? "Review the routes before handing the order to your crew."
                    : "Drag to reorder signs. Test each change before sending your crew."}
            </p>
            {finished && replay.firstFailure === null && (
              <div className="ticketbox">
                <div className="ticket">
                  <div className="micro">Crew sheet / {seq.length} changes</div>
                  <h3>{layout.title}</h3>
                  {seq.map((name, j) => (
                    <div className="cue" key={name}>
                      <span>{String(j + 1).padStart(2, "0")}</span>
                      <b>{name}</b>
                      <ArrowRight />
                      {details(name).to}
                    </div>
                  ))}
                  <button
                    className="primary full"
                    onClick={() => window.print()}
                  >
                    <Printer />
                    Print sign sheets
                  </button>
                </div>
              </div>
            )}
            <div className="sequence">
              {seq.map((name, j) => {
                const sign = details(name);
                return (
                  <motion.div
                    layout="position"
                    key={name}
                    className={
                      "step " +
                      (j === over ? "over " : "") +
                      (j === i - 1 && problem
                        ? "alarm"
                        : j < i
                          ? "done"
                          : j === i
                            ? "next"
                            : "")
                    }
                    draggable={!auto}
                    onDragStart={(e) =>
                      e.dataTransfer.setData(
                        "application/x-fliporder",
                        String(j),
                      )
                    }
                    onDragEnd={() => hover(-1)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      hover(j);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      hover(-1);
                      const k = e.dataTransfer.getData(
                        "application/x-fliporder",
                      );
                      if (k !== "") move(+k, j);
                    }}
                  >
                    <div className="grip">
                      <GripVertical />
                      {j < i ? <Check /> : j + 1}
                    </div>
                    <button className="detail" onClick={() => jump(j + 1)}>
                      <strong>{name}</strong>
                      <small>
                        {sign.from} → {sign.to}
                      </small>
                    </button>
                    <div className="arrows">
                      <button
                        aria-label={"Move " + name + " up"}
                        disabled={!j || auto}
                        onClick={() => move(j, j - 1)}
                      >
                        <ChevronUp />
                      </button>
                      <button
                        aria-label={"Move " + name + " down"}
                        disabled={j === seq.length - 1 || auto}
                        onClick={() => move(j, j + 1)}
                      >
                        <ChevronDown />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
            <p className="counts">
              <strong>{count(plan.valid)}</strong> of {count(plan.total)}{" "}
              {plan.total === 1 ? "order works" : "orders work"} at every step.
            </p>
            <button
              className="link"
              onClick={() => {
                play(false);
                open("paths");
              }}
            >
              <Route />
              Inspect routes
              <ChevronRight />
            </button>
            {(!finished || replay.firstFailure !== null) && (
              <button className="link" onClick={() => window.print()}>
                <Printer />
                Print working order
                <ChevronRight />
              </button>
            )}
          </div>
          <div className="foot">
            {replay.firstFailure !== null && (
              <button
                className={(problem ? "primary" : "secondary") + " full"}
                onClick={fix}
              >
                Use working order <ArrowRight />
              </button>
            )}
            {!problem && (
              <button
                className="primary full"
                onClick={() => {
                  if (finished) jump(0);
                  play(!auto);
                }}
              >
                {auto ? <Pause /> : <Play />}
                {auto
                  ? "Pause"
                  : finished
                    ? "Replay"
                    : i
                      ? "Continue"
                      : "Test order"}
              </button>
            )}
            {import.meta.env.MODE !== "offline" && (
              <button
                className="secondary full"
                onClick={() => {
                  play(false);
                  open("start");
                }}
              >
                <Users />
                Start crew run
              </button>
            )}
          </div>
        </aside>
      )}
      {modal === "paths" && (
        <Modal title="Routes at this step" close={close}>
          {routes.map((r) => (
            <button
              key={r.path[0]}
              className={"link " + (r.status === "loop" ? "danger" : "")}
              onClick={() => {
                select(map.nodes.find((n) => n.name.trim() === r.path[0])?.id);
                close();
              }}
            >
              {r.path.join(" → ")}
              <ChevronRight />
            </button>
          ))}
        </Modal>
      )}
      {modal === "start" && (
        <Start
          close={close}
          busy={busy}
          corrected={replay.firstFailure !== null}
          order={safe}
          error={error}
          submit={() => start(safe)}
        />
      )}
      <div className="printout">
        {safe.map((name, j) => (
          <section key={name}>
            <p>
              FlipOrder / {layout.title} · {j + 1} of {safe.length}
            </p>
            <h2>{details(name).location}</h2>
            <p>
              Replace {name} after confirming the previous changes. Verify the
              physical direction on site.
            </p>
            <h1>To {details(name).to}</h1>
          </section>
        ))}
      </div>
    </>
  );
}
