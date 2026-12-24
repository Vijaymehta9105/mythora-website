"use strict";
window.addEventListener("error", function (e) {
  var b = document.getElementById("errBox");
  if (b) { b.style.display = "block";
    b.textContent = "Error: " + e.message; }
});

/* ============================================================
   Moonlit Ocean — Project 02, Run 001.
   The code panel in Reel mode prints the very functions
   below (via Function.toString), so the code on screen is
   the code that builds the scene. Nothing is retyped.
   ============================================================ */
const W = 1080, H = 960;      // animation frame (reel top half)
const HORIZON = 384;          // sea meets sky, from bottom
const P = {                   // palette sampled from the photo
  skyTop: "#000000", skyMid: "#010208",
  skyLow: "#020612", cloudHi: "#7d9bff",
  cloud: "#2b55d8", cloudDark: "#16309e",
  moon: "#f7ead0", moonShade: "#b9b4d8",
  gold: "#ffd76a", warm: "#ffb03a",
  sea: "#013092", seaDeep: "#000c38",
  foam: "#cfe4ff", sail: "#fdf3e0",
  sailShade: "#b9bce8", hull: "#6e3a14",
  roof: "#a31621", grass: "#1e7a38",
  pine: "#0a3d2e", cliff: "#565b96"
};
let renderer, scene, camera;
const G = {};        // built groups, by step name
const A = {};        // animated parts animateScene() moves
/* ---------- small helpers ---------- */
function mulberry(seed) {
  // tiny seeded random: same scene every run
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(w, h, draw) {
  // draw small, upscale nearest: chunky pixels
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function plane(tex, w, h, x, y, z) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.renderOrder = z;
  return m;
}
const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix
    * modelViewMatrix * vec4(position, 1.0);
}`;
function shaderPlane(w, h, x, y, z, frag, uni) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: frag,
    uniforms: uni,
    transparent: true,
    depthWrite: false
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.renderOrder = z;
  return m;
}
function glowTexture() {
  // soft radial sprite for lamps and the moon halo
  return makeCanvas(96, 96, (c) => {
    const g = c.createRadialGradient(
      48, 48, 2, 48, 48, 48);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
  });
}
function addGlow(parent, x, y, size, color, alpha) {
  const m = plane(glowTexture(),
    size, size, x, y, 60);
  m.material.color.set(color);
  m.material.opacity = alpha;
  m.material.blending = THREE.AdditiveBlending;
  m.userData.baseAlpha = alpha;
  parent.add(m);
  return m;
}
function newGroup(name, rise, slideX, pop) {
  const g = new THREE.Group();
  g.userData = { rise: rise || 0,
    slideX: slideX || 0, pop: pop || 0,
    reveal: 0 };
  scene.add(g);
  G[name] = g;
  return g;
}
function generateIn(obj, mode, from, to) {
  // materialise pixel by pixel as its code lines
  // run: "up" builds bottom-first (hull, cliff),
  // "radial" grows the moon disc, "right" sweeps
  // clouds in, "dissolve" sparkles into being.
  // from/to: the slice of the step that builds it.
  const mat = obj.material;
  obj.userData.genFrom = from;
  obj.userData.genTo = to;
  const dir = mode === "up" ? "vMapUv.y"
    : mode === "down" ? "1.0 - vMapUv.y"
    : mode === "right" ? "vMapUv.x"
    : mode === "radial"
      ? "length(vMapUv - vec2(0.5)) * 2.0"
      : "genHash";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGen = {
      value: mat.userData.genValue || 0
    };
    mat.userData.genUniform = shader.uniforms.uGen;
    shader.fragmentShader =
      "uniform float uGen;\n"
      + shader.fragmentShader.replace(
        "#include <map_fragment>",
        "float genHash = fract(sin(dot("
        + "floor(vMapUv * vec2(170.0, 170.0)),"
        + " vec2(127.1, 311.7))) * 43758.5453);"
        + " if (mix(" + dir + ", genHash, 0.22)"
        + " > uGen) discard;\n"
        + "#include <map_fragment>");
  };
  mat.customProgramCacheKey = () => "gen-" + mode;
  return obj;
}
function genWindow(gen, from, to) {
  // smooth 0->1 across a slice of a step
  if (from === undefined) return gen;
  const x = Math.min(1, Math.max(0,
    (gen - from) / (to - from)));
  return x * x * (3 - 2 * x);
}
function setReveal(group, k, gen) {
  // k: fade/slide progress; gen: how much of the
  // element its code has generated so far (0..1)
  if (!group) return;
  if (gen === undefined) gen = k;
  group.visible = k > 0.001;
  group.userData.reveal = k;
  group.userData.gen = gen;
  group.traverse((o) => {
    if (!o.material) return;
    const base = o.userData.baseAlpha;
    const local = genWindow(gen,
      o.userData.genFrom, o.userData.genTo);
    const win = o.userData.genFrom !== undefined
      ? local : 1;
    if (o.material.uniforms) {
      if (o.material.uniforms.uReveal) {
        o.material.uniforms.uReveal.value =
          k * (base === undefined ? 1 : base) * win;
      }
      if (o.material.uniforms.uGen) {
        o.material.uniforms.uGen.value = local;
      }
    } else {
      o.material.opacity =
        (base === undefined ? 1 : base) * k * win;
    }
    if (o.material.userData.genUniform
        || o.userData.genFrom !== undefined) {
      o.material.userData.genValue = local;
      if (o.material.userData.genUniform) {
        o.material.userData.genUniform.value = local;
      }
    }
  });
}
/* ---------- pixel-art texture painters ---------- */
function cloudTexture(seed, hi, mid, dark) {
  // flat elongated bank of small pixel clusters,
  // like the photo: detailed, never a round blob
  const rnd = mulberry(seed);
  return makeCanvas(240, 100, (c) => {
    const puffs = [];
    for (let i = 0; i < 64; i++) {
      const px = 8 + rnd() * 224;
      const arch = Math.sin(px / 240 * Math.PI);
      const py = 62 - arch * 32
        + (rnd() - 0.5) * 12;
      puffs.push([px, py, 8 + rnd() * 13]);
    }
    for (let i = 0; i < 26; i++) {
      // small scallops along the flat underside
      puffs.push([12 + rnd() * 216,
        70 + rnd() * 8, 5.5 + rnd() * 8]);
    }
    const shape = (dy, fill) => {
      c.fillStyle = fill;
      for (const p of puffs) {
        // square-ish clusters keep the pixel look
        const r = p[2];
        c.fillRect(p[0] - r, p[1] + dy - r * 0.72,
          r * 2, r * 1.44);
        c.fillRect(p[0] - r * 0.7,
          p[1] + dy - r, r * 1.4, r * 2);
      }
    };
    shape(3, dark);            // shadow underside
    const grad = c.createLinearGradient(0, 12, 0, 90);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.45, mid);
    grad.addColorStop(1, dark);
    shape(0, grad);
    for (let i = 0; i < 520; i++) {
      // dense dither: lit tops, shaded bellies
      const p = puffs[i % puffs.length];
      const dx = (rnd() - 0.5) * p[2] * 2;
      const dy = (rnd() - 0.5) * p[2] * 1.5;
      c.globalAlpha = 0.16 + rnd() * 0.4;
      c.fillStyle = dy < -1 ? hi
        : (rnd() > 0.5 ? mid : dark);
      c.fillRect(p[0] + dx, p[1] + dy, 3, 3);
    }
    c.globalAlpha = 1;
  });
}
function moonTexture() {
  // blue-white maria in crisp pixel clusters,
  // clustered like the photo's lunar seas
  const rnd = mulberry(42);
  return makeCanvas(192, 192, (c) => {
    c.beginPath();
    c.arc(96, 96, 91, 0, 7);
    c.clip();
    const grad = c.createRadialGradient(
      70, 64, 12, 96, 96, 104);
    grad.addColorStop(0, "#fffdf0");
    grad.addColorStop(0.55, "#f9efcd");
    grad.addColorStop(1, "#e8d5a8");
    c.fillStyle = grad;
    c.fillRect(0, 0, 192, 192);
    const maria = [
      [62, 54, 20], [108, 42, 15], [140, 66, 14],
      [46, 96, 16], [88, 88, 19], [132, 104, 15],
      [64, 132, 15], [108, 140, 13], [152, 132, 10],
      [96, 118, 11], [40, 64, 10], [158, 92, 9]
    ];
    const tones = ["#93a7d9", "#aebadd",
      "#7f96cc", "#c3cde9"];
    for (const m of maria) {
      // each sea: hundreds of square pixels,
      // denser at the core, ragged at the edge
      const n = m[2] * m[2] * 1.9;
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2;
        const d = Math.pow(rnd(), 0.55) * m[2];
        const x = m[0] + Math.cos(a) * d;
        const y = m[1] + Math.sin(a) * d * 0.82;
        c.globalAlpha = 0.34 + rnd() * 0.42
          - d / m[2] * 0.26;
        c.fillStyle = tones[
          Math.floor(rnd() * tones.length)];
        c.fillRect(x, y, 4, 4);
      }
    }
    for (let i = 0; i < 26; i++) {
      // small craters: pale rim, blue-grey floor
      const x = 24 + rnd() * 144;
      const y = 22 + rnd() * 148;
      const r = 2.5 + rnd() * 5;
      c.globalAlpha = 0.75;
      c.fillStyle = "#fffbe8";
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.fillStyle = "#8fa3d8";
      c.beginPath();
      c.arc(x + r * 0.25, y + r * 0.2, r * 0.68, 0, 7);
      c.fill();
    }
    for (let i = 0; i < 900; i++) {
      // fine grain keeps the disc pixel-art crisp
      c.globalAlpha = 0.1 + rnd() * 0.22;
      c.fillStyle = rnd() > 0.55
        ? "#ffffff" : "#aebadd";
      c.fillRect(rnd() * 192, rnd() * 192, 3, 3);
    }
    c.globalAlpha = 1;
    const limb =
      c.createLinearGradient(30, 0, 192, 120);
    limb.addColorStop(0.6, "rgba(130,145,205,0)");
    limb.addColorStop(1, "rgba(130,145,205,0.30)");
    c.fillStyle = limb;
    c.fillRect(0, 0, 192, 192);
  });
}
function sparkleTexture() {
  // four-point star, like the bright ones in the photo
  return makeCanvas(48, 48, (c) => {
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.moveTo(24, 0); c.lineTo(28, 20);
    c.lineTo(48, 24); c.lineTo(28, 28);
    c.lineTo(24, 48); c.lineTo(20, 28);
    c.lineTo(0, 24); c.lineTo(20, 20);
    c.closePath(); c.fill();
    c.fillStyle = "#cfe0ff";
    c.fillRect(21, 21, 6, 6);
  });
}
function mountainTexture() {
  // soft rounded silhouettes, deep blue like the
  // photo — no pointy triangles
  const rnd = mulberry(7);
  return makeCanvas(540, 110, (c) => {
    const ridge = (pts, fill, rim) => {
      const trace = () => {
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2;
          const my = (pts[i][1] + pts[i + 1][1]) / 2;
          c.quadraticCurveTo(
            pts[i][0], pts[i][1], mx, my);
        }
        const last = pts[pts.length - 1];
        c.lineTo(last[0], last[1]);
      };
      c.fillStyle = fill;
      trace();
      c.lineTo(540, 110); c.lineTo(0, 110);
      c.closePath(); c.fill();
      c.strokeStyle = rim;
      c.lineWidth = 1.3;
      trace(); c.stroke();
    };
    ridge([[0, 96], [70, 86], [140, 93],
      [210, 85], [280, 95], [540, 99]],
      "#123a8f", "#3d68e0");          // far left hills
    ridge([[240, 110], [300, 74], [340, 46],
      [372, 62], [404, 40], [442, 68],
      [482, 92], [540, 102]],
      "#0a2868", "#4670d8");          // centre massif
    ridge([[300, 110], [352, 84], [388, 68],
      [424, 86], [468, 100], [540, 107]],
      "#061c4a", "#2b55c0");          // near ridge
    for (let i = 0; i < 200; i++) {
      c.globalAlpha = 0.08 + rnd() * 0.16;
      c.fillStyle = "#7d9bff";
      c.fillRect(255 + rnd() * 285,
        48 + rnd() * 58, 3, 3);
    }
    c.globalAlpha = 1;
  });
}
function pineTree(c, x, base, h) {
  c.fillStyle = "#3a2410";
  c.fillRect(x - 1.5, base - h * 0.16, 3, h * 0.16);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const wdt = h * 0.46 * (1 - i * 0.19);
    const y = base - h * 0.12 - i * h * 0.21;
    c.fillStyle = i % 2 ? "#0d4d33" : P.pine;
    c.beginPath();
    c.moveTo(x - wdt / 2, y);
    c.lineTo(x, y - h * 0.34);
    c.lineTo(x + wdt / 2, y);
    c.closePath(); c.fill();
    c.fillStyle = "rgba(90,220,150,0.35)";
    c.fillRect(x - 1, y - h * 0.3, 2, h * 0.2);
  }
}
function headlandTexture() {
  // rocky cliff + lighthouse + cottage + pines
  const rnd = mulberry(99);
  return makeCanvas(260, 200, (c) => {
    // jagged purple rocks stepping down into the
    // water, like the photo's headland
    c.fillStyle = "#232855";
    c.beginPath();
    c.moveTo(0, 200); c.lineTo(4, 190);
    c.lineTo(16, 194); c.lineTo(22, 178);
    c.lineTo(38, 184); c.lineTo(46, 164);
    c.lineTo(62, 172); c.lineTo(72, 150);
    c.lineTo(90, 158); c.lineTo(102, 140);
    c.lineTo(122, 146); c.lineTo(138, 130);
    c.lineTo(170, 124); c.lineTo(260, 120);
    c.lineTo(260, 200);
    c.closePath(); c.fill();
    const rockCols = ["#5d62a3", "#484e8c",
      "#7176ba", "#363c74", "#878cc6"];
    for (let i = 0; i < 190; i++) {
      // angular facets: lit top, dark crevice
      const x = 6 + rnd() * 248;
      const top = 122 + Math.max(0, 110 - x) * 0.42;
      const y = top + rnd() * (198 - top);
      const w = 8 + rnd() * 22;
      const h = 8 + rnd() * 18;
      c.fillStyle = rockCols[i % rockCols.length];
      c.beginPath();
      c.moveTo(x, y + h * 0.35);
      c.lineTo(x + w * 0.35, y);
      c.lineTo(x + w * 0.75, y + h * 0.18);
      c.lineTo(x + w, y + h * 0.55);
      c.lineTo(x + w * 0.6, y + h);
      c.lineTo(x + w * 0.15, y + h * 0.9);
      c.closePath(); c.fill();
      c.fillStyle = "rgba(205,215,255,0.55)";
      c.fillRect(x + w * 0.22, y + 1, w * 0.42, 2);
      c.fillStyle = "rgba(10,12,40,0.55)";
      c.fillRect(x + w * 0.55, y + h * 0.45, 2, h * 0.5);
    }
    for (let i = 0; i < 260; i++) {
      // pixel grain + dark cracks on the rock face
      const x = 8 + rnd() * 246;
      const top = 124 + Math.max(0, 110 - x) * 0.42;
      c.globalAlpha = 0.18 + rnd() * 0.35;
      c.fillStyle = rnd() > 0.45
        ? "#9aa0d4" : "#141838";
      c.fillRect(x, top + rnd() * (196 - top), 3, 3);
    }
    c.globalAlpha = 1;
    // big stepped boulders tumbling down the
    // left slope into the water, photo-style
    const boulders = [
      [118, 138, 34, 30], [92, 150, 36, 34],
      [64, 162, 38, 36], [36, 174, 36, 32],
      [12, 184, 30, 26], [150, 150, 40, 38],
      [186, 158, 44, 40], [224, 162, 42, 38]
    ];
    boulders.forEach((b, i) => {
      c.fillStyle = rockCols[i % rockCols.length];
      c.beginPath();
      c.moveTo(b[0], b[1] + b[3] * 0.4);
      c.lineTo(b[0] + b[2] * 0.3, b[1]);
      c.lineTo(b[0] + b[2] * 0.8, b[1] + b[3] * 0.15);
      c.lineTo(b[0] + b[2], b[1] + b[3] * 0.6);
      c.lineTo(b[0] + b[2] * 0.65, b[1] + b[3]);
      c.lineTo(b[0] + b[2] * 0.2, b[1] + b[3] * 0.92);
      c.closePath(); c.fill();
      c.fillStyle = "rgba(215,224,255,0.6)";
      c.fillRect(b[0] + b[2] * 0.24, b[1] + 2,
        b[2] * 0.45, 3);
      c.fillStyle = "rgba(10,12,40,0.5)";
      c.fillRect(b[0] + b[2] * 0.62,
        b[1] + b[3] * 0.4, 3, b[3] * 0.55);
    });
    for (let x = 2; x < 160; x += 4) {
      // foam where the rocks meet the sea
      if (rnd() > 0.3) {
        c.fillStyle = rnd() > 0.4
          ? "#eaf3ff" : "#9db9f2";
        c.fillRect(x, 192 + rnd() * 6, 5, 3);
      }
    }
    // grass plateau
    c.fillStyle = "#0f4423";
    c.beginPath();
    c.moveTo(84, 136); c.lineTo(104, 127);
    c.lineTo(126, 130); c.lineTo(150, 122);
    c.lineTo(186, 125); c.lineTo(220, 119);
    c.lineTo(260, 121); c.lineTo(260, 134);
    c.lineTo(214, 138); c.lineTo(168, 135);
    c.lineTo(126, 141); c.lineTo(98, 143);
    c.closePath(); c.fill();
    for (let i = 0; i < 320; i++) {
      c.globalAlpha = 0.25 + rnd() * 0.4;
      c.fillStyle = rnd() > 0.5
        ? "#227a3c" : P.grass;
      c.fillRect(96 + rnd() * 164,
        116 + rnd() * 17, 3, 3);
    }
    c.globalAlpha = 1;
    // fence along the plateau edge
    c.fillStyle = "#8a5a2a";
    for (let x = 132; x < 256; x += 9) {
      c.fillRect(x, 113, 2, 8);
    }
    c.fillRect(130, 115, 128, 2);
    // tall pines behind the buildings, photo-style
    pineTree(c, 236, 126, 98);
    pineTree(c, 253, 128, 114);
    pineTree(c, 220, 124, 70);
    pineTree(c, 206, 126, 46);
    pineTree(c, 126, 132, 40);
    pineTree(c, 141, 130, 30);
    // cottage: cream walls, red roof, warm windows
    c.fillStyle = "#e8dcc4";
    c.fillRect(188, 94, 56, 28);
    c.fillStyle = "#b8a888";
    c.fillRect(232, 94, 12, 28);
    c.fillStyle = P.roof;
    c.beginPath();
    c.moveTo(180, 97); c.lineTo(200, 76);
    c.lineTo(232, 76); c.lineTo(252, 97);
    c.closePath(); c.fill();
    c.fillStyle = "#d12a35";
    c.beginPath();
    c.moveTo(180, 97); c.lineTo(200, 76);
    c.lineTo(216, 76); c.lineTo(204, 97);
    c.closePath(); c.fill();
    c.fillStyle = "#7d0f18";
    c.fillRect(198, 74, 36, 4);
    c.fillStyle = "#7a4a3a";
    c.fillRect(228, 68, 7, 13);       // chimney
    c.fillStyle = "#ffd76a";
    c.fillRect(196, 102, 8, 10);
    c.fillRect(212, 102, 8, 10);
    c.fillRect(230, 102, 8, 10);
    c.fillStyle = "#5a3418";
    c.fillRect(205, 106, 6, 16);      // door
    // lighthouse: white tapered tower, red top
    const grad =
      c.createLinearGradient(158, 0, 184, 0);
    grad.addColorStop(0, "#f4f0ff");
    grad.addColorStop(0.65, "#cfd2f2");
    grad.addColorStop(1, "#8f96cc");
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(160, 124); c.lineTo(164, 56);
    c.lineTo(178, 56); c.lineTo(183, 124);
    c.closePath(); c.fill();
    c.fillStyle = "#2a2f5e";
    c.fillRect(168, 74, 5, 8);
    c.fillRect(169, 96, 5, 8);
    c.fillStyle = "#3a2410";
    c.fillRect(158, 52, 26, 4);       // gallery deck
    c.fillStyle = "#ffcf5e";          // lamp room
    c.fillRect(163, 38, 16, 14);
    c.fillStyle = "#fff3c4";
    c.fillRect(167, 40, 8, 10);
    c.fillStyle = P.roof;             // red dome
    c.beginPath();
    c.moveTo(160, 39); c.lineTo(171, 24);
    c.lineTo(182, 39);
    c.closePath(); c.fill();
    c.fillRect(169, 19, 4, 6);
  });
}
function boatTexture() {
  // tall mast, big sails, long low hull that sits
  // down in the water like the photo's boat
  const rnd = mulberry(5);
  return makeCanvas(200, 236, (c) => {
    const sail = (pts, warmSide) => {
      const grad = c.createLinearGradient(
        pts[0][0], 0, pts[2][0], 0);
      if (warmSide) {
        grad.addColorStop(0, "#fff6e2");
        grad.addColorStop(1, "#f2cf9e");
      } else {
        grad.addColorStop(0, P.sailShade);
        grad.addColorStop(0.55, "#e9e4f6");
        grad.addColorStop(1, P.sail);
      }
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      c.quadraticCurveTo(
        pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
      c.lineTo(pts[3][0], pts[3][1]);
      c.closePath(); c.fill();
      c.strokeStyle = "rgba(140,140,190,0.55)";
      c.lineWidth = 1.4;
      for (let i = 1; i <= 4; i++) {
        // horizontal seams, clipped to the sail
        const f = i / 5;
        const y = pts[0][1]
          + (pts[3][1] - pts[0][1]) * f;
        const xL = pts[0][0]
          + (pts[2][0] - pts[0][0]) * f;
        const xR = pts[0][0]
          + (pts[3][0] - pts[0][0]) * f;
        c.beginPath();
        c.moveTo(Math.min(xL, xR) + 3, y);
        c.lineTo(Math.max(xL, xR) - 3, y);
        c.stroke();
      }
    };
    sail([[96, 24], [6, 100], [12, 160], [96, 160]],
      false);                          // main sail
    sail([[104, 32], [158, 106], [168, 162],
      [104, 162]], true);              // fore sail
    for (let i = 0; i < 340; i++) {
      c.globalAlpha = 0.1 + rnd() * 0.2;
      c.fillStyle = rnd() > 0.5
        ? "#ffffff" : P.sailShade;
      c.fillRect(16 + rnd() * 146,
        30 + rnd() * 126, 3, 3);
    }
    c.globalAlpha = 1;
    c.strokeStyle = "rgba(30,20,40,0.8)";
    c.lineWidth = 1.4;
    c.beginPath();                     // rigging
    c.moveTo(100, 16); c.lineTo(14, 164);
    c.moveTo(100, 16); c.lineTo(178, 168);
    c.stroke();
    c.fillStyle = "#4a2a10";           // mast + boom
    c.fillRect(97, 8, 5, 164);
    c.fillRect(8, 158, 92, 5);
    // long low hull with plank lines, lit rim
    const hullGrad =
      c.createLinearGradient(0, 168, 0, 206);
    hullGrad.addColorStop(0, "#8a4d1c");
    hullGrad.addColorStop(1, "#3d1e08");
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(4, 172);
    c.lineTo(164, 172);
    c.quadraticCurveTo(186, 170, 192, 162);
    c.quadraticCurveTo(184, 196, 140, 206);
    c.lineTo(48, 208);
    c.quadraticCurveTo(12, 200, 4, 172);
    c.closePath(); c.fill();
    c.strokeStyle = "rgba(30,14,4,0.65)";
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(10, 180 + i * 6);
      c.quadraticCurveTo(96, 188 + i * 6,
        178, 174 + i * 5);
      c.stroke();
    }
    c.fillStyle = "#c98a3e";
    c.fillRect(4, 170, 172, 4);        // gunwale
    // cabin with warm glowing windows
    c.fillStyle = "#5a3418";
    c.fillRect(42, 148, 54, 24);
    c.fillStyle = "#7a4a20";
    c.fillRect(38, 144, 62, 6);
    c.fillStyle = "#ffd76a";
    for (let i = 0; i < 4; i++) {
      c.fillRect(47 + i * 12, 153, 8, 12);
    }
    c.fillStyle = "#fff3c4";
    for (let i = 0; i < 4; i++) {
      c.fillRect(49 + i * 12, 155, 4, 8);
    }
    // dark waterline where the hull meets the sea
    for (let x = 2; x < 196; x += 4) {
      if (rnd() > 0.25) {
        c.fillStyle = rnd() > 0.4
          ? "rgba(0,10,46,0.85)"
          : "rgba(13,51,133,0.8)";
        c.fillRect(x, 203 + rnd() * 5, 6, 3);
      }
    }
  });
}
function flagTexture() {
  return makeCanvas(40, 16, (c) => {
    c.fillStyle = "#d81f2e";
    c.beginPath();
    c.moveTo(40, 1); c.lineTo(4, 5);
    c.lineTo(14, 8); c.lineTo(4, 12);
    c.lineTo(40, 15);
    c.closePath(); c.fill();
    c.fillStyle = "#ff5a4e";
    c.fillRect(26, 3, 12, 4);
  });
}
function rippleTexture() {
  // soft elliptical ripple rings under the hull:
  // muted blues only, no white foam
  const rnd = mulberry(21);
  return makeCanvas(220, 56, (c) => {
    for (let ring = 0; ring < 3; ring++) {
      const rx = 42 + ring * 30;
      const ry = 7 + ring * 6;
      for (let a = 0; a < Math.PI * 2; a += 0.045) {
        if (rnd() > 0.82) continue;   // broken ring
        const x = 110 + Math.cos(a) * rx;
        const y = 28 + Math.sin(a) * ry;
        c.globalAlpha = (0.55 - ring * 0.14)
          * (0.6 + rnd() * 0.4);
        c.fillStyle = ring % 2
          ? "#2b55d8" : "#4a6fe0";
        c.fillRect(x, y, 5, 3);
      }
    }
    c.globalAlpha = 1;
  });
}
/* ---------- the 12 build steps ---------- */
function step1InitEnvironment() {
  // Three.js renderer + orthographic camera:
  // flat layered planes, like the pixel-art photo
  const box = document.getElementById("animBox");
  renderer = new THREE.WebGLRenderer({
    antialias: true, alpha: false,
    preserveDrawingBuffer: true
  });
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  box.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(
    0, W, H, 0, -100, 200);
  camera.position.z = 100;
}
function step2Sky() {
  // pure black night sky, only a whisper of
  // blue at the horizon so the sea line reads;
  // stars and moon pop against the black
  const frag = `
varying vec2 vUv;
uniform float uReveal;
uniform float uGen;
float hash(vec2 p) {
  return fract(sin(dot(p,
    vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  vec2 uv = vUv;
  float bands = 90.0;
  float y = floor(uv.y * bands) / bands;
  float dith = (hash(floor(
    uv * vec2(360.0, 320.0))) - 0.5) / bands;
  y += dith;
  vec3 top = vec3(0.0, 0.0, 0.0);
  vec3 mid = vec3(0.001, 0.002, 0.008);
  vec3 low = vec3(0.002, 0.008, 0.030);
  vec3 col = mix(low, mid,
    smoothstep(0.34, 0.62, y));
  col = mix(col, top,
    smoothstep(0.60, 0.98, y));
  float moonGlow = exp(-pow(
    (uv.x - 0.625) * 2.6, 2.0)
    - pow((uv.y - 0.80) * 2.2, 2.0));
  col += vec3(0.035, 0.045, 0.10) * moonGlow * uGen;
  gl_FragColor = vec4(col, uReveal);
}`;
  const g = newGroup("sky", 0, 0, 0);
  g.add(shaderPlane(W, H, W / 2, H / 2, 0, frag, {
    uReveal: { value: 0 }, uGen: { value: 0 }
  }));
  return g;
}
function step3Stars() {
  // 420 twinkling stars + pulsing sparkle stars
  const rnd = mulberry(1234);
  const N = 420;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const phase = new Float32Array(N);
  const tint = new Float32Array(N * 3);
  const cols = [[1, 1, 1], [0.75, 0.85, 1],
    [1, 0.92, 0.75]];
  for (let i = 0; i < N; i++) {
    pos[i * 3] = rnd() * W;
    pos[i * 3 + 1] = HORIZON + 26
      + Math.pow(rnd(), 0.8) * (H - HORIZON - 40);
    pos[i * 3 + 2] = 4;
    size[i] = rnd() > 0.92 ? 3.1 : 1.3 + rnd() * 1.3;
    phase[i] = rnd() * Math.PI * 2;
    const cc = cols[i % 3];
    tint.set(cc, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",
    new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSize",
    new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aPhase",
    new THREE.BufferAttribute(phase, 1));
  geo.setAttribute("aTint",
    new THREE.BufferAttribute(tint, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uGen: { value: 0 },
      uScale: { value: 1 }
    },
    vertexShader: `
attribute float aSize;
attribute float aPhase;
attribute vec3 aTint;
uniform float uTime;
uniform float uScale;
varying float vTw;
varying vec3 vTint;
varying float vSeed;
void main() {
  vTint = aTint;
  vSeed = aPhase / 6.2832 * 0.92;
  vTw = 0.45 + 0.55 * (0.5 + 0.5
    * sin(uTime * (1.2 + aPhase * 0.22)
    + aPhase * 7.0));
  gl_PointSize = aSize * uScale
    * (0.8 + 0.35 * vTw);
  gl_Position = projectionMatrix
    * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float uReveal;
uniform float uGen;
varying float vTw;
varying vec3 vTint;
varying float vSeed;
void main() {
  // each star switches on as the loop reaches it
  float born = smoothstep(vSeed, vSeed + 0.06, uGen);
  gl_FragColor = vec4(vTint, vTw * uReveal * born);
}`
  });
  mat.uniforms.uScale.value =
    renderer.domElement.height / H * 1.15;
  const g = newGroup("stars", 0, 0, 0);
  const points = new THREE.Points(geo, mat);
  points.renderOrder = 4;
  g.add(points);
  A.starMat = mat;
  A.sparkles = [];
  const spots = [[150, 845, 46], [905, 885, 40],
    [95, 905, 34], [760, 908, 32],
    [432, 878, 36], [1010, 820, 30]];
  spots.forEach((s, i) => {
    const sp = plane(sparkleTexture(),
      s[2], s[2], s[0], s[1], 6);
    sp.material.blending = THREE.AdditiveBlending;
    generateIn(sp, "dissolve", 0.15 + i * 0.11,
      0.45 + i * 0.11);
    sp.userData.phase = i * 1.7;
    sp.userData.baseSize = s[2];
    g.add(sp);
    A.sparkles.push(sp);
  });
  // occasional shooting star, on a slow cycle
  const shoot = plane(glowTexture(), 150, 7, 0, 0, 7);
  shoot.material.color.set("#dfeaff");
  shoot.material.blending = THREE.AdditiveBlending;
  shoot.rotation.z = -0.42;
  shoot.userData.baseAlpha = 0;
  g.add(shoot);
  A.shooting = shoot;
  return g;
}
function step4Moon() {
  // full moon upper right-of-centre, breathing halo
  const g = newGroup("moon", 0, 0, 0);
  const halo = addGlow(g, 675, 775, 470,
    "#8fa8ff", 0.5);
  halo.renderOrder = 8;
  generateIn(halo, "dissolve", 0.3, 1);
  const haloWarm = addGlow(g, 675, 775, 330,
    "#ffe9b8", 0.55);
  haloWarm.renderOrder = 9;
  generateIn(haloWarm, "dissolve", 0.2, 0.92);
  const moon = plane(moonTexture(),
    238, 238, 675, 775, 10);
  // disc fills outward, craters surface as it grows
  generateIn(moon, "radial", 0, 0.92);
  g.add(moon);
  A.moon = moon;
  A.halo = halo;
  A.haloWarm = haloWarm;
  return g;
}
function step5Clouds() {
  // three royal-blue layers, parallax drift speeds
  const g = newGroup("clouds", 16, -30, 0);
  A.clouds = [];
  // small banks hugging the edges, as in the
  // photo: the middle sky stays open for stars
  const layers = [
    { z: 12, speed: 2.0, alpha: 0.7,
      hi: "#4a6fe0", mid: "#1d3fa8",
      dark: "#0e2470",
      spots: [[140, 556, 200], [880, 544, 180],
        [320, 688, 140]] },
    { z: 14, speed: 3.8, alpha: 0.92,
      hi: P.cloudHi, mid: P.cloud,
      dark: P.cloudDark,
      spots: [[100, 726, 270], [990, 796, 245],
        [560, 536, 215], [175, 592, 195]] },
    { z: 16, speed: 6.2, alpha: 1.0,
      hi: "#93aaff", mid: "#355fe0",
      dark: "#1a38a8",
      spots: [[-30, 668, 265], [1085, 712, 250],
        [70, 862, 200], [1025, 884, 215]] }
  ];
  let seed = 300, bank = 0;
  for (const layer of layers) {
    const tex = cloudTexture(seed += 17,
      layer.hi, layer.mid, layer.dark);
    for (const s of layer.spots) {
      const w = s[2];
      const m = plane(tex, w, w * 100 / 240,
        s[0], s[1], layer.z);
      // banks build cluster by cluster, left to right
      generateIn(m, "right", bank * 0.045,
        bank * 0.045 + 0.48);
      bank++;
      m.userData.baseAlpha = layer.alpha;
      m.userData.baseX = s[0];
      m.userData.speed = layer.speed;
      m.userData.w = w;
      g.add(m);
      A.clouds.push(m);
    }
  }
  return g;
}
function step6Mountains() {
  // distant silhouettes behind the headland
  const g = newGroup("mountains", 44, 0, 0);
  const m = plane(mountainTexture(),
    W, 220, W / 2, HORIZON + 62, 18);
  m.userData.baseAlpha = 0.96;
  generateIn(m, "up", 0, 0.9);   // ridges rise up
  g.add(m);
  const mist = addGlow(g, 700, HORIZON + 26,
    560, "#4a6fe0", 0.16);
  mist.scale.y = 0.22;
  mist.renderOrder = 19;
  mist.userData.genFrom = 0.6;
  mist.userData.genTo = 1;
  A.mist = mist;
  return g;
}
function step7Headland() {
  // cliff + lighthouse + cottage + pines, right side
  const g = newGroup("headland", 30, 26, 0);
  const land = plane(headlandTexture(),
    500, 370, 830, 512, 24);
  // rocks stack, cottage and tower rise on top
  generateIn(land, "up", 0, 0.82);
  g.add(land);
  // sweeping lighthouse beam (GLSL cone, additive)
  const beamFrag = `
varying vec2 vUv;
uniform float uReveal;
uniform float uStrength;
void main() {
  float along = pow(vUv.x, 1.7);
  float across = 1.0
    - abs(vUv.y - 0.5) * 2.0;
  float a = along * pow(max(across, 0.0), 1.6)
    * uStrength * uReveal;
  gl_FragColor = vec4(
    vec3(1.0, 0.74, 0.32), a * 1.35);
}`;
  const beamGeo = new THREE.PlaneGeometry(385, 92);
  beamGeo.translate(-192, 0, 0); // pivot: lamp
  const beam = new THREE.Mesh(beamGeo,
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: beamFrag,
      uniforms: {
        uReveal: { value: 0 },
        uStrength: { value: 0.85 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
  beam.position.set(909, 614, 26);
  beam.renderOrder = 26;
  // beam switches on only once the lamp exists
  beam.userData.genFrom = 0.8;
  beam.userData.genTo = 0.98;
  g.add(beam);
  A.beam = beam;
  const lamp = addGlow(g, 909, 614, 92,
    P.warm, 0.85);
  lamp.renderOrder = 27;
  lamp.userData.genFrom = 0.78;
  lamp.userData.genTo = 0.95;
  A.lampGlow = lamp;
  // cottage windows flicker on their own phases
  A.cottageGlows = [];
  [974, 1005, 1037].forEach((wx, i) => {
    const win = addGlow(g, wx, 499, 40,
      P.warm, 0.5);
    win.renderOrder = 27;
    win.userData.genFrom = 0.58 + i * 0.09;
    win.userData.genTo = 0.78 + i * 0.09;
    A.cottageGlows.push(win);
  });
  return g;
}
function step8Ocean() {
  // deep blue sea: GLSL wave bands + sparkle dashes
  const frag = `
varying vec2 vUv;
uniform float uTime;
uniform float uReveal;
uniform float uGen;
uniform float uSparkle;
float hash(vec2 p) {
  return fract(sin(dot(p,
    vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  vec2 uv = floor(vUv * vec2(270.0, 120.0))
    / vec2(270.0, 120.0);
  float depth = uv.y;   // 1 at the horizon
  vec3 deep = vec3(0.0, 0.02, 0.12);
  vec3 mid = vec3(0.0, 0.09, 0.38);
  vec3 lite = vec3(0.02, 0.19, 0.60);
  vec3 col = mix(deep, mid,
    smoothstep(0.0, 0.55, depth));
  col = mix(col, lite,
    smoothstep(0.55, 1.0, depth) * 0.85);
  float row = floor(uv.y * 44.0);
  vec2 cell = vec2(
    uv.x * 82.0
      + uTime * (0.7 + row * 0.03)
      + hash(vec2(row, 3.0)) * 40.0,
    row);
  float dash = step(0.905, hash(floor(cell)));
  float band = 0.5 + 0.5 * sin(
    uv.y * 96.0 - uTime * 1.4
    + sin(uv.x * 24.0) * 1.6);
  col += vec3(0.08, 0.19, 0.40)
    * dash * (0.35 + 0.65 * band)
    * (0.45 + 0.55 * uSparkle);
  col += vec3(0.012, 0.035, 0.10) * band;
  // sea fills downward from the horizon, band by band
  float fillEdge = mix(1.0 - uv.y,
    hash(floor(uv * vec2(270.0, 120.0))), 0.3);
  if (fillEdge > uGen) discard;
  gl_FragColor = vec4(col, uReveal);
}`;
  const g = newGroup("ocean", 0, 0, 0);
  const sea = shaderPlane(W, HORIZON,
    W / 2, HORIZON / 2, 20, frag, {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uGen: { value: 0 },
      uSparkle: { value: 0 }
    });
  g.add(sea);
  A.oceanMat = sea.material;
  return g;
}
function step9WaterSparkles() {
  // cool sparkle highlights scattered over the
  // whole surface: moonlight on wave tops, with
  // no golden reflection column
  const g = newGroup("sparkles", 0, 0, 0);
  const frag = `
varying vec2 vUv;
uniform float uTime;
uniform float uReveal;
uniform float uGen;
float hash(vec2 p) {
  return fract(sin(dot(p,
    vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  vec2 uv = floor(vUv * vec2(270.0, 120.0))
    / vec2(270.0, 120.0);
  float row = floor(uv.y * 44.0);
  vec2 cell = vec2(
    uv.x * 96.0
      + uTime * (0.9 + row * 0.04)
      + hash(vec2(row, 9.0)) * 40.0,
    row);
  float glint = step(0.955, hash(floor(cell)));
  float twinkle = 0.55 + 0.45 * sin(
    uTime * 2.4 + hash(floor(cell)) * 40.0);
  vec3 cool = vec3(0.55, 0.72, 1.0);
  // glints switch on one by one across the surface
  float born = step(hash(floor(cell) + 7.0), uGen);
  gl_FragColor = vec4(cool,
    glint * twinkle * born * 0.38 * uReveal);
}`;
  const glints = shaderPlane(W, HORIZON,
    W / 2, HORIZON / 2, 47, frag, {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uGen: { value: 0 }
    });
  glints.material.blending =
    THREE.AdditiveBlending;
  g.add(glints);
  A.sparkleMat = glints.material;
  return g;
}
function step10Sailboat() {
  // hero boat left-of-centre: bobbing, rocking,
  // fluttering red flag, flickering cabin light
  const g = newGroup("boat", 24, -64, 0);
  const boat = new THREE.Group();
  boat.position.set(345, 378, 34);  // seated in water
  g.add(boat);
  const hull = plane(boatTexture(),
    360, 425, 0, 60, 34);
  // assembles upward: hull, cabin, mast, sails
  generateIn(hull, "up", 0, 0.88);
  boat.add(hull);
  const flag = plane(flagTexture(),
    62, 25, -34, 246, 35);
  generateIn(flag, "right", 0.82, 1);  // flag last
  boat.add(flag);
  const cabin = addGlow(boat, -56, -16, 96,
    P.warm, 0.55);
  cabin.renderOrder = 36;
  cabin.userData.genFrom = 0.55;  // window light
  cabin.userData.genTo = 0.8;
  // dark contact shadow grounds the hull
  const shadow = plane(glowTexture(),
    430, 76, 0, -94, 32);
  shadow.material.color.set("#00082e");
  shadow.userData.baseAlpha = 0.52;
  shadow.userData.genFrom = 0.02;
  shadow.userData.genTo = 0.3;
  boat.add(shadow);
  // gentle blue ripples spreading from the hull
  A.ripples = [];
  for (let i = 0; i < 2; i++) {
    const rip = plane(rippleTexture(),
      400, 102, 0, -96, 33);
    rip.userData.baseAlpha = 0.8;
    rip.userData.phase = i * 0.5;
    rip.userData.genFrom = 0.12;
    rip.userData.genTo = 0.45;
    boat.add(rip);
    A.ripples.push(rip);
  }
  A.boat = boat;
  A.flag = flag;
  A.cabinGlow = cabin;
  A.boatShadow = shadow;
  return g;
}
function step11FinalLight() {
  // cinematic vignette settles over the whole
  // scene; the water stays calm and open
  const g = newGroup("light", 0, 0, 0);
  const vigFrag = `
varying vec2 vUv;
uniform float uReveal;
uniform float uGen;
void main() {
  vec2 d = vUv - vec2(0.5, 0.52);
  float v = smoothstep(0.42, 0.95,
    length(d * vec2(1.15, 1.0)));
  gl_FragColor = vec4(vec3(0.0, 0.0, 0.01),
    v * 0.42 * uReveal * uGen);
}`;
  const vig = shaderPlane(W, H, W / 2, H / 2, 50,
    vigFrag, { uReveal: { value: 0 },
      uGen: { value: 0 } });
  g.add(vig);
  return g;
}
function step12AnimationLoop(t) {
  // every element keeps its own motion and speed;
  // t is seconds, all motion is a function of t
  const k = (name) => G[name]
    ? G[name].userData.reveal : 0;
  // how far an element's generation has got,
  // across a slice of its step (lamp, cabin...)
  const gwin = (name, from, to) => genWindow(
    G[name] ? (G[name].userData.gen || 0) : 0,
    from, to);
  if (A.starMat) {
    A.starMat.uniforms.uTime.value = t;
    for (const sp of A.sparkles) {
      const pulse = 0.55 + 0.45
        * Math.sin(t * 1.6 + sp.userData.phase);
      const s = sp.userData.baseSize
        * (0.75 + 0.4 * pulse);
      sp.scale.set(s / sp.userData.baseSize,
        s / sp.userData.baseSize, 1);
      sp.material.opacity = pulse * k("stars")
        * gwin("stars", 0.15 + sp.userData.phase / 1.7 * 0.11,
          0.45 + sp.userData.phase / 1.7 * 0.11);
    }
    const cycle = t % 11;
    if (cycle < 1.15) {
      const p = cycle / 1.15;
      A.shooting.position.set(
        180 + p * 300, 892 - p * 128, 7);
      A.shooting.material.opacity =
        Math.sin(p * Math.PI) * 0.9 * k("stars")
        * gwin("stars", 0.9, 1);
    } else {
      A.shooting.material.opacity = 0;
    }
  }
  if (A.halo) {
    const breathe = 0.5 + 0.5
      * Math.sin(t * 0.45);
    A.halo.material.opacity =
      (0.38 + breathe * 0.2) * k("moon")
      * gwin("moon", 0.3, 1);
    A.haloWarm.material.opacity =
      (0.42 + breathe * 0.22) * k("moon")
      * gwin("moon", 0.2, 0.92);
    if (A.moon) {
      const ms = 0.82 + 0.18 * gwin("moon", 0, 0.92);
      A.moon.scale.set(ms, ms, 1);
    }
    const hs = 1 + breathe * 0.05;
    A.halo.scale.set(hs, hs, 1);
  }
  if (A.clouds) {
    for (const m of A.clouds) {
      const span = W + m.userData.w;
      let x = m.userData.baseX
        + t * m.userData.speed;
      x = ((x + m.userData.w / 2) % span + span)
        % span - m.userData.w / 2;
      m.position.x = x;
    }
  }
  if (A.mist) {
    A.mist.material.opacity =
      (0.12 + 0.06 * Math.sin(t * 0.3))
      * k("mountains") * gwin("mountains", 0.6, 1);
    A.mist.position.x = 700
      + Math.sin(t * 0.11) * 36;
  }
  if (A.beam) {
    A.beam.rotation.z = 0.05
      + Math.sin(t * 0.32) * 0.17;
    A.beam.material.uniforms.uStrength.value =
      (0.88 + 0.28 * Math.sin(t * 0.32 + 1.2))
      * gwin("headland", 0.8, 0.98);
    A.lampGlow.material.opacity =
      (0.72 + 0.18 * Math.sin(t * 2.3))
      * k("headland") * gwin("headland", 0.78, 0.95);
    A.cottageGlows.forEach((win, i) => {
      win.material.opacity = (0.4 + 0.16
        * Math.sin(t * 3.1 + i * 2.2)
        * Math.sin(t * 7.7 + i)) * k("headland")
        * gwin("headland", 0.58 + i * 0.09,
          0.78 + i * 0.09);
    });
  }
  if (A.oceanMat) {
    A.oceanMat.uniforms.uTime.value = t;
    A.oceanMat.uniforms.uSparkle.value =
      k("sparkles");
  }
  if (A.sparkleMat) {
    A.sparkleMat.uniforms.uTime.value = t;
  }
  if (A.boat) {
    A.boat.position.y = 378
      + Math.sin(t * 0.85) * 5
      + Math.sin(t * 0.53 + 1.4) * 3;
    A.boat.rotation.z =
      Math.sin(t * 0.62) * 0.021
      + Math.sin(t * 1.13) * 0.006;
    A.flag.rotation.z =
      Math.sin(t * 5.2) * 0.13;
    A.flag.scale.x = 1
      + Math.sin(t * 6.7) * 0.16;
    A.cabinGlow.material.opacity = (0.45
      + 0.16 * Math.sin(t * 4.3)
      * Math.sin(t * 9.1)) * k("boat")
      * gwin("boat", 0.55, 0.8);
    A.boatShadow.material.opacity =
      (0.46 + 0.08 * Math.sin(t * 0.85))
      * k("boat") * gwin("boat", 0.02, 0.3);
    for (const rip of A.ripples) {
      const p = (t * 0.16
        + rip.userData.phase) % 1;
      const sc = 0.72 + p * 0.5;
      rip.scale.set(sc, sc, 1);
      rip.material.opacity =
        Math.sin(p * Math.PI) * 0.75 * k("boat")
        * gwin("boat", 0.12, 0.45);
    }
  }
}
/* ============================================================
   Driver: timeline, code panel, controls.
   (Not part of the scene source shown in the panel.)
   ============================================================ */
// Build 17.8s (original pace, per mr), then the
// complete scene holds alive for exactly 3s.
const STEPS = [
  { name: "Init environment", dur: 0.9, fn: step1InitEnvironment, key: null },
  { name: "Sky", dur: 1.5, fn: step2Sky, key: "sky" },
  { name: "Stars", dur: 1.5, fn: step3Stars, key: "stars" },
  { name: "Moon", dur: 1.7, fn: step4Moon, key: "moon" },
  { name: "Clouds", dur: 1.7, fn: step5Clouds, key: "clouds" },
  { name: "Mountains", dur: 1.3, fn: step6Mountains, key: "mountains" },
  { name: "Cliff + lighthouse", dur: 2.1, fn: step7Headland, key: "headland" },
  { name: "Ocean", dur: 1.7, fn: step8Ocean, key: "ocean" },
  { name: "Water sparkles", dur: 1.7, fn: step9WaterSparkles, key: "sparkles" },
  { name: "Sailboat", dur: 2.0, fn: step10Sailboat, key: "boat" },
  { name: "Final light", dur: 1.7, fn: step11FinalLight, key: "light" },
  { name: "Animation loop", dur: 3.0, fn: null, key: null }
];
const BUILD_END = STEPS.slice(0, 11)
  .reduce((s, x) => s + x.dur, 0);
const REEL_TOTAL = BUILD_END + STEPS[11].dur;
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
// lines, the upward scroll and the element
// generating on screen, all in lockstep.
function genProgress(idx, t) {
  const raw = Math.min(1, Math.max(0,
    (t - stepStart[idx]) / STEPS[idx].dur));
  return raw * raw * (3 - 2 * raw);
}

function resetScene() {
  for (const key of Object.keys(G)) {
    scene.remove(G[key]);
    G[key].traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
    delete G[key];
  }
  for (const key of Object.keys(A)) delete A[key];
  executed = STEPS.map(() => false);
  currentStep = -1;
}
function executeStep(i) {
  if (executed[i]) return;
  executed[i] = true;
  const s = STEPS[i];
  if (s.fn && i > 0) s.fn();
  if (s.key && G[s.key]) setReveal(G[s.key], 0, 0);
}
function applyReveals() {
  if (mode === "preview") {
    for (const s of STEPS) {
      if (s.key && G[s.key]) {
        setReveal(G[s.key], 1, 1);
        G[s.key].position.set(0, 0, 0);
      }
    }
    return;
  }
  STEPS.forEach((s, i) => {
    if (!s.key) return;
    if (reelT >= stepStart[i]) executeStep(i);
    const g = G[s.key];
    if (!g) return;
    const raw = Math.min(1, Math.max(0,
      (reelT - stepStart[i]) / (s.dur * 0.72)));
    const k = easeOut(raw);
    setReveal(g, k, genProgress(i, reelT));
    g.position.x = g.userData.slideX * (1 - k);
    g.position.y = -g.userData.rise * (1 - k);
  });
}
function stepAt(t) {
  let idx = 0;
  STEPS.forEach((s, i) => { if (t >= stepStart[i]) idx = i; });
  return idx;
}
function renderFrame() {
  applyReveals();
  step12AnimationLoop(sceneT * MOTION);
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
const HELPERS = [mulberry, makeCanvas, plane, shaderPlane,
  glowTexture, addGlow, newGroup, generateIn, genWindow,
  setReveal, cloudTexture,
  moonTexture, sparkleTexture, mountainTexture, pineTree,
  headlandTexture, boatTexture, flagTexture,
  rippleTexture];
let blockEls = [];
function buildCodePanel() {
  const header = [
    "// Project 02 — Moonlit Ocean (Three.js)",
    "// This is the actual code building the",
    "// animation above, step by step.",
    "const W = " + W + ", H = " + H + ";",
    "const HORIZON = " + HORIZON + ";",
    "const P = " + JSON.stringify(P, null, 1)
      .replace(/\n/g, "\n  ") + ";",
    "let renderer, scene, camera;",
    "const G = {};  // built groups",
    "const A = {};  // animated parts",
    "const VERT = `" + VERT + "`;"
  ].join("\n");
  const blocks = [{ title: null, src: header, step: -1 }];
  STEPS.forEach((s, i) => {
    const fn = i === 11 ? step12AnimationLoop : s.fn;
    blocks.push({
      title: "// ── Step " + (i + 1) + "/12 · "
        + s.name + " ──",
      src: fn.toString(),
      step: i
    });
  });
  blocks.push({
    title: "// ── helpers (painters + plumbing) ──",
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
    + "/12 · " + STEPS[idx].name;
}
/* Code is written live and scrolls UP under the
   caret: the typing line stays in the lower-middle
   while earlier lines rise away and the element
   generates above in the same progress. Pure
   function of reelT, so frame-by-frame capture
   and live playback scroll identically. */
function scrollCode(t) {
  if (!blockEls.length || !codeScroll.clientHeight) return;
  const viewH = codeScroll.clientHeight;
  const idx = stepAt(Math.min(t, REEL_TOTAL - 0.001));
  const el = blockEls[idx + 1];
  const gen = genProgress(idx, t);
  // heading lands lower-middle at the step's first
  // line; by its last line the next heading is
  // arriving from below, so scroll never jumps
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
/* ---------- layout: fit 1080x960 / 1080x1920 ---------- */
function layout() {
  const wrap = document.getElementById("stageWrap");
  const availW = wrap.clientWidth - (CAPTURE ? 0 : 20);
  const availH = wrap.clientHeight - (CAPTURE ? 0 : 14);
  const aspect = mode === "reel" ? 1080 / 1920 : 1080 / 960;
  let w = availW, h = w / aspect;
  if (h > availH) { h = availH; w = h * aspect; }
  stageEl.style.width = Math.floor(w) + "px";
  stageEl.style.height = Math.floor(h) + "px";
  const animH = mode === "reel" ? h / 2 : h;
  animBox.style.width = Math.floor(w) + "px";
  animBox.style.height = Math.floor(animH) + "px";
  if (mode === "reel") {
    codePanel.style.height = Math.floor(h - animH) + "px";
  }
  if (renderer) {
    // third design resolution, nearest upscale:
    // chunky pixels everywhere, fast on any GPU
    renderer.setPixelRatio(1);
    renderer.setSize(
      Math.round(360 * dprScale),
      Math.round(320 * dprScale), false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    if (A.starMat) {
      A.starMat.uniforms.uScale.value =
        renderer.domElement.height / H * 1.15;
    }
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
let dprScale = 1, adaptAt = 0;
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
window.__moonlit = {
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
      step: mode === "reel" ? stepAt(t) + 1 : 12 };
  }
};

/* ---------- boot ---------- */
step1InitEnvironment();
executed[0] = true;
buildCodePanel();
const startT = parseFloat(params.get("t") || "NaN");
setMode(mode, !isNaN(startT));
if (!isNaN(startT)) {
  window.__moonlit.setTime(startT, mode);
}
layout();
renderFrame();
window.__moonlit.ready = true;
requestAnimationFrame(tick);
