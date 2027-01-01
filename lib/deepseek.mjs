import { ALLOWED_MODEL, BLOCKED_MODELS, assertAllowedModel, isBlockedModel } from "./env.mjs";

export { ALLOWED_MODEL, BLOCKED_MODELS, isBlockedModel };

export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function buildMessages(topic, context = "") {
  const cleanTopic = String(topic || "").trim();
  const cleanContext = String(context || "").trim();

  const systemLines = [
    "Bạn là chuyên gia tâm lý hành vi. Hãy trả về DUY NHẤT 1 JSON object bằng tiếng Việt (không markdown, không lời dẫn ngoài, không suy luận dài dòng).",
    "Schema bắt buộc (đúng 5 lớp):",
    "{ id, title, badge, identity, reframes[4]{defaultView,masterView,term?,termExplain?}, principles[4]{title,desc}, stages[4]{step,time,name,summary,monologue,trap,trapTerm?,trapExplain?,mentalSwitch,envLever}, monologues[5]{trigger,fail,master,action}, simulator[4]{scenario,options[2-3]{text,isOptimal,explanation}}, protocol[7]{day,title,task} }",
    "Quy tắc: stages theo đúng thứ tự step '01'..'04' (01 Thiết lập từ trước, 02 Điểm bùng phát ma sát, 03 Tự điều hướng trong lúc làm, 04 Neo bản sắc sau hành động). Nội dung sắc bén, thực tế, không khẩu hiệu sáo rỗng."
  ];

  const userLines = [
    `Mục tiêu / hình mẫu cần bóc tách: "${cleanTopic}"`
  ];
  if (cleanContext) {
    userLines.push(`Bối cảnh cá nhân cần cá nhân hóa: "${cleanContext}"`);
  }
  userLines.push("Xuất JSON Mindset OS ngay.");

  return [
    { role: "system", content: systemLines.join("\n") },
    { role: "user", content: userLines.join("\n") }
  ];
}

export function stripCodeFences(raw) {
  let text = String(raw || "").trim();
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  } else {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  }
  return text;
}

export function extractJsonText(raw) {
  const cleaned = stripCodeFences(raw);
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1).trim();
  }
  return cleaned;
}

export function repairTruncatedJson(raw) {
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

  // Clean dangling punctuation & incomplete object keys iteratively
  let changed = true;
  while (changed) {
    changed = false;
    text = text.replace(/[,\s]+$/, "");
    if (text.endsWith(":")) {
      // Strip dangling `"key":` or `key:` before closing brace
      text = text.replace(/(?:,\s*)?(?:"(?:\\.|[^"\\])*"|[A-Za-z0-9_$-]+)\s*:\s*$/, "");
      changed = true;
      continue;
    }

    const top = stack[stack.length - 1];
    if (top === "}") {
      // If trailing fragment inside object has no colon (incomplete key), remove it
      const lastOpen = Math.max(text.lastIndexOf("{"), text.lastIndexOf(","));
      const tail = text.slice(lastOpen + 1).trim();
      if (tail && !tail.includes(":") && !tail.endsWith("}")) {
        text = text.slice(0, lastOpen).replace(/,\s*$/, "");
        changed = true;
      }
    }
  }

  // Close all remaining unclosed brackets/braces
  while (stack.length > 0) {
    const closer = stack.pop();
    text = text.replace(/,\s*$/, "");
    text += closer;
  }

  return text;
}

export function slugify(text) {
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

function asString(val, fallback = "") {
  if (val === null || val === undefined) return fallback;
  return String(val).trim() || fallback;
}

export function normalizeBlueprintObject(obj, fallbackTopic = "") {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new Error("Dữ liệu không phải JSON object hợp lệ.");
  }

  const title = asString(obj.title, asString(fallbackTopic, "Mindset OS tùy chỉnh"));
  const identity = asString(obj.identity);
  if (!identity) {
    throw new Error("Thiếu trường 'identity' trong bộ Mindset OS.");
  }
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
    .filter((r) => r && typeof r === "object" && asString(r.defaultView) && asString(r.masterView))
    .map((r) => {
      const item = {
        defaultView: asString(r.defaultView),
        masterView: asString(r.masterView)
      };
      const term = asString(r.term);
      const termExplain = asString(r.termExplain);
      if (term) item.term = term;
      if (termExplain) item.termExplain = termExplain;
      return item;
    });

  const principles = obj.principles
    .filter((p) => p && typeof p === "object" && asString(p.title) && asString(p.desc))
    .map((p) => ({
      title: asString(p.title),
      desc: asString(p.desc)
    }));

  const stages = obj.stages
    .filter((s) => s && typeof s === "object")
    .map((s, idx) => {
      const stage = {
        step: /^\d+$/.test(asString(s.step)) ? String(s.step).padStart(2, "0") : String(idx + 1).padStart(2, "0"),
        time: asString(s.time, `Chặng ${idx + 1}`),
        name: asString(s.name, `Chặng ${idx + 1}`),
        summary: asString(s.summary),
        monologue: asString(s.monologue),
        trap: asString(s.trap),
        mentalSwitch: asString(s.mentalSwitch),
        envLever: asString(s.envLever)
      };
      const trapTerm = asString(s.trapTerm);
      const trapExplain = asString(s.trapExplain);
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
          trigger: asString(m.trigger),
          fail: asString(m.fail),
          master: asString(m.master),
          action: asString(m.action)
        }))
        .filter((m) => m.trigger || m.master)
    : [];

  const simulator = Array.isArray(obj.simulator)
    ? obj.simulator
        .filter((sim) => sim && typeof sim === "object" && Array.isArray(sim.options))
        .map((sim) => ({
          scenario: asString(sim.scenario),
          options: sim.options
            .filter((opt) => opt && typeof opt === "object" && asString(opt.text))
            .map((opt) => ({
              text: asString(opt.text),
              isOptimal: Boolean(opt.isOptimal),
              explanation: asString(opt.explanation)
            }))
        }))
        .filter((sim) => sim.scenario && sim.options.length >= 2)
    : [];

  const protocol = Array.isArray(obj.protocol)
    ? obj.protocol
        .filter((d) => d && typeof d === "object")
        .map((d, idx) => ({
          day: asString(d.day, `Ngày ${idx + 1}`),
          title: asString(d.title, `Bước ${idx + 1}`),
          task: asString(d.task)
        }))
        .filter((d) => d.title || d.task)
    : [];

  const id = slugify(asString(obj.id, title || fallbackTopic));

  return {
    id,
    title,
    badge: asString(obj.badge, "Mindset OS tùy chỉnh"),
    identity,
    reframes,
    principles,
    stages,
    monologues,
    simulator,
    protocol
  };
}

export function parseAndNormalizeBlueprint(rawText, fallbackTopic = "") {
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

/**
 * Always reads ONLY choices[0].message.content and discards reasoning_content.
 */
export function extractOpenAIChoiceContent(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

/**
 * Extracts text from agy-byom Gemini dialect response, filtering out thought parts.
 */
export function extractGeminiByomText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((part) => part && part.thought !== true && typeof part.text === "string")
    .map((part) => part.text)
    .join("");
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs = 120000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function generateMindsetBlueprint({
  topic,
  context = "",
  config,
  fetchImpl = globalThis.fetch
}) {
  const cleanTopic = asString(topic);
  if (!cleanTopic) {
    throw new Error("Vui lòng nhập mục tiêu hoặc hình mẫu cần bóc tách.");
  }

  if (!config || typeof config !== "object") {
    throw new Error("Thiếu cấu hình kết nối AI.");
  }

  assertAllowedModel(config.model || ALLOWED_MODEL);
  if (config.model && config.model.includes("/") && config.model !== ALLOWED_MODEL) {
    assertAllowedModel(config.model);
  }

  const messages = buildMessages(cleanTopic, context);
  const startTime = Date.now();
  let primaryError = null;

  if (config.apiKey) {
    try {
      const url = `${String(config.apiBase || "https://opencode.ai/inference/go/openai/v1").replace(/\/$/, "")}/chat/completions`;
      const res = await fetchWithTimeout(fetchImpl, url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
          "x-opencode-session": config.session || "ses_antigravity_byom_01",
          "User-Agent": BROWSER_USER_AGENT
        },
        body: JSON.stringify({
          model: ALLOWED_MODEL,
          messages,
          max_tokens: 12000,
          temperature: 0.3
        })
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`OpenCode Go HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }

      const data = await res.json();
      const finishReason = data?.choices?.[0]?.finish_reason;
      const content = extractOpenAIChoiceContent(data);
      if (!content) {
        throw new Error(
          `Phản hồi OpenCode Go rỗng ở choices[0].message.content (finish_reason=${finishReason || "unknown"}).`
        );
      }

      const blueprint = parseAndNormalizeBlueprint(content, cleanTopic);
      return {
        blueprint,
        meta: {
          provider: "opencode-go",
          model: ALLOWED_MODEL,
          durationMs: Date.now() - startTime
        }
      };
    } catch (err) {
      primaryError = err;
    }
  }

  // Fallback to local agy-byom gateway
  try {
    const byomBase = String(config.byomUrl || "http://127.0.0.1:24180").replace(/\/$/, "");
    const url = `${byomBase}/models/${ALLOWED_MODEL}:generateContent`;
    const combinedPrompt = messages
      .map((m) => `[${m.role.toUpperCase()}]\n${m.content}`)
      .join("\n\n");

    const res = await fetchWithTimeout(fetchImpl, url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": BROWSER_USER_AGENT
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: combinedPrompt }]
          }
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 12000
        }
      })
    });

    if (!res.ok) {
      throw new Error(`agy-byom fallback HTTP ${res.status}`);
    }

    const data = await res.json();
    const text = extractGeminiByomText(data);
    if (!text) {
      throw new Error("Phản hồi agy-byom rỗng hoặc chỉ chứa thought parts.");
    }

    const blueprint = parseAndNormalizeBlueprint(text, cleanTopic);
    return {
      blueprint,
      meta: {
        provider: "agy-byom-fallback",
        model: ALLOWED_MODEL,
        durationMs: Date.now() - startTime
      }
    };
  } catch (fallbackErr) {
    const primaryMsg = primaryError ? `OpenCode Go: ${primaryError.message}. ` : "";
    throw new Error(`${primaryMsg}Fallback agy-byom: ${fallbackErr.message}`);
  }
}

export function sanitizeContextText(raw, maxLen = 4500) {
  let text = String(raw || "");
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "[REDACTED_TOKEN]");
  text = text.replace(/\bsk-[A-Za-z0-9_-]{12,}/g, "[REDACTED_KEY]");
  text = text.replace(/\bgh[po]_[A-Za-z0-9_]{12,}/g, "[REDACTED_TOKEN]");
  text = text.replace(/\s+/g, " ").trim();
  if (text.length > maxLen) {
    text = text.slice(0, maxLen).trim();
  }
  return text;
}

export function buildAssistantMessages(question, pageContext = {}, history = []) {
  const cleanQuestion = asString(question);
  const ctxObj = pageContext && typeof pageContext === "object" ? pageContext : {};
  const title = sanitizeContextText(ctxObj.title || "Không rõ tiêu đề", 200);
  const pageType = sanitizeContextText(ctxObj.pageType || "Mindset OS", 100);
  const activeSection = sanitizeContextText(ctxObj.activeSection || "", 200);
  const url = sanitizeContextText(ctxObj.url || "", 300);
  const bodyText = sanitizeContextText(ctxObj.text || "", 4500);

  const systemLines = [
    "Bạn là Trợ lý AI siêu mini (Mindset OS Assistant), chạy trên nền OpenCode Go · DeepSeek v4.1 Flash.",
    "Hãy trả lời NGẮN GỌN, sắc bén, thực chiến bằng tiếng Việt dựa TRỰC TIẾP trên Ngữ cảnh trang hiện tại bên dưới.",
    "Quy tắc: Không lan man, không lặp lại nguyên văn toàn bộ ngữ cảnh, không bịa thông tin ngoài ngữ cảnh nếu không chắc chắn. Ưu tiên 2-4 gạch đầu dòng hoặc 1 bước hành động cụ thể. Nếu câu hỏi yêu cầu so sánh dạng bảng, hãy trình bày bảng Markdown chuẩn (tối đa 4 cột, nội dung ngắn gọn)."
  ];

  const messages = [{ role: "system", content: systemLines.join("\n") }];

  if (Array.isArray(history)) {
    const recent = history
      .filter((item) => item && (item.role === "user" || item.role === "assistant") && asString(item.content))
      .slice(-6);
    for (const item of recent) {
      messages.push({
        role: item.role,
        content: sanitizeContextText(item.content, 800)
      });
    }
  }

  const contextLines = [
    `[NGỮ CẢNH TRANG HIỆN TẠI]`,
    `Tiêu đề trang: ${title}`,
    `Loại trang: ${pageType}`
  ];
  if (activeSection) contextLines.push(`Khu vực đang xem: ${activeSection}`);
  if (url) contextLines.push(`URL: ${url}`);
  if (bodyText) contextLines.push(`Nội dung ngữ cảnh:\n${bodyText}`);
  contextLines.push("", `[CÂU HỎI NGƯỜI DÙNG]`, cleanQuestion);

  messages.push({ role: "user", content: contextLines.join("\n") });
  return messages;
}

export async function askPageAssistant({
  question,
  pageContext = {},
  history = [],
  config,
  fetchImpl = globalThis.fetch
}) {
  const cleanQuestion = asString(question);
  if (!cleanQuestion) {
    throw new Error("Vui lòng nhập câu hỏi.");
  }
  if (cleanQuestion.length > 1500) {
    throw new Error("Câu hỏi quá dài (tối đa 1500 ký tự).");
  }
  if (!config || typeof config !== "object") {
    throw new Error("Thiếu cấu hình kết nối AI.");
  }
  assertAllowedModel(config.model || ALLOWED_MODEL);

  const messages = buildAssistantMessages(cleanQuestion, pageContext, history);
  const startTime = Date.now();
  let primaryError = null;

  if (config.apiKey) {
    try {
      const url = `${String(config.apiBase || "https://opencode.ai/inference/go/openai/v1").replace(/\/$/, "")}/chat/completions`;
      const res = await fetchWithTimeout(fetchImpl, url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
          "x-opencode-session": config.session || "ses_antigravity_byom_01",
          "User-Agent": BROWSER_USER_AGENT
        },
        body: JSON.stringify({
          model: ALLOWED_MODEL,
          messages,
          max_tokens: 2400,
          temperature: 0.4
        })
      }, 90000);

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`OpenCode Go HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }

      const data = await res.json();
      const answer = extractOpenAIChoiceContent(data).trim();
      if (!answer) {
        throw new Error("Phản hồi OpenCode Go rỗng ở choices[0].message.content.");
      }

      return {
        answer,
        meta: {
          provider: "opencode-go",
          model: ALLOWED_MODEL,
          durationMs: Date.now() - startTime
        }
      };
    } catch (err) {
      primaryError = err;
    }
  }

  // Fallback to local agy-byom gateway
  try {
    const byomBase = String(config.byomUrl || "http://127.0.0.1:24180").replace(/\/$/, "");
    const url = `${byomBase}/models/${ALLOWED_MODEL}:generateContent`;
    const combinedPrompt = messages
      .map((m) => `[${m.role.toUpperCase()}]\n${m.content}`)
      .join("\n\n");

    const res = await fetchWithTimeout(fetchImpl, url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": BROWSER_USER_AGENT
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: combinedPrompt }]
          }
        ],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 2400
        }
      })
    }, 90000);

    if (!res.ok) {
      throw new Error(`agy-byom fallback HTTP ${res.status}`);
    }

    const data = await res.json();
    const answer = extractGeminiByomText(data).trim();
    if (!answer) {
      throw new Error("Phản hồi agy-byom rỗng hoặc chỉ chứa thought parts.");
    }

    return {
      answer,
      meta: {
        provider: "agy-byom-fallback",
        model: ALLOWED_MODEL,
        durationMs: Date.now() - startTime
      }
    };
  } catch (fallbackErr) {
    const primaryMsg = primaryError ? `OpenCode Go: ${primaryError.message}. ` : "";
    throw new Error(`${primaryMsg}Fallback agy-byom: ${fallbackErr.message}`);
  }
}
