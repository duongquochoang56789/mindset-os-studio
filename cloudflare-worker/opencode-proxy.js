/**
 * Shared Brand AI Gateway — Cloudflare Worker Proxy
 * Powers Contextual AI Mini across ALL *.brand.io.vn apps (mindset, anatomy, breathe, skyair, ...).
 *
 * Security invariants:
 * - API key is read ONLY from Worker Secrets (env.OPENCODE_API_KEY). Never hardcode keys.
 * - Only model "deepseek-v4.1-flash" is permitted; forbidden fast/pro models are rejected.
 * - Sends browser User-Agent (required by OpenCode Go / Cloudflare) and x-opencode-session.
 * - Reads ONLY choices[0].message.content and drops reasoning_content.
 * - Strict CORS allowlist: *.brand.io.vn, duongquochoang56789.github.io, localhost / 127.0.0.1.
 * - Lightweight per-IP rate limit (25 req / 60s) + optional PIN gate (env.GATEWAY_PIN / X-Gateway-Pin).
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

const RATE_LIMIT_MAX = 25;
const RATE_LIMIT_WINDOW_MS = 60_000;
const ipWindowMap = new Map();

function checkRateLimit(ip) {
  const key = ip || "unknown";
  const now = Date.now();
  const hits = (ipWindowMap.get(key) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (hits.length >= RATE_LIMIT_MAX) {
    ipWindowMap.set(key, hits);
    return false;
  }
  hits.push(now);
  ipWindowMap.set(key, hits);
  if (ipWindowMap.size > 5000) {
    for (const [k, arr] of ipWindowMap.entries()) {
      if (!arr.length || now - arr[arr.length - 1] > RATE_LIMIT_WINDOW_MS) {
        ipWindowMap.delete(k);
      }
    }
  }
  return true;
}

function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (/^https:\/\/([a-z0-9-]+\.)?brand\.io\.vn$/i.test(origin)) return true;
  if (origin === "https://duongquochoang56789.github.io") return true;
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
}

function corsHeaders(req) {
  const origin = req.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Gateway-Pin",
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
  text = text.split(/\s+/).join(" ").trim();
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

function asStr(val, fallback = "") {
  if (val === null || val === undefined) return fallback;
  return String(val).trim() || fallback;
}

function stripCodeFences(raw) {
  let text = String(raw || "").trim();
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  } else {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  }
  return text;
}

function extractJsonText(raw) {
  const cleaned = stripCodeFences(raw);
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1).trim();
  }
  return cleaned;
}

function repairTruncatedJson(raw) {
  let text = extractJsonText(raw);
  const firstBrace = text.indexOf("{");
  if (firstBrace < 0) return text;
  text = text.slice(firstBrace);

  let inString = false;
  let escaped = false;
  const stack = [];

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      stack.push("}");
    } else if (ch === "[") {
      stack.push("]");
    } else if (ch === "}" || ch === "]") {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  if (inString) {
    if (escaped) text = text.slice(0, -1);
    text += '"';
  }

  let changed = true;
  while (changed) {
    changed = false;
    text = text.replace(/[,\s]+$/, "");
    if (text.endsWith(":")) {
      text = text.replace(/(?:,\s*)?(?:"(?:\\.|[^"\\])*"|[A-Za-z0-9_$-]+)\s*:\s*$/, "");
      changed = true;
      continue;
    }
    const top = stack[stack.length - 1];
    if (top === "}") {
      const lastOpen = Math.max(text.lastIndexOf("{"), text.lastIndexOf(","));
      const tail = text.slice(lastOpen + 1).trim();
      if (tail && !tail.includes(":") && !tail.endsWith("}")) {
        text = text.slice(0, lastOpen).replace(/,\s*$/, "");
        changed = true;
      }
    }
  }

  while (stack.length > 0) {
    const closer = stack.pop();
    text = text.replace(/,\s*$/, "");
    text += closer;
  }

  return text;
}

function slugify(text) {
  const ascii = String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  return ascii.slice(0, 60).replace(/-+$/g, "") || `os-${Date.now()}`;
}

function normalizeBlueprintObject(obj, fallbackTopic = "") {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new Error("Dữ liệu không phải JSON object hợp lệ.");
  }

  const title = asStr(obj.title, asStr(fallbackTopic, "Mindset OS tùy chỉnh"));
  const identity = asStr(obj.identity);
  if (!identity) throw new Error("Thiếu trường 'identity' trong bộ Mindset OS.");
  if (!Array.isArray(obj.reframes) || obj.reframes.length === 0) {
    throw new Error("Thiếu mảng 'reframes' hợp lệ.");
  }
  if (!Array.isArray(obj.principles) || obj.principles.length === 0) {
    throw new Error("Thiếu mảng 'principles' hợp lệ.");
  }
  if (!Array.isArray(obj.stages) || obj.stages.length < 2) {
    throw new Error("Cần ít nhất 2 chặng trong mảng 'stages'.");
  }

  const reframes = obj.reframes
    .filter((r) => r && typeof r === "object" && asStr(r.defaultView) && asStr(r.masterView))
    .map((r) => {
      const item = {
        defaultView: asStr(r.defaultView),
        masterView: asStr(r.masterView)
      };
      const term = asStr(r.term);
      const termExplain = asStr(r.termExplain);
      if (term) item.term = term;
      if (termExplain) item.termExplain = termExplain;
      return item;
    });

  const principles = obj.principles
    .filter((p) => p && typeof p === "object" && asStr(p.title) && asStr(p.desc))
    .map((p) => ({
      title: asStr(p.title),
      desc: asStr(p.desc)
    }));

  const stages = obj.stages
    .filter((s) => s && typeof s === "object")
    .map((s, idx) => {
      const stage = {
        step: /^\d+$/.test(asStr(s.step)) ? String(s.step).padStart(2, "0") : String(idx + 1).padStart(2, "0"),
        time: asStr(s.time, `Chặng ${idx + 1}`),
        name: asStr(s.name, `Chặng ${idx + 1}`),
        summary: asStr(s.summary),
        monologue: asStr(s.monologue),
        trap: asStr(s.trap),
        mentalSwitch: asStr(s.mentalSwitch),
        envLever: asStr(s.envLever)
      };
      const trapTerm = asStr(s.trapTerm);
      const trapExplain = asStr(s.trapExplain);
      if (trapTerm) stage.trapTerm = trapTerm;
      if (trapExplain) stage.trapExplain = trapExplain;
      return stage;
    });

  if (reframes.length === 0 || principles.length === 0 || stages.length < 2) {
    throw new Error("Dữ liệu nội dung các lớp không đủ cấu trúc tối thiểu.");
  }

  const monologues = Array.isArray(obj.monologues)
    ? obj.monologues
        .filter((m) => m && typeof m === "object")
        .map((m) => ({
          trigger: asStr(m.trigger),
          fail: asStr(m.fail),
          master: asStr(m.master),
          action: asStr(m.action)
        }))
        .filter((m) => m.trigger || m.master)
    : [];

  const simulator = Array.isArray(obj.simulator)
    ? obj.simulator
        .filter((sim) => sim && typeof sim === "object" && Array.isArray(sim.options))
        .map((sim) => ({
          scenario: asStr(sim.scenario),
          options: sim.options
            .filter((opt) => opt && typeof opt === "object" && asStr(opt.text))
            .map((opt) => ({
              text: asStr(opt.text),
              isOptimal: Boolean(opt.isOptimal),
              explanation: asStr(opt.explanation)
            }))
        }))
        .filter((sim) => sim.scenario && sim.options.length >= 2)
    : [];

  const protocol = Array.isArray(obj.protocol)
    ? obj.protocol
        .filter((d) => d && typeof d === "object")
        .map((d, idx) => ({
          day: asStr(d.day, `Ngày ${idx + 1}`),
          title: asStr(d.title, `Bước ${idx + 1}`),
          task: asStr(d.task)
        }))
        .filter((d) => d.title || d.task)
    : [];

  const id = slugify(asStr(obj.id, title || fallbackTopic));

  return {
    id,
    title,
    badge: asStr(obj.badge, "Mindset OS tùy chỉnh"),
    identity,
    reframes,
    principles,
    stages,
    monologues,
    simulator,
    protocol
  };
}

function parseAndNormalizeBlueprint(rawText, fallbackTopic = "") {
  const extracted = extractJsonText(rawText);
  let parsed;
  try {
    parsed = JSON.parse(extracted);
  } catch {
    const repaired = repairTruncatedJson(extracted);
    parsed = JSON.parse(repaired);
  }
  return normalizeBlueprintObject(parsed, fallbackTopic);
}

function buildMindsetBlueprintMessages(topic, context = "") {
  const cleanTopic = asStr(topic);
  const cleanContext = asStr(context);
  const systemLines = [
    "Bạn là chuyên gia tâm lý hành vi. Hãy trả về DUY NHẤT 1 JSON object bằng tiếng Việt (không markdown, không lời dẫn ngoài, không suy luận dài dòng).",
    "Schema bắt buộc (đúng 5 lớp):",
    "{ id, title, badge, identity, reframes[4]{defaultView,masterView,term?,termExplain?}, principles[4]{title,desc}, stages[4]{step,time,name,summary,monologue,trap,trapTerm?,trapExplain?,mentalSwitch,envLever}, monologues[5]{trigger,fail,master,action}, simulator[4]{scenario,options[2-3]{text,isOptimal,explanation}}, protocol[7]{day,title,task} }",
    "Quy tắc: stages theo đúng thứ tự step '01'..'04' (01 Thiết lập từ trước, 02 Điểm bùng phát ma sát, 03 Tự điều hướng trong lúc làm, 04 Neo bản sắc sau hành động). Nội dung sắc bén, thực tế, không khẩu hiệu sáo rỗng."
  ];

  const userLines = [`Mục tiêu / hình mẫu cần bóc tách: "${cleanTopic}"`];
  if (cleanContext) {
    userLines.push(`Bối cảnh cá nhân cần cá nhân hóa: "${cleanContext}"`);
  }
  userLines.push("Xuất JSON Mindset OS ngay.");

  return [
    { role: "system", content: systemLines.join("\n") },
    { role: "user", content: userLines.join("\n") }
  ];
}

function buildWidgetScript() {
  const lines = [
    "(function(){",
    "  if (window.__BRAND_AI_MINI_LOADED__) return;",
    "  window.__BRAND_AI_MINI_LOADED__ = true;",
    "  var GATEWAY = 'https://brand-ai-gateway.brand-io-vn.workers.dev';",
    "  var PIN_KEY = 'brand_ai_gateway_pin';",
    "  var scriptEl = document.currentScript || document.querySelector('script[src*=\"ai-mini.js\"]');",
    "  var offsetBottom = parseInt((scriptEl && scriptEl.getAttribute('data-offset-bottom')) || '20', 10) || 20;",
    "  var host = (location.hostname || '').toLowerCase();",
    "  var appHint = ((scriptEl && scriptEl.getAttribute('data-app')) || '').toLowerCase();",
    "  function detectApp(){",
    "    if (appHint === 'mindset' || host.indexOf('mindset.') === 0) return { id: 'mindset', label: 'Mindset OS', chips: ['Tóm tắt ý chính trang này & 1 bước làm ngay', 'Phân tích bẫy tâm lý / điểm mù ở mục đang xem', 'Cho ví dụ thực chiến áp dụng hôm nay'] };",
    "    if (appHint === 'breathe' || host.indexOf('breathe.') === 0) return { id: 'breathe', label: 'Breathe Workspace', chips: ['Tóm tắt việc & mục tiêu đang hiển thị', 'Gợi ý thứ tự ưu tiên 3 việc quan trọng lúc này', 'Đề xuất 1 bước nhỏ tiếp theo để giữ nhịp tập trung'] };",
    "    if (appHint === 'skyair' || host.indexOf('skyair.') === 0) return { id: 'skyair', label: 'Vân Hoa Drone Studio', chips: ['Tóm tắt kịch bản & thông số drone đang mở', 'Gợi ý kiểm tra an toàn Skybrush cần lưu ý gì?', 'Điểm nào trên màn hình này nên tinh chỉnh tiếp?'] };",
    "    if (appHint === 'anatomy' || host.indexOf('anatomy.') === 0) return { id: 'anatomy', label: 'AnatomyPT 3D', chips: ['Tóm tắt nhóm cơ & bài tập đang xem', 'Cơ sinh học chính của động tác này là gì?', 'Lưu ý kỹ thuật cho PT khi hướng dẫn khách tập'] };",
    "    return { id: appHint || host || 'brand-app', label: host || 'Brand App', chips: ['Tóm tắt màn hình này & 1 việc làm ngay', 'Phân tích điểm chính giúp tôi', 'Gợi ý cải tiến thực chiến'] };",
    "  }",
    "  var APP = detectApp();",
    "  function getPin(){ try { return localStorage.getItem(PIN_KEY) || ''; } catch(e){ return ''; } }",
    "  function scrub(s){ return String(s || '').replace(/\\bBearer\\s+[A-Za-z0-9._~+/=-]{8,}/gi, '[REDACTED]').replace(/\\bsk-[A-Za-z0-9_-]{12,}/g, '[REDACTED]').replace(/\\bgh[po]_[A-Za-z0-9_]{12,}/g, '[REDACTED]'); }",
    "  function extractContext(){",
    "    var activeTab = document.querySelector('.tab-panel.active, [role=\"tabpanel\"]:not([hidden]), [data-pane]:not([hidden])');",
    "    var container = activeTab || document.querySelector('main, [role=\"main\"], article') || document.body;",
    "    var heading = document.querySelector('h1, h2');",
    "    var text = '';",
    "    try {",
    "      var clone = container.cloneNode(true);",
    "      var drop = clone.querySelectorAll('script, style, noscript, nav, footer, header, #ai-mini-root, [aria-hidden=\"true\"]');",
    "      for (var i = 0; i < drop.length; i++) drop[i].remove();",
    "      text = (clone.innerText || clone.textContent || '').replace(/\\s+/g, ' ').trim();",
    "    } catch(e) { text = ''; }",
    "    return {",
    "      title: document.title || APP.label,",
    "      pageType: APP.label,",
    "      activeSection: (heading && heading.textContent ? heading.textContent.trim().slice(0, 80) : '') || (location.pathname || '/'),",
    "      url: location.href,",
    "      text: scrub(text).slice(0, 4200)",
    "    };",
    "  }",
    "  function injectCSS(){",
    "    if (document.getElementById('brand-ai-mini-style')) return;",
    "    var css = [",
    "      '#ai-mini-root{--aim-bg:rgba(25,24,31,.93);--aim-surface:#1c1c22;--aim-subtle:rgba(255,255,255,.07);--aim-text:#f5f5f7;--aim-sec:#a6a6b4;--aim-border:rgba(255,255,255,.14);--aim-accent:#5b9aff;--aim-accent-soft:rgba(91,154,255,.20);--aim-green:#34d399;--aim-green-soft:rgba(52,211,153,.18);--aim-shadow:0 20px 56px rgba(0,0,0,.62);position:fixed;right:18px;bottom:' + offsetBottom + 'px;z-index:9999;font-family:-apple-system,BlinkMacSystemFont,\"SF Pro Text\",\"Inter\",\"Segoe UI\",Roboto,sans-serif;color:var(--aim-text);-webkit-font-smoothing:antialiased;}',",
    "      'html[data-theme=\"light\"] #ai-mini-root{--aim-bg:rgba(255,255,255,.90);--aim-surface:#fff;--aim-subtle:#f2f2f7;--aim-text:#1d1d1f;--aim-sec:#6e6e73;--aim-border:rgba(0,0,0,.09);--aim-accent:#2f6fed;--aim-accent-soft:rgba(47,111,237,.12);--aim-green:#1f8a3a;--aim-green-soft:rgba(52,199,89,.16);--aim-shadow:0 14px 40px rgba(0,0,0,.15),0 2px 8px rgba(0,0,0,.06);}',",
    "      '#ai-mini-root *{box-sizing:border-box;}',",
    "      '.aim-fab{display:inline-flex;align-items:center;gap:7px;padding:9px 13px;border-radius:999px;border:1px solid var(--aim-border);background:var(--aim-bg);color:var(--aim-text);backdrop-filter:saturate(180%) blur(20px);-webkit-backdrop-filter:saturate(180%) blur(20px);box-shadow:var(--aim-shadow);cursor:pointer;font-size:12.5px;font-weight:600;transition:transform .16s ease,border-color .16s ease;}',",
    "      '.aim-fab:hover{transform:translateY(-1px);border-color:var(--aim-accent);}',",
    "      '.aim-dot{width:8px;height:8px;border-radius:999px;background:var(--aim-green);box-shadow:0 0 0 3px var(--aim-green-soft);}',",
    "      '.aim-dot.warn{background:#ff9500;box-shadow:0 0 0 3px rgba(255,149,0,.22);}',",
    "      '.aim-panel{position:absolute;right:0;bottom:54px;width:min(400px,calc(100vw - 24px));height:min(540px,calc(100vh - 100px));display:flex;flex-direction:column;border-radius:22px;background:var(--aim-bg);border:1px solid var(--aim-border);backdrop-filter:saturate(180%) blur(24px);-webkit-backdrop-filter:saturate(180%) blur(24px);box-shadow:var(--aim-shadow);overflow:hidden;opacity:0;transform:translateY(10px) scale(.97);pointer-events:none;transition:opacity .18s ease,transform .18s ease;}',",
    "      '.aim-panel.open{opacity:1;transform:translateY(0) scale(1);pointer-events:auto;}',",
    "      '.aim-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 13px;border-bottom:1px solid var(--aim-border);background:var(--aim-surface);}',",
    "      '.aim-title{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:700;}',",
    "      '.aim-sub{font-size:10.5px;font-weight:500;color:var(--aim-sec);}',",
    "      '.aim-btn{width:26px;height:26px;border-radius:8px;border:none;background:transparent;color:var(--aim-sec);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:15px;line-height:1;}',",
    "      '.aim-btn:hover{background:var(--aim-subtle);color:var(--aim-text);}',",
    "      '.aim-settings{display:none;padding:9px 12px;border-bottom:1px solid var(--aim-border);background:var(--aim-subtle);font-size:11px;color:var(--aim-sec);}',",
    "      '.aim-settings.open{display:block;}',",
    "      '.aim-settings-row{display:flex;gap:6px;margin-top:5px;}',",
    "      '.aim-settings input{flex:1;min-width:0;padding:6px 8px;border-radius:8px;border:1px solid var(--aim-border);background:var(--aim-surface);color:var(--aim-text);font-size:11.5px;}',",
    "      '.aim-settings button{padding:6px 10px;border-radius:8px;border:1px solid var(--aim-border);background:var(--aim-surface);color:var(--aim-text);font-size:11px;font-weight:600;cursor:pointer;}',",
    "      '.aim-ctx{margin:8px 10px 0;padding:6px 10px;border-radius:10px;background:var(--aim-subtle);border:1px solid var(--aim-border);font-size:11px;color:var(--aim-sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',",
    "      '.aim-ctx strong{color:var(--aim-accent);font-weight:600;}',",
    "      '.aim-msgs{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px;}',",
    "      '.aim-msg{max-width:90%;padding:9px 11px;border-radius:15px;font-size:12.5px;line-height:1.48;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;}',",
    "      '.aim-msg.rich{white-space:normal;max-width:96%;width:fit-content;min-width:0;word-break:normal;}',",
    "      '.aim-msg.rich>*:first-child{margin-top:0;}.aim-msg.rich>*:last-child{margin-bottom:0;}',",
    "      '.aim-msg .aim-p{margin:0 0 7px;}',",
    "      '.aim-msg .aim-h{margin:9px 0 5px;font-weight:700;line-height:1.3;font-size:13.5px;}',",
    "      '.aim-msg .aim-list{display:block;margin:0 0 7px;padding-left:18px;list-style:disc outside;}',",
    "      '.aim-msg .aim-list li{display:list-item;margin:2px 0;list-style:inherit;}',",
    "      '.aim-msg .aim-list-ol{list-style:decimal outside;}',",
    "      '.aim-msg code{font-family:ui-monospace,monospace;font-size:11.5px;padding:1px 4px;border-radius:5px;background:var(--aim-subtle);}',",
    "      '.aim-msg .aim-table-wrap{margin:7px 0;width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--aim-border);border-radius:10px;background:var(--aim-surface);}',",
    "      '.aim-msg table.aim-table{display:table;width:100%;border-collapse:collapse;border-spacing:0;table-layout:auto;font-size:11.5px;line-height:1.4;white-space:normal;word-break:normal;overflow-wrap:break-word;margin:0;}',",
    "      '.aim-msg table.aim-table th{padding:6px 8px;font-weight:700;color:var(--aim-text);background:var(--aim-subtle);border-bottom:1px solid var(--aim-border);border-right:1px solid var(--aim-border);vertical-align:top;min-width:72px;}',",
    "      '.aim-msg table.aim-table td{padding:6px 8px;color:var(--aim-text);border-bottom:1px solid var(--aim-border);border-right:1px solid var(--aim-border);vertical-align:top;min-width:72px;max-width:210px;}',",
    "      '.aim-msg table.aim-table tbody tr:nth-child(even) td{background:var(--aim-subtle);}',",
    "      '.aim-msg table.aim-table th:last-child,.aim-msg table.aim-table td:last-child{border-right:none;}',",
    "      '.aim-msg table.aim-table tbody tr:last-child td{border-bottom:none;}',",
    "      '.aim-msg.user{align-self:flex-end;background:linear-gradient(135deg,#5b9aff 0%,#2f6fed 100%);color:#fff;border-bottom-right-radius:5px;}',",
    "      '.aim-msg.bot{align-self:flex-start;background:var(--aim-surface);color:var(--aim-text);border:1px solid var(--aim-border);border-bottom-left-radius:5px;}',",
    "      '.aim-meta{align-self:flex-start;padding:0 4px;font-size:10px;color:var(--aim-sec);font-family:ui-monospace,monospace;}',",
    "      '.aim-chips{display:flex;gap:6px;padding:0 10px 8px;overflow-x:auto;scrollbar-width:none;}',",
    "      '.aim-chips::-webkit-scrollbar{display:none;}',",
    "      '.aim-chip{flex-shrink:0;padding:5px 9px;border-radius:999px;border:1px solid var(--aim-border);background:var(--aim-surface);color:var(--aim-text);font-size:11px;font-weight:500;cursor:pointer;}',",
    "      '.aim-chip:hover{border-color:var(--aim-accent);background:var(--aim-accent-soft);color:var(--aim-accent);}',",
    "      '.aim-form{display:flex;gap:7px;padding:9px 10px;border-top:1px solid var(--aim-border);background:var(--aim-surface);}',",
    "      '.aim-in{flex:1;min-width:0;padding:8px 10px;border-radius:11px;border:1px solid var(--aim-border);background:var(--aim-subtle);color:var(--aim-text);font-size:12.5px;outline:none;}',",
    "      '.aim-in:focus{border-color:var(--aim-accent);background:var(--aim-surface);}',",
    "      '.aim-send{padding:8px 12px;border-radius:11px;border:none;background:linear-gradient(135deg,#5b9aff 0%,#2f6fed 100%);color:#fff;font-size:12px;font-weight:600;cursor:pointer;}',",
    "      '.aim-send:disabled{opacity:.55;cursor:not-allowed;}',",
    "      '@media (max-width:640px){#ai-mini-root{right:12px;}.aim-lbl{display:none;}.aim-fab{padding:9px;}}'",
    "    ].join('');",
    "    var st = document.createElement('style');",
    "    st.id = 'brand-ai-mini-style';",
    "    st.textContent = css;",
    "    document.head.appendChild(st);",
    "  }",
    "  function mount(){",
    "    injectCSS();",
    "    var root = document.createElement('div');",
    "    root.id = 'ai-mini-root';",
    "    root.innerHTML = '<div class=\"aim-panel\" id=\"aimPanel\" role=\"dialog\" aria-label=\"Trợ lý AI Mini\">' +",
    "      '<div class=\"aim-head\"><div class=\"aim-title\"><span>AI Mini</span><span class=\"aim-sub\" id=\"aimSub\">deepseek-v4.1-flash</span></div>' +",
    "      '<div><button class=\"aim-btn\" id=\"aimCfg\" title=\"Cài đặt PIN Gateway\">&#9881;</button><button class=\"aim-btn\" id=\"aimX\" title=\"Đóng\">&#10005;</button></div></div>' +",
    "      '<div class=\"aim-settings\" id=\"aimSet\"><div>Mã PIN Gateway (nếu Worker bật GATEWAY_PIN):</div><div class=\"aim-settings-row\"><input id=\"aimPin\" type=\"password\" placeholder=\"Để trống nếu không dùng PIN\" /><button id=\"aimPinSave\" type=\"button\">Lưu</button></div></div>' +",
    "      '<div class=\"aim-ctx\" id=\"aimCtx\">Ngữ cảnh: <strong>' + APP.label + '</strong></div>' +",
    "      '<div class=\"aim-msgs\" id=\"aimMsgs\"><div class=\"aim-msg bot\">Hỏi nhanh bất cứ điều gì về nội dung đang mở trên trang ' + APP.label + '. Trợ lý đọc đúng ngữ cảnh phần đang xem để trả lời ngắn gọn, thực chiến.</div></div>' +",
    "      '<div class=\"aim-chips\" id=\"aimChips\"></div>' +",
    "      '<form class=\"aim-form\" id=\"aimForm\"><input class=\"aim-in\" id=\"aimIn\" type=\"text\" autocomplete=\"off\" placeholder=\"Hỏi về nội dung đang xem...\" maxlength=\"1000\" /><button class=\"aim-send\" id=\"aimSend\" type=\"submit\">Gửi</button></form></div>' +",
    "      '<button class=\"aim-fab\" id=\"aimFab\" type=\"button\" aria-label=\"Mở Trợ lý AI Mini\"><span class=\"aim-dot\" id=\"aimDot\"></span><span class=\"aim-lbl\">AI Mini</span></button>';",
    "    document.body.appendChild(root);",
    "    var panel = root.querySelector('#aimPanel'), fab = root.querySelector('#aimFab'), xBtn = root.querySelector('#aimX'), cfgBtn = root.querySelector('#aimCfg'),",
    "        setBox = root.querySelector('#aimSet'), pinInput = root.querySelector('#aimPin'), pinSave = root.querySelector('#aimPinSave'),",
    "        ctxEl = root.querySelector('#aimCtx'), msgsEl = root.querySelector('#aimMsgs'), chipsEl = root.querySelector('#aimChips'),",
    "        form = root.querySelector('#aimForm'), inp = root.querySelector('#aimIn'), sendBtn = root.querySelector('#aimSend'),",
    "        subEl = root.querySelector('#aimSub'), dot = root.querySelector('#aimDot');",
    "    var history = [], busy = false;",
    "    function esc(s){ return String(s == null ? '' : s).replace(/[&<>\"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]; }); }",
    "    function inlineMd(raw){",
    "      var s = esc(raw).replace(/`([^`\\n]+)`/g, '<code>$1</code>');",
    "      s = s.replace(/\\[([^\\]]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)/g, '<a href=\"$2\" target=\"_blank\" rel=\"noopener noreferrer\">$1</a>');",
    "      s = s.replace(/\\*\\*\\*([^*\\n]+)\\*\\*\\*/g, '<strong><em>$1</em></strong>');",
    "      s = s.replace(/\\*\\*([^*\\n]+)\\*\\*/g, '<strong>$1</strong>');",
    "      s = s.replace(/(^|[\\s(])\\*([^*\\n]+)\\*(?=$|[\\s).,!?:;])/g, '$1<em>$2</em>');",
    "      return s;",
    "    }",
    "    function splitRow(line){",
    "      var t = String(line || '').trim();",
    "      if (t.charAt(0) === '|') t = t.slice(1);",
    "      if (t.charAt(t.length - 1) === '|') t = t.slice(0, -1);",
    "      t = t.replace(/\\\\\\|/g, '\\u0000PIPE\\u0000');",
    "      return t.split('|').map(function(c){ return c.replace(/\\u0000PIPE\\u0000/g, '|').trim(); });",
    "    }",
    "    function renderRich(box, text){",
    "      var src = String(text == null ? '' : text).replace(/\\r\\n?/g, '\\n');",
    "      if (!src.trim()) { box.textContent = ''; return; }",
    "      var lines = src.split('\\n'), out = [], i = 0;",
    "      while (i < lines.length) {",
    "        var tr = lines[i].trim();",
    "        if (!tr) { i++; continue; }",
    "        if (tr.indexOf('|') !== -1 && i + 1 < lines.length && /^[\\|\\s:\\-]+$/.test(lines[i + 1].trim()) && lines[i + 1].indexOf('-') !== -1) {",
    "          var hdr = splitRow(lines[i]), sep = splitRow(lines[i + 1]);",
    "          var cols = Math.max(hdr.length, sep.length);",
    "          while (hdr.length < cols) hdr.push('');",
    "          while (sep.length < cols) sep.push('');",
    "          i += 2; var rows = [];",
    "          while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') !== -1 && !/^#{1,6}\\s+/.test(lines[i].trim()) && !/^>\\s?/.test(lines[i].trim())) { rows.push(splitRow(lines[i])); i++; }",
    "          var th = '<thead><tr>'; for (var h = 0; h < cols; h++) th += '<th>' + inlineMd(hdr[h] || '') + '</th>'; th += '</tr></thead>';",
    "          var tb = '<tbody>'; for (var r = 0; r < rows.length; r++) { tb += '<tr>'; for (var c = 0; c < cols; c++) tb += '<td>' + inlineMd(rows[r][c] || '') + '</td>'; tb += '</tr>'; } tb += '</tbody>';",
    "          out.push('<div class=\"aim-table-wrap\" tabindex=\"0\"><table class=\"aim-table\">' + th + tb + '</table></div>');",
    "          continue;",
    "        }",
    "        var hm = tr.match(/^(#{1,6})\\s+(.+)$/);",
    "        if (hm) { out.push('<div class=\"aim-h\">' + inlineMd(hm[2]) + '</div>'); i++; continue; }",
    "        if (/^[-*+]\\s+/.test(tr)) { var ul = []; while (i < lines.length && /^[-*+]\\s+/.test(lines[i].trim())) { ul.push('<li>' + inlineMd(lines[i].trim().replace(/^[-*+]\\s+/, '')) + '</li>'); i++; } out.push('<ul class=\"aim-list\">' + ul.join('') + '</ul>'); continue; }",
    "        if (/^\\d+[.)]\\s+/.test(tr)) { var ol = []; while (i < lines.length && /^\\d+[.)]\\s+/.test(lines[i].trim())) { ol.push('<li>' + inlineMd(lines[i].trim().replace(/^\\d+[.)]\\s+/, '')) + '</li>'); i++; } out.push('<ol class=\"aim-list aim-list-ol\">' + ol.join('') + '</ol>'); continue; }",
    "        var para = [];",
    "        while (i < lines.length) { var pt = lines[i].trim(); if (!pt || /^#{1,6}\\s+/.test(pt) || /^[-*+]\\s+/.test(pt) || /^\\d+[.)]\\s+/.test(pt)) break; if (pt.indexOf('|') !== -1 && i + 1 < lines.length && /^[\\|\\s:\\-]+$/.test(lines[i + 1].trim()) && lines[i + 1].indexOf('-') !== -1) break; para.push(inlineMd(pt)); i++; }",
    "        out.push('<div class=\"aim-p\">' + para.join('<br/>') + '</div>');",
    "      }",
    "      if (out.length) { box.classList.add('rich'); box.innerHTML = out.join(''); } else { box.textContent = text; }",
    "    }",
    "    function refreshCtx(){ var c = extractContext(); ctxEl.innerHTML = 'Ngữ cảnh: <strong>' + esc(APP.label + ' · ' + (c.activeSection || APP.id)) + '</strong>'; }",
    "    function push(role, text){ var d = document.createElement('div'); d.className = 'aim-msg ' + role; if (role === 'bot') renderRich(d, text); else d.textContent = text; msgsEl.appendChild(d); msgsEl.scrollTop = msgsEl.scrollHeight; return d; }",
    "    function pushMeta(t){ var d = document.createElement('div'); d.className = 'aim-meta'; d.textContent = t; msgsEl.appendChild(d); msgsEl.scrollTop = msgsEl.scrollHeight; }",
    "    chipsEl.innerHTML = APP.chips.map(function(q){ return '<button type=\"button\" class=\"aim-chip\">' + esc(q) + '</button>'; }).join('');",
    "    var chipBtns = chipsEl.querySelectorAll('.aim-chip');",
    "    for (var i = 0; i < chipBtns.length; i++) {",
    "      chipBtns[i].addEventListener('click', function(){ inp.value = this.textContent; form.dispatchEvent(new Event('submit', { cancelable: true })); });",
    "    }",
    "    function checkHealth(){",
    "      fetch(GATEWAY + '/api/health', { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(j){",
    "        if (j && j.provider === 'cloudflare-worker' && j.hasApiKey === false) {",
    "          dot.className = 'aim-dot warn';",
    "          subEl.textContent = 'Worker đã bật · cần nạp OPENCODE_API_KEY';",
    "        } else if (j && j.ok) {",
    "          dot.className = 'aim-dot';",
    "          subEl.textContent = 'Cloudflare Worker · ' + (j.model || 'deepseek-v4.1-flash') + (j.pinRequired ? ' · PIN' : '');",
    "        }",
    "      }).catch(function(){ dot.className = 'aim-dot warn'; subEl.textContent = 'Mất kết nối Gateway'; });",
    "    }",
    "    function toggle(open){",
    "      var next = typeof open === 'boolean' ? open : !panel.classList.contains('open');",
    "      panel.classList.toggle('open', next);",
    "      if (next) { refreshCtx(); checkHealth(); setTimeout(function(){ inp.focus(); }, 80); }",
    "    }",
    "    fab.addEventListener('click', function(){ toggle(); });",
    "    xBtn.addEventListener('click', function(){ toggle(false); });",
    "    cfgBtn.addEventListener('click', function(){ setBox.classList.toggle('open'); pinInput.value = getPin(); });",
    "    pinSave.addEventListener('click', function(){ try { if (pinInput.value.trim()) localStorage.setItem(PIN_KEY, pinInput.value.trim()); else localStorage.removeItem(PIN_KEY); } catch(e){} setBox.classList.remove('open'); pushMeta('Đã cập nhật mã PIN Gateway.'); });",
    "    document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && panel.classList.contains('open')) toggle(false); });",
    "    form.addEventListener('submit', function(e){",
    "      e.preventDefault();",
    "      if (busy) return;",
    "      var q = inp.value.trim();",
    "      if (!q) return;",
    "      push('user', q); history.push({ role: 'user', content: q }); inp.value = ''; busy = true; sendBtn.disabled = true;",
    "      var waitEl = push('bot', 'Đang phân tích ngữ cảnh trang...');",
    "      var headers = { 'Content-Type': 'application/json' };",
    "      var pin = getPin(); if (pin) headers['X-Gateway-Pin'] = pin;",
    "      fetch(GATEWAY + '/api/ask', {",
    "        method: 'POST', headers: headers,",
    "        body: JSON.stringify({ appId: APP.id, question: q, pageContext: extractContext(), history: history.slice(-6) })",
    "      }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, data: d }; }); }).then(function(res){",
    "        if (!res.ok || !res.data || !res.data.ok) throw new Error((res.data && res.data.error) || 'HTTP error');",
    "        waitEl.classList.remove('rich'); renderRich(waitEl, res.data.answer);",
    "        history.push({ role: 'assistant', content: res.data.answer });",
    "        var m = res.data.meta || {};",
    "        pushMeta((m.provider || 'cloudflare-worker-opencode') + ' · ' + (m.model || 'deepseek-v4.1-flash'));",
    "      }).catch(function(err){",
    "        waitEl.textContent = 'Lỗi: ' + (err && err.message ? err.message : 'Không thể kết nối AI Mini');",
    "      }).finally(function(){ busy = false; sendBtn.disabled = false; msgsEl.scrollTop = msgsEl.scrollHeight; });",
    "    });",
    "    setInterval(function(){ if (panel.classList.contains('open')) refreshCtx(); }, 1800);",
    "    checkHealth();",
    "  }",
    "  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);",
    "  else mount();",
    "})();"
  ];
  return lines.join("\n");
}

const WIDGET_SCRIPT = buildWidgetScript();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (url.pathname === "/widget/ai-mini.js" && request.method === "GET") {
      return new Response(WIDGET_SCRIPT, {
        status: 200,
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "public, max-age=300",
          ...corsHeaders(request)
        }
      });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse(
        {
          ok: true,
          app: "brand-ai-gateway",
          provider: "cloudflare-worker",
          model: ALLOWED_MODEL,
          hasApiKey: Boolean(env.OPENCODE_API_KEY),
          pinRequired: Boolean(env.GATEWAY_PIN),
          capabilities: ["ask", "generate", "compose"]
        },
        200,
        request
      );
    }

    if (url.pathname === "/api/ask" && request.method === "POST") {
      if (origin && !isAllowedOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Origin không được phép." }, 403, request);
      }

      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!checkRateLimit(clientIp)) {
        return jsonResponse(
          { ok: false, error: "Quá nhiều yêu cầu (tối đa 25/phút). Vui lòng thử lại sau ít phút." },
          429,
          request
        );
      }

      if (env.GATEWAY_PIN) {
        const providedPin = request.headers.get("X-Gateway-Pin") || "";
        if (providedPin !== String(env.GATEWAY_PIN)) {
          return jsonResponse(
            { ok: false, error: "Cần mã PIN hợp lệ (mở cài đặt AI Mini để nhập X-Gateway-Pin)." },
            401,
            request
          );
        }
      }

      if (!env.OPENCODE_API_KEY) {
        return jsonResponse(
          { ok: false, error: "Worker chưa được nạp secret OPENCODE_API_KEY trong Cloudflare Dashboard." },
          503,
          request
        );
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
      const appId = sanitizeText(body?.appId || ctx.pageType || "Mindset OS", 60);
      const title = sanitizeText(ctx.title || "Mindset OS Suite", 200);
      const pageType = sanitizeText(ctx.pageType || "Mindset OS", 100);
      const activeSection = sanitizeText(ctx.activeSection || "", 200);
      const pageText = sanitizeText(ctx.text || "", 4500);

      const messages = [
        {
          role: "system",
          content:
            "Bạn là Trợ lý AI siêu mini chạy trên Brand AI Gateway (OpenCode Go · DeepSeek v4.1 Flash). Trả lời ngắn gọn, sắc bén, thực chiến bằng tiếng Việt, bám sát Ngữ cảnh trang hiện tại bên dưới. Không lan man, không lặp lại nguyên văn toàn bộ ngữ cảnh. Nếu câu hỏi yêu cầu so sánh dạng bảng, hãy dùng bảng Markdown chuẩn (tối đa 4 cột, ô ngắn gọn, không thừa ký tự)."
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
        `[ỨNG DỤNG: ${appId}]`,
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

    if (url.pathname === "/api/generate" && request.method === "POST") {
      if (origin && !isAllowedOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Origin không được phép." }, 403, request);
      }

      const generateIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!checkRateLimit(generateIp)) {
        return jsonResponse(
          { ok: false, error: "Quá nhiều yêu cầu (tối đa 25/phút). Vui lòng thử lại sau ít phút." },
          429,
          request
        );
      }

      if (env.GATEWAY_PIN) {
        const providedPin = request.headers.get("X-Gateway-Pin") || "";
        if (providedPin !== String(env.GATEWAY_PIN)) {
          return jsonResponse(
            { ok: false, error: "Cần mã PIN hợp lệ (mở cài đặt AI Mini để nhập X-Gateway-Pin)." },
            401,
            request
          );
        }
      }

      if (!env.OPENCODE_API_KEY) {
        return jsonResponse(
          { ok: false, error: "Worker chưa được nạp secret OPENCODE_API_KEY trong Cloudflare Dashboard." },
          503,
          request
        );
      }

      let genBody;
      try {
        genBody = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: "Body không phải JSON hợp lệ." }, 400, request);
      }

      const requestedModel = String(genBody?.model || ALLOWED_MODEL).trim().toLowerCase();
      if (BLOCKED_MODELS.has(requestedModel) || requestedModel !== ALLOWED_MODEL) {
        return jsonResponse({ ok: false, error: `Chỉ cho phép duy nhất model ${ALLOWED_MODEL}.` }, 400, request);
      }

      const topic = sanitizeText(genBody?.topic || "", 300);
      if (!topic) {
        return jsonResponse({ ok: false, error: "Mục tiêu (topic) phải từ 1 đến 300 ký tự." }, 400, request);
      }
      const context = sanitizeText(genBody?.context || "", 1000);

      const messages = buildMindsetBlueprintMessages(topic, context);
      const startTime = Date.now();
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
            max_tokens: 12000,
            temperature: 0.3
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
        const content = String(data?.choices?.[0]?.message?.content || "").trim();
        if (!content) {
          return jsonResponse({ ok: false, error: "Phản hồi AI rỗng từ OpenCode Go." }, 502, request);
        }

        let blueprint;
        try {
          blueprint = parseAndNormalizeBlueprint(content, topic);
        } catch (parseErr) {
          return jsonResponse(
            { ok: false, error: `Không phân tích được JSON Mindset OS: ${parseErr?.message || parseErr}` },
            502,
            request
          );
        }

        return jsonResponse(
          {
            ok: true,
            blueprint,
            meta: {
              provider: "cloudflare-worker-opencode",
              model: ALLOWED_MODEL,
              durationMs: Date.now() - startTime
            }
          },
          200,
          request
        );
      } catch (err) {
        return jsonResponse({ ok: false, error: String(err?.message || err) }, 502, request);
      }
    }

    if (url.pathname === "/api/compose" && request.method === "POST") {
      if (origin && !isAllowedOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Origin không được phép." }, 403, request);
      }

      const composeIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!checkRateLimit(composeIp)) {
        return jsonResponse(
          { ok: false, error: "Quá nhiều yêu cầu (tối đa 25/phút). Vui lòng thử lại sau ít phút." },
          429,
          request
        );
      }

      if (env.GATEWAY_PIN) {
        const providedPin = request.headers.get("X-Gateway-Pin") || "";
        if (providedPin !== String(env.GATEWAY_PIN)) {
          return jsonResponse(
            { ok: false, error: "Cần mã PIN hợp lệ (mở cài đặt AI Mini để nhập X-Gateway-Pin)." },
            401,
            request
          );
        }
      }

      if (!env.OPENCODE_API_KEY) {
        return jsonResponse(
          { ok: false, error: "Worker chưa được nạp secret OPENCODE_API_KEY trong Cloudflare Dashboard." },
          503,
          request
        );
      }

      let compBody;
      try {
        compBody = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: "Body không phải JSON hợp lệ." }, 400, request);
      }

      const requestedModel = String(compBody?.model || ALLOWED_MODEL).trim().toLowerCase();
      if (BLOCKED_MODELS.has(requestedModel) || requestedModel !== ALLOWED_MODEL) {
        return jsonResponse({ ok: false, error: `Chỉ cho phép duy nhất model ${ALLOWED_MODEL}.` }, 400, request);
      }

      const prompt = sanitizeText(compBody?.prompt || "", 4000);
      if (!prompt) {
        return jsonResponse({ ok: false, error: "Vui lòng nhập prompt yêu cầu nội dung (tối đa 4000 ký tự)." }, 400, request);
      }
      const target = sanitizeText(compBody?.target || "article", 60);
      const tone = sanitizeText(compBody?.tone || "thuc-chien-sac-ben", 60);
      const titleHint = sanitizeText(compBody?.topic || compBody?.title || "", 200);
      const context = sanitizeText(compBody?.context || "", 1200);

      const systemPrompt = [
        "Bạn là Kiến trúc sư Nội dung Mindset OS (Content Composer) chạy trên Brand AI Gateway (OpenCode Go · DeepSeek v4.1 Flash).",
        "Nhiệm vụ: Từ yêu cầu prompt của người dùng, tạo ra bộ nội dung hoàn chỉnh dùng ngay trong Mindset OS Suite.",
        "Chỉ trả về DUY NHẤT 1 JSON object hợp lệ bằng tiếng Việt (không bọc markdown ngoài, không lời dẫn ngoài).",
        "Giọng điệu:", tone === "thuc-chien-sac-ben" ? "Sắc bén, thực chiến, trực diện, không sáo rỗng khẩu hiệu." : (tone === "khoa-hoc-de-hieu" ? "Rõ ràng, dễ hiểu, kèm giải thích cơ chế tâm lý ngắn gọn." : "Cuốn hút, gãy gọn, có chiều sâu tâm lý hành vi."),
        "Cấu trúc JSON bắt buộc:",
        "{",
        '  "title": "Tiêu đề nội dung nổi bật (tối đa 110 ký tự)",',
        '  "subtitle": "Phụ đề 1 câu sắc gọn",',
        '  "badge": "Nhãn ngắn 2-4 từ",',
        '  "metaLine": "1 dòng tóm tắt giá trị dùng ngay được",',
        '  "markdown": "Nội dung đầy đủ định dạng Markdown (### tiêu đề mục, bảng so sánh Não mặc định vs Não làm chủ nếu phù hợp, ví dụ cụ thể, checklist/quote, 3-5 bước hành động ngay). Độ dài 350-800 từ tiếng Việt.",',
        '  "actionSteps": ["Bước hành động 1", "Bước 2", "Bước 3", "Bước 4"],',
        '  "tips": ["Lưu ý / điểm mù 1", "Lưu ý 2"],',
        '  "reframes": [{"axis":"Trục tư duy ngắn","defaultMind":"Phản ứng Não mặc định thường gặp","masterMind":"Góc nhìn Não làm chủ sắc bén","term":"Tên hiệu ứng tâm lý (nếu có)","explain":"Giải thích ngắn 1 câu"}],',
        '  "flashcards": [{"id":"gen-1","category":"growth","trigger":"Tình huống ma sát cụ thể","defaultBrain":"Độc thoại bỏ cuộc thường gặp","mentalSwitch":"Câu chuyển mạch sắc bén","microAction":"Hành động nhỏ 30 giây","identityLock":"Neo bản sắc 1 câu","psychTerm":"Tên hiệu ứng tâm lý ngắn","psychExplain":"Giải thích dễ hiểu 1-2 câu"}],',
        '  "blueprint" (CHỈ khi target === "mindset_os" hoặc người dùng yêu cầu rõ tạo Mindset OS): { id, title, badge, identity, reframes[4]{defaultView,masterView,term?,termExplain?}, principles[4]{title,desc}, stages[4]{step,time,name,summary,monologue,trap,trapTerm?,trapExplain?,mentalSwitch,envLever}, monologues[5]{trigger,fail,master,action}, simulator[4]{scenario,options[2-3]{text,isOptimal,explanation}}, protocol[7]{day,title,task} },',
        '  "seoTitle": "Tiêu đề SEO tối đa 65 ký tự",',
        '  "seoDescription": "Mô tả meta 140-160 ký tự",',
        '  "seoSlug": "slug-khong-dau",',
        '  "seoKeywords": ["từ khóa 1", "từ khóa 2", "từ khóa 3"]',
        "}",
        "Quy tắc:",
        "- Luôn điền đầy đủ title, subtitle, markdown, 3-4 actionSteps, 2 tips, 3 reframes (Não mặc định vs Não làm chủ), 2 flashcards (đúng category: gym|message|growth) để có thể chuyển ngay thành Thẻ Tư Duy 2 mặt + 4 bước hành động.",
        "- Nếu target === 'article': KHÔNG cần trường blueprint (đặt null hoặc bỏ).",
        "- Nếu target === 'mindset_os': BẮT BUỘC có trường blueprint đủ 5 lớp chuẩn schema trên.",
        "- markdown dùng bảng Markdown rõ ràng nếu so sánh, tối đa 4 cột; không dùng emoji rác; không tự bịa số liệu khảo sát giả."
      ].join("\n");

      const userPrompt = [
        `[LOẠI NỘI DUNG CẦN ĐẠO DIỄN]: ${target}`,
        titleHint ? `[CHỦ ĐỀ / TIÊU ĐỀ GỢI Ý]: ${titleHint}` : "",
        context ? `[BỐI CẢNH BỔ SUNG]: ${context}` : "",
        "[YÊU CẦU PROMPT CỦA NGƯỜI DÙNG]",
        prompt,
        "",
        "Xuất đúng JSON object theo schema trên ngay."
      ].filter(Boolean).join("\n");

      const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ];
      const startTime = Date.now();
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
            max_tokens: 8000,
            temperature: 0.45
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
        const rawText = String(data?.choices?.[0]?.message?.content || "").trim();
        if (!rawText) {
          return jsonResponse({ ok: false, error: "Phản hồi AI rỗng từ OpenCode Go." }, 502, request);
        }

        const extracted = extractJsonText(rawText);
        let parsed;
        try {
          parsed = JSON.parse(extracted);
        } catch {
          try {
            parsed = JSON.parse(repairTruncatedJson(extracted));
          } catch (repairErr) {
            return jsonResponse(
              { ok: true, rawMarkdown: stripCodeFences(rawText), meta: { provider: "cloudflare-worker-opencode", model: ALLOWED_MODEL, durationMs: Date.now() - startTime, fallbackMarkdown: true } },
              200,
              request
            );
          }
        }

        const result = {
          title: asStr(parsed.title, titleHint || "Nội dung Mindset OS"),
          subtitle: asStr(parsed.subtitle, ""),
          badge: asStr(parsed.badge, "AI COMPOSER"),
          metaLine: asStr(parsed.metaLine, ""),
          markdown: asStr(parsed.markdown, rawText),
          actionSteps: Array.isArray(parsed.actionSteps) ? parsed.actionSteps.map((s) => asStr(s)).filter(Boolean) : [],
          tips: Array.isArray(parsed.tips) ? parsed.tips.map((s) => asStr(s)).filter(Boolean) : [],
          reframes: Array.isArray(parsed.reframes) ? parsed.reframes.filter((r) => r && typeof r === "object").map((r) => ({
            axis: asStr(r.axis, ""),
            defaultView: asStr(r.defaultMind || r.defaultView, ""),
            masterView: asStr(r.masterMind || r.masterView, ""),
            term: asStr(r.term, ""),
            termExplain: asStr(r.explain || r.termExplain, "")
          })).filter((r) => r.defaultView || r.masterView) : [],
          flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.filter((c) => c && typeof c === "object").map((c, idx) => ({
            id: asStr(c.id, `gen-${Date.now()}-${idx + 1}`),
            category: ["gym", "message", "growth"].includes(asStr(c.category)) ? asStr(c.category) : "growth",
            trigger: asStr(c.trigger),
            defaultBrain: asStr(c.defaultBrain),
            mentalSwitch: asStr(c.mentalSwitch),
            microAction: asStr(c.microAction),
            identityLock: asStr(c.identityLock),
            psychTerm: asStr(c.psychTerm),
            psychExplain: asStr(c.psychExplain)
          })).filter((c) => c.trigger && c.mentalSwitch) : [],
          blueprint: parsed.blueprint && typeof parsed.blueprint === "object" ? parsed.blueprint : null,
          seoTitle: asStr(parsed.seoTitle, asStr(parsed.title)),
          seoDescription: asStr(parsed.seoDescription, asStr(parsed.subtitle)),
          seoSlug: asStr(parsed.seoSlug, slugify(asStr(parsed.title, titleHint || "mindset-os-content"))),
          seoKeywords: Array.isArray(parsed.seoKeywords) ? parsed.seoKeywords.map((k) => asStr(k)).filter(Boolean) : []
        };

        return jsonResponse(
          {
            ok: true,
            result,
            meta: {
              provider: "cloudflare-worker-opencode",
              model: ALLOWED_MODEL,
              durationMs: Date.now() - startTime
            }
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
