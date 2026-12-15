import { gatewayStatus, assessed } from "./verdict";
import Today from "./Today";
import { visitSnapshot } from "./visits";
import { forgetExpired } from "./brief";
import Modal from "./Modal";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig, motion } from "motion/react";
import {
  Github,
  ArrowUpRight,
  ArrowRight,
  Plus,
  X,
  FolderOpen,
  Rotate3D,
  LockKeyhole,
  Link2,
  RefreshCw,
  LoaderCircle,
  ChevronDown,
  ArrowLeft,
  Trash2,
} from "lucide-react";
import { copy } from "./clipboard";
import Inbox from "./Inbox";
import "@fontsource-variable/dm-sans";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";

const read = (name, empty) => {
  try {
    return JSON.parse(localStorage.getItem("ac:" + name)) ?? empty;
  } catch {
    return empty;
  }
};
const save = (name, data) => {
  try {
    localStorage.setItem("ac:" + name, JSON.stringify(data));
  } catch {}
};
export const getLink = (token) =>
  location.origin + location.pathname + "#" + token;

async function request(body) {
  const r = await fetch("/api/inbox", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(80000),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.repo)
    throw Object.assign(
      Error(
        data?.message ||
          (r.status === 429
            ? "Too many requests. Wait a minute, then try again."
            : "Could not reach the inbox service. Retry in a moment."),
      ),
      { status: r.status },
    );
  return data;
}
function Sculpture({ busy }) {
  const controller = useRef();
  const [opened, toggle] = useState(false);
  const [ready, setReady] = useState(false);
  const flip = () => toggle((was) => !was);
  useEffect(() => {
    controller.current?.change(opened, busy);
  }, [opened, busy, ready]);
  const ref = useRef();
  useEffect(() => {
    let stop,
      active = true;
    const el = ref.current;
    import("./sculpture")
      .then((m) => {
        if (active) {
          controller.current = m.mount(el, flip);
          stop = controller.current.dispose;
          setReady(true);
          el.classList.add("ready");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  return (
    <div className="art">
      <div className="engine" ref={ref} aria-hidden="true">
        <img className="reserve" src="/inbox.svg" alt="" />
      </div>
      {ready && (
        <button className="rotate" onClick={flip} aria-pressed={opened}>
          <Rotate3D />
          {opened ? "Close tray" : "Open tray"}
        </button>
      )}
    </div>
  );
}
function Landing({ open, load, busy, error, history, visit }) {
  const [input, type] = useState(""),
    [elapsed, wait] = useState(0);
  useEffect(() => {
    if (!busy) {
      wait(0);
      return;
    }
    const begin = Date.now();
    const t = setInterval(
      () => wait(Math.floor((Date.now() - begin) / 1000)),
      1000,
    );
    return () => clearInterval(t);
  }, [busy]);
  return (
    <main className="landing">
      <div className="intro">
        <h1>
          {["Issue closed.", "Problem solved"].map((t, i) => (
            <span className="cut" key={t}>
              <motion.span
                initial={{ y: "110%" }}
                animate={{ y: 0 }}
                transition={{
                  duration: 0.8,
                  delay: i * 0.09,
                  ease: [0.16, 0.87, 0.22, 1],
                }}
              >
                {t}
                {i === 1 && <em>?</em>}
              </motion.span>
            </span>
          ))}
        </h1>
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.24, duration: 0.55 }}
        >
          <p>
            See which closed GitHub issues still get bug reports. Review the
            replies with your team and decide what to reopen.
          </p>
          <form
            className="launch"
            onSubmit={(e) => {
              e.preventDefault();
              load(input);
            }}
          >
            <Github />
            <input
              aria-label="Public GitHub repository or issue URL"
              placeholder="owner/repo or closed issue URL"
              required
              value={input}
              onChange={(e) => type(e.target.value)}
              maxLength={240}
              disabled={busy}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck="false"
            />
            <button className="black" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle className="spin" />
                  Scanning
                </>
              ) : (
                <>
                  Scan <ArrowRight />
                </>
              )}
            </button>
          </form>
          {busy ? (
            <div className="scanning" role="status">
              <span aria-hidden="true">{elapsed}s · </span>
              {elapsed < 8
                ? "Checking for replies after closure…"
                : "Waiting for scan results. A fresh scan can take up to a minute."}
            </div>
          ) : error ? (
            <div role="alert">{error}</div>
          ) : (
            <div className="caption">
              <LockKeyhole /> Public repositories and closed issues · Read-only
            </div>
          )}
          {!!history.length && !busy && (
            <button className="resume" onClick={() => visit(history[0].token)}>
              Resume last workspace
              <ArrowRight />
            </button>
          )}
        </motion.div>
      </div>
      <Sculpture busy={busy} />
      <footer>
        <span className="mono">
          <i />
          GitHub issue monitor
        </span>
        <button onClick={() => open("privacy")}>
          Data & privacy <ArrowUpRight />
        </button>
      </footer>
    </main>
  );
}
function Digest({ digest, busy, saveDigest, error, test }) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  async function update(value) {
    setMessage("");
    if (await saveDigest(value)) {
      setUrl("");
      setMessage(value === null ? "Digest removed" : "Digest saved");
    }
  }
  return (
    <form
      className="digest"
      onSubmit={(e) => {
        e.preventDefault();
        update(url.trim());
      }}
    >
      <h3>Morning digest</h3>
      <p>
        The daily job at 07:30 IST sends changed verdicts and public issue links
        to Slack or Discord. Anyone with the workspace link can manage delivery.
      </p>
      {digest ? (
        <div className="row">
          <strong>{digest.service} connected</strong>
          {digest.testedAt && (
            <small>
              Test confirmed · {new Date(digest.testedAt).toLocaleString()}
            </small>
          )}
          {digest.deliveredAt && (
            <small>
              Last digest delivered ·{" "}
              {new Date(digest.deliveredAt).toLocaleString()}
            </small>
          )}
          <button
            className="outline"
            type="button"
            disabled={busy}
            onClick={async () => {
              setMessage("");
              if (await test())
                setMessage("Test message sent to " + digest.service + ".");
            }}
          >
            Send test message
          </button>
          <button
            type="button"
            className="outline"
            disabled={busy}
            onClick={() => update(null)}
          >
            Remove
          </button>
        </div>
      ) : (
        <>
          <input
            type="password"
            aria-label="Webhook URL"
            placeholder="Slack or Discord webhook URL"
            autoComplete="off"
            maxLength={512}
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button className="outline" disabled={busy || !url.trim()}>
            Save digest
          </button>
        </>
      )}
      {digest?.failed && (
        <p role="alert">Last delivery failed. Check your webhook.</p>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        message && <small role="status">{message}</small>
      )}
    </form>
  );
}
function Share({ token }) {
  const [done, set] = useState("");
  const url = getLink(token);
  return (
    <>
      <p>
        Anyone with this link can read and update your team’s reviews. Share it
        only with teammates.
      </p>
      <input
        readOnly
        aria-label="Workspace link"
        value={url}
        onFocus={(e) => e.target.select()}
      />
      <button
        className="black"
        onClick={async () =>
          set(
            (await copy(url)) ? "Copied" : "Select the link above and copy it",
          )
        }
      >
        <Link2 />
        {done || "Copy workspace link"}
      </button>
    </>
  );
}
function App() {
  const [token, connect] = useState(location.hash.slice(1)),
    [data, set] = useState(null),
    [busy, start] = useState(""),
    [error, fail] = useState(""),
    [modal, open] = useState(""),
    [history, store] = useState(() => read("workspaces", [])),
    [name, rename] = useState(() => read("name", ""));
  const [toast, tell] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => tell(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  const previous = useRef(null),
    priorVisit = useRef(null);
  const version = useRef(0),
    timer = useRef(),
    skip = useRef(null),
    current = useRef(token);
  function visit(id = "") {
    open("");
    fail("");
    tell("");
    start("");
    version.current++;
    if (location.hash.slice(1) !== id)
      window.history.pushState(null, "", id ? "#" + id : location.pathname);
    set(null);
    current.current = id;
    connect(id);
  }
  useEffect(() => {
    const back = () => visit(location.hash.slice(1));
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  function remember(list) {
    store(list);
    save("workspaces", list);
  }
  async function run(action, params = {}, quiet = false) {
    if (!quiet) {
      start(action);
      fail("");
    }
    const id = ++version.current;
    try {
      const result = await request({ action, token, ...params });
      if (id !== version.current) return false;
      if (action === "create") {
        skip.current = result.token;
        current.current = result.token;
        window.history.pushState(null, "", "#" + result.token);
        connect(result.token);
      }
      if (action === "create" || (action === "read" && !quiet)) {
        const key = result.token || token;
        priorVisit.current = history.find((x) => x.token === key);
        previous.current = priorVisit.current?.lastScan;
        remember(
          [
            {
              name: result.repo + (result.focus ? " #" + result.focus : ""),
              token: key,
              ...visitSnapshot(result, priorVisit.current),
            },
            ...history.filter((x) => x.token !== key),
          ].slice(0, 16),
        );
      }
      if (action !== "create" && (action !== "read" || quiet)) {
        store((rooms) => {
          if (!rooms.some((r) => r.token === token)) return rooms;
          const saved = rooms.map((r) =>
            r.token === token ? { ...r, ...visitSnapshot(result, r) } : r,
          );
          save("workspaces", saved);
          return saved;
        });
      }
      set(result);
      if (!quiet) fail(result.error || "");
      else
        fail((previous) =>
          previous.startsWith("Sync interrupted") ? "" : previous,
        );
      if (action === "decide")
        tell(
          {
            reviewed: "Moved to Reviewed",
            claimed: "Moved to Claimed",
            open: "Returned to Inbox",
            snoozed: "Moved to Later for 24 hours",
          }[params.status],
        );
      if (action === "assess") {
        const pending = result.items.filter((i) => !assessed(i)).length;
        tell(
          gatewayStatus(result.verdictGateway, true) +
            " " +
            pending +
            " remaining.",
        );
      }
      if (action === "refresh" && !result.error)
        tell(
          result.scannedAt === data?.scannedAt
            ? "Showing the most recent scan"
            : "Scan updated",
        );
      return true;
    } catch (e) {
      if (id !== version.current) return false;
      if (action === "finish" && e.status === 409) {
        tell(
          "Another reviewer started the assessment. Results will sync here.",
        );
        return false;
      }
      if (token && e.status === 404 && action !== "create") {
        remember(forgetExpired(history, token));
        window.history.replaceState(null, "", location.pathname);
        visit();
        fail(e.message + " Start a new scan.");
        return false;
      }
      if (!quiet)
        fail(
          e.name === "TimeoutError"
            ? "This scan timed out. Retry in a moment."
            : e.message,
        );
      else if (current.current)
        fail("Sync interrupted. Check your connection and refresh.");
      if (e.status === 409 && action === "decide") {
        start("");
        run("read", {}, true);
      }
      return false;
    } finally {
      if (!quiet && id === version.current) start("");
    }
  }
  useEffect(() => {
    if (token) {
      if (skip.current === token) {
        skip.current = null;
        return;
      }
      run("read");
    }
  }, [token]);
  useEffect(() => {
    if (!token || busy || !data) return;
    // Keep live edits visible without holding a database awake for abandoned tabs.
    const idleAfter = 120000;
    let activity = Date.now();
    const tick = () => {
      if (!document.hidden && Date.now() - activity < idleAfter)
        run("read", {}, true);
    };
    const wake = () => {
      const idle = Date.now() - activity >= idleAfter;
      activity = Date.now();
      if (idle) tick();
    };
    const visible = () => {
      if (!document.hidden) {
        activity = Date.now();
        tick();
      }
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    for (const event of events)
      window.addEventListener(event, wake, { passive: true });
    timer.current = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer.current);
      document.removeEventListener("visibilitychange", visible);
      for (const event of events) window.removeEventListener(event, wake);
    };
  }, [token, busy, !!data]);
  useEffect(() => {
    if (
      token &&
      data &&
      !data.pendingAI &&
      Date.now() > Date.parse(data.nextScan) &&
      !busy &&
      !error
    )
      run("refresh");
  }, [token, data?.nextScan]);
  // Read-only Today never mounts this workspace flow. Reopening an interrupted
  // first scan can safely finish it under the same source lease.
  useEffect(() => {
    if (token && data?.pendingAI && !busy && !error) run("finish");
  }, [token, data?.pendingAI]);
  const close = () => open("");
  const home = () => visit();
  return (
    <div className={token ? "studio" : "home"}>
      <header>
        <button className="brand" aria-label="AfterClose home" onClick={home}>
          <img alt="" src="/mark.svg" />
          <span>AfterClose</span>
        </button>
        {token && data && (
          <button
            className="switch"
            aria-label={
              "Switch workspace, " +
              data.repo +
              (data.focus ? " #" + data.focus : "")
            }
            onClick={() => open("rooms")}
          >
            <Github />
            <span>
              {data.repo}
              {data.focus && " #" + data.focus}
            </span>
            <ChevronDown />
          </button>
        )}
        <nav>
          {history.length > 0 && (!token || data) && (
            <button className="todayButton" onClick={() => open("today")}>
              Today
            </button>
          )}
          {!token ? (
            <>
              <button className="howButton" onClick={() => open("how")}>
                How it works
              </button>
              <button className="outline" onClick={() => open("rooms")}>
                <FolderOpen />
                Workspaces
              </button>
            </>
          ) : data ? (
            <>
              <button
                className="icon refresh"
                title="Refresh workspace"
                aria-label="Refresh workspace"
                disabled={!!busy}
                onClick={() => run("refresh")}
              >
                <RefreshCw className={busy ? "spin" : ""} />
              </button>
              <button className="black" onClick={() => open("share")}>
                <Link2 />
                Share
              </button>
            </>
          ) : (
            <button onClick={home}>
              <ArrowLeft />
              Home
            </button>
          )}
        </nav>
      </header>
      {!token ? (
        <Landing
          open={open}
          load={(repo) => {
            const existing = history.find(
              (h) =>
                h.name.replace(" #", "#") ===
                repo
                  .trim()
                  .toLowerCase()
                  .replace(/^https:\/\/github\.com\//, "")
                  .replace(/\/issues\/(\d+)\/?(?:#issuecomment-\d+)?$/, "#$1")
                  .replace(/\/$/, "")
                  .replace(/\.git$/, ""),
            );
            if (existing) visit(existing.token);
            else run("create", { repo, progressive: true });
          }}
          busy={!!busy}
          error={error}
          history={history}
          visit={visit}
        />
      ) : !data ? (
        <div className="opening" role="status">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button className="outline" onClick={() => run("read")}>
                Retry
              </button>
            </>
          ) : (
            <>
              <LoaderCircle className="spin" />
              Opening workspace…
            </>
          )}
        </div>
      ) : (
        <>
          {error && (
            <div className="notice" role="alert">
              {error}
              <button onClick={() => fail("")} aria-label="Dismiss">
                <X />
              </button>
            </div>
          )}
          <Inbox
            finish={() => run("finish")}
            assessMore={() => run("assess")}
            assessing={busy === "assess"}
            priorVisit={priorVisit.current}
            previous={previous.current}
            key={token}
            data={data}
            busy={!!busy}
            open={open}
            name={name}
            decide={async (fields) => {
              rename(fields.actor);
              save("name", fields.actor);
              return run("decide", fields);
            }}
          />
        </>
      )}
      {toast && (
        <div role="status" className="toast">
          <span />
          {toast}
        </div>
      )}
      {modal === "today" && (
        <Today
          rooms={history.map((r) =>
            r.token === token && priorVisit.current ? priorVisit.current : r,
          )}
          request={request}
          close={close}
          visit={(id) => (id === token ? close() : visit(id))}
          forget={(id) => remember(forgetExpired(history, id))}
        />
      )}
      {modal === "rooms" && (
        <Modal title="Workspaces" close={close}>
          <p>
            Recent review links on this browser. Removing a link only clears it
            from this list.
          </p>
          {history.length > 0 && (
            <button className="outline" onClick={() => open("today")}>
              Today across workspaces
            </button>
          )}
          {history.map((item) => (
            <div className="row room" key={item.token}>
              <button
                onClick={() =>
                  item.token === token ? close() : visit(item.token)
                }
              >
                <Github />
                {item.name}
              </button>
              <button
                className="icon"
                aria-label={"Forget " + item.name}
                onClick={() =>
                  remember(history.filter((x) => x.token !== item.token))
                }
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <button className="black" onClick={home}>
            <Plus />
            Scan a repository
          </button>
          <button onClick={() => open("privacy")}>Data & privacy</button>
        </Modal>
      )}
      {modal === "share" && (
        <Modal title="Invite your team" close={close}>
          <Share token={token} />
          <Digest
            digest={data.digest}
            test={() => run("testDigest")}
            busy={!!busy}
            error={error}
            saveDigest={(destination) => run("digest", { destination })}
          />
        </Modal>
      )}
      {modal === "how" && (
        <Modal title="How it works" close={close}>
          {[
            [
              "Start with GitHub",
              "Paste a public repository or a closed issue link. We look for new replies after closure and skip bot accounts.",
            ],
            [
              "Read the evidence",
              "Check the verdict against linked replies and release dates. A verified quote shows what someone said. You decide whether to reopen.",
            ],
            [
              "Review together",
              "Share the workspace. Claim work, leave a note or mark it reviewed. New evidence returns to the inbox. Nothing is posted to GitHub.",
            ],
          ].map(([h, p], i) => (
            <section className="how" key={h}>
              <b>0{i + 1}</b>
              <div>
                <h3>{h}</h3>
                <p>{p}</p>
              </div>
            </section>
          ))}
          <button
            className="black"
            onClick={() => {
              close();
              document.querySelector(".launch input")?.focus();
            }}
          >
            Start a scan <ArrowRight />
          </button>
        </Modal>
      )}
      {modal === "privacy" && (
        <Modal title="Data & privacy" close={close}>
          <p>
            We read public GitHub metadata and comments. Issue titles and
            cleaned comment excerpts may go through Netlify AI Gateway to
            classify evidence. No private repositories or GitHub write
            permissions.
          </p>
          <p>
            Netlify Database shares public scans across workspaces for 20
            minutes. Verified AI assessments are reused until the evidence
            changes. Display names, notes and decisions are visible to anyone
            with your workspace link. Optional webhook URLs are stored
            server-side and never displayed after saving. Use an alias and keep
            sensitive information out of notes.
          </p>
          <p>
            Inactive workspaces expire after 30 days during scheduled cleanup.
            Recent links and your display name stay in this browser. Clear
            browser site data to forget them.
          </p>
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);
