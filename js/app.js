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
    "openRefBtn", "closeRefBtn", "refTableBody",
  ]) {
    els[id] = $(id);
  }

  renderPresets();
  applyPreset("deepseek");
  els.promptPreview.value = CHALLENGE_PROMPTS[1].prompt;

  // Restore non-sensitive settings from sessionStorage
  const savedProxy = localStorage.getItem("uc_llm_fp_proxy") || "";
  if (savedProxy) els.proxyUrlInput.value = savedProxy;

  bindEvents();

  try {
    const resp = await fetch("./data/model-bank.json");
    MODEL_BANK = await resp.json();
    els.bankBadge.textContent = `${MODEL_BANK.n_models} Reference Models · ${MODEL_BANK.n_families} Families Ready`;
    populateReferenceModal();
  } catch (err) {
    els.bankBadge.textContent = "Failed to load model bank";
    showErrorCard("Failed to load ./data/model-bank.json", String(err));
  }
}

function renderPresets() {
  els.presetChips.innerHTML = "";
  for (const p of PRESET_PROVIDERS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip ${p.id === selectedPresetId ? "active" : ""}`;
    btn.textContent = p.label;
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
  const p = preset || PRESET_PROVIDERS.find((x) => x.id === selectedPresetId);
  if (!p) return;
  if (p.corsStatus === "native") {
    els.corsHintBanner.className = "cors-banner cors-native";
    els.corsHintBanner.innerHTML = `<b>CORS Ready:</b> ${escapeHtml(p.corsNote)}`;
  } else {
    els.corsHintBanner.className = "cors-banner cors-warn";
    els.corsHintBanner.innerHTML = `<b>CORS Note:</b> ${escapeHtml(p.corsNote)}`;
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
  els.tabApi.addEventListener("click", () => switchMode("api"));
  els.tabManual.addEventListener("click", () => switchMode("manual"));

  els.proxyUrlInput.addEventListener("change", () => {
    localStorage.setItem("uc_llm_fp_proxy", els.proxyUrlInput.value.trim());
  });

  els.copyPromptBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.promptPreview.value);
      els.copyPromptBtn.textContent = "Copied!";
      setTimeout(() => { els.copyPromptBtn.textContent = "Copy Challenge Prompt"; }, 1600);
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

  // Delegate demo sample buttons inside rightColumn
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-demo]");
    if (!btn) return;
    const key = btn.dataset.demo;
    await runDemoSample(key);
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
  renderResult(result, { modeLabel: "Instant Real Sample Demo" });
}

function runManualDetection() {
  if (!MODEL_BANK) return;
  const rawTexts = [els.manualSeq1.value, els.manualSeq2.value, els.manualSeq3.value].filter((t) => t.trim().length > 0);
  const seqs = rawTexts.map((t) => parseNumbers(t).slice(0, 280)).filter((s) => s.length >= 60);
  if (!seqs.length) {
    showErrorCard(
      "Insufficient Valid Integers",
      "Please paste at least one sequence containing 60 or more integers in [1, 355]. Three independent rounds are recommended for accurate fingerprinting."
    );
    return;
  }
  const result = detectModelFromSequences(seqs, MODEL_BANK);
  renderResult(result, { modeLabel: `Manual Paste (${seqs.length} Round${seqs.length > 1 ? "s" : ""})` });
}

async function runLiveApiDetection() {
  if (!MODEL_BANK) return;
  const protocol = els.protocolSelect.value;
  const baseUrl = els.baseUrlInput.value.trim();
  const apiKey = els.apiKeyInput.value.trim();
  const model = els.modelInput.value.trim();
  const rounds = Number(els.roundsSelect.value) || 3;
  const temperature = Number(els.tempInput.value) || 1.0;
  const corsMode = els.corsModeSelect.value;
  const proxyUrl = els.proxyUrlInput.value.trim();

  if (!baseUrl) {
    showErrorCard("Missing Base URL", "Please select a provider preset or enter a custom Base URL.");
    return;
  }
  if (!model) {
    showErrorCard("Missing Model ID", "Please enter the model identifier expected by the API endpoint (e.g., deepseek-chat, glm-4-plus, gemini-2.5-flash).");
    return;
  }

  activeAbort = new AbortController();
  els.runApiBtn.disabled = true;
  els.stopApiBtn.style.display = "block";

  const states = Array.from({ length: rounds }, (_, i) => ({
    idx: i + 1,
    status: "waiting",
    count: 0,
    transport: "",
    error: "",
  }));
  renderProgressCard(states, model);

  const collectedSeqs = [];
  let usedTransportLabel = "Direct Browser Fetch";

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

      if (usedTransport === "proxy" || usedTransport === "proxy_fallback") {
        usedTransportLabel = usedTransport === "proxy_fallback" ? "Auto-Fallback CORS Proxy" : "CORS Proxy Relay";
      }

      const clipped = parseNumbers(text).slice(0, ch.expectedCount);
      states[i].count = clipped.length;
      states[i].transport = usedTransport;

      if (clipped.length >= 60) {
        states[i].status = "done";
        collectedSeqs.push(clipped);
      } else {
        states[i].status = "error";
        states[i].error = `Only ${clipped.length} valid integers parsed (need ≥ 60).`;
      }
      renderProgressCard(states, model);
    }

    if (!collectedSeqs.length) {
      showErrorCard(
        "No Valid Sequences Collected",
        "The API responded, but none of the responses contained at least 60 integers in [1, 355]. Check that reasoning budget / max_tokens is sufficient or try a non-thinking model."
      );
      return;
    }

    // Also mirror collected sequences into Manual tabs so user can inspect or re-score
    if (collectedSeqs[0]) els.manualSeq1.value = collectedSeqs[0].join(", ");
    if (collectedSeqs[1]) els.manualSeq2.value = collectedSeqs[1].join(", ");
    if (collectedSeqs[2]) els.manualSeq3.value = collectedSeqs[2].join(", ");

    const result = detectModelFromSequences(collectedSeqs, MODEL_BANK);
    renderResult(result, {
      modeLabel: `${usedTransportLabel} · Claimed "${model}"`,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      showErrorCard("Cancelled", "API sampling was stopped by user.");
    } else if (err instanceof CorsBlockedError) {
      const curlCmd = buildCurlSnippet({
        protocol,
        baseUrl,
        model,
        prompt: CHALLENGE_PROMPTS[0].prompt,
        temperature,
      });
      showCorsRescueCard(err.message, curlCmd);
      const details = document.getElementById("corsDetails");
      if (details) details.open = true;
    } else {
      showErrorCard("API Request Failed", String(err?.message || err));
    }
  } finally {
    els.runApiBtn.disabled = false;
    els.stopApiBtn.style.display = "none";
    activeAbort = null;
  }
}

function renderProgressCard(states, claimedModel) {
  const rowsHtml = states
    .map((s, idx) => {
      const cls = s.status === "done" ? "qb-done" : s.status === "running" ? "qb-run" : s.status === "error" ? "qb-err" : "qb-wait";
      const label =
        s.status === "done"
          ? `✓ ${s.count} ints`
          : s.status === "running"
          ? `Streaming… ${s.count} ints`
          : s.status === "error"
          ? `✕ ${s.error}`
          : "Queued";
      return `<div class="q-item" id="prog-row-${idx}">
        <span><b>Round ${s.idx}</b> · Unsemantic [1, 355] Choice Challenge</span>
        <span class="q-badge ${cls}" id="prog-badge-${idx}">${escapeHtml(label)}</span>
      </div>`;
    })
    .join("");

  els.rightColumn.innerHTML = `
    <div class="card">
      <div class="card-title">
        <span>Sampling Fingerprint Sequences (${escapeHtml(claimedModel)})</span>
      </div>
      <div class="query-progress-list">${rowsHtml}</div>
    </div>
  `;
}

function updateProgressRow(idx, state) {
  const badge = document.getElementById(`prog-badge-${idx}`);
  if (badge) {
    badge.textContent = `Streaming… ${state.count} ints`;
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
  els.rightColumn.innerHTML = `
    <div class="alert-error">
      <div style="font-weight:800;font-size:0.96rem;margin-bottom:0.35rem;">CORS Preflight Blocked by Upstream Server</div>
      <div style="margin-bottom:0.6rem;">${escapeHtml(message)}</div>
      <div style="font-weight:700;margin-top:0.5rem;">3 Immediate Ways to Proceed:</div>
      <ol style="margin:0.35rem 0 0.65rem 1.2rem;padding:0;">
        <li><b>Self-Hosted Cloudflare Worker Relay:</b> Deploy <code>worker/cors-proxy-worker.js</code> (free, stateless) and paste your Worker URL into <i>CORS &amp; Connection → Proxy URL</i>.</li>
        <li><b>Local 1-Line Relay:</b> Run <code>node local-proxy/cors-proxy.mjs</code> locally and set Proxy URL to <code>http://127.0.0.1:8787</code>.</li>
        <li><b>Zero-Proxy Terminal cURL + Paste:</b> Run the ready-made command below in your terminal (3 times) and paste the replies into the <b>Manual Paste</b> tab:</li>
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

function renderResult(res, meta = {}) {
  const p = res.prediction;
  const os = res.openSet;
  const cc = res.consistencyCloud;

  let statusHtml = "";
  if (!res.authenticity.looksLikeLLM) {
    statusHtml += `<div class="status-strip st-danger">
      <b>Sequence Authenticity Warning:</b> Lag-1 autocorrelation is ${res.authenticity.medLag1.toFixed(2)} and close-step ratio is ${(res.authenticity.medCloseRate * 100).toFixed(1)}%. Genuine autoregressive LLMs exhibit negative lag-1 autocorrelation; this output may come from external code/RNG tools.
    </div>`;
  }
  if (os.isUnknownFlagged) {
    statusHtml += `<div class="status-strip st-warn">
      <b>Open-Set Unlisted Model Notice:</b> Data-field potential is low (φ<sub>max</sub> = ${os.maxPotential.toFixed(4)}, risk ${os.risk.toFixed(2)} ≥ ${os.threshold.toFixed(2)}). The backend is likely an unlisted model, fine-tune, or quantized variant; <b>${escapeHtml(p.name)}</b> is its closest neighbor in the 83-model bank.
    </div>`;
  } else {
    statusHtml += `<div class="status-strip st-ok">
      <b>In-Bank Data-Field Match:</b> High field potential (φ = ${p.fieldPotential.toFixed(4)}) within the enrolled <b>${escapeHtml(p.family_name)}</b> basin (open-set risk ${os.risk.toFixed(2)} &lt; ${os.threshold.toFixed(2)}).
    </div>`;
  }
  if (cc.mixedSuspected) {
    statusHtml += `<div class="status-strip st-warn">
      <b>Multi-Round Consistency Alert:</b> Cross-round confusion degree CD = ${cc.cd.toFixed(2)} ≥ 1.0 (He = ${cc.he.toFixed(3)}). Significant variance across rounds may indicate mixed model routing.
    </div>`;
  }

  const maxProb = Math.max(...res.topCandidates.map((c) => c.prob), 0.01);
  const rankHtml = res.topCandidates
    .map(
      (c, i) => `
      <div class="rank-row ${i === 0 ? "top-hit" : ""}">
        <div>#${c.rank} ${escapeHtml(c.name)}</div>
        <div class="rank-bar-bg">
          <div class="rank-bar-fill" style="width:${((c.prob / maxProb) * 100).toFixed(1)}%"></div>
        </div>
        <div style="text-align:right;font-variant-numeric:tabular-nums;">${(c.prob * 100).toFixed(1)}%</div>
        <div style="text-align:right;color:#64748b;font-size:0.74rem;">φ=${c.potential.toFixed(3)}</div>
      </div>`
    )
    .join("");

  const famChips = res.topFamilies
    .map((f) => `<span class="chip" style="cursor:default;">${escapeHtml(f.family_name)}: <b>${(f.prob * 100).toFixed(1)}%</b></span>`)
    .join(" ");

  const topNumsText = res.topSampled.map((t) => `${t.num} (${t.ratio}×)`).join(" · ");
  const svgChart = buildHistogramSvg(res.bins71, p.concepts);

  els.rightColumn.innerHTML = `
    <div class="status-stack">
      <div class="card">
        <div class="verdict-hero ${os.isUnknownFlagged ? "open-set-warn" : ""}">
          <div>
            <div class="verdict-kicker">${escapeHtml(meta.modeLabel || "Fingerprint Detection Result")}</div>
            <div class="verdict-model">${escapeHtml(p.name)}</div>
            <div class="verdict-sub">Family: <b>${escapeHtml(p.family_name)}</b> · Evaluated on ${res.nValidQueries} round(s), ${res.totalIntegers} integers</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:0.72rem;color:#64748b;font-weight:700;">Closed-Set Match</div>
            <div style="font-size:1.45rem;font-weight:900;color:#2563eb;">${(p.closedSetProb * 100).toFixed(1)}%</div>
          </div>
        </div>

        <div class="metric-grid">
          <div class="m-card">
            <div class="m-k">Data-Field Potential φ</div>
            <div class="m-v">${p.fieldPotential.toFixed(4)}</div>
          </div>
          <div class="m-card">
            <div class="m-k">Open-Set Risk</div>
            <div class="m-v" style="color:${os.isUnknownFlagged ? "#d97706" : "#059669"}">${os.risk.toFixed(2)} <span style="font-size:0.72rem;font-weight:600;color:#64748b;">/ ${os.threshold.toFixed(2)}</span></div>
          </div>
          <div class="m-card">
            <div class="m-k">Sample Cloud (Ex / En / He)</div>
            <div class="m-v" style="font-size:0.88rem;">${res.valueCloud.ex.toFixed(0)} / ${res.valueCloud.en.toFixed(0)} / ${res.valueCloud.he.toFixed(1)}</div>
          </div>
          <div class="m-card">
            <div class="m-k">Lag-1 Autocorrelation</div>
            <div class="m-v" style="color:${res.authenticity.looksLikeLLM ? "#059669" : "#dc2626"}">${res.authenticity.medLag1.toFixed(2)}</div>
          </div>
        </div>

        ${statusHtml}
      </div>

      <div class="card">
        <div class="card-title">
          <span>Top Candidate Models (Closed-Set Ranking &amp; Field Potential)</span>
        </div>
        <div style="margin-bottom:0.7rem;display:flex;flex-wrap:wrap;gap:0.35rem;">${famChips}</div>
        <div class="rank-list">${rankHtml}</div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>Sampled [1, 355] Distribution vs Matched Model's Qualitative Preference Clouds</span>
        </div>
        <div style="font-size:0.78rem;color:#475569;margin-bottom:0.4rem;">
          Most frequent integers in your sample: <b>${escapeHtml(topNumsText)}</b>
        </div>
        ${svgChart}
        <div style="font-size:0.73rem;color:#64748b;margin-top:0.35rem;">
          Gray bars: your sampled relative frequency (5-integer bins, dashed line = 1.0× uniform). Colored curves: ${escapeHtml(p.name)} reference Gaussian Cloud Transformation (A-GCT) envelopes.
        </div>
      </div>
    </div>
  `;
}

function populateReferenceModal() {
  if (!MODEL_BANK || !els.refTableBody) return;
  els.refTableBody.innerHTML = MODEL_BANK.models
    .map((m) => {
      const favs = m.top5.slice(0, 3).map((t) => `${t.num} (${t.ratio}×)`).join(", ");
      const clouds = m.concepts.map((c) => `Ex=${c.ex}`).join(", ");
      return `<tr>
        <td style="font-weight:700;">${escapeHtml(m.name)}</td>
        <td>${escapeHtml(m.family_name)}</td>
        <td><code>${escapeHtml(favs)}</code></td>
        <td style="color:#475569;">${escapeHtml(clouds)}</td>
      </tr>`;
    })
    .join("");
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

window.addEventListener("DOMContentLoaded", init);
