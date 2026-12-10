/**
 * 《珞珈舆图》离屏精绘图元集 (spriteAtlas.js)
 * 遵循 cartographic-sprite-atlas 技能：「先绘图注图元 → 再贴图上屏」
 * - 全部建筑/植被/校巴图元在离屏画布上以 4x 超采样精绘并缓存，主画布只做 drawImage
 * - 地图与《图注图例总览匣》共用同一个 drawSprite()，保证两者 100% 视觉一致
 * - 坐标约定：painter 以图元中心为原点，单位为「世界单位」，w/h 为占地尺寸
 */

const SS = 4; // 超采样倍率
const PAD = 0.5; // 阴影外扩比例

export const INK = {
  roofGreen: '#2F7A66',
  roofGreenLt: '#53A086',
  roofGreenDk: '#1D5546',
  tile: 'rgba(12, 38, 30, 0.38)',
  stone: '#EAE3D1',
  stoneDk: '#BEB399',
  wall: '#D9CDB3',
  grey: '#8E918A',
  greyLt: '#B3B5AC',
  greyDk: '#6A6D66',
  terracotta: '#B4684B',
  terracottaLt: '#C98263',
  terracottaDk: '#8A4A34',
  gold: '#C8A25A',
  goldDk: '#9A7638',
  track: '#B65E45',
  grass: '#79A266',
  grassDk: '#5F8A52',
  glass: '#A8C9CC',
  ink: '#2B2A24',
  water: '#7FAAB3',
  timber: '#8C6239',
  paving: '#DCCFB2',
  pavingDk: '#C2B290',
  amber: '#E6BC6A',
  white: '#F6F1E4',
  cinnabar: '#B63B2E',
  shadow: 'rgba(46, 36, 20, 0.34)',
};

// ---------------- 通用笔触助手 ----------------
function withShadow(ctx, fn, blur = 2.2, ox = 2.2, oy = 2.8) {
  ctx.save();
  ctx.shadowColor = INK.shadow;
  ctx.shadowBlur = blur * SS;
  ctx.shadowOffsetX = ox * SS;
  ctx.shadowOffsetY = oy * SS;
  fn();
  ctx.restore();
}

function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** 四坡庑殿/歇山屋顶：西北受光（北、西坡亮，南、东坡暗）+ 瓦垄线 */
function hipRoof(ctx, x0, y0, w, h, light, base, dark, opts = {}) {
  const x1 = x0 + w;
  const y1 = y0 + h;
  const inset = Math.min(w, h) * 0.5;
  const horiz = w >= h;
  const r0 = horiz ? [x0 + inset, y0 + h / 2] : [x0 + w / 2, y0 + inset];
  const r1 = horiz ? [x1 - inset, y0 + h / 2] : [x0 + w / 2, y1 - inset];
  // 北坡
  poly(ctx, [[x0, y0], [x1, y0], horiz ? r1 : r0, horiz ? r0 : r0]);
  ctx.fillStyle = light;
  ctx.fill();
  // 西坡
  poly(ctx, [[x0, y0], r0, horiz ? r0 : r1, [x0, y1]]);
  ctx.fillStyle = base;
  ctx.fill();
  // 南坡
  poly(ctx, [[x0, y1], horiz ? r0 : r1, r1, [x1, y1]]);
  ctx.fillStyle = dark;
  ctx.fill();
  // 东坡
  poly(ctx, [[x1, y0], horiz ? r1 : r0, r1, [x1, y1]]);
  ctx.fillStyle = opts.east || dark;
  ctx.fill();

  // 瓦垄线（垂直于檐口）
  if (opts.tiles !== false) {
    ctx.save();
    ctx.strokeStyle = INK.tile;
    ctx.lineWidth = 0.28;
    const step = opts.tileStep || 1.6;
    ctx.beginPath();
    for (let x = x0 + step; x < x1; x += step) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + h * 0.42);
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y1 - h * 0.42);
    }
    ctx.stroke();
    ctx.restore();
  }
  // 屋脊与戗脊
  ctx.strokeStyle = opts.ridge || 'rgba(250, 244, 228, 0.55)';
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(...r0);
  ctx.lineTo(...r1);
  ctx.moveTo(x0, y0);
  ctx.lineTo(...r0);
  ctx.moveTo(x0, y1);
  ctx.lineTo(...(horiz ? r0 : r1));
  ctx.moveTo(x1, y0);
  ctx.lineTo(...(horiz ? r1 : r0));
  ctx.moveTo(x1, y1);
  ctx.lineTo(...r1);
  ctx.stroke();
  // 檐口描边
  ctx.strokeStyle = 'rgba(20, 24, 20, 0.55)';
  ctx.lineWidth = 0.4;
  ctx.strokeRect(x0, y0, w, h);
}

/** 双坡悬山屋顶（宿舍板楼） */
function gableRoof(ctx, x0, y0, w, h, light, dark) {
  const horiz = w >= h;
  ctx.fillStyle = light;
  if (horiz) ctx.fillRect(x0, y0, w, h / 2);
  else ctx.fillRect(x0, y0, w / 2, h);
  ctx.fillStyle = dark;
  if (horiz) ctx.fillRect(x0, y0 + h / 2, w, h / 2);
  else ctx.fillRect(x0 + w / 2, y0, w / 2, h);
  ctx.strokeStyle = 'rgba(30, 20, 12, 0.3)';
  ctx.lineWidth = 0.25;
  ctx.beginPath();
  if (horiz) {
    for (let x = x0 + 1.4; x < x0 + w; x += 1.4) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + h);
    }
  } else {
    for (let y = y0 + 1.4; y < y0 + h; y += 1.4) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + w, y);
    }
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 246, 228, 0.6)';
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  if (horiz) {
    ctx.moveTo(x0, y0 + h / 2);
    ctx.lineTo(x0 + w, y0 + h / 2);
  } else {
    ctx.moveTo(x0 + w / 2, y0);
    ctx.lineTo(x0 + w / 2, y0 + h);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20, 20, 16, 0.5)';
  ctx.lineWidth = 0.35;
  ctx.strokeRect(x0, y0, w, h);
}

/** 现代平屋面（女儿墙 + 屋顶设备） */
function flatRoof(ctx, pts, fill, opts = {}) {
  poly(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 22, 20, 0.55)';
  ctx.lineWidth = 0.45;
  ctx.stroke();
  // 女儿墙内线
  ctx.save();
  poly(ctx, pts);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.55)';
  ctx.lineWidth = 1.1;
  poly(ctx, pts);
  ctx.stroke();
  ctx.restore();
  if (opts.units) {
    ctx.fillStyle = 'rgba(70, 72, 66, 0.55)';
    for (const [x, y, w, h] of opts.units) ctx.fillRect(x, y, w, h);
  }
}

function tree(ctx, x, y, r, tones) {
  ctx.fillStyle = tones[0];
  ctx.beginPath();
  ctx.arc(x + r * 0.25, y + r * 0.3, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = tones[1];
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = tones[2];
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

export const CANOPY_TONES = [
  ['#3F6B4E', '#5E8C63', '#8DB383'], // 苍绿
  ['#355E46', '#4F7F5A', '#7FA877'], // 石绿
  ['#4E6E45', '#6E9459', '#A3C08A'], // 汁绿
];
export const SAKURA_TONES = ['#D7A0AE', '#ECC3CC', '#FBEDEF'];

// ---------------- 16 类建筑图元 + 4 类植被交通图元 ----------------
const PAINTERS = {
  // 1. 老图书馆：汉白玉须弥座 + 孔雀绿重檐八角攒尖 + 鎏金宝顶 + 南向门廊
  old_lib(ctx, w, h) {
    const R = Math.min(w, h) * 0.46;
    const oct = (r) => Array.from({ length: 8 }, (_, k) => {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    withShadow(ctx, () => {
      poly(ctx, oct(R));
      ctx.fillStyle = INK.stone;
      ctx.fill();
    });
    ctx.strokeStyle = INK.stoneDk;
    ctx.lineWidth = 0.5;
    poly(ctx, oct(R));
    ctx.stroke();
    poly(ctx, oct(R * 0.9));
    ctx.stroke();
    // 南向门廊
    ctx.fillStyle = INK.stone;
    ctx.fillRect(-R * 0.28, R * 0.55, R * 0.56, R * 0.42);
    hipRoof(ctx, -R * 0.24, R * 0.6, R * 0.48, R * 0.3, INK.roofGreenLt, INK.roofGreen, INK.roofGreenDk, { tileStep: 1.2 });
    // 下层檐 + 上层檐（重檐）
    const drawOctRoof = (r, inner) => {
      const pts = oct(r);
      for (let k = 0; k < 8; k++) {
        const a = pts[k];
        const b = pts[(k + 1) % 8];
        const mid = Math.atan2((a[1] + b[1]) / 2, (a[0] + b[0]) / 2);
        const lit = 0.5 + 0.5 * Math.cos(mid - (-Math.PI * 0.75));
        const c = lit > 0.66 ? INK.roofGreenLt : lit > 0.33 ? INK.roofGreen : INK.roofGreenDk;
        poly(ctx, [a, b, [b[0] * inner, b[1] * inner], [a[0] * inner, a[1] * inner]]);
        ctx.fillStyle = c;
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(250,244,228,0.5)';
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      for (const p of pts) {
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(p[0] * inner, p[1] * inner);
      }
      ctx.stroke();
    };
    drawOctRoof(R * 0.84, 0.62);
    poly(ctx, oct(R * 0.52));
    ctx.fillStyle = INK.stone;
    ctx.fill();
    drawOctRoof(R * 0.5, 0.06);
    ctx.fillStyle = INK.gold;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK.goldDk;
    ctx.lineWidth = 0.4;
    ctx.stroke();
  },

  // 2. 老斋舍：四栋依山连体斋舍 + 中轴百步梯 + 拱券门洞
  old_dorm(ctx, w, h) {
    const bw = w * 0.2;
    const gap = w * 0.06;
    const xs = [-w / 2, -w / 2 + bw + gap * 0.5, w / 2 - 2 * bw - gap * 0.5, w / 2 - bw];
    withShadow(ctx, () => {
      ctx.fillStyle = INK.stoneDk;
      ctx.fillRect(-w / 2, -h * 0.42, w, h * 0.84);
    });
    xs.forEach((x, i) => {
      const yOff = i === 1 || i === 2 ? -h * 0.06 : 0; // 中间两栋地势更高
      hipRoof(ctx, x, -h * 0.4 + yOff, bw, h * 0.72, INK.roofGreenLt, INK.roofGreen, INK.roofGreenDk, { tileStep: 1.3 });
    });
    // 中轴百步梯
    const sw = w * 0.07;
    ctx.fillStyle = INK.stone;
    ctx.fillRect(-sw / 2, -h * 0.62, sw, h * 1.24);
    ctx.strokeStyle = 'rgba(80, 70, 50, 0.6)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    for (let y = -h * 0.6; y < h * 0.62; y += 1.1) {
      ctx.moveTo(-sw / 2, y);
      ctx.lineTo(sw / 2, y);
    }
    ctx.stroke();
    // 拱券门洞（四处）
    ctx.fillStyle = '#3B3328';
    xs.forEach((x) => {
      ctx.beginPath();
      ctx.arc(x + bw / 2, h * 0.36, Math.min(bw * 0.12, 1.6), Math.PI, 0);
      ctx.fill();
    });
  },

  // 3. 行政楼 / 医学部白宫：三段式对称 U 形宫殿 + 柱廊
  palace(ctx, w, h, variant) {
    const isWhite = variant === 'white';
    const L = isWhite ? INK.greyLt : INK.roofGreenLt;
    const B = isWhite ? INK.grey : INK.roofGreen;
    const D = isWhite ? INK.greyDk : INK.roofGreenDk;
    withShadow(ctx, () => {
      ctx.fillStyle = INK.stone;
      ctx.fillRect(-w * 0.48, -h * 0.44, w * 0.96, h * 0.6);
      ctx.fillRect(-w * 0.48, -h * 0.44, w * 0.2, h * 0.9);
      ctx.fillRect(w * 0.28, -h * 0.44, w * 0.2, h * 0.9);
    });
    hipRoof(ctx, -w * 0.46, -h * 0.42, w * 0.92, h * 0.5, L, B, D);
    hipRoof(ctx, -w * 0.47, -h * 0.1, w * 0.18, h * 0.54, L, B, D);
    hipRoof(ctx, w * 0.29, -h * 0.1, w * 0.18, h * 0.54, L, B, D);
    // 中央门楼高起
    hipRoof(ctx, -w * 0.12, -h * 0.48, w * 0.24, h * 0.62, L, B, D, { tileStep: 1.2 });
    // 前庭柱廊
    ctx.fillStyle = INK.white;
    for (let k = -3; k <= 3; k++) {
      ctx.beginPath();
      ctx.arc(k * w * 0.032, h * 0.2, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    // 前广场铺装
    ctx.strokeStyle = 'rgba(120, 100, 70, 0.4)';
    ctx.lineWidth = 0.3;
    ctx.strokeRect(-w * 0.26, h * 0.26, w * 0.52, h * 0.2);
  },

  // 4. 牌坊门楼（珞珈门 / 弘毅门）：六柱五间冲天牌坊微缩立面 + 描金匾额
  paifang(ctx, w, h) {
    const base = h * 0.32;
    withShadow(ctx, () => {
      ctx.fillStyle = INK.stoneDk;
      ctx.fillRect(-w * 0.48, base, w * 0.96, h * 0.12);
    });
    const cols = 6;
    for (let i = 0; i < cols; i++) {
      const x = -w * 0.44 + (i * w * 0.88) / (cols - 1);
      ctx.fillStyle = INK.stone;
      ctx.fillRect(x - 0.9, -h * 0.34, 1.8, base + h * 0.34);
      ctx.fillStyle = INK.gold;
      ctx.fillRect(x - 1.1, -h * 0.4, 2.2, 1.2);
    }
    for (let i = 0; i < cols - 1; i++) {
      const xa = -w * 0.44 + (i * w * 0.88) / (cols - 1);
      const xb = -w * 0.44 + ((i + 1) * w * 0.88) / (cols - 1);
      const center = i === 2;
      const top = center ? -h * 0.46 : -h * 0.28;
      ctx.fillStyle = '#2F5D86';
      poly(ctx, [[xa - 0.6, top + 2.6], [xa + 1, top], [xb - 1, top], [xb + 0.6, top + 2.6]]);
      ctx.fill();
      ctx.fillStyle = '#1E405F';
      ctx.fillRect(xa + 0.4, top + 2.6, xb - xa - 0.8, 0.8);
      if (center) {
        ctx.fillStyle = INK.goldDk;
        ctx.fillRect(xa + 1.6, top + 4.2, xb - xa - 3.2, 3.2);
        ctx.fillStyle = INK.gold;
        ctx.fillRect(xa + 2, top + 4.6, xb - xa - 4, 2.4);
      }
    }
  },

  // 5. 万林艺术博物馆：银灰悬挑折面巨石
  wanlin(ctx, w, h) {
    const P = [[-w * 0.48, -h * 0.12], [-w * 0.14, -h * 0.46], [w * 0.47, -h * 0.26], [w * 0.34, h * 0.44], [-w * 0.36, h * 0.36]];
    withShadow(ctx, () => {
      poly(ctx, P);
      ctx.fillStyle = '#B9BDBA';
      ctx.fill();
    }, 3, 3.2, 3.6);
    const C = [w * 0.04, -h * 0.02];
    const shades = ['#DADDD8', '#C4C8C3', '#9EA39F', '#868B87', '#B0B5B0'];
    for (let k = 0; k < P.length; k++) {
      poly(ctx, [P[k], P[(k + 1) % P.length], C]);
      ctx.fillStyle = shades[k];
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40, 44, 42, 0.6)';
    ctx.lineWidth = 0.4;
    poly(ctx, P);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    for (const p of P) {
      ctx.moveTo(...C);
      ctx.lineTo(...p);
    }
    ctx.stroke();
    // 玻璃底层
    ctx.fillStyle = 'rgba(120, 160, 170, 0.55)';
    ctx.fillRect(-w * 0.2, h * 0.36, w * 0.44, h * 0.08);
  },

  // 6. 图书馆合院：围合天井 + 暖光阅览天窗格栅 + 南入口台阶广场
  grand_library(ctx, w, h) {
    const x0 = -w * 0.46;
    const y0 = -h * 0.42;
    const W = w * 0.92;
    const H = h * 0.74;
    withShadow(ctx, () => {
      ctx.fillStyle = INK.wall;
      ctx.fillRect(x0, y0, W, H);
    });
    flatRoof(ctx, [[x0, y0], [x0 + W, y0], [x0 + W, y0 + H], [x0, y0 + H]], '#D8CDB5', {
      units: [[x0 + 2, y0 + 2, 3, 2], [x0 + W - 6, y0 + 2.5, 3.5, 2]],
    });
    // 中央天井 + 天窗格栅
    const iw = W * 0.46;
    const ih = H * 0.46;
    ctx.fillStyle = INK.amber;
    ctx.fillRect(-iw / 2, y0 + H / 2 - ih / 2, iw, ih);
    ctx.strokeStyle = 'rgba(120, 80, 30, 0.55)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    for (let x = -iw / 2 + 2; x < iw / 2; x += 2) {
      ctx.moveTo(x, y0 + H / 2 - ih / 2);
      ctx.lineTo(x, y0 + H / 2 + ih / 2);
    }
    for (let y = y0 + H / 2 - ih / 2 + 2; y < y0 + H / 2 + ih / 2; y += 2) {
      ctx.moveTo(-iw / 2, y);
      ctx.lineTo(iw / 2, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(30, 30, 24, 0.6)';
    ctx.lineWidth = 0.4;
    ctx.strokeRect(-iw / 2, y0 + H / 2 - ih / 2, iw, ih);
    // 南入口台阶广场
    ctx.fillStyle = INK.paving;
    ctx.fillRect(-w * 0.2, y0 + H, w * 0.4, h * 0.16);
    ctx.strokeStyle = 'rgba(110, 92, 60, 0.5)';
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    for (let y = y0 + H + 1; y < y0 + H + h * 0.16; y += 1) {
      ctx.moveTo(-w * 0.2, y);
      ctx.lineTo(w * 0.2, y);
    }
    ctx.stroke();
  },

  // 7. 教学合院（工教一 / 新珈楼）：灰瓦平顶围合 + 内院绿植
  teach_court(ctx, w, h) {
    const x0 = -w * 0.46;
    const y0 = -h * 0.42;
    const W = w * 0.92;
    const H = h * 0.84;
    withShadow(ctx, () => {
      ctx.fillStyle = INK.grey;
      ctx.fillRect(x0, y0, W, H);
    });
    flatRoof(ctx, [[x0, y0], [x0 + W, y0], [x0 + W, y0 + H], [x0, y0 + H]], '#A7AAA2', {
      units: [[x0 + 3, y0 + 2, 4, 2.4], [x0 + W - 8, y0 + H - 5, 4, 2.4]],
    });
    const iw = W * 0.5;
    const ih = H * 0.44;
    ctx.fillStyle = INK.grass;
    ctx.fillRect(-iw / 2, -ih / 2 + y0 + H / 2, iw, ih);
    tree(ctx, -iw * 0.2, y0 + H / 2, Math.min(iw, ih) * 0.22, CANOPY_TONES[1]);
    tree(ctx, iw * 0.22, y0 + H / 2 + 1, Math.min(iw, ih) * 0.18, CANOPY_TONES[2]);
    ctx.strokeStyle = 'rgba(30,30,24,0.55)';
    ctx.lineWidth = 0.4;
    ctx.strokeRect(-iw / 2, -ih / 2 + y0 + H / 2, iw, ih);
    // 玻璃连廊
    ctx.fillStyle = INK.glass;
    ctx.fillRect(x0 + W * 0.1, y0 + H - 2, W * 0.8, 1.2);
  },

  // 8. 现代教学/科研楼群（L 形平顶 + 玻璃采光带）
  wing_l(ctx, w, h) {
    const A = [[-w * 0.46, -h * 0.42], [w * 0.46, -h * 0.42], [w * 0.46, -h * 0.02], [-w * 0.12, -h * 0.02], [-w * 0.12, h * 0.42], [-w * 0.46, h * 0.42]];
    withShadow(ctx, () => {
      poly(ctx, A);
      ctx.fillStyle = '#BFB7A6';
      ctx.fill();
    });
    flatRoof(ctx, A, '#CFC7B5', { units: [[w * 0.2, -h * 0.32, 4, 2.4], [-w * 0.38, h * 0.18, 3, 3]] });
    ctx.fillStyle = INK.glass;
    ctx.fillRect(-w * 0.42, -h * 0.24, w * 0.84, 1.1);
    ctx.fillRect(-w * 0.32, -h * 0.02, 1.1, h * 0.4);
    // 附属小楼
    withShadow(ctx, () => {
      ctx.fillStyle = '#C9C1AF';
      ctx.fillRect(w * 0.06, h * 0.12, w * 0.36, h * 0.28);
    });
    flatRoof(ctx, [[w * 0.06, h * 0.12], [w * 0.42, h * 0.12], [w * 0.42, h * 0.4], [w * 0.06, h * 0.4]], '#D6CFBE');
  },

  // 9. 宿舍 + 食堂组团：平行板楼双坡顶 + 平顶食堂
  dorm_blocks(ctx, w, h) {
    const rows = 3;
    const slabH = h * 0.16;
    for (let r = 0; r < rows; r++) {
      const y = -h * 0.44 + r * (slabH + h * 0.1);
      const x = -w * 0.46 + (r % 2) * w * 0.04;
      withShadow(ctx, () => {
        ctx.fillStyle = INK.terracottaDk;
        ctx.fillRect(x, y, w * 0.54, slabH);
      }, 1.6, 1.6, 2);
      gableRoof(ctx, x, y, w * 0.54, slabH, INK.terracottaLt, INK.terracotta);
    }
    // 食堂（平顶 + 天窗）
    const cx = w * 0.14;
    const cy = -h * 0.42;
    withShadow(ctx, () => {
      ctx.fillStyle = INK.wall;
      ctx.fillRect(cx, cy, w * 0.32, h * 0.84);
    });
    flatRoof(ctx, [[cx, cy], [cx + w * 0.32, cy], [cx + w * 0.32, cy + h * 0.84], [cx, cy + h * 0.84]], '#D3C8B0');
    ctx.fillStyle = INK.glass;
    for (let k = 0; k < 3; k++) ctx.fillRect(cx + w * 0.07, cy + h * (0.14 + k * 0.22), w * 0.18, h * 0.08);
    // 组团内绿地
    tree(ctx, -w * 0.4, h * 0.36, 2.4, CANOPY_TONES[0]);
    tree(ctx, -w * 0.06, h * 0.38, 2.1, CANOPY_TONES[2]);
  },

  // 10. 标准田径场：砖红 8 道跑道 + 条纹草坪 + 西侧主席台雨棚
  stadium(ctx, w, h) {
    const tw = w * 0.86;
    const th = h * 0.92;
    const R = th / 2;
    withShadow(ctx, () => {
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -th / 2, tw, th, R);
      ctx.fillStyle = INK.track;
      ctx.fill();
    }, 1.5, 1.5, 1.8);
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.75)';
    ctx.lineWidth = 0.22;
    for (let k = 1; k <= 7; k++) {
      const o = k * (R * 0.32) / 8;
      ctx.beginPath();
      ctx.roundRect(-tw / 2 + o, -th / 2 + o, tw - 2 * o, th - 2 * o, Math.max(0.1, R - o));
      ctx.stroke();
    }
    const gi = R * 0.34;
    const gx = -tw / 2 + gi;
    const gy = -th / 2 + gi;
    const gw = tw - 2 * gi;
    const gh = th - 2 * gi;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, Math.max(0.1, R - gi));
    ctx.clip();
    const stripes = 10;
    for (let s = 0; s < stripes; s++) {
      ctx.fillStyle = s % 2 ? INK.grass : INK.grassDk;
      ctx.fillRect(gx + (s * gw) / stripes, gy, gw / stripes + 0.2, gh);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 0.3;
    ctx.strokeRect(-gw * 0.32, -gh * 0.38, gw * 0.64, gh * 0.76);
    ctx.beginPath();
    ctx.moveTo(0, -gh * 0.38);
    ctx.lineTo(0, gh * 0.38);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, gh * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // 西侧主席台雨棚
    withShadow(ctx, () => {
      ctx.fillStyle = '#EDE6D6';
      ctx.fillRect(-w * 0.5, -h * 0.2, w * 0.06, h * 0.4);
    });
    ctx.strokeStyle = 'rgba(40,40,30,0.5)';
    ctx.lineWidth = 0.3;
    ctx.strokeRect(-w * 0.5, -h * 0.2, w * 0.06, h * 0.4);
  },

  // 11. 鲲鹏广场：同心铺装 + 放射纹 + 中央雕塑 + 环形树阵
  plaza_circle(ctx, w, h) {
    const R = Math.min(w, h) * 0.46;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = INK.paving;
    ctx.fill();
    ctx.strokeStyle = INK.pavingDk;
    ctx.lineWidth = 0.4;
    for (const f of [0.95, 0.7, 0.42]) {
      ctx.beginPath();
      ctx.arc(0, 0, R * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      ctx.moveTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42);
      ctx.lineTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95);
    }
    ctx.stroke();
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5 + 0.3;
      tree(ctx, Math.cos(a) * R * 0.82, Math.sin(a) * R * 0.82, R * 0.1, CANOPY_TONES[k % 3]);
    }
    withShadow(ctx, () => {
      ctx.fillStyle = INK.stone;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }, 1.2, 1, 1.4);
    ctx.fillStyle = INK.goldDk;
    poly(ctx, [[-R * 0.12, R * 0.02], [0, -R * 0.12], [R * 0.12, R * 0.02], [0, -R * 0.03]]);
    ctx.fill();
  },

  // 12. 工学部体育馆（拔河楼）：筒拱屋面 + 肋拱
  arch_hall(ctx, w, h) {
    const x0 = -w * 0.44;
    const y0 = -h * 0.4;
    const W = w * 0.88;
    const H = h * 0.8;
    withShadow(ctx, () => {
      ctx.fillStyle = '#A9B3B0';
      ctx.fillRect(x0, y0, W, H);
    });
    const g = ctx.createLinearGradient(0, y0, 0, y0 + H);
    g.addColorStop(0, '#E2E6E2');
    g.addColorStop(0.45, '#BCC5C2');
    g.addColorStop(1, '#7E8987');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, W, H);
    ctx.strokeStyle = 'rgba(40, 50, 48, 0.5)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    for (let x = x0 + 3; x < x0 + W; x += 3) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + H);
    }
    ctx.stroke();
    ctx.lineWidth = 0.45;
    ctx.strokeRect(x0, y0, W, H);
    ctx.fillStyle = INK.paving;
    ctx.fillRect(-w * 0.18, y0 + H, w * 0.36, h * 0.1);
  },

  // 13. 网安基地共享图书馆：竹简卷舒波浪屋面 + 竖向百叶
  bamboo_library(ctx, w, h) {
    const slats = 13;
    const sw = (w * 0.92) / slats;
    withShadow(ctx, () => {
      ctx.fillStyle = '#B9A77E';
      ctx.beginPath();
      ctx.roundRect(-w * 0.46, -h * 0.4, w * 0.92, h * 0.8, h * 0.18);
      ctx.fill();
    }, 2.6, 3, 3.4);
    for (let i = 0; i < slats; i++) {
      const x = -w * 0.46 + i * sw;
      const wave = Math.sin((i / (slats - 1)) * Math.PI * 2) * h * 0.06;
      const lit = 0.5 + 0.5 * Math.cos((i / slats) * Math.PI * 2);
      ctx.fillStyle = lit > 0.5 ? '#D9C79A' : '#B9A370';
      ctx.beginPath();
      ctx.roundRect(x + 0.3, -h * 0.38 + wave, sw - 0.6, h * 0.76 - wave * 0.6, sw * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 70, 30, 0.45)';
      ctx.lineWidth = 0.25;
      ctx.beginPath();
      ctx.moveTo(x + sw / 2, -h * 0.34 + wave);
      ctx.lineTo(x + sw / 2, h * 0.34);
      ctx.stroke();
    }
    // 编绳（竹简串联）
    ctx.strokeStyle = INK.cinnabar;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, -h * 0.14);
    ctx.lineTo(w * 0.46, -h * 0.14);
    ctx.moveTo(-w * 0.46, h * 0.16);
    ctx.lineTo(w * 0.46, h * 0.16);
    ctx.stroke();
  },

  // 14. 时尚圆堡公寓：双环土楼 + 放射瓦垄 + 内院天井
  tulou(ctx, w, h) {
    const rings = [[-w * 0.16, -h * 0.1, Math.min(w, h) * 0.3], [w * 0.2, h * 0.16, Math.min(w, h) * 0.24]];
    for (const [cx, cy, R] of rings) {
      withShadow(ctx, () => {
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fillStyle = INK.terracottaDk;
        ctx.fill();
      });
      const seg = 36;
      for (let k = 0; k < seg; k++) {
        const a0 = (k / seg) * Math.PI * 2;
        const a1 = ((k + 1) / seg) * Math.PI * 2;
        const lit = 0.5 + 0.5 * Math.cos((a0 + a1) / 2 + Math.PI * 0.75);
        ctx.beginPath();
        ctx.arc(cx, cy, R, a0, a1);
        ctx.arc(cx, cy, R * 0.56, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = lit > 0.6 ? INK.terracottaLt : lit > 0.3 ? INK.terracotta : INK.terracottaDk;
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(40, 20, 10, 0.4)';
      ctx.lineWidth = 0.25;
      ctx.beginPath();
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        ctx.moveTo(cx + Math.cos(a) * R * 0.56, cy + Math.sin(a) * R * 0.56);
        ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.54, 0, Math.PI * 2);
      ctx.fillStyle = INK.grass;
      ctx.fill();
      tree(ctx, cx, cy, R * 0.18, CANOPY_TONES[1]);
      ctx.strokeStyle = 'rgba(30, 20, 10, 0.6)';
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
    }
  },

  // 15. 凌波门栈桥：亲水木栈道 + 白色灯柱 + 围合泳池框 + 浪花
  pier(ctx, w, h) {
    ctx.strokeStyle = 'rgba(250, 250, 245, 0.7)';
    ctx.lineWidth = 0.4;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(-w * 0.2 + k * 6, h * 0.1 + (k % 2) * 4, 2.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    const path = [[-w * 0.36, h * 0.38], [w * 0.12, -h * 0.3], [w * 0.42, -h * 0.08], [w * 0.16, h * 0.22]];
    withShadow(ctx, () => {
      ctx.strokeStyle = INK.timber;
      ctx.lineWidth = 3.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.stroke();
    }, 1.2, 1.2, 1.6);
    ctx.strokeStyle = '#B48A5E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    path.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.stroke();
    // 木纹
    ctx.strokeStyle = 'rgba(80, 50, 20, 0.5)';
    ctx.lineWidth = 0.2;
    for (let s = 0; s < path.length - 1; s++) {
      const [ax, ay] = path[s];
      const [bx, by] = path[s + 1];
      const L = Math.hypot(bx - ax, by - ay);
      const nx = -(by - ay) / L;
      const ny = (bx - ax) / L;
      ctx.beginPath();
      for (let t = 0; t < L; t += 0.9) {
        const px = ax + ((bx - ax) * t) / L;
        const py = ay + ((by - ay) * t) / L;
        ctx.moveTo(px - nx * 1.1, py - ny * 1.1);
        ctx.lineTo(px + nx * 1.1, py + ny * 1.1);
      }
      ctx.stroke();
    }
    // 白色灯柱
    ctx.fillStyle = INK.white;
    for (const [x, y] of path) {
      ctx.beginPath();
      ctx.arc(x, y, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // 围合泳池框
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 0.5;
    ctx.setLineDash([1.2, 0.8]);
    ctx.strokeRect(w * 0.12, -h * 0.26, w * 0.24, h * 0.36);
    ctx.setLineDash([]);
  },

  // 16. 星湖亭：湖心八角小亭 + 九曲桥 + 实验楼
  star_pavilion(ctx, w, h) {
    // 实验楼（北侧）
    withShadow(ctx, () => {
      ctx.fillStyle = '#C6BEAD';
      ctx.fillRect(-w * 0.44, -h * 0.44, w * 0.88, h * 0.26);
    });
    flatRoof(ctx, [[-w * 0.44, -h * 0.44], [w * 0.44, -h * 0.44], [w * 0.44, -h * 0.18], [-w * 0.44, -h * 0.18]], '#D2CABA', {
      units: [[-w * 0.3, -h * 0.38, 3, 2]],
    });
    // 九曲桥
    ctx.strokeStyle = '#E8E0CC';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, h * 0.38);
    ctx.lineTo(-w * 0.2, h * 0.24);
    ctx.lineTo(-w * 0.12, h * 0.32);
    ctx.lineTo(0, h * 0.14);
    ctx.stroke();
    // 八角亭
    const R = Math.min(w, h) * 0.13;
    withShadow(ctx, () => {
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + Math.PI / 8;
        const px = Math.cos(a) * R;
        const py = h * 0.1 + Math.sin(a) * R;
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = INK.cinnabar;
      ctx.fill();
    }, 1.2, 1.2, 1.4);
    ctx.fillStyle = INK.roofGreenLt;
    ctx.beginPath();
    ctx.arc(0, h * 0.1, R * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK.gold;
    ctx.beginPath();
    ctx.arc(0, h * 0.1, R * 0.18, 0, Math.PI * 2);
    ctx.fill();
  },

  // ---- 植被、交通与市政 ----
  sakura_grove(ctx, w, h) {
    const pts = [[-0.3, -0.1, 0.32], [0.15, -0.22, 0.28], [0.25, 0.15, 0.3], [-0.12, 0.22, 0.26]];
    for (const [px, py, r] of pts) tree(ctx, px * w, py * h, r * Math.min(w, h), SAKURA_TONES);
    ctx.fillStyle = 'rgba(236, 190, 200, 0.9)';
    for (let k = 0; k < 8; k++) {
      ctx.beginPath();
      ctx.arc(Math.sin(k * 2.3) * w * 0.42, Math.cos(k * 1.7) * h * 0.4, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  camphor_forest(ctx, w, h) {
    const pts = [[-0.28, -0.15, 0.3, 0], [0.12, -0.22, 0.3, 1], [0.28, 0.12, 0.28, 2], [-0.1, 0.2, 0.3, 1], [0.02, -0.02, 0.24, 0]];
    for (const [px, py, r, t] of pts) tree(ctx, px * w, py * h, r * Math.min(w, h), CANOPY_TONES[t]);
  },
  shuttle_bus(ctx, w, h) {
    // 朝向 +x：象牙白车顶 + 琉璃绿腰线
    withShadow(ctx, () => {
      ctx.fillStyle = INK.white;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.35);
      ctx.fill();
    }, 1, 0.8, 1);
    ctx.fillStyle = INK.roofGreen;
    ctx.fillRect(-w / 2 + 0.5, -h / 2, w - 1, h * 0.16);
    ctx.fillRect(-w / 2 + 0.5, h / 2 - h * 0.16, w - 1, h * 0.16);
    ctx.fillStyle = '#5E7F86';
    ctx.fillRect(w * 0.32, -h * 0.32, w * 0.12, h * 0.64);
    ctx.strokeStyle = 'rgba(40,40,30,0.6)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.35);
    ctx.stroke();
    ctx.fillStyle = INK.amber;
    ctx.fillRect(-w * 0.1, -h * 0.12, w * 0.2, h * 0.24);
  },
  urban_block(ctx, w, h) {
    ctx.fillStyle = '#D9CDB0';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(120, 100, 70, 0.45)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    for (let d = -w - h; d < w + h; d += 1.6) {
      ctx.moveTo(-w / 2 + d, -h / 2);
      ctx.lineTo(-w / 2 + d + h, h / 2);
    }
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#B8AC93';
    ctx.fillRect(-w * 0.36, -h * 0.32, w * 0.3, h * 0.26);
    ctx.fillRect(w * 0.06, -h * 0.3, w * 0.28, h * 0.34);
    ctx.fillRect(-w * 0.3, h * 0.08, w * 0.5, h * 0.22);
    ctx.strokeStyle = 'rgba(100, 84, 60, 0.6)';
    ctx.lineWidth = 0.35;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
  },
};

/** 地标 → 图元键 */
export function spriteKeyForLandmark(lm) {
  switch (lm.footprint) {
    case 'octagon':
      return 'old_lib';
    case 'arcade_long':
      return 'old_dorm';
    case 'palace_u':
      return lm.id === 'med_main' ? 'palace_white' : 'palace';
    case 'gate_arch':
      return 'paifang';
    case 'wanlin_poly':
      return 'wanlin';
    case 'courtyard':
      return lm.func === 'library' ? 'grand_library' : 'teach_court';
    case 'bamboo_scroll':
      return 'bamboo_library';
    case 'tulou_round':
      return 'tulou';
    case 'stadium':
      return 'stadium';
    case 'plaza_circle':
      return 'plaza_circle';
    case 'lake_pier':
      return 'pier';
    case 'arch_hall':
      return 'arch_hall';
    case 'star_pavilion':
      return 'star_pavilion';
    case 'dorm_blocks':
      return 'dorm_blocks';
    default:
      return 'wing_l';
  }
}

const cache = new Map();

function renderSprite(key, w, h, mode) {
  const padX = w * PAD + 4;
  const padY = h * PAD + 4;
  const cw = Math.ceil((w + padX * 2) * SS);
  const ch = Math.ceil((h + padY * 2) * SS);
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.translate(cw / 2, ch / 2);
  ctx.scale(SS, SS);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const baseKey = key === 'palace_white' ? 'palace' : key;
  const painter = PAINTERS[baseKey] || PAINTERS.wing_l;
  painter(ctx, w, h, key === 'palace_white' ? 'white' : undefined);
  // 松烟碑拓卷：整体压暗并偏冷，保留透明边缘
  if (mode === 'sumi') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(12, 22, 20, 0.42)';
    ctx.fillRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = 'source-over';
  }
  return { cv, dw: w + padX * 2, dh: h + padY * 2 };
}

/**
 * 统一图元贴图入口：地图与图例框共用
 * @param ctx 目标画布上下文
 * @param key 图元键
 * @param cx,cy 屏幕中心
 * @param w,h 世界单位尺寸
 * @param scale 世界单位 → 屏幕像素缩放
 * @param mode 'xuan' | 'sumi'
 */
export function drawSprite(ctx, key, cx, cy, w, h, scale, mode = 'xuan', rotation = 0) {
  const ck = `${key}|${mode}|${w}|${h}`;
  let entry = cache.get(ck);
  if (!entry) {
    entry = renderSprite(key, w, h, mode);
    cache.set(ck, entry);
  }
  const dw = entry.dw * scale;
  const dh = entry.dh * scale;
  if (rotation) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.drawImage(entry.cv, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(entry.cv, cx - dw / 2, cy - dh / 2, dw, dh);
  }
}

export { tree as paintTree };
