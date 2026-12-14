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
  const [synced, setSynced] = useState(null),
    [dormant, standby] = useState(false);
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
    standby(false);
  };
  async function read(key) {
    try {
      const { run } = await request("read", { token: key });
      if (key === current.current) {
        accept(key, run);
        setSynced(new Date());
        fail("");
      }
    } catch (e) {
      if (key === current.current) fail(e.message);
    }
  }
  useEffect(() => {
    current.current = token;
    setSynced(null);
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
    if (!run || run.state === "complete") return;
    let stopped = false,
      pending = false,
      timer;
    function schedule() {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      const elapsed = Date.now() - tick.current;
      if (elapsed >= 1800000) {
        standby(true);
        return;
      }
      const slow = elapsed >= 90000;
      sleep(slow);
      timer = setTimeout(poll, problem ? 15000 : slow ? 30000 : 5000);
    }
    async function poll() {
      if (stopped || pending || document.hidden) return;
      pending = true;
      await read(token);
      pending = false;
      schedule();
    }
    function wake() {
      clearTimeout(timer);
      if (!document.hidden) {
        touch();
        poll();
      }
    }
    schedule();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [token, run?.state, problem, run?.revision, idle, dormant]);
  async function act(action) {
    if (!run || busy || problem || dormant) return;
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
      setSynced(new Date());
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
    synced,
    dormant,
    notice,
    act,
    refresh: async () => {
      if (dormant) {
        await read(token);
        touch();
      } else {
        touch();
        read(token);
      }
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
  const blocked = busy || Boolean(problem) || live.dormant;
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
      <div className={"sync " + (problem || live.dormant ? "delayed" : "")}>
        <i />
        {live.dormant
          ? "Updates paused"
          : problem
            ? "Reconnecting"
            : done
              ? "Saved"
              : idle
                ? "Every 30s"
                : "Every 5s"}
        {live.synced &&
          " · Synced " +
            live.synced.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
      </div>
      {problem || live.dormant ? (
        <div role="alert" className="warning">
          {live.dormant
            ? "Refresh to continue after 30 minutes of inactivity."
            : problem}
          <button className="textbtn" onClick={refresh}>
            Refresh run
          </button>
        </div>
      ) : null}
      {done ? (
        <div className="success">
          <CheckCircle2 />
          <strong>All changes confirmed</strong>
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
                Compare each sign below with the one on site. Restore any
                mismatched sign to the listed destination. Resume only when all
                match.
              </p>
              <ul className="reconcile">
                {run.layout.signs.map((s) => (
                  <li key={s.name}>
                    <b>{s.name}</b> {s.location} →{" "}
                    {run.sequence.slice(0, run.progress).includes(s.name)
                      ? s.to
                      : s.from}
                  </li>
                ))}
              </ul>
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
