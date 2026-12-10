/**
 * 《珞珈舆图 · 硅基微城》v2.0 前端总控制器 (main.js)
 * 串联：一校五区测绘渲染器、百人级耦合 HK-SEIR 引擎、四路多模型调度器与人文图志工作台
 */

import { DIVISIONS, MODEL_SLOTS, PRESET_SCENARIOS } from './whuMapData.js';
import { MultiModelClient, stanceLabel } from './llmClient.js';
import { HybridAbmEngine } from './abmEngine.js';
import { LuojiaCartoRenderer } from './cartoRenderer.js';
import { renderDivisionBars, renderLeaderTopology, renderTrendChart } from './charts.js';
import { renderLegendAtlasCanvas } from './legendAtlas.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderSimpleMarkdown(md) {
  const lines = String(md || '').split('\n');
  let html = '';
  let inTable = false;

  const fmt = (s) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, '<code class="mono" style="padding:1px 5px;background:var(--panel-bg);border:1px solid var(--rule);">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('|') && line.endsWith('|')) {
      const cells = line.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^[:\-]+$/.test(c))) continue;
      if (!inTable) {
        html += '<table><thead><tr>' + cells.map((c) => `<th>${fmt(c)}</th>`).join('') + '</tr></thead><tbody>';
        inTable = true;
      } else {
        html += '<tr>' + cells.map((c) => `<td>${fmt(c)}</td>`).join('') + '</tr>';
      }
      continue;
    } else if (inTable) {
      html += '</tbody></table>';
      inTable = false;
    }

    if (!line) html += '<div style="height:6px;"></div>';
    else if (line.startsWith('# ')) html += `<h1 style="font-size:18px;margin:4px 0 10px;">${fmt(line.slice(2))}</h1>`;
    else if (line.startsWith('## ')) html += `<h2 style="font-size:14.5px;border-bottom:1px solid var(--rule-strong);padding-bottom:4px;margin-top:14px;">${fmt(line.slice(3))}</h2>`;
    else if (line.startsWith('> ')) html += `<div style="border-left:3px solid var(--jade);padding:5px 10px;background:var(--panel-bg);margin:4px 0;">${fmt(line.slice(2))}</div>`;
    else if (line === '---') html += '<hr style="border:none;border-top:1px solid var(--rule);margin:10px 0;" />';
    else if (/^[\-\*]\s+/.test(line)) html += `<div style="padding-left:12px;margin:3px 0;">· ${fmt(line.replace(/^[\-\*]\s+/, ''))}</div>`;
    else if (/^\d+\.\s+/.test(line)) html += `<div style="padding-left:8px;margin:4px 0;">${fmt(line)}</div>`;
    else html += `<p style="margin:4px 0;">${fmt(line)}</p>`;
  }
  if (inTable) html += '</tbody></table>';
  return html;
}

class LuojiaAtlasApp {
  constructor() {
    this.activeTab = 'analytics';
    this.paperMode = 'xuan';
    this.legendExpanded = false;
    this.legendCollapsed = false;
    this.selectedHintBoost = 0.42;
    this.latestReportMd = '';
    this.chatDrafts = {};
    this._dirty = true;
    this._hudThrottle = 0;

    this.llm = new MultiModelClient(
      () => {
        this._dirty = true;
      },
      (msg, level) => this.showToast(msg, level)
    );

    this.abm = new HybridAbmEngine(this.llm, () => {
      this._dirty = true;
    });

    const canvas = document.getElementById('campusCanvas');
    this.renderer = new LuojiaCartoRenderer(canvas, this.abm, {
      onSelectLeader: (idx) => this.selectAndInspectLeader(idx),
      onSelectDivision: (divId) => this.switchDivisionView(divId),
    });

    this._bindUI();
    this.llm.syncServerHealth().then(() => {
      this._dirty = true;
    });
    this._startFrameLoop();
  }

  showToast(msg, level = 'info') {
    const wrap = document.getElementById('toastWrap');
    const el = document.createElement('div');
    el.className = `toast-msg ${level === 'warn' ? 'warn' : ''}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  selectAndInspectLeader(idx) {
    this.abm.selectedLeaderIdx = idx;
    this.renderer.focusLeader(idx);
    this.switchTab('inspector');
    this.renderAll();
  }

  switchDivisionView(divId) {
    this.renderer.focusDivision(divId, false);
    document.querySelectorAll('#divisionBar .div-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.div === divId);
    });
  }

  switchTab(tabId) {
    this.activeTab = tabId;
    document.querySelectorAll('#dockTabs .f-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabId);
    });
    document.querySelectorAll('.tab-view').forEach((v) => {
      v.classList.toggle('active', v.id === `tab-${tabId}`);
    });
    this.renderAll();
  }

  _bindUI() {
    // 1. 案卷卡片渲染
    const grid = document.getElementById('scenarioGrid');
    grid.innerHTML = PRESET_SCENARIOS.map(
      (s) => `
      <button class="scenario-item" data-sid="${s.id}">
        <span class="sc-meta">${escapeHtml(s.code)} · ${escapeHtml(s.tag)}</span>
        <span class="sc-title">${escapeHtml(s.title)}</span>
      </button>`
    ).join('');
    grid.querySelectorAll('.scenario-item').forEach((btn) => {
      btn.addEventListener('click', () => this._selectScenario(btn.dataset.sid));
    });
    this._selectScenario(PRESET_SCENARIOS[0].id);

    // 2. 投放案卷
    const triggerInject = async () => {
      const text = document.getElementById('eventInput').value.trim();
      if (!text) {
        this.showToast('请先拟定或选择一项推演议题', 'warn');
        return;
      }
      const preset = PRESET_SCENARIOS.find((s) => s.eventText.trim() === text) || null;
      const btn = document.getElementById('btnInjectEvent');
      btn.disabled = true;
      btn.textContent = '正在向五大学部播发议题…';
      try {
        await this.abm.injectEvent(text, preset);
        this.showToast(`议题已播发至全校 ${this.abm.N} 名师生节点`);
      } finally {
        btn.disabled = false;
        btn.textContent = '钤印投放并开启推演';
        this.renderAll();
      }
    };
    document.getElementById('btnInjectEvent').addEventListener('click', triggerInject);
    document.getElementById('btnQuickDemo').addEventListener('click', () => {
      if (!document.getElementById('eventInput').value.trim()) {
        this._selectScenario(PRESET_SCENARIOS[0].id);
      }
      triggerInject();
    });

    // 3. 人口规模切换 (150 / 300 / 500)
    document.querySelectorAll('#popSwitch .seg-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pop = Number(btn.dataset.pop || 300);
        this.abm.setPopulation(pop);
        document.querySelectorAll('#popSwitch .seg-item').forEach((b) => b.classList.toggle('active', b === btn));
        this.showToast(`沙盒样本容量已切换为 ${pop} 人（含 18 位五区领航代表）`);
        this.renderAll();
      });
    });

    // 4. 流速与步进控制
    document.querySelectorAll('#speedGroup .seg-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.abm.speed = Number(btn.dataset.speed || 1);
        document.querySelectorAll('#speedGroup .seg-item').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('btnToggleRun').addEventListener('click', () => {
      this.abm.running = !this.abm.running;
      this.renderAll();
    });

    document.getElementById('btnStepOnce').addEventListener('click', async () => {
      await this.abm.stepSimulation();
      this.renderAll();
    });

    document.getElementById('btnResetWorld').addEventListener('click', () => {
      this.abm.resetAll();
      this.switchDivisionView('all');
      this.showToast('五区舆图与群体状态已归零重置');
      this.renderAll();
    });

    // 5. 五区分块视口切换栏
    document.querySelectorAll('#divisionBar .div-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchDivisionView(btn.dataset.div));
    });

    // 6. 重彩古绢卷 / 松烟碑拓卷 艺术画布切换
    document.getElementById('btnPaperToggle').addEventListener('click', () => {
      this.paperMode = this.paperMode === 'xuan' ? 'sumi' : 'xuan';
      document.body.setAttribute('data-paper', this.paperMode);
      this.renderer.setPaperMode(this.paperMode);
      document.getElementById('btnPaperToggle').textContent = this.paperMode === 'xuan' ? '松烟卷' : '古绢卷';
      this._refreshLegendAtlas();
      this.renderAll();
    });

    // 6b. 地图内嵌《珞珈舆图 · 图注图例总览匣》展开全览 / 收起交互
    const btnLegExp = document.getElementById('btnLegendExpand');
    const btnLegCol = document.getElementById('btnLegendCollapse');
    if (btnLegExp) {
      btnLegExp.addEventListener('click', () => {
        if (this.legendCollapsed) {
          this.legendCollapsed = false;
          document.getElementById('legendAtlasBox')?.classList.remove('collapsed');
          if (btnLegCol) btnLegCol.textContent = '收起';
        }
        this.legendExpanded = !this.legendExpanded;
        btnLegExp.textContent = this.legendExpanded ? '精简' : '全览';
        this._refreshLegendAtlas();
      });
    }
    if (btnLegCol) {
      btnLegCol.addEventListener('click', () => {
        this.legendCollapsed = !this.legendCollapsed;
        document.getElementById('legendAtlasBox')?.classList.toggle('collapsed', this.legendCollapsed);
        btnLegCol.textContent = this.legendCollapsed ? '展开' : '收起';
        if (!this.legendCollapsed) this._refreshLegendAtlas();
      });
    }
    this._refreshLegendAtlas();

    // 7. 地图缩放按钮
    document.getElementById('btnCenterCam').addEventListener('click', () => this.switchDivisionView('all'));
    document.getElementById('btnZoomIn').addEventListener('click', () => {
      this.renderer.camera.tZoom = Math.min(2.85, this.renderer.camera.tZoom * 1.24);
    });
    document.getElementById('btnZoomOut').addEventListener('click', () => {
      this.renderer.camera.tZoom = Math.max(0.36, this.renderer.camera.tZoom * 0.8);
    });

    // 8. 治理干预印鉴
    document.getElementById('btnApplyIntervention').addEventListener('click', async () => {
      const text = document.getElementById('interventionInput').value.trim();
      if (!text) {
        this.showToast('请先输入或点选一条治理微调/辟谣措施', 'warn');
        return;
      }
      const scopeVal = document.getElementById('interventionScope').value;
      const mode = scopeVal === 'kol' ? 'kol' : 'broadcast';
      const divisionId = scopeVal === 'kol' ? 'all' : scopeVal;

      const btn = document.getElementById('btnApplyIntervention');
      btn.disabled = true;
      await this.abm.applyIntervention(text, {
        mode,
        divisionId,
        impactBoost: this.selectedHintBoost,
      });
      document.getElementById('interventionInput').value = '';
      btn.disabled = !this.abm.hasInjected;
      this.showToast('治理干预措施已生效，演化曲线已钤盖「干预」拐点标记');
      this.renderAll();
    });

    // 9. 右栏标签页切换
    document.querySelectorAll('#dockTabs .f-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    // 10. 多模型路由设置弹窗
    const openCfg = () => this._openSettingsModal();
    document.getElementById('btnOpenSettings').addEventListener('click', openCfg);
    document.getElementById('btnEngineBadge').addEventListener('click', openCfg);
    document.getElementById('btnCloseSettings').addEventListener('click', () => {
      document.getElementById('settingsModal').classList.remove('open');
    });

    document.querySelectorAll('#engineModeSwitch .seg-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#engineModeSwitch .seg-item').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('btnTestConn').addEventListener('click', async () => {
      const box = document.getElementById('testResultBox');
      box.style.color = 'var(--celadon)';
      box.textContent = '正在向模型服务发送连通性核验请求……';
      try {
        const res = await this.llm.testConnection('analyst', this._readSettingsForm());
        if (res.ok) {
          box.style.color = 'var(--jade)';
          box.textContent = `核验通过：模型 ${res.model} 响应 ${res.latency_ms}ms · 返回「${(res.content || '').trim().slice(0, 36)}」`;
        } else {
          box.style.color = 'var(--cinnabar)';
          box.textContent = `连接未通过：${res.error || '未知错误'}`;
        }
      } catch (err) {
        box.style.color = 'var(--cinnabar)';
        box.textContent = `请求失败：${err.message}`;
      }
    });

    document.getElementById('btnSaveSettings').addEventListener('click', () => {
      this.llm.saveConfig(this._readSettingsForm());
      document.getElementById('settingsModal').classList.remove('open');
      this.renderAll();
      this.showToast(
        this.llm.isLiveMode() ? '已启用武汉大学大模型平台实时 API 驱动' : '已启用本地零消耗耦合动力学引擎'
      );
    });

    // 11. 汇编推演报告弹窗
    document.getElementById('btnGenReport').addEventListener('click', async () => {
      const modal = document.getElementById('reportModal');
      const view = document.getElementById('reportMarkdownView');
      modal.classList.add('open');
      view.innerHTML = '<div style="padding:24px;text-align:center;color:var(--ink-muted);">正在汇总一校五区群体极化度、SEIR 传播态势与四路模型数据……</div>';
      const snap = this.abm.buildReportSnapshot();
      const res = await this.llm.generateAtlasReport(snap);
      this.latestReportMd = res.markdown;
      view.innerHTML = renderSimpleMarkdown(res.markdown);
    });

    document.getElementById('btnCloseReport').addEventListener('click', () => {
      document.getElementById('reportModal').classList.remove('open');
    });

    document.getElementById('btnCopyReport').addEventListener('click', async () => {
      if (!this.latestReportMd) return;
      try {
        await navigator.clipboard.writeText(this.latestReportMd);
        this.showToast('报告全文已复制至剪贴板');
      } catch (_) {
        this.showToast('浏览器限制剪贴板，请直接导出 .md 案卷', 'warn');
      }
    });

    document.getElementById('btnDownloadReport').addEventListener('click', () => {
      if (!this.latestReportMd) return;
      const blob = new Blob([this.latestReportMd], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `珞珈舆图_五区推演报告_T${this.abm.tickCount}.md`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('已导出 Markdown 推演报告');
    });

    document.getElementById('btnSaveLocalReport').addEventListener('click', async () => {
      if (!this.latestReportMd) return;
      try {
        const resp = await fetch('/api/export/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: this.abm.currentScenario?.id || 'luojia_atlas',
            markdown: this.latestReportMd,
          }),
        });
        if (!resp.ok) throw new Error('静态预览无本地后端，请点击「导出 .md 案卷」直接下载');
        const data = await resp.json();
        if (data.ok) this.showToast(`已归档至 exports/${data.filename}`);
      } catch (err) {
        this.showToast(`归档提示：${err.message}`, 'warn');
      }
    });

    window.addEventListener('resize', () => {
      this.renderer.resize();
    });

    this.renderAll();
  }

  _selectScenario(sid) {
    const sc = PRESET_SCENARIOS.find((s) => s.id === sid) || PRESET_SCENARIOS[0];
    document.querySelectorAll('#scenarioGrid .scenario-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.sid === sid);
    });
    document.getElementById('eventInput').value = sc.eventText;

    const box = document.getElementById('quickInterventionChips');
    box.innerHTML = sc.suggestedInterventions
      .map(
        (iv, idx) =>
          `<button class="slip-btn" data-idx="${idx}">拟案 ${idx + 1}：${escapeHtml(iv.label)}</button>`
      )
      .join('');
    box.querySelectorAll('.slip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const iv = sc.suggestedInterventions[Number(btn.dataset.idx)];
        if (iv) {
          document.getElementById('interventionInput').value = iv.text;
          this.selectedHintBoost = iv.impactBoost || 0.42;
        }
      });
    });
  }

  _openSettingsModal() {
    const cfg = this.llm.config;
    document.getElementById('cfgBaseUrl').value = cfg.baseUrl || '';
    document.getElementById('cfgApiKey').value = cfg.apiKey || '';
    document.getElementById('cfgModelRational').value = cfg.models.rational || '';
    document.getElementById('cfgModelSocial').value = cfg.models.social || '';
    document.getElementById('cfgModelEmotional').value = cfg.models.emotional || '';
    document.getElementById('cfgModelAnalyst').value = cfg.models.analyst || '';
    document.getElementById('testResultBox').textContent = this.llm.serverHasEnvKey
      ? '已检测到服务端 .env 中配置的 WHU_API_KEY，此处留空亦可直接开启实时 API 模式。'
      : '';
    document.querySelectorAll('#engineModeSwitch .seg-item').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === (cfg.mode === 'live' ? 'live' : 'demo'));
    });
    document.getElementById('settingsModal').classList.add('open');
  }

  _readSettingsForm() {
    const active = document.querySelector('#engineModeSwitch .seg-item.active');
    return {
      mode: active ? active.dataset.mode : 'demo',
      baseUrl: document.getElementById('cfgBaseUrl').value.trim(),
      apiKey: document.getElementById('cfgApiKey').value.trim(),
      models: {
        rational: document.getElementById('cfgModelRational').value.trim() || MODEL_SLOTS.rational.defaultModel,
        social: document.getElementById('cfgModelSocial').value.trim() || MODEL_SLOTS.social.defaultModel,
        emotional: document.getElementById('cfgModelEmotional').value.trim() || MODEL_SLOTS.emotional.defaultModel,
        analyst: document.getElementById('cfgModelAnalyst').value.trim() || MODEL_SLOTS.analyst.defaultModel,
      },
    };
  }

  _refreshLegendAtlas() {
    const cv = document.getElementById('legendAtlasCanvas');
    if (cv) {
      renderLegendAtlasCanvas(cv, this.paperMode, this.legendExpanded);
    }
  }

  refreshHudOnly() {
    document.getElementById('hudClock').textContent = this.abm.getFormattedClock();
    const z = this.renderer.camera.zoom;
    document.getElementById('lodIndicator').textContent =
      z < 0.82 ? 'LOD0 · 宏观总览' : z < 1.5 ? 'LOD1 · 中观建筑' : 'LOD2 · 微观个体';
  }

  renderAll() {
    const m = this.abm.computeMacroMetrics(0);
    const ready = this.abm.hasInjected;
    const isRumor = Boolean(this.abm.currentScenario?.isRumorScenario);

    // 顶栏科学指标更新
    document.getElementById('hudClock').textContent = this.abm.getFormattedClock();
    document.getElementById('hudScale').textContent = `T${this.abm.tickCount} · ${this.abm.N}人`;
    document.getElementById('hudMetrics').textContent = `${m.polarization} / ${m.entropy} / ${m.rt}`;
    document.getElementById('barPro').style.width = `${m.proPct}%`;
    document.getElementById('barNeu').style.width = `${m.neuPct}%`;
    document.getElementById('barCon').style.width = `${m.conPct}%`;
    document.getElementById('hudAvg').textContent = `${m.avgStance > 0 ? '+' : ''}${m.avgStance}`;

    const isLive = this.llm.isLiveMode();
    const pill = document.getElementById('btnEngineBadge');
    pill.className = `engine-pill ${isLive ? 'live' : 'demo'}`;
    document.getElementById('engineBadgeText').textContent = isLive
      ? `武大多模型 API · ${this.llm.stats.totalTokens} Tok`
      : '本地动力学引擎 · 0 Token';

    // 左栏状态
    document.getElementById('btnToggleRun').disabled = !ready;
    document.getElementById('btnToggleRun').textContent = this.abm.running ? '暂停演化' : '继续演化';
    document.getElementById('btnStepOnce').disabled = !ready || this.abm.busyStep;
    document.getElementById('btnApplyIntervention').disabled = !ready;
    document.getElementById('btnGenReport').disabled = !ready;
    document.getElementById('interventionCard').classList.toggle('locked', !ready);
    document.getElementById('simStateHint').textContent = !ready
      ? '静置待命'
      : this.abm.busyStep
      ? '多模型演算中'
      : this.abm.running
      ? `演化中 (${this.abm.speed}x)`
      : '已暂停';

    // 横幅题签
    document.getElementById('bannerTag').textContent = ready
      ? this.abm.currentScenario?.tag || '自定义案卷'
      : '舆图待命';
    document.getElementById('bannerText').textContent = ready
      ? this.abm.currentEvent
      : '本沙盒按 WGS84 坐标绘制武汉大学四大学部及 35km 外的东西湖网安基地分幅图。点选左侧案卷或右侧「即刻起演」观察 300 名师生潮汐演化。';
    document.getElementById('btnQuickDemo').style.display = ready ? 'none' : 'inline-block';

    // 右侧垂直 18 名代表印章轨
    const rail = document.getElementById('leaderRail');
    rail.innerHTML = this.abm.leaders
      .map((l, idx) => {
        const s = this.abm.stance[idx];
        const bCol = s >= 0.2 ? 'var(--jade)' : s <= -0.2 ? 'var(--cinnabar)' : 'var(--ochre)';
        return `<button class="seal-chip ${idx === this.abm.selectedLeaderIdx ? 'selected' : ''}" data-idx="${idx}" style="border-left:3px solid ${bCol};" title="${escapeHtml(l.name)} · ${escapeHtml(l.faculty)}">${escapeHtml(l.name.slice(0, 1))}</button>`;
      })
      .join('');
    rail.querySelectorAll('.seal-chip').forEach((b) => {
      b.addEventListener('click', () => this.selectAndInspectLeader(Number(b.dataset.idx)));
    });

    // 右栏三卷渲染
    document.getElementById('popSummaryLabel').textContent = `N = ${this.abm.N}`;
    document.getElementById('seirSummaryLabel').textContent = `S:${m.seirS} E:${m.seirE} I:${m.seirI} R:${m.seirR}`;
    document.getElementById('edgeCountLabel').textContent = `${this.abm.leaderEdges.length} 条跨群链路`;
    document.getElementById('tokenTotalLabel').textContent = isLive
      ? `真实消耗 ${this.llm.stats.totalTokens} Tok`
      : '本地零消耗';

    renderDivisionBars(
      document.getElementById('divisionBarsContainer'),
      m.divisionBreakdown,
      isRumor,
      (divId) => this.switchDivisionView(divId)
    );
    renderTrendChart(document.getElementById('trendChartContainer'), this.abm.history, isRumor);
    renderLeaderTopology(
      document.getElementById('topoChartContainer'),
      this.abm.leaders,
      this.abm.stance,
      this.abm.leaderEdges,
      this.abm.selectedLeaderIdx,
      (idx) => this.selectAndInspectLeader(idx)
    );
    this._renderModelStats();
    this._renderCampusWall(isRumor);
    this._renderInspector(isRumor);
  }

  _renderModelStats() {
    const box = document.getElementById('modelStatsContainer');
    const maxCalls = Math.max(1, ...Object.values(this.llm.stats.slots).map((s) => s.calls));
    box.innerHTML = Object.entries(MODEL_SLOTS)
      .map(([slotId, meta]) => {
        const st = this.llm.stats.slots[slotId];
        const pct = Math.round((st.calls / maxCalls) * 100);
        const avgMs = st.calls > 0 ? Math.round(st.totalLatencyMs / st.calls) : 0;
        return `
          <div class="slot-card">
            <div style="display:flex;justify-content:space-between;font-size:11.5px;">
              <span><b>${meta.code} · ${meta.label}</b></span>
              <span class="model-tag">${escapeHtml(this.llm.getModelName(slotId))}</span>
            </div>
            <div class="meter-line"><div class="meter-fill" style="width:${pct}%;background:${meta.color};"></div></div>
            <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink-muted);">
              <span>调度 ${st.calls} 次 · 跨群说服 ${st.persuasions} 次</span>
              <span class="mono">${this.llm.isLiveMode() ? `${st.totalTokens} Tok` : '本地演算'} · ${avgMs}ms</span>
            </div>
          </div>`;
      })
      .join('');
  }

  _renderCampusWall(isRumor) {
    const box = document.getElementById('campusWallList');
    if (!this.abm.posts.length) {
      box.innerHTML = `<div style="padding:28px 12px;text-align:center;color:var(--ink-muted);line-height:1.6;">五大学部校园墙尚无新帖。<br/>点击左侧「钤印投放并开启推演」，18 位跨校区代表将在此实时交锋。</div>`;
      return;
    }

    box.innerHTML = this.abm.posts
      .map((p) => {
        const col = p.stance >= 20 ? 'var(--jade)' : p.stance <= -20 ? 'var(--cinnabar)' : 'var(--ochre)';
        const lbl = stanceLabel(p.stance / 100, isRumor);
        return `
          <article class="wall-slip ${p.isIntervention ? 'iv-slip' : ''}" data-idx="${p.leaderIdx}">
            <div class="slip-top">
              <div>
                <span class="slip-author">${escapeHtml(p.name)}</span>
                <span class="slip-sub"> · ${escapeHtml(p.divisionName)} · ${escapeHtml(p.landmarkName)}</span>
              </div>
              <span class="slip-stance" style="color:${col};">${lbl} ${p.stance > 0 ? '+' : ''}${p.stance}</span>
            </div>
            <div class="slip-body">${escapeHtml(p.text)}</div>
            <div class="slip-foot">
              <span class="model-tag">${escapeHtml(p.modelName)}</span>
              <span>#${escapeHtml(p.tag)} · 热度 ${p.heat} · T${p.tick} (${p.clock})</span>
            </div>
          </article>`;
      })
      .join('');

    box.querySelectorAll('.wall-slip').forEach((el) => {
      el.addEventListener('click', () => this.selectAndInspectLeader(Number(el.dataset.idx)));
    });
  }

  _renderInspector(isRumor) {
    const box = document.getElementById('inspectorContainer');
    const idx = this.abm.selectedLeaderIdx;
    const leader = this.abm.leaders[idx] || this.abm.leaders[0];
    if (!leader || !box) return;

    const prevInput = document.getElementById('directChatInput');
    const focused = document.activeElement === prevInput;
    if (prevInput) {
      this.chatDrafts[prevInput.dataset.lidx || idx] = prevInput.value;
    }

    const sNorm = this.abm.stance[idx];
    const sPts = Math.round(sNorm * 100);
    const col = sPts >= 20 ? 'var(--jade)' : sPts <= -20 ? 'var(--cinnabar)' : 'var(--ochre)';
    const ptrLeft = Math.max(2, Math.min(98, ((sPts + 100) / 200) * 100));
    const divMeta = DIVISIONS[leader.divIdx];
    const chats = this.abm.directChats[idx] || [];

    box.innerHTML = `
      <div class="leader-dossier">
        <div class="dossier-seal" style="background:${divMeta.sealColor};">${escapeHtml(leader.name.slice(0, 1))}</div>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-family:'Noto Serif SC',serif;font-size:14.5px;font-weight:700;">${escapeHtml(leader.name)}</span>
            <span class="model-tag">${escapeHtml(this.llm.getModelName(leader.modelSlot))}</span>
          </div>
          <div style="font-size:11px;color:var(--ink-sub);margin-top:2px;">${escapeHtml(divMeta.name)} · ${escapeHtml(leader.faculty)} · ${escapeHtml(leader.role)}</div>
          <div style="font-size:11.5px;color:var(--ink-muted);margin-top:4px;line-height:1.42;">${escapeHtml(leader.bio)}</div>
        </div>
      </div>

      <div class="chart-frame">
        <div class="chart-header">
          <span>个体认知标尺与内心研判</span>
          <span class="mono" style="color:${col};">${stanceLabel(sNorm, isRumor)} (${sPts > 0 ? '+' : ''}${sPts})</span>
        </div>
        <div class="stance-ruler">
          <div class="stance-pointer" style="left:${ptrLeft}%;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--ink-muted);margin-bottom:7px;">
          <span>-100 反对/焦虑</span>
          <span>0 审慎中立</span>
          <span>+100 赞同/核实</span>
        </div>
        <div class="os-quote"><b>当前研判：</b>${escapeHtml(leader.thought)}</div>
      </div>

      <div class="chart-frame">
        <div class="chart-header">
          <span>深度访谈 · 定向对话测试</span>
          <span class="muted">可测试微调话术对其立场影响</span>
        </div>
        <div class="interview-log" id="directChatHistory">
          ${
            chats.length
              ? chats
                  .map(
                    (c) =>
                      `<div class="msg-item ${c.role}"><b>${c.role === 'user' ? '调研员' : escapeHtml(leader.name)}：</b>${escapeHtml(c.text)}${
                        c.delta ? ` <span class="mono" style="color:${c.delta > 0 ? 'var(--jade)' : 'var(--cinnabar)'};">(${c.delta > 0 ? '+' : ''}${c.delta})</span>` : ''
                      }</div>`
                  )
                  .join('')
              : `<div style="padding:10px;text-align:center;color:var(--ink-muted);font-size:11px;">向「${escapeHtml(leader.name)}」发送调研追问或补充说明，观察其如何带动所在学部群体转向。</div>`
          }
        </div>
        <div style="display:flex;gap:6px;">
          <input
            id="directChatInput"
            data-lidx="${idx}"
            class="editorial-input"
            type="text"
            placeholder="输入沟通要点（如增设跨区校巴、公开溯源证据）…"
            value="${escapeHtml(this.chatDrafts[idx] || '')}"
          />
          <button class="btn-seal jade compact" id="btnSendDirectChat">发送</button>
        </div>
      </div>

      <div class="chart-frame">
        <div class="chart-header">
          <span>演化履历卷宗</span>
          <span class="muted">最近 ${leader.memory.length} 条</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;">
          ${leader.memory
            .slice(0, 7)
            .map(
              (mem) =>
                `<div style="font-size:11.5px;padding:5px 7px;border-left:2px solid var(--rule-strong);background:var(--panel-bg);"><b class="mono" style="color:var(--jade);margin-right:6px;">T${mem.tick}</b>${escapeHtml(mem.text)}</div>`
            )
            .join('')}
        </div>
      </div>
    `;

    const inputEl = document.getElementById('directChatInput');
    const sendBtn = document.getElementById('btnSendDirectChat');
    const logEl = document.getElementById('directChatHistory');
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
    if (focused && inputEl) {
      inputEl.focus();
      inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
    }

    const doSend = async () => {
      const val = inputEl.value.trim();
      if (!val) return;
      this.chatDrafts[idx] = '';
      inputEl.value = '';
      sendBtn.disabled = true;
      try {
        const res = await this.abm.sendDirectChat(idx, val);
        if (res && res.actualPts !== 0) {
          this.showToast(`${leader.name} 访谈后立场偏移 ${res.actualPts > 0 ? '+' : ''}${res.actualPts}`);
        }
      } finally {
        sendBtn.disabled = false;
        this.renderAll();
      }
    };

    sendBtn.addEventListener('click', doSend);
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doSend();
    });
  }

  _startFrameLoop() {
    let prev = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.08, (now - prev) / 1000);
      prev = now;

      this.abm.updateFrame(dt);
      this.renderer.render(now);

      this._hudThrottle += dt;
      if (this._dirty) {
        this._dirty = false;
        this.renderAll();
      } else if (this._hudThrottle >= 0.4) {
        this._hudThrottle = 0;
        this.refreshHudOnly();
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__LUOJIA_ATLAS__ = new LuojiaAtlasApp();
});
