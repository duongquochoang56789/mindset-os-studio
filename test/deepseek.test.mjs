import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { parseEnvText, loadConfig, isBlockedModel, ALLOWED_MODEL } from "../lib/env.mjs";
import {
  BROWSER_USER_AGENT,
  extractOpenAIChoiceContent,
  extractGeminiByomText,
  stripCodeFences,
  repairTruncatedJson,
  parseAndNormalizeBlueprint,
  generateMindsetBlueprint,
  askPageAssistant,
  sanitizeContextText
} from "../lib/deepseek.mjs";
import { createServer } from "../server.mjs";

const SAMPLE_BLUEPRINT = {
  id: "nguoi-doc-sach-30-phut",
  title: "Người đọc sách 30 phút mỗi ngày",
  badge: "Học tập bền vững",
  identity: "Tôi không đọc để khoe số trang — tôi đọc để định hình lại tư duy mỗi ngày.",
  reframes: [
    {
      defaultView: "Phải có tâm trạng thư thái mới mở sách được.",
      masterView: "Mở sách 5 phút trước khi não kịp đàm phán.",
      term: "Habit Cue",
      termExplain: "Tín hiệu môi trường kích hoạt hành động tự động."
    },
    {
      defaultView: "Không đọc hết một chương là thất bại.",
      masterView: "Đọc được 1 đoạn hay và áp dụng ngay là thắng."
    },
    {
      defaultView: "Điện thoại cạnh bàn là chuyện nhỏ.",
      masterView: "Đặt điện thoại ngoài phòng mới giữ được sự tập trung sâu."
    },
    {
      defaultView: "Sách khó thì bỏ qua.",
      masterView: "Sách khó là bài tập nâng độ sâu tư duy."
    }
  ],
  principles: [
    { title: "Thời gian cố định", desc: "Đọc cùng một khung giờ mỗi ngày." },
    { title: "Sách luôn mở", desc: "Để sách mở sẵn ở trang đang đọc." },
    { title: "Không màn hình trước", desc: "Không lướt điện thoại trước khi đọc." },
    { title: "Ghi 1 câu", desc: "Chốt lại 1 ý đắt giá sau khi đọc." }
  ],
  stages: [
    {
      step: "01",
      time: "21:30 Tối hôm trước",
      name: "Thiết lập từ trước",
      summary: "Mở sẵn sách và tắt thông báo.",
      monologue: "Cuốn sách đang mở ở bàn đang đợi mình.",
      trap: "Lướt điện thoại trước khi ngủ",
      mentalSwitch: "Đặt điện thoại xa bàn đọc.",
      envLever: "Sách mở sẵn, đèn vàng ấm."
    },
    {
      step: "02",
      time: "22:00 — 5 giây quyết định",
      name: "Điểm bùng phát ma sát",
      summary: "Muốn mở mạng xã hội thay vì đọc.",
      monologue: "Chỉ cần đọc 2 trang, không cần hoàn hảo.",
      trap: "Bẫy dopamine ngắn hạn",
      mentalSwitch: "Đọc 2 trang trước, nghĩ sau.",
      envLever: "Chế độ Không làm phiền tự động."
    },
    {
      step: "03",
      time: "Phút 05 – 25",
      name: "Tự điều hướng trong lúc làm",
      summary: "Giữ nhịp đọc chậm và ghi chú ngắn.",
      monologue: "Đọc chậm mà thấm còn hơn đọc nhanh mà quên.",
      trap: "Đọc vội cho xong số trang",
      mentalSwitch: "Gạch chân 1 câu tâm đắc.",
      envLever: "Bút dạ quang ngay cạnh sách."
    },
    {
      step: "04",
      time: "Sau khi gấp sách",
      name: "Neo bản sắc sau hành động",
      summary: "Ghi 1 dòng tóm tắt để chốt vòng lặp.",
      monologue: "Hôm nay mình vẫn giữ lời hứa với chính mình.",
      trap: "Không ghi nhận tiến bộ",
      mentalSwitch: "Viết 1 dòng cảm nhận và tick ngày.",
      envLever: "Sổ ghi chú đặt sẵn trên bàn."
    }
  ],
  monologues: [
    { trigger: "Mệt sau giờ làm", fail: "Nghỉ tối nay thôi.", master: "Đọc 1 trang để giữ mạch.", action: "Mở sách đọc 1 đoạn." }
  ],
  simulator: [
    {
      scenario: "Bạn mở điện thoại để xem giờ và bị hút vào tin nhắn 10 phút. Bạn xử lý sao?",
      options: [
        { text: "Để điện thoại xuống và mở sách ngay.", isOptimal: true, explanation: "Cắt đứt đà kích thích ngắn hạn." },
        { text: "Lướt tiếp 15 phút nữa.", isOptimal: false, explanation: "Làm tăng ma sát khởi động." }
      ]
    }
  ],
  protocol: [
    { day: "Ngày 1", title: "Đặt sách mở sẵn", task: "Đặt sách ở vị trí dễ thấy nhất." },
    { day: "Ngày 2", title: "Đọc 10 phút", task: "Đọc 10 phút cố định không điện thoại." },
    { day: "Ngày 3", title: "Đọc 15 phút", task: "Thêm 1 dòng ghi chú." },
    { day: "Ngày 4", title: "Đọc 20 phút", task: "Giữ khung giờ đều đặn." },
    { day: "Ngày 5", title: "Đọc 25 phút", task: "Tóm tắt lại 1 ý chính." },
    { day: "Ngày 6", title: "Đọc 30 phút", task: "Chia sẻ 1 câu hay." },
    { day: "Ngày 7", title: "Tổng kết & neo bản sắc", task: "Chọn cuốn tiếp theo." }
  ]
};

test("parseEnvText parses export, quotes, and comments", () => {
  const env = parseEnvText([
    "# comment",
    'export OPENCODE_API_KEY="abc-123"',
    "OPENCODE_MODEL='deepseek-v4.1-flash'",
    "OPENCODE_SESSION=ses_test_01 # inline comment"
  ].join("\n"));

  assert.equal(env.OPENCODE_API_KEY, "abc-123");
  assert.equal(env.OPENCODE_MODEL, "deepseek-v4.1-flash");
  assert.equal(env.OPENCODE_SESSION, "ses_test_01");
});

test("loadConfig precedence and blocked model rejection", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "mos-cfg-"));
  const fakeHome = path.join(tmp, "home");
  await fs.mkdir(path.join(fakeHome, ".config"), { recursive: true });
  await fs.writeFile(
    path.join(fakeHome, ".config", "opencode-deepseek.env"),
    "OPENCODE_API_KEY=global_key\nOPENCODE_MODEL=deepseek-v4.1-flash\nOPENCODE_SESSION=ses_global\n",
    "utf8"
  );
  await fs.writeFile(
    path.join(tmp, ".env"),
    "OPENCODE_API_KEY=local_key\nOPENCODE_SESSION=ses_local\n",
    "utf8"
  );

  const cfg = loadConfig({}, { projectRoot: tmp, env: {}, homeDir: fakeHome });
  assert.equal(cfg.apiKey, "local_key");
  assert.equal(cfg.session, "ses_local");
  assert.equal(cfg.configSource, ".env");

  assert.equal(isBlockedModel("deepseek-v4.1-flash-fast"), true);
  assert.equal(isBlockedModel("opencode-go/deepseek-v4.1-flash-fast"), true);
  assert.equal(isBlockedModel("deepseek-v4-pro"), true);
  assert.equal(isBlockedModel("opencode-go/deepseek-v4-pro"), true);
  assert.equal(isBlockedModel(ALLOWED_MODEL), false);

  assert.throws(
    () =>
      loadConfig(
        { apiKey: "x", model: "deepseek-v4.1-flash-fast" },
        { projectRoot: tmp, env: {}, homeDir: fakeHome }
      ),
    /bị cấm sử dụng/
  );
});

test("extractOpenAIChoiceContent ignores reasoning_content", () => {
  const payload = {
    choices: [
      {
        message: {
          reasoning_content: "Let me think in English about the JSON structure...",
          content: '{"ok": true}'
        }
      }
    ]
  };
  assert.equal(extractOpenAIChoiceContent(payload), '{"ok": true}');
});

test("extractGeminiByomText filters thought parts", () => {
  const payload = {
    candidates: [
      {
        content: {
          parts: [
            { thought: true, text: "Internal English chain of thought" },
            { text: '{"title":' },
            { text: '"Tiếng Việt"}' }
          ]
        }
      }
    ]
  };
  assert.equal(extractGeminiByomText(payload), '{"title":"Tiếng Việt"}');
});

test("stripCodeFences, repairTruncatedJson, and parseAndNormalizeBlueprint", () => {
  const fenced = '```json\n{"title": "Test", "ok": true}\n```';
  assert.equal(stripCodeFences(fenced), '{"title": "Test", "ok": true}');

  const truncated =
    '```json\n{"title":"Người đọc sách","identity":"Tôi đọc mỗi ngày","reframes":[{"defaultView":"A","masterView":"B"}],"principles":[{"title":"P1","desc":"D1"}],"stages":[{"step":"1","time":"T1","name":"N1"},{"step":"2","time":"T2","name":"N2"}],"monologues":[{"trigger":"Chưa đóng';
  const repaired = repairTruncatedJson(truncated);
  const parsed = JSON.parse(repaired);
  assert.equal(parsed.title, "Người đọc sách");
  assert.equal(parsed.stages[0].step, "1");

  const normalized = parseAndNormalizeBlueprint(truncated, "Người đọc sách");
  assert.equal(normalized.id, "nguoi-doc-sach");
  assert.equal(normalized.title, "Người đọc sách");
  assert.equal(normalized.stages.length, 2);
  assert.equal(normalized.stages[0].step, "01");
});

test("generateMindsetBlueprint sends required headers and falls back to agy-byom on HTTP 500", async () => {
  const calls = [];
  const fetchMock = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("/chat/completions")) {
      return { ok: false, status: 500, text: async () => "upstream error" };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { thought: true, text: "secret english reasoning" },
                { text: JSON.stringify(SAMPLE_BLUEPRINT) }
              ]
            }
          }
        ]
      })
    };
  };

  const result = await generateMindsetBlueprint({
    topic: "Người đọc sách 30 phút mỗi ngày",
    config: {
      apiKey: "test_key_not_real",
      apiBase: "https://opencode.example/v1",
      model: ALLOWED_MODEL,
      session: "ses_test_99",
      byomUrl: "http://127.0.0.1:24180"
    },
    fetchImpl: fetchMock
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://opencode.example/v1/chat/completions");
  assert.equal(calls[0].options.headers["User-Agent"], BROWSER_USER_AGENT);
  assert.equal(calls[0].options.headers["x-opencode-session"], "ses_test_99");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test_key_not_real");
  const primaryBody = JSON.parse(calls[0].options.body);
  assert.equal(primaryBody.model, ALLOWED_MODEL);
  assert.ok(primaryBody.max_tokens >= 2400);

  assert.equal(calls[1].url, `http://127.0.0.1:24180/models/${ALLOWED_MODEL}:generateContent`);
  assert.equal(result.meta.provider, "agy-byom-fallback");
  assert.equal(result.meta.model, ALLOWED_MODEL);
  assert.equal(result.blueprint.title, SAMPLE_BLUEPRINT.title);
});

test("HTTP server serves static UI, enforces traversal block, and handles blueprint CRUD + generate", async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "mos-srv-"));
  await fs.mkdir(path.join(tmpRoot, "public"), { recursive: true });
  await fs.writeFile(path.join(tmpRoot, "public", "index.html"), "<h1>Mindset OS Studio</h1>", "utf8");
  await fs.mkdir(path.join(tmpRoot, "data", "blueprints"), { recursive: true });

  const mockFetch = async (url) => {
    assert.ok(String(url).includes("/chat/completions"));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              reasoning_content: "English reasoning to drop",
              content: JSON.stringify({
                ...SAMPLE_BLUEPRINT,
                id: "mock-generated-os",
                title: "Mục tiêu sinh thử"
              })
            }
          }
        ]
      })
    };
  };

  const server = createServer({
    rootDir: tmpRoot,
    config: {
      apiKey: "mock_key",
      apiBase: "https://opencode.test/v1",
      model: ALLOWED_MODEL,
      session: "ses_http_test",
      byomUrl: "http://127.0.0.1:24180",
      configSource: "test"
    },
    fetchImpl: mockFetch
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const rootRes = await fetch(`${base}/`);
    assert.equal(rootRes.status, 200);
    assert.match(await rootRes.text(), /Mindset OS Studio/);

    const traversalRes = await fetch(`${base}/..%2f..%2fpackage.json`);
    assert.ok(traversalRes.status === 403 || traversalRes.status === 404);

    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.model, ALLOWED_MODEL);
    assert.equal(health.hasApiKey, true);
    assert.equal(JSON.stringify(health).includes("mock_key"), false);

    const createRes = await fetch(`${base}/api/blueprints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(SAMPLE_BLUEPRINT)
    });
    assert.equal(createRes.status, 201);

    const listRes = await fetch(`${base}/api/blueprints`);
    const list = await listRes.json();
    assert.equal(list.ok, true);
    assert.ok(list.blueprints.some((b) => b.id === SAMPLE_BLUEPRINT.id));

    const genRes = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: "Mục tiêu sinh thử", context: "Bối cảnh thử nghiệm" })
    });
    assert.equal(genRes.status, 200);
    const gen = await genRes.json();
    assert.equal(gen.ok, true);
    assert.equal(gen.blueprint.id, "mock-generated-os");
    assert.equal(gen.meta.provider, "opencode-go");

    const delRes = await fetch(`${base}/api/blueprints/${encodeURIComponent(SAMPLE_BLUEPRINT.id)}`, {
      method: "DELETE"
    });
    assert.equal(delRes.status, 200);

    const delMissing = await fetch(`${base}/api/blueprints/khong-ton-tai`, { method: "DELETE" });
    assert.equal(delMissing.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("askPageAssistant sends required headers, drops reasoning_content, sanitizes secrets, and falls back on error", async () => {
  const calls = [];
  const fetchMock = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("/chat/completions")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                reasoning_content: "Secret English reasoning that must never reach UI",
                content: "Hành động 1: Đứng dậy trong 5 giây rồi bật đèn phòng."
              }
            }
          ]
        })
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { thought: true, text: "English chain of thought" },
                { text: "Fallback tiếng Việt sạch." }
              ]
            }
          }
        ]
      })
    };
  };

  const result = await askPageAssistant({
    question: "Làm sao phá ma sát lúc 4h?",
    pageContext: {
      title: "Mindset OS Flashcards",
      pageType: "Flashcards 3D",
      activeSection: "Gym 4h Sáng · Thẻ 1 / 18",
      text: "Ma sát chuông báo thức Bearer super_secret_token_123456789"
    },
    history: [{ role: "assistant", content: "Trước đó nói gì" }],
    config: {
      apiKey: "test_key_ask",
      apiBase: "https://opencode.example/v1",
      model: ALLOWED_MODEL,
      session: "ses_ask_test",
      byomUrl: "http://127.0.0.1:24180"
    },
    fetchImpl: fetchMock
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.headers["User-Agent"], BROWSER_USER_AGENT);
  assert.equal(calls[0].options.headers["x-opencode-session"], "ses_ask_test");
  const sentBody = JSON.parse(calls[0].options.body);
  assert.equal(sentBody.model, ALLOWED_MODEL);
  assert.ok(sentBody.max_tokens >= 2400);
  assert.equal(sentBody.messages[1].content.includes("super_secret_token"), false);
  assert.equal(result.answer, "Hành động 1: Đứng dậy trong 5 giây rồi bật đèn phòng.");
  assert.equal(result.answer.includes("Secret English reasoning"), false);
  assert.equal(result.meta.provider, "opencode-go");

  assert.equal(sanitizeContextText("sk-abcdefghijklmnop1234567890"), "[REDACTED_KEY]");

  // Test fallback to agy-byom when OpenCode returns 403
  const fallbackResult = await askPageAssistant({
    question: "Test fallback",
    pageContext: { title: "Test", text: "nội dung" },
    config: {
      apiKey: "test_key_ask",
      apiBase: "https://opencode.example/v1",
      model: ALLOWED_MODEL,
      session: "ses_ask_test",
      byomUrl: "http://127.0.0.1:24180"
    },
    fetchImpl: async (url) => {
      if (String(url).includes("/chat/completions")) {
        return { ok: false, status: 403, text: async () => "error code: 1010" };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ thought: true, text: "drop" }, { text: "Fallback tiếng Việt sạch." }] } }]
        })
      };
    }
  });
  assert.equal(fallbackResult.meta.provider, "agy-byom-fallback");
  assert.equal(fallbackResult.answer, "Fallback tiếng Việt sạch.");

  // Block forbidden model
  await assert.rejects(
    () =>
      askPageAssistant({
        question: "X",
        config: { apiKey: "k", model: "deepseek-v4-pro" },
        fetchImpl: fetchMock
      }),
    /bị cấm sử dụng/
  );
});

test("HTTP server exposes /api/ask with strict CORS allowlist and serves new suite static routes", async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "mos-ask-"));
  await fs.mkdir(path.join(tmpRoot, "public", "data"), { recursive: true });
  for (const file of ["index.html", "mindset-os.html", "mindset-flashcards.html", "studio.html", "ai-mini.js", "manifest.json"]) {
    await fs.writeFile(path.join(tmpRoot, "public", file), `content:${file}`, "utf8");
  }
  await fs.writeFile(path.join(tmpRoot, "public", "data", "flashcards-deck.json"), "[]", "utf8");
  await fs.mkdir(path.join(tmpRoot, "data", "blueprints"), { recursive: true });

  const server = createServer({
    rootDir: tmpRoot,
    config: {
      apiKey: "mock_ask_key",
      apiBase: "https://opencode.test/v1",
      model: ALLOWED_MODEL,
      session: "ses_ask_http",
      byomUrl: "http://127.0.0.1:24180",
      configSource: "test"
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { reasoning_content: "drop", content: "Trả lời ngắn theo ngữ cảnh trang." } }]
      })
    })
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Static imports of zip package files & widget
    for (const p of ["/index.html", "/mindset-os.html", "/mindset-flashcards.html", "/studio.html", "/ai-mini.js", "/manifest.json", "/data/flashcards-deck.json"]) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 200, `Expected 200 for ${p}`);
    }

    // CORS preflight allowed origin
    const preflightOk = await fetch(`${base}/api/ask`, {
      method: "OPTIONS",
      headers: { Origin: "https://mindset.brand.io.vn" }
    });
    assert.equal(preflightOk.status, 204);
    assert.equal(preflightOk.headers.get("access-control-allow-origin"), "https://mindset.brand.io.vn");

    // CORS preflight disallowed origin does NOT receive ACAO
    const preflightBad = await fetch(`${base}/api/ask`, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example.com" }
    });
    assert.equal(preflightBad.status, 204);
    assert.equal(preflightBad.headers.get("access-control-allow-origin"), null);

    // POST /api/ask success
    const askRes = await fetch(`${base}/api/ask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://mindset.brand.io.vn"
      },
      body: JSON.stringify({
        question: "Tóm tắt thẻ này",
        pageContext: { title: "Flashcards", activeSection: "Thẻ 1", text: "Nội dung thẻ" }
      })
    });
    assert.equal(askRes.status, 200);
    assert.equal(askRes.headers.get("access-control-allow-origin"), "https://mindset.brand.io.vn");
    const askJson = await askRes.json();
    assert.equal(askJson.ok, true);
    assert.equal(askJson.answer, "Trả lời ngắn theo ngữ cảnh trang.");
    assert.equal(askJson.meta.model, ALLOWED_MODEL);
    assert.equal(JSON.stringify(askJson).includes("mock_ask_key"), false);

    // Empty question rejected with 400
    const emptyAsk = await fetch(`${base}/api/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "   " })
    });
    assert.equal(emptyAsk.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
