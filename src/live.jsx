import React, { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Pause,
  Play,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

export async function request(action, fields = {}) {
  const response = await fetch("/api/crew", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, action }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 409 && data.run) return { ...data, conflict: true };
  if (!response.ok || !data.run)
    throw Error(
      data.message ||
        (response.status === 429
          ? "Too many requests. Please wait one minute."
          : "Unable to reach the shared run. Please refresh."),
    );
  return data;
}
export function useLive(token) {
  const [snapshot, set] = useState(null),
    [problem, fail] = useState(""),
    [busy, working] = useState(false),
    [idle, sleep] = useState(false);
  const [notice, tell] = useState("");
  const current = useRef(null),
    tick = useRef(Date.now());
  const accept = (key, next) => {
    if (current.current === key)
      set((old) =>
        old?.key === key && old.run.revision > next.revision
          ? old
          : { key, run: next },
      );
  };
  const run = token && snapshot?.key === token ? snapshot.run : null;
  const touch = () => {
    tick.current = Date.now();
    sleep(false);
  };
  async function read(key) {
    try {
      const { run } = await request("read", { token: key });
      if (key === current.current) {
        accept(key, run);
        fail("");
      }
    } catch (e) {
      if (key === current.current) fail(e.message);
    }
  }
  useEffect(() => {
    current.current = token;
    fail("");
    tell("");
    touch();
    if (token) read(token);
    else set(null);
    return () => {
      current.current = null;
    };
  }, [token]);
  useEffect(() => {
    if (!run || run.state === "complete" || problem || idle) return;
    let pending = false;
    const timer = setInterval(async () => {
      if (Date.now() - tick.current > 90000) {
        sleep(true);
        return;
      }
      if (pending || document.hidden) return;
      pending = true;
      await read(token);
      pending = false;
    }, 5000);
    const focus = () => {
      if (!document.hidden && Date.now() - tick.current < 90000) read(token);
    };
    document.addEventListener("visibilitychange", focus);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [token, run?.state, problem, idle]);
  async function act(action) {
    if (!run || busy) return;
    working(true);
    tell("");
    touch();
    const stale = action === "retry";
    const last = run.events.find((e) => e.action === "confirm");
    try {
      const data = await request(stale ? "confirm" : action, {
        token,
        sign: stale ? last.sign : run.sequence[run.progress],
        revision: stale ? last.revision - 1 : run.revision,
      });
      if (current.current !== token) return;
      accept(token, data.run);
      if (data.conflict)
        tell(
          stale
            ? "Duplicate rejected by the database transaction. No second confirmation was recorded."
            : data.message,
        );
      fail("");
    } catch (e) {
      fail(e.message);
    } finally {
      working(false);
    }
  }
  return {
    run,
    problem,
    busy,
    idle,
    notice,
    act,
    refresh: () => {
      touch();
      read(token);
      tell("");
    },
  };
}
export function RunPanel({ live }) {
  const { run, act, busy, problem, idle, notice, refresh } = live;
  const done = run.state === "complete",
    paused = run.state === "paused",
    admin = run.role === "coordinator";
  const name = run.sequence[run.progress],
    sign = run.layout.signs.find((s) => s.name === name);
  const blocked = busy || Boolean(problem) || idle;
  return (
    <aside className="panel right live">
      <div className="row">
        <h2>
          {done ? "Run complete" : paused ? "Run paused" : "Crew checklist"}
        </h2>
        <button
          className="icon"
          aria-label="Refresh"
          title="Refresh"
          onClick={refresh}
        >
          <RefreshCw />
        </button>
      </div>
      <div className="flexlabel">
        {run.progress} of {run.sequence.length} signs confirmed
      </div>
      <div className="progress">
        {run.sequence.map((v, i) => (
          <span key={v} className={i < run.progress ? "filled" : ""} />
        ))}
      </div>
      {problem || idle ? (
        <div role="alert" className="warning">
          {problem || "Updates paused after 90 seconds of inactivity."}
          <button className="textbtn" onClick={refresh}>
            Refresh run
          </button>
        </div>
      ) : null}
      {done ? (
        <div className="success">
          <CheckCircle2 />
          <strong>Every sign is in place</strong>
          <p>
            Walk the route to check it on site before retiring the old desk.
          </p>
        </div>
      ) : (
        <>
          <div className="task">
            <div className="micro">{paused ? "ON HOLD" : "CURRENT TASK"}</div>
            <h3>
              <b>{sign.name}</b>
              {sign.location}
            </h3>
            <div className="destinations">
              {sign.from} <ArrowRight /> <strong>{sign.to}</strong>
            </div>
          </div>
          {paused ? (
            <>
              <p>
                Check the venue against the confirmed layout before resuming.
              </p>
              {admin ? (
                <button
                  className="primary full"
                  disabled={blocked}
                  onClick={() => act("resume")}
                >
                  <Play />
                  Layout verified · Resume
                </button>
              ) : (
                <p>Waiting for the coordinator to resume.</p>
              )}
            </>
          ) : (
            <>
              <button
                className="primary full"
                disabled={blocked}
                onClick={() => act("confirm")}
              >
                <Check />
                {busy ? "Saving…" : "Confirm sign " + name + " flipped"}
              </button>
              <button
                disabled={blocked}
                className="textbtn full"
                onClick={() => act("pause")}
              >
                <Pause />
                Pause run
              </button>
            </>
          )}
        </>
      )}
      {notice && (
        <div className="note" role="status">
          {notice}
        </div>
      )}
      <div className="activity">
        <div className="row">
          <h3>Activity log</h3>
          <span className="micro">V{run.revision}</span>
        </div>
        {run.events.map((e) => (
          <div className="event" key={e.revision}>
            <span>
              {
                {
                  start: "Run opened",
                  confirm: "Sign " + e.sign + " confirmed",
                  pause: "Run paused",
                  resume: "Run resumed",
                }[e.action]
              }
              <small>{e.actor}</small>
            </span>
            <time>
              {new Date(e.time).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </time>
          </div>
        ))}
      </div>
      {admin && run.progress > 0 && (
        <button
          className="textbtn"
          disabled={blocked}
          onClick={() => act("retry")}
          title="Send the last confirmation again with its original version"
        >
          <ShieldCheck />
          Test duplicate protection
        </button>
      )}
    </aside>
  );
}
