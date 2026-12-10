/**
 * 舆图底版预烘焙器 (terrainBaker.js)
 * 依据 cartographic-sprite-atlas + silk-lacquer-atelier-ui 技能：
 * - 熟绢织纹 × 西北 315° 立体晕渲（whu_relief.png，由技能脚本烘焙）
 * - 东湖三层水深设色（浅滩缥碧 → 中水石青 → 深水花青）+ 鎏金波光 + 岸线芦苇
 * - 珞珈山 / 狮子山常绿阔叶林簇、樱花大道樱林、校园林荫大道行道树
 * - 校外武昌城市街区斜线肌理（衬托校园绿洲感）+ 校园建筑肌理补全
 * 全部一次性烘焙到离屏画布，主循环只做一次 drawImage
 */

import { ENCLAVE_BOX, LANDMARKS, MOUNTAIN_PEAKS, WORLD_H, WORLD_W, lonLatToWorld } from './whuMapData.js';
import { CAMPUS_BOUNDS, EAST_LAKE_POLY, EDGES, NODES, ROAD_GRADES, pointInPoly, segDist } from './roadNetwork.js';
import { CANOPY_TONES, SAKURA_TONES, paintTree } from './spriteAtlas.js';

export const TERRAIN_SCALE = 1.5;

export const PONDS = [
  { name: '星湖', c: lonLatToWorld(114.35925, 30.52815), rx: 44, ry: 28, rot: -0.15 },
  { name: '中心湖', c: lonLatToWorld(114.3556, 30.5395), rx: 30, ry: 19, rot: -0.2 },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LM_BOXES = LANDMARKS.filter((l) => !l.isEnclave).map((l) => ({
  x0: l.x - l.w * 0.5,
  y0: l.y - l.h * 0.5,
  x1: l.x + l.w * 0.5,
  y1: l.y + l.h * 0.5,
}));

function nearRoad(x, y, margin) {
  for (const e of EDGES) {
    const a = NODES[e.a];
    const b = NODES[e.b];
    const half = ROAD_GRADES[e.grade].width / 2;
    if (segDist(x, y, a.x, a.y, b.x, b.y) < half + margin) return true;
  }
  return false;
}

function inBoxes(x, y, boxes, m) {
  for (const b of boxes) {
    if (x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m) return true;
  }
  return false;
}

function inEllipse(x, y, cx, cy, rx, ry, rot) {
  const dx = x - cx;
  const dy = y - cy;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const u = (dx * c + dy * s) / rx;
  const v = (-dx * s + dy * c) / ry;
  return u * u + v * v;
}

function inPond(x, y, m = 0) {
  return PONDS.some((p) => inEllipse(x, y, p.c.x, p.c.y, p.rx + m, p.ry + m, p.rot) <= 1);
}

function inCampus(x, y) {
  return Object.values(CAMPUS_BOUNDS).some((poly) => pointInPoly(x, y, poly));
}

function tracePoly(ctx, pts, close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (close) ctx.closePath();
}

// ---------- 程序化布局（与绘制模式无关，只算一次） ----------
let LAYOUT = null;
function computeLayout() {
  if (LAYOUT) return LAYOUT;
  const rng = mulberry32(20261125);
  const lake = EAST_LAKE_POLY;

  // 1) 校园建筑肌理补全
  const fillers = [];
  const quotas = { main: 190, xinxi: 46, yixue: 18 };
  for (const [key, poly] of Object.entries(CAMPUS_BOUNDS)) {
    let placed = 0;
    for (let attempt = 0; attempt < 5000 && placed < quotas[key]; attempt++) {
      const xs = poly.map((p) => p.x);
      const ys = poly.map((p) => p.y);
      const x = Math.min(...xs) + rng() * (Math.max(...xs) - Math.min(...xs));
      const y = Math.min(...ys) + rng() * (Math.max(...ys) - Math.min(...ys));
      let w = 14 + rng() * 20;
      let h = 8 + rng() * 7;
      if (rng() < 0.35) [w, h] = [h, w];
      const corners = [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
      if (!corners.every(([cx, cy]) => pointInPoly(cx, cy, poly) && !pointInPoly(cx, cy, lake))) continue;
      if (MOUNTAIN_PEAKS.some((pk) => inEllipse(x, y, pk.pos.x, pk.pos.y, pk.radii[0].rx * 0.8, pk.radii[0].ry * 0.8, pk.radii[0].rot) <= 1)) continue;
      if (corners.some(([cx, cy]) => nearRoad(cx, cy, 3)) || nearRoad(x, y, Math.max(w, h) / 2 + 2)) continue;
      if (inBoxes(x, y, LM_BOXES, Math.max(w, h) / 2 + 8)) continue;
      if (inPond(x, y, Math.max(w, h) / 2 + 4)) continue;
      if (fillers.some((f) => Math.abs(f.x - x) < (f.w + w) / 2 + 5 && Math.abs(f.y - y) < (f.h + h) / 2 + 5)) continue;
      fillers.push({ x, y, w, h, kind: rng() < 0.55 ? 'gable' : 'flat', tone: rng() });
      placed++;
    }
  }
  const fillerBoxes = fillers.map((f) => ({ x0: f.x - f.w / 2, y0: f.y - f.h / 2, x1: f.x + f.w / 2, y1: f.y + f.h / 2 }));

  const blocked = (x, y, m) =>
    pointInPoly(x, y, lake) || inPond(x, y, 2) || inBoxes(x, y, LM_BOXES, m) || inBoxes(x, y, fillerBoxes, m);

  // 2) 珞珈山 / 狮子山常绿阔叶林
  const forest = [];
  for (const pk of MOUNTAIN_PEAKS) {
    const r0 = pk.radii[0];
    const span = Math.max(r0.rx, r0.ry) * 1.1;
    for (let gx = -span; gx <= span; gx += 8.5) {
      for (let gy = -span; gy <= span; gy += 7.5) {
        const x = pk.pos.x + gx + (rng() - 0.5) * 6;
        const y = pk.pos.y + gy + (rng() - 0.5) * 6;
        const d = inEllipse(x, y, pk.pos.x, pk.pos.y, r0.rx * 1.08, r0.ry * 1.12, r0.rot);
        if (d > 1 || rng() < d * 0.55) continue;
        if (nearRoad(x, y, 2.5) || blocked(x, y, 3)) continue;
        forest.push({ x, y, r: 4.6 + rng() * 2.8, t: Math.floor(rng() * 3) });
      }
    }
  }

  // 3) 校园散植乔木
  const scatter = [];
  for (let k = 0; k < 4200; k++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    if (!inCampus(x, y)) continue;
    if (nearRoad(x, y, 2) || blocked(x, y, 2.5)) continue;
    if (rng() < 0.35) continue;
    scatter.push({ x, y, r: 2.8 + rng() * 2.2, t: Math.floor(rng() * 3) });
  }

  // 4) 林荫大道行道树 + 樱花大道樱林
  const street = [];
  const sakura = [];
  const SAKURA_EDGES = new Set(['kunpeng_node|sakura_w', 'sakura_w|sakura_mid', 'sakura_mid|sakura_e', 'sakura_e|meiyuan_node']);
  for (const e of EDGES) {
    if (e.grade !== 'campus_avenue' && e.grade !== 'scenic_walk') continue;
    const a = NODES[e.a];
    const b = NODES[e.b];
    if (a.div === 'cyber_base') continue;
    const key = `${a.id}|${b.id}`;
    const isSakura = SAKURA_EDGES.has(key);
    const half = ROAD_GRADES[e.grade].width / 2;
    const L = e.len;
    const ux = (b.x - a.x) / L;
    const uy = (b.y - a.y) / L;
    const nx = -uy;
    const ny = ux;
    const step = isSakura ? 5.5 : 8;
    for (let t = 9; t < L - 9; t += step) {
      for (const side of [-1, 1]) {
        const off = half + (isSakura ? 3.2 : 3.4);
        const x = a.x + ux * t + nx * off * side;
        const y = a.y + uy * t + ny * off * side;
        if (blocked(x, y, 1.5) || nearRoadExcept(x, y, e, 1.2)) continue;
        (isSakura ? sakura : street).push({ x, y, r: isSakura ? 3.4 + rng() * 0.8 : 2.5 + rng() * 0.6, t: Math.floor(rng() * 3) });
      }
    }
  }
  // 樱园（老斋舍坡前）补植
  const od = LANDMARKS.find((l) => l.id === 'old_dorm');
  if (od) {
    for (let k = 0; k < 40; k++) {
      const x = od.x + (rng() - 0.5) * od.w * 1.3;
      const y = od.y + od.h * 0.5 + 4 + rng() * 10;
      if (nearRoad(x, y, 1.2) || blocked(x, y, 1)) continue;
      sakura.push({ x, y, r: 3 + rng(), t: 0 });
    }
  }

  // 5) 校外城市街区
  const blocks = [];
  const rot = -0.05;
  for (let gx = -200; gx < WORLD_W + 200; gx += 78) {
    for (let gy = -200; gy < WORLD_H + 200; gy += 66) {
      const bw = 56 + rng() * 16;
      const bh = 46 + rng() * 12;
      const cx = gx + bw / 2;
      const cy = gy + bh / 2;
      const x = cx * Math.cos(rot) - cy * Math.sin(rot);
      const y = cx * Math.sin(rot) + cy * Math.cos(rot);
      const bldgs = [];
      const nb = 2 + Math.floor(rng() * 4);
      for (let k = 0; k < nb; k++) {
        bldgs.push([(rng() - 0.5) * bw * 0.6, (rng() - 0.5) * bh * 0.6, 8 + rng() * 14, 6 + rng() * 10]);
      }
      blocks.push({ x, y, w: bw, h: bh, rot, bldgs });
    }
  }

  // 6) 湖面鎏金波光与岸线芦苇
  const waves = [];
  for (let k = 0; k < 520; k++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H * 0.6;
    if (!pointInPoly(x, y, lake)) continue;
    waves.push({ x, y, s: 4 + rng() * 6 });
  }
  const reeds = [];
  const shore = lake.slice(3);
  for (let i = 0; i < shore.length - 1; i++) {
    const a = shore[i];
    const b = shore[i + 1];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let t = 0; t < L; t += 26 + rng() * 30) {
      reeds.push({ x: a.x + ((b.x - a.x) * t) / L + (rng() - 0.5) * 6, y: a.y + ((b.y - a.y) * t) / L - 2 - rng() * 5 });
    }
  }

  LAYOUT = { fillers, forest, scatter, street, sakura, blocks, waves, reeds };
  return LAYOUT;
}

function nearRoadExcept(x, y, skip, margin) {
  for (const e of EDGES) {
    if (e === skip) continue;
    const a = NODES[e.a];
    const b = NODES[e.b];
    const half = ROAD_GRADES[e.grade].width / 2;
    if (segDist(x, y, a.x, a.y, b.x, b.y) < half + margin) return true;
  }
  return false;
}

export function getLayout() {
  return computeLayout();
}

/**
 * 烘焙整张底版
 * @param {'xuan'|'sumi'} mode
 * @param {{relief?:HTMLImageElement, silk?:HTMLImageElement}} imgs
 */
export function bakeTerrain(mode, imgs = {}) {
  const L = computeLayout();
  const S = TERRAIN_SCALE;
  const cv = document.createElement('canvas');
  cv.width = Math.round(WORLD_W * S);
  cv.height = Math.round(WORLD_H * S);
  const ctx = cv.getContext('2d');
  ctx.scale(S, S);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. 陆地：熟绢 × 立体晕渲
  if (imgs.relief && imgs.relief.complete && imgs.relief.naturalWidth) {
    ctx.drawImage(imgs.relief, 0, 0, WORLD_W, WORLD_H);
  } else {
    ctx.fillStyle = '#DCCFB3';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
  if (imgs.silk && imgs.silk.complete && imgs.silk.naturalWidth) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = ctx.createPattern(imgs.silk, 'repeat');
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.restore();
  }

  // 2. 校外武昌城市街区肌理（挖空校园、湖面与分幅框）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WORLD_W, WORLD_H);
  for (const poly of Object.values(CAMPUS_BOUNDS)) {
    poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  }
  EAST_LAKE_POLY.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.rect(ENCLAVE_BOX.x - 14, ENCLAVE_BOX.y - 14, ENCLAVE_BOX.w + 28, ENCLAVE_BOX.h + 28);
  ctx.clip('evenodd');
  ctx.fillStyle = 'rgba(214, 200, 168, 0.55)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  for (const b of L.blocks) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.fillStyle = 'rgba(201, 186, 152, 0.75)';
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(128, 106, 72, 0.22)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let d = -b.w - b.h; d < b.w + b.h; d += 4.2) {
      ctx.moveTo(-b.w / 2 + d, -b.h / 2);
      ctx.lineTo(-b.w / 2 + d + b.h, b.h / 2);
    }
    ctx.stroke();
    ctx.restore();
    for (const [bx, by, bw, bh] of b.bldgs) {
      ctx.fillStyle = 'rgba(70, 56, 36, 0.16)';
      ctx.fillRect(bx - bw / 2 + 1.6, by - bh / 2 + 2, bw, bh);
      ctx.fillStyle = 'rgba(184, 170, 140, 0.95)';
      ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh);
      ctx.strokeStyle = 'rgba(110, 92, 64, 0.5)';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(bx - bw / 2, by - bh / 2, bw, bh);
    }
    ctx.strokeStyle = 'rgba(120, 100, 70, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.restore();
  }
  ctx.restore();

  // 3. 校园底色微染（石绿薄罩，衬出绿洲感）
  for (const poly of Object.values(CAMPUS_BOUNDS)) {
    tracePoly(ctx, poly);
    ctx.fillStyle = 'rgba(118, 150, 102, 0.12)';
    ctx.fill();
  }

  // 4. 东湖三层水深设色
  ctx.save();
  tracePoly(ctx, EAST_LAKE_POLY);
  ctx.clip();
  ctx.fillStyle = '#4A7D8C';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  const shore = EAST_LAKE_POLY.slice(2);
  ctx.filter = `blur(${Math.round(16 * S)}px)`;
  tracePoly(ctx, shore, false);
  ctx.strokeStyle = '#6F9EA9';
  ctx.lineWidth = 170;
  ctx.stroke();
  ctx.filter = `blur(${Math.round(8 * S)}px)`;
  tracePoly(ctx, shore, false);
  ctx.strokeStyle = '#9CC0C6';
  ctx.lineWidth = 56;
  ctx.stroke();
  ctx.filter = 'none';
  // 等深细线
  ctx.strokeStyle = 'rgba(232, 240, 236, 0.22)';
  ctx.lineWidth = 0.8;
  for (const off of [14, 30, 52]) {
    ctx.save();
    ctx.translate(off * 0.5, -off);
    tracePoly(ctx, shore, false);
    ctx.stroke();
    ctx.restore();
  }
  // 鎏金波光
  ctx.strokeStyle = 'rgba(214, 180, 108, 0.55)';
  ctx.lineWidth = 0.7;
  for (const w of L.waves) {
    ctx.beginPath();
    ctx.moveTo(w.x - w.s, w.y);
    ctx.quadraticCurveTo(w.x - w.s / 2, w.y - w.s * 0.35, w.x, w.y);
    ctx.quadraticCurveTo(w.x + w.s / 2, w.y + w.s * 0.35, w.x + w.s, w.y);
    ctx.stroke();
  }
  ctx.restore();
  // 岸线芦苇 / 柳荫
  for (const r of L.reeds) {
    ctx.strokeStyle = 'rgba(96, 118, 70, 0.7)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let k = -2; k <= 2; k++) {
      ctx.moveTo(r.x + k * 1.4, r.y);
      ctx.lineTo(r.x + k * 2.1, r.y - 4 - Math.abs(k) * -0.6);
    }
    ctx.stroke();
  }

  // 5. 星湖 / 中心湖
  for (const p of PONDS) {
    ctx.save();
    ctx.translate(p.c.x, p.c.y);
    ctx.rotate(p.rot);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(p.rx, p.ry));
    g.addColorStop(0, '#5B8C99');
    g.addColorStop(0.65, '#7FAAB3');
    g.addColorStop(1, '#A9C8CB');
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 104, 112, 0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214, 180, 108, 0.5)';
    ctx.lineWidth = 0.6;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(-p.rx * 0.4, k * p.ry * 0.35);
      ctx.quadraticCurveTo(-p.rx * 0.1, k * p.ry * 0.35 - 2, p.rx * 0.2, k * p.ry * 0.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. 校园建筑肌理
  for (const f of L.fillers) {
    const x0 = f.x - f.w / 2;
    const y0 = f.y - f.h / 2;
    ctx.fillStyle = 'rgba(52, 40, 22, 0.24)';
    ctx.fillRect(x0 + 1.8, y0 + 2.2, f.w, f.h);
    if (f.kind === 'gable') {
      const lt = f.tone > 0.5 ? '#A6ABA4' : '#B98A6E';
      const dk = f.tone > 0.5 ? '#868B84' : '#9A6C52';
      const horiz = f.w >= f.h;
      ctx.fillStyle = lt;
      horiz ? ctx.fillRect(x0, y0, f.w, f.h / 2) : ctx.fillRect(x0, y0, f.w / 2, f.h);
      ctx.fillStyle = dk;
      horiz ? ctx.fillRect(x0, y0 + f.h / 2, f.w, f.h / 2) : ctx.fillRect(x0 + f.w / 2, y0, f.w / 2, f.h);
    } else {
      ctx.fillStyle = f.tone > 0.5 ? '#D3CBB9' : '#C4BCAA';
      ctx.fillRect(x0, y0, f.w, f.h);
      ctx.strokeStyle = 'rgba(255, 252, 240, 0.5)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x0 + 0.8, y0 + 0.8, f.w - 1.6, f.h - 1.6);
    }
    ctx.strokeStyle = 'rgba(40, 36, 28, 0.55)';
    ctx.lineWidth = 0.45;
    ctx.strokeRect(x0, y0, f.w, f.h);
  }

  // 7. 植被（先散植，再山林，再行道树与樱林）
  for (const t of L.scatter) paintTree(ctx, t.x, t.y, t.r, CANOPY_TONES[t.t]);
  for (const t of L.forest) paintTree(ctx, t.x, t.y, t.r, CANOPY_TONES[t.t]);
  for (const t of L.street) paintTree(ctx, t.x, t.y, t.r, CANOPY_TONES[(t.t + 1) % 3]);
  for (const t of L.sakura) paintTree(ctx, t.x, t.y, t.r, SAKURA_TONES);

  // 8. 东西湖网安基地分幅底版（熟绢 + 草坪 + 行道树）
  const E = ENCLAVE_BOX;
  ctx.fillStyle = '#E4D9C2';
  ctx.fillRect(E.x, E.y, E.w, E.h);
  if (imgs.silk && imgs.silk.complete && imgs.silk.naturalWidth) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = ctx.createPattern(imgs.silk, 'repeat');
    ctx.fillRect(E.x, E.y, E.w, E.h);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(121, 162, 102, 0.42)';
  for (const [rx, ry, rw, rh] of [[0.08, 0.14, 0.22, 0.26], [0.7, 0.14, 0.22, 0.26], [0.08, 0.5, 0.3, 0.14], [0.62, 0.5, 0.3, 0.14], [0.4, 0.78, 0.2, 0.08]]) {
    ctx.fillRect(E.x + rx * E.w, E.y + ry * E.h, rw * E.w, rh * E.h);
  }
  const erng = mulberry32(35);
  for (let k = 0; k < 120; k++) {
    const x = E.x + 16 + erng() * (E.w - 32);
    const y = E.y + 60 + erng() * (E.h - 76);
    const rel = [(x - E.x) / E.w, (y - E.y) / E.h];
    // 避开中轴连廊与主要建筑
    if (Math.abs(rel[0] - 0.5) < 0.16 && rel[1] > 0.12) continue;
    if (rel[1] > 0.64 && rel[1] < 0.95 && (Math.abs(rel[0] - 0.22) < 0.12 || Math.abs(rel[0] - 0.8) < 0.12)) continue;
    paintTree(ctx, x, y, 3.2 + erng() * 2, CANOPY_TONES[k % 3]);
  }

  // 9. 松烟碑拓卷：整体压暗为墨青调
  if (mode === 'sumi') {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgb(66, 80, 76)';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.restore();
  }
  return cv;
}
