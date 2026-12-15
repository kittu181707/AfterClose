import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { timeline, coverage } from "./timeline";

export function Coverage({ items, children }) {
  const c = coverage(items);
  return (
    <section className="coverage" aria-label="Closure summary">
      <div className="row">
        <strong>
          {c.assessed} of {c.total} assessed
        </strong>
        {children}
      </div>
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
          year: "2-digit",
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
    <section className="timeline" aria-label="Investigation timeline">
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
