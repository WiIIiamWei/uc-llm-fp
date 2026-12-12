#!/usr/bin/env node
/**
 * Zero-dependency local CORS relay on http://127.0.0.1:8787
 * Usage: `node local-proxy/cors-proxy.mjs`
 * Forwards `{ url, method, headers, body }` from the browser to any upstream LLM API,
 * streaming SSE responses back with `Access-Control-Allow-Origin: *`.
 */

import http from "node:http";
import { Readable } from "node:stream";

const PORT = Number(process.env.PORT || 8787);

function setCors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "POST expected" }));
    return;
  }

  const chunks = [];
  for await (const c of req) chunks.push(c);
  try {
    const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const upstream = await fetch(payload.url, {
      method: payload.method || "POST",
      headers: payload.headers || { "Content-Type": "application/json" },
      body: typeof payload.body === "string" ? payload.body : JSON.stringify(payload.body),
    });

    const ctype = upstream.headers.get("content-type") || "application/json";
    res.writeHead(upstream.status, { "Content-Type": ctype });
    if (upstream.body) {
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`uc-llm-fp local CORS relay listening on http://127.0.0.1:${PORT}`);
});
