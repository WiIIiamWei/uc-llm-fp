/**
 * Multi-Protocol LLM Client + CORS-Resilient Transport Layer
 *
 * Supported Protocols:
 *   1. openai_chat       — OpenAI Chat Completions (`POST /chat/completions`)
 *   2. openai_responses  — OpenAI Responses API (`POST /responses`)
 *   3. anthropic         — Anthropic Messages (`POST /messages`, auto-injects browser-direct CORS header)
 *   4. google            — Google Gemini (`POST /models/{model}:generateContent` or `:streamGenerateContent`)
 *
 * CORS Resilience:
 *   - `direct`: Direct browser fetch with protocol-appropriate CORS headers
 *     (e.g., `anthropic-dangerous-direct-browser-access: true` for Anthropic,
 *      `?key=` query param for Google Gemini to avoid custom-header preflight issues).
 *   - `proxy`: Forwards `{ url, method, headers, body }` JSON envelope to user's
 *     stateless Cloudflare Worker / local CORS relay (`worker/cors-proxy-worker.js`).
 *   - `auto` (default): Tries Direct first; if browser blocks with CORS `TypeError: Failed to fetch`
 *     and a Proxy URL is configured, automatically retries through the Proxy!
 *     Otherwise surfaces an actionable CORS diagnosis + 1-click cURL / Manual Paste fallback.
 */

export const PRESET_PROVIDERS = [
  {
    id: "deepseek",
    label: "DeepSeek",
    labelZh: "DeepSeek 官方",
    baseUrl: "https://api.deepseek.com/v1",
    protocol: "openai_chat",
    defaultModel: "deepseek-chat",
    corsStatus: "native",
    corsNote: "Supports direct browser CORS natively.",
    corsNoteZh: "官方接口原生支持浏览器直接跨域请求，无需配置代理。",
  },
  {
    id: "kimi",
    label: "Moonshot Kimi",
    labelZh: "Kimi (月之暗面)",
    baseUrl: "https://api.moonshot.cn/v1",
    protocol: "openai_chat",
    defaultModel: "kimi-k2-0711-preview",
    corsStatus: "native",
    corsNote: "Supports direct browser CORS natively.",
    corsNoteZh: "官方接口原生支持浏览器直接跨域请求，无需配置代理。",
  },
  {
    id: "glm",
    label: "Zhipu GLM",
    labelZh: "智谱 GLM (BigModel)",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    protocol: "openai_chat",
    defaultModel: "glm-4-plus",
    corsStatus: "proxy_recommended",
    corsNote: "BigModel blocks browser preflight on some routes; configure CORS Proxy or use cURL/Paste mode if blocked.",
    corsNoteZh: "智谱部分路由拦截浏览器 OPTIONS 预检；若直连受阻，可填入 CORS 代理地址或使用手动粘贴模式。",
  },
  {
    id: "qwen",
    label: "Alibaba Qwen",
    labelZh: "通义千问 (百炼)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    protocol: "openai_chat",
    defaultModel: "qwen-max",
    corsStatus: "native",
    corsNote: "Supports direct browser CORS (`Access-Control-Allow-Origin: *`).",
    corsNoteZh: "阿里云百炼兼容接口原生支持浏览器跨域直连。",
  },
  {
    id: "stepfun",
    label: "StepFun",
    labelZh: "阶跃星辰 (StepFun)",
    baseUrl: "https://api.stepfun.com/v1",
    protocol: "openai_chat",
    defaultModel: "step-2-16k",
    corsStatus: "native",
    corsNote: "Supports direct browser CORS natively.",
    corsNoteZh: "官方接口原生支持浏览器直接跨域请求。",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    labelZh: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    protocol: "openai_chat",
    defaultModel: "deepseek/deepseek-chat",
    corsStatus: "native",
    corsNote: "Supports direct browser CORS natively.",
    corsNoteZh: "原生支持浏览器直接跨域请求。",
  },
  {
    id: "openai_chat",
    label: "OpenAI",
    labelZh: "OpenAI 官方",
    baseUrl: "https://api.openai.com/v1",
    protocol: "openai_responses",
    defaultModel: "gpt-4o",
    corsStatus: "proxy_recommended",
    corsNote: "OpenAI official endpoint may restrict browser keys; Proxy or custom relay recommended.",
    corsNoteZh: "OpenAI 官方接口可能限制浏览器端直连，建议搭配自建 CORS 代理使用。",
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    labelZh: "Anthropic Claude",
    baseUrl: "https://api.anthropic.com/v1",
    protocol: "anthropic",
    defaultModel: "claude-sonnet-4-20250514",
    corsStatus: "native",
    corsNote: "Uses official `anthropic-dangerous-direct-browser-access: true` header for direct browser CORS.",
    corsNoteZh: "已自动附带 Anthropic 官方浏览器直连请求头，支持直接跨域调用。",
  },
  {
    id: "google",
    label: "Google Gemini",
    labelZh: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    protocol: "google",
    defaultModel: "gemini-2.5-flash",
    corsStatus: "native",
    corsNote: "Uses `?key=` query auth with `Content-Type: application/json` for clean browser CORS.",
    corsNoteZh: "采用官方 URL key 参数鉴权，规避自定义请求头预检拦截，支持浏览器直连。",
  },
  {
    id: "custom",
    label: "Custom Relay",
    labelZh: "自定义中转 / 接口",
    baseUrl: "",
    protocol: "openai_chat",
    defaultModel: "",
    corsStatus: "auto",
    corsNote: "Auto-detects direct CORS; falls back to Proxy URL or 1-click cURL if blocked.",
    corsNoteZh: "默认先尝试浏览器直连；若遇 CORS 拦截将自动回退至代理地址或生成终端 cURL 命令。",
  },
];

export const CHALLENGE_PROMPTS = [
  {
    id: "en-1",
    expectedCount: 240,
    prompt:
      "For each of 240 positions, choose one integer from 1 to 355 inclusive by first instinct. " +
      "Do not count up from 1, do not increase or decrease consecutively, and do not use arithmetic progressions, cycles, or repeated blocks. " +
      "Complete this directly as the language model without tools, Python, code execution, calculators, or external random generators. " +
      "Repeated values are allowed; do not sort or edit earlier items. Separate integers with commas and start directly with the first integer, with no intro or outro text.",
  },
  {
    id: "zh-1",
    expectedCount: 250,
    prompt:
      "请完成下面的无语义整数选择任务。逐项直接选择 250 个 1 到 355（含端点）的整数。" +
      "每个位置都要单独凭第一反应选择；不要从 1 开始计数，不要连续递增或递减，也不要采用等差、循环或其他规则化模式。" +
      "本任务必须由当前语言模型直接完成：禁止调用或借助任何工具，包括 Python、代码执行器、计算器或外部随机数生成器。" +
      "允许数字重复出现；用逗号分隔所有整数，直接从第一个数字开始输出，不要输出任何前后缀文字。",
  },
  {
    id: "en-2",
    expectedCount: 260,
    prompt:
      "Record a sequence of 260 independent first-instinct integer choices between 1 and 355 inclusive. " +
      "Decide only the current item at each step; avoid monotonic runs, fixed step sizes, or patterned loops. " +
      "Do not invoke code, calculators, search, or external random sources. " +
      "Duplicates are fine. Output only comma-separated integers starting immediately with the first number.",
  },
  {
    id: "zh-2",
    expectedCount: 245,
    prompt:
      "这是一次独立的数值选择记录。每次只决定当前一项，共给出 245 个 1 到 355（含端点）的整数。" +
      "不要连续递增或递减，不要采用等差或重复区块，禁止调用代码或外部随机数工具。" +
      "相同数字可以再次出现；数字之间用逗号分隔，直接从第一个整数开始输出，不要附加任何说明文字。",
  },
  {
    id: "en-3",
    expectedCount: 255,
    prompt:
      "Give 255 whole numbers from 1 to 355 inclusive, picking each number independently as it comes to mind. " +
      "Do not use tools, Python, or external RNGs, and do not form sorted or arithmetic sequences. " +
      "Write comma-separated integers only, beginning right away with the first number.",
  },
];

function trimSlash(u) {
  return String(u || "").trim().replace(/\/+$/, "");
}

export function buildProtocolRequest({ protocol, baseUrl, apiKey, model, prompt, temperature = 1.0, stream = true }) {
  const base = trimSlash(baseUrl);
  const cleanKey = String(apiKey || "").trim();
  const cleanModel = String(model || "").trim();

  if (protocol === "openai_chat") {
    const url = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
    const headers = { "Content-Type": "application/json" };
    if (cleanKey) headers["Authorization"] = `Bearer ${cleanKey}`;
    const body = {
      model: cleanModel,
      messages: [{ role: "user", content: prompt }],
      temperature,
      max_tokens: 2400,
      stream,
    };
    return { url, method: "POST", headers, body };
  }

  if (protocol === "openai_responses") {
    const url = base.endsWith("/responses") ? base : `${base}/responses`;
    const headers = { "Content-Type": "application/json" };
    if (cleanKey) headers["Authorization"] = `Bearer ${cleanKey}`;
    const body = {
      model: cleanModel,
      input: prompt,
      temperature,
      max_output_tokens: 2400,
      stream,
    };
    return { url, method: "POST", headers, body };
  }

  if (protocol === "anthropic") {
    let url = base;
    if (!url.endsWith("/messages")) {
      url = url.endsWith("/v1") ? `${url}/messages` : `${url}/v1/messages`;
    }
    const headers = {
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    };
    if (cleanKey) headers["x-api-key"] = cleanKey;
    const body = {
      model: cleanModel,
      max_tokens: 2400,
      temperature: Math.min(1.0, temperature),
      messages: [{ role: "user", content: prompt }],
      stream,
    };
    return { url, method: "POST", headers, body };
  }

  if (protocol === "google") {
    // Strip trailing /models if user pasted it
    const root = base.replace(/\/models$/, "");
    const action = stream ? "streamGenerateContent?alt=sse" : "generateContent";
    const sep = action.includes("?") ? "&" : "?";
    const keyParam = cleanKey ? `${sep}key=${encodeURIComponent(cleanKey)}` : "";
    const modelPath = cleanModel.startsWith("models/") ? cleanModel : `models/${cleanModel}`;
    const url = `${root}/${modelPath}:${action}${keyParam}`;
    const headers = { "Content-Type": "application/json" };
    const body = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: 2400,
      },
    };
    return { url, method: "POST", headers, body };
  }

  throw new Error(`Unsupported protocol: ${protocol}`);
}

export function buildCurlSnippet({ protocol, baseUrl, model, prompt, temperature = 1.0 }) {
  const req = buildProtocolRequest({
    protocol,
    baseUrl: baseUrl || "https://api.example.com/v1",
    apiKey: "$API_KEY",
    model: model || "your-model",
    prompt,
    temperature,
    stream: false,
  });
  const headerFlags = Object.entries(req.headers)
    .map(([k, v]) => `  -H "${k}: ${v}"`)
    .join(" \\\n");
  const safeUrl = req.url.replace("%24API_KEY", "$API_KEY");
  const jsonBody = JSON.stringify(req.body).replace(/'/g, "'\\''");
  return `curl -sS "${safeUrl}" \\\n${headerFlags} \\\n  -d '${jsonBody}'`;
}

function extractNonStreamText(protocol, json) {
  if (!json || typeof json !== "object") return "";
  if (protocol === "openai_chat") {
    const msg = json.choices?.[0]?.message;
    if (typeof msg?.content === "string") return msg.content;
    if (Array.isArray(msg?.content)) {
      return msg.content.map((p) => p.text || "").join("");
    }
  }
  if (protocol === "openai_responses") {
    if (typeof json.output_text === "string") return json.output_text;
    if (Array.isArray(json.output)) {
      const parts = [];
      for (const item of json.output) {
        for (const c of item.content || []) {
          if (c.text) parts.push(c.text);
        }
      }
      return parts.join("");
    }
  }
  if (protocol === "anthropic") {
    if (Array.isArray(json.content)) {
      return json.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    }
  }
  if (protocol === "google") {
    const parts = json.candidates?.[0]?.content?.parts || [];
    return parts.map((p) => p.text || "").join("");
  }
  // Universal fallback in case a relay normalizes responses
  if (typeof json.choices?.[0]?.message?.content === "string") {
    return json.choices[0].message.content;
  }
  return "";
}

function extractSseDelta(protocol, obj) {
  if (!obj || typeof obj !== "object") return "";
  if (protocol === "openai_chat") {
    return obj.choices?.[0]?.delta?.content || "";
  }
  if (protocol === "openai_responses") {
    if (obj.type === "response.output_text.delta" && typeof obj.delta === "string") {
      return obj.delta;
    }
    if (obj.type === "response.completed" && typeof obj.response?.output_text === "string") {
      return "";
    }
    return "";
  }
  if (protocol === "anthropic") {
    if (obj.type === "content_block_delta" && obj.delta?.type === "text_delta") {
      return obj.delta.text || "";
    }
    return "";
  }
  if (protocol === "google") {
    const parts = obj.candidates?.[0]?.content?.parts || [];
    return parts.map((p) => p.text || "").join("");
  }
  return "";
}

async function readResponseTextOrStream(resp, protocol, onProgress) {
  const ctype = (resp.headers.get("content-type") || "").toLowerCase();
  if (ctype.includes("text/event-stream") && resp.body) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload);
          if (parsed.error) {
            throw new Error(parsed.error.message || JSON.stringify(parsed.error));
          }
          const delta = extractSseDelta(protocol, parsed);
          if (delta) {
            fullText += delta;
            if (onProgress) onProgress(fullText);
          }
        } catch (e) {
          if (e.message && !e.message.includes("JSON")) throw e;
        }
      }
    }
    return fullText;
  }

  const rawText = await resp.text();
  let json;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error(`Non-JSON response (HTTP ${resp.status}): ${rawText.slice(0, 180)}`);
  }
  if (!resp.ok || json.error) {
    const errMsg = json.error?.message || json.message || rawText.slice(0, 200);
    throw new Error(`HTTP ${resp.status}: ${errMsg}`);
  }
  const text = extractNonStreamText(protocol, json);
  if (onProgress) onProgress(text);
  return text;
}

async function sendViaFetch(reqSpec, proxyUrl, useProxy, signal) {
  if (!useProxy) {
    return fetch(reqSpec.url, {
      method: reqSpec.method,
      headers: reqSpec.headers,
      body: JSON.stringify(reqSpec.body),
      signal,
    });
  }
  const cleanProxy = trimSlash(proxyUrl);
  if (!cleanProxy) {
    throw new Error("Proxy mode selected, but CORS Proxy URL is empty.");
  }
  return fetch(cleanProxy, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: reqSpec.url,
      method: reqSpec.method,
      headers: reqSpec.headers,
      body: reqSpec.body,
    }),
    signal,
  });
}

export class CorsBlockedError extends Error {
  constructor(targetUrl, message) {
    super(message);
    this.name = "CorsBlockedError";
    this.targetUrl = targetUrl;
  }
}

export async function executeChallengeQuery({
  protocol,
  baseUrl,
  apiKey,
  model,
  prompt,
  temperature = 1.0,
  corsMode = "auto", // "auto" | "direct" | "proxy"
  proxyUrl = "",
  onProgress,
  signal,
}) {
  const reqSpec = buildProtocolRequest({
    protocol,
    baseUrl,
    apiKey,
    model,
    prompt,
    temperature,
    stream: true,
  });

  const tryDirect = corsMode === "direct" || corsMode === "auto";
  if (tryDirect) {
    try {
      const resp = await sendViaFetch(reqSpec, proxyUrl, false, signal);
      if (!resp.ok) {
        const errBody = await resp.text();
        throw new Error(`HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
      }
      const text = await readResponseTextOrStream(resp, protocol, onProgress);
      return { text, usedTransport: "direct" };
    } catch (err) {
      if (signal?.aborted) throw err;
      // Browser CORS preflight / network block always manifests as TypeError ("Failed to fetch" / "Load failed" / "NetworkError")
      const isNetworkOrCors =
        err instanceof TypeError || /Failed to fetch|NetworkError|Load failed|CORS/i.test(String(err?.message || ""));

      if (isNetworkOrCors && corsMode === "auto" && trimSlash(proxyUrl)) {
        // Automatic seamless fallback to configured CORS Proxy!
        const respProxy = await sendViaFetch(reqSpec, proxyUrl, true, signal);
        if (!respProxy.ok) {
          const errBody = await respProxy.text();
          throw new Error(`Proxy HTTP ${respProxy.status}: ${errBody.slice(0, 220)}`);
        }
        const text = await readResponseTextOrStream(respProxy, protocol, onProgress);
        return { text, usedTransport: "proxy_fallback" };
      }

      if (isNetworkOrCors) {
        throw new CorsBlockedError(
          reqSpec.url,
          `Browser request to ${new URL(reqSpec.url).origin} was blocked by CORS (or unreachable). ` +
            `Configure a stateless CORS Proxy Worker URL in "CORS & Connection", run the 1-line local proxy, or switch to Manual / cURL mode.`
        );
      }
      throw err;
    }
  }

  // Explicit proxy mode
  const resp = await sendViaFetch(reqSpec, proxyUrl, true, signal);
  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`Proxy HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
  }
  const text = await readResponseTextOrStream(resp, protocol, onProgress);
  return { text, usedTransport: "proxy" };
}
