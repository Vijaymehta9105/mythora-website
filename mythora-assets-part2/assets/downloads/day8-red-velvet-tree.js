"use strict";
window.addEventListener("error", function (e) {
  var b = document.getElementById("errBox");
  if (b) { b.style.display = "block";
    b.textContent = "Error: " + e.message; }
});

/* ============================================================
   Festival 002 — Red Velvet Tree, from mr's
   photo, built in the LED style: glowing
   light dots on black, like the follower
   blue LED flowers. A tall green tree with
   a diagonal cascade of deep-red velvet
   balls pouring from small at the tip to
   huge at the bottom-right, spilling onto
   the floor, little red velvet deer standing
   in the branches, warm fairy lights all
   through the foliage, and deep-red gift
   boxes at the base-left. No room, no star:
   the photo's tree ends in foliage and the
   first small velvet balls.
   Camera (mr's fix): a full 360 orbit WHILE
   the tree builds, ENDING square on the
   FRONT (cascade sweeping down to the
   bottom-right, deer, gifts base-left,
   giant balls base-right), a pause on that
   front view, then rise in the same front
   orientation to a TOP view and hold 3 s.
   No "Suggested by" strip. A subtle
   transparent "Mythora" watermark sits
   bottom-right of the visual panel
   (mr, 2026-12-20).
   The code panel in Reel mode prints the
   very functions below (via
   Function.toString), so the code on
   screen is the code lighting the tree.
   ============================================================ */
const W = 1080, H = 1248;  // animation frame (65% of reel)
const P = {          // photo palette, as LED colours
  ink: "#010204", pineDeep: "#03130a",
  pine: "#0a4d24", pineBright: "#1fae54",
  mint: "#8ff5b0", velvetDeep: "#3d020f",
  velvet: "#a80f2c", velvetBright: "#e82647",
  velvetPale: "#ff5c74", gold: "#f5b921",
  goldPale: "#ffe9a8", warm: "#ffd27a",
  cream: "#fff3d6", ribbon: "#2a020a",
  cone: "#6e4520"
};
const TREE = {
  groundY: -3.6,
  baseY: -2.85, topY: 3.65,
  baseR: 2.35, topR: 0.18,
  // the photo's layout, front view: the
  // velvet cascade starts top-centre,
  // sweeps to the left midway, then pours
  // down to huge balls at the bottom-right
  // and onto the floor; gifts base-left
  cascade: [
    [3.45, 0.38], [2.55, 0.05], [1.55, -0.55],
    [0.55, -0.80], [-0.45, -0.15],
    [-1.45, 0.62], [-2.55, 0.95]
  ]
};
let renderer, scene, camera, plant;
const G = {};  // built groups, one per step
const A = { mats: [], dots: 0, groundDots: 0,
  glowK: 0, sparkles: [], glowSprites: [],
  bokeh: [], snow: null, reelT: 0,
  mode: "preview" };

const VERT = `
attribute vec3 aColor;
attribute float aSize;
attribute float aOrder;
attribute float aPhase;
uniform float uReveal;
uniform float uTime;
uniform float uScale;
uniform float uHalo;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float born = smoothstep(aOrder, aOrder + 0.06,
    uReveal * 1.06);
  float twinkle = 0.88 + 0.12 *
    sin(uTime * 2.6 + aPhase * 6.2831);
  vColor = aColor * twinkle;
  vAlpha = born;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float pop = 0.35 + 0.65 * born;
  gl_PointSize = aSize * uScale * pop
    * (1.0 + uHalo * 1.9) / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform float uHalo;
uniform float uGlow;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float core = smoothstep(1.0, 0.45, r);
  float rim = smoothstep(0.55, 0.92, r)
    * smoothstep(1.0, 0.92, r);
  float halo = smoothstep(1.0, 0.0, r);
  float a = mix(max(core, rim * 0.8),
    halo * halo, uHalo);
  a *= vAlpha * mix(1.0, 0.16 + 0.36 * uGlow, uHalo);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor, a);
}`;

/* ---------- helpers (shown in the code panel) ---------- */
function mulberry(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function col(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255,
    ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function mixc(a, b, k) {
  return [a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k];
}
function scalec(a, k) {
  return [a[0] * k, a[1] * k, a[2] * k];
}
// LED shade ramps: 0 = deep shadow, 1 = near white
function greenShade(k) {
  k = Math.max(0, Math.min(1, k));
  if (k < 0.45)
    return mixc(col(P.pineDeep), col(P.pine),
      k / 0.45);
  if (k < 0.85)
    return mixc(col(P.pine), col(P.pineBright),
      (k - 0.45) / 0.40);
  return mixc(col(P.pineBright), col(P.mint),
    (k - 0.85) / 0.15);
}
// Deep-red velvet ramp: matte and dark at
// the shadow edge, rich crimson through the
// middle, a soft pale kiss only at the very
// top of the light, like flocked velvet.
function velvetShade(k) {
  k = Math.max(0, Math.min(1, k));
  if (k < 0.5)
    return mixc(col(P.velvetDeep), col(P.velvet),
      k / 0.5);
  if (k < 0.88)
    return mixc(col(P.velvet), col(P.velvetBright),
      (k - 0.5) / 0.38);
  return mixc(col(P.velvetBright),
    col(P.velvetPale), (k - 0.88) / 0.12);
}
function newDots() {
  return { pos: [], col: [], size: [],
    order: [], phase: [] };
}
function pushDot(d, x, y, z, rgb, size, order, rnd) {
  d.pos.push(x, y, z);
  d.col.push(rgb[0], rgb[1], rgb[2]);
  d.size.push(size);
  d.order.push(order);
  d.phase.push(rnd());
}
// Glowing point cloud: a bright core copy plus a
// soft halo copy is the LED bloom around each dot.
function dotsToGroup(d, baseSize) {
  const group = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  const f32 = (a) =>
    new THREE.Float32BufferAttribute(a, 3);
  geo.setAttribute("position", f32(d.pos));
  geo.setAttribute("aColor", f32(d.col));
  const f1 = (a) =>
    new THREE.Float32BufferAttribute(a, 1);
  geo.setAttribute("aSize", f1(d.size));
  geo.setAttribute("aOrder", f1(d.order));
  geo.setAttribute("aPhase", f1(d.phase));
  for (const halo of [1, 0]) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uReveal: { value: 0 }, uTime: { value: 0 },
        uScale: { value: baseSize *
          (renderer
            ? renderer.domElement.height / H : 1) },
        uHalo: { value: halo },
        uGlow: { value: 0 }
      }
    });
    mat.userData.baseSize = baseSize;
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = halo ? 4 : 6;
    pts.frustumCulled = false;
    group.add(pts);
    A.mats.push(mat);
  }
  A.dots += d.size.length;
  return group;
}
function setReveal(group, k) {
  group.traverse((o) => {
    if (o.material && o.material.uniforms
        && o.material.uniforms.uReveal)
      o.material.uniforms.uReveal.value = k;
    if (o.userData.fadeTo !== undefined) {
      const local = o.userData.orderBase === undefined
        ? k : Math.max(0, Math.min(1,
            (k - o.userData.orderBase) / 0.08));
      o.material.opacity = o.userData.fadeTo * local;
    }
    if (o.userData.glowSprite)
      o.material.opacity = o.userData.baseOpacity
        * (0.25 + 0.75 * k);
    if (o.userData.sparkle) {
      const local = Math.max(0, Math.min(1,
        (k - o.userData.orderBase)
        / Math.max(0.001, 1 - o.userData.orderBase)));
      o.userData.bornK = local;
    }
  });
  if (group === G.sparkle) A.glowK = k;
}
// Faint dark underlay so the dot surface has
// body and the dots behind it stay hidden.
function underMesh(geo, hex, alpha) {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(hex),
    transparent: true, opacity: 0,
    depthWrite: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.fadeTo = alpha;
  mesh.renderOrder = 1;
  return mesh;
}
function glowTexture(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(
    64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(" + rgb + ",1)");
  g.addColorStop(0.35, "rgba(" + rgb + ",0.45)");
  g.addColorStop(1, "rgba(" + rgb + ",0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function starTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  ctx.translate(64, 64);
  for (const rot of [0, Math.PI / 2]) {
    ctx.save();
    ctx.rotate(rot);
    const g = ctx.createLinearGradient(-62, 0, 62, 0);
    g.addColorStop(0, "rgba(255,240,200,0)");
    g.addColorStop(0.5, "rgba(255,240,200,1)");
    g.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-62, 0); ctx.lineTo(0, -5);
    ctx.lineTo(62, 0); ctx.lineTo(0, 5);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const core = ctx.createRadialGradient(
    0, 0, 0, 0, 0, 16);
  core.addColorStop(0, "rgba(255,255,255,1)");
  core.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = core;
  ctx.fillRect(-16, -16, 32, 32);
  return new THREE.CanvasTexture(c);
}
// Tree silhouette: radius of the foliage cone
// at height y, with scalloped branch tiers.
function treeRadius(y) {
  const t = Math.max(0, Math.min(1,
    (y - TREE.baseY) / (TREE.topY - TREE.baseY)));
  let r = TREE.baseR + (TREE.topR - TREE.baseR)
    * Math.pow(t, 0.88);
  r *= 1 + 0.07 * Math.sin(t * Math.PI * 11);
  return r;
}
// A dotted line from a to b (arms, antlers,
// snowflake spokes, gift ribbon edges).
function lineDots(d, a, b, n, rgb, size, order, rnd) {
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    pushDot(d,
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k,
      rgb, size, order, rnd);
  }
}
// Dots over a sphere surface (velvet balls),
// shaded toward the warm light at front-top.
function sphereDots(d, cx, cy, cz, r, shade,
    order, count, size, rnd) {
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1;
    const az = rnd() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const nx = s * Math.sin(az), ny = u;
    const nz = s * Math.cos(az);
    const lit = 0.30 + 0.70 * Math.max(0,
      nx * -0.35 + ny * 0.55 + nz * 0.75);
    pushDot(d, cx + nx * r, cy + ny * r,
      cz + nz * r,
      shade(Math.min(1, lit * (0.75 + rnd() * 0.4))),
      size * (0.8 + rnd() * 0.45), order, rnd);
  }
}
// Dots over a gift box: faces in the wrap
// colour, ribbon cross over the top and down
// the front, in the contrasting colour.
function boxDots(d, cx, cy, cz, w, h, dep, az,
    wrap, ribbon, order, rnd) {
  const ca = Math.cos(az), sa = Math.sin(az);
  const put = (lx, ly, lz, rgb, size) => {
    pushDot(d, cx + lx * ca + lz * sa, cy + ly,
      cz - lx * sa + lz * ca, rgb, size, order, rnd);
  };
  const nx = Math.max(6, Math.round(w * 12));
  const ny = Math.max(5, Math.round(h * 12));
  const nz = Math.max(6, Math.round(dep * 12));
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= ny; j++) {
      const lx = -w / 2 + w * i / nx;
      const ly = -h / 2 + h * j / ny;
      const rib = Math.abs(lx) < w * 0.09;
      put(lx, ly, dep / 2,
        rib ? ribbon : wrap(0.45 + rnd() * 0.4), 0.5);
      put(lx, ly, -dep / 2, wrap(0.25), 0.5);
    }
  for (let i = 0; i <= nz; i++)
    for (let j = 0; j <= ny; j++) {
      const lz = -dep / 2 + dep * i / nz;
      const ly = -h / 2 + h * j / ny;
      put(w / 2, ly, lz, wrap(0.35 + rnd() * 0.3), 0.5);
      put(-w / 2, ly, lz, wrap(0.35 + rnd() * 0.3), 0.5);
    }
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const lx = -w / 2 + w * i / nx;
      const lz = -dep / 2 + dep * j / nz;
      const rib = Math.abs(lx) < w * 0.09
        || Math.abs(lz) < dep * 0.09;
      put(lx, h / 2, lz,
        rib ? ribbon : wrap(0.6 + rnd() * 0.35), 0.5);
    }
}
// A little red velvet deer standing in the
// branches, in profile facing left like the
// photo's five deer: filled body, raised
// neck and head, small antlers, four slim
// legs, all in velvet dots at azimuth az.
function deerDots(d, cx, cy, cz, az, s,
    order, rnd) {
  const ca = Math.cos(az), sa = Math.sin(az);
  const pt = (lx, ly, lz) => [
    cx + (lx * ca + (lz || 0) * sa) * s,
    cy + ly * s,
    cz + (-lx * sa + (lz || 0) * ca) * s];
  const line = (a, b, n, k, size) => {
    for (const off of [-0.035, 0, 0.035])
      lineDots(d, pt(a[0], a[1], off),
        pt(b[0], b[1], off), n,
        velvetShade(k), size, order, rnd);
  };
  // body: a filled horizontal ellipse
  for (let i = 0; i < 540; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd());
    const p = pt(Math.cos(a) * rr * 0.44,
      Math.sin(a) * rr * 0.21,
      (rnd() - 0.5) * 0.10);
    pushDot(d, p[0], p[1], p[2],
      velvetShade(0.45 + rnd() * 0.5),
      0.55, order, rnd);
  }
  // chest, raised neck and head to the left
  line([-0.34, 0.08], [-0.54, 0.46], 11, 0.55, 0.7);
  line([-0.54, 0.46], [-0.74, 0.42], 7, 0.6, 0.65);
  line([-0.74, 0.42], [-0.82, 0.34], 4, 0.5, 0.55);
  // ears and small branching antlers
  line([-0.52, 0.52], [-0.62, 0.82], 8, 0.65, 0.5);
  line([-0.58, 0.68], [-0.76, 0.78], 5, 0.6, 0.45);
  line([-0.60, 0.78], [-0.54, 0.94], 5, 0.6, 0.45);
  line([-0.46, 0.52], [-0.40, 0.80], 8, 0.6, 0.5);
  line([-0.42, 0.68], [-0.26, 0.80], 5, 0.55, 0.45);
  line([-0.50, 0.50], [-0.34, 0.58], 5, 0.5, 0.5);
  // four slim legs, standing square
  for (const lx of [-0.32, -0.20, 0.28, 0.40]) {
    line([lx, -0.16], [lx + 0.02, -0.62],
      10, 0.45, 0.55);
    line([lx + 0.02, -0.62], [lx - 0.06, -0.66],
      3, 0.4, 0.5);
  }
  // short tail flick at the back
  line([0.44, 0.14], [0.56, 0.02], 5, 0.5, 0.5);
  // one warm glint for the eye
  const eye = pt(-0.64, 0.47, 0.07);
  pushDot(d, eye[0], eye[1], eye[2],
    col(P.goldPale), 0.65, order, rnd);
}
// Azimuth of the velvet cascade's centre at
// height y, following the photo's diagonal:
// top-centre, left at the middle, pouring
// to the bottom-right.
function cascadeAz(y) {
  const pts = TREE.cascade;
  if (y >= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (y <= a[0] && y >= b[0]) {
      const k = (a[0] - y) / (a[0] - b[0]);
      const e = k * k * (3 - 2 * k);
      return a[1] + (b[1] - a[1]) * e;
    }
  }
  return pts[pts.length - 1][1];
}
// One velvet ball: dark underlay sphere so
// it has body, dotted velvet surface shaded
// toward the warm light, one soft glint.
function velvetBall(group, d, cx, cy, cz, r,
    order, rnd) {
  const ball = underMesh(
    new THREE.SphereGeometry(r * 0.95, 22, 16),
    "#560818", 0.95);
  ball.position.set(cx, cy, cz);
  ball.userData.orderBase = order;
  group.add(ball);
  const count = Math.round(90 + r * 430);
  sphereDots(d, cx, cy, cz, r,
    (k) => velvetShade(0.28 + k * 0.72),
    order, count, 0.66, rnd);
  pushDot(d, cx - r * 0.38, cy + r * 0.48,
    cz + r * 0.72, col(P.cream), 0.7, order, rnd);
}

/* ---------- the 9 build steps ---------- */
function step1Init() {
  renderer = new THREE.WebGLRenderer({
    antialias: !CAPTURE, alpha: false });
  renderer.setClearColor(0x010204, 1);
  document.getElementById("animBox")
    .appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x010204, 0.012);
  camera = new THREE.PerspectiveCamera(
    40, W / H, 0.1, 100);
  camera.position.set(0, 0.5, 13.6);
  plant = new THREE.Group();
  scene.add(plant);
  G.ground = new THREE.Group();
  // dark floor the tree, gifts and giant
  // velvet balls stand on (no room: the
  // photo's wall and curtains stay out)
  const disc = new THREE.CircleGeometry(7.6, 72);
  disc.rotateX(-Math.PI / 2);
  const floor = underMesh(disc, "#0a0508", 0.96);
  floor.position.y = TREE.groundY;
  G.ground.add(floor);
  const rnd = mulberry(25);
  const d = newDots();
  // warm and crimson light spilling over the
  // floor round the base, fading outward
  for (let i = 0; i < 1000; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = Math.pow(rnd(), 0.6) * 5.0;
    const warm = Math.exp(-rad * 0.5);
    const base = rnd() < 0.55
      ? mixc(col("#3a2c1c"), col(P.warm), warm)
      : mixc(col("#2c0a12"), col(P.velvetBright),
          warm * 0.85);
    pushDot(d, Math.sin(az) * rad,
      TREE.groundY + 0.02 + rnd() * 0.03,
      Math.cos(az) * rad,
      scalec(base, 0.10 + 0.55 * warm),
      0.3 + rnd() * 0.55,
      Math.min(1, rad / 5.0), rnd);
  }
  G.ground.add(dotsToGroup(d, 46));
  // warm dust motes drifting down through
  // the fairy-light glow, deterministic in t
  const snowN = 320;
  const snowPos = new Float32Array(snowN * 3);
  const snowBase = new Float32Array(snowN * 3);
  const snowSpd = new Float32Array(snowN);
  for (let i = 0; i < snowN; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 0.6 + Math.pow(rnd(), 0.7) * 4.6;
    snowBase[i * 3] = Math.sin(az) * rad;
    snowBase[i * 3 + 1] = rnd() * 8.4;
    snowBase[i * 3 + 2] = Math.cos(az) * rad;
    snowSpd[i] = 0.22 + rnd() * 0.4;
  }
  snowPos.set(snowBase);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position",
    new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xffe2b0, size: 0.038,
    transparent: true, opacity: 0.38,
    depthWrite: false,
    blending: THREE.AdditiveBlending });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  snow.renderOrder = 7;
  snow.userData.fadeTo = 0.38;
  G.ground.add(snow);
  A.snow = { geo: snowGeo, base: snowBase,
    spd: snowSpd, n: snowN };
  // crimson and warm bokeh orbs behind the
  // tree and a soft halo round the foliage
  for (let i = 0; i < 46; i++) {
    const red = i % 3 !== 0;
    const mat = new THREE.SpriteMaterial({
      map: glowTexture(red ? "200,30,60"
        : "255,190,90"),
      transparent: true, opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending });
    const spr = new THREE.Sprite(mat);
    const az = rnd() * Math.PI * 2;
    const rad = 4.8 + rnd() * 4.2;
    spr.position.set(Math.sin(az) * rad,
      -3.2 + rnd() * 7.8, Math.cos(az) * rad - 1.8);
    const s = 0.35 + rnd() * 1.4;
    spr.scale.set(s, s, 1);
    spr.renderOrder = -3;
    spr.userData.glowSprite = true;
    spr.userData.baseOpacity = 0.04 + rnd() * 0.13;
    spr.userData.drift = rnd() * Math.PI * 2;
    spr.userData.homeY = spr.position.y;
    G.ground.add(spr);
    A.bokeh.push(spr);
    A.glowSprites.push(spr);
  }
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture("170,60,50"), transparent: true,
    opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, 0.4, -1.9);
  halo.scale.set(8.6, 9.6, 1);
  halo.renderOrder = -2;
  halo.userData.glowSprite = true;
  halo.userData.baseOpacity = 0.18;
  G.ground.add(halo);
  A.glowSprites.push(halo);
  plant.add(G.ground);
  A.groundDots = A.dots;
}
function step2Tree() {
  // The tall green tree itself: thousands of
  // pine dots over a dark cone, denser and
  // brighter at the branch tips, growing
  // bottom to top in scalloped tiers, ending
  // in a soft foliage tip like the photo.
  G.tree = new THREE.Group();
  const cone = new THREE.CylinderGeometry(
    TREE.topR * 0.9, TREE.baseR * 0.94,
    TREE.topY - TREE.baseY, 48, 1, true);
  const body = underMesh(cone, "#06220f", 0.90);
  body.position.y = (TREE.topY + TREE.baseY) / 2;
  G.tree.add(body);
  const trunk = underMesh(
    new THREE.CylinderGeometry(0.2, 0.28, 0.9, 16),
    "#1c1006", 0.95);
  trunk.position.y = TREE.groundY + 0.4;
  G.tree.add(trunk);
  const rnd = mulberry(101);
  const d = newDots();
  for (let i = 0; i < 15500; i++) {
    const t = Math.pow(rnd(), 0.82);
    const y = TREE.baseY
      + t * (TREE.topY - TREE.baseY);
    const az = rnd() * Math.PI * 2;
    const surf = 0.80 + 0.26 * Math.pow(rnd(), 0.5);
    const r = treeRadius(y) * surf;
    // branch droop: tips hang a little lower
    const droop = surf > 0.9 ? -0.10 * rnd() : 0;
    const tip = Math.max(0, (surf - 0.88) / 0.18);
    const shade = 0.34 + tip * 0.52 + rnd() * 0.30;
    pushDot(d, Math.sin(az) * r, y + droop,
      Math.cos(az) * r, greenShade(shade),
      0.62 + rnd() * 0.44, t, rnd);
  }
  // bright needle tips on the tier edges and
  // a spray of tips crowning the very top
  for (let i = 0; i < 1500; i++) {
    const tier = Math.floor(rnd() * 10);
    const y = TREE.baseY + 0.35 + tier * 0.62
      + (rnd() - 0.5) * 0.16;
    if (y > TREE.topY) continue;
    const az = rnd() * Math.PI * 2;
    const r = treeRadius(y) * (0.98 + rnd() * 0.06);
    pushDot(d, Math.sin(az) * r, y - 0.06,
      Math.cos(az) * r,
      greenShade(0.62 + rnd() * 0.38),
      0.5 + rnd() * 0.35,
      (y - TREE.baseY) / (TREE.topY - TREE.baseY),
      rnd);
  }
  for (let i = 0; i < 260; i++) {
    const v = rnd();
    const az = rnd() * Math.PI * 2;
    const r = 0.22 * (1 - v) * rnd();
    pushDot(d, Math.sin(az) * r,
      TREE.topY - 0.25 + v * 0.42,
      Math.cos(az) * r,
      greenShade(0.38 + rnd() * 0.4),
      0.5, 0.96 + v * 0.04, rnd);
  }
  G.tree.add(dotsToGroup(d, 46));
  plant.add(G.tree);
}
function step3Lights() {
  // Warm fairy lights all through the tree,
  // dense like the photo: two spirals winding
  // base to tip plus hundreds of loose bulbs
  // nestled in the branches, each twinkling
  // on its own phase.
  G.lights = new THREE.Group();
  const rnd = mulberry(202);
  const d = newDots();
  for (const strand of [0, 0.5]) {
    const turns = 8, steps = strand ? 520 : 900;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = -2.7 + t * 6.15;
      const az = (t * turns + strand) * Math.PI * 2;
      const r = treeRadius(y) + 0.06;
      const rgb = rnd() < 0.14
        ? col(P.cream) : col(P.warm);
      pushDot(d, Math.sin(az) * r,
        y + (rnd() - 0.5) * 0.06,
        Math.cos(az) * r,
        scalec(rgb, 0.7 + rnd() * 0.45),
        strand ? 0.55 : 0.8, t, rnd);
    }
  }
  for (let i = 0; i < 920; i++) {
    const y = -2.65 + rnd() * 6.1;
    const az = rnd() * Math.PI * 2;
    const r = treeRadius(y) * (0.88 + rnd() * 0.16);
    pushDot(d, Math.sin(az) * r, y,
      Math.cos(az) * r,
      scalec(col(P.warm), 0.55 + rnd() * 0.6),
      0.55 + rnd() * 0.45,
      (y + 2.7) / 6.15, rnd);
  }
  G.lights.add(dotsToGroup(d, 46));
  plant.add(G.lights);
}
function step4Cascade() {
  // The signature cascade: deep-red velvet
  // balls pouring diagonally down the tree,
  // small at the tip, swelling as they fall,
  // clustered thick along the photo's path
  // and spilling toward the bottom-right.
  // A slimmer echo cascade wraps the back so
  // the orbit never finds a bare side.
  G.cascade = new THREE.Group();
  const rnd = mulberry(303);
  const d = newDots();
  const rows = 26;
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const y = 3.42 - t * 5.95;
    const azC = cascadeAz(y);
    const count = 2 + Math.round(t * 2.2);
    for (let j = 0; j < count; j++) {
      const spread = 0.22 + t * 0.50;
      const az = azC
        + (rnd() * 2 - 1) * spread;
      const yy = y + (rnd() - 0.5) * 0.34;
      const rBall = (0.12 + t * 0.26)
        * (0.80 + rnd() * 0.45);
      const r = treeRadius(yy) + rBall * 0.30;
      velvetBall(G.cascade, d,
        Math.sin(az) * r, yy, Math.cos(az) * r,
        rBall, Math.min(1, t * 1.04), rnd);
    }
    // back echo: fewer, smaller balls
    {
      const az = azC + Math.PI
        + (rnd() * 2 - 1) * 0.4;
      const rBall = (0.11 + t * 0.20)
        * (0.8 + rnd() * 0.4);
      const r = treeRadius(y) + rBall * 0.3;
      velvetBall(G.cascade, d,
        Math.sin(az) * r, y, Math.cos(az) * r,
        rBall, Math.min(1, t * 1.04), rnd);
    }
  }
  // a few stray small balls off the path,
  // like the photo's scattered singles
  for (let i = 0; i < 16; i++) {
    const y = -2.2 + rnd() * 5.2;
    const az = cascadeAz(y)
      + (rnd() < 0.5 ? -1 : 1)
      * (0.75 + rnd() * 0.7);
    const rBall = 0.13 + rnd() * 0.14;
    const r = treeRadius(y) + rBall * 0.3;
    velvetBall(G.cascade, d,
      Math.sin(az) * r, y, Math.cos(az) * r,
      rBall, (3.42 - y) / 5.95, rnd);
  }
  G.cascade.add(dotsToGroup(d, 46));
  plant.add(G.cascade);
}
function step5Deer() {
  // Five little red velvet deer standing in
  // the branches along the cascade, facing
  // left like the photo: near the top, the
  // middle-left cluster, mid-right, low
  // centre and low-left. Two more round the
  // back for the orbit.
  G.deer = new THREE.Group();
  const rnd = mulberry(404);
  const d = newDots();
  const deerAt = (az, y, s, order) => {
    const r = treeRadius(y) + 0.40;
    deerDots(d, Math.sin(az) * r, y,
      Math.cos(az) * r, az, s, order, rnd);
  };
  deerAt(-0.58, 2.28, 0.66, 0.12);
  deerAt(-0.60, 0.72, 0.78, 0.34);
  deerAt(0.45, -0.20, 0.76, 0.52);
  deerAt(-0.18, -1.62, 0.82, 0.7);
  deerAt(-0.88, -2.18, 0.72, 0.84);
  deerAt(2.75, 0.9, 0.74, 0.44);
  deerAt(-2.85, -1.15, 0.78, 0.62);
  G.deer.add(dotsToGroup(d, 46));
  plant.add(G.deer);
}
function step6GiftsBalls() {
  // Deep-red gift boxes with dark ribbon at
  // the base-left, and the giant velvet balls
  // the cascade spills onto the floor at the
  // base-right, exactly like the photo. Two
  // pinecones sit at the front-left corner.
  G.base = new THREE.Group();
  const rnd = mulberry(505);
  const d = newDots();
  const gifts = [
    { x: -2.35, z: 1.25, w: 1.05, h: 1.0,
      dep: 0.95, az: 0.14 },
    { x: -1.72, z: 2.18, w: 0.92, h: 0.82,
      dep: 0.85, az: -0.08 },
    { x: -0.42, z: 2.05, w: 1.22, h: 1.12,
      dep: 1.0, az: 0.05 },
    { x: -2.85, z: 0.25, w: 0.9, h: 0.85,
      dep: 0.85, az: 0.55 },
    { x: 0.15, z: -2.7, w: 1.0, h: 0.9,
      dep: 0.9, az: 3.08 },
    { x: -2.2, z: -1.9, w: 0.9, h: 0.8,
      dep: 0.85, az: 2.35 },
    { x: 2.35, z: -1.95, w: 0.9, h: 0.85,
      dep: 0.85, az: -2.35 }
  ];
  gifts.forEach((g, i) => {
    const cy = TREE.groundY + g.h / 2;
    const box = underMesh(
      new THREE.BoxGeometry(g.w, g.h, g.dep),
      "#26020c", 0.95);
    box.position.set(g.x, cy, g.z);
    box.rotation.y = g.az;
    box.userData.orderBase = 0.08 + i * 0.07;
    G.base.add(box);
    boxDots(d, g.x, cy, g.z, g.w, g.h, g.dep, g.az,
      (k) => velvetShade(0.38 + k * 0.58),
      velvetShade(0.04), 0.08 + i * 0.07, rnd);
  });
  // giant floor balls, biggest at the right,
  // shrinking as they roll toward the front
  const giants = [
    [1.22, 1.50, 0.58], [2.28, 0.92, 0.78],
    [3.05, 1.68, 0.46], [1.85, 2.38, 0.36],
    [2.78, 2.50, 0.31], [0.68, 2.26, 0.40],
    [-0.6, -2.75, 0.55], [1.7, -2.45, 0.62]
  ];
  giants.forEach((b, i) => {
    velvetBall(G.base, d, b[0],
      TREE.groundY + b[2] * 0.94, b[1], b[2],
      0.45 + i * 0.06, rnd);
  });
  // pinecones at the front-left, as in the
  // photo's bottom corner
  for (const pc of [[-2.58, 2.95], [-2.32, 3.12]]) {
    for (let i = 0; i < 150; i++) {
      const v = rnd();
      const a = rnd() * Math.PI * 2;
      const rr = 0.14 * Math.sin(v * Math.PI * 0.85);
      pushDot(d, pc[0] + Math.sin(a) * rr,
        TREE.groundY + 0.30 - v * 0.30,
        pc[1] + Math.cos(a) * rr,
        scalec(col(P.cone), 0.45 + rnd() * 0.85),
        0.5, 0.9, rnd);
    }
  }
  G.base.add(dotsToGroup(d, 46));
  plant.add(G.base);
}
function step7Sparkles() {
  // Finishing sparkles flashing on the
  // velvet balls and fairy lights, and a
  // warm glow breathing behind the tip.
  G.sparkle = new THREE.Group();
  const rnd = mulberry(606);
  const glowMat = new THREE.SpriteMaterial({
    map: glowTexture("255,170,90"),
    transparent: true, opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending });
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, 2.6, -0.6);
  glow.scale.set(4.6, 5.2, 1);
  glow.renderOrder = 3;
  glow.userData.glowSprite = true;
  glow.userData.baseOpacity = 0.20;
  G.sparkle.add(glow);
  A.glowSprites.push(glow);
  const sparkTex = starTexture();
  const spots = [
    [0.35, 3.35, 0.55], [-0.5, 2.5, 0.95],
    [0.75, 1.9, 1.05], [-1.25, 1.15, 1.35],
    [0.15, 0.55, 1.85], [-1.5, -0.25, 1.7],
    [1.05, -0.85, 1.95], [-0.45, -1.45, 2.25],
    [1.75, -1.85, 1.9], [0.55, -2.35, 2.4],
    [2.45, -2.7, 1.85], [-1.85, -2.6, 2.0]
  ];
  spots.forEach((p, i) => {
    const mat = new THREE.SpriteMaterial({
      map: sparkTex, transparent: true,
      opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending });
    const spr = new THREE.Sprite(mat);
    spr.position.set(p[0], p[1], p[2]);
    spr.renderOrder = 8;
    spr.userData.sparkle = true;
    spr.userData.orderBase = 0.08 + i * 0.06;
    spr.userData.phase = rnd() * Math.PI * 2;
    spr.userData.speed = 1.6 + rnd() * 1.4;
    spr.userData.baseScale = 0.34 + rnd() * 0.30;
    spr.userData.bornK = 0;
    G.sparkle.add(spr);
    A.sparkles.push(spr);
  });
  plant.add(G.sparkle);
}
function step8Camera(t) {
  // Camera (mr's fix): FRONT is azimuth 0,
  // velvet cascade sweeping down to the
  // bottom-right, deer in the branches,
  // gifts base-left, giant balls base-right,
  // exactly like the photo. While the tree
  // builds, the camera starts at the front,
  // makes one full 360-degree orbit, and
  // ENDS facing the FRONT the moment the
  // build completes. It pauses on that front
  // view, then rises straight up to a TOP
  // view in the same front orientation and
  // holds 3 seconds. The finished tree is
  // never shown from the back side.
  const ease = (k) => k <= 0 ? 0 : k >= 1 ? 1
    : k * k * (3 - 2 * k);
  const lerp = (a, b, k) => a + (b - a) * k;
  let az, el, dist, ty;
  if (A.mode === "preview") {
    // Showcase of the FINISHED tree, front
    // side only: front, a gentle swing to
    // the front-left, back to front, rise
    // to the front top view, down to front,
    // a swing to the front-right, and home
    // to front. Azimuth never leaves the
    // front arc, so the back side never
    // appears. 15 s loop.
    const keys = [
      [0.0, 0.00, 0.10], [2.5, -0.48, 0.14],
      [5.0, 0.00, 0.10], [7.5, 0.00, 1.36],
      [10.0, 0.00, 0.10], [12.5, 0.48, 0.14],
      [15.0, 0.00, 0.10]
    ];
    const pt = t % 15;
    let i = 0;
    while (i < keys.length - 2
        && pt > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1];
    const k = ease((pt - a[0]) / (b[0] - a[0]));
    az = lerp(a[1], b[1], k);
    el = lerp(a[2], b[2], k);
    const rise = Math.max(0, Math.min(1,
      (el - 0.10) / 1.26));
    dist = lerp(13.7, 12.5, rise);
    ty = lerp(0.35, 0.15, rise);
  } else {
    const rt = A.reelT;
    if (rt < 17.8) {
      // full 360 orbit while building, phased
      // to land exactly on the front (az 0)
      const k = rt / 17.8;
      const spin = k + 0.05 * Math.sin(k * Math.PI * 2)
        / Math.PI;
      az = spin * Math.PI * 2;
      el = lerp(0.16, 0.10, ease(k));
      dist = lerp(14.2, 13.7, ease(k));
      ty = 0.35;
    } else if (rt < 18.7) {
      // pause square on the front view
      az = 0; el = 0.10; dist = 13.7; ty = 0.35;
    } else {
      // rise in front orientation to the top
      // view, then hold there exactly 3 s
      const rise = ease((rt - 18.7) / 1.5);
      az = 0;
      el = lerp(0.10, 1.36, rise);
      dist = lerp(13.7, 12.5, rise);
      ty = lerp(0.35, 0.15, rise);
    }
  }
  camera.position.set(
    Math.sin(az) * Math.cos(el) * dist,
    ty + Math.sin(el) * dist,
    Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(0, ty, 0);
}
function step9AnimationLoop(t) {
  // The living loop: camera, fairy lights
  // twinkling, warm dust drifting down,
  // sparkles flashing on the velvet balls,
  // bokeh drifting, glow breathing.
  step8Camera(t);
  if (A.snow) {
    const pos = A.snow.geo.attributes.position;
    for (let i = 0; i < A.snow.n; i++) {
      const fall = (A.snow.base[i * 3 + 1]
        - t * A.snow.spd[i]) % 8.4;
      pos.array[i * 3 + 1] = TREE.groundY
        + (fall < 0 ? fall + 8.4 : fall);
      pos.array[i * 3] = A.snow.base[i * 3]
        + Math.sin(t * 0.7 + i) * 0.12;
    }
    pos.needsUpdate = true;
  }
  const az = Math.atan2(camera.position.x,
    camera.position.z);
  for (const s of A.sparkles) {
    const wave = Math.sin(az * 3 + s.userData.phase
      + t * s.userData.speed);
    const flash = Math.pow(Math.max(wave, 0), 6);
    const born = s.userData.bornK || 0;
    s.material.opacity = born
      * (0.08 + 0.92 * flash);
    const sc = s.userData.baseScale
      * (0.55 + 0.75 * flash) * born;
    s.scale.set(Math.max(sc, 0.001),
      Math.max(sc, 0.001), 1);
    s.material.rotation = t * 0.25
      + s.userData.phase;
  }
  for (const b of A.bokeh)
    b.position.y = b.userData.homeY
      + Math.sin(t * 0.24 + b.userData.drift) * 0.22;
  const breathe = 0.93 + 0.07 * Math.sin(t * 0.9);
  for (const g of A.glowSprites)
    if (g.material.opacity > 0)
      g.material.opacity = Math.min(1,
        g.material.opacity * breathe
        + g.userData.baseOpacity * 0.02);
  for (const m of A.mats) {
    if (m.uniforms.uTime)
      m.uniforms.uTime.value = t;
    if (m.uniforms.uGlow)
      m.uniforms.uGlow.value =
        A.mode === "preview" ? 1 : A.glowK;
  }
}

/* ============================================================
   Driver: timeline, code panel, controls.
   (Not part of the scene source shown in the panel.)
   ============================================================ */
// Build 17.8 s with a full 360 orbit ending on
// the FRONT (steps 1-7), front pause + rise to
// the top view 17.8-20.2 (step 8 code types),
// then the top view holds exactly 3 s (step 9
// code types over the hold). Total 23.2 s.
const STEPS = [
  { name: "Dark floor + glow", dur: 1.8, fn: step1Init, key: "ground" },
  { name: "Green tree tiers", dur: 3.8, fn: step2Tree, key: "tree" },
  { name: "Warm fairy lights", dur: 2.4, fn: step3Lights, key: "lights" },
  { name: "Red velvet cascade", dur: 3.2, fn: step4Cascade, key: "cascade" },
  { name: "Red velvet deer", dur: 2.2, fn: step5Deer, key: "deer" },
  { name: "Gifts + giant balls", dur: 2.4, fn: step6GiftsBalls, key: "base" },
  { name: "Sparkles + glow", dur: 2.0, fn: step7Sparkles, key: "sparkle" },
  { name: "Front pause, rise to top", dur: 2.4, fn: null, key: null },
  { name: "Animation loop · hold", dur: 3.0, fn: null, key: null }
];
const BUILD_END = 17.8;
const HOLD_START = 20.2;
const REEL_TOTAL = 23.2;
const stepStart = [];
{ let acc = 0;
  for (const s of STEPS) { stepStart.push(acc); acc += s.dur; } }

const params = new URLSearchParams(location.search);
const CAPTURE = params.has("capture");
const ANIMONLY = params.has("animonly");
if (CAPTURE) document.body.classList.add("capture");
const reduced = matchMedia(
  "(prefers-reduced-motion: reduce)").matches;
const MOTION = reduced ? 0.35 : 1;

let mode = params.get("mode") === "reel" ? "reel" : "preview";
let playing = true;
let sceneT = 0;
let reelT = 0;
let executed = STEPS.map(() => false);
let currentStep = -1;
let helpersShown = false;

const stageEl = document.getElementById("stage");
const animBox = document.getElementById("animBox");
const codePanel = document.getElementById("codePanel");
const codeScroll = document.getElementById("codeScroll");
const codeStatus = document.getElementById("codeStatus");
const progressTrack = document.getElementById("progressTrack");
const progressBar = document.getElementById("progressBar");
const fpsEl = document.getElementById("fps");

function genProgress(idx, t) {
  const raw = Math.min(1, Math.max(0,
    (t - stepStart[idx]) / STEPS[idx].dur));
  return raw * raw * (3 - 2 * raw);
}
function resetScene() {
  for (const key of Object.keys(G)) {
    if (key === "ground") continue;
    const g = G[key];
    if (g.parent) g.parent.remove(g);
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    delete G[key];
  }
  const keepMats = new Set();
  const keepGlow = new Set();
  if (G.ground) G.ground.traverse((o) => {
    if (o.material) keepMats.add(o.material);
    if (o.userData.glowSprite) keepGlow.add(o);
  });
  A.mats = A.mats.filter((m) => keepMats.has(m));
  A.glowSprites = A.glowSprites
    .filter((g) => keepGlow.has(g));
  A.dots = A.groundDots;
  A.glowK = 0;
  A.sparkles = [];
  executed = STEPS.map(() => false);
  executed[0] = true;
  currentStep = -1;
}
function executeStep(i) {
  if (executed[i]) return;
  executed[i] = true;
  const s = STEPS[i];
  if (s.fn && i > 0) s.fn();
  if (s.key && G[s.key]) setReveal(G[s.key], 0);
}
function applyReveals() {
  if (mode === "preview") {
    for (const s of STEPS) {
      if (s.key && G[s.key])
        setReveal(G[s.key], 1);
    }
    return;
  }
  STEPS.forEach((s, i) => {
    if (!s.key) return;
    if (reelT >= stepStart[i]) executeStep(i);
    const g = G[s.key];
    if (!g) return;
    setReveal(g, genProgress(i, reelT));
  });
}
function stepAt(t) {
  let idx = 0;
  STEPS.forEach((s, i) => { if (t >= stepStart[i]) idx = i; });
  return idx;
}
function renderFrame() {
  A.mode = mode;
  A.reelT = reelT;
  applyReveals();
  step9AnimationLoop(sceneT * MOTION);
  renderer.render(scene, camera);
  if (mode === "reel" && blockEls.length) {
    const idx = stepAt(Math.min(reelT, REEL_TOTAL - 0.001));
    if (idx !== currentStep) {
      currentStep = idx;
      updateCodePanel(idx);
    }
    scrollCode(reelT);
    updateCodeLines(idx, genProgress(idx, reelT));
    if (reelT >= HOLD_START && !helpersShown
        && blockEls.length) {
      helpersShown = true;
      const el = blockEls[blockEls.length - 1];
      el.classList.remove("future");
      el.classList.add("past");
      codeStatus.textContent =
        "▶ helpers · dots + plumbing";
      codeScroll.scrollTop = Math.max(0,
        el.offsetTop - codeScroll.clientHeight * 0.2);
    }
    progressBar.style.width =
      Math.min(100, reelT / REEL_TOTAL * 100) + "%";
  }
}

/* ---------- code panel: prints the real source ---------- */
function esc(s) {
  return s.replace(/&/g, "&amp;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function highlight(line) {
  const com = line.indexOf("//");
  let code = line, comment = "";
  if (com >= 0 && line.indexOf('"') < 0
      || (com >= 0 && com < line.indexOf('"'))) {
    code = line.slice(0, com);
    comment = line.slice(com);
  }
  let out = esc(code)
    .replace(/(&quot;[^&]*?&quot;|"[^"]*")/g,
      '<span class="tok-str">$1</span>')
    .replace(/\b(const|let|var|function|return|for|of|in|if|else|new|typeof)\b/g,
      '<span class="tok-kw">$1</span>')
    .replace(/\b(\d+\.?\d*)\b/g,
      '<span class="tok-num">$1</span>')
    .replace(/\b([A-Za-z_$][\w$]*)(?=\()/g,
      '<span class="tok-fn">$1</span>');
  if (comment) {
    out += '<span class="tok-com">'
      + esc(comment) + "</span>";
  }
  return out || " ";
}
const HELPERS = [mulberry, col, mixc, scalec,
  greenShade, velvetShade, newDots,
  pushDot, dotsToGroup, setReveal, underMesh,
  glowTexture, starTexture, treeRadius,
  lineDots, sphereDots, boxDots, deerDots,
  cascadeAz, velvetBall];
let blockEls = [];
function buildCodePanel() {
  const header = [
    "// Festival 002 — Red Velvet Tree,",
    "// LED style. From mr's photo: tall",
    "// green tree, deep-red velvet balls",
    "// cascading small-to-huge down to",
    "// the bottom-right, red deer in the",
    "// branches, warm fairy lights, red",
    "// gifts base-left — glowing dots",
    "// on black, warm dust drifting.",
    "// Camera: full 360 orbit while it",
    "// builds, ending on the FRONT, a",
    "// pause, then rise in front",
    "// orientation to a TOP view, hold",
    "// 3 s. Lights twinkle throughout.",
    "// This is the actual code lighting",
    "// the tree above, step by step.",
    "const W = " + W + ", H = " + H + ";",
    "const P = " + JSON.stringify(P, null, 1)
      .replace(/\n/g, "\n  ") + ";",
    "const TREE = "
      + JSON.stringify(TREE, null, 1)
        .replace(/\n/g, "\n  ") + ";",
    "let renderer, scene, camera, plant;",
    "const CAPTURE = " + CAPTURE + ";",
    "const G = {};  // built groups",
    "const A = {};  // animated parts",
    "const VERT = `" + VERT + "`;",
    "const FRAG = `" + FRAG + "`;"
  ].join("\n");
  const blocks = [{ title: null, src: header, step: -1 }];
  const stepFns = [step1Init, step2Tree,
    step3Lights, step4Cascade, step5Deer,
    step6GiftsBalls, step7Sparkles,
    step8Camera, step9AnimationLoop];
  STEPS.forEach((s, i) => {
    blocks.push({
      title: "// ── Step " + (i + 1) + "/9 · "
        + s.name + " ──",
      src: stepFns[i].toString(),
      step: i
    });
  });
  blocks.push({
    title: "// ── helpers (dots + plumbing) ──",
    src: HELPERS.map((f) => f.toString()).join("\n"),
    step: 99
  });
  const body = document.getElementById("codeBody");
  body.innerHTML = "";
  blockEls = [];
  let lineNo = 1;
  for (const b of blocks) {
    const div = document.createElement("div");
    div.className = "block future";
    div.dataset.step = b.step;
    const lines = (b.title ? b.title + "\n" : "")
      + b.src;
    div.innerHTML = lines.split("\n").map((ln) =>
      '<div class="line"><span class="ln">'
      + (lineNo++) + '</span><span class="lc">'
      + highlight(ln) + "</span></div>").join("");
    body.appendChild(div);
    div._lines = Array.from(div.children);
    blockEls.push(div);
  }
}
function updateCodePanel(idx) {
  for (const el of blockEls) {
    const st = Number(el.dataset.step);
    el.classList.toggle("current", st === idx);
    el.classList.toggle("past", st < idx);
    el.classList.toggle("future", st > idx);
  }
  codeStatus.textContent = "▶ Step " + (idx + 1)
    + "/9 · " + STEPS[idx].name;
}
function scrollCode(t) {
  if (!blockEls.length || !codeScroll.clientHeight) return;
  const viewH = codeScroll.clientHeight;
  const idx = stepAt(Math.min(t, REEL_TOTAL - 0.001));
  const el = blockEls[idx + 1];
  const gen = genProgress(idx, t);
  codeScroll.scrollTop = Math.max(0,
    el.offsetTop + gen * el.offsetHeight
    - viewH * (0.52 + 0.06 * gen));
}
let codeLineStep = -1, codeShown = -1;
function updateCodeLines(idx, gen) {
  const el = blockEls[idx + 1];
  if (!el || !el._lines) return;
  if (idx !== codeLineStep) {
    const prev = blockEls[codeLineStep + 1];
    if (prev && prev._lines) {
      for (const ln of prev._lines) {
        ln.classList.remove("shown", "typing");
      }
    }
    codeLineStep = idx;
    codeShown = -1;
  }
  const count = el._lines.length;
  const shown = Math.max(1, Math.ceil(gen * count));
  if (shown === codeShown) return;
  codeShown = shown;
  el._lines.forEach((ln, i) => {
    ln.classList.toggle("shown", i < shown);
    ln.classList.toggle("typing", i === shown - 1);
  });
}
/* ---- layout: visual 65% / code 35%, no strip ---- */
let dprScale = CAPTURE ? 1
  : Math.min(window.devicePixelRatio || 1, 1.35);
function layout() {
  const wrap = document.getElementById("stageWrap");
  const availW = wrap.clientWidth - (CAPTURE ? 0 : 20);
  const availH = wrap.clientHeight - (CAPTURE ? 0 : 14);
  const showCode = mode === "reel" && !ANIMONLY;
  const aspect = showCode ? 1080 / 1920 : W / H;
  let w = availW, h = w / aspect;
  if (h > availH) { h = availH; w = h * aspect; }
  stageEl.style.width = Math.floor(w) + "px";
  stageEl.style.height = Math.floor(h) + "px";
  const animH = showCode ? h * 0.65 : h;
  animBox.style.width = Math.floor(w) + "px";
  animBox.style.height = Math.floor(animH) + "px";
  if (showCode) {
    codePanel.style.height =
      Math.floor(h - animH) + "px";
  }
  const sizeKey = mode + ":" + Math.round(w)
    + "x" + Math.round(animH) + "@" + dprScale;
  if (renderer && sizeKey !== layout._key) {
    layout._key = sizeKey;
    renderer.setPixelRatio(1);
    renderer.setSize(
      Math.max(2, Math.round(w * dprScale)),
      Math.max(2, Math.round(animH * dprScale)),
      false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    const pxScale = Math.max(2,
      Math.round(animH * dprScale)) / H;
    for (const m of A.mats)
      if (m.userData.baseSize)
        m.uniforms.uScale.value =
          m.userData.baseSize * pxScale;
  }
  if (showCode) scrollCode(reelT);
}
window.addEventListener("resize", layout);

/* ---------- mode + transport ---------- */
const btnPreview = document.getElementById("btnPreview");
const btnReel = document.getElementById("btnReel");
const btnPlay = document.getElementById("btnPlay");
const btnReplay = document.getElementById("btnReplay");
function setMode(next, keepTime) {
  mode = next;
  if (mode === "reel" && !ANIMONLY && !blockEls.length)
    buildCodePanel();
  stageEl.classList.toggle("reel",
    mode === "reel" && !ANIMONLY);
  btnPreview.classList.toggle("on", mode === "preview");
  btnReel.classList.toggle("on", mode === "reel");
  progressTrack.classList.toggle("show",
    mode === "reel" && !ANIMONLY);
  resetScene();
  if (mode === "preview") {
    STEPS.forEach((s, i) => executeStep(i));
    if (!keepTime) sceneT = 0;
  } else {
    if (!keepTime) { reelT = 0; sceneT = 0; }
    currentStep = -1;
    helpersShown = false;
  }
  layout();
  renderFrame();
}
btnPreview.addEventListener("click",
  () => setMode("preview"));
btnReel.addEventListener("click",
  () => setMode("reel"));
btnPlay.addEventListener("click", () => {
  playing = !playing;
  btnPlay.textContent = playing ? "Pause" : "Play";
});
btnReplay.addEventListener("click", () => {
  if (mode === "reel") setMode("reel");
  else { sceneT = 0; renderFrame(); }
  if (!playing) btnPlay.click();
});

/* ---------- main loop with truthful FPS ---------- */
let adaptAt = 0;
let lastMs = performance.now();
let fpsEma = 0, fpsShownAt = 0;
function tick(nowMs) {
  requestAnimationFrame(tick);
  const dtMs = nowMs - lastMs;
  lastMs = nowMs;
  if (dtMs > 0 && dtMs < 1000) {
    const fps = 1000 / dtMs;
    fpsEma = fpsEma ? fpsEma * 0.92 + fps * 0.08 : fps;
  }
  if (nowMs - fpsShownAt > 500) {
    fpsShownAt = nowMs;
    fpsEl.textContent = Math.round(fpsEma) + " FPS";
  }
  if (!CAPTURE && nowMs - adaptAt > 2500
      && fpsEma > 0 && fpsEma < 24
      && dprScale > 0.55) {
    adaptAt = nowMs;
    dprScale = Math.max(0.55, dprScale * 0.8);
    layout();
  }
  if (!playing || CAPTURE) return;
  const dt = Math.min(dtMs / 1000, 0.1);
  sceneT += dt;
  if (mode === "reel") {
    reelT += dt;
    if (reelT > REEL_TOTAL + 1.2) {
      setMode("reel");  // loop the reel
      return;
    }
  }
  renderFrame();
}

/* ---------- deterministic capture API ---------- */
window.__velvetTree = {
  ready: false,
  setTime: function (t, m) {
    if (m && m !== mode) setMode(m, true);
    sceneT = t;
    if (mode === "reel") {
      reelT = t;
      currentStep = -1;
      helpersShown = false;
      resetScene();
      STEPS.forEach((s, i) => {
        if (t >= stepStart[i]) executeStep(i);
      });
    }
    layout();
    renderFrame();
    return { mode: mode, t: t,
      step: mode === "reel" ? stepAt(t) + 1 : 9,
      dots: A.dots,
      cam: camera.position.toArray() };
  },
  seekSeq: function (t) {
    if (mode !== "reel") setMode("reel", true);
    sceneT = t;
    reelT = t;
    STEPS.forEach((s, i) => {
      if (t >= stepStart[i]) executeStep(i);
    });
    layout();
    renderFrame();
    return { mode: mode, t: t,
      step: stepAt(t) + 1, dots: A.dots };
  },
  seekPreview: function (t) {
    if (mode !== "preview") setMode("preview", true);
    sceneT = t;
    layout();
    renderFrame();
    return { mode: mode, t: t, dots: A.dots,
      cam: camera.position.toArray() };
  },
  stats: function () {
    return { dots: A.dots, mode: mode,
      buildEnd: BUILD_END, total: REEL_TOTAL };
  }
};
window.__tree = window.__velvetTree;

/* ---------- boot (deferred past first paint) ---------- */
const startT = parseFloat(params.get("t") || "NaN");
requestAnimationFrame(() => setTimeout(() => {
  step1Init();
  executed[0] = true;
  layout();
  setMode(mode, !isNaN(startT));
  if (!isNaN(startT)) {
    window.__velvetTree.setTime(startT, mode);
  }
  layout();
  renderFrame();
  window.__velvetTree.ready = true;
  requestAnimationFrame(tick);
}, 0));
