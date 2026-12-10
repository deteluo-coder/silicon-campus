/**
 * 武汉大学真实路网拓扑与寻路模块 (roadNetwork.js)
 * 依据 campus-road-pathfinding 技能：
 * - 四级道路体系：urban_arterial / campus_avenue / scenic_walk / skybridge（另含 tunnel 地下通道）
 * - 启动时对全部路口执行一次 Dijkstra，得到 nextHop[u][v] 下一跳矩阵，运行期 O(1) 查表寻路
 * - 每座地标绑定真实大门接入节点 entryNode，学生必须沿路网折线通行，禁止穿越山体/湖面/建筑
 * - 小白车（校巴）环线
 */

import { ENCLAVE_BOX, LANDMARKS, lonLatToWorld } from './whuMapData.js';

// ---------- 1. 路口节点（WGS84 / 网安基地分幅相对坐标） ----------
const RAW_NODES = {
  med_gate: { lon: 114.3495, lat: 30.5502, div: 'yixue', name: '医学部南门' },
  med_cross: { lon: 114.3494, lat: 30.5518, div: 'yixue', name: '杏园中心路口' },
  med_north: { lon: 114.3486, lat: 30.5532, div: 'yixue', name: '杏园公寓路口' },

  chagang_gate: { lon: 114.3548, lat: 30.5442, div: 'gongxue', name: '茶港门' },
  dh_west: { lon: 114.3542, lat: 30.5488, div: 'gongxue', name: '东湖南路西段' },
  gx_west: { lon: 114.3578, lat: 30.5445, div: 'gongxue', name: '水院路口' },
  gx_center: { lon: 114.3604, lat: 30.5446, div: 'gongxue', name: '工学部明珠园路口' },
  gx_north: { lon: 114.3605, lat: 30.5466, div: 'gongxue', name: '东湖南路工部北门' },
  gx_east: { lon: 114.3626, lat: 30.5447, div: 'gongxue', name: '工部食堂路口' },

  hubin_road: { lon: 114.3640, lat: 30.5466, div: 'wenli', name: '湖滨路口' },
  lingbo_node: { lon: 114.3655, lat: 30.5493, div: 'wenli', name: '凌波门东湖南路' },
  dh_east: { lon: 114.3692, lat: 30.5435, div: 'wenli', name: '东湖南路风光村段' },

  west_gate: { lon: 114.3545, lat: 30.5382, div: 'wenli', name: '八一路西门' },
  guiyuan_rd: { lon: 114.3560, lat: 30.5382, div: 'wenli', name: '桂园十字路口' },
  wanlin_rd: { lon: 114.3568, lat: 30.5404, div: 'wenli', name: '万林中心湖路口' },
  newlib_rd: { lon: 114.3586, lat: 30.5410, div: 'wenli', name: '新总图前广场' },
  ziqiang_n: { lon: 114.3590, lat: 30.5425, div: 'wenli', name: '自强大道北段' },
  jiao5_cross: { lon: 114.3591, lat: 30.5393, div: 'wenli', name: '教五十字枢纽' },
  kunpeng_node: { lon: 114.3607, lat: 30.5390, div: 'wenli', name: '鲲鹏广场枢纽' },
  sakura_w: { lon: 114.3613, lat: 30.5394, div: 'wenli', name: '樱花大道西口' },
  sakura_mid: { lon: 114.3622, lat: 30.5395, div: 'wenli', name: '老斋舍百步梯口' },
  sakura_top: { lon: 114.3626, lat: 30.5403, div: 'wenli', name: '樱顶老图平台' },
  sakura_e: { lon: 114.3637, lat: 30.5394, div: 'wenli', name: '樱花大道东口' },
  field912_n: { lon: 114.3607, lat: 30.5377, div: 'wenli', name: '九一二操场东侧' },
  admin_front: { lon: 114.3607, lat: 30.5353, div: 'wenli', name: '行政楼前广场' },
  meiyuan_node: { lon: 114.3652, lat: 30.5390, div: 'wenli', name: '梅园小操场路口' },
  juewangpo: { lon: 114.3672, lat: 30.5378, div: 'wenli', name: '绝望坡中段' },
  fengyuan_node: { lon: 114.3688, lat: 30.5360, div: 'wenli', name: '枫园路口' },
  fengyuan_n: { lon: 114.3668, lat: 30.5420, div: 'wenli', name: '人文社科东路' },

  bayi_west: { lon: 114.3540, lat: 30.5341, div: 'wenli', name: '八一路西口' },
  hongyi_gate: { lon: 114.3600, lat: 30.5342, div: 'wenli', name: '弘毅门（主牌坊）' },
  bayi_tunnel: { lon: 114.3601, lat: 30.5335, div: 'xinxi', name: '八一路地下通道' },
  bayi_east: { lon: 114.3694, lat: 30.5336, div: 'wenli', name: '八一路东口' },

  luojia_gate: { lon: 114.3602, lat: 30.5324, div: 'xinxi', name: '信息学部珞珈门' },
  xx_north_cross: { lon: 114.3602, lat: 30.5310, div: 'xinxi', name: '信部主轴北口' },
  liesmars_node: { lon: 114.3584, lat: 30.5306, div: 'xinxi', name: '测绘国重路口' },
  infolib_node: { lon: 114.3624, lat: 30.5306, div: 'xinxi', name: '信图前广场' },
  starlake_node: { lon: 114.3603, lat: 30.5294, div: 'xinxi', name: '星湖环路北' },
  guoruan_node: { lon: 114.3626, lat: 30.5282, div: 'xinxi', name: '国软与信部食堂口' },
  luoyu_gate: { lon: 114.3603, lat: 30.5264, div: 'xinxi', name: '珞瑜二门（南门）' },
  luoyu_w: { lon: 114.3540, lat: 30.5262, div: 'xinxi', name: '珞喻路·广八路口' },
  luoyu_e: { lon: 114.3672, lat: 30.5258, div: 'xinxi', name: '珞喻路东段' },

  cb_north: { enclaveRel: [0.5, 0.33], div: 'cyber_base', name: '新珈楼连廊北站' },
  cb_hub: { enclaveRel: [0.5, 0.58], div: 'cyber_base', name: '竹简馆中轴枢纽' },
  cb_west: { enclaveRel: [0.36, 0.72], div: 'cyber_base', name: '时尚圆堡连廊西站' },
  cb_east: { enclaveRel: [0.64, 0.72], div: 'cyber_base', name: '网安食堂连廊东站' },
  cb_gate: { enclaveRel: [0.5, 0.9], div: 'cyber_base', name: '基地南大门' },
};

// ---------- 2. 路段（端点 + 道路等级） ----------
const RAW_EDGES = [
  ['med_gate', 'med_cross', 'campus_avenue'],
  ['med_cross', 'med_north', 'campus_avenue'],
  ['med_gate', 'dh_west', 'urban_arterial'],
  ['dh_west', 'gx_north', 'urban_arterial'],
  ['gx_north', 'hubin_road', 'urban_arterial'],
  ['hubin_road', 'lingbo_node', 'urban_arterial'],
  ['lingbo_node', 'dh_east', 'urban_arterial'],
  ['dh_east', 'fengyuan_node', 'urban_arterial'],
  ['fengyuan_node', 'bayi_east', 'urban_arterial'],

  ['bayi_west', 'hongyi_gate', 'urban_arterial'],
  ['hongyi_gate', 'bayi_east', 'urban_arterial'],
  ['hongyi_gate', 'bayi_tunnel', 'tunnel'],
  ['bayi_tunnel', 'luojia_gate', 'tunnel'],
  ['bayi_west', 'luoyu_w', 'urban_arterial'],
  ['luoyu_w', 'luoyu_gate', 'urban_arterial'],
  ['luoyu_gate', 'luoyu_e', 'urban_arterial'],

  ['chagang_gate', 'gx_west', 'campus_avenue'],
  ['chagang_gate', 'ziqiang_n', 'campus_avenue'],
  ['gx_west', 'gx_center', 'campus_avenue'],
  ['gx_center', 'gx_north', 'campus_avenue'],
  ['gx_center', 'gx_east', 'campus_avenue'],
  ['gx_east', 'hubin_road', 'campus_avenue'],
  ['gx_center', 'ziqiang_n', 'campus_avenue'],

  ['west_gate', 'guiyuan_rd', 'campus_avenue'],
  ['west_gate', 'bayi_west', 'campus_avenue'],
  ['guiyuan_rd', 'jiao5_cross', 'campus_avenue'],
  ['guiyuan_rd', 'wanlin_rd', 'campus_avenue'],
  ['wanlin_rd', 'newlib_rd', 'campus_avenue'],
  ['newlib_rd', 'ziqiang_n', 'campus_avenue'],
  ['newlib_rd', 'jiao5_cross', 'campus_avenue'],
  ['jiao5_cross', 'kunpeng_node', 'campus_avenue'],
  ['kunpeng_node', 'field912_n', 'campus_avenue'],
  ['field912_n', 'admin_front', 'campus_avenue'],
  ['admin_front', 'hongyi_gate', 'campus_avenue'],

  ['kunpeng_node', 'sakura_w', 'scenic_walk'],
  ['sakura_w', 'sakura_mid', 'scenic_walk'],
  ['sakura_mid', 'sakura_top', 'scenic_walk'],
  ['sakura_mid', 'sakura_e', 'scenic_walk'],
  ['sakura_e', 'meiyuan_node', 'campus_avenue'],
  ['meiyuan_node', 'juewangpo', 'scenic_walk'],
  ['juewangpo', 'fengyuan_node', 'scenic_walk'],
  ['meiyuan_node', 'fengyuan_n', 'campus_avenue'],
  ['fengyuan_n', 'hubin_road', 'campus_avenue'],
  ['fengyuan_n', 'dh_east', 'campus_avenue'],

  ['luojia_gate', 'xx_north_cross', 'campus_avenue'],
  ['xx_north_cross', 'liesmars_node', 'campus_avenue'],
  ['xx_north_cross', 'infolib_node', 'campus_avenue'],
  ['xx_north_cross', 'starlake_node', 'campus_avenue'],
  ['liesmars_node', 'starlake_node', 'scenic_walk'],
  ['infolib_node', 'guoruan_node', 'campus_avenue'],
  ['starlake_node', 'guoruan_node', 'scenic_walk'],
  ['starlake_node', 'luoyu_gate', 'campus_avenue'],

  ['cb_north', 'cb_hub', 'skybridge'],
  ['cb_hub', 'cb_west', 'skybridge'],
  ['cb_hub', 'cb_east', 'skybridge'],
  ['cb_west', 'cb_gate', 'campus_avenue'],
  ['cb_east', 'cb_gate', 'campus_avenue'],
];

// ---------- 3. 道路题名（用于沿线标注） ----------
export const NAMED_ROADS = [
  { name: '八一路', seq: ['bayi_west', 'hongyi_gate', 'bayi_east'] },
  { name: '东湖南路', seq: ['med_gate', 'dh_west', 'gx_north', 'hubin_road', 'lingbo_node', 'dh_east', 'fengyuan_node', 'bayi_east'] },
  { name: '珞喻路', seq: ['luoyu_w', 'luoyu_gate', 'luoyu_e'] },
  { name: '广八路', seq: ['bayi_west', 'luoyu_w'] },
  { name: '樱花大道', seq: ['kunpeng_node', 'sakura_w', 'sakura_mid', 'sakura_e'] },
  { name: '百步梯', seq: ['sakura_mid', 'sakura_top'] },
  { name: '自强大道', seq: ['chagang_gate', 'ziqiang_n', 'newlib_rd', 'jiao5_cross'] },
  { name: '学府路', seq: ['west_gate', 'guiyuan_rd', 'jiao5_cross', 'kunpeng_node'] },
  { name: '文体路', seq: ['kunpeng_node', 'field912_n', 'admin_front', 'hongyi_gate'] },
  { name: '绝望坡', seq: ['meiyuan_node', 'juewangpo', 'fengyuan_node'] },
  { name: '环山路', seq: ['meiyuan_node', 'fengyuan_n', 'hubin_road'] },
  { name: '星湖大道', seq: ['luojia_gate', 'xx_north_cross', 'starlake_node', 'luoyu_gate'] },
  { name: '杏园路', seq: ['med_gate', 'med_cross', 'med_north'] },
  { name: '工部中心路', seq: ['gx_west', 'gx_center', 'gx_east'] },
  { name: '晴雨连廊', seq: ['cb_north', 'cb_hub', 'cb_west'] },
];

// ---------- 4. 地标 → 大门接入节点 ----------
export const LANDMARK_ENTRY = {
  old_lib: 'sakura_top',
  old_dorm: 'sakura_mid',
  kunpeng: 'kunpeng_node',
  field_912: 'field912_n',
  admin_bldg: 'admin_front',
  new_lib: 'newlib_rd',
  wanlin: 'wanlin_rd',
  jiao5: 'jiao5_cross',
  guiyuan: 'guiyuan_rd',
  meiyuan: 'meiyuan_node',
  fengyuan: 'fengyuan_node',
  hubin: 'hubin_road',
  lingbo_gate: 'lingbo_node',
  gx_jiao1: 'gx_center',
  hydro_lab: 'gx_west',
  bahe_gym: 'gx_north',
  gx_canteen: 'gx_east',
  luojia_gate: 'luojia_gate',
  info_lib: 'infolib_node',
  star_lake: 'starlake_node',
  liesmars: 'liesmars_node',
  guoruan_dorm: 'guoruan_node',
  med_main: 'med_cross',
  med_lib: 'med_cross',
  xingyuan: 'med_north',
  xinjia_bldg: 'cb_north',
  cyber_lib: 'cb_hub',
  tulou_dorm: 'cb_west',
  cyber_canteen: 'cb_east',
};

// 小白车环线（往返闭环）
const SHUTTLE_LOOP = [
  'guoruan_node', 'infolib_node', 'xx_north_cross', 'luojia_gate', 'bayi_tunnel',
  'hongyi_gate', 'admin_front', 'field912_n', 'kunpeng_node', 'jiao5_cross', 'guiyuan_rd',
  'wanlin_rd', 'newlib_rd', 'ziqiang_n', 'gx_center', 'gx_east', 'hubin_road',
  'fengyuan_n', 'meiyuan_node', 'sakura_e', 'sakura_mid', 'sakura_w', 'kunpeng_node', 'field912_n', 'admin_front',
  'hongyi_gate', 'bayi_tunnel', 'luojia_gate', 'xx_north_cross', 'infolib_node',
];
export const SHUTTLE_STOPS = new Set(['guoruan_node', 'luojia_gate', 'jiao5_cross', 'guiyuan_rd', 'gx_center', 'hubin_road', 'meiyuan_node', 'kunpeng_node']);

// ---------- 5. 校区界址（用于城市街区肌理挖空与校园底色） ----------
const CAMPUS_BOUNDS_LL = {
  main: [
    [114.3536, 30.5345], [114.3600, 30.5346], [114.3698, 30.5340], [114.3712, 30.5358], [114.3703, 30.5388],
    [114.3706, 30.5414], [114.3704, 30.5440], [114.3690, 30.5464], [114.3672, 30.5494], [114.3658, 30.5503],
    [114.3648, 30.5486], [114.3638, 30.5472], [114.3606, 30.5470], [114.3576, 30.5480], [114.3546, 30.5492],
    [114.3530, 30.5470], [114.3532, 30.5420], [114.3536, 30.5380],
  ],
  xinxi: [
    [114.3546, 30.5331], [114.3668, 30.5329], [114.3668, 30.5266], [114.3546, 30.5268],
  ],
  yixue: [
    [114.3462, 30.5500], [114.3520, 30.5497], [114.3528, 30.5520], [114.3508, 30.5544], [114.3470, 30.5550], [114.3458, 30.5530],
  ],
};
// 工学部 / 文理学部分界（虚线界址）
const DIV_BORDER_LL = [[114.3532, 30.5432], [114.3596, 30.5432], [114.3618, 30.5438], [114.3634, 30.5458], [114.3640, 30.5472]];

// 东湖郭郑湖 + 水果湖岸线（真实沿东湖南路北侧）
const EAST_LAKE_LL = [
  [114.3440, 30.5595], [114.3725, 30.5595], [114.3725, 30.5352], [114.3714, 30.5356], [114.3708, 30.5384],
  [114.3711, 30.5412], [114.3709, 30.5442], [114.3694, 30.5470], [114.3676, 30.5500], [114.3660, 30.5509],
  [114.3651, 30.5498], [114.3642, 30.5478], [114.3606, 30.5476], [114.3576, 30.5486], [114.3548, 30.5498],
  [114.3528, 30.5514], [114.3518, 30.5538], [114.3502, 30.5552], [114.3478, 30.5558], [114.3456, 30.5563], [114.3440, 30.5562],
];

const toW = ([lon, lat]) => lonLatToWorld(lon, lat);
export const CAMPUS_BOUNDS = Object.fromEntries(Object.entries(CAMPUS_BOUNDS_LL).map(([k, v]) => [k, v.map(toW)]));
export const DIV_BORDER = DIV_BORDER_LL.map(toW);
export const EAST_LAKE_POLY = EAST_LAKE_LL.map(toW);

// ---------- 6. 构图：节点世界坐标 + 邻接表 ----------
export const NODE_IDS = Object.keys(RAW_NODES);
const ID2IDX = Object.fromEntries(NODE_IDS.map((id, i) => [id, i]));

export const NODES = NODE_IDS.map((id) => {
  const n = RAW_NODES[id];
  let p;
  if (n.enclaveRel) {
    p = { x: ENCLAVE_BOX.x + n.enclaveRel[0] * ENCLAVE_BOX.w, y: ENCLAVE_BOX.y + n.enclaveRel[1] * ENCLAVE_BOX.h };
  } else {
    p = lonLatToWorld(n.lon, n.lat);
  }
  return { id, name: n.name, div: n.div, x: p.x, y: p.y };
});

export const EDGES = RAW_EDGES.map(([a, b, grade]) => {
  const ia = ID2IDX[a];
  const ib = ID2IDX[b];
  const len = Math.hypot(NODES[ia].x - NODES[ib].x, NODES[ia].y - NODES[ib].y);
  return { a: ia, b: ib, grade, len };
});

const V = NODES.length;
const EDGE_LOOKUP = new Map();
for (const e of EDGES) {
  EDGE_LOOKUP.set(`${e.a}-${e.b}`, e);
  EDGE_LOOKUP.set(`${e.b}-${e.a}`, e);
}
/** 查询两相邻节点间的路段 */
export function edgeBetween(u, v) {
  return EDGE_LOOKUP.get(`${u}-${v}`);
}
const adj = Array.from({ length: V }, () => []);
for (const e of EDGES) {
  // 地下通道 / 景观石阶略增通行代价，避免学生无谓绕行
  const cost = e.len * (e.grade === 'scenic_walk' ? 1.08 : e.grade === 'tunnel' ? 1.15 : 1);
  adj[e.a].push({ to: e.b, cost });
  adj[e.b].push({ to: e.a, cost });
}

// ---------- 7. 全源 Dijkstra → nextHop[u*V + v] ----------
export const NEXT_HOP = new Int16Array(V * V).fill(-1);
(function precompute() {
  for (let src = 0; src < V; src++) {
    const dist = new Float64Array(V).fill(Infinity);
    const first = new Int16Array(V).fill(-1);
    const done = new Uint8Array(V);
    dist[src] = 0;
    for (let iter = 0; iter < V; iter++) {
      let u = -1;
      let best = Infinity;
      for (let k = 0; k < V; k++) {
        if (!done[k] && dist[k] < best) {
          best = dist[k];
          u = k;
        }
      }
      if (u < 0) break;
      done[u] = 1;
      for (const { to, cost } of adj[u]) {
        const nd = dist[u] + cost;
        if (nd < dist[to]) {
          dist[to] = nd;
          first[to] = u === src ? to : first[u];
        }
      }
    }
    for (let v = 0; v < V; v++) NEXT_HOP[src * V + v] = v === src ? src : first[v];
  }
})();

/** 返回从节点 u 到节点 v 的完整节点序列（含两端）；不连通返回 null */
export function nodePath(u, v) {
  if (u === v) return [u];
  const path = [u];
  let cur = u;
  for (let guard = 0; guard < V + 2; guard++) {
    const nx = NEXT_HOP[cur * V + v];
    if (nx < 0) return null;
    path.push(nx);
    if (nx === v) return path;
    cur = nx;
  }
  return null;
}

// 地标索引 → 接入节点索引
export const LM_ENTRY_IDX = LANDMARKS.map((lm) => {
  const id = LANDMARK_ENTRY[lm.id];
  if (id && ID2IDX[id] !== undefined) return ID2IDX[id];
  // 兜底：同学部最近节点
  let best = 0;
  let bd = Infinity;
  NODES.forEach((n, i) => {
    if (n.div !== lm.division) return;
    const d = Math.hypot(n.x - lm.x, n.y - lm.y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
});

// 小白车环线折线（世界坐标）+ 站点里程
export const SHUTTLE_PATH = (() => {
  const pts = SHUTTLE_LOOP.map((id) => NODES[ID2IDX[id]]);
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const stops = [];
  SHUTTLE_LOOP.forEach((id, i) => {
    if (SHUTTLE_STOPS.has(id)) stops.push(cum[i]);
  });
  return { pts, cum, total: cum[cum.length - 1], stops, ids: SHUTTLE_LOOP };
})();

export function nodeIndex(id) {
  return ID2IDX[id];
}

/** 点到线段距离（世界坐标） */
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const L2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / L2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** 点是否在多边形内（射线法） */
export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// 道路等级截面（世界单位宽度）
export const ROAD_GRADES = {
  urban_arterial: { width: 20, label: '城市主干道' },
  campus_avenue: { width: 10, label: '校园林荫大道' },
  scenic_walk: { width: 6.5, label: '景观步道 / 石阶' },
  skybridge: { width: 9, label: '晴雨空中连廊' },
  tunnel: { width: 7, label: '过街地下通道' },
};
