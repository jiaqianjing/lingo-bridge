// Static host for Lingo Bridge + same-origin publisher-funded Gemini LLM proxy.
import { readFile, realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { GoogleAuth } from "google-auth-library";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = await realpath(path.resolve(__dirname, "../site"));

const PORT = Number(process.env.PORT || 8080);
const GCP_PROJECT = process.env.GCP_PROJECT || "project-852d1fbb-a698-4169-9ae";
const VERTEX_MODEL = process.env.VERTEX_MODEL || "google/gemini-3.8-flash";
const FREE_MODEL = process.env.FREE_MODEL || "gemini-3.5-flash-lite";
const VERTEX_UNTIL = process.env.VERTEX_UNTIL || "2026-12-11T00:00:00+08:00";
const FORCE_UPSTREAM = (process.env.FORCE_UPSTREAM || "").toLowerCase(); // "vertex" | "free" | ""
const PUBLIC_ORIGIN = (process.env.PUBLIC_ORIGIN || "").replace(/\/$/, "");
const DAILY_REQUEST_CAP = Number(process.env.DAILY_REQUEST_CAP || 3000);
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_REQUESTS = Number(process.env.IP_MAX_REQUESTS || 30);
const MAX_BODY_BYTES = 200 * 1024;
const MAX_TOKENS_CAP = 2048;

const WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
const PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' https:",
  "frame-src 'self' https://deadline-desk-agent.pages.dev",
  "object-src 'none'",
  "base-uri 'self'",
  "require-trusted-types-for 'script'",
  "trusted-types agentify-website",
].join("; ");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
};

const googleAuth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/cloud-platform"],
});

const ipBuckets = new Map();
let dailyCounter = { day: new Date().toISOString().slice(0, 10), count: 0 };

function selectUpstream() {
  if (FORCE_UPSTREAM === "free") return "free";
  if (FORCE_UPSTREAM === "vertex") return "vertex";
  const cutoffMs = Date.parse(VERTEX_UNTIL);
  if (Number.isFinite(cutoffMs) && Date.now() >= cutoffMs) {
    return "free";
  }
  return "vertex";
}

function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function checkRateLimits(ip) {
  const today = new Date().toISOString().slice(0, 10);
  if (dailyCounter.day !== today) {
    dailyCounter = { day: today, count: 0 };
  }
  if (dailyCounter.count >= DAILY_REQUEST_CAP) {
    return { ok: false, message: "Today's free allowance on this site is used up. To keep going, add your own key in ⚙ AI model settings." };
  }

  const now = Date.now();
  const recent = (ipBuckets.get(ip) || []).filter((ts) => now - ts < IP_WINDOW_MS);
  if (recent.length >= IP_MAX_REQUESTS) {
    ipBuckets.set(ip, recent);
    return { ok: false, message: "Too many requests from your IP right now. Wait a few minutes or add your own key in ⚙ AI model settings." };
  }
  recent.push(now);
  ipBuckets.set(ip, recent);
  dailyCounter.count += 1;
  return { ok: true };
}

function isAllowedOrigin(origin, req) {
  if (!origin) return true;
  if (PUBLIC_ORIGIN && origin === PUBLIC_ORIGIN) return true;
  const host = req.headers.host;
  if (host) {
    if (origin === `https://${host}` || origin === `http://${host}`) return true;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function llmCorsHeaders(origin, req) {
  if (!origin || !isAllowedOrigin(origin, req)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

async function readBodyLimited(req, limitBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limitBytes) {
      const err = new Error("Request body exceeds 200 KB limit.");
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sanitizePayload(raw, model) {
  const body = {
    model,
    messages: Array.isArray(raw.messages) ? raw.messages : [],
    stream: Boolean(raw.stream),
  };
  if (Array.isArray(raw.tools) && raw.tools.length > 0) {
    body.tools = raw.tools;
    if (raw.tool_choice !== undefined) {
      body.tool_choice = raw.tool_choice;
    }
  }
  if (typeof raw.temperature === "number") body.temperature = raw.temperature;
  if (typeof raw.top_p === "number") body.top_p = raw.top_p;
  const requestedMax = Number(raw.max_tokens || raw.max_completion_tokens || MAX_TOKENS_CAP);
  body.max_tokens = Math.min(Number.isFinite(requestedMax) && requestedMax > 0 ? Math.floor(requestedMax) : MAX_TOKENS_CAP, MAX_TOKENS_CAP);
  return body;
}

async function getVertexAuthHeader() {
  const client = await googleAuth.getClient();
  const { token } = await client.getAccessToken();
  if (!token) throw new Error("Failed to obtain Google Cloud ADC token.");
  return `Bearer ${token}`;
}

async function handleChatCompletions(req, res) {
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin, req)) {
    const body = "Origin not allowed for site-funded inference proxy.";
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
    res.end(body);
    return;
  }

  const cors = llmCorsHeaders(origin, req);
  const ip = getClientIp(req);
  const rate = checkRateLimits(ip);
  if (!rate.ok) {
    res.writeHead(429, {
      ...cors,
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Length": Buffer.byteLength(rate.message),
      "Cache-Control": "no-store",
    });
    res.end(rate.message);
    return;
  }

  let parsed;
  try {
    const rawText = await readBodyLimited(req, MAX_BODY_BYTES);
    parsed = JSON.parse(rawText);
  } catch (err) {
    const status = err.status || 400;
    const msg = err.status ? err.message : "Invalid JSON body.";
    res.writeHead(status, { ...cors, "Content-Type": "text/plain; charset=utf-8", "Content-Length": Buffer.byteLength(msg) });
    res.end(msg);
    return;
  }

  const upstream = selectUpstream();
  let targetUrl;
  let authHeader;
  let forcedModel;

  try {
    if (upstream === "vertex") {
      targetUrl = `https://aiplatform.googleapis.com/v1/projects/${GCP_PROJECT}/locations/global/endpoints/openapi/chat/completions`;
      authHeader = await getVertexAuthHeader();
      forcedModel = VERTEX_MODEL;
    } else {
      const freeKey = process.env.GEMINI_FREE_KEY || "";
      if (!freeKey) {
        const msg = "Site free-tier key is not configured. Add your own key in ⚙ AI model settings.";
        res.writeHead(503, { ...cors, "Content-Type": "text/plain; charset=utf-8", "Content-Length": Buffer.byteLength(msg) });
        res.end(msg);
        return;
      }
      targetUrl = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
      authHeader = `Bearer ${freeKey}`;
      forcedModel = FREE_MODEL;
    }

    const forwardBody = sanitizePayload(parsed, forcedModel);
    const upstreamResp = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Authorization": authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(forwardBody),
    });

    if (upstreamResp.status === 429) {
      const msg = "Today's free allowance on this site is used up. To keep going, add your own key in ⚙ AI model settings.";
      res.writeHead(429, {
        ...cors,
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Length": Buffer.byteLength(msg),
        "Cache-Control": "no-store",
        "X-Lingo-Upstream": upstream,
      });
      res.end(msg);
      return;
    }

    if (!upstreamResp.ok) {
      const errText = await upstreamResp.text().catch(() => "");
      res.writeHead(upstreamResp.status, {
        ...cors,
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Lingo-Upstream": upstream,
      });
      res.end(`Upstream error (${upstreamResp.status}): ${errText.slice(0, 260)}`);
      return;
    }

    const respHeaders = {
      ...cors,
      "Content-Type": upstreamResp.headers.get("content-type") || (forwardBody.stream ? "text/event-stream; charset=utf-8" : "application/json; charset=utf-8"),
      "Cache-Control": "no-store",
      "X-Lingo-Upstream": upstream,
    };
    res.writeHead(200, respHeaders);
    if (upstreamResp.body) {
      Readable.fromWeb(upstreamResp.body).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    const msg = `Proxy error: ${err.message}`;
    if (!res.headersSent) {
      res.writeHead(502, { ...cors, "Content-Type": "text/plain; charset=utf-8", "Content-Length": Buffer.byteLength(msg) });
    }
    res.end(msg);
  }
}

async function getPublicPaths() {
  const paths = new Set(["/agent-manifest.json", "/links.json", "/agent-mcp.json"]);
  try {
    const manifest = JSON.parse(await readFile(path.join(SITE_ROOT, "agent-manifest.json"), "utf8"));
    for (const entry of Array.isArray(manifest.networks) ? manifest.networks : []) {
      const file = entry && typeof entry.hocon === "string" ? entry.hocon : "";
      if (file && !/^[a-z][a-z0-9+.-]*:/i.test(file)) {
        paths.add(`/${file.replace(/^(\.\/|\/)+/, "")}`);
      }
    }
    const protocol = String((manifest.linking || {}).protocol || "");
    const match = protocol.match(/^([a-z][a-z0-9-]*)-link\/v1$/);
    if (match) {
      paths.add(`/.well-known/${match[1]}.json`);
      paths.add(`/.well-known/${match[1]}-agent.json`);
    }
  } catch {
    // Fallback to base public paths.
  }
  return paths;
}

async function resolveStaticFile(decoded) {
  if (decoded.includes("\0")) return null;
  const target = path.resolve(SITE_ROOT, `.${path.sep}${decoded}`);
  if (target !== SITE_ROOT && !target.startsWith(`${SITE_ROOT}${path.sep}`)) return null;
  try {
    const real = await realpath(target);
    return real === SITE_ROOT || real.startsWith(`${SITE_ROOT}${path.sep}`) ? real : null;
  } catch {
    return target;
  }
}

async function serveStatic(req, res, urlPath) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Method not allowed");
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  const file = await resolveStaticFile(decoded);
  if (!file) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  let info;
  try {
    info = await stat(file);
  } catch {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  let targetFile = file;
  let effectivePath = urlPath;
  if (info.isDirectory()) {
    if (!urlPath.endsWith("/")) {
      res.writeHead(301, { Location: `${urlPath}/` });
      res.end();
      return;
    }
    targetFile = path.join(file, "index.html");
    effectivePath = `${urlPath}index.html`;
  }

  let body;
  try {
    body = await readFile(targetFile);
  } catch {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  const headers = {
    "Content-Type": TYPES[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
  };

  const publicPaths = await getPublicPaths();
  if (publicPaths.has(effectivePath)) {
    headers["Access-Control-Allow-Origin"] = "*";
  }
  if (effectivePath === "/runtime/sandbox-worker.js") {
    headers["Content-Security-Policy"] = WORKER_CSP;
  } else if (ext === ".html" && !effectivePath.startsWith("/bridge/")) {
    headers["Content-Security-Policy"] = PAGE_CSP;
  }

  res.writeHead(200, headers);
  res.end(req.method === "HEAD" ? "" : body);
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = new URL(req.url || "/", "http://localhost").pathname;
    if (urlPath.startsWith("/llm/")) {
      const origin = req.headers.origin;
      if (req.method === "OPTIONS") {
        if (origin && !isAllowedOrigin(origin, req)) {
          res.writeHead(403);
          res.end();
          return;
        }
        res.writeHead(204, llmCorsHeaders(origin, req));
        res.end();
        return;
      }
      if (urlPath === "/llm/v1/models" && req.method === "GET") {
        if (origin && !isAllowedOrigin(origin, req)) {
          res.writeHead(403);
          res.end();
          return;
        }
        const upstream = selectUpstream();
        const activeModel = upstream === "vertex" ? VERTEX_MODEL : FREE_MODEL;
        const payload = JSON.stringify({
          object: "list",
          data: [{ id: activeModel, object: "model", owned_by: "google" }],
        });
        res.writeHead(200, {
          ...llmCorsHeaders(origin, req),
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Length": Buffer.byteLength(payload),
        });
        res.end(payload);
        return;
      }
      if (urlPath === "/llm/v1/chat/completions" && req.method === "POST") {
        await handleChatCompletions(req, res);
        return;
      }
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    if (urlPath === "/healthz") {
      const ok = JSON.stringify({ ok: true, upstream: selectUpstream() });
      res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(ok) });
      res.end(ok);
      return;
    }

    await serveStatic(req, res, urlPath);
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(500);
      res.end(`Server error: ${err.message}`);
    }
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Lingo Bridge server listening on http://0.0.0.0:${PORT} (upstream=${selectUpstream()})`);
});
