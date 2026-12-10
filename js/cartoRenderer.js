/**
 * 《珞珈舆图》博物馆级重彩青绿测绘渲染引擎 (cartoRenderer.js)
 * 深度融合 cartographic-sprite-atlas + campus-road-pathfinding + silk-lacquer-atelier-ui 三大技能：
 * - 离屏烘焙西北 315° 立体晕渲地形 × 古旧熟绢织纹 × 东湖三层水深 × 珞珈山茂密阔叶林与校外城市肌理
 * - 四级真实路网截面（城市沥青干道/林荫大道斑马线/青石步道与石阶/网安晴雨空中连廊/八一路地下通道）
 * - 29 座武大地标 + 弘毅门冲天牌坊 100% 复用 spriteAtlas.js 4x 超采样精绘图元贴图上屏
 * - 4 辆武大“小白车”沿大环线平滑巡航与站点微停，150~500 名师生严格沿路网靠右分道有序通行
 * - 鼠标悬停实时识别道路/地标并高亮，四周配黛青漆金经纬刻度框、回纹角花、古典罗盘与动态比例尺
 */

import {
  DIVISIONS,
  ENCLAVE_BOX,
  LANDMARKS,
  MOUNTAIN_PEAKS,
  WORLD_H,
  WORLD_W,
  formatDMS,
  worldToLonLat,
} from './whuMapData.js';
import {
  DIV_BORDER,
  EDGES,
  NAMED_ROADS,
  NODES,
  ROAD_GRADES,
  SHUTTLE_STOPS,
  nodeIndex,
  segDist,
} from './roadNetwork.js';
import { drawSprite, spriteKeyForLandmark } from './spriteAtlas.js';
import { bakeTerrain } from './terrainBaker.js';

const PALETTES = {
  xuan: {
    backdrop: '#20302C',
    paperFallback: '#DFD2B7',
    inkMain: '#1E2521',
    inkSub: '#4B534B',
    inkMuted: '#686E65',
    gold: '#C8A25A',
    goldBright: '#E4C786',
    goldSoft: 'rgba(200, 162, 90, 0.48)',
    frameBg: '#162422',
    frameInner: '#1E302C',
    frameBorder: 'rgba(200, 162, 90, 0.56)',
    frameText: '#DFC793',
    labelBg: 'rgba(24, 38, 35, 0.88)',
    labelBorder: 'rgba(200, 162, 90, 0.55)',
    labelText: '#F2EAD8',
    calloutBg: 'rgba(24, 38, 35, 0.94)',
    calloutText: '#F2EBD9',
    pro: '#2E987F',
    neu: '#D79E3D',
    con: '#CC4B3B',
    contour: 'rgba(104, 82, 48, 0.34)',
    waterText: '#2B5360',
    arterialCasing: '#C9BEA4',
    arterialFill: '#545B56',
    arterialDash: '#E6CA82',
    avenueCasing: '#928162',
    avenueFill: '#EDE3CD',
    scenicCasing: '#847B68',
    scenicFill: '#D8D0BE',
    stairInk: 'rgba(84, 70, 48, 0.58)',
    skybridgeRail: '#286658',
    skybridgeRoof: '#F3ECE0',
    tunnelColor: '#C8A25A',
    crosswalk: 'rgba(252, 248, 238, 0.85)',
    enclaveFrameBg: 'rgba(228, 217, 194, 0.25)',
  },
  sumi: {
    backdrop: '#0E1614',
    paperFallback: '#1A2422',
    inkMain: '#ECE5D5',
    inkSub: '#B0BCB5',
    inkMuted: '#7E8F88',
    gold: '#C8A25A',
    goldBright: '#E5CA8B',
    goldSoft: 'rgba(200, 162, 90, 0.44)',
    frameBg: '#101B19',
    frameInner: '#162422',
    frameBorder: 'rgba(200, 162, 90, 0.5)',
    frameText: '#D5BD88',
    labelBg: 'rgba(16, 26, 24, 0.9)',
    labelBorder: 'rgba(200, 162, 90, 0.48)',
    labelText: '#ECE4D2',
    calloutBg: 'rgba(17, 27, 25, 0.95)',
    calloutText: '#EEE6D4',
    pro: '#3CB398',
    neu: '#E0A948',
    con: '#DF6050',
    contour: 'rgba(200, 178, 128, 0.26)',
    waterText: '#84B5C2',
    arterialCasing: '#485550',
    arterialFill: '#242D2B',
    arterialDash: '#CEB06A',
    avenueCasing: '#52615A',
    avenueFill: '#33403B',
    scenicCasing: '#4A5650',
    scenicFill: '#3D4943',
    stairInk: 'rgba(218, 206, 178, 0.42)',
    skybridgeRail: '#599C8C',
    skybridgeRoof: '#2D3E39',
    tunnelColor: '#DFC078',
    crosswalk: 'rgba(228, 222, 206, 0.65)',
    enclaveFrameBg: 'rgba(24, 36, 33, 0.35)',
  },
};

const STAIR_EDGES = new Set([
  'sakura_mid|sakura_top',
  'sakura_top|sakura_mid',
  'meiyuan_node|juewangpo',
  'juewangpo|meiyuan_node',
  'juewangpo|fengyuan_node',
  'fengyuan_node|juewangpo',
]);

// 预构建每条具名道路的边集合，便于鼠标悬停识别路名
const EDGE_ROAD_NAME = new Map();
for (const nr of NAMED_ROADS) {
  for (let i = 0; i < nr.seq.length - 1; i++) {
    const a = nodeIndex(nr.seq[i]);
    const b = nodeIndex(nr.seq[i + 1]);
    if (a !== undefined && b !== undefined) {
      EDGE_ROAD_NAME.set(`${a}-${b}`, nr.name);
      EDGE_ROAD_NAME.set(`${b}-${a}`, nr.name);
    }
  }
}

export class LuojiaCartoRenderer {
  constructor(canvas, abm, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.abm = abm;
    this.callbacks = callbacks;

    this.paperMode = 'xuan'; // 'xuan' (重彩青绿古绢卷) | 'sumi' (松烟墨金碑拓卷)
    this.activeRegion = 'all';
    this.camera = { x: 1060, y: 865, zoom: 0.48, tx: 1060, ty: 865, tZoom: 0.48 };

    this.dragging = false;
    this.dragMoved = false;
    this.lastPtr = { x: 0, y: 0 };
    this.ptrScreen = { x: -999, y: -999 };
    this.hoveredLeaderIdx = -1;
    this.hoveredLandmark = null;
    this.hoveredRoad = null;

    // 预烘焙地形底版缓存（首帧先用程序兜底底版，图片加载完成后自动升级为 315° 立体晕渲熟绢底版）
    this.texImgs = { relief: null, silk: null };
    this.terrainCache = {};
    this._rebuildTerrains();
    this._loadBakedTextures();

    this._bindEvents();
    this.resize();
    this.focusDivision('all', true);
  }

  _loadBakedTextures() {
    let loaded = 0;
    const onOne = () => {
      loaded += 1;
      if (loaded >= 2) this._rebuildTerrains();
    };
    const rImg = new Image();
    rImg.onload = onOne;
    rImg.onerror = onOne;
    rImg.src = './assets/whu_relief.png';
    this.texImgs.relief = rImg;

    const sImg = new Image();
    sImg.onload = onOne;
    sImg.onerror = onOne;
    sImg.src = './assets/silk_grain.png';
    this.texImgs.silk = sImg;
  }

  _rebuildTerrains() {
    this.terrainCache = {};
    this.terrainCache[this.paperMode] = bakeTerrain(this.paperMode, this.texImgs);
  }

  _getTerrain(mode) {
    if (!this.terrainCache[mode]) {
      this.terrainCache[mode] = bakeTerrain(mode, this.texImgs);
    }
    return this.terrainCache[mode];
  }

  setPaperMode(mode) {
    if (PALETTES[mode]) this.paperMode = mode;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, rect.width);
    this.height = Math.max(300, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  focusDivision(divId = 'all', instant = false) {
    this.activeRegion = divId;
    if (divId === 'all') {
      const fitZ = Math.min((this.width - 96) / 1920, (this.height - 178) / 1600);
      this.camera.tx = 1075;
      this.camera.ty = 875;
      this.camera.tZoom = Math.max(0.35, Math.min(0.84, fitZ));
    } else {
      const d = DIVISIONS.find((x) => x.id === divId);
      if (d) {
        this.camera.tx = d.camera.x;
        this.camera.ty = d.camera.y;
        this.camera.tZoom = d.camera.zoom;
      }
    }
    if (instant) {
      this.camera.x = this.camera.tx;
      this.camera.y = this.camera.ty;
      this.camera.zoom = this.camera.tZoom;
    }
  }

  focusLeader(leaderIdx) {
    const x = this.abm.px[leaderIdx];
    const y = this.abm.py[leaderIdx];
    if (x !== undefined && y !== undefined) {
      this.camera.tx = x;
      this.camera.ty = y;
      this.camera.tZoom = Math.max(this.camera.tZoom, 1.62);
    }
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.camera.x) * this.camera.zoom + this.width * 0.5,
      y: (wy - this.camera.y) * this.camera.zoom + this.height * 0.5,
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width * 0.5) / this.camera.zoom + this.camera.x,
      y: (sy - this.height * 0.5) / this.camera.zoom + this.camera.y,
    };
  }

  stanceColor(stanceNorm, pal) {
    if (stanceNorm >= 0.2) return pal.pro;
    if (stanceNorm <= -0.2) return pal.con;
    return pal.neu;
  }

  _bindEvents() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.ptrScreen = { x: sx, y: sy };

      if (this.dragging) {
        const dx = e.clientX - this.lastPtr.x;
        const dy = e.clientY - this.lastPtr.y;
        if (Math.hypot(dx, dy) > 3) this.dragMoved = true;
        this.camera.tx -= dx / this.camera.zoom;
        this.camera.ty -= dy / this.camera.zoom;
        this.camera.x = this.camera.tx;
        this.camera.y = this.camera.ty;
        this.lastPtr = { x: e.clientX, y: e.clientY };
        return;
      }

      const hitL = this._hitTestLeader(sx, sy);
      this.hoveredLeaderIdx = hitL;
      if (hitL >= 0) {
        this.hoveredLandmark = null;
        this.hoveredRoad = null;
        el.style.cursor = 'pointer';
        return;
      }

      const wpt = this.screenToWorld(sx, sy);
      const hitLm = this._hitTestLandmark(wpt.x, wpt.y);
      this.hoveredLandmark = hitLm;
      if (hitLm) {
        this.hoveredRoad = null;
        el.style.cursor = 'pointer';
        return;
      }

      this.hoveredRoad = this._hitTestRoad(wpt.x, wpt.y);
      el.style.cursor = this.hoveredRoad ? 'help' : 'grab';
    });

    el.addEventListener('pointerleave', () => {
      this.hoveredLeaderIdx = -1;
      this.hoveredLandmark = null;
      this.hoveredRoad = null;
      this.ptrScreen = { x: -999, y: -999 };
    });

    el.addEventListener('pointerup', (e) => {
      if (!this.dragMoved) {
        const rect = el.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const hit = this._hitTestLeader(sx, sy);
        if (hit >= 0 && this.callbacks.onSelectLeader) {
          this.callbacks.onSelectLeader(hit);
        } else {
          const wpt = this.screenToWorld(sx, sy);
          if (
            this.camera.zoom < 1.1 &&
            wpt.x >= ENCLAVE_BOX.x &&
            wpt.x <= ENCLAVE_BOX.x + ENCLAVE_BOX.w &&
            wpt.y >= ENCLAVE_BOX.y &&
            wpt.y <= ENCLAVE_BOX.y + 85 &&
            this.callbacks.onSelectDivision
          ) {
            this.callbacks.onSelectDivision('cyber_base');
          }
        }
      }
      this.dragging = false;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch (_) {}
    });

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.13 : 0.885;
        this.camera.tZoom = Math.max(0.36, Math.min(2.85, this.camera.tZoom * factor));
      },
      { passive: false }
    );
  }

  _hitTestLeader(sx, sy) {
    let best = -1;
    let minD = 20;
    for (let i = 0; i < this.abm.leaderCount; i++) {
      const p = this.worldToScreen(this.abm.px[i], this.abm.py[i]);
      const d = Math.hypot(sx - p.x, sy - p.y);
      if (d < minD) {
        minD = d;
        best = i;
      }
    }
    return best;
  }

  _hitTestLandmark(wx, wy) {
    for (const lm of LANDMARKS) {
      if (Math.abs(wx - lm.x) <= lm.w * 0.52 && Math.abs(wy - lm.y) <= lm.h * 0.52) {
        return lm;
      }
    }
    return null;
  }

  _hitTestRoad(wx, wy) {
    const tol = Math.max(8, 12 / this.camera.zoom);
    let best = null;
    let bestD = tol;
    for (const e of EDGES) {
      const a = NODES[e.a];
      const b = NODES[e.b];
      const d = segDist(wx, wy, a.x, a.y, b.x, b.y);
      const half = (ROAD_GRADES[e.grade]?.width || 8) * 0.5;
      if (d - half < bestD) {
        bestD = d - half;
        const name = EDGE_ROAD_NAME.get(`${e.a}-${e.b}`) || `${a.name} — ${b.name}`;
        best = { edge: e, name, gradeLabel: ROAD_GRADES[e.grade]?.label || '校园道路' };
      }
    }
    return best;
  }

  render(nowMs) {
    const ctx = this.ctx;
    const t = nowMs * 0.001;
    const pal = PALETTES[this.paperMode] || PALETTES.xuan;

    // 平滑相机插值
    this.camera.x += (this.camera.tx - this.camera.x) * 0.14;
    this.camera.y += (this.camera.ty - this.camera.y) * 0.14;
    this.camera.zoom += (this.camera.tZoom - this.camera.zoom) * 0.14;
    const z = this.camera.zoom;

    // 1. 深黛青外框画卷垫底
    ctx.fillStyle = pal.backdrop;
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. 预烘焙重彩青绿立体晕渲熟绢底版（含山林、东湖三层水深、校外街区、校园肌理）
    const terrain = this._getTerrain(this.paperMode);
    const tl = this.worldToScreen(0, 0);
    ctx.drawImage(terrain, tl.x, tl.y, WORLD_W * z, WORLD_H * z);

    // 3. 轻柔经纬细网、高程等高线与水文题注
    this._drawGraticuleAndTerrainAnnotations(ctx, pal, z);

    // 4. 东西湖国家网络安全基地精雕分幅框 + 35km 跨区航线
    this._drawCyberBaseEnclaveFrame(ctx, pal, z, t);

    // 5. 四级真实道路系统（沥青干道、林荫大道斑马线、石阶步道、晴雨连廊、八一路地下通道）
    this._drawFactualRoadNetwork(ctx, pal, z);

    // 6. 宏观/中观群体立场矿物水墨热力晕染（仅投放议题后显示）
    if (this.abm.hasInjected) {
      this._drawLandmarkStanceHalos(ctx, pal, z);
    }

    // 7. 29 座武大地标 + 国立武汉大学弘毅门牌坊 4x 精绘图元贴图
    this._drawSpriteLandmarks(ctx, pal, z);

    // 8. 4 辆武大“小白车”环线校巴巡航
    this._drawShuttleBuses(ctx, pal, z);

    // 9. 事件/干预水墨涟漪
    this._drawRipples(ctx);

    // 10. 150~500 名沿路有序分道师生 + 18 位领航代表名章徽章
    this._drawPopulation(ctx, pal, z, t);

    // 11. 跨区/同区观点交锋弧线
    this._drawDebateArcs(ctx, pal, z, t);

    // 12. 学部篆刻分区题名（宏观 LOD 凸显）
    if (z < 1.24) {
      this._drawDivisionTitles(ctx, pal, z);
    }

    // 13. 非重叠宣绢批注式发言签
    this._drawCalloutSlips(ctx, pal);

    // 14. 鼠标悬浮道路/建筑古签提示
    this._drawHoverTooltip(ctx, pal);

    // 15. 黛青漆金经纬刻度外框、回纹角花、古典罗盘指北针与动态比例尺
    this._drawCartographicMarginalia(ctx, pal, z);
  }

  _drawGraticuleAndTerrainAnnotations(ctx, pal, z) {
    // 极细腻经纬网线
    const step = 220;
    ctx.save();
    ctx.strokeStyle = this.paperMode === 'sumi' ? 'rgba(220, 200, 150, 0.06)' : 'rgba(66, 56, 36, 0.07)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let wx = 0; wx <= WORLD_W; wx += step) {
      const s0 = this.worldToScreen(wx, 0);
      const s1 = this.worldToScreen(wx, WORLD_H);
      ctx.moveTo(s0.x, Math.max(0, s0.y));
      ctx.lineTo(s1.x, Math.min(this.height, s1.y));
    }
    for (let wy = 0; wy <= WORLD_H; wy += step) {
      const s0 = this.worldToScreen(0, wy);
      const s1 = this.worldToScreen(WORLD_W, wy);
      ctx.moveTo(Math.max(0, s0.x), s0.y);
      ctx.lineTo(Math.min(this.width, s1.x), s1.y);
    }
    ctx.stroke();

    // 工学部 / 文理学部分界细虚线
    ctx.beginPath();
    DIV_BORDER.forEach((p, idx) => {
      const s = this.worldToScreen(p.x, p.y);
      idx ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
    });
    ctx.strokeStyle = 'rgba(200, 162, 90, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 山体测绘等高细线与高程点
    for (const peak of MOUNTAIN_PEAKS) {
      const c = this.worldToScreen(peak.pos.x, peak.pos.y);
      peak.radii.forEach((r, idx) => {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(r.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, r.rx * z, r.ry * z, 0, 0, Math.PI * 2);
        ctx.strokeStyle = pal.contour;
        ctx.lineWidth = idx === 0 ? 1.0 : 0.75;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.restore();
      });
      if (z >= 0.62) {
        ctx.fillStyle = pal.labelBg;
        const txt = `▲ ${peak.name} ${peak.elevation}`;
        ctx.font = `600 ${Math.max(9.5, Math.round(11 * Math.min(1.25, z)))}px "Noto Serif SC", "Songti SC", serif`;
        const tw = ctx.measureText(txt).width + 10;
        ctx.fillRect(c.x - tw * 0.5, c.y - 8, tw, 16);
        ctx.strokeStyle = pal.labelBorder;
        ctx.lineWidth = 0.7;
        ctx.strokeRect(c.x - tw * 0.5, c.y - 8, tw, 16);
        ctx.fillStyle = pal.goldBright;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, c.x, c.y + 0.5);
      }
    }

    // 东湖郭郑湖篆韵水文题注（置于水域中央偏西，避开右上图例匣）
    const lakeTitle = this.worldToScreen(1360, 265);
    ctx.fillStyle = pal.waterText;
    ctx.globalAlpha = 0.82;
    ctx.font = `700 ${Math.max(12, Math.round(22 * Math.min(1.2, z)))}px "Noto Serif SC", "Songti SC", "STSong", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('东  湖  ·  郭  郑  湖', lakeTitle.x, lakeTitle.y);

    // 水果湖西岸小注
    if (z >= 0.65) {
      const wLake = this.worldToScreen(740, 210);
      ctx.font = `600 ${Math.max(10, Math.round(13 * Math.min(1.2, z)))}px "Noto Serif SC", "Songti SC", serif`;
      ctx.fillText('东湖西岸 · 杏园水域', wLake.x, wLake.y);
    }
    ctx.restore();
  }

  _drawCyberBaseEnclaveFrame(ctx, pal, z, t) {
    const p0 = this.worldToScreen(ENCLAVE_BOX.x, ENCLAVE_BOX.y);
    const bw = ENCLAVE_BOX.w * z;
    const bh = ENCLAVE_BOX.h * z;

    // 1. 35km 跨区通勤与校园墙共振弧线
    const anchorCyber = this.worldToScreen(ENCLAVE_BOX.x + ENCLAVE_BOX.w, ENCLAVE_BOX.y + 185);
    const anchorMain = this.worldToScreen(1195, 1300);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(anchorCyber.x, anchorCyber.y);
    ctx.quadraticCurveTo(
      (anchorCyber.x + anchorMain.x) * 0.5,
      anchorCyber.y - 44 * z,
      anchorMain.x,
      anchorMain.y
    );
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -t * 18;
    ctx.stroke();
    ctx.setLineDash([]);

    if (z >= 0.45) {
      const midX = (anchorCyber.x + anchorMain.x) * 0.5;
      const midY = (anchorCyber.y + anchorMain.y) * 0.5 - 24 * z;
      const txt = '跨区班车 35km · 校园墙实时共振';
      ctx.font = `600 ${Math.max(9.5, Math.round(10.5 * Math.min(1.2, z)))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      const tw = ctx.measureText(txt).width + 12;
      ctx.fillStyle = pal.labelBg;
      ctx.fillRect(midX - tw * 0.5, midY - 9, tw, 17);
      ctx.strokeStyle = pal.labelBorder;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(midX - tw * 0.5, midY - 9, tw, 17);
      ctx.fillStyle = pal.goldBright;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, midX, midY);
    }

    // 2. 宋锦泥金双线装裱外框 + 四角回纹角花
    ctx.shadowColor = 'rgba(10, 18, 16, 0.38)';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = pal.frameBg;
    ctx.lineWidth = 5;
    ctx.strokeRect(p0.x - 2, p0.y - 2, bw + 4, bh + 4);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(p0.x, p0.y, bw, bh);
    ctx.strokeStyle = pal.goldSoft;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(p0.x + 5, p0.y + 5, bw - 10, bh - 10);

    // 四角泥金回纹拐子
    const ck = Math.max(8, 14 * Math.min(1.2, z));
    ctx.strokeStyle = pal.goldBright;
    ctx.lineWidth = 1.6;
    for (const [cx, cy, sx, sy] of [
      [p0.x + 2, p0.y + 2, 1, 1],
      [p0.x + bw - 2, p0.y + 2, -1, 1],
      [p0.x + 2, p0.y + bh - 2, 1, -1],
      [p0.x + bw - 2, p0.y + bh - 2, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * ck);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * ck, cy);
      ctx.stroke();
    }

    // 分幅图头题签匣
    const headH = Math.max(28, 38 * Math.min(1.18, z));
    const headW = Math.min(bw - 16, 255 * Math.max(0.75, Math.min(1.25, z)));
    ctx.fillStyle = pal.frameBg;
    ctx.fillRect(p0.x + 8, p0.y + 8, headW, headH);
    ctx.strokeStyle = pal.goldSoft;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(p0.x + 8, p0.y + 8, headW, headH);
    ctx.fillStyle = pal.con;
    ctx.fillRect(p0.x + 8, p0.y + 8, 5, headH);

    ctx.fillStyle = pal.labelText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${Math.max(10.5, Math.round(13.5 * Math.min(1.2, z)))}px "Noto Serif SC", "Songti SC", serif`;
    ctx.fillText(ENCLAVE_BOX.title, p0.x + 19, p0.y + 12);
    if (z >= 0.5) {
      ctx.fillStyle = pal.goldBright;
      ctx.font = `500 ${Math.max(8.5, Math.round(10 * Math.min(1.18, z)))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillText(ENCLAVE_BOX.subtitle, p0.x + 19, p0.y + 12 + Math.max(13, 16 * Math.min(1.2, z)));
    }
    ctx.restore();
  }

  _drawFactualRoadNetwork(ctx, pal, z) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const byGrade = {
      scenic_walk: [],
      campus_avenue: [],
      urban_arterial: [],
      skybridge: [],
      tunnel: [],
    };
    for (const e of EDGES) {
      if (byGrade[e.grade]) byGrade[e.grade].push(e);
    }

    const strokeEdge = (e, widthPx, color) => {
      const a = this.worldToScreen(NODES[e.a].x, NODES[e.a].y);
      const b = this.worldToScreen(NODES[e.b].x, NODES[e.b].y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = widthPx;
      ctx.stroke();
    };

    // 1. 青石步道与名坡（樱花大道 / 百步梯 / 绝望坡）
    for (const e of byGrade.scenic_walk) {
      const w = Math.max(2.6, ROAD_GRADES.scenic_walk.width * z);
      strokeEdge(e, w + 1.8, pal.scenicCasing);
    }
    for (const e of byGrade.scenic_walk) {
      const w = Math.max(1.8, ROAD_GRADES.scenic_walk.width * z);
      strokeEdge(e, w, pal.scenicFill);
    }
    // 石板接缝 & 百步梯/绝望坡密集石阶横纹
    if (z >= 0.72) {
      ctx.lineCap = 'butt';
      for (const e of byGrade.scenic_walk) {
        const na = NODES[e.a];
        const nb = NODES[e.b];
        const isStair = STAIR_EDGES.has(`${na.id}|${nb.id}`);
        const a = this.worldToScreen(na.x, na.y);
        const b = this.worldToScreen(nb.x, nb.y);
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        if (L < 6) continue;
        const ux = (b.x - a.x) / L;
        const uy = (b.y - a.y) / L;
        const nx = -uy;
        const ny = ux;
        const halfW = Math.max(1.4, (ROAD_GRADES.scenic_walk.width * z) * 0.44);
        const step = isStair ? Math.max(2.8, 3.2 * z) : Math.max(6, 7.5 * z);

        ctx.strokeStyle = isStair ? pal.stairInk : 'rgba(110, 96, 72, 0.34)';
        ctx.lineWidth = isStair ? 1.15 : 0.7;
        ctx.beginPath();
        for (let d = step; d < L - step * 0.5; d += step) {
          const px = a.x + ux * d;
          const py = a.y + uy * d;
          ctx.moveTo(px - nx * halfW, py - ny * halfW);
          ctx.lineTo(px + nx * halfW, py + ny * halfW);
        }
        ctx.stroke();
      }
      ctx.lineCap = 'round';
    }

    // 2. 校园林荫大道（自强大道、学府路、文体路、星湖大道、杏园路等）
    for (const e of byGrade.campus_avenue) {
      const w = Math.max(3.6, ROAD_GRADES.campus_avenue.width * z);
      strokeEdge(e, w + 2.2, pal.avenueCasing);
    }
    for (const e of byGrade.campus_avenue) {
      const w = Math.max(2.4, ROAD_GRADES.campus_avenue.width * z);
      strokeEdge(e, w, pal.avenueFill);
    }

    // 中观以上：在校园大道主要路口绘制白色人行横道斑马线
    if (z >= 0.95) {
      ctx.lineCap = 'butt';
      ctx.strokeStyle = pal.crosswalk;
      ctx.lineWidth = Math.max(0.9, 1.15 * z);
      for (const e of byGrade.campus_avenue) {
        if (e.len < 48) continue;
        const a = this.worldToScreen(NODES[e.a].x, NODES[e.a].y);
        const b = this.worldToScreen(NODES[e.b].x, NODES[e.b].y);
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / L;
        const uy = (b.y - a.y) / L;
        const nx = -uy;
        const ny = ux;
        const halfW = (ROAD_GRADES.campus_avenue.width * z) * 0.38;
        const cwOff = Math.min(L * 0.25, 11 * z);
        for (const endPt of [
          { x: a.x + ux * cwOff, y: a.y + uy * cwOff },
          { x: b.x - ux * cwOff, y: b.y - uy * cwOff },
        ]) {
          ctx.beginPath();
          for (let s = -halfW; s <= halfW + 0.1; s += Math.max(1.8, 2.1 * z)) {
            ctx.moveTo(endPt.x + nx * s - ux * (2.4 * z), endPt.y + ny * s - uy * (2.4 * z));
            ctx.lineTo(endPt.x + nx * s + ux * (2.4 * z), endPt.y + ny * s + uy * (2.4 * z));
          }
          ctx.stroke();
        }
      }
      ctx.lineCap = 'round';
    }

    // 3. 城市主干道（八一路、东湖南路、珞喻路、广八路）：人行道浅石缘 + 深灰沥青路面 + 中央鎏金虚线
    for (const e of byGrade.urban_arterial) {
      const w = Math.max(6.2, ROAD_GRADES.urban_arterial.width * z);
      strokeEdge(e, w + 3.4, pal.arterialCasing);
    }
    for (const e of byGrade.urban_arterial) {
      const w = Math.max(4.4, (ROAD_GRADES.urban_arterial.width - 3) * z);
      strokeEdge(e, w, pal.arterialFill);
    }
    ctx.save();
    ctx.setLineDash([Math.max(4, 7 * z), Math.max(3, 5 * z)]);
    for (const e of byGrade.urban_arterial) {
      strokeEdge(e, Math.max(0.85, 1.15 * z), pal.arterialDash);
    }
    ctx.restore();

    // 4. 八一路过街地下通道（弘毅门 ↔ 珞珈门）：虚线潜道 + 南北阶梯入口标记
    ctx.save();
    ctx.setLineDash([Math.max(3, 4.5 * z), Math.max(2.5, 3.5 * z)]);
    for (const e of byGrade.tunnel) {
      const w = Math.max(3.6, ROAD_GRADES.tunnel.width * z);
      strokeEdge(e, w, pal.tunnelColor);
    }
    ctx.setLineDash([]);
    const nHongyi = NODES[nodeIndex('hongyi_gate')];
    const nLuojia = NODES[nodeIndex('luojia_gate')];
    const nTun = NODES[nodeIndex('bayi_tunnel')];
    if (nHongyi && nLuojia) {
      for (const np of [nHongyi, nLuojia]) {
        const sp = this.worldToScreen(np.x, np.y);
        const sz = Math.max(3.5, 5.2 * z);
        ctx.fillStyle = pal.con;
        ctx.fillRect(sp.x - sz, sp.y - sz * 0.7, sz * 2, sz * 1.4);
        ctx.strokeStyle = '#F5ECD8';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(sp.x - sz, sp.y - sz * 0.7, sz * 2, sz * 1.4);
      }
      if (z >= 0.82 && nTun) {
        const st = this.worldToScreen(nTun.x + 28, nTun.y);
        const tag = '八一路过街地下通道';
        ctx.font = `600 ${Math.max(8.5, Math.round(9.5 * Math.min(1.25, z)))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        const tw = ctx.measureText(tag).width + 8;
        ctx.fillStyle = pal.labelBg;
        ctx.fillRect(st.x, st.y - 7.5, tw, 15);
        ctx.strokeStyle = pal.gold;
        ctx.lineWidth = 0.7;
        ctx.strokeRect(st.x, st.y - 7.5, tw, 15);
        ctx.fillStyle = pal.goldBright;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, st.x + 4, st.y + 0.5);
      }
    }
    ctx.restore();

    // 5. 东西湖网安基地晴雨空中连廊：架空投影 + 双护栏 + 顶棚桁架肋
    for (const e of byGrade.skybridge) {
      const a = this.worldToScreen(NODES[e.a].x, NODES[e.a].y);
      const b = this.worldToScreen(NODES[e.b].x, NODES[e.b].y);
      const w = Math.max(4, ROAD_GRADES.skybridge.width * z);

      // 架空投影
      ctx.beginPath();
      ctx.moveTo(a.x + 3 * z, a.y + 4 * z);
      ctx.lineTo(b.x + 3 * z, b.y + 4 * z);
      ctx.strokeStyle = 'rgba(20, 28, 24, 0.28)';
      ctx.lineWidth = w + 1;
      ctx.stroke();

      // 双边琉璃护栏
      strokeEdge(e, w + 2.2, pal.skybridgeRail);
      // 顶棚主体
      strokeEdge(e, w, pal.skybridgeRoof);

      // 顶棚桁架横肋
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L > 8) {
        const ux = (b.x - a.x) / L;
        const uy = (b.y - a.y) / L;
        const nx = -uy;
        const ny = ux;
        ctx.lineCap = 'butt';
        ctx.strokeStyle = pal.gold;
        ctx.lineWidth = Math.max(0.7, 0.9 * z);
        ctx.beginPath();
        for (let d = 6 * z; d < L - 4 * z; d += Math.max(5, 8 * z)) {
          const px = a.x + ux * d;
          const py = a.y + uy * d;
          ctx.moveTo(px - nx * (w * 0.5), py - ny * (w * 0.5));
          ctx.lineTo(px + nx * (w * 0.5), py + ny * (w * 0.5));
        }
        ctx.stroke();
        ctx.lineCap = 'round';
      }
    }

    // 6. 鼠标悬停道路鎏金高亮
    if (this.hoveredRoad) {
      const he = this.hoveredRoad.edge;
      const hw = Math.max(5, (ROAD_GRADES[he.grade]?.width || 8) * z + 3);
      strokeEdge(he, hw, 'rgba(228, 199, 134, 0.65)');
    }

    // 7. 小白车环线站点鎏金微标
    if (z >= 0.72) {
      for (const n of NODES) {
        if (!SHUTTLE_STOPS.has(n.id)) continue;
        const sp = this.worldToScreen(n.x, n.y);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(2.6, 3.6 * Math.min(1.2, z)), 0, Math.PI * 2);
        ctx.fillStyle = pal.goldBright;
        ctx.fill();
        ctx.strokeStyle = pal.frameBg;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    // 8. 沿真实道路走向贴合绘制路名
    if (z >= 0.66) {
      const majorOnly = z < 1.05;
      const majorSet = new Set(['八一路', '东湖南路', '珞喻路', '樱花大道', '自强大道', '星湖大道', '晴雨连廊']);
      ctx.font = `600 ${Math.max(8.8, Math.round(9.8 * Math.min(1.25, z)))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const nr of NAMED_ROADS) {
        if (majorOnly && !majorSet.has(nr.name)) continue;
        const midIdx = Math.floor((nr.seq.length - 1) / 2);
        const ia = nodeIndex(nr.seq[midIdx]);
        const ib = nodeIndex(nr.seq[midIdx + 1]);
        if (ia === undefined || ib === undefined) continue;
        const a = this.worldToScreen(NODES[ia].x, NODES[ia].y);
        const b = this.worldToScreen(NODES[ib].x, NODES[ib].y);
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        let ang = Math.atan2(b.y - a.y, b.x - a.x);
        if (ang > Math.PI * 0.5 || ang < -Math.PI * 0.5) ang += Math.PI;

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang);
        ctx.lineWidth = 3;
        ctx.strokeStyle = this.paperMode === 'sumi' ? 'rgba(14, 22, 20, 0.92)' : 'rgba(242, 234, 214, 0.92)';
        ctx.strokeText(nr.name, 0, -Math.max(5.5, 7 * z));
        ctx.fillStyle = this.paperMode === 'sumi' ? '#E4D4AE' : '#3C3222';
        ctx.fillText(nr.name, 0, -Math.max(5.5, 7 * z));
        ctx.restore();
      }
    }

    ctx.restore();
  }

  _drawLandmarkStanceHalos(ctx, pal, z) {
    const counts = new Uint16Array(LANDMARKS.length);
    const sums = new Float32Array(LANDMARKS.length);
    for (let i = 0; i < this.abm.N; i++) {
      const lmIdx = this.abm.targetLm[i];
      counts[lmIdx] += 1;
      sums[lmIdx] += this.abm.stance[i];
    }

    for (let k = 0; k < LANDMARKS.length; k++) {
      const cnt = counts[k];
      if (cnt === 0) continue;
      const lm = LANDMARKS[k];
      const avg = sums[k] / cnt;
      const baseCol = this.stanceColor(avg, pal);
      const s = this.worldToScreen(lm.x, lm.y);
      const rad = Math.max(18, (26 + Math.sqrt(cnt) * 8.5) * z);

      const grad = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, rad);
      grad.addColorStop(0, `${baseCol}38`);
      grad.addColorStop(0.58, `${baseCol}18`);
      grad.addColorStop(1, `${baseCol}00`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawSpriteLandmarks(ctx, pal, z) {
    // 1. 额外在八一路弘毅门节点绘制国立武汉大学六柱五间冲天牌坊
    const hy = NODES[nodeIndex('hongyi_gate')];
    if (hy) {
      const sh = this.worldToScreen(hy.x, hy.y - 12);
      drawSprite(ctx, 'paifang', sh.x, sh.y, 58, 26, Math.max(0.45, z), this.paperMode);
    }

    // 2. 全部 29 座武大地标统一使用 4x 精绘图元贴图上屏
    const spriteScale = Math.max(0.44, z);
    const placedLabels = [];
    const majorIds = new Set([
      'old_lib', 'old_dorm', 'field_912', 'new_lib', 'wanlin', 'lingbo_gate',
      'gx_jiao1', 'bahe_gym', 'info_lib', 'star_lake', 'med_main',
      'cyber_lib', 'xinjia_bldg', 'tulou_dorm',
    ]);

    for (const lm of LANDMARKS) {
      const s = this.worldToScreen(lm.x, lm.y);
      const spKey = spriteKeyForLandmark(lm);
      drawSprite(ctx, spKey, s.x, s.y, lm.w, lm.h, spriteScale, this.paperMode);

      // 鼠标悬停建筑时绘制鎏金微光框
      if (this.hoveredLandmark && this.hoveredLandmark.id === lm.id) {
        ctx.save();
        ctx.strokeStyle = pal.goldBright;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(
          s.x - lm.w * spriteScale * 0.54,
          s.y - lm.h * spriteScale * 0.54,
          lm.w * spriteScale * 1.08,
          lm.h * spriteScale * 1.08
        );
        ctx.restore();
      }

      // 地标古籍细边铭签（带防碰撞）
      const show = z >= 1.02 || (z >= 0.44 && majorIds.has(lm.id));
      if (show) {
        const fontSize = Math.max(9.2, Math.round(10.5 * Math.min(1.26, Math.max(0.85, z))));
        ctx.font = `600 ${fontSize}px "Noto Serif SC", "Songti SC", "PingFang SC", serif`;
        const label = z >= 1.48 ? lm.name : lm.short;
        const tw = ctx.measureText(label).width + 10;
        const th = fontSize + 5;
        const lx = s.x - tw * 0.5;
        const ly = s.y + lm.h * spriteScale * 0.5 + 3;
        const rect = { x: lx, y: ly, w: tw, h: th };

        const overlaps = placedLabels.some(
          (r) => !(rect.x + rect.w + 3 < r.x || r.x + r.w + 3 < rect.x || rect.y + rect.h + 2 < r.y || r.y + r.h + 2 < rect.y)
        );
        if (!overlaps || z >= 1.35) {
          placedLabels.push(rect);
          ctx.fillStyle = pal.labelBg;
          ctx.fillRect(lx, ly, tw, th);
          ctx.strokeStyle = pal.labelBorder;
          ctx.lineWidth = 0.7;
          ctx.strokeRect(lx, ly, tw, th);
          ctx.fillStyle = pal.labelText;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, s.x, ly + th * 0.5 + 0.4);
        }
      }
    }
  }

  _drawShuttleBuses(ctx, pal, z) {
    if (!this.abm.buses) return;
    const busScale = Math.max(0.76, Math.min(1.5, z * 1.08));
    for (const bus of this.abm.buses) {
      const s = this.worldToScreen(bus.x, bus.y);
      if (s.x < -30 || s.x > this.width + 30 || s.y < -30 || s.y > this.height + 30) continue;

      ctx.save();
      if (bus.inTunnel) ctx.globalAlpha = 0.42;
      if (bus.stopped) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 11 * busScale, 0, Math.PI * 2);
        ctx.strokeStyle = pal.goldBright;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      drawSprite(ctx, 'shuttle_bus', s.x, s.y, 16, 7.6, busScale, this.paperMode, bus.angle);
      if (z >= 1.15) {
        ctx.fillStyle = pal.goldBright;
        ctx.font = '600 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(bus.stopped ? '小白车·停靠' : '小白车', s.x, s.y - 7 * busScale);
      }
      ctx.restore();
    }
  }

  _drawRipples(ctx) {
    const now = performance.now();
    const z = this.camera.zoom;
    for (const r of this.abm.ripples) {
      const p = (now - r.createdAt) / r.duration;
      if (p < 0 || p > 1) continue;
      const s = this.worldToScreen(r.x, r.y);
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, (16 + p * r.maxR) * z, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - p) * 0.72;
      ctx.lineWidth = 2.4 - p * 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawPopulation(ctx, pal, z, t) {
    const N = this.abm.N;
    const K = this.abm.leaderCount;
    const dotR = Math.max(2.2, Math.min(4.8, 3.0 * z));

    // 1. 批量绘制 Tier-2 沿路网有序行进学生群（带微阴影 + 熟绢细描边；进地下通道半透明）
    const batches = { pro: [], neu: [], con: [] };
    for (let i = K; i < N; i++) {
      const s = this.worldToScreen(this.abm.px[i], this.abm.py[i]);
      if (s.x < -12 || s.x > this.width + 12 || s.y < -12 || s.y > this.height + 12) continue;
      const val = this.abm.stance[i];
      const item = { x: s.x, y: s.y, tun: this.abm.inTunnel?.[i] === 1, seir: this.abm.seir[i] };
      if (val >= 0.2) batches.pro.push(item);
      else if (val <= -0.2) batches.con.push(item);
      else batches.neu.push(item);
    }

    // 统一微投影（增强人物立在路面的立体感）
    ctx.save();
    ctx.beginPath();
    for (const list of Object.values(batches)) {
      for (let j = 0; j < list.length; j++) {
        const pt = list[j];
        if (pt.tun) continue;
        ctx.moveTo(pt.x + dotR + 0.8, pt.y + 1.2);
        ctx.arc(pt.x + 0.8, pt.y + 1.2, dotR, 0, Math.PI * 2);
      }
    }
    ctx.fillStyle = 'rgba(18, 22, 18, 0.34)';
    ctx.fill();

    // 分三色矿物颜料点阵 + 暖白细边
    for (const [key, list] of Object.entries(batches)) {
      if (!list.length) continue;
      // 地面正常行人
      ctx.beginPath();
      for (let j = 0; j < list.length; j++) {
        const pt = list[j];
        if (pt.tun) continue;
        ctx.moveTo(pt.x + dotR, pt.y);
        ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
      }
      ctx.fillStyle = pal[key];
      ctx.globalAlpha = 0.94;
      ctx.fill();
      ctx.strokeStyle = 'rgba(248, 242, 226, 0.82)';
      ctx.lineWidth = z >= 1.1 ? 0.95 : 0.65;
      ctx.stroke();

      // 穿行八一路地下通道的学生（半透明示意潜行）
      ctx.beginPath();
      let hasTun = false;
      for (let j = 0; j < list.length; j++) {
        const pt = list[j];
        if (!pt.tun) continue;
        hasTun = true;
        ctx.moveTo(pt.x + dotR, pt.y);
        ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
      }
      if (hasTun) {
        ctx.fillStyle = pal[key];
        ctx.globalAlpha = 0.35;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 微观 LOD >= 1.45 时为主动传播态 (SEIR=I) 学生绘制扩散微环
    if (z >= 1.45) {
      ctx.strokeStyle = pal.con;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = K; i < N; i++) {
        if (this.abm.seir[i] !== 2) continue;
        const s = this.worldToScreen(this.abm.px[i], this.abm.py[i]);
        if (s.x < 0 || s.x > this.width || s.y < 0 || s.y > this.height) continue;
        ctx.moveTo(s.x + dotR + 3.2, s.y);
        ctx.arc(s.x, s.y, dotR + 3.2, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 2. 精绘 18 位 Tier-1 跨五区具名领航代表（描金双环名章徽章）
    for (let i = 0; i < K; i++) {
      const leader = this.abm.leaders[i];
      const s = this.worldToScreen(this.abm.px[i], this.abm.py[i]);
      const col = this.stanceColor(this.abm.stance[i], pal);
      const isSel = this.abm.selectedLeaderIdx === i;
      const isHov = this.hoveredLeaderIdx === i;
      const r = isSel || isHov ? 10 : 8;

      ctx.save();
      if (this.abm.inTunnel?.[i] === 1) ctx.globalAlpha = 0.5;

      if (isSel) {
        const pulse = 1 + Math.sin(t * 4) * 0.12;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 16 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = pal.goldBright;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 投影
      ctx.beginPath();
      ctx.arc(s.x + 1, s.y + 1.8, r + 1.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 18, 16, 0.42)';
      ctx.fill();

      // 外圈鎏金环 + 立场色主圈 + 古绢底圆
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 1.3, 0, Math.PI * 2);
      ctx.fillStyle = pal.gold;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#F3ECDC';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = col;
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = '700 9.5px "Noto Serif SC", "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(leader.name.slice(0, 1), s.x, s.y + 0.5);

      // 中观以上或选中时显示漆金书签姓名条
      if (z >= 0.78 || isSel || isHov) {
        ctx.font = '600 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(leader.name).width + 10;
        ctx.fillStyle = isSel ? col : pal.labelBg;
        ctx.fillRect(s.x - tw * 0.5, s.y - r - 18, tw, 15);
        ctx.strokeStyle = isSel ? pal.goldBright : col;
        ctx.lineWidth = 0.9;
        ctx.strokeRect(s.x - tw * 0.5, s.y - r - 18, tw, 15);
        ctx.fillStyle = '#F7F1E3';
        ctx.fillText(leader.name, s.x, s.y - r - 10);
      }
      ctx.restore();
    }
  }

  _drawDebateArcs(ctx, pal, z, t) {
    for (const arc of this.abm.activeArcs) {
      const p1 = this.worldToScreen(this.abm.px[arc.fromIdx], this.abm.py[arc.fromIdx]);
      const p2 = this.worldToScreen(this.abm.px[arc.toIdx], this.abm.py[arc.toIdx]);
      const mx = (p1.x + p2.x) * 0.5;
      const my = Math.min(p1.y, p2.y) - 38;
      const col = this.stanceColor(arc.stanceNorm, pal);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(mx, my, p2.x, p2.y);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8;
      if (arc.channel === 'online') {
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -t * 28;
      }
      ctx.globalAlpha = 0.82;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawDivisionTitles(ctx, pal, z) {
    for (const d of DIVISIONS) {
      if (d.isEnclave) continue;
      const s = this.worldToScreen(d.labelPos.x, d.labelPos.y);
      ctx.save();
      ctx.font = `700 ${Math.max(11.5, Math.round(16 * Math.min(1.08, z + 0.36)))}px "Noto Serif SC", "Songti SC", serif`;
      const label = `${d.code} · ${d.name}`;
      const tw = ctx.measureText(label).width + 20;
      const th = 24;

      ctx.shadowColor = 'rgba(10, 18, 16, 0.32)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = pal.frameBg;
      ctx.fillRect(s.x - tw * 0.5, s.y - th * 0.5, tw, th);
      ctx.shadowBlur = 0;

      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(s.x - tw * 0.5, s.y - th * 0.5, tw, th);
      ctx.fillStyle = d.sealColor;
      ctx.fillRect(s.x - tw * 0.5, s.y - th * 0.5, 4, th);

      ctx.fillStyle = pal.goldBright;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, s.x + 2, s.y + 0.5);
      ctx.restore();
    }
  }

  _drawCalloutSlips(ctx, pal) {
    const placed = [];
    const collide = (a, b) =>
      !(a.x + a.w + 8 < b.x || b.x + b.w + 8 < a.x || a.y + a.h + 8 < b.y || b.y + b.h + 8 < a.y);

    ctx.font = '500 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    for (const c of this.abm.callouts.slice(0, 3)) {
      const anchor = this.worldToScreen(this.abm.px[c.agentIdx], this.abm.py[c.agentIdx]);
      if (anchor.x < 45 || anchor.x > this.width - 70 || anchor.y < 118 || anchor.y > this.height - 72) continue;

      const text = `${c.name}：${c.text}`;
      const line1 = text.slice(0, 17);
      const line2 = text.length > 17 ? text.slice(17, 33) + (text.length > 33 ? '…' : '') : '';
      const w = Math.min(224, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 22);
      const h = line2 ? 42 : 26;

      let bx = Math.max(76, Math.min(this.width - w - 66, anchor.x - w * 0.5));
      let by = Math.max(122, Math.min(this.height - h - 72, anchor.y - h - 24));
      let box = { x: bx, y: by, w, h };

      for (let k = 0; k < 3; k++) {
        if (!placed.some((r) => collide(box, r))) break;
        by = Math.max(122, by - (h + 10));
        box = { x: bx, y: by, w, h };
      }
      if (placed.some((r) => collide(box, r))) continue;
      placed.push(box);

      const accent = this.stanceColor(c.stanceNorm, pal);
      ctx.save();
      ctx.shadowColor = 'rgba(8, 16, 14, 0.42)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = pal.calloutBg;
      ctx.fillRect(bx, by, w, h);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = pal.goldSoft;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, w, h);
      ctx.fillStyle = accent;
      ctx.fillRect(bx, by, 3.5, h);

      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y - 11);
      ctx.lineTo(Math.max(bx + 8, Math.min(bx + w - 8, anchor.x)), by + h);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = pal.calloutText;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(line1, bx + 10, by + 6);
      if (line2) ctx.fillText(line2, bx + 10, by + 23);
      ctx.restore();
    }
  }

  _drawHoverTooltip(ctx, pal) {
    let title = '';
    let sub = '';
    if (this.hoveredLandmark) {
      const lm = this.hoveredLandmark;
      const div = DIVISIONS.find((d) => d.id === lm.division);
      title = lm.name;
      sub = `${div ? div.name : ''} · 精绘地标建筑`;
    } else if (this.hoveredRoad) {
      title = this.hoveredRoad.name;
      sub = this.hoveredRoad.gradeLabel;
    } else {
      return;
    }

    const px = this.ptrScreen.x;
    const py = this.ptrScreen.y;
    if (px < 0 || py < 0) return;

    ctx.save();
    ctx.font = '700 11px "Noto Serif SC", "PingFang SC", serif';
    const w1 = ctx.measureText(title).width;
    ctx.font = '500 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const w2 = ctx.measureText(sub).width;
    const bw = Math.max(w1, w2) + 20;
    const bh = 36;
    const bx = Math.min(this.width - bw - 34, Math.max(28, px + 14));
    const by = Math.max(30, py - bh - 10);

    ctx.fillStyle = pal.frameBg;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = pal.gold;
    ctx.fillRect(bx, by, 3, bh);

    ctx.fillStyle = pal.labelText;
    ctx.font = '700 11px "Noto Serif SC", "PingFang SC", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, bx + 10, by + 6);

    ctx.fillStyle = pal.goldBright;
    ctx.font = '500 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(sub, bx + 10, by + 21);
    ctx.restore();
  }

  _drawCartographicMarginalia(ctx, pal, z) {
    const rim = 22;
    ctx.save();

    // 1. 四周深黛青大漆刻度护框
    ctx.fillStyle = pal.frameBg;
    ctx.fillRect(0, 0, this.width, rim);
    ctx.fillRect(0, this.height - rim, this.width, rim);
    ctx.fillRect(0, 0, rim, this.height);
    ctx.fillRect(this.width - rim, 0, rim, this.height);

    // 双线泥金内框
    ctx.strokeStyle = pal.frameBorder;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(rim, rim, this.width - rim * 2, this.height - rim * 2);
    ctx.strokeStyle = 'rgba(200, 162, 90, 0.24)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(rim + 3, rim + 3, this.width - (rim + 3) * 2, this.height - (rim + 3) * 2);

    // 四角鎏金回纹角花
    const corner = 12;
    ctx.strokeStyle = pal.goldBright;
    ctx.lineWidth = 1.5;
    for (const [cx, cy, sx, sy] of [
      [rim, rim, 1, 1],
      [this.width - rim, rim, -1, 1],
      [rim, this.height - rim, 1, -1],
      [this.width - rim, this.height - rim, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * corner);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * corner, cy);
      ctx.stroke();
    }

    // 2. 经纬度刻度（鎏金细字）
    ctx.fillStyle = pal.frameText;
    ctx.font = '500 9.5px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = pal.goldSoft;
    ctx.lineWidth = 0.9;

    for (let sx = 130; sx < this.width - 110; sx += 175) {
      const wpt = this.screenToWorld(sx, rim);
      const { lon } = worldToLonLat(wpt.x, wpt.y);
      ctx.fillText(formatDMS(lon, false), sx, rim * 0.5);
      ctx.beginPath();
      ctx.moveTo(sx, rim - 4);
      ctx.lineTo(sx, rim);
      ctx.stroke();
    }

    for (let sy = 125; sy < this.height - 105; sy += 150) {
      const wpt = this.screenToWorld(rim, sy);
      const { lat } = worldToLonLat(wpt.x, wpt.y);
      ctx.save();
      ctx.translate(rim * 0.5, sy);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(formatDMS(lat, true), 0, 0);
      ctx.restore();
    }

    // 3. 左上安全位古典鎏金罗盘指北针（避开东北角图注图例匣与顶部横幅）
    const cx = 48;
    const cy = 142;
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.fillStyle = pal.frameBg;
    ctx.fill();
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 15.5, 0, Math.PI * 2);
    ctx.strokeStyle = pal.goldSoft;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.lineTo(cx + 4.5, cy + 3);
    ctx.lineTo(cx, cy + 0.5);
    ctx.closePath();
    ctx.fillStyle = pal.con;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.lineTo(cx - 4.5, cy + 3);
    ctx.lineTo(cx, cy + 0.5);
    ctx.closePath();
    ctx.fillStyle = pal.goldBright;
    ctx.fill();

    ctx.fillStyle = pal.frameText;
    ctx.font = '700 9.5px "Noto Serif SC", serif';
    ctx.fillText('北', cx, cy + 10.5);

    // 4. 右下角漆金动态比例尺
    const meters = z >= 1.4 ? 100 : z >= 0.8 ? 200 : 500;
    const pxLen = Math.round((meters / 1.45) * z);
    const bx = this.width - 36 - pxLen;
    const by = this.height - 36;

    ctx.fillStyle = pal.frameBg;
    ctx.fillRect(bx - 10, by - 17, pxLen + 20, 23);
    ctx.strokeStyle = pal.goldSoft;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(bx - 10, by - 17, pxLen + 20, 23);

    ctx.strokeStyle = pal.goldBright;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + pxLen, by);
    ctx.lineTo(bx + pxLen, by - 4);
    ctx.stroke();

    ctx.fillStyle = pal.frameText;
    ctx.font = '600 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${meters} m`, bx + pxLen * 0.5, by - 9);
    ctx.restore();
  }
}
