"use strict";
window.addEventListener("error", function (e) {
  var b = document.getElementById("errBox");
  if (b) { b.style.display = "block";
    b.textContent = "Error: " + e.message; }
});


/* ============================================================
   Flower 012 — Pink Lily, Sakura style.
   mr's photo rebuilt the Sakura way: a bouquet
   of pink stargazer lilies — big open blooms
   with deep pink stripes, white ruffled edges,
   speckled throats and brown-tipped stamens,
   tall green-pink buds standing above, dark
   lance leaves between — real curved petal and
   leaf geometry, soft cinematic shading, a warm
   panelled studio backdrop, pink petals drifting
   down, and the photo's white doodles kept
   light: two hearts, plus signs and a wavy
   outline drawn around the bouquet. No LED dots.
   Camera: a full 360 orbit WHILE the bouquet
   grows, ending square on the photo FRONT as the
   build completes, a pause on that front, then
   rise to a TOP view from that front side and
   hold 3 s — never ending on the back side.
   The bouquet sways gently the whole time. No
   "Suggested by" strip. Transparent Mythora
   watermark bottom-right of the visual.
   The code panel in Reel mode prints the very
   functions below (via Function.toString), so
   the code on screen is the code growing it.
   ============================================================ */
const W = 1080, H = 1248;  // visual frame (65%)
const P = {          // photo palette, natural tones
  ink: "#0d0a0b", backdrop: "#2a2320",
  floor: "#171114", floorLit: "#46343a",
  deep: "#a4133c", pink: "#e75480",
  pinkSoft: "#ec6f9d", pinkPale: "#f7b8cd",
  edge: "#fff5f7", throat: "#f3e5a8",
  speckle: "#6e0f30", anther: "#7a3b14",
  pistil: "#cfe3a0",
  budGreen: "#6f9a4a", budPale: "#cfe0a8",
  budBlush: "#dd6f9c",
  leafDeep: "#0f2f1a", leaf: "#1e5c2e",
  leafBright: "#3f8f4f",
  stem: "#2e6b34", stemSoft: "#4c8a4a",
  twine: "#b08d5f", doodle: "#ffffff"
};
const AV = { bloomY: 0.35, groundY: -4.40,
  bundleY: -2.75 };
// open blooms: x, y, z, radius, face xyz, group
// (0 = back/top ring, 1 = front hero ring)
const HEADS = [
  [-2.15, 1.20, -0.15, 0.88, -0.35, 0.25, 0.90, 0],
  [-0.95, 1.85, -0.60, 0.82, -0.15, 0.35, 0.85, 0],
  [0.95, 1.60, -0.70, 0.80, 0.15, 0.30, 0.85, 0],
  [-0.25, 0.15, -1.20, 0.90, 0.00, 0.20, -1.00, 0],
  [1.95, 1.05, -0.55, 0.72, 0.45, 0.20, 0.80, 0],
  [-1.55, -0.60, 0.85, 1.18, -0.30, -0.05, 1.00, 1],
  [-0.10, 0.80, 0.60, 1.02, 0.05, 0.15, 1.00, 1],
  [1.80, 0.00, 0.50, 0.96, 0.35, 0.05, 0.95, 1],
  [1.50, -1.60, 0.20, 0.86, 0.30, -0.15, 0.95, 1],
  [-0.55, -1.85, 0.55, 0.78, -0.15, -0.20, 1.00, 1]
];
// buds: base x, y, z, length, lean x, lean z
const BUDS = [
  [-1.40, 2.55, -0.10, 1.30, -0.10, 0.05],
  [1.00, 2.40, -0.25, 1.15, 0.14, 0.00],
  [-1.95, 0.05, 0.40, 0.95, -0.28, 0.15],
  [2.25, 1.55, -0.35, 0.85, 0.30, -0.05],
  [0.05, 2.80, -0.85, 1.05, 0.02, -0.10]
];
let renderer, scene, camera, plant;
const G = {};  // built groups, one per step
const A = { mats: [], glowSprites: [],
  bokeh: [], petals: 0, groundPetals: 0,
  reelT: 0, mode: "preview" };

/* ---- soft cinematic shading for real geometry ---- */
const VERT = `
attribute vec3 aColor;
attribute vec3 aAnchor;
attribute float aOrder;
attribute float aPhase;
uniform float uReveal;
uniform float uTime;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vBorn;
varying float vDepth;
void main() {
  float born = smoothstep(aOrder,
    aOrder + 0.14, uReveal * 1.14);
  vBorn = born;
  float open = 0.10 + 0.90 * born
    + sin(born * 3.14159) * 0.05;
  vec3 pos = aAnchor
    + (position - aAnchor) * open;
  float flutter = sin(uTime * 2.1
    + aPhase * 6.2831) * 0.022 * born;
  pos.x += flutter;
  pos.y += flutter * 0.6;
  vColor = aColor;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix)
    * normal);
  vec4 mv = viewMatrix * wp;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform vec3 uCam;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vBorn;
varying float vDepth;
void main() {
  if (vBorn < 0.01) discard;
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vWorld);
  vec3 keyDir = normalize(
    vec3(-0.45, 0.75, 0.65));
  float key = max(dot(N, keyDir), 0.0);
  float wrap = pow(key * 0.5 + 0.5, 1.6);
  vec3 fillDir = normalize(
    vec3(0.7, 0.15, 0.45));
  float fill = max(dot(N, fillDir), 0.0);
  float sky = N.y * 0.5 + 0.5;
  vec3 colr = vColor * (0.24
    + 0.70 * wrap
    + 0.13 * fill
    + 0.09 * sky);
  colr += vColor * vec3(1.0, 0.84, 0.88)
    * key * 0.20;
  vec3 Hv = normalize(keyDir + V);
  float spec = pow(max(dot(N, Hv), 0.0),
    26.0) * 0.07;
  colr += vec3(1.0, 0.94, 0.94) * spec;
  float rim = pow(1.0 - max(dot(N, V),
    0.0), 3.0);
  colr += vec3(0.34, 0.14, 0.20)
    * rim * 0.08;
  float fogK = 1.0 - exp(-vDepth * 0.016);
  colr = mix(colr, vec3(0.020, 0.014,
    0.016), fogK * 0.55);
  gl_FragColor = vec4(colr, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/* ---- falling pink petals, turning in air ---- */
const FALL_VERT = `
attribute vec3 aStart;
attribute float aSeed;
uniform float uTime;
uniform float uReveal;
varying vec2 vUv;
varying float vSeed;
varying float vFade;
void main() {
  vUv = uv;
  vSeed = aSeed;
  float speed = 0.028 + aSeed * 0.022;
  float cycle = fract(uTime * speed
    + aSeed * 7.31);
  vec3 c = aStart;
  c.y = mix(4.1, -4.3, cycle);
  c.x += sin(uTime * 0.7 + aSeed * 40.0
    + cycle * 9.0) * 0.38
    + cycle * (aSeed - 0.5) * 1.4;
  c.z += cos(uTime * 0.55 + aSeed * 31.0
    + cycle * 7.0) * 0.30;
  float ang = uTime * (0.6 + aSeed)
    + aSeed * 20.0;
  float tilt = sin(uTime * 1.3
    + aSeed * 50.0) * 0.9;
  vec2 p = position.xy;
  float ca = cos(ang), sa = sin(ang);
  vec3 local = vec3(
    p.x * ca - p.y * sa,
    (p.x * sa + p.y * ca) * cos(tilt),
    (p.x * sa + p.y * ca) * sin(tilt));
  vFade = sin(cycle * 3.14159)
    * uReveal;
  vec4 wp = modelMatrix
    * vec4(c + local, 1.0);
  gl_Position = projectionMatrix
    * viewMatrix * wp;
}`;
const FALL_FRAG = `
varying vec2 vUv;
varying float vSeed;
varying float vFade;
void main() {
  vec2 d = vUv - 0.5;
  d.x *= 1.9;
  float r = length(d) * 2.0;
  float shape = smoothstep(1.0, 0.82, r);
  if (shape < 0.02 || vFade < 0.01) discard;
  vec3 deep = vec3(0.50, 0.07, 0.22);
  vec3 pink = vec3(0.78, 0.28, 0.45);
  vec3 pale = vec3(0.95, 0.68, 0.78);
  vec3 colr = vSeed < 0.45
    ? mix(deep, pink, vSeed * 2.2)
    : mix(pink, pale, (vSeed - 0.45) * 1.8);
  colr *= 0.78 + 0.42 * vUv.y;
  gl_FragColor = vec4(colr,
    shape * vFade * 0.78);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/* ---- warm panelled studio dome, photo wall ---- */
const DOME_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix
    * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const DOME_FRAG = `
varying vec3 vDir;
void main() {
  float h = vDir.y * 0.5 + 0.5;
  vec3 low = vec3(0.016, 0.012, 0.013);
  vec3 mid = vec3(0.052, 0.040, 0.036);
  vec3 top = vec3(0.030, 0.024, 0.022);
  vec3 colr = mix(low, mid,
    smoothstep(0.18, 0.52, h));
  colr = mix(colr, top,
    smoothstep(0.52, 0.92, h));
  float back = pow(max(-vDir.z, 0.0), 2.0);
  // faint panel seams like the photo wall
  float seamX = smoothstep(0.012, 0.0,
    abs(fract(vDir.x * 2.6 + 0.5) - 0.5)
    * 0.38);
  float seamY = smoothstep(0.010, 0.0,
    abs(vDir.y - 0.34) * 0.9)
    + smoothstep(0.010, 0.0,
      abs(vDir.y + 0.28) * 0.9);
  colr *= 1.0 - back * (seamX + seamY)
    * 0.35;
  float band = exp(-pow((vDir.y - 0.05)
    * 2.0, 2.0));
  colr += vec3(0.030, 0.020, 0.016)
    * back * band;
  float warm = pow(max(dot(vDir,
    normalize(vec3(-0.45, 0.5, 0.55))),
    0.0), 5.0);
  colr += vec3(0.045, 0.026, 0.024) * warm;
  gl_FragColor = vec4(colr, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ---------- helpers: colour + geometry ---------- */
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t))
      ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function col(hex) { return new THREE.Color(hex); }
function mixc(a, b, k) {
  return a.clone().lerp(b, Math.min(1,
    Math.max(0, k)));
}
function scalec(c, k) {
  return c.clone().multiplyScalar(k);
}
// each shade returns [base, tip] for one blade
function leafShade(k) {
  return [mixc(col(P.leafDeep), col(P.leaf), k),
    mixc(col(P.leaf), col(P.leafBright),
      k * 0.85)];
}
function pinkShade(k) {
  return [mixc(col(P.deep), col(P.pink), k),
    mixc(col(P.pinkSoft), col(P.pinkPale),
      0.15 + k * 0.7)];
}
// merged geometry: thousands of real petals and
// leaves in one draw call per build step
function newGeo() {
  return { pos: [], nor: [], colr: [],
    anc: [], ord: [], pha: [], idx: [], n: 0 };
}
function pushVert(g, p, nrm, c, anchor,
    order, phase) {
  g.pos.push(p.x, p.y, p.z);
  g.nor.push(nrm.x, nrm.y, nrm.z);
  g.colr.push(c.r, c.g, c.b);
  g.anc.push(anchor.x, anchor.y, anchor.z);
  g.ord.push(order);
  g.pha.push(phase);
  return g.n++;
}
function geoMesh(g) {
  const geo = new THREE.BufferGeometry();
  const F = THREE.Float32BufferAttribute;
  geo.setAttribute("position",
    new F(g.pos, 3));
  geo.setAttribute("normal", new F(g.nor, 3));
  geo.setAttribute("aColor",
    new F(g.colr, 3));
  geo.setAttribute("aAnchor",
    new F(g.anc, 3));
  geo.setAttribute("aOrder", new F(g.ord, 1));
  geo.setAttribute("aPhase", new F(g.pha, 1));
  geo.setIndex(g.idx);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uReveal: { value: 0 },
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() }
    },
    side: THREE.DoubleSide
  });
  A.mats.push(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
function setReveal(group, k) {
  group.traverse((o) => {
    const m = o.material;
    if (!m) return;
    if (m.uniforms && m.uniforms.uReveal)
      m.uniforms.uReveal.value = k;
    else if (o.userData.baseOpacity !== undefined)
      m.opacity = o.userData.baseOpacity * k;
  });
}
// one curved blade: a leaf when fold creases
// it back along the midrib
function addBlade(g, base, dir, face, len, wid,
    bend, fold, cBase, cTip, order, phase,
    pointed) {
  const Y = dir.clone().normalize();
  let Z = face.clone()
    .addScaledVector(Y,
      -face.dot(Y));
  if (Z.lengthSq() < 0.001)
    Z = new THREE.Vector3(0, 0, 1)
      .addScaledVector(Y, -Y.z);
  Z.normalize();
  const X = new THREE.Vector3()
    .crossVectors(Y, Z).normalize();
  const rows = 5, cols = 5;
  const start = g.n;
  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1);
    const prof = pointed
      ? Math.sin(Math.PI
          * (0.06 + 0.88 * v))
      : Math.sin(Math.PI
          * (0.16 + 0.72 * v));
    for (let cix = 0; cix < cols; cix++) {
      const u = cix / (cols - 1) * 2 - 1;
      const p = base.clone()
        .addScaledVector(Y, v * len)
        .addScaledVector(X,
          u * wid * Math.max(prof, 0.03))
        .addScaledVector(Z,
          fold * u * u * wid
          + bend * v * v * len
          + (1 - Math.abs(u)) * len * 0.02);
      const nrm = Z.clone()
        .addScaledVector(Y, -bend * v * 1.4)
        .addScaledVector(X, -fold * u * 0.9)
        .normalize();
      let c = mixc(cBase, cTip, v);
      const vein = Math.max(0,
        1 - Math.abs(u) * 4);
      c = scalec(c, 0.92 + vein * 0.16
        - Math.abs(u) * 0.05);
      pushVert(g, p, nrm, c, base,
        order, phase);
    }
  }
  for (let r = 0; r < rows - 1; r++)
    for (let cix = 0; cix < cols - 1; cix++) {
      const a = start + r * cols + cix;
      const b = a + 1, c2 = a + cols;
      g.idx.push(a, c2, b, b, c2, c2 + 1);
    }
  A.petals++;
}
// a small rounded body: bud base, anther, knob
function addBall(g, center, r, cBase, cTip,
    order, phase, squash) {
  const src = new THREE.IcosahedronGeometry(
    1, 1).toNonIndexed();
  const pa = src.attributes.position;
  const start = g.n;
  const v = new THREE.Vector3();
  for (let i = 0; i < pa.count; i++) {
    v.fromBufferAttribute(pa, i);
    const nrm = v.clone().normalize();
    const p = center.clone().add(
      new THREE.Vector3(v.x * r,
        v.y * r * (squash || 1), v.z * r));
    const c = mixc(cBase, cTip,
      nrm.y * 0.5 + 0.5);
    pushVert(g, p, nrm, c, center,
      order, phase);
  }
  for (let i = 0; i < pa.count; i++)
    g.idx.push(start + i);
  src.dispose();
}
// a tapered stem following a gentle curve;
// it thickens from its base as it grows
function addTube(g, points, r0, r1, cBase,
    cTip, order, phase) {
  const curve = new THREE.CatmullRomCurve3(
    points);
  const segs = Math.max(12,
    Math.min(90, points.length * 3));
  const sides = 7;
  const start = g.n;
  const up = new THREE.Vector3(0, 0, 1);
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    let side = new THREE.Vector3()
      .crossVectors(tan, up);
    if (side.lengthSq() < 0.001)
      side = new THREE.Vector3(1, 0, 0);
    side.normalize();
    const side2 = new THREE.Vector3()
      .crossVectors(side, tan).normalize();
    const r = r0 + (r1 - r0) * t;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      const nrm = side.clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(side2, Math.sin(a));
      const c = scalec(mixc(cBase, cTip, t),
        0.82 + 0.30 * Math.max(0, nrm.z));
      pushVert(g,
        p.clone().addScaledVector(nrm, r),
        nrm, c, p, order + t * 0.45, phase);
    }
  }
  for (let s = 0; s < segs; s++)
    for (let i = 0; i < sides; i++) {
      const a = start + s * sides + i;
      const b = start + s * sides
        + (i + 1) % sides;
      g.idx.push(a, a + sides, b,
        b, a + sides, b + sides);
    }
}
function glowTexture(rgb) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const cx = cv.getContext("2d");
  const gr = cx.createRadialGradient(
    64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, "rgba(" + rgb + ",1)");
  gr.addColorStop(0.35,
    "rgba(" + rgb + ",0.42)");
  gr.addColorStop(1, "rgba(" + rgb + ",0)");
  cx.fillStyle = gr;
  cx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
function basis(face) {
  const F = face.clone().normalize();
  const ref = Math.abs(F.y) > 0.9
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 1, 0);
  const T = new THREE.Vector3()
    .crossVectors(ref, F).normalize();
  const B = new THREE.Vector3()
    .crossVectors(F, T).normalize();
  return [T, B, F];
}
// one stargazer tepal: recurved pointed petal,
// deep pink stripe down the middle, white
// ruffled edges, speckles near the throat;
// mode "bud" paints it green with a pink blush
function addLilyPetal(g, base, dir, face, len,
    wid, curl, order, phase, seed, mode) {
  const Y = dir.clone().normalize();
  let Z = face.clone()
    .addScaledVector(Y, -face.dot(Y));
  if (Z.lengthSq() < 0.001)
    Z = new THREE.Vector3(0, 0, 1)
      .addScaledVector(Y, -Y.z);
  Z.normalize();
  const X = new THREE.Vector3()
    .crossVectors(Y, Z).normalize();
  const rows = 11, cols = 9;
  const start = g.n;
  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1);
    const prof = Math.pow(Math.sin(Math.PI
      * (0.07 + 0.87 * v)), 0.75);
    for (let cix = 0; cix < cols; cix++) {
      const u = cix / (cols - 1) * 2 - 1;
      const au = Math.abs(u);
      const ruffle = Math.sin(v * 11
        + phase * 6.28) * au * au * au
        * len * 0.045;
      const p = base.clone()
        .addScaledVector(Y, v * len)
        .addScaledVector(X,
          u * wid * Math.max(prof, 0.02))
        .addScaledVector(Z,
          -curl * Math.pow(v, 2.1) * len
          + au * au * wid * 0.55
          + (1 - au) * len * 0.025
          + ruffle);
      const nrm = Z.clone()
        .addScaledVector(Y, curl * v * 1.6)
        .addScaledVector(X, -u * 0.8)
        .normalize();
      const stripe = Math.exp(
        -Math.pow(u / 0.55, 2));
      let c;
      if (mode === "bud") {
        c = mixc(col(P.budGreen),
          col(P.budPale), v * 0.85);
        c = mixc(c, col(P.budBlush),
          stripe * (0.35 + 0.60 * v));
        c = mixc(c, col(P.pinkSoft),
          Math.max(0, v - 0.78) * 2.2
          * stripe);
      } else {
        c = mixc(col(P.pinkPale),
          col(P.pinkSoft),
          Math.min(1, stripe * 1.25 + 0.30));
        c = mixc(c, col(P.deep),
          stripe * stripe * 0.78
          * (0.35 + 0.65 * v));
        c = mixc(c, col(P.pink),
          (1 - stripe) * 0.30 * v);
        if (au > 0.78)  // white ruffled edge
          c = mixc(c, col(P.edge),
            (au - 0.78) * 3.2 * 0.55);
        if (v < 0.24)  // pale yellow throat
          c = mixc(c, col(P.throat),
            (0.24 - v) / 0.24 * 0.65
            * (1 - au * 0.45));
        if (v > 0.80)  // tip fades to white
          c = mixc(c, col(P.edge),
            (v - 0.80) * 1.6 * 0.35);
        // dark speckles near the throat
        const hash = Math.abs(Math.sin(
          (r * 12.9898 + cix * 78.233
          + seed * 37.7) * 43758.5453)) % 1;
        if (v > 0.12 && v < 0.62
            && au < 0.68 && hash > 0.60)
          c = mixc(c, col(P.speckle), 0.82);
      }
      pushVert(g, p, nrm, c, base,
        order, phase);
    }
  }
  for (let r = 0; r < rows - 1; r++)
    for (let cix = 0; cix < cols - 1; cix++) {
      const a = start + r * cols + cix;
      const b = a + 1, c2 = a + cols;
      g.idx.push(a, c2, b, b, c2, c2 + 1);
    }
  A.petals++;
}
// one open stargazer lily: six recurved tepals
// in two rings, six brown-tipped stamens and a
// pale pistil reaching out of the throat
function addLily(g, x, y, z, r, face, order,
    seed) {
  const rnd = mulberry(seed);
  const center = new THREE.Vector3(x, y, z);
  const bt = basis(face);
  const T = bt[0], B = bt[1], F = bt[2];
  // green ovary behind the bloom
  addBall(g, center.clone()
      .addScaledVector(F, -r * 0.20),
    r * 0.09, col(P.leaf), col(P.stemSoft),
    order, rnd(), 1.4);
  const spin = rnd() * Math.PI * 2;
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 3; i++) {
      const a = spin + ring * Math.PI / 3
        + i / 3 * Math.PI * 2;
      const radial = T.clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(B, Math.sin(a));
      const tilt = ring === 0 ? -0.30 : -0.08;
      const dir = radial.clone()
        .multiplyScalar(Math.cos(tilt))
        .addScaledVector(F,
          Math.sin(tilt)).normalize();
      addLilyPetal(g,
        center.clone()
          .addScaledVector(F, -r * 0.06),
        dir, F,
        r * (ring === 0 ? 1.28 : 1.14)
          * (0.94 + rnd() * 0.12),
        r * (ring === 0 ? 0.36 : 0.32),
        ring === 0 ? 0.34 : 0.26,
        order + ring * 0.10 + rnd() * 0.05,
        rnd(), seed + ring * 10 + i, "bloom");
    }
  }
  // pale throat heart
  addBall(g, center.clone()
      .addScaledVector(F, r * 0.07),
    r * 0.18, scalec(col(P.throat), 1.15),
    col(P.pinkPale),
    order + 0.25, rnd(), 0.8);
  // six stamens curving out, brown anthers
  for (let i = 0; i < 6; i++) {
    const a = spin + i / 6 * Math.PI * 2
      + 0.26;
    const radial = T.clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(B, Math.sin(a));
    const tip = center.clone()
      .addScaledVector(F, r * 0.78)
      .addScaledVector(radial, r * 0.34);
    const mid = center.clone()
      .addScaledVector(F, r * 0.45)
      .addScaledVector(radial, r * 0.10);
    addTube(g, [center.clone(), mid, tip],
      0.013, 0.009, col(P.pistil),
      col(P.throat), order + 0.35, rnd());
    addBall(g, tip, r * 0.042,
      col(P.anther),
      scalec(col(P.anther), 1.45),
      order + 0.55, rnd(), 2.0);
  }
  // the pistil, longest, pale green knob
  const pTip = center.clone()
    .addScaledVector(F, r * 0.98)
    .addScaledVector(B, r * 0.10);
  addTube(g, [center.clone(),
    center.clone().addScaledVector(F, r * 0.55),
    pTip], 0.016, 0.011, col(P.pistil),
    col(P.pistil), order + 0.40, rnd());
  addBall(g, pTip, r * 0.04,
    scalec(col(P.pistil), 1.2), col(P.throat),
    order + 0.60, rnd(), 1.2);
}
// one closed lily bud: six tepals held upright
// in a teardrop, green at the base blushing
// pink along the stripe to the pointed tip
function addLilyBud(g, x, y, z, len, leanX,
    leanZ, order, seed) {
  const rnd = mulberry(seed);
  const base = new THREE.Vector3(x, y, z);
  const axis = new THREE.Vector3(
    leanX, 1, leanZ).normalize();
  const bt = basis(axis);
  addBall(g, base.clone()
      .addScaledVector(axis, len * 0.04),
    len * 0.085, col(P.leafDeep), col(P.leaf),
    order, rnd(), 1.5);
  const spin = rnd() * Math.PI * 2;
  for (let i = 0; i < 6; i++) {
    const a = spin + i / 6 * Math.PI * 2;
    const radial = bt[0].clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(bt[1], Math.sin(a));
    const spread = 0.17
      + (i % 2) * 0.05;
    const dir = axis.clone()
      .multiplyScalar(Math.cos(spread))
      .addScaledVector(radial,
        Math.sin(spread)).normalize();
    addLilyPetal(g, base, dir, radial,
      len * (0.96 + rnd() * 0.08),
      len * 0.155, 0.10,
      order + rnd() * 0.15, rnd(),
      seed + i, "bud");
  }
}
// a white doodle stroke drawn in the air in
// front of the bouquet, like the photo overlay
function addDoodle(g, points, order, phase) {
  addTube(g, points, 0.017, 0.017,
    scalec(col(P.doodle), 1.55),
    scalec(col(P.doodle), 1.55),
    order, phase);
}
function heartPoints(cx, cy, cz, s) {
  const pts = [];
  for (let i = 0; i <= 36; i++) {
    const t = i / 36 * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = 13 * Math.cos(t)
      - 5 * Math.cos(2 * t)
      - 2 * Math.cos(3 * t)
      - Math.cos(4 * t);
    pts.push(new THREE.Vector3(
      cx + hx * s, cy + hy * s, cz));
  }
  return pts;
}

/* ---------- the 9 build steps ---------- */
function step1Init() {
  renderer = new THREE.WebGLRenderer({
    antialias: !CAPTURE, alpha: false });
  renderer.setClearColor(0x0d0a0b, 1);
  renderer.toneMapping =
    THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  document.getElementById("animBox")
    .appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(
    40, W / H, 0.1, 100);
  camera.position.set(0, 0.4, 12.8);
  plant = new THREE.Group();
  scene.add(plant);
  // warm panelled dome, the photo wall in dusk
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(30, 32, 20),
    new THREE.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: THREE.BackSide, depthWrite: false
    }));
  dome.renderOrder = -10;
  scene.add(dome);
  // sway pivots at the tied bundle, so the
  // bouquet waves gently in a soft breeze
  A.sway = new THREE.Group();
  A.sway.position.y = AV.bundleY;
  plant.add(A.sway);
  G.ground = new THREE.Group();
  const g = newGeo();
  const rnd = mulberry(11);
  // dark studio floor, lit in a soft pool
  const rings = 9, segs = 56;
  const start = g.n;
  for (let r = 0; r <= rings; r++) {
    const rad = r / rings * 17.0;
    for (let s = 0; s < segs; s++) {
      const a = s / segs * Math.PI * 2;
      const p = new THREE.Vector3(
        Math.cos(a) * rad, AV.groundY,
        Math.sin(a) * rad);
      const pool = Math.exp(-rad * 0.42);
      const c = mixc(col(P.floor),
        col(P.floorLit), pool * 0.85);
      pushVert(g, p,
        new THREE.Vector3(0, 1, 0),
        scalec(c, 0.30 + pool * 0.45),
        new THREE.Vector3(0, AV.groundY, 0),
        Math.min(1, rad / 6), rnd());
    }
  }
  for (let r = 0; r < rings; r++)
    for (let s = 0; s < segs; s++) {
      const a = start + r * segs + s;
      const b = start + r * segs
        + (s + 1) % segs;
      g.idx.push(a, b, a + segs,
        b, b + segs, a + segs);
    }
  // fallen pink petals pooling on the floor
  const V = (x, y, z) =>
    new THREE.Vector3(x, y, z);
  for (let i = 0; i < 64; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 0.8
      + Math.pow(rnd(), 0.6) * 3.8;
    const base = V(Math.sin(az) * rad,
      AV.groundY + 0.015 + rnd() * 0.02,
      Math.cos(az) * rad);
    const dir = V(
      Math.sin(az + rnd() * 2 - 1), 0.03,
      Math.cos(az + rnd() * 2 - 1));
    const sh = pinkShade(rnd());
    addBlade(g, base, dir, V(0, 1, 0),
      0.24 + rnd() * 0.18, 0.085,
      0.05, 0.25,
      scalec(sh[0], 0.55),
      scalec(sh[1], 0.6),
      Math.min(1, rad / 4), rnd(), true);
  }
  G.ground.add(geoMesh(g));
  // out-of-focus orbs in the dark studio
  const orbTex = glowTexture("245,168,196");
  for (let i = 0; i < 30; i++) {
    const mat = new THREE.SpriteMaterial({
      map: orbTex, transparent: true,
      opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending });
    const spr = new THREE.Sprite(mat);
    const az = rnd() * Math.PI * 2;
    const rad = 6.5 + rnd() * 3.5;
    spr.position.set(Math.sin(az) * rad,
      -3.8 + rnd() * 8.4,
      Math.cos(az) * rad);
    const s = 0.5 + rnd() * 1.3;
    spr.scale.set(s, s, 1);
    spr.renderOrder = -3;
    spr.userData.baseOpacity =
      0.016 + rnd() * 0.030;
    spr.userData.drift = rnd() * Math.PI * 2;
    spr.userData.homeY = spr.position.y;
    G.ground.add(spr);
    A.bokeh.push(spr);
    A.glowSprites.push(spr);
  }
  plant.add(G.ground);
  A.groundPetals = A.petals;
}
function step2Stems() {
  // green stems rising from one tied bundle to
  // every bloom and bud, twine rings at the tie
  G.stem = new THREE.Group();
  const rnd = mulberry(23);
  const g = newGeo();
  const V = (x, y, z) =>
    new THREE.Vector3(x, y, z);
  const targets = HEADS.map((h) =>
    [h[0], h[1] - h[3] * 0.22, h[2]])
    .concat(BUDS.map((b) => [b[0], b[1], b[2]]));
  targets.forEach((h, i) => {
    const order = i / targets.length * 0.5;
    addTube(g, [
      V(h[0] * 0.06, AV.bundleY - 0.35,
        h[2] * 0.06),
      V(h[0] * 0.30,
        (AV.bundleY + h[1]) / 2 - 0.25,
        h[2] * 0.32),
      V(h[0] * 0.72,
        AV.bundleY + (h[1] - AV.bundleY)
          * 0.78, h[2] * 0.74),
      V(h[0], h[1], h[2])],
      0.034, 0.020, col(P.stem),
      col(P.stemSoft), order, rnd());
  });
  // twine rings binding the bundle
  for (let ring = 0; ring < 3; ring++) {
    const pts = [];
    const y = AV.bundleY - 0.08 - ring * 0.13;
    for (let s = 0; s <= 28; s++) {
      const a = s / 28 * Math.PI * 2;
      pts.push(V(Math.cos(a) * 0.17, y,
        Math.sin(a) * 0.17));
    }
    addTube(g, pts, 0.030, 0.030,
      col(P.twine), scalec(col(P.twine), 1.25),
      0.62 + ring * 0.10, rnd());
  }
  G.stem.add(geoMesh(g));
  G.stem.position.y = -AV.bundleY;
  A.sway.add(G.stem);
}
function step3Leaves() {
  // dark lance leaves: a full body over an
  // ellipsoid so the orbit never sees hollow,
  // plus long arching blades like the photo
  G.leaves = new THREE.Group();
  const rnd = mulberry(37);
  const g = newGeo();
  for (let i = 0; i < 82; i++) {
    const th = rnd() * Math.PI * 2;
    const ph = Math.acos(rnd() * 2 - 1);
    const d = new THREE.Vector3(
      Math.sin(ph) * Math.cos(th),
      Math.cos(ph),
      Math.sin(ph) * Math.sin(th));
    const base = new THREE.Vector3(
      d.x * 2.15, 0.45 + d.y * 1.85,
      -0.10 + d.z * 1.05);
    if (base.y < -1.9) continue;
    const dir = d.clone();
    dir.y -= 0.38;  // leaves arch and droop
    dir.normalize();
    const sh = leafShade(rnd() * 0.8);
    addBlade(g, base, dir, d,
      0.68 + rnd() * 0.42,
      0.115 + rnd() * 0.04,
      -0.34, -0.60,
      scalec(sh[0], 0.85), sh[1],
      rnd() * 0.55, rnd(), true);
  }
  // hero blades sweeping out between blooms
  const heroes = [
    [-1.15, -0.95, 0.75, -1.0, -0.30],
    [1.05, -1.05, 0.70, 1.0, -0.22],
    [-1.85, 0.55, 0.30, -1.0, 0.18],
    [1.95, 0.85, 0.25, 1.0, 0.30],
    [-0.45, 1.55, 0.35, -0.75, 0.55],
    [0.55, 1.35, 0.30, 0.80, 0.48],
    [-0.85, -1.85, 0.55, -0.85, -0.45],
    [0.85, -1.95, 0.50, 0.90, -0.40]
  ];
  heroes.forEach((h, i) => {
    const sh = leafShade(0.35 + rnd() * 0.5);
    addBlade(g,
      new THREE.Vector3(h[0], h[1], h[2]),
      new THREE.Vector3(h[3], h[4], 0.35),
      new THREE.Vector3(0, 0.3, 1),
      1.12 + rnd() * 0.28, 0.145,
      -0.38, -0.62, sh[0], sh[1],
      0.45 + i * 0.05, rnd(), true);
  });
  G.leaves.add(geoMesh(g));
  G.leaves.position.y = -AV.bundleY;
  A.sway.add(G.leaves);
}
function step4BackBlooms() {
  // the back and top ring first: blooms behind,
  // then the tall green-pink buds standing
  // above the bouquet like the photo
  G.outer = new THREE.Group();
  const g = newGeo();
  let k = 0;
  HEADS.forEach((h, i) => {
    if (h[7] !== 0) return;
    addLily(g, h[0], h[1], h[2], h[3],
      new THREE.Vector3(h[4], h[5], h[6]),
      k * 0.11, 601 + i * 13);
    k++;
  });
  BUDS.forEach((b, i) => {
    addLilyBud(g, b[0], b[1], b[2], b[3],
      b[4], b[5], 0.52 + i * 0.08,
      701 + i * 17);
  });
  G.outer.add(geoMesh(g));
  G.outer.position.y = -AV.bundleY;
  A.sway.add(G.outer);
}
function step5FrontBlooms() {
  // the front hero ring: the big bloom low at
  // the left, one centre, one right, two low —
  // the photo's face, speckles and stamens out
  G.inner = new THREE.Group();
  const g = newGeo();
  let k = 0;
  HEADS.forEach((h, i) => {
    if (h[7] !== 1) return;
    addLily(g, h[0], h[1], h[2], h[3],
      new THREE.Vector3(h[4], h[5], h[6]),
      k * 0.16, 801 + i * 13);
    k++;
  });
  G.inner.add(geoMesh(g));
  G.inner.position.y = -AV.bundleY;
  A.sway.add(G.inner);
}
function step6Doodles() {
  // the photo's white doodles, kept light: two
  // hearts up top, plus signs, and a wavy
  // outline drawn around the bouquet
  G.droplets = new THREE.Group();
  const g = newGeo();
  const rnd = mulberry(53);
  const V = (x, y, z) =>
    new THREE.Vector3(x, y, z);
  // wavy outline hugging the bouquet silhouette
  const outline = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    const a = Math.PI * 0.92
      - t * Math.PI * 1.62;
    const wob = 1 + Math.sin(t * 46) * 0.045;
    outline.push(V(
      Math.cos(a) * 3.02 * wob,
      0.55 + Math.sin(a) * 3.18 * wob,
      1.55));
  }
  addDoodle(g, outline, 0.00, rnd());
  // small arc curling round the tall left bud
  const arc = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * 0.75
      - i / 24 * Math.PI * 1.25;
    arc.push(V(-1.42 + Math.cos(a) * 0.62,
      3.18 + Math.sin(a) * 0.85, 1.55));
  }
  addDoodle(g, arc, 0.30, rnd());
  // two hearts, upper right like the photo
  addDoodle(g, heartPoints(0.62, 3.52, 1.55,
    0.021), 0.48, rnd());
  addDoodle(g, heartPoints(1.18, 2.95, 1.55,
    0.017), 0.60, rnd());
  // plus signs scattered light
  const pluses = [[-0.55, 2.30], [2.82, 1.30],
    [2.85, -1.45], [-2.85, -0.55]];
  pluses.forEach((p, i) => {
    const s = 0.17;
    addDoodle(g, [V(p[0] - s, p[1], 1.55),
      V(p[0] + s, p[1], 1.55)],
      0.70 + i * 0.05, rnd());
    addDoodle(g, [V(p[0], p[1] - s, 1.55),
      V(p[0], p[1] + s, 1.55)],
      0.72 + i * 0.05, rnd());
  });
  G.droplets.add(geoMesh(g));
  G.droplets.position.y = -AV.bundleY;
  A.sway.add(G.droplets);
}
function step7Petals() {
  // pink petals begin to drift down through
  // the light, dust motes hang in the air, and
  // a soft pink halo settles behind the blooms
  G.beam = new THREE.Group();
  const rnd = mulberry(89);
  const n = 72;
  const pos = [], start = [], seed = [],
    uv = [], idx = [];
  for (let i = 0; i < n; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = Math.pow(rnd(), 0.6) * 3.6;
    const sx = Math.sin(az) * rad;
    const sz = Math.cos(az) * rad * 0.8;
    const s = 0.055 + rnd() * 0.075;
    const sd = rnd();
    const base = i * 4;
    const corners = [[-s, -s * 1.5],
      [s, -s * 1.5], [s, s * 1.5],
      [-s, s * 1.5]];
    const uvs = [[0, 0], [1, 0], [1, 1],
      [0, 1]];
    for (let cix = 0; cix < 4; cix++) {
      pos.push(corners[cix][0],
        corners[cix][1], 0);
      start.push(sx, 0, sz);
      seed.push(sd);
      uv.push(uvs[cix][0], uvs[cix][1]);
    }
    idx.push(base, base + 1, base + 2,
      base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  const F = THREE.Float32BufferAttribute;
  geo.setAttribute("position", new F(pos, 3));
  geo.setAttribute("aStart", new F(start, 3));
  geo.setAttribute("aSeed", new F(seed, 1));
  geo.setAttribute("uv", new F(uv, 2));
  geo.setIndex(idx);
  const fallMat = new THREE.ShaderMaterial({
    vertexShader: FALL_VERT,
    fragmentShader: FALL_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 }
    },
    transparent: true, depthWrite: false,
    side: THREE.DoubleSide
  });
  A.mats.push(fallMat);
  const falling = new THREE.Mesh(geo, fallMat);
  falling.frustumCulled = false;
  falling.renderOrder = 6;
  G.beam.add(falling);
  // dust motes in the key light
  const dn = 130;
  const dpos = new Float32Array(dn * 3);
  for (let i = 0; i < dn; i++) {
    const az = rnd() * Math.PI * 2;
    const rad = 0.6 + Math.pow(rnd(), 0.7)
      * 3.8;
    dpos[i * 3] = Math.sin(az) * rad;
    dpos[i * 3 + 1] = -4.0 + rnd() * 8.0;
    dpos[i * 3 + 2] = Math.cos(az) * rad;
  }
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute("position",
    new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo,
    new THREE.PointsMaterial({
      color: 0xf8d7e2, size: 0.035,
      transparent: true, opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
  dust.userData.baseOpacity = 0.20;
  dust.renderOrder = 5;
  G.beam.add(dust);
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture("232,120,165"),
    transparent: true, opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, AV.bloomY + 0.3, -1.9);
  halo.scale.set(9.0, 9.0, 1);
  halo.renderOrder = -2;
  halo.userData.baseOpacity = 0.050;
  G.beam.add(halo);
  A.glowSprites.push(halo);
  plant.add(G.beam);
}
function step8Camera(t) {
  // Camera: while the bouquet grows, the
  // camera makes one full 360 orbit and ENDS
  // facing the FRONT of the photo (azimuth 0,
  // the +Z side: big bloom low-left, centre
  // bloom, right bloom, tall buds above, white
  // doodle hearts upper-right) exactly as the
  // build completes — never on the back side.
  // It pauses on that front, then rises to a
  // TOP view from that same front side, 3 s.
  const ease = (k) => k <= 0 ? 0 : k >= 1 ? 1
    : k * k * (3 - 2 * k);
  const lerp = (a, b, k) => a + (b - a) * k;
  const FRONT = Math.PI * 2;
  let az, el, dist, ty;
  if (A.mode === "preview") {
    // showcase mirrors the reel ending: orbit
    // front to front, pause, rise to the top
    // view from the front, then hold it
    const ct = t % 15;
    if (ct < 10) {
      const k = ct / 10;
      const spin = k + 0.05
        * Math.sin(k * Math.PI * 2) / Math.PI;
      az = spin * FRONT;
      el = lerp(0.14, 0.08, ease(k));
      dist = lerp(13.0, 12.6, ease(k));
      ty = 0.35;
    } else if (ct < 10.8) {
      az = FRONT; el = 0.08;
      dist = 12.6; ty = 0.35;
    } else {
      const rise = ease((ct - 10.8) / 1.6);
      az = FRONT;
      el = lerp(0.08, 1.02, rise);
      dist = lerp(12.6, 13.8, rise);
      ty = lerp(0.35, 0.55, rise);
    }
  } else {
    const rt = A.reelT;
    if (rt < 17.8) {
      const k = rt / 17.8;
      const spin = k + 0.05
        * Math.sin(k * Math.PI * 2) / Math.PI;
      az = spin * FRONT;
      el = lerp(0.14, 0.08, ease(k));
      dist = lerp(13.0, 12.6, ease(k));
      ty = 0.35;
    } else if (rt < 18.6) {
      // pause square on the photo front
      az = FRONT; el = 0.08;
      dist = 12.6; ty = 0.35;
    } else {
      // rise to the top, front orientation
      // kept, then hold exactly 3 s
      const rise = ease((rt - 18.6) / 1.6);
      az = FRONT;
      el = lerp(0.08, 1.02, rise);
      dist = lerp(12.6, 13.8, rise);
      ty = lerp(0.35, 0.55, rise);
    }
  }
  camera.position.set(
    Math.sin(az) * Math.cos(el) * dist,
    ty + Math.sin(el) * dist,
    Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(0, ty, 0);
}
function step9AnimationLoop(t) {
  // The living loop: camera, and a clear wave
  // through the whole bouquet — stems sway,
  // leaves and bloom rings lag behind them,
  // doodles drift last; petals fall through.
  step8Camera(t);
  if (A.sway) {
    A.sway.rotation.z =
      Math.sin(t * 0.95) * 0.048;
    A.sway.rotation.x =
      Math.sin(t * 0.70 + 1.1) * 0.028;
  }
  const nod = Math.sin(t * 0.95 - 0.65) * 0.10;
  if (G.leaves) {
    G.leaves.position.x = nod * 0.7;
    G.leaves.rotation.z =
      Math.sin(t * 0.95 - 0.45) * 0.030;
  }
  if (G.inner) {
    G.inner.position.x = nod;
    G.inner.rotation.z =
      Math.sin(t * 0.95 - 0.80) * 0.034;
  }
  if (G.outer) {
    G.outer.position.x = nod * 0.9;
    G.outer.rotation.z =
      Math.sin(t * 0.95 - 0.70) * 0.030;
  }
  if (G.droplets)
    G.droplets.position.x = nod * 1.4;
  for (const b of A.bokeh)
    b.position.y = b.userData.homeY
      + Math.sin(t * 0.24 + b.userData.drift)
      * 0.22;
  for (const m of A.mats) {
    if (m.uniforms.uTime)
      m.uniforms.uTime.value = t;
    if (m.uniforms.uCam)
      m.uniforms.uCam.value
        .copy(camera.position);
  }
}

/* ============================================================
   Driver: timeline, code panel, controls.
   (Not part of the scene source shown in the panel.)
   ============================================================ */
// Build 17.8 s with a full 360 orbit ending on the
// photo front (steps 1-7), pause on the front and
// rise to the front top view 17.8-20.2 (step 8 code
// types), then that view holds exactly 3 s (step 9
// code types over the hold). Total 23.2 s.
const STEPS = [
  { name: "Studio + floor", dur: 1.8, fn: step1Init, key: "ground" },
  { name: "Stems + bundle", dur: 2.2, fn: step2Stems, key: "stem" },
  { name: "Lance leaves", dur: 2.8, fn: step3Leaves, key: "leaves" },
  { name: "Back blooms + buds", dur: 3.0, fn: step4BackBlooms, key: "outer" },
  { name: "Front hero lilies", dur: 3.2, fn: step5FrontBlooms, key: "inner" },
  { name: "White doodles", dur: 2.4, fn: step6Doodles, key: "droplets" },
  { name: "Falling petals", dur: 2.4, fn: step7Petals, key: "beam" },
  { name: "Pause + top rise", dur: 2.4, fn: null, key: null },
  { name: "Loop · hold", dur: 3.0, fn: null, key: null }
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
    if (o.userData.baseOpacity !== undefined)
      keepGlow.add(o);
  });
  A.mats = A.mats.filter((m) => keepMats.has(m));
  A.glowSprites = A.glowSprites
    .filter((g) => keepGlow.has(g));
  A.petals = A.groundPetals;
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
        "▶ helpers · lilies + plumbing";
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
  leafShade, pinkShade, newGeo, pushVert,
  geoMesh, setReveal, addBlade, addBall,
  addTube, glowTexture, basis, addLilyPetal,
  addLily, addLilyBud, addDoodle,
  heartPoints];
let blockEls = [];
function buildCodePanel() {
  const header = [
    "// Flower 012 — Pink Lily,",
    "// Sakura style: real stargazer",
    "// tepals, speckled throats, buds,",
    "// white doodles. No LED dots.",
    "// Camera: full 360 orbit while it",
    "// grows, ending on the photo FRONT,",
    "// pause there, rise to a front TOP",
    "// view and hold 3 s. Gentle sway.",
    "// This is the actual code growing",
    "// the bouquet above, step by step.",
    "const W = " + W + ", H = " + H + ";",
    "const P = " + JSON.stringify(P, null, 1)
      .replace(/\n/g, "\n  ") + ";",
    "const AV = "
      + JSON.stringify(AV, null, 1)
        .replace(/\n/g, "\n  ") + ";",
    "const HEADS = "
      + JSON.stringify(HEADS, null, 1)
        .replace(/\n/g, "\n  ") + ";",
    "const BUDS = "
      + JSON.stringify(BUDS, null, 1)
        .replace(/\n/g, "\n  ") + ";",
    "let renderer, scene, camera, plant;",
    "const CAPTURE = " + CAPTURE + ";",
    "const G = {};  // built groups",
    "const A = {};  // animated parts",
    "const VERT = `" + VERT + "`;",
    "const FRAG = `" + FRAG + "`;",
    "const FALL_VERT = `" + FALL_VERT + "`;",
    "const FALL_FRAG = `" + FALL_FRAG + "`;",
    "const DOME_VERT = `" + DOME_VERT + "`;",
    "const DOME_FRAG = `" + DOME_FRAG + "`;"
  ].join("\n");
  const blocks = [{ title: null, src: header, step: -1 }];
  const stepFns = [step1Init, step2Stems,
    step3Leaves, step4BackBlooms,
    step5FrontBlooms, step6Doodles,
    step7Petals, step8Camera,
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
    title: "// ── helpers (lilies + plumbing) ──",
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
    camera.aspect = w / animH;
    camera.updateProjectionMatrix();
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
      dots: A.petals, petals: A.petals,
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
      step: stepAt(t) + 1,
      dots: A.petals, petals: A.petals,
      cam: camera.position.toArray() };
  },
  seekPreview: function (t) {
    if (mode !== "preview") setMode("preview", true);
    sceneT = t;
    layout();
    renderFrame();
    return { mode: mode, t: t,
      dots: A.petals, petals: A.petals,
      cam: camera.position.toArray() };
  },
  stats: function () {
    return { dots: A.petals, petals: A.petals,
      mode: mode, buildEnd: BUILD_END,
      total: REEL_TOTAL };
  }
};
window.__bouquet = window.__sakura;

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
