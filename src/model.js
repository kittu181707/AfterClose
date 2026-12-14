import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const ink = 0x272828,
  chalk = 0xfaf9f6,
  orange = 0xff581b;
const up = new T.Vector3(0, 1, 0);
function points(layout) {
  const n = layout.signs.length,
    k = n <= 4 ? n : Math.ceil(n / 2);
  const stops = new Map(
    layout.openDesks.map((d, i) => [
      d,
      new T.Vector3(i ? 7.85 : -7.85, 0.06, 1.23),
    ]),
  );
  layout.signs.forEach(({ name }, i) => {
    const rear = i >= k,
      col = i % k,
      count = rear ? n - k : k;
    stops.set(
      name,
      new T.Vector3(
        (col - (count - 1) / 2) * Math.min(4.3, 10 / Math.max(1, count - 1)) +
          (rear ? 0.45 : 0),
        0.06,
        n <= 4 ? 1.23 : rear ? -1.3 : 2.65,
      ),
    );
  });
  return stops;
}
export function createModel(host, layout, labels, props, fail) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement;
  host.prepend(canvas);
  canvas.setAttribute("aria-hidden", "true");
  canvas.addEventListener("webglcontextlost", fail);
  renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-11, 11, 6, -6, 0.1, 100);
  const sun = new T.DirectionalLight(0xfff8f2, 1.97);
  sun.position.set(-6, 11, 5);
  scene.add(new T.HemisphereLight(0xfffeff, 0xd1d2da, 1.98), sun);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -13,
    right: 13,
    top: 11,
    bottom: -11,
    near: 0.1,
    far: 36,
  });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.022;
  const solids = new T.Group();
  scene.add(solids);
  const resources = new Set(),
    use = (o) => {
      resources.add(o);
      return o;
    };
  const mats = new Map();
  function material(color) {
    if (!mats.has(color))
      mats.set(
        color,
        use(new T.MeshStandardMaterial({ color, roughness: 0.83 })),
      );
    return mats.get(color);
  }
  const cube = use(new T.BoxGeometry()),
    ball = use(new T.SphereGeometry(1, 12, 9)),
    rod = use(new T.CylinderGeometry(1, 1, 1, 16));
  function mesh(parent, geo, mat, x, y, z, w = 1, h = 1, d = 1) {
    const m = new T.Mesh(geo, typeof mat === "number" ? material(mat) : mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = parent === solids;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (x, y, z, w, h, d, c) => mesh(solids, cube, c, x, y, z, w, h, d);
  const round = (x, y, z, w, h, d, r, c) =>
    mesh(solids, use(new RoundedBoxGeometry(w, h, d, 2, r)), c, x, y, z);
  const sphere = (x, y, z, w, h, d, c) =>
    mesh(solids, ball, c, x, y, z, w, h, d);
  const cyl = (x, y, z, r, h, c) => mesh(solids, rod, c, x, y, z, r, h, r);
  // Soft contact shadows at foot level keep small details readable at low zoom.
  const paper = document.createElement("canvas");
  paper.width = paper.height = 128;
  const ctx = paper.getContext("2d"),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(41,32,21,.46)");
  g.addColorStop(0.48, "rgba(41,32,21,.19)");
  g.addColorStop(1, "rgba(41,32,21,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const shade = use(
      new T.MeshBasicMaterial({
        map: use(new T.CanvasTexture(paper)),
        transparent: true,
        depthWrite: false,
      }),
    ),
    plane = use(new T.PlaneGeometry());
  function shadow(x, z, w, d, parent = scene) {
    const m = mesh(parent, plane, shade, x, 0.022, z, w, d, 1);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = false;
    return m;
  }
  round(0, -0.32, 0, 20, 0.6, 9.6, 0.21, 0xd3d1c9);
  round(0, -0.11, 0, 20.04, 0.22, 9.64, 0.105, 0xf2f0ea);
  for (let i = -9; i < 10; i++)
    box(i, 0.002, 0, 0.012, 0.002, 9.42, 0xd1cfc6).castShadow = false;
  for (let i = -4; i < 5; i++)
    box(0, 0.002, i, 19.87, 0.002, 0.012, 0xd1cfc6).castShadow = false;
  // Rear glazing, thin aluminum mullions and a slatted canopy
  const glass = use(
    new T.MeshStandardMaterial({
      color: 0xb8d2d7,
      transparent: true,
      opacity: 0.49,
      roughness: 0.25,
    }),
  );
  box(0, 1.41, -4.47, 19.5, 2.68, 0.05, glass).castShadow = false;
  for (let i = -6; i <= 6; i++)
    box(i * 1.62, 1.4, -4.42, 0.09, 2.8, 0.13, 0xaaaead);
  for (const y of [0.13, 2.12, 2.79])
    box(0, y, -4.43, 19.54, 0.1, 0.16, 0xeae9e4);
  for (let i = 0; i < 5; i++)
    box(0, 2.82, -4.51 + i * 0.21, 19.65, 0.115, 0.145, chalk);
  for (const s of [-1, 1]) {
    box(s * 9.77, 0.76, -2.59, 0.28, 1.52, 3.98, chalk);
    for (let i = 0; i < 3; i++)
      box(s * 9.73, 1.38, -4.35 + i * 1.63, 0.19, 2.75, 0.2, 0xe6e6df);
    box(s * 9.73, 2.76, -2.68, 0.28, 0.19, 3.56, chalk);
    box(s * 9.77, 0.27, 1.83, 0.27, 0.54, 4.87, chalk);
    for (let i = 0; i < 3; i++)
      box(s * 4.7, -0.11 - 0.155 * i, 4.83 + i * 0.32, 3, 0.2, 0.44, 0xf4f3ef);
    for (const x of [1.5, 8.03]) box(s * x, 0.2, 4.49, 2.98, 0.4, 0.38, chalk);
  }
  function bench(x, z) {
    shadow(x, z, 3, 1.4);
    for (const s of [-1, 1]) box(x + s * 0.9, 0.22, z, 0.13, 0.44, 0.55, ink);
    for (let i = 0; i < 5; i++)
      box(x, 0.46, z - 0.29 + i * 0.145, 2.42, 0.12, 0.125, 0xcf9660);
  }
  function tree(x, z, size = 1) {
    shadow(x, z, 2, 1.65);
    cyl(x, 0.31, z, 0.41, 0.62, 0xe4e2db);
    cyl(x, 0.63, z, 0.35, 0.025, 0x655548);
    cyl(x, 0.65 + size * 0.56, z, 0.061, 1.19 * size, 0x735039);
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        r = Math.sin(i * 0.73) * 0.42 * size;
      sphere(
        x + r * Math.sin(a),
        0.68 + size * (0.87 + 0.057 * i),
        z + r * Math.cos(a),
        0.34 * size,
        0.43 * size,
        0.33 * size,
        [0x527747, 0x739455, 0x78975a, 0x416c4f, 0x93a961][i % 5],
      );
    }
  }
  for (const s of [-1, 1]) {
    tree(s * 9.02, -3.2, 1.27);
    tree(s * 5.95, -3.56, 0.94);
    tree(s * 9.04, 3.46, 0.85);
    bench(s * 4.12, -3.6);
    bench(s * 7.34, 3.7);
    const x = s * 7.85;
    shadow(x, 0, 3.8, 2.9);
    round(x, 0.53, 0.06, 2.83, 1.06, 1.33, 0.1, 0xc6c7c2);
    round(x, 1.1, 0.06, 2.96, 0.14, 1.47, 0.06, chalk);
    box(x, 0.57, 0.73, 2.72, 0.75, 0.025, s === -1 ? orange : ink);
    for (let i = 0; i < 3; i++)
      box(
        x - 0.35 + i * 0.22,
        0.57,
        0.753,
        0.115,
        0.38,
        0.023,
        chalk,
      ).rotation.z = -0.34;
    box(x - 0.6, 1.28, 0.01, 0.075, 0.32, 0.12, ink);
    box(x - 0.6, 1.49, 0, 0.72, 0.43, 0.09, ink).rotation.x = -0.23;
    box(x + 0.65, 1.21, 0.15, 0.48, 0.085, 0.32, 0xeee1c9);
    for (const t of [-1, 1]) cyl(x + t * 1.13, 1.93, -0.7, 0.041, 1.92, ink);
    box(x, 2.85, -0.7, 2.54, 0.13, 0.23, ink);
  }
  const stops = points(layout),
    anchors = new Map(),
    posts = new Map();
  layout.openDesks.forEach((name, i) =>
    anchors.set(name, new T.Vector3(i ? 7.85 : -7.85, 2.84, -0.7)),
  );
  for (const sign of layout.signs) {
    const { x, z } = stops.get(sign.name),
      height = layout.signs.length > 4 ? 1.83 : 2.27;
    shadow(x, z - 0.58, 1.45, 0.92);
    cyl(x, 0.08, z - 0.58, 0.37, 0.16, ink);
    cyl(x, height / 2, z - 0.58, 0.065, height, ink);
    anchors.set(sign.name, new T.Vector3(x, height, z - 0.58));
    posts.set(
      sign.name,
      mesh(
        scene,
        use(new T.TorusGeometry(0.157, 0.046, 6, 26)),
        ink,
        x,
        0.065,
        z,
      ),
    );
    posts.get(sign.name).rotation.x = Math.PI / 2;
  }
  // Batch the still architecture into a single draw call.
  const pieces = [];
  for (const m of [...solids.children]) {
    if (m.material.transparent || !m.castShadow) continue;
    m.updateMatrix();
    const geo = m.geometry.index
      ? m.geometry.toNonIndexed()
      : m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    const col = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) m.material.color.toArray(col, i);
    geo.setAttribute("color", new T.BufferAttribute(col, 3));
    pieces.push(geo);
    solids.remove(m);
  }
  mesh(
    solids,
    use(mergeGeometries(pieces)),
    use(new T.MeshStandardMaterial({ vertexColors: true })),
    0,
    0,
    0,
  );
  pieces.forEach((p) => p.dispose());
  function guest(color, i) {
    const p = new T.Group();
    scene.add(p);
    const skin = [0xad653e, 0xf5b38b, 0x774431, 0xe0a077][i % 4];
    shadow(0, 0, 0.88, 0.52, p);
    mesh(p, ball, color, 0, 0.79, 0, 0.235, 0.35, 0.166);
    mesh(p, ball, skin, 0, 1.203, 0, 0.164, 0.193, 0.167);
    mesh(p, ball, ink, 0, 1.29, -0.018, 0.178, 0.14, 0.17);
    mesh(p, cube, ink, 0, 0.88, -0.166, 0.3, 0.31, 0.13);
    const limbs = [];
    for (const s of [-1, 1]) {
      const leg = new T.Group(),
        arm = new T.Group();
      p.add(leg, arm);
      leg.position.set(s * 0.096, 0.59, 0);
      arm.position.set(s * 0.22, 0.98, 0);
      mesh(leg, rod, ink, 0, -0.24, 0, 0.077, 0.51, 0.077);
      mesh(leg, cube, chalk, 0, -0.49, 0.037, 0.15, 0.115, 0.24);
      mesh(arm, rod, color, 0, -0.197, 0, 0.061, 0.4, 0.061);
      mesh(arm, ball, skin, 0, -0.425, 0, 0.065, 0.084, 0.065);
      limbs.push({ leg, arm, s });
    }
    p.scale.setScalar(0.83);
    return { p, limbs };
  }
  for (const s of [-1, 1]) {
    const { p } = guest(0x32383c, 1);
    p.position.set(s * 7.85, 0, -0.89);
    p.scale.setScalar(1.17);
  }
  const travelers = layout.signs.map((_, i) =>
    guest([0xff682e, 0x4269ad, 0xe59913, 0x27815f][i % 4], i),
  );
  if (layout.signs.length < 5)
    for (let i = 0; i < 3; i++) {
      const { p } = guest([0x386057, orange, 0xe1b77f][i], i);
      p.position.set(-1.3 + i * 0.64, 0, -2.92 + (i % 2) * 0.53);
      p.rotation.y = i ? -0.97 : 1.2;
    }
  let lines = [],
    last = "",
    clock = 0,
    angle = 0.16,
    target = 0.16,
    zoom = 1,
    frame,
    stamp = 0,
    dirty = true;
  const center = new T.Vector3(0, 0.9, 0),
    v = new T.Vector3(),
    tmp = new T.Vector3();
  function drawRoutes({ routes, focus }) {
    lines.forEach(({ path }) => {
      scene.remove(path);
      path.geometry.dispose();
    });
    const highlighted = routes.find((r) => r.path[0] === focus)?.path;
    const loop = new Set(
      routes
        .filter((r) => r.status === "loop")
        .flatMap((r) => r.path.slice(r.path.indexOf(r.path.at(-1)))),
    );
    lines = routes.map(({ path: [id, next] }, i) => {
      const a = stops.get(id),
        b = stops.get(next),
        mid = a.clone().lerp(b, 0.5);
      const d = b.clone().sub(a),
        len = d.length(),
        bad = loop.has(id);
      const offset = bad ? 1.58 : len > 5 ? 1.32 : 0;
      mid.addScaledVector(d.clone().cross(up).normalize(), offset);
      const curve = new T.QuadraticBezierCurve3(a, mid, b);
      const faded = highlighted && !highlighted.includes(id);
      const mat = material(faded ? 0xb4b6ae : bad ? 0xd6190c : orange);
      const path = mesh(
        scene,
        new T.TubeGeometry(curve, 24, 0.065, 7, false),
        mat,
        0,
        0,
        0,
      );
      posts.get(id).material = mat;
      travelers[i].p.visible = !faded;
      return { curve, path, len: curve.getLength() };
    });
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    dirty = true;
  });
  resize.observe(host);
  function render(now) {
    frame = requestAnimationFrame(render);
    const data = props.current;
    if (document.hidden || data.obscured || now - stamp < 32) return;
    const dt = Math.min(0.06, (now - stamp) / 1000);
    stamp = now;
    const key = JSON.stringify([data.routes, data.focus]);
    if (key !== last) {
      drawRoutes(data);
      last = key;
      dirty = true;
    }
    if (target !== data.angle || zoom !== data.zoom) dirty = true;
    target = data.angle;
    if (!dirty && !data.moving) return;
    angle += (target - angle) * (data.reduce ? 1 : 0.2);
    zoom += (data.zoom - zoom) * (data.reduce ? 1 : 0.2);
    if (Math.abs(zoom - data.zoom) < 0.001) zoom = data.zoom;
    if (Math.abs(angle - target) < 0.001) angle = target;
    dirty = angle !== target || zoom !== data.zoom;
    const width = host.clientWidth,
      height = host.clientHeight;
    if (!width || !height) return;
    const half =
      Math.max(11.55, ((4.94 + Math.abs(angle) * 5.55) * width) / height) /
      zoom;
    camera.left = -half;
    camera.right = half;
    camera.top = (half * height) / width;
    camera.bottom = -camera.top;
    camera.position
      .set(29 * Math.sin(angle), 20, 29 * Math.cos(angle))
      .add(center);
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for (const [id, anchor] of anchors) {
      const node = labels.get(id);
      if (!node) continue;
      v.copy(anchor).project(camera);
      node.style.left = (v.x + 1) * 50 + "%";
      node.style.top = (1 - v.y) * 50 + "%";
      node.style.setProperty(
        "--scale",
        Math.min(1.25, Math.max(0.66, width / half / 70)),
      );
      if (posts.has(id)) {
        const arrow = node.querySelector(".bearing");
        const end = stops.get(
          data.routes[layout.signs.findIndex((s) => s.name === id)].path[1],
        );
        tmp.copy(end).project(camera);
        v.copy(stops.get(id)).project(camera);
        arrow.style.transform =
          "rotate(" +
          Math.atan2((v.y - tmp.y) * height, (tmp.x - v.x) * width) +
          "rad)";
      }
    }
    if (data.moving) clock += dt;
    lines.forEach(({ curve, len }, i) => {
      const { p, limbs } = travelers[i],
        t = ((clock * 1.08) / len + 0.47 + i * 0.245) % 1;
      curve.getPointAt(t, p.position);
      p.position.y = 0.012;
      curve.getTangentAt(t, v);
      p.rotation.y = Math.atan2(v.x, v.z);
      const stride = Math.sin(clock * 8 + i) * 0.45;
      limbs.forEach(({ leg, arm, s }) => {
        leg.rotation.x = stride * s;
        arm.rotation.x = -stride * s;
      });
    });
    renderer.render(scene, camera);
    canvas.dataset.ready = "true";
  }
  frame = requestAnimationFrame(render);
  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    canvas.removeEventListener("webglcontextlost", fail);
    canvas.remove();
    lines.forEach((l) => l.path.geometry.dispose());
    resources.forEach((r) => r.dispose());
    sun.shadow.dispose();
    renderer.dispose();
  };
}
