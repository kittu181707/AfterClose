import * as T from "three";
export function mount(el) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.1, 60);
  camera.position.z = 10;
  const body = new T.Group();
  scene.add(body);
  const materials = [],
    shapes = [];
  function material(color, metalness, roughness, more = {}) {
    const m = new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      ...more,
    });
    materials.push(m);
    return m;
  }
  const black = material(0x28292c, 0.82, 0.24),
    chrome = material(0xd8dbdc, 1, 0.125),
    orange = material(0xff4604, 0.42, 0.235, {
      emissive: 0x841400,
      emissiveIntensity: 0.6,
    }),
    ink = material(0x111214, 0.55, 0.29);
  // Softboxes and a dark horizon reflected in the metal.
  const env = document.createElement("canvas");
  env.width = 1024;
  env.height = 512;
  const ctx = env.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [o, c] of [
    [0, "#fafafa"],
    [0.26, "#999"],
    [0.48, "#191919"],
    [0.52, "#010101"],
    [0.76, "#ededed"],
    [1, "#111"],
  ])
    gradient.addColorStop(o, c);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  for (const [x, y, w, h, col] of [
    [0, 0, 88, 480, "white"],
    [220, 50, 30, 350, "white"],
    [340, 100, 90, 410, "black"],
    [550, 100, 40, 180, "white"],
    [720, 122, 95, 145, "white"],
    [870, 80, 20, 360, "black"],
    [950, 0, 25, 460, "white"],
  ]) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }
  const tex = new T.CanvasTexture(env);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  scene.environment = tex;
  scene.environmentIntensity = 1.6;
  function light(x, y, z, v) {
    const l = new T.DirectionalLight(0xffffff, v);
    l.position.set(x, y, z);
    scene.add(l);
  }
  light(-4, 5, 4, 3.2);
  light(4, 2, -2, 3.5);
  light(2, -2, 5, 1.2);
  function mesh(geometry, mat, z = 0, g = body) {
    const m = new T.Mesh(geometry, mat);
    shapes.push(geometry);
    m.position.z = z;
    g.add(m);
    return m;
  }
  function ring(r, width, z, mat) {
    return mesh(new T.TorusGeometry(r, width, 32, 144), mat, z);
  }
  // Rounded, machined annular housings.
  function washer(outer, inner, depth, z, mat, b) {
    const s = new T.Shape();
    s.absarc(0, 0, outer - b, 0, Math.PI * 2, false);
    const hole = new T.Path();
    hole.absarc(0, 0, inner + b, 0, Math.PI * 2, true);
    s.holes.push(hole);
    return mesh(
      new T.ExtrudeGeometry(s, {
        depth: depth - 2 * b,
        bevelThickness: b,
        bevelSize: b,
        bevelSegments: 6,
        curveSegments: 72,
      }),
      mat,
      z - depth / 2 + b,
    );
  }
  washer(1.98, 1.41, 0.5, -0.45, ink, 0.08);
  washer(2.01, 1.5, 0.095, -0.195, chrome, 0.024);
  washer(1.99, 1.46, 0.16, -0.07, orange, 0.038);
  washer(2.05, 1.55, 0.38, 0.19, black, 0.08);
  ring(1.94, 0.014, 0.38, chrome);
  ring(1.637, 0.019, 0.38, ink);
  ring(1.558, 0.028, 0.27, chrome);
  ring(1.45, 0.029, -0.07, orange);
  const marks = new T.InstancedMesh(
    new T.BoxGeometry(0.013, 0.055, 0.014),
    chrome,
    120,
  );
  shapes.push(marks.geometry);
  const obj = new T.Object3D();
  for (let i = 0; i < 120; i++) {
    const a = (i * Math.PI) / 60;
    obj.position.set(1.786 * Math.cos(a), 1.786 * Math.sin(a), 0.38);
    obj.rotation.z = a - Math.PI / 2;
    obj.scale.y = i % 5 ? 1 : 2.55;
    obj.updateMatrix();
    marks.setMatrixAt(i, obj.matrix);
  }
  body.add(marks);
  const check = new T.Shape();
  [
    [-1.26, -0.03],
    [-0.87, 0.36],
    [-0.26, -0.25],
    [1.38, 1.39],
    [1.77, 1],
    [-0.26, -1.03],
  ].forEach(([x, y], i) => (i ? check.lineTo(x, y) : check.moveTo(x, y)));
  check.closePath();
  const tick = mesh(
    new T.ExtrudeGeometry(check, {
      depth: 0.38,
      bevelThickness: 0.07,
      bevelSize: 0.065,
      bevelSegments: 7,
    }),
    orange,
    0.34,
  );
  const moons = [];
  for (const [r, x, y, z, m] of [
    [0.195, -2.1, 1.03, 0.32, chrome],
    [0.128, 1.5, -1.78, 0.76, orange],
    [0.07, 1.13, 2.02, 0.55, black],
    [0.09, -1.7, -1.68, 0.23, black],
  ]) {
    const ball = mesh(new T.SphereGeometry(r, 42, 24), m, z, scene);
    ball.position.set(x, y, z);
    moons.push([ball, y]);
  }
  let target = 0,
    down = null,
    angle = 0,
    tilt = 0,
    frame = 0,
    last = 0,
    alive = true;
  const canvas = renderer.domElement;
  function pointer(e) {
    if (down) target = down.a + (6 * (e.clientX - down.x)) / el.clientWidth;
    else tilt = (0.5 - e.offsetY / el.clientHeight) * 0.36;
  }
  canvas.onpointerdown = (e) => {
    down = { x: e.clientX, a: target };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = pointer;
  canvas.onpointerup = (e) => {
    if (!down) return;
    target =
      Math.round(target / 6.283) * 6.283 +
      (Math.abs(e.clientX - down.x) < 4 ? 6.283 : 0);
    down = null;
  };
  canvas.onpointercancel = () => {
    down = null;
    target = 0;
  };
  canvas.onpointerleave = () => {
    tilt = 0;
  };
  function resize() {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!h) return;
    camera.aspect = w / h;
    camera.position.z = 9.8 / Math.min(1, w / h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  const start = performance.now();
  function render(now) {
    if (!alive) return;
    if (!reduced) frame = requestAnimationFrame(render);
    if (!reduced && now - last < 30) return;
    last = now;
    const t = reduced ? 1.8 : (now - start) * 0.001;
    const inOut = Math.pow(Math.max(0, 1 - t / 1.28), 4);
    angle += (target - angle) * 0.12;
    body.rotation.y = -0.54 + Math.sin(t * 0.72) * 0.1 + angle + inOut * 2.85;
    body.rotation.x +=
      (0.29 + tilt + Math.cos(t * 0.6) * 0.08 - body.rotation.x) *
      (reduced ? 1 : 0.1);
    body.rotation.z = -0.11 + Math.sin(t * 0.5) * 0.065;
    body.position.y = Math.sin(t * 1.45) * 0.066;
    tick.position.z = 0.34 + inOut * 1.1 + Math.sin(t * 1.45) * 0.04;
    for (const [i, [b, y]] of moons.entries())
      b.position.y = y + 0.11 * Math.sin(t + i * 1.4);
    renderer.render(scene, camera);
  }
  const observer = new ResizeObserver(() => {
    resize();
    if (reduced) render(start);
  });
  resize();
  observer.observe(el);
  render(start + 32);
  el.append(canvas);
  return () => {
    alive = false;
    observer.disconnect();
    cancelAnimationFrame(frame);
    canvas.remove();
    shapes.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    marks.dispose();
    tex.dispose();
    renderer.dispose();
  };
}
