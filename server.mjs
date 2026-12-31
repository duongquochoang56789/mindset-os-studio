import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ALLOWED_MODEL, loadConfig } from "./lib/env.mjs";
import { askPageAssistant, generateMindsetBlueprint, normalizeBlueprintObject } from "./lib/deepseek.mjs";
import { deleteBlueprint, listBlueprints, saveBlueprint } from "./lib/storage.mjs";

const DEFAULT_ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MAX_BODY_BYTES = 64 * 1024;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

const ALLOWED_EXACT_ORIGINS = new Set([
  "https://mindset.brand.io.vn",
  "https://duongquochoang56789.github.io"
]);

function isAllowedCorsOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
}

function applyCorsHeaders(req, res) {
  const origin = req.headers?.origin;
  if (isAllowedCorsOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload quá lớn (giới hạn 64KB)."), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Body không phải JSON hợp lệ."), { statusCode: 400 }));
      }
    });

    req.on("error", (err) => reject(err));
  });
}

async function serveStatic(publicDir, pathname, res) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { ok: false, error: "Đường dẫn không hợp lệ." });
    return;
  }

  const relativePath = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const resolvedPublic = path.resolve(publicDir);
  const target = path.resolve(resolvedPublic, relativePath);

  if (!target.startsWith(resolvedPublic + path.sep) && target !== resolvedPublic) {
    sendJson(res, 403, { ok: false, error: "Truy cập bị từ chối." });
    return;
  }

  let stat;
  try {
    stat = await fs.stat(target);
  } catch {
    sendJson(res, 404, { ok: false, error: "Không tìm thấy tài nguyên." });
    return;
  }

  if (!stat.isFile()) {
    sendJson(res, 404, { ok: false, error: "Không tìm thấy tài nguyên." });
    return;
  }

  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || "application/octet-stream";
  const content = await fs.readFile(target);
  res.writeHead(200, {
    "Content-Type": mime,
    "Content-Length": content.length
  });
  res.end(content);
}

export function createServer({ rootDir = DEFAULT_ROOT_DIR, config, fetchImpl = globalThis.fetch } = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const publicDir = path.join(resolvedRoot, "public");
  const blueprintsDir = path.join(resolvedRoot, "data", "blueprints");
  const runtimeConfig = config || loadConfig({}, { projectRoot: resolvedRoot });

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      const pathname = url.pathname;
      const method = (req.method || "GET").toUpperCase();

      if (pathname.startsWith("/api/")) {
        applyCorsHeaders(req, res);
        if (method === "OPTIONS") {
          res.writeHead(204);
          res.end();
          return;
        }
      }

      if (pathname === "/api/health" && method === "GET") {
        return sendJson(res, 200, {
          ok: true,
          app: "mindset-os-studio",
          model: ALLOWED_MODEL,
          provider: runtimeConfig.apiKey ? "opencode-go" : "agy-byom-fallback",
          hasApiKey: Boolean(runtimeConfig.apiKey),
          configSource: runtimeConfig.configSource || "none"
        });
      }

      if (pathname === "/api/ask" && method === "POST") {
        const body = await readJsonBody(req);
        const question = String(body?.question || "").trim();
        const pageContext = body?.pageContext && typeof body.pageContext === "object" ? body.pageContext : {};
        const history = Array.isArray(body?.history) ? body.history : [];

        if (!question || question.length > 1500) {
          return sendJson(res, 400, {
            ok: false,
            error: "Câu hỏi phải từ 1 đến 1500 ký tự."
          });
        }

        try {
          const result = await askPageAssistant({
            question,
            pageContext,
            history,
            config: runtimeConfig,
            fetchImpl
          });
          return sendJson(res, 200, {
            ok: true,
            answer: result.answer,
            meta: result.meta
          });
        } catch (askErr) {
          return sendJson(res, 502, {
            ok: false,
            error: askErr?.message || "Không thể gọi trợ lý AI Mini."
          });
        }
      }

      if (pathname === "/api/blueprints" && method === "GET") {
        const blueprints = await listBlueprints(blueprintsDir);
        return sendJson(res, 200, { ok: true, blueprints });
      }

      if (pathname === "/api/blueprints" && method === "POST") {
        const body = await readJsonBody(req);
        const blueprint = normalizeBlueprintObject(body);
        const saved = await saveBlueprint(blueprintsDir, blueprint);
        return sendJson(res, 201, { ok: true, blueprint: saved });
      }

      if (pathname.startsWith("/api/blueprints/") && method === "DELETE") {
        const id = pathname.slice("/api/blueprints/".length);
        if (!id) {
          return sendJson(res, 400, { ok: false, error: "Thiếu ID bộ Mindset OS cần xóa." });
        }
        const removed = await deleteBlueprint(blueprintsDir, id);
        if (!removed) {
          return sendJson(res, 404, { ok: false, error: "Không tìm thấy bộ Mindset OS này." });
        }
        return sendJson(res, 200, { ok: true, id });
      }

      if (pathname === "/api/generate" && method === "POST") {
        const body = await readJsonBody(req);
        const topic = String(body?.topic || "").trim();
        const context = String(body?.context || "").trim();

        if (!topic || topic.length > 300) {
          return sendJson(res, 400, {
            ok: false,
            error: "Mục tiêu (topic) phải từ 1 đến 300 ký tự."
          });
        }
        if (context.length > 1000) {
          return sendJson(res, 400, {
            ok: false,
            error: "Bối cảnh cá nhân (context) tối đa 1000 ký tự."
          });
        }

        try {
          const result = await generateMindsetBlueprint({
            topic,
            context,
            config: runtimeConfig,
            fetchImpl
          });
          const saved = await saveBlueprint(blueprintsDir, result.blueprint);
          return sendJson(res, 200, {
            ok: true,
            blueprint: saved,
            meta: result.meta
          });
        } catch (genErr) {
          return sendJson(res, 502, {
            ok: false,
            error: genErr?.message || "Không thể sinh Mindset OS từ AI."
          });
        }
      }

      if (pathname.startsWith("/api/")) {
        return sendJson(res, 404, { ok: false, error: "API endpoint không tồn tại." });
      }

      if (method !== "GET" && method !== "HEAD") {
        return sendJson(res, 405, { ok: false, error: "Method không được hỗ trợ." });
      }

      return serveStatic(publicDir, pathname, res);
    } catch (err) {
      const status = err?.statusCode || 500;
      return sendJson(res, status, {
        ok: false,
        error: status === 500 ? "Lỗi máy chủ nội bộ." : err.message
      });
    }
  });

  return server;
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const config = loadConfig();
  const server = createServer({ config });
  server.listen(config.port, config.host, () => {
    console.log(`Mindset OS Studio đang chạy tại http://${config.host}:${config.port}`);
    console.log(`Model: ${ALLOWED_MODEL} | Provider: ${config.apiKey ? "opencode-go" : "agy-byom-fallback"} | Source: ${config.configSource}`);
  });
}
