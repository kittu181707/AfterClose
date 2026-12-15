import * as T from "three";
export function mount(el, flip) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvasEl = document.createElement("canvas");
  const context = canvasEl.getContext("webgl2", {
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  if (!context) throw new Error("WebGL unavailable");
  const debug = context.getExtension("WEBGL_debug_renderer_info");
  const software =
    debug &&
    /swiftshader|llvmpipe|software/i.test(
      context.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    );
  const renderer = new T.WebGLRenderer({
    canvas: canvasEl,
    context,
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(software ? 1 : 1.65, devicePixelRatio));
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
  const black = material(0x202125, 0.62, 0.33),
    orange = material(0xff4905, 0.2, 0.26, {
      emissive: 0x841400,
      emissiveIntensity: 0.6,
    });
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
  light(-4, 6, 4, 2.35);
  light(4, 2, -2, 3.5);
  light(2, -2, 5, 0.48);
  function mesh(geometry, mat, z = 0, g = body) {
    const m = new T.Mesh(geometry, mat);
    shapes.push(geometry);
    m.position.z = z;
    g.add(m);
    return m;
  }
  const paper = material(0xf6f5f2, 0.06, 0.53),
    print = material(0xa9abb0, 0.07, 0.65),
    dark = material(0x0d0d0e, 0.4, 0.43),
    rail = material(0x414145, 0.67, 0.3);
  const frost = material(0xcacbce, 0.25, 0.4),
    lightFace = material(0xffffff, 0.13, 0.28);
  const textures = [tex];
  function group(parent, x = 0, y = 0, z = 0) {
    const obj = new T.Group();
    parent.add(obj);
    obj.position.set(x, y, z);
    return obj;
  }
  function rounded(w, h, r) {
    const s = new T.Shape(),
      x = w / 2,
      y = h / 2;
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    s.closePath();
    return s;
  }
  function extrude(parent, s, x, y, z, d, b, m) {
    const geo = new T.ExtrudeGeometry(s, {
      curveSegments: 10,
      depth: d,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 5,
      bevelEnabled: !!b,
    });
    const obj = mesh(geo, m, 0, parent);
    obj.position.set(x, y, z - d / 2);
    return obj;
  }
  function block(parent, w, h, r, x, y, z, d, b, m) {
    return extrude(parent, rounded(w, h, r), x, y, z, d, b, m);
  }
  function shade(parent, x, y, z, w, h, alpha, radial = false) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d"),
      g = radial
        ? ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
        : ctx.createLinearGradient(0, 0, 0, 256);
    for (const [o, v] of radial
      ? [
          [0, 1],
          [0.48, 0.5],
          [0.9, 0.035],
          [1, 0],
        ]
      : [
          [0, 0],
          [0.5, 0.1],
          [1, 1],
        ])
      g.addColorStop(o, "rgba(12,11,20," + v + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const map = new T.CanvasTexture(c);
    textures.push(map);
    const mat = new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      opacity: alpha,
    });
    materials.push(mat);
    const plane = mesh(new T.PlaneGeometry(w, h), mat, z, parent);
    plane.position.set(x, y, z);
    return plane;
  }
  // The desk inbox is built in sections so the paper and the front lip can move independently.
  const tray = group(body, 0, -0.6, 0);
  block(tray, 3.24, 1.94, 0.25, 0, 0.02, -0.63, 0.15, 0.08, black);
  block(tray, 3.13, 1.56, 0.2, 0, -0.46, 0.03, 1.3, 0.09, dark);
  for (const sign of [-1, 1]) {
    const edge = group(tray, sign * 1.56, -0.08, 0.025);
    edge.rotation.y = Math.PI / 2;
    block(edge, 1.32, 1.66, 0.18, 0, 0, 0, 0.09, 0.055, black);
  }
  // The orange tab and three stacked issue sheets.
  const files = group(tray, 0, 0, 0);
  block(files, 3.01, 1.47, 0.17, 0, 0.37, -0.44, 0.065, 0.035, orange);
  block(files, 1.12, 0.42, 0.115, -0.83, 1.08, -0.44, 0.065, 0.035, orange);
  const sheets = [];
  for (let i = 0; i < 3; i++) {
    const sheet = group(files, 0, 1.16 - i * 0.23, -0.32 + i * 0.32);
    sheets.push(sheet);
    block(
      sheet,
      2.65,
      2.05,
      0.17,
      0,
      0,
      0,
      0.052,
      0.036,
      i === 0 ? frost : paper,
    );
    shade(sheet, 0, -0.01, 0.065, 2.66, 1.78, 0.52);
    for (const [length, offset] of [
      [1.18, 0],
      [0.8, 0.17],
    ])
      block(
        sheet,
        length,
        0.063,
        0.031,
        -0.676 + length / 2,
        0.73 - offset,
        0.069,
        0.003,
        0.002,
        print,
      );
    block(sheet, 2.17, 0.015, 0.007, 0, 0.32, 0.07, 0.003, 0.002, print);
    for (let j = 0; j < 3; j++)
      block(
        sheet,
        1.9 - j * 0.23,
        0.042,
        0.02,
        -0.1 - j * 0.115,
        0.13 - j * 0.16,
        0.069,
        0.003,
        0.002,
        print,
      );
    const badge = group(sheet, -0.972, 0.635, 0.077);
    mesh(
      new T.TorusGeometry(0.149, 0.021, 10, 44),
      i === 2 ? rail : print,
      0,
      badge,
    );
    const dot = mesh(
      new T.CylinderGeometry(0.043, 0.043, 0.015, 28),
      i === 2 ? rail : print,
      0,
      badge,
    );
    dot.rotation.x = Math.PI / 2;
  }
  const lip = group(tray, 0, -0.88, 0.76);
  const s = new T.Shape();
  s.moveTo(-1.64, 0.19);
  s.quadraticCurveTo(-1.64, -0.08, -1.34, -0.08);
  s.lineTo(1.34, -0.08);
  s.quadraticCurveTo(1.64, -0.08, 1.64, 0.19);
  s.lineTo(1.64, 1.28);
  s.quadraticCurveTo(1.64, 1.53, 1.4, 1.53);
  s.lineTo(0.88, 1.53);
  s.bezierCurveTo(0.58, 1.53, 0.67, 1.19, 0.37, 1.19);
  s.lineTo(-0.37, 1.19);
  s.bezierCurveTo(-0.67, 1.19, -0.58, 1.53, -0.88, 1.53);
  s.lineTo(-1.4, 1.53);
  s.quadraticCurveTo(-1.64, 1.53, -1.64, 1.28);
  s.closePath();
  extrude(lip, s, 0, 0, -0.04, 0.16, 0.068, black);
  // Recessed status lamp and speaker slots on the front shell.
  block(lip, 0.49, 0.115, 0.057, -1.08, 0.32, 0.113, 0.02, 0.012, dark);
  const lamp = material(0xff4f04, 0.06, 0.26, {
    emissive: 0xff3b02,
    emissiveIntensity: 1,
  });
  block(lip, 0.36, 0.049, 0.024, -1.08, 0.32, 0.14, 0.005, 0.006, lamp);
  for (let i = 0; i < 12; i++)
    block(
      lip,
      0.027,
      0.2,
      0.013,
      0.57 + i * 0.065,
      0.32,
      0.11,
      0.005,
      0.003,
      dark,
    );
  // Three dimensional, rounded reply with a folded tail.
  const reply = group(body, 1.08, 1.03, 0.94);
  const chat = new T.Shape();
  chat.moveTo(-0.57, 0.54);
  chat.lineTo(0.57, 0.54);
  chat.quadraticCurveTo(0.91, 0.54, 0.91, 0.2);
  chat.lineTo(0.91, -0.16);
  chat.quadraticCurveTo(0.91, -0.5, 0.57, -0.5);
  chat.lineTo(-0.01, -0.5);
  chat.bezierCurveTo(-0.18, -0.5, -0.24, -0.69, -0.51, -0.78);
  chat.quadraticCurveTo(-0.6, -0.81, -0.55, -0.71);
  chat.lineTo(-0.49, -0.5);
  chat.lineTo(-0.57, -0.5);
  chat.quadraticCurveTo(-0.91, -0.5, -0.91, -0.16);
  chat.lineTo(-0.91, 0.2);
  chat.quadraticCurveTo(-0.91, 0.54, -0.57, 0.54);
  chat.closePath();
  extrude(reply, chat, 0, 0, 0, 0.19, 0.082, orange);
  const dots = [];
  for (let i = -1; i <= 1; i++) {
    const o = mesh(new T.SphereGeometry(0.115, 32, 20), lightFace, 0.18, reply);
    o.position.x = i * 0.39;
    o.scale.z = 0.54;
    dots.push(o);
  }
  const occlusion = shade(sheets[2], 0.6, 0.54, 0.102, 1.4, 0.87, 0.26, true);
  const contact = shade(scene, 0, -2.09, 0, 4.8, 1.7, 0.25, true);
  contact.rotation.x = -1.25;
  const canvas = renderer.domElement;
  let frame = 0,
    last = 0,
    down = null,
    yaw = 0,
    aim = 0,
    pitch = 0,
    open = 0,
    want = 0,
    busy = false,
    alive = true;
  function resize() {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!h || !w) return;
    camera.aspect = w / h;
    camera.position.z = 9.55 / Math.min(1, w / h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  const start = performance.now();
  function render(now, force = false) {
    if (!alive) return;
    if (!reduced && !force) frame = requestAnimationFrame(render);
    if (!force && (document.hidden || now - last < (software ? 150 : 33)))
      return;
    if (
      software &&
      !force &&
      !busy &&
      !down &&
      last - start > 2700 &&
      Math.abs(yaw - aim) < 0.001 &&
      Math.abs(want - open) < 0.001
    )
      return;
    const delta = reduced ? 1 : 1 - Math.exp(-Math.min(100, now - last) / 98);
    last = now;
    const t = reduced ? 2 : (now - start) / 1000;
    const enter = Math.pow(Math.max(0, 1 - t / 1.3), 4);
    const wave = reduced ? 0 : Math.sin(t * 1.75);
    yaw += (aim - yaw) * delta;
    open += (want - open) * delta;
    body.rotation.order = "YXZ";
    body.rotation.y = -0.42 + yaw + enter * 1.2 + wave * 0.032;
    body.rotation.x = 0.365 + pitch + 0.04 * wave;
    body.rotation.z = -0.08;
    body.position.set(-0.11, -0.04 + 0.05 * wave - open * 0.13, 0);
    lip.rotation.x = open * 0.43;
    sheets.forEach((sheet, i) => {
      sheet.position.y =
        1.08 -
        i * 0.24 +
        open * (0.42 - i * 0.09) -
        enter * 0.79 +
        (busy && !reduced ? 0.13 * Math.sin(4 * t + i) : 0);
      sheet.rotation.x = (i - 1) * (0.18 + open * 0.18);
      sheet.rotation.z = (1 - i) * (0.08 + open * 0.13);
    });
    reply.rotation.set(-0.31, 0.55 - yaw * 0.35, 0.18 + wave * 0.05);
    reply.position.set(
      1.17 + open * 0.12,
      1.21 + wave * 0.09 + open * 0.36 - enter * 0.89,
      0.92 + 0.13 * open,
    );
    reply.scale.setScalar(0.91 - 0.76 * enter);
    dots.forEach((dot, i) => {
      dot.position.y =
        0.022 +
        (reduced
          ? 0
          : Math.max(0, Math.sin(t * (busy ? 6 : 2.6) - i * 0.7)) ** 4 * 0.1);
    });
    occlusion.material.opacity = 0.26 - 0.13 * open;
    lamp.emissiveIntensity = busy && !reduced ? 1 + wave : 0.72;
    contact.material.opacity = 0.27 - 0.04 * wave;
    renderer.render(scene, camera);
  }
  const refresh = () => render(performance.now(), true);
  canvas.onpointerdown = (e) => {
    down = { x: e.clientX, y: e.clientY, aim };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (down) {
      aim = down.aim + ((e.clientX - down.x) * 5) / el.clientWidth;
      pitch = Math.max(
        -0.45,
        Math.min(0.55, ((e.clientY - down.y) / el.clientHeight) * 2),
      );
      if (reduced) refresh();
    }
  };
  canvas.onpointerup = (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) flip();
    down = null;
    aim = Math.round(aim / (2 * Math.PI)) * 2 * Math.PI;
    pitch = 0;
    if (reduced) refresh();
  };
  canvas.onpointercancel = () => {
    down = null;
    aim = 0;
    pitch = 0;
    if (reduced) refresh();
  };
  const observer = new ResizeObserver(() => {
    resize();
    refresh();
  });
  resize();
  observer.observe(el);
  el.append(canvas);
  render(start + 33);
  return {
    change(isOpen, loading) {
      want = Number(isOpen || loading);
      busy = loading;
      if (reduced) refresh();
    },
    dispose() {
      alive = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      canvas.remove();
      shapes.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
