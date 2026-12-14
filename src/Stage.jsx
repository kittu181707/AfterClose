import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Plus,
  Minus,
  Maximize,
  Pause,
  Play,
  Rotate3d,
  Box,
  Map as MapIcon,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Venue } from "./Venue";

export function Stage(data) {
  const { layout, routes, flipped, active, focus, onFlip, mode } = data;
  const host = useRef(null),
    labels = useRef(new Map()),
    refs = useRef(null),
    drag = useRef(null);
  const reduce = useReducedMotion(),
    [moving, setMoving] = useState(!reduce),
    [angle, rotate] = useState(0.16),
    [zoom, setZoom] = useState(1),
    [failed, fail] = useState(false),
    [flat, setFlat] = useState(false);
  refs.current = { ...data, angle, zoom, moving, reduce };
  const key = JSON.stringify(layout);
  useEffect(() => {
    if (flat || failed) return;
    let closed = false,
      dispose;
    import("./model.js")
      .then(({ createModel }) => {
        if (!closed)
          dispose = createModel(
            host.current,
            layout,
            labels.current,
            refs,
            () => fail(true),
          );
      })
      .catch((error) => {
        if (!closed) {
          console.warn("Using the 2D venue", error.message);
          fail(true);
        }
      });
    return () => {
      closed = true;
      dispose?.();
    };
  }, [key, flat, failed]);
  const loop = new Set(
    routes
      .filter((r) => r.status === "loop")
      .flatMap((r) => r.path.slice(r.path.indexOf(r.path.at(-1)))),
  );
  const highlight = routes.find((r) => r.path[0] === focus)?.path;
  const clamp = (x) => Math.min(0.62, Math.max(-0.62, x));
  const fit = () => {
    setZoom(1);
    rotate(0.16);
  };
  if (failed || flat)
    return (
      <Venue
        {...data}
        header={
          failed ? (
            data.header
          ) : (
            <button
              className="motion"
              style={{ pointerEvents: "auto" }}
              onClick={() => setFlat(false)}
            >
              <Box />
              3D view
            </button>
          )
        }
      />
    );
  return (
    <div className="venue model">
      <div className="maptop">
        <span className="micro maplabel">
          <i className={"dot " + (loop.size ? "red" : "")} />
          {mode}
        </span>
        <button className="motion" onClick={() => setFlat(true)}>
          <MapIcon />
          2D view
        </button>
      </div>
      <div
        ref={host}
        className="world"
        role="group"
        aria-label="Interactive 3D venue. Drag horizontally to rotate."
        onPointerDown={(e) => {
          if (e.target.closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = [e.clientX, angle];
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerMove={(e) => {
          if (drag.current)
            rotate(
              clamp(drag.current[1] - (e.clientX - drag.current[0]) * 0.005),
            );
        }}
      >
        <span className="loading-model">Preparing venue…</span>
        {layout.openDesks.map((d) => (
          <span
            key={d}
            className="pin desk"
            ref={(el) => labels.current.set(d, el)}
          >
            {d}
          </span>
        ))}
        {layout.signs.map(({ name, location, from, to }, i) => {
          const next = routes[i].path[1],
            enabled = Boolean(onFlip) && from !== to;
          return (
            <button
              key={name}
              ref={(el) => labels.current.set(name, el)}
              className={
                "pin arrow " +
                (loop.has(name)
                  ? "dangerpin"
                  : flipped.includes(name)
                    ? "turned"
                    : "") +
                (active === name ? " selectedpin" : "") +
                (layout.signs.length > 4 ? " smallpin" : "")
              }
              aria-label={
                "Sign " + name + ", " + location + ", points to " + next
              }
              title={location + " → " + next}
              disabled={!enabled}
              style={{
                opacity: highlight && !highlight.includes(name) ? 0.48 : 1,
              }}
              onClick={() => onFlip(name)}
            >
              <motion.span
                className="plate"
                key={next}
                initial={reduce ? false : { rotateY: -88 }}
                animate={{ rotateY: 0 }}
                transition={{ duration: 0.36, ease: "easeOut" }}
              >
                {name}
                <span className="bearing">
                  <ArrowRight />
                </span>
              </motion.span>
            </button>
          );
        })}
      </div>
      <div className="mapbottom">
        <div className="toolset">
          <button
            aria-label="Zoom out"
            disabled={zoom <= 0.8}
            onClick={() => setZoom(Math.max(0.8, zoom - 0.2))}
          >
            <Minus />
          </button>
          <button aria-label="Fit venue" title="Fit venue" onClick={fit}>
            <Maximize />
          </button>
          <button
            aria-label="Zoom in"
            disabled={zoom >= 1.6}
            onClick={() => setZoom(Math.min(1.6, zoom + 0.2))}
          >
            <Plus />
          </button>
        </div>
        <button
          className="orbit"
          onClick={() => rotate(angle > 0.25 ? -0.36 : angle < 0 ? 0.16 : 0.4)}
          aria-label="Rotate venue"
        >
          <Rotate3d />
          Drag to rotate
        </button>
        <button className="motion" onClick={() => setMoving(!moving)}>
          {moving ? <Pause /> : <Play />}
          {moving ? "Pause guests" : "Move guests"}
        </button>
      </div>
    </div>
  );
}

export function Walkthrough({
  offline,
  run,
  open,
  exit,
  problem,
  stage,
  auto,
  finished,
  plan,
  fix,
  test,
  live,
  available,
}) {
  const confirmed = run?.progress > 0,
    paused = run?.state === "paused",
    done = run?.state === "complete";
  const [n, message, caption, action] = run
    ? paused
      ? [
          4,
          "Check the signs against the saved layout. Resume from the checklist when they match.",
        ]
      : live.notice?.includes("Duplicate rejected") || done
        ? [
            5,
            "The activity log stays in Netlify Database. Reload the page to see the saved run.",
            "Finish tour",
            exit,
          ]
        : confirmed
          ? [
              5,
              "Replay the last confirmation. The database should reject the duplicate and keep the same progress.",
              "Test duplicate protection",
              () => live.act("retry"),
            ]
          : [
              4,
              "Open Crew view from the invite and confirm the first sign there. Watch this checklist update.",
              available ? "Invite crew" : null,
              () => open("share"),
            ]
    : problem
      ? [
          2,
          "Guests are stuck in a loop. Replay an order that keeps every starting point connected.",
          "Fix and replay",
          fix,
        ]
      : finished && offline
        ? [
            3,
            plan.valid.toLocaleString() +
              " of " +
              plan.total.toLocaleString() +
              " orders work. Open the full app to coordinate the crew through Netlify Database.",
            "Finish tour",
            exit,
          ]
        : finished
          ? [
              3,
              plan.valid.toLocaleString() +
                " of " +
                plan.total.toLocaleString() +
                " orders work. Start a real shared checklist using Netlify Database.",
              "Start crew run",
              () => open("start"),
            ]
          : auto
            ? [
                stage ? 2 : 1,
                "Watch the arrows and follow the guests as the signs turn.",
              ]
            : [
                1,
                "A check-in desk is moving while guests are arriving. Test the proposed order and watch the route.",
                stage ? "Continue test" : "Test order",
                test,
              ];
  return (
    <div className="tour">
      <b>
        {n} / {offline ? 3 : 5}
      </b>
      <span aria-live="polite">{message}</span>
      {caption && (
        <button
          disabled={
            live.busy ||
            (confirmed &&
              !done &&
              !live.notice &&
              (live.dormant || !!live.problem))
          }
          onClick={action}
        >
          {caption}
          <ArrowRight />
        </button>
      )}
      <button className="icon" onClick={exit} aria-label="Exit tour">
        <X />
      </button>
    </div>
  );
}
