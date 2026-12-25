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
/* face = 154형(1·2호) 정면이 바라보는 방위(°).
   공식 단지배치도·KEYMAP(정북 위) 기준:
   101~104동 1·2호는 수영강 쪽(약 256~264°), 105동은 중앙광장·선큰 쪽(약 130°),
   106동은 센텀동로 쪽(약 160°) — 105·106동은 나머지 동과 반대 방향.
   h = 건축도면(A-144-014) 최고높이 (m). */
/* ============================================================
   1. 단지 배치 — 공식 자료 기반 (work/leel-saas/leel-site-data.json, 2026-12-10)
   · 좌표계: 로컬 m. 원점 35.185951,129.118999, x=동쪽(+), z=남쪽(+)
   · 동 중심·높이·층수: dongs[].center_local_m / height_m / floors (배치도 코어 + 종단면도)
   · 날개(호라인) 평면: dongs[].wings[].rect_local_m — 템플릿 회전이 아니라 절대 폴리곤
   · 부지경계: site.boundary_local_m 6점 (46,476㎡, 도로·보도 포함 블록이 아님)
   ※ 각도·좌표를 눈대중으로 만지지 말 것. 여기 적힌 값이 유일한 근거다.
   ※ 105동 3·4·5호, 106동 4·6호 날개 rect만 배치도 색상 셀 중심 재측정값으로 평행이동했다.
      원자료에서 105동 4·5호가 73%, 106동 4·5호가 43% 겹쳐 서로 다른 날개가 같은 자리에
      찍혀 있었기 때문이다(값은 배치도 픽셀 실측, ±2m).
      105동 3호 (22.1,-16.6)→(21.4,-9.3) · 105동 4호 (24.9,-31.2)→(13.8,-21.7)
      105동 5호 (22.5,-34.3)→(26.9,-36.9) · 106동 4호 (58.1,93.6)→(40.6,102.6)
      106동 6호 (73.5,101.4)→(67.9,95.0)
   ============================================================ */
var SITE_BOUND = [
  [88.5, -118.8],
  [101.2, 125.0],
  [-37.9, 143.7],
  [-121.0, -88.4],
  [-105.7, -112.6],
  [-23.8, -130.9]
];

/* c = 코어 중심 [x, z] · bear = 154형(1·2호) 정면 방위(도) · fl = 층수 · h = 최고높이(m)
   ref = 피난안전구역 층 · types = 호라인별 평형 기본값(날개 데이터가 오면 그것으로 덮어쓴다)
   ※ 날개 폴리곤·이면창 두 면·카메라 코너는 이 파일에 박지 않고 leel-wings.json 에서 읽는다.
     타입별 정밀 평면 카탈로그(unit-types.json)가 나오면 그 파일만 갈아끼우면 된다. */
var SITE_DONG = [
  { id: 101, c: [-6.2, 109.5], bear: 222.0, fl: 67, h: 246.49, ref: [19, 47],
    types: {'1': '154', '2': '154', '3': '125A', '4': '104B', '5': '104C', '6': '125A'} },
  { id: 102, c: [-23.1, 49.4], bear: 227.7, fl: 67, h: 247.04, ref: [19, 47],
    types: {'1': '154', '2': '154', '3': '125A', '4': '104B', '5': '104A', '6': '125D'} },
  { id: 103, c: [-42.4, -11.9], bear: 228.0, fl: 67, h: 247.54, ref: [19, 47],
    types: {'1': '154', '2': '154', '3': '125A', '4': '104B', '5': '104A', '6': '125D'} },
  { id: 104, c: [-60.2, -66.0], bear: 228.1, fl: 48, h: 185.65, ref: [19],
    types: {'1': '154', '2': '154', '3': '125B', '4': '104D', '5': '104A', '6': '125C'} },
  { id: 105, c: [31.8, -20.6], bear: 133.8, fl: 67, h: 245.91, ref: [19, 47],
    types: {'1': '154', '2': '154', '3': '125A', '4': '84', '5': '84', '6': '125A'} },
  { id: 106, c: [58.4, 106.1], bear: 132.0, fl: 67, h: 246.0, ref: [19, 47],   /* 106동 높이는 종단면도 미표기 추정값 */
    types: {'1': '154', '2': '154', '3': '125A', '4': '104C', '5': '104B', '6': '125A'} }
];

/* 코어 단면(22×15.5m) — 배치도 흰 원형 코어 자리. 날개는 이 코어 둘레에 붙는다. */
var TOWER_POLY = {
  core: [[-11.0, -8.0], [11.0, -8.0], [11.0, 7.5], [-11.0, 7.5]]
};
var DONG = [], DONG_BY_ID = {}, LINE_TYPE = {}, WINGS_BY_DONG = {};
var AREA = BOARD.area || {};

function polyAreaP(pts) {
  var a = 0;
  for (var i = 0; i < pts.length; i++) {
    var p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
function toCCW(pts) { return polyAreaP(pts) < 0 ? pts.slice().reverse() : pts; }
function mid2(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
function bbox(poly) {
  var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  poly.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
/* 월드(x,z) → 동 로컬(x = 정면 기준 왼쪽, y = 정면 방향) */
function w2l(d, p) {
  var r = rad(d.face), cf = Math.cos(r), sf = Math.sin(r);
  var dx = p[0] - d.x, dz = p[1] - d.z;
  return [-cf * dx - sf * dz, sf * dx - cf * dz];
}
/* ---------- 날개 데이터 로더 ----------
   기본: leel-wings.json (라이브 그대로).
   미리보기: ?wings=<이름> → leel-wings-<이름>.json  (예: ?wings=official → leel-wings-official.json)
             ?wings=exact → leel-wings-exact-live.json (정답 윤곽 변환본, 임시)
             ?wings=xxx.json 처럼 확장자를 주면 그 파일을 그대로 쓴다.
   파일이 없으면 콘솔 에러 대신 안내를 띄우고 기본 데이터로 폴백한다.
   두 파일은 같은 스키마이고, 정답 계열만 use_dong_transform · edge_index · corner_fixed_m 을 갖는다. */
var WINGS_FILE = null;
var WINGS_PARAM = (function () {
  try { return (new URLSearchParams(location.search).get('wings') || '').trim(); } catch (e) { return ''; }
})();
var WINGS_DEFAULT = 'leel-wings.json?v=3';
var WINGS_ALIAS = { exact: 'leel-wings-exact-live.json' };
function wingsUrlFor(p) {
  if (!p) return WINGS_DEFAULT;
  if (WINGS_ALIAS[p]) return WINGS_ALIAS[p] + '?v=1';
  if (/\.json$/i.test(p)) return p + '?v=1';
  return 'leel-wings-' + p + '.json?v=1';
}
var WINGS_URL = wingsUrlFor(WINGS_PARAM);
var WINGS_FALLBACK = false;
function faceOfEdge(d, edge) {
  var a = w2l(d, edge[0]), b = w2l(d, edge[1]);
  var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  var nx = dy / L, ny = -dx / L;
  if (mx * nx + my * ny < 0) { nx = -nx; ny = -ny; }   /* 바깥 법선 = 코어 반대쪽 */
  return { mx: mx, my: my, nx: nx, ny: ny };
}
/* 파일이 준 변(양 끝점)이 CCW 폴리곤의 몇 번째 변인지 찾는다(정답 데이터 전용) */
function edgeIndex(poly, seg) {
  if (!seg) return null;
  var tol = 0.06;
  function near(p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1]) < tol; }
  for (var i = 0; i < poly.length; i++) {
    var a = poly[i], b = poly[(i + 1) % poly.length];
    if ((near(a, seg[0]) && near(b, seg[1])) || (near(a, seg[1]) && near(b, seg[0]))) return i;
  }
  return null;
}
/* ---------- 거실 방향(창 법선) 도구 ----------
   기준은 leel-wings.json 의 dual_window[0].normal_bearing(창 법선)이다.
   예전에는 polygon 변에서 계산한 f1.nx/ny 를 썼기 때문에 파일의 normal_bearing 과
   최대 180°(101동 4호 192° vs 12°)까지 어긋날 수 있었다. 이제 파일 값이 기준이다. */
function localDirOfBearing(d, b) {          /* 월드 방위각 → 동 로컬 단위벡터(x=왼쪽, y=정면) */
  var r = rad(d.face), cf = Math.cos(r), sf = Math.sin(r);
  var x = Math.sin(rad(b)), z = -Math.cos(rad(b));
  return [-cf * x - sf * z, sf * x - cf * z];
}
function localBearingOfVec(d, lx, ly) {     /* 동 로컬 벡터 → 월드 방위각 */
  var r = rad(d.face), cf = Math.cos(r), sf = Math.sin(r);
  return (deg(Math.atan2(-cf * lx + sf * ly, sf * lx + cf * ly)) + 360) % 360;
}
function angDiff(a, b) { return Math.abs(((a - b + 540) % 360) - 180); }
function applyWings(j) {
  if (!j || !j.dongs || !j.dongs.length) return false;
  WINGS_FILE = j;
  var byId = {};
  j.dongs.forEach(function (dj) { byId[dj.id] = dj; });
  DONG.forEach(function (d) {
    var dj = byId[d.id];
    if (!dj) { WINGS_BY_DONG[d.id] = []; return; }
    /* 정답 데이터는 동 코어 중심·동별 회전도 파일 값으로 옮긴다(라이브 파일에는 이 키가 없다) */
    if (j.use_dong_transform && dj.center_local_m) {
      d.x = dj.center_local_m[0]; d.z = dj.center_local_m[1];
      if (typeof dj.rot_deg === 'number') d.face = dj.rot_deg;
    }
    var list = [];
    (dj.wings || []).forEach(function (wj) {
      var poly = toCCW(wj.polygon_local_m.map(function (p) { return w2l(d, p); }));
      var f1 = faceOfEdge(d, wj.dual_window[0].edge_local_m);
      var f2 = faceOfEdge(d, wj.dual_window[1].edge_local_m);
      function locSeg(seg) { return seg ? seg.map(function (p) { return w2l(d, p); }) : null; }
      var geomHead = localBearingOfVec(d, f1.nx, f1.ny);      /* polygon 변에서 나온 기하 법선 */
      var nb = wj.dual_window[0].normal_bearing;
      var noB = (typeof nb === 'number') ? nb : geomHead;
      var wnLocal = localDirOfBearing(d, noB);                /* 창 법선 = 보는 방향 */
      list.push({
        key: String(wj.line), lines: [wj.line], line: wj.line, type: wj.type,
        poly: poly, bb: bbox(poly),
        win: [f1.mx, f1.my], wn: wnLocal,
        win2: [f2.mx, f2.my], wn2: [f2.nx, f2.ny], dual: true,
        faceIdx: edgeIndex(poly, locSeg(wj.dual_window[0].edge_local_m)),
        face2Idx: edgeIndex(poly, locSeg(wj.dual_window[1].edge_local_m)),
        camLocal: wj.camera_corner_m ? w2l(d, wj.camera_corner_m) : null,
        cornerFixed: wj.corner_fixed_m ? w2l(d, wj.corner_fixed_m) : null,
        camOff: wj.camera_offset_m || 2.6,
        headBearing: noB,
        geomHead: geomHead,
        topDir: (wj.top && typeof wj.top.bearing === 'number') ? wj.top.bearing : null,
        topType: (wj.top && wj.top.type) || null,
        sideBearing: wj.dual_window[1].normal_bearing,
        trimmed: wj.trimmed_m2 || 0
      });
    });
    list.sort(function (a, b) { return a.line - b.line; });
    WINGS_BY_DONG[d.id] = list;
    LINE_TYPE[d.id] = {};
    list.forEach(function (w) { LINE_TYPE[d.id][w.line] = w.type; });
  });
  _WCACHE = {};
  _ACACHE = {};
  return true;
}

/* 동 메타데이터(중심·층수·최고높이) — 날개는 applyWings()가 파일에서 채운다 */
SITE_DONG.forEach(function (sd) {
  var d = { id: sd.id, x: sd.c[0], z: sd.c[1], face: sd.bear, floors: sd.fl, h: sd.h, ref: sd.ref };
  DONG.push(d); DONG_BY_ID[d.id] = d; LINE_TYPE[d.id] = sd.types;
});

var _WCACHE = {};
function wingFor(d, line) {
  var key = d.id + '-' + line;
  if (_WCACHE[key] !== undefined) return _WCACHE[key];
  var arr = WINGS_BY_DONG[d.id] || [], w = null;
  for (var i = 0; i < arr.length; i++) if (+arr[i].line === +line) { w = arr[i]; break; }
  _WCACHE[key] = w;
  return w;
}
function wingList(d) { return (WINGS_BY_DONG[d.id] || []).slice(); }

var CORE = 22, CORE_HALF = CORE / 2;
var PODIUM_FLOORS = 4;
var F_H = 3.15;                           /* 기준층 층고 3,150mm */
var PODIUM_H = 24.8;                      /* 1F 6m·2F 6m·3F 6m·4F 5m + 보정 */
var SITE = { x: -8, z: 28 };   /* 6개 동 코어 중심의 평균 (배치 교체 후 재중심) */

/* 층별 높이 — 도면 층고(1~4F 6/6/6/5m, 19F·47F 피난층 6.6m, 기준층 3.15m)를
   동별 최고높이(h)에 맞춰 같은 비율로 맞춘다. */
function floorTable(d) {
  if (d._ft) return d._ft;
  var hs = [], sum = 0;
  for (var f = 1; f <= d.floors; f++) {
    var hh;
    if (f === 1) hh = 6.0; else if (f === 2) hh = 6.0; else if (f === 3) hh = 6.0;
    else if (f === 4) hh = 5.0;
    else if (d.ref && d.ref.indexOf(f) >= 0) hh = 6.6;
    else hh = F_H;
    hs.push(hh); sum += hh;
  }
  var acc = 0, tab = [0];
  for (var i = 0; i < hs.length; i++) { acc += hs[i]; tab.push(acc); }
  d._ftTop = sum;
  d._ft = tab;
  return tab;
}
function floorY(f, d) {                   /* 해당 층 바닥 높이 (f=1 → 0) */
  if (!d) return (f - 1) * 3.4;
  var t = floorTable(d);
  return t[clamp(f, 1, d.floors) - 1];
}
function topY(d) { return d.h; }                       /* 도면 최고높이 */
function roofY(d) { return floorTable(d)[d.floors]; }   /* 옥상 슬래브 높이 */

/* 이 호실(동·호·층)의 거실 방향. 최고층 1호(244㎡ 펜트하우스)는 파일의 top.bearing 으로 바뀐다 */
function bearingFor(d, w, line, floor) {
  if (w.topDir != null && floor && floor === d.floors && +line === 1) return w.topDir;
  return w.headBearing;
}
/* 기준 방향이 polygon 변의 기하 법선과 다르면(참고 3D 교정 14라인·244 최고층) 카메라를 그 방향의 벽 밖에 따로 잡는다 */
function dirOverridden(d, w, line, floor) {
  var b = bearingFor(d, w, line, floor);
  return b != null && w.geomHead != null && angDiff(b, w.geomHead) > 1.0;
}
/* 그 방향으로 향한 polygon 변(길이≥3m, 법선 오차≤45°)의 창밖 자리.
   변 위 여러 지점 중 그 방향에서 자기 동이 가리는 비율이 가장 적은 곳을 고른다(같으면 중점).
   (101동 5호처럼 중점이 옆 호실 날개에 바로 막히는 경우 변 끝쪽으로 옮긴다)
   향하는 변이 없으면 그 방향으로 가장 바깥 꼭짓점. */
var _ACACHE = {};
function ownFanBlock(d, px, py, hx, hy) {
  var hit = 0, tot = 0;
  for (var ang = -55; ang <= 55; ang += 11) {
    tot++;
    var a = rad(ang), ca = Math.cos(a), sa = Math.sin(a);
    var dx = hx * ca - hy * sa, dy = hx * sa + hy * ca;
    for (var s = 1; s <= 120; s += 2) {
      if (!polygonSafe(d, px + dx * s, py + dy * s)) { hit++; break; }
    }
  }
  return hit / tot;
}
function windowAnchor(d, w, bearing) {
  var key = d.id + '-' + w.line + '-' + bearing;
  if (_ACACHE[key]) return _ACACHE[key];
  var h = localDirOfBearing(d, bearing), poly = w.poly, i;
  var best = null;
  for (i = 0; i < poly.length; i++) {
    var a = poly[i], b = poly[(i + 1) % poly.length];
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 3) continue;
    var nx = dy / L, ny = -dx / L;                      /* CCW 바깥 법선 */
    var diff = deg(Math.acos(clamp(nx * h[0] + ny * h[1], -1, 1)));
    if (diff > 45) continue;
    var sc = L * Math.cos(rad(diff));
    if (!best || sc > best.sc) best = { sc: sc, i: i, diff: diff, L: L };
  }
  var out = null;
  if (best) {
    var p0 = poly[best.i], p1 = poly[(best.i + 1) % poly.length];
    var pick = null;
    for (var t = 0; t <= 1.0001; t += 0.125) {
      var mx = p0[0] + (p1[0] - p0[0]) * t, my = p0[1] + (p1[1] - p0[1]) * t;
      var off = CAM_OUT, px = 0, py = 0, ok = false, g;
      for (g = 0; g < 9; g++) {                         /* 최대 0.95 + 8×0.4 = 4.15m */
        px = mx + h[0] * off; py = my + h[1] * off;
        if (viewClear(d, px, py, h[0], h[1])) { ok = true; break; }
        off += 0.4;
      }
      if (!ok) continue;
      var blk = ownFanBlock(d, px, py, h[0], h[1]);
      var sc2 = blk + Math.abs(t - 0.5) * 0.02;
      if (!pick || sc2 < pick.sc2) pick = { sc2: sc2, mx: mx, my: my, t: t, off: off, blk: blk };
    }
    if (pick) out = { mx: pick.mx, my: pick.my, hx: h[0], hy: h[1], edge: best.i, diff: best.diff, vertex: false, off: pick.off, blk: pick.blk, t: pick.t };
  }
  if (!out) {
    var v = poly[0], md = -1e9;
    for (i = 0; i < poly.length; i++) { var dd = poly[i][0] * h[0] + poly[i][1] * h[1]; if (dd > md) { md = dd; v = poly[i]; } }
    out = { mx: v[0], my: v[1], hx: h[0], hy: h[1], edge: -1, diff: 0, vertex: true, off: CAM_OUT, blk: 0, t: 0.5 };
  }
  _ACACHE[key] = out;
  return out;
}
/* 카메라 자리와 그 앞 8m — 자기 동 코어·어떤 호실 폴리곤에도 안 들어가야 한다 */
function viewClear(d, lx, ly, hx, hy) {
  if (!polygonSafe(d, lx, ly)) return false;
  for (var s = 0.6; s <= 8.01; s += 0.6) if (!polygonSafe(d, lx + hx * s, ly + hy * s)) return false;
  return true;
}

/* 유닛(동·호)의 창 위치와 조망 방향 — 창 법선 normal_bearing 기준(층을 주면 최고층 244 반영) */
function unitGeom(dongId, line, floor) {
  var d = DONG_BY_ID[dongId];
  if (!d) return null;
  var w = wingFor(d, line);
  if (!w) return null;
  var f = d.face, r = rad(f);
  var cf = Math.cos(r), sf = Math.sin(r);
  /* 로컬(x,y) → 월드: x는 정면 기준 왼쪽, y는 정면 방향 */
  function W2(px, py) {
    return { x: d.x - px * cf + py * sf, z: d.z - px * sf - py * cf };
  }
  var c = W2(w.bb.cx, w.bb.cy);
  var b = bearingFor(d, w, line, floor);
  var nx = Math.sin(rad(b)), nz = -Math.cos(rad(b));       /* 창 법선 = 보는 방향 (월드) */
  var over = dirOverridden(d, w, line, floor);
  var wx, wz;
  if (over) {
    var A0 = windowAnchor(d, w, b), wpA = W2(A0.mx, A0.my);
    wx = wpA.x; wz = wpA.z;
  } else {
    var wp = W2(w.win[0], w.win[1]);
    wx = wp.x; wz = wp.z;
  }
  return {
    dong: d, wing: w, hdg: b, axis: { x: -nz, z: nx }, view: f,
    cx: c.x, cz: c.z, nx: nx, nz: nz, dual: !!w.dual,
    width: w.bb.w * 0.6, depth: w.bb.h,
    face: f, wx: wx, wz: wz, bearing: b, dirOver: over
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
  var tex = new THREE.TextureLoader().load(m.file + '?v=9');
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
  return fetch('3d-ground.json?v=9', { cache: 'force-cache' })
    .then(function (r) { return r.json(); })
    .then(function (m) {
      addGroundPlane(m.near, 1.35, -2);
      addGroundPlane(m.mid, 0.70, -3);

    }).catch(function () {});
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
      var shade = 0.82 + 0.18 * Math.abs(nz);
      var cc = c.clone().multiplyScalar(shade);
      var hRep = Math.max(1, Math.round(len / 3.5));
      tri([A[0], 0, A[1]], [A[0], h, A[1]], [B[0], h, B[1]], n, cc, [0, 0], [0, vRep], [hRep, vRep]);
      tri([A[0], 0, A[1]], [B[0], h, B[1]], [B[0], 0, B[1]], n, cc, [0, 0], [hRep, vRep], [hRep, 0]);
    }
    var roofC = c.clone().multiplyScalar(0.80);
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
    color: 0x3d635c, specular: 0xa8cfcf, shininess: 90,
    transparent: true, opacity: 0.40, depthWrite: false, side: THREE.DoubleSide
  });
  (env.water || []).forEach(function (w) {
    if (!w.p || w.p.length < 3) return;
    var geo = new THREE.ShapeGeometry(new THREE.Shape(w.p.map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
    geo.rotateX(PI / 2);
    var m = new THREE.Mesh(geo, watMat);
    m.position.y = 0.42; m.renderOrder = -1;
    cityGroup.add(m);
  });
  var grMat = new THREE.MeshLambertMaterial({ color: 0x4e7a3c, transparent: true, opacity: 0.40, depthWrite: false, side: THREE.DoubleSide });
  (env.green || []).forEach(function (gn) {
    if (!gn.p || gn.p.length < 3) return;
    var geo = new THREE.ShapeGeometry(new THREE.Shape(gn.p.map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
    geo.rotateX(PI / 2);
    var m = new THREE.Mesh(geo, grMat);
    m.position.y = 0.46; m.renderOrder = -1;
    cityGroup.add(m);
  });
}

/* ---------- 실제 지형 (Mapzen/NASA DEM) ---------- */
var terrainGroup = new THREE.Group();
world.add(terrainGroup);
function buildTerrain(t) {
  if (!t || !t.h) return;
  /* 지형은 한 번만 — 두 번 만들면 같은 면이 겹쳐 z-파이팅·메모리 낭비 */
  while (terrainGroup.children.length) {
    var old = terrainGroup.children.pop();
    if (old.geometry) old.geometry.dispose();
  }
  var N = t.n, S = t.size, half = S / 2;
  var pos = [], col = [], idx = [];
  var c = new THREE.Color();
  for (var i = 0; i < N; i++) {
    var z = -half + S * i / (N - 1);
    for (var j = 0; j < N; j++) {
      var x = -half + S * j / (N - 1);
      var h = t.h[i][j];
      pos.push(x, h - 1.0, z);
      if (h < 25) c.setHex(0x6c7a52);
      else if (h < 90) c.setHex(0x53663c);
      else if (h < 180) c.setHex(0x485c37);
      else if (h < 320) c.setHex(0x4d5b40);
      else if (h < 480) c.setHex(0x59604c);
      else c.setHex(0x6a6d5c);
      col.push(c.r, c.g, c.b);
    }
  }
  for (i = 0; i < N - 1; i++) {
    for (j = 0; j < N - 1; j++) {
      var a = i * N + j, b = a + 1, cc = a + N, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
  }
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  var mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.receiveShadow = false;
  terrainGroup.add(mesh);
}

/* ---------- 수영강 다리 ---------- */
var bridgeGroup = new THREE.Group();
world.add(bridgeGroup);
function buildBridges(list) {
  var deckMat = new THREE.MeshLambertMaterial({ color: 0xbfc3c2 });
  var steelMat = new THREE.MeshLambertMaterial({ color: 0x9aa7ad });
  var trussMat = new THREE.MeshLambertMaterial({ color: 0xcdd3d6 });
  var pierMat = new THREE.MeshLambertMaterial({ color: 0xa9a7a0 });
  var cableMat = new THREE.LineBasicMaterial({ color: 0xdfe6ea, transparent: true, opacity: 0.75 });
  (list || []).forEach(function (b) {
    /* 광안대교는 buildGwangalli()에서 실좌표로 따로 그린다(중복 방지) */
    if (b.kind === 'cable' || b.n === '광안대교') return;
    var g = new THREE.Group();
    var ry = PI - rad(b.hdg);
    var ax = hdir(b.hdg);
    var L = b.span, W = b.kind === 'cable' ? 24 : 17;
    /* 상판 */
    var deck = new THREE.Mesh(new THREE.BoxGeometry(W, 2.4, L), deckMat);
    deck.position.set(b.x, 8.2, b.z);
    deck.rotation.y = ry;
    deck.receiveShadow = true; deck.castShadow = true;
    g.add(deck);
    /* 교각 */
    var pierN = b.kind === 'cable' ? 3 : Math.max(2, Math.round(L / 70));
    for (var i = 1; i <= pierN; i++) {
      var t = (i / (pierN + 1) - 0.5) * L;
      var px = b.x + ax.x * t, pz = b.z + ax.z * t;
      var pier = new THREE.Mesh(new THREE.BoxGeometry(W * 0.55, 9, 5.5), pierMat);
      pier.position.set(px, 4.0, pz);
      pier.rotation.y = ry;
      g.add(pier);
    }
    /* 과정교는 반듯한 상판 + 교각만 (아치·트러스 없음) */
    /* 사장교 (광안대교) */
    if (b.kind === 'cable') {
      var pyH = 62;
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        var tz = s2 * L * 0.26;
        var pxz = { x: b.x + ax.x * tz, z: b.z + ax.z * tz };
        var pylon = new THREE.Mesh(new THREE.BoxGeometry(6, pyH, 7), deckMat);
        pylon.position.set(pxz.x, pyH / 2 + 8, pxz.z);
        pylon.rotation.y = ry;
        g.add(pylon);
        var pts = [];
        for (var c = -3; c <= 3; c++) {
          if (!c) continue;
          var cz2 = tz + c * L * 0.075;
          pts.push(new THREE.Vector3(pxz.x, pyH + 8, pxz.z));
          pts.push(new THREE.Vector3(b.x + ax.x * cz2, 9.6, b.z + ax.z * cz2));
        }
        var lg = new THREE.BufferGeometry().setFromPoints(pts);
        g.add(new THREE.LineSegments(lg, cableMat));
      }
    }
    bridgeGroup.add(g);
  });
}

/* ---------- 원형육교 (수영강변대로 × 과정교 교차로) ---------- */
function buildRoundBridge() {
  var g = new THREE.Group();
  var cx = -78, cz = 176, R = 13.5, H = 5.6;
  var mat = new THREE.MeshLambertMaterial({ color: 0xd9dcda });
  var ring = new THREE.Mesh(new THREE.RingGeometry(R - 3.2, R, 40), mat);
  ring.rotation.x = -PI / 2; ring.position.set(cx, H, cz);
  g.add(ring);
  var rail = new THREE.Mesh(new THREE.TorusGeometry(R, 0.35, 5, 40), mat);
  rail.rotation.x = PI / 2; rail.position.set(cx, H + 1.1, cz);
  g.add(rail);
  var rail2 = new THREE.Mesh(new THREE.TorusGeometry(R - 3.2, 0.35, 5, 40), mat);
  rail2.rotation.x = PI / 2; rail2.position.set(cx, H + 1.1, cz);
  g.add(rail2);
  for (var i = 0; i < 6; i++) {
    var a = (i / 6) * PI * 2 + 0.3;
    var col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, H, 8), mat);
    col.position.set(cx + Math.cos(a) * R, H / 2, cz + Math.sin(a) * R);
    g.add(col);
  }
  bridgeGroup.add(g);
}

/* ---------- 광안대교 (실제 제원·좌표, 빨간 표시) ----------
   OSM 실측: 현수교 주경간 구간 (35.14238,129.12493)→(35.14885,129.13115) = 918m
   센텀르엘 기준 방위 약 38°(북동) · 주탑 105m · 상판 약 45m
   남서 끝은 광안리 앞바다, 북동 끝은 민락동·우동 앞바다까지만 그린다(육상 구간 없음). */
var GWAN = { x1: 539.6, z1: 4850.5, x2: 1105.4, z2: 4130.4, ext: 620 };
function buildGwangalli() {
  var g = new THREE.Group();
  var px1 = GWAN.x1, pz1 = GWAN.z1, px2 = GWAN.x2, pz2 = GWAN.z2;
  var dx = px2 - px1, dz = pz2 - pz1;
  var main = Math.hypot(dx, dz);            /* 주경간 918m */
  var ux = dx / main, uz = dz / main;
  var ext = GWAN.ext;                       /* 바다 위 연장 */
  var cx = (px1 + px2) / 2, cz = (pz1 + pz2) / 2;
  var L = main + ext * 2;
  var hdg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
  var ry = PI - rad(hdg);
  var red = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  var red2 = new THREE.MeshBasicMaterial({ color: 0xc02626 });
  var cable = new THREE.LineBasicMaterial({ color: 0xff6b5a, transparent: true, opacity: 0.85 });
  function P(t) { return { x: cx + ux * t, z: cz + uz * t }; }

  /* 상판 (해수면 +45m) — 주탑 사이 주경간 + 양쪽 바다 위 연장만 */
  var deck = new THREE.Mesh(new THREE.BoxGeometry(20, 6, L), red);
  deck.position.set(cx, 45, cz);
  deck.rotation.y = ry;
  g.add(deck);
  /* 주탑 2개 (105m) — 실제 현수교 구간 양 끝 */
  [-1, 1].forEach(function (sd) {
    var p = P(sd * main / 2);
    var pylon = new THREE.Mesh(new THREE.BoxGeometry(6, 105, 8), red);
    pylon.position.set(p.x, 105 / 2, p.z);
    pylon.rotation.y = ry;
    g.add(pylon);
    var pts = [];
    for (var c = -10; c <= 10; c++) {
      if (!c) continue;
      var tt = sd * main / 2 + c * (main / 2) / 10;
      if (Math.abs(tt) > L / 2) continue;
      var q = P(tt);
      pts.push(new THREE.Vector3(p.x, 103, p.z));
      pts.push(new THREE.Vector3(q.x, 48, q.z));
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), cable));
  });
  /* 교각 (약 120m 간격) */
  for (var i = -10; i <= 10; i++) {
    if (!i) continue;
    var t = i * 120;
    if (Math.abs(t) > L / 2 - 40) continue;
    var pp = P(t);
    var pier = new THREE.Mesh(new THREE.BoxGeometry(7, 45, 6), red2);
    pier.position.set(pp.x, 22.5, pp.z);
    pier.rotation.y = ry;
    g.add(pier);
  }
  bridgeGroup.add(g);
  window.__gwangalli = { hdg: hdg.toFixed(0), len: Math.round(L), cx: Math.round(cx), cz: Math.round(cz) };
  labelDefs.push({ t: '광안대교', x: cx, y: 130, z: cz, cls: 'land', land: true, limit: 5200, probe: 48 });
  return g;
}

/* ---------- 저수조 · 유류탱크 ---------- */
function buildTanks(tanks) {
  var mat = new THREE.MeshLambertMaterial({ color: 0xc9cfd2 });
  var mat2 = new THREE.MeshLambertMaterial({ color: 0x8f989c });
  (tanks || []).forEach(function (t, i) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(t.r, t.r, t.h, 18), i % 2 ? mat2 : mat);
    m.position.set(t.x, t.h / 2, t.z);
    m.castShadow = true; m.receiveShadow = true;
    cityGroup.add(m);
    var cap = new THREE.Mesh(new THREE.CylinderGeometry(t.r * 1.02, t.r * 1.02, 0.5, 18), mat2);
    cap.position.set(t.x, t.h + 0.25, t.z);
    cityGroup.add(cap);
  });
}

/* ============================================================
   4. 101~106동
   ============================================================ */
var complexGroup = new THREE.Group();
world.add(complexGroup);
var wingMeshes = [];
var labelDefs = [];

/* 한 칸 = 1개 층. 창호 2짝 + 스팬드럴 + 창틀 음영을 그려 옆동·뒷동도 층·호수가 읽히게 */
function facadeTex(kind) {
  var W = 256, H = 128;
  var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  var g = cv.getContext('2d');
  var isTower = kind === 'tower';
  var base = isTower ? '#a9bfc9' : '#93a4ac';
  var spandrel = isTower ? '#6f7f89' : '#5d6d76';
  var glassTop = isTower ? '#e2f1f7' : '#c3d6de';
  var glassBot = isTower ? '#7fa8bc' : '#6b8794';
  /* 층 바닥 = 스팬드럴 띠 */
  g.fillStyle = spandrel; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.20)'; g.fillRect(0, 0, W, 3);
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, H - 7, W, 7);        /* 층간 그림자 */
  var gy = 12, gh = H - 24;
  /* 창호 두 짝 */
  for (var b = 0; b < 2; b++) {
    var x0 = 8 + b * 124, w = 112;
    var grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, glassTop); grd.addColorStop(0.55, base); grd.addColorStop(1, glassBot);
    g.fillStyle = grd; g.fillRect(x0, gy, w, gh);
    /* 하늘 반사 */
    var ref = g.createLinearGradient(x0, gy, x0 + w, gy + gh);
    ref.addColorStop(0, 'rgba(255,255,255,0.38)');
    ref.addColorStop(0.4, 'rgba(255,255,255,0.06)');
    ref.addColorStop(1, 'rgba(150,190,205,0.18)');
    g.fillStyle = ref; g.fillRect(x0, gy, w, gh);
    /* 창틀 */
    g.strokeStyle = 'rgba(226,232,236,0.95)'; g.lineWidth = 3;
    g.strokeRect(x0 + 1.5, gy + 1.5, w - 3, gh - 3);
    g.strokeStyle = 'rgba(60,74,84,0.35)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0 + w / 2, gy); g.lineTo(x0 + w / 2, gy + gh); g.stroke();
  }
  var t = new THREE.CanvasTexture(cv);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
var TEX = { tower: facadeTex('tower'), podium: facadeTex('podium') };
/* 층 슬래브(층선) — 날개 폴리곤을 그대로 따라가는 얇은 판을 InstancedMesh로 한 번에.
   예전에는 폴리곤의 바운딩 박스를 깔았는데, 쐐기형 3·6호는 박스가 실제 외벽보다 수 m 벌어져
   공중에 뜬 흰 판이 됐다. 이제 폴리곤을 바깥 법선 쪽으로 2.2cm만 키운 단면을 쓴다. */
var SLAB_H = 0.32;                 /* 층선 두께 */
var SLAB_LIP = 0.022;              /* 외벽 밖으로 내미는 폭 (2.2cm) */
var SLABS = {}, slabKeys = [], slabMeshes = [];
var SLAB_MAT = new THREE.MeshStandardMaterial({ color: 0xd2dade, roughness: 0.75, metalness: 0.15, side: THREE.DoubleSide });
/* CCW 폴리곤을 바깥 법선 방향으로 d 만큼 균등하게 키운다(모서리는 마이터, 최대 3d) */
function offsetPoly(pts, d) {
  var n = pts.length, area = 0, i;
  for (i = 0; i < n; i++) {
    var p0 = pts[i], q0 = pts[(i + 1) % n];
    area += p0[0] * q0[1] - q0[0] * p0[1];
  }
  var sg = area > 0 ? 1 : -1;
  function en(a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return [sg * dy / L, sg * -dx / L];
  }
  var out = [];
  for (i = 0; i < n; i++) {
    var a0 = pts[(i - 1 + n) % n], a1 = pts[i], a2 = pts[(i + 1) % n];
    var e1 = en(a0, a1), e2 = en(a1, a2);
    var mx = e1[0] + e2[0], my = e1[1] + e2[1], ml = Math.hypot(mx, my);
    if (ml < 1e-6) { out.push([a1[0] + e2[0] * d, a1[1] + e2[1] * d]); continue; }
    mx /= ml; my /= ml;
    var k = d / Math.max(0.35, mx * e2[0] + my * e2[1]);
    out.push([a1[0] + mx * k, a1[1] + my * k]);
  }
  return out;
}
/* 얇은 판 지오메트리 — 윗면·아랫면·옆면을 갖고 중심이 y=0 */
function slabGeo(pts) {
  var sh = new THREE.Shape(pts.map(function (p) { return new THREE.Vector2(p[0], -p[1]); }));
  var g = new THREE.ExtrudeGeometry(sh, { depth: SLAB_H, bevelEnabled: false, steps: 1, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -SLAB_H / 2, 0);
  return g;
}
function addSlab(key, pts, x, y, z, ry) {
  var s = SLABS[key];
  if (!s) { s = SLABS[key] = { geo: slabGeo(pts), list: [] }; slabKeys.push(key); }
  s.list.push([x, y, z, ry]);
}
function flushSlabs() {
  var m = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), e = new THREE.Euler();
  slabKeys.forEach(function (k) {
    var s = SLABS[k];
    if (!s.list.length) return;
    var im = new THREE.InstancedMesh(s.geo, SLAB_MAT, s.list.length);
    s.list.forEach(function (a, i) {
      e.set(0, a[3] || 0, 0); q.setFromEuler(e);
      p.set(a[0], a[1], a[2]);
      m.compose(p, q, s1);
      im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false; im.receiveShadow = true;
    im.userData = { dong: 0, wing: 'slab', lines: [] };
    slabMeshes.push(im);
    complexGroup.add(im);
  });
}

function facadeMat(kind, repX, repY, tint) {
  var map = TEX[kind].clone();
  map.needsUpdate = true;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  map.repeat.set(repX, repY);
  return new THREE.MeshStandardMaterial({ map: map, color: tint || 0xffffff, roughness: 0.28, metalness: 0.42 });
}

var MAT = {
  podium: new THREE.MeshStandardMaterial({ color: 0xbfc4c6, roughness: 0.55, metalness: 0.25 }),
  podiumGlass: new THREE.MeshStandardMaterial({ color: 0x2f4a58, roughness: 0.22, metalness: 0.5 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x8b969c, roughness: 0.8, metalness: 0.2 }),
  core: new THREE.MeshStandardMaterial({ color: 0xa9bcc6, roughness: 0.4, metalness: 0.35 }),
  slabEdge: new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.72, metalness: 0.18 }),
  ref: new THREE.MeshStandardMaterial({ color: 0xf07a3c, emissive: new THREE.Color(0x4a1d05), emissiveIntensity: 0.5, roughness: 0.6 }),
  crown: new THREE.MeshStandardMaterial({ color: 0x3d5563, emissive: new THREE.Color(0x2f7f95), emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.55 })
};

function addBox(w, h, d, mat, x, y, z, ry, noShadow) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = !noShadow;
  m.receiveShadow = true;
  return m;
}


/* 다각형 기둥 메시 — 옆면은 층 단위 창호 텍스처(UV: 8m 당 1칸, 높이는 nF 층) */
function prismMesh(pts, h, matSide, matTop, nF) {
  var geo = new THREE.BufferGeometry();
  var pos = [], uv = [], idx = [], cum = 0, i, n = pts.length;
  var half = h / 2;
  for (i = 0; i < n; i++) {
    var a = pts[i], b = pts[(i + 1) % n];
    var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    var u0 = cum / 8, u1 = (cum + len) / 8; cum += len;
    var base = pos.length / 3;
    pos.push(a[0], -half, a[1], b[0], -half, b[1], b[0], half, b[1], a[0], half, a[1]);
    uv.push(u0, 0, u1, 0, u1, nF, u0, nF);
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  var capBase = pos.length / 3;
  pos.push(0, half, 0); uv.push(0, 0);
  for (i = 0; i < n; i++) { pos.push(pts[i][0], half, pts[i][1]); uv.push(0, 0); }
  for (i = 0; i < n; i++) idx.push(capBase, capBase + 1 + i, capBase + 1 + ((i + 1) % n));
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.addGroup(0, idx.length - n * 3, 0);
  geo.addGroup(idx.length - n * 3, n * 3, 1);
  matSide.side = THREE.DoubleSide; matTop.side = THREE.DoubleSide;
  var m = new THREE.Mesh(geo, [matSide, matTop]);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/* ---------- 부지 경계 표시 ----------
   SITE_BOUND 는 위 1장에서 site.boundary_local_m(6점)로 확정. 예전 16점 배열은
   도로·보도까지 포함한 블록 경계여서 폐기했다(site.block_boundary_local_m). */
var siteBoundGroup = null;
function buildSiteBound() {
  /* 지면(z=0.62 포장)과 거의 같은 높이에 얇은 띠를 깔면 z-fighting으로 깜빡인다.
     ① 선·띠를 0.45m 위로, ② polygonOffset + depthWrite:false, ③ 띠 폭 1.6m → 0.7m */
  var g = new THREE.Group();
  g.name = 'siteBound';
  var Y = 1.05;
  var pts = SITE_BOUND.map(function (p) { return new THREE.Vector3(p[0], Y + 0.35, p[1]); });
  pts.push(pts[0].clone());
  var geo = new THREE.BufferGeometry().setFromPoints(pts);
  var line = new THREE.Line(geo, new THREE.LineBasicMaterial({
    color: 0xffc46b, transparent: true, opacity: 0.95, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  }));
  line.renderOrder = 6;
  line.frustumCulled = false;
  g.add(line);
  /* 위에서 볼 때도 보이게 — 폭 0.7m 얇은 띠, 지면 위로 띄우고 깊이쓰기 끔 */
  var mat = new THREE.MeshBasicMaterial({
    color: 0xffb347, transparent: true, opacity: 0.9, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  for (var i = 0; i < SITE_BOUND.length; i++) {
    var a = SITE_BOUND[i], b = SITE_BOUND[(i + 1) % SITE_BOUND.length];
    var dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    var m = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.7), mat);
    m.position.set((a[0] + b[0]) / 2, Y, (a[1] + b[1]) / 2);
    m.rotation.order = 'YXZ';
    m.rotation.y = -Math.atan2(dz, dx);
    m.rotation.x = -PI / 2;
    m.renderOrder = 6;
    g.add(m);
  }
  world.add(g);
  siteBoundGroup = g;
  return g;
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
  var podTop = floorY(PODIUM_FLOORS + 1, d);   /* 4F 상단 = 저층부 높이 */
  var bodyH = roofY(d) - podTop;      /* 옥상 슬래브까지 (기준층 3.15m 그대로) */
  var ry = PI - rad(d.face);

  function W2(px, py) {
    var r = rad(d.face), cf = Math.cos(r), sf = Math.sin(r);
    /* 로컬(x = 정면 기준 왼쪽, y = 정면 방향) → 월드 */
    return { x: d.x - px * cf + py * sf, z: d.z - px * sf - py * cf };
  }

  /* 저층부 1~4F — 세대 판을 살짝 키운 매스 */
  wingList(d).forEach(function (w) {
    var b = w.bb;
    var poly = w.poly.map(function (p) {
      return [b.cx + (p[0] - b.cx) * 1.06, b.cy + (p[1] - b.cy) * 1.06];
    });
    var m = prismMesh(poly, podTop * 0.80, MAT.podium, MAT.roof, 1);
    m.position.set(d.x, podTop * 0.40, d.z);
    m.rotation.y = ry;
    g.add(m);
  });
  var corePod = prismMesh(TOWER_POLY.core, podTop * 0.80, MAT.podium, MAT.roof, 1);
  corePod.position.set(d.x, podTop * 0.40, d.z);
  corePod.rotation.y = ry;
  g.add(corePod);

  /* 5F~ 본체 — 세대별 평면 그대로 입체화 */
  wingList(d).forEach(function (w) {
    var nF = Math.max(2, d.floors - PODIUM_FLOORS);
    var mSide = facadeMat('tower', 1, 1, 0xffffff);
    var mTop = new THREE.MeshStandardMaterial({ color: 0xbfc7cc, roughness: 0.85 });
    var mesh = prismMesh(w.poly, bodyH, mSide, mTop, nF);
    mesh.position.set(d.x, podTop + bodyH / 2, d.z);
    mesh.rotation.y = ry;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = { dong: d.id, wing: w.key, lines: w.lines, face: d.face };
    g.add(mesh);
    wingMeshes.push(mesh);

    /* 층별 슬라브(층선) — 날개 평면을 그대로 따라 외벽 밖 2.2cm만 내민다 */
    var sPoly = offsetPoly(w.poly, SLAB_LIP);
    for (var f = PODIUM_FLOORS + 1; f <= d.floors; f++) {
      addSlab(d.id + '-' + w.key, sPoly, d.x, floorY(f, d) - 0.05, d.z, ry);
    }
    /* 피난안전구역 띠 */
    d.ref.forEach(function (f) {
      if (f > d.floors) return;
      var fh = floorY(f + 1, d) - floorY(f, d);
      /* 몸통과 같은 폴리곤으로 겹쳐 그리면 z-fighting으로 주황 픽셀이 깜빡인다 → 6cm 밖으로 */
      var mref = prismMesh(offsetPoly(w.poly, 0.06), fh, MAT.ref, MAT.ref, 1);
      mref.position.set(d.x, floorY(f, d) + fh / 2, d.z);
      mref.rotation.y = ry;
      g.add(mref);
    });
    /* 옥탑 파라펫 */
    var mcap = prismMesh(w.poly, 1.3, MAT.roof, MAT.roof, 1);
    mcap.position.set(d.x, podTop + bodyH + 0.65, d.z);
    mcap.rotation.y = ry;
    g.add(mcap);
  });

  /* 코어 */
  var core = prismMesh(TOWER_POLY.core, bodyH, MAT.core, MAT.core, 1);
  core.position.set(d.x, podTop + bodyH / 2, d.z);
  core.rotation.y = ry;
  core.userData = { dong: d.id, wing: 'core', lines: [] };
  wingMeshes.push(core);            /* 코어도 가림·감사 레이캐스트 대상 (호실 선택은 lines 없음으로 제외) */
  g.add(core);

  var ty = topY(d);
  /* 옥상 슬래브~최고높이(도면 246.49~247.54m)까지 옥탑·파라펫 */
  var roofH = Math.max(2.0, ty - roofY(d));
  var crown = prismMesh(TOWER_POLY.core, roofH, MAT.crown, MAT.crown, 1);
  crown.position.set(d.x, roofY(d) + roofH / 2, d.z);
  crown.rotation.y = ry;
  g.add(crown);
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
    labelEls.push({ el: el, pos: new THREE.Vector3(d.x, d.y, d.z), land: !!d.land, dong: d.dong, limit: d.limit, probe: d.probe });
  });
}
var _v = new THREE.Vector3(), _rayDir = new THREE.Vector3();
var _ray = new THREE.Raycaster();
var _lc = 0, _occ = {}, _occT = {};
/* 가림 판정 — 광안대교·지형·주변 건물·우리 동을 모두 담은 높이 격자(4m)를
   카메라→라벨 시선으로 통과시킨다. v17은 우리 6개 동 날개만 상대로 레이캐스트해서
   민락동·수영동 건물에 가린 라벨이 그대로 떴다. */
function occluded(L) {
  /* probe: 라벨 자체 높이가 아니라 그 대상의 몸체 높이로 가림을 본다
     (광안대교 라벨은 130m 상공에 뜨지만, 판정은 상판 높이 48m 기준) */
  var y = (L.probe === undefined) ? L.pos.y : L.probe;
  return blockedTall(camera.position.x, camera.position.y, camera.position.z, L.pos.x, y, L.pos.z, 45);
}
function updateLabels() {
  var w = window.innerWidth, h = window.innerHeight;
  var now = performance.now();
  for (var i = 0; i < labelEls.length; i++) {
    var L = labelEls[i];
    _v.copy(L.pos).project(camera);
    var vis = _v.z < 1 && _v.z > -1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    if (vis) {
      var dist = camera.position.distanceTo(L.pos);
      if (L.land && dist > (L.limit || 2400)) vis = false;
      if (L.dong && dist > 2600) vis = false;
      if (vis && L.land && dist > 220) {
        if (_occT[i] === undefined || now - _occT[i] > 400) {
          _occ[i] = occluded(L); _occT[i] = now;
        }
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
  r = clamp(r, 12, 3200);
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
      var k = Math.pow(pinchD / d, 0.62);
      if (V.inside) V.dstFov = clamp(V.dstFov * k, 26, 76);
      else {
        var off = new THREE.Vector3().subVectors(V.dstPos, V.dstLook);
        var r = clamp(off.length() * k, 12, 3200);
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
  var dy = clamp(e.deltaY, -70, 70);
  if (V.inside) {
    V.dstFov = clamp(V.dstFov + dy * 0.010, 26, 76);
  } else {
    var off = new THREE.Vector3().subVectors(V.dstPos, V.dstLook);
    off.setLength(clamp(off.length() * Math.exp(dy * 0.00075), 12, 3200));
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
    hint.textContent = '해당호실 시점 · 화면을 끌어 좌우로 둘러보세요 · [단지 전체 보기]로 돌아갑니다';
  } else {
    V.inside = false;
    hideRoom();
    $('hint').textContent = '돌려보기 · 손가락으로 회전, 두 손가락으로 확대 · 동을 누르면 세대를 고를 수 있습니다';
  }
}
function overview(instant) {
  var look = new THREE.Vector3(SITE.x, 42, SITE.z);
  var aspect = window.innerWidth / window.innerHeight;
  var k = aspect < 1 ? 1.85 : (aspect < 1.4 ? 1.25 : 1);
  var pos = new THREE.Vector3(-300 * k, 340 * k, 424 * k).add(look);
  V.inside = false;
  hideRoom();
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
/* ---------- 해당호실 카메라 위치 ----------
   호실 평면(v6 폴리곤)의 주 조망 외벽 중심에서 바깥 법선 방향으로 0.95m,
   높이는 층 바닥 + 1.5m. 어떤 동의 폴리곤(코어·다른 호실 포함)에도 들어가지 않도록
   바깥에 놓이고, 폴리곤 안이면 더 밀어낸다. */
var CAM_OUT = 0.95;              /* 창호면 바깥으로 띄우는 거리 (m) */
var CAM_CORNER = 1.15;           /* 이면창 코너에서 대각선 바깥으로 띄우는 거리 (m) */
var CAM_CORNER_DUAL = 2.6;       /* 3·6호 이면창 코너 카메라 — 두 면에서 같이 떨어뜨린다 */
var CAM_EYE = 1.5;               /* 층 바닥에서 눈높이 (m) */

function polyInside(pts, x, z) {
  var c = false;
  for (var i = 0, n = pts.length; i < n; i++) {
    var x1 = pts[i][0], z1 = pts[i][1], x2 = pts[(i + 1) % n][0], z2 = pts[(i + 1) % n][1];
    if (((z1 > z) !== (z2 > z)) && (x < (x2 - x1) * (z - z1) / (z2 - z1) + x1)) c = !c;
  }
  return c;
}
/* 로컬 평면(x = 정면 기준 왼쪽, y = 정면 방향) → 월드 */
function unitFrame(d) {
  var r = rad(d.face), cf = Math.cos(r), sf = Math.sin(r);
  return {
    pt: function (px, py) { return { x: d.x - px * cf + py * sf, z: d.z - px * sf - py * cf }; },
    dir: function (px, py) { return { x: -cf * px + sf * py, z: -sf * px - cf * py }; }
  };
}
function polygonSafe(d, lx, lz) {
  /* 같은 동의 코어·모든 호실 폴리곤 밖인지 */
  if (polyInside(TOWER_POLY.core, lx, lz)) return false;
  var ws = wingList(d);
  for (var k = 0; k < ws.length; k++) {
    if (polyInside(ws[k].poly, lx, lz)) return false;
  }
  return true;
}
/* 점에서 폴리곤 변까지의 최단거리 */
function polyDist(pts, x, z) {
  var best = 1e9;
  for (var i = 0, n = pts.length; i < n; i++) {
    var a = pts[i], b = pts[(i + 1) % n];
    var dx = b[0] - a[0], dz = b[1] - a[1];
    var L2 = dx * dx + dz * dz;
    var t = L2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var ex = a[0] + dx * t - x, ez = a[1] + dz * t - z;
    var dd = Math.sqrt(ex * ex + ez * ez);
    if (dd < best) best = dd;
  }
  return best;
}
/* 다른 벽에서 4.5m 이상 떨어져 있어야 창밖이 가리지 않는다(근평면 3m 클리핑 포함) */
function wallClear(d, lx, lz, need, skip) {
  if (polyDist(TOWER_POLY.core, lx, lz) < need) return false;
  var ws = wingList(d);
  for (var k = 0; k < ws.length; k++) {
    if (skip && ws[k].poly === skip) continue;
    if (polyDist(ws[k].poly, lx, lz) < need) return false;
  }
  return true;
}
/* 주 조망 창호면(창 중심과 가장 가까운 변)과 그 바깥 법선 */
function faceNear(w, pt) {
  var poly = w.poly, best = null;
  for (var i = 0; i < poly.length; i++) {
    var a = poly[i], b = poly[(i + 1) % poly.length];
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    /* CCW 폴리곤의 바깥 법선 = (dy, -dx)/len */
    var nx = dy / len, ny = -dx / len;
    var d2 = (mx - pt[0]) * (mx - pt[0]) + (my - pt[1]) * (my - pt[1]);
    if (!best || d2 < best.d2) best = { d2: d2, i: i, mx: mx, my: my, nx: nx, ny: ny };
  }
  return best;
}
/* 폴리곤 i번 변을 창면 객체로 (정답 데이터가 변 번호를 줄 때) */
function faceAt(w, i) {
  var poly = w.poly, a = poly[i], b = poly[(i + 1) % poly.length];
  if (!a || !b) return null;
  var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  var nx = dy / L, ny = -dx / L;
  var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  return { i: i, mx: mx, my: my, nx: nx, ny: ny };
}
function unitFace(w) {
  if (w.faceIdx != null && w.faceIdx >= 0) { var f = faceAt(w, w.faceIdx); if (f) return f; }
  return faceNear(w, w.win);
}
/* 이면창 세대의 두 번째 창호면 */
function unitFace2(w) {
  if (w.face2Idx != null && w.face2Idx >= 0) { var f = faceAt(w, w.face2Idx); if (f) return f; }
  return w.win2 ? faceNear(w, w.win2) : null;
}
/* 두 직선의 교점 (폴리곤 두 변이 만나는 모서리) */
function lineInt(p1, p2, p3, p4) {
  var x1 = p1[0], y1 = p1[1], x2 = p2[0], y2 = p2[1];
  var x3 = p3[0], y3 = p3[1], x4 = p4[0], y4 = p4[1];
  var den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(den) < 1e-9) return null;
  var a = x1 * y2 - y1 * x2, b = x3 * y4 - y3 * x4;
  return { x: (a * (x3 - x4) - (x1 - x2) * b) / den, y: (a * (y3 - y4) - (y1 - y2) * b) / den };
}
/* 폴리곤 i번 변의 바깥 법선(CCW) */
function edgeNormal(poly, i) {
  var a = poly[i], b = poly[(i + 1) % poly.length];
  var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  return { nx: dy / len, ny: -dx / len };
}
/* 이 자리에서 좌우로 둘러볼 때 자기 동 벽에 막히지 않는 비율 (0~1) */
function fanClear(d, lx, lz, nx, ny) {
  var clear = 0, tot = 0;
  for (var ang = -110; ang <= 110; ang += 10) {
    tot++;
    var a = rad(ang), ca = Math.cos(a), sa = Math.sin(a);
    var dx = nx * ca - ny * sa, dy = nx * sa + ny * ca;
    var ok = true;
    for (var r = 2; r <= 24; r += 2) {
      if (!polygonSafe(d, lx + dx * r, lz + dy * r)) { ok = false; break; }
    }
    if (ok) clear++;
  }
  return clear / tot;
}
function unitCamPoint(dongId, line, flip, floor) {
  var d = DONG_BY_ID[dongId], u = unitGeom(dongId, line, floor);
  if (!d || !u) return null;
  var w = u.wing, f = unitFrame(d);
  var face = unitFace(w);
  if (!face) return null;
  var f2 = unitFace2(w);

  /* 참고 3D 기준으로 거실 방향을 교정한 라인(또는 최고층 244) —
     카메라는 그 방향의 벽 바닥 밖(창 밖)에 앉히고, 시선도 같은 방향이다. */
  if (!flip && dirOverridden(d, w, line, floor)) {
    var tb = bearingFor(d, w, line, floor);
    var A = windowAnchor(d, w, tb);
    var wpR = f.pt(A.mx + A.hx * A.off, A.my + A.hy * A.off);
    return { x: wpR.x, z: wpR.z, nx: A.hx, nz: A.hy, face: face, face2: f2, corner: !!A.vertex,
             ref: true, off: A.off, anchor: [A.mx, A.my] };
  }

  /* 반대쪽 창 — 주 창면과 가장 반대되는, 밖으로 트인 변 */
  if (flip) {
    var poly0 = w.poly, alt = null, nx0 = face.nx, ny0 = face.ny;
    for (var i0 = 0; i0 < poly0.length; i0++) {
      var a0 = poly0[i0], b0 = poly0[(i0 + 1) % poly0.length];
      var dx0 = b0[0] - a0[0], dy0 = b0[1] - a0[1], len0 = Math.hypot(dx0, dy0);
      if (len0 < 1e-6) continue;
      var ax0 = dy0 / len0, ay0 = -dx0 / len0;
      var dot0 = ax0 * nx0 + ay0 * ny0;
      if (dot0 > -0.55) continue;
      var cxm = (a0[0] + b0[0]) / 2, cym = (a0[1] + b0[1]) / 2;
      var px0 = cxm + ax0 * CAM_OUT, py0 = cym + ay0 * CAM_OUT;
      if (!polygonSafe(d, px0, py0)) continue;
      if (!wallClear(d, px0, py0, 4.5, w.poly)) continue;
      if (!alt || dot0 < alt.dot) alt = { dot: dot0, mx: cxm, my: cym, nx: ax0, ny: ay0 };
    }
    if (alt) {
      var of = CAM_OUT, pp = null;
      for (var k0 = 0; k0 < 12; k0++) {
        var lx0 = alt.mx + alt.nx * of, lz0 = alt.my + alt.ny * of;
        pp = f.pt(lx0, lz0);
        if (polygonSafe(d, lx0, lz0)) break;
        of += 0.45;
      }
      return { x: pp.x, z: pp.z, nx: alt.nx, nz: alt.ny, face: face };
    }
  }

  /* 정답 데이터 — 파일이 준 이면창 코너(두 창면이 실제로 만나는 점)에서 이등분선 바깥 */
  if (w.cornerFixed) {
    var X0 = { x: w.cornerFixed[0], y: w.cornerFixed[1] };
    var b0x = w.wn[0], b0y = w.wn[1];
    if (w.wn2) { b0x += w.wn2[0]; b0y += w.wn2[1]; }
    var b0l = Math.hypot(b0x, b0y);
    if (b0l > 0.2) {
      b0x /= b0l; b0y /= b0l;
      var off0 = w.camOff || CAM_CORNER_DUAL;
      var c0x = X0.x + b0x * off0, c0y = X0.y + b0y * off0, g0 = 0;
      while (!polygonSafe(d, c0x, c0y) && g0 < 14) {
        off0 += 0.4; c0x = X0.x + b0x * off0; c0y = X0.y + b0y * off0; g0++;
      }
      if (polygonSafe(d, c0x, c0y)) {
        var wp0 = f.pt(c0x, c0y);
        return { x: wp0.x, z: wp0.z, nx: b0x, nz: b0y, face: face, face2: f2, corner: true,
                 cornerPt: X0, off: off0 };
      }
    }
  }

  /* 이면창 코너 — 모든 호실. 두 창면이 만나는 바깥 모서리에서 이등분선 바깥으로 */
  if (f2) {
    var pa = w.poly[face.i], pb = w.poly[(face.i + 1) % w.poly.length];
    var pc = w.poly[f2.i], pd = w.poly[(f2.i + 1) % w.poly.length];
    var X = lineInt(pa, pb, pc, pd);
    if (!X) {
      /* 두 창면이 한 꼭짓점을 공유하지 않으면(챔퍼·반전 도형) 폴리곤 꼭짓점 중
         두 창면에 가장 가까운 점을 코너로 쓴다 */
      var bestV = null;
      for (var vi = 0; vi < w.poly.length; vi++) {
        var vv = w.poly[vi];
        var d1 = polyDist([[pa[0], pa[1]], [pb[0], pb[1]]], vv[0], vv[1]);
        var d2 = polyDist([[pc[0], pc[1]], [pd[0], pd[1]]], vv[0], vv[1]);
        if (d1 + d2 > 10) continue;                       /* 두 창면에서 너무 먼 꼭짓점 제외 */
        var rr = Math.hypot(vv[0], vv[1]);                /* 코어에서 먼(바깥) 꼭짓점 우선 */
        if (!bestV || rr > bestV.r) bestV = { r: rr, x: vv[0], y: vv[1] };
      }
      if (bestV) X = { x: bestV.x, y: bestV.y };
    }
    if (X) {
      var bx = face.nx + f2.nx, by = face.ny + f2.ny, bl = Math.hypot(bx, by);
      if (bl > 0.2) {
        bx /= bl; by /= bl;
        var offC = w.camOff || CAM_CORNER_DUAL;
        var cx1 = X.x + bx * offC, cy1 = X.y + by * offC, gC = 0;
        while (!polygonSafe(d, cx1, cy1) && gC < 14) {
          offC += 0.4; cx1 = X.x + bx * offC; cy1 = X.y + by * offC; gC++;
        }
        if (polygonSafe(d, cx1, cy1)) {
          var wpC = f.pt(cx1, cy1);
          return { x: wpC.x, z: wpC.z, nx: bx, nz: by, face: face, face2: f2, corner: true,
                   cornerPt: { x: X.x, y: X.y }, off: offC };
        }
      }
    }
  }

  /* 폴백 — 주 창면 중점 바깥 */
  var off3 = CAM_OUT, p3 = null;
  for (var k3 = 0; k3 < 12; k3++) {
    var lx3 = face.mx + face.nx * off3, lz3 = face.my + face.ny * off3;
    p3 = f.pt(lx3, lz3);
    if (polygonSafe(d, lx3, lz3)) break;
    off3 += 0.45;
  }
  return { x: p3.x, z: p3.z, nx: face.nx, nz: face.ny, face: face };
}

function viewUnit(dongId, line, floor, flip) {
  var u = unitGeom(dongId, line, floor);
  if (!u) return;
  var cp = unitCamPoint(dongId, line, flip, floor);
  if (!cp) return;
  var wd = unitFrame(DONG_BY_ID[dongId]).dir(cp.nx, cp.nz);
  /* 카메라는 창밖(또는 이면창 코너)에 앉지만, 보는 방향은 그 호실 창 법선을 따른다.
     (코너 이등분선으로 보면 정작 그 호실이 향한 옆동이 시야 밖으로 밀린다) */
  var vd = flip ? { x: wd.x, z: wd.z } : { x: u.nx, z: u.nz };
  var y = floorY(floor, DONG_BY_ID[dongId]) + CAM_EYE;
  var pos = new THREE.Vector3(cp.x, y, cp.z);
  var look = new THREE.Vector3(pos.x + vd.x * 120, y - 7, pos.z + vd.z * 120);
  flyTo(pos, look, 1100, true);
  showRoom(vd, y);
  showFaceLabel(dongId, line, y, vd, floor);
  /* 반대쪽 창이 없는 평면이면 버튼을 숨긴다 */
  var bf = $('btn-flip');
  if (bf) {
    var alt = unitCamPoint(dongId, line, true, floor);
    var hasAlt = alt && (Math.abs(alt.x - cp.x) > 0.3 || Math.abs(alt.z - cp.z) > 0.3);
    bf.style.display = hasAlt ? '' : 'none';
  }
}

/* ---------- 마주 보는 동·호수 라벨 (해당호실 보기에서만) ---------- */
var faceLblEl = null, faceLblItem = null;
function showFaceLabel(dongId, line, y, vd, floor) {
  var d = DONG_BY_ID[dongId];
  var u0 = unitGeom(dongId, line, floor);
  if (!d || !u0) return;
  if (!faceLblEl) {
    faceLblEl = document.createElement('div');
    faceLblEl.className = 'lbl face';
    $('labels').appendChild(faceLblEl);
    faceLblItem = { el: faceLblEl, pos: new THREE.Vector3() };
  }
  var vh = (Math.atan2(vd.x, -vd.z) * 180 / Math.PI + 360) % 360;
  var best = null;
  DONG.forEach(function (n) {
    if (n.id === dongId) return;
    [1, 2, 3, 4, 5, 6].forEach(function (ln) {
      (function () {
        var uu = unitGeom(n.id, ln);
        if (!uu) return;
        var dx = uu.wx - u0.wx, dz = uu.wz - u0.wz;
        var dd = Math.hypot(dx, dz);
        if (dd < 8 || dd > 170) return;
        var hb = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
        var diff = Math.abs(((hb - vh + 540) % 360) - 180);
        if (diff > 38) return;               /* 시선에서 38도 이내 */
        var sc = dd + diff * 0.55;   /* 가까운 세대 우선 */
        if (!best || sc < best.sc) best = { sc: sc, id: n.id, line: ln, x: uu.wx, z: uu.wz, dist: dd, diff: diff };
      })();
    });
  });
  if (!best) { faceLblEl.classList.add('hide'); return; }
  faceLblEl.textContent = best.id + '동 ' + best.line + '호 · ' + Math.round(best.dist) + 'm';
  faceLblItem.pos.set(best.x, y + 3.2, best.z);
  faceLblEl.classList.remove('hide');
}
function drawFaceLabel() {
  if (!faceLblEl || !faceLblItem) return;
  if (!V.inside) { faceLblEl.classList.add('hide'); return; }
  var p = faceLblItem.pos;
  if (!p.lengthSq()) { faceLblEl.classList.add('hide'); return; }
  _v.copy(p).project(camera);
  var w = window.innerWidth, h = window.innerHeight;
  var vis = _v.z < 1 && _v.z > -1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
  if (!vis) { faceLblEl.classList.add('hide'); return; }
  faceLblEl.classList.remove('hide');
  var sx = (_v.x * 0.5 + 0.5) * w;
  if (Math.abs(sx - w / 2) < 95) sx = w / 2 + (sx >= w / 2 ? 110 : -110);
  faceLblEl.style.transform = 'translate(-50%,-50%) translate(' +
    sx.toFixed(1) + 'px,' + ((-_v.y * 0.5 + 0.5) * h).toFixed(1) + 'px)';
}
function hideFaceLabel() {
  if (faceLblEl) faceLblEl.classList.add('hide');
}

/* ============================================================
   6-b. 실내 창가 오버레이 (해당호실 보기)
   ============================================================ */
var roomEl = $('room'), floorCv = $('floorcv'), floorCtx = null, roomOn = false, roomDir = null;
if (floorCv) floorCtx = floorCv.getContext('2d');

function showRoom(vd, y) {
  if (!roomEl) return;
  roomOn = true;
  roomDir = vd;
  roomEl.hidden = false;
  drawFloor();
}
function hideRoom() {
  if (!roomEl) return;
  roomOn = false;
  roomEl.hidden = true;
  hideFaceLabel();
}
/* 바닥 원목 + 창살 그림자 */
function drawFloor() {
  if (!roomOn || !floorCtx) return;
  var W = floorCv.clientWidth || window.innerWidth;
  var H = floorCv.clientHeight || Math.round(window.innerHeight * 0.3);
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (floorCv.width !== Math.round(W * dpr) || floorCv.height !== Math.round(H * dpr)) {
    floorCv.width = Math.round(W * dpr);
    floorCv.height = Math.round(H * dpr);
  }
  var g = floorCtx;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);

  /* 원목 마루 */
  var grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#d3ac7c'); grd.addColorStop(0.35, '#dab98c'); grd.addColorStop(1, '#c9a374');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  var plank = H / 5.2;
  for (var i = 0; i < 26; i++) {
    var y0 = -H * 0.2 + i * plank;
    g.strokeStyle = 'rgba(120,86,52,' + (0.10 + (i % 3) * 0.03) + ')';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, y0); g.lineTo(W, y0 + 3); g.stroke();
  }
  for (var k = 0; k < 90; k++) {
    g.strokeStyle = 'rgba(150,112,70,' + (0.05 + Math.random() * 0.06) + ')';
    g.lineWidth = 1;
    var yy = Math.random() * H, x0 = Math.random() * W;
    g.beginPath(); g.moveTo(x0, yy); g.quadraticCurveTo(x0 + 30, yy + 1.4, x0 + 70, yy); g.stroke();
  }

  /* 창살 그림자 — 태양 방위·고도 반영 */
  var sunA = lastSun ? lastSun.az : 200;
  var alt = lastSun ? lastSun.alt : 30;
  var rel = ((sunA - (roomDir ? hdgOf(roomDir.x, roomDir.z) : 0)) + 540) % 360 - 180;
  var vis = Math.abs(rel) < 88 && alt > 2;
  if (vis) {
    var skew = Math.tan(rad(rel)) * H * 1.35;
    var op = clamp(alt / 26, 0.22, 0.62);
    var mull = [0.02, 0.34, 0.665, 0.99];
    for (var m = 0; m < mull.length; m++) {
      var x = mull[m] * W;
      var w = 16 + (m === 0 || m === 3 ? 8 : 0);
      g.save();
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + w, 0);
      g.lineTo(x + w + skew, H); g.lineTo(x + skew, H);
      g.closePath();
      g.fillStyle = 'rgba(96,62,30,' + op + ')';
      g.fill();
      g.restore();
    }
    /* 창틀 위/아래 그림자 */
    g.fillStyle = 'rgba(96,62,30,' + (op * 0.8) + ')';
    g.fillRect(0, 0, W, 8);
    g.fillStyle = 'rgba(96,62,30,' + (op * 0.45) + ')';
    g.fillRect(0, 8, W, 4);
    /* 햇빛 받은 부분 밝게 */
    var lg = g.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, 'rgba(255,232,190,' + (op * 1.5) + ')');
    lg.addColorStop(1, 'rgba(255,232,190,0)');
    g.fillStyle = lg; g.fillRect(0, 0, W, H * 0.7);
  }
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
var curSeason = 0, curMin = 720, sunOn = true, lastSun = null;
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
  lastSun = { alt: alt, az: az };
  if (roomOn) drawFloor();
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
    var u = unitGeom(dongId, line, floor);
    if (!u) return;
    var col = statusColor(LISTINGS[k]);
    if (!markerTextures[col]) markerTextures[col] = markerTex(col);
    var vd = { x: u.nx, z: u.nz };
    var w = 4.6;
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 2.7),
      new THREE.MeshBasicMaterial({ map: markerTextures[col], transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    var y = floorY(floor, DONG_BY_ID[dongId]) + 1.6;
    m.position.set(u.wx + vd.x * 0.4, y, u.wz + vd.z * 0.4);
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
var selNotice = '';
var REF = null;                                   /* 3d-ref-view.json — 참고 3D 조사값(조망·가림·겨울 일조) */
function loadRef() {
  return fetch('3d-ref-view.json?v=1').then(function (r) {
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }).then(function (j) { REF = j; return j; }).catch(function () { REF = null; return null; });
}
/* 층별 참고 레코드 — 가장 가까운 샘플층(10·25·40·55·67, 104동은 48 / 일부 36층)을 고른다 */
function refFloor(dongId, line, floor) {
  if (!REF || !REF.dongs) return null;
  var dj = REF.dongs[String(dongId)]; if (!dj) return null;
  var ln = dj.lines && dj.lines[String(line)]; if (!ln || !ln.floors) return null;
  var keys = Object.keys(ln.floors).map(Number).sort(function (a, b) { return a - b; });
  if (!keys.length) return null;
  var best = keys[0];
  for (var i = 0; i < keys.length; i++) if (Math.abs(keys[i] - floor) < Math.abs(best - floor)) best = keys[i];
  return { floor: best, exact: best === floor, rec: ln.floors[String(best)] };
}
function compass8(a) {
  var names = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  return names[Math.round(((((a % 360) + 360) % 360) / 45)) % 8];
}
function nearText(s) {
  s = String(s || '');
  if (!s) return '–';
  if (/없음/.test(s)) return '가림 없음 (150m 안)';
  var m = s.match(/(\d+)%\s*가림/);
  return m ? '150m 안 건물 ' + m[1] + '% 가림' : s;
}
function sunHtml(living, bed) {
  return '거실 ' + esc(String(living || '없음')) + '<br>침실1 ' + esc(String(bed || '없음'));
}
function typeAt(dongId, line, floor) {
  var t = (LINE_TYPE[dongId] || {})[line] || '';
  var units = BOARD.units || [];
  for (var i = 0; i < units.length; i++) {
    var u = units[i];
    if (u[0] === dongId && u[1] === line && u[2] === floor) return u[3] || t;
  }
  return t;
}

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
  var d = DONG_BY_ID[sel.dong];
  var topF = d ? d.floors : 0;
  for (var l = 1; l <= 6; l++) {
    var b = document.createElement('button');
    var noTop = sel.floor >= topF && floorRange(sel.dong, l).hi < topF;   /* 최고층에 2호 없음 */
    b.className = 'ch' + (l === sel.line ? ' on' : '') + (noTop ? ' off' : '');
    b.innerHTML = l + '호<small>' + (noTop ? '없음' : typeAt(sel.dong, l, sel.floor)) + '</small>';
    if (noTop) b.title = topF + '층에는 ' + l + '호가 없습니다';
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
  if (az >= 240 && az < 300) return '수영강 · 강변';
  if (az >= 200 && az < 240) return '수영강 하류';
  if (az >= 300 && az < 335) return '서측 주거지 방면';
  if (az >= 335 || az < 25) return '재송역 · 반여 방면';
  if (az >= 25 && az < 70) return '장산 · 재송동 방면';
  if (az >= 70 && az < 115) return '재송동 · 해운대로 방면';
  if (az >= 115 && az < 160) return '센텀시티 · 벡스코 방면';
  return '과정교 · 센텀시티 방면';
}
/* 호실 방위 — 창 법선 normal_bearing 기준(최고층 1호는 244 펜트하우스 방향으로 바뀜).
   광안대교 가시율은 이 방위와 창밖 카메라 자리에서 레이캐스트로 판정한다. */
function unitHdg(d, w, line, floor) {
  var b = bearingFor(d, w, line, floor);
  if (b != null) return b;
  var f = unitFrame(d), v = f.dir(w.wn[0], w.wn[1]);
  return (deg(Math.atan2(v.x, -v.z)) + 360) % 360;
}
function viewText(dongId, line, floor) {
  var d = DONG_BY_ID[dongId], w = wingFor(d, line);
  if (!d || !w) return '–';
  var az = unitHdg(d, w, line, floor);
  var vis = bridgeVis(dongId, line, floor);
  var t = compass16(az) + ' · ' + describeView(az);
  if (vis <= 0) return t;
  return t + ' · 광안대교 ' + (vis <= 30 ? '일부' : '조망') + ' (가시 ' + vis + '%)';
}
function paintCard() {
  var info = unitInfo(sel.dong, sel.line, sel.floor);
  $('card').hidden = false;
  $('c-unit').textContent = sel.dong + '동 ' + sel.line + '호';
  var pyeong = info.area ? (info.area / 3.3058).toFixed(1) : '';
  var tname = info.type === '244' ? '244㎡ 펜트하우스' : (info.type ? info.type + '형' : '');
  $('c-type').textContent = tname +
    (info.area ? ' · 전용 ' + info.area.toFixed(2) + '㎡' + (pyeong ? ' (' + pyeong + '평)' : '') : '');
  $('c-price').textContent = info.price ? fmtWon(info.price) : '–';
  var u = unitGeom(sel.dong, sel.line, sel.floor);
  var rf = refFloor(sel.dong, sel.line, sel.floor);
  var vis = bridgeVis(sel.dong, sel.line, sel.floor);
  /* 거실 방향 — 창 법선(참고 3D 기준) */
  $('c-dir').textContent = u ? '주로 ' + compass8(u.bearing) + '쪽' : '–';
  if (rf && rf.rec && rf.rec.view) {
    var vh = esc(String(rf.rec.view).replace(/,\s*/g, ' · '));
    if (vis > 0) vh += '<br><span class="br">광안대교 ' + (vis <= 30 ? '일부' : '조망') + ' (가시 ' + vis + '%)</span>';
    $('c-view').innerHTML = vh;
    $('c-near').textContent = nearText(rf.rec.near);
    $('c-sun').innerHTML = sunHtml(rf.rec.sun_living, rf.rec.sun_bed1);
    $('c-refnote').textContent = '겨울 12/25 기준' + (rf.exact ? '' : ' · 가장 가까운 기준층 ' + rf.floor + '층 값');
    $('c-refnote').hidden = false;
  } else {
    $('c-view').textContent = u ? viewText(sel.dong, sel.line, sel.floor) : '–';
    $('c-near').textContent = '–';
    $('c-sun').textContent = '–';
    $('c-refnote').hidden = true;
  }
  if (selNotice) { $('c-notice').textContent = selNotice; $('c-notice').hidden = false; }
  else $('c-notice').hidden = true;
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
  var u = unitGeom(sel.dong, sel.line, sel.floor);
  if (!u) return;
  if (!selRing) {
    selRing = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.0),
      new THREE.MeshBasicMaterial({ color: 0x2fd4b6, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })
    );
    selRing.renderOrder = 5;
    world.add(selRing);
  }
  var vd = { x: u.nx, z: u.nz };
  var y = floorY(sel.floor, DONG_BY_ID[sel.dong]) + 1.6;
  selRing.position.set(u.wx + vd.x * 0.35, y, u.wz + vd.z * 0.35);
  selRing.lookAt(selRing.position.x + vd.x, y, selRing.position.z + vd.z);
}
function selectDong(id, fly) {
  sel.dong = id;
  selNotice = '';
  paintDongs(); paintLines(); paintCard();
  if (fly) viewDong(DONG_BY_ID[id]);
}
function selectLine(l) {
  var d = DONG_BY_ID[sel.dong];
  sel.line = l;
  selNotice = '';
  if (d && sel.floor >= d.floors && floorRange(sel.dong, l).hi < d.floors) {
    sel.floor = floorRange(sel.dong, l).hi;
    selNotice = d.floors + '층에는 ' + l + '호가 없어 ' + sel.floor + '층으로 내렸습니다';
  }
  paintLines(); paintCard();
}
function selectUnit(dongId, line, floor, fly) {
  sel.dong = dongId; sel.line = line; sel.floor = floor;
  selNotice = '';
  paintDongs(); paintLines(); paintCard();
  if (fly) viewUnit(dongId, line, sel.floor);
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
    var axi = { x: -Math.cos(rad(ud.face)), z: Math.sin(rad(ud.face)) };
    var along = (hits[0].point.x - ud.cx) * axi.x + (hits[0].point.z - ud.cz) * axi.z;
    line = along < 0 ? ud.lines[0] : ud.lines[1];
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
  selNotice = '';
  paintLines(); paintCard();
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
if ($('tg-bound')) $('tg-bound').onclick = function () {
  if (!siteBoundGroup) return;
  siteBoundGroup.visible = !siteBoundGroup.visible;
  this.classList.toggle('on', siteBoundGroup.visible);
};
$('card-x').onclick = function () { $('card').hidden = true; };
$('c-go').onclick = function () { viewUnit(sel.dong, sel.line, sel.floor); };
if ($('btn-flip')) $('btn-flip').onclick = function () { viewUnit(sel.dong, sel.line, sel.floor, true); };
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
   9-b. 조망 가시성 — 높이 격자(4m) DDA 레이캐스트
   · 지형(DEM) + 주변 OSM 건물 + 우리 6개 동 날개를 한 장의 높이장으로 굽고
   · 호실 창가 눈높이(y=층바닥+1.5m)에서 광안대교 상판 16지점으로 광선을 쏘아
     지형·건물 높이에 막히는지 본다. 감으로 만든 문구가 아니라 계산값이다.
   ============================================================ */
var VOX = null, VIEW_ENV = null;
/* 지형·주변자료가 둘 다 온 뒤 한 번만 굽는다(둘 중 하나가 늦으면 결과가 달라짐) */
function buildViewGridIfReady() {
  if (!VIEW_ENV || !window.__terrain) return;
  buildViewGrid(VIEW_ENV, window.__terrain);
  for (var k in BRIDGE_CACHE) delete BRIDGE_CACHE[k];
  if (typeof paintCard === 'function' && sel && DONG_BY_ID[sel.dong]) paintCard();
}
function buildViewGrid(env, terr) {
  var X0 = -500, X1 = 1800, Z0 = -600, Z1 = 5600, CS = 4;
  var nx = Math.ceil((X1 - X0) / CS), nz = Math.ceil((Z1 - Z0) / CS);
  var H = new Float32Array(nx * nz);
  var i, j, k, gx, gz;
  VOX = { X0: X0, Z0: Z0, CS: CS, nx: nx, nz: nz, H: H };

  /* 지형 */
  if (terr && terr.h && terr.n) {
    var N = terr.n, S = terr.size, half = S / 2;
    for (gz = 0; gz < nz; gz++) {
      var zc = Z0 + (gz + 0.5) * CS;
      var fi = (zc + half) / S * (N - 1);
      if (fi < 0 || fi > N - 1) continue;
      var i0 = Math.round(fi);
      for (gx = 0; gx < nx; gx++) {
        var xc = X0 + (gx + 0.5) * CS;
        var fj = (xc + half) / S * (N - 1);
        if (fj < 0 || fj > N - 1) continue;
        H[gz * nx + gx] = terr.h[i0][Math.round(fj)];
      }
    }
  }

  /* 건물·우리 날개 다각형을 높이로 덮어쓴다 */
  function fill(pts, h) {
    var x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, p;
    for (p = 0; p < pts.length; p++) {
      if (pts[p][0] < x0) x0 = pts[p][0];
      if (pts[p][0] > x1) x1 = pts[p][0];
      if (pts[p][1] < z0) z0 = pts[p][1];
      if (pts[p][1] > z1) z1 = pts[p][1];
    }
    var a = Math.max(0, Math.floor((x0 - X0) / CS)), b = Math.min(nx - 1, Math.ceil((x1 - X0) / CS));
    var c = Math.max(0, Math.floor((z0 - Z0) / CS)), d = Math.min(nz - 1, Math.ceil((z1 - Z0) / CS));
    for (var r = c; r <= d; r++) {
      var zz = Z0 + (r + 0.5) * CS;
      for (var q = a; q <= b; q++) {
        var xx = X0 + (q + 0.5) * CS;
        var inside = false;
        for (var e = 0, f = pts.length; e < f; e++) {
          var p1 = pts[e], p2 = pts[(e + 1) % f];
          if (((p1[1] > zz) !== (p2[1] > zz)) &&
              (xx < (p2[0] - p1[0]) * (zz - p1[1]) / (p2[1] - p1[1]) + p1[0])) inside = !inside;
        }
        if (inside) { k = r * nx + q; if (H[k] < h) H[k] = h; }
      }
    }
  }
  ((env && env.buildings) || []).forEach(function (b) {
    if (!b.p || b.p.length < 3) return;
    fill(b.p, Math.max(3, Math.min(260, b.h || 10)));
  });
  DONG.forEach(function (d) {
    var r = rad(d.face), cf = Math.cos(r), sf = Math.sin(r);
    var toW = function (p) { return [d.x - p[0] * cf + p[1] * sf, d.z - p[0] * sf - p[1] * cf]; };
    wingList(d).forEach(function (w) { fill(w.poly.map(toW), d.h); });
    fill(TOWER_POLY.core.map(toW), d.h);       /* 코어도 하나의 덩어리로 */
  });
}
/* 시선 위에 지형·건물이 있으면 true
   skipM: 시선 시작부분에서 건너뛸 거리. 호실 창가(내 날개 밖 0.95m)는 12m,
   카메라가 건물 높이 기둥 안에 들어간 경우(라벨 판정)는 45m로 건너뛴다. */
function blockedTall(ox, oy, oz, tx, ty, tz, skipM) {
  if (!VOX) return false;
  var skip = skipM === undefined ? 12 : skipM;
  var dx = tx - ox, dy = ty - oy, dz = tz - oz;
  var L = Math.sqrt(dx * dx + dz * dz);
  var n = Math.max(12, Math.ceil(L / (VOX.CS * 0.5)));
  for (var i = 0; i < n; i++) {
    var t = (i + 0.5) / n, dd = t * L;
    if (dd < skip) continue;
    var x = ox + dx * t, z = oz + dz * t, y = oy + dy * t;
    var gx = (x - VOX.X0) / VOX.CS | 0, gz = (z - VOX.Z0) / VOX.CS | 0;
    if (gx < 0 || gz < 0 || gx >= VOX.nx || gz >= VOX.nz) continue;
    if (VOX.H[gz * VOX.nx + gx] > y) return true;
  }
  return false;
}
var BRIDGE_PTS = null, BRIDGE_CACHE = {};
function bridgePoints() {
  if (BRIDGE_PTS) return BRIDGE_PTS;
  var dx = GWAN.x2 - GWAN.x1, dz = GWAN.z2 - GWAN.z1, main = Math.hypot(dx, dz);
  var ux = dx / main, uz = dz / main, L = main + 2 * GWAN.ext;
  var cx = (GWAN.x1 + GWAN.x2) / 2, cz = (GWAN.z1 + GWAN.z2) / 2, a = [];
  for (var i = 0; i < 16; i++) {
    var t = -L / 2 + (i + 0.5) * L / 16;
    a.push([cx + ux * t, 47, cz + uz * t]);
  }
  BRIDGE_PTS = a;
  return a;
}
/* 동·호·층에서 광안대교 상판이 보이는 비율(0~100). 한 번 계산하면 캐시
   · 창면 밐선에서 ±75°를 벗어난 지점은 그 창으로 볼 수 없으므로 제외
     (건물 반대편을 향한 호실이 "광안대교 조망"으로 나오는 것을 막는다) */
var BRIDGE_FOV = 75;
function bridgeVis(dongId, line, floor) {
  var key = dongId + '-' + line + '-' + floor;
  if (BRIDGE_CACHE[key] !== undefined) return BRIDGE_CACHE[key];
  var d = DONG_BY_ID[dongId], w = wingFor(d, line);
  var cp = (d && w && VOX) ? unitCamPoint(dongId, line, false, floor) : null;
  if (!cp) { BRIDGE_CACHE[key] = 0; return 0; }
  var y = floorY(floor, d) + CAM_EYE, pts = bridgePoints(), vis = 0;
  var hd = unitHdg(d, w, line, floor);
  for (var i = 0; i < pts.length; i++) {
    var bx = pts[i][0] - cp.x, bz = pts[i][2] - cp.z;
    var bd = (deg(Math.atan2(bx, -bz)) + 360) % 360;
    var dd = Math.abs(((bd - hd + 540) % 360) - 180);
    if (dd > BRIDGE_FOV) continue;
    if (!blockedTall(cp.x, y, cp.z, pts[i][0], pts[i][1], pts[i][2])) vis++;
  }
  var r = Math.round(vis / pts.length * 100);
  BRIDGE_CACHE[key] = r;
  return r;
}

/* ============================================================
   10. 시작
   ============================================================ */
function addRoadLabels(env) {
  var want = { '센텀동로': 1, '수영강변대로': 1 };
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
function showWingsFallback() {
  var msg = document.createElement('div');
  msg.textContent = '미리보기 배치(' + WINGS_URL.split('/').pop().split('?')[0] + ')를 찾지 못해 기본 배치로 표시합니다.';
  msg.style.cssText = 'position:fixed;left:16px;bottom:18px;z-index:60;background:rgba(24,32,38,.88);color:#f3f6f8;' +
    'font:500 13px/1.45 -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;padding:10px 14px;border-radius:10px;' +
    'max-width:min(78vw,420px);box-shadow:0 6px 18px rgba(0,0,0,.25);opacity:1;transition:opacity .4s';
  document.body.appendChild(msg);
  setTimeout(function () { msg.style.opacity = '0'; }, 9000);
  setTimeout(function () { if (msg.parentNode) msg.parentNode.removeChild(msg); }, 9500);
}
function boot() {
  if (boot._done) return;
  boot._done = true;
  var bar = $('ld-bar');
  bar.style.width = '18%';
  var refPromise = loadRef();
  var envPromise = fetch('centum-3d-env.json?v=10').then(function (r) { return r.json(); }).catch(function () { return null; });
  var wingsPromise = fetch(WINGS_URL).then(function (r) {
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }).then(function (j) { return applyWings(j) ? j : null; }).catch(function () {
    if (WINGS_URL === WINGS_DEFAULT) return null;
    /* 미리보기 파일이 없으면 기본 데이터로 폴백 (콘솔 에러 대신 안내) */
    WINGS_FALLBACK = true;
    if (window.console) console.warn('[3d] 미리보기 데이터 없음:', WINGS_URL, '→ 기본 배치로 표시');
    return fetch(WINGS_DEFAULT).then(function (r) { return r.json(); })
      .then(function (j) { return applyWings(j) ? j : null; }).catch(function () { return null; });
  });
  fetch('centum-3d-terrain.json?v=3').then(function (r) { return r.json(); })
    .then(function (t) { window.__terrain = t; buildTerrain(t); buildViewGridIfReady(); })
    .catch(function () {});  loadGround().then(function () { bar.style.width = '44%'; });

  Promise.all([envPromise, wingsPromise, refPromise]).then(function (both) {
    var env = both[0], wings = both[1];
    if (!wings) {
      $('loading').innerHTML = '<div class="err">단지 배치 자료(' + WINGS_URL.split('?')[0] + ')를 불러오지 못했습니다.<br>새로고침해 주세요.</div>';
      return;
    }
    if (WINGS_FALLBACK) showWingsFallback();
    if (env) {
      buildCity(env); addRoadLabels(env);
      buildTerrain(window.__terrain);
      buildBridges(env.bridges); buildTanks(env.tanks); buildGwangalli(); buildRoundBridge();
    }
    bar.style.width = '66%';
    /* 지면 포장도 부지경계(배치도 점선)를 따라 깐다 — OSM 대지 폴리곤은 북쪽이 짧아
       104동 날개가 포장 밖 이웃 대지에 서 있는 것처럼 보였다. */
    buildSiteBase(SITE_BOUND);
    DONG.forEach(buildTower);
    flushSlabs();
    buildSiteBound();

    labelDefs.push({ t: '수영강', x: -150, y: 6, z: 118, cls: 'land', land: true });
    labelDefs.push({ t: '과정교', x: -162, y: 20, z: 177, cls: 'land', land: true });
    labelDefs.push({ t: '재송역', x: 152, y: 16, z: -380, cls: 'land', land: true });
    labelDefs.push({ t: '센텀시티', x: 210, y: 24, z: 520, cls: 'land', land: true });
    buildLabels();

    /* 조망 판정용 높이장 — 지형·주변 건물·우리 날개를 한 장으로.
       지형(DEM)은 따로 비동기로 오므로, 둘 다 준비된 뒤에 굽는다. */
    VIEW_ENV = env;
    buildViewGridIfReady();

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
    if (window.console) console.error('boot failed:', err && (err.stack || err.message || err));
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
  drawFaceLabel();
  var dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  var g = $('cmp-g');
  if (g) g.setAttribute('transform', 'rotate(' + hdgOf(dir.x, dir.z).toFixed(1) + ' 22 22)');
  if (roomOn) {
    var rg = $('rc-g');
    if (rg) rg.setAttribute('transform', 'rotate(' + (-hdgOf(dir.x, dir.z)).toFixed(1) + ' 50 50)');
  }
  renderer.render(scene, camera);
}

window.__3d = { V: V, scene: scene, world: world, DONG: DONG, WINGS_BY_DONG: WINGS_BY_DONG, LINE_TYPE: LINE_TYPE, camera: camera, sel: sel, THREE: THREE,
  wingsMode: WINGS_PARAM, wingsUrl: WINGS_URL, wingsFallback: function () { return WINGS_FALLBACK; },
  unitGeom: unitGeom, viewUnit: viewUnit, overview: overview, unitCamPoint: unitCamPoint, unitFace: unitFace, unitFace2: unitFace2,
  unitFrame: unitFrame, wingFor: wingFor, wingList: wingList, SITE_BOUND: SITE_BOUND, siteBoundGroup: function () { return siteBoundGroup; },
  bridgeVis: bridgeVis, blockedTall: blockedTall, viewText: viewText, describeView: describeView, floorY: floorY,
  VOX: function () { return VOX; }, BRIDGE_CACHE: BRIDGE_CACHE, unitHdg: unitHdg,
  __wingMeshes: function () { return wingMeshes; },
  w2l: w2l, polyInside: polyInside, CORE_POLY: TOWER_POLY.core,
  WINGS_FILE: function () { return WINGS_FILE; },
  REF: function () { return REF; }, refFloor: refFloor, bearingFor: bearingFor, dirOverridden: dirOverridden,
  windowAnchor: windowAnchor, compass8: compass8, typeAt: typeAt, unitInfo: unitInfo, loadRef: loadRef,
  paintCard: paintCard, paintLines: paintLines, selectLine: selectLine, selectUnit: selectUnit, floorRange: floorRange,
  getNotice: function () { return selNotice; } };
window.addEventListener('resize', function () {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if (roomOn) drawFloor();
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function () { requestAnimationFrame(frame); boot(); });
} else {
  requestAnimationFrame(frame);
  boot();
}
})();
