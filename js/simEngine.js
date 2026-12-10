/**
 * 硅基微城 · 珞珈沙盒核心仿真状态机 (Simulation Engine)
 * 职责：
 * - 管理 10 位 AI 住民的空间移动、地标漫游、相遇配对、记忆流与立场演化
 * - 管理广播冲击波、对话能量连线、校园墙动态、历史趋势序列与信息传播拓扑边
 * - 解耦 60fps 渲染循环与异步多模型推演轮次，保证真实 API 请求期间画面依然极致流畅
 */

import { AGENTS_CONFIG, GRID_SIZE, LANDMARKS, PRESET_SCENARIOS, stanceToColor } from './data.js';

export class CampusSimulation {
  constructor(llmClient, onUpdate = null) {
    this.llm = llmClient;
    this.onUpdate = onUpdate;

    this.agents = [];
    this.running = false;
    this.busyStep = false;
    this.speed = 1; // 1 | 2 | 3
    this.tickCount = 0;
    this.selectedAgentId = AGENTS_CONFIG[1].id; // 默认聚焦高人气 KOL 苏念樱

    this.currentScenario = PRESET_SCENARIOS[0];
    this.currentEvent = '';
    this.hasInjected = false;

    this.posts = [];
    this.history = [];
    this.edges = [];
    this.interventions = [];
    this.ripples = [];
    this.activeConversations = [];
    this.floatingEffects = [];
    this.directChats = {}; // agentId -> [{ role, text, time }]

    this._stepAccumulator = 0;
    this._resetAgents();
  }

  _findLandmark(id) {
    return LANDMARKS.find((l) => l.id === id) || LANDMARKS[0];
  }

  _randomWalkableNear(landmarkId) {
    const lm = this._findLandmark(landmarkId);
    const gp = lm.gatherPoint;
    let best = null;
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = gp.x + (Math.random() - 0.5) * 3.4;
      const y = gp.y + (Math.random() - 0.5) * 3.0;
      if (!this._isWalkable(x, y)) continue;
      best = { x, y };
      const tooClose = this.agents.some((a) => Math.hypot(a.tx - x, a.ty - y) < 1.05);
      if (!tooClose) return best;
    }
    return best || { x: 8.0, y: 6.5 };
  }

  _isWalkable(x, y) {
    if (x < 1.2 || x > GRID_SIZE - 1.4 || y < 1.2 || y > GRID_SIZE - 1.4) return false;
    // 避开东湖深水区
    if (x >= 14.2 && y >= 12.2 && x + y >= 27.2) return false;
    // 避开建筑实体占地内部
    for (const lm of LANDMARKS) {
      if (lm.type === 'field' || lm.type === 'pier') continue;
      if (x >= lm.gx - 0.15 && x <= lm.gx + lm.w + 0.15 && y >= lm.gy - 0.15 && y <= lm.gy + lm.h + 0.15) {
        return false;
      }
    }
    return true;
  }

  _resetAgents() {
    this.agents = AGENTS_CONFIG.map((cfg, idx) => {
      const start = this._randomWalkableNear(cfg.homePlace);
      return {
        ...cfg,
        x: start.x,
        y: start.y,
        tx: start.x,
        ty: start.y,
        facing: idx % 2 === 0 ? 1 : -1,
        state: 'idle', // 'idle' | 'moving' | 'talking'
        thinking: false,
        stance: 0,
        initialStance: 0,
        thought: '正在珞珈校园日常漫步，等待新的校园议题出现……',
        bubbleText: '',
        bubbleUntil: 0,
        memory: [
          {
            tick: 0,
            kind: 'system',
            text: `来到${this._findLandmark(cfg.homePlace).shortName}，开启今日校园生活。`,
          },
        ],
        persuadedOthers: 0,
        currentPlace: cfg.homePlace,
        idleTimer: 1 + Math.random() * 2.5,
        animSeed: idx * 1.37,
      };
    });
  }

  resetAll() {
    this.running = false;
    this.busyStep = false;
    this.tickCount = 0;
    this.hasInjected = false;
    this.currentEvent = '';
    this.posts = [];
    this.history = [];
    this.edges = [];
    this.interventions = [];
    this.ripples = [];
    this.activeConversations = [];
    this.floatingEffects = [];
    this.directChats = {};
    this._stepAccumulator = 0;
    this._resetAgents();
    this.llm.resetStats();
    this._emit();
  }

  _emit() {
    if (this.onUpdate) this.onUpdate();
  }

  selectAgent(agentId) {
    this.selectedAgentId = agentId;
    this._emit();
  }

  setRunning(flag) {
    this.running = flag;
    this._emit();
  }

  setSpeed(speed) {
    this.speed = speed;
    this._emit();
  }

  addRipple(gx, gy, color = '#38bdf8', duration = 1800) {
    this.ripples.push({ gx, gy, color, createdAt: performance.now(), duration });
    if (this.ripples.length > 10) this.ripples.shift();
  }

  addFloatingEffect(gx, gy, text, color) {
    this.floatingEffects.push({ gx, gy, text, color, createdAt: performance.now(), duration: 2200 });
    if (this.floatingEffects.length > 24) this.floatingEffects.shift();
  }

  getDistributionStats() {
    const n = this.agents.length || 1;
    let pro = 0;
    let neutral = 0;
    let con = 0;
    let sum = 0;
    for (const a of this.agents) {
      sum += a.stance;
      if (a.stance >= 20) pro++;
      else if (a.stance <= -20) con++;
      else neutral++;
    }
    return {
      proCount: pro,
      neutralCount: neutral,
      conCount: con,
      proPct: Math.round((pro / n) * 100),
      neutralPct: Math.round((neutral / n) * 100),
      conPct: Math.round((con / n) * 100),
      avgStance: Math.round(sum / n),
    };
  }

  _recordHistory(interventionLabel = null) {
    const s = this.getDistributionStats();
    this.history.push({
      tick: this.tickCount,
      ...s,
      interventionLabel,
    });
    if (this.history.length > 40) this.history.shift();
  }

  _pushPost(agent, text, tag = '校园热议', isIntervention = false) {
    if (!text) return;
    const place = this._findLandmark(agent.currentPlace).shortName;
    const likes = Math.max(
      2,
      Math.round(agent.traits.influence * 28 + Math.random() * 14 + (isIntervention ? 18 : 0))
    );
    this.posts.unshift({
      id: `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      agentId: agent.id,
      agentName: agent.name,
      faculty: agent.faculty,
      role: agent.role,
      modelName: this.llm.getModelName(agent.modelSlot),
      modelSlot: agent.modelSlot,
      stance: agent.stance,
      place,
      text,
      tag,
      likes,
      tick: this.tickCount,
      isIntervention,
      timeLabel: `第 ${this.tickCount} 轮`,
    });
    if (this.posts.length > 60) this.posts.pop();
  }

  /**
   * 投放新事件并开启第 1 轮全校初始反应
   */
  async injectEvent(eventText, scenario = null) {
    const cleanText = (eventText || '').trim();
    if (!cleanText) return;

    this.resetAll();
    this.currentEvent = cleanText;
    this.currentScenario = scenario;
    this.hasInjected = true;
    this.tickCount = 1;

    // 樱顶广场向全校发射广播冲击波
    this.addRipple(8.0, 6.5, '#38bdf8', 2100);
    setTimeout(() => this.addRipple(8.0, 6.5, '#f472b6', 1900), 280);

    for (const agent of this.agents) {
      agent.thinking = true;
    }
    this._emit();

    // 并发获取 10 位住民的第一反应（实时模式分批限流 3 并发，防止撞平台限速）
    const batchSize = this.llm.isLiveMode() ? 3 : 10;
    for (let i = 0; i < this.agents.length; i += batchSize) {
      const chunk = this.agents.slice(i, i + batchSize);
      await Promise.all(
        chunk.map(async (agent) => {
          const res = await this.llm.evaluateInitialReaction(agent, cleanText, scenario);
          agent.stance = res.stance;
          agent.initialStance = res.stance;
          agent.thought = res.thought;
          agent.thinking = false;
          agent.bubbleText = res.post;
          agent.bubbleUntil = performance.now() + 6500;
          agent.memory.unshift({
            tick: 1,
            kind: 'event',
            text: `得知新事件并表态（立场 ${res.stance > 0 ? '+' : ''}${res.stance}）：${res.thought}`,
          });

          // 前几名高活跃或高影响力住民率先在校园墙发帖
          if (agent.traits.activity >= 0.78 || i === 0) {
            this._pushPost(agent, res.post, scenario ? scenario.tag : '突发热议');
          }

          // 引导大家朝核心讨论地标移动
          const targetLm = agent.favoritePlaces[Math.floor(Math.random() * agent.favoritePlaces.length)];
          agent.currentPlace = targetLm;
          const dest = this._randomWalkableNear(targetLm);
          agent.tx = dest.x;
          agent.ty = dest.y;
          agent.state = 'moving';
        })
      );
      this._emit();
    }

    this._recordHistory('事件投放');
    this.running = true;
    this._emit();
  }

  /**
   * 推进一轮校园自主社交与观点碰撞（每轮配对 2 组小人面对面辩论）
   */
  async stepSimulation() {
    if (!this.hasInjected || this.busyStep) return;
    this.busyStep = true;
    this.tickCount += 1;

    try {
      // 随机挑选 2 对住民进行观点交锋（优先高影响力与立场有分歧的组合）
      const shuffled = [...this.agents].sort(() => Math.random() - 0.5);
      const pairCount = this.llm.isLiveMode() ? 1 : 2;
      const pairs = [];
      for (let p = 0; p < pairCount && p * 2 + 1 < shuffled.length; p++) {
        let a = shuffled[p * 2];
        let b = shuffled[p * 2 + 1];
        // 影响力更高的一方更可能主动发起说服
        if (b.traits.influence > a.traits.influence && Math.random() < 0.65) {
          [a, b] = [b, a];
        }
        pairs.push([a, b]);
      }

      const latestIntervention = this.interventions[this.interventions.length - 1] || null;

      await Promise.all(
        pairs.map(async ([speaker, listener]) => {
          // 让两人走到彼此身旁交谈
          const meetPlace = speaker.favoritePlaces[Math.floor(Math.random() * speaker.favoritePlaces.length)];
          const meet = this._randomWalkableNear(meetPlace);
          speaker.currentPlace = meetPlace;
          listener.currentPlace = meetPlace;
          speaker.tx = meet.x - 0.45;
          speaker.ty = meet.y;
          listener.tx = meet.x + 0.55;
          listener.ty = meet.y + 0.15;
          speaker.state = 'talking';
          listener.state = 'talking';
          speaker.thinking = true;
          this._emit();

          const result = await this.llm.simulateDialogue(
            speaker,
            listener,
            this.currentEvent,
            this.currentScenario,
            latestIntervention
          );

          speaker.thinking = false;
          const now = performance.now();
          speaker.bubbleText = result.speech;
          speaker.bubbleUntil = now + 5800;
          listener.bubbleText = result.reply;
          listener.bubbleUntil = now + 6400;

          const oldStance = listener.stance;
          listener.stance = Math.max(-100, Math.min(100, listener.stance + result.listenerDelta));
          const actualDelta = listener.stance - oldStance;

          // 对话发光能量连线
          this.activeConversations.push({
            speakerId: speaker.id,
            listenerId: listener.id,
            color: stanceToColor(speaker.stance),
            expiresAt: now + 5200,
          });
          if (this.activeConversations.length > 8) this.activeConversations.shift();

          // 记录观点传播边（供右侧拓扑图渲染）
          if (Math.abs(actualDelta) >= 3) {
            speaker.persuadedOthers += 1;
            const existing = this.edges.find((e) => e.from === speaker.id && e.to === listener.id);
            if (existing) {
              existing.weight += 1;
              existing.delta += actualDelta;
              existing.tick = this.tickCount;
            } else {
              this.edges.push({
                from: speaker.id,
                to: listener.id,
                weight: 1,
                delta: actualDelta,
                tick: this.tickCount,
              });
            }
            this.addFloatingEffect(
              listener.x,
              listener.y,
              `${actualDelta > 0 ? '+' : ''}${actualDelta} 立场偏移`,
              actualDelta > 0 ? '#34d399' : '#fb7185'
            );
          }

          speaker.memory.unshift({
            tick: this.tickCount,
            kind: 'dialogue',
            text: `在${this._findLandmark(meetPlace).shortName}向${listener.name}表达观点：「${result.speech.slice(0, 26)}」`,
          });
          listener.memory.unshift({
            tick: this.tickCount,
            kind: 'dialogue',
            text: `听完${speaker.name}的观点后立场 ${actualDelta >= 0 ? '+' : ''}${actualDelta}：「${result.reply.slice(0, 26)}」`,
          });
          speaker.memory = speaker.memory.slice(0, 14);
          listener.memory = listener.memory.slice(0, 14);

          if (result.postSnippet) {
            this._pushPost(speaker, result.postSnippet, Math.abs(actualDelta) >= 8 ? '高能争鸣' : '校园讨论');
          }
        })
      );

      // 让未参与对话的其他小人自由换地标漫步
      for (const a of this.agents) {
        if (a.state !== 'talking' && Math.random() < 0.6) {
          const nextPlace = a.favoritePlaces[Math.floor(Math.random() * a.favoritePlaces.length)];
          const dest = this._randomWalkableNear(nextPlace);
          a.currentPlace = nextPlace;
          a.tx = dest.x;
          a.ty = dest.y;
          a.state = 'moving';
        }
      }

      this._recordHistory();
    } finally {
      this.busyStep = false;
      this._emit();
    }
  }

  /**
   * 上帝干预：全校官方广播 或 定向沟通 KOL
   */
  async applyIntervention(text, { type = 'broadcast', targetAgentId = null, impactBoost = 36 } = {}) {
    const clean = (text || '').trim();
    if (!clean || !this.hasInjected) return;

    this.tickCount += 1;
    const record = {
      tick: this.tickCount,
      type,
      targetAgentId,
      text: clean,
    };
    this.interventions.push(record);

    const targets =
      type === 'kol' && targetAgentId
        ? this.agents.filter((a) => a.id === targetAgentId)
        : this.agents;

    // 发射醒目金色/翡翠色干预冲击波
    if (type === 'kol' && targets[0]) {
      this.addRipple(targets[0].x, targets[0].y, '#34d399', 2000);
    } else {
      this.addRipple(8.0, 6.5, '#34d399', 2300);
      setTimeout(() => this.addRipple(8.0, 6.5, '#fbbf24', 1900), 240);
    }

    const batchSize = this.llm.isLiveMode() ? 3 : 10;
    for (let i = 0; i < targets.length; i += batchSize) {
      const chunk = targets.slice(i, i + batchSize);
      await Promise.all(
        chunk.map(async (agent) => {
          agent.thinking = true;
          this._emit();
          const res = await this.llm.evaluateIntervention(
            agent,
            clean,
            this.currentEvent,
            this.currentScenario,
            type === 'kol',
            impactBoost
          );
          agent.thinking = false;
          const prev = agent.stance;
          agent.stance = Math.max(-100, Math.min(100, agent.stance + res.stanceDelta));
          const delta = agent.stance - prev;
          agent.thought = res.thought;
          agent.bubbleText = res.post;
          agent.bubbleUntil = performance.now() + 7000;
          agent.memory.unshift({
            tick: this.tickCount,
            kind: 'intervention',
            text: `${type === 'kol' ? '收到定向核实简报' : '看到官方新通告'}，立场 ${delta >= 0 ? '+' : ''}${delta}：${res.thought}`,
          });

          this.addFloatingEffect(
            agent.x,
            agent.y,
            `${delta >= 0 ? '+' : ''}${delta} 干预回暖`,
            '#34d399'
          );

          if (type === 'kol' || agent.traits.influence >= 0.78 || Math.random() < 0.38) {
            this._pushPost(agent, res.post, type === 'kol' ? 'KOL 定向发声' : '官方回应热评', true);
          }
        })
      );
      this._emit();
    }

    this._recordHistory(type === 'kol' ? '定向 KOL 干预' : '官方通告干预');
    this._emit();
  }

  /**
   * 上帝私聊单个智能体
   */
  async sendDirectChat(agentId, userMsg) {
    const agent = this.agents.find((a) => a.id === agentId);
    if (!agent || !userMsg.trim()) return null;

    if (!this.directChats[agentId]) this.directChats[agentId] = [];
    this.directChats[agentId].push({ role: 'user', text: userMsg.trim() });
    agent.thinking = true;
    this._emit();

    const eventCtx = this.currentEvent || '武汉大学日常校园生活与数智创新';
    const res = await this.llm.chatDirectlyWithAgent(agent, userMsg.trim(), eventCtx, this.currentScenario);

    agent.thinking = false;
    const prev = agent.stance;
    agent.stance = Math.max(-100, Math.min(100, agent.stance + res.stanceDelta));
    const actual = agent.stance - prev;
    agent.thought = res.thought;
    agent.bubbleText = res.reply;
    agent.bubbleUntil = performance.now() + 6500;
    agent.memory.unshift({
      tick: this.tickCount,
      kind: 'chat',
      text: `与观察员私聊后立场 ${actual >= 0 ? '+' : ''}${actual}：${res.thought}`,
    });

    if (actual !== 0) {
      this.addFloatingEffect(
        agent.x,
        agent.y,
        `${actual > 0 ? '+' : ''}${actual} 私聊影响`,
        actual > 0 ? '#34d399' : '#fb7185'
      );
    }

    this.directChats[agentId].push({ role: 'agent', text: res.reply, delta: actual });
    this._emit();
    return { ...res, actualDelta: actual };
  }

  /**
   * 60fps 空间移动与自动推演节拍更新
   */
  updateFrame(dtSec) {
    const moveSpeed = 1.65 * (0.7 + this.speed * 0.35);
    const now = performance.now();

    for (const a of this.agents) {
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.08) {
        const step = Math.min(dist, moveSpeed * dtSec);
        a.x += (dx / dist) * step;
        a.y += (dy / dist) * step;
        a.facing = dx - dy >= 0 ? 1 : -1;
        if (a.state !== 'talking') a.state = 'moving';
      } else {
        if (a.state === 'moving') {
          a.state = 'idle';
          a.idleTimer = 1.8 + Math.random() * 3.0;
        } else if (a.state === 'talking' && now > a.bubbleUntil) {
          a.state = 'idle';
          a.idleTimer = 1.2 + Math.random() * 2.0;
        } else if (a.state === 'idle') {
          a.idleTimer -= dtSec;
          if (a.idleTimer <= 0) {
            const nextPlace = a.favoritePlaces[Math.floor(Math.random() * a.favoritePlaces.length)];
            const dest = this._randomWalkableNear(nextPlace);
            a.currentPlace = nextPlace;
            a.tx = dest.x;
            a.ty = dest.y;
            a.state = 'moving';
          }
        }
      }
    }

    // 清理过期特效
    this.ripples = this.ripples.filter((r) => now - r.createdAt <= r.duration);
    this.floatingEffects = this.floatingEffects.filter((f) => now - f.createdAt <= f.duration);

    // 自动推演心跳
    if (this.running && this.hasInjected && !this.busyStep) {
      this._stepAccumulator += dtSec;
      const interval = this.llm.isLiveMode() ? 5.6 / this.speed : 4.2 / this.speed;
      if (this._stepAccumulator >= interval) {
        this._stepAccumulator = 0;
        this.stepSimulation();
      }
    }
  }

  buildReportSnapshot() {
    const currentStats = this.getDistributionStats();
    const initialStats = this.history[0] || currentStats;
    const outgoingCount = {};
    for (const e of this.edges) {
      outgoingCount[e.from] = (outgoingCount[e.from] || 0) + e.weight;
    }
    const topKols = [...this.agents]
      .sort((a, b) => (outgoingCount[b.id] || 0) + b.traits.influence * 2 - ((outgoingCount[a.id] || 0) + a.traits.influence * 2))
      .slice(0, 4)
      .map((a) => ({
        name: a.name,
        faculty: a.faculty,
        role: a.role,
        model: this.llm.getModelName(a.modelSlot),
        stance: a.stance,
        outgoing: outgoingCount[a.id] || 0,
      }));

    const modelBreakdown = Object.entries(this.llm.stats.slots).map(([slotId, st]) => ({
      slotId,
      slotLabel: {
        rational: '理性推演槽',
        social: '社交表达槽',
        emotional: '情绪共鸣槽',
        analyst: '总控分析槽',
      }[slotId],
      modelName: this.llm.getModelName(slotId),
      calls: st.calls,
      totalTokens: st.totalTokens,
      avgLatencyMs: st.calls > 0 ? Math.round(st.totalLatencyMs / st.calls) : 0,
      persuasions: st.persuasions,
    }));

    return {
      scenarioId: this.currentScenario?.id || 'custom',
      scenarioTitle: this.currentScenario?.title || '自定义校园推演事件',
      eventText: this.currentEvent,
      ticks: this.tickCount,
      initialStats,
      currentStats,
      interventions: this.interventions,
      topKols,
      modelBreakdown,
    };
  }
}
