import { parseNumbers, detectModelFromSequences } from "./detector.js";
import {
  PRESET_PROVIDERS,
  CHALLENGE_PROMPTS,
  executeChallengeQuery,
  buildCurlSnippet,
  CorsBlockedError,
} from "./api-client.js";

let MODEL_BANK = null;
let DEMO_SAMPLES = null;
let activeAbort = null;
let currentMode = "api"; // "api" | "manual"
let selectedPresetId = "deepseek";
let currentLang = localStorage.getItem("uc_llm_fp_lang") || "zh"; // Default Chinese!
let lastResultCache = null;

const I18N = {
  zh: {
    pageTitle: "UC-LLM-FP · 大语言模型数值分布指纹与 API 身份核验",
    langToggle: "English",
    loadingBank: "正在加载模型参考指纹库…",
    bankReady: (m, f) => `已就绪 · 收录 ${m} 个参考模型（覆盖 ${f} 大模型家族）`,
    bankFail: "加载模型指纹库失败",
    heroTitle: "UC-LLM-FP · 大语言模型数值指纹核验",
    heroDesc: (m) =>
      `通过让模型直接生成无语义的 <code>[1, 355]</code> 整数序列，比对 ${m} 个参考模型的数值偏好分布——融合自适应高斯云变换、正态云雾化与数据场开放集检测，识别 API 背后的真实模型。`,
    openRefBtn: (m) => `浏览 ${m} 个参考模型`,
    tabApi: "一键请求 API 检测",
    tabManual: "手动粘贴序列（免跨域）",
    lblPresets: "快捷接口预设",
    hintPresets: "点击自动填入 Base URL 与协议",
    corsReadyPrefix: "支持浏览器直连：",
    corsWarnPrefix: "跨域提示：",
    lblProtocol: "接口协议",
    lblBaseUrl: "接口地址 (Base URL)",
    hintBaseUrl: "支持官方或任意第三方中转地址",
    lblApiKey: "API Key",
    hintApiKey: "仅保存在当前浏览器内存中",
    lblModel: "请求模型名称 (Model ID)",
    lblRounds: "测试轮数",
    optR3: "3 轮（推荐）",
    optR1: "1 轮（快速预览）",
    optR5: "5 轮（高精度）",
    lblTemp: "采样温度 (Temp)",
    sumCors: "跨域 (CORS) 与代理设置（可选）",
    lblCorsMode: "连接方式",
    optCorsAuto: "自动（优先直连，遇 CORS 拦截自动走代理）",
    optCorsDirect: "仅浏览器直接请求",
    optCorsProxy: "始终通过下方 CORS 代理转发",
    lblProxyUrl: "无状态 CORS 代理地址",
    hintProxyUrl: "Cloudflare Worker 或本地转发",
    corsHelpNote:
      "DeepSeek、Kimi、百炼 Qwen、阶跃星辰、OpenRouter、Anthropic 与 Google Gemini 均可浏览器直连。若第三方中转站未配置 <code>Access-Control-Allow-Origin</code>，可部署仓库内的 <code>worker/cors-proxy-worker.js</code> 或本地运行 <code>node local-proxy/cors-proxy.mjs</code>。",
    runApiBtn: "开始一键指纹识别",
    stopApiBtn: "停止采样",
    privacyNote:
      "纯静态本地网页应用。您的 API Key 不会被存储或上传，仅直接发送至所填目标接口（或您自己配置的代理地址）。",
    lblStdPrompt: "标准测试提示词",
    copyPromptBtn: "复制提示词",
    copiedBtn: "✓ 已复制",
    lblSeq1: "第 1 轮模型回复",
    hintSeq1: "粘贴不少于 60 个 1–355 整数",
    lblSeq2: "第 2 轮模型回复",
    hintSeq2: "可选，提升识别准确率",
    lblSeq3: "第 3 轮模型回复",
    hintSeq3: "可选，开启跨轮混用雾化检测",
    phSeq2: "粘贴新建独立对话的第 2 轮整数回复...",
    phSeq3: "粘贴新建独立对话的第 3 轮整数回复...",
    runManualBtn: "解析并识别粘贴的序列",
    modalTitle: (m, f) => `参考库已收录的 ${m} 个模型（${f} 大模型家族）`,
    closeRefBtn: "关闭 ✕",
    thModel: "模型名称",
    thFamily: "所属家族",
    thFav: "高频偏好整数",
    thClouds: "高斯云变换偏好中心",
    emptyTitle: "支持一键在线核验任意大模型 API 接口",
    emptyDesc:
      "在左侧选择服务商预设（或填入自定义中转 Base URL）、输入 API Key 后点击 <b>开始一键指纹识别</b>；也可以无需 API Key，直接点击下方真实采样示例体验：",
    demoAstra: "体验新发模型：GPT 6.3 Astra",
    demoDeepSeek: "体验真实样本：DeepSeek V4 Pro",
    demoGlm: "体验真实样本：GLM 5.3",
    demoStep: "体验真实样本：Step 5 Preview",
    errInsufficientTitle: "有效整数数量不足",
    errInsufficientMsg: "请至少粘贴一段包含 60 个以上 1–355 整数的回复。建议粘贴 3 轮独立回复以获得最佳识别精度。",
    errNoBaseTitle: "缺少接口地址 (Base URL)",
    errNoBaseMsg: "请选择一个快捷预设，或手动填入自定义 Base URL。",
    errNoModelTitle: "缺少模型名称 (Model ID)",
    errNoModelMsg: "请填写请求所用的模型标识（例如 deepseek-chat、glm-4-plus、gemini-2.5-flash）。",
    errNoValidSeqTitle: "未能采集到有效整数序列",
    errNoValidSeqMsg: "接口已响应，但提取到的 1–355 有效整数不足 60 个。请检查模型输出长度限制或尝试非长思考模型。",
    errCancelledTitle: "已取消",
    errCancelledMsg: "已手动停止 API 采样。",
    errReqFailedTitle: "API 请求失败",
    samplingTitle: (m) => `正在采样模型数值序列 (${m})`,
    roundLabel: (i) => `第 ${i} 轮 · 无语义 [1, 355] 整数选择测试`,
    queued: "等待中",
    streaming: (n) => `接收中… 已解析 ${n} 个整数`,
    doneInts: (n) => `✓ 已采集 ${n} 个整数`,
    corsBlockedTitle: "浏览器跨域预检 (CORS) 被目标服务器拦截",
    corsWaysTitle: "三种立即可用的解决方式：",
    corsWay1:
      "<b>自建免费 Cloudflare Worker 代理：</b>部署仓库内的 <code>worker/cors-proxy-worker.js</code>（零存储、支持流式转发），将 Worker 地址填入左侧「无状态 CORS 代理地址」后重试。",
    corsWay2:
      "<b>本地一行命令启动转发：</b>在终端运行 <code>node local-proxy/cors-proxy.mjs</code>，将代理地址设为 <code>http://127.0.0.1:8787</code>。",
    corsWay3:
      "<b>零代理终端 cURL + 手动粘贴：</b>在终端运行下方自动生成的命令（建议运行 3 次），将返回的数字粘贴到左侧「手动粘贴序列」标签页即可识别：",
    modeDemo: "内置真实采样样本演示",
    modeManual: (k) => `手动粘贴序列识别（共 ${k} 轮）`,
    modeDirect: (m) => `浏览器直连采样 · 标称 "${m}"`,
    modeProxyAuto: (m) => `CORS 自动回退代理采样 · 标称 "${m}"`,
    modeProxy: (m) => `CORS 代理转发采样 · 标称 "${m}"`,
    closedMatchLbl: "闭集匹配度",
    familySub: (fam, k, tot) => `所属家族：<b>${fam}</b> · 基于 ${k} 轮采样、共 ${tot} 个有效整数`,
    mPot: "数据场最大势值 φ",
    mRisk: "开放集风险值",
    mCloud: "样本逆向云 (Ex / En / He)",
    mLag: "一阶自相关系数",
    authWarn: (lag, close) =>
      `<b>序列形态异常提示：</b>一阶自相关为 ${lag}，相邻差值 ≤20 的比例达 ${close}%。真实大语言模型直觉生成的序列通常具有显著负自相关（大幅跨区间跳变），当前序列可能由外部代码或随机数脚本生成。`,
    openWarn: (pot, risk, th, name) =>
      `<b>开放集未入库模型提示：</b>数据场势值较低（φ<sub>max</sub> = ${pot}，风险值 ${risk} ≥ 阈值 ${th}）。后台可能是参考库尚未收录的新版本、微调模型或量化变体；参考库中最接近的近邻型号为 <b>${name}</b>。`,
    inBankOk: (pot, fam, risk, th) =>
      `<b>参考库高势匹配通过：</b>样本落在 <b>${fam}</b> 高势值吸引域内（φ = ${pot}，开放集风险 ${risk} &lt; 阈值 ${th}）。`,
    mixWarn: (cd, he) =>
      `<b>多轮一致性雾化提示：</b>跨轮次含混度 CD = ${cd} ≥ 1.0（超熵 He = ${he}），各轮分布差异较大，提示接口可能存在跨轮次混用不同模型的情况。`,
    topCandTitle: "候选模型排名（闭集匹配度与数据场势值）",
    chartTitle: "实测 [1, 355] 频率分布 vs 匹配模型的自适应高斯云包络",
    mostFreq: "本次采样出现最多的数字：",
    chartFoot: (name) =>
      `灰色柱：当前采样相对均匀分布的频率倍数（每 5 个整数一组的峰值，虚线为 1.0× 均匀基准）；彩色曲线：${name} 参考高斯云变换（A-GCT）定性偏好包络。`,
  },
  en: {
    pageTitle: "UC-LLM-FP · LLM Numerical Fingerprint & Open-Set API Detector",
    langToggle: "简体中文",
    loadingBank: "Loading Reference Fingerprint Bank…",
    bankReady: (m, f) => `${m} Reference Models · ${f} Families Ready`,
    bankFail: "Failed to load model bank",
    heroTitle: "UC-LLM-FP · LLM Numerical Fingerprint Detector",
    heroDesc: (m) =>
      `Identify the real language model behind any API endpoint by sampling unsemantic <code>[1, 355]</code> integer choices — comparing against ${m} reference models via Gaussian Cloud Transformation, Cloud Fogging, and Data-Field Potential.`,
    openRefBtn: (m) => `Browse ${m} Reference Models`,
    tabApi: "1-Click Live API",
    tabManual: "Manual Paste (Zero-CORS)",
    lblPresets: "Quick Provider Presets",
    hintPresets: "Click to prefill Base URL & protocol",
    corsReadyPrefix: "CORS Ready:",
    corsWarnPrefix: "CORS Note:",
    lblProtocol: "API Protocol",
    lblBaseUrl: "Base URL",
    hintBaseUrl: "Preset or any custom relay URL",
    lblApiKey: "API Key",
    hintApiKey: "Stays in browser memory only",
    lblModel: "Model Name (sent in request)",
    lblRounds: "Challenge Rounds",
    optR3: "3 Rounds (Recommended)",
    optR1: "1 Round (Fast Preview)",
    optR5: "5 Rounds (High Precision)",
    lblTemp: "Temperature",
    sumCors: "CORS & Proxy Relay Settings (Optional)",
    lblCorsMode: "Connection Mode",
    optCorsAuto: "Auto (Direct first → Proxy fallback on CORS error)",
    optCorsDirect: "Direct Browser Fetch Only",
    optCorsProxy: "Always Route via CORS Proxy URL",
    lblProxyUrl: "Stateless CORS Proxy URL",
    hintProxyUrl: "Worker or local relay",
    corsHelpNote:
      "DeepSeek, Kimi, DashScope (Qwen), StepFun, OpenRouter, Anthropic (via direct browser header), and Google Gemini work directly from browsers. For relays that omit <code>Access-Control-Allow-Origin</code>, deploy <code>worker/cors-proxy-worker.js</code> or run <code>node local-proxy/cors-proxy.mjs</code>.",
    runApiBtn: "Run 1-Click Fingerprint Detection",
    stopApiBtn: "Stop Sampling",
    privacyNote:
      "100% static client-side app. Your API key is never stored or sent anywhere except your target endpoint (or your own configured CORS relay).",
    lblStdPrompt: "Standard Challenge Prompt",
    copyPromptBtn: "Copy Challenge Prompt",
    copiedBtn: "✓ Copied",
    lblSeq1: "Round 1 Reply",
    hintSeq1: "Paste ≥ 60 integers in [1, 355]",
    lblSeq2: "Round 2 Reply",
    hintSeq2: "Optional, improves accuracy",
    lblSeq3: "Round 3 Reply",
    hintSeq3: "Optional, enables fogging check",
    phSeq2: "Paste second independent reply...",
    phSeq3: "Paste third independent reply...",
    runManualBtn: "Analyze Pasted Sequences",
    modalTitle: (m, f) => `${m} Enrolled Reference Models (${f} Families)`,
    closeRefBtn: "Close ✕",
    thModel: "Model",
    thFamily: "Family",
    thFav: "Top Preferred Integers",
    thClouds: "A-GCT Cloud Centers",
    emptyTitle: "Ready to Verify Any LLM Endpoint",
    emptyDesc:
      "Select a provider preset on the left, enter your API key, and click <b>Run 1-Click Fingerprint Detection</b> — or try an instant real-sample demo below with zero API calls:",
    demoAstra: "Try New Release: GPT 6.3 Astra",
    demoDeepSeek: "Try Real Sample: DeepSeek V4 Pro",
    demoGlm: "Try Real Sample: GLM 5.3",
    demoStep: "Try Real Sample: Step 5 Preview",
    errInsufficientTitle: "Insufficient Valid Integers",
    errInsufficientMsg: "Please paste at least one sequence containing 60 or more integers in [1, 355]. Three independent rounds are recommended.",
    errNoBaseTitle: "Missing Base URL",
    errNoBaseMsg: "Please select a provider preset or enter a custom Base URL.",
    errNoModelTitle: "Missing Model ID",
    errNoModelMsg: "Please enter the model identifier expected by the API endpoint (e.g., deepseek-chat, glm-4-plus, gemini-2.5-flash).",
    errNoValidSeqTitle: "No Valid Sequences Collected",
    errNoValidSeqMsg: "The API responded, but fewer than 60 valid integers in [1, 355] were parsed. Check max_tokens or use a non-thinking model.",
    errCancelledTitle: "Cancelled",
    errCancelledMsg: "API sampling was stopped by user.",
    errReqFailedTitle: "API Request Failed",
    samplingTitle: (m) => `Sampling Fingerprint Sequences (${m})`,
    roundLabel: (i) => `Round ${i} · Unsemantic [1, 355] Choice Challenge`,
    queued: "Queued",
    streaming: (n) => `Streaming… ${n} ints`,
    doneInts: (n) => `✓ ${n} ints`,
    corsBlockedTitle: "CORS Preflight Blocked by Upstream Server",
    corsWaysTitle: "3 Immediate Ways to Proceed:",
    corsWay1:
      "<b>Self-Hosted Cloudflare Worker Relay:</b> Deploy <code>worker/cors-proxy-worker.js</code> (free, stateless) and paste your Worker URL into <i>CORS &amp; Proxy Settings → Proxy URL</i>.",
    corsWay2:
      "<b>Local 1-Line Relay:</b> Run <code>node local-proxy/cors-proxy.mjs</code> locally and set Proxy URL to <code>http://127.0.0.1:8787</code>.",
    corsWay3:
      "<b>Zero-Proxy Terminal cURL + Paste:</b> Run the ready-made command below in your terminal (3 times) and paste the replies into the <b>Manual Paste</b> tab:",
    modeDemo: "Instant Real Sample Demo",
    modeManual: (k) => `Manual Paste (${k} Round${k > 1 ? "s" : ""})`,
    modeDirect: (m) => `Direct Browser Fetch · Claimed "${m}"`,
    modeProxyAuto: (m) => `Auto-Fallback CORS Proxy · Claimed "${m}"`,
    modeProxy: (m) => `CORS Proxy Relay · Claimed "${m}"`,
    closedMatchLbl: "Closed-Set Match",
    familySub: (fam, k, tot) => `Family: <b>${fam}</b> · Evaluated on ${k} round(s), ${tot} integers`,
    mPot: "Data-Field Potential φ",
    mRisk: "Open-Set Risk",
    mCloud: "Sample Cloud (Ex / En / He)",
    mLag: "Lag-1 Autocorrelation",
    authWarn: (lag, close) =>
      `<b>Sequence Authenticity Warning:</b> Lag-1 autocorrelation is ${lag} and close-step ratio is ${close}%. Genuine autoregressive LLMs exhibit negative lag-1 autocorrelation; this output may come from external scripts.`,
    openWarn: (pot, risk, th, name) =>
      `<b>Open-Set Unlisted Model Notice:</b> Data-field potential is low (φ<sub>max</sub> = ${pot}, risk ${risk} ≥ ${th}). The backend is likely an unlisted model or fine-tune; <b>${name}</b> is its closest neighbor in the reference bank.`,
    inBankOk: (pot, fam, risk, th) =>
      `<b>In-Bank Data-Field Match:</b> High field potential (φ = ${pot}) within the enrolled <b>${fam}</b> basin (open-set risk ${risk} &lt; ${th}).`,
    mixWarn: (cd, he) =>
      `<b>Multi-Round Consistency Alert:</b> Cross-round confusion degree CD = ${cd} ≥ 1.0 (He = ${he}). High inter-round variance may indicate mixed model routing.`,
    topCandTitle: "Top Candidate Models (Closed-Set Ranking & Field Potential)",
    chartTitle: "Sampled [1, 355] Distribution vs Matched Model's Preference Clouds",
    mostFreq: "Most frequent integers in your sample:",
    chartFoot: (name) =>
      `Gray bars: your sampled relative frequency (5-integer bins, dashed line = 1.0× uniform). Colored curves: ${name} reference Gaussian Cloud Transformation (A-GCT) envelopes.`,
  },
};

function t() {
  return I18N[currentLang] || I18N.zh;
}

const els = {};

function $(id) {
  return document.getElementById(id);
}

async function init() {
  for (const id of [
    "tabApi", "tabManual", "apiPane", "manualPane", "presetChips",
    "protocolSelect", "baseUrlInput", "apiKeyInput", "modelInput",
    "roundsSelect", "tempInput", "corsModeSelect", "proxyUrlInput",
    "corsHintBanner", "runApiBtn", "stopApiBtn", "runManualBtn",
    "manualSeq1", "manualSeq2", "manualSeq3", "copyPromptBtn",
    "promptPreview", "rightColumn", "bankBadge", "refModal",
    "openRefBtn", "closeRefBtn", "refTableBody", "langToggleBtn",
  ]) {
    els[id] = $(id);
  }

  const savedProxy = localStorage.getItem("uc_llm_fp_proxy") || "";
  if (savedProxy) els.proxyUrlInput.value = savedProxy;

  bindEvents();
  applyLanguageUI();
  applyPreset("deepseek");
  renderEmptyState();

  try {
    const resp = await fetch("./data/model-bank.json");
    MODEL_BANK = await resp.json();
    applyLanguageUI();
    populateReferenceModal();
  } catch (err) {
    els.bankBadge.textContent = t().bankFail;
    showErrorCard(t().bankFail, String(err));
  }
}

function applyLanguageUI() {
  const L = t();
  document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "en";
  document.title = L.pageTitle;
  els.langToggleBtn.textContent = L.langToggle;

  const nMod = MODEL_BANK ? MODEL_BANK.n_models : 85;
  const nFam = MODEL_BANK ? MODEL_BANK.n_families : 17;
  if (MODEL_BANK) {
    els.bankBadge.textContent = L.bankReady(nMod, nFam);
  } else {
    els.bankBadge.textContent = L.loadingBank;
  }

  const textMap = {
    heroTitle: L.heroTitle,
    openRefBtn: L.openRefBtn(nMod),
    tabApi: L.tabApi,
    tabManual: L.tabManual,
    lblPresets: L.lblPresets,
    hintPresets: L.hintPresets,
    lblProtocol: L.lblProtocol,
    lblBaseUrl: L.lblBaseUrl,
    hintBaseUrl: L.hintBaseUrl,
    lblApiKey: L.lblApiKey,
    hintApiKey: L.hintApiKey,
    lblModel: L.lblModel,
    lblRounds: L.lblRounds,
    optR3: L.optR3,
    optR1: L.optR1,
    optR5: L.optR5,
    lblTemp: L.lblTemp,
    sumCors: L.sumCors,
    lblCorsMode: L.lblCorsMode,
    optCorsAuto: L.optCorsAuto,
    optCorsDirect: L.optCorsDirect,
    optCorsProxy: L.optCorsProxy,
    lblProxyUrl: L.lblProxyUrl,
    hintProxyUrl: L.hintProxyUrl,
    runApiBtn: L.runApiBtn,
    stopApiBtn: L.stopApiBtn,
    privacyNote: L.privacyNote,
    lblStdPrompt: L.lblStdPrompt,
    copyPromptBtn: L.copyPromptBtn,
    lblSeq1: L.lblSeq1,
    hintSeq1: L.hintSeq1,
    lblSeq2: L.lblSeq2,
    hintSeq2: L.hintSeq2,
    lblSeq3: L.lblSeq3,
    hintSeq3: L.hintSeq3,
    runManualBtn: L.runManualBtn,
    modalTitle: L.modalTitle(nMod, nFam),
    closeRefBtn: L.closeRefBtn,
    thModel: L.thModel,
    thFamily: L.thFamily,
    thFav: L.thFav,
    thClouds: L.thClouds,
  };

  for (const [id, val] of Object.entries(textMap)) {
    const node = $(id);
    if (node) node.textContent = val;
  }

  $("heroDesc").innerHTML = L.heroDesc(nMod);
  $("corsHelpNote").innerHTML = L.corsHelpNote;
  els.manualSeq2.placeholder = L.phSeq2;
  els.manualSeq3.placeholder = L.phSeq3;
  els.promptPreview.value = currentLang === "zh" ? CHALLENGE_PROMPTS[1].prompt : CHALLENGE_PROMPTS[0].prompt;

  renderPresets();
  updateCorsBanner();

  if (lastResultCache) {
    renderResult(lastResultCache.result, lastResultCache.meta);
  } else if (!activeAbort) {
    renderEmptyState();
  }
}

function renderEmptyState() {
  const L = t();
  els.rightColumn.innerHTML = `
    <div class="card empty-placeholder">
      <h3>${escapeHtml(L.emptyTitle)}</h3>
      <p style="font-size:0.86rem;max-width:540px;margin:0.35rem auto 0;">${L.emptyDesc}</p>
      <div class="demo-pills">
        <button type="button" class="btn-ghost" data-demo="gpt_6_3_astra">${escapeHtml(L.demoAstra)}</button>
        <button type="button" class="btn-ghost" data-demo="deepseek_v4_pro">${escapeHtml(L.demoDeepSeek)}</button>
        <button type="button" class="btn-ghost" data-demo="glm_5_3">${escapeHtml(L.demoGlm)}</button>
        <button type="button" class="btn-ghost" data-demo="step_5_preview">${escapeHtml(L.demoStep)}</button>
      </div>
    </div>
  `;
}

function renderPresets() {
  els.presetChips.innerHTML = "";
  for (const p of PRESET_PROVIDERS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip ${p.id === selectedPresetId ? "active" : ""}`;
    btn.textContent = currentLang === "zh" ? (p.labelZh || p.label) : p.label;
    btn.dataset.id = p.id;
    btn.addEventListener("click", () => applyPreset(p.id));
    els.presetChips.appendChild(btn);
  }
}

function applyPreset(id) {
  selectedPresetId = id;
  for (const ch of els.presetChips.children) {
    ch.classList.toggle("active", ch.dataset.id === id);
  }
  const p = PRESET_PROVIDERS.find((x) => x.id === id);
  if (!p) return;
  els.protocolSelect.value = p.protocol;
  if (p.baseUrl) els.baseUrlInput.value = p.baseUrl;
  else els.baseUrlInput.value = "";
  if (p.defaultModel) els.modelInput.value = p.defaultModel;
  updateCorsBanner(p);
  const details = document.getElementById("corsDetails");
  if (details && p.corsStatus === "proxy_recommended") details.open = true;
}

function updateCorsBanner(preset) {
  const L = t();
  const p = preset || PRESET_PROVIDERS.find((x) => x.id === selectedPresetId);
  if (!p) return;
  const note = currentLang === "zh" ? (p.corsNoteZh || p.corsNote) : p.corsNote;
  if (p.corsStatus === "native") {
    els.corsHintBanner.className = "cors-banner cors-native";
    els.corsHintBanner.innerHTML = `<b>${escapeHtml(L.corsReadyPrefix)}</b> ${escapeHtml(note)}`;
  } else {
    els.corsHintBanner.className = "cors-banner cors-warn";
    els.corsHintBanner.innerHTML = `<b>${escapeHtml(L.corsWarnPrefix)}</b> ${escapeHtml(note)}`;
  }
}

function switchMode(mode) {
  currentMode = mode;
  els.tabApi.classList.toggle("active", mode === "api");
  els.tabManual.classList.toggle("active", mode === "manual");
  els.apiPane.style.display = mode === "api" ? "block" : "none";
  els.manualPane.style.display = mode === "manual" ? "block" : "none";
}

function bindEvents() {
  els.langToggleBtn.addEventListener("click", () => {
    currentLang = currentLang === "zh" ? "en" : "zh";
    localStorage.setItem("uc_llm_fp_lang", currentLang);
    applyLanguageUI();
  });

  els.tabApi.addEventListener("click", () => switchMode("api"));
  els.tabManual.addEventListener("click", () => switchMode("manual"));

  els.proxyUrlInput.addEventListener("change", () => {
    localStorage.setItem("uc_llm_fp_proxy", els.proxyUrlInput.value.trim());
  });

  els.copyPromptBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.promptPreview.value);
      els.copyPromptBtn.textContent = t().copiedBtn;
      setTimeout(() => { els.copyPromptBtn.textContent = t().copyPromptBtn; }, 1600);
    } catch {
      els.promptPreview.select();
    }
  });

  els.runApiBtn.addEventListener("click", runLiveApiDetection);
  els.stopApiBtn.addEventListener("click", () => {
    if (activeAbort) activeAbort.abort();
  });
  els.runManualBtn.addEventListener("click", runManualDetection);

  els.openRefBtn.addEventListener("click", () => { els.refModal.style.display = "flex"; });
  els.closeRefBtn.addEventListener("click", () => { els.refModal.style.display = "none"; });
  els.refModal.addEventListener("click", (e) => {
    if (e.target === els.refModal) els.refModal.style.display = "none";
  });

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-demo]");
    if (!btn) return;
    await runDemoSample(btn.dataset.demo);
  });
}

async function runDemoSample(key) {
  if (!MODEL_BANK) return;
  if (!DEMO_SAMPLES) {
    const r = await fetch("./data/demo-samples.json");
    DEMO_SAMPLES = await r.json();
  }
  const seqs = DEMO_SAMPLES[key];
  if (!seqs) return;
  switchMode("manual");
  els.manualSeq1.value = seqs[0].join(", ");
  els.manualSeq2.value = seqs[1].join(", ");
  els.manualSeq3.value = seqs[2].join(", ");
  const result = detectModelFromSequences(seqs, MODEL_BANK);
  const meta = { kind: "demo" };
  lastResultCache = { result, meta };
  renderResult(result, meta);
  scrollToResultsOnMobile();
}

function runManualDetection() {
  if (!MODEL_BANK) return;
  const L = t();
  const rawTexts = [els.manualSeq1.value, els.manualSeq2.value, els.manualSeq3.value].filter((tStr) => tStr.trim().length > 0);
  const seqs = rawTexts.map((tStr) => parseNumbers(tStr).slice(0, 280)).filter((s) => s.length >= 60);
  if (!seqs.length) {
    lastResultCache = null;
    showErrorCard(L.errInsufficientTitle, L.errInsufficientMsg);
    return;
  }
  const result = detectModelFromSequences(seqs, MODEL_BANK);
  const meta = { kind: "manual", k: seqs.length };
  lastResultCache = { result, meta };
  renderResult(result, meta);
  scrollToResultsOnMobile();
}

async function runLiveApiDetection() {
  if (!MODEL_BANK) return;
  const L = t();
  const protocol = els.protocolSelect.value;
  const baseUrl = els.baseUrlInput.value.trim();
  const apiKey = els.apiKeyInput.value.trim();
  const model = els.modelInput.value.trim();
  const rounds = Number(els.roundsSelect.value) || 3;
  const temperature = Number(els.tempInput.value) || 1.0;
  const corsMode = els.corsModeSelect.value;
  const proxyUrl = els.proxyUrlInput.value.trim();

  if (!baseUrl) {
    lastResultCache = null;
    showErrorCard(L.errNoBaseTitle, L.errNoBaseMsg);
    return;
  }
  if (!model) {
    lastResultCache = null;
    showErrorCard(L.errNoModelTitle, L.errNoModelMsg);
    return;
  }

  lastResultCache = null;
  activeAbort = new AbortController();
  els.runApiBtn.disabled = true;
  els.stopApiBtn.style.display = "block";

  const states = Array.from({ length: rounds }, (_, i) => ({
    idx: i + 1,
    status: "waiting",
    count: 0,
    error: "",
  }));
  renderProgressCard(states, model);

  const collectedSeqs = [];
  let transportKind = "direct";

  try {
    for (let i = 0; i < rounds; i++) {
      states[i].status = "running";
      renderProgressCard(states, model);

      const ch = CHALLENGE_PROMPTS[i % CHALLENGE_PROMPTS.length];
      const { text, usedTransport } = await executeChallengeQuery({
        protocol,
        baseUrl,
        apiKey,
        model,
        prompt: ch.prompt,
        temperature,
        corsMode,
        proxyUrl,
        signal: activeAbort.signal,
        onProgress: (partialText) => {
          const parsed = parseNumbers(partialText);
          states[i].count = Math.min(parsed.length, ch.expectedCount);
          updateProgressRow(i, states[i]);
        },
      });

      transportKind = usedTransport;
      const clipped = parseNumbers(text).slice(0, ch.expectedCount);
      states[i].count = clipped.length;

      if (clipped.length >= 60) {
        states[i].status = "done";
        collectedSeqs.push(clipped);
      } else {
        states[i].status = "error";
        states[i].error = `${clipped.length} ints (< 60)`;
      }
      renderProgressCard(states, model);
    }

    if (!collectedSeqs.length) {
      showErrorCard(L.errNoValidSeqTitle, L.errNoValidSeqMsg);
      return;
    }

    if (collectedSeqs[0]) els.manualSeq1.value = collectedSeqs[0].join(", ");
    if (collectedSeqs[1]) els.manualSeq2.value = collectedSeqs[1].join(", ");
    if (collectedSeqs[2]) els.manualSeq3.value = collectedSeqs[2].join(", ");

    const result = detectModelFromSequences(collectedSeqs, MODEL_BANK);
    const meta = { kind: transportKind, model };
    lastResultCache = { result, meta };
    renderResult(result, meta);
  } catch (err) {
    if (err.name === "AbortError") {
      showErrorCard(L.errCancelledTitle, L.errCancelledMsg);
    } else if (err instanceof CorsBlockedError) {
      const curlCmd = buildCurlSnippet({
        protocol,
        baseUrl,
        model,
        prompt: currentLang === "zh" ? CHALLENGE_PROMPTS[1].prompt : CHALLENGE_PROMPTS[0].prompt,
        temperature,
      });
      showCorsRescueCard(err.message, curlCmd);
      const details = document.getElementById("corsDetails");
      if (details) details.open = true;
    } else {
      showErrorCard(L.errReqFailedTitle, String(err?.message || err));
    }
  } finally {
    els.runApiBtn.disabled = false;
    els.stopApiBtn.style.display = "none";
    activeAbort = null;
  }
}

function renderProgressCard(states, claimedModel) {
  const L = t();
  const rowsHtml = states
    .map((s, idx) => {
      const cls = s.status === "done" ? "qb-done" : s.status === "running" ? "qb-run" : s.status === "error" ? "qb-err" : "qb-wait";
      const label =
        s.status === "done"
          ? L.doneInts(s.count)
          : s.status === "running"
          ? L.streaming(s.count)
          : s.status === "error"
          ? `✕ ${s.error}`
          : L.queued;
      return `<div class="q-item" id="prog-row-${idx}">
        <span><b>${escapeHtml(L.roundLabel(s.idx))}</b></span>
        <span class="q-badge ${cls}" id="prog-badge-${idx}">${escapeHtml(label)}</span>
      </div>`;
    })
    .join("");

  els.rightColumn.innerHTML = `
    <div class="card">
      <div class="card-title">
        <span>${escapeHtml(L.samplingTitle(claimedModel))}</span>
      </div>
      <div class="query-progress-list">${rowsHtml}</div>
    </div>
  `;
}

function updateProgressRow(idx, state) {
  const badge = document.getElementById(`prog-badge-${idx}`);
  if (badge) {
    badge.textContent = t().streaming(state.count);
  }
}

function showErrorCard(title, message) {
  els.rightColumn.innerHTML = `
    <div class="alert-error">
      <div style="font-weight:800;font-size:0.95rem;margin-bottom:0.3rem;">${escapeHtml(title)}</div>
      <div>${escapeHtml(message)}</div>
    </div>
  `;
}

function showCorsRescueCard(message, curlCmd) {
  const L = t();
  els.rightColumn.innerHTML = `
    <div class="alert-error">
      <div style="font-weight:800;font-size:0.96rem;margin-bottom:0.35rem;">${escapeHtml(L.corsBlockedTitle)}</div>
      <div style="margin-bottom:0.6rem;">${escapeHtml(message)}</div>
      <div style="font-weight:700;margin-top:0.5rem;">${escapeHtml(L.corsWaysTitle)}</div>
      <ol style="margin:0.35rem 0 0.65rem 1.2rem;padding:0;line-height:1.5;">
        <li>${L.corsWay1}</li>
        <li>${L.corsWay2}</li>
        <li>${L.corsWay3}</li>
      </ol>
      <pre class="code-pre">${escapeHtml(curlCmd)}</pre>
    </div>
  `;
}

function buildHistogramSvg(bins71, concepts) {
  const maxVal = Math.max(2.6, ...bins71, 1.5);
  const yMax = Math.min(4.0, maxVal * 1.12);
  const w = 520, h = 185, padL = 38, padR = 14, padT = 18, padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const yOf = (v) => padT + plotH - (Math.min(v, yMax) / yMax) * plotH;
  const xOfVal = (val) => padL + ((val - 1) / 354) * plotW;

  const bars = bins71
    .map((v, i) => {
      const bx = padL + (i / 71) * plotW + 0.5;
      const bw = Math.max(2.5, plotW / 71 - 1.2);
      const by = yOf(v);
      const bh = padT + plotH - by;
      return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="#94a3b8" opacity="0.45" rx="1"/>`;
    })
    .join("");

  const colors = ["#2563eb", "#059669", "#d97706", "#dc2626", "#7c3aed"];
  const curves = (concepts || [])
    .map((c, idx) => {
      const col = colors[idx % colors.length];
      const peak = Math.min(yMax * 0.86, Math.max(1.2, c.weight * (concepts.length || 2) * 1.4));
      const pts = [];
      for (let s = 0; s <= 90; s++) {
        const xv = 1 + (s / 90) * 354;
        const mu = peak * Math.exp(-((xv - c.ex) ** 2) / (2 * Math.max(c.en, 4) ** 2));
        pts.push(`${s === 0 ? "M" : "L"}${xOfVal(xv).toFixed(1)},${yOf(mu).toFixed(1)}`);
      }
      return `<path d="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="2.2"/>`;
    })
    .join("");

  const y1 = yOf(1.0);
  return `<svg viewBox="0 0 ${w} ${h}" class="svg-chart">
    <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1.1"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1.1"/>
    <line x1="${padL}" y1="${y1.toFixed(1)}" x2="${w - padR}" y2="${y1.toFixed(1)}" stroke="#475569" stroke-dasharray="4,3" stroke-width="1"/>
    <text x="${padL - 5}" y="${(y1 + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#475569">1.0×</text>
    <text x="${padL}" y="${h - 7}" text-anchor="middle" font-size="9.5" fill="#64748b">1</text>
    <text x="${xOfVal(100).toFixed(1)}" y="${h - 7}" text-anchor="middle" font-size="9.5" fill="#64748b">100</text>
    <text x="${xOfVal(200).toFixed(1)}" y="${h - 7}" text-anchor="middle" font-size="9.5" fill="#64748b">200</text>
    <text x="${xOfVal(355).toFixed(1)}" y="${h - 7}" text-anchor="middle" font-size="9.5" fill="#64748b">355</text>
    ${bars}
    ${curves}
  </svg>`;
}

function formatModeLabel(meta) {
  const L = t();
  if (!meta) return "";
  if (meta.kind === "demo") return L.modeDemo;
  if (meta.kind === "manual") return L.modeManual(meta.k || 1);
  if (meta.kind === "proxy_fallback") return L.modeProxyAuto(meta.model || "");
  if (meta.kind === "proxy") return L.modeProxy(meta.model || "");
  return L.modeDirect(meta.model || "");
}

function renderResult(res, meta = {}) {
  const L = t();
  const p = res.prediction;
  const os = res.openSet;
  const cc = res.consistencyCloud;

  let statusHtml = "";
  if (!res.authenticity.looksLikeLLM) {
    statusHtml += `<div class="status-strip st-danger">
      ${L.authWarn(res.authenticity.medLag1.toFixed(2), (res.authenticity.medCloseRate * 100).toFixed(1))}
    </div>`;
  }
  if (os.isUnknownFlagged) {
    statusHtml += `<div class="status-strip st-warn">
      ${L.openWarn(os.maxPotential.toFixed(4), os.risk.toFixed(2), os.threshold.toFixed(2), escapeHtml(p.name))}
    </div>`;
  } else {
    statusHtml += `<div class="status-strip st-ok">
      ${L.inBankOk(p.fieldPotential.toFixed(4), escapeHtml(p.family_name), os.risk.toFixed(2), os.threshold.toFixed(2))}
    </div>`;
  }
  if (cc.mixedSuspected) {
    statusHtml += `<div class="status-strip st-warn">
      ${L.mixWarn(cc.cd.toFixed(2), cc.he.toFixed(3))}
    </div>`;
  }

  const maxProb = Math.max(...res.topCandidates.map((c) => c.prob), 0.01);
  const rankHtml = res.topCandidates
    .map(
      (c, i) => `
      <div class="rank-row ${i === 0 ? "top-hit" : ""}">
        <div class="rank-name">#${c.rank} ${escapeHtml(c.name)}</div>
        <div class="rank-bar-bg">
          <div class="rank-bar-fill" style="width:${((c.prob / maxProb) * 100).toFixed(1)}%"></div>
        </div>
        <div style="text-align:right;font-variant-numeric:tabular-nums;">${(c.prob * 100).toFixed(1)}%</div>
        <div class="rank-phi" style="text-align:right;color:#64748b;font-size:0.74rem;">φ=${c.potential.toFixed(3)}</div>
      </div>`
    )
    .join("");

  const famChips = res.topFamilies
    .map((f) => `<span class="chip" style="cursor:default;">${escapeHtml(f.family_name)}: <b>${(f.prob * 100).toFixed(1)}%</b></span>`)
    .join(" ");

  const topNumsText = res.topSampled.map((x) => `${x.num} (${x.ratio}×)`).join(" · ");
  const svgChart = buildHistogramSvg(res.bins71, p.concepts);

  els.rightColumn.innerHTML = `
    <div class="status-stack">
      <div class="card">
        <div class="verdict-hero ${os.isUnknownFlagged ? "open-set-warn" : ""}">
          <div>
            <div class="verdict-kicker">${escapeHtml(formatModeLabel(meta))}</div>
            <div class="verdict-model">${escapeHtml(p.name)}</div>
            <div class="verdict-sub">${L.familySub(escapeHtml(p.family_name), res.nValidQueries, res.totalIntegers)}</div>
          </div>
          <div class="verdict-score">
            <div style="font-size:0.72rem;color:#64748b;font-weight:700;">${escapeHtml(L.closedMatchLbl)}</div>
            <div style="font-size:1.45rem;font-weight:900;color:#2563eb;">${(p.closedSetProb * 100).toFixed(1)}%</div>
          </div>
        </div>

        <div class="metric-grid">
          <div class="m-card">
            <div class="m-k">${escapeHtml(L.mPot)}</div>
            <div class="m-v">${p.fieldPotential.toFixed(4)}</div>
          </div>
          <div class="m-card">
            <div class="m-k">${escapeHtml(L.mRisk)}</div>
            <div class="m-v" style="color:${os.isUnknownFlagged ? "#d97706" : "#059669"}">${os.risk.toFixed(2)} <span style="font-size:0.72rem;font-weight:600;color:#64748b;">/ ${os.threshold.toFixed(2)}</span></div>
          </div>
          <div class="m-card">
            <div class="m-k">${escapeHtml(L.mCloud)}</div>
            <div class="m-v" style="font-size:0.88rem;">${res.valueCloud.ex.toFixed(0)} / ${res.valueCloud.en.toFixed(0)} / ${res.valueCloud.he.toFixed(1)}</div>
          </div>
          <div class="m-card">
            <div class="m-k">${escapeHtml(L.mLag)}</div>
            <div class="m-v" style="color:${res.authenticity.looksLikeLLM ? "#059669" : "#dc2626"}">${res.authenticity.medLag1.toFixed(2)}</div>
          </div>
        </div>

        ${statusHtml}
      </div>

      <div class="card">
        <div class="card-title">
          <span>${escapeHtml(L.topCandTitle)}</span>
        </div>
        <div style="margin-bottom:0.7rem;display:flex;flex-wrap:wrap;gap:0.35rem;">${famChips}</div>
        <div class="rank-list">${rankHtml}</div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>${escapeHtml(L.chartTitle)}</span>
        </div>
        <div style="font-size:0.78rem;color:#475569;margin-bottom:0.4rem;">
          ${escapeHtml(L.mostFreq)} <b>${escapeHtml(topNumsText)}</b>
        </div>
        ${svgChart}
        <div style="font-size:0.73rem;color:#64748b;margin-top:0.35rem;">
          ${escapeHtml(L.chartFoot(p.name))}
        </div>
      </div>
    </div>
  `;
}

function populateReferenceModal() {
  if (!MODEL_BANK || !els.refTableBody) return;
  els.refTableBody.innerHTML = MODEL_BANK.models
    .map((m) => {
      const favs = m.top5.slice(0, 3).map((x) => `${x.num} (${x.ratio}×)`).join(", ");
      const clouds = m.concepts.map((c) => `Ex=${c.ex}`).join(", ");
      return `<tr>
        <td style="font-weight:700;padding:0.45rem 0.7rem;">${escapeHtml(m.name)}</td>
        <td style="padding:0.45rem 0.7rem;">${escapeHtml(m.family_name)}</td>
        <td style="padding:0.45rem 0.7rem;"><code>${escapeHtml(favs)}</code></td>
        <td style="color:#475569;padding:0.45rem 0.7rem;">${escapeHtml(clouds)}</td>
      </tr>`;
    })
    .join("");
}

function scrollToResultsOnMobile() {
  if (window.innerWidth <= 960 && els.rightColumn) {
    els.rightColumn.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

window.addEventListener("DOMContentLoaded", init);
