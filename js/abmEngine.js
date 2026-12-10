/**
 * 大规模双层混合多智能体动力学引擎 (abmEngine.js)
 * 严格遵循 large-scale-abm-dynamics 技能实现：
 * - 支持 150 / 300 / 500 人规模实时切换（18 位 Tier-1 跨五区多模型领航代表 + Tier-2 Float32Array 微观学生群）
 * - 内置校园真实潮汐时刻表（07:30 ~ 23:00：早课潮、午间五区食堂潮、午后实验运动潮、晚间五馆自习潮）
 * - O(N) 空间网格哈希线下邻近层 + Barabási-Albert 无标度线上校园墙跨校区层
 * - 耦合情绪唤醒度的异步 Hegselmann-Krause (HK) 有限信任演化 + SEIR 谣言/议题传播状态机
 * - 实时输出 Esteban-Ray 极化指数 P、香农观点熵 H、有效再生数 Rt 及一校五区分块统计
 */

import {
  DIVISIONS,
  LANDMARKS,
  PRESET_SCENARIOS,
  TIER1_LEADERS,
} from './whuMapData.js';
import { LM_ENTRY_IDX, NODES, SHUTTLE_PATH, edgeBetween, nodePath } from './roadNetwork.js';

const CELL_SIZE = 72;

// 靠右行人流车道偏移（campus-road-pathfinding 技能铁律二）：不同道路等级的人行道位置
const LANE_BASE = {
  urban_arterial: [6.6, 2.4],
  campus_avenue: [1.8, 2.2],
  scenic_walk: [0.7, 1.6],
  skybridge: [0.9, 2.2],
  tunnel: [0.6, 1.4],
};
const TUNNEL_IDS = new Set(['hongyi_gate', 'bayi_tunnel', 'luojia_gate']);

export class HybridAbmEngine {
  constructor(llmClient, onUpdate = null) {
    this.llm = llmClient;
    this.onUpdate = onUpdate;

    this.population = 300; // 150 | 300 | 500
    this.leaderCount = TIER1_LEADERS.length; // 18
    this.running = false;
    this.busyStep = false;
    this.speed = 1;
    this.tickCount = 0;
    this.campusMinutes = 8 * 60 + 15; // 08:15 早八晨课潮

    this.currentScenario = PRESET_SCENARIOS[0];
    this.currentEvent = '';
    this.hasInjected = false;
    this.selectedLeaderIdx = 0; // 默认苏念樱

    this.posts = [];
    this.history = [];
    this.interventions = [];
    this.leaderEdges = []; // Tier-1 跨群影响有向边
    this.ripples = [];
    this.activeArcs = []; // 地图上显示的线上/线下观点交锋弧线
    this.callouts = []; // 地图非重叠批注签条
    this.directChats = {};

    this._stepAccum = 0;
    // 武大小白车：4 辆沿环线匀速巡航并在站点微停
    this.buses = [0, 1, 2, 3].map((k) => ({
      id: k + 1,
      s: (SHUTTLE_PATH.total * k) / 4 + 12,
      dwell: 0,
      lastStopIdx: -1,
      x: 0,
      y: 0,
      angle: 0,
      stopped: false,
      stopName: '',
    }));
    this._updateBuses(0, 1);
    this._initPopulation(this.population);
  }

  setPopulation(newPop) {
    const clamped = [150, 300, 500].includes(Number(newPop)) ? Number(newPop) : 300;
    this.population = clamped;
    this.resetAll();
  }

  /** 计算地标建筑大门前庭落点（严格位于建筑朝向路网接入点一侧，绝不落入山体/水体/屋顶） */
  _doorPoint(lmIdx, jitterSeed = Math.random()) {
    const lm = LANDMARKS[lmIdx];
    const en = NODES[LM_ENTRY_IDX[lmIdx]];
    if (!lm || !en) return { x: lm?.x || 0, y: lm?.y || 0 };
    const dx = en.x - lm.x;
    const dy = en.y - lm.y;
    const L = Math.hypot(dx, dy);
    if (L < 4) {
      const a = jitterSeed * Math.PI * 2;
      return { x: en.x + Math.cos(a) * 6, y: en.y + Math.sin(a) * 6 };
    }
    // 站在大门与路口之间靠近路口的广场前庭处（距接入路口 20%~45%，带极小侧向错位）
    const t = 0.58 + (jitterSeed * 0.28);
    const nx = -dy / L;
    const ny = dx / L;
    const side = (Math.sin(jitterSeed * 43.17) * 5.5);
    return {
      x: lm.x + dx * t + nx * side,
      y: lm.y + dy * t + ny * side,
    };
  }

  /** 为第 i 位智能体规划严格沿真实路网通行且靠右分道的折线路点序列 */
  _planRoute(agentIdx, nextLmIdx) {
    const u = this.curNode[agentIdx];
    const v = LM_ENTRY_IDX[nextLmIdx];
    const seq = nodePath(u, v);
    if (!seq || seq.length === 0) {
      return false;
    }

    const jitter = this.laneJitter[agentIdx];
    const pts = [];

    if (seq.length === 1) {
      const n = NODES[seq[0]];
      pts.push({ x: n.x, y: n.y, tunnel: false });
    } else {
      for (let k = 0; k < seq.length - 1; k++) {
        const na = seq[k];
        const nb = seq[k + 1];
        const A = NODES[na];
        const B = NODES[nb];
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const L = Math.hypot(dx, dy) || 1;
        // 顺时针 90° 单位法向量 = 行进方向的右侧人行道
        const rx = -dy / L;
        const ry = dx / L;
        const edge = edgeBetween(na, nb);
        const grade = edge ? edge.grade : 'campus_avenue';
        const [base, span] = LANE_BASE[grade] || LANE_BASE.campus_avenue;
        const off = base + jitter * span;
        const isTunnel = grade === 'tunnel' || (TUNNEL_IDS.has(A.id) && TUNNEL_IDS.has(B.id));

        // 路段起点（首段或转角微衔接）
        if (k === 0) {
          pts.push({ x: A.x + rx * off, y: A.y + ry * off, tunnel: isTunnel });
        }
        pts.push({ x: B.x + rx * off, y: B.y + ry * off, tunnel: isTunnel });
      }
    }

    // 最终步入目标建筑大门前庭
    const door = this._doorPoint(nextLmIdx, Math.random());
    pts.push({ x: door.x, y: door.y, tunnel: false });

    this.routes[agentIdx] = pts;
    this.routeStep[agentIdx] = 0;
    this.targetNode[agentIdx] = v;
    this.targetLm[agentIdx] = nextLmIdx;
    this.tx[agentIdx] = pts[0].x;
    this.ty[agentIdx] = pts[0].y;
    this.inTunnel[agentIdx] = pts[0].tunnel ? 1 : 0;
    return true;
  }

  /** 将智能体沿已规划路网向前预推进一定比例，确保首帧呈现有序行进中的校园人流 */
  _advanceAlongRoute(agentIdx, frac) {
    const pts = this.routes[agentIdx];
    if (!pts || pts.length < 2) return;
    let total = 0;
    const lens = [];
    let sx = this.px[agentIdx];
    let sy = this.py[agentIdx];
    for (let k = 0; k < pts.length; k++) {
      const l = Math.hypot(pts[k].x - sx, pts[k].y - sy);
      lens.push(l);
      total += l;
      sx = pts[k].x;
      sy = pts[k].y;
    }
    let targetDist = total * Math.max(0.05, Math.min(0.92, frac));
    sx = this.px[agentIdx];
    sy = this.py[agentIdx];
    for (let k = 0; k < pts.length; k++) {
      const l = lens[k];
      if (targetDist <= l && l > 0.01) {
        const r = targetDist / l;
        this.px[agentIdx] = sx + (pts[k].x - sx) * r;
        this.py[agentIdx] = sy + (pts[k].y - sy) * r;
        this.routeStep[agentIdx] = k;
        this.tx[agentIdx] = pts[k].x;
        this.ty[agentIdx] = pts[k].y;
        this.inTunnel[agentIdx] = pts[k].tunnel ? 1 : 0;
        return;
      }
      targetDist -= l;
      sx = pts[k].x;
      sy = pts[k].y;
    }
  }

  /** 推进 4 辆武大小白车沿环线匀速巡航与站点微停 */
  _updateBuses(dtSec, mult) {
    const sp = SHUTTLE_PATH;
    const total = sp.total;
    const speed = 56 * mult;

    for (const bus of this.buses) {
      if (bus.dwell > 0) {
        bus.dwell -= dtSec;
        bus.stopped = bus.dwell > 0;
      } else {
        const prevS = bus.s;
        bus.s = (bus.s + speed * dtSec) % total;
        bus.stopped = false;
        // 检查是否刚刚越过某一站点
        for (let si = 0; si < sp.stops.length; si++) {
          const stS = sp.stops[si];
          const crossed =
            bus.s >= prevS
              ? prevS < stS && bus.s >= stS
              : prevS < stS || bus.s >= stS;
          if (crossed && bus.lastStopIdx !== si) {
            bus.s = stS;
            bus.dwell = 1.65;
            bus.stopped = true;
            bus.lastStopIdx = si;
            break;
          }
        }
      }

      // 由弧长 s 插值出世界坐标与朝向角，并靠右车道微偏
      const pts = sp.pts;
      const cum = sp.cum;
      let seg = 0;
      for (let k = 0; k < pts.length; k++) {
        if (bus.s >= cum[k] && bus.s <= cum[k + 1]) {
          seg = k;
          break;
        }
      }
      const A = pts[seg];
      const B = pts[(seg + 1) % pts.length];
      const segLen = Math.max(0.01, cum[seg + 1] - cum[seg]);
      const frac = Math.max(0, Math.min(1, (bus.s - cum[seg]) / segLen));
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const L = Math.hypot(dx, dy) || 1;
      const rx = -dy / L;
      const ry = dx / L;
      const laneOff = 3.2;

      bus.x = A.x + dx * frac + rx * laneOff;
      bus.y = A.y + dy * frac + ry * laneOff;
      bus.angle = Math.atan2(dy, dx);
      bus.stopName = A.name || '';
      bus.inTunnel = TUNNEL_IDS.has(A.id) && TUNNEL_IDS.has(B.id);
    }
  }

  _initPopulation(N) {
    this.N = N;
    this.px = new Float32Array(N);
    this.py = new Float32Array(N);
    this.tx = new Float32Array(N);
    this.ty = new Float32Array(N);
    this.speedArr = new Float32Array(N);
    this.stance = new Float32Array(N); // [-1, 1]
    this.initStance = new Float32Array(N);
    this.eps = new Float32Array(N); // HK 信任阈值 [0.18, 0.58]
    this.arousal = new Float32Array(N); // 情绪唤醒 [0, 1]
    this.influence = new Float32Array(N);
    this.stubborn = new Float32Array(N);

    this.divIdx = new Uint8Array(N); // 0..4
    this.homeLm = new Uint16Array(N);
    this.targetLm = new Uint16Array(N);
    this.seir = new Uint8Array(N); // 0:S, 1:E, 2:I, 3:R
    this.dwell = new Float32Array(N);

    // 路网寻路专用状态数组（严禁小人穿楼/翻山/入湖乱窜）
    this.curNode = new Int16Array(N);
    this.targetNode = new Int16Array(N);
    this.laneJitter = new Float32Array(N);
    this.inTunnel = new Uint8Array(N);
    this.heading = new Float32Array(N);
    this.routes = Array.from({ length: N }, () => null);
    this.routeStep = new Uint16Array(N);

    // 按学部分组地标索引，加速潮汐调度
    this.divLandmarks = DIVISIONS.map((d) =>
      LANDMARKS.map((lm, idx) => (lm.division === d.id ? idx : -1)).filter((idx) => idx >= 0)
    );

    // 1. 初始化前 18 名 Tier-1 领航代表（精准锚定在各自地标大门前庭）
    this.leaders = TIER1_LEADERS.map((cfg, idx) => {
      const dIdx = DIVISIONS.findIndex((d) => d.id === cfg.division);
      const lmIdx = Math.max(0, LANDMARKS.findIndex((l) => l.id === cfg.home));
      const lm = LANDMARKS[lmIdx];
      const door = this._doorPoint(lmIdx, (idx + 0.37) / 19);

      this.px[idx] = door.x;
      this.py[idx] = door.y;
      this.tx[idx] = door.x;
      this.ty[idx] = door.y;
      this.speedArr[idx] = 34 + Math.random() * 10;
      this.eps[idx] = 0.24 + (1 - cfg.stubbornness) * 0.28;
      this.arousal[idx] = 0.25;
      this.influence[idx] = cfg.influence;
      this.stubborn[idx] = cfg.stubbornness;
      this.divIdx[idx] = dIdx;
      this.homeLm[idx] = lmIdx;
      this.targetLm[idx] = lmIdx;
      this.curNode[idx] = LM_ENTRY_IDX[lmIdx];
      this.targetNode[idx] = LM_ENTRY_IDX[lmIdx];
      this.laneJitter[idx] = Math.random();
      this.dwell[idx] = 1.4 + Math.random() * 3.2;

      return {
        ...cfg,
        idx,
        divIdx: dIdx,
        thinking: false,
        thought: '正在珞珈校园日常学习漫步，留意校园墙新动态。',
        reachCount: 0,
        memory: [
          {
            tick: 0,
            text: `驻守${DIVISIONS[dIdx].name}·${lm.short}，接入多学部联络网络。`,
          },
        ],
      };
    });

    // 2. 按五大学部真实学生权重分配其余 Tier-2 微观学生
    const cumWeights = [];
    let acc = 0;
    for (const d of DIVISIONS) {
      acc += d.weight;
      cumWeights.push(acc);
    }

    for (let i = this.leaderCount; i < N; i++) {
      const r = (i - this.leaderCount) / Math.max(1, N - this.leaderCount);
      let dIdx = cumWeights.findIndex((w) => r <= w);
      if (dIdx < 0) dIdx = 0;

      const lms = this.divLandmarks[dIdx];
      const homeIdx = lms[i % lms.length];
      const door = this._doorPoint(homeIdx, Math.random());

      this.px[i] = door.x;
      this.py[i] = door.y;
      this.tx[i] = door.x;
      this.ty[i] = door.y;
      this.speedArr[i] = 28 + Math.random() * 18;
      this.eps[i] = 0.22 + Math.random() * 0.34;
      this.arousal[i] = 0.15 + Math.random() * 0.2;
      this.influence[i] = 0.14 + Math.random() * 0.26;
      this.stubborn[i] = 0.24 + Math.random() * 0.52;
      this.divIdx[i] = dIdx;
      this.homeLm[i] = homeIdx;
      this.targetLm[i] = homeIdx;
      this.curNode[i] = LM_ENTRY_IDX[homeIdx];
      this.targetNode[i] = LM_ENTRY_IDX[homeIdx];
      this.laneJitter[i] = Math.random();
      this.dwell[i] = Math.random() * 3.8;

      // 首帧即有约 72% 学生正在沿真实林荫大道与连廊有序出行
      if (Math.random() < 0.72) {
        const nextLm = this._pickNextLandmark(i);
        if (nextLm !== homeIdx && this._planRoute(i, nextLm)) {
          this._advanceAlongRoute(i, Math.random() * 0.88);
        }
      }
    }

    // 领航代表也安排一部分处于沿路漫步态
    for (let i = 0; i < this.leaderCount; i++) {
      if (i % 2 === 1) {
        const nextLm = this._pickNextLandmark(i);
        if (nextLm !== this.homeLm[i] && this._planRoute(i, nextLm)) {
          this._advanceAlongRoute(i, 0.15 + Math.random() * 0.55);
        }
      }
    }

    // 3. 构建 Barabási-Albert 无标度 + 同学部小世界线上耦合社交网
    this.onlinePeers = Array.from({ length: N }, () => []);
    for (let i = 0; i < N; i++) {
      const myDiv = this.divIdx[i];
      // 每位学生关注 2~3 位 Tier-1 KOL（含跨校区校园墙大V，实现东西湖网安基地与武昌本部瞬时共振！）
      const kolPool = this.leaders
        .map((l) => ({ idx: l.idx, score: l.influence + (l.divIdx === myDiv ? 0.35 : 0) + Math.random() * 0.3 }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
      for (const k of kolPool) {
        if (k.idx !== i) this.onlinePeers[i].push(k.idx);
      }
      // 再连接 3 位同学部或相邻学部微观好友
      for (let m = 0; m < 3; m++) {
        const peer = Math.floor(Math.random() * N);
        if (peer !== i && !this.onlinePeers[i].includes(peer)) {
          this.onlinePeers[i].push(peer);
        }
      }
    }
  }

  resetAll() {
    this.running = false;
    this.busyStep = false;
    this.tickCount = 0;
    this.campusMinutes = 8 * 60 + 15;
    this.hasInjected = false;
    this.currentEvent = '';
    this.posts = [];
    this.history = [];
    this.interventions = [];
    this.leaderEdges = [];
    this.ripples = [];
    this.activeArcs = [];
    this.callouts = [];
    this.directChats = {};
    this._stepAccum = 0;
    this._initPopulation(this.population);
    this.llm.resetStats();
    this._emit();
  }

  _emit() {
    if (this.onUpdate) this.onUpdate();
  }

  getFormattedClock() {
    const mins = Math.floor(this.campusMinutes) % (24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    const h = mins / 60;
    let tide = '自由研学';
    if (h >= 7.5 && h < 10.2) tide = '早八教学潮';
    else if (h >= 11.3 && h < 13.3) tide = '午间食堂潮';
    else if (h >= 14.0 && h < 17.2) tide = '实验研讨潮';
    else if (h >= 17.3 && h < 18.8) tide = '傍晚运动用餐潮';
    else if (h >= 18.8 && h <= 22.8) tide = '晚间五馆自习潮';
    return `${hh}:${mm} · ${tide}`;
  }

  _pickNextLandmark(agentIdx) {
    const dIdx = this.divIdx[agentIdx];
    const h = (this.campusMinutes / 60) % 24;
    let desiredFunc = 'plaza';
    const roll = Math.random();

    if (h >= 7.5 && h < 11.2) desiredFunc = roll < 0.65 ? 'teaching' : 'library';
    else if ((h >= 11.2 && h < 13.3) || (h >= 17.2 && h < 18.7)) desiredFunc = roll < 0.72 ? 'canteen' : 'dorm';
    else if (h >= 18.7 && h < 22.6) desiredFunc = roll < 0.68 ? 'library' : 'plaza';
    else desiredFunc = roll < 0.45 ? 'plaza' : roll < 0.75 ? 'teaching' : 'library';

    // 武昌主校区相邻三学部（文理0、工学1、信息2）允许 14% 跨学部穿行（经八一路地下通道或自强大道），医学部偶有 5% 沿东湖南路赴工学部
    let targetDiv = dIdx;
    if (dIdx <= 2 && Math.random() < 0.14) {
      targetDiv = [0, 1, 2][Math.floor(Math.random() * 3)];
    } else if (dIdx === 3 && Math.random() < 0.05) {
      targetDiv = 1;
    }

    const candidates = this.divLandmarks[targetDiv];
    const curLm = this.targetLm[agentIdx];
    const matched = candidates.filter((idx) => LANDMARKS[idx].func === desiredFunc && idx !== curLm);
    const others = candidates.filter((idx) => idx !== curLm);
    const pool = matched.length ? matched : others.length ? others : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  addRipple(x, y, color = '#1D5B4F', maxR = 260, duration = 1900) {
    this.ripples.push({ x, y, color, maxR, createdAt: performance.now(), duration });
    if (this.ripples.length > 14) this.ripples.shift();
  }

  addCallout(agentIdx, text, stanceNorm, duration = 5600) {
    const leader = this.leaders[agentIdx];
    if (!leader || !text) return;
    this.callouts = this.callouts.filter((c) => c.agentIdx !== agentIdx);
    this.callouts.unshift({
      agentIdx,
      name: leader.name,
      faculty: leader.faculty,
      text: text.slice(0, 46),
      stanceNorm,
      expiresAt: performance.now() + duration,
    });
    if (this.callouts.length > 4) this.callouts.pop();
  }

  _pushPost(leader, text, tag = '五区热议', isIntervention = false) {
    if (!text) return;
    const stanceVal = Math.round(this.stance[leader.idx] * 100);
    const lm = LANDMARKS[this.targetLm[leader.idx]] || LANDMARKS[0];
    const divMeta = DIVISIONS[leader.divIdx];
    const heat = Math.round(leader.influence * 85 + Math.random() * 45 + (isIntervention ? 60 : 0));

    this.posts.unshift({
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      leaderIdx: leader.idx,
      name: leader.name,
      divisionId: divMeta.id,
      divisionName: divMeta.name,
      faculty: leader.faculty,
      role: leader.role,
      landmarkName: lm.short,
      modelName: this.llm.getModelName(leader.modelSlot),
      modelSlot: leader.modelSlot,
      stance: stanceVal,
      text,
      tag,
      heat,
      tick: this.tickCount,
      clock: this.getFormattedClock().split(' · ')[0],
      isIntervention,
    });
    if (this.posts.length > 70) this.posts.pop();
  }

  /**
   * 计算全校与五大学部的实时动力学指标（极化度 P、观点熵 H、再生数 Rt）
   */
  computeMacroMetrics(newlyInfected = 0) {
    const N = this.N || 1;
    let pro = 0;
    let neu = 0;
    let con = 0;
    let sum = 0;
    let seirS = 0;
    let seirE = 0;
    let seirI = 0;
    let seirR = 0;

    const bins = new Float32Array(10); // [-1..1] 10 等分直方图用于计算香农熵与 Esteban-Ray 极化度
    const divAgg = DIVISIONS.map((d) => ({
      id: d.id,
      code: d.code,
      name: d.name,
      sealColor: d.sealColor,
      count: 0,
      pro: 0,
      neu: 0,
      con: 0,
      sum: 0,
    }));

    for (let i = 0; i < N; i++) {
      const s = this.stance[i];
      sum += s;
      const b = Math.min(9, Math.max(0, Math.floor(((s + 1) / 2) * 10)));
      bins[b] += 1;

      const dSlot = divAgg[this.divIdx[i]];
      dSlot.count += 1;
      dSlot.sum += s;

      if (s >= 0.2) {
        pro++;
        dSlot.pro++;
      } else if (s <= -0.2) {
        con++;
        dSlot.con++;
      } else {
        neu++;
        dSlot.neu++;
      }

      const st = this.seir[i];
      if (st === 0) seirS++;
      else if (st === 1) seirE++;
      else if (st === 2) seirI++;
      else seirR++;
    }

    // 1. 香农观点熵 H = - sum p_k log2(p_k)
    let entropy = 0;
    for (let k = 0; k < 10; k++) {
      if (bins[k] > 0) {
        const p = bins[k] / N;
        entropy -= p * Math.log2(p);
      }
    }

    // 2. Esteban-Ray 群体极化指数 P = K * sum_i sum_j p_i^(1+alpha) * p_j * |y_i - y_j|
    let erSum = 0;
    const alpha = 1.3;
    for (let i = 0; i < 10; i++) {
      const pi = bins[i] / N;
      if (pi === 0) continue;
      const yi = -0.9 + i * 0.2;
      for (let j = 0; j < 10; j++) {
        const pj = bins[j] / N;
        if (pj === 0) continue;
        const yj = -0.9 + j * 0.2;
        erSum += Math.pow(pi, 1 + alpha) * pj * Math.abs(yi - yj);
      }
    }
    const polarization = Math.min(1, erSum * 2.45);

    // 3. 有效传播再生数 Rt
    const rawRt = seirI > 0 ? (newlyInfected * 2.6 + seirE * 0.55) / Math.max(4, seirI) : 0.18;
    const prevRt = this._lastRt ?? 1.4;
    const rt = this.hasInjected ? Math.max(0.08, Math.min(3.8, prevRt * 0.55 + rawRt * 0.45)) : 0;
    this._lastRt = rt;

    const divisionBreakdown = divAgg.map((d) => {
      const c = Math.max(1, d.count);
      return {
        id: d.id,
        code: d.code,
        name: d.name,
        sealColor: d.sealColor,
        count: d.count,
        proPct: Math.round((d.pro / c) * 100),
        neuPct: Math.round((d.neu / c) * 100),
        conPct: Math.round((d.con / c) * 100),
        avg: Math.round((d.sum / c) * 100),
      };
    });

    return {
      proPct: Math.round((pro / N) * 100),
      neuPct: Math.round((neu / N) * 100),
      conPct: Math.round((con / N) * 100),
      avgStance: Math.round((sum / N) * 100),
      polarization: polarization.toFixed(2),
      entropy: entropy.toFixed(2),
      rt: rt.toFixed(2),
      seirS,
      seirE,
      seirI,
      seirR,
      divisionBreakdown,
    };
  }

  _recordHistory(interventionLabel = null, newlyInfected = 0) {
    const m = this.computeMacroMetrics(newlyInfected);
    this.history.push({
      tick: this.tickCount,
      proPct: m.proPct,
      neuPct: m.neuPct,
      conPct: m.conPct,
      avgStance: m.avgStance,
      polarization: Number(m.polarization),
      rt: Number(m.rt),
      interventionLabel,
    });
    if (this.history.length > 48) this.history.shift();
  }

  /**
   * 投放议题并初始化全校 150~500 人的异质初始场与首批多模型发声
   */
  async injectEvent(eventText, scenario = null) {
    const clean = (eventText || '').trim();
    if (!clean) return;

    const keepPop = this.population;
    this.resetAll();
    this.population = keepPop;
    this.currentEvent = clean;
    this.currentScenario = scenario;
    this.hasInjected = true;
    this.tickCount = 1;
    this._lastRt = 1.85;

    // 五大学部中心同步荡开水墨涟漪
    for (const d of DIVISIONS) {
      this.addRipple(d.labelPos.x, d.labelPos.y + 40, d.sealColor, 240, 2100);
    }

    // 1. 初始化全体微观学生的分学部偏置立场与初始 SEIR 种子
    for (let i = 0; i < this.N; i++) {
      const divId = DIVISIONS[this.divIdx[i]].id;
      const bias = scenario?.divisionBias?.[divId] ?? 0;
      const noise = (Math.random() - 0.5) * 0.78;
      const s = Math.max(-0.92, Math.min(0.92, bias + noise));
      this.stance[i] = s;
      this.initStance[i] = s;
      this.arousal[i] = Math.min(0.95, 0.35 + Math.abs(s) * 0.45);

      if (i < this.leaderCount) {
        this.seir[i] = Math.abs(s) > 0.35 ? 2 : 1;
      } else {
        const r = Math.random();
        this.seir[i] = r < 0.16 ? 2 : r < 0.42 ? 1 : 0;
      }
    }

    // 2. 挑选五大学部最具代表性的 6 位领航代表并发调用多模型（兼顾响应速度与省流！）
    const seedLeaders = [0, 6, 9, 13, 15, 1]; // 苏念樱(文理)、陆燃(工学)、林知远(信息)、白杏林(医学)、陈墨白(网安)、沈清和(法学)
    for (const idx of seedLeaders) this.leaders[idx].thinking = true;
    this._emit();

    const batchSize = this.llm.isLiveMode() ? 3 : 6;
    for (let k = 0; k < seedLeaders.length; k += batchSize) {
      const batch = seedLeaders.slice(k, k + batchSize);
      await Promise.all(
        batch.map(async (idx) => {
          const leader = this.leaders[idx];
          const res = await this.llm.evaluateLeaderOpening(leader, this.stance[idx], clean, scenario);
          leader.thinking = false;
          this.stance[idx] = res.stanceNorm;
          this.initStance[idx] = res.stanceNorm;
          leader.thought = res.thought;
          leader.memory.unshift({
            tick: 1,
            text: `就新议题首发声（立场 ${Math.round(res.stanceNorm * 100)}）：${res.thought}`,
          });
          this._pushPost(leader, res.post, scenario ? scenario.tag : '五区热议');
          if (k === 0) this.addCallout(idx, res.post, res.stanceNorm, 6500);
        })
      );
      this._emit();
    }

    this._recordHistory('议题投放', Math.round(this.N * 0.18));
    this.running = true;
    this._emit();
  }

  /**
   * 推进一轮完整双层演化：
   * Step A: Tier-1 跨学部/同地标代表辩论（多模型驱动）
   * Step B: 全校 N 人空间网格哈希 + 线上无标度网络 HK 有限信任与 SEIR 耦合更新
   */
  async stepSimulation() {
    if (!this.hasInjected || this.busyStep) return;
    this.busyStep = true;
    this.tickCount += 1;
    this.campusMinutes += 22; // 每轮推进校园时间约 22 分钟，展现真实潮汐流动

    try {
      const latestIv = this.interventions[this.interventions.length - 1] || null;

      // Step A: 选出 1~2 对 Tier-1 领航代表交锋（含跨校区线上校园墙交锋！）
      const pairCount = this.llm.isLiveMode() ? 1 : 2;
      const order = [...this.leaders].sort(() => Math.random() - 0.5);
      const pairs = [];
      for (let p = 0; p < pairCount; p++) {
        let a = order[p * 2];
        let b = order[p * 2 + 1];
        if (b.influence > a.influence && Math.random() < 0.65) [a, b] = [b, a];
        pairs.push([a, b]);
      }

      await Promise.all(
        pairs.map(async ([sp, li]) => {
          sp.thinking = true;
          const channel = sp.divIdx === li.divIdx ? 'spatial' : 'online';
          const res = await this.llm.simulateLeaderDebate(
            sp,
            li,
            this.stance[sp.idx],
            this.stance[li.idx],
            this.currentEvent,
            this.currentScenario,
            latestIv,
            channel
          );
          sp.thinking = false;

          const prev = this.stance[li.idx];
          this.stance[li.idx] = Math.max(-0.98, Math.min(0.98, prev + res.deltaNorm));
          const actual = this.stance[li.idx] - prev;

          this.addCallout(sp.idx, res.speech, this.stance[sp.idx], 5600);
          if (Math.abs(actual) >= 0.04) {
            sp.reachCount += 1;
            this.activeArcs.push({
              fromIdx: sp.idx,
              toIdx: li.idx,
              channel,
              stanceNorm: this.stance[sp.idx],
              expiresAt: performance.now() + 4800,
            });
            if (this.activeArcs.length > 10) this.activeArcs.shift();

            const edge = this.leaderEdges.find((e) => e.from === sp.idx && e.to === li.idx);
            if (edge) {
              edge.weight += 1;
              edge.delta += actual;
            } else {
              this.leaderEdges.push({ from: sp.idx, to: li.idx, weight: 1, delta: actual, channel });
            }
          }

          sp.memory.unshift({
            tick: this.tickCount,
            text: `${channel === 'online' ? '经校园墙跨区' : '在校园当面'}与${li.name}交锋：「${res.speech.slice(0, 24)}」`,
          });
          li.memory.unshift({
            tick: this.tickCount,
            text: `回应${sp.name}后态度偏移 ${actual >= 0 ? '+' : ''}${Math.round(actual * 100)}：「${res.reply.slice(0, 24)}」`,
          });
          sp.memory = sp.memory.slice(0, 12);
          li.memory = li.memory.slice(0, 12);

          if (res.post) {
            this._pushPost(sp, res.post, channel === 'online' ? '跨学部争鸣' : DIVISIONS[sp.divIdx].name);
          }
        })
      );

      // Step B: O(N) 空间网格哈希构建 + 全员 HK 有限信任 & SEIR 状态机更新
      const newlyInfected = this._runVectorizedHkSeirPass(Boolean(latestIv));
      this._recordHistory(null, newlyInfected);
    } finally {
      this.busyStep = false;
      this._emit();
    }
  }

  _runVectorizedHkSeirPass(hasIntervention) {
    const N = this.N;
    const grid = new Map();

    for (let i = 0; i < N; i++) {
      const gx = Math.floor(this.px[i] / CELL_SIZE);
      const gy = Math.floor(this.py[i] / CELL_SIZE);
      const key = `${this.divIdx[i]}_${gx}_${gy}`;
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(i);
    }

    const nextStance = new Float32Array(this.stance);
    let newlyActivated = 0;

    for (let i = 0; i < N; i++) {
      const si = this.stance[i];
      const epsi = this.eps[i] * (1 + 0.35 * this.arousal[i]);
      let wSum = 0;
      let sWeighted = 0;
      let activeContacts = 0;
      let rationalContacts = 0;

      // 1) 线下空间共现邻域 (9 宫格检索，O(1) 均摊)
      const gx = Math.floor(this.px[i] / CELL_SIZE);
      const gy = Math.floor(this.py[i] / CELL_SIZE);
      const dStr = this.divIdx[i];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const bucket = grid.get(`${dStr}_${gx + dx}_${gy + dy}`);
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const j = bucket[b];
            if (j === i) continue;
            const distSq = (this.px[i] - this.px[j]) ** 2 + (this.py[i] - this.py[j]) ** 2;
            if (distSq > 68 * 68) continue;
            if (this.seir[j] === 2) activeContacts++;
            if (this.seir[j] === 3) rationalContacts++;

            const sj = this.stance[j];
            if (Math.abs(si - sj) <= epsi) {
              const w = this.influence[j] * 1.15;
              wSum += w;
              sWeighted += w * sj;
            }
          }
        }
      }

      // 2) 线上无标度跨区网络邻域（含关注的大V）
      const peers = this.onlinePeers[i];
      for (let p = 0; p < peers.length; p++) {
        const j = peers[p];
        if (this.seir[j] === 2) activeContacts++;
        if (this.seir[j] === 3) rationalContacts++;
        const sj = this.stance[j];
        // 高影响力领航代表享有扩大的信任窗口
        const bonus = j < this.leaderCount ? 0.22 : 0;
        if (Math.abs(si - sj) <= epsi + bonus) {
          const w = this.influence[j] * (j < this.leaderCount ? 1.65 : 0.75);
          wSum += w;
          sWeighted += w * sj;
        }
      }

      // HK 观点融合更新
      if (wSum > 0) {
        const alpha = (1 - this.stubborn[i]) * 0.34;
        nextStance[i] = Math.max(-0.98, Math.min(0.98, (1 - alpha) * si + alpha * (sWeighted / wSum)));
      }

      // 图书馆与凌波门场域自然平复情绪唤醒度
      const curFunc = LANDMARKS[this.targetLm[i]]?.func;
      if (curFunc === 'library' || curFunc === 'pier') {
        this.arousal[i] = Math.max(0.1, this.arousal[i] * 0.92);
      } else if (activeContacts >= 2) {
        this.arousal[i] = Math.min(0.95, this.arousal[i] + 0.05);
      }

      // SEIR 状态跃迁
      const curSeir = this.seir[i];
      if (curSeir === 0 && activeContacts > 0) {
        if (Math.random() < Math.min(0.65, activeContacts * 0.18)) {
          this.seir[i] = 1;
          newlyActivated++;
        }
      } else if (curSeir === 1) {
        if (hasIntervention && Math.random() < 0.38) {
          this.seir[i] = 3;
        } else if (Math.random() < 0.32 + this.arousal[i] * 0.25) {
          this.seir[i] = 2;
          newlyActivated++;
        }
      } else if (curSeir === 2) {
        const recoverProb = (hasIntervention ? 0.36 : 0.11) + rationalContacts * 0.06;
        if (Math.random() < recoverProb) {
          this.seir[i] = 3;
        }
      }
    }

    this.stance.set(nextStance);
    return newlyActivated;
  }

  /**
   * 投放治理微调 / 官方辟谣 / 定向激活学部 KOL
   */
  async applyIntervention(text, { mode = 'broadcast', divisionId = 'all', impactBoost = 0.42 } = {}) {
    const clean = (text || '').trim();
    if (!clean || !this.hasInjected) return;

    this.tickCount += 1;
    const modeLabel =
      mode === 'kol' ? '定向赋能五区代表' : divisionId === 'all' ? '全校五区联合通告' : `${DIVISIONS.find((d) => d.id === divisionId)?.name}定向通告`;
    this.interventions.push({ tick: this.tickCount, modeLabel, text: clean });

    for (const d of DIVISIONS) {
      if (divisionId === 'all' || d.id === divisionId) {
        this.addRipple(d.labelPos.x, d.labelPos.y + 40, '#B63B2E', 280, 2200);
      }
    }

    // 更新全体目标群体的立场与 SEIR 免疫核实态
    let newlyImmunized = 0;
    for (let i = 0; i < this.N; i++) {
      const agentDivId = DIVISIONS[this.divIdx[i]].id;
      if (divisionId !== 'all' && agentDivId !== divisionId) continue;
      if (mode === 'kol' && i >= this.leaderCount && Math.random() > 0.48) continue;

      const receptivity = (1.15 - this.stubborn[i] * 0.55) * (0.75 + Math.random() * 0.45);
      const shift = impactBoost * receptivity;
      this.stance[i] = Math.max(-0.98, Math.min(0.98, this.stance[i] + shift));
      this.arousal[i] = Math.max(0.12, this.arousal[i] * 0.72);
      if (Math.random() < 0.62) {
        this.seir[i] = 3;
        newlyImmunized++;
      }
    }

    // 触发 3 位代表性领航员发表互不重复的干预后反馈帖
    const activeLeaders = [0, 15, 3]; // 苏念樱、陈墨白、许星河
    const pool = this.currentScenario?.offlineLines?.afterIntervention || [];
    activeLeaders.forEach((lIdx, k) => {
      const leader = this.leaders[lIdx];
      leader.reachCount += 2;
      const line = pool.length
        ? pool[k % pool.length]
        : this.llm._pickOfflineLine(leader, this.stance[lIdx], this.currentEvent, this.currentScenario, true);
      leader.thought = `干预措施落地后，${DIVISIONS[leader.divIdx].name}群情明显转向理性收敛。`;
      leader.memory.unshift({
        tick: this.tickCount,
        text: `见证「${modeLabel}」生效，免疫核实新增 ${newlyImmunized} 人。`,
      });
      this._pushPost(leader, line, '干预回响', true);
      if (k < 2) this.addCallout(lIdx, line, this.stance[lIdx], 6400);
    });

    this._recordHistory(modeLabel, 1);
    this._emit();
  }

  async sendDirectChat(leaderIdx, userMsg) {
    const leader = this.leaders[leaderIdx];
    if (!leader || !userMsg.trim()) return null;

    if (!this.directChats[leaderIdx]) this.directChats[leaderIdx] = [];
    this.directChats[leaderIdx].push({ role: 'user', text: userMsg.trim() });
    leader.thinking = true;
    this._emit();

    const ctx = this.currentEvent || '武汉大学一校五区日常教学与校园治理';
    const res = await this.llm.chatDirectlyWithLeader(
      leader,
      this.stance[leaderIdx],
      userMsg.trim(),
      ctx,
      this.currentScenario
    );
    leader.thinking = false;

    const prev = this.stance[leaderIdx];
    this.stance[leaderIdx] = Math.max(-0.98, Math.min(0.98, prev + res.deltaNorm));
    const actualPts = Math.round((this.stance[leaderIdx] - prev) * 100);
    leader.thought = res.thought;
    leader.memory.unshift({
      tick: this.tickCount,
      text: `与调研员深谈后立场变化 ${actualPts >= 0 ? '+' : ''}${actualPts}：${res.thought}`,
    });
    this.addCallout(leaderIdx, res.reply, this.stance[leaderIdx], 6200);
    this.directChats[leaderIdx].push({ role: 'agent', text: res.reply, delta: actualPts });
    this._emit();
    return { actualPts };
  }

  /**
   * 60fps 连续帧更新：
   * - 驱动 150~500 名学生严格沿武汉大学真实路网折线靠右分道通行，绝不穿楼/翻山/越湖乱窜
   * - 驱动 4 辆武大“小白车”沿跨学部大环线巡航与站点微停
   */
  updateFrame(dtSec) {
    const mult = 0.72 + this.speed * 0.38;
    const now = performance.now();
    this.campusMinutes += dtSec * 1.2 * this.speed;

    // 1. 更新 4 辆武大小白车
    this._updateBuses(dtSec, mult);

    // 2. 沿路网折线逐路点推进全体师生
    for (let i = 0; i < this.N; i++) {
      const route = this.routes[i];
      if (route) {
        let budget = this.speedArr[i] * mult * dtSec;
        while (budget > 0.01 && this.routes[i]) {
          const stepIdx = this.routeStep[i];
          const wp = route[stepIdx];
          const dx = wp.x - this.px[i];
          const dy = wp.y - this.py[i];
          const dist = Math.hypot(dx, dy);

          if (dist > budget) {
            this.px[i] += (dx / dist) * budget;
            this.py[i] += (dy / dist) * budget;
            this.heading[i] = Math.atan2(dy, dx);
            this.inTunnel[i] = wp.tunnel ? 1 : 0;
            budget = 0;
          } else {
            this.px[i] = wp.x;
            this.py[i] = wp.y;
            budget -= dist;
            if (stepIdx + 1 < route.length) {
              this.routeStep[i] = stepIdx + 1;
              const nextWp = route[stepIdx + 1];
              this.tx[i] = nextWp.x;
              this.ty[i] = nextWp.y;
              this.inTunnel[i] = nextWp.tunnel ? 1 : 0;
            } else {
              // 抵达目标建筑前庭，切换为驻留状态
              this.routes[i] = null;
              this.routeStep[i] = 0;
              this.curNode[i] = this.targetNode[i];
              this.inTunnel[i] = 0;
              this.dwell[i] = 1.6 + Math.random() * 4.2;
            }
          }
        }
      } else {
        this.dwell[i] -= dtSec * mult;
        if (this.dwell[i] <= 0) {
          const nextLmIdx = this._pickNextLandmark(i);
          if (!this._planRoute(i, nextLmIdx)) {
            // 兜底：若目标地标与当前节点不同连通分量，仅在同学部内重选
            const sameDivLms = this.divLandmarks[this.divIdx[i]];
            const fallback = sameDivLms[Math.floor(Math.random() * sameDivLms.length)];
            if (!this._planRoute(i, fallback)) {
              this.dwell[i] = 2.5;
            }
          }
        }
      }
    }

    this.ripples = this.ripples.filter((r) => now - r.createdAt <= r.duration);
    this.activeArcs = this.activeArcs.filter((a) => now < a.expiresAt);
    this.callouts = this.callouts.filter((c) => now < c.expiresAt);

    if (this.running && this.hasInjected && !this.busyStep) {
      this._stepAccum += dtSec;
      const interval = this.llm.isLiveMode() ? 5.2 / this.speed : 3.4 / this.speed;
      if (this._stepAccum >= interval) {
        this._stepAccum = 0;
        this.stepSimulation();
      }
    }
  }

  buildReportSnapshot() {
    const metrics = this.computeMacroMetrics(0);
    const topLeaders = [...this.leaders]
      .sort((a, b) => b.reachCount + b.influence * 3 - (a.reachCount + a.influence * 3))
      .slice(0, 5)
      .map((l) => ({
        name: l.name,
        divisionName: DIVISIONS[l.divIdx].name,
        faculty: l.faculty,
        model: this.llm.getModelName(l.modelSlot),
        stance: Math.round(this.stance[l.idx] * 100),
        reach: l.reachCount * Math.round(this.N / 18) + Math.round(l.influence * 25),
      }));

    const modelBreakdown = Object.entries(this.llm.stats.slots).map(([slotId, st]) => ({
      slotLabel: {
        rational: '甲 · 实证核查槽',
        social: '乙 · 公共传播槽',
        emotional: '丙 · 群体共鸣槽',
        analyst: '丁 · 博弈综述槽',
      }[slotId],
      modelName: this.llm.getModelName(slotId),
      calls: st.calls,
      totalTokens: st.totalTokens,
      avgLatencyMs: st.calls > 0 ? Math.round(st.totalLatencyMs / st.calls) : 0,
      persuasions: st.persuasions,
    }));

    return {
      scenarioTitle: this.currentScenario?.title || '自定义校园治理与舆情实验',
      isRumor: Boolean(this.currentScenario?.isRumorScenario),
      eventText: this.currentEvent,
      population: this.N,
      ticks: this.tickCount,
      campusClock: this.getFormattedClock(),
      metrics,
      divisionBreakdown: metrics.divisionBreakdown,
      interventions: this.interventions,
      topLeaders,
      modelBreakdown,
    };
  }
}
