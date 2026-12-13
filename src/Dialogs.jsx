import React, { useState, useRef, useEffect } from "react";
import {
  Plus,
  X,
  Trash2,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Route,
  Shuffle,
  Flag,
  ArrowUpRight,
  Database,
  Users,
  Clock,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { validate } from "../shared/venue.mjs";

export function Modal({ title, close, children, wide = false }) {
  const dialog = useRef();
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="dialoginner">
        <div className="dialoghead">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function toRows(venue) {
  const items = venue.signs.map((s) => s.name);
  const lookup = (n) =>
    items.includes(n)
      ? String(items.indexOf(n))
      : venue.openDesks[0] === n
        ? "west"
        : "east";
  return venue.signs.map((s, i) => ({
    ...s,
    id: String(i),
    from: lookup(s.from),
    to: lookup(s.to),
  }));
}
export function Editor({ layout, create, save, close }) {
  const [title, setTitle] = useState(create ? "" : layout.title);
  const [desks, setDesks] = useState(
    create ? ["Desk 1", "Desk 2"] : layout.openDesks,
  );
  const [rows, update] = useState(() =>
    create
      ? [{ id: "0", name: "A", location: "", from: "west", to: "east" }]
      : toRows(layout),
  );
  const [error, fail] = useState("");
  const refs = [
    { id: "west", name: desks[0] },
    ...rows,
    { id: "east", name: desks[1] },
  ];
  function change(row, key, value) {
    update(rows.map((r) => (r.id === row.id ? { ...r, [key]: value } : r)));
    fail("");
  }
  function add() {
    const name = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ").find(
      (n) => !rows.some((r) => r.name === n),
    );
    update([
      ...rows,
      {
        name,
        id: String(Math.max(...rows.map((r) => +r.id)) + 1),
        location: "",
        from: "west",
        to: "east",
      },
    ]);
  }
  function submit(e) {
    e.preventDefault();
    const ref = (k) => refs.find((r) => r.id === k)?.name;
    try {
      save(
        validate({
          title,
          openDesks: desks,
          signs: rows.map(({ name, location, from, to }) => ({
            name,
            location,
            from: ref(from),
            to: ref(to),
          })),
        }),
      );
    } catch (err) {
      fail(err.message);
    }
  }
  return (
    <Modal title={create ? "New layout" : "Edit layout"} close={close} wide>
      <form onSubmit={submit}>
        <p>
          Set the next stop each sign points to, before and after the move. Both
          desks must stay open throughout.
        </p>
        <div className="fields">
          <label>
            Layout name
            <input
              value={title}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Demo day registration"
              maxLength={50}
            />
          </label>
          {desks.map((d, i) => (
            <label key={i}>
              {i ? "Right desk" : "Left desk"}
              <input
                value={d}
                required
                maxLength={22}
                onChange={(e) =>
                  setDesks(desks.map((v, j) => (j === i ? e.target.value : v)))
                }
              />
            </label>
          ))}
        </div>
        <h3>
          Direction signs <small>{rows.length} / 8</small>
        </h3>
        <div className="edits">
          {rows.map((r) => (
            <div className="editrow" key={r.id}>
              <label>
                Sign
                <input
                  required
                  value={r.name}
                  maxLength={4}
                  onChange={(e) => change(r, "name", e.target.value)}
                />
              </label>
              <label>
                Location
                <input
                  required
                  value={r.location}
                  placeholder="e.g. Atrium"
                  maxLength={32}
                  onChange={(e) => change(r, "location", e.target.value)}
                />
              </label>
              {["from", "to"].map((field) => (
                <label key={field}>
                  {field === "from" ? "Current" : "Target"}
                  <select
                    required
                    value={refs.some((a) => a.id === r[field]) ? r[field] : ""}
                    onChange={(e) => change(r, field, e.target.value)}
                  >
                    <option value="">Choose…</option>
                    {refs
                      .filter((a) => a.id !== r.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name || "Unnamed"}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
              <button
                className="icon"
                type="button"
                aria-label={"Remove " + r.name}
                disabled={rows.length === 1}
                onClick={() => update(rows.filter((v) => v !== r))}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
        <button
          className="textbtn"
          type="button"
          disabled={rows.length === 8}
          onClick={add}
        >
          <Plus /> Add sign
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="dialogfoot">
          <span>Layouts stay on this device until you start a run.</span>
          <button type="submit" className="primary">
            <Check />
            Save layout
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function Guide({ close }) {
  return (
    <Modal title="How FlipOrder works" close={close}>
      <p>
        Change directional signs at an open venue without leaving a gap in the
        route to a desk.
      </p>
      {[
        [
          Route,
          "Rehearse the move",
          "Select a sign on the map or run the proposed order. Red signs point guests in circles. Undo a step to see where the loop began.",
        ],
        [
          Shuffle,
          "Find a working sequence",
          "The planner checks every route after every flip. Use an order that keeps each starting point connected to an open desk.",
        ],
        [
          Users,
          "Coordinate the crew",
          "Start a shared run, then scan the crew QR or confirm each step yourself. Pause if the actual signs differ. Only a coordinator can resume.",
        ],
      ].map(([Icon, label, body]) => (
        <div className="guideitem" key={label}>
          <Icon />
          <div>
            <h3>{label}</h3>
            <p>{body}</p>
          </div>
        </div>
      ))}
      <div className="note">
        The venue is a schematic. Both desks must remain available. Verify the
        paths in person. For event directions only.
      </div>
      <button className="primary full" onClick={close}>
        Got it
      </button>
    </Modal>
  );
}
export function Start({ close, corrected, order, submit, busy, error }) {
  return (
    <Modal title="Start a crew run" close={close}>
      <p>
        Give your volunteers one shared order. Each confirmation unlocks the
        next sign.
      </p>
      {corrected && (
        <div className="note">
          Your draft creates a loop. This run will use the working order below.
        </div>
      )}
      <div className="orderchips">
        {order.map((s, i) => (
          <React.Fragment key={s}>
            {i > 0 && <ArrowRight />}
            <b>{s}</b>
          </React.Fragment>
        ))}
      </div>
      <div className="guideitem">
        <Database />
        <div>
          <h3>
            {import.meta.env.DEV
              ? "Local Netlify Database"
              : "Netlify Database"}
          </h3>
          <p>
            The layout and timestamped confirmations are available for 24 hours.
            Expired runs are cleared on the next run creation. Use location
            labels only, without personal details.
          </p>
        </div>
      </div>
      <p>
        Anyone with the crew link can confirm signs or pause. Share it only with
        your team.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary full" disabled={busy} onClick={submit}>
        {busy ? "Opening run…" : "Start shared run"} <ArrowRight />
      </button>
    </Modal>
  );
}
export function Share({ url, close }) {
  const [copied, copy] = useState(false);
  const ref = useRef();
  return (
    <Modal title="Invite your crew" close={close}>
      <p>
        Scan or send the private link. Volunteers can confirm the next sign and
        pause the run.
      </p>
      <div className="qr">
        <QRCodeSVG value={url} size={172} marginSize={2} />
      </div>
      <input
        ref={ref}
        readOnly
        aria-label="Crew link"
        value={url}
        onClick={() => ref.current.select()}
      />
      {["localhost", "127.0.0.1"].includes(location.hostname) && (
        <p>Local preview. Use another tab on this computer.</p>
      )}
      <div className="actions">
        <button
          className="secondary"
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
        >
          Crew view
          <ArrowUpRight />
        </button>
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              copy(true);
            } catch {
              ref.current.select();
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </Modal>
  );
}
export function Runs({ items, close, open }) {
  return (
    <Modal title="Recent runs" close={close}>
      <p>
        Coordinator sessions started on this browser. Each link lasts 24 hours.
      </p>
      {items.length === 0 ? (
        <div className="note">
          No recent runs. Rehearse a layout and start a crew run to see it here.
        </div>
      ) : (
        items.map((item) => (
          <button
            className="runlink"
            key={item.token}
            onClick={() => open(item)}
          >
            <Clock />
            <span>
              <b>{item.title}</b>
              <small>Expires {new Date(item.expires).toLocaleString()}</small>
            </span>
            <ChevronRight />
          </button>
        ))
      )}
    </Modal>
  );
}
export function Orders({ solver, choose, close }) {
  const ids = solver.plan().order;
  const [filter, setFilter] = useState("all");
  const [limit, limitTo] = useState(12);
  const outcomes = React.useMemo(() => {
    // Per-order rows for inspection. Reuse prefix results and avoid storing full route traces.
    const output = [];
    function walk(prefix, left, failure) {
      if (!left.length) {
        output.push({ prefix, failure });
        return;
      }
      for (const name of left) {
        const next = [...prefix, name];
        const problem =
          failure || solver.snapshot(next).find((r) => r.status !== "open");
        walk(
          next,
          left.filter((n) => n !== name),
          failure || (problem && { at: next.length, path: problem.path }),
        );
      }
    }
    walk([], ids, null);
    return output;
  }, [solver]);
  const list = outcomes.filter(
    (o) => filter === "all" || (filter === "good" ? !o.failure : o.failure),
  );
  return (
    <Modal title="Sequence comparison" close={close} wide>
      <p>
        Each order is checked after every sign change. Choose a row to rehearse
        it.
      </p>
      <div className="filters">
        {[
          ["all", "All orders"],
          ["good", "Loop-free"],
          ["bad", "With loops"],
        ].map(([id, s]) => (
          <button
            className={filter === id ? "selected" : ""}
            key={id}
            onClick={() => {
              setFilter(id);
              limitTo(12);
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {list.slice(0, limit).map(({ prefix, failure }) => (
        <button
          className="compare"
          key={JSON.stringify(prefix)}
          onClick={() => choose(prefix)}
        >
          <b>{prefix.join(" → ")}</b>
          <span className={failure ? "danger" : "ok"}>
            {failure
              ? "Step " + failure.at + " · " + failure.path.join(" → ")
              : "All routes connected"}
          </span>
          <ChevronRight />
        </button>
      ))}
      {list.length === 0 && <p>No matching sequences.</p>}
      {limit < list.length && (
        <button className="textbtn" onClick={() => limitTo(limit + 24)}>
          Show more ({list.length - limit} remaining)
        </button>
      )}
    </Modal>
  );
}
