/**
 * 《珞珈舆图 · 图注图例总览匣》渲染模块 (legendAtlas.js)
 * 严格遵循 cartographic-sprite-atlas 技能“先绘制图注图例再贴图上屏”工作流：
 * - 所有建筑、植被、小白车图例均直接复用 spriteAtlas.js 的 drawSprite() 渲染，确保与地图 100% 视觉一致
 * - 四级道路截面图例（城市干道、林荫大道、石阶步道、空中连廊、地下通道）与地图绘制样式同源
 * - 支持「精炼摘要」与「全图注总表」双态切换，内置于地图东北角古籍双线题签匣中
 */

import { drawSprite } from './spriteAtlas.js';

export const BUILDING_LEGEND_ITEMS = [
  { key: 'old_lib', w: 54, h: 54, label: '老图书馆', sub: '重檐八角' },
  { key: 'old_dorm', w: 88, h: 30, label: '老斋舍', sub: '百步梯连体' },
  { key: 'paifang', w: 58, h: 28, label: '弘毅/珞珈门', sub: '六柱牌坊' },
  { key: 'palace', w: 70, h: 36, label: '行政楼/白宫', sub: '三段式宫殿' },
  { key: 'wanlin', w: 54, h: 40, label: '万林博物馆', sub: '悬挑折面石' },
  { key: 'grand_library', w: 68, h: 54, label: '总图/信图', sub: '合院天窗' },
  { key: 'stadium', w: 82, h: 52, label: '九一二操场', sub: '八道田径场' },
  { key: 'pier', w: 64, h: 48, label: '凌波门栈桥', sub: '东湖亲水道' },
  { key: 'bamboo_library', w: 96, h: 52, label: '竹简图书馆', sub: '网安基地' },
  { key: 'tulou', w: 68, h: 68, label: '时尚圆堡', sub: '土楼公寓' },
  { key: 'sakura_grove', w: 46, h: 36, label: '樱花林簇', sub: '樱花大道' },
  { key: 'camphor_forest', w: 48, h: 38, label: '珞珈山林', sub: '常绿阔叶林' },
];

export const ROAD_LEGEND_ITEMS = [
  { grade: 'urban_arterial', label: '城市主干道', sub: '八一路 / 东湖南路' },
  { grade: 'campus_avenue', label: '校园林荫道', sub: '自强大道 / 学府路' },
  { grade: 'scenic_walk', label: '青石步道/石阶', sub: '樱花大道 / 绝望坡' },
  { grade: 'skybridge', label: '晴雨空中连廊', sub: '网安基地架空廊' },
  { grade: 'tunnel', label: '过街地下通道', sub: '弘毅门 ↔ 珞珈门' },
  { grade: 'shuttle', label: '武大小白车', sub: '跨学部环线巡航' },
];

export const STANCE_LEGEND_ITEMS = [
  { key: 'pro', color: '#2F9E84', label: '赞同 / 理性核实' },
  { key: 'neu', color: '#D9A344', label: '审慎观望' },
  { key: 'con', color: '#D45746', label: '反对 / 恐慌扩散' },
  { key: 'leader', color: '#C8A25A', label: '领航代表名章 (18位)' },
];

function drawRoadSample(ctx, grade, x, y, w, mode) {
  const isSumi = mode === 'sumi';
  ctx.save();
  ctx.lineCap = 'butt';

  if (grade === 'urban_arterial') {
    ctx.strokeStyle = isSumi ? '#4E5B56' : '#C8BCA2';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    ctx.strokeStyle = isSumi ? '#27312E' : '#555B56';
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    ctx.strokeStyle = '#DFC078';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x + 2, y);
    ctx.lineTo(x + w - 2, y);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (grade === 'campus_avenue') {
    ctx.strokeStyle = isSumi ? '#58665F' : '#8E7D5E';
    ctx.lineWidth = 7.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    ctx.strokeStyle = isSumi ? '#34413C' : '#EDE3CC';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    // 微型人行斑马线示意
    ctx.fillStyle = 'rgba(255,252,244,0.85)';
    for (let k = -2; k <= 2; k += 2) {
      ctx.fillRect(x + w * 0.5 - 3, y + k - 0.5, 6, 1.1);
    }
  } else if (grade === 'scenic_walk') {
    ctx.strokeStyle = isSumi ? '#4E5B55' : '#837A67';
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    ctx.strokeStyle = isSumi ? '#394540' : '#D4CCBA';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    // 石阶横纹
    ctx.strokeStyle = isSumi ? 'rgba(218,210,192,0.45)' : 'rgba(92,80,58,0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let sx = x + 3; sx < x + w - 2; sx += 3.5) {
      ctx.moveTo(sx, y - 2);
      ctx.lineTo(sx, y + 2);
    }
    ctx.stroke();
  } else if (grade === 'skybridge') {
    ctx.strokeStyle = isSumi ? '#88A39B' : '#356D60';
    ctx.lineWidth = 6.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    ctx.strokeStyle = isSumi ? '#283834' : '#F2EBDC';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    ctx.strokeStyle = '#C8A25A';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let sx = x + 4; sx < x + w - 2; sx += 5) {
      ctx.moveTo(sx, y - 2.3);
      ctx.lineTo(sx, y + 2.3);
    }
    ctx.stroke();
  } else if (grade === 'tunnel') {
    ctx.strokeStyle = '#C8A25A';
    ctx.lineWidth = 5;
    ctx.setLineDash([3.5, 2.5]);
    ctx.beginPath();
    ctx.moveTo(x + 2, y);
    ctx.lineTo(x + w - 2, y);
    ctx.stroke();
    ctx.setLineDash([]);
    // 两端阶梯口标
    ctx.fillStyle = '#C44332';
    ctx.fillRect(x, y - 3.5, 3.5, 7);
    ctx.fillRect(x + w - 3.5, y - 3.5, 3.5, 7);
  } else if (grade === 'shuttle') {
    // 复用 spriteAtlas 小白车图元！
    ctx.strokeStyle = 'rgba(200, 162, 90, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();
    ctx.setLineDash([]);
    drawSprite(ctx, 'shuttle_bus', x + w * 0.5, y, 16, 7.6, 1.32, mode, 0);
  }

  ctx.restore();
}

/**
 * 渲染高 DPI《珞珈舆图 · 图注图例总览匣》Canvas
 * @param {HTMLCanvasElement} canvas
 * @param {'xuan'|'sumi'} mode
 * @param {boolean} expanded 是否展开全部 12 建筑图元 + 6 道路图例
 */
export function renderLegendAtlasCanvas(canvas, mode = 'xuan', expanded = false) {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const bItems = expanded ? BUILDING_LEGEND_ITEMS : BUILDING_LEGEND_ITEMS.slice(0, 4);
  const rItems = expanded ? ROAD_LEGEND_ITEMS : [ROAD_LEGEND_ITEMS[0], ROAD_LEGEND_ITEMS[1], ROAD_LEGEND_ITEMS[2], ROAD_LEGEND_ITEMS[5]];

  const W = expanded ? 316 : 214;
  const bCols = expanded ? 3 : 2;
  const bCellW = (W - 14) / bCols;
  const bCellH = expanded ? 44 : 40;
  const bRows = Math.ceil(bItems.length / bCols);

  const sec1Top = 20;
  const sec1H = bRows * bCellH;
  const sec2Top = sec1Top + sec1H + 16;
  const rCols = 2;
  const rRowH = 19;
  const rRows = Math.ceil(rItems.length / rCols);
  const sec2H = rRows * rRowH;
  const sec3Top = sec2Top + sec2H + 16;
  const sec3H = 34;
  const H = sec3Top + sec3H + 6;

  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const titleColor = '#DFC384';
  const labelColor = '#EDE5D2';
  const subColor = '#9EB3AC';
  const ruleColor = 'rgba(200, 162, 90, 0.28)';
  const cardBg = 'rgba(19, 32, 29, 0.65)';
  const iconWellBg = mode === 'sumi' ? '#1E2C28' : '#DFD3BA';

  const drawSecHead = (y, text) => {
    ctx.fillStyle = titleColor;
    ctx.font = '700 10px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 8, y);
    const tw = ctx.measureText(text).width;
    ctx.strokeStyle = ruleColor;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(14 + tw, y);
    ctx.lineTo(W - 8, y);
    ctx.stroke();
  };

  // 一、预绘精雕地标建筑与植被图元（与地图 100% 同源 drawSprite）
  drawSecHead(11, '一 · 舆图建筑与林木图元');
  bItems.forEach((it, idx) => {
    const col = idx % bCols;
    const row = Math.floor(idx / bCols);
    const x = 8 + col * bCellW;
    const y = sec1Top + row * bCellH;

    // 单个图注微框
    ctx.fillStyle = cardBg;
    ctx.fillRect(x + 1.5, y + 1.5, bCellW - 3, bCellH - 4);
    ctx.strokeStyle = 'rgba(200, 162, 90, 0.2)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(x + 1.5, y + 1.5, bCellW - 3, bCellH - 4);

    // 熟绢图标底井（衬托手绘建筑层次）
    const iw = expanded ? 34 : 30;
    const ih = expanded ? 30 : 27;
    const iy = y + (bCellH - 4 - ih) * 0.5 + 1.5;
    ctx.fillStyle = iconWellBg;
    ctx.fillRect(x + 4.5, iy, iw, ih);
    ctx.strokeStyle = 'rgba(200, 162, 90, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(x + 4.5, iy, iw, ih);

    const scale = Math.min((iw - 5) / it.w, (ih - 5) / it.h);
    drawSprite(ctx, it.key, x + 4.5 + iw * 0.5, iy + ih * 0.5, it.w, it.h, scale, mode);

    ctx.fillStyle = labelColor;
    ctx.font = expanded ? '600 10px "Noto Serif SC", "PingFang SC", sans-serif' : '600 9.6px "Noto Serif SC", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(it.label, x + iw + 8, iy + 2);

    ctx.fillStyle = subColor;
    ctx.font = expanded ? '400 8.8px "PingFang SC", "Microsoft YaHei", sans-serif' : '400 8.4px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(it.sub, x + iw + 8, iy + 15);
  });

  // 二、四级真实道路与小白校巴
  drawSecHead(sec2Top - 8, '二 · 四级路网与校巴');
  const rColW = (W - 14) / rCols;
  const sampleW = expanded ? 36 : 26;
  rItems.forEach((it, idx) => {
    const col = idx % rCols;
    const row = Math.floor(idx / rCols);
    const x = 7 + col * rColW;
    const y = sec2Top + row * rRowH + 8;
    drawRoadSample(ctx, it.grade, x + 2, y, sampleW, mode);

    ctx.fillStyle = labelColor;
    ctx.font = expanded ? '600 9.8px "PingFang SC", "Microsoft YaHei", sans-serif' : '600 9.2px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const shortLabel = !expanded && it.label.length > 5 ? it.label.slice(0, 5) : it.label;
    ctx.fillText(shortLabel, x + sampleW + 6, y);
  });

  // 三、师生立场三态与领航名章
  drawSecHead(sec3Top - 9, '三 · 群体立场与代表名章');
  STANCE_LEGEND_ITEMS.forEach((it, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 10 + col * ((W - 16) / 2);
    const y = sec3Top + row * 17 + 8;

    if (it.key === 'leader') {
      ctx.beginPath();
      ctx.arc(x + 6, y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#EFE6D2';
      ctx.fill();
      ctx.strokeStyle = '#C8A25A';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#1D5B4F';
      ctx.font = '700 7.2px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('苏', x + 6, y + 0.4);
    } else {
      ctx.beginPath();
      ctx.arc(x + 6, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = it.color;
      ctx.fill();
      ctx.strokeStyle = '#F4ECDA';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = labelColor;
    ctx.font = '500 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.label, x + 16, y);
  });
}
