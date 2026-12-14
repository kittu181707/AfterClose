import React, { useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "motion/react";
import { MoveHorizontal } from "lucide-react";
import "./mast.css";

function Blade({ index, turn }) {
  const reduced = useReducedMotion();
  const angle = useMotionValue(0);
  const target = useTransform([turn, angle], ([a, b]) => a + b);
  const yaw = useSpring(target, {
    stiffness: 92,
    damping: 16,
    mass: 1 + index * 0.12,
  });
  const start = useRef();
  const orange = index === 1;
  const initial = [-30, 34, -18][index];
  function flip() {
    angle.set(angle.get() + 180);
  }
  return (
    <motion.div
      className={"blade blade" + index}
      style={{ rotateY: reduced ? target : yaw }}
    >
      <motion.div
        className="hinge"
        initial={reduced ? false : { rotateY: initial + 95 }}
        animate={{ rotateY: initial }}
        transition={{
          duration: 1.22,
          delay: 0.07 * index,
          ease: [0.18, 0.82, 0.2, 1],
        }}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <div
            aria-hidden
            key={i}
            className="extrusion"
            style={{
              transform: "translateZ(" + (i - 5.5) * 0.19 + "em)",
              filter:
                "brightness(" +
                (i === 10 ? 0.94 : i === 1 ? 0.9 : 0.48 + (0.23 * i) / 12) +
                ")",
            }}
          />
        ))}
        {[false, true].map((back) => (
          <button
            key={String(back)}
            className={"face " + (back ? "back" : "")}
            aria-hidden={back}
            tabIndex={back ? -1 : 0}
            aria-label={"Turn sign panel " + (index + 1)}
            onPointerDown={(e) => (start.current = e.clientX)}
            onClick={(e) => {
              if (!e.detail || Math.abs(e.clientX - start.current) < 6) flip();
            }}
          >
            <div className="punched" />
            <svg
              viewBox="0 0 220 140"
              fill="none"
              className="direction"
              aria-hidden="true"
              style={{
                transform:
                  "rotate(" + (orange ? 180 : index === 2 ? -45 : 0) + "deg)",
              }}
            >
              <path
                fill="currentColor"
                d="M5 55H154L120 21L141 0L212 70L141 140L120 119L154 85H5Z"
              />
            </svg>
            <i />
            <i />
            <i />
            <i />
          </button>
        ))}
      </motion.div>
    </motion.div>
  );
}
export function Mast() {
  const drag = useRef(null),
    section = useRef();
  const reduced = useReducedMotion();
  const turn = useMotionValue(0);
  function down(e) {
    drag.current = { x: e.clientX, yaw: turn.get() };
    e.target.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (drag.current)
      turn.set(
        drag.current.yaw +
          ((e.clientX - drag.current.x) * 290) / section.current.offsetWidth,
      );
  }
  function end() {
    if (!drag.current) return;
    drag.current = null;
    turn.set(Math.round(turn.get() / 180) * 180);
  }
  return (
    <div
      className="installation"
      ref={section}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <motion.div
        className="mast"
        initial={reduced ? false : { opacity: 0, y: 80 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.85, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <div className="tube">
          <div className="cap" />
          {[0, 1, 2].map((n) => (
            <div
              className="collar"
              key={n}
              style={{ top: 4 + n * 29 + "em" }}
            />
          ))}
        </div>
        {[0, 1, 2].map((n) => (
          <Blade index={n} key={n} turn={turn} />
        ))}
      </motion.div>
      <div className="rotate-tip">
        <MoveHorizontal />
        Drag to rotate
      </div>
    </div>
  );
}
