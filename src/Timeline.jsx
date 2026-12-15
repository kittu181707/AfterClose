import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { gatewayStatus } from "./verdict";
import { timeline, coverage } from "./timeline";

export function Coverage({ items, status, assessMore, assessing, busy }) {
  const c = coverage(items),
    left = c.total - c.assessed;
  return (
    <section className="coverage" aria-label="Closure summary">
      <div className="row">
        <strong>
          {c.assessed} of {c.total} assessed
        </strong>
        {left > 0 && status !== "disabled" && status !== "pending" && (
          <button
            className="small assess"
            onClick={assessMore}
            disabled={busy}
            title="Use one AI batch on up to eight stored investigations"
          >
            {assessing ? "Assessing…" : "Assess more"} · {left} left
          </button>
        )}
      </div>
      {left > 0 &&
        [
          "limited",
          "disabled",
          "unavailable",
          "invalid",
          "partial",
          "deferred",
        ].includes(status) && (
          <small role="status">
            {gatewayStatus(status, true)} {left} remaining.
          </small>
        )}
      <div className="totals">
        <span className="confirmed">{c.holding} holding</span>
        <span className="report">{c.still_broken} still being reported</span>
        <span className="other">{c.unclear} unclear</span>
      </div>
    </section>
  );
}
export function Timeline({ item }) {
  const [full, expand] = useState(false);
  const events = timeline(item),
    extra = events.length > 5;
  const entry = (e, i) => (
    <li key={i}>
      <time dateTime={e.at} title={new Date(e.at).toLocaleString()}>
        {new Date(e.at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}
      </time>
      <div>
        {e.url ? (
          <a href={e.url} target="_blank" rel="noopener noreferrer">
            {e.text} <ArrowUpRight />
          </a>
        ) : (
          <strong>{e.text}</strong>
        )}
        {full && e.reason && <p>{e.reason}</p>}
      </div>
    </li>
  );
  return (
    <section
      className="timeline"
      tabIndex={-1}
      aria-label="Investigation timeline"
    >
      <div className="row">
        <h3>Timeline</h3>
        {(extra || events.some((e) => e.reason)) && (
          <button
            className="small"
            aria-expanded={full}
            onClick={() => expand(!full)}
          >
            {full
              ? "Show less"
              : extra
                ? "All " + events.length + " events"
                : "Verdict history"}
          </button>
        )}
      </div>
      <ol>
        {events.map((e, i) =>
          !full && extra && i >= 2 && i < events.length - 2 ? (
            i === 2 ? (
              <li key="skip">
                <span>•••</span>
                <button className="small" onClick={() => expand(true)}>
                  {events.length - 4} more events
                </button>
              </li>
            ) : null
          ) : (
            entry(e, i)
          ),
        )}
      </ol>
      {events.some((e) => e.release) && (
        <small>
          Release dates show timing only. They don’t establish when a fix
          shipped.
        </small>
      )}
    </section>
  );
}
