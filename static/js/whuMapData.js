/**
 * 武汉大学“一校五区”权威空间舆图数据集 (whuMapData.js)
 * 依据 whu-campus-cartography 技能校准：
 * - 主图坐标系：WGS84 经度 114.3440°E ~ 114.3725°E，纬度 30.5255°N ~ 30.5595°N
 *   映射至世界画布 [0..2200] x [0..1760]（正北朝上）
 * - 远端分幅飞地：国家网络安全学院（东西湖临空港基地，距本部约 35km），支持全览画中画（Inset）与独立放大分块视图
 */

export const WORLD_W = 2200;
export const WORLD_H = 1760;

export const GEO_BOUNDS = {
  lonMin: 114.3440,
  lonMax: 114.3725,
  latMin: 30.5255,
  latMax: 30.5595,
};

/**
 * WGS84 经纬度 -> 主舆图世界坐标 (wx, wy)
 */
export function lonLatToWorld(lon, lat) {
  const x = ((lon - GEO_BOUNDS.lonMin) / (GEO_BOUNDS.lonMax - GEO_BOUNDS.lonMin)) * WORLD_W;
  const y = ((GEO_BOUNDS.latMax - lat) / (GEO_BOUNDS.latMax - GEO_BOUNDS.latMin)) * WORLD_H;
  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * 主舆图世界坐标 -> 格式化度分秒经纬度刻度（供图框标尺实时显示）
 */
export function worldToLonLat(wx, wy) {
  const lon = GEO_BOUNDS.lonMin + (wx / WORLD_W) * (GEO_BOUNDS.lonMax - GEO_BOUNDS.lonMin);
  const lat = GEO_BOUNDS.latMax - (wy / WORLD_H) * (GEO_BOUNDS.latMax - GEO_BOUNDS.latMin);
  return { lon, lat };
}

export function formatDMS(deg, isLat) {
  const d = Math.floor(Math.abs(deg));
  const minFloat = (Math.abs(deg) - d) * 60;
  const m = Math.floor(minFloat);
  const s = Math.round((minFloat - m) * 60);
  const suffix = isLat ? 'N' : 'E';
  return `${d}°${String(m).padStart(2, '0')}′${String(s).padStart(2, '0')}″${suffix}`;
}

// 东西湖国家网络安全基地在全校总览模式下的“分幅插图框”世界坐标区域
export const ENCLAVE_BOX = {
  x: 190,
  y: 1060,
  w: 520,
  h: 530,
  title: '国家网安学院 · 东西湖基地',
  subtitle: '距武昌珞珈本部约 35 km · 分幅舆图',
};

// 四路大模型认知槽位
export const MODEL_SLOTS = {
  rational: {
    id: 'rational',
    code: '甲',
    label: '实证核查槽',
    defaultModel: 'DeepSeek-R1',
    color: '#396A7D',
  },
  social: {
    id: 'social',
    code: '乙',
    label: '公共传播槽',
    defaultModel: 'Qwen2.5-72B-Instruct',
    color: '#1D5B4F',
  },
  emotional: {
    id: 'emotional',
    code: '丙',
    label: '群体共鸣槽',
    defaultModel: 'GLM-4-Plus',
    color: '#B63B2E',
  },
  analyst: {
    id: 'analyst',
    code: '丁',
    label: '博弈综述槽',
    defaultModel: 'DeepSeek-V3',
    color: '#9A6B28',
  },
};

// 五大学部/校区元数据与视口聚焦相机预设
export const DIVISIONS = [
  {
    id: 'wenli',
    code: '壹',
    name: '文理学部',
    fullName: '文理学部（珞珈山本部）',
    weight: 0.36,
    sealColor: '#1D5B4F',
    camera: { x: 1320, y: 1045, zoom: 1.48 },
    labelPos: lonLatToWorld(114.3618, 30.5415),
    desc: '狮子山与珞珈山环抱，老图、老斋舍、九一二操场、万林与总图新馆坐落于此',
  },
  {
    id: 'gongxue',
    code: '贰',
    name: '工学部',
    fullName: '工学部（东湖南路临湖区）',
    weight: 0.19,
    sealColor: '#396A7D',
    camera: { x: 1265, y: 780, zoom: 1.72 },
    labelPos: lonLatToWorld(114.3602, 30.5462),
    desc: '北依东湖郭郑湖水岸，水利水电、电气土木实验群与拔河楼体育馆林立',
  },
  {
    id: 'xinxi',
    code: '叁',
    name: '信息学部',
    fullName: '信息学部（八一路南 · 星湖区）',
    weight: 0.22,
    sealColor: '#2B5B73',
    camera: { x: 1275, y: 1510, zoom: 1.65 },
    labelPos: lonLatToWorld(114.3605, 30.5313),
    desc: '隔八一路与文理学部相通，汇集测绘遥感国重、计算机、信图与星湖',
  },
  {
    id: 'yixue',
    code: '肆',
    name: '医学部',
    fullName: '医学部（东湖西岸 · 杏园区）',
    weight: 0.11,
    sealColor: '#7A5438',
    camera: { x: 440, y: 390, zoom: 1.68 },
    labelPos: lonLatToWorld(114.3496, 30.5536),
    desc: '位于西北侧东湖西岸杏园片区，白宫主楼、医学图书馆与杏园公寓独立幽静',
  },
  {
    id: 'cyber_base',
    code: '伍',
    name: '网安基地',
    fullName: '国家网络安全学院（东西湖基地）',
    weight: 0.12,
    sealColor: '#B63B2E',
    isEnclave: true,
    camera: { x: ENCLAVE_BOX.x + ENCLAVE_BOX.w * 0.5, y: ENCLAVE_BOX.y + ENCLAVE_BOX.h * 0.48, zoom: 1.24 },
    labelPos: { x: ENCLAVE_BOX.x + 260, y: ENCLAVE_BOX.y + 62 },
    desc: '临空港国家网安基地：竹简共享图书馆居中轴，北新珈楼靶场、南时尚圆堡宿舍',
  },
];

// 29 座真实地标节点（含功能分类：dorm | teaching | library | canteen | plaza | heritage | pier）
const RAW_LANDMARKS = [
  // ---- 文理学部 (13) ----
  { id: 'old_lib', division: 'wenli', name: '老图书馆（樱顶）', short: '樱顶老图', lon: 114.36265, lat: 30.54092, func: 'library', footprint: 'octagon', w: 54, h: 54 },
  { id: 'old_dorm', division: 'wenli', name: '老斋舍 · 樱花大道', short: '老斋舍', lon: 114.36220, lat: 30.53995, func: 'dorm', footprint: 'arcade_long', w: 88, h: 28 },
  { id: 'kunpeng', division: 'wenli', name: '鲲鹏广场', short: '鲲鹏广场', lon: 114.36070, lat: 30.53900, func: 'plaza', footprint: 'plaza_circle', w: 46, h: 46 },
  { id: 'field_912', division: 'wenli', name: '九一二操场', short: '九一二操场', lon: 114.36001, lat: 30.53699, func: 'plaza', footprint: 'stadium', w: 82, h: 52 },
  { id: 'admin_bldg', division: 'wenli', name: '行政楼（坐南朝北）', short: '行政楼', lon: 114.35993, lat: 30.53589, func: 'heritage', footprint: 'palace_u', w: 70, h: 34 },
  { id: 'new_lib', division: 'wenli', name: '总图书馆（新馆）', short: '总图书馆', lon: 114.35799, lat: 30.54173, func: 'library', footprint: 'courtyard', w: 68, h: 54 },
  { id: 'wanlin', division: 'wenli', name: '万林艺术博物馆', short: '万林博物馆', lon: 114.35631, lat: 30.54105, func: 'heritage', footprint: 'wanlin_poly', w: 52, h: 38 },
  { id: 'jiao5', division: 'wenli', name: '第五教学楼（教五）', short: '教五楼', lon: 114.35955, lat: 30.53844, func: 'teaching', footprint: 'wing_l', w: 58, h: 40 },
  { id: 'guiyuan', division: 'wenli', name: '桂园宿舍与桂园餐厅', short: '桂园片区', lon: 114.35566, lat: 30.53728, func: 'canteen', footprint: 'dorm_blocks', w: 72, h: 48 },
  { id: 'meiyuan', division: 'wenli', name: '梅园小操场与餐厅', short: '梅园片区', lon: 114.36486, lat: 30.53825, func: 'canteen', footprint: 'dorm_blocks', w: 66, h: 44 },
  { id: 'fengyuan', division: 'wenli', name: '枫园与法学院', short: '枫园·法学院', lon: 114.36822, lat: 30.53535, func: 'teaching', footprint: 'wing_l', w: 62, h: 42 },
  { id: 'hubin', division: 'wenli', name: '湖滨宿舍与湖滨餐厅', short: '湖滨片区', lon: 114.36400, lat: 30.54544, func: 'dorm', footprint: 'dorm_blocks', w: 56, h: 44 },
  { id: 'lingbo_gate', division: 'wenli', name: '凌波门 · 东湖栈桥', short: '凌波门', lon: 114.3656, lat: 30.5502, func: 'pier', footprint: 'lake_pier', w: 64, h: 48 },

  // ---- 工学部 (4) ----
  { id: 'gx_jiao1', division: 'gongxue', name: '工学部第一教学楼', short: '工教一楼', lon: 114.36110, lat: 30.54389, func: 'teaching', footprint: 'courtyard', w: 64, h: 44 },
  { id: 'hydro_lab', division: 'gongxue', name: '水利水电实验大楼', short: '水院实验群', lon: 114.35799, lat: 30.54530, func: 'teaching', footprint: 'wing_l', w: 62, h: 42 },
  { id: 'bahe_gym', division: 'gongxue', name: '工学部体育馆（拔河楼）', short: '拔河楼', lon: 114.35987, lat: 30.54582, func: 'plaza', footprint: 'arch_hall', w: 66, h: 44 },
  { id: 'gx_canteen', division: 'gongxue', name: '工学部食堂与主教宿舍', short: '工部食堂', lon: 114.36214, lat: 30.54540, func: 'canteen', footprint: 'dorm_blocks', w: 64, h: 42 },

  // ---- 信息学部 (5) ----
  { id: 'luojia_gate', division: 'xinxi', name: '信息学部珞珈门（八一路南）', short: '珞珈门', lon: 114.36021, lat: 30.53245, func: 'plaza', footprint: 'gate_arch', w: 58, h: 24 },
  { id: 'info_lib', division: 'xinxi', name: '信息学部图书馆（信图）', short: '信图', lon: 114.36162, lat: 30.52994, func: 'library', footprint: 'courtyard', w: 66, h: 50 },
  { id: 'star_lake', division: 'xinxi', name: '星湖与星湖综合实验楼', short: '星湖', lon: 114.35974, lat: 30.52859, func: 'plaza', footprint: 'star_pavilion', w: 60, h: 46 },
  { id: 'liesmars', division: 'xinxi', name: '测绘遥感信息工程国重室', short: '测绘国重', lon: 114.35812, lat: 30.52975, func: 'teaching', footprint: 'wing_l', w: 62, h: 42 },
  { id: 'guoruan_dorm', division: 'xinxi', name: '国软/弘博公寓与信部食堂', short: '国软·信部食堂', lon: 114.36291, lat: 30.52743, func: 'canteen', footprint: 'dorm_blocks', w: 74, h: 46 },

  // ---- 医学部 (3) ----
  { id: 'med_main', division: 'yixue', name: '医学部主教学楼（白宫）', short: '医学主楼', lon: 114.35009, lat: 30.55158, func: 'teaching', footprint: 'palace_u', w: 68, h: 38 },
  { id: 'med_lib', division: 'yixue', name: '医学图书馆与人体科学馆', short: '医图', lon: 114.34873, lat: 30.55177, func: 'library', footprint: 'courtyard', w: 58, h: 44 },
  { id: 'xingyuan', division: 'yixue', name: '杏园学生公寓与杏园餐厅', short: '杏园片区', lon: 114.34789, lat: 30.55284, func: 'canteen', footprint: 'dorm_blocks', w: 68, h: 44 },

  // ---- 东西湖国家网络安全基地 (4，采用分幅子图内部相对坐标) ----
  { id: 'xinjia_bldg', division: 'cyber_base', name: '武大新珈楼与实网攻防靶场', short: '新珈楼·靶场', enclaveRel: [0.50, 0.22], func: 'teaching', footprint: 'courtyard', w: 86, h: 46 },
  { id: 'cyber_lib', division: 'cyber_base', name: '共享智慧图书馆（竹简中轴）', short: '竹简图书馆', enclaveRel: [0.50, 0.46], func: 'library', footprint: 'bamboo_scroll', w: 96, h: 52 },
  { id: 'tulou_dorm', division: 'cyber_base', name: '时尚圆堡学生公寓（土楼形制）', short: '时尚圆堡公寓', enclaveRel: [0.22, 0.80], func: 'dorm', footprint: 'tulou_round', w: 68, h: 68 },
  { id: 'cyber_canteen', division: 'cyber_base', name: '网安基地食堂与晴雨连廊', short: '网安食堂·连廊', enclaveRel: [0.80, 0.80], func: 'canteen', footprint: 'wing_l', w: 72, h: 44 },
];

export const LANDMARKS = RAW_LANDMARKS.map((lm) => {
  if (lm.enclaveRel) {
    return {
      ...lm,
      x: Math.round(ENCLAVE_BOX.x + lm.enclaveRel[0] * ENCLAVE_BOX.w),
      y: Math.round(ENCLAVE_BOX.y + lm.enclaveRel[1] * ENCLAVE_BOX.h),
      isEnclave: true,
    };
  }
  const pt = lonLatToWorld(lm.lon, lm.lat);
  return { ...lm, x: pt.x, y: pt.y, isEnclave: false };
});

// 真实主干道路网与跨区通道（用于绘制测绘级道路线与引导智能体移动视觉）
export const ROAD_PATHS = [
  // 八一路（东西向城市干道，分隔文理学部与南侧信息学部）
  {
    name: '八一路（含过街地下通道）',
    kind: 'arterial',
    pts: [
      lonLatToWorld(114.3515, 30.5342),
      lonLatToWorld(114.3562, 30.5340),
      lonLatToWorld(114.3602, 30.5338),
      lonLatToWorld(114.3665, 30.5335),
      lonLatToWorld(114.3718, 30.5332),
    ],
  },
  // 东湖南路（沿东湖水岸连接医学部方向 - 工学部 - 湖滨 - 凌波门 - 枫园东）
  {
    name: '东湖南路（沿湖绿道）',
    kind: 'arterial',
    pts: [
      lonLatToWorld(114.3490, 30.5540),
      lonLatToWorld(114.3555, 30.5488),
      lonLatToWorld(114.3600, 30.5472),
      lonLatToWorld(114.3652, 30.5498),
      lonLatToWorld(114.3688, 30.5442),
      lonLatToWorld(114.3706, 30.5378),
    ],
  },
  // 珞喻路 / 广八路（信息学部南界）
  {
    name: '珞喻路',
    kind: 'arterial',
    pts: [
      lonLatToWorld(114.3540, 30.5266),
      lonLatToWorld(114.3605, 30.5263),
      lonLatToWorld(114.3668, 30.5260),
    ],
  },
  // 校园内部：牌坊西门 -> 桂园 -> 教五/总图 -> 鲲鹏广场 -> 樱花大道 -> 梅园 -> 枫园
  {
    name: '樱花大道 · 文体路轴线',
    kind: 'campus',
    pts: [
      lonLatToWorld(114.3556, 30.5375),
      lonLatToWorld(114.3583, 30.5386),
      lonLatToWorld(114.3611, 30.5382),
      lonLatToWorld(114.3621, 30.5390),
      lonLatToWorld(114.3649, 30.5384),
      lonLatToWorld(114.3684, 30.5363),
    ],
  },
  // 校园内部南北纵轴：工学部 -> 湖滨 -> 老图 -> 鲲鹏 -> 九一二 -> 行政楼 -> 八一路通道 -> 珞珈门 -> 信图 -> 星湖
  {
    name: '跨学部南北步行中轴',
    kind: 'campus',
    pts: [
      lonLatToWorld(114.3611, 30.5450),
      lonLatToWorld(114.3611, 30.5435),
      lonLatToWorld(114.3625, 30.5404),
      lonLatToWorld(114.3611, 30.5382),
      lonLatToWorld(114.3597, 30.5371),
      lonLatToWorld(114.3602, 30.5338),
      lonLatToWorld(114.3602, 30.5327),
      lonLatToWorld(114.3612, 30.5303),
      lonLatToWorld(114.3603, 30.5285),
    ],
  },
];

// 山体等高线测绘中心（狮子山 & 珞珈山主峰）
export const MOUNTAIN_PEAKS = [
  {
    name: '狮子山',
    elevation: '96m',
    pos: lonLatToWorld(114.3628, 30.5397),
    radii: [
      { rx: 145, ry: 72, rot: -0.18 },
      { rx: 102, ry: 48, rot: -0.18 },
      { rx: 60, ry: 28, rot: -0.18 },
    ],
  },
  {
    name: '珞珈山主峰',
    elevation: '118.5m',
    pos: lonLatToWorld(114.3672, 30.5372),
    radii: [
      { rx: 195, ry: 108, rot: -0.28 },
      { rx: 142, ry: 78, rot: -0.28 },
      { rx: 92, ry: 48, rot: -0.28 },
      { rx: 46, ry: 24, rot: -0.28 },
    ],
  },
];

// 18 位跨五大学部 Tier-1 具名领航智能体（挂载武大大模型平台 4 路异质模型）
export const TIER1_LEADERS = [
  // 文理学部 (6)
  { id: 'su_nianying', name: '苏念樱', division: 'wenli', home: 'kunpeng', faculty: '新闻与传播学院', role: '校园墙主理人', modelSlot: 'social', influence: 0.96, rationality: 0.66, stubbornness: 0.48, bio: '运营高关注度校园资讯号，善于捕捉五大学部同学共同痛点。', style: '敏锐共情，善于提炼核心争议。' },
  { id: 'shen_qinghe', name: '沈清和', division: 'wenli', home: 'fengyuan', faculty: '法学院', role: '程序正义辩手', modelSlot: 'rational', influence: 0.80, rationality: 0.91, stubbornness: 0.75, bio: '常驻枫园法学院，高度关注校规征求意见的程序正当与权利边界。', style: '条分缕析，强调规则比例原则与救济机制。' },
  { id: 'zhou_juanjuan', name: '周卷卷', division: 'wenli', home: 'new_lib', faculty: '经济与管理学院', role: '总图常驻考研党', modelSlot: 'emotional', influence: 0.68, rationality: 0.54, stubbornness: 0.64, bio: '每日往返桂园与新总图，对座位流转、闭馆时间极度敏感。', style: '务实急迫，句句不离泡馆自习真实体感。' },
  { id: 'xu_xinghe', name: '许星河', division: 'wenli', home: 'admin_bldg', faculty: '政治与公共管理学院', role: '校权益部骨干', modelSlot: 'social', influence: 0.86, rationality: 0.80, stubbornness: 0.46, bio: '熟悉学校各部门沟通机制，擅长设计弹性折中与试点过渡方案。', style: '温和理性，常提出可落地的补丁细则。' },
  { id: 'tang_xiaoman', name: '唐小满', division: 'wenli', home: 'old_dorm', faculty: '文学院', role: '樱园大一新生', modelSlot: 'emotional', influence: 0.52, rationality: 0.44, stubbornness: 0.26, bio: '刚入住樱园不久，爱逛校园墙和凌波门，容易受高赞热帖左右。', style: '真诚直白，代表广大低年级摇摆群体。' },
  { id: 'zhao_mingxuan', name: '赵明轩', division: 'wenli', home: 'wanlin', faculty: '弘毅学堂', role: '博弈机制观察者', modelSlot: 'analyst', influence: 0.78, rationality: 0.88, stubbornness: 0.60, bio: '用激励相容与博弈论审视一切校园制度，一眼看穿套利漏洞。', style: '犀利冷峻，聚焦执行成本与套利风险。' },

  // 工学部 (3)
  { id: 'lu_ran', name: '陆燃', division: 'gongxue', home: 'gx_canteen', faculty: '水利水电学院', role: '工部直球嘴替', modelSlot: 'emotional', influence: 0.82, rationality: 0.40, stubbornness: 0.62, bio: '活跃在工学部食堂与拔河楼，遇到一刀切规定第一个站出来开麦。', style: '快人快语、接地气，情绪感染力极强。' },
  { id: 'zheng_gong', name: '郑远航', division: 'gongxue', home: 'hydro_lab', faculty: '电气与自动化学院', role: '实验室工科生', modelSlot: 'rational', influence: 0.70, rationality: 0.85, stubbornness: 0.68, bio: '常年泡工部实验室做测试，只认实测吞吐率数据，反感空谈。', style: '数据导向，喜欢算排队耗时与容量负载。' },
  { id: 'chu_he', name: '楚河', division: 'gongxue', home: 'bahe_gym', faculty: '土木建筑工程学院', role: '校体育社团长', modelSlot: 'social', influence: 0.76, rationality: 0.62, stubbornness: 0.50, bio: '交友遍布工部与湖滨，线下口耳相传能力极强。', style: '爽朗豪迈，爱张罗大家一起给方案提意见。' },

  // 信息学部 (4)
  { id: 'lin_zhiyuan', name: '林知远', division: 'xinxi', home: 'info_lib', faculty: '计算机学院', role: '实证派研一', modelSlot: 'rational', influence: 0.82, rationality: 0.92, stubbornness: 0.72, bio: '常驻信图与青楼机房，习惯从系统架构与边界条件审视技术政策。', style: '逻辑严密，善用反例检验政策漏洞。' },
  { id: 'gu_yanzhi', name: '顾言之', division: 'xinxi', home: 'star_lake', faculty: '人工智能学院', role: '数智原住民博士', modelSlot: 'social', influence: 0.80, rationality: 0.84, stubbornness: 0.66, bio: '深度使用多模型科研工作流，主张用透明规范拥抱 AI 而非封堵。', style: '前沿开阔，常结合科研一线经验发声。' },
  { id: 'ye_cehui', name: '叶知微', division: 'xinxi', home: 'liesmars', faculty: '遥感信息工程学院', role: '空间数据极客', modelSlot: 'analyst', influence: 0.74, rationality: 0.89, stubbornness: 0.65, bio: '测绘国重研究生，擅长从跨校区人流热力与空间公平性切入分析。', style: '空间感强，总会提醒别忽视信部与医部跨区成本。' },
  { id: 'song_manong', name: '宋星野', division: 'xinxi', home: 'guoruan_dorm', faculty: '特色化软件学院', role: '国软开源开发者', modelSlot: 'emotional', influence: 0.72, rationality: 0.68, stubbornness: 0.55, bio: '住国软公寓，热衷给学校烂体验写脚本插件，对形式主义零容忍。', style: '极客幽默，爱吐槽繁琐流程并提自动化点子。' },

  // 医学部 (2)
  { id: 'bai_xinglin', name: '白杏林', division: 'yixue', home: 'med_lib', faculty: '泰康医学院（基础医学院）', role: '临床八年制学姐', modelSlot: 'rational', influence: 0.77, rationality: 0.90, stubbornness: 0.70, bio: '驻扎杏园与医图，课业极重，看问题讲究循证医学般的证据等级。', style: '沉稳严谨，也常为远在杏园的医学生争取同等便利。' },
  { id: 'wen_zhixia', name: '温知夏', division: 'yixue', home: 'xingyuan', faculty: '公共卫生学院', role: '流调与风险观察员', modelSlot: 'analyst', influence: 0.75, rationality: 0.86, stubbornness: 0.58, bio: '擅长用流行病学传播链思维拆解校园恐慌与谣言扩散机制。', style: '冷静温和，善于安抚群体焦虑并指出阻断节点。' },

  // 国家网络安全学院 · 东西湖基地 (3)
  { id: 'chen_mobai', name: '陈墨白', division: 'cyber_base', home: 'xinjia_bldg', faculty: '国家网络安全学院', role: 'CTF 战队安全核查官', modelSlot: 'rational', influence: 0.90, rationality: 0.95, stubbornness: 0.82, bio: '常驻东西湖新珈楼靶场，对钓鱼短链、伪造截图、数据泄露传闻一查一个准。', style: '硬核犀利，直接贴域名 WHOIS、证书与抓包铁证。' },
  { id: 'qin_dun', name: '秦溯光', division: 'cyber_base', home: 'cyber_lib', faculty: '国家网络安全学院', role: '隐私计算研二', modelSlot: 'analyst', influence: 0.78, rationality: 0.91, stubbornness: 0.74, bio: '常在竹简图书馆自习，专攻数据最小化与隐私保护设计。', style: '专业克制，重点审视个人数据采集与脱敏合规性。' },
  { id: 'fang_yuanbao', name: '方圆', division: 'cyber_base', home: 'tulou_dorm', faculty: '国家网络安全学院', role: '圆堡公寓生活委员', modelSlot: 'emotional', influence: 0.70, rationality: 0.58, stubbornness: 0.45, bio: '住在东西湖时尚圆堡宿舍，最关心基地往返武昌本部的班车与跨区政策同步。', style: '亲切实在，常喊话“别忘了距本部35公里的网安人！”' },
];

// 4 套贴合武大“一校五区”真实语境的深度推演剧本
export const PRESET_SCENARIOS = [
  {
    id: 'library_seat',
    code: '卷壹',
    tag: '跨区馆藏治理',
    title: '五馆联动“20分钟离座扫码释放 + 信用分”新规',
    eventText:
      '图书馆拟在总图、信图、工图、医图及东西湖竹简馆同步试行新规：全面取缔物品占座，离座逾 20 分钟未在座位终端续签即自动释放并扣 5 分信用分，扣满 20 分冻结全校各馆预约权限 7 天。',
    suggestedInterventions: [
      {
        label: '增设午晚干饭 50 分钟弹性时段 + 首次免罚容错',
        text: '图书馆管理中心发布修订细则：11:30–13:00 及 17:30–19:00 自动切换为 50 分钟“食堂就餐保留窗口”，且每学期前两次超时仅短信提醒不扣信用分。',
        impactBoost: 0.42,
      },
      {
        label: '公布五馆高峰空置率实测数据与一键误判申诉',
        text: '智慧校园部公开实测报告：试行后总图与信图高峰有效入座率提升 36%，同时上线传感器故障拍照一键申诉通道。',
        impactBoost: 0.34,
      },
    ],
    divisionBias: { wenli: -0.18, gongxue: -0.12, xinxi: -0.05, yixue: -0.22, cyber_base: 0.14 },
    offlineLines: {
      pro: [
        '总图和信图一早全是拿几本考研资料占一整天不来的人，20分钟自动释放早该全校推开了！',
        '东西湖竹简馆座位宽敞但期末一样有人占座，用统一透明的流转机制总比早起抢座公平。',
        '从资源周转率看，只要把空置率打下来，真正想自习的人反而更容易约到位子。',
      ],
      con: [
        '20分钟从新总图下楼去桂园吃碗粉再排个队根本赶不回来！医图去杏园食堂更来不及！',
        '信图万一碰到校园网抽风没扫上码，直接扣分封全校预约一周，期末周这不是要命吗？',
        '临床医学生看大部头经常要去走廊背书透口气，一刀切 20 分钟太机械了。',
      ],
      neutral: [
        '清占座大家肯定支持，但 20 分钟不分饭点和平峰确实太紧，建议按时段差异化设置。',
        '规则得先把传感器误判申诉通道和吃饭缓冲期补齐，否则执行成本全转嫁给老实学生了。',
      ],
      afterIntervention: [
        '补上 50 分钟干饭保留窗口和两次免罚容错后合理太多了！去桂园和信部食堂终于不用百米冲刺了。',
        '看到总图信图有效入座率提升 36% 的实测数据，加上有故障申诉兜底，这波听劝式微调我转支持！',
        '既刹住了全天占座风，又照顾了五大学部不同馆到食堂的实际步行距离，点赞！',
      ],
    },
  },
  {
    id: 'cyber_rumor',
    code: '卷贰',
    tag: '网安舆情阻断',
    title: '校园墙疯传“跨学部选课数据泄露，点链接输密码自查”',
    eventText:
      '深夜校园墙与多个年级群突然疯传匿名打码截图，称“教务选课库疑似遭拖库泄露，含五个学部学籍信息”，并附非官方短链 whu-safe-check[.]top 诱导同学输入智慧珞珈账号密码自查。',
    isRumorScenario: true,
    suggestedInterventions: [
      {
        label: '智慧校园部联合网安学院发布域名溯源辟谣通告',
        text: '智慧校园部与国家网安学院联合紧急通报：经新珈楼靶场团队溯源，该短链系境外刚注册 3 小时的仿冒钓鱼站点！教务系统无任何数据泄露，切勿输入密码，误填同学请即刻重置密码。',
        impactBoost: 0.62,
      },
      {
        label: '陈墨白发布 WHOIS 与抓包铁证帖 + 校园墙全站置顶',
        text: '东西湖网安基地陈墨白与新传苏念樱联合置顶《三分钟拆穿“查泄露”社工钓鱼链接》，公开伪造表单抓包证据并阻断原引流帖传播。',
        impactBoost: 0.52,
      },
    ],
    // 正值=识破钓鱼/理性辟谣；负值=恐慌轻信/扩散风险（网安基地初始理性最高！）
    divisionBias: { wenli: -0.26, gongxue: -0.22, xinxi: 0.12, yixue: -0.18, cyber_base: 0.64 },
    offlineLines: {
      pro: [
        '千万别点那个 .top 短链！我在新珈楼刚查完域名 WHOIS，今晚九点才注册的典型套牌钓鱼站！',
        '正规高校绝不可能发第三方域名让你输智慧珞珈明文密码“查泄露”，典型的制造恐慌社工撞库！',
        '信息学部同学醒醒，别在群里二次转发原图帮骗子扩音了，快提醒大一学弟学妹改密！',
      ],
      con: [
        '天哪真的假的？桂园和杏园群里全在转这张截图，我刚刚慌得差点点进去输学号测一下了！',
        '大半夜还没有正式公告，看着打码表头挺像那么回事，我的选课和绩点不会真泄了吧？',
        '宿舍里好几个人都在问要不要去那个链接查一查，越传越吓人……',
      ],
      neutral: [
        '先摁住别点链接！让输密码自查太反常了，呼叫东西湖网安基地的大神出来鉴个真伪！',
        '截图连时间戳和URL都裁掉了，可信度存疑，等官方通报前大家别乱传制造恐慌。',
      ],
      afterIntervention: [
        '好险！看了网安学院和智慧校园部的溯源通报，真是注册才3小时的境外钓鱼站，差点白送密码！',
        '东西湖网安基地同学的抓包拆解太硬核了，35公里外跨屏救场，已火速转给全寝室避坑！',
        '原帖已下架，这种“恐慌议题 + 伪造自查入口”的社工攻击链以后真得写进新生安全手册。',
      ],
    },
  },
  {
    id: 'ai_paper_policy',
    code: '卷叁',
    tag: '数智学术规范',
    title: '课程论文开放大模型辅助，但须强制提交完整对话日志',
    eventText:
      '教务部门拟征求《数智时代课程论文规范》意见：全校各专业允许合规使用大模型辅助文献梳理与代码调试，但提交作业时须一并上传未经删减的完整 Prompt 与模型交互原始日志。',
    suggestedInterventions: [
      {
        label: '上线“隐私脱敏结构化摘要”插件替代全量原始记录',
        text: '数智教育平台补充技术方案：无需上交原始隐私聊天记录，改为一键导出“关键 Prompt 演进与人工实质修改对比卡”，自动过滤无关个人对话。',
        impactBoost: 0.44,
      },
      {
        label: '设立“高水平人机协同与批判纠错”示范加分项',
        text: '各学部增补评审共识：凡在溯源卡中清晰展现“发现并修正大模型幻觉/漏洞”者给予创新加分，消除“用 AI 就会被歧视扣分”的顾虑。',
        impactBoost: 0.35,
      },
    ],
    divisionBias: { wenli: -0.14, gongxue: 0.08, xinxi: 0.24, yixue: -0.06, cyber_base: -0.16 },
    offlineLines: {
      pro: [
        '与其依赖误判率奇高的 AIGC 检测率乱杀无辜，不如大大方方公开人机协作链路，这是好事！',
        '在信部写代码跑实验本来就天天调大模型，能看清谁在深度追问、谁在无脑复制粘贴很公平。',
        '把 AI 从地下状态拉回阳光下的学术规范，方向绝对是对的。',
      ],
      con: [
        '站在隐私计算角度，“未经删减的全量原始日志”采集颗粒度过大，草稿里常混着个人敏感信息！',
        '文科写篇读书报告反复跟 AI 头脑风暴几百轮，整理全量日志比写论文还累，纯增形式主义负担。',
        '万一老实交日志的被老师戴有色眼镜挑刺，偷偷用外部小号洗稿的反倒拿高分，岂不是逆向淘汰？',
      ],
      neutral: [
        '支持开放使用，但“全量原始记录”建议改成自动生成的脱敏结构化声明卡。',
        '各学科差异很大，计算机、网安、医学和人文社科应该制定差异化的披露粒度。',
      ],
      afterIntervention: [
        '改成一键导出脱敏演进对比卡，既守住了个人对话隐私，又能证明独立思考贡献，完美闭环！',
        '能给“纠正大模型幻觉”加分太棒了，这才是鼓励大家做 AI 的主人而不是套壳搬运工！',
      ],
    },
  },
  {
    id: 'shuttle_sakura',
    code: '卷肆',
    tag: '五区交通民生',
    title: '樱花季管控升级：校内限流并调整跨学部校巴与班车频次',
    eventText:
      '樱花季期间拟实行核心教学区全封闭预约核验，在校生周末带亲友限额缩至 1 人；同时因东湖南路周边交通管制，拟临时缩减文理—工学—医学联络校巴班次，东西湖网安基地返校班车改停信息学部南门。',
    suggestedInterventions: [
      {
        label: '恢复跨区校巴专线 + 增发每位学生 2 张直系亲属预约券',
        text: '总务后勤部与保卫部优化方案：为每位在校生增发 2 张“直系亲属免抢预约券”，保留医部与网安基地点对点加密摆渡专线直达鲲鹏广场旁。',
        impactBoost: 0.46,
      },
      {
        label: '开辟校内师生刷卡快速静默走廊与夜樱错峰专场',
        text: '增设桂园—教五—总图—信部通道“一卡通快速走廊”严禁游客滞留，并增开 19:00–21:30 师生亲友夜樱专场。',
        impactBoost: 0.36,
      },
    ],
    divisionBias: { wenli: 0.08, gongxue: -0.10, xinxi: -0.15, yixue: -0.46, cyber_base: -0.54 },
    offlineLines: {
      pro: [
        '核心教学区和总图设静默隔离真有必要，去年樱花季从桂园去教五上课硬生生挤迟到了！',
        '严控黄牛和商业跟拍团进校是对的，先把正常教学科研秩序保住。',
      ],
      con: [
        '别忘了还有距本部 35 公里的东西湖网安人和东湖西岸的医学生啊！砍校巴加限额 1 人，爸妈一起来看樱花都进不来！',
        '网安基地坐一个多小时班车回趟本部做实验，改停信部南门还得拖着设备穿八一路，太折腾了！',
        '限流应该精准卡校外黄牛，不该压缩外学部同学跨区上课和正常带父母赏樱的权益！',
      ],
      neutral: [
        '本部同学怕吵、外学部同学怕断交通，能不能保住点对点跨区专线，同时把亲属券和普通游客分开？',
        '空间分流比单纯砍名额更有效，比如开夜樱专场加师生刷卡快速通道。',
      ],
      afterIntervention: [
        '加密网安基地和医学部点对点专线，还发了 2 张直系亲属券，跨区同学终于不觉得被遗忘了！',
        '既有教五总图静默快速走廊保障自习，又有夜樱错峰陪父母逛老斋舍，这方案兼顾了五区诉求！',
      ],
    },
  },
];
