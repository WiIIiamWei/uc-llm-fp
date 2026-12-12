/**
 * Stateless Cloudflare Worker CORS Relay for `uc-llm-fp`
 *
 * Deploy for free on Cloudflare Workers (zero storage, zero logging, streaming SSE passthrough).
 * Optionally restrict `ALLOWED_ORIGINS` to `https://uc.williamwei.top`.
 */

const ALLOWED_ORIGINS = ["*"]; // Or ["https://uc.williamwei.top", "http://localhost:8080"]

function corsHeaders(origin) {
  const allowOrigin =
    ALLOWED_ORIGINS.includes("*") ? (origin || "*") : (ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]);
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "*";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "POST JSON { url, method, headers, body } expected." }), {
        status: 405,
        headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
      });
    }

    try {
      const payload = await request.json();
      const targetUrl = String(payload.url || "");
      if (!/^https?:\/\//i.test(targetUrl)) {
        return new Response(JSON.stringify({ error: "Invalid upstream URL." }), {
          status: 400,
          headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
        });
      }

      const upstreamResp = await fetch(targetUrl, {
        method: payload.method || "POST",
        headers: payload.headers || { "Content-Type": "application/json" },
        body: typeof payload.body === "string" ? payload.body : JSON.stringify(payload.body),
      });

      const respHeaders = new Headers(corsHeaders(origin));
      const ctype = upstreamResp.headers.get("content-type");
      if (ctype) respHeaders.set("Content-Type", ctype);

      return new Response(upstreamResp.body, {
        status: upstreamResp.status,
        headers: respHeaders,
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: String(err?.message || err) }), {
        status: 502,
        headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
      });
    }
  },
};
