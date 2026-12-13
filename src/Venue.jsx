import React, { useState, useRef, useMemo } from "react";
import { Plus, Minus, Maximize, Play, Pause } from "lucide-react";

function Block({
  x,
  y,
  w,
  d,
  h,
  top = "#fbfcff",
  front = "#dde3ea",
  side = "#bac5d2",
  stroke = "#a7b7c9",
}) {
  const a = d * 0.42;
  return (
    <g stroke={stroke} strokeWidth=".9" strokeLinejoin="round">
      <path d={`M${x} ${y - h}h${w}l${a} ${-d}h${-w}Z`} fill={top} />
      <path d={`M${x + w} ${y}l${a} ${-d}v${-h}l${-a} ${d}Z`} fill={side} />
      <rect x={x} y={y - h} width={w} height={h} fill={front} />
    </g>
  );
}
function Plant({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="-5" cy="0" rx="19" ry="5" fill="#9ab2c3" opacity=".3" />
      <path d="M-13 -18h26L9 -2Q0 3 -9 -2Z" fill="#fdfdff" stroke="#adc0cc" />
      <path d="M2 -17h11L9 -2L2 0Z" fill="#bfccd7" />
      <ellipse cy="-18" rx="13" ry="4" fill="#667e86" />
      {[-72, -49, -26, 8, 36, 59, 81].map((r, i) => (
        <path
          key={i}
          d={`M0 -17q-11 -16 1 -${i % 3 === 0 ? 32 : 25}q10 12 -1 ${i % 3 === 0 ? 32 : 25}`}
          transform={`rotate(${r},0,-17)`}
          fill={
            [
              "#60988d",
              "#397867",
              "#78ac96",
              "#377d70",
              "#5e9d80",
              "#2b7164",
              "#71a68c",
            ][i]
          }
        />
      ))}
    </g>
  );
}
function Bench({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Block x={0} y={0} w={66} d={13} h={5} top="#bac6cc" front="#98aabb" />
      <Block
        x={-3}
        y={-4}
        w={72}
        d={16}
        h={6}
        front="#b8a189"
        side="#9c866e"
        top="#edc89c"
        stroke="#b4997f"
      />
      {[1, 2, 3].map((n) => (
        <path
          key={n}
          d={`M${-3 + n * 1.68} ${-10 - n * 4}h72`}
          stroke="#b4997f"
        />
      ))}
    </g>
  );
}
function Staff({ x, y, coat = "#334972", s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cy="1" cx="-5" rx="13" ry="4" fill="#3b5368" opacity=".16" />
      <path
        d="M-4 -17L-5 0M4 -17L5 0"
        stroke="#354158"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <rect x="-9" y="-35" width="18" height="21" rx="7" fill={coat} />
      <circle cy="-41" r="7" fill="#dfae8a" />
      <path d="M-8 -41q0 -10 9 -8q8 0 7 10l-5 -4q-4 4 -11 2" fill="#2b3a51" />
      <path
        d="M-4 -34l4 9 4 -9"
        fill="none"
        stroke="#f0f6ff"
        strokeWidth="1.2"
      />
      <rect x="-3" y="-26" width="6" height="7" fill="white" rx="1" />
    </g>
  );
}
function Desk({ x, y, name, active }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-62 8H54L72 -23H-48Z" fill="#7c99af" opacity=".22" />
      <Block
        x={-50}
        y={-14}
        w={98}
        d={14}
        h={85}
        top="#edf3ff"
        side="#8ca4c1"
        front="#ced9e5"
      />
      <rect x="-44" y="-92" width="86" height="73" fill="#e9eff5" />
      <path d="M-45 -72H46" stroke="#b3c3d4" />
      <Staff x={4} y={-22} coat="#315ce5" s={1.05} />
      <Block
        x={-56}
        y={1}
        w={103}
        d={21}
        h={29}
        front={active ? "#2455e5" : "#536781"}
        side={active ? "#1343c5" : "#41546c"}
        stroke="#586b88"
      />
      <Block x={-59} y={-27} w={109} d={23} h={4} />
      <path
        d="M-17 -9H8v-8h-25m14 -5v18"
        stroke="white"
        strokeWidth="2"
        fill="none"
        opacity=".92"
      />
      <path d="M-37 -40h19l-2 -11h-19Z" fill="#344963" />
      <path d="M-40 -39h26" stroke="#435263" strokeWidth="3" />
      <Block
        x={-55}
        y={-79}
        w={109}
        d={12}
        h={32}
        front="#152943"
        top="#43607b"
        side="#243851"
        stroke="#344a61"
      />
      <circle cx="-43" cy="-95" r="3.7" fill="#53e9ae" />
      <text
        x="6"
        y="-90"
        textAnchor="middle"
        fontWeight="700"
        fontSize={Math.min(15, 146 / name.length)}
        fill="white"
      >
        {name}
      </text>
    </g>
  );
}
function Building({ crowded }) {
  return (
    <>
      <defs>
        <pattern
          id="tiles"
          width="52"
          height="34"
          patternUnits="userSpaceOnUse"
          patternTransform="skewX(-22.78)"
        >
          <rect
            width="52"
            height="34"
            stroke="#d3dde5"
            strokeWidth="1.15"
            fill="#f3f6f8"
          />
        </pattern>
        <linearGradient id="glass" x1="0" y1="0" x2="0.4" y2="1">
          <stop stopColor="#b1cfdf" />
          <stop offset="1" stopColor="#deedf3" />
        </linearGradient>
        <linearGradient id="ledge" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#aab9c9" stopOpacity=".48" />
          <stop offset="1" stopColor="#d6e2ec" stopOpacity="0" />
        </linearGradient>
        <filter id="lift" x="-50%" width="200%" y="-60%" height="230%">
          <feDropShadow
            dx="0"
            dy="9"
            stdDeviation="7"
            floodColor="#7187a2"
            floodOpacity=".25"
          />
        </filter>
      </defs>
      <g filter="url(#lift)">
        <Block
          x={30}
          y={396}
          w={787}
          d={276}
          h={16}
          top="url(#tiles)"
          front="#d2dce6"
          side="#adbccc"
        />
      </g>
      <path d="M140 105h783l-24 58H116Z" fill="url(#ledge)" />
      <Block x={144} y={111} w={780} d={10} h={52} />
      {Array.from({ length: 13 }, (_, j) => (
        <g key={j} transform={`translate(${150 + j * 59.5} 0)`}>
          <rect
            y="64"
            width="55"
            height="44"
            fill="url(#glass)"
            stroke="#9bb1c1"
          />
          <path
            d="M5 108L30 65H43L18 108M25 108L50 65H55L30 108"
            fill="#fff"
            opacity=".3"
          />
          <path d="M0 81H55" stroke="#96aab8" />
        </g>
      ))}
      {[144, 327, 736, 912].map((x) => (
        <Block key={x} x={x - 3} y={118} w={14} d={18} h={64} />
      ))}
      <Block x={129} y={142} w={143} d={11} h={18} />
      <Block x={763} y={142} w={140} d={11} h={18} />
      <Block x={113} y={180} w={13} d={72} h={36} />
      <Block x={884} y={180} w={13} d={72} h={36} />
      <Plant x={296} y={133} s={0.85} />
      <Plant x={715} y={131} s={0.9} />
      {!crowded && (
        <>
          <Bench x={345} y={142} />
          <Bench x={602} y={142} />
          <Staff x={524} y={131} coat="#dd8257" s={0.85} />
          <Staff x={544} y={136} s={0.9} />
          <path d="M431 153H592l9 -20H440Z" fill="#bacbd7" opacity=".24" />
        </>
      )}
      <path d="M64 338H836M59 348H831" stroke="#fff" strokeWidth="3" />
      {[40, 343, 647].map((x, i) => (
        <g key={x}>
          <Block x={x} y={377} w={i === 2 ? 170 : 173} d={11} h={23} />
          <Block x={x + 3} y={363} w={6} d={33} h={19} />
          <Block x={x + 170} y={363} w={6} d={33} h={19} />
        </g>
      ))}
      {[217, 521].map((x) => (
        <g key={x}>
          {[0, 1, 2].map((i) => (
            <Block
              key={i}
              x={x + 4 * i - 7}
              y={400 - i * 7}
              w={121}
              d={7}
              h={5}
              top="#f3f6f9"
            />
          ))}
        </g>
      ))}
      <Bench x={86} y={350} />
      <Bench x={414} y={353} />
      <Bench x={706} y={350} />
      <Plant x={64} y={352} />
      <Plant x={187} y={353} s={0.79} />
      <Plant x={379} y={352} s={0.86} />
      <Plant x={508} y={350} />
      <Plant x={681} y={353} s={0.8} />
      <Plant x={804} y={352} />
      <Plant x={229} y={171} s={0.73} />
      <Plant x={795} y={166} s={0.76} />
    </>
  );
}
function positions(layout) {
  const n = layout.signs.length,
    pos = new Map([
      [layout.openDesks[0], [134, 268]],
      [layout.openDesks[1], [834, 268]],
    ]);
  const count = n > 4 ? Math.ceil(n / 2) : n;
  layout.signs.forEach(({ name }, i) => {
    const row = i >= count,
      cells = row ? n - count : count,
      col = row ? i - count : i;
    pos.set(name, [
      480 +
        (col - (cells - 1) / 2) * Math.min(205, 494 / Math.max(1, cells - 1)) +
        (row ? 26 : 0),
      row ? 190 : n > 4 ? 314 : 268,
    ]);
  });
  return pos;
}
function segment([x, y], [u, v], bend) {
  const d = Math.sign(u - x) || 1,
    mid = (x + u) / 2;
  return `M${x} ${y} Q${mid} ${(y + v) / 2 + bend * d} ${u} ${v}`;
}
function Person({ color }) {
  return (
    <g>
      <ellipse cx="-4" cy="1" rx="9" ry="2.6" fill="#334155" opacity=".24" />
      <path
        d="M-3 -10l-1 10M3 -10l1 10"
        stroke="#243952"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="-6" y="-22" width="12" height="14" rx="5" fill={color} />
      <circle cy="-24" r="5.4" fill="#edb695" />
      <path d="M-6 -24q1-10 10-5l2 5-4-2-8 4" fill="#334962" />
    </g>
  );
}
export function Venue({
  layout,
  routes,
  flipped,
  onFlip,
  active,
  focus,
  mode,
  header,
  obscured,
}) {
  const [zoom, setZoom] = useState(1),
    [offset, pan] = useState([0, 0]),
    [moving, setMoving] = useState(
      () => !matchMedia("(prefers-reduced-motion:reduce)").matches,
    );
  const drag = useRef(null),
    svg = useRef(null);
  const pos = useMemo(() => positions(layout), [layout]);
  const paths = new Set(
    focus ? routes.find((r) => r.path[0] === focus)?.path : [],
  );
  const marks = routes.map((r) => r.path[0]);
  const loop = new Set(
    routes
      .filter((r) => r.status === "loop")
      .flatMap((r) => r.path.slice(r.path.indexOf(r.path.at(-1)))),
  );
  const bad = loop.size > 0;
  const clamp = (x, m) => Math.max(-m, Math.min(m, x));
  function changeZoom(to) {
    setZoom(Math.max(1, Math.min(2.5, to)));
    pan([0, 0]);
  }
  return (
    <div className="venue">
      <div className="maptop">
        <span className="micro maplabel">
          <span className={"dot " + (bad ? "red" : "")} />
          {mode}
        </span>
        {header}
      </div>
      <svg
        ref={svg}
        className="scene"
        role="group"
        aria-label="Venue with two desks and interactive direction signs"
        viewBox="0 0 960 452"
        style={{
          touchAction: zoom > 1 ? "none" : "pan-y",
          cursor: zoom > 1 ? "grab" : "auto",
        }}
        onPointerDown={(e) => {
          if (zoom <= 1 || e.target.closest("[data-sign]")) return;
          svg.current.setPointerCapture(e.pointerId);
          drag.current = [e.clientX, e.clientY, ...offset];
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const [a, b, x, y] = drag.current,
            k = 960 / svg.current.clientWidth;
          pan([
            clamp(x + (e.clientX - a) * k, 460 * (zoom - 1)),
            clamp(y + (e.clientY - b) * k, 204 * (zoom - 1)),
          ]);
        }}
      >
        <g
          transform={`translate(${480 + offset[0]} ${226 + offset[1]}) scale(${zoom}) translate(-480 -226)`}
        >
          <Building crowded={marks.length > 4} />
          {layout.openDesks.map((d, i) => (
            <Desk
              key={d}
              x={pos.get(d)[0]}
              y={249}
              name={d}
              active={routes.some((r) => r.path.at(-1) === d)}
            />
          ))}
          {routes.map((route, i) => {
            const [id, next] = route.path,
              start = pos.get(id),
              end = pos.get(next);
            if (!end) return null;
            const stuck = loop.has(id),
              dim = focus && !paths.has(id),
              col = stuck ? "#e53721" : "#2454ee";
            const d = segment(
              start,
              end,
              stuck ? 42 : Math.abs(end[0] - start[0]) > 250 ? 100 : 0,
            );
            return (
              <g
                key={JSON.stringify([id, next, stuck])}
                opacity={dim ? 0.15 : 1}
              >
                <path d={d} stroke="#fff" strokeWidth="9" fill="none" />
                <path
                  d={d}
                  stroke={col}
                  strokeWidth="4.5"
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray="6 9"
                />
                <circle
                  cx={start[0]}
                  cy={start[1]}
                  r="6"
                  stroke={col}
                  fill="#fff"
                  strokeWidth="3"
                />
                <g>
                  {moving && !obscured ? (
                    <g>
                      <animateMotion
                        path={d}
                        dur={
                          Math.max(
                            2.6,
                            Math.hypot(end[0] - start[0], end[1] - start[1]) /
                              52,
                          ) + "s"
                        }
                        repeatCount="indefinite"
                        begin={-i * 0.71 + "s"}
                      />
                      <Person
                        color={
                          stuck
                            ? col
                            : ["#36425d", "#e58034", "#009d82", "#5977ca"][
                                i % 4
                              ]
                        }
                      />
                    </g>
                  ) : (
                    <g
                      transform={`translate(${(start[0] + end[0]) / 2} ${(start[1] + end[1]) / 2})`}
                    >
                      <Person color={col} />
                    </g>
                  )}
                </g>
              </g>
            );
          })}
          {layout.signs.map((sign, i) => {
            const { name } = sign,
              [x, y] = pos.get(name),
              next = routes[i].path[1],
              [a, b] = pos.get(next) ?? pos.get(name);
            const trouble = loop.has(name),
              changed = flipped.includes(name),
              color = trouble ? "#d93121" : changed ? "#078367" : "#1e4be2";
            const angle = (Math.atan2(b - y, a - x) * 180) / Math.PI,
              enabled = onFlip && sign.from !== sign.to;
            return (
              <g
                key={name}
                data-sign={name}
                role={enabled ? "button" : "img"}
                aria-label={`Sign ${name}, ${sign.location}, points to ${next}`}
                tabIndex={enabled ? 0 : undefined}
                className={enabled ? "tap-sign" : ""}
                onClick={() => enabled && onFlip(name)}
                onKeyDown={(e) => {
                  if (enabled && [" ", "Enter"].includes(e.key)) {
                    e.preventDefault();
                    onFlip(name);
                  }
                }}
                transform={`translate(${x} ${y - 13}) scale(${marks.length > 4 ? 0.87 : 1})`}
                opacity={focus && !paths.has(name) ? 0.6 : 1}
              >
                <title>
                  {sign.location} · {name} → {next}
                </title>
                <ellipse cy="-2" rx="26" ry="6" fill="#8ba0b7" opacity=".25" />
                <Block
                  x={-17}
                  y={-1}
                  d={8}
                  h={4}
                  w={30}
                  front="#68788c"
                  top="#a7b4c8"
                  side="#405064"
                  stroke="#506175"
                />
                <rect x="-4" y="-54" width="8" height="45" fill="#34475f" />
                <rect x="-3" y="-54" width="3" height="45" fill="#7889a0" />
                <g className="signface">
                  {active === name && (
                    <rect
                      x="-53"
                      y="-94"
                      width="106"
                      height="64"
                      rx="12"
                      stroke={color}
                      strokeWidth="3"
                      fill="none"
                    />
                  )}
                  <rect
                    x="-46"
                    y="-86"
                    width="94"
                    height="52"
                    rx="7"
                    fill="#25345a"
                  />
                  <rect
                    x="-47"
                    y="-88"
                    width="94"
                    height="51"
                    rx="7"
                    fill={color}
                    stroke="white"
                    strokeWidth="2"
                  />
                  <text
                    x="-22"
                    y="-55"
                    fontWeight="800"
                    fontSize={Math.min(23, 47 / name.length)}
                    fill="#fff"
                    textAnchor="middle"
                  >
                    {name}
                  </text>
                  <path d="M-2 -78V-47" stroke="#fff" opacity=".35" />
                  <g transform="translate(21 -62)">
                    <path
                      d="M-12 0H12M2 -10L12 0L2 10"
                      stroke="#fff"
                      strokeWidth="4.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      fill="none"
                      style={{
                        transition: "transform .3s",
                        transform: `rotate(${angle}deg)`,
                      }}
                    />
                  </g>
                </g>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="mapbottom">
        <div className="toolset">
          <button
            title="Zoom out"
            aria-label="Zoom out"
            disabled={zoom === 1}
            onClick={() => changeZoom(zoom - 0.25)}
          >
            <Minus />
          </button>
          <button
            onClick={() => changeZoom(1)}
            title="Fit venue"
            aria-label="Fit venue"
          >
            <Maximize />
          </button>
          <button
            disabled={zoom >= 2.5}
            onClick={() => changeZoom(zoom + 0.25)}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <Plus />
          </button>
        </div>
        <button className="motion" onClick={() => setMoving(!moving)}>
          {moving ? <Pause /> : <Play />}
          {moving ? "Pause guests" : "Move guests"}
        </button>
      </div>
    </div>
  );
}
