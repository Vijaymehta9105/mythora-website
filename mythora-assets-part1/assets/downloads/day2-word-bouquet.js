"use strict";
window.addEventListener("error", function (e) {
  var b = document.getElementById("errBox");
  if (b) { b.style.display = "block";
    b.textContent = "Error: " + e.message; }
});

/* ============================================================
   Word Bouquet — Project 02, Run 003 (Day 3/100).
   A full bouquet built from thousands of tiny words.
   The code panel in Reel mode prints the very functions
   below (via Function.toString), so the code on screen is
   the code that builds the bouquet. Nothing is retyped.
   ============================================================ */
const W = 1080, H = 1248;  // animation frame (65% of reel)
const P = {                // bouquet palette
  paperOut: "#f4aec2", paperIn: "#e56b93",
  paperDeep: "#c44a74", ribbon: "#fff3e2",
  ribbonEdge: "#f2bd8f", leaf: "#3f9e57",
  leafDark: "#1e6636", leafLight: "#93d99a",
  lilyPink: "#ff7fab", lilyDeep: "#d81b60",
  lilyThroat: "#fff6ec", stamen: "#ff9f2e",
  breath: "#ffffff", breathPink: "#ffd7e6",
  flyBlue: "#2f7bff", flyCyan: "#57d7ff",
  flyPink: "#ffb3d1", gold: "#ffd98a"
};
let renderer, scene, camera, bouquet;
const G = {};   // built groups, one per step
const A = {};   // animated parts + materials
A.mats = [];    // every word material (uTime)
A.words = 0;    // total word instances built
const LIGHT = new THREE.Vector3(-0.5, 0.62, 0.6)
  .normalize();
const VERT = `
attribute vec3 iPos;
attribute vec3 iCol;
attribute float iScale;
attribute float iOrder;
attribute float iSeed;
attribute vec3 iPivot;
attribute float iWing;
uniform float uReveal, uTime, uAspect;
uniform float uSway, uSpin, uFall, uFlap;
varying vec2 vUv;
varying vec3 vCol;
float back(float k) {
  float c = 1.70158;
  float x = k - 1.0;
  return 1.0 + (c + 1.0) * x * x * x
    + c * x * x;
}
void main() {
  vUv = uv;
  vCol = iCol;
  float k = clamp((uReveal * 1.16 - iOrder)
    / 0.16, 0.0, 1.0);
  vec3 p = iPos;
  p.y -= (1.0 - k) * 0.22;
  p.x += sin(uTime * 0.9 + iSeed * 43.0)
    * 0.014 * uSway;
  p.y += cos(uTime * 0.7 + iSeed * 31.0)
    * 0.010 * uSway;
  if (uFall > 0.0) {
    float sp = 0.13 + iSeed * 0.11;
    p.y = mod(p.y - uTime * sp + 5.2, 10.4)
      - 5.2;
    p.x += sin(uTime * 0.6 + iSeed * 50.0)
      * 0.35;
  }
  if (uFlap > 0.0 && iWing != 0.0) {
    float a = iWing * (sin(uTime * 7.0
      + uFlap) * 0.8 - 0.08);
    vec3 q = p - iPivot;
    float ca = cos(a), sa = sin(a);
    q = vec3(q.x * ca - q.z * sa, q.y,
      q.x * sa + q.z * ca);
    p = iPivot + q;
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * wp;
  float pop = back(k) * step(0.001, k);
  vec2 corner = position.xy
    * vec2(uAspect, 1.0) * iScale * pop;
  if (uSpin > 0.0) {
    float a = iSeed * 6.28
      + uTime * (0.4 + iSeed) * uSpin;
    float ca = cos(a), sa = sin(a);
    corner = mat2(ca, -sa, sa, ca) * corner;
  }
  mv.xy += corner;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D uMap;
uniform float uGlow;
varying vec2 vUv;
varying vec3 vCol;
void main() {
  vec4 tx = texture2D(uMap, vUv);
  if (tx.a < 0.32) discard;
  vec3 c = vCol * (0.90 + 0.20 * vUv.y);
  gl_FragColor = vec4(c * uGlow, 1.0);
}`;

/* ---------- helpers (shown in the code panel) ---------- */
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function col(hex) { return new THREE.Color(hex); }
function mixc(a, b, k) {
  return a.clone().lerp(b, Math.min(1, Math.max(0, k)));
}
// fake lambert shading from the key light
function shade(c, nx, ny, nz, amt) {
  const d = Math.max(0, nx * LIGHT.x
    + ny * LIGHT.y + nz * LIGHT.z);
  const f = 1 - amt + amt * (0.55 + 0.62 * d);
  return c.clone().multiplyScalar(f);
}
function pushPt(pts, p, c, s, rng) {
  const j = 0.94 + rng() * 0.12;
  pts.push({
    x: p.x, y: p.y, z: p.z,
    r: Math.min(1, c.r * j),
    g: Math.min(1, c.g * j),
    b: Math.min(1, c.b * j),
    s: s * (0.9 + rng() * 0.2)
  });
}
// orthonormal frame around a facing axis
function frameOf(axis, spin) {
  const a = axis.clone().normalize();
  const up = Math.abs(a.y) > 0.9
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 1, 0);
  let u = new THREE.Vector3()
    .crossVectors(up, a).normalize();
  let v = new THREE.Vector3()
    .crossVectors(a, u).normalize();
  const cs = Math.cos(spin), sn = Math.sin(spin);
  const u2 = u.clone().multiplyScalar(cs)
    .add(v.clone().multiplyScalar(sn));
  const v2 = v.clone().multiplyScalar(cs)
    .add(u.clone().multiplyScalar(-sn));
  return { u: u2, v: v2, a: a };
}
// where a flower sits on the bouquet dome, and
// which way it faces (blended toward the viewer)
function domeSpot(x, y) {
  const rx = 4.15, ry = 2.85, rz = 2.55;
  const cy = 1.35;
  const q = 1 - (x / rx) * (x / rx)
    - ((y - cy) / ry) * ((y - cy) / ry);
  const z = rz * Math.sqrt(Math.max(0.02, q));
  const pos = new THREE.Vector3(x, y, z * 0.92);
  const n = new THREE.Vector3(
    x / (rx * rx), (y - cy) / (ry * ry),
    z / (rz * rz)).normalize();
  const axis = n.multiplyScalar(0.62)
    .add(new THREE.Vector3(0, 0.08, 0.78))
    .normalize();
  return { pos: pos, axis: axis };
}
/* One curved petal / leaf / tepal surface,
   sampled into word points. o: ang,len,wid,
   r0,h0,rise,droop,cup,colA,colB,edge,stripe,
   speck,vein,s,asp */
function petal(pts, C, F, o, rng) {
  const R = F.u.clone()
    .multiplyScalar(Math.cos(o.ang))
    .add(F.v.clone()
      .multiplyScalar(Math.sin(o.ang)));
  const T = F.u.clone()
    .multiplyScalar(-Math.sin(o.ang))
    .add(F.v.clone()
      .multiplyScalar(Math.cos(o.ang)));
  const tint = 0.86 + rng() * 0.28;
  const rows = Math.max(3,
    Math.round(o.len / (o.s * 1.22)));
  const cols = Math.max(2, Math.round(
    2 * o.wid / (o.s * o.asp * 0.98)));
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const wp = Math.pow(Math.sin(Math.PI
      * (0.10 + 0.82 * v)), 0.72);
    const d = o.r0 + o.len * v
      * (1 - 0.20 * o.droop * v * v);
    const h = o.h0 + o.len
      * (o.rise * v - 0.5 * o.droop * v * v);
    for (let j = 0; j <= cols; j++) {
      const u = cols === 0 ? 0
        : j / cols * 2 - 1;
      if (Math.abs(u) > wp + 0.12) continue;
      const t = u * o.wid * wp;
      const cup = o.cup * u * u * o.wid
        - (o.ridge || 0) * (1 - Math.abs(u));
      const p = C.clone()
        .add(R.clone().multiplyScalar(d))
        .add(T.clone().multiplyScalar(t))
        .add(F.a.clone()
          .multiplyScalar(h + cup));
      p.x += (rng() - 0.5) * o.s * 0.55;
      p.y += (rng() - 0.5) * o.s * 0.55;
      p.z += (rng() - 0.5) * o.s * 0.4;
      let c = mixc(o.colA, o.colB,
        Math.pow(v, 0.8));
      if (o.edge) c = mixc(c, o.edge,
        Math.pow(Math.abs(u), 3) * 0.9);
      if (o.stripe && Math.abs(u) < 0.32)
        c = mixc(c, o.stripe,
          (1 - Math.abs(u) / 0.32) * 0.85);
      if (o.vein && Math.abs(u) < 0.14)
        c = mixc(c, o.vein, 0.75);
      if (o.speck && rng() < o.speck
          * (1 - v) * (1 - v))
        c = mixc(c, o.speckCol, 0.8);
      c = c.clone().multiplyScalar(
        tint * (0.68 + 0.32 * Math.min(1, v * 2.4)));
      const n = F.a.clone()
        .multiplyScalar(0.85)
        .add(R.clone().multiplyScalar(
          -0.35 * (o.rise - o.droop * v)))
        .normalize();
      c = shade(c, n.x, n.y, n.z, 0.72);
      pushPt(pts, p, c, o.s, rng);
    }
  }
}
// filled disc of words (flower throats, knots)
function disc(pts, C, F, r, colA, colB, s, rng) {
  const n = Math.round(20 * r / s);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const d = r * Math.sqrt(rng());
    const p = C.clone()
      .add(F.u.clone()
        .multiplyScalar(Math.cos(a) * d))
      .add(F.v.clone()
        .multiplyScalar(Math.sin(a) * d))
      .add(F.a.clone().multiplyScalar(
        0.05 * (1 - d / r)));
    const c = shade(mixc(colA, colB, d / r),
      F.a.x, F.a.y, F.a.z, 0.4);
    pushPt(pts, p, c, s, rng);
  }
}
const texCache = {};
function wordTexture(word) {
  if (texCache[word]) return texCache[word];
  const cv = document.createElement("canvas");
  const cx = cv.getContext("2d");
  const font = "700 120px 'Segoe UI',"
    + " system-ui, sans-serif";
  cx.font = font;
  const m = cx.measureText(word);
  const asc = m.actualBoundingBoxAscent || 86;
  const desc = m.actualBoundingBoxDescent || 24;
  cv.width = Math.ceil(m.width * 1.1);
  cv.height = Math.ceil((asc + desc) * 1.18);
  cx.font = font;
  cx.fillStyle = "#ffffff";
  cx.textAlign = "center";
  cx.textBaseline = "alphabetic";
  cx.fillText(word, cv.width / 2,
    asc * 1.09);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  const out = { tex: tex,
    aspect: cv.width / cv.height };
  texCache[word] = out;
  return out;
}
function newGroup(key, inBouquet) {
  const g = new THREE.Group();
  g.userData.mats = [];
  (inBouquet ? bouquet : scene).add(g);
  G[key] = g;
  return g;
}
/* Turn sampled points into one instanced mesh
   of billboarded words. Reveal order follows
   generation order, so the part materializes
   in the same sequence the code writes it. */
function addWords(group, word, pts, opt) {
  opt = opt || {};
  const wt = wordTexture(word);
  const n = pts.length;
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute("position",
    quad.getAttribute("position"));
  geo.setAttribute("uv", quad.getAttribute("uv"));
  const pos = new Float32Array(n * 3);
  const clr = new Float32Array(n * 3);
  const scl = new Float32Array(n);
  const ord = new Float32Array(n);
  const sed = new Float32Array(n);
  const piv = new Float32Array(n * 3);
  const wng = new Float32Array(n);
  const rng = mulberry(777 + n);
  pts.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    clr.set([p.r, p.g, p.b], i * 3);
    scl[i] = p.s;
    ord[i] = Math.min(1,
      (i + rng() * 8) / Math.max(1, n));
    sed[i] = rng();
    if (p.pivot) piv.set(p.pivot, i * 3);
    wng[i] = p.wing || 0;
  });
  geo.setAttribute("iPos",
    new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute("iCol",
    new THREE.InstancedBufferAttribute(clr, 3));
  geo.setAttribute("iScale",
    new THREE.InstancedBufferAttribute(scl, 1));
  geo.setAttribute("iOrder",
    new THREE.InstancedBufferAttribute(ord, 1));
  geo.setAttribute("iSeed",
    new THREE.InstancedBufferAttribute(sed, 1));
  geo.setAttribute("iPivot",
    new THREE.InstancedBufferAttribute(piv, 3));
  geo.setAttribute("iWing",
    new THREE.InstancedBufferAttribute(wng, 1));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uMap: { value: wt.tex },
      uAspect: { value: wt.aspect },
      uReveal: { value: 0 },
      uTime: { value: 0 },
      uGlow: { value: 1 },
      uSway: { value: opt.sway || 0 },
      uSpin: { value: opt.spin || 0 },
      uFall: { value: opt.fall || 0 },
      uFlap: { value: opt.flap || 0 }
    }
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  group.add(mesh);
  if (!group.userData.mats)
    group.userData.mats = [];
  group.userData.mats.push(mat);
  A.mats.push(mat);
  A.words += n;
  return mesh;
}
function setReveal(group, gen) {
  for (const m of group.userData.mats)
    m.uniforms.uReveal.value = gen;
  if (group.userData.onReveal)
    group.userData.onReveal(gen);
}

/* ---------- step 1: init ---------- */
function step1Init() {
  THREE.ColorManagement.enabled = false;
  renderer = new THREE.WebGLRenderer({
    antialias: !CAPTURE });
  renderer.setClearColor(0x000000, 1);
  document.getElementById("animBox")
    .appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  camera = new THREE.PerspectiveCamera(
    36, W / H, 0.1, 60);
  camera.position.set(0, 0.30, 17.2);
  camera.lookAt(0, 0.05, 0);
  bouquet = new THREE.Group();
  scene.add(bouquet);
  A.butterflies = [];
  A.glowK = 0;
}

/* ---------- step 2: wrapping paper ---------- */
// one paper cone surface, rim to tip
function paperCone(pts, rng, o) {
  const slant = Math.hypot(o.y0 - o.y1,
    o.r0 - o.r1);
  const rings = Math.round(slant / (o.s * 1.18));
  for (let i = 0; i <= rings; i++) {
    const v = i / rings;
    const r = o.r0 + (o.r1 - o.r0)
      * Math.pow(v, 0.82);
    const y = o.y0 + (o.y1 - o.y0) * v;
    const count = Math.max(8, Math.round(
      2 * Math.PI * r / (o.s * 3.05 * 0.95)));
    for (let j = 0; j < count; j++) {
      const th = j / count * Math.PI * 2
        + (i % 2) * 0.5 / count * Math.PI * 2;
      const fold = 1 + 0.045
        * Math.sin(th * 9 + v * 2.2);
      const p = new THREE.Vector3(
        Math.sin(th) * r * fold, y,
        Math.cos(th) * r * fold * 0.78);
      p.x += (rng() - 0.5) * o.s * 0.5;
      p.y += (rng() - 0.5) * o.s * 0.5;
      let c = mixc(o.colA, o.colB,
        Math.pow(v, 0.75));
      if (v < 0.07) c = mixc(c,
        col("#ffffff"), (0.07 - v) * 4);
      const nx = Math.sin(th), nz = Math.cos(th);
      c = shade(c, nx, 0.38, nz, 0.62);
      pushPt(pts, p, c, o.s, rng);
    }
  }
}
// triangular wrap corner sheet behind flowers
function paperCorner(pts, rng, side) {
  const A0 = new THREE.Vector3(
    side * 2.5, 1.05, -0.9);
  const B0 = new THREE.Vector3(
    side * 4.35, 1.35, -0.55);
  const tip = new THREE.Vector3(
    side * 4.55, 3.25, -1.15);
  const rows = 15;
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const left = A0.clone().lerp(tip, v);
    const right = B0.clone().lerp(tip, v);
    const count = Math.max(1,
      Math.round((1 - v) * 11));
    for (let j = 0; j <= count; j++) {
      const p = left.clone()
        .lerp(right, count ? j / count : 0);
      p.z += Math.sin(v * Math.PI) * 0.22;
      p.x += (rng() - 0.5) * 0.07;
      p.y += (rng() - 0.5) * 0.07;
      let c = mixc(col(P.paperIn),
        col(P.paperOut), v * 0.8);
      c = shade(c, side * 0.5, 0.4, 0.75, 0.5);
      pushPt(pts, p, c, 0.128, rng);
    }
  }
}
function step2WrappingPaper() {
  const g = newGroup("paper", true);
  const rng = mulberry(20261218);
  const pts = [];
  // inner layer first: deep rose band that
  // peeks above the outer wrap
  paperCone(pts, rng, {
    y0: 1.42, y1: 0.35, r0: 4.02, r1: 3.62,
    s: 0.128, colA: col(P.paperIn),
    colB: col(P.paperDeep) });
  paperCorner(pts, rng, -1);
  paperCorner(pts, rng, 1);
  // outer layer: blush cone down to the tip
  paperCone(pts, rng, {
    y0: 1.16, y1: -2.95, r0: 4.34, r1: 0.60,
    s: 0.128, colA: col(P.paperOut),
    colB: col(P.paperDeep) });
  // overlapping front sheet: a deeper V fold
  for (let i = 0; i <= 22; i++) {
    const v = i / 22;
    const r = 4.34 + (0.60 - 4.34)
      * Math.pow(v * 0.62, 0.82);
    const y = 1.16 + (-2.95 - 1.16) * v * 0.62;
    const half = 0.52 * (1 - v * 0.85);
    const count = Math.max(1,
      Math.round(half * r / 0.36));
    for (let j = -count; j <= count; j++) {
      const th = j / count * half;
      const p = new THREE.Vector3(
        Math.sin(th) * r * 1.012, y,
        Math.cos(th) * r * 0.78 * 1.012);
      let c = mixc(col(P.paperIn),
        col(P.paperDeep), v * 0.7);
      c = shade(c, Math.sin(th), 0.38,
        Math.cos(th), 0.55);
      pushPt(pts, p, c, 0.128, rng);
    }
  }
  addWords(g, "paper", pts);
}

/* ---------- step 3: ribbon bow ---------- */
function step3Ribbon() {
  const g = newGroup("ribbon", true);
  const rng = mulberry(31337);
  const pts = [];
  const cream = col(P.ribbon);
  const edge = col(P.ribbonEdge);
  const s = 0.125;
  // band tied around the cone
  for (let i = 0; i <= 3; i++) {
    const y = -2.34 - i * 0.11;
    const count = 22;
    for (let j = 0; j < count; j++) {
      const th = j / count * Math.PI * 2;
      const p = new THREE.Vector3(
        Math.sin(th) * 0.97, y,
        Math.cos(th) * 0.80);
      let c = shade(cream, Math.sin(th),
        0.3, Math.cos(th), 0.5);
      pushPt(pts, p, c, s, rng);
    }
  }
  // two bow loops: flattened ellipse rings
  for (const side of [-1, 1]) {
    const C = new THREE.Vector3(
      side * 0.78, -2.48, 0.92);
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2;
      for (let j = -1; j <= 1; j++) {
        const rr = 1 + j * 0.16;
        const p = new THREE.Vector3(
          C.x + Math.cos(a) * 0.66 * rr,
          C.y + Math.sin(a) * 0.36 * rr
            + Math.cos(a) * side * 0.10,
          C.z + Math.sin(a * 1.0) * 0.10
            + (1 - Math.abs(j)) * 0.10);
        let c = mixc(cream, edge,
          Math.abs(j) * 0.55);
        c = shade(c, Math.cos(a) * side,
          Math.sin(a), 0.8, 0.45);
        pushPt(pts, p, c, s, rng);
      }
    }
  }
  // hanging tails with a V notch
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 17; i++) {
      const v = i / 17;
      const cx = side * (0.20 + 0.42 * v);
      const cy = -2.70 - 1.62 * v;
      const cz = 0.94 - 0.20 * v
        + Math.sin(v * 5.2) * 0.05;
      const wid = 0.24 * (1 - v * 0.25);
      for (let j = -2; j <= 2; j++) {
        if (v > 0.9 && j === 0) continue;
        const u = j / 2;
        const p = new THREE.Vector3(
          cx + u * wid + side * v * 0.06,
          cy - Math.abs(u) * 0.05
            + (v > 0.9 && Math.abs(j) === 1
              ? 0.10 : 0),
          cz + (1 - Math.abs(u)) * 0.06);
        let c = mixc(cream, edge,
          Math.abs(u) * 0.6);
        c = shade(c, side * 0.3, 0.25, 0.9,
          0.42);
        pushPt(pts, p, c, s, rng);
      }
    }
  }
  // centre knot
  const F = frameOf(
    new THREE.Vector3(0, 0.15, 1), 0.4);
  disc(pts, new THREE.Vector3(0, -2.50, 1.02),
    F, 0.26, edge, cream, s, rng);
  addWords(g, "ribbon", pts);
}

/* ---------- step 4: leaves ---------- */
function leaf(pts, C, dir, len, rng) {
  const axis = dir.clone()
    .multiplyScalar(0.35)
    .add(new THREE.Vector3(0, 0.25, 0.9))
    .normalize();
  const F = frameOf(axis, 0);
  // rotate frame so petal extends along dir
  const ang = Math.atan2(
    dir.dot(F.v), dir.dot(F.u));
  petal(pts, C, F, {
    ang: ang, len: len, wid: len * 0.30,
    r0: 0.05, h0: 0, rise: 0.38, droop: 0.85,
    cup: 0.35, ridge: 0.05,
    colA: col(P.leafDark), colB: col(P.leaf),
    edge: col(P.leafDark),
    vein: col(P.leafLight),
    s: 0.125, asp: 2.5 }, rng);
}
function step4Leaves() {
  const g = newGroup("leaves", true);
  const rng = mulberry(4242);
  const pts = [];
  // dark foliage backing so flower silhouettes
  // and the gaps between them read clearly
  for (let i = 0; i < 1100; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng());
    const x = Math.cos(a) * d * 4.05;
    const y = 1.95 + Math.sin(a) * d * 2.55;
    const z = -0.55 + (1 - d) * 0.9;
    const c = mixc(col("#12291a"),
      col("#1e4d2c"), rng());
    pushPt(pts, new THREE.Vector3(x, y, z),
      c, 0.15, rng);
  }
  // lush ring spilling over the wrap rim
  for (let i = 0; i < 18; i++) {
    const th = i / 18 * Math.PI * 2
      + (rng() - 0.5) * 0.2;
    const x = Math.sin(th) * 3.55;
    const y = 1.30 + Math.cos(th) * 0.55
      + (rng() - 0.5) * 0.3;
    const z = Math.cos(th) * 1.55;
    if (z < -0.9 && Math.abs(x) < 2.2)
      continue;
    const dir = new THREE.Vector3(
      Math.sin(th) * 1.15,
      -0.55 + Math.cos(th) * 0.35,
      Math.cos(th) * 0.55).normalize();
    leaf(pts, new THREE.Vector3(x, y, z),
      dir, 1.55 + rng() * 0.6, rng);
  }
  // upright leaves tucked between flowers
  const spots = [
    [-3.1, 2.6], [-1.7, 3.6], [0.2, 4.0],
    [1.9, 3.7], [3.2, 2.7], [-2.2, 1.6],
    [2.3, 1.7], [0.0, 2.6], [-0.9, 3.0],
    [1.1, 3.1], [-3.8, 3.4], [3.85, 3.45],
    [-1.2, 2.2], [1.3, 2.25]
  ];
  for (const sp of spots) {
    const d = domeSpot(sp[0], sp[1]);
    const dir = new THREE.Vector3(
      sp[0] * 0.22, 1, 0.15).normalize();
    leaf(pts, d.pos.clone()
      .add(new THREE.Vector3(0, -0.25, -0.35)),
      dir, 1.35 + rng() * 0.5, rng);
  }
  addWords(g, "leaf", pts, { sway: 1 });
}

/* ---------- step 5: roses ---------- */
function rose(pts, C, axis, R, pal, rng) {
  const F = frameOf(axis, rng() * 6.28);
  // dark shadow disc so each head reads apart
  disc(pts, C.clone().add(F.a.clone()
    .multiplyScalar(-0.20 * R)), F, 1.04 * R,
    col("#24101c"),
    pal.base.clone().multiplyScalar(0.42),
    0.16, rng);
  const rings = [
    { n: 11, r0: 0.40, len: 0.88, wid: 0.58,
      rise: 0.20, droop: 1.30 },
    { n: 9, r0: 0.27, len: 0.78, wid: 0.50,
      rise: 0.48, droop: 0.92 },
    { n: 7, r0: 0.15, len: 0.62, wid: 0.42,
      rise: 0.85, droop: 0.52 },
    { n: 5, r0: 0.05, len: 0.44, wid: 0.32,
      rise: 1.25, droop: 0.22 }
  ];
  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.n; i++) {
      petal(pts, C, F, {
        ang: i / ring.n * Math.PI * 2
          + ri * 0.45,
        len: ring.len * R, wid: ring.wid * R,
        r0: ring.r0 * R, h0: ri * 0.07 * R,
        rise: ring.rise, droop: ring.droop,
        cup: 0.55,
        colA: pal.base, colB: pal.tip,
        edge: pal.edge,
        s: 0.11, asp: 2.5 }, rng);
    }
  });
  // tight spiral heart
  for (let i = 0; i < 42; i++) {
    const v = i / 42;
    const a = v * Math.PI * 7;
    const d = 0.17 * R * (1 - v * 0.8);
    const p = C.clone()
      .add(F.u.clone()
        .multiplyScalar(Math.cos(a) * d))
      .add(F.v.clone()
        .multiplyScalar(Math.sin(a) * d))
      .add(F.a.clone().multiplyScalar(
        (0.30 + v * 0.22) * R));
    const c = shade(mixc(pal.base, pal.tip,
      0.25 + v * 0.5), F.a.x, F.a.y, F.a.z,
      0.45);
    pushPt(pts, p, c, 0.11, rng);
  }
}
function step5Roses() {
  const g = newGroup("roses", true);
  const rng = mulberry(90210);
  const pts = [];
  const pals = {
    deep: { base: col("#6d0a2a"),
      tip: col("#c21847"), edge: col("#ff5c8a") },
    coral: { base: col("#d63d63"),
      tip: col("#ff7d9c"), edge: col("#ffc2d1") },
    blush: { base: col("#e57b9c"),
      tip: col("#ffb3c6"), edge: col("#ffe0e8") },
    cream: { base: col("#d99a5f"),
      tip: col("#fff0dd"), edge: col("#ffffff") }
  };
  const spots = [
    [-2.70, 3.68, 1.00, "deep"],
    [2.75, 3.72, 1.00, "blush"],
    [-1.10, 3.35, 0.95, "cream"],
    [1.15, 3.40, 0.95, "deep"],
    [-3.55, 2.20, 0.90, "coral"],
    [3.60, 2.25, 0.90, "cream"],
    [-1.60, 1.50, 1.00, "blush"],
    [1.70, 1.55, 1.00, "coral"],
    [0.00, 1.12, 0.88, "deep"]
  ];
  for (const sp of spots) {
    const d = domeSpot(sp[0], sp[1]);
    rose(pts, d.pos, d.axis, sp[2],
      pals[sp[3]], rng);
  }
  // small buds filling the gaps
  const buds = [[-3.35, 3.15], [3.4, 3.2],
    [0.05, 4.25]];
  for (const b of buds) {
    const d = domeSpot(b[0], b[1]);
    rose(pts, d.pos, d.axis, 0.46,
      pals.coral, rng);
  }
  addWords(g, "rose", pts, { sway: 1 });
}

/* ---------- step 6: lilies ---------- */
function lily(pts, stamens, C, axis, R, rng) {
  const F = frameOf(axis, rng() * 6.28);
  disc(pts, C.clone().add(F.a.clone()
    .multiplyScalar(-0.20 * R)), F, 1.10 * R,
    col("#24101c"), col("#5c2438"),
    0.16, rng);
  const throat = col(P.lilyThroat);
  const pink = col(P.lilyPink);
  const deep = col(P.lilyDeep);
  // six long recurved tepals, star open
  for (let i = 0; i < 6; i++) {
    petal(pts, C, F, {
      ang: i / 6 * Math.PI * 2,
      len: 1.48 * R, wid: 0.27 * R,
      r0: 0.06 * R, h0: 0,
      rise: 0.58, droop: 1.70, cup: 0.42,
      ridge: 0.06,
      colA: throat, colB: pink, edge: deep,
      stripe: throat,
      speck: 0.30, speckCol: deep,
      s: 0.108, asp: 2.4 }, rng);
  }
  for (let i = 0; i < 3; i++) {
    petal(pts, C, F, {
      ang: i / 3 * Math.PI * 2 + 0.5,
      len: 0.95 * R, wid: 0.28 * R,
      r0: 0.04 * R, h0: 0.08 * R,
      rise: 0.85, droop: 1.15, cup: 0.35,
      colA: throat, colB: pink, edge: deep,
      stripe: throat,
      speck: 0.22, speckCol: deep,
      s: 0.108, asp: 2.4 }, rng);
  }
  disc(pts, C.clone().add(F.a.clone()
    .multiplyScalar(0.10 * R)), F, 0.20 * R,
    col("#ffe9a8"), throat, 0.12, rng);
  // six stamens arching out, orange anthers
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3;
    const dir = F.u.clone()
      .multiplyScalar(Math.cos(a))
      .add(F.v.clone()
        .multiplyScalar(Math.sin(a)));
    for (let j = 0; j <= 5; j++) {
      const v = j / 5;
      const p = C.clone()
        .add(dir.clone().multiplyScalar(
          0.34 * R * v))
        .add(F.a.clone().multiplyScalar(
          (0.12 + 0.42 * v) * R));
      const c = j === 5 ? col(P.stamen)
        : col("#fff3d6");
      pushPt(stamens, p, c,
        j === 5 ? 0.11 : 0.07, rng);
    }
  }
}
function step6Lilies() {
  const g = newGroup("lilies", true);
  const rng = mulberry(60606);
  const pts = [], stamens = [];
  const spots = [
    [-1.90, 2.90, 1.28], [1.90, 2.95, 1.28],
    [0.00, 2.20, 1.42], [-3.20, 3.50, 0.92],
    [3.25, 3.55, 0.92], [0.10, 3.95, 0.98]
  ];
  for (const sp of spots) {
    const d = domeSpot(sp[0], sp[1]);
    lily(pts, stamens, d.pos, d.axis,
      sp[2], rng);
  }
  addWords(g, "lily", pts, { sway: 1 });
  addWords(g, "bloom", stamens, { sway: 1 });
}

/* ---------- step 7: tulips + baby's breath ---------- */
function tulip(pts, C, axis, R, pal, rng) {
  const F = frameOf(axis, rng() * 6.28);
  disc(pts, C.clone().add(F.a.clone()
    .multiplyScalar(-0.18 * R)), F, 0.82 * R,
    col("#24101c"),
    pal.base.clone().multiplyScalar(0.45),
    0.16, rng);
  for (let i = 0; i < 6; i++) {
    petal(pts, C, F, {
      ang: i / 6 * Math.PI * 2,
      len: 1.02 * R, wid: 0.40 * R,
      r0: 0.13 * R, h0: 0,
      rise: 1.55, droop: 0.42, cup: 0.85,
      colA: pal.base, colB: pal.tip,
      edge: pal.edge,
      s: 0.108, asp: 3.0 }, rng);
  }
  for (let i = 0; i < 3; i++) {
    petal(pts, C, F, {
      ang: i / 3 * Math.PI * 2 + 0.5,
      len: 0.88 * R, wid: 0.34 * R,
      r0: 0.05 * R, h0: 0.10 * R,
      rise: 1.7, droop: 0.30, cup: 0.9,
      colA: pal.base, colB: pal.tip,
      edge: pal.edge,
      s: 0.108, asp: 3.0 }, rng);
  }
}
function step7TulipsBreath() {
  const g = newGroup("tulips", true);
  const rng = mulberry(70707);
  const pts = [], breath = [];
  const pals = [
    { base: col("#ffb59a"),
      tip: col("#ff7a59"), edge: col("#ffd9c4") },
    { base: col("#ffd7e6"),
      tip: col("#ff9ec4"), edge: col("#fff0f6") },
    { base: col("#e3d0f2"),
      tip: col("#b983d6"), edge: col("#f4eaff") },
    { base: col("#fff3c4"),
      tip: col("#ffd166"), edge: col("#fffbe8") }
  ];
  const spots = [
    [-2.95, 3.00], [3.00, 3.05], [-0.75, 1.70],
    [0.85, 1.75], [-3.90, 2.90], [3.95, 2.95],
    [-2.20, 2.05], [2.30, 2.10]
  ];
  spots.forEach((sp, i) => {
    const d = domeSpot(sp[0], sp[1]);
    tulip(pts, d.pos, d.axis, 0.78,
      pals[i % pals.length], rng);
  });
  // baby's breath: clouds of tiny white blooms
  // filling every gap in the dome
  for (let i = 0; i < 85; i++) {
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(1 - rng() * 1.15);
    const cx = Math.sin(ph) * Math.cos(th)
      * 3.95;
    const cy = 1.35 + Math.cos(ph) * 2.7;
    const cz = Math.sin(ph) * Math.sin(th)
      * 2.3;
    if (cz < -0.6) continue;
    const n = 4 + Math.floor(rng() * 5);
    for (let j = 0; j < n; j++) {
      const p = new THREE.Vector3(
        cx + (rng() - 0.5) * 0.42,
        cy + (rng() - 0.5) * 0.42,
        cz + (rng() - 0.5) * 0.3);
      const c = rng() < 0.72
        ? col(P.breath) : col(P.breathPink);
      pushPt(breath, p, shade(c, 0, 0.4, 1,
        0.35), 0.075, rng);
    }
  }
  addWords(g, "tulip", pts, { sway: 1 });
  addWords(g, "bloom", breath, { sway: 1 });
}

/* ---------- step 8: butterflies ---------- */
// one wing surface in local space: body along
// +y, wings spread along +-x, flap around y
function wing(pts, side, fore, pal, rng) {
  const rows = 13, cols = 9;
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;          // root to tip
    const x = side * (0.06 + v * (fore
      ? 1.12 : 0.92));
    const span = fore
      ? 0.78 * Math.sin(Math.PI
          * (0.16 + 0.72 * v))
      : 0.62 * Math.sin(Math.PI
          * (0.20 + 0.68 * v));
    const yMid = fore ? 0.34 + v * 0.30
      : -0.30 - v * 0.16;
    for (let j = 0; j <= cols; j++) {
      const u = j / cols * 2 - 1;
      if (Math.abs(u) > 0.98) continue;
      const y = yMid + u * span * 0.62;
      const p = new THREE.Vector3(
        x + (rng() - 0.5) * 0.05,
        y + (rng() - 0.5) * 0.05,
        -0.10 * v * v);
      const edgeK = Math.max(v,
        Math.abs(u) * 0.92);
      let c = mixc(pal.root, pal.mid,
        Math.min(1, v * 1.5));
      c = mixc(c, pal.tip,
        Math.max(0, v - 0.45) * 1.4);
      if (edgeK > 0.86)
        c = mixc(c, pal.border,
          (edgeK - 0.86) * 6);
      c = shade(c, 0, 0.35, 1, 0.35);
      const before = pts.length;
      pushPt(pts, p, c, 0.125, rng);
      pts[before].pivot = [0, 0, 0];
      pts[before].wing = side;
    }
  }
}
function butterfly(group, pal, pos, rotZ,
    scale, phase, rng) {
  const pts = [];
  wing(pts, 1, true, pal, rng);
  wing(pts, -1, true, pal, rng);
  wing(pts, 1, false, pal, rng);
  wing(pts, -1, false, pal, rng);
  // slender body + head + antennae
  for (let i = 0; i <= 12; i++) {
    const v = i / 12;
    const p = new THREE.Vector3(
      (rng() - 0.5) * 0.05,
      0.62 - v * 1.25, 0.05);
    pushPt(pts, p, col("#2b2135"), 0.11, rng);
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 5; i++) {
      const v = i / 5;
      const p = new THREE.Vector3(
        side * 0.30 * v, 0.66 + 0.34 * v, 0.04);
      pushPt(pts, p, col("#2b2135"), 0.07, rng);
    }
  }
  const holder = new THREE.Group();
  holder.position.copy(pos);
  holder.rotation.z = rotZ;
  holder.scale.setScalar(scale);
  group.add(holder);
  addWords(holder, "fly", pts,
    { flap: phase });
  // reveal + time still reach the holder mesh
  const mat = holder.children[0].material;
  group.userData.mats.push(mat);
  A.butterflies.push({
    holder: holder, base: pos.clone(),
    rotZ: rotZ, phase: phase });
}
function step8Butterflies() {
  const g = newGroup("butterflies", false);
  const rng = mulberry(80808);
  butterfly(g, {
    root: col("#1b2a6b"), mid: col(P.flyBlue),
    tip: col(P.flyCyan), border: col("#101736")
  }, new THREE.Vector3(3.30, 4.00, 1.7),
    -0.38, 0.92, 0.0, rng);
  butterfly(g, {
    root: col("#c94f78"), mid: col("#ff8fb8"),
    tip: col(P.flyPink), border: col("#fff0f6")
  }, new THREE.Vector3(-3.40, 3.55, 1.45),
    0.42, 0.72, 2.4, rng);
}

/* ---------- step 9: sparkle + final light ---------- */
function glowTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const cx = cv.getContext("2d");
  const gr = cx.createRadialGradient(
    128, 128, 8, 128, 128, 128);
  gr.addColorStop(0, "rgba(255,170,200,0.85)");
  gr.addColorStop(0.45,
    "rgba(255,110,160,0.32)");
  gr.addColorStop(1, "rgba(255,110,160,0)");
  cx.fillStyle = gr;
  cx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(cv);
}
function step9SparkleLight() {
  const g = newGroup("sparkle", false);
  const rng = mulberry(90909);
  // warm halo behind the bouquet
  const glowMat = new THREE.MeshBasicMaterial({
    map: glowTexture(), transparent: true,
    opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending });
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(13.5, 11.5),
    glowMat);
  glow.position.set(0, 0.7, -3.6);
  g.add(glow);
  A.glowMat = glowMat;
  // twinkling gold + white sparkles
  const N = 260;
  const pos = new Float32Array(N * 3);
  const sed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const th = rng() * Math.PI * 2;
    const r = 2.6 + rng() * 3.1;
    pos[i * 3] = Math.cos(th) * r;
    pos[i * 3 + 1] = 0.5
      + (rng() - 0.38) * 8.6;
    pos[i * 3 + 2] = -1.2 + rng() * 2.6;
    sed[i] = rng();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",
    new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed",
    new THREE.BufferAttribute(sed, 1));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uMap: { value: glowTexture() }
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime, uReveal;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix
          * vec4(position, 1.0);
        float tw = 0.5 + 0.5 * sin(uTime
          * (1.6 + aSeed * 2.2)
          + aSeed * 80.0);
        float on = step(aSeed, uReveal);
        vA = on * (0.25 + 0.75 * tw);
        gl_PointSize = on * (7.0 + aSeed * 15.0)
          * (0.6 + 0.4 * tw)
          * (240.0 / -mv.z) / 16.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vA;
      void main() {
        vec4 tx = texture2D(uMap,
          gl_PointCoord);
        gl_FragColor = vec4(
          vec3(1.0, 0.86, 0.62), tx.a * vA);
      }`
  });
  const sparks = new THREE.Points(geo, sparkMat);
  sparks.frustumCulled = false;
  g.add(sparks);
  A.sparkMat = sparkMat;
  g.userData.mats.push(sparkMat);
  // a few rose words drifting down like petals
  const petals = [];
  const petalCols = [col("#ff8fb8"),
    col("#ffb3c6"), col("#e91e5f")];
  for (let i = 0; i < 18; i++) {
    const p = new THREE.Vector3(
      (rng() - 0.5) * 10.4,
      (rng() - 0.5) * 10.0,
      1.4 + rng() * 1.6);
    pushPt(petals, p,
      petalCols[i % 3], 0.115, rng);
  }
  addWords(g, "rose", petals,
    { fall: 1, spin: 1 });
  g.userData.onReveal = (gen) => {
    A.glowK = gen;
  };
}

/* ---------- step 10: camera + animation loop ---------- */
function step10AnimationLoop(t) {
  // Project 02 camera standard (reference reel):
  // gentle rocking sway while the bouquet builds
  // (frontal <-> slightly top-down, ~1.8s each
  // way, never a full spin, no lateral pan),
  // then a smooth ~2.9x push-in over the flower
  // heads to the central lily, where the tiny
  // words become readable; a brief close-up
  // hold; a pull-back to the full bouquet; and
  // a 3s finished-scene hold. Push-in starts
  // during the last build steps (14.8s) so code
  // and picture stay in sync, and completes as
  // the build does (17.8s). Total 24.9s.
  const TOTAL = 24.9;
  const PUSH0 = 14.8, PUSH1 = 17.8;
  const CLOSE1 = 19.4;   // close-up hold ends
  const PULL1 = 21.9;    // pull-back ends
  const camT = mode === "preview"
    ? t % TOTAL : reelT;
  const sstep = (a, b, x) => {
    const k = Math.min(1, Math.max(0,
      (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  // 0 = full bouquet, 1 = extreme close-up
  const zoom = sstep(PUSH0, PUSH1, camT)
    * (1 - sstep(CLOSE1, PULL1, camT));
  // rocking sway: elevation breathes between
  // frontal and slightly top-down (period
  // TOTAL/7 so the preview loop is seamless),
  // azimuth drifts a few degrees either way
  const swayK = 0.5 - 0.5 * Math.cos(
    camT / TOTAL * Math.PI * 14);
  const az = Math.sin(camT / TOTAL
    * Math.PI * 6) * 0.14 * MOTION;
  const el = (0.015 + 0.185 * swayK) * MOTION;
  const wideT = new THREE.Vector3(0, 0.05, 0);
  const wideP = new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    Math.cos(az) * Math.cos(el))
    .multiplyScalar(19.6).add(wideT);
  // close-up: tilt down over the heads onto
  // the central lily (0, 2.2 on the dome)
  const closeT = new THREE.Vector3(0, 2.40, 2.1);
  const cAz = -0.07 + Math.sin(t * 0.55)
    * 0.035 * MOTION;
  const cEl = 0.36 + Math.sin(t * 0.42 + 1.3)
    * 0.025 * MOTION;
  const closeP = new THREE.Vector3(
    Math.sin(cAz) * Math.cos(cEl),
    Math.sin(cEl),
    Math.cos(cAz) * Math.cos(cEl))
    .multiplyScalar(6.7).add(closeT);
  camera.position.lerpVectors(wideP, closeP, zoom);
  camera.lookAt(wideT.lerp(closeT, zoom));
  bouquet.rotation.y = Math.sin(camT / TOTAL
    * Math.PI * 6) * 0.03 * MOTION;
  bouquet.position.y = Math.sin(camT / TOTAL
    * Math.PI * 6 + 0.9) * 0.05;
  for (const m of A.mats)
    m.uniforms.uTime.value = t;
  if (A.sparkMat)
    A.sparkMat.uniforms.uTime.value = t;
  if (A.glowMat)
    A.glowMat.opacity = 0.5 * A.glowK
      * (0.9 + 0.1 * Math.sin(t * 1.3));
  // butterflies flutter on little loops
  for (const b of A.butterflies) {
    const ph = b.phase;
    b.holder.position.set(
      b.base.x + Math.sin(t * 0.7 + ph) * 0.34,
      b.base.y + Math.sin(t * 1.15 + ph * 2)
        * 0.26,
      b.base.z + Math.cos(t * 0.55 + ph) * 0.22);
    b.holder.rotation.z = b.rotZ
      + Math.sin(t * 0.9 + ph) * 0.14;
    b.holder.rotation.y
      = Math.sin(t * 0.6 + ph) * 0.35;
  }
}

/* ============================================================
   Driver: timeline, code panel, controls.
   (Not part of the scene source shown in the panel.)
   ============================================================ */
// Build 17.8s (original pace, per mr) with the
// camera sway throughout; push-in 14.8-17.8s to
// the central-lily close-up, hold to 19.4s,
// pull back by 21.9s, then the complete bouquet
// holds alive for exactly 3s. Total 24.9s.
// Step 10's code types 17.8-19.8s (over the
// close-up); after that it stays settled while
// the camera pulls back and holds.
const STEPS = [
  { name: "Init", dur: 1.2, fn: step1Init, key: null },
  { name: "Wrapping paper", dur: 2.4, fn: step2WrappingPaper, key: "paper" },
  { name: "Ribbon", dur: 1.8, fn: step3Ribbon, key: "ribbon" },
  { name: "Leaves", dur: 2.0, fn: step4Leaves, key: "leaves" },
  { name: "Roses", dur: 2.6, fn: step5Roses, key: "roses" },
  { name: "Lilies", dur: 2.4, fn: step6Lilies, key: "lilies" },
  { name: "Tulips & baby's breath", dur: 2.2, fn: step7TulipsBreath, key: "tulips" },
  { name: "Butterflies", dur: 1.8, fn: step8Butterflies, key: "butterflies" },
  { name: "Sparkle & final light", dur: 1.4, fn: step9SparkleLight, key: "sparkle" },
  { name: "Camera & animation loop", dur: 2.0, fn: null, key: null }
];
const BUILD_END = STEPS.slice(0, 9)
  .reduce((s, x) => s + x.dur, 0);
const REEL_TOTAL = 24.9;
const stepStart = [];
{ let acc = 0;
  for (const s of STEPS) { stepStart.push(acc); acc += s.dur; } }

const params = new URLSearchParams(location.search);
const CAPTURE = params.has("capture");
if (CAPTURE) document.body.classList.add("capture");
const reduced = matchMedia(
  "(prefers-reduced-motion: reduce)").matches;
const MOTION = reduced ? 0.35 : 1;

let mode = params.get("mode") === "reel" ? "reel" : "preview";
let playing = true;
let sceneT = 0;          // animation clock (seconds)
let reelT = 0;           // build-sequence clock
let executed = STEPS.map(() => false);
let currentStep = -1;

const stageEl = document.getElementById("stage");
const animBox = document.getElementById("animBox");
const codePanel = document.getElementById("codePanel");
const codeScroll = document.getElementById("codeScroll");
const codeStatus = document.getElementById("codeStatus");
const progressTrack = document.getElementById("progressTrack");
const progressBar = document.getElementById("progressBar");
const fpsEl = document.getElementById("fps");

function easeOut(k) { return 1 - Math.pow(1 - k, 3); }
// One shared clock: the fraction of the current
// step's code written so far. It drives the typed
// lines, the upward scroll and the words
// materializing above, all in lockstep.
function genProgress(idx, t) {
  const raw = Math.min(1, Math.max(0,
    (t - stepStart[idx]) / STEPS[idx].dur));
  return raw * raw * (3 - 2 * raw);
}

function resetScene() {
  for (const key of Object.keys(G)) {
    const g = G[key];
    if (g.parent) g.parent.remove(g);
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map
            && !Object.values(texCache)
              .some((t) => t.tex === o.material.map))
          o.material.map.dispose();
        o.material.dispose();
      }
    });
    delete G[key];
  }
  A.mats = [];
  A.words = 0;
  A.butterflies = [];
  A.glowK = 0;
  A.glowMat = null;
  A.sparkMat = null;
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
  applyReveals();
  step10AnimationLoop(sceneT * MOTION);
  renderer.render(scene, camera);
  if (mode === "reel") {
    const idx = stepAt(Math.min(reelT, REEL_TOTAL - 0.001));
    if (idx !== currentStep) {
      currentStep = idx;
      updateCodePanel(idx);
    }
    scrollCode(reelT);
    updateCodeLines(idx, genProgress(idx, reelT));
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
const HELPERS = [mulberry, col, mixc, shade,
  pushPt, frameOf, domeSpot, petal, disc,
  wordTexture, newGroup, addWords, setReveal,
  paperCone, paperCorner, leaf, rose, lily,
  tulip, wing, butterfly, glowTexture];
let blockEls = [];
function buildCodePanel() {
  const header = [
    "// Project 02 — Word Bouquet (Three.js)",
    "// A bouquet made of thousands of words:",
    "// rose, lily, tulip, bloom, leaf,",
    "// paper, ribbon, fly. Zoom in!",
    "// This is the actual code building the",
    "// animation above, step by step.",
    "const W = " + W + ", H = " + H + ";",
    "const P = " + JSON.stringify(P, null, 1)
      .replace(/\n/g, "\n  ") + ";",
    "let renderer, scene, camera, bouquet;",
    "const G = {};  // built groups",
    "const A = {};  // animated parts",
    "const VERT = `" + VERT + "`;",
    "const FRAG = `" + FRAG + "`;"
  ].join("\n");
  const blocks = [{ title: null, src: header, step: -1 }];
  STEPS.forEach((s, i) => {
    const fn = i === 9 ? step10AnimationLoop : s.fn;
    blocks.push({
      title: "// ── Step " + (i + 1) + "/10 · "
        + s.name + " ──",
      src: fn.toString(),
      step: i
    });
  });
  blocks.push({
    title: "// ── helpers (samplers + plumbing) ──",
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
    + "/10 · " + STEPS[idx].name;
}
/* Code is written live and scrolls UP under the
   caret: the typing line stays in the lower-middle
   while earlier lines rise away and the bouquet
   generates above in the same progress. Pure
   function of reelT, so frame-by-frame capture
   and live playback scroll identically. */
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
/* ---- layout: 1080x1248 scene / 1080x1920 reel (65/35) ---- */
let dprScale = CAPTURE ? 1
  : Math.min(window.devicePixelRatio || 1, 1.75);
function layout() {
  const wrap = document.getElementById("stageWrap");
  const availW = wrap.clientWidth - (CAPTURE ? 0 : 20);
  const availH = wrap.clientHeight - (CAPTURE ? 0 : 14);
  const aspect = mode === "reel" ? 1080 / 1920 : 1080 / 1248;
  let w = availW, h = w / aspect;
  if (h > availH) { h = availH; w = h * aspect; }
  stageEl.style.width = Math.floor(w) + "px";
  stageEl.style.height = Math.floor(h) + "px";
  const animH = mode === "reel" ? h * 0.65 : h;
  animBox.style.width = Math.floor(w) + "px";
  animBox.style.height = Math.floor(animH) + "px";
  if (mode === "reel") {
    codePanel.style.height = Math.floor(h - animH) + "px";
  }
  if (renderer) {
    renderer.setPixelRatio(1);
    renderer.setSize(
      Math.max(2, Math.round(w * dprScale)),
      Math.max(2, Math.round(animH * dprScale)),
      false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
  }
  if (mode === "reel") scrollCode(reelT);
}
window.addEventListener("resize", layout);

/* ---------- mode + transport ---------- */
const btnPreview = document.getElementById("btnPreview");
const btnReel = document.getElementById("btnReel");
const btnPlay = document.getElementById("btnPlay");
const btnReplay = document.getElementById("btnReplay");
function setMode(next, keepTime) {
  mode = next;
  if (mode === "reel" && !blockEls.length)
    buildCodePanel();
  stageEl.classList.toggle("reel", mode === "reel");
  btnPreview.classList.toggle("on", mode === "preview");
  btnReel.classList.toggle("on", mode === "reel");
  progressTrack.classList.toggle("show", mode === "reel");
  resetScene();
  if (mode === "preview") {
    STEPS.forEach((s, i) => executeStep(i));
    if (!keepTime) sceneT = 6;  // open on a lively frame
  } else {
    if (!keepTime) { reelT = 0; sceneT = 0; }
    currentStep = -1;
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
  if (mode === "reel") reelT += dt;
  renderFrame();
}

/* ---------- deterministic capture API ---------- */
window.__bouquet = {
  ready: false,
  setTime: function (t, m) {
    if (m && m !== mode) setMode(m, true);
    sceneT = t;
    if (mode === "reel") {
      reelT = t;
      currentStep = -1;
      // rebuild exactly the steps due by t
      resetScene();
      STEPS.forEach((s, i) => {
        if (t >= stepStart[i]) executeStep(i);
      });
    }
    layout();
    renderFrame();
    return { mode: mode, t: t,
      step: mode === "reel" ? stepAt(t) + 1 : 10,
      words: A.words };
  },
  stats: function () {
    return { words: A.words, mode: mode,
      buildEnd: BUILD_END, total: REEL_TOTAL };
  }
};

/* ---------- boot ---------- */
step1Init();
executed[0] = true;
const startT = parseFloat(params.get("t") || "NaN");
layout();
requestAnimationFrame(() => {
  setMode(mode, !isNaN(startT));
  if (!isNaN(startT)) {
    window.__bouquet.setTime(startT, mode);
  }
  layout();
  renderFrame();
  window.__bouquet.ready = true;
  requestAnimationFrame(tick);
});
