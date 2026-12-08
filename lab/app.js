/* 食物燃烧热值测量 · 虚拟仿真实验
 * 物理模型仅用于教学：Q = C·ΔT，含引燃物、点火丝、硝酸校正与不完全燃烧修正。
 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const C_WATER = 4.184;              // J·g⁻¹·K⁻¹
  const RHO_WATER = 0.997;            // g·mL⁻¹ at 25 ℃
  const CV_BENZOIC = 26.454;          // kJ·g⁻¹
  const CV_COTTON = 16.700;           // kJ·g⁻¹
  const Q_WIRE = 30;                  // J
  const Q_HNO3 = 15;                  // J
  const C_BOMB_TRUE = 1450;           // J·K⁻¹
  const C_BOMB_FACTORY = 1450;        // J·K⁻¹
  const STD_MASS = 0.5000;            // g
  const RUN_SECONDS = 600;
  const RUN_MS = 10500;

  const FOODS = {
    peanut:    { name: '花生仁',       icon: '花', cv: 24.10, category: '高脂坚果', bg: '#f7e8d8', ink: '#9a5d26' },
    walnut:    { name: '核桃仁',       icon: '核', cv: 27.30, category: '高脂坚果', bg: '#efe4d4', ink: '#7d5832' },
    biscuit:   { name: '苏打饼干',     icon: '饼', cv: 18.40, category: '烘焙谷物', bg: '#f8edcf', ink: '#9b7320' },
    chocolate: { name: '黑巧克力',     icon: '巧', cv: 22.70, category: '可可制品', bg: '#eaded8', ink: '#6d452f' },
    rice:      { name: '大米（干燥）', icon: '米', cv: 15.10, category: '谷物',     bg: '#eef1e2', ink: '#68743a' },
    chips:     { name: '薯片',         icon: '薯', cv: 21.90, category: '膨化食品', bg: '#f8e9c9', ink: '#9d6a21' }
  };

  const DEVICES = [
    {
      key: 'const685', model: 'ConST685', name: '智能多通道超级测温仪',
      desc: '采集氧弹内筒水温，支持 Pt100 高精度探头与多通道同步记录，是本实验的核心测温仪表。',
      img: 'assets/const685.jpg', core: true, spec: '0.001 °C 显示分辨率 · 多通道'
    },
    {
      key: 'const602', model: 'ConST602', name: '智能参考测温仪',
      desc: '作为独立参考通道复核水温与漂移，用于判断 ConST685 采集链是否稳定。',
      img: 'assets/const602.jpg', core: true, spec: '双通道参考测温 · 高分辨力'
    },
    {
      key: 'const650', model: 'ConST650', name: '智能恒温槽',
      desc: '为量热计外筒提供稳定的恒温环境，减小内筒与外界之间的热交换。',
      img: 'assets/const650.jpg', core: true, spec: '外筒恒温 · 稳定性 ±0.01 °C'
    },
    {
      key: 'tempacc', model: '温度附件', name: 'Pt100 温度探头与校准附件',
      desc: '高稳定铂电阻感温元件，插入内筒水中，将温度变化转换为电信号。',
      img: 'assets/tempacc.jpg', core: true, spec: 'Pt100 · 四线制 · 1 Hz 采样'
    },
    {
      key: 'cf41', model: 'CF41-100/300', name: '恒温水槽 / 恒温油槽',
      desc: '可选配的恒温循环设备，用于扩大恒温范围或为外筒提供循环介质。',
      img: 'assets/cf41.jpg', core: false, spec: '恒温水槽 / 油槽'
    },
    {
      key: 'const660', model: 'ConST660/670', name: '智能（精密）干体炉',
      desc: '用于 Pt100 探头的三点温度校验，确认实验前温度测量链准确可靠。',
      img: 'assets/const660.png', core: false, spec: '便携式干体温度校准'
    },
    {
      key: 'const603', model: 'ConST603', name: '智能参考温湿度计',
      desc: '记录实验室环境温度与湿度，为量热实验的热交换修正提供环境依据。',
      img: 'assets/const603.png', core: false, spec: '温度 / 湿度参考测量'
    },
    {
      key: 'const61', model: 'ConST61 系列', name: '温湿度检定箱',
      desc: '用于样品与探头的前处理及环境条件控制，保证实验条件可复现。',
      img: 'assets/const61.png', core: false, spec: '温湿度环境检定'
    }
  ];

  const state = {
    food: 'peanut',
    sampleMass: 1.000,
    cottonMass: 0.050,
    waterVolume: 2500,
    oxygenPressure: 2.50,
    ambientTemp: 25.0,
    prep: { sensor: false, bath: false, weighed: false, loaded: false },
    calibration: null,
    calibrating: false,
    calProgress: 0,
    selfChecking: false,
    running: false,
    runToken: 0,
    run: null,
    result: null,
    hoverT: null,
    sound: false,
    energyFlow: true,
    logs: []
  };

  const els = {};
  let chartResizeObserver = null;
  let audioCtx = null;

  function cacheEls() {
    els.foodGrid = $('#foodGrid');
    els.sampleMass = $('#sampleMass');
    els.cottonMass = $('#cottonMass');
    els.waterVolume = $('#waterVolume');
    els.oxygenPressure = $('#oxygenPressure');
    els.ambientTemp = $('#ambientTemp');
    els.sampleMassOut = $('#sampleMassOut');
    els.cottonMassOut = $('#cottonMassOut');
    els.waterVolumeOut = $('#waterVolumeOut');
    els.oxygenPressureOut = $('#oxygenPressureOut');
    els.ambientTempOut = $('#ambientTempOut');
    els.estimateDt = $('#estimateDt');
    els.calibDot = $('#calibDot');
    els.calibState = $('#calibState');
    els.calibDetail = $('#calibDetail');
    els.btnCalibrate = $('#btnCalibrate');
    els.liveState = $('#liveState');
    els.hudTemp = $('#hudTemp');
    els.hudPressure = $('#hudPressure');
    els.hudO2 = $('#hudO2');
    els.sceneTempText = $('#sceneTempText');
    els.gaugeNeedle = $('#gaugeNeedle');
    els.scene = $('#scene');
    els.runToast = $('#runToast');
    els.runToastTitle = $('#runToastTitle');
    els.runToastText = $('#runToastText');
    els.btnEnergyFlow = $('#btnEnergyFlow');
    els.energyToggleValue = $('#energyToggleValue');
    els.chart = $('#chart');
    els.chartEmpty = $('#chartEmpty');
    els.chartTemp = $('#chartTemp');
    els.chartDt = $('#chartDt');
    els.stepBadge = $('#stepBadge');
    els.guideTime = $('#guideTime');
    els.guideTitle = $('#guideTitle');
    els.guideDesc = $('#guideDesc');
    els.checklist = $('#checklist');
    els.guideActions = $('#guideActions');
    els.guideNote = $('#guideNote');
    els.resultEmpty = $('#resultEmpty');
    els.resultContent = $('#resultContent');
    els.resultCard = $('#resultCard');
    els.resultFood = $('#resultFood');
    els.resultKcal = $('#resultKcal');
    els.resultKj = $('#resultKj');
    els.resultRef = $('#resultRef');
    els.resultDev = $('#resultDev');
    els.resultDt = $('#resultDt');
    els.resultC = $('#resultC');
    els.resultMass = $('#resultMass');
    els.resultU = $('#resultU');
    els.resultWarning = $('#resultWarning');
    els.logList = $('#logList');
    els.footerStatus = $('#footerStatus');
    els.btnSound = $('#btnSound');
    els.toastRoot = $('#toastRoot');
    els.deviceGrid = $('#deviceGrid');
  }

  /* ---------------- 数学与模型 ---------------- */
  function gaussian(mean = 0, sd = 1) {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function waterMass() {
    return state.waterVolume * RHO_WATER;
  }

  function waterHeatCapacity() {
    return waterMass() * C_WATER;
  }

  function getCbomb() {
    return state.calibration ? state.calibration.cbomb : C_BOMB_FACTORY;
  }

  function getCtotal() {
    return getCbomb() + waterHeatCapacity();
  }

  function combustionEfficiency(pressure, sampleMass) {
    let eff = 1;
    if (pressure < 2.0) {
      eff = 0.82 + 0.18 * Math.max(0, (pressure - 1.5)) / 0.5;
    }
    if (pressure < 1.5) {
      eff = 0.60 + 0.22 * Math.max(0, (pressure - 1.0)) / 0.5;
    }
    if (sampleMass > 1.35 && pressure < 2.2) eff *= 0.965;
    return Math.max(0.5, Math.min(1, eff));
  }

  function estimateDeltaT() {
    const q = state.sampleMass * FOODS[state.food].cv * 1000 + state.cottonMass * CV_COTTON * 1000 + Q_WIRE - Q_HNO3;
    return q / getCtotal();
  }

  function pressureLabel() {
    if (state.oxygenPressure >= 2.1) return { text: 'O₂ 充足', warn: false };
    if (state.oxygenPressure >= 1.8) return { text: 'O₂ 偏低', warn: true };
    return { text: 'O₂ 不足', warn: true };
  }

  /* ---------------- 初始化与渲染 ---------------- */
  function init() {
    cacheEls();
    renderFoodGrid();
    buildDeviceGrid();
    bindEvents();
    updateSliderVisuals();
    renderControls();
    renderCalibration();
    renderGuide();
    renderFlow();
    renderResult();
    renderLogs();
    updatePressureUi();
    updateIdleTemperature();
    initChart();
    addLog('仿真实验环境已就绪', true);
    drawChart();
  }

  function renderFoodGrid() {
    els.foodGrid.innerHTML = Object.entries(FOODS).map(([key, f]) => `
      <button class="food-btn${key === state.food ? ' is-selected' : ''}" type="button" role="radio" aria-checked="${key === state.food}" data-food="${key}" style="--food-bg:${f.bg};--food-ink:${f.ink}">
        <span class="food-ico">${f.icon}</span>
        <span class="food-name"><b>${f.name}</b><small>${f.category}</small></span>
      </button>
    `).join('');
  }

  function buildDeviceGrid() {
    els.deviceGrid.innerHTML = DEVICES.map(d => `
      <article class="device-card${d.core ? ' is-core' : ''}" data-device-key="${d.key}">
        <div class="device-card-img"><img src="${d.img}" alt="${d.model} ${d.name}" loading="lazy" /></div>
        <div class="device-card-copy">
          <b>${d.model}</b>
          <strong>${d.name}</strong>
          <p>${d.desc}</p>
          ${d.core ? '<span class="device-core-tag">本实验使用</span>' : `<span class="device-core-tag" style="background:#f1f5f8;color:#8295a2">实验室配套</span>`}
        </div>
      </article>
    `).join('');
  }

  function bindEvents() {
    els.foodGrid.addEventListener('click', e => {
      const btn = e.target.closest('[data-food]');
      if (!btn || state.running || state.calibrating || state.selfChecking) return;
      const next = btn.dataset.food;
      if (next === state.food) return;
      state.food = next;
      handleParameterChange('food');
      $$('.food-btn', els.foodGrid).forEach(b => {
        const selected = b.dataset.food === state.food;
        b.classList.toggle('is-selected', selected);
        b.setAttribute('aria-checked', selected ? 'true' : 'false');
      });
    });

    const sliders = [
      [els.sampleMass, 'sampleMass', 'sample'],
      [els.cottonMass, 'cottonMass', 'cotton'],
      [els.waterVolume, 'waterVolume', 'water'],
      [els.oxygenPressure, 'oxygenPressure', 'oxygen'],
      [els.ambientTemp, 'ambientTemp', 'ambient']
    ];
    sliders.forEach(([input, key, kind]) => {
      input.addEventListener('input', () => {
        if (state.running) return;
        state[key] = Number(input.value);
        updateSliderVisuals();
        renderControls();
        handleParameterChange(kind);
      });
    });

    els.btnCalibrate.addEventListener('click', startCalibration);
    els.guideActions.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'selfcheck') startSelfCheck();
      else if (action === 'calibrate') startCalibration();
      else if (action === 'skipcal') skipCalibration();
      else if (action === 'weigh') weighSample();
      else if (action === 'load') loadBomb();
      else if (action === 'run') startMeasurement();
      else if (action === 'fastforward') finishRun(true);
      else if (action === 'report') openReport();
      else if (action === 'repeat') repeatExperiment();
      else if (action === 'recalibrate') startCalibration();
    });

    $('#btnPrinciple').addEventListener('click', () => openModal('principleModal'));
    $('#btnDevices').addEventListener('click', () => openModal('deviceModal'));
    els.btnSound.addEventListener('click', toggleSound);
    els.btnEnergyFlow.addEventListener('click', toggleEnergyFlow);

    $$('.device[data-device]').forEach(btn => {
      btn.addEventListener('click', () => {
        openModal('deviceModal');
        const card = $(`[data-device-key="${btn.dataset.device}"]`);
        if (card) {
          setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
          card.style.boxShadow = '0 0 0 2px #2f9ad6';
          setTimeout(() => { card.style.boxShadow = ''; }, 1800);
        }
      });
    });

    $$('[data-close]').forEach(el => {
      el.addEventListener('click', () => closeModal(el.dataset.close));
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const open = $('.modal:not([hidden])');
        if (open) closeModal(open.id);
      }
      if (e.code === 'Space' && state.running && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        finishRun(true);
      }
    });

    $('#btnChartInfo').addEventListener('click', showChartInfo);
    $('#btnReport').addEventListener('click', openReport);
    $('#btnCsv').addEventListener('click', downloadCsv);
    $('#btnCsvReport').addEventListener('click', downloadCsv);
    $('#btnPrintReport').addEventListener('click', () => window.print());
    $('#btnClearLog').addEventListener('click', () => { state.logs = []; renderLogs(); });

    els.chart.addEventListener('mousemove', onChartMove);
    els.chart.addEventListener('mouseleave', () => { state.hoverT = null; drawChart(); });
    if ('ResizeObserver' in window) {
      chartResizeObserver = new ResizeObserver(() => drawChart());
      chartResizeObserver.observe(els.chart.parentElement);
    } else {
      window.addEventListener('resize', drawChart);
    }
    window.addEventListener('resize', () => { updateSliderVisuals(); drawChart(); });
  }

  function updateSliderVisuals() {
    const pairs = [
      [els.sampleMass, state.sampleMass], [els.cottonMass, state.cottonMass],
      [els.waterVolume, state.waterVolume], [els.oxygenPressure, state.oxygenPressure],
      [els.ambientTemp, state.ambientTemp]
    ];
    pairs.forEach(([input, val]) => {
      const min = Number(input.min), max = Number(input.max);
      const pct = ((val - min) / (max - min)) * 100;
      input.style.setProperty('--pct', `${pct}%`);
    });
  }

  function renderControls() {
    els.sampleMassOut.textContent = `${state.sampleMass.toFixed(3)} g`;
    els.cottonMassOut.textContent = `${state.cottonMass.toFixed(3)} g`;
    els.waterVolumeOut.textContent = `${formatThousands(state.waterVolume)} mL`;
    els.oxygenPressureOut.textContent = `${state.oxygenPressure.toFixed(2)} MPa`;
    els.ambientTempOut.textContent = `${state.ambientTemp.toFixed(1)} °C`;
    els.estimateDt.textContent = estimateDeltaT().toFixed(2);
    updatePressureUi();
  }

  function updatePressureUi() {
    const info = pressureLabel();
    els.hudPressure.textContent = state.oxygenPressure.toFixed(2);
    els.hudO2.textContent = info.text;
    els.hudO2.classList.toggle('is-warn', info.warn);
    const angle = -44 + ((state.oxygenPressure - 1.5) / 1.5) * 88;
    els.gaugeNeedle.setAttribute('transform', `rotate(${angle.toFixed(1)} 122 96)`);
  }

  function updateIdleTemperature() {
    if (state.running || state.result) return;
    const t = state.ambientTemp + 0.0021;
    updateTemperatureUi(t, 0);
  }

  function updateTemperatureUi(temp, dt) {
    els.hudTemp.textContent = temp.toFixed(4);
    els.sceneTempText.textContent = `${temp.toFixed(3)} °C`;
    els.chartTemp.textContent = temp.toFixed(4);
    els.chartDt.textContent = dt.toFixed(3);
    const d685 = $('[data-device-state="const685"]');
    const d602 = $('[data-device-state="const602"]');
    if (d685) d685.textContent = `${temp.toFixed(4)} °C`;
    if (d602) d602.textContent = `${(temp + 0.0006).toFixed(4)} °C`;
  }

  function handleParameterChange(kind) {
    if (state.running) return;
    renderControls();
    if (kind === 'food' || kind === 'sample' || kind === 'cotton') {
      state.prep.weighed = false;
      state.prep.loaded = false;
    } else if (kind === 'water' || kind === 'oxygen') {
      state.prep.loaded = false;
    } else if (kind === 'ambient') {
      state.prep.bath = false;
      state.prep.loaded = false;
    }
    if (state.result) {
      clearResultState();
      toast('参数已更改，请重新完成装样并测量', 'warn');
    }
    if (state.run) {
      state.runToken++;
      state.run = null;
      state.running = false;
      clearSceneEffects();
      indicateIdle();
      drawChart();
    }
    renderCalibration();
    renderGuide();
    renderFlow();
    updateIdleTemperature();
  }

  function clearResultState() {
    state.result = null;
    state.run = null;
    state.running = false;
    state.hoverT = null;
    els.resultContent.hidden = true;
    els.resultEmpty.hidden = false;
    els.chartEmpty.classList.remove('is-hidden');
    clearSceneEffects();
    indicateIdle();
    drawChart();
  }

  function indicateIdle() {
    setLiveState('idle', '系统待机');
    els.runToast.className = 'run-toast';
    els.runToastTitle.textContent = '准备就绪';
    els.runToastText.textContent = state.prep.loaded ? '可以点火测量' : '完成准备后开始';
  }

  function clearSceneEffects() {
    els.scene.classList.remove('is-burning', 'is-transferring', 'is-igniting');
  }

  function toggleEnergyFlow() {
    state.energyFlow = !state.energyFlow;
    els.scene.classList.toggle('energy-off', !state.energyFlow);
    els.btnEnergyFlow.setAttribute('aria-pressed', state.energyFlow ? 'true' : 'false');
    els.energyToggleValue.textContent = state.energyFlow ? '开' : '关';
    toast(state.energyFlow ? '已显示热量传递动画' : '已隐藏热量传递动画');
  }

  /* ---------------- 流程与引导 ---------------- */
  function calibDone() {
    return !!state.calibration;
  }

  function getStageIndex() {
    if (state.result) return 4;
    if (state.running) return 3;
    if (state.prep.loaded) return 3;
    if (state.prep.weighed) return 2;
    if (calibDone()) return 2;
    if (state.prep.sensor && state.prep.bath) return 1;
    return 0;
  }

  function renderFlow() {
    const done = [
      state.prep.sensor && state.prep.bath,
      calibDone(),
      state.prep.weighed,
      state.prep.loaded || !!state.result,
      !!state.result
    ];
    const active = getStageIndex();
    $$('.flow-item').forEach((el, i) => {
      el.classList.toggle('is-done', done[i] && i !== active);
      el.classList.toggle('is-active', i === active);
    });
  }

  function renderGuide() {
    const calibrated = calibDone();
    const factory = state.calibration && state.calibration.factory;
    let step = 1, badge = 'STEP 01 / 05', title = '', desc = '', time = '约 1 分钟', note = '';
    let actions = '';

    if (state.result) {
      step = 5; badge = 'STEP 05 / 05'; title = '读取结果，分析误差'; time = '已完成';
      desc = `已得到 ${FOODS[state.food].name} 的燃烧热值。对照参考值，观察温度测量与样品条件对结果的影响。`;
      actions = `
        <button class="btn btn-primary" data-action="report" type="button">生成实验报告</button>
        <div class="action-row">
          <button class="btn btn-outline" data-action="repeat" type="button">重复测量</button>
          <button class="btn btn-outline" data-action="recalibrate" type="button">重新标定</button>
        </div>`;
      note = '实验报告包含原始温度数据、计算过程与不确定度，可打印或保存为 PDF。';
    } else if (state.running) {
      step = 4; badge = 'STEP 04 / 05'; title = '温度曲线采集中'; time = '约 10 分钟（仿真加速）';
      desc = '点火后样品在高压纯氧中完全燃烧，ConST685 正以 1 Hz 连续记录内筒水温。';
      actions = `<button class="btn btn-warm" data-action="fastforward" type="button">快进至结果</button>`;
      note = '真实实验中，要记录到温度进入缓慢散热段，再用前、后两条基线外推求 ΔT。';
    } else if (state.calibrating) {
      step = 2; badge = 'STEP 02 / 05'; title = '正在标定量热系统'; time = `约 ${Math.max(1, Math.ceil((1 - state.calProgress) * 3))} 秒`;
      desc = '燃烧 0.5000 g 苯甲酸标准物质，用已知燃烧热反推弹体热容 C弹。';
      actions = `<button class="btn btn-primary" type="button" disabled><span class="spinner"></span>标定中 ${Math.round(state.calProgress * 100)}%</button>`;
      note = '标定与样品测量应使用相同的内筒水量与充氧条件。';
    } else if (state.selfChecking) {
      step = 1; badge = 'STEP 01 / 05'; title = '正在检查温度测量链'; time = '约 2 秒';
      desc = '正在连接 Pt100 探头，等待 ConST685 通道稳定，并将 ConST650 恒温槽设定到环境温度。';
      actions = `<button class="btn btn-primary" type="button" disabled><span class="spinner"></span>自检中…</button>`;
      note = '温度测量链稳定后，才能进行苯甲酸标定或样品测量。';
    } else if (!(state.prep.sensor && state.prep.bath)) {
      step = 1; badge = 'STEP 01 / 05'; title = '完成仪器自检'; time = '约 1 分钟';
      desc = '连接 Pt100 探头与 ConST685，设定 ConST650 恒温槽，让量热系统处于稳定的热环境。';
      actions = `<button class="btn btn-primary" data-action="selfcheck" type="button">开始仪器自检</button>`;
      note = '提示：所有参数都可以在左侧调整，改变参数后需要重新完成相应步骤。';
    } else if (!calibrated) {
      step = 2; badge = 'STEP 02 / 05'; title = '标定量热系统热容'; time = '约 3 分钟';
      desc = '先用苯甲酸标准物质标定，得到弹体热容 C弹；也可以跳过后使用出厂值，但结果会缺少系统偏差修正。';
      actions = `
        <button class="btn btn-primary" data-action="calibrate" type="button">用苯甲酸标定</button>
        <button class="btn btn-ghost" data-action="skipcal" type="button">跳过，使用出厂值</button>`;
      note = '标定值越准确，后续食物燃烧热结果的系统偏差越小。';
    } else if (!state.prep.weighed) {
      step = 3; badge = 'STEP 03 / 05'; title = '称取食物样品'; time = '约 1 分钟';
      desc = `当前选择：${FOODS[state.food].name}，目标质量 ${state.sampleMass.toFixed(3)} g。将样品压片后放入氧弹燃烧皿。`;
      actions = `
        <button class="btn btn-primary" data-action="weigh" type="button">称量样品并记录</button>
        <button class="btn btn-ghost" data-action="recalibrate" type="button">重新标定</button>`;
      note = factory ? '当前使用出厂弹体热容，结果仅供参考。建议重新标定。' : `当前弹体热容 C弹 = ${getCbomb().toFixed(0)} J/K。`;
    } else if (!state.prep.loaded) {
      step = 3; badge = 'STEP 03 / 05'; title = '装弹并充氧'; time = '约 2 分钟';
      desc = `将 ${state.sampleMass.toFixed(3)} g ${FOODS[state.food].name} 与 ${state.cottonMass.toFixed(3)} g 引燃棉线装入氧弹，加入 ${formatThousands(state.waterVolume)} mL 内筒水并充氧。`;
      actions = `
        <button class="btn btn-primary" data-action="load" type="button">装弹并充氧至 ${state.oxygenPressure.toFixed(2)} MPa</button>
        <button class="btn btn-ghost" data-action="weigh" type="button">重新称量</button>`;
      note = state.oxygenPressure < 1.8 ? '当前充氧压力偏低，可能造成燃烧不完全，结果会偏低。' : '推荐充氧压力 2.0–3.0 MPa；充氧后需检查氧弹密封。';
    } else {
      step = 4; badge = 'STEP 04 / 05'; title = '点火，开始测量'; time = '约 10 分钟';
      desc = `系统已就绪：${state.sampleMass.toFixed(3)} g ${FOODS[state.food].name}，内筒水 ${formatThousands(state.waterVolume)} mL，氧弹 ${state.oxygenPressure.toFixed(2)} MPa。`;
      actions = `
        <button class="btn btn-warm" data-action="run" type="button">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3 4 5 6.4 5 10a5 5 0 0 1-10 0c0-3.6 2-6 5-10Z"/></svg>
          点火测量
        </button>
        <button class="btn btn-ghost" data-action="recalibrate" type="button">重新标定热容</button>`;
      note = state.oxygenPressure < 1.8 ? '警告：氧气不足，预计燃烧不完全。' : '点火前请确认氧弹已拧紧、排气阀关闭，人员退至安全距离。';
    }

    els.stepBadge.textContent = badge;
    els.guideTime.textContent = time;
    els.guideTitle.textContent = title;
    els.guideDesc.textContent = desc;
    els.guideActions.innerHTML = actions;
    els.guideNote.textContent = note;
    renderChecklist();
  }

  function renderChecklist() {
    const items = [
      { label: 'ConST685 CH1 / Pt100 温度链已连接', done: state.prep.sensor },
      { label: `ConST650 恒温槽稳定在 ${state.ambientTemp.toFixed(2)} °C`, done: state.prep.bath },
      { label: state.calibration ? (state.calibration.factory ? '使用出厂弹体热容 1 450 J/K' : `弹体热容已标定：${state.calibration.cbomb.toFixed(0)} J/K`) : '弹体热容尚未标定', done: calibDone(), optional: true },
      { label: `样品已称量：${state.sampleMass.toFixed(3)} g`, done: state.prep.weighed },
      { label: `氧弹已充氧：${state.oxygenPressure.toFixed(2)} MPa`, done: state.prep.loaded }
    ];
    const currentIndex = items.findIndex(item => !item.done && !item.optional);
    els.checklist.innerHTML = items.map((item, i) => `
      <li class="${item.done ? 'is-done' : ''}${item.optional ? ' is-optional' : ''}${i === currentIndex ? ' is-current' : ''}">
        <span class="check">✓</span><span>${item.label}</span>
      </li>
    `).join('');
  }

  /* ---------------- 操作 ---------------- */
  function startSelfCheck() {
    if (state.running || state.calibrating || state.selfChecking) return;
    state.selfChecking = true;
    setControlsDisabled(true);
    renderGuide();
    setLiveState('running', '仪器自检中');
    addLog('开始温度链自检，ConST650 恒温槽升温稳定中');
    setTimeout(() => {
      state.selfChecking = false;
      state.prep.sensor = true;
      state.prep.bath = true;
      setControlsDisabled(false);
      renderCalibration();
      renderGuide();
      renderFlow();
      updateIdleTemperature();
      setLiveState('ready', '温度链已稳定');
      addLog(`自检通过：CH1 偏差 +0.0004 °C，恒温槽 ${state.ambientTemp.toFixed(2)} °C`, true);
      toast('仪器自检通过，温度测量链已稳定');
      playTone(620, 0.09, 0.035);
    }, 1750);
  }

  function startCalibration() {
    if (state.running || state.calibrating || state.selfChecking) return;
    if (!state.prep.sensor || !state.prep.bath) {
      toast('请先完成仪器自检，再进行热容标定', 'warn');
      return;
    }
    if (state.prep.loaded || state.prep.weighed || state.result) {
      state.prep.loaded = false;
      state.prep.weighed = false;
      if (state.result) clearResultState();
      renderGuide();
      renderFlow();
      addLog('重新标定热容，已重置当前装样状态');
    }
    state.calibrating = true;
    state.calProgress = 0;
    setControlsDisabled(true);
    renderGuide();
    renderCalibration();
    setLiveState('running', '苯甲酸标定中');
    addLog(`开始苯甲酸标定：${STD_MASS.toFixed(4)} g，${state.oxygenPressure.toFixed(2)} MPa`);
    const started = performance.now();
    const timer = setInterval(() => {
      state.calProgress = Math.min(0.99, (performance.now() - started) / 2150);
      renderGuide();
      renderCalibration();
      if (state.calProgress >= 0.99) {
        clearInterval(timer);
        finishCalibration();
      }
    }, 70);
  }

  function finishCalibration() {
    const mw = waterMass();
    const capacityWater = mw * C_WATER;
    const eff = combustionEfficiency(state.oxygenPressure, STD_MASS);
    const qStdNominal = STD_MASS * CV_BENZOIC * 1000 + Q_WIRE - Q_HNO3;
    const trueTotal = qStdNominal * eff;
    const dTTrue = trueTotal / (C_BOMB_TRUE + capacityWater);
    const dTObs = dTTrue + gaussian(0, 0.0009);
    let cbomb = qStdNominal / dTObs - capacityWater + gaussian(0, 4.5);
    cbomb = Math.max(1150, Math.min(2100, cbomb));
    const dTStd = dTObs;
    state.calibration = {
      cbomb,
      dT: dTStd,
      factory: false,
      stdMass: STD_MASS,
      pressure: state.oxygenPressure,
      waterVolume: state.waterVolume,
      eff,
      timestamp: new Date()
    };
    state.calibrating = false;
    state.calProgress = 1;
    setControlsDisabled(false);
    renderCalibration();
    renderGuide();
    renderFlow();
    addLog(`标定完成：C弹 = ${cbomb.toFixed(0)} J/K，ΔT = ${dTStd.toFixed(4)} K`, true);
    setLiveState('ready', '热容标定完成');
    toast(`热容标定完成：C弹 = ${cbomb.toFixed(0)} J/K`);
    if (eff < 0.97) {
      addLog(`注意：标定压力偏低，燃烧完全度约 ${(eff * 100).toFixed(0)}%`, true);
      toast('标定压力偏低，热容结果可能偏高', 'warn');
    }
    playTone(540, 0.1, 0.03);
  }

  function skipCalibration() {
    if (state.running || state.calibrating || state.selfChecking) return;
    if (!state.prep.sensor || !state.prep.bath) {
      toast('请先完成仪器自检', 'warn');
      return;
    }
    state.calibration = {
      cbomb: C_BOMB_FACTORY,
      factory: true,
      dT: null,
      stdMass: null,
      pressure: state.oxygenPressure,
      waterVolume: state.waterVolume,
      timestamp: new Date()
    };
    renderCalibration();
    renderGuide();
    renderFlow();
    addLog('跳过热容标定，使用出厂弹体热容 1 450 J/K');
    toast('已使用出厂弹体热容，结果将带有系统偏差', 'warn');
    setLiveState('ready', '使用出厂热容');
  }

  function weighSample() {
    if (state.running || state.calibrating || state.selfChecking) return;
    if (!state.prep.sensor || !state.prep.bath) {
      toast('温度测量链尚未就绪，请先完成仪器自检', 'warn');
      return;
    }
    if (!calibDone()) {
      toast('请先完成热容标定或选择使用出厂值', 'warn');
      return;
    }
    state.prep.weighed = true;
    state.prep.loaded = false;
    renderGuide();
    renderFlow();
    addLog(`称量 ${FOODS[state.food].name} ${state.sampleMass.toFixed(3)} g，天平读数稳定`);
    toast(`样品已称量：${state.sampleMass.toFixed(3)} g`);
    playTone(480, 0.05, 0.025);
  }

  function loadBomb() {
    if (state.running || state.calibrating || state.selfChecking) return;
    if (!state.prep.weighed) {
      toast('请先称量样品', 'warn');
      return;
    }
    state.prep.loaded = true;
    renderGuide();
    renderFlow();
    addLog(`氧弹装配完成，充氧至 ${state.oxygenPressure.toFixed(2)} MPa，内筒水 ${formatThousands(state.waterVolume)} mL`);
    if (state.oxygenPressure < 1.8) {
      toast('充氧压力偏低，可能燃烧不完全', 'warn');
    } else {
      toast('氧弹已密封并充氧，准备点火');
    }
    setLiveState('ready', '氧弹已就绪');
    els.runToast.className = 'run-toast is-done';
    els.runToastTitle.textContent = '氧弹已就绪';
    els.runToastText.textContent = '点击“点火测量”开始记录';
    playTone(520, 0.06, 0.03);
  }

  function startMeasurement() {
    if (state.running || state.calibrating || state.selfChecking) return;
    if (!state.prep.sensor || !state.prep.bath || !state.prep.weighed || !state.prep.loaded) {
      toast('请按顺序完成自检、标定、称量和装样', 'warn');
      return;
    }
    if (!calibDone()) {
      toast('请先标定热容或选择出厂值', 'warn');
      return;
    }
    buildRun();
    state.running = true;
    state.runToken++;
    const token = state.runToken;
    setControlsDisabled(true);
    renderGuide();
    renderFlow();
    clearSceneEffects();
    setLiveState('running', '基线 · 数据采集中');
    els.chartEmpty.classList.add('is-hidden');
    els.runToast.className = 'run-toast';
    els.runToastTitle.textContent = '基线记录中';
    els.runToastText.textContent = 'ConST685 正在采集点火前水温';
    addLog('开始记录点火前基线，仿真 60 s 后点火', true);
    state.run.ignited = false;
    const startedAt = performance.now();
    let lastPhase = 'baseline';

    function frame(now) {
      if (token !== state.runToken) return;
      const progress = Math.min(1, (now - startedAt) / RUN_MS);
      const revealT = progress * RUN_SECONDS;
      const sample = sampleCurve(state.run.points, revealT);
      state.run.revealT = revealT;
      state.run.currentTemp = sample.temp;
      state.run.currentDt = sample.temp - state.run.initialTemp;
      updateTemperatureUi(sample.temp, state.run.currentDt);
      drawChart();

      if (revealT >= 60 && !state.run.ignited) igniteRun();

      if (revealT >= 60 && revealT < 180) {
        if (lastPhase !== 'burn') {
          lastPhase = 'burn';
          setLiveState('running', '燃烧 · 热量传递中');
        }
        els.runToastText.textContent = `Q 传递中 · 实时温升 ${state.run.currentDt.toFixed(3)} K`;
      } else if (revealT >= 180 && revealT < 420) {
        if (lastPhase !== 'cool') {
          lastPhase = 'cool';
          els.scene.classList.remove('is-burning');
          els.scene.classList.add('is-transferring');
          els.runToast.className = 'run-toast';
          els.runToastTitle.textContent = '燃烧结束 · 温度见顶';
          els.runToastText.textContent = '放热停止，内筒水开始向环境缓慢散热';
          setLiveState('running', '散热 · 数据采集中');
        }
      } else if (revealT >= 420) {
        if (lastPhase !== 'settle') {
          lastPhase = 'settle';
          els.scene.classList.remove('is-transferring');
          els.runToast.className = 'run-toast';
          els.runToastTitle.textContent = '末期基线 · 记录散热';
          els.runToastText.textContent = '温度按固定斜率下降，记录到 10 min 用于外推校正';
          setLiveState('running', '末期基线 · 数据采集中');
        }
      }
      if (progress < 1) requestAnimationFrame(frame);
      else finishRun(false);
    }
    requestAnimationFrame(frame);
  }

  function igniteRun() {
    if (!state.run || state.run.ignited) return;
    state.run.ignited = true;
    els.scene.classList.add('is-igniting', 'is-burning');
    els.runToast.className = 'run-toast is-burning';
    els.runToastTitle.textContent = '点火成功 · 燃烧放热';
    els.runToastText.textContent = '热量 Q 正从氧弹传向内筒水';
    addLog('点火成功，氧弹内样品燃烧，热量传向内筒水', true);
    playIgnition();
    setTimeout(() => els.scene.classList.remove('is-igniting'), 420);
  }

  function buildRun() {
    const food = FOODS[state.food];
    const mw = waterMass();
    const cTotal = getCbomb() + mw * C_WATER;
    const eff = combustionEfficiency(state.oxygenPressure, state.sampleMass);
    const qFoodTrue = state.sampleMass * 1000 * food.cv * eff;
    const qCotton = state.cottonMass * 1000 * CV_COTTON;
    const qTotalTrue = qFoodTrue + qCotton + Q_WIRE - Q_HNO3;
    const dTTrue = qTotalTrue / cTotal;
    const targetDt = Math.max(0.12, dTTrue + gaussian(0, 0.00055));
    const t0 = state.ambientTemp + 0.002 + gaussian(0, 0.00035);
    const TAU = 26;        // 主期升温时间常数 / s
    const COOL = 0.00085;  // 末期散热速率 / (K·s⁻¹)，按与环境温差近似为线性漂移
    const points = [];
    for (let t = 0; t <= RUN_SECONDS; t++) {
      let temp;
      if (t <= 60) {
        temp = t0 + 0.0000025 * t + gaussian(0, 0.00011);
      } else {
        const s = t - 60;
        const rise = targetDt * (1 - Math.exp(-s / TAU));
        // 放热逐渐被散热抵消：越过最高点后，温度按散热速率缓慢下降，不会停在最高点
        temp = t0 + rise - COOL * s + gaussian(0, 0.00013);
      }
      points.push({ t, temp });
    }

    /* 雷诺校正：前期(0–60 s)、末期(540–600 s)各拟合一条直线，
       外推到主期温升达到 60% 的时刻，两线之差即校正温升 ΔT */
    const fitLine = (from, to) => {
      const seg = points.filter(p => p.t >= from && p.t <= to);
      const n = seg.length;
      const sx = seg.reduce((a, p) => a + p.t, 0);
      const sy = seg.reduce((a, p) => a + p.temp, 0);
      const sxx = seg.reduce((a, p) => a + p.t * p.t, 0);
      const sxy = seg.reduce((a, p) => a + p.t * p.temp, 0);
      const denom = n * sxx - sx * sx;
      const slope = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
      const intercept = (sy - slope * sx) / n;
      return { slope, intercept, at: tt => intercept + slope * tt };
    };
    const preFit = fitLine(0, 60);
    const postFit = fitLine(540, RUN_SECONDS);
    const peak = points.reduce((m, p) => (p.temp > m.temp ? p : m), points[0]);
    const tIgnition = 60;
    const baselineAtIgnition = preFit.at(tIgnition);
    const sixtyPercent = baselineAtIgnition + 0.6 * (peak.temp - baselineAtIgnition);
    const tCorr = (points.find(p => p.t > tIgnition && p.temp >= sixtyPercent) || { t: tIgnition + 30 }).t;
    const initialTemp = preFit.at(45);
    const finalTemp = postFit.at(570);
    const dTRead = postFit.at(tCorr) - preFit.at(tCorr);
    const qTotalMeasured = cTotal * dTRead;
    const qFoodMeasured = qTotalMeasured - qCotton - Q_WIRE + Q_HNO3;
    const cv = Math.max(0.5, qFoodMeasured / (state.sampleMass * 1000));
    const kcal = cv * 100 / 4.184;
    const ref = food.cv;
    const deviation = (cv - ref) / ref * 100;

    const uC = state.calibration.factory ? C_BOMB_TRUE * 0.03 : Math.max(3.5, C_BOMB_TRUE * 0.0042);
    const uDt = 0.0012;
    const uMass = 0.0002;
    const baseRel = 0.0042;
    const relU = Math.sqrt(
      Math.pow(uC / cTotal, 2) +
      Math.pow(uDt / Math.max(0.1, dTRead), 2) +
      Math.pow(uMass / state.sampleMass, 2) +
      Math.pow(baseRel, 2) +
      Math.pow((1 - eff) * 0.45, 2)
    );
    const uKj = cv * relU * 2;
    const uKcal = uKj * 100 / 4.184;

    const warnings = [];
    if (state.calibration.factory) warnings.push('未进行苯甲酸标定，结果按出厂弹体热容计算，系统偏差未修正。');
    if (eff < 0.97) warnings.push(`充氧压力偏低，估算燃烧完全度约 ${(eff * 100).toFixed(0)}%，结果可能偏低。`);
    if (state.cottonMass >= 0.1) warnings.push('引燃棉线热贡献较大，虽然已扣除，但其不确定度会放大测量误差。');
    if (state.waterVolume < 2250 || state.waterVolume > 2750) warnings.push('内筒水量偏离推荐区间，温升与热损失条件发生变化，建议在 2 300–2 700 mL 范围实验。');
    if (Math.abs(deviation) > 5) warnings.push('结果与参考燃烧热偏差超过 5%，请检查燃烧完全度、热容标定和称量步骤。');

    const data = points;
    state.run = {
      points: data,
      revealT: 0,
      currentTemp: initialTemp,
      currentDt: 0,
      initialTemp,
      finalTemp,
      dTRead,
      preFit,
      postFit,
      tCorr,
      peakTemp: peak.temp,
      peakT: peak.t,
      foodKey: state.food,
      sampleMass: state.sampleMass,
      cottonMass: state.cottonMass,
      waterVolume: state.waterVolume,
      oxygenPressure: state.oxygenPressure,
      ambientTemp: state.ambientTemp,
      cbomb: getCbomb(),
      cTotal,
      eff,
      qTotal: qTotalMeasured,
      qFood: qFoodMeasured,
      cv,
      kcal,
      ref,
      deviation,
      uKj,
      uKcal,
      relU,
      warnings,
      timestamp: new Date()
    };
  }

  function finishRun(fast = false) {
    if (!state.running || !state.run) return;
    state.running = false;
    state.runToken++;
    clearSceneEffects();
    const run = state.run;
    run.revealT = RUN_SECONDS;
    run.currentTemp = run.finalTemp;
    state.result = run;
    setControlsDisabled(false);
    renderGuide();
    renderFlow();
    renderResult();
    updateTemperatureUi(run.finalTemp, run.dTRead);
    drawChart();
    setLiveState('ready', '测量完成');
    els.runToast.className = 'run-toast is-done';
    els.runToastTitle.textContent = '测量完成';
    els.runToastText.textContent = `校正温升 ${run.dTRead.toFixed(3)} K`;
    addLog(`测量完成：ΔT = ${run.dTRead.toFixed(4)} K，${run.cv.toFixed(2)} kJ/g`, true);
    toast(`测量完成：${Math.round(run.kcal)} kcal/100 g`);
    playTone(740, 0.16, 0.03);
    if (fast) addLog('用户快进至结果，曲线按完整 10 min 数据结算');
  }

  function repeatExperiment() {
    if (state.running || state.calibrating) return;
    state.result = null;
    state.run = null;
    state.prep.weighed = false;
    state.prep.loaded = false;
    els.resultContent.hidden = true;
    els.resultEmpty.hidden = false;
    els.chartEmpty.classList.remove('is-hidden');
    clearSceneEffects();
    updateIdleTemperature();
    indicateIdle();
    renderGuide();
    renderFlow();
    renderResult();
    renderControlState();
    drawChart();
    addLog('开始重复测量，保留当前热容标定值');
    toast('已准备重复测量，请重新称量与装样');
  }

  function renderResult() {
    const run = state.result;
    if (!run) {
      els.resultContent.hidden = true;
      els.resultEmpty.hidden = false;
      return;
    }
    els.resultEmpty.hidden = true;
    els.resultContent.hidden = false;
    els.resultFood.textContent = FOODS[run.foodKey].name;
    els.resultKj.textContent = run.cv.toFixed(2);
    els.resultRef.textContent = `${run.ref.toFixed(2)} kJ/g`;
    const devText = `${run.deviation >= 0 ? '+' : ''}${run.deviation.toFixed(1)}%`;
    els.resultDev.textContent = devText;
    els.resultDev.className = Math.abs(run.deviation) <= 2 ? 'is-good' : (Math.abs(run.deviation) > 5 ? 'is-warn' : '');
    els.resultDt.textContent = `${run.dTRead.toFixed(3)} K`;
    els.resultC.textContent = `${(run.cTotal / 1000).toFixed(2)} kJ/K`;
    els.resultMass.textContent = `${run.sampleMass.toFixed(3)} g`;
    els.resultU.textContent = `± ${run.uKcal.toFixed(1)} kcal`;
    if (run.warnings.length) {
      const shown = run.warnings.slice(0, 2);
      if (run.warnings.length > 2) shown.push(`另有 ${run.warnings.length - 2} 项提示，详见实验报告。`);
      els.resultWarning.hidden = false;
      els.resultWarning.innerHTML = shown.join('<br>');
    } else {
      els.resultWarning.hidden = true;
    }
    animateNumber(els.resultKcal, Math.round(run.kcal), 700);
  }

  function renderCalibration() {
    if (state.calibration) {
      const cal = state.calibration;
      els.calibDot.classList.add('is-on');
      if (cal.factory) {
        els.calibState.textContent = '使用出厂值';
        els.calibDetail.textContent = '未做系统偏差修正 · C弹 = 1 450 J/K';
        els.calibDot.style.background = '#ee9a3c';
        els.calibDot.style.boxShadow = '0 0 0 4px #fff3e7';
        els.btnCalibrate.innerHTML = iconRefresh() + '重新标定热容';
      } else {
        els.calibState.textContent = '热容已标定';
        els.calibDetail.textContent = `C弹 = ${cal.cbomb.toFixed(0)} J/K · ΔT标 = ${cal.dT.toFixed(3)} K`;
        els.calibDot.style.background = '';
        els.calibDot.style.boxShadow = '';
        els.btnCalibrate.innerHTML = iconRefresh() + '再次标定热容';
      }
    } else if (state.calibrating) {
      els.calibDot.classList.remove('is-on');
      els.calibDot.style.background = '';
      els.calibDot.style.boxShadow = '';
      els.calibState.textContent = `正在标定 ${Math.round(state.calProgress * 100)}%`;
      els.calibDetail.textContent = '燃烧苯甲酸标准物质，反推弹体热容…';
      els.btnCalibrate.disabled = true;
      els.btnCalibrate.innerHTML = `<span class="spinner" style="border-color:rgba(11,99,182,.2);border-top-color:#0b63b6"></span>标定中…`;
      return;
    } else {
      els.calibDot.classList.remove('is-on');
      els.calibDot.style.background = '';
      els.calibDot.style.boxShadow = '';
      els.calibState.textContent = '尚未标定';
      els.calibDetail.textContent = '将使用出厂弹体热容 1 450 J/K';
      els.btnCalibrate.innerHTML = iconRefresh() + '用苯甲酸标定热容';
    }
    els.btnCalibrate.disabled = state.running || state.calibrating || state.selfChecking;
  }

  function iconRefresh() {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.34-5.66M4 4v5h5"/></svg>`;
  }

  function renderControlState() {
    setControlsDisabled(false);
    renderCalibration();
  }

  function setControlsDisabled(disabled) {
    [els.sampleMass, els.cottonMass, els.waterVolume, els.oxygenPressure, els.ambientTemp].forEach(i => { i.disabled = disabled; });
    $$('.food-btn', els.foodGrid).forEach(b => { b.disabled = disabled; });
    els.btnCalibrate.disabled = disabled;
  }

  function setLiveState(kind, text) {
    els.liveState.className = `live-state${kind === 'running' ? ' is-running' : kind === 'ready' ? ' is-ready' : ''}`;
    els.liveState.innerHTML = `<i></i><span>${text}</span>`;
    els.footerStatus.textContent = text;
  }

  /* ---------------- 结果与数据 ---------------- */
  function mean(arr) {
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  function sampleCurve(points, t) {
    const clamped = Math.max(0, Math.min(RUN_SECONDS, t));
    const i = Math.min(points.length - 1, Math.floor(clamped));
    if (i >= points.length - 1) return points[points.length - 1];
    const a = points[i], b = points[i + 1];
    const frac = clamped - i;
    return { t: clamped, temp: a.temp + (b.temp - a.temp) * frac };
  }

  function formatThousands(value) {
    return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function animateNumber(el, target, duration) {
    const start = performance.now();
    const from = Number(el.textContent.replace(/[^\d.-]/g, '')) || 0;
    function step(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(from + (target - from) * eased).toString();
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------------- 曲线绘制 ---------------- */
  function initChart() {
    drawChart();
  }

  function chartSize() {
    const rect = els.chart.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(300, Math.round(rect.width));
    const height = Math.max(120, Math.round(rect.height));
    if (els.chart.width !== Math.round(width * dpr) || els.chart.height !== Math.round(height * dpr)) {
      els.chart.width = Math.round(width * dpr);
      els.chart.height = Math.round(height * dpr);
    }
    const ctx = els.chart.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width, height };
  }

  function drawChart() {
    if (!els.chart) return;
    const { ctx, width, height } = chartSize();
    ctx.clearRect(0, 0, width, height);
    const pad = { l: 43, r: 12, t: 10, b: 24 };
    const plotW = width - pad.l - pad.r;
    const plotH = height - pad.t - pad.b;
    if (plotW <= 0 || plotH <= 0) return;

    const run = state.run;
    const hasData = !!(run && run.points && run.points.length);
    const visibleT = hasData ? (state.result ? RUN_SECONDS : Math.max(0, run.revealT || 0)) : 0;
    let yMin = state.ambientTemp - 0.06;
    let yMax = state.ambientTemp + 0.65;
    if (hasData) {
      const temps = run.points.slice(0, Math.max(2, Math.floor(visibleT) + 1)).map(p => p.temp);
      if (run.preFit) temps.push(run.preFit.at(45));
      if (run.postFit && visibleT >= 540) temps.push(run.postFit.at(RUN_SECONDS), run.postFit.at(run.tCorr));
      yMin = Math.min(...temps) - 0.045;
      yMax = Math.max(...temps) + 0.11;
      if (yMax - yMin < 0.35) { yMax = yMin + 0.35; }
    }
    yMin = Math.floor(yMin * 20) / 20;
    yMax = Math.ceil(yMax * 20) / 20;
    const yRange = yMax - yMin;

    const x = t => pad.l + (t / RUN_SECONDS) * plotW;
    const y = v => pad.t + (1 - (v - yMin) / yRange) * plotH;

    // background
    ctx.fillStyle = '#fbfdfe';
    ctx.fillRect(pad.l, pad.t, plotW, plotH);

    // grid
    ctx.strokeStyle = '#e9f0f5';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    for (let i = 0; i <= 5; i++) {
      const yy = pad.t + (plotH / 5) * i;
      ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(width - pad.r, yy); ctx.stroke();
      const val = yMax - (yRange / 5) * i;
      ctx.fillStyle = '#97a8b4';
      ctx.font = '8px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(val.toFixed(yRange < 1 ? 3 : 2), pad.l - 7, yy + 2.5);
    }
    for (let i = 0; i <= 5; i++) {
      const xx = pad.l + (plotW / 5) * i;
      ctx.beginPath(); ctx.moveTo(xx, pad.t); ctx.lineTo(xx, pad.t + plotH); ctx.stroke();
      ctx.fillStyle = '#a2b1bb';
      ctx.font = '8px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = i === 5 ? 'right' : 'center';
      ctx.fillText(i === 5 ? '10 min' : `${i * 2}`, xx, height - 7);
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#9aabb6';
    ctx.font = '8px "Microsoft YaHei UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('°C', 7, 8);

    if (!hasData) {
      // subtle target lines
      return;
    }

    const points = run.points;
    const endT = Math.min(RUN_SECONDS, visibleT);
    const visiblePoints = points.filter(p => p.t <= endT);

    // 雷诺外推：前期、末期两条基线外推到校正时刻
    if (run.preFit && visibleT >= 60) {
      const endT = Math.min(RUN_SECONDS, run.tCorr + 45);
      ctx.strokeStyle = 'rgba(96, 128, 148, .85)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x(0), y(run.preFit.at(0)));
      ctx.lineTo(x(endT), y(run.preFit.at(endT)));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (run.postFit && visibleT >= 540) {
      ctx.strokeStyle = 'rgba(238, 139, 57, .9)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x(run.tCorr), y(run.postFit.at(run.tCorr)));
      ctx.lineTo(x(RUN_SECONDS), y(run.postFit.at(RUN_SECONDS)));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // ignition marker
    if (visibleT >= 60) {
      ctx.strokeStyle = 'rgba(238, 120, 23, .55)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(x(60), pad.t + 4); ctx.lineTo(x(60), pad.t + plotH); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#d9771e';
      ctx.font = '7px "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('点火', x(60) + 4, pad.t + 12);
    }

    // area fill
    if (visiblePoints.length > 1) {
      const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + plotH);
      grad.addColorStop(0, 'rgba(20, 135, 212, .15)');
      grad.addColorStop(1, 'rgba(20, 135, 212, 0)');
      ctx.beginPath();
      ctx.moveTo(x(visiblePoints[0].t), pad.t + plotH);
      visiblePoints.forEach(p => ctx.lineTo(x(p.t), y(p.temp)));
      ctx.lineTo(x(visiblePoints[visiblePoints.length - 1].t), pad.t + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // curve
    ctx.beginPath();
    visiblePoints.forEach((p, i) => {
      const xx = x(p.t), yy = y(p.temp);
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    });
    ctx.strokeStyle = '#0e7ec4';
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // initial marker
    if (visibleT >= 60) {
      const iy = y(run.initialTemp);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#3b7fa8';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x(45), iy, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#668495';
      ctx.font = '7px "Cascadia Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText('T₀', x(45) - 5, iy - 4);
    }
    // final marker（落在末期基线上）
    if (visibleT >= 540) {
      const fy = y(run.postFit ? run.postFit.at(570) : run.finalTemp);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#d9771e';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x(570), fy, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c47122';
      ctx.font = '7px "Cascadia Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('T₁', x(570) + 5, fy - 4);
    }

    // ΔT 标注：校正时刻上，两条外推基线的差值
    if (run.preFit && run.postFit && visibleT >= 540) {
      const tc = run.tCorr;
      const yTop = y(run.postFit.at(tc));
      const yBot = y(run.preFit.at(tc));
      const xx = x(tc);
      ctx.strokeStyle = 'rgba(217, 119, 30, .95)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xx, yTop); ctx.lineTo(xx, yBot); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(xx - 4, yTop); ctx.lineTo(xx + 4, yTop);
      ctx.moveTo(xx - 4, yBot); ctx.lineTo(xx + 4, yBot);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(xx, yTop, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(xx, yBot, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(217, 119, 30, .95)';
      ctx.beginPath(); ctx.arc(xx, yTop, 2.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(xx, yBot, 2.4, 0, Math.PI * 2); ctx.stroke();

      const label = `ΔT = ${run.dTRead.toFixed(3)} K`;
      ctx.font = '600 7.5px "Cascadia Mono", Consolas, monospace';
      const tw = ctx.measureText(label).width + 10;
      let bx = xx + 7;
      if (bx + tw > width - pad.r) bx = xx - tw - 7;
      const by = Math.max(pad.t + 2, (yTop + yBot) / 2 - 8);
      roundRect(ctx, bx, by, tw, 15, 4);
      ctx.fillStyle = 'rgba(255, 248, 240, .95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(217, 119, 30, .45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#b4651a';
      ctx.textAlign = 'left';
      ctx.fillText(label, bx + 5, by + 10.5);
    }

    // live dot
    if (!state.result && visiblePoints.length) {
      const last = visiblePoints[visiblePoints.length - 1];
      ctx.fillStyle = 'rgba(238, 120, 23, .16)';
      ctx.beginPath(); ctx.arc(x(last.t), y(last.temp), 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f07b1e';
      ctx.beginPath(); ctx.arc(x(last.t), y(last.temp), 3, 0, Math.PI * 2); ctx.fill();
    }

    // hover crosshair
    if (state.hoverT !== null && state.hoverT <= visibleT) {
      const pt = sampleCurve(points, state.hoverT);
      const hx = x(pt.t), hy = y(pt.temp);
      ctx.strokeStyle = 'rgba(59, 96, 118, .25)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, pad.t + plotH); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#205a7e';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(hx, hy, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      const label = `${(pt.t / 60).toFixed(2)} min  ${pt.temp.toFixed(4)} °C`;
      ctx.font = '600 7.5px "Cascadia Mono", Consolas, monospace';
      const tw = ctx.measureText(label).width + 12;
      let bx = hx + 8;
      if (bx + tw > width - pad.r) bx = hx - tw - 8;
      const by = Math.max(pad.t + 2, hy - 24);
      roundRect(ctx, bx, by, tw, 17, 4);
      ctx.fillStyle = 'rgba(14, 36, 51, .9)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(label, bx + 6, by + 11.5);
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function onChartMove(e) {
    if (!state.run) return;
    const rect = els.chart.getBoundingClientRect();
    const padL = 43, padR = 12;
    const plotW = rect.width - padL - padR;
    const px = e.clientX - rect.left;
    if (px < padL || px > rect.width - padR) { state.hoverT = null; drawChart(); return; }
    const t = ((px - padL) / plotW) * RUN_SECONDS;
    state.hoverT = Math.max(0, Math.min(RUN_SECONDS, t));
    drawChart();
  }

  /* ---------------- 报告 / CSV ---------------- */
  function openReport() {
    if (!state.result) {
      toast('请先完成一次测量', 'warn');
      return;
    }
    $('#reportBody').innerHTML = buildReportHtml(state.result);
    openModal('reportModal');
  }

  function buildReportHtml(run) {
    const food = FOODS[run.foodKey];
    const d = run.timestamp;
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const sampleRows = [0, 60, 90, 120, 180, 240, 360, 480, 600].map(t => {
      const p = sampleCurve(run.points, t);
      let phase = '基线';
      if (t === 60) phase = '点火';
      else if (t > 60 && t < 220) phase = '燃烧上升';
      else phase = '散热 / 末期基线';
      return `<tr><td>${t}</td><td>${p.temp.toFixed(4)}</td><td>${phase}</td></tr>`;
    }).join('');
    const calText = state.calibration.factory
      ? '使用出厂弹体热容 1 450 J/K（未标定）'
      : `苯甲酸标定，C弹 = ${state.calibration.cbomb.toFixed(0)} J/K`;
    const conclusion = `测得 ${food.name} 的燃烧热为 <strong>${run.cv.toFixed(2)} kJ/g</strong>，即 <strong>${Math.round(run.kcal)} kcal/100 g</strong>，与参考值 ${run.ref.toFixed(2)} kJ/g 的相对偏差为 ${run.deviation >= 0 ? '+' : ''}${run.deviation.toFixed(1)}%。${run.warnings.length ? '测量条件存在以下提示，结果解释时需注意。' : '本次测量条件处于推荐范围，结果与参考值吻合较好。'}`;

    return `
      <div class="report-brandline">
        <div><b>CONST · VIRTUAL LAB</b><span>北京康斯特仪表 · 温度测量链</span></div>
        <small>REPORT / ${dateStr}</small>
      </div>
      <h2>食物燃烧热值测量实验报告</h2>
      <p class="report-subtitle">氧弹量热法 · 虚拟仿真实验 · 数据仅用于教学</p>
      <div class="report-meta">
        <div><span>实验样品</span><b>${food.name}</b></div>
        <div><span>样品质量</span><b>${run.sampleMass.toFixed(3)} g</b></div>
        <div><span>内筒水量</span><b>${formatThousands(run.waterVolume)} mL</b></div>
        <div><span>充氧压力</span><b>${run.oxygenPressure.toFixed(2)} MPa</b></div>
        <div><span>引燃棉线</span><b>${run.cottonMass.toFixed(3)} g</b></div>
        <div><span>环境温度</span><b>${run.ambientTemp.toFixed(1)} °C</b></div>
        <div><span>系统热容</span><b>${(run.cTotal / 1000).toFixed(2)} kJ/K</b></div>
        <div><span>校正温升 ΔT</span><b>${run.dTRead.toFixed(4)} K</b></div>
      </div>

      <div class="report-section">
        <h3>一、实验原理</h3>
        <p>将已知质量的食物样品置于高压纯氧的氧弹中完全燃烧，释放的热量被内筒水与量热系统吸收。由系统热容和校正温升求得总放热量，扣除引燃棉线、点火丝与硝酸生成热后，得到样品的燃烧热。</p>
        <p>量热系统与环境始终有热交换，温度越过最高点后会按固定斜率缓慢下降，直接取最高点会高估温升。本实验用雷诺校正：分别拟合点火前与末期的基线，外推到主期温升达到 60% 的时刻（t = ${run.tCorr.toFixed(0)} s），两条外推线之差即校正温升 ΔT。</p>
        <div class="report-formula">Q总 = (C弹 + m水·c水) · ΔT<br>Q食物 = Q总 − m引·CV引 − Q点火丝 + Q硝酸<br>CV = Q食物 / m样</div>
      </div>

      <div class="report-section">
        <h3>二、标定与测量条件</h3>
        <p>${calText}。量热系统热容 C总 = ${(run.cTotal / 1000).toFixed(3)} kJ/K。${run.eff < 0.97 ? `本次充氧压力下估算燃烧完全度约 ${(run.eff * 100).toFixed(0)}%，结果可能偏低。` : '本次充氧压力处于推荐范围，样品燃烧完全。'}</p>
      </div>

      <div class="report-section">
        <h3>三、温度记录（节选）</h3>
        <table class="report-table">
          <thead><tr><th>时间 / s</th><th>ConST685 温度 / °C</th><th>阶段</th></tr></thead>
          <tbody>${sampleRows}</tbody>
        </table>
      </div>

      <div class="report-highlight">
        <div><span>质量热值</span><strong>${run.cv.toFixed(2)}</strong><small>kJ/g，扩展不确定度 ± ${run.uKj.toFixed(2)} kJ/g（k = 2）</small></div>
        <div><span>营养学单位折算</span><strong>${Math.round(run.kcal)}</strong><small>kcal/100 g，± ${run.uKcal.toFixed(1)} kcal</small></div>
      </div>
      <div class="report-section">
        <h3>四、结果与讨论</h3>
        <p>${conclusion}</p>
        ${run.warnings.length ? `<div class="report-warning">${run.warnings.join('<br>')}</div>` : ''}
        <p style="margin-top:5px">注意：氧弹量热法测得的是燃烧热（总能量），不等同于人体可吸收的代谢能。食品标签上的“卡路里”通常为可代谢能量，两者概念相近但不相等。</p>
      </div>
      <div class="report-sign"><span>实验日期：${dateStr}</span><span>仪器：ConST685 / ConST602 / ConST650 / Pt100</span><span>签名：____________</span></div>
    `;
  }

  function downloadCsv() {
    if (!state.result) {
      toast('请先完成一次测量', 'warn');
      return;
    }
    const run = state.result;
    const food = FOODS[run.foodKey];
    const rows = [];
    rows.push(['实验名称', '食物燃烧热值测量（氧弹量热法）']);
    rows.push(['样品', food.name]);
    rows.push(['样品质量(g)', run.sampleMass.toFixed(3)]);
    rows.push(['引燃棉线质量(g)', run.cottonMass.toFixed(3)]);
    rows.push(['内筒水量(mL)', run.waterVolume]);
    rows.push(['充氧压力(MPa)', run.oxygenPressure.toFixed(2)]);
    rows.push(['环境温度(°C)', run.ambientTemp.toFixed(1)]);
    rows.push(['系统热容(kJ/K)', (run.cTotal / 1000).toFixed(3)]);
    rows.push(['校正温升(K)', run.dTRead.toFixed(4)]);
    rows.push(['雷诺外推时刻(s)', run.tCorr.toFixed(1)]);
    rows.push(['前期基线斜率(K/s)', run.preFit.slope.toExponential(3)]);
    rows.push(['末期基线斜率(K/s)', run.postFit.slope.toExponential(3)]);
    rows.push(['燃烧热(kJ/g)', run.cv.toFixed(3)]);
    rows.push(['燃烧热(kcal/100g)', run.kcal.toFixed(1)]);
    rows.push(['扩展不确定度(kJ/g, k=2)', run.uKj.toFixed(3)]);
    rows.push(['参考值(kJ/g)', run.ref.toFixed(2)]);
    rows.push(['相对偏差(%)', run.deviation.toFixed(2)]);
    rows.push([]);
    rows.push(['时间(s)', '温度(°C)', '阶段']);
    run.points.forEach(p => {
      let phase = '基线';
      if (p.t === 60) phase = '点火';
      else if (p.t > 60 && p.t < 220) phase = '燃烧上升';
      else phase = '散热/末期基线';
      rows.push([p.t, p.temp.toFixed(4), phase]);
    });
    const csv = '\uFEFF' + rows.map(r => r.map(csvEscape).join(',')).join('\r\n');
    downloadBlob(csv, `燃烧热实验_${food.name}_${dateFile()}.csv`, 'text/csv;charset=utf-8');
    addLog('温度数据与计算结果已导出为 CSV');
    toast('CSV 数据已下载');
  }

  function csvEscape(value) {
    const s = String(value == null ? '' : value);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function dateFile() {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function downloadBlob(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------------- 日志 / 提示 / 弹窗 ---------------- */
  function addLog(text, strong = false) {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    state.logs.unshift({ time, text, strong });
    state.logs = state.logs.slice(0, 18);
    renderLogs();
  }

  function renderLogs() {
    if (!state.logs.length) {
      els.logList.innerHTML = '<div class="log-item"><span>暂无实验记录</span></div>';
      return;
    }
    els.logList.innerHTML = state.logs.map(l => `
      <div class="log-item${l.strong ? ' is-strong' : ''}"><time>${l.time}</time><span>${l.text}</span></div>
    `).join('');
  }

  function toast(message, type = 'info', duration = 3600) {
    const existing = $$('.toast', els.toastRoot);
    if (existing.length >= 3) existing[0].remove();
    const div = document.createElement('div');
    div.className = `toast${type === 'warn' ? ' is-warn' : type === 'error' ? ' is-error' : ''}`;
    div.innerHTML = `<i></i><span>${message}</span>`;
    els.toastRoot.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transform = 'translateY(4px)';
      div.style.transition = '.2s';
      setTimeout(() => div.remove(), 220);
    }, duration);
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const closeBtn = $('.modal-close', modal);
    if (closeBtn) setTimeout(() => closeBtn.focus(), 30);
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.hidden = true;
    if (!document.querySelector('.modal:not([hidden])')) document.body.style.overflow = '';
  }

  function showChartInfo() {
    toast('读数方法（雷诺校正）：记录点火前 60 s 的基线，燃烧结束后再记 60 s 散热基线，把两条基线外推到主期温升达到 60% 的时刻，两条外推线的温差才是校正温升 ΔT。', 'info', 7600);
  }

  function toggleSound() {
    state.sound = !state.sound;
    els.btnSound.classList.toggle('is-muted', !state.sound);
    els.btnSound.setAttribute('aria-label', state.sound ? '关闭声音' : '开启声音');
    if (state.sound) {
      ensureAudio();
      playTone(600, 0.05, 0.035);
      toast('实验音效已开启');
    } else {
      toast('实验音效已关闭');
    }
  }

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function playIgnition() {
    if (!state.sound) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.5);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.7);
  }

  function playTone(freq, duration, volume) {
    if (!state.sound) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now); osc.stop(now + duration + 0.02);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
