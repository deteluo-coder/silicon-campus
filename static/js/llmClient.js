/**
 * 四路多模型 API 调度器 + 离线高保真语料合成器 (v2.0 一校五区版)
 * - Tier-1 18 位跨学部领航代表调用武汉大学大模型平台 OpenAI 兼容接口
 * - 实时统计各槽位调用数、Token 消耗、延迟与有效跨群说服次数
 * - 无 API Key 时零成本运行本地高保真动力学语料引擎
 */

import { DIVISIONS, MODEL_SLOTS } from './whuMapData.js';

const STORAGE_KEY = 'silicon_campus_llm_config_v2';

export function stanceLabel(stanceNorm, isRumor = false) {
  const s = stanceNorm * 100;
  if (isRumor) {
    if (s >= 20) return '理性辟谣';
    if (s <= -20) return '恐慌轻信';
    return '审慎观望';
  }
  if (s >= 20) return '赞同支持';
  if (s <= -20) return '质疑反对';
  return '中立观望';
}

export class MultiModelClient {
  constructor(onStatsChange = null, onNotice = null) {
    this.onStatsChange = onStatsChange;
    this.onNotice = onNotice;
    this.serverHasEnvKey = false;
    this.config = this._loadConfig();
    this.stats = this._createEmptyStats();
  }

  _createEmptyStats() {
    const slots = {};
    for (const key of Object.keys(MODEL_SLOTS)) {
      slots[key] = {
        calls: 0,
        liveCalls: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        totalLatencyMs: 0,
        persuasions: 0,
        errors: 0,
      };
    }
    return {
      totalCalls: 0,
      liveCalls: 0,
      totalTokens: 0,
      slots,
    };
  }

  resetStats() {
    this.stats = this._createEmptyStats();
    this._emitStats();
  }

  _emitStats() {
    if (this.onStatsChange) this.onStatsChange(this.stats);
  }

  _loadConfig() {
    const defaults = {
      mode: 'demo',
      baseUrl: 'https://di.whu.edu.cn/api/v1',
      apiKey: '',
      models: {
        rational: MODEL_SLOTS.rational.defaultModel,
        social: MODEL_SLOTS.social.defaultModel,
        emotional: MODEL_SLOTS.emotional.defaultModel,
        analyst: MODEL_SLOTS.analyst.defaultModel,
      },
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || localStorage.getItem('silicon_campus_llm_config_v1') || 'null');
      if (saved) {
        return {
          ...defaults,
          ...saved,
          models: { ...defaults.models, ...(saved.models || {}) },
        };
      }
    } catch (_) {}
    return defaults;
  }

  saveConfig(nextConfig) {
    this.config = {
      ...this.config,
      ...nextConfig,
      models: { ...this.config.models, ...(nextConfig.models || {}) },
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
    } catch (_) {}
    this._emitStats();
  }

  async syncServerHealth() {
    // GitHub Pages 等纯静态托管环境下跳过本地后端探测，保持零控制台 404
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    if (host.endsWith('github.io') || host.endsWith('netlify.app') || host.endsWith('vercel.app')) {
      return;
    }
    try {
      const resp = await fetch('/api/health');
      if (!resp.ok) return;
      const data = await resp.json();
      if (data && data.ok) {
        this.serverHasEnvKey = Boolean(data.has_env_key);
        if (!this.config.baseUrl && data.default_base_url) {
          this.config.baseUrl = data.default_base_url;
        }
        if (this.serverHasEnvKey && !this.config.apiKey) {
          this.config.mode = 'live';
        }
        this._emitStats();
      }
    } catch (_) {}
  }

  isLiveMode() {
    return this.config.mode === 'live' && Boolean(this.config.apiKey || this.serverHasEnvKey);
  }

  getModelName(slotId) {
    return this.config.models[slotId] || MODEL_SLOTS[slotId]?.defaultModel || 'DeepSeek-V3';
  }

  async testConnection(slotId = 'analyst', overrideCfg = null) {
    const cfg = overrideCfg || this.config;
    const model = cfg.models?.[slotId] || this.getModelName(slotId);
    const resp = await fetch('/api/llm/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey,
        model,
      }),
    });
    return await resp.json();
  }

  async _callLiveSlot(slotId, messages, { temperature = 0.75, maxTokens = 380 } = {}) {
    const model = this.getModelName(slotId);
    const slotStat = this.stats.slots[slotId] || this.stats.slots.analyst;
    const resp = await fetch('/api/llm/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: this.config.baseUrl,
        apiKey: this.config.apiKey,
        model,
        messages,
        temperature,
        maxTokens,
      }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      slotStat.errors += 1;
      this._emitStats();
      throw new Error(data.error || `HTTP ${resp.status}`);
    }

    const usage = data.usage || {};
    const pt = Number(usage.prompt_tokens || 0);
    const ct = Number(usage.completion_tokens || 0);
    const tt = Number(usage.total_tokens || pt + ct);

    slotStat.calls += 1;
    slotStat.liveCalls += 1;
    slotStat.promptTokens += pt;
    slotStat.completionTokens += ct;
    slotStat.totalTokens += tt;
    slotStat.totalLatencyMs += Number(data.latency_ms || 0);

    this.stats.totalCalls += 1;
    this.stats.liveCalls += 1;
    this.stats.totalTokens += tt;
    this._emitStats();
    return data.content || '';
  }

  _recordDemoCall(slotId, estPrompt = 190, estComp = 95, persuaded = false) {
    const slotStat = this.stats.slots[slotId] || this.stats.slots.analyst;
    slotStat.calls += 1;
    slotStat.promptTokens += estPrompt;
    slotStat.completionTokens += estComp;
    slotStat.totalTokens += estPrompt + estComp;
    slotStat.totalLatencyMs += 240 + Math.round(Math.random() * 210);
    if (persuaded) slotStat.persuasions += 1;

    this.stats.totalCalls += 1;
    this.stats.totalTokens += estPrompt + estComp;
    this._emitStats();
  }

  extractJson(rawText) {
    if (!rawText) return null;
    let clean = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const fence = clean.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) clean = fence[1].trim();
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start !== -1 && end > start) clean = clean.slice(start, end + 1);
    try {
      return JSON.parse(clean);
    } catch (_) {
      return null;
    }
  }

  async evaluateLeaderOpening(leader, initialNorm, eventText, scenario) {
    const divMeta = DIVISIONS.find((d) => d.id === leader.division);
    if (this.isLiveMode()) {
      try {
        const prompt = [
          {
            role: 'system',
            content: `你是武汉大学${divMeta?.fullName || ''}学生「${leader.name}」（${leader.faculty}·${leader.role}）。简介：${leader.bio} 表达风格：${leader.style}。严格返回合法 JSON，勿输出多余解释。`,
          },
          {
            role: 'user',
            content: `校园突发议题：「${eventText}」\n请结合你所在学部（如跨区距离、图书馆/食堂/靶场日常体验）表态，返回 JSON：\n{"stance": -100到100整数(正数赞同或理性辟谣，负数反对或焦虑轻信), "thought": "26字内内心判断", "post": "50字内校园墙真实口吻发言"}`,
          },
        ];
        const raw = await this._callLiveSlot(leader.modelSlot, prompt, { temperature: 0.76, maxTokens: 240 });
        const parsed = this.extractJson(raw);
        if (parsed && typeof parsed.stance === 'number') {
          return {
            stanceNorm: Math.max(-0.96, Math.min(0.96, parsed.stance / 100)),
            thought: String(parsed.thought || '先观察各学部同学的实际反馈。').slice(0, 64),
            post: String(parsed.post || parsed.thought || '').slice(0, 120),
            isLive: true,
          };
        }
      } catch (err) {
        if (this.onNotice) this.onNotice(`模型 ${this.getModelName(leader.modelSlot)} 自动切换离线计算：${err.message}`, 'warn');
      }
    }

    this._recordDemoCall(leader.modelSlot, 195, 92);
    const post = this._pickOfflineLine(leader, initialNorm, eventText, scenario, false);
    return {
      stanceNorm: initialNorm,
      thought: `立足${divMeta?.name || '本学部'}日常动线，重点审视该事项的执行边界与跨区成本。`,
      post,
      isLive: false,
    };
  }

  async simulateLeaderDebate(speaker, listener, sStance, lStance, eventText, scenario, latestIntervention, channel = 'spatial') {
    if (this.isLiveMode()) {
      try {
        const prompt = [
          {
            role: 'system',
            content: '你是武汉大学“一校五区”多智能体舆情推演内核。请模拟两位跨院系代表在校园偶遇或校园墙评论区的观点交锋，严格输出 JSON。',
          },
          {
            role: 'user',
            content: `议题：「${eventText}」${latestIntervention ? `\n最新干预政策/通报：「${latestIntervention.text}」` : ''}
互动渠道：${channel === 'online' ? '跨校区校园墙热帖交锋' : '线下地标面对面交流'}
发言代表：${speaker.name}（${speaker.faculty}·${speaker.role}，当前立场 ${Math.round(sStance * 100)}）
回应代表：${listener.name}（${listener.faculty}·${listener.role}，当前立场 ${Math.round(lStance * 100)}）
返回 JSON：{"speech": "发言者论点(32字内)", "reply": "回应者答复(32字内)", "delta": -26到+26整数(回应者立场变化), "post": "若形成高赞观点写48字内校园墙帖，否则空串"}`,
          },
        ];
        const raw = await this._callLiveSlot(speaker.modelSlot, prompt, { temperature: 0.8, maxTokens: 280 });
        const parsed = this.extractJson(raw);
        if (parsed && parsed.speech) {
          const delta = Math.max(-28, Math.min(28, Math.round(Number(parsed.delta) || 0)));
          if (Math.abs(delta) >= 5) {
            this.stats.slots[speaker.modelSlot].persuasions += 1;
            this._emitStats();
          }
          return {
            speech: String(parsed.speech).slice(0, 72),
            reply: String(parsed.reply || '这个角度值得再权衡一下。').slice(0, 72),
            deltaNorm: delta / 100,
            post: String(parsed.post || '').slice(0, 120),
            isLive: true,
          };
        }
      } catch (err) {
        if (this.onNotice) this.onNotice(`多模型交锋降级本地动力学：${err.message}`, 'warn');
      }
    }

    const diff = sStance - lStance;
    const pull = Math.max(0.06, speaker.influence * 0.42 + speaker.rationality * 0.25 - listener.stubbornness * 0.3);
    let deltaNorm = diff * pull * (0.32 + Math.random() * 0.22);
    if (Math.abs(diff) > 1.25 && listener.stubbornness > 0.68 && !latestIntervention) {
      deltaNorm = -Math.sign(diff) * 0.05; // 认知失调逆反效应
    }
    deltaNorm = Math.max(-0.26, Math.min(0.26, deltaNorm));
    const persuaded = Math.abs(deltaNorm) >= 0.05 && Math.sign(deltaNorm) === Math.sign(diff);
    this._recordDemoCall(speaker.modelSlot, 225, 110, persuaded);

    const speech = this._pickOfflineLine(speaker, sStance, eventText, scenario, Boolean(latestIntervention));
    const reply = persuaded
      ? `你在${speaker.faculty}看到的实情确实提醒了我，这点我调整判断。`
      : `站在我们${listener.faculty}日常跨区和学习的现实看，顾虑还没完全消除。`;

    return {
      speech,
      reply,
      deltaNorm,
      post: Math.random() < 0.65 ? speech : '',
      isLive: false,
    };
  }

  async chatDirectlyWithLeader(leader, currentNorm, userMsg, eventText, scenario) {
    if (this.isLiveMode()) {
      try {
        const prompt = [
          {
            role: 'system',
            content: `你是武汉大学${leader.faculty}的「${leader.name}」（${leader.role}）。性格：${leader.bio} 风格：${leader.style}。当前对「${eventText}」立场分为 ${Math.round(currentNorm * 100)}。请以真实武大同学口吻回复调研员私信，严格返回 JSON。`,
          },
          {
            role: 'user',
            content: `调研员说：「${userMsg}」\n返回 JSON：{"reply": "65字内真诚回复", "delta": -32到+32整数, "thought": "25字内内心想法更新"}`,
          },
        ];
        const raw = await this._callLiveSlot(leader.modelSlot, prompt, { temperature: 0.76, maxTokens: 250 });
        const parsed = this.extractJson(raw);
        if (parsed && parsed.reply) {
          return {
            reply: String(parsed.reply).slice(0, 140),
            deltaNorm: Math.max(-0.35, Math.min(0.35, (Number(parsed.delta) || 0) / 100)),
            thought: String(parsed.thought || '与调研员深聊后修正了局部判断。').slice(0, 64),
          };
        }
      } catch (err) {
        if (this.onNotice) this.onNotice(`私信接口切换本地推演：${err.message}`, 'warn');
      }
    }

    this._recordDemoCall(leader.modelSlot, 200, 95, true);
    const pos = /(弹性|保留|辟谣|钓鱼|溯源|脱敏|专线|亲属券|数据|申诉|补贴|优化|支持|合理)/;
    const neg = /(一刀切|泄露|封号|砍班车|强制|麻烦|反对|不公)/;
    let deltaNorm = pos.test(userMsg)
      ? (0.14 + Math.random() * 0.12) * (1.1 - leader.stubbornness * 0.4)
      : neg.test(userMsg)
      ? -(0.14 + Math.random() * 0.12) * (1.1 - leader.stubbornness * 0.4)
      : (Math.random() - 0.35) * 0.1;

    return {
      reply:
        deltaNorm >= 0.06
          ? `这个补充细节太关键了！如果真能照顾到我们${leader.faculty}同学的现实痛点，我愿意在年级群和校园墙帮忙解释。`
          : `你提到的角度我记下了，不过我们身边不少同学还在观望后续细则能不能真兑现。`,
      deltaNorm,
      thought: `与调研员讨论「${userMsg.slice(0, 14)}」后，态度偏移 ${deltaNorm >= 0 ? '+' : ''}${Math.round(deltaNorm * 100)}。`,
    };
  }

  async generateAtlasReport(snapshot) {
    if (this.isLiveMode()) {
      try {
        const prompt = [
          {
            role: 'system',
            content:
              '你是武汉大学数智治理与社会计算实验室首席分析师。请基于“一校五区”双层多智能体（HK有限信任 + SEIR传播网络）仿真快照，撰写一份严谨、精炼、兼具学术深度与校情落地性的 Markdown 推演报告。',
          },
          {
            role: 'user',
            content: `仿真数据快照：\n${JSON.stringify(snapshot, null, 2)}`,
          },
        ];
        const md = await this._callLiveSlot('analyst', prompt, { temperature: 0.5, maxTokens: 1200 });
        if (md && md.length > 100) {
          return { markdown: md.replace(/<think>[\s\S]*?<\/think>/gi, '').trim(), isLive: true };
        }
      } catch (err) {
        if (this.onNotice) this.onNotice(`报告生成切换本地分析内核：${err.message}`, 'warn');
      }
    }

    this._recordDemoCall('analyst', 580, 480);
    const {
      scenarioTitle,
      eventText,
      population,
      ticks,
      campusClock,
      metrics,
      divisionBreakdown,
      interventions,
      topLeaders,
      modelBreakdown,
      isRumor,
    } = snapshot;

    const divRows = divisionBreakdown
      .map(
        (d) =>
          `| ${d.name} | ${d.count} 人 | ${d.proPct}% | ${d.neuPct}% | ${d.conPct}% | ${d.avg > 0 ? '+' : ''}${d.avg} |`
      )
      .join('\n');

    const modelRows = modelBreakdown
      .map(
        (m) =>
          `| ${m.slotLabel} | \`${m.modelName}\` | ${m.calls} | ${m.totalTokens} | ${m.avgLatencyMs} ms | ${m.persuasions} |`
      )
      .join('\n');

    const ivText = interventions.length
      ? interventions.map((iv, i) => `${i + 1}. **T${iv.tick}（${iv.modeLabel}）**：${iv.text}`).join('\n')
      : '- 本次实验为未加干预的自然演化基线（对照组），可结合左侧「治理干预印鉴」开展反事实对照推演。';

    const kolText = topLeaders
      .map(
        (k, i) =>
          `${i + 1}. **${k.name}**（${k.divisionName} · ${k.faculty}，模型 \`${k.model}\`）：当前立场 \`${k.stance > 0 ? '+' : ''}${k.stance}\`，跨群辐射度 **${k.reach}**。`
      )
      .join('\n');

    const md = `# 珞珈舆图 · 一校五区群体动力学推演报告

> **推演卷目**：${scenarioTitle}  
> **仿真规模**：${population} 名学生（18 位多模型领航代表 + ${population - 18} 名微观潮汐个体）  
> **推演进度**：第 ${ticks} 轮（校园时刻 ${campusClock}） ｜ **驱动引擎**：${this.isLiveMode() ? '武大大模型平台实时多模型 API' : '本地耦合 HK-SEIR 网络动力学引擎'}

---

## 一、全校宏观涌现与动力学指标

- **推演议题**：${eventText}
- **全校立场结构**：${isRumor ? '理性辟谣' : '赞同支持'} **${metrics.proPct}%** ｜ 审慎中立 **${metrics.neuPct}%** ｜ ${isRumor ? '恐慌轻信' : '质疑反对'} **${metrics.conPct}%**（全校均分 **${metrics.avgStance > 0 ? '+' : ''}${metrics.avgStance}**）。
- **三大社会计算核心指标**：
  1. **Esteban-Ray 群体极化指数 $P$**：\`${metrics.polarization}\`（${Number(metrics.polarization) > 0.35 ? '存在显著跨群体对立张力，需定向弥合分歧' : '群体极化处于温和可控区间'}）
  2. **香农观点信息熵 $H$**：\`${metrics.entropy} bits\`（反映多学部观点分布离散度）
  3. **SEIR 有效传播再生数 $R_t$**：\`${metrics.rt}\`（${Number(metrics.rt) >= 1 ? '议题仍在校园墙与食堂高频扩散期' : '情绪传染已越过峰值并趋于收敛'}，当前主动传播态 $I=${metrics.seirI}$ 人，免疫核实态 $R=${metrics.seirR}$ 人）

## 二、一校五区分块舆情差异透视

| 学部 / 校区 | 样本规模 | ${isRumor ? '理性辟谣' : '支持'}占比 | 中立占比 | ${isRumor ? '恐慌轻信' : '反对'}占比 | 学部均值 |
| :--- | :---: | :---: | :---: | :---: | :---: |
${divRows}

## 三、政策微调 / 辟谣干预轨迹

${ivText}

## 四、跨校区关键传播枢纽（Tier-1 KOL）

${kolText}

## 五、四路大模型槽位协同统计

| 认知槽位 | 绑定模型 | 调用次数 | 累计 Token | 平均延迟 | 跨群说服 |
| :--- | :--- | :---: | :---: | :---: | :---: |
${modelRows}

## 六、差异化治理与落地建议

1. **重视跨校区空间异质性**：数据显示**东西湖网安基地（距本部 35km）**与**医学部（杏园）**在通勤、作息半径与专业视角上同文理/信息学部存在显著结构差异，政策出台须避免“仅按本部步行圈”一刀切。
2. **线上校园墙与线下潮汐节点联动干预**：午晚食堂高峰与晚间五馆自习时段是线下 $E_{\\text{spatial}}$ 传播峰值；配合高公信力技术代表（如网安/法学/新传节点）在校园墙置顶实证说明，可将 $R_t$ 迅速压降至 \`0.7\` 以下。
`;
    return { markdown: md, isLive: false };
  }

  _pickOfflineLine(leader, stanceNorm, eventText, scenario, afterIntervention) {
    const divName = DIVISIONS.find((d) => d.id === leader.division)?.name || '本学部';
    if (scenario && scenario.offlineLines) {
      const pool = afterIntervention
        ? scenario.offlineLines.afterIntervention
        : stanceNorm >= 0.2
        ? scenario.offlineLines.pro
        : stanceNorm <= -0.2
        ? scenario.offlineLines.con
        : scenario.offlineLines.neutral;
      const idx = Math.floor(Math.random() * pool.length);
      return pool[idx];
    }
    const topic = eventText.replace(/[“”"'《》]/g, '').slice(0, 16);
    if (afterIntervention) return `补充细则兼顾了${divName}同学的实际条件，态度转正！`;
    if (stanceNorm >= 0.2) return `站在${leader.faculty}角度，「${topic}」机制方向可行，关键在于执行透明。`;
    if (stanceNorm <= -0.2) return `在${divName}天天跑课泡馆，「${topic}」若不留弹性缓冲真的很难落地！`;
    return `关于「${topic}」各学部诉求不太一样，建议先小范围试点看实测数据。`;
  }
}
