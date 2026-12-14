import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig, AnimatePresence } from "motion/react";
import {
  ArrowUpRight,
  ArrowLeft,
  Upload,
  FolderOpen,
  Users,
  Download,
  Plus,
  Trash2,
  Undo2,
  Redo2,
  MapPin,
  Route,
  Signpost,
} from "lucide-react";
import { Modal, Runs, Share } from "./Dialogs";
import { useLive, request } from "./live";
import { Mast } from "./Mast";
import { Editor, Import } from "./Editor";
import { Rehearse } from "./Rehearse";
import { blank, clean, fromLayout } from "./layout";
import { validate } from "../shared/venue.mjs";
import "@fontsource-variable/dm-sans";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
const offline = import.meta.env.MODE === "offline";
function read(key, fallback = []) {
  try {
    return JSON.parse(localStorage.getItem("fo:" + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, data) {
  try {
    localStorage.setItem("fo:" + key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
function saved() {
  const library = read("studio", null);
  if (Array.isArray(library))
    return library.filter((d) => d?.id && Array.isArray(d.nodes));
  const old = read("saved");
  return Array.isArray(old)
    ? old.flatMap((d) => {
        try {
          return [fromLayout(validate(d))];
        } catch {
          return [];
        }
      })
    : [];
}
function exportSheet(doc) {
  const quote = (v) =>
    '"' + (/^[=+@-]/.test(v.trim()) ? "'" : "") + v.replaceAll('"', '""') + '"';
  const point = (id) => doc.nodes.find((n) => n.id === id)?.name || "";
  const lines = [
    ["Sign", "Current", "Target"],
    ...doc.nodes
      .filter((n) => n.sign)
      .map((n) => [n.name, point(n.from), point(n.to)]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([lines.map((row) => row.map(quote).join(",")).join("\r\n")], {
      type: "text/csv",
    }),
  );
  a.download = (doc.title || "signs") + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function Brand({ home }) {
  return (
    <button className="brand" aria-label="FlipOrder home" onClick={home}>
      <svg viewBox="0 0 40 40" aria-hidden>
        <path fill="#ff5010" d="M1 4h29l9 8-9 8H1l9-8z" />
        <path fill="currentColor" d="M39 21H10l-9 8 9 8h29l-9-8z" />
      </svg>
      <span>FlipOrder</span>
    </button>
  );
}
function Welcome({ load, open }) {
  return (
    <motion.main
      className="welcome"
      exit={{ opacity: 0, y: -25 }}
      transition={{ duration: 0.22 }}
    >
      <div className="copy">
        <h1>
          {["Every sign.", "In order"].map((t, i) => (
            <span key={t}>
              <motion.span
                initial={{ y: "110%" }}
                animate={{ y: 0 }}
                transition={{
                  duration: 0.75,
                  delay: i * 0.09,
                  ease: [0.17, 0.79, 0.15, 1],
                }}
              >
                {t}
                {i === 1 && <em>.</em>}
              </motion.span>
            </span>
          ))}
        </h1>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.6 }}
        >
          <p>
            Map your venue, catch routing loops and give your crew the right
            order to turn each sign.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => load(blank())}>
              New layout <ArrowUpRight />
            </button>
            <button className="secondary" onClick={() => open("import")}>
              <Upload />
              Import
            </button>
          </div>
        </motion.div>
      </div>
      <Mast />
      <div className="signature">
        <i />
        Wayfinding studio
      </div>
    </motion.main>
  );
}
function App() {
  const [library, save] = useState(saved),
    [doc, put] = useState(null),
    [modal, open] = useState(""),
    [venue, rehearse] = useState(null),
    [busy, work] = useState(false),
    [error, fail] = useState(""),
    [persisted, persist] = useState(true);
  const [past, undo] = useState([]),
    [future, redo] = useState([]),
    [trash, ask] = useState("");
  const [token, connect] = useState(() =>
      offline ? "" : location.hash.slice(1),
    ),
    [sessions, session] = useState(() => read("runs"));
  const live = useLive(token),
    run = live.run;
  const history = (Array.isArray(sessions) ? sessions : []).filter(
    (s) => s?.token && new Date(s.expires) > new Date(),
  );
  const crew = history.find((s) => s.token === token)?.crew;
  const close = () => {
    open("");
    ask("");
  };
  useEffect(() => {
    const hash = () => {
      if (!offline) {
        connect(location.hash.slice(1));
        close();
      }
    };
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);
  function navigate(key = "") {
    if (!offline)
      window.history.pushState(
        null,
        "",
        location.pathname + location.search + (key ? "#" + key : ""),
      );
    connect(key);
    close();
  }
  function home() {
    navigate();
    put(null);
    rehearse(null);
    undo([]);
    redo([]);
  }
  const pending = useRef(null),
    group = useRef(null);
  function flush() {
    if (!pending.current) return;
    clearTimeout(pending.current.timeout);
    persist(write("studio", pending.current.list));
    pending.current = null;
  }
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);
  function store(list) {
    save(list);
    clearTimeout(pending.current?.timeout);
    pending.current = { list, timeout: setTimeout(flush, 160) };
  }
  function update(d) {
    put(d);
    const rest = library.filter((x) => x.id !== d.id);
    store(d.title || d.image || d.nodes.length ? [d, ...rest] : rest);
  }
  function change(next, key) {
    const now = Date.now();
    if (
      !key ||
      group.current?.key !== key ||
      (typeof key === "string" && now - group.current.at > 750)
    )
      undo([...past.slice(-49), doc]);
    group.current = { key, at: now };
    redo([]);
    update({
      ...next,
      order: typeof key === "object" || key === "title" ? doc.order : undefined,
    });
  }
  function load(d) {
    group.current = null;
    navigate();
    undo([]);
    redo([]);
    update(d);
    rehearse(null);
  }
  async function start(sequence) {
    work(true);
    fail("");
    try {
      const data = await request("start", { layout: venue, sequence });
      const list = [
        {
          token: data.token,
          crew: data.crew,
          title: venue.title,
          expires: data.run.expiresAt,
        },
        ...history,
      ].slice(0, 30);
      session(list);
      persist(write("runs", list));
      navigate(data.token);
    } catch (e) {
      fail(e.message);
    } finally {
      work(false);
    }
  }
  const LAND = !token && !doc;
  const edit = doc && !venue && !token;
  return (
    <div className={LAND ? "landing" : "app"}>
      <header>
        <Brand home={home} />
        {LAND ? (
          <nav>
            <button onClick={() => open("help")}>How it works</button>
            {!offline && (
              <button onClick={() => open("runs")}>Crew runs</button>
            )}
            <button className="secondary" onClick={() => open("library")}>
              <FolderOpen />
              My layouts
            </button>
          </nav>
        ) : (
          <>
            <div className="crumb" />
            <button
              className="icon"
              aria-label={venue && !token ? "Edit layout" : "Back to home"}
              onClick={() => (venue && !token ? rehearse(null) : home())}
            >
              <ArrowLeft />
            </button>
            {edit ? (
              <input
                className="title"
                placeholder="Untitled layout"
                aria-label="Layout name"
                value={doc.title}
                maxLength={50}
                onChange={(e) =>
                  change({ ...doc, title: e.target.value }, "title")
                }
              />
            ) : (
              <strong className="title">
                {token ? run?.layout.title || "Crew run" : doc.title}
              </strong>
            )}
            <nav>
              {!token && (
                <small>
                  {persisted ? "Saved locally" : "Storage full · Unsaved"}
                </small>
              )}
              {edit && (
                <>
                  <button
                    className="icon"
                    aria-label="Undo"
                    disabled={!past.length}
                    onClick={() => {
                      group.current = null;
                      redo([doc, ...future]);
                      undo(past.slice(0, -1));
                      update(past.at(-1));
                    }}
                  >
                    <Undo2 />
                  </button>
                  <button
                    className="icon"
                    aria-label="Redo"
                    disabled={!future.length}
                    onClick={() => {
                      group.current = null;
                      undo([...past, doc]);
                      redo(future.slice(1));
                      update(future[0]);
                    }}
                  >
                    <Redo2 />
                  </button>
                </>
              )}
              {!token && (
                <button
                  className="icon"
                  title="Export sign list"
                  aria-label="Export sign list"
                  disabled={!doc.nodes.some((n) => n.sign)}
                  onClick={() => exportSheet(doc)}
                >
                  <Download />
                </button>
              )}
              {crew && (
                <button className="primary" onClick={() => open("share")}>
                  <Users />
                  Invite crew
                </button>
              )}
              {!token && (
                <button
                  className="icon"
                  title="My layouts"
                  aria-label="My layouts"
                  onClick={() => open("library")}
                >
                  <FolderOpen />
                </button>
              )}
            </nav>
          </>
        )}
      </header>
      {!persisted && (
        <div className="storage" role="alert">
          Browser storage unavailable or full. Keep this tab open and export
          your sign list.
        </div>
      )}
      {!LAND && (
        <div
          key={edit ? "draw" : token || "rehearse"}
          className="wipe"
          aria-hidden
        >
          <svg viewBox="0 0 40 40">
            <path
              fill="white"
              d="M1 4h29l9 8-9 8H1l9-8zM39 21H10l-9 8 9 8h29l-9-8z"
            />
          </svg>
        </div>
      )}
      <AnimatePresence mode="wait">
        {LAND ? (
          <Welcome key="home" load={load} open={open} />
        ) : (
          <motion.main
            key={edit ? "edit" : token || "play"}
            className="workspace"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32 }}
          >
            {token && !run ? (
              <section className="loading">
                <p>{live.problem || "Opening crew run…"}</p>
                {live.problem && (
                  <button onClick={live.refresh}>Try again</button>
                )}
              </section>
            ) : edit ? (
              <Editor
                key={doc.id}
                doc={doc}
                change={change}
                inspect={() => {
                  if (!doc.title.trim())
                    document.querySelector("input.title")?.focus();
                  const layout = clean(doc);
                  fail("");
                  rehearse(layout);
                }}
              />
            ) : (
              <Rehearse
                key={token || doc.id}
                doc={doc}
                layout={run?.layout ?? venue}
                live={live}
                busy={busy}
                error={error}
                start={start}
                remember={(order) => update({ ...doc, order })}
              />
            )}
          </motion.main>
        )}
      </AnimatePresence>
      {modal === "import" && <Import load={load} close={close} />}
      {modal === "library" && (
        <Modal title="My layouts" close={close}>
          <p>
            {library.length
              ? "Saved in this browser."
              : "Your maps will appear here as you work."}
          </p>
          {library.map((d) => (
            <div className="row entry" key={d.id}>
              <button className="detail" onClick={() => load(d)}>
                <strong>{d.title || "Untitled layout"}</strong>
                <small>{d.nodes.length} points</small>
              </button>
              {trash === d.id ? (
                <>
                  <button onClick={() => ask("")}>Cancel</button>
                  <button
                    className="danger"
                    onClick={() => {
                      store(library.filter((x) => x !== d));
                      if (doc?.id === d.id) home();
                      ask("");
                    }}
                  >
                    Delete
                  </button>
                </>
              ) : (
                <button
                  aria-label={"Delete " + d.title}
                  className="icon"
                  onClick={() => ask(d.id)}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          ))}
          <div className="actions">
            <button className="primary" onClick={() => load(blank())}>
              <Plus />
              New layout
            </button>
            <button className="secondary" onClick={() => open("import")}>
              <Upload />
              Import
            </button>
          </div>
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="How it works" close={close}>
          {[
            [
              MapPin,
              "Map the venue",
              "Start with an empty canvas or import a floor plan. Mark destinations that will stay open throughout the change.",
            ],
            [
              Signpost,
              "Connect the signs",
              "Name each sign and choose where it points now and where it should point next. A sign can point to another sign.",
            ],
            [
              Route,
              "Test the changeover",
              "Play the order one flip at a time. If a route loops, inspect the path and try a computed order. Check directions on site before moving signs.",
            ],
          ].map(([Icon, h, p]) => (
            <div className="guideitem" key={h}>
              <Icon />
              <div>
                <h3>{h}</h3>
                <p>{p}</p>
              </div>
            </div>
          ))}
          <button className="primary full" onClick={() => load(blank())}>
            New layout <ArrowUpRight />
          </button>
        </Modal>
      )}
      {modal === "runs" && (
        <Runs items={history} open={(s) => navigate(s.token)} close={close} />
      )}
      {modal === "share" && crew && (
        <Share
          url={location.origin + location.pathname + "#" + crew}
          close={close}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);
