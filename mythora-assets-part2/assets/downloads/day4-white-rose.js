"use strict";
window.addEventListener("error", function (e) {
  var b = document.getElementById("errBox");
  if (b) { b.style.display = "block";
    b.textContent = "Error: " + e.message; }
});

/* ============================================================
   Flower 006 — White Rose, from mr's photo, built
   in the LED style: glowing light dots on black,
   like the follower blue LED flowers. A dew-covered
   white rose head: broad outer petals opening flat
   and curling back, whorl over whorl of pearl-white
   petals, a tight spiral heart, green sepals, stem
   with thorns and rose leaves, bright droplet dots,
   silver bokeh in the dark, fallen petals below.
   Camera (mr, same as before): a full 360
   orbit WHILE the rose builds, then rise to a TOP
   view and hold 3 s. The flower sways gently the
   whole time. No "Suggested by" strip. A subtle
   transparent "Mythora" watermark sits bottom-
   right of the visual panel (mr, 2026-12-20).
   The code panel in Reel mode prints the very
   functions below (via Function.toString), so the
   code on screen is the code growing the rose.
   ============================================================ */
const W = 1080, H = 1248;  // animation frame (65% of reel)
const P = {          // photo palette, as LED colours
  ink: "#010204", shadow: "#1e293b",
  slate: "#475569", silver: "#94a3b8",
  mist: "#cbd5e1", pearl: "#e8eef6",
  white: "#ffffff", cream: "#fff6e3",
  leafDeep: "#03240f", leaf: "#0a7a30",
  leafBright: "#2ee66b", stem: "#0d8a38",
  thorn: "#b45309", beam: "#dbeafe"
};
const ROSE = { bloomY: 0.95, groundY: -3.55 };
let renderer, scene, camera, plant;
const G = {};  // built groups, one per step
const A = { mats: [], dots: 0, groundDots: 0,
  glowK: 0, sparkles: [], glowSprites: [],
  bokeh: [], surfaces: [], reelT: 0,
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
  float twinkle = 0.90 + 0.10 *
    sin(uTime * 2.3 + aPhase * 6.2831);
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

// Faint dark surface under the LED dots of each petal
// and leaf: it gives the cup real form and hides the
// dots behind it, while the dots stay the light.
// kind 1 is the wet ground pool.
const SURF_VERT = `
attribute float aOrder;
uniform float uReveal;
varying vec2 vUv;
varying float vBorn;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vWorld;
void main() {
  vUv = uv;
  float k = smoothstep(aOrder, aOrder + 0.30,
    uReveal * 1.30);
  vBorn = k;
  vec3 pos = position * (0.10 + 0.90 * k);
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vNormal = normalMatrix * normal;
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const SURF_FRAG = `
uniform float uTime;
uniform float uGlow;
uniform float uKind;
uniform float uAlpha;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform vec3 uColEdge;
varying vec2 vUv;
varying float vBorn;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vWorld;
float hash(vec2 p) {
  return fract(sin(dot(p,
    vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  if (vBorn < 0.01) discard;
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(vView);
  float fres = pow(1.0 - abs(dot(N, V)), 2.2);
  float u = vUv.x * 2.0 - 1.0;
  float v = vUv.y;
  vec3 c;
  float alpha = uAlpha;
  if (uKind < 0.5) {
    c = mix(uColA, uColB, smoothstep(0.0, 0.55, v));
    c = mix(c, uColC, smoothstep(0.5, 1.0, v)
      * (0.35 + 0.65 * abs(u)));
    float vein = 0.90 + 0.10
      * sin(u * 30.0 + v * 5.0);
    c *= vein;
    float shade = 0.55 + 0.45
      * clamp(N.z * 0.7 + N.y * 0.45, 0.0, 1.0);
    c *= shade;
    float rim = smoothstep(0.68, 1.0, abs(u))
      * smoothstep(0.25, 0.85, v);
    float tip = smoothstep(0.82, 1.0, v);
    c += uColEdge * (rim * 0.20 + tip * 0.15
      + fres * 0.20) * (0.75 + 0.45 * uGlow);
  } else {
    float r = length(vWorld.xz);
    c = mix(uColB, uColA, smoothstep(0.0, 6.5, r));
    float pool = exp(-r * r * 0.16);
    c += uColC * pool * 0.30;
    float ripple = sin(r * 14.0 - uTime * 2.2)
      * exp(-r * 1.15);
    c += uColEdge * max(ripple, 0.0) * 0.13;
    vec2 cell = floor(vWorld.xz * 22.0);
    float glint = step(0.982, hash(cell))
      * (0.5 + 0.5 * sin(uTime * 2.6
        + hash(cell + 3.0) * 40.0));
    c += uColEdge * glint * pool * 0.7;
    alpha = uAlpha * smoothstep(7.2, 4.6, r);
  }
  gl_FragColor = vec4(c, alpha * vBorn);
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
function roseShade(k) {
  k = Math.max(0, Math.min(1, k));
  if (k < 0.28)
    return mixc(col(P.shadow), col(P.slate),
      k / 0.28);
  if (k < 0.55)
    return mixc(col(P.slate), col(P.silver),
      (k - 0.28) / 0.27);
  if (k < 0.80)
    return mixc(col(P.silver), col(P.mist),
      (k - 0.55) / 0.25);
  if (k < 0.93)
    return mixc(col(P.mist), col(P.pearl),
      (k - 0.80) / 0.13);
  return mixc(col(P.pearl), col(P.white),
    (k - 0.93) / 0.07);
}
function greenShade(k) {
  k = Math.max(0, Math.min(1, k));
  if (k < 0.45)
    return mixc(col(P.leafDeep), col(P.leaf), k / 0.45);
  if (k < 0.85)
    return mixc(col(P.leaf), col(P.leafBright),
      (k - 0.45) / 0.40);
  return mixc(col(P.leafBright), col("#c9ffd9"),
    (k - 0.85) / 0.15);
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
  if (group === G.beam) A.glowK = k;
}
function surfMesh(geo, kind, cols, opts) {
  opts = opts || {};
  const mat = new THREE.ShaderMaterial({
    vertexShader: SURF_VERT,
    fragmentShader: SURF_FRAG,
    transparent: true,
    depthWrite: kind < 0.5,
    side: THREE.DoubleSide,
    uniforms: {
      uReveal: { value: 0 }, uTime: { value: 0 },
      uGlow: { value: 0 },
      uKind: { value: kind },
      uAlpha: { value: opts.alpha == null
        ? 0.42 : opts.alpha },
      uColA: { value: new THREE.Vector3(
        cols[0][0], cols[0][1], cols[0][2]) },
      uColB: { value: new THREE.Vector3(
        cols[1][0], cols[1][1], cols[1][2]) },
      uColC: { value: new THREE.Vector3(
        cols[2][0], cols[2][1], cols[2][2]) },
      uColEdge: { value: new THREE.Vector3(
        cols[3][0], cols[3][1], cols[3][2]) }
    }
  });
  A.mats.push(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = kind < 0.5 ? 0 : -2;
  return mesh;
}
// Place a petal/leaf: tilt away from vertical, then
// swing around the stem to its azimuth.
function placeMatrix(x, y, z, azimuth, tilt, roll) {
  const e = new THREE.Euler(tilt, azimuth,
    roll || 0, "YXZ");
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(e),
    new THREE.Vector3(1, 1, 1));
}
function xform(p, m) {
  const v = new THREE.Vector3(p[0], p[1], p[2]);
  v.applyMatrix4(m);
  return v;
}
// One point on a rose petal. u runs -1..1 across,
// v runs 0 at the base to 1 at the rounded tip.
// The blade cups, its sides wrap, the rim ruffles
// and the tip curls back, photo-like.
function rosePoint(u, v, o) {
  // broad fan blade, widest near the tip, the
  // way a rose petal opens; rounded rim
  let prof = Math.pow(
    Math.sin(Math.PI * (0.04 + 0.74 * v)), 0.48);
  const tipK = Math.max(0, (v - 0.78) / 0.22);
  prof *= 1 - 0.38 * tipK * tipK;
  const x = u * o.w * 0.5 * prof;
  // the tip curls back over itself, photo-like
  const curl = (o.curl || 0)
    * Math.pow(Math.max(0, (v - 0.52) / 0.48), 2);
  let y = v * o.len * (1 - 0.13 * curl);
  // cupped blade: belly out, sides wrap in,
  // wavy ruffled rim toward the edge
  const ruffle = Math.sin(u * 8.0 + o.phase
      + v * 3.0) * 0.08 * o.ruffle
    * Math.pow(Math.abs(u), 1.5) * v;
  let z = o.belly * 0.34
      * Math.sin(Math.PI * Math.min(1, v * 1.08))
    - o.wrap * u * u * (0.16 + 0.34 * v)
    - curl * 0.60
    + ruffle
    + (1 - Math.abs(u)) * 0.04
      * Math.sin(Math.PI * v);
  y += Math.cos(u * 6.0 + o.phase) * 0.05
    * o.ruffle * v * v * Math.abs(u);
  return [x, y, z];
}
// Long lance leaf: narrow base, wide middle, sharp
// tip, V-fold along the midrib, drooping end.
function leafPoint(u, v, o) {
  const prof = Math.pow(Math.sin(Math.PI
    * Math.pow(v, 0.75)), 0.75);
  const x = u * o.w * 0.5 * prof;
  const y = v * o.len;
  const z = o.arch * Math.sin(Math.PI * v) * 0.18
    - o.droop * v * v * o.len * 0.22
    + Math.abs(u) * 0.15
      * Math.sin(Math.PI * v)
    - (1 - Math.abs(u)) * 0.04;
  return [x, y, z];
}
function surfGeometry(at, o, order) {
  const NU = 20, NV = 28;
  const pos = [], uv = [], ord = [], idx = [];
  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU * 2 - 1;
      const p = at(u, v, o);
      pos.push(p[0], p[1], p[2]);
      uv.push(i / NU, v);
      ord.push(order + v * 0.45);
    }
  }
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i;
      idx.push(a, a + 1, a + NU + 1,
        a + 1, a + NU + 2, a + NU + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",
    new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv",
    new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("aOrder",
    new THREE.Float32BufferAttribute(ord, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
// Sample LED dots over a petal/leaf surface in a
// jittered grid, growing base to tip. shade(u, v)
// returns the dot colour at that point.
function sampleDots(d, at, o, m, order, rows,
    cols, shade, size, rnd) {
  for (let j = 0; j < rows; j++) {
    const v = (j + 0.5) / rows;
    const p0 = at(0, v, o);
    const p1 = at(1, v, o);
    const width = Math.abs(p1[0] - p0[0]) * 2;
    const n = Math.max(2, Math.round(
      cols * Math.min(1, width / o.w + 0.12)));
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0
        : (i / (n - 1)) * 2 - 1;
      const ju = u + (rnd() - 0.5) * 0.05;
      const jv = v + (rnd() - 0.5) / rows * 0.7;
      const p = at(Math.max(-1, Math.min(1, ju)),
        Math.max(0, Math.min(1, jv)), o);
      const w = xform(
        [p[0], p[1], p[2] + (o.dotOff || 0.03)], m);
      const edge = Math.abs(u) > 0.86
        || v > 0.93;
      pushDot(d, w.x, w.y, w.z,
        shade(u, v, edge),
        size * (edge ? 1.18 : 1)
          * (0.8 + rnd() * 0.45),
        order + v * 0.5, rnd);
    }
  }
}
function glowTexture(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(
    64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(" + rgb + ",0.55)");
  g.addColorStop(0.45, "rgba(" + rgb + ",0.20)");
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
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-62, 0);
    ctx.quadraticCurveTo(0, -4.5, 62, 0);
    ctx.quadraticCurveTo(0, 4.5, -62, 0);
    ctx.fill();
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

/* ---------- the 9 build steps ---------- */
function step1Init() {
  renderer = new THREE.WebGLRenderer({
    antialias: !CAPTURE, alpha: false });
  renderer.setClearColor(0x010204, 1);
  document.getElementById("animBox")
    .appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x010204, 0.014);
  camera = new THREE.PerspectiveCamera(
    40, W / H, 0.1, 100);
  camera.position.set(0, 0.6, 10.6);
  plant = new THREE.Group();
  scene.add(plant);
  // sway group pivots at the ground, so the whole
  // rose can wave gently in a soft breeze
  A.sway = new THREE.Group();
  A.sway.position.y = ROSE.groundY;
  plant.add(A.sway);
  G.ground = new THREE.Group();
  // wet ground disc the rose stands in
  const disc = new THREE.CircleGeometry(7.4, 72);
  disc.rotateX(-Math.PI / 2);
  const dp = disc.attributes.position;
  const dOrd = [];
  for (let i = 0; i < dp.count; i++) {
    const r = Math.hypot(dp.getX(i), dp.getZ(i));
    dOrd.push(Math.min(1, r / 5.5));
  }
  disc.setAttribute("aOrder",
    new THREE.Float32BufferAttribute(dOrd, 1));
  const ground = surfMesh(disc, 1,
    [col(P.ink), col("#0a0f1a"), col(P.silver),
     col(P.mist)], { alpha: 1 });
  ground.position.y = ROSE.groundY;
  G.ground.add(ground);
  const rnd = mulberry(11);
  // wet-ground LED specks pooling around the stem
  const d = newDots();
  for (let i = 0; i < 520; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = Math.pow(rnd(), 0.6) * 4.4;
    const dim = 0.10 + 0.5 * Math.exp(-rad * 0.55);
    pushDot(d, Math.sin(az) * rad,
      ROSE.groundY + 0.02 + rnd() * 0.03,
      Math.cos(az) * rad,
      scalec(roseShade(0.25 + rnd() * 0.55), dim),
      0.30 + rnd() * 0.55,
      Math.min(1, rad / 4.4), rnd);
  }
  // two fallen white petals on the wet ground,
  // front-left and front-right
  const fallen = [
    { x: -1.65, z: 1.15, az: 2.3, len: 1.35,
      w: 1.05, order: 0.55 },
    { x: 1.70, z: 0.95, az: -1.15, len: 1.05,
      w: 0.85, order: 0.68 }
  ];
  for (const f of fallen) {
    const o = { len: f.len, w: f.w, belly: 0.5,
      wrap: 0.7, curl: 0.35, ruffle: 0.7,
      phase: 1.7, dotOff: -0.04 };
    const m = placeMatrix(f.x,
      ROSE.groundY + 0.06, f.z,
      f.az, Math.PI / 2 - 0.14, 0.12);
    sampleDots(d, rosePoint, o, m, f.order,
      30, 18, (u, v, edge) => scalec(
        roseShade(0.38 + v * 0.45
          + (edge ? 0.16 : 0)), 0.55),
      0.52, rnd);
  }
  // drifting silver dust motes in the dark
  for (let i = 0; i < 170; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 0.8 + rnd() * 4.0;
    pushDot(d, Math.sin(az) * rad,
      -3.5 + rnd() * 7.4, Math.cos(az) * rad,
      scalec(roseShade(0.3 + rnd() * 0.5), 0.55),
      0.24 + rnd() * 0.5, rnd() * 0.9, rnd);
  }
  G.ground.add(dotsToGroup(d, 46));
  // soft bokeh orbs floating in the dark
  const bokehTex = glowTexture("203,213,225");
  for (let i = 0; i < 56; i++) {
    const mat = new THREE.SpriteMaterial({
      map: bokehTex, transparent: true,
      opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending });
    const spr = new THREE.Sprite(mat);
    const az = rnd() * Math.PI * 2;
    const rad = 4.6 + rnd() * 4.4;
    spr.position.set(Math.sin(az) * rad,
      -3.4 + rnd() * 7.8, Math.cos(az) * rad - 1.6);
    const s = 0.35 + rnd() * 1.5;
    spr.scale.set(s, s, 1);
    spr.renderOrder = -3;
    spr.userData.glowSprite = true;
    spr.userData.baseOpacity = 0.04 + rnd() * 0.16;
    spr.userData.drift = rnd() * Math.PI * 2;
    spr.userData.homeY = spr.position.y;
    G.ground.add(spr);
    A.bokeh.push(spr);
    A.glowSprites.push(spr);
  }
  // halo of moonlight behind the bloom
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture("148,163,184"), transparent: true,
    opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, ROSE.bloomY + 0.55, -1.3);
  halo.scale.set(7.8, 7.8, 1);
  halo.renderOrder = -2;
  halo.userData.glowSprite = true;
  halo.userData.baseOpacity = 0.24;
  G.ground.add(halo);
  A.glowSprites.push(halo);
  plant.add(G.ground);
  A.groundDots = A.dots;
}
function stemCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, ROSE.groundY - 0.05, 0),
    new THREE.Vector3(0.15, -2.45, 0.04),
    new THREE.Vector3(0.02, -1.25, -0.03),
    new THREE.Vector3(-0.04, -0.10, 0.02),
    new THREE.Vector3(0.0, ROSE.bloomY - 0.10, 0)
  ]);
}
function step2Stem() {
  // the green LED stem grows up from the ground,
  // thorns along it, ending in five pointed green
  // sepals cupping the base of the rose head
  G.stem = new THREE.Group();
  const rnd = mulberry(23);
  const curve = stemCurve();
  const d = newDots();
  const rows = 240;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const p = curve.getPointAt(t);
    const rad = 0.095 - 0.035 * t;
    for (let j = 0; j < 6; j++) {
      const a = j / 6 * Math.PI * 2 + t * 5.0;
      pushDot(d,
        p.x + Math.cos(a) * rad,
        p.y + (rnd() - 0.5) * 0.02,
        p.z + Math.sin(a) * rad,
        greenShade(0.18 + 0.34 * t
          + 0.18 * Math.max(0, Math.sin(a))),
        0.46, t * 0.92, rnd);
    }
    pushDot(d, p.x, p.y, p.z,
      greenShade(0.34 + 0.26 * t), 0.42,
      t * 0.92, rnd);
  }
  // thorns: little amber-tipped spikes leaning
  // down the stem, the way rose thorns grow
  for (let i = 0; i < 14; i++) {
    const t = 0.12 + (i / 14) * 0.76;
    const p = curve.getPointAt(t);
    const az = i * 2.4 + 0.6;
    const dir = new THREE.Vector3(
      Math.sin(az), -0.45, Math.cos(az))
      .normalize();
    for (let s = 0; s < 7; s++) {
      const k = s / 6;
      const w = p.clone()
        .addScaledVector(dir, 0.05 + k * 0.20);
      pushDot(d, w.x, w.y, w.z,
        mixc(greenShade(0.30),
          col(P.thorn), k * 0.85),
        0.40 - k * 0.16, t * 0.92, rnd);
    }
  }
  // sepals: five green points hugging the bud
  for (let i = 0; i < 5; i++) {
    const az = i / 5 * Math.PI * 2 + 0.4;
    const o = { len: 1.05, w: 0.42, arch: 1,
      droop: 0.10 };
    const m = placeMatrix(
      Math.sin(az) * 0.16, ROSE.bloomY - 0.42,
      Math.cos(az) * 0.16, az, 0.85, 0);
    sampleDots(d, leafPoint, o, m, 0.88,
      34, 12, (u, v, edge) =>
        greenShade(0.20 + v * 0.36
          + (edge ? 0.10 : 0)),
      0.5, rnd);
  }
  G.stem.add(dotsToGroup(d, 84));
  G.stem.position.y = -ROSE.groundY;
  A.sway.add(G.stem);
}
function addLeaf(group, d, base, azimuth, tilt,
    len, wid, order, seed, twist) {
  const rnd = mulberry(seed);
  const o = { len: len, w: wid, arch: 1,
    droop: 0.30 + rnd() * 0.18 };
  const m = placeMatrix(base.x, base.y, base.z,
    azimuth, tilt, (rnd() - 0.5) * 0.25);
  // twist around the leaf's length so its broad
  // face turns toward the camera, like the photo
  m.multiply(new THREE.Matrix4()
    .makeRotationY(twist || 0));
  const mesh = surfMesh(
    surfGeometry(leafPoint, o, order), 0,
    [col("#02170a"), col("#06401c"),
     col("#0a6e2a"), col(P.leafBright)],
    { alpha: 0.34 });
  mesh.applyMatrix4(m);
  group.add(mesh);
  sampleDots(d, leafPoint, o, m, order, 38, 14,
    (u, v, edge) => {
      const midrib = Math.abs(u) < 0.09;
      return scalec(greenShade(0.10 + v * 0.22
        + (edge ? 0.12 : 0)
        + (midrib ? 0.12 : 0)), 0.30);
    }, 0.58, rnd);
  A.surfaces.push({ at: leafPoint, o: o, m: m,
    kind: "leaf" });
}
function step3Leaves() {
  // rose leaves: oval serrated leaflets in
  // compound sprays fanning from the stem
  G.leaves = new THREE.Group();
  const d = newDots();
  const curve = stemCurve();
  const sprays = [
    { t: 0.30, az: -1.05, tilt: 1.28, len: 1.40 },
    { t: 0.48, az: 1.15, tilt: 1.18, len: 1.28 },
    { t: 0.16, az: 2.70, tilt: 1.35, len: 1.18 },
    { t: 0.62, az: -2.55, tilt: 1.12, len: 1.05 }
  ];
  let seed = 31;
  for (const s of sprays) {
    const base = curve.getPointAt(s.t);
    // terminal leaflet, then two side pairs
    addLeaf(G.leaves, d, base, s.az, s.tilt,
      s.len, s.len * 0.52, 0.05, seed, 0.4);
    addLeaf(G.leaves, d, base, s.az - 0.62,
      s.tilt + 0.18, s.len * 0.78,
      s.len * 0.42, 0.30, seed + 2, 0.2);
    addLeaf(G.leaves, d, base, s.az + 0.62,
      s.tilt + 0.18, s.len * 0.78,
      s.len * 0.42, 0.52, seed + 4, -0.2);
    seed += 6;
  }
  G.leaves.add(dotsToGroup(d, 88));
  G.leaves.position.y = -ROSE.groundY;
  A.sway.add(G.leaves);
}
// One whorl of rose petals around the bloom
// centre. tilt = lean from vertical; the outer
// whorl passes 90 deg and opens flat.
function addPetalRing(group, d, count, o, tilt,
    yOff, radOff, order0, orderSpan, seed,
    shade, azOff) {
  const rnd = mulberry(seed);
  for (let i = 0; i < count; i++) {
    const az = i / count * Math.PI * 2
      + (azOff || 0) + (rnd() - 0.5) * 0.08;
    const oo = { len: o.len * (0.95 + rnd() * 0.10),
      w: o.w * (0.95 + rnd() * 0.10),
      belly: o.belly, wrap: o.wrap,
      curl: o.curl, ruffle: o.ruffle,
      dotOff: o.dotOff,
      phase: rnd() * 6.28 };
    const order = order0
      + (i / count) * orderSpan;
    const m = placeMatrix(
      Math.sin(az) * radOff,
      ROSE.bloomY + yOff,
      Math.cos(az) * radOff,
      az, tilt + (rnd() - 0.5) * 0.10,
      (rnd() - 0.5) * 0.14);
    const mesh = surfMesh(
      surfGeometry(rosePoint, oo, order), 0,
      o.surf, { alpha: o.alpha || 0.40 });
    mesh.applyMatrix4(m);
    group.add(mesh);
    // bright dots on the petal's inner face
    sampleDots(d, rosePoint, oo, m, order,
      34, 18, shade, o.dotSize || 0.64, rnd);
    // dimmer dots on the back, so the orbit
    // never sees a hollow petal
    const back = Object.assign({}, oo,
      { dotOff: 0.05 });
    sampleDots(d, rosePoint, back, m, order,
      30, 16, (u, v, edge) =>
        scalec(shade(u, v, edge), 0.72),
      0.5, rnd);
    A.surfaces.push({ at: rosePoint, o: oo,
      m: m, kind: "petal" });
  }
}
function step4OuterPetals() {
  // the outer whorls: broad pearl-white petals
  // opening flat and curling back at the rim,
  // silver-grey in the folds, brightest at the
  // edges — the dew-covered head in the photo
  G.outer = new THREE.Group();
  const d = newDots();
  const shade = (u, v, edge) => {
    let k = 0.42 + v * 0.40
      + Math.abs(u) * 0.16
      + (edge ? 0.14 : 0)
      + Math.sin(u * 22.0 + v * 4.0) * 0.025;
    return roseShade(k);
  };
  addPetalRing(G.outer, d, 8,
    { len: 2.05, w: 1.95, belly: 0.85,
      wrap: 0.95, curl: 0.85, ruffle: 0.75,
      dotOff: -0.04, alpha: 0.30,
      surf: [col("#24344a"), col("#4a5f7a"),
        col("#8ba0b8"), col(P.pearl)] },
    1.92, -0.08, 0.30, 0.0, 0.34, 53,
    shade, 0.15);
  addPetalRing(G.outer, d, 7,
    { len: 1.82, w: 1.72, belly: 0.9,
      wrap: 1.05, curl: 0.65, ruffle: 0.7,
      dotOff: -0.04, alpha: 0.30,
      surf: [col("#24344a"), col("#4a5f7a"),
        col("#8ba0b8"), col(P.pearl)] },
    1.42, 0.10, 0.24, 0.42, 0.34, 57,
    shade, 0.15 + Math.PI / 7);
  G.outer.add(dotsToGroup(d, 94));
  G.outer.position.y = -ROSE.groundY;
  A.sway.add(G.outer);
}
function step5InnerPetals() {
  // the inner whorls cupping upward, whorl over
  // whorl, into the tight spiral heart at the
  // centre of the photo's rose
  G.inner = new THREE.Group();
  const d = newDots();
  const shade = (u, v, edge) => {
    let k = 0.50 + v * 0.38
      + Math.abs(u) * 0.16
      + (edge ? 0.13 : 0)
      + Math.sin(u * 20.0) * 0.02;
    return mixc(roseShade(k), col(P.cream),
      0.10 * (1 - v));
  };
  addPetalRing(G.inner, d, 6,
    { len: 1.48, w: 1.38, belly: 0.95,
      wrap: 1.15, curl: 0.45, ruffle: 0.9,
      dotOff: -0.04, alpha: 0.30,
      surf: [col("#24344a"), col("#4a5f7a"),
        col("#8ba0b8"), col(P.pearl)] },
    0.98, 0.26, 0.18, 0.0, 0.30, 59,
    shade, 0.5);
  addPetalRing(G.inner, d, 5,
    { len: 1.12, w: 1.02, belly: 1.0,
      wrap: 1.3, curl: 0.30, ruffle: 0.7,
      dotOff: -0.04, alpha: 0.30,
      surf: [col("#24344a"), col("#4a5f7a"),
        col("#8ba0b8"), col(P.pearl)] },
    0.58, 0.42, 0.12, 0.36, 0.28, 61,
    shade, 0.5 + Math.PI / 5);
  addPetalRing(G.inner, d, 4,
    { len: 0.78, w: 0.70, belly: 1.0,
      wrap: 1.45, curl: 0.18, ruffle: 0.5,
      dotOff: -0.04, alpha: 0.30, dotSize: 0.48,
      surf: [col("#24344a"), col("#4a5f7a"),
        col("#8ba0b8"), col(P.pearl)] },
    0.30, 0.56, 0.07, 0.66, 0.18, 63,
    shade, 0.9);
  // the spiral heart: a ridge of pearl dots
  // winding into the centre, cream at the core
  const rnd = mulberry(67);
  for (let i = 0; i < 520; i++) {
    const t = i / 520;
    const ang = t * Math.PI * 4.6 + 0.7;
    const rad = 0.06 + 0.40 * t;
    const y = ROSE.bloomY + 1.08 - 0.40 * t;
    for (let s = 0; s < 3; s++) {
      pushDot(d,
        Math.sin(ang) * rad
          + (rnd() - 0.5) * 0.05,
        y - s * 0.13 + (rnd() - 0.5) * 0.04,
        Math.cos(ang) * rad
          + (rnd() - 0.5) * 0.05,
        mixc(roseShade(0.82 + rnd() * 0.18),
          col(P.cream), (1 - t) * 0.35),
        0.50 + rnd() * 0.24,
        0.70 + t * 0.28, rnd);
    }
  }
  G.inner.add(dotsToGroup(d, 94));
  G.inner.position.y = -ROSE.groundY;
  A.sway.add(G.inner);
}
function step6Droplets() {
  // water droplets beading all over the petals
  // and leaves, heavy as in the photo: sampled
  // from the very surfaces just built, so every
  // drop sits on the rose, plus drops floating
  // in the air around it
  G.droplets = new THREE.Group();
  const rnd = mulberry(83);
  const d = newDots();
  for (const s of A.surfaces) {
    const n = s.kind === "leaf" ? 34 : 48;
    for (let i = 0; i < n; i++) {
      const u = (rnd() * 2 - 1) * 0.9;
      const v = 0.15 + rnd() * 0.82;
      const p = s.at(u, v, s.o);
      const w = xform([p[0], p[1],
        p[2] + (s.kind === "leaf" ? 0.07 : -0.09)],
        s.m);
      const big = rnd() < 0.18;
      const tint = s.kind === "leaf"
        ? mixc(col("#dfffe9"), col(P.white), 0.5)
        : mixc(col(P.mist), col(P.white),
            0.45 + rnd() * 0.55);
      pushDot(d, w.x, w.y, w.z, tint,
        big ? 1.35 + rnd() * 0.85
          : 0.44 + rnd() * 0.66,
        rnd() * 0.92, rnd);
    }
  }
  for (let i = 0; i < 100; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 1.1 + rnd() * 2.7;
    pushDot(d, Math.sin(az) * rad,
      -2.2 + rnd() * 5.9, Math.cos(az) * rad,
      mixc(col(P.beam), col(P.white), rnd() * 0.6),
      0.45 + rnd() * 0.95, rnd() * 0.95, rnd);
  }
  G.droplets.add(dotsToGroup(d, 56));
  // star sparkles where droplet light catches
  const tex = starTexture();
  for (let i = 0; i < 30; i++) {
    const s = A.surfaces[
      Math.floor(rnd() * A.surfaces.length)];
    const u = (rnd() * 2 - 1) * 0.8;
    const v = 0.35 + rnd() * 0.6;
    const p = s.at(u, v, s.o);
    const w = xform([p[0], p[1],
      p[2] + (s.kind === "leaf" ? 0.10 : -0.12)],
      s.m);
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xf2f6ff });
    const spr = new THREE.Sprite(mat);
    spr.position.copy(w);
    spr.renderOrder = 7;
    spr.userData.sparkle = true;
    spr.userData.orderBase = rnd() * 0.8;
    spr.userData.bornK = 0;
    spr.userData.baseScale = 0.30 + rnd() * 0.42;
    spr.userData.phase = rnd() * Math.PI * 2;
    spr.userData.speed = 1.4 + rnd() * 1.6;
    G.droplets.add(spr);
    A.sparkles.push(spr);
  }
  G.droplets.position.y = -ROSE.groundY;
  A.sway.add(G.droplets);
}
function step7Beam() {
  // moonlight settles over the finished rose:
  // drifting silver motes, a soft halo behind
  // the bloom and its reflection pooling on
  // the wet ground
  G.beam = new THREE.Group();
  const rnd = mulberry(89);
  const d = newDots();
  for (let i = 0; i < 1400; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 0.6 + Math.pow(rnd(), 0.7) * 3.6;
    const y = -2.6 + rnd() * 6.2;
    const near = Math.exp(-rad * 0.45);
    pushDot(d, Math.sin(az) * rad, y,
      Math.cos(az) * rad,
      scalec(roseShade(0.45 + rnd() * 0.5),
        0.14 + near * 0.55),
      0.38 + rnd() * 0.58, rnd() * 0.96, rnd);
  }
  // bright dew sparkles rising off the bloom
  for (let i = 0; i < 240; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = rnd() * 1.6;
    pushDot(d, Math.sin(az) * rad,
      ROSE.bloomY + 0.2 + rnd() * 2.0,
      Math.cos(az) * rad,
      scalec(mixc(col(P.pearl), col(P.white),
        rnd() * 0.7), 0.55 + rnd() * 0.45),
      0.34 + rnd() * 0.45, rnd() * 0.96, rnd);
  }
  G.beam.add(dotsToGroup(d, 52));
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture("203,213,225"),
    transparent: true, opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, ROSE.bloomY + 0.5, -1.6);
  halo.scale.set(8.6, 8.6, 1);
  halo.renderOrder = -2;
  halo.userData.glowSprite = true;
  halo.userData.baseOpacity = 0.26;
  G.beam.add(halo);
  A.glowSprites.push(halo);
  const reflMat = new THREE.SpriteMaterial({
    map: glowTexture("148,163,184"),
    transparent: true, opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending });
  const refl = new THREE.Sprite(reflMat);
  refl.position.set(0, ROSE.groundY + 0.55, 0.4);
  refl.scale.set(5.6, 2.1, 1);
  refl.renderOrder = -1;
  refl.userData.glowSprite = true;
  refl.userData.baseOpacity = 0.15;
  G.beam.add(refl);
  A.glowSprites.push(refl);
  plant.add(G.beam);
}
function step8Camera(t) {
  // Camera, exactly as directed (same as the blue
  // rose): while the rose builds, the camera makes
  // one full 360-degree orbit around it. When the
  // build completes it rises to a TOP view looking
  // down into the bloom, and holds there 3 seconds.
  const ease = (k) => k <= 0 ? 0 : k >= 1 ? 1
    : k * k * (3 - 2 * k);
  const lerp = (a, b, k) => a + (b - a) * k;
  let az, el, dist, ty;
  if (A.mode === "preview") {
    // showcase: one full orbit every 15 s, rising
    // to the top view halfway and easing back
    const cyc = (t % 15) / 15;
    az = -0.35 + cyc * Math.PI * 2;
    const rise = Math.pow(
      0.5 - 0.5 * Math.cos(cyc * Math.PI * 2), 0.72);
    el = lerp(0.14, 1.38, rise);
    dist = lerp(10.6, 9.8, rise);
    ty = lerp(-0.15, 0.95, rise);
  } else {
    const rt = A.reelT;
    if (rt < 17.8) {
      // full 360 orbit while building
      const k = rt / 17.8;
      const spin = k + 0.05 * Math.sin(k * Math.PI * 2)
        / Math.PI;
      az = -0.35 + spin * Math.PI * 2;
      el = lerp(0.20, 0.10, ease(k));
      dist = lerp(11.0, 10.4, ease(k));
      ty = -0.12;
    } else {
      // rise to the top view, then hold 3 s
      const rise = ease((rt - 17.8) / 2.4);
      az = lerp(-0.35, 0.10, rise);
      el = lerp(0.10, 1.38, rise);
      dist = lerp(10.4, 9.8, rise);
      ty = lerp(-0.12, 0.95, rise);
      if (rt >= 20.2) az += (rt - 20.2) * 0.018;
    }
  }
  camera.position.set(
    Math.sin(az) * Math.cos(el) * dist,
    ty + Math.sin(el) * dist,
    Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(0, ty, 0);
}
function step9AnimationLoop(t) {
  // The living loop: camera, sparkles flashing on
  // the droplets, bokeh drifting, glow breathing.
  step8Camera(t);
  // gentle breeze sway, like the follower blue LED
  // flowers: stem, head and leaves wave softly the
  // whole time, including the top-view hold. The
  // bloom lags a little behind the stem.
  if (A.sway) {
    A.sway.rotation.z = Math.sin(t * 0.85) * 0.033;
    A.sway.rotation.x =
      Math.sin(t * 0.62 + 1.1) * 0.019;
  }
  const nod = Math.sin(t * 0.85 - 0.65) * 0.045;
  if (G.inner) G.inner.position.x = nod;
  if (G.outer) G.outer.position.x = nod;
  if (G.droplets) G.droplets.position.x = nod;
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
// Build 17.8 s with a full 360 orbit (steps 1-7),
// rise to top view 17.8-20.2 (step 8 code types),
// then the top view holds exactly 3 s (step 9 code
// types over the hold). Total 23.2 s.
const STEPS = [
  { name: "Dark ground + bokeh", dur: 1.8, fn: step1Init, key: "ground" },
  { name: "Stem + thorns + sepals", dur: 2.4, fn: step2Stem, key: "stem" },
  { name: "Rose leaves", dur: 2.8, fn: step3Leaves, key: "leaves" },
  { name: "Outer whorls open", dur: 3.6, fn: step4OuterPetals, key: "outer" },
  { name: "Inner whorls + spiral", dur: 3.2, fn: step5InnerPetals, key: "inner" },
  { name: "Water droplets", dur: 1.9, fn: step6Droplets, key: "droplets" },
  { name: "Moonlight glow", dur: 2.1, fn: step7Beam, key: "beam" },
  { name: "Rise to top view", dur: 2.4, fn: null, key: null },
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
  A.surfaces = [];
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
        "▶ helpers · petals + plumbing";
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
  roseShade, greenShade, newDots, pushDot,
  dotsToGroup, setReveal, surfMesh, placeMatrix,
  xform, rosePoint, leafPoint, surfGeometry,
  sampleDots, glowTexture, starTexture,
  stemCurve, addLeaf, addPetalRing];
let blockEls = [];
function buildCodePanel() {
  const header = [
    "// Flower 006 — White Rose, LED style",
    "// From mr's photo: dew-covered white",
    "// rose — pearl petals opening flat,",
    "// whorl over whorl, spiral heart,",
    "// droplets, sepals, thorned stem,",
    "// rose leaves — glowing dots on black.",
    "// Camera: full 360 orbit while it",
    "// builds, then rise to a TOP view",
    "// and hold 3 s. Flower sways gently.",
    "// This is the actual code growing",
    "// the rose above, step by step.",
    "const W = " + W + ", H = " + H + ";",
    "const P = " + JSON.stringify(P, null, 1)
      .replace(/\n/g, "\n  ") + ";",
    "const ROSE = "
      + JSON.stringify(ROSE, null, 1)
        .replace(/\n/g, "\n  ") + ";",
    "let renderer, scene, camera, plant;",
    "const CAPTURE = " + CAPTURE + ";",
    "const G = {};  // built groups",
    "const A = {};  // animated parts",
    "const VERT = `" + VERT + "`;",
    "const FRAG = `" + FRAG + "`;",
    "const SURF_VERT = `" + SURF_VERT + "`;",
    "const SURF_FRAG = `" + SURF_FRAG + "`;"
  ].join("\n");
  const blocks = [{ title: null, src: header, step: -1 }];
  const stepFns = [step1Init, step2Stem,
    step3Leaves, step4OuterPetals,
    step5InnerPetals, step6Droplets,
    step7Beam, step8Camera,
    step9AnimationLoop];
  STEPS.forEach((s, i) => {
    blocks.push({
      title: "// ── Step " + (i + 1) + "/9 · "
        + s.name + " ──",
      src: stepFns[i].toString(),
      step: i
    });
  });
  blocks.push({
    title: "// ── helpers (petals + plumbing) ──",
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
window.__rose = {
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
      buildEnd: BUILD_END, total: REEL_TOTAL,
      surfaces: A.surfaces.length };
  }
};
window.__whiteRose = window.__rose;

/* ---------- boot (deferred past first paint) ---------- */
const startT = parseFloat(params.get("t") || "NaN");
requestAnimationFrame(() => setTimeout(() => {
  step1Init();
  executed[0] = true;
  layout();
  setMode(mode, !isNaN(startT));
  if (!isNaN(startT)) {
    window.__rose.setTime(startT, mode);
  }
  layout();
  renderFrame();
  window.__rose.ready = true;
  requestAnimationFrame(tick);
}, 0));
