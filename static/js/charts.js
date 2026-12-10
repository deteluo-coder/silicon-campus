/**
 * 学术图志级纯 SVG 数据可视化模块 (charts.js)
 * 自动继承 CSS 变量 (--jade, --ochre, --cinnabar, --ink-main, --ink-muted)，无缝适配宣纸卷与碑拓卷
 */

export function renderDivisionBars(container, divisionBreakdown, isRumor = false, onSelectDivision = null) {
  if (!container) return;
  const proWord = isRumor ? '辟谣' : '赞同';
  const conWord = isRumor ? '轻信' : '反对';

  container.innerHTML = divisionBreakdown
    .map(
      (d) => `
      <div class="div-stat-row" data-div="${d.id}" title="点击将主舆图变焦至${d.name}">
        <div class="div-stat-top">
          <span><b>${d.code}·${d.name}</b> <span class="muted">${d.count}人</span></span>
          <span class="mono" style="font-size:10.5px;">
            <b style="color:var(--jade);">${proWord}${d.proPct}%</b>·<b style="color:var(--cinnabar);">${conWord}${d.conPct}%</b> · 均${d.avg > 0 ? '+' : ''}${d.avg}
          </span>
        </div>
        <div class="div-bar-track">
          <div style="width:${d.proPct}%;background:var(--jade);transition:width 0.35s;"></div>
          <div style="width:${d.neuPct}%;background:var(--ochre);transition:width 0.35s;"></div>
          <div style="width:${d.conPct}%;background:var(--cinnabar);transition:width 0.35s;"></div>
        </div>
      </div>`
    )
    .join('');

  if (onSelectDivision) {
    container.querySelectorAll('.div-stat-row').forEach((row) => {
      row.addEventListener('click', () => onSelectDivision(row.dataset.div));
    });
  }
}

export function renderTrendChart(container, history, isRumor = false) {
  if (!container) return;
  const w = 332;
  const h = 148;
  const pad = { top: 18, right: 12, bottom: 22, left: 28 };
  const pw = w - pad.left - pad.right;
  const ph = h - pad.top - pad.bottom;

  if (!history || !history.length) {
    container.innerHTML = `<div style="padding:22px 10px;text-align:center;color:var(--ink-muted);font-size:11.5px;">钤印投放案卷后，此处实时描绘三阵营演化与干预拐点</div>`;
    return;
  }

  const pts = history.length === 1 ? [history[0], { ...history[0], interventionLabel: null }] : history;
  const maxI = Math.max(1, pts.length - 1);
  const xOf = (i) => pad.left + (i / maxI) * pw;
  const yOf = (v) => pad.top + ph - (Math.max(0, Math.min(100, v)) / 100) * ph;

  const pathOf = (k) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p[k]).toFixed(1)}`).join(' ');
  const areaOf = (k) => `${pathOf(k)} L ${xOf(pts.length - 1).toFixed(1)} ${(pad.top + ph).toFixed(1)} L ${pad.left} ${(pad.top + ph).toFixed(1)} Z`;

  const grids = [0, 50, 100]
    .map((v) => {
      const y = yOf(v).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--rule)" stroke-dasharray="3 3" />
              <text x="${pad.left - 4}" y="${Number(y) + 3}" fill="var(--ink-muted)" font-size="8.5" text-anchor="end">${v}%</text>`;
    })
    .join('');

  const markers = history
    .map((p, i) => {
      if (!p.interventionLabel || i === 0) return '';
      const x = xOf(i).toFixed(1);
      return `<line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + ph}" stroke="var(--cinnabar)" stroke-width="1.3" stroke-dasharray="3 2" />
              <text x="${Math.min(w - 36, Number(x) + 3)}" y="${pad.top + 9}" fill="var(--cinnabar)" font-size="8.5" font-weight="700">「干预」</text>`;
    })
    .join('');

  const last = history[history.length - 1];
  const proText = isRumor ? '理性辟谣' : '赞同';
  const conText = isRumor ? '恐慌轻信' : '反对';

  container.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;">
      ${grids}
      <path d="${areaOf('proPct')}" fill="var(--jade)" fill-opacity="0.13" />
      <path d="${areaOf('conPct')}" fill="var(--cinnabar)" fill-opacity="0.11" />
      <path d="${pathOf('neuPct')}" fill="none" stroke="var(--ochre)" stroke-width="1.3" stroke-dasharray="3 2" />
      <path d="${pathOf('conPct')}" fill="none" stroke="var(--cinnabar)" stroke-width="1.9" />
      <path d="${pathOf('proPct')}" fill="none" stroke="var(--jade)" stroke-width="2.1" />
      ${markers}
      <text x="${pad.left}" y="${h - 5}" fill="var(--ink-muted)" font-size="8.5">T1</text>
      <text x="${w - pad.right}" y="${h - 5}" fill="var(--ink-sub)" font-size="8.5" text-anchor="end">第 ${last.tick} 轮</text>
    </svg>
    <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink-sub);margin-top:4px;">
      <span><b style="color:var(--jade);">${proText} ${last.proPct}%</b></span>
      <span><b style="color:var(--ochre);">观望 ${last.neuPct}%</b></span>
      <span><b style="color:var(--cinnabar);">${conText} ${last.conPct}%</b></span>
      <span class="mono">均分 ${last.avgStance > 0 ? '+' : ''}${last.avgStance}</span>
    </div>`;
}

export function renderLeaderTopology(container, leaders, stances, edges, selectedIdx, onSelectLeader) {
  if (!container) return;
  const w = 332;
  const h = 216;
  const cx = w * 0.5;
  const cy = h * 0.51;
  const rx = 122;
  const ry = 82;

  const pos = leaders.map((_, idx) => {
    const ang = (idx / leaders.length) * Math.PI * 2 - Math.PI * 0.5;
    return {
      x: cx + Math.cos(ang) * rx,
      y: cy + Math.sin(ang) * ry,
    };
  });

  const chords = edges
    .map((e) => {
      const p1 = pos[e.from];
      const p2 = pos[e.to];
      if (!p1 || !p2) return '';
      const stroke = e.delta >= 0 ? 'var(--jade)' : 'var(--cinnabar)';
      const dash = e.channel === 'online' ? 'stroke-dasharray="3 2"' : '';
      return `<path d="M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${cx} ${cy} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}"
        fill="none" stroke="${stroke}" stroke-width="${Math.min(2.6, 0.9 + e.weight * 0.45).toFixed(1)}" opacity="0.58" ${dash} />`;
    })
    .join('');

  const nodes = leaders
    .map((l, idx) => {
      const p = pos[idx];
      const s = stances[idx];
      const col = s >= 0.2 ? 'var(--jade)' : s <= -0.2 ? 'var(--cinnabar)' : 'var(--ochre)';
      const isSel = idx === selectedIdx;
      const lx = cx + (p.x - cx) * 1.19;
      const ly = cy + (p.y - cy) * 1.19;
      return `
        <g class="chord-node" data-idx="${idx}" style="cursor:pointer;">
          ${isSel ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9.5" fill="none" stroke="var(--ink-main)" stroke-width="1.3" stroke-dasharray="2 2" />` : ''}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.5" fill="${col}" />
          <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" fill="${isSel ? 'var(--ink-main)' : 'var(--ink-sub)'}" font-size="8.8" font-weight="${isSel ? '700' : '500'}" text-anchor="middle">${l.name}</text>
        </g>`;
    })
    .join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;">
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="var(--rule)" stroke-dasharray="2 3" />
      ${chords}
      ${nodes}
    </svg>
    <div style="text-align:center;font-size:10.5px;color:var(--ink-muted);">实线为同区当面交锋 · 虚线为校园墙跨区共振 · 点击姓名审阅档案</div>`;

  if (onSelectLeader) {
    container.querySelectorAll('.chord-node').forEach((g) => {
      g.addEventListener('click', () => onSelectLeader(Number(g.dataset.idx)));
    });
  }
}
