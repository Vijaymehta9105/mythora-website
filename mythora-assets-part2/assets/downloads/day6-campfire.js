"use strict";
/* Project 02 · Run 014 (Day 14/100) — Campfire Night
   Locked camera · build 17.8s + 3s hold · 65/35 reel.
   Code panel types the REAL builder functions (fn.toString)
   on the same timeline that reveals each element. */
var BUILD = 17.8, HOLD = 3.0, TOTAL = BUILD + HOLD;
var CAPTURE = location.search.indexOf('capture=1') >= 0;
var visual = document.getElementById('visual');
var renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
visual.insertBefore(renderer.domElement, visual.firstChild);
var scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0b1026, 20, 54);
scene.background = new THREE.Color(0x070b1e);
var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 180);  // LOCKED camera
camera.position.set(0, 3.3, 13.2);
camera.lookAt(0, 2.35, -2);
var seed = 141414;
function rnd(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function rr(a, b){ return a + rnd() * (b - a); }
function clamp01(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
function ease(p){ return 1 - Math.pow(1 - p, 3); }
function easeBack(p){ var c = 1.70158;
  return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
var born = [];
function reg(obj, t0, t1, mode){
  var mats = [];
  obj.traverse(function(o){
    if (o.material){ (Array.isArray(o.material) ? o.material : [o.material])
      .forEach(function(m){
        if (mats.indexOf(m) < 0){ m.transparent = true; mats.push(m); } }); }
  });
  born.push({ obj:obj, t0:t0, t1:t1, mode:mode || 'grow',
    sx:obj.scale.x, sy:obj.scale.y, sz:obj.scale.z, y:obj.position.y, mats:mats,
    op:mats.map(function(m){ return m.opacity; }) });
  scene.add(obj); return obj;
}
function std(color, opt){
  var o = { color:color, roughness:.95, metalness:0, flatShading:true };
  if (opt) for (var k in opt) o[k] = opt[k];
  return new THREE.MeshStandardMaterial(o);
}
function glowTexture(inner, outer){
  var c = document.createElement('canvas'); c.width = c.height = 128;
  var g = c.getContext('2d'), gr = g.createRadialGradient(64,64,2,64,64,64);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, outer);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(c);
}
var warmGlow = glowTexture('rgba(255,214,150,1)', 'rgba(255,140,60,.45)');
var softGlow = glowTexture('rgba(255,255,255,.95)', 'rgba(190,205,235,.35)');
var fireflyGlow = glowTexture('rgba(255,255,190,1)', 'rgba(190,255,120,.4)');
function glowSprite(tex, size, opacity){
  var m = new THREE.SpriteMaterial({ map:tex, transparent:true, opacity:opacity,
    depthWrite:false, blending:THREE.AdditiveBlending });
  var s = new THREE.Sprite(m); s.scale.set(size, size, 1); return s;
}
var FIRE = new THREE.Vector3(0.35, 0, 0.6);      // campfire centre
var S = { smoke:[], fireflies:[], embers:[], ignite:0, sparkOn:0,
  smokeOn:0, starP:0, tentP:0, lantern:null, steam:[] };

/* ------------- Step 1 · night sky, milky way, moon ------------- */
function stepNightSky(){
  S.hemi = new THREE.HemisphereLight(0x8fb4e8, 0x24382a, 0.72);
  scene.add(S.hemi);
  S.moonLight = new THREE.DirectionalLight(0xaac8ff, 0.85);
  S.moonLight.position.set(9, 13, 4); S.moonLight.castShadow = true;
  S.moonLight.shadow.mapSize.set(1024, 1024);
  S.moonLight.shadow.camera.left = -12; S.moonLight.shadow.camera.right = 12;
  S.moonLight.shadow.camera.top = 12; S.moonLight.shadow.camera.bottom = -6;
  S.moonLight.shadow.bias = -0.0004; S.moonLight.shadow.normalBias = .03;
  scene.add(S.moonLight);
  S.skyMat = new THREE.ShaderMaterial({           // deep night + milky way
    uniforms:{ uReveal:{ value:0 }, uStars:{ value:0 } },
    depthWrite:false, fog:false,
    vertexShader:'varying vec2 vUv; void main(){ vUv = uv;' +
      ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:[
      'varying vec2 vUv; uniform float uReveal; uniform float uStars;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }',
      'float noise(vec2 p){ vec2 i = floor(p), f = fract(p);',
      '  f = f * f * (3. - 2. * f);',
      '  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),',
      '             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }',
      'void main(){',
      '  vec3 top = vec3(.012,.02,.07); vec3 mid = vec3(.03,.06,.16);',
      '  vec3 hor = vec3(.10,.13,.26);',
      '  vec3 c = mix(hor, mid, smoothstep(.34,.58,vUv.y));',
      '  c = mix(c, top, smoothstep(.58,.92,vUv.y));',
      '  float band = abs((vUv.x - .18) * .72 - (vUv.y - .34));',
      '  float mw = exp(-band * band * 95.) * smoothstep(.36,.58,vUv.y) * smoothstep(1.,.82,vUv.y);',
      '  float dust = noise(vUv * vec2(270., 180.)) * .6',
      '             + noise(vUv * vec2(580., 390.)) * .4;',
      '  c += vec3(.55,.65,.98) * mw * (.028 + .105 * dust) * (.3 + .7 * uStars);',
      '  c += vec3(.45,.38,.75) * mw * dust * .07 * uStars;',
      '  gl_FragColor = vec4(mix(vec3(.02,.03,.08), c, uReveal), 1.0); }'
    ].join('\n')
  });
  var sky = new THREE.Mesh(new THREE.PlaneGeometry(160, 80), S.skyMat);
  sky.position.set(0, 16, -42); scene.add(sky);
  // star field — dim at first, brightens in step 8
  var N = 900, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (var i = 0; i < N; i++){
    var bandStar = i > N * 0.45;                  // cluster along milky way
    var x, y;
    if (bandStar){ var u = rnd(); x = -16 + u * 30;
      y = 6.5 + u * 13 + rr(-1.6, 1.6); }
    else { x = rr(-24, 24); y = rr(4.5, 24); }
    pos[i*3] = x; pos[i*3+1] = y; pos[i*3+2] = -38 + rr(-2, 2);
    var warm = rnd() < .25, b = rr(.45, 1);
    col[i*3] = b; col[i*3+1] = b * (warm ? .82 : .9);
    col[i*3+2] = b * (warm ? .62 : 1);
  }
  var sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  S.starMat = new THREE.PointsMaterial({ size:.21, map:softGlow,
    vertexColors:true, transparent:true, opacity:.45, depthWrite:false,
    blending:THREE.AdditiveBlending, fog:false });
  S.stars = new THREE.Points(sg, S.starMat);
  scene.add(S.stars);
  var moon = new THREE.Group();                   // crescent moon
  S.moonHalo = glowSprite(softGlow, 5.2, .35);
  S.moonHalo.position.z = -.3; moon.add(S.moonHalo);
  var disc = new THREE.Mesh(new THREE.CircleGeometry(.95, 40),
    new THREE.MeshBasicMaterial({ color:0xf4ecd8, fog:false }));
  var bite = new THREE.Mesh(new THREE.CircleGeometry(.85, 40),
    new THREE.MeshBasicMaterial({ color:0x101736, fog:false }));
  bite.position.set(.42, .22, .01);
  moon.add(disc, bite);
  moon.position.set(4.6, 12.6, -34);
  reg(moon, .4, 1.6, 'pop');
  [[-11,-1.4,-20,12,3.6],[9,-1.6,-22,13,4.2],[0,-2,-27,16,5]].forEach(
    function(h, i){                              // far hill silhouettes
      var hill = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16),
        std(0x101c33, { flatShading:false }));
      hill.scale.set(h[3], h[4], 4.5);
      hill.position.set(h[0], h[1], h[2]);
      reg(hill, .7 + i * .3, 2.0 + i * .3, 'fade');
    });
}

/* ------------- Step 2 · pine forest + clearing ------------- */
function makePine(h, tint){
  var tree = new THREE.Group();
  var trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(.07*h/3, .13*h/3, 1.2*h/3, 7), std(0x3a281a));
  trunk.position.y = .6*h/3; trunk.castShadow = true; tree.add(trunk);
  for (var i = 0; i < 5; i++){
    var f = i / 5, r = (1.15 - f * .72) * h / 3, th = 1.25 * h / 3;
    var green = new THREE.Color(tint)
      .offsetHSL(rr(-.015,.015), 0, f * .025 + rr(-.012,.012));
    var cone = new THREE.Mesh(new THREE.ConeGeometry(r, th, 9),
      std(green.getHex()));
    cone.position.y = (.8 + f * 1.65) * h / 3 + th / 2;
    cone.castShadow = true; tree.add(cone);
  }
  return tree;
}
function stepPinesClearing(){
  var ground = new THREE.Mesh(new THREE.CircleGeometry(46, 48),
    std(0x16301f, { flatShading:false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.08;
  ground.receiveShadow = true;
  reg(ground, 2.2, 3.4, 'fade');
  var dirt = new THREE.Mesh(new THREE.CircleGeometry(3.4, 36),
    std(0x4a3626, { flatShading:false }));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.set(FIRE.x, -.03, FIRE.z + .3); dirt.receiveShadow = true;
  reg(dirt, 2.6, 3.8, 'fade');
  var rows = [                                    // layered pine silhouettes
    { z:-13, n:9,  h:[6.5,9],   tint:0x0d2233, x:17 },
    { z:-9.5, n:8, h:[5,7.5],   tint:0x12301f, x:14 },
    { z:-6.5, n:7, h:[4,6],     tint:0x173d26, x:11.5 }
  ];
  rows.forEach(function(row, ri){
    for (var i = 0; i < row.n; i++){
      var x = -row.x + (2 * row.x) * (i + rr(.15,.85)) / row.n;
      if (Math.abs(x) < 2.2 && ri === 2) continue;   // clearing gap
      var pine = makePine(rr(row.h[0], row.h[1]), row.tint);
      pine.position.set(x, -.1, row.z + rr(-.8,.8));
      pine.rotation.y = rr(0, 6.28);
      reg(pine, 2.4 + ri * .45 + i * .09, 3.6 + ri * .45 + i * .09, 'grow');
    }
  });
  [[-6.3,-1.5,7.5],[6.5,-2,8.2]].forEach(function(p, i){  // framing pines
    var pine = makePine(p[2], 0x14361f);
    pine.position.set(p[0], -.1, p[1]);
    reg(pine, 3.4 + i * .3, 4.6 + i * .3, 'grow');
  });
  for (var g = 0; g < 90; g++){                   // grass tufts
    var a = rr(0, 6.28), d = rr(4.6, 8.8);
    var tuft = new THREE.Mesh(new THREE.ConeGeometry(rr(.09,.16), rr(.3,.55), 5),
      std(new THREE.Color(0x1e4d2a).offsetHSL(0, 0, rr(-.03,.05)).getHex()));
    tuft.position.set(FIRE.x + Math.cos(a) * d, .14,
      FIRE.z + Math.sin(a) * d * .72 - .6);
    tuft.rotation.z = rr(-.18,.18);
    reg(tuft, 3.2 + rnd() * 1.1, 4.2 + rnd() * 1.1, 'grow');
  }
  for (var r2 = 0; r2 < 14; r2++){                // scattered rocks
    var rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(rr(.14,.38), 0), std(0x4c5566));
    var a2 = rr(0, 6.28), d2 = rr(2.9, 8);
    rock.position.set(FIRE.x + Math.cos(a2) * d2, .08,
      FIRE.z + Math.sin(a2) * d2 * .7 - .5);
    rock.scale.y = .65; rock.rotation.set(rr(0,3), rr(0,3), rr(0,3));
    rock.castShadow = true;
    reg(rock, 3.4 + rnd(), 4.4 + rnd(), 'pop');
  }
  [[-2.1,2.6,.5],[2.9,1.7,-.45]].forEach(function(p, i){  // log seats
    var seat = new THREE.Group();
    var log = new THREE.Mesh(new THREE.CylinderGeometry(.27,.27,2.3,12),
      std(0x5d4128));
    log.rotation.z = Math.PI / 2; log.castShadow = true; seat.add(log);
    [-1.16, 1.16].forEach(function(ex){           // pale cut ends
      var cap = new THREE.Mesh(new THREE.CircleGeometry(.26, 16),
        std(0xc9a06b, { flatShading:false }));
      cap.position.x = ex; cap.rotation.y = ex > 0 ? Math.PI/2 : -Math.PI/2;
      seat.add(cap);
    });
    seat.position.set(p[0], .27, p[1]); seat.rotation.y = p[2];
    reg(seat, 3.9 + i * .35, 4.9 + i * .35, 'rise');
  });
}

/* ------------- Step 3 · tent with warm glow ------------- */
function stepTent(){
  var tent = new THREE.Group();
  var W = 2.9, H = 2.0, D = 3.1;
  var prism = new THREE.CylinderGeometry(1, 1, D, 3, 1);
  var body = new THREE.Mesh(prism, std(0xd96f2e, { flatShading:true }));
  body.rotation.x = -Math.PI / 2;                 // ridge along z, apex up
  body.scale.set(W / 1.732, 1, H / 1.5);
  body.position.y = H / 3;
  body.castShadow = true;
  tent.add(body);
  var doorShape = new THREE.Shape();              // glowing door triangle
  doorShape.moveTo(-.62, 0); doorShape.lineTo(.62, 0);
  doorShape.lineTo(0, 1.35); doorShape.closePath();
  S.doorMat = new THREE.MeshStandardMaterial({ color:0xffb85c,
    emissive:0xff9a2e, emissiveIntensity:0, roughness:.8,
    side:THREE.DoubleSide });
  var door = new THREE.Mesh(new THREE.ShapeGeometry(doorShape), S.doorMat);
  door.position.set(0, .02, D / 2 + .02);
  tent.add(door);
  var flapShape = new THREE.Shape();              // half-open dark flap
  flapShape.moveTo(0, 0); flapShape.lineTo(.62, 0);
  flapShape.lineTo(0, 1.35); flapShape.closePath();
  var flap = new THREE.Mesh(new THREE.ShapeGeometry(flapShape),
    std(0xb3541e, { side:THREE.DoubleSide }));
  flap.position.set(.06, .02, D / 2 + .05); flap.rotation.y = .5;
  tent.add(flap);
  S.tentGlowSprite = glowSprite(warmGlow, 2.6, 0);
  S.tentGlowSprite.position.set(0, .8, D / 2 + .35);
  tent.add(S.tentGlowSprite);
  var mat = new THREE.Mesh(new THREE.CircleGeometry(2.15, 28),
    std(0x2e4a3a, { flatShading:false }));
  mat.rotation.x = -Math.PI / 2; mat.position.y = .01;
  mat.receiveShadow = true; tent.add(mat);
  [[-1.7,1.9],[1.7,1.9],[-1.7,-1.9],[1.7,-1.9]].forEach(function(p){
    var rope = new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,1.5,4),
      std(0x8f7f63));
    rope.position.set(p[0] * .82, .42, p[1] * .86);
    rope.rotation.z = (p[0] > 0 ? -1 : 1) * .72;
    rope.rotation.x = (p[1] > 0 ? 1 : -1) * .3;
    tent.add(rope);                               // guy ropes
    var peg = new THREE.Mesh(new THREE.CylinderGeometry(.03,.015,.3,5),
      std(0x8a8f99));
    peg.position.set(p[0], .1, p[1]); peg.rotation.z = .4;
    tent.add(peg);
  });
  tent.position.set(-3.35, 0, -1.7);
  tent.rotation.y = .42;
  reg(tent, 4.6, 6.2, 'grow');
  // hanging lantern on a branch pole beside the tent
  var pole = new THREE.Group();
  var post = new THREE.Mesh(new THREE.CylinderGeometry(.045,.06,2.3,7),
    std(0x4a3421));
  post.position.y = 1.15; post.castShadow = true; pole.add(post);
  var arm = new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,1.0,6),
    std(0x4a3421));
  arm.rotation.z = Math.PI / 2 - .18; arm.position.set(.42, 2.24, 0);
  pole.add(arm);
  S.lantern = new THREE.Group();
  var cage = new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.34,8,1,true),
    std(0x2c2c34, { side:THREE.DoubleSide }));
  var bulbMat = new THREE.MeshStandardMaterial({ color:0xffd9a0,
    emissive:0xffb347, emissiveIntensity:2.2 });
  var bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 10), bulbMat);
  var capTop = new THREE.Mesh(new THREE.ConeGeometry(.17,.14,8), std(0x2c2c34));
  capTop.position.y = .24;
  S.lanternGlow = glowSprite(warmGlow, 1.5, .8);
  S.lantern.add(cage, bulb, capTop, S.lanternGlow);
  S.lantern.position.set(.88, 1.92, 0);
  pole.add(S.lantern);
  pole.position.set(-1.35, 0, -2.6);
  reg(pole, 5.8, 6.8, 'grow');
  S.lanternLight = new THREE.PointLight(0xffb347, 6, 7, 2);
  S.lanternLight.position.set(-.47, 1.92, -2.6);
  scene.add(S.lanternLight);
}

/* ------------- Step 4 · fire pit, stones, logs ------------- */
function stepFirePit(){
  var pit = new THREE.Group();
  var ash = new THREE.Mesh(new THREE.CircleGeometry(1.05, 28),
    std(0x3d3a3f, { flatShading:false }));
  ash.rotation.x = -Math.PI / 2; ash.position.y = .02;
  ash.receiveShadow = true; pit.add(ash);
  for (var i = 0; i < 13; i++){                   // ring of stones
    var a = i / 13 * Math.PI * 2 + rr(-.08,.08);
    var stone = new THREE.Mesh(
      new THREE.DodecahedronGeometry(rr(.2,.3), 0),
      std(new THREE.Color(0x5a6274).offsetHSL(0, 0, rr(-.04,.04)).getHex()));
    stone.position.set(Math.cos(a) * 1.08, .14, Math.sin(a) * 1.08);
    stone.scale.y = .72;
    stone.rotation.set(rr(0,3), rr(0,3), rr(0,3));
    stone.castShadow = true; pit.add(stone);
  }
  for (var j = 0; j < 7; j++){                    // teepee logs
    var la = j / 7 * Math.PI * 2 + .3;
    var log = new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,1.35,8),
      std(0x4a2f1c));
    log.position.set(Math.cos(la) * .38, .42, Math.sin(la) * .38);
    log.rotation.z = Math.cos(la) * .78;
    log.rotation.x = -Math.sin(la) * .78;
    log.castShadow = true; pit.add(log);
    var tip = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6),
      new THREE.MeshStandardMaterial({ color:0x2a1408,
        emissive:0xff5a00, emissiveIntensity:0 }));
    tip.position.set(Math.cos(la) * .1, .78, Math.sin(la) * .1);
    pit.add(tip); S.embers.push(tip.material);    // ember tips glow later
  }
  for (var k = 0; k < 16; k++){                   // glowing coal bed
    var coal = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(.07,.14), 0),
      new THREE.MeshStandardMaterial({ color:0x241016,
        emissive:0xff4400, emissiveIntensity:0 }));
    var ca = rr(0, 6.28), cd = rr(0, .55);
    coal.position.set(Math.cos(ca) * cd, .07, Math.sin(ca) * cd);
    pit.add(coal); S.embers.push(coal.material);
  }
  pit.position.copy(FIRE);
  reg(pit, 6.8, 8.2, 'grow');
  var pile = new THREE.Group();                   // spare firewood stack
  [[0,.16,0],[.05,.16,.34],[-.02,.16,-.34],[.02,.46,.16],[0,.46,-.18]]
    .forEach(function(p){
      var log = new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,1.5,10),
        std(0x6b4a2c));
      log.rotation.z = Math.PI / 2; log.position.set(p[0], p[1], p[2]);
      log.castShadow = true; pile.add(log);
      var cap = new THREE.Mesh(new THREE.CircleGeometry(.145, 14),
        std(0xd9b47e, { flatShading:false }));
      cap.position.set(p[0] + .76, p[1], p[2]); cap.rotation.y = Math.PI/2;
      pile.add(cap);
    });
  pile.position.set(3.6, 0, -1.5); pile.rotation.y = -.5;
  reg(pile, 7.6, 8.8, 'rise');
}

/* ------------- Step 5 · GLSL flames ignite ------------- */
function flameMaterial(seedOff, hue){
  return new THREE.ShaderMaterial({
    uniforms:{ uTime:{ value:0 }, uIgnite:{ value:0 },
      uSeed:{ value:seedOff }, uHue:{ value:hue } },
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide, fog:false,
    vertexShader:'varying vec2 vUv; void main(){ vUv = uv;' +
      ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:[
      'varying vec2 vUv;',
      'uniform float uTime; uniform float uIgnite;',
      'uniform float uSeed; uniform float uHue;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }',
      'float noise(vec2 p){ vec2 i = floor(p), f = fract(p);',
      '  f = f * f * (3. - 2. * f);',
      '  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),',
      '             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }',
      'float fbm(vec2 p){ float v = 0., a = .55;',
      '  for (int i = 0; i < 4; i++){ v += a * noise(p);',
      '    p = p * 2.13 + vec2(17.3, 9.1); a *= .5; } return v; }',
      'void main(){',
      '  vec2 uv = vUv;',
      '  float rise = uTime * 1.55 + uSeed * 10.;',
      '  float n = fbm(vec2(uv.x * 5. + uSeed * 7., uv.y * 3.2 - rise));',
      '  float n2 = fbm(vec2(uv.x * 11. - uSeed * 3., uv.y * 6. - rise * 1.7));',
      '  float sway = (n - .5) * .34 * uv.y',
      '             + sin(uTime * 2.6 + uSeed * 9. + uv.y * 5.) * .035 * uv.y;',
      '  float x = uv.x - .5 + sway;',
      '  float width = mix(.43, .02, pow(uv.y, 1.25)) * (0.82 + .36 * n2);',
      '  float body = smoothstep(1., .15, abs(x) / width);',
      '  float tip = smoothstep(1.02, .42, uv.y + (n - .5) * .55);',
      '  float flame = body * tip;',
      '  float core = smoothstep(.55, .0, abs(x) / width)',
      '             * smoothstep(.78, .08, uv.y + (n2 - .5) * .3);',
      '  vec3 c = mix(vec3(.85,.16,.02), vec3(1.,.45,.06), flame);',
      '  c = mix(c, vec3(1.,.72,.18), core);',
      '  c = mix(c, vec3(1.,.96,.78), pow(core, 2.4));',
      '  c = mix(c, c * vec3(1.,.82,.55), uHue);',
      '  float a = clamp(flame * 1.25 + core * .8, 0., 1.) * uIgnite;',
      '  gl_FragColor = vec4(c * a * 1.9, a); }'
    ].join('\n')
  });
}
function stepFlames(){
  S.flames = new THREE.Group();
  S.flameMats = [];
  [0, Math.PI/3, 2*Math.PI/3].forEach(function(rot, i){
    var m = flameMaterial(i * .37, i * .22);
    var plane = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.55), m);
    plane.position.y = 1.3; plane.rotation.y = rot;
    S.flames.add(plane); S.flameMats.push(m);
  });
  var inner = flameMaterial(.81, -.15);           // bright inner core
  var corePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), inner);
  corePlane.position.y = .95; corePlane.rotation.y = Math.PI / 5;
  S.flames.add(corePlane); S.flameMats.push(inner);
  S.fireGlow = glowSprite(warmGlow, 4.6, 0);
  S.fireGlow.position.y = 1.0;
  S.flames.add(S.fireGlow);
  S.flames.position.copy(FIRE);
  S.flames.visible = false;
  scene.add(S.flames);
  S.fireLight = new THREE.PointLight(0xff8c3a, 0, 16, 1.8);
  S.fireLight.position.set(FIRE.x, 1.25, FIRE.z);
  S.fireLight.castShadow = true;
  S.fireLight.shadow.mapSize.set(512, 512);
  S.fireLight.shadow.bias = -0.004;
  scene.add(S.fireLight);
  var pool = new THREE.Mesh(new THREE.CircleGeometry(3.1, 36),  // light pool
    new THREE.MeshBasicMaterial({ map:warmGlow, transparent:true,
      opacity:0, depthWrite:false, blending:THREE.AdditiveBlending }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(FIRE.x, .04, FIRE.z);
  scene.add(pool); S.lightPool = pool;
}

/* ------------- Step 6 · sparks + smoke ------------- */
function stepSparksSmoke(){
  var N = 240;
  S.sparkPos = new Float32Array(N * 3);
  S.sparkCol = new Float32Array(N * 3);
  S.sparkSeed = [];
  for (var i = 0; i < N; i++)
    S.sparkSeed.push({ a:rr(0,6.28), d:rr(0,.42), sp:rr(.55,1.15),
      ph:rnd(), sway:rr(1.5,3.5), h:rr(2.2,4.2) });
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(S.sparkPos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(S.sparkCol, 3));
  S.sparkGeo = g; S.sparkCount = N;
  S.sparks = new THREE.Points(g, new THREE.PointsMaterial({ size:.115,
    map:warmGlow, vertexColors:true, transparent:true, depthWrite:false,
    blending:THREE.AdditiveBlending }));
  S.sparks.position.copy(FIRE);
  S.sparks.visible = false;
  scene.add(S.sparks);
  for (var j = 0; j < 16; j++){                   // soft smoke puffs
    var m = new THREE.SpriteMaterial({ map:softGlow, color:0x67799c,
      transparent:true, opacity:0, depthWrite:false });
    var puff = new THREE.Sprite(m);
    puff.userData = { ph:j / 16, drift:rr(.5,1), wob:rr(0,6.28) };
    S.smoke.push(puff); scene.add(puff);
  }
}

/* ------------- Step 7 · kettle on tripod + guitar ------------- */
function makeGuitar(){
  var g = new THREE.Group();
  var shape = new THREE.Shape();                  // classic guitar outline
  shape.moveTo(0, -.62);
  shape.bezierCurveTo(.5, -.62, .56, -.18, .38, .02);
  shape.bezierCurveTo(.26, .16, .3, .3, .34, .44);
  shape.bezierCurveTo(.38, .62, .2, .74, 0, .74);
  shape.bezierCurveTo(-.2, .74, -.38, .62, -.34, .44);
  shape.bezierCurveTo(-.3, .3, -.26, .16, -.38, .02);
  shape.bezierCurveTo(-.56, -.18, -.5, -.62, 0, -.62);
  var bodyGeo = new THREE.ExtrudeGeometry(shape,
    { depth:.17, bevelEnabled:true, bevelThickness:.03,
      bevelSize:.03, bevelSegments:2, curveSegments:20 });
  var body = new THREE.Mesh(bodyGeo,
    std(0xd98e46, { flatShading:false, roughness:.55, emissive:0x1c0d02, emissiveIntensity:.6 }));
  body.castShadow = true; g.add(body);
  var hole = new THREE.Mesh(new THREE.CircleGeometry(.155, 24),
    std(0x1c1008, { flatShading:false }));
  hole.position.set(0, .3, .215); g.add(hole);
  var ring = new THREE.Mesh(new THREE.RingGeometry(.155,.19,24),
    std(0x8a4f22, { flatShading:false, side:THREE.DoubleSide }));
  ring.position.set(0, .3, .216); g.add(ring);
  var bridge = new THREE.Mesh(new THREE.BoxGeometry(.34,.06,.04),
    std(0x3a2412));
  bridge.position.set(0, -.22, .22); g.add(bridge);
  var neck = new THREE.Mesh(new THREE.BoxGeometry(.15,1.05,.07),
    std(0x6b4226));
  neck.position.set(0, 1.18, .1); neck.castShadow = true; g.add(neck);
  var fret = new THREE.Mesh(new THREE.BoxGeometry(.13,1.0,.02),
    std(0x2e1c10));
  fret.position.set(0, 1.18, .145); g.add(fret);
  var head = new THREE.Mesh(new THREE.BoxGeometry(.19,.34,.07),
    std(0x54331c));
  head.position.set(0, 1.86, .09); head.rotation.x = -.22; g.add(head);
  for (var s2 = 0; s2 < 4; s2++){                 // strings
    var str = new THREE.Mesh(new THREE.BoxGeometry(.008,2.0,.006),
      std(0xe8e2d0, { flatShading:false }));
    str.position.set(-.045 + s2 * .03, .78, .235); g.add(str);
  }
  return g;
}
function stepKettleGuitar(){
  var tripod = new THREE.Group();
  for (var i = 0; i < 3; i++){                    // three leaning poles
    var a = i / 3 * Math.PI * 2 + .5;
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,3.1,7),
      std(0x4c3420));
    pole.position.set(Math.cos(a) * .72, 1.42, Math.sin(a) * .72);
    pole.rotation.z = Math.cos(a) * .47;
    pole.rotation.x = -Math.sin(a) * .47;
    pole.castShadow = true; tripod.add(pole);
  }
  var chain = new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.75,5),
    std(0x777d8a, { metalness:.7, roughness:.4 }));
  chain.position.y = 2.45; tripod.add(chain);
  var kettle = new THREE.Group();                 // hanging kettle
  var pot = new THREE.Mesh(new THREE.SphereGeometry(.34, 20, 14),
    std(0x626d7e, { flatShading:false, metalness:.6, roughness:.32, emissive:0x201006, emissiveIntensity:.5 }));
  pot.scale.y = .82; pot.castShadow = true; kettle.add(pot);
  var lid = new THREE.Mesh(new THREE.CylinderGeometry(.2,.26,.1,16),
    std(0x2e343e, { flatShading:false, metalness:.6, roughness:.4 }));
  lid.position.y = .26; kettle.add(lid);
  var knob = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8),
    std(0x1c1f26));
  knob.position.y = .35; kettle.add(knob);
  var spout = new THREE.Mesh(new THREE.CylinderGeometry(.045,.085,.42,10),
    std(0x3d4450, { flatShading:false, metalness:.65, roughness:.35 }));
  spout.position.set(.36, .14, 0); spout.rotation.z = -.85; kettle.add(spout);
  var handle = new THREE.Mesh(new THREE.TorusGeometry(.3,.028,8,20,Math.PI),
    std(0x22262e, { flatShading:false }));
  handle.position.y = .18; kettle.add(handle);
  kettle.position.set(0, 1.78, 0);
  tripod.add(kettle); S.kettle = kettle;
  tripod.position.copy(FIRE);
  reg(tripod, 13.0, 14.4, 'grow');
  for (var st = 0; st < 6; st++){                 // kettle steam wisps
    var sm = new THREE.SpriteMaterial({ map:softGlow, color:0xdfe9f5,
      transparent:true, opacity:0, depthWrite:false });
    var wisp = new THREE.Sprite(sm);
    wisp.userData = { ph:st / 6 };
    S.steam.push(wisp); scene.add(wisp);
  }
  var guitar = makeGuitar();                      // leaning on the log seat
  guitar.position.set(2.55, .68, 2.15);
  guitar.rotation.set(-.32, -.55, .12);
  guitar.scale.setScalar(.92);
  reg(guitar, 13.7, 15.0, 'pop');
  var mug = new THREE.Group();                    // enamel mug on the log
  var cup = new THREE.Mesh(new THREE.CylinderGeometry(.09,.075,.17,14,1,true),
    std(0xc23b2e, { side:THREE.DoubleSide, flatShading:false }));
  var tea = new THREE.Mesh(new THREE.CircleGeometry(.082, 14),
    std(0x5a3418, { flatShading:false }));
  tea.rotation.x = -Math.PI / 2; tea.position.y = .07;
  var ear = new THREE.Mesh(new THREE.TorusGeometry(.055,.014,6,14,Math.PI),
    std(0xc23b2e));
  ear.position.x = .095; ear.rotation.z = -Math.PI / 2;
  mug.add(cup, tea, ear);
  mug.position.set(-1.55, .63, 2.35);
  reg(mug, 14.3, 15.2, 'pop');
  var pack = new THREE.Group();                   // backpack by the tent
  var sack = new THREE.Mesh(new THREE.SphereGeometry(.42, 14, 12),
    std(0x2e6b6b, { flatShading:false }));
  sack.scale.set(1, 1.25, .72); sack.position.y = .5;
  sack.castShadow = true; pack.add(sack);
  var pocket = new THREE.Mesh(new THREE.SphereGeometry(.26, 12, 10),
    std(0x245656, { flatShading:false }));
  pocket.scale.set(1, 1.1, .6); pocket.position.set(0, .42, .3); pack.add(pocket);
  var roll = new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,.72,12),
    std(0xd9a03c));
  roll.rotation.z = Math.PI / 2; roll.position.y = 1.06; pack.add(roll);
  pack.position.set(-1.7, 0, -.4); pack.rotation.y = .7;
  reg(pack, 14.0, 15.1, 'grow');
}

/* ------------- Step 8 · stars brighten, fireflies ------------- */
function stepStarsFireflies(){
  for (var i = 0; i < 14; i++){                   // a few fireflies
    var f = glowSprite(fireflyGlow, .42, 0);
    f.userData = { cx:rr(-5.5,5.5), cy:rr(.5,2.6), cz:rr(-4,2.5),
      rx:rr(.6,1.6), rz:rr(.4,1), sp:rr(.25,.5), ph:rr(0,6.28),
      blink:rr(1.6,2.8) };
    if (Math.abs(f.userData.cx - FIRE.x) < 1.6) f.userData.cx += 2.6;
    S.fireflies.push(f); scene.add(f);
  }
  var owl = new THREE.Group();                    // owl on a pine branch
  var bodyO = new THREE.Mesh(new THREE.SphereGeometry(.21, 14, 12),
    std(0x5d4a36, { flatShading:false }));
  bodyO.scale.y = 1.25; owl.add(bodyO);
  var belly = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 10),
    std(0xcbb493, { flatShading:false }));
  belly.scale.set(1, 1.3, .6); belly.position.set(0, -.06, .12); owl.add(belly);
  [-1, 1].forEach(function(side){
    var eye = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8),
      new THREE.MeshStandardMaterial({ color:0x1a1208,
        emissive:0xffc44d, emissiveIntensity:1.4 }));
    eye.position.set(side * .085, .13, .17); owl.add(eye);
    var tuft = new THREE.Mesh(new THREE.ConeGeometry(.05,.16,6),
      std(0x5d4a36));
    tuft.position.set(side * .12, .3, 0); tuft.rotation.z = -side * .35;
    owl.add(tuft);
  });
  var branch = new THREE.Mesh(new THREE.CylinderGeometry(.05,.07,1.7,7),
    std(0x3a281a));
  branch.rotation.z = Math.PI / 2 - .12; branch.position.y = -.32;
  owl.add(branch);
  owl.position.set(5.65, 4.05, -2.2); owl.rotation.y = -.45; owl.scale.setScalar(1.35);
  reg(owl, 15.6, 16.8, 'pop'); S.owl = owl;
  S.shoot = glowSprite(softGlow, 1.6, 0);         // shooting star (in loop)
  S.shoot.scale.set(2.6, .32, 1);
  S.shoot.material.rotation = -.6;
  scene.add(S.shoot);
}

/* ------------- Step 9 · the living loop ------------- */
function stepLoop(){
  S.loop = function(t, anim){
    var flick = .82 + .18 * Math.sin(anim * 11) * Math.sin(anim * 5.3 + 1.7)
              + .1 * Math.sin(anim * 23 + .6);
    S.flames.visible = S.ignite > .01;
    S.flameMats.forEach(function(m){
      m.uniforms.uTime.value = anim;
      m.uniforms.uIgnite.value = S.ignite;
    });
    S.flames.scale.set(1, .35 + .65 * S.ignite, 1);
    S.fireLight.intensity = 60 * S.ignite * flick;
    S.fireGlow.material.opacity = .75 * S.ignite * flick;
    S.lightPool.material.opacity = .34 * S.ignite * flick;
    S.embers.forEach(function(m, i){
      m.emissiveIntensity = S.ignite *
        (1.5 + Math.sin(anim * 2.4 + i * 1.7) * .9);
    });
    S.doorMat.emissiveIntensity = 1.9 * S.tentP *
      (.9 + .1 * Math.sin(anim * 1.8));
    S.tentGlowSprite.material.opacity = .55 * S.tentP;
    if (S.lantern){
      S.lantern.rotation.z = Math.sin(anim * 1.15) * .09;   // gentle sway
      S.lanternGlow.material.opacity = .7 + .12 * Math.sin(anim * 7.3);
      S.lanternLight.intensity = 5.5 + Math.sin(anim * 7.3) * .8;
    }
    if (S.kettle) S.kettle.rotation.z = Math.sin(anim * .9) * .035;
    S.sparks.visible = S.sparkOn > .01;
    if (S.sparks.visible){
      for (var i = 0; i < S.sparkCount; i++){
        var sd = S.sparkSeed[i];
        var life = (anim * sd.sp * .32 + sd.ph) % 1;
        var y = .8 + life * sd.h;
        var spread = sd.d * (1 - life * .5);
        S.sparkPos[i*3] = Math.cos(sd.a + anim * .4) * spread
          + Math.sin(anim * sd.sway + sd.ph * 9) * .16 * life
          + life * life * .55;                    // drift with the breeze
        S.sparkPos[i*3+1] = y;
        S.sparkPos[i*3+2] = Math.sin(sd.a + anim * .4) * spread;
        var b = Math.pow(1 - life, 1.6) * S.sparkOn *
          (.65 + .35 * Math.sin(anim * 17 + sd.ph * 40));
        S.sparkCol[i*3] = b * 1.6; S.sparkCol[i*3+1] = b * .72;
        S.sparkCol[i*3+2] = b * .2;
      }
      S.sparkGeo.attributes.position.needsUpdate = true;
      S.sparkGeo.attributes.color.needsUpdate = true;
      S.sparkGeo.setDrawRange(0, Math.floor(S.sparkCount * quality.frac));
    }
    S.smoke.forEach(function(puff){               // smoke climbs + drifts
      var u = puff.userData;
      var life = (anim * .085 + u.ph) % 1;
      puff.position.set(
        FIRE.x + Math.sin(anim * .5 + u.wob) * .55 * life + life * 2.6,
        2.5 + life * 4.4,
        FIRE.z - life * .8);
      var sc = .8 + life * 2.6;
      puff.scale.set(sc, sc, 1);
      puff.material.opacity = .075 * Math.sin(life * Math.PI) * S.smokeOn;
      puff.material.rotation = anim * .05 * u.drift + u.wob;
    });
    S.steam.forEach(function(wisp){               // kettle steam
      var life = (anim * .4 + wisp.userData.ph) % 1;
      wisp.position.set(FIRE.x + .52 + Math.sin(anim * 3 + life * 6) * .07,
        2.15 + life * .85, FIRE.z);
      var sc = .22 + life * .5;
      wisp.scale.set(sc, sc, 1);
      wisp.material.opacity = .3 * Math.sin(life * Math.PI) * S.sparkOn;
    });
    S.fireflies.forEach(function(f){              // wandering blinks
      var u = f.userData, a = anim * u.sp + u.ph;
      f.position.set(u.cx + Math.sin(a) * u.rx,
        u.cy + Math.sin(anim * .9 + u.ph) * .3,
        u.cz + Math.sin(a * .8 + 1.2) * u.rz);
      var blink = Math.pow(Math.max(0,
        Math.sin(anim * u.blink + u.ph * 3)), 6);
      f.material.opacity = blink * .95 * S.starP;
    });
    if (S.owl) S.owl.rotation.y = Math.sin(anim * .35) * .5;
    var shootCycle = (anim % 9);                  // a wish every 9 s
    if (shootCycle < 1.1 && S.starP > .5){
      var sp = shootCycle / 1.1;
      S.shoot.position.set(-7 + sp * 11, 11.5 - sp * 4.4, -33);
      S.shoot.material.opacity = Math.sin(sp * Math.PI) * .9;
    } else S.shoot.material.opacity = 0;
    S.starMat.opacity = .28 + .72 * S.starP;
    S.skyMat.uniforms.uStars.value = S.starP;
  };
}

var STEPS = [
  { title:'1 · night sky + milky way', t0:0.0,  t1:2.2,  fn:stepNightSky },
  { title:'2 · pines + clearing',      t0:2.2,  t1:4.6,  fn:stepPinesClearing },
  { title:'3 · tent, warm glow',       t0:4.6,  t1:6.8,  fn:stepTent },
  { title:'4 · fire pit + logs',       t0:6.8,  t1:8.8,  fn:stepFirePit },
  { title:'5 · flames ignite',         t0:8.8,  t1:11.0, fn:stepFlames },
  { title:'6 · sparks + smoke',        t0:11.0, t1:13.0, fn:stepSparksSmoke },
  { title:'7 · kettle + guitar',       t0:13.0, t1:15.0, fn:stepKettleGuitar },
  { title:'8 · stars + fireflies',     t0:15.0, t1:17.8, fn:stepStarsFireflies },
  { title:'9 · the living loop',       t0:17.8, t1:20.8, fn:stepLoop }
];
STEPS[1].src = makePine.toString() + '\n' + stepPinesClearing.toString();
STEPS[4].src = flameMaterial.toString() + '\n' + stepFlames.toString();
STEPS[6].src = makeGuitar.toString() + '\n' + stepKettleGuitar.toString();
STEPS.forEach(function(s){ if (!s.src) s.src = s.fn.toString(); s.fn(); });

var buildT = TOTAL, animT = 0, playing = false, mode = 'preview';
var quality = { level:0, frac:1 };
function applyTimeline(t){
  born.forEach(function(b){
    var raw = clamp01((t - b.t0) / (b.t1 - b.t0)), p = ease(raw);
    b.obj.visible = p > 0;
    if (!b.obj.visible) return;
    if (b.mode === 'grow'){
      b.obj.scale.set(b.sx * (0.55 + 0.45 * p),
        b.sy * Math.max(p, .001), b.sz * (0.55 + 0.45 * p));
    } else if (b.mode === 'pop'){
      var q = Math.max(easeBack(raw), .001);
      b.obj.scale.set(b.sx * q, b.sy * q, b.sz * q);
    } else if (b.mode === 'rise'){ b.obj.position.y = b.y - (1 - p) * .8; }
    if (b.mode !== 'pop')
      b.mats.forEach(function(m, i){ m.opacity = b.op[i] * p; });
  });
  S.skyMat.uniforms.uReveal.value = ease(clamp01(t / 2.0));
  S.tentP = ease(clamp01((t - 5.4) / 1.2));
  S.ignite = ease(clamp01((t - 8.8) / 1.7));
  S.sparkOn = clamp01((t - 11.0) / 1.2) * S.ignite;
  S.smokeOn = clamp01((t - 11.4) / 1.4) * S.ignite;
  S.starP = ease(clamp01((t - 15.0) / 2.4));
  document.getElementById('barFill').style.width =
    (clamp01(t / TOTAL) * 100) + '%';
}

/* code panel: genuine source typed in sync, scrolling up */
var codeEl = document.getElementById('code');
var stepTitleEl = document.getElementById('stepTitle');
function esc(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;'); }
function highlight(line){
  return esc(line)
    .replace(/(\/\/.*)$/, '<span class="c">$1</span>')
    .replace(/('[^']*')/g, '<span class="s">$1</span>')
    .replace(/\b(var|function|return|for|if|else|new|true|false)\b/g,
      '<span class="k">$1</span>')
    .replace(/\b(\d+\.?\d*)\b/g, '<span class="n">$1</span>');
}
var lastCodeKey = '';
function renderCode(t){
  if (mode !== 'reel') return;
  var idx = 0;
  for (var i = 0; i < STEPS.length; i++) if (t >= STEPS[i].t0) idx = i;
  var step = STEPS[idx];
  var p = clamp01((t - step.t0) / (step.t1 - step.t0));
  var chars = Math.floor(step.src.length *
    (idx === STEPS.length - 1 ? Math.min(p * 1.6, 1) : p));
  var key = idx + ':' + chars;
  if (key === lastCodeKey) return; lastCodeKey = key;
  stepTitleEl.textContent = step.title;
  var lines = step.src.slice(0, chars).split('\n');
  codeEl.innerHTML = lines.map(function(l, i){
    return '<span class="ln' + (i === lines.length - 1 ? ' cur' : '') + '">' +
      (highlight(l) || ' ') +
      (i === lines.length - 1 ? '<span id="cursor"></span>' : '') + '</span>';
  }).join('');
  var lineH = parseFloat(getComputedStyle(codeEl).lineHeight) || 21;
  var maxLines = Math.max(4, Math.floor(codeEl.clientHeight / lineH));
  var start = Math.max(0, lines.length - maxLines);
  codeEl.style.paddingTop = (10 - start * lineH) + 'px';
}

var btnP = document.getElementById('btnPreview');
var btnR = document.getElementById('btnReel');
function setMode(m, replay){
  mode = m; document.body.classList.toggle('reel', m === 'reel');
  btnP.classList.toggle('on', m === 'preview');
  btnR.classList.toggle('on', m === 'reel');
  lastCodeKey = '';
  if (replay){ buildT = 0; playing = true; }
  else if (m === 'preview'){ buildT = TOTAL; playing = false; }
  resize();
}
btnP.onclick = function(){ setMode('preview'); };
btnR.onclick = function(){ setMode('reel', true); };
document.getElementById('btnReplay').onclick = function(){
  buildT = 0; playing = true; lastCodeKey = '';
};
function resize(){
  var w = visual.clientWidth, h = visual.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  var fit = camera.aspect >= .9 ? 1 : Math.pow(.9 / camera.aspect, .85);
  camera.position.set(0, 3.3 * Math.min(fit, 1.25), 13.2 * fit);
  camera.lookAt(0, 2.35, -2);
  camera.updateProjectionMatrix();
  lastCodeKey = '';
}
window.addEventListener('resize', resize);

var fpsEl = document.getElementById('fps');
var frames = 0, fpsClock = 0, slowTime = 0;
function adapt(dt){
  frames++; fpsClock += dt;
  if (fpsClock >= .5){
    var fps = Math.round(frames / fpsClock);
    fpsEl.textContent = fps + ' fps' +
      (quality.level ? ' · q' + (3 - quality.level) : '');
    frames = 0; fpsClock = 0;
    if (fps < 42 && quality.level < 2) slowTime += .5; else slowTime = 0;
    if (slowTime >= 1.5){
      quality.level++; slowTime = 0;
      renderer.setPixelRatio(quality.level === 1 ? 1.25 : 1);
      quality.frac = quality.level === 1 ? .65 : .4;
      renderer.shadowMap.enabled = quality.level < 2;
      scene.traverse(function(o){
        if (o.material) o.material.needsUpdate = true; });
      resize();
    }
  }
}

var last = performance.now();
function frame(now){
  requestAnimationFrame(frame);
  if (CAPTURE) return;   // capture renders via __seek only
  var dt = Math.min((now - last) / 1000, .05); last = now;
  if (playing){ buildT += dt;
    if (buildT >= TOTAL){ buildT = TOTAL; playing = false; } }
  animT += dt;
  applyTimeline(buildT);
  S.loop(buildT, animT);
  renderCode(buildT);
  adapt(dt);
  renderer.render(scene, camera);
}
resize(); applyTimeline(buildT);
requestAnimationFrame(frame);

var q = new URLSearchParams(location.search);
if (q.get('capture') === '1'){ quality.level = 0; quality.frac = 1;
  renderer.setPixelRatio(1); adapt = function(){}; resize(); }
if (q.get('clean') === '1')
  document.getElementById('hud').style.display = 'none';
if (q.get('mode') === 'reel') setMode('reel', q.get('autoplay') === '1');
if (q.get('t') !== null){ buildT = parseFloat(q.get('t')); playing = false; }
window.__seek = function(t){
  buildT = t; animT = t; playing = false;
  applyTimeline(t); S.loop(t, t); renderCode(t);
  renderer.render(scene, camera);
};
window.__ready = true;
