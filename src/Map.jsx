import React, { useState, useRef } from "react";
import {
  Flag,
  Signpost,
  ZoomIn,
  ZoomOut,
  Scan,
  Box,
  Layers2,
} from "lucide-react";
import { motion } from "motion/react";

const clamp = (x, max, min) => Math.max(min, Math.min(x, max));
export function Board({
  doc,
  select,
  selected,
  place,
  update,
  active = [],
  bad = [],
  focus,
  editable,
  side = "from",
  picture,
}) {
  const paper = useRef(null),
    drag = useRef(null);
  const [scale, zoom] = useState(1),
    [angled, tilt] = useState(false);
  const names = new Map(doc.nodes.map((n) => [n.id, n]));
  function pos(e) {
    const r = paper.current.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width, 0.94, 0.06),
      y: clamp((e.clientY - r.top) / r.height, 0.93, 0.07),
    };
  }
  function down(e, n) {
    if (!editable || e.button !== 0) return;
    e.stopPropagation();
    drag.current = { id: n.id, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const d = drag.current;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    d.moved = true;
    update(d.id, pos(e), d);
  }
  const link = (n) => names.get(n[active.includes(n.name) ? "to" : side]);
  return (
    <div
      className={"board " + (angled ? "angle" : "") + (place ? " placing" : "")}
    >
      <div className="viewport">
        <div
          className="pad"
          style={{ width: scale * 100 + "%", height: scale * 100 + "%" }}
        >
          {place && (
            <button
              className="keyboard-place"
              onClick={() => place({ x: 0.5, y: 0.5 })}
            >
              Place point at center
            </button>
          )}
          <div
            className={doc.image ? "paper photo" : "paper"}
            ref={paper}
            onClick={(e) => (place ? place(pos(e)) : select(""))}
            style={
              doc.image
                ? {
                    "--ratio": doc.ratio || 1,
                    backgroundImage: "url(" + doc.image + ")",
                  }
                : undefined
            }
          >
            {doc.nodes.length === 0 && !doc.image && (
              <div className="centerhint">
                <span>+</span>
                {place ? "Tap to place a point" : "Choose a tool to begin"}
              </div>
            )}
            <svg
              className="links"
              viewBox="0 0 1000 700"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {doc.nodes
                .filter((n) => n.sign && link(n))
                .map((n) => {
                  const b = link(n),
                    aX = n.x * 1000,
                    aY = n.y * 700,
                    bX = b.x * 1000,
                    bY = b.y * 700;
                  const angle = Math.atan2(bY - aY, bX - aX),
                    bend = link(b) === n ? 64 : 0;
                  const cx = (aX + bX) / 2 - Math.sin(angle) * bend,
                    cy = (aY + bY) / 2 + Math.cos(angle) * bend;
                  const d =
                    "M" +
                    aX +
                    " " +
                    aY +
                    " Q" +
                    cx +
                    " " +
                    cy +
                    " " +
                    bX +
                    " " +
                    bY;
                  return (
                    <g
                      key={n.id + ":" + b.id}
                      className={
                        bad.includes(n.name)
                          ? "broken"
                          : focus && !focus.includes(n.name)
                            ? "dim"
                            : ""
                      }
                    >
                      <path d={d} className="track" />
                      <path d={d} className="flow" />
                      <path
                        className="pointer"
                        transform={
                          "translate(" +
                          (aX + 2 * cx + bX) / 4 +
                          " " +
                          (aY + 2 * cy + bY) / 4 +
                          ") rotate(" +
                          (angle * 180) / Math.PI +
                          ")"
                        }
                        d="M-6 -8 L4 0 L-6 8"
                      />
                    </g>
                  );
                })}
            </svg>
            {doc.nodes.map((n) => (
              <motion.button
                key={n.id}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                className={
                  "pin " +
                  (n.sign ? "sign" : "end") +
                  (n.id === selected ? " chosen" : "") +
                  (bad.includes(n.name) ? " broken" : "") +
                  (active.includes(n.name) ? " turned" : "")
                }
                style={{ left: n.x * 100 + "%", top: n.y * 100 + "%" }}
                title={n.name}
                aria-label={
                  n.name || (n.sign ? "Unnamed sign" : "Unnamed destination")
                }
                onKeyDown={(e) => {
                  if (
                    !editable ||
                    ![
                      "ArrowLeft",
                      "ArrowRight",
                      "ArrowUp",
                      "ArrowDown",
                    ].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  update(n.id, {
                    x: clamp(
                      n.x +
                        ({ ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key] || 0),
                      0.94,
                      0.06,
                    ),
                    y: clamp(
                      n.y + ({ ArrowUp: -0.02, ArrowDown: 0.02 }[e.key] || 0),
                      0.93,
                      0.07,
                    ),
                  });
                }}
                onPointerDown={(e) => down(e, n)}
                onPointerMove={move}
                onPointerUp={() => {
                  drag.current = null;
                }}
                onPointerCancel={() => {
                  drag.current = null;
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  select(n.id);
                }}
              >
                <motion.span
                  animate={{ rotateY: active.includes(n.name) ? 180 : 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 0.8, 0.26, 1] }}
                >
                  {n.sign ? <Signpost /> : <Flag />}
                </motion.span>
                <b
                  style={{
                    ...(n.y > 0.79
                      ? { bottom: "calc(100% + 5px)", top: "auto" }
                      : {}),
                    translate: n.x < 0.16 ? "25%" : n.x > 0.84 ? "-25%" : "0",
                  }}
                >
                  {n.name || (n.sign ? "Sign" : "Destination")}
                </b>
              </motion.button>
            ))}
          </div>
        </div>
      </div>
      <div className="mapbar">
        {picture}
        <button
          title="Zoom out"
          aria-label="Zoom out"
          disabled={scale === 1}
          onClick={() => zoom(scale - 0.5)}
        >
          <ZoomOut />
        </button>
        <button
          title="Fit map"
          aria-label="Fit map"
          onClick={() => {
            zoom(1);
            tilt(false);
            paper.current.parentElement.parentElement.scrollTo(0, 0);
          }}
        >
          <Scan />
        </button>
        <button
          title="Zoom in"
          aria-label="Zoom in"
          disabled={scale >= 4}
          onClick={() => zoom(scale + 0.5)}
        >
          <ZoomIn />
        </button>
        {!editable && (
          <button
            title="Toggle perspective"
            aria-label="Toggle perspective"
            aria-pressed={angled}
            onClick={() => tilt(!angled)}
          >
            {angled ? <Layers2 /> : <Box />}
          </button>
        )}
      </div>
    </div>
  );
}
