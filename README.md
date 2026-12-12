# UC-LLM-FP

**Pure Client-Side LLM Numerical Fingerprint & Open-Set API Detector**

Live App: **[https://uc.williamwei.top](https://uc.williamwei.top)**

`UC-LLM-FP` is a zero-build, mobile-responsive static web application (Bilingual Chinese/English) that identifies the actual large language model serving behind an API endpoint. Instead of asking semantic questions (which can be trivially spoofed via system prompts), it prompts the model to directly produce unsemantic sequences of integers in `[1, 355]` and evaluates the resulting distribution against an **85-model reference bank** (including `GPT 6.1 Sol` and newly released `GPT 6.3 Astra`) across **17 model families**.

---

## Key Features

- **100% Static Client-Side Privacy**: Runs entirely in your browser (`HTML + ES Modules + CSS`). Your API key stays in volatile browser memory and is never logged or persisted.
- **4 Native API Protocols**:
  - **OpenAI Chat Completions** (`POST /chat/completions`, SSE streaming & JSON)
  - **OpenAI Responses API** (`POST /responses`, SSE streaming & JSON)
  - **Anthropic Messages** (`POST /v1/messages`, automatically sends `anthropic-dangerous-direct-browser-access: true` for native browser CORS)
  - **Google Gemini API** (`POST /models/{model}:streamGenerateContent?alt=sse&key=...` for clean browser CORS without custom preflight headers)
- **Built-In Provider Presets + Custom Base URL**: One-click presets for **DeepSeek**, **Moonshot Kimi**, **Zhipu GLM (BigModel)**, **Alibaba Qwen (DashScope)**, **StepFun**, **OpenRouter**, **OpenAI**, **Anthropic**, **Google Gemini**, or any custom OpenAI/Anthropic-compatible relay URL.
- **Uncertainty-AI Modeling**:
  - **Autonomic Gaussian Cloud Transformation (A-GCT)**: Decomposes multi-peaked integer histograms into interpretable qualitative preference clouds `(Ex, En, He, CD)`.
  - **Data-Field Potential Open-Set Verification**: Uses potential-entropy-optimized Gaussian field potential ($\sigma^* = 0.5124$) to flag unlisted fine-tunes or unknown models instead of blindly forcing a 100% closed-set Softmax guess.
  - **Cross-Round Cloud Fogging Check**: Monitors hyper-entropy ($He \ge En/3$) across rounds to detect mixed-model routing.
  - **Sequence Authenticity Screening**: Checks lag-1 autocorrelation and close-step ratios to catch external Python/RNG script outputs.

---

## Handling Browser CORS

When a static webpage on `https://uc.williamwei.top` calls an external LLM API, browser **Cross-Origin Resource Sharing (CORS)** policies apply:

1. **Direct Browser Fetch (Works Out of the Box)**
   - **DeepSeek Official**, **Moonshot Kimi**, **Alibaba DashScope (Qwen)**, **StepFun**, **OpenRouter**, **Anthropic** (with the direct-browser header), and **Google Gemini** (with query key auth) work directly in the browser with zero proxy setup.
2. **Auto-Fallback Stateless CORS Proxy (For Strict Endpoints / Third-Party Relays)**
   - Some endpoints (e.g., certain Zhipu BigModel routes or custom relays without `Access-Control-Allow-Origin`) block browser `OPTIONS` preflight requests.
   - By default, **Connection Mode** is set to `Auto`: the app tries a direct browser request first, and if blocked by CORS, automatically falls back to your configured **Stateless CORS Proxy URL** (if provided), or expands the CORS panel with a ready-to-run `curl` snippet.
   - **Option A — Free Cloudflare Worker (Recommended for Anywhere Access)**:
     Deploy [`worker/cors-proxy-worker.js`](./worker/cors-proxy-worker.js) to Cloudflare Workers (stateless, zero storage, supports SSE streaming), then paste your `https://<name>.workers.dev` URL into **CORS & Proxy Relay Settings → Stateless CORS Proxy URL**.
   - **Option B — Zero-Dependency Local Node Relay**:
     ```bash
     node local-proxy/cors-proxy.mjs
     # Listening on http://127.0.0.1:8787
     ```
     Then enter `http://127.0.0.1:8787` as the Proxy URL.
3. **Manual Paste Mode (Zero Network / Zero CORS)**
   - Switch to the **Manual Paste (Zero-CORS)** tab, copy the standard challenge prompt (or the auto-generated `curl` command), run 1–3 rounds in any chat UI or terminal, and paste the integer replies for instant client-side scoring.

---

## Local Usage

No build step or `npm install` is required. Serve the root directory with any static HTTP server:

```bash
python3 -m http.server 8080
# Open http://localhost:8080
```

---

## Project Structure

```text
uc-llm-fp/
├── index.html                    # Main static single-page UI
├── CNAME                         # Custom domain binding (uc.williamwei.top)
├── css/
│   └── style.css                 # Responsive clean light theme
├── js/
│   ├── app.js                    # UI state, streaming progress & SVG charts
│   ├── api-client.js             # 4-protocol client + Auto CORS fallback
│   └── detector.js               # Cloud + Data-Field fingerprint engine
├── data/
│   ├── model-bank.json           # 85-model reference parameters & A-GCT clouds
│   └── demo-samples.json         # Real sampled sequences for instant offline demo
├── worker/
│   └── cors-proxy-worker.js      # Deployable Cloudflare Worker CORS relay
└── local-proxy/
    └── cors-proxy.mjs            # Zero-dependency Node.js local CORS relay
```

---

## Credits & Acknowledgments

- Inspired by [Ikaleio/dubias](https://github.com/Ikaleio/dubias) and [xqy2006/ModelTrace](https://github.com/xqy2006/ModelTrace) for the unsemantic `[1, 355]` integer-choice challenge protocol and reference corpus.
- Extended with **Normal Cloud Model**, **Autonomic Gaussian Cloud Transformation (A-GCT)**, and **Data-Field Potential** open-set verification.

## License

[MIT](./LICENSE)
