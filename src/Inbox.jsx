import {
  reopenNote,
  issueUrl as base,
  replyUrl as href,
  releaseUrl as baseRelease,
} from "./reopen";
import {
  verdictLabel,
  sources,
  summary,
  assessed,
  types,
  leadReply,
  description,
  gatewayStatus,
} from "./verdict";
import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  ArrowUpRight,
  RotateCcw,
  Paperclip,
  CircleCheck,
  MessageCircleQuestion,
  Activity,
  Users,
  MessagesSquare,
  GitMerge,
  Sun,
  Layers,
  Database,
  Sparkles,
  Github,
  ArrowLeft,
  Clock3,
  Sunrise,
  Search,
  SlidersHorizontal,
  UserRound,
  Check,
  ChevronDown,
  Copy,
  History,
  ExternalLink,
  Info,
  Plus,
  MessageSquare,
  GitFork,
  X,
  Undo2,
} from "lucide-react";
import { Timeline, Coverage } from "./Timeline.jsx";
import { CatchUp } from "./Today";
import { inQueue } from "./visits";
import { motion } from "motion/react";
import Modal from "./Modal";
import { briefItems, firstPeriod, sampleCounts } from "./brief";
import { copy } from "./clipboard";
const states = {
  open: "Inbox",
  claimed: "Claimed",
  snoozed: "Later",
  reviewed: "Reviewed",
};
const day = (s) =>
  new Date(s).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const time = (s) =>
  new Date(s).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const external = { target: "_blank", rel: "noopener noreferrer" };
const ago = (s) => {
  const minutes = Math.max(0, (Date.now() - Date.parse(s)) / 60000);
  return minutes < 1
    ? "Now"
    : minutes < 60
      ? Math.floor(minutes) + "m"
      : minutes < 1440
        ? Math.floor(minutes / 60) + "h"
        : minutes < 43200
          ? Math.floor(minutes / 1440) + "d"
          : day(s);
};
const symbols = {
  report: RotateCcw,
  evidence: Paperclip,
  confirmed: CircleCheck,
  request: MessageCircleQuestion,
  other: MessageSquare,
};
function previewText(item) {
  const reply = leadReply(item);
  const text = item.verdict?.citations?.[0]?.quote || reply.quote || reply.body;
  if (text.length <= 128) return text;
  return text.slice(0, 125).replace(/\s+\S*$/, "") + "…";
}
function Tag({ value }) {
  const Icon = symbols[value] || MessageSquare;
  return (
    <span className={"tag " + value}>
      <Icon />
      {types[value]}
    </span>
  );
}
function VerdictTag({ item }) {
  if (!assessed(item))
    return (
      <span className="replyLabel">
        <Tag value={leadReply(item)?.kind || "other"} />{" "}
        <small>Reply label</small>
      </span>
    );
  const value = item.verdict?.value;
  const tone =
    value === "still_broken"
      ? "report"
      : value === "holding"
        ? "confirmed"
        : "other";
  const Icon = value === "unclear" ? MessageCircleQuestion : symbols[tone];
  return (
    <span className={"tag " + tone}>
      <Icon />
      {verdictLabel(item.verdict)}
    </span>
  );
}
function Outcome({ item }) {
  if (!assessed(item))
    return (
      <section className="outcome" aria-label="Reply summary">
        <p>{summary(item)}</p>
      </section>
    );
  const v = item.verdict;
  return (
    <section className="outcome" aria-label="Closure verdict">
      <div className="row">
        <strong>Did closing it settle the issue?</strong>
        {v?.source === "gateway" && (
          <small className="gatewayCredit">
            <Sparkles /> Netlify AI Gateway
          </small>
        )}
      </div>
      <p>{summary(item)}</p>
      {sources(item).map((c) => (
        <a key={c.key} href={href(item.repo, c)} {...external}>
          <span>
            “{c.quote}”{" "}
            <small>
              · @{c.author} · {day(c.at)}
            </small>
          </span>
          <ArrowUpRight />
        </a>
      ))}
    </section>
  );
}
function Chart({ item, active, pick }) {
  const [hover, set] = useState(null);
  const start = Math.min(...item.threads.map((t) => Date.parse(t.closed)));
  const finish = Date.parse(item.latest);
  // Group simultaneous responses, retaining every source for keyboard and touch.
  const labelDate = day(start) === day(finish) ? time : day;
  const bins = Array.from({ length: 32 }, () => []);
  for (const reply of item.replies) {
    const bin = Math.min(
      bins.length - 1,
      Math.floor(
        (bins.length * (Date.parse(reply.at) - start)) /
          Math.max(1, finish - start),
      ),
    );
    bins[Math.max(0, bin)].push(reply);
  }
  const max = Math.max(...bins.map((b) => b.length), 1);
  const bucket =
    hover !== null
      ? bins[hover]
      : bins.find((b) => b.some((r) => r.id === active?.id));
  const marker = bucket?.[0];
  return (
    <div className="chart">
      <div className="row chartHeading">
        <span>
          <Activity />
          Reply activity
        </span>
        <span aria-live="polite">
          {marker
            ? bucket.length +
              " " +
              (bucket.length === 1 ? "reply" : "replies") +
              " · " +
              time(marker.at)
            : item.replies.length +
              " " +
              (item.replies.length === 1 ? "reply" : "replies") +
              " shown"}
        </span>
      </div>
      <div className="plot">
        {bins.map((bin, i) => {
          if (!bin.length) return <div className="tick" key={i} />;
          const label =
            bin.length +
            " " +
            (bin.length === 1 ? "reply" : "replies") +
            " ending " +
            time(bin[0].at);
          return (
            <button
              key={i}
              className={"bar " + (bucket === bin ? "highlight" : "")}
              aria-label={label}
              onMouseEnter={() => set(i)}
              onMouseLeave={() => set(null)}
              onFocus={() => set(i)}
              onBlur={() => set(null)}
              onClick={() => pick(bin[0])}
            >
              <span
                style={{
                  height: 24 + (76 * bin.length) / max + "%",
                  animationDelay: i * 9 + "ms",
                }}
              >
                {Object.keys(types).map((k) => {
                  const count = bin.filter((c) => c.kind === k).length;
                  return count ? (
                    <i key={k} className={k} style={{ flex: count }} />
                  ) : null;
                })}
              </span>
            </button>
          );
        })}
      </div>
      <div className="row dates">
        <span>Closed · {labelDate(start)}</span>
        <span>{labelDate(finish)}</span>
      </div>
    </div>
  );
}
function Evidence({ item }) {
  const [filter, show] = useState("all"),
    [mark, select] = useState(null),
    [copied, notify] = useState("");
  const rows = item.replies.filter(
    (c) => filter === "all" || c.kind === filter,
  );
  const { count, authors, partial } = sampleCounts(item);

  function pick(c) {
    show("all");
    select(c);
    requestAnimationFrame(() =>
      document.getElementById("r" + c.id)?.scrollIntoView({ block: "center" }),
    );
  }
  const summary = [
    item.title,
    base(item.repo, item.id),
    ...item.replies
      .slice(0, 4)
      .map(
        (c) =>
          types[c.kind] +
          " · " +
          day(c.at) +
          " — " +
          (c.quote || c.body.slice(0, 160)) +
          " " +
          href(item.repo, c),
      ),
  ].join("\n\n");
  return (
    <>
      <div className="reportPanel">
        <div className="metrics">
          <span>
            <MessagesSquare />
            <strong>{count}</strong> follow-up{count === 1 ? "" : "s"}
          </span>
          <span>
            <Users />
            <strong>{authors}</strong> {authors === 1 ? "author" : "authors"}
          </span>
          <span>
            <GitMerge />
            <strong>{item.threads.length}</strong> thread
            {item.threads.length === 1 ? "" : "s"}
          </span>
          <button
            className="small"
            title={copied || "Copy brief"}
            aria-label={copied || "Copy brief"}
            onClick={async () =>
              notify((await copy(summary)) ? "Copied" : "Copy manually")
            }
          >
            {copied === "Copied" ? <Check /> : <Copy />}
            {copied || "Copy brief"}
          </button>
        </div>
        {copied === "Copy manually" && (
          <textarea
            aria-label="Evidence brief"
            readOnly
            value={summary}
            onFocus={(e) => e.target.select()}
          />
        )}
        <Chart item={item} active={mark} pick={pick} />
      </div>
      <div className="relatives">
        {item.threads.map((t) => (
          <div key={t.id} className="thread">
            <a href={base(item.repo, t.id)} {...external}>
              #{t.id} · {t.reason.replaceAll("_", " ")} · {day(t.closed)}{" "}
              <ArrowUpRight />
            </a>
            {t.reference && (
              <a
                href={base(item.repo, t.id) + "#issuecomment-" + t.reference}
                {...external}
              >
                <GitFork />
                Linked to #{t.parent}
              </a>
            )}
            {t.sampled && <span>Some replies are omitted.</span>}
            {t.stale && <span>Showing earlier replies.</span>}
          </div>
        ))}
      </div>
      {item.missing && (
        <p>Referenced issue outside this scan. Showing the linked thread.</p>
      )}
      <div className="row evidenceTitle" tabIndex={-1}>
        <h3>
          Evidence <small>{rows.length}</small>
        </h3>
        <select
          aria-label="Filter evidence"
          value={filter}
          onChange={(e) => show(e.target.value)}
        >
          <option value="all">All replies</option>
          {item.topics.map((t) => (
            <option key={t} value={t}>
              {types[t]}
            </option>
          ))}
        </select>
      </div>
      {partial && (
        <p className="muted">
          Counts cover the replies shown here, up to 24 per thread.
        </p>
      )}
      {rows.map((c) => {
        const ix = c.quote ? c.body.indexOf(c.quote) : -1;
        return (
          <article
            key={c.id}
            id={"r" + c.id}
            className={mark?.id === c.id ? "highlight" : ""}
            onClick={() => select(c)}
          >
            <div className="row">
              <strong className="byline">
                <span
                  aria-hidden="true"
                  style={{
                    "--hue":
                      (c.author.charCodeAt(0) * 23 + c.author.length * 29) %
                      360,
                  }}
                >
                  {c.author.slice(0, 2).toUpperCase()}
                </span>
                @{c.author}
              </strong>
              <a href={href(item.repo, c)} {...external}>
                #{c.issue} · {day(c.at)} <ArrowUpRight />
              </a>
            </div>
            <p>
              {ix < 0 ? (
                c.body
              ) : (
                <>
                  {c.body.slice(0, ix)}
                  <mark>{c.quote}</mark>
                  {c.body.slice(ix + c.quote.length)}
                </>
              )}
            </p>
            {c.releases?.map((r) => (
              <a
                key={r.tag}
                className="version"
                href={baseRelease(item.repo, r.tag)}
                {...external}
              >
                {c.kind === "report" ? "Reported on" : "Mentions"} v{r.version},
                released after this issue closed <ArrowUpRight />
              </a>
            ))}
            <div className="row">
              <Tag value={c.kind} />
              <small>
                {c.source === "gateway"
                  ? "AI Gateway · matched excerpt"
                  : "Rule-based"}
              </small>
            </div>
          </article>
        );
      })}
      <p className="muted end">
        Labels describe user reports. Open the original comment to verify
        context before acting.
      </p>
    </>
  );
}
function CopyNote({ item }) {
  const [result, set] = useState("");
  const text = reopenNote(item);
  return (
    <>
      <button
        className="outline copyNote"
        type="button"
        onClick={async () =>
          set((await copy(text)) ? "Copied" : "Select and copy below")
        }
      >
        {result === "Copied" ? <Check /> : <Copy />}
        {result || "Copy reopen note"}
      </button>
      {result === "Select and copy below" && (
        <textarea
          aria-label="Reopen note"
          rows={6}
          readOnly
          value={text}
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  );
}
function Related({ data, item }) {
  const pairs = data.pairs?.filter((pair) =>
    pair.some((x) => x.id === item.id),
  );
  if (!pairs?.length) return null;
  return pairs.map((pair) => (
    <section key={pair.map((s) => s.id).join("-")} className="outcome related">
      <h3>Possible duplicate</h3>
      <p>
        AI Gateway found a similar symptom. Review both threads before deciding.
      </p>
      {pair.map((side) => {
        const topic = data.items.find((i) => i.id === side.id);
        const reply = topic?.replies.find((c) => c.key === side.key);
        return reply ? (
          <a key={side.id} href={href(item.repo, reply)} {...external}>
            <span>
              <b>#{side.id}</b> · “{side.quote}”
            </span>
            <ArrowUpRight />
          </a>
        ) : null;
      })}
    </section>
  ));
}
function ScanDetails({ data, close, privacy }) {
  const replies = data.items.flatMap((i) => i.replies);
  const labeled = replies.filter((c) => c.source === "gateway").length;
  const verdicts = data.items.filter(assessed).length;
  const recorded = data.items.reduce(
    (n, i) => n + (i.verdictHistory?.length || 0),
    0,
  );
  return (
    <Modal title="Scan details" close={close}>
      <section className="scanSection">
        <h3>
          <Github /> GitHub · {data.githubAccess || "Public data"}
        </h3>
        <b>
          {data.checked} {data.checked === 1 ? "issue" : "issues"} checked ·{" "}
          {data.inspected} {data.inspected === 1 ? "thread" : "threads"} read
        </b>
        <p>
          Scanned {time(data.scannedAt)}. Scans refresh at most every 20
          minutes. We skip bots and empty replies and sample long threads.
        </p>
      </section>
      <section className="scanSection">
        <h3>
          <Sparkles /> Netlify AI Gateway
        </h3>
        <b>
          {verdicts} of {data.items.length} assessed · {labeled} of{" "}
          {replies.length} replies with a verified AI excerpt
        </b>
        <p>
          {data.items.length ? (
            <>
              {gatewayStatus(data.gateway)}{" "}
              {gatewayStatus(data.verdictGateway, true)}
            </>
          ) : (
            "No replies to assess."
          )}{" "}
          Replies without a verified excerpt use rules.
        </p>
      </section>
      <section className="scanSection">
        <h3>
          <Database /> Netlify Database
        </h3>
        <b>
          {recorded} saved {recorded === 1 ? "assessment" : "assessments"} for
          these investigations
        </b>
        <p>
          Reviews stay in this workspace. Active tabs check for team changes
          every 30 seconds and pause after two idle minutes.
        </p>
      </section>
      <div className="shortcutLine">
        <kbd>J</kbd>
        <kbd>K</kbd> Move between issues <kbd>/</kbd> Search
      </div>
      <button className="small" onClick={privacy}>
        Data & privacy <ArrowUpRight />
      </button>
    </Modal>
  );
}

function Investigation({ data, item, decide, name, busy, back }) {
  const [draft, setDraft] = useState(null),
    [actor, type] = useState(name),
    [note, edit] = useState(""),
    [log, expand] = useState(false);
  const action = draft?.status;
  function act(status) {
    setDraft(
      status
        ? { status, topic: item.id, stamp: item.stamp, revision: item.revision }
        : null,
    );
  }
  const stale =
    draft && (draft.stamp !== item.stamp || draft.revision !== item.revision);
  const panel = useRef();
  const [section, setSection] = useState(0);
  function jump(n) {
    const view = panel.current;
    const target = view.querySelector(
      ["#issue-heading", ".timeline", ".evidenceTitle"][n],
    );
    if (!target) return;
    target.focus({ preventScroll: true });
    setSection(n);
    view.scrollTo({
      top:
        n === 0
          ? 0
          : view.scrollTop +
            target.getBoundingClientRect().top -
            view.getBoundingClientRect().top -
            view.querySelector(".path").offsetHeight -
            14,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  useEffect(() => {
    const view = panel.current;
    view.scrollTop = 0;
    const path = view.querySelector(".path"),
      timeline = view.querySelector(".timeline"),
      evidence = view.querySelector(".evidenceTitle");
    const track = () => {
      const top = view.getBoundingClientRect().top + path.offsetHeight + 24;
      const atEnd =
        document.activeElement !== timeline &&
        view.scrollTop > 0 &&
        view.scrollTop + view.clientHeight >= view.scrollHeight - 2;
      setSection(
        evidence.getBoundingClientRect().top <= top || atEnd
          ? 2
          : timeline.getBoundingClientRect().top <= top
            ? 1
            : 0,
      );
    };
    view.addEventListener("scroll", track, { passive: true });
    return () => view.removeEventListener("scroll", track);
  }, [item.id]);
  const latest = item.history[0];
  return (
    <section
      className="detail"
      tabIndex={0}
      aria-labelledby="issue-heading"
      ref={panel}
    >
      <div className="detailWrap">
        <div className="row path">
          <button className="mobileBack" onClick={back}>
            <ArrowLeft />
            Inbox
          </button>
          <span className="mono">
            <Layers />
            <span>Investigation</span> #{item.id}
          </span>
          <div
            className="sectionLinks"
            role="group"
            aria-label="Jump to section"
          >
            {["Overview", "Timeline", "Evidence"].map((label, n) => (
              <button
                key={label}
                onClick={() => jump(n)}
                aria-pressed={section === n}
              >
                {label}
              </button>
            ))}
          </div>
          <a
            className="small issueLink"
            aria-label={"View GitHub issue #" + item.id}
            href={base(item.repo, item.id)}
            {...external}
          >
            <span>View issue</span> <ExternalLink />
          </a>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="labels">
            <VerdictTag item={item} />
            {item.verdict?.previous && (
              <small>
                Changed from{" "}
                {verdictLabel({
                  source: "gateway",
                  value: item.verdict.previous,
                  completed: item.verdict.previousCompleted,
                })}
              </small>
            )}
            {item.returned && (
              <span className="returned">New since review</span>
            )}
            {item.topics.includes("report") &&
              item.topics.includes("confirmed") && <small>Mixed reports</small>}
          </div>
          <h2 tabIndex={-1} id="issue-heading">
            {item.title}
          </h2>
          <Outcome item={item} />
          <div className="actions">
            <CopyNote
              item={item}
              key={item.stamp + (item.verdict?.assessedAt || "")}
            />
            {item.state !== "reviewed" && (
              <button className="black" onClick={() => act("reviewed")}>
                <Check />
                Mark reviewed
              </button>
            )}
            {item.state !== "claimed" && (
              <button className="outline" onClick={() => act("claimed")}>
                <UserRound />
                Claim
              </button>
            )}
            {item.state === "open" ? (
              <button className="outline" onClick={() => act("snoozed")}>
                <Clock3 />
                Later
              </button>
            ) : (
              <button className="outline" onClick={() => act("open")}>
                <Undo2 />
                To inbox
              </button>
            )}
          </div>
          {action && (
            <form
              className="review"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await decide({ actor: actor.trim(), note, ...draft })) {
                  act("");
                  edit("");
                }
              }}
            >
              <div className="row">
                <b>
                  {
                    {
                      reviewed: "Mark as reviewed",
                      snoozed: "Snooze for 24 hours",
                      claimed: "Claim investigation",
                      open: "Return to inbox",
                    }[action]
                  }
                </b>
                <button
                  type="button"
                  className="icon"
                  aria-label="Cancel"
                  onClick={() => act("")}
                >
                  <X />
                </button>
              </div>
              <input
                required
                maxLength="40"
                aria-label="Display name"
                autoFocus
                placeholder="Display name"
                value={actor}
                onChange={(e) => type(e.target.value)}
              />
              <textarea
                aria-label="Team note"
                maxLength={500}
                rows={2}
                placeholder="Add a note for your team (optional)"
                value={note}
                onChange={(e) => edit(e.target.value)}
              />
              <div className="row">
                <small>
                  {stale
                    ? "Activity changed. Close and review before saving."
                    : "Only updates this workspace."}
                </small>
                <button
                  className="black"
                  disabled={busy || stale || !actor.trim()}
                >
                  Save
                </button>
              </div>
            </form>
          )}
          {latest && (
            <>
              <button
                aria-expanded={log}
                className="history"
                onClick={() => expand(!log)}
              >
                <History />
                {states[latest.status]} · {latest.actor} ·{" "}
                {time(latest.changed)} <ChevronDown />
              </button>
              {log &&
                item.history.map((d) => (
                  <div className="event" key={d.revision}>
                    <strong>
                      {d.actor} · {states[d.status]}
                    </strong>{" "}
                    · {time(d.changed)}
                    {d.note && <p>{d.note}</p>}
                  </div>
                ))}
            </>
          )}
          <Timeline item={item} />
          <Related data={data} item={item} />
          <Evidence item={item} />
        </motion.div>
      </div>
    </section>
  );
}
function Morning({ data, previous, close, jump }) {
  const [period, change] = useState(() => firstPeriod(data, previous)),
    [copied, set] = useState("");
  const ranges = {
    day: "Last 24 hours",
    ...(previous ? { previous: "Since last visit" } : {}),
    week: "Last 7 days",
    all: "All open follow-ups",
  };
  const since = {
    day: Date.now() - 86400000,
    week: Date.now() - 7 * 86400000,
    previous: Date.parse(previous),
    all: 0,
  }[period];
  const rows = briefItems(data, since);
  const count = rows.reduce((sum, x) => sum + x.count, 0);
  const intro =
    data.repo + " · " + ranges[period] + " · Scanned " + time(data.scannedAt);
  const excerpt = (c) =>
    c.quote || (c.body.length > 155 ? c.body.slice(0, 152) + "…" : c.body);
  const text = [
    intro,
    ...rows.map(
      ({ item, lead }) =>
        "#" +
        item.id +
        " " +
        item.title +
        "\n" +
        description(item) +
        "\n" +
        types[lead.kind] +
        " · " +
        day(lead.at) +
        " · “" +
        excerpt(lead) +
        "”\n" +
        href(item.repo, lead),
    ),
  ].join("\n\n");
  return (
    <Modal title="Morning brief" close={close}>
      <div className="row briefHead">
        <Sun />
        <strong>{data.repo}</strong>
        <select
          aria-label="Brief period"
          value={period}
          onChange={(e) => {
            change(e.target.value);
            set("");
          }}
        >
          {Object.entries(ranges).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <p>
        {count} {count === 1 ? "reply" : "replies"} across {rows.length} open{" "}
        {rows.length === 1 ? "investigation" : "investigations"}. Scanned{" "}
        {time(data.scannedAt)}.
        {period === "previous" &&
          " Showing replies posted after the scan you last saw on this browser."}
        {(data.failed > 0 || data.incomplete || data.error) &&
          " Some replies may be missing or out of date."}
      </p>
      {rows.length ? (
        <>
          <div className="briefList">
            {rows.map(({ item, lead }) => (
              <section key={item.id}>
                <div className="row">
                  <VerdictTag item={item} />
                  <a href={href(item.repo, lead)} {...external}>
                    #{lead.issue} · {ago(lead.at)} <ArrowUpRight />
                  </a>
                </div>
                <button onClick={() => jump(item.id)}>
                  {item.title} <ArrowUpRight />
                </button>
                <p>
                  {types[lead.kind]} · {excerpt(lead)}
                </p>
              </section>
            ))}
          </div>
          <button
            className="black"
            onClick={async () =>
              set((await copy(text)) ? "Copied" : "Select and copy below")
            }
          >
            <Copy />
            {copied || "Copy brief with sources"}
          </button>
          {copied === "Select and copy below" && (
            <textarea
              aria-label="Morning brief text"
              readOnly
              rows={4}
              value={text}
              onFocus={(e) => e.target.select()}
            />
          )}
        </>
      ) : (
        <>
          {period !== "all" ? (
            <button className="outline" onClick={() => change("all")}>
              Show all open follow-ups
            </button>
          ) : (
            <button className="outline" onClick={close}>
              Return to workspace
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
export default function Inbox({
  finish,
  assessMore,
  assessing,
  data,
  name,
  busy,
  decide,
  open,
  previous,
  priorVisit,
}) {
  const [brief, showBrief] = useState(false);
  const [state, choose] = useState("open"),
    [kind, filter] = useState(""),
    [query, search] = useState(""),
    [selected, pick] = useState(null),
    [mobile, zoom] = useState(false),
    [info, about] = useState(false);
  const list = useMemo(
    () =>
      data.items.filter(
        (i) =>
          inQueue(i, state, name) &&
          (!kind || i.topics.includes(kind)) &&
          (!query ||
            [
              i.title,
              "#" + i.id,
              ...i.replies.map((c) => c.author + " " + c.body + " #" + c.issue),
            ].some((t) =>
              t.toLowerCase().includes(query.trim().toLowerCase()),
            )),
      ),
    [data, state, kind, query, name],
  );
  const item = list.find((i) => i.id === selected) || list[0];
  // Keep the current investigation in view if a new AI result changes the ranking.
  useEffect(() => {
    if (item && selected !== item.id) pick(item.id);
  }, [item?.id, selected]);
  useEffect(() => {
    const scroll = document.querySelector(".queueScroll");
    if (scroll) scroll.scrollTop = 0;
  }, [state, kind, query]);
  const move = (id) => {
    pick(id);
    zoom(true);
    if (window.matchMedia("(max-width:800px)").matches)
      requestAnimationFrame(() =>
        document
          .getElementById("issue-heading")
          ?.focus({ preventScroll: true }),
      );
  };
  function back() {
    zoom(false);
    requestAnimationFrame(() =>
      document.getElementById("t" + item?.id)?.focus(),
    );
  }
  useEffect(() => {
    function key(e) {
      if (
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
        document.querySelector("dialog[open]") ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (e.key === "Escape" && mobile) back();
      if (e.key === "/") {
        zoom(false);
        e.preventDefault();
        const focusSearch = () =>
          document.querySelector(".search input")?.focus();
        if (window.matchMedia("(max-width:800px)").matches)
          requestAnimationFrame(focusSearch);
        else focusSearch();
      }
      if (!item || !["j", "k"].includes(e.key)) return;
      e.preventDefault();
      const next = list[list.indexOf(item) + (e.key === "j" ? 1 : -1)];
      if (next) {
        move(next.id);
        document
          .getElementById("t" + next.id)
          ?.scrollIntoView({ block: "nearest" });
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [list, item, mobile]);
  return (
    <main className={"inbox " + (mobile && item ? "focused" : "")}>
      <aside>
        <div
          className="queueScroll"
          tabIndex={0}
          role="region"
          aria-label="Follow-ups and filters"
        >
          <div className="filters">
            <div className="row">
              <h1>Follow-ups</h1>
              <button
                aria-label="Scan details"
                aria-haspopup="dialog"
                aria-expanded={info}
                className="small"
                onClick={() => about(!info)}
              >
                <span
                  className="syncDot"
                  data-warn={!!(data.error || data.failed || data.incomplete)}
                />{" "}
                {busy
                  ? "Syncing"
                  : ago(data.scannedAt) === "Now"
                    ? "Just now"
                    : ago(data.scannedAt) === day(data.scannedAt)
                      ? day(data.scannedAt)
                      : ago(data.scannedAt) + " ago"}
                <Info />
              </button>
            </div>
            {info && (
              <ScanDetails
                data={data}
                close={() => about(false)}
                privacy={() => {
                  about(false);
                  open("privacy");
                }}
              />
            )}
            {(!!data.failed || data.incomplete || data.error) && (
              <p className="warn">
                {data.error || "GitHub didn’t return all the requested data."}
              </p>
            )}
            {data.pendingAI && (
              <div className="aiProgress" role="status">
                {busy ? (
                  <>
                    <span className="syncDot" /> AI is reviewing the replies.
                    You can read them now.
                  </>
                ) : (
                  <button className="small" onClick={finish}>
                    Finish AI review
                  </button>
                )}
              </div>
            )}
            <Coverage
              items={data.items}
              status={data.verdictGateway}
              assessMore={assessMore}
              assessing={assessing}
              busy={busy}
            />
            <div className="tabs">
              {Object.entries(states).map(([v, title]) => (
                <button
                  key={v}
                  aria-pressed={state === v}
                  onClick={() => {
                    choose(v);
                    pick(null);
                    filter("");
                    search("");
                  }}
                >
                  {title}
                  {v === "open" && (
                    <b>{data.items.filter((i) => i.state === "open").length}</b>
                  )}
                </button>
              ))}
            </div>
            <div className="row find">
              <label className="search">
                <Search />
                <input
                  aria-label="Search issues"
                  placeholder="Find an issue or author"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {query && (
                  <button aria-label="Clear search" onClick={() => search("")}>
                    <X />
                  </button>
                )}
              </label>
              <label className={"dropdown " + (kind ? "on" : "")}>
                <SlidersHorizontal />
                <select
                  aria-label="Filter by signal"
                  value={kind}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">All signals</option>
                  {Object.entries(types).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div
              className="ownership"
              aria-label="Assignment filters"
              role="group"
            >
              {Object.entries({ unclaimed: "Unclaimed", mine: "Mine" }).map(
                ([v, label]) => (
                  <button
                    key={v}
                    aria-pressed={state === v}
                    onClick={() => {
                      choose(state === v ? "open" : v);
                      pick(null);
                    }}
                  >
                    {label}{" "}
                    <span>
                      {data.items.filter((i) => inQueue(i, v, name)).length}
                    </span>
                  </button>
                ),
              )}
            </div>
            {kind && (
              <button className="chip" onClick={() => filter("")}>
                {types[kind]} <X />
              </button>
            )}
          </div>
          <div className="queue" aria-label="Investigations" role="region">
            <CatchUp
              data={data}
              visit={priorVisit}
              jump={(i) => {
                choose(i.state);
                filter("");
                search("");
                move(i.id);
                requestAnimationFrame(() =>
                  document
                    .getElementById("t" + i.id)
                    ?.scrollIntoView({ block: "nearest" }),
                );
              }}
            />
            {list.map((i) => (
              <button
                id={"t" + i.id}
                aria-current={item === i ? "true" : undefined}
                className={"card " + (item === i ? "selected" : "")}
                key={i.id}
                onClick={() => {
                  if (item === i)
                    document.querySelector(".detail")?.scrollTo({ top: 0 });
                  move(i.id);
                }}
              >
                <div className="row">
                  <VerdictTag item={i} />
                  <small>{ago(i.latest)}</small>
                </div>
                <h3>{i.title}</h3>
                <span className="excerpt">{previewText(i)}</span>
                <div className="meta">
                  <span>#{i.id}</span>
                  <MessageSquare />
                  {i.replies.length}
                  {i.threads.length > 1 && (
                    <>
                      <GitFork />
                      {i.threads.length}
                    </>
                  )}
                  {i.returned ? (
                    <b>New evidence</b>
                  ) : (
                    i.history[0] && <span>{i.history[0].actor}</span>
                  )}
                </div>
              </button>
            ))}
            {!item && (
              <div className="empty">
                <img src="/inbox.svg" alt="" />
                <h3>
                  {query || kind
                    ? "No matches"
                    : data.items.length
                      ? "Nothing here"
                      : "No follow-ups found"}
                </h3>
                <p>
                  {query || kind
                    ? "Try another filter."
                    : data.items.length
                      ? state === "mine"
                        ? name
                          ? "No active claims for " + name + "."
                          : "Claim an investigation to save your display name."
                        : "Switch tabs to see other reviews."
                      : "No qualifying replies in the threads checked. Try another public repository or a closed issue."}
                </p>
                {query || kind ? (
                  <button
                    className="outline"
                    onClick={() => {
                      search("");
                      filter("");
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  <button className="outline" onClick={() => open("rooms")}>
                    Workspaces
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="queueFoot">
          <button className="briefOpen" onClick={() => showBrief(true)}>
            <Sunrise />
            Morning brief
          </button>
          <button onClick={() => open("rooms")}>
            <Plus />
            New scan
          </button>
        </div>
      </aside>
      {brief && (
        <Morning
          data={data}
          previous={previous}
          close={() => showBrief(false)}
          jump={(id) => {
            choose("open");
            filter("");
            search("");
            move(id);
            showBrief(false);
            requestAnimationFrame(() =>
              document
                .getElementById("t" + id)
                ?.scrollIntoView({ block: "nearest" }),
            );
          }}
        />
      )}
      {item ? (
        <Investigation
          {...{ data, item, busy, name }}
          decide={async (fields) => {
            const ok = await decide(fields);
            if (ok) zoom(false);
            return ok;
          }}
          key={item.id}
          back={back}
        />
      ) : (
        <div className="rest">
          <img alt="" src="/mark.svg" />
          <strong>
            {query || kind ? "No matching evidence" : "You’re caught up here"}
          </strong>
          <span>
            {query || kind
              ? "Change the search or filter to see more."
              : "Replies to closed issues will appear here after a scan."}
          </span>
        </div>
      )}
    </main>
  );
}
