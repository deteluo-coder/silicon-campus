/**
 * 2.5D 等距视角（Isometric）活体珞珈校园渲染引擎
 * 特性：
 * - 60fps HiDPI 自研程序化建筑渲染（老斋舍绿瓦、总图幕墙、数智全息穹顶、桂园食堂、九一二操场、东湖凌波门）
 * - 动态昼夜光影、东湖水面波光、樱花飘落粒子、广播冲击波、对话能量连线、立场光环、悬浮中文气泡
 * - 支持鼠标拖拽平移、滚轮缩放、点击选中智能体、镜头平滑跟随
 */

import { GRID_SIZE, LANDMARKS, TIME_THEMES, stanceToColor } from './data.js';

const TILE_W = 58;
const TILE_H = 29;

export class IsoCampusRenderer {
  constructor(canvas, sim, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sim = sim;
    this.callbacks = callbacks;

    this.camera = { x: 0, y: 0, zoom: 1.0, targetZoom: 1.0, followId: null };
    this.dragging = false;
    this.dragMoved = false;
    this.lastPointer = { x: 0, y: 0 };
    this.hoveredAgentId = null;
    this.themeId = 'night';

    // 预生成樱花飘落粒子与装饰树位
    this.petals = Array.from({ length: 46 }, () => this._spawnPetal(true));
    this.trees = this._generateTrees();
    this.lamps = [
      { gx: 6.2, gy: 5.5 },
      { gx: 9.2, gy: 5.5 },
      { gx: 6.2, gy: 9.5 },
      { gx: 9.2, gy: 9.5 },
      { gx: 6.2, gy: 12.2 },
      { gx: 12.4, gy: 12.2 },
      { gx: 8.2, gy: 3.4 },
    ];
    this.agentScreenCache = new Map();

    this._bindEvents();
    this.resize();
    this.centerCamera();
  }

  _spawnPetal(randomY = false) {
    return {
      gx: Math.random() * (GRID_SIZE - 1),
      gy: Math.random() * (GRID_SIZE - 1),
      z: randomY ? Math.random() * 140 : 120 + Math.random() * 50,
      vx: 0.008 + Math.random() * 0.012,
      vy: 0.005 + Math.random() * 0.009,
      vz: -0.22 - Math.random() * 0.25,
      size: 2.2 + Math.random() * 2.4,
      phase: Math.random() * Math.PI * 2,
    };
  }

  _generateTrees() {
    const raw = [
      // 樱花大道（老斋舍周边成排樱花树）
      { gx: 1.4, gy: 2.6, sakura: true },
      { gx: 1.5, gy: 4.8, sakura: true },
      { gx: 3.0, gy: 5.4, sakura: true },
      { gx: 6.9, gy: 3.1, sakura: true },
      { gx: 7.5, gy: 5.1, sakura: true },
      { gx: 8.6, gy: 3.2, sakura: true },
      { gx: 4.4, gy: 7.4, sakura: true },
      { gx: 1.6, gy: 7.8, sakura: true },
      // 校园常规香樟/法桐绿树
      { gx: 9.2, gy: 1.6, sakura: false },
      { gx: 14.3, gy: 3.6, sakura: false },
      { gx: 14.6, gy: 6.2, sakura: false },
      { gx: 1.3, gy: 13.5, sakura: false },
      { gx: 4.4, gy: 14.2, sakura: false },
      { gx: 11.4, gy: 12.9, sakura: false },
      { gx: 13.2, gy: 6.6, sakura: true },
      { gx: 9.6, gy: 7.2, sakura: false },
    ];
    return raw.map((t, i) => ({ ...t, scale: 0.85 + (i % 3) * 0.14 }));
  }

  setTheme(themeId) {
    if (TIME_THEMES[themeId]) {
      this.themeId = themeId;
    }
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, rect.width);
    this.height = Math.max(320, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  centerCamera() {
    const center = this.gridToWorld(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
    this.camera.x = center.x;
    this.camera.y = center.y - 12;
    const fitZoom = Math.min(this.width / 1040, this.height / 610);
    this.camera.zoom = Math.max(0.72, Math.min(1.18, fitZoom));
    this.camera.targetZoom = this.camera.zoom;
    this.camera.followId = null;
  }

  focusAgent(agentId) {
    this.camera.followId = agentId;
    this.camera.targetZoom = Math.max(this.camera.targetZoom, 1.15);
  }

  gridToWorld(gx, gy, z = 0) {
    return {
      x: (gx - gy) * (TILE_W * 0.5),
      y: (gx + gy) * (TILE_H * 0.5) - z,
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.camera.x) * this.camera.zoom + this.width * 0.5,
      y: (wy - this.camera.y) * this.camera.zoom + this.height * 0.52,
    };
  }

  gridToScreen(gx, gy, z = 0) {
    const w = this.gridToWorld(gx, gy, z);
    return this.worldToScreen(w.x, w.y);
  }

  _bindEvents() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (this.dragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        if (Math.hypot(dx, dy) > 3) {
          this.dragMoved = true;
          this.camera.followId = null;
        }
        this.camera.x -= dx / this.camera.zoom;
        this.camera.y -= dy / this.camera.zoom;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        return;
      }

      const hit = this._hitTestAgent(px, py);
      this.hoveredAgentId = hit ? hit.id : null;
      el.style.cursor = hit ? 'pointer' : 'grab';
    });

    el.addEventListener('pointerup', (e) => {
      if (!this.dragMoved) {
        const rect = el.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const hit = this._hitTestAgent(px, py);
        if (hit && this.callbacks.onSelectAgent) {
          this.callbacks.onSelectAgent(hit.id);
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
        const factor = e.deltaY < 0 ? 1.1 : 0.91;
        this.camera.targetZoom = Math.max(0.65, Math.min(1.85, this.camera.targetZoom * factor));
      },
      { passive: false }
    );
  }

  _hitTestAgent(px, py) {
    let best = null;
    let bestDist = 30 * this.camera.zoom;
    for (const agent of this.sim.agents) {
      const pos = this.agentScreenCache.get(agent.id);
      if (!pos) continue;
      const d = Math.hypot(px - pos.x, py - (pos.y - 12 * this.camera.zoom));
      if (d < bestDist) {
        bestDist = d;
        best = agent;
      }
    }
    return best;
  }

  _isWaterTile(gx, gy) {
    return gx >= 14 && gy >= 12 && gx + gy >= 27;
  }

  _isRoadTile(gx, gy) {
    if (this._isWaterTile(gx, gy)) return false;
    // 主干道（樱花大道横轴 + 中央纵轴 + 食堂/工坊支路）
    const mainH = gy === 6 && gx >= 2 && gx <= 15;
    const mainV = gx === 8 && gy >= 2 && gy <= 13;
    const lowerH = gy === 11 && gx >= 5 && gx <= 13;
    const plazaLoop = gx >= 6 && gx <= 9 && gy >= 5 && gy <= 7;
    return mainH || mainV || lowerH || plazaLoop;
  }

  render(nowMs) {
    const ctx = this.ctx;
    const t = nowMs * 0.001;
    const theme = TIME_THEMES[this.themeId] || TIME_THEMES.night;

    // 相机平滑插值
    this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * 0.14;
    if (this.camera.followId) {
      const target = this.sim.agents.find((a) => a.id === this.camera.followId);
      if (target) {
        const w = this.gridToWorld(target.x, target.y, 8);
        this.camera.x += (w.x - this.camera.x) * 0.08;
        this.camera.y += (w.y - this.camera.y) * 0.08;
      }
    }

    // 1. 背景渐变与氛围晕光
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // 轻微环境星点 / 光晕
    const rad = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.45,
      20,
      this.width * 0.5,
      this.height * 0.45,
      this.width * 0.55
    );
    rad.addColorStop(0, theme.ambientGlow);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. 绘制等距地块、道路与东湖水面
    this._drawTerrain(ctx, theme, t);

    // 3. 绘制九一二操场与凌波门水面木栈道（地面贴图类地标）
    for (const lm of LANDMARKS) {
      if (lm.type === 'field') this._drawField912(ctx, lm, theme, t);
      if (lm.type === 'pier') this._drawLingboPier(ctx, lm, theme, t);
    }

    // 4. 事件广播冲击波（地面扩散光环）
    this._drawRipples(ctx, t);

    // 5. 深度排序渲染队列（建筑 + 树木 + 路灯 + 智能体）
    const renderables = [];

    for (const lm of LANDMARKS) {
      if (lm.type !== 'field' && lm.type !== 'pier') {
        renderables.push({
          depth: lm.gx + lm.w * 0.5 + (lm.gy + lm.h * 0.5),
          draw: () => this._drawBuilding(ctx, lm, theme, t),
        });
      }
    }

    for (const tree of this.trees) {
      renderables.push({
        depth: tree.gx + tree.gy,
        draw: () => this._drawTree(ctx, tree, theme, t),
      });
    }

    for (const lamp of this.lamps) {
      renderables.push({
        depth: lamp.gx + lamp.gy,
        draw: () => this._drawLamp(ctx, lamp, theme, t),
      });
    }

    this.agentScreenCache.clear();
    for (const agent of this.sim.agents) {
      renderables.push({
        depth: agent.x + agent.y + 0.12,
        draw: () => this._drawAgent(ctx, agent, theme, t),
      });
    }

    renderables.sort((a, b) => a.depth - b.depth);
    for (const item of renderables) {
      item.draw();
    }

    // 6. 活跃对话能量连线与说服粒子
    this._drawConversations(ctx, t);

    // 7. 飘落的樱花花瓣粒子
    this._drawPetals(ctx, theme, t);

    // 8. 地标铭牌标签
    this._drawLandmarkLabels(ctx);

    // 9. 智能体头顶悬浮中文对话气泡与情绪漂浮数字（最顶层防止遮挡）
    this._drawSpeechBubbles(ctx, t);
    this._drawFloatingEffects(ctx);
  }

  _drawIsoTile(ctx, gx, gy, fill, stroke = null, z = 0) {
    const p0 = this.gridToScreen(gx, gy, z);
    const p1 = this.gridToScreen(gx + 1, gy, z);
    const p2 = this.gridToScreen(gx + 1, gy + 1, z);
    const p3 = this.gridToScreen(gx, gy + 1, z);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }

  _drawTerrain(ctx, theme, t) {
    // 整个校园悬浮底座的厚重边缘（3D 浮岛质感！）
    const edgeDepth = 16 * this.camera.zoom;
    const south = this.gridToScreen(GRID_SIZE, GRID_SIZE);
    const east = this.gridToScreen(GRID_SIZE, 0);
    const west = this.gridToScreen(0, GRID_SIZE);

    ctx.beginPath();
    ctx.moveTo(west.x, west.y);
    ctx.lineTo(south.x, south.y);
    ctx.lineTo(south.x, south.y + edgeDepth);
    ctx.lineTo(west.x, west.y + edgeDepth);
    ctx.closePath();
    ctx.fillStyle = '#0c1424';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(south.x, south.y);
    ctx.lineTo(east.x, east.y);
    ctx.lineTo(east.x, east.y + edgeDepth);
    ctx.lineTo(south.x, south.y + edgeDepth);
    ctx.closePath();
    ctx.fillStyle = '#080e1a';
    ctx.fill();

    // 逐格绘制地表
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        if (this._isWaterTile(gx, gy)) {
          const wave = Math.sin(t * 2.1 + gx * 0.9 + gy * 0.7) * 0.5 + 0.5;
          this._drawIsoTile(
            ctx,
            gx,
            gy,
            wave > 0.55 ? theme.waterB : theme.waterA,
            'rgba(96,165,250,0.16)',
            -2
          );
          // 水面星点波光
          if ((gx * 7 + gy * 13) % 3 === 0) {
            const c = this.gridToScreen(gx + 0.5, gy + 0.5, -2);
            const alpha = 0.15 + 0.35 * Math.abs(Math.sin(t * 2.5 + gx + gy));
            ctx.fillStyle = `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
            ctx.fillRect(c.x - 4 * this.camera.zoom, c.y, 8 * this.camera.zoom, 1.4 * this.camera.zoom);
          }
        } else if (this._isRoadTile(gx, gy)) {
          this._drawIsoTile(ctx, gx, gy, theme.pathFill, theme.pathStroke);
        } else {
          const checker = (gx + gy) % 2 === 0;
          this._drawIsoTile(
            ctx,
            gx,
            gy,
            checker ? theme.grassA : theme.grassB,
            'rgba(255,255,255,0.025)'
          );
        }
      }
    }

    // 中央樱花大道广场装饰圆徽
    const pc = this.gridToScreen(8.0, 6.5, 0.5);
    ctx.save();
    ctx.translate(pc.x, pc.y);
    ctx.scale(1, 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, 32 * this.camera.zoom, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
    ctx.lineWidth = 2 * this.camera.zoom;
    ctx.stroke();
    ctx.restore();
  }

  _drawIsoBox(ctx, gx, gy, w, h, height, colors) {
    const pTop0 = this.gridToScreen(gx, gy, height);
    const pTop1 = this.gridToScreen(gx + w, gy, height);
    const pTop2 = this.gridToScreen(gx + w, gy + h, height);
    const pTop3 = this.gridToScreen(gx, gy + h, height);

    const pBot1 = this.gridToScreen(gx + w, gy, 0);
    const pBot2 = this.gridToScreen(gx + w, gy + h, 0);
    const pBot3 = this.gridToScreen(gx, gy + h, 0);

    // 左侧面（南西面）
    ctx.beginPath();
    ctx.moveTo(pTop3.x, pTop3.y);
    ctx.lineTo(pTop2.x, pTop2.y);
    ctx.lineTo(pBot2.x, pBot2.y);
    ctx.lineTo(pBot3.x, pBot3.y);
    ctx.closePath();
    ctx.fillStyle = colors.left;
    ctx.fill();

    // 右侧面（东南面）
    ctx.beginPath();
    ctx.moveTo(pTop2.x, pTop2.y);
    ctx.lineTo(pTop1.x, pTop1.y);
    ctx.lineTo(pBot1.x, pBot1.y);
    ctx.lineTo(pBot2.x, pBot2.y);
    ctx.closePath();
    ctx.fillStyle = colors.right;
    ctx.fill();

    // 顶面
    ctx.beginPath();
    ctx.moveTo(pTop0.x, pTop0.y);
    ctx.lineTo(pTop1.x, pTop1.y);
    ctx.lineTo(pTop2.x, pTop2.y);
    ctx.lineTo(pTop3.x, pTop3.y);
    ctx.closePath();
    ctx.fillStyle = colors.top;
    ctx.fill();
    if (colors.stroke) {
      ctx.strokeStyle = colors.stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  _drawWindows(ctx, gx, gy, w, h, baseZ, rows, cols, glowAlpha, color = '#fde68a') {
    const zScale = this.camera.zoom;
    ctx.fillStyle = glowAlpha > 0.35 ? color : '#64748b';
    ctx.globalAlpha = Math.max(0.35, glowAlpha);
    // 左立面窗户
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const fx = gx + (c + 0.5) * (w / cols);
        const fy = gy + h;
        const fz = baseZ + r * 11 + 8;
        const pt = this.gridToScreen(fx, fy, fz);
        ctx.fillRect(pt.x - 2.4 * zScale, pt.y - 3.2 * zScale, 4.8 * zScale, 6 * zScale);
      }
    }
    // 右立面窗户
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < Math.max(2, cols - 1); c++) {
        const fx = gx + w;
        const fy = gy + (c + 0.5) * (h / Math.max(2, cols - 1));
        const fz = baseZ + r * 11 + 8;
        const pt = this.gridToScreen(fx, fy, fz);
        ctx.fillRect(pt.x - 2.2 * zScale, pt.y - 3.2 * zScale, 4.4 * zScale, 6 * zScale);
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawBuilding(ctx, lm, theme, t) {
    const { gx, gy, w, h, type } = lm;

    // 地面投影
    const s0 = this.gridToScreen(gx - 0.15, gy + h + 0.15);
    const s1 = this.gridToScreen(gx + w + 0.25, gy + h + 0.25);
    const s2 = this.gridToScreen(gx + w + 0.25, gy - 0.1);
    const s3 = this.gridToScreen(gx - 0.15, gy - 0.1);
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.lineTo(s2.x, s2.y);
    ctx.lineTo(s3.x, s3.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fill();

    if (type === 'sakura_hall') {
      // 老斋舍：米灰石墙 + 标志性双层孔雀绿琉璃瓦屋顶
      this._drawIsoBox(ctx, gx, gy, w, h, 36, {
        top: '#334155',
        left: '#94a3b8',
        right: '#64748b',
        stroke: 'rgba(255,255,255,0.12)',
      });
      this._drawWindows(ctx, gx, gy, w, h, 4, 2, 4, theme.windowGlow, '#fef08a');

      // 一层琉璃瓦檐
      this._drawIsoBox(ctx, gx - 0.2, gy - 0.2, w + 0.4, h + 0.4, 42, {
        top: '#14b8a6',
        left: '#0f766e',
        right: '#115e59',
        stroke: '#5eead4',
      });
      // 二层飞檐小亭
      this._drawIsoBox(ctx, gx + 0.55, gy + 0.35, w - 1.1, h - 0.7, 56, {
        top: '#2dd4bf',
        left: '#0d9488',
        right: '#0f766e',
        stroke: '#99f6e4',
      });
      // 百步梯意象台阶
      for (let i = 0; i < 3; i++) {
        this._drawIsoBox(ctx, gx + 1.0, gy + h + i * 0.28, 1.4, 0.26, 9 - i * 3, {
          top: '#cbd5e1',
          left: '#94a3b8',
          right: '#64748b',
        });
      }
    } else if (type === 'library') {
      // 总图书馆：大气基座 + 玻璃幕墙主楼 + 暖金灯带顶层
      this._drawIsoBox(ctx, gx - 0.1, gy - 0.1, w + 0.2, h + 0.2, 12, {
        top: '#475569',
        left: '#64748b',
        right: '#475569',
      });
      this._drawIsoBox(ctx, gx + 0.15, gy + 0.15, w - 0.3, h - 0.3, 52, {
        top: '#1e293b',
        left: '#334155',
        right: '#1e293b',
        stroke: 'rgba(251, 191, 36, 0.35)',
      });
      this._drawWindows(ctx, gx + 0.15, gy + 0.15, w - 0.3, h - 0.3, 12, 3, 4, theme.windowGlow, '#fde047');
      // 顶层玻璃天窗与光带
      this._drawIsoBox(ctx, gx + 0.7, gy + 0.7, w - 1.4, h - 1.4, 62, {
        top: '#fbbf24',
        left: '#d97706',
        right: '#b45309',
        stroke: '#fef3c7',
      });
    } else if (type === 'canteen') {
      // 桂园食堂：暖木屋顶 + 温馨橙光落地窗 + 袅袅热气
      this._drawIsoBox(ctx, gx, gy, w, h, 30, {
        top: '#9a3412',
        left: '#d97706',
        right: '#b45309',
        stroke: 'rgba(253, 186, 116, 0.35)',
      });
      this._drawWindows(ctx, gx, gy, w, h, 4, 2, 3, Math.max(0.6, theme.windowGlow), '#ffedd5');
      this._drawIsoBox(ctx, gx - 0.15, gy - 0.15, w + 0.3, h + 0.3, 35, {
        top: '#ea580c',
        left: '#c2410c',
        right: '#9a3412',
        stroke: '#fdba74',
      });
      // 烟火热气粒子
      const topCenter = this.gridToScreen(gx + w * 0.5, gy + h * 0.5, 42);
      for (let i = 0; i < 3; i++) {
        const phase = (t * 0.65 + i * 0.33) % 1;
        ctx.beginPath();
        ctx.arc(
          topCenter.x + Math.sin(t * 2 + i) * 5 * this.camera.zoom,
          topCenter.y - phase * 22 * this.camera.zoom,
          (3 + phase * 4) * this.camera.zoom,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = `rgba(255, 237, 213, ${(0.28 * (1 - phase)).toFixed(2)})`;
        ctx.fill();
      }
    } else if (type === 'cyber_lab') {
      // 数智与网安工坊：深色科技建筑 + 发光青蓝半透明穹顶 + 旋转全息光环
      this._drawIsoBox(ctx, gx, gy, w, h, 30, {
        top: '#0f172a',
        left: '#1e293b',
        right: '#0f172a',
        stroke: '#38bdf8',
      });
      this._drawWindows(ctx, gx, gy, w, h, 5, 2, 3, 0.95, '#38bdf8');

      const domeCenter = this.gridToScreen(gx + w * 0.5, gy + h * 0.5, 34);
      const r = 24 * this.camera.zoom;
      const domeGrad = ctx.createRadialGradient(
        domeCenter.x - r * 0.25,
        domeCenter.y - r * 0.35,
        2,
        domeCenter.x,
        domeCenter.y,
        r
      );
      domeGrad.addColorStop(0, 'rgba(125, 211, 252, 0.85)');
      domeGrad.addColorStop(0.65, 'rgba(14, 165, 233, 0.42)');
      domeGrad.addColorStop(1, 'rgba(15, 23, 42, 0.15)');

      ctx.beginPath();
      ctx.arc(domeCenter.x, domeCenter.y, r, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = domeGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.75)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // 旋转全息数据环
      ctx.save();
      ctx.translate(domeCenter.x, domeCenter.y - 10 * this.camera.zoom);
      ctx.scale(1, 0.38);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, t * 1.2, t * 1.2 + Math.PI * 1.35);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2 * this.camera.zoom;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawField912(ctx, lm, theme, t) {
    const { gx, gy, w, h } = lm;
    // 外圈红塑胶跑道
    this._drawIsoBox(ctx, gx, gy, w, h, 2, {
      top: '#9f3a3a',
      left: '#7f2d2d',
      right: '#692323',
      stroke: 'rgba(255,255,255,0.22)',
    });
    // 内圈绿茵草皮
    this._drawIsoBox(ctx, gx + 0.42, gy + 0.35, w - 0.84, h - 0.7, 2.6, {
      top: '#15803d',
      left: '#166534',
      right: '#14532d',
      stroke: 'rgba(255,255,255,0.45)',
    });
    // 中线
    const m1 = this.gridToScreen(gx + w * 0.5, gy + 0.35, 3);
    const m2 = this.gridToScreen(gx + w * 0.5, gy + h - 0.35, 3);
    ctx.beginPath();
    ctx.moveTo(m1.x, m1.y);
    ctx.lineTo(m2.x, m2.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 两盏球场高杆灯
    if (theme.lampAlpha > 0.2) {
      for (const corner of [
        { x: gx + 0.1, y: gy + 0.1 },
        { x: gx + w - 0.1, y: gy + 0.1 },
      ]) {
        const base = this.gridToScreen(corner.x, corner.y, 2);
        const top = this.gridToScreen(corner.x, corner.y, 32);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.lineTo(top.x, top.y);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.8 * this.camera.zoom;
        ctx.stroke();

        const glow = ctx.createRadialGradient(top.x, top.y, 1, top.x, top.y, 24 * this.camera.zoom);
        glow.addColorStop(0, `rgba(254, 249, 195, ${(0.8 * theme.lampAlpha).toFixed(2)})`);
        glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(top.x, top.y, 24 * this.camera.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawLingboPier(ctx, lm, theme, t) {
    const { gx, gy } = lm;
    // 延伸入东湖的木栈道（标志性凌波门栈桥）
    this._drawIsoBox(ctx, gx - 0.3, gy + 0.5, 2.2, 0.72, 4, {
      top: '#926c4b',
      left: '#6e4e35',
      right: '#543b27',
      stroke: 'rgba(253, 230, 138, 0.28)',
    });
    // 横向观湖平台
    this._drawIsoBox(ctx, gx + 1.4, gy - 0.1, 0.85, 2.0, 4.2, {
      top: '#a07855',
      left: '#6e4e35',
      right: '#543b27',
      stroke: 'rgba(253, 230, 138, 0.3)',
    });
    // 观湖小灯柱
    const lamp = this.gridToScreen(gx + 1.8, gy + 0.9, 14);
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.4);
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 4 * this.camera.zoom, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(147, 197, 253, ${(0.9 * pulse).toFixed(2)})`;
    ctx.fill();
  }

  _drawTree(ctx, tree, theme, t) {
    const base = this.gridToScreen(tree.gx, tree.gy, 0);
    const z = this.camera.zoom * tree.scale;
    const sway = Math.sin(t * 1.4 + tree.gx * 2) * 1.8 * z;

    // 树影
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + 2 * z, 11 * z, 5.5 * z, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();

    // 树干
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(base.x - 2 * z, base.y - 14 * z, 4 * z, 15 * z);

    // 树冠（樱花树为柔和多层粉樱，香樟为深绿）
    const colors = tree.sakura
      ? ['#db2777', '#f472b6', '#fbcfe8']
      : ['#14532d', '#15803d', '#22c55e'];

    const puffs = [
      { ox: -6, oy: -18, r: 8.5, c: colors[0] },
      { ox: 6, oy: -17, r: 8.0, c: colors[0] },
      { ox: 0, oy: -24, r: 9.5, c: colors[1] },
      { ox: -2, oy: -26, r: 5.5, c: colors[2] },
    ];
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(base.x + p.ox * z + sway, base.y + p.oy * z, p.r * z, 0, Math.PI * 2);
      ctx.fillStyle = p.c;
      ctx.fill();
    }
  }

  _drawLamp(ctx, lamp, theme, t) {
    const base = this.gridToScreen(lamp.gx, lamp.gy, 0);
    const top = this.gridToScreen(lamp.gx, lamp.gy, 22);
    const z = this.camera.zoom;

    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.6 * z;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(top.x, top.y, 2.5 * z, 0, Math.PI * 2);
    ctx.fillStyle = theme.lampAlpha > 0.25 ? '#fef08a' : '#94a3b8';
    ctx.fill();

    if (theme.lampAlpha > 0.2) {
      const flicker = 0.94 + 0.06 * Math.sin(t * 3 + lamp.gx);
      const glow = ctx.createRadialGradient(top.x, top.y, 1, top.x, top.y, 22 * z);
      glow.addColorStop(0, `rgba(253, 224, 71, ${(0.34 * theme.lampAlpha * flicker).toFixed(2)})`);
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(top.x, top.y, 22 * z, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawAgent(ctx, agent, theme, t) {
    const pos = this.gridToScreen(agent.x, agent.y, 0);
    this.agentScreenCache.set(agent.id, pos);

    const z = this.camera.zoom;
    const isMoving = agent.state === 'moving';
    const isTalking = agent.state === 'talking';
    const isSelected = this.sim.selectedAgentId === agent.id;
    const isHovered = this.hoveredAgentId === agent.id;

    const bob = isMoving ? Math.abs(Math.sin(t * 10 + agent.animSeed)) * 3.5 * z : Math.sin(t * 2.5 + agent.animSeed) * 1.1 * z;
    const stanceCol = stanceToColor(agent.stance);

    // 1. 脚下立场脉冲光环
    const ringRadius = (isSelected ? 15 : 11.5) * z;
    const pulse = 1 + Math.sin(t * 3.5 + agent.animSeed) * 0.08;
    ctx.save();
    ctx.translate(pos.x, pos.y + 1 * z);
    ctx.scale(1, 0.52);

    // 投影
    ctx.beginPath();
    ctx.arc(0, 2, 9 * z, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();

    // 立场圆环
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = stanceCol;
    ctx.lineWidth = (isSelected || isHovered ? 3.2 : 2) * z;
    ctx.stroke();

    if (isSelected) {
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius * 1.45, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5 * z;
      ctx.setLineDash([4 * z, 4 * z]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // 2. 精致 2.5D 小人身体（双腿 + 外套躯干 + 头部 + 发型 + 眼神方向）
    const legSwing = isMoving ? Math.sin(t * 10 + agent.animSeed) * 2.8 * z : 0;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(pos.x - 3.6 * z, pos.y - 6 * z + legSwing * 0.4, 2.8 * z, 6.5 * z);
    ctx.fillRect(pos.x + 0.8 * z, pos.y - 6 * z - legSwing * 0.4, 2.8 * z, 6.5 * z);

    // 躯干（圆角外套）
    const bodyY = pos.y - 17 * z - bob;
    ctx.beginPath();
    ctx.roundRect(pos.x - 5.8 * z, bodyY, 11.6 * z, 12.2 * z, 4.5 * z);
    ctx.fillStyle = agent.shirtColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 头部
    const headY = bodyY - 5.2 * z;
    ctx.beginPath();
    ctx.arc(pos.x, headY, 6.2 * z, 0, Math.PI * 2);
    ctx.fillStyle = '#fde4cf';
    ctx.fill();

    // 头发帽檐
    ctx.beginPath();
    ctx.arc(pos.x, headY - 1.2 * z, 6.3 * z, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fillStyle = agent.hairColor;
    ctx.fill();

    // 眼睛
    const faceOffset = (agent.facing >= 0 ? 1.4 : -1.4) * z;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(pos.x - 1.5 * z + faceOffset, headY + 0.6 * z, 0.95 * z, 0, Math.PI * 2);
    ctx.arc(pos.x + 2.0 * z + faceOffset, headY + 0.6 * z, 0.95 * z, 0, Math.PI * 2);
    ctx.fill();

    // 3. 角色名牌（底部胶囊）
    const fontSize = Math.max(9, Math.round(10.5 * z));
    ctx.font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const nameW = ctx.measureText(agent.name).width + 12 * z;
    const tagY = pos.y + 9 * z;

    ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.92)' : 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(pos.x - nameW * 0.5, tagY, nameW, 15 * z, 7 * z);
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#e0f2fe' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.fillStyle = isSelected ? '#082f49' : '#f1f5f9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(agent.name, pos.x, tagY + 7.8 * z);

    // 正在思考/调用真实大模型时的旋转状态指示点
    if (agent.thinking || isTalking) {
      const dotY = headY - 11 * z;
      ctx.beginPath();
      ctx.arc(pos.x, dotY, 3 * z, 0, Math.PI * 2);
      ctx.fillStyle = agent.thinking ? '#38bdf8' : stanceCol;
      ctx.fill();
    }
  }

  _drawRipples(ctx, t) {
    const now = performance.now();
    for (const r of this.sim.ripples) {
      const progress = (now - r.createdAt) / r.duration;
      if (progress < 0 || progress > 1) continue;
      const center = this.gridToScreen(r.gx, r.gy, 2);
      const radius = (25 + progress * 380) * this.camera.zoom;
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.scale(1, 0.52);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - progress) * 0.78;
      ctx.lineWidth = (4.5 - progress * 3) * this.camera.zoom;
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  _drawConversations(ctx, t) {
    const now = performance.now();
    for (const conv of this.sim.activeConversations) {
      if (now > conv.expiresAt) continue;
      const a = this.agentScreenCache.get(conv.speakerId);
      const b = this.agentScreenCache.get(conv.listenerId);
      if (!a || !b) continue;

      const z = this.camera.zoom;
      const y1 = a.y - 16 * z;
      const y2 = b.y - 16 * z;
      const mx = (a.x + b.x) * 0.5;
      const my = Math.min(y1, y2) - 24 * z;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, y1);
      ctx.quadraticCurveTo(mx, my, b.x, y2);
      ctx.strokeStyle = conv.color || '#38bdf8';
      ctx.lineWidth = 2 * z;
      ctx.setLineDash([5 * z, 4 * z]);
      ctx.lineDashOffset = -t * 36;
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.setLineDash([]);

      // 沿弧线飞行的观点能量光点
      const u = (t * 1.15) % 1;
      const px = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * mx + u * u * b.x;
      const py = (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * my + u * u * y2;
      ctx.beginPath();
      ctx.arc(px, py, 3.6 * z, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
  }

  _drawPetals(ctx, theme, t) {
    ctx.fillStyle = theme.petalColor;
    for (const p of this.petals) {
      p.gx += p.vx;
      p.gy += p.vy;
      p.z += p.vz;
      if (p.z <= 0 || p.gx > GRID_SIZE || p.gy > GRID_SIZE) {
        Object.assign(p, this._spawnPetal(false));
      }
      const pos = this.gridToScreen(p.gx, p.gy, p.z);
      const flutter = Math.sin(t * 3 + p.phase) * 3;
      ctx.save();
      ctx.translate(pos.x + flutter, pos.y);
      ctx.rotate(t * 1.4 + p.phase);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * this.camera.zoom, p.size * 0.55 * this.camera.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawLandmarkLabels(ctx) {
    const z = this.camera.zoom;
    if (z < 0.7) return;
    ctx.font = `600 ${Math.max(10, Math.round(11 * z))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const lm of LANDMARKS) {
      const topZ = lm.type === 'field' || lm.type === 'pier' ? 14 : 74;
      const pt = this.gridToScreen(lm.gx + lm.w * 0.5, lm.gy + lm.h * 0.5, topZ);
      const text = lm.shortName;
      const tw = ctx.measureText(text).width + 16 * z;
      const th = 19 * z;

      ctx.fillStyle = 'rgba(9, 13, 22, 0.72)';
      ctx.beginPath();
      ctx.roundRect(pt.x - tw * 0.5, pt.y - th * 0.5, tw, th, 9 * z);
      ctx.fill();
      ctx.strokeStyle = lm.accent;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(text, pt.x, pt.y + 0.5);
    }
  }

  _wrapText(ctx, text, maxWidth, maxLines = 2) {
    const lines = [];
    let current = '';
    for (const ch of text) {
      if (ctx.measureText(current + ch).width > maxWidth && current) {
        lines.push(current);
        current = ch;
        if (lines.length >= maxLines - 1) break;
      } else {
        current += ch;
      }
    }
    if (current) {
      let tail = current;
      const consumed = lines.join('').length + current.length;
      if (consumed < text.length) {
        tail = tail.slice(0, Math.max(1, tail.length - 1)) + '…';
      }
      lines.push(tail);
    }
    return lines;
  }

  _drawSpeechBubbles(ctx, t) {
    const now = performance.now();
    const z = this.camera.zoom;
    const fontSize = Math.max(10.5, Math.round(11.5 * Math.min(1.15, z)));
    ctx.font = `500 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;

    // 优先渲染最新说话的最多 3 个气泡，并执行包围盒碰撞避让，防止气泡互相遮挡
    const speakingAgents = this.sim.agents
      .filter((a) => a.bubbleText && now < a.bubbleUntil)
      .sort((a, b) => b.bubbleUntil - a.bubbleUntil)
      .slice(0, 3);

    const placedRects = [];
    const overlaps = (r1, r2) =>
      !(r1.x + r1.w + 8 < r2.x || r2.x + r2.w + 8 < r1.x || r1.y + r1.h + 8 < r2.y || r2.y + r2.h + 8 < r1.y);

    for (const agent of speakingAgents) {
      const pos = this.agentScreenCache.get(agent.id);
      if (!pos) continue;

      const maxW = 178;
      const lines = this._wrapText(ctx, agent.bubbleText, maxW - 18, 2);
      const lineH = fontSize + 4;
      const bw = Math.min(
        maxW,
        Math.max(...lines.map((l) => ctx.measureText(l).width)) + 20
      );
      const bh = lines.length * lineH + 12;

      const bx = Math.max(12, Math.min(this.width - bw - 56, pos.x - bw * 0.5));
      let by = Math.max(66, pos.y - 44 * z - bh);

      // 若与已有气泡重叠，自动向上避让
      let rect = { x: bx, y: by, w: bw, h: bh };
      for (let shift = 0; shift < 3; shift++) {
        if (!placedRects.some((r) => overlaps(rect, r))) break;
        by = Math.max(66, by - (bh + 12));
        rect = { x: bx, y: by, w: bw, h: bh };
      }
      if (placedRects.some((r) => overlaps(rect, r))) continue;
      placedRects.push(rect);

      const fade = Math.min(1, (agent.bubbleUntil - now) / 700);
      const accent = stanceToColor(agent.stance);

      ctx.save();
      ctx.globalAlpha = Math.max(0.15, fade);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 9);
      ctx.fill();

      // 顶部立场色条
      ctx.fillStyle = accent;
      ctx.fillRect(bx + 8, by, bw - 16, 2.2);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 连接细线与小三角（即使气泡向上避让也能一眼看清是谁说的）
      const anchorX = Math.max(bx + 12, Math.min(bx + bw - 12, pos.x));
      if (pos.y - 36 * z - (by + bh) > 10) {
        ctx.beginPath();
        ctx.moveTo(anchorX, by + bh);
        ctx.lineTo(pos.x, pos.y - 34 * z);
        ctx.strokeStyle = `${accent}99`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(anchorX - 5, by + bh);
        ctx.lineTo(anchorX + 5, by + bh);
        ctx.lineTo(anchorX, by + bh + 6);
        ctx.closePath();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fill();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, bx + 10, by + 7 + idx * lineH);
      });
      ctx.restore();
    }
  }

  _drawFloatingEffects(ctx) {
    const now = performance.now();
    ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    for (const fx of this.sim.floatingEffects) {
      const p = (now - fx.createdAt) / fx.duration;
      if (p < 0 || p > 1) continue;
      const pos = this.gridToScreen(fx.gx, fx.gy, 34 + p * 26);
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = fx.color;
      ctx.fillText(fx.text, pos.x, pos.y);
      ctx.restore();
    }
  }
}
