"use strict";
window.addEventListener("error", function (e) {
  var b = document.getElementById("errBox");
  if (b) { b.style.display = "block";
    b.textContent = "Error: " + e.message; }
});

/* ============================================================
   Flower 008 — Cherry Blossom, from mr's photo, built
   in the LED style: glowing light dots on black, like
   the follower blue LED flowers. A dark branch carries
   three open five-petal blossoms in pale blush pink
   with deep-pink hearts and amber stamens, pink buds,
   bronze leaves and bright dew droplets, pink bokeh
   in the dark, fallen petals below.
   Camera: a full 360 orbit WHILE the blossom
   builds, ending square on the photo FRONT as the
   build completes, then rise to a TOP view from
   that front side and hold 3 s — never ending on
   the back/background side. Branch sways gently the
   whole time. No "Suggested by" strip. Transparent
   Mythora watermark in the corner.
   The code panel in Reel mode prints the very
   functions below (via Function.toString), so the
   code on screen is the code growing the blossom.
   ============================================================ */
const W = 1080, H = 1248;  // animation frame (65% of reel)
const P = {          // photo palette, as LED colours
  ink: "#0a0208", deepPink: "#7a103f",
  magenta: "#c2185b", pink: "#f06292",
  blush: "#f8bbd0", pale: "#fce4ec",
  gold: "#d97706", amber: "#fbbf24",
  cream: "#fef3c7", branch: "#4a2410",
  bark: "#8d5524", bronzeDeep: "#3a2408",
  bronze: "#8a5a1e", bronzeBright: "#d9a441",
  beam: "#ffe4ef", white: "#ffffff"
};
const SAKURA = { bloomY: 0.15, groundY: -3.55 };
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
function sakuraShade(k) {
  k = Math.max(0, Math.min(1, k));
  if (k < 0.30)
    return mixc(col(P.deepPink), col(P.magenta),
      k / 0.30);
  if (k < 0.58)
    return mixc(col(P.magenta), col(P.pink),
      (k - 0.30) / 0.28);
  if (k < 0.82)
    return mixc(col(P.pink), col(P.blush),
      (k - 0.58) / 0.24);
  if (k < 0.94)
    return mixc(col(P.blush), col(P.pale),
      (k - 0.82) / 0.12);
  return mixc(col(P.pale), col(P.white),
    (k - 0.94) / 0.06);
}
function bronzeShade(k) {
  k = Math.max(0, Math.min(1, k));
  if (k < 0.45)
    return mixc(col(P.bronzeDeep), col(P.bronze),
      k / 0.45);
  if (k < 0.85)
    return mixc(col(P.bronze),
      col(P.bronzeBright), (k - 0.45) / 0.40);
  return mixc(col(P.bronzeBright), col("#ffe9b0"),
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
// One point on a cherry-blossom petal. u runs
// -1..1 across, v 0 at the base to 1 at the tip.
// Broad rounded blade, cupped sides, and the
// little notch at the tip cherry petals have.
function blossomPoint(u, v, o) {
  let prof = Math.pow(
    Math.sin(Math.PI * (0.04 + 0.78 * v)), 0.50);
  const tipK = Math.max(0, (v - 0.80) / 0.20);
  prof *= 1 - 0.38 * tipK * tipK;
  const x = u * o.w * 0.5 * prof;
  const bend = o.bend * v * v;
  let y = v * o.len * (1 - 0.14 * Math.abs(bend));
  // the notched tip: centre of the rim dips in
  y -= o.len * 0.085 * tipK * tipK
    * Math.exp(-Math.pow(u / 0.30, 2));
  const ruffle = Math.sin(u * 8.0 + o.phase
      + v * 3.0) * 0.07 * o.ruffle
    * Math.pow(Math.abs(u), 1.6) * v;
  let z = o.belly * 0.26
      * Math.sin(Math.PI * Math.min(1, v * 1.05))
    - o.wrap * u * u * 0.40
    + bend * o.len * 0.30
    + ruffle
    + (1 - Math.abs(u)) * 0.04
      * Math.sin(Math.PI * v);
  y += Math.cos(u * 6.0 + o.phase) * 0.04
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
  renderer.setClearColor(0x0a0208, 1);
  document.getElementById("animBox")
    .appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0a0208, 0.013);
  camera = new THREE.PerspectiveCamera(
    40, W / H, 0.1, 100);
  camera.position.set(0, 0.6, 12.4);
  plant = new THREE.Group();
  scene.add(plant);
  // sway group pivots at the ground, so the whole
  // branch can wave gently in a soft breeze
  A.sway = new THREE.Group();
  A.sway.position.y = SAKURA.groundY;
  plant.add(A.sway);
  G.ground = new THREE.Group();
  // wet ground disc under the branch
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
    [col(P.ink), col("#1a0312"), col(P.deepPink),
     col(P.blush)], { alpha: 1 });
  ground.position.y = SAKURA.groundY;
  G.ground.add(ground);
  const rnd = mulberry(11);
  // wet-ground LED specks pooling below
  const d = newDots();
  for (let i = 0; i < 520; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = Math.pow(rnd(), 0.6) * 4.4;
    const dim = 0.10 + 0.5 * Math.exp(-rad * 0.55);
    pushDot(d, Math.sin(az) * rad,
      SAKURA.groundY + 0.02 + rnd() * 0.03,
      Math.cos(az) * rad,
      scalec(sakuraShade(0.25 + rnd() * 0.55), dim),
      0.30 + rnd() * 0.55,
      Math.min(1, rad / 4.4), rnd);
  }
  // fallen blush petals on the wet ground,
  // front-left and front-right, as in the photo
  const fallen = [
    { x: -1.65, z: 1.15, az: 2.3, len: 1.15,
      w: 0.85, order: 0.55 },
    { x: 1.70, z: 0.95, az: -1.15, len: 0.95,
      w: 0.70, order: 0.68 },
    { x: 0.35, z: 1.65, az: 0.6, len: 0.80,
      w: 0.60, order: 0.78 }
  ];
  for (const f of fallen) {
    const o = { len: f.len, w: f.w, belly: 0.5,
      wrap: 0.7, bend: 0.3, ruffle: 0.7,
      phase: 1.7 };
    const m = placeMatrix(f.x,
      SAKURA.groundY + 0.06, f.z,
      f.az, Math.PI / 2 - 0.14, 0.12);
    sampleDots(d, blossomPoint, o, m, f.order,
      30, 16, (u, v, edge) => scalec(
        sakuraShade(0.45 + v * 0.40
          + (edge ? 0.10 : 0)), 0.8),
      0.52, rnd);
  }
  // drifting pink dust motes in the dark
  for (let i = 0; i < 170; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 0.8 + rnd() * 4.0;
    pushDot(d, Math.sin(az) * rad,
      -3.5 + rnd() * 7.4, Math.cos(az) * rad,
      scalec(sakuraShade(0.3 + rnd() * 0.5), 0.55),
      0.24 + rnd() * 0.5, rnd() * 0.9, rnd);
  }
  G.ground.add(dotsToGroup(d, 46));
  // soft bokeh orbs floating in the dark
  const bokehTex = glowTexture("249,168,201");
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
  // halo of pink light behind the blossoms
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture("219,39,119"), transparent: true,
    opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, SAKURA.bloomY + 0.55, -1.3);
  halo.scale.set(8.4, 8.4, 1);
  halo.renderOrder = -2;
  halo.userData.glowSprite = true;
  halo.userData.baseOpacity = 0.16;
  G.ground.add(halo);
  A.glowSprites.push(halo);
  plant.add(G.ground);
  A.groundDots = A.dots;
}
// The blossoms of the photo: one big in the centre,
// one upper-left and one upper-right.
// tilt faces each flower up toward the top view.
function blossomList() {
  return [
    { x: 0.05, y: -0.35, z: 0.45, len: 1.85,
      w: 1.34, tilt: 0.62, yaw: 0.05, rot: 0.25,
      order: 0.0 },
    { x: -2.05, y: 1.25, z: -0.15, len: 1.50,
      w: 1.10, tilt: 0.55, yaw: -0.35, rot: 0.9,
      order: 0.38 },
    { x: 2.00, y: 1.65, z: -0.30, len: 1.55,
      w: 1.14, tilt: 0.58, yaw: 0.38, rot: 1.7,
      order: 0.68 }
  ];
}
function blossomMatrix(b) {
  const m = new THREE.Matrix4()
    .makeTranslation(b.x, b.y, b.z);
  m.multiply(new THREE.Matrix4()
    .makeRotationY(b.yaw));
  m.multiply(new THREE.Matrix4()
    .makeRotationX(-b.tilt));
  return m;
}
function branchCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.15, -3.60, -0.75),
    new THREE.Vector3(2.25, -2.25, -0.60),
    new THREE.Vector3(1.25, -1.20, -0.50),
    new THREE.Vector3(0.20, -0.40, -0.55),
    new THREE.Vector3(-0.90, 0.50, -0.60),
    new THREE.Vector3(-1.95, 1.20, -0.65),
    new THREE.Vector3(-2.95, 2.05, -0.85)
  ]);
}
// One woody twig: LED dots ringed along a curve,
// dark bark with a pink rim of light on top.
function addTwig(d, pts, r0, r1, order, rnd) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const rows = 260;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const p = curve.getPointAt(t);
    const rad = r0 + (r1 - r0) * t;
    for (let j = 0; j < 7; j++) {
      const a = j / 7 * Math.PI * 2 + t * 4.0;
      const top = Math.max(0, Math.sin(a));
      let c = mixc(col(P.branch), col(P.bark),
        0.15 + 0.40 * top + rnd() * 0.15);
      c = mixc(c, col(P.pink), top * top * 0.28);
      pushDot(d,
        p.x + Math.cos(a) * rad,
        p.y + (rnd() - 0.5) * 0.02,
        p.z + Math.sin(a) * rad,
        scalec(c, 0.45), 0.50,
        order + t * 0.5, rnd);
    }
    pushDot(d, p.x, p.y, p.z,
      scalec(col(P.bark), 0.55), 0.42,
      order + t * 0.5, rnd);
  }
}
function step2Branch() {
  // the dark branch grows diagonally across the
  // frame, twigs reaching to every blossom and bud,
  // as in the photo
  G.stem = new THREE.Group();
  const rnd = mulberry(23);
  const d = newDots();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  addTwig(d, branchCurve().points, 0.17, 0.07,
    0.0, rnd);
  // twig up to the right blossom and its bud
  addTwig(d, [V(0.9, -0.85, -0.52),
    V(1.55, 0.35, -0.45), V(1.95, 1.45, -0.38)],
    0.09, 0.045, 0.30, rnd);
  addTwig(d, [V(1.55, 0.35, -0.45),
    V(2.25, 0.25, -0.15), V(2.78, 0.08, 0.05)],
    0.06, 0.035, 0.45, rnd);
  // twig to the top bud between the blossoms
  addTwig(d, [V(-0.55, 0.25, -0.58),
    V(-0.50, 1.30, -0.42), V(-0.45, 2.05, -0.28)],
    0.07, 0.04, 0.55, rnd);
  // twig down to the small low blossom
  addTwig(d, [V(0.15, -0.45, -0.55),
    V(-0.85, -1.25, -0.60), V(-1.75, -1.85, -0.62)],
    0.07, 0.04, 0.68, rnd);
  G.stem.add(dotsToGroup(d, 84));
  G.stem.position.y = -SAKURA.groundY;
  A.sway.add(G.stem);
}
// One bronze leaf, angled in the picture plane.
function addBronzeLeaf(group, d, x, y, z, angle,
    len, wid, order, seed) {
  const rnd = mulberry(seed);
  const o = { len: len, w: wid, arch: 1,
    droop: 0.30 + rnd() * 0.18 };
  const m = new THREE.Matrix4()
    .makeTranslation(x, y, z);
  m.multiply(new THREE.Matrix4()
    .makeRotationZ(angle));
  m.multiply(new THREE.Matrix4()
    .makeRotationX(-0.32));
  const mesh = surfMesh(
    surfGeometry(leafPoint, o, order), 0,
    [col("#241503"), col("#4a2f0c"),
     col("#7a521a"), col(P.bronzeBright)],
    { alpha: 0.22 });
  mesh.applyMatrix4(m);
  group.add(mesh);
  sampleDots(d, leafPoint, o, m, order, 56, 20,
    (u, v, edge) => {
      const midrib = Math.abs(u) < 0.09;
      return scalec(bronzeShade(0.18 + v * 0.42
        + (edge ? 0.14 : 0)
        + (midrib ? 0.18 : 0)), 0.38);
    }, 0.56, rnd);
  A.surfaces.push({ at: leafPoint, o: o, m: m,
    kind: "leaf" });
}
// One closed pink bud: a teardrop of LED dots with
// a bronze-green sepal cup at its base.
function addBud(d, x, y, z, s, lean, order, seed) {
  const rnd = mulberry(seed);
  const m = new THREE.Matrix4()
    .makeTranslation(x, y, z);
  m.multiply(new THREE.Matrix4()
    .makeRotationZ(lean));
  for (let j = 0; j < 34; j++) {
    const v = j / 33;
    const prof = Math.sin(Math.PI
      * (0.08 + 0.80 * v));
    const rad = s * 0.42 * Math.pow(prof, 0.8)
      * (1 - 0.35 * v);
    const n = Math.max(3,
      Math.round(16 * prof));
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + v * 3.0;
      const w = xform([Math.cos(a) * rad,
        v * s * 1.25, Math.sin(a) * rad], m);
      let c = sakuraShade(0.38 + v * 0.42
        + 0.12 * Math.max(0, Math.sin(a)));
      if (v < 0.16)
        c = mixc(c, bronzeShade(0.4),
          (0.16 - v) / 0.16 * 0.8);
      pushDot(d, w.x, w.y, w.z, c,
        0.52 * (0.8 + rnd() * 0.45),
        order + v * 0.4, rnd);
    }
  }
}
function step3BudsLeaves() {
  // pink buds and bronze-gold leaves tucked behind
  // and between the blossoms, like the photo
  G.leaves = new THREE.Group();
  const d = newDots();
  addBronzeLeaf(G.leaves, d, -1.30, -1.70, -1.05,
    2.20, 1.40, 0.58, 0.02, 31);
  addBronzeLeaf(G.leaves, d, 1.50, -2.20, -1.05,
    -2.00, 1.45, 0.60, 0.20, 37);
  addBronzeLeaf(G.leaves, d, -2.35, 0.30, -1.05,
    1.20, 1.20, 0.52, 0.38, 41);
  addBronzeLeaf(G.leaves, d, 2.10, 2.00, -1.05,
    -0.70, 1.25, 0.54, 0.52, 43);
  addBud(d, -0.45, 2.02, -0.22, 0.62, 0.12,
    0.62, 47);
  addBud(d, 2.82, 0.02, 0.12, 0.72, -0.55,
    0.76, 49);
  addBud(d, -2.82, -0.40, -0.35, 0.46, 0.65,
    0.86, 51);
  G.leaves.add(dotsToGroup(d, 88));
  G.leaves.position.y = -SAKURA.groundY;
  A.sway.add(G.leaves);
}
// One open blossom: five notched petals around its
// centre, lit on both faces so the orbit and the
// top view never go dark.
function addBlossom(group, d, b, seed) {
  const rnd = mulberry(seed);
  const base = blossomMatrix(b);
  for (let i = 0; i < 5; i++) {
    const ang = b.rot + i / 5 * Math.PI * 2;
    const o = { len: b.len * (0.96 + rnd() * 0.08),
      w: b.w * (0.96 + rnd() * 0.08),
      belly: 0.85, wrap: 0.85, bend: -0.28,
      ruffle: 0.9, phase: rnd() * 6.28 };
    const order = b.order + i * 0.035;
    const m = base.clone();
    m.multiply(new THREE.Matrix4()
      .makeRotationZ(ang));
    m.multiply(new THREE.Matrix4()
      .makeRotationX(-0.30));
    const mesh = surfMesh(
      surfGeometry(blossomPoint, o, order), 0,
      [col("#4a0a28"), col("#8e2a55"),
       col("#d97ba6"), col(P.pale)],
      { alpha: 0.30 });
    mesh.applyMatrix4(m);
    group.add(mesh);
    const shade = (u, v, edge) => {
      // deep-pink heart at the base rising to
      // pale blush, pinker at the rim, as photographed
      let k = 0.60 + v * 0.34
        - Math.abs(u) * 0.10;
      let c = sakuraShade(k);
      const heart = Math.max(0, 1 - v / 0.24)
        * Math.max(0, 1 - Math.abs(u) / 0.8);
      if (heart > 0.03)
        c = mixc(c, col(P.magenta), heart * 0.75);
      if (edge) c = mixc(c, col(P.pink), 0.38);
      return c;
    };
    o.dotOff = 0.035;
    sampleDots(d, blossomPoint, o, m, order,
      46, 28, shade, 0.56, rnd);
    o.dotOff = -0.055;
    sampleDots(d, blossomPoint, o, m, order,
      40, 24, (u, v, edge) => scalec(
        shade(u, v, edge), 0.72), 0.54, rnd);
    A.surfaces.push({ at: blossomPoint, o: o,
      m: m, kind: "petal" });
  }
}
function step4Petals() {
  // the open blossoms bloom petal by petal: big
  // centre flower first, then upper-left and
  // upper-right, as in the photo
  G.outer = new THREE.Group();
  const d = newDots();
  blossomList().forEach((b, i) =>
    addBlossom(G.outer, d, b, 53 + i * 6));
  G.outer.add(dotsToGroup(d, 94));
  G.outer.position.y = -SAKURA.groundY;
  A.sway.add(G.outer);
}
function step5Stamens() {
  // amber stamens fountain from every blossom
  // heart: pale pink filaments tipped with glowing
  // gold anthers, deep-pink centre, like the photo
  G.inner = new THREE.Group();
  const d = newDots();
  const rnd = mulberry(67);
  for (const b of blossomList()) {
    const base = blossomMatrix(b);
    const n = 30;
    for (let i = 0; i < n; i++) {
      const ang = rnd() * Math.PI * 2;
      const len = b.len * 0.48
        * (0.72 + rnd() * 0.45);
      const rows = 16;
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        const r = 0.06 + len * t;
        const w = xform([
          Math.cos(ang) * r,
          Math.sin(ang) * r,
          0.10 + Math.sin(t * Math.PI * 0.72)
            * b.len * 0.26], base);
        const tip = j === rows;
        pushDot(d, w.x, w.y, w.z,
          tip ? mixc(col(P.amber), col(P.gold),
              rnd() * 0.6)
            : mixc(col(P.blush), col(P.amber),
              0.25 + t * 0.45),
          tip ? 1.15 : 0.40 + t * 0.16,
          b.order + 0.1 + t * 0.55, rnd);
      }
    }
    // glowing deep-pink and gold heart
    for (let i = 0; i < 130; i++) {
      const az = rnd() * Math.PI * 2;
      const rad = Math.pow(rnd(), 0.6)
        * b.len * 0.13;
      const w = xform([Math.cos(az) * rad,
        Math.sin(az) * rad,
        0.10 + rnd() * 0.14], base);
      pushDot(d, w.x, w.y, w.z,
        scalec(mixc(col(P.magenta),
          col(P.amber), rnd() * 0.45), 0.9),
        0.42 + rnd() * 0.3,
        b.order + 0.05 + rnd() * 0.3, rnd);
    }
  }
  G.inner.add(dotsToGroup(d, 80));
  G.inner.position.y = -SAKURA.groundY;
  A.sway.add(G.inner);
}
function step6Droplets() {
  // water droplets beading on petals and leaves:
  // sampled from the very surfaces just built, so
  // every drop sits on the blossom, plus drops
  // floating in the air around it like the photo
  G.droplets = new THREE.Group();
  const rnd = mulberry(83);
  const d = newDots();
  for (const s of A.surfaces) {
    const n = s.kind === "leaf" ? 40 : 30;
    for (let i = 0; i < n; i++) {
      const u = (rnd() * 2 - 1) * 0.9;
      const v = 0.15 + rnd() * 0.82;
      const p = s.at(u, v, s.o);
      const w = xform([p[0], p[1], p[2] + 0.07],
        s.m);
      const big = rnd() < 0.12;
      const tint = s.kind === "leaf"
        ? mixc(col("#fff3d6"), col(P.white), 0.5)
        : mixc(col(P.blush), col(P.white),
            0.35 + rnd() * 0.55);
      pushDot(d, w.x, w.y, w.z, tint,
        big ? 1.30 + rnd() * 0.75
          : 0.42 + rnd() * 0.62,
        rnd() * 0.92, rnd);
    }
  }
  for (let i = 0; i < 110; i++) {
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
  for (let i = 0; i < 26; i++) {
    const s = A.surfaces[
      Math.floor(rnd() * A.surfaces.length)];
    const u = (rnd() * 2 - 1) * 0.8;
    const v = 0.35 + rnd() * 0.6;
    const p = s.at(u, v, s.o);
    const w = xform([p[0], p[1], p[2] + 0.10],
      s.m);
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xffe4ef });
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
  G.droplets.position.y = -SAKURA.groundY;
  A.sway.add(G.droplets);
}
function step7Beam() {
  // a wash of pink light settles over the finished
  // branch: drifting glow motes, a soft halo behind
  // the blossoms and its reflection on wet ground
  G.beam = new THREE.Group();
  const rnd = mulberry(89);
  const d = newDots();
  for (let i = 0; i < 1500; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 0.6 + Math.pow(rnd(), 0.7) * 3.6;
    const y = -2.6 + rnd() * 6.2;
    const near = Math.exp(-rad * 0.45);
    pushDot(d, Math.sin(az) * rad, y,
      Math.cos(az) * rad,
      scalec(sakuraShade(0.45 + rnd() * 0.5),
        0.14 + near * 0.55),
      0.38 + rnd() * 0.58, rnd() * 0.96, rnd);
  }
  // golden pollen sparkles rising from the hearts
  for (let i = 0; i < 260; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = rnd() * 1.6;
    pushDot(d, Math.sin(az) * rad,
      SAKURA.bloomY + 0.1 + rnd() * 2.2,
      Math.cos(az) * rad,
      scalec(mixc(col(P.gold), col(P.cream),
        rnd() * 0.7), 0.55 + rnd() * 0.45),
      0.34 + rnd() * 0.45, rnd() * 0.96, rnd);
  }
  G.beam.add(dotsToGroup(d, 52));
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture("236,72,153"),
    transparent: true, opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, SAKURA.bloomY + 0.5, -1.6);
  halo.scale.set(9.0, 9.0, 1);
  halo.renderOrder = -2;
  halo.userData.glowSprite = true;
  halo.userData.baseOpacity = 0.20;
  G.beam.add(halo);
  A.glowSprites.push(halo);
  const reflMat = new THREE.SpriteMaterial({
    map: glowTexture("219,39,119"),
    transparent: true, opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending });
  const refl = new THREE.Sprite(reflMat);
  refl.position.set(0, SAKURA.groundY + 0.55, 0.4);
  refl.scale.set(5.6, 2.1, 1);
  refl.renderOrder = -1;
  refl.userData.glowSprite = true;
  refl.userData.baseOpacity = 0.09;
  G.beam.add(refl);
  A.glowSprites.push(refl);
  plant.add(G.beam);
}
function step8Camera(t) {
  // Camera: while the blossom builds, the camera
  // makes one full 360-degree orbit around it and
  // ENDS facing the FRONT of the photo (azimuth 0,
  // the +Z side where the big centre blossom sits
  // nearest) exactly as the build completes — never
  // on the back/background side. It then rises to a
  // TOP view from that same front side, looking
  // down into the blossoms with the front flower
  // still in front, and holds 3 seconds.
  const ease = (k) => k <= 0 ? 0 : k >= 1 ? 1
    : k * k * (3 - 2 * k);
  const lerp = (a, b, k) => a + (b - a) * k;
  const FRONT = Math.PI * 2;  // azimuth 0 = photo front
  let az, el, dist, ty;
  if (A.mode === "preview") {
    // showcase mirrors the reel ending: 10 s orbit
    // front -> front, rise from the front side to
    // the top view, then hold it to the end
    const ct = t % 15;
    if (ct < 10) {
      const k = ct / 10;
      const spin = k + 0.05 * Math.sin(k * Math.PI * 2)
        / Math.PI;
      az = spin * FRONT;
      el = lerp(0.20, 0.14, ease(k));
      dist = lerp(12.7, 12.1, ease(k));
      ty = -0.10;
    } else {
      const rise = ease((ct - 10) / 2.4);
      az = FRONT;
      el = lerp(0.14, 1.04, rise);
      dist = lerp(12.1, 12.8, rise);
      ty = lerp(-0.10, 0.05, rise);
    }
  } else {
    const rt = A.reelT;
    if (rt < 17.8) {
      // full 360 orbit while building, landing
      // square on the photo front as it completes
      const k = rt / 17.8;
      const spin = k + 0.05 * Math.sin(k * Math.PI * 2)
        / Math.PI;
      az = spin * FRONT;
      el = lerp(0.20, 0.14, ease(k));
      dist = lerp(12.7, 12.1, ease(k));
      ty = -0.10;
    } else {
      // rise to the top view keeping the front
      // orientation, then hold 3 s — no drift away
      const rise = ease((rt - 17.8) / 2.4);
      az = FRONT;
      el = lerp(0.14, 1.04, rise);
      dist = lerp(12.1, 12.8, rise);
      ty = lerp(-0.10, 0.05, rise);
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
  // flowers: branch, blossoms and leaves wave softly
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
// Build 17.8 s with a full 360 orbit ending on the
// photo front (steps 1-7), rise to the front top
// view 17.8-20.2 (step 8 code types), then that
// view holds exactly 3 s (step 9 code
// types over the hold). Total 23.2 s.
const STEPS = [
  { name: "Dark ground + bokeh", dur: 1.8, fn: step1Init, key: "ground" },
  { name: "Branch grows", dur: 2.4, fn: step2Branch, key: "stem" },
  { name: "Buds + bronze leaves", dur: 2.8, fn: step3BudsLeaves, key: "leaves" },
  { name: "Blossom petals", dur: 3.6, fn: step4Petals, key: "outer" },
  { name: "Amber stamens", dur: 3.2, fn: step5Stamens, key: "inner" },
  { name: "Water droplets", dur: 1.9, fn: step6Droplets, key: "droplets" },
  { name: "Pink glow", dur: 2.1, fn: step7Beam, key: "beam" },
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
  sakuraShade, bronzeShade, newDots, pushDot,
  dotsToGroup, setReveal, surfMesh, placeMatrix,
  xform, blossomPoint, leafPoint, surfGeometry,
  sampleDots, glowTexture, starTexture,
  blossomList, blossomMatrix, branchCurve,
  addTwig, addBronzeLeaf, addBud, addBlossom];
let blockEls = [];
function buildCodePanel() {
  const header = [
    "// Flower 008 — Cherry Blossom, LED",
    "// From mr's photo: cherry blossom —",
    "// blush five-petal blossoms, deep-",
    "// pink hearts, amber stamens, pink",
    "// buds, bronze leaves, droplets,",
    "// bokeh — glowing dots on black.",
    "// Camera: full 360 orbit while it",
    "// builds, ending on the photo FRONT,",
    "// then rise to a front TOP view and",
    "// hold 3 s. Branch sways gently.",
    "// This is the actual code growing",
    "// the blossom above, step by step.",
    "const W = " + W + ", H = " + H + ";",
    "const P = " + JSON.stringify(P, null, 1)
      .replace(/\n/g, "\n  ") + ";",
    "const SAKURA = "
      + JSON.stringify(SAKURA, null, 1)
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
  const stepFns = [step1Init, step2Branch,
    step3BudsLeaves, step4Petals,
    step5Stamens, step6Droplets,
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
window.__sakura = {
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
window.__cherryBlossom = window.__sakura;

/* ---------- boot (deferred past first paint) ---------- */
const startT = parseFloat(params.get("t") || "NaN");
requestAnimationFrame(() => setTimeout(() => {
  step1Init();
  executed[0] = true;
  layout();
  setMode(mode, !isNaN(startT));
  if (!isNaN(startT)) {
    window.__sakura.setTime(startT, mode);
  }
  layout();
  renderFrame();
  window.__sakura.ready = true;
  requestAnimationFrame(tick);
}, 0));
