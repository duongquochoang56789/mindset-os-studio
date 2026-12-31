/**
 * Cloudflare Worker Proxy for Mindset OS Suite — Contextual AI Mini Assistant
 *
 * Security invariants:
 * - API key is read ONLY from Worker Secrets (env.OPENCODE_API_KEY). Never hardcode keys.
 * - Only model "deepseek-v4.1-flash" is permitted; forbidden fast/pro models are rejected.
 * - Sends browser User-Agent (required by OpenCode Go / Cloudflare) and x-opencode-session.
 * - Reads ONLY choices[0].message.content and drops reasoning_content.
 * - Strict CORS allowlist for https://mindset.brand.io.vn (+ localhost/127.0.0.1).
 */

const ALLOWED_MODEL = "deepseek-v4.1-flash";
const BLOCKED_MODELS = new Set([
  "deepseek-v4.1-flash-fast",
  "opencode-go/deepseek-v4.1-flash-fast",
  "deepseek-v4-pro",
  "opencode-go/deepseek-v4-pro"
]);
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ALLOWED_EXACT_ORIGINS = new Set([
  "https://mindset.brand.io.vn",
  "https://duongquochoang56789.github.io"
]);

function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
}

function corsHeaders(req) {
  const origin = req.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Vary"] = "Origin";
  }
  return headers;
}

function sanitizeText(raw, maxLen = 4500) {
  let text = String(raw || "");
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "[REDACTED_TOKEN]");
  text = text.replace(/\bsk-[A-Za-z0-9_-]{12,}/g, "[REDACTED_KEY]");
  text = text.replace(/\bgh[po]_[A-Za-z0-9_]{12,}/g, "[REDACTED_TOKEN]");
  text = text.replace(/\s+/g, " ").trim();
  return text.length > maxLen ? text.slice(0, maxLen).trim() : text;
}

function jsonResponse(data, status, req) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(req)
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse(
        {
          ok: true,
          app: "mindset-os-proxy",
          provider: "cloudflare-worker",
          model: ALLOWED_MODEL,
          hasApiKey: Boolean(env.OPENCODE_API_KEY)
        },
        200,
        request
      );
    }

    if (url.pathname === "/api/ask" && request.method === "POST") {
      // Strict origin check when browser Origin header is present
      if (origin && !isAllowedOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Origin không được phép." }, 403, request);
      }

      if (!env.OPENCODE_API_KEY) {
        return jsonResponse({ ok: false, error: "Máy chủ proxy chưa cấu hình OPENCODE_API_KEY." }, 500, request);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: "Body không phải JSON hợp lệ." }, 400, request);
      }

      const question = String(body?.question || "").trim();
      if (!question || question.length > 1500) {
        return jsonResponse({ ok: false, error: "Câu hỏi phải từ 1 đến 1500 ký tự." }, 400, request);
      }

      const requestedModel = String(body?.model || ALLOWED_MODEL).trim().toLowerCase();
      if (BLOCKED_MODELS.has(requestedModel) || requestedModel !== ALLOWED_MODEL) {
        return jsonResponse({ ok: false, error: `Chỉ cho phép duy nhất model ${ALLOWED_MODEL}.` }, 400, request);
      }

      const ctx = body?.pageContext && typeof body.pageContext === "object" ? body.pageContext : {};
      const title = sanitizeText(ctx.title || "Mindset OS Suite", 200);
      const pageType = sanitizeText(ctx.pageType || "Mindset OS", 100);
      const activeSection = sanitizeText(ctx.activeSection || "", 200);
      const pageText = sanitizeText(ctx.text || "", 4500);

      const messages = [
        {
          role: "system",
          content:
            "Bạn là Trợ lý AI siêu mini (Mindset OS Assistant) chạy trên OpenCode Go · DeepSeek v4.1 Flash. Trả lời ngắn gọn, sắc bén, thực chiến bằng tiếng Việt, bám sát Ngữ cảnh trang hiện tại bên dưới. Không lan man, không lặp lại nguyên văn toàn bộ ngữ cảnh."
        }
      ];

      if (Array.isArray(body?.history)) {
        for (const item of body.history.slice(-6)) {
          if (item && (item.role === "user" || item.role === "assistant") && item.content) {
            messages.push({ role: item.role, content: sanitizeText(item.content, 800) });
          }
        }
      }

      const contextBlock = [
        "[NGỮ CẢNH TRANG HIỆN TẠI]",
        `Tiêu đề trang: ${title}`,
        `Loại trang: ${pageType}`,
        activeSection ? `Khu vực đang xem: ${activeSection}` : "",
        pageText ? `Nội dung ngữ cảnh:\n${pageText}` : "",
        "",
        "[CÂU HỎI NGƯỜI DÙNG]",
        question
      ]
        .filter(Boolean)
        .join("\n");

      messages.push({ role: "user", content: contextBlock });

      const apiBase = (env.OPENCODE_API_BASE || "https://opencode.ai/inference/go/openai/v1").replace(/\/$/, "");
      const session = env.OPENCODE_SESSION || "ses_antigravity_byom_01";

      try {
        const upstream = await fetch(`${apiBase}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${env.OPENCODE_API_KEY}`,
            "x-opencode-session": session,
            "User-Agent": BROWSER_USER_AGENT
          },
          body: JSON.stringify({
            model: ALLOWED_MODEL,
            messages,
            max_tokens: 2400,
            temperature: 0.4
          })
        });

        if (!upstream.ok) {
          const errText = await upstream.text().catch(() => "");
          return jsonResponse(
            { ok: false, error: `OpenCode Go HTTP ${upstream.status}: ${errText.slice(0, 160)}` },
            502,
            request
          );
        }

        const data = await upstream.json();
        // Only read choices[0].message.content, ignore reasoning_content
        const answer = String(data?.choices?.[0]?.message?.content || "").trim();
        if (!answer) {
          return jsonResponse({ ok: false, error: "Phản hồi AI rỗng." }, 502, request);
        }

        return jsonResponse(
          {
            ok: true,
            answer,
            meta: { provider: "cloudflare-worker-opencode", model: ALLOWED_MODEL }
          },
          200,
          request
        );
      } catch (err) {
        return jsonResponse({ ok: false, error: String(err?.message || err) }, 502, request);
      }
    }

    return jsonResponse({ ok: false, error: "Endpoint không tồn tại." }, 404, request);
  }
};
