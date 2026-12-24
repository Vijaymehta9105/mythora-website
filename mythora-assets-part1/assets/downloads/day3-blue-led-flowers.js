"use strict";
window.addEventListener("error", function (e) {
  var b = document.getElementById("errBox");
  if (b) { b.style.display = "block";
    b.textContent = "Error: " + e.message; }
});

/* ============================================================
   Blue LED Flowers — Project 02, Follower Request 001.
   Suggested by @xo.s.xom. Five glowing cyan/blue flowers
   in true 3D: cupped, layered petals with LED dots
   mapped over their curved surfaces, on pure black.
   The code panel in Reel mode prints the very functions
   below (via Function.toString), so the code on screen is
   the code that grows the flowers. Nothing is retyped.
   ============================================================ */
const W = 1080, H = 1190;  // animation frame (62% of reel)
const P = {                // palette sampled from the photo
  deep: "#001a9e", blue: "#0057ff",
  mid: "#0090ff", cyan: "#00d5ff",
  ice: "#aef4ff", panel: "#0a1a55"
};
// flower layout: x, y, z-depth, radius, petals,
// tilt + 3D facing (rotX / rotY) per flower
const FLOWERS = [
  { x: -0.55, y:  4.35, z: -0.7, r: 1.8,
    petals: 5, tilt: -0.35, rotX: 0.28, rotY: -0.30 },
  { x:  2.3, y:  2.0, z: 0.35, r: 1.42,
    petals: 5, tilt: 0.55, rotX: -0.18, rotY: 0.38 },
  { x: -2.05, y:  0.6, z: 1.15, r: 2.05,
    petals: 6, tilt: 0.15, rotX: 0.12, rotY: -0.22 },
  { x:  2.35, y: -1.8, z: 0.15, r: 1.95,
    petals: 6, tilt: -0.5, rotX: -0.28, rotY: 0.30 },
  { x: -2.1, y: -3.6, z: -0.45, r: 1.55,
    petals: 5, tilt: 0.8, rotX: 0.35, rotY: 0.25 }
];
let renderer, scene, camera, garden;
const G = {};  // built groups, one per step
const A = { mats: [], dots: 0, glowK: 0, sway: [],
  glowSprites: [], reelT: 0, mode: "preview" };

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
  float twinkle = 0.92 + 0.08 *
    sin(uTime * 2.1 + aPhase * 6.2831);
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
  float core = smoothstep(1.0, 0.55, r);
  float halo = smoothstep(1.0, 0.0, r);
  float a = mix(core, halo * halo, uHalo);
  a *= vAlpha * mix(1.0, 0.18 + 0.34 * uGlow, uHalo);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor, a);
}`;

// Petal surface shader: colour ramp along the petal,
// fresnel rim light on the curved edges, and a reveal
// edge so petals visibly grow as their code types.
const PETAL_VERT = `
attribute float aV;
attribute float aU;
attribute float aOrder;
uniform float uReveal;
varying float vV;
varying float vU;
varying float vOrder;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vV = aV;
  vU = aU;
  vOrder = aOrder;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalMatrix * normal;
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const PETAL_FRAG = `
uniform float uReveal;
uniform float uGlow;
uniform float uDark;
varying float vV;
varying float vU;
varying float vOrder;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float born = smoothstep(vOrder, vOrder + 0.07,
    uReveal * 1.06);
  if (born < 0.01) discard;
  vec3 deep = vec3(0.0, 0.05, 0.45);
  vec3 blue = vec3(0.0, 0.30, 1.0);
  vec3 cyan = vec3(0.0, 0.85, 1.0);
  vec3 c = vV < 0.55
    ? mix(deep, blue, vV / 0.55)
    : mix(blue, cyan, (vV - 0.55) / 0.45 * 0.75);
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vView);
  float fres = pow(1.0 - abs(dot(N, V)), 2.0);
  float shade = 0.45 + 0.55 * abs(N.z);
  float vein = 1.0 - 0.35
    * exp(-vU * vU * 14.0) * sin(3.14159 * vV);
  float rim = 1.0 + 0.45 * pow(abs(vU), 5.0);
  c = c * shade * vein * rim
    + fres * vec3(0.25, 0.75, 1.0) * 0.3;
  float a = born * 0.14 * uDark
    * (0.7 + 0.3 * uGlow);
  gl_FragColor = vec4(c * uDark, a);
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
// LED shade ramp: 0 = deep navy, 1 = ice white-cyan
function ledShade(k) {
  k = Math.max(0, Math.min(1, k));
  if (k < 0.35)
    return mixc(col(P.deep), col(P.blue), k / 0.35);
  if (k < 0.62)
    return mixc(col(P.blue), col(P.mid),
      (k - 0.35) / 0.27);
  if (k < 0.86)
    return mixc(col(P.mid), col(P.cyan),
      (k - 0.62) / 0.24);
  return mixc(col(P.cyan), col(P.ice),
    (k - 0.86) / 0.14);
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
// Turn collected dots into core + halo point clouds.
// The halo copy is the neon bloom around every LED.
function dotsToGroup(d, baseSize) {
  const group = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  const f32 = (a) => new THREE.Float32BufferAttribute(a, 3);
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
          (renderer ? renderer.domElement.height / H : 1) },
        uHalo: { value: halo },
        uGlow: { value: 0 }
      }
    });
    mat.userData.baseSize = baseSize;
    const pts = new THREE.Points(geo, mat);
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
    // solid parts grow in with the same reveal clock:
    // tubes draw along their length, buds/leaves and
    // flower centres scale up from their base point
    const ob = o.userData.orderBase || 0;
    const local = Math.max(0, Math.min(1,
      (k - ob) / Math.max(0.001, 1 - ob)));
    if (o.userData.growTube && o.geometry.index)
      o.geometry.setDrawRange(0, Math.floor(
        o.geometry.index.count * local));
    if (o.userData.growScale) {
      const sc = 0.12 + 0.88 * local;
      const b = o.userData.baseScale;
      o.scale.set(b.x * sc, b.y * sc, b.z * sc);
    }
  });
  if (group === G.glow) A.glowK = k;
}
// One point on a cupped 3D petal surface.
// u: -1..1 across, v: 0..1 base to tip. Edges curl
// toward the viewer (cup), the tip bends back
// (curl), and a centre ridge lifts the vein.
function petalPoint(u, v, L, twist) {
  const prof = Math.pow(Math.max(0.001,
    Math.sin(Math.PI * Math.min(1, 0.10 + 0.80 * v))),
    0.8);
  let x = u * L.wid * prof;
  const y = v * L.len;
  let z = L.cup * u * u * L.wid * 0.9
      * (0.35 + 0.65 * v)
    - L.curl * v * v * L.len * 0.38
    + 0.10 * L.wid * (1 - Math.abs(u))
      * Math.sin(Math.PI * v)
    // ruffled rim: the edge waves in and out
    // near the tip, like a real poppy petal
    + (L.ruffle || 0) * Math.sin(u * 3.1 + v * 2.0)
      * Math.pow(v, 3) * L.wid * 0.20;
  const tw = twist * v;  // gentle lengthwise twist
  const xr = x * Math.cos(tw) - z * Math.sin(tw);
  z = x * Math.sin(tw) + z * Math.cos(tw);
  return [xr, y, z];
}
// Solid petal body under the LED dots, so the flower
// reads as a sculpted 3D object, not a flat sprite.
function petalMesh(L, twist, order0, orderSpan) {
  const uSeg = 20, vSeg = 26;
  const pos = [], aV = [], aU = [], aOrder = [], idx = [];
  for (let j = 0; j <= vSeg; j++) {
    const v = j / vSeg;
    for (let i = 0; i <= uSeg; i++) {
      const u = i / uSeg * 2 - 1;
      const p = petalPoint(u, v, L, twist);
      pos.push(p[0], p[1], p[2]);
      aV.push(v);
      aU.push(u);
      aOrder.push(order0 + orderSpan * v);
    }
  }
  for (let j = 0; j < vSeg; j++)
    for (let i = 0; i < uSeg; i++) {
      const a = j * (uSeg + 1) + i;
      const b = a + uSeg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",
    new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aV",
    new THREE.Float32BufferAttribute(aV, 1));
  geo.setAttribute("aU",
    new THREE.Float32BufferAttribute(aU, 1));
  geo.setAttribute("aOrder",
    new THREE.Float32BufferAttribute(aOrder, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    vertexShader: PETAL_VERT,
    fragmentShader: PETAL_FRAG,
    transparent: true, depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uReveal: { value: 0 }, uTime: { value: 0 },
      uGlow: { value: 0 },
      uDark: { value: L.dark }
    }
  });
  A.mats.push(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
// Rotate a petal-local point: open around X first
// (cup opening), then swing around Z to its slot.
function rotXZ(p, open, ang) {
  const y1 = p[1] * Math.cos(open)
    - p[2] * Math.sin(open);
  const z1 = p[1] * Math.sin(open)
    + p[2] * Math.cos(open);
  return [p[0] * Math.cos(ang) - y1 * Math.sin(ang),
    p[0] * Math.sin(ang) + y1 * Math.cos(ang), z1];
}
// A true 3D flower: three layered rings of cupped
// petals (outer open, inner upright, dark heart),
// LED dots mapped over the curved petal surfaces,
// dark centre sphere + bright stamen dots.
function makeFlower(f, seed, oBase, oSpan) {
  oBase = oBase || 0; oSpan = oSpan || 1;
  const rnd = mulberry(seed);
  const group = new THREE.Group();
  group.position.set(f.x, f.y, f.z);
  group.rotation.set(f.rotX, f.rotY, f.tilt);
  const d = newDots();
  const layers = [
    { n: f.petals, len: f.r * 1.1, wid: f.r * 0.44,
      open: -0.42, cup: 0.75, curl: 1.0, z: -0.10, ruffle: 1,
      dots: true, dark: 1 },
    { n: f.petals, len: f.r * 0.72, wid: f.r * 0.33,
      open: 0.68, cup: 0.9, curl: 0.3, z: 0.10, ruffle: 0.6,
      dots: true, dark: 0.45 },
    { n: Math.max(4, f.petals - 1), len: f.r * 0.44,
      wid: f.r * 0.26, open: 1.12, cup: 0.9,
      curl: 0.1, z: 0.22, dots: false, dark: 0.3, ruffle: 0.3 }
  ];
  layers.forEach((L, li) => {
    for (let i = 0; i < L.n; i++) {
      const ang = i / L.n * Math.PI * 2
        + li * Math.PI / L.n + (rnd() - 0.5) * 0.08;
      const open = L.open + (rnd() - 0.5) * 0.14;
      const twist = (rnd() - 0.5) * 0.5;
      const order0 = oBase
        + oSpan * (li * 0.22 + i / L.n * 0.4);
      const holder = new THREE.Group();
      holder.rotation.z = ang;
      const mesh = petalMesh(L, twist, order0,
        oSpan * 0.38);
      mesh.rotation.x = open;
      mesh.position.z = L.z;
      holder.add(mesh);
      group.add(holder);
      if (!L.dots) continue;
      // LED dots on a uniform grid, lifted onto the
      // curved petal surface (z from petalPoint)
      const gap = 0.105;
      for (let gy = 0; gy <= L.len; gy += gap) {
        const v = gy / L.len;
        const prof = Math.pow(Math.max(0.001,
          Math.sin(Math.PI
            * Math.min(1, 0.10 + 0.80 * v))), 0.8);
        for (let gx = -L.wid; gx <= L.wid; gx += gap) {
          if (Math.abs(gx) > L.wid * prof) continue;
          const u = gx / (L.wid * prof);
          const p = petalPoint(u, v, L, twist);
          p[2] += 0.035;  // sit proud of the surface
          const q = rotXZ(p, open, ang);
          let k = 0.16 + 0.58 * v
            + 0.30 * Math.pow(Math.abs(u), 2.5)
            + 0.16 * Math.pow(Math.abs(u), 6)
            - 0.22 * Math.exp(-u * u * 18)
              * Math.sin(Math.PI * v)
            - 0.25 * Math.exp(-v * v * 8)
            + (i % 2) * 0.1 - 0.05
            + (li === 1 ? -0.18 + 0.14 * v : 0)
            + (rnd() - 0.5) * 0.1;
          pushDot(d, q[0], q[1], q[2] + L.z,
            ledShade(k), li === 1 ? 0.92 : 1,
            order0 + oSpan * 0.38 * v, rnd);
        }
      }
    }
  });
  // dark heart + bright stamens
  const heart = new THREE.Mesh(
    new THREE.SphereGeometry(f.r * 0.15, 20, 14),
    new THREE.MeshPhongMaterial({
      color: 0x000d3d, emissive: 0x001a66,
      shininess: 70 }));
  heart.position.z = 0.08;
  heart.scale.set(1, 1, 0.62);
  heart.userData.growScale = true;
  heart.userData.orderBase = oBase + oSpan * 0.72;
  heart.userData.baseScale = heart.scale.clone();
  group.add(heart);
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = (0.35 + rnd() * 0.65) * f.r * 0.15;
    pushDot(d, Math.cos(a) * rr, Math.sin(a) * rr,
      0.22 + rnd() * 0.12,
      ledShade(0.72 + rnd() * 0.24), 0.62,
      oBase + oSpan * 0.95, rnd);
  }
  group.add(dotsToGroup(d, 104));
  A.sway.push({ obj: group, phase: rnd() * 6.28,
    rz: f.tilt, ry: f.rotY, y: f.y });
  return group;
}
// A folded 3D leaf on a stem: dark petal surface
// with sparse deep-blue LED dots.
function ledLeaf(parent, d, x, y, z, ang, len,
    seed, orderBase) {
  const rnd = mulberry(seed);
  const L = { len: len, wid: len * 0.30, cup: -0.75, ruffle: 0.2,
    curl: 0.55, dark: 0.7 };
  const holder = new THREE.Group();
  holder.position.set(x, y, z);
  holder.rotation.z = ang;
  const mesh = petalMesh(L, 0.15, orderBase,
    1 - orderBase);
  mesh.rotation.x = -0.35;
  holder.add(mesh);
  parent.add(holder);
  const gap = 0.13;
  for (let gy = 0; gy <= len; gy += gap) {
    const v = gy / len;
    const prof = Math.pow(Math.max(0.001,
      Math.sin(Math.PI
        * Math.min(1, 0.10 + 0.80 * v))), 0.8);
    for (let gx = -L.wid; gx <= L.wid; gx += gap) {
      if (Math.abs(gx) > L.wid * prof) continue;
      const u = gx / (L.wid * prof);
      const p = petalPoint(u, v, L, 0.15);
      p[2] += 0.03;
      const q = rotXZ(p, -0.35, ang);
      const k = 0.18 + 0.32 * v
        + 0.14 * Math.abs(u) + (rnd() - 0.5) * 0.08;
      pushDot(d, x + q[0], y + q[1], z + q[2],
        ledShade(k), 0.85,
        orderBase + (1 - orderBase) * v, rnd);
    }
  }
}
// A closed 3D bud: lathed teardrop body with LED
// dots wrapped around its surface.
function ledBud(parent, d, x, y, z, len, tilt,
    seed, orderBase) {
  const rnd = mulberry(seed);
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const v = i / 14;
    const r = Math.sin(Math.PI * Math.pow(v, 0.72))
      * len * 0.30 * (1 - v * 0.22);
    pts.push(new THREE.Vector2(
      Math.max(0.001, r), v * len));
  }
  const bud = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 22),
    new THREE.MeshPhongMaterial({
      color: 0x0030b8, emissive: 0x001a77,
      shininess: 60 }));
  bud.position.set(x, y, z);
  bud.rotation.z = tilt;
  bud.userData.growScale = true;
  bud.userData.orderBase = orderBase;
  bud.userData.baseScale = new THREE.Vector3(1, 1, 1);
  parent.add(bud);
  for (let v = 0.04; v <= 1; v += 0.085) {
    const r = Math.sin(Math.PI * Math.pow(v, 0.72))
      * len * 0.30 * (1 - v * 0.22) + 0.02;
    const n = Math.max(5, Math.floor(r * 55));
    for (let i = 0; i < n; i++) {
      const th = i / n * Math.PI * 2 + v * 2.2;
      const px = Math.cos(th) * r;
      const pz = Math.sin(th) * r;
      const py = v * len;
      const qx = px * Math.cos(tilt)
        - py * Math.sin(tilt);
      const qy = px * Math.sin(tilt)
        + py * Math.cos(tilt);
      const k = 0.22 + 0.48 * v
        + 0.22 * Math.max(0, Math.sin(th))
        + (rnd() - 0.5) * 0.1;
      pushDot(d, x + qx, y + qy, z + pz,
        ledShade(k), 0.9,
        orderBase + (1 - orderBase) * v, rnd);
    }
  }
}
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(
    64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(0,170,255,0.55)");
  g.addColorStop(0.45, "rgba(0,90,255,0.22)");
  g.addColorStop(1, "rgba(0,40,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ---------- the 8 build steps ---------- */
function step1Init() {
  renderer = new THREE.WebGLRenderer({
    antialias: true, alpha: false });
  renderer.setClearColor(0x000000, 1);
  document.getElementById("animBox")
    .appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(
    40, W / H, 0.1, 100);
  camera.position.set(0, 0.1, 16.4);
  // real lights so stems, buds and hearts shade
  // as 3D solids, not flat shapes
  scene.add(new THREE.AmbientLight(0x3355cc, 0.9));
  const key = new THREE.DirectionalLight(
    0x99ddff, 1.7);
  key.position.set(4, 6, 8);
  scene.add(key);
  const fill = new THREE.PointLight(
    0x0088ff, 80, 0, 2);
  fill.position.set(0, 0, 7);
  scene.add(fill);
  garden = new THREE.Group();
  scene.add(garden);
  // the faint LED panel grid, set deep behind the
  // bouquet so camera moves parallax against it
  const d = newDots();
  const rnd = mulberry(7);
  for (let y = -7.2; y <= 7.2; y += 0.21)
    for (let x = -6.5; x <= 6.5; x += 0.21)
      pushDot(d, x, y, -3.4, col(P.panel),
        0.55, 0, rnd);
  G.panel = dotsToGroup(d, 60);
  setReveal(G.panel, 1);
  garden.add(G.panel);
}
function step2Stems() {
  // 3D tube stems curve up from the bunch to each
  // flower's own depth; LED dots spiral around them
  G.stems = new THREE.Group();
  const d = newDots();
  const rnd = mulberry(21);
  const base = new THREE.Vector3(0.35, -6.4, -0.9);
  const stemMat = new THREE.MeshPhongMaterial({
    color: 0x001f7a, emissive: 0x000a33,
    shininess: 50 });
  function stemTo(end, bend, radius) {
    const p1 = base.clone().lerp(end, 0.35);
    p1.x += bend; p1.z -= 0.55;
    const p2 = base.clone().lerp(end, 0.72);
    p2.x += bend * 0.4; p2.z -= 0.4;
    const curve = new THREE.CatmullRomCurve3(
      [base.clone(), p1, p2, end]);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 64, radius, 8),
      stemMat);
    tube.userData.growTube = true;
    G.stems.add(tube);
    const steps = 110;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = curve.getPoint(t);
      const a = i * 2.4;  // spiral of LED dots
      const k = 0.14 + 0.34 * t
        + (rnd() - 0.5) * 0.1;
      pushDot(d, p.x + Math.cos(a) * radius * 1.5,
        p.y, p.z + Math.sin(a) * radius * 1.5,
        ledShade(k), 0.8, t * 0.85, rnd);
    }
    return curve;
  }
  FLOWERS.forEach((f, fi) => {
    stemTo(new THREE.Vector3(f.x,
      f.y - f.r * 0.5, f.z - 0.3),
      (fi - 2) * 0.5, 0.042);
  });
  // folded 3D leaves along the stems
  ledLeaf(G.stems, d, -0.9, -3.4, -0.1, 1.85,
    1.5, 41, 0.5);
  ledLeaf(G.stems, d, 1.1, -2.9, 0.15, -1.8,
    1.4, 42, 0.58);
  ledLeaf(G.stems, d, -1.5, -0.9, -0.35, 2.0,
    1.25, 43, 0.66);
  ledLeaf(G.stems, d, 1.6, -0.4, -0.2, -2.05,
    1.2, 44, 0.7);
  ledLeaf(G.stems, d, 0.2, -5.0, 0.05, 2.2,
    1.1, 45, 0.45);
  // closed buds on their own thin stems
  stemTo(new THREE.Vector3(3.55, 3.0, 0.2), 0.7,
    0.034);
  stemTo(new THREE.Vector3(-3.75, -1.85, -0.4),
    -0.7, 0.034);
  stemTo(new THREE.Vector3(1.7, -5.3, 0.3), 0.4,
    0.03);
  ledBud(G.stems, d, 3.55, 3.0, 0.2, 1.15, -0.55,
    31, 0.72);
  ledBud(G.stems, d, -3.75, -1.85, -0.4, 0.95,
    0.65, 32, 0.76);
  ledBud(G.stems, d, 1.7, -5.3, 0.3, 0.8, -0.45,
    33, 0.8);
  G.stems.add(dotsToGroup(d, 100));
  garden.add(G.stems);
}
function step3Flower1() {
  // the top flower blooms first, layer by layer:
  // outer petals open, inner ring rises, heart last
  G.flower1 = makeFlower(FLOWERS[0], 101);
  garden.add(G.flower1);
}
function step4Flowers23() {
  // mid-right, then the big hero flower up front
  G.flowers23 = new THREE.Group();
  G.flowers23.add(makeFlower(FLOWERS[1], 102,
    0, 0.45));
  G.flowers23.add(makeFlower(FLOWERS[2], 103,
    0.45, 0.55));
  garden.add(G.flowers23);
}
function step5Flowers45() {
  // lower-right, then bottom-left: bouquet complete
  G.flowers45 = new THREE.Group();
  G.flowers45.add(makeFlower(FLOWERS[3], 104,
    0, 0.45));
  G.flowers45.add(makeFlower(FLOWERS[4], 105,
    0.45, 0.55));
  garden.add(G.flowers45);
}
function step6Sparkles() {
  // scattered sparkle dots switch on one by one
  const d = newDots();
  const rnd = mulberry(55);
  for (let i = 0; i < 130; i++) {
    const x = (rnd() - 0.5) * 10.6;
    const y = (rnd() - 0.5) * 12.2;
    const big = rnd() < 0.18;
    pushDot(d, x, y, -2.6 + rnd() * 4.0,
      ledShade(big ? 0.95 : 0.55 + rnd() * 0.3),
      big ? 1.15 : 0.7, rnd(), rnd);
  }
  G.sparkles = dotsToGroup(d, 100);
  garden.add(G.sparkles);
}
function step7Glow() {
  // neon bloom: a soft halo behind every flower
  G.glow = new THREE.Group();
  const tex = glowTexture();
  for (const f of FLOWERS) {
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending });
    const spr = new THREE.Sprite(mat);
    spr.position.set(f.x, f.y, f.z - 0.6);
    spr.scale.set(f.r * 2.9, f.r * 2.9, 1);
    spr.userData.glowSprite = true;
    spr.userData.baseOpacity = 0.45;
    G.glow.add(spr);
    A.glowSprites.push(spr);
  }
  garden.add(G.glow);
}
function step8AnimationLoop(t) {
  // Slow camera orbit while blooming so the depth
  // between flowers parallaxes; push in at an angle
  // to the hero flower's cupped petals, hold, pull
  // back, then the finished bouquet holds 3 s.
  const rt = A.mode === "reel" ? A.reelT : 0;
  const ease = (k) => k <= 0 ? 0 : k >= 1 ? 1
    : k * k * (3 - 2 * k);
  let zoom = 0;
  if (A.mode === "reel") {
    if (rt < 16.8) zoom = 0;
    else if (rt < 19.8)
      zoom = ease((rt - 16.8) / 3.0);
    else if (rt < 21.0) zoom = 1;
    else if (rt < 23.4)
      zoom = 1 - ease((rt - 21.0) / 2.4);
    else zoom = 0;
  } else {
    // preview: gentle dolly in and out, alive
    zoom = 0.14 + 0.16 * Math.sin(t * 0.32 - 1.2);
  }
  const orbitX = Math.sin(t * 0.24) * 2.6;
  const orbitY = 0.15 + Math.cos(t * 0.18) * 0.65;
  const wide = new THREE.Vector3(
    orbitX, orbitY, 16.4);
  const f3 = FLOWERS[2];
  const close = A.mode === "reel"
    ? new THREE.Vector3(f3.x + 2.3, f3.y + 1.05,
        f3.z + 6.2)
    : new THREE.Vector3(orbitX * 0.45, 0.3, 12.4);
  camera.position.lerpVectors(wide, close, zoom);
  const target = A.mode === "reel"
    ? new THREE.Vector3(f3.x * zoom,
        0.15 + (f3.y - 0.15) * zoom, f3.z * zoom)
    : new THREE.Vector3(0, 0.1, 0);
  camera.lookAt(target);
  // each flower sways and turns a little on its stem
  for (const s of A.sway) {
    s.obj.rotation.z = s.rz
      + Math.sin(t * 0.55 + s.phase) * 0.025;
    s.obj.rotation.y = s.ry
      + Math.sin(t * 0.4 + s.phase) * 0.06;
    s.obj.position.y = s.y
      + Math.sin(t * 0.7 + s.phase) * 0.045;
  }
  for (const m of A.mats) {
    m.uniforms.uTime.value = t;
    m.uniforms.uGlow.value =
      A.mode === "preview" ? 1 : A.glowK;
  }
}

/* ============================================================
   Driver: timeline, code panel, controls.
   (Not part of the scene source shown in the panel.)
   ============================================================ */
// Build 17.8 s with camera sway throughout;
// push-in 16.8-19.8 s to the big flower's dots,
// hold to 21.0 s, pull back by 23.4 s, then the
// complete bouquet holds alive for exactly 3 s.
// Total 26.4 s. Step 8's code types 17.8-19.8 s
// over the close-up.
const STEPS = [
  { name: "Init", dur: 1.6, fn: step1Init, key: null },
  { name: "Stems grow", dur: 2.8, fn: step2Stems, key: "stems" },
  { name: "Flower 1 blooms", dur: 2.8, fn: step3Flower1, key: "flower1" },
  { name: "Flowers 2-3", dur: 3.4, fn: step4Flowers23, key: "flowers23" },
  { name: "Flowers 4-5", dur: 3.4, fn: step5Flowers45, key: "flowers45" },
  { name: "Sparkles", dur: 2.0, fn: step6Sparkles, key: "sparkles" },
  { name: "Glow / bloom", dur: 1.8, fn: step7Glow, key: "glow" },
  { name: "Camera & animation loop", dur: 2.0, fn: null, key: null }
];
const BUILD_END = STEPS.slice(0, 7)
  .reduce((s, x) => s + x.dur, 0);
const REEL_TOTAL = 26.4;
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
let sceneT = 0;
let reelT = 0;
let executed = STEPS.map(() => false);
let currentStep = -1;

const stageEl = document.getElementById("stage");
const animBox = document.getElementById("animBox");
const stripEl = document.getElementById("strip");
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
    if (key === "panel") continue;
    const g = G[key];
    if (g.parent) g.parent.remove(g);
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    delete G[key];
  }
  // keep only the panel materials
  A.mats = A.mats.filter((m) =>
    G.panel && G.panel.children.some(
      (c) => c.material === m));
  A.dots = 0;
  A.glowK = 0;
  A.glowSprites = [];
  A.sway = [];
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
  step8AnimationLoop(sceneT * MOTION);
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
const HELPERS = [mulberry, col, mixc, ledShade,
  newDots, pushDot, dotsToGroup, setReveal,
  petalPoint, petalMesh, rotXZ, makeFlower,
  ledLeaf, ledBud, glowTexture];
let blockEls = [];
function buildCodePanel() {
  const header = [
    "// Project 02 — Blue LED Flowers",
    "// Suggested by @xo.s.xom",
    "// Five true-3D flowers: cupped petals",
    "// with LED dots on their curved surfaces",
    "// on pure black. Zoom in!",
    "// This is the actual code growing",
    "// the animation above, step by step.",
    "const W = " + W + ", H = " + H + ";",
    "const P = " + JSON.stringify(P, null, 1)
      .replace(/\n/g, "\n  ") + ";",
    "const FLOWERS = "
      + JSON.stringify(FLOWERS, null, 1)
        .replace(/\n/g, "\n  ") + ";",
    "let renderer, scene, camera, garden;",
    "const G = {};  // built groups",
    "const A = {};  // animated parts",
    "const VERT = `" + VERT + "`;",
    "const FRAG = `" + FRAG + "`;",
    "const PETAL_VERT = `" + PETAL_VERT + "`;",
    "const PETAL_FRAG = `" + PETAL_FRAG + "`;"
  ].join("\n");
  const blocks = [{ title: null, src: header, step: -1 }];
  STEPS.forEach((s, i) => {
    const fn = i === 7 ? step8AnimationLoop : s.fn;
    blocks.push({
      title: "// ── Step " + (i + 1) + "/8 · "
        + s.name + " ──",
      src: fn.toString(),
      step: i
    });
  });
  blocks.push({
    title: "// ── helpers (LED dots + plumbing) ──",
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
    + "/8 · " + STEPS[idx].name;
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
/* ---- layout: visual 62% / strip 3% / code 35% ---- */
let dprScale = CAPTURE ? 1
  : Math.min(window.devicePixelRatio || 1, 1.75);
function layout() {
  const wrap = document.getElementById("stageWrap");
  const availW = wrap.clientWidth - (CAPTURE ? 0 : 20);
  const availH = wrap.clientHeight - (CAPTURE ? 0 : 14);
  const aspect = mode === "reel" ? 1080 / 1920 : W / H;
  let w = availW, h = w / aspect;
  if (h > availH) { h = availH; w = h * aspect; }
  stageEl.style.width = Math.floor(w) + "px";
  stageEl.style.height = Math.floor(h) + "px";
  const animH = mode === "reel" ? h * 0.62 : h;
  animBox.style.width = Math.floor(w) + "px";
  animBox.style.height = Math.floor(animH) + "px";
  if (mode === "reel") {
    stripEl.style.height =
      Math.max(18, Math.floor(h * 0.03)) + "px";
    codePanel.style.height =
      Math.floor(h - animH - h * 0.03) + "px";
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
    if (!keepTime) sceneT = 6;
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
window.__led = {
  ready: false,
  setTime: function (t, m) {
    if (m && m !== mode) setMode(m, true);
    sceneT = t;
    if (mode === "reel") {
      reelT = t;
      currentStep = -1;
      resetScene();
      STEPS.forEach((s, i) => {
        if (t >= stepStart[i]) executeStep(i);
      });
    }
    layout();
    renderFrame();
    return { mode: mode, t: t,
      step: mode === "reel" ? stepAt(t) + 1 : 8,
      dots: A.dots };
  },
  // Sequential deterministic seek for frame capture:
  // steps execute once as time passes them, no rebuild.
  // For increasing t this matches setTime(t) exactly,
  // since all motion is a pure function of sceneT/reelT.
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
  stats: function () {
    return { dots: A.dots, mode: mode,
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
    window.__led.setTime(startT, mode);
  }
  layout();
  renderFrame();
  window.__led.ready = true;
  requestAnimationFrame(tick);
});
