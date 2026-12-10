/* ============================================================
   센텀르엘 3D 단지 뷰 (매물콕)
   실제 좌표(35.185951, 129.118999) 기준 로컬 미터 좌표계
     x = 동쪽, z = 남쪽, y = 위
   - 101~106동 단지 모델 + OSM 주변 건물 + 위성 지면 + 일조·그림자
   ============================================================ */
(function () {
'use strict';

var $ = function (id) { return document.getElementById(id); };
var BOARD = window.CENTUM_BOARD || { units: [], area: {}, meta: {} };
var CFG = window.CENTUM_CONFIG || {};

/* ---------- 수학 도구 ---------- */
var PI = Math.PI, D2R = PI / 180, R2D = 180 / PI;
function rad(d) { return d * D2R; }
function deg(r) { return r * R2D; }
function hdir(h) { return { x: Math.sin(rad(h)), z: -Math.cos(rad(h)) }; }
function hdgOf(x, z) { return (deg(Math.atan2(x, -z)) + 360) % 360; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function fmtWon(n) {
  if (!n) return '–';
  var eok = Math.round(n / 100000000 * 100) / 100;
  return (eok % 1 === 0 ? eok.toFixed(0) : eok.toFixed(2).replace(/0$/, '')) + '억';
}
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
  });
}

/* ============================================================
   1. 단지 배치 (단지배치도 · 동호수배치표 기준)
   ============================================================ */
var DONG = [
  { id: 101, x: -31.5, z:   78.5, rot: 205, floors: 67, ref: [19, 47] },
  { id: 102, x: -49.5, z:   25.8, rot: 205, floors: 67, ref: [19, 47] },
  { id: 103, x: -68.6, z:  -26.8, rot: 205, floors: 67, ref: [19, 47] },
  { id: 104, x: -85.3, z:  -73.6, rot: 205, floors: 49, ref: [19] },
  { id: 105, x:  18.5, z:  -33.6, rot: 220, floors: 67, ref: [19, 47] },
  { id: 106, x:  34.6, z:   71.5, rot: 150, floors: 67, ref: [19, 47] }
];
var DONG_BY_ID = {};
DONG.forEach(function (d) { DONG_BY_ID[d.id] = d; });

var LINE_TYPE = {
  101: { 1: '154', 2: '154', 3: '125A', 4: '104B', 5: '104A', 6: '125A' },
  102: { 1: '154', 2: '154', 3: '125A', 4: '104B', 5: '104A', 6: '125D' },
  103: { 1: '154', 2: '154', 3: '125A', 4: '104B', 5: '104A', 6: '125A' },
  104: { 1: '154', 2: '154', 3: '125B', 4: '104C', 5: '104D', 6: '125C' },
  105: { 1: '154', 2: '154', 3: '125A', 4: '84',   5: '104A', 6: '125A' },
  106: { 1: '154', 2: '154', 3: '125A', 4: '104C', 5: '104B', 6: '125A' }
};
var AREA = BOARD.area || {};

var WINGS = [
  { key: 'A', off:    0, len: 20, wid: 12.6, lines: [1, 2] },
  { key: 'B', off:  -90, len: 13, wid: 11.4, lines: [6] },
  { key: 'C', off:  135, len: 13, wid: 11.4, lines: [3] },
  { key: 'D', off:  180, len: 12, wid: 11.0, lines: [4] },
  { key: 'E', off: -135, len: 11, wid: 10.6, lines: [5] }
];
var CORE = 17, CORE_HALF = CORE / 2;
var F_H = 3.6, PODIUM_FLOORS = 4, PODIUM_H = 17.2;
var SITE = { x: -32, z: 6 };

function floorY(f) {                      /* 해당 층 바닥 높이 */
  if (f <= PODIUM_FLOORS) return (f - 1) * (PODIUM_H / PODIUM_FLOORS);
  return PODIUM_H + (f - 5) * F_H;
}
function topY(d) { return floorY(d.floors) + F_H; }

function wingAngles(d) {
  var a = WINGS.map(function (w) { return (d.rot + w.off + 360) % 360; });
  return a;
}
/* 날개의 조망 방향 = 이 날개가 접한 두 개의 '열린 틈' 중 넓고 수영강 쪽인 쪽의 중앙 */
function viewFor(d, wingIdx) {
  var angs = wingAngles(d);
  var sorted = angs.slice().sort(function (a, b) { return a - b; });
  var gaps = [];
  for (var i = 0; i < sorted.length; i++) {
    var a = sorted[i], b = sorted[(i + 1) % sorted.length];
    var w = (b - a + 360) % 360;
    if (w <= 0) continue;
    gaps.push({ a: a, b: b, w: w, c: (a + w / 2) % 360 });
  }
  var self = angs[wingIdx];
  var mine = gaps.filter(function (g) { return Math.abs((self - g.a + 360) % 360) < 0.01 || Math.abs((self - g.b + 360) % 360) < 0.01; });
  if (!mine.length) mine = gaps;
  var angd = function (a, b) { var t = Math.abs(a - b) % 360; return t > 180 ? 360 - t : t; };
  mine.sort(function (p, q) {
    if (Math.abs(p.w - q.w) > 1) return q.w - p.w;
    return angd(p.c, 270) - angd(q.c, 270);
  });
  return mine[0].c;
}
function unitGeom(dongId, line) {
  var d = DONG_BY_ID[dongId];
  if (!d) return null;
  var idx = -1;
  WINGS.forEach(function (w, i) { if (w.lines.indexOf(line) >= 0) idx = i; });
  if (idx < 0) return null;
  var wing = WINGS[idx];
  var h = (d.rot + wing.off + 360) % 360;
  var ax = hdir(h);
  var view = viewFor(d, idx);
  var t = 0.5;
  if (wing.lines.length > 1) t = line === wing.lines[0] ? 0.82 : 0.4;
  else t = 0.62;
  var along = CORE_HALF + wing.len * t;
  return {
    dong: d, wing: wing, hdg: h, axis: ax, view: view, along: along,
    cx: d.x + ax.x * along, cz: d.z + ax.z * along, width: wing.wid
  };
}

/* ============================================================
   2. 3D 기본
   ============================================================ */
var canvas = $('view');
var renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  $('loading').innerHTML = '<div class="err">이 브라우저에서는 3D 화면을 열 수 없습니다.<br>엣지·사파리 최신 버전에서 다시 열어 주세요.</div>';
  return;
}
var IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 901;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.documentElement.style.setProperty('--vh', window.innerHeight + 'px');

var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 3, 20000);
var world = new THREE.Group();
scene.add(world);

/* ---------- 하늘 ---------- */
var skyUni = {
  top:    { value: new THREE.Color(0x5d90bf) },
  mid:    { value: new THREE.Color(0xb6cfe0) },
  bot:    { value: new THREE.Color(0xdfe8ec) },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  sunCol: { value: new THREE.Color(0xfff2d6) },
  glow:   { value: 0.6 }
};
var sky = new THREE.Mesh(
  new THREE.SphereGeometry(9000, 32, 18),
  new THREE.ShaderMaterial({
    uniforms: skyUni, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: [
      'varying vec3 vP;',
      'void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 top; uniform vec3 mid; uniform vec3 bot;',
      'uniform vec3 sunDir; uniform vec3 sunCol; uniform float glow;',
      'varying vec3 vP;',
      'void main(){',
      '  float h = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);',
      '  vec3 c = mix(bot, mid, smoothstep(0.42, 0.62, h));',
      '  c = mix(c, top, smoothstep(0.60, 1.0, h));',
      '  float d = max(dot(normalize(vP), normalize(sunDir)), 0.0);',
      '  c += sunCol * pow(d, 120.0) * 1.1 * glow;',
      '  c += sunCol * pow(d, 9.0) * 0.18 * glow;',
      '  gl_FragColor = vec4(c, 1.0);',
      '}'
    ].join('\n')
  })
);
sky.frustumCulled = false;
scene.add(sky);
scene.fog = new THREE.FogExp2(0xcfdde6, 0.00020);

/* ---------- 빛 ---------- */
var hemi = new THREE.HemisphereLight(0xdcecff, 0x5a5646, 0.62);
scene.add(hemi);
var sun = new THREE.DirectionalLight(0xfff3dc, 2.0);
sun.castShadow = true;
sun.shadow.mapSize.set(IS_MOBILE ? 1536 : 2048, IS_MOBILE ? 1536 : 2048);
var sc = sun.shadow.camera;
sc.left = -340; sc.right = 340; sc.top = 340; sc.bottom = -340; sc.near = 1; sc.far = 2600;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 3.0;
sun.target.position.set(SITE.x, 0, SITE.z);
scene.add(sun);
scene.add(sun.target);
scene.add(new THREE.AmbientLight(0xa9c3da, 0.16));

/* ============================================================
   3. 지면 · 주변 도시
   ============================================================ */
var cityGroup = new THREE.Group();
world.add(cityGroup);

function addGroundPlane(m, y, order) {
  var tex = new THREE.TextureLoader().load(m.file + '?v=3');
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  var mat = new THREE.MeshLambertMaterial({
    map: tex, transparent: true, depthWrite: false, emissive: new THREE.Color(0x0a1014)
  });
  var mesh = new THREE.Mesh(new THREE.PlaneGeometry(m.width, m.width), mat);
  mesh.rotation.x = -PI / 2;
  mesh.position.set(m.left + m.width / 2, y, m.top + m.width / 2);
  mesh.receiveShadow = true;
  mesh.renderOrder = order;
  world.add(mesh);
}
function loadGround() {
  return fetch('3d-ground.json?v=3', { cache: 'force-cache' })
    .then(function (r) { return r.json(); })
    .then(function (m) {
      addGroundPlane(m.near, 1.35, -2);
      addGroundPlane(m.mid, 0.70, -3);
      var far = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000),
        new THREE.MeshLambertMaterial({ color: 0x8e9a90 }));
      far.rotation.x = -PI / 2; far.position.y = 0.02; far.renderOrder = -4;
      far.receiveShadow = true;
      world.add(far);
    }).catch(function () {
      var far = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000),
        new THREE.MeshLambertMaterial({ color: 0x8e9a90 }));
      far.rotation.x = -PI / 2; world.add(far);
    });
}

function signedArea(pts) {
  var s = 0;
  for (var i = 0; i < pts.length; i++) {
    var a = pts[i], b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}
function cityTex() {
  var W = 64, H = 64;
  var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  var g = cv.getContext('2d');
  g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, W, H);
  /* 창 한 칸 (3.5m x 3.2m 타일) */
  var grd = g.createLinearGradient(0, 18, 0, 50);
  grd.addColorStop(0, '#7d94a3'); grd.addColorStop(0.5, '#b7ccd8'); grd.addColorStop(1, '#7d94a3');
  g.fillStyle = grd; g.fillRect(6, 18, 52, 32);
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, 0, W, 10);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, W, 3);
  g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, 12, W, 4);
  var t = new THREE.CanvasTexture(cv);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
var CITY_TEX = null;

function buildCity(env) {
  CITY_TEX = cityTex();
  var pos = [], col = [], nor = [], uvs = [];
  var c = new THREE.Color();
  function tri(p1, p2, p3, n, cl, uv1, uv2, uv3) {
    pos.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    for (var k = 0; k < 3; k++) { nor.push(n[0], n[1], n[2]); col.push(cl.r, cl.g, cl.b); }
    uvs.push(uv1[0], uv1[1], uv2[0], uv2[1], uv3[0], uv3[1]);
  }
  (env.buildings || []).forEach(function (b) {
    var pts = b.p;
    if (!pts || pts.length < 3) return;
    var h = Math.max(3, Math.min(260, b.h || 10));
    var cenX = 0, cenZ = 0, i;
    for (i = 0; i < pts.length; i++) { cenX += pts[i][0]; cenZ += pts[i][1]; }
    cenX /= pts.length; cenZ /= pts.length;
    var sa = signedArea(pts);
    var t = clamp(h / 90, 0, 1);
    var k = b.k || 'yes';
    if (k === 'apartments') c.setRGB(0.92 - 0.04 * t, 0.90 - 0.04 * t, 0.86 - 0.03 * t);
    else if (k === 'house' || k === 'residential' || k === 'detached') c.setRGB(0.80 - 0.05 * t, 0.75 - 0.05 * t, 0.70 - 0.04 * t);
    else if (k === 'commercial' || k === 'retail' || k === 'office') c.setRGB(0.78 - 0.06 * t, 0.80 - 0.06 * t, 0.81 - 0.05 * t);
    else if (k === 'school' || k === 'university') c.setRGB(0.86, 0.84, 0.76);
    else if (k === 'industrial' || k === 'warehouse') c.setRGB(0.74, 0.74, 0.74);
    else c.setRGB(0.84 - 0.08 * t, 0.82 - 0.07 * t, 0.78 - 0.05 * t);
    var jitter = ((Math.round(pts[0][0]) * 7 + Math.round(pts[0][1]) * 13) % 19) / 19;
    c.offsetHSL(0.015 * (jitter - 0.5), 0.03 * jitter, (jitter - 0.5) * 0.06);
    var vRep = Math.max(1, Math.round(h / 3.2));
    for (i = 0; i < pts.length; i++) {
      var A = pts[i], B = pts[(i + 1) % pts.length];
      var dx = B[0] - A[0], dz = B[1] - A[1];
      var len = Math.sqrt(dx * dx + dz * dz);
      if (len < 0.5) continue;
      var nx = dz / len, nz = -dx / len;
      if (sa < 0) { nx = -nx; nz = -nz; }
      var mx = (A[0] + B[0]) / 2 - cenX, mz = (A[1] + B[1]) / 2 - cenZ;
      if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
      var n = [nx, 0, nz];
      var shade = 0.90 + 0.10 * Math.abs(nz);
      var cc = c.clone().multiplyScalar(shade);
      var hRep = Math.max(1, Math.round(len / 3.5));
      tri([A[0], 0, A[1]], [A[0], h, A[1]], [B[0], h, B[1]], n, cc, [0, 0], [0, vRep], [hRep, vRep]);
      tri([A[0], 0, A[1]], [B[0], h, B[1]], [B[0], 0, B[1]], n, cc, [0, 0], [hRep, vRep], [hRep, 0]);
    }
    var roofC = c.clone().multiplyScalar(1.0);
    for (i = 1; i < pts.length - 1; i++) {
      tri([cenX, h, cenZ], [pts[i][0], h, pts[i][1]], [pts[i + 1][0], h, pts[i + 1][1]], [0, 1, 0], roofC,
        [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]);
    }
  });
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  var mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: CITY_TEX }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  cityGroup.add(mesh);

  var watMat = new THREE.MeshPhongMaterial({
    color: 0x2b5b68, specular: 0xb9dfe8, shininess: 110,
    transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide
  });
  (env.water || []).forEach(function (w) {
    if (!w.p || w.p.length < 3) return;
    var geo = new THREE.ShapeGeometry(new THREE.Shape(w.p.map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
    geo.rotateX(PI / 2);
    var m = new THREE.Mesh(geo, watMat);
    m.position.y = 0.42; m.renderOrder = -1;
    cityGroup.add(m);
  });
  var grMat = new THREE.MeshLambertMaterial({ color: 0x5d7a4e, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  (env.green || []).forEach(function (gn) {
    if (!gn.p || gn.p.length < 3) return;
    var geo = new THREE.ShapeGeometry(new THREE.Shape(gn.p.map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
    geo.rotateX(PI / 2);
    var m = new THREE.Mesh(geo, grMat);
    m.position.y = 0.46; m.renderOrder = -1;
    cityGroup.add(m);
  });
}

/* ============================================================
   4. 101~106동
   ============================================================ */
var complexGroup = new THREE.Group();
world.add(complexGroup);
var wingMeshes = [];
var labelDefs = [];

function facadeTex(kind) {
  var W = 256, H = 1024, rows = 4;
  var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  var g = cv.getContext('2d');
  var slab = kind === 'podium' ? '#cfc7b8' : '#f4f1ea';
  var glassA = kind === 'podium' ? '#33474f' : '#7e9dad';
  var glassB = kind === 'podium' ? '#5c7683' : '#c2d8e2';
  g.fillStyle = slab; g.fillRect(0, 0, W, H);
  for (var r = 0; r < rows; r++) {
    var y0 = r * (H / rows), band = (H / rows) * 0.30;
    var gy = y0 + band, gh = (H / rows) - band - 8;
    var grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, glassA); grd.addColorStop(0.45, glassB); grd.addColorStop(1, glassA);
    g.fillStyle = grd; g.fillRect(0, gy, W, gh);
    /* 발코니 난간 · 창틀 */
    g.fillStyle = 'rgba(252,252,248,0.55)';
    g.fillRect(0, gy, 8, gh);
    g.fillStyle = 'rgba(250,250,245,0.85)';
    g.fillRect(W * 0.5 - 4, gy, 8, gh);
    g.fillStyle = 'rgba(255,255,255,0.30)'; g.fillRect(0, gy, W, 4);
    /* 실내 어둔 틈 */
    g.fillStyle = 'rgba(30,44,54,0.25)'; g.fillRect(0, gy + gh * 0.55, W, 6);
    /* 슬라브 그림자 */
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, y0, W, 7);
    g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(0, y0 + 7, W, 5);
  }
  var t = new THREE.CanvasTexture(cv);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
var TEX = { tower: facadeTex('tower'), podium: facadeTex('podium') };

function facadeMat(kind, repX, repY, tint) {
  var map = TEX[kind].clone();
  map.needsUpdate = true;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  map.repeat.set(repX, repY);
  return new THREE.MeshStandardMaterial({ map: map, color: tint || 0xffffff, roughness: 0.68, metalness: 0.03 });
}

var MAT = {
  podium: new THREE.MeshStandardMaterial({ color: 0xd9d2c2, roughness: 0.8 }),
  podiumGlass: new THREE.MeshStandardMaterial({ color: 0x38505c, roughness: 0.3, metalness: 0.35 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x8e969c, roughness: 0.9 }),
  core: new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: 0.76 }),
  ref: new THREE.MeshStandardMaterial({ color: 0xf07a3c, emissive: new THREE.Color(0x4a1d05), emissiveIntensity: 0.5, roughness: 0.6 }),
  crown: new THREE.MeshStandardMaterial({ color: 0x415561, emissive: new THREE.Color(0x2a6b7d), emissiveIntensity: 0.25, roughness: 0.45, metalness: 0.3 })
};

function addBox(w, h, d, mat, x, y, z, ry, noShadow) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = !noShadow;
  m.receiveShadow = true;
  return m;
}

function buildSiteBase(sitePoly) {
  var pts = (sitePoly && sitePoly.length > 2) ? sitePoly : [
    [-137, -106], [-49, 139], [-25, 153], [126, 138], [100, -104], [-129, -120]
  ];
  var shape = new THREE.Shape(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
  var geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(PI / 2);
  var cv = document.createElement('canvas'); cv.width = cv.height = 64;
  var g = cv.getContext('2d');
  g.fillStyle = '#d6d0c2'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(120,112,98,0.20)'; g.lineWidth = 1;
  for (var i = 0; i < 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); }
  var tx = new THREE.CanvasTexture(cv);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.repeat.set(8, 8);
  var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x9d978a, map: tx, side: THREE.DoubleSide }));
  m.position.y = 0.62;
  m.receiveShadow = true;
  complexGroup.add(m);
}

function buildTower(d) {
  var g = new THREE.Group();
  var bodyH = (d.floors - PODIUM_FLOORS) * F_H;

  /* 저층부 1~3F · 4F 필로티 */
  WINGS.forEach(function (w) {
    var hh = (d.rot + w.off + 360) % 360;
    var ax = hdir(hh);
    var ry = PI - rad(hh);
    var len = w.len + 2.5, wid = w.wid + 2.5;
    var dist = CORE_HALF + len / 2 - 1.2;
    var cx = d.x + ax.x * dist, cz = d.z + ax.z * dist;
    g.add(addBox(wid, PODIUM_H * 0.78, len, MAT.podium, cx, PODIUM_H * 0.39, cz, ry));
    g.add(addBox(wid + 0.4, 4.2, len + 0.4, MAT.podiumGlass, cx, 2.3, cz, ry, true));
    g.add(addBox(wid + 0.6, 0.5, len + 0.6, MAT.roof, cx, PODIUM_H * 0.80, cz, ry, true));
  });
  g.add(addBox(CORE + 8, PODIUM_H * 0.78, CORE + 8, MAT.podium, d.x, PODIUM_H * 0.39, d.z, PI - rad(d.rot)));

  /* 5F~ 본체 */
  WINGS.forEach(function (w) {
    var hh = (d.rot + w.off + 360) % 360;
    var ax = hdir(hh);
    var ry = PI - rad(hh);
    var dist = CORE_HALF + w.len / 2;
    var cx = d.x + ax.x * dist, cz = d.z + ax.z * dist;
    var rows = Math.max(2, Math.round(bodyH / (F_H * 4)));
    var mLong = facadeMat('tower', Math.max(1.2, w.len / 3.6), rows, 0xf7f4ee);
    var mShort = facadeMat('tower', Math.max(1.2, w.wid / 3.6), rows, 0xf7f4ee);
    var mTop = new THREE.MeshStandardMaterial({ color: 0xdcd8cf, roughness: 0.9 });
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w.wid, bodyH, w.len), [mShort, mShort, mTop, mTop, mLong, mLong]);
    mesh.position.set(cx, PODIUM_H + bodyH / 2, cz);
    mesh.rotation.y = ry;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = { dong: d.id, wing: w.key, lines: w.lines, hdg: hh };
    g.add(mesh);
    wingMeshes.push(mesh);

    d.ref.forEach(function (f) {
      if (f > d.floors) return;
      var y = floorY(f) + F_H * 0.5;
      g.add(addBox(w.wid + 0.45, F_H * 1.02, w.len + 0.45, MAT.ref, cx, y, cz, ry, true));
    });
    g.add(addBox(w.wid + 0.4, 1.5, w.len + 0.4, MAT.roof, cx, PODIUM_H + bodyH + 0.75, cz, ry, true));
  });

  var core = addBox(CORE, bodyH, CORE, MAT.core, d.x, PODIUM_H + bodyH / 2, d.z, PI - rad(d.rot));
  core.userData = { dong: d.id, wing: 'core', lines: [] };
  g.add(core);

  var ty = topY(d);
  g.add(addBox(11, 6.2, 11, MAT.roof, d.x, ty + 3.1, d.z));
  g.add(addBox(CORE + 0.8, 4.0, CORE + 0.8, MAT.crown, d.x, ty + 2.0, d.z, PI - rad(d.rot)));
  complexGroup.add(g);

  labelDefs.push({ t: d.id + '동', x: d.x, y: ty + 14, z: d.z, cls: 'dong', dong: d.id });
}

/* ============================================================
   5. 라벨
   ============================================================ */
var labelEls = [];
function buildLabels() {
  var box = $('labels');
  box.innerHTML = '';
  labelEls = [];
  labelDefs.forEach(function (d) {
    var el = document.createElement('div');
    el.className = 'lbl ' + (d.cls || '');
    el.textContent = d.t;
    if (d.dong) el.addEventListener('click', function () { selectDong(d.dong, true); });
    box.appendChild(el);
    labelEls.push({ el: el, pos: new THREE.Vector3(d.x, d.y, d.z), land: !!d.land, dong: d.dong });
  });
}
var _v = new THREE.Vector3(), _rayDir = new THREE.Vector3();
var _ray = new THREE.Raycaster();
var _lc = 0, _occ = {};
function occluded(L) {
  _rayDir.copy(L.pos).sub(camera.position).normalize();
  _ray.set(camera.position, _rayDir);
  _ray.far = camera.position.distanceTo(L.pos) - 6;
  return _ray.intersectObjects(wingMeshes, false).length > 0;
}
function updateLabels() {
  var w = window.innerWidth, h = window.innerHeight;
  var doOcc = (++_lc % 20) === 0;
  for (var i = 0; i < labelEls.length; i++) {
    var L = labelEls[i];
    _v.copy(L.pos).project(camera);
    var vis = _v.z < 1 && _v.z > -1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    if (vis) {
      var dist = camera.position.distanceTo(L.pos);
      if (L.land && dist > 2400) vis = false;
      if (L.dong && dist > 2600) vis = false;
      if (vis && L.land && dist > 220) {
        if (doOcc) _occ[i] = occluded(L);
        if (_occ[i]) vis = false;
      }
    }
    if (!vis) { L.el.classList.add('hide'); continue; }
    L.el.classList.remove('hide');
    L.el.style.transform = 'translate(-50%,-50%) translate(' +
      ((_v.x * 0.5 + 0.5) * w).toFixed(1) + 'px,' + ((-_v.y * 0.5 + 0.5) * h).toFixed(1) + 'px)';
  }
}

/* ============================================================
   6. 카메라
   ============================================================ */
var V = {
  pos: new THREE.Vector3(-330, 380, 430),
  look: new THREE.Vector3(SITE.x, 42, SITE.z),
  dstPos: new THREE.Vector3(-330, 380, 430),
  dstLook: new THREE.Vector3(SITE.x, 42, SITE.z),
  inside: false, yaw: 0, pitch: 0,
  fov: 52, dstFov: 52, anim: null
};
camera.position.copy(V.pos);
camera.lookAt(V.look);

function applyCamera() {
  camera.position.copy(V.pos);
  camera.lookAt(V.look);
  if (Math.abs(camera.fov - V.fov) > 0.01) { camera.fov = V.fov; camera.updateProjectionMatrix(); }
}

var pointers = new Map();
var dragOn = false, dragX = 0, dragY = 0, moved = 0, pinchD = 0, downAt = 0, downPos = null;

function orbitBy(dx, dy) {
  var off = new THREE.Vector3().subVectors(V.dstPos, V.dstLook);
  var r = off.length();
  var az = Math.atan2(off.x, off.z);
  var el = Math.asin(clamp(off.y / r, -0.999, 0.999));
  az -= dx * 0.005;
  el = clamp(el + dy * 0.004, -0.02, 1.45);
  r = clamp(r, 22, 3200);
  V.dstPos.set(
    V.dstLook.x + Math.sin(az) * Math.cos(el) * r,
    V.dstLook.y + Math.sin(el) * r,
    V.dstLook.z + Math.cos(az) * Math.cos(el) * r
  );
  V.anim = null;
}
function panBy(dx, dy) {
  var right = new THREE.Vector3(), up = new THREE.Vector3();
  camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
  var f = camera.position.distanceTo(V.dstLook) * 0.0016;
  V.dstLook.addScaledVector(right, -dx * f).addScaledVector(up, dy * f);
  V.dstPos.addScaledVector(right, -dx * f).addScaledVector(up, dy * f);
  V.anim = null;
}
function lookBy(dx, dy) {
  V.yaw -= dx * 0.0032;
  V.pitch = clamp(V.pitch - dy * 0.0028, -0.9, 0.6);
  var cx = Math.cos(V.pitch);
  V.dstLook.set(
    V.dstPos.x + Math.sin(V.yaw) * cx * 100,
    V.dstPos.y + Math.sin(V.pitch) * 100,
    V.dstPos.z - Math.cos(V.yaw) * cx * 100
  );
  V.anim = null;
}

canvas.addEventListener('pointerdown', function (e) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    dragOn = true; dragX = e.clientX; dragY = e.clientY; moved = 0;
    downAt = Date.now(); downPos = { x: e.clientX, y: e.clientY };
  }
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', function (e) {
  if (!pointers.has(e.pointerId)) return;
  var p = pointers.get(e.pointerId);
  var dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2) {
    var arr = [];
    pointers.forEach(function (v) { arr.push(v); });
    var d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
    if (pinchD) {
      var k = pinchD / d;
      if (V.inside) V.dstFov = clamp(V.dstFov * k, 24, 76);
      else {
        var off = new THREE.Vector3().subVectors(V.dstPos, V.dstLook);
        var r = clamp(off.length() * k, 22, 3200);
        off.setLength(r);
        V.dstPos.copy(V.dstLook).add(off);
      }
      V.anim = null;
    }
    pinchD = d;
    return;
  }
  pinchD = 0;
  if (!dragOn) return;
  moved += Math.abs(dx) + Math.abs(dy);
  if (V.inside) lookBy(dx, dy);
  else if (e.shiftKey) panBy(dx, dy);
  else orbitBy(dx, dy);
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size === 0) {
    dragOn = false; pinchD = 0;
    if (downPos && moved < 8 && Date.now() - downAt < 700) pickAt(downPos.x, downPos.y);
    downPos = null;
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', function (e) {
  e.preventDefault();
  if (V.inside) {
    V.dstFov = clamp(V.dstFov + e.deltaY * 0.03, 24, 76);
  } else {
    var off = new THREE.Vector3().subVectors(V.dstPos, V.dstLook);
    off.setLength(clamp(off.length() * Math.exp(e.deltaY * 0.0011), 22, 3200));
    V.dstPos.copy(V.dstLook).add(off);
  }
  V.anim = null;
}, { passive: false });

function flyTo(pos, look, ms, inside) {
  V.anim = {
    t0: performance.now(), ms: ms || 900,
    fromP: V.pos.clone(), fromL: V.look.clone(),
    toP: pos.clone(), toL: look.clone(),
    fromF: V.fov, toF: inside ? 56 : 52,
    insideTo: !!inside
  };
  V.dstPos.copy(pos); V.dstLook.copy(look);
  V.dstFov = inside ? 56 : 52;
  if (inside) {
    var dx = look.x - pos.x, dy = look.y - pos.y, dz = look.z - pos.z;
    var len = Math.hypot(dx, dy, dz) || 1;
    V.pitch = Math.asin(clamp(dy / len, -1, 1));
    V.yaw = Math.atan2(dx, -dz);
    V.inside = true;
    var hint = $('hint');
    hint.textContent = '창가 시점 · 화면을 끌어 좌우로 둘러보세요 · [단지 전체 보기]로 돌아갑니다';
  } else {
    V.inside = false;
    $('hint').textContent = '돌려보기 · 손가락으로 회전, 두 손가락으로 확대 · 동을 누르면 세대를 고를 수 있습니다';
  }
}
function overview(instant) {
  var look = new THREE.Vector3(SITE.x, 42, SITE.z);
  var aspect = window.innerWidth / window.innerHeight;
  var k = aspect < 1 ? 1.85 : (aspect < 1.4 ? 1.25 : 1);
  var pos = new THREE.Vector3(-300 * k, 340 * k, 424 * k).add(look);
  V.inside = false;
  $('hint').textContent = '돌려보기 · 손가락으로 회전, 두 손가락으로 확대 · 동을 누르면 세대를 고를 수 있습니다';
  if (instant) {
    V.pos.copy(pos); V.look.copy(look);
    V.dstPos.copy(pos); V.dstLook.copy(look);
    V.fov = V.dstFov = 52;
    applyCamera();
  } else flyTo(pos, look, 950, false);
}
function viewDong(d) {
  flyTo(new THREE.Vector3(d.x - 148, 158, d.z + 150), new THREE.Vector3(d.x, 108, d.z), 900, false);
}
function viewUnit(dongId, line, floor) {
  var u = unitGeom(dongId, line);
  if (!u) return;
  var vd = hdir(u.view);
  /* 유닛이 속한 날개 밖으로 나온 지점에서 바라본다 (벽이 화면을 덮지 않게) */
  var perp = { x: -u.axis.z, z: u.axis.x };
  var vp = Math.abs(vd.x * perp.x + vd.z * perp.z);
  var out = clamp((u.width / 2 + 1.2) / Math.max(0.33, vp), 1.2, 14);
  var y = floorY(floor) + 1.55;
  var pos = new THREE.Vector3(u.cx + vd.x * out, y, u.cz + vd.z * out);
  var look = new THREE.Vector3(pos.x + vd.x * 140, y - 26, pos.z + vd.z * 140);
  flyTo(pos, look, 1150, true);
}

/* ============================================================
   7. 태양 · 일조
   ============================================================ */
var SEASONS = [
  { m: 11, d: 10, n: '오늘' },
  { m: 5,  d: 21, n: '하지' },
  { m: 2,  d: 20, n: '춘추분' },
  { m: 11, d: 21, n: '동지' }
];
var curSeason = 0, curMin = 720, sunOn = true;
var LAT = 35.185951, LON = 129.118999;

function sunPos(date, lat, lon) {
  var d = (date.getTime() / 86400000) + 2440587.5 - 2451545.0;
  var L = (280.460 + 0.9856474 * d) % 360;
  var g = ((357.528 + 0.9856003 * d) % 360) * D2R;
  var lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
  var eps = (23.439 - 0.0000004 * d) * D2R;
  var dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  var gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  var lst = ((gmst + lon / 15) % 24 + 24) % 24;
  var Hh = lst * 15 * D2R - ra;
  var phi = lat * D2R;
  var alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(Hh));
  var az = Math.atan2(-Math.sin(Hh), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(Hh));
  return { alt: deg(alt), az: (deg(az) + 360) % 360 };
}
function compass16(a) {
  var names = ['북', '북북동', '북동', '동북동', '동', '동남동', '남동', '남남동', '남', '남남서', '남서', '서남서', '서', '서북서', '북서', '북북서'];
  return names[Math.round(a / 22.5) % 16];
}
function applySun() {
  var s = SEASONS[curSeason];
  var kst = new Date(Date.UTC(2026, s.m, s.d, 0, 0, 0) + curMin * 60000 - 9 * 3600000);
  var p = sunPos(kst, LAT, LON);
  var alt = p.alt, az = p.az;
  var ca = Math.cos(rad(alt));
  var dir = new THREE.Vector3(Math.sin(rad(az)) * ca, Math.sin(rad(alt)), -Math.cos(rad(az)) * ca);
  sun.position.set(SITE.x + dir.x * 640, Math.max(3, dir.y * 640), SITE.z + dir.z * 640);
  skyUni.sunDir.value.copy(dir);

  var day = clamp((alt + 4) / 42, 0, 1);
  var warm = clamp(1 - Math.abs(alt - 7) / 18, 0, 1);
  var top = new THREE.Color(0x3d6d9c).lerp(new THREE.Color(0x0c1a28), 1 - day);
  var mid = new THREE.Color(0xa9c9df).lerp(new THREE.Color(0x28394f), 1 - day);
  var bot = new THREE.Color(0xdfe8ec).lerp(new THREE.Color(0x5a4a44), 1 - day);
  if (warm > 0) {
    mid.lerp(new THREE.Color(0xe6a87f), warm * 0.55);
    bot.lerp(new THREE.Color(0xf0c19c), warm * 0.5);
  }
  skyUni.top.value.copy(top);
  skyUni.mid.value.copy(mid);
  skyUni.bot.value.copy(bot);
  skyUni.glow.value = clamp(day * 1.15, 0.10, 1);

  sun.intensity = sunOn ? (clamp(alt / 22, 0, 1) * 1.85 + 0.10) : 0.22;
  sun.color.setHSL(0.09, 0.50 * warm + 0.10, 0.60 + 0.18 * (1 - warm));
  hemi.intensity = 0.52 * day + 0.15;
  scene.fog.color.copy(bot);
  renderer.toneMappingExposure = 1.0 + (1 - day) * 0.10;

  var hh = Math.floor(curMin / 60), mm = curMin % 60;
  var ampm = hh < 12 ? '오전 ' : '오후 ';
  var h12 = hh % 12 === 0 ? 12 : hh % 12;
  $('sunbox').innerHTML = '해 <b>' + Math.round(alt) + '°</b> · ' + compass16(az) +
    ' · ' + ampm + h12 + ':' + pad2(mm) + (alt < 0 ? ' · 해 짐' : '');
  $('tmv').textContent = pad2(hh) + ':' + pad2(mm);
}

/* ============================================================
   8. 매물 표시
   ============================================================ */
var STATUS_COLOR = { sale: '#FDE68A', jeonse: '#7DD3FC', wolse: '#D8B4FE', done: '#FCA5A5', none: '#E2E8F0' };
var markerTextures = {};
var listingGroup = new THREE.Group();
world.add(listingGroup);
var unitMarkers = [];
var LISTINGS = {};
var listingsOn = false;

function markerTex(color) {
  var c = document.createElement('canvas'); c.width = 64; c.height = 48;
  var g = c.getContext('2d');
  g.fillStyle = color;
  var r = 9, W = 64, H = 48;
  g.beginPath();
  g.moveTo(r, 1); g.arcTo(W - 1, 1, W - 1, H - 1, r); g.arcTo(W - 1, H - 1, 1, H - 1, r);
  g.arcTo(1, H - 1, 1, 1, r); g.arcTo(1, 1, W - 1, 1, r); g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 4; g.stroke();
  var t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}
function statusColor(n) {
  if (!n) return STATUS_COLOR.none;
  if (n.urgent) return STATUS_COLOR.done;
  return STATUS_COLOR[n.s] || STATUS_COLOR.none;
}
function clearMarkers() {
  while (listingGroup.children.length) {
    var m = listingGroup.children.pop();
    if (m.geometry) m.geometry.dispose();
    if (m.material) m.material.dispose();
  }
  unitMarkers = [];
}
function renderMarkers() {
  clearMarkers();
  if (!listingsOn) { listingGroup.visible = false; return; }
  listingGroup.visible = true;
  Object.keys(LISTINGS).forEach(function (k) {
    var p = k.split('-');
    if (p.length !== 3) return;
    var dongId = +p[0], line = +p[1], floor = +p[2];
    var u = unitGeom(dongId, line);
    if (!u) return;
    var col = statusColor(LISTINGS[k]);
    if (!markerTextures[col]) markerTextures[col] = markerTex(col);
    var vd = hdir(u.view);
    var w = Math.min(u.width - 2.4, 5.4);
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 2.7),
      new THREE.MeshBasicMaterial({ map: markerTextures[col], transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    var y = floorY(floor) + 1.6;
    m.position.set(u.cx + vd.x * (u.width / 2 + 0.35), y, u.cz + vd.z * (u.width / 2 + 0.35));
    m.lookAt(m.position.x + vd.x, y, m.position.z + vd.z);
    m.userData = { dong: dongId, line: line, floor: floor };
    m.renderOrder = 4;
    listingGroup.add(m);
    unitMarkers.push(m);
  });
}
function loadListings() {
  function done(map) {
    LISTINGS = map || {};
    var n = Object.keys(LISTINGS).length;
    if (n) $('tg-list').textContent = '내 매물 ' + n;
    renderMarkers();
    paintCard();
  }
  function fromCache() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('cls.cache.') === 0) {
          var d = JSON.parse(localStorage.getItem(k) || '{}');
          Object.keys(d).forEach(function (k2) { if (d[k2]) out[k2] = d[k2]; });
        }
      }
    } catch (e) {}
    return out;
  }
  if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || !window.location.protocol.startsWith('http')) { done(fromCache()); return; }
  var s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  s.onload = function () {
    try {
      var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
      sb.auth.getSession().then(function (r) {
        var sess = r && r.data && r.data.session;
        if (!sess) { done(fromCache()); return; }
        sb.from('listings').select('*').eq('user_id', sess.user.id).then(function (res) {
          if (res.error || !res.data) { done(fromCache()); return; }
          var map = {};
          res.data.forEach(function (row) {
            if (row.complex && row.complex !== 'centum') return;
            map[row.unit_key] = {
              s: row.status, price: row.price, memo: row.memo, urgent: row.urgent,
              owner: row.owner_name, tenant: row.tenant_name,
              phone: row.phone, tphone: row.tenant_phone, end: row.lease_end_date
            };
          });
          done(Object.keys(map).length ? map : fromCache());
        });
      }).catch(function () { done(fromCache()); });
    } catch (e) { done(fromCache()); }
  };
  s.onerror = function () { done(fromCache()); };
  document.head.appendChild(s);
}

/* ============================================================
   9. 선택 · UI
   ============================================================ */
var sel = { dong: 101, line: 1, floor: 35 };
var selRing = null;
var lastPick = null;

function floorRange(dongId, line) {
  var lo = 999, hi = 0;
  (BOARD.units || []).forEach(function (u) {
    if (u[0] === dongId && u[1] === line) { if (u[2] < lo) lo = u[2]; if (u[2] > hi) hi = u[2]; }
  });
  if (lo > hi) { lo = 5; hi = DONG_BY_ID[dongId].floors; }
  return { lo: lo, hi: hi };
}
function unitInfo(dongId, line, floor) {
  var t = (LINE_TYPE[dongId] || {})[line] || '';
  var best = null;
  (BOARD.units || []).forEach(function (u) {
    if (u[0] !== dongId || u[1] !== line) return;
    if (u[2] === floor) { best = u; return; }
    if (!best || Math.abs(u[2] - floor) < Math.abs(best[2] - floor)) best = u;
  });
  var price = best ? best[4] : 0;
  if (best) t = best[3] || t;
  var a = AREA[t] || null;
  return { type: t, area: a ? a[0] : 0, price: price };
}
function paintDongs() {
  var box = $('dongs');
  box.innerHTML = '';
  DONG.forEach(function (d) {
    var b = document.createElement('button');
    b.className = 'ch' + (d.id === sel.dong ? ' on' : '');
    b.textContent = d.id;
    b.onclick = function () { selectDong(d.id, true); };
    box.appendChild(b);
  });
}
function paintLines() {
  var box = $('lines');
  box.innerHTML = '';
  var types = LINE_TYPE[sel.dong] || {};
  for (var l = 1; l <= 6; l++) {
    var b = document.createElement('button');
    b.className = 'ch' + (l === sel.line ? ' on' : '');
    b.innerHTML = l + '호<small>' + (types[l] || '') + '</small>';
    (function (ln) { b.onclick = function () { selectLine(ln); }; })(l);
    box.appendChild(b);
  }
  var r = floorRange(sel.dong, sel.line);
  var fl = $('flr');
  fl.min = r.lo; fl.max = r.hi;
  sel.floor = clamp(sel.floor, r.lo, r.hi);
  fl.value = sel.floor;
  $('flrv').textContent = sel.floor + '층';
}
function describeView(az) {
  if (az >= 240 && az < 300) return '수영강 · 강변 조망';
  if (az >= 200 && az < 240) return '수영강 하류 · 광안대교 방면';
  if (az >= 300 && az < 335) return '서측 주거지 방면';
  if (az >= 335 || az < 25) return '재송역 · 반여 방면';
  if (az >= 25 && az < 70) return '장산 · 재송동 방면';
  if (az >= 70 && az < 115) return '재송동 · 해운대로 방면';
  if (az >= 115 && az < 160) return '센텀시티 · 벡스코 방면';
  return '과정교 · 센텀시티 방면';
}
function paintCard() {
  var info = unitInfo(sel.dong, sel.line, sel.floor);
  $('card').hidden = false;
  $('c-unit').textContent = sel.dong + '동 ' + sel.line + '호';
  var pyeong = info.area ? (info.area / 3.3058).toFixed(1) : '';
  $('c-type').textContent = (info.type ? info.type + '형' : '') +
    (info.area ? ' · 전용 ' + info.area.toFixed(2) + '㎡' + (pyeong ? ' (' + pyeong + '평)' : '') : '');
  $('c-price').textContent = info.price ? fmtWon(info.price) : '–';
  var u = unitGeom(sel.dong, sel.line);
  $('c-view').textContent = u ? (compass16(u.view) + ' · ' + describeView(u.view)) : '–';
  $('c-flr').textContent = sel.floor + '층';
  var n = LISTINGS[sel.dong + '-' + sel.line + '-' + sel.floor];
  var box = $('c-lst');
  if (n) {
    var st = n.urgent ? '급매' : ({ sale: '매매', jeonse: '전세', wolse: '월세', done: '보류·완료' }[n.s] || '기록');
    box.innerHTML = '<b><span class="st" style="background:' + statusColor(n) + '">' + st + '</span>' +
      esc(n.price || '') + '</b>' +
      (n.memo ? '<p>' + esc(n.memo) + '</p>' : '') +
      (n.owner ? '<p>소유주 ' + esc(n.owner) + (n.phone ? ' · ' + esc(n.phone) : '') + '</p>' : '') +
      (n.tenant ? '<p>임차인 ' + esc(n.tenant) + (n.tphone ? ' · ' + esc(n.tphone) : '') + '</p>' : '') +
      (n.end ? '<p>만기 ' + esc(String(n.end).slice(0, 10)) + '</p>' : '');
  } else {
    box.innerHTML = '<span class="none">내 매물 기록 없음' +
      (listingsOn ? '' : ' · 위 [내 매물]을 켜면 표시됩니다') + '</span>';
  }
  labelEls.forEach(function (L) {
    if (L.dong) L.el.classList.toggle('on', L.dong === sel.dong);
  });
  moveSelRing();
}
function moveSelRing() {
  var u = unitGeom(sel.dong, sel.line);
  if (!u) return;
  if (!selRing) {
    selRing = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.0),
      new THREE.MeshBasicMaterial({ color: 0x2fd4b6, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })
    );
    selRing.renderOrder = 5;
    world.add(selRing);
  }
  var vd = hdir(u.view);
  var y = floorY(sel.floor) + 1.6;
  selRing.position.set(u.cx + vd.x * (u.width / 2 + 0.3), y, u.cz + vd.z * (u.width / 2 + 0.3));
  selRing.lookAt(selRing.position.x + vd.x, y, selRing.position.z + vd.z);
}
function selectDong(id, fly) {
  sel.dong = id;
  paintDongs(); paintLines(); paintCard();
  if (fly) viewDong(DONG_BY_ID[id]);
}
function selectLine(l) { sel.line = l; paintLines(); paintCard(); }
function selectUnit(dongId, line, floor, fly) {
  sel.dong = dongId; sel.line = line; sel.floor = floor;
  paintDongs(); paintLines(); paintCard();
  if (fly) viewUnit(dongId, line, floor);
}

/* ---------- 클릭 ---------- */
var ray = new THREE.Raycaster();
function pickAt(px, py) {
  var rect = canvas.getBoundingClientRect();
  var ndc = new THREE.Vector2((px - rect.left) / rect.width * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  var targets = wingMeshes.concat(unitMarkers);
  var hits = ray.intersectObjects(targets, false);
  if (!hits.length) return;
  var ud = hits[0].object.userData;
  if (ud.line) { selectUnit(ud.dong, ud.line, ud.floor, false); return; }
  if (!ud.lines || !ud.lines.length) return;
  var line = ud.lines[0];
  if (ud.lines.length > 1) {
    var d = DONG_BY_ID[ud.dong];
    var ax = hdir(ud.hdg);
    var along = (hits[0].point.x - d.x) * ax.x + (hits[0].point.z - d.z) * ax.z;
    line = along > CORE_HALF + 16 ? ud.lines[0] : ud.lines[1];
  }
  selectUnit(ud.dong, line, sel.floor, false);
  if (lastPick && lastPick.dong === ud.dong && lastPick.line === line && Date.now() - lastPick.t < 350) {
    viewUnit(ud.dong, line, sel.floor);
    lastPick = null;
  } else {
    lastPick = { dong: ud.dong, line: line, t: Date.now() };
  }
}

/* ---------- UI 연결 ---------- */
$('btn-view').onclick = function () { viewUnit(sel.dong, sel.line, sel.floor); };
$('btn-all').onclick = function () { overview(false); };
$('flr').addEventListener('input', function () {
  sel.floor = +this.value;
  $('flrv').textContent = sel.floor + '층';
  paintCard();
});
$('tm').addEventListener('input', function () { curMin = +this.value; applySun(); });
Array.prototype.forEach.call(document.querySelectorAll('#seasons .ch'), function (b) {
  b.onclick = function () {
    curSeason = +b.getAttribute('data-s');
    Array.prototype.forEach.call(document.querySelectorAll('#seasons .ch'), function (x) {
      x.classList.toggle('on', x === b);
    });
    applySun();
  };
});
$('tg-sun').onclick = function () {
  sunOn = !sunOn;
  this.classList.toggle('on', sunOn);
  applySun();
};
$('tg-list').onclick = function () {
  listingsOn = !listingsOn;
  this.classList.toggle('on', listingsOn);
  renderMarkers();
  paintCard();
};
$('tg-sky').onclick = function () {
  cityGroup.visible = !cityGroup.visible;
  this.classList.toggle('on', cityGroup.visible);
};
$('card-x').onclick = function () { $('card').hidden = true; };
$('c-go').onclick = function () { viewUnit(sel.dong, sel.line, sel.floor); };
$('c-copy').onclick = function () {
  var txt = sel.dong + '동 ' + sel.line + '호 ' + sel.floor + '층';
  var b = this;
  try {
    navigator.clipboard.writeText(txt);
    b.textContent = '복사됨';
    setTimeout(function () { b.textContent = '동호수 복사'; }, 1200);
  } catch (e) {}
};

/* ============================================================
   10. 시작
   ============================================================ */
function addRoadLabels(env) {
  var want = { '해운대로': 1, '센텀동로': 1, '수영강변대로': 1 };
  var done = {};
  (env.roads || []).forEach(function (r) {
    if (!r.n || !want[r.n] || done[r.n]) return;
    var mid = r.p[Math.floor(r.p.length / 2)];
    if (!mid) return;
    if (Math.abs(mid[0] - SITE.x) > 650 || Math.abs(mid[1] - SITE.z) > 650) return;
    labelDefs.push({ t: r.n, x: mid[0], y: 8, z: mid[1], cls: 'road', land: true });
    done[r.n] = 1;
  });
}
function boot() {
  if (boot._done) return;
  boot._done = true;
  var bar = $('ld-bar');
  bar.style.width = '18%';
  var envPromise = fetch('centum-3d-env.json?v=3').then(function (r) { return r.json(); }).catch(function () { return null; });
  loadGround().then(function () { bar.style.width = '44%'; });

  envPromise.then(function (env) {
    if (env) { buildCity(env); addRoadLabels(env); }
    bar.style.width = '66%';
    buildSiteBase(env && env.site);
    DONG.forEach(buildTower);

    labelDefs.push({ t: '수영강', x: -150, y: 6, z: 118, cls: 'land', land: true });
    labelDefs.push({ t: '과정교', x: -212, y: 20, z: 232, cls: 'land', land: true });
    labelDefs.push({ t: '재송역', x: 152, y: 16, z: -380, cls: 'land', land: true });
    labelDefs.push({ t: '센텀시티', x: 210, y: 24, z: 520, cls: 'land', land: true });
    buildLabels();

    paintDongs(); paintLines(); paintCard();
    applySun();
    overview(true);
    bar.style.width = '100%';
    setTimeout(function () { $('loading').hidden = true; }, 200);
    loadListings();

    var q = new URLSearchParams(location.search);
    if (q.get('dong') && DONG_BY_ID[+q.get('dong')]) {
      selectUnit(+q.get('dong'), +(q.get('line') || 1), +(q.get('floor') || 35), true);
    }
  }).catch(function (err) {
    $('loading').innerHTML = '<div class="err">단지 정보를 불러오지 못했습니다.<br>새로고침해 주세요.</div>';
  });
}

/* ---------- 프레임 ---------- */
var lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  lastT = now;
  if (V.anim) {
    var a = V.anim;
    var k = clamp((now - a.t0) / a.ms, 0, 1);
    var e = easeInOut(k);
    V.pos.lerpVectors(a.fromP, a.toP, e);
    V.look.lerpVectors(a.fromL, a.toL, e);
    V.fov = lerp(a.fromF, a.toF, e);
    if (k >= 1) { V.inside = a.insideTo; V.anim = null; }
  } else {
    var f = V.inside ? 0.40 : 0.16;
    V.pos.lerp(V.dstPos, f);
    V.look.lerp(V.dstLook, f);
    V.fov = lerp(V.fov, V.dstFov, 0.2);
  }
  applyCamera();
  if (selRing) selRing.visible = !V.inside;
  updateLabels();
  var dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  var g = $('cmp-g');
  if (g) g.setAttribute('transform', 'rotate(' + hdgOf(dir.x, dir.z).toFixed(1) + ' 22 22)');
  renderer.render(scene, camera);
}

window.__3d = { V: V, scene: scene, world: world, DONG: DONG, WINGS: WINGS, camera: camera, sel: sel, THREE: THREE, unitGeom: unitGeom, viewUnit: viewUnit, overview: overview };
window.addEventListener('resize', function () {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function () { requestAnimationFrame(frame); boot(); });
} else {
  requestAnimationFrame(frame);
  boot();
}
})();
