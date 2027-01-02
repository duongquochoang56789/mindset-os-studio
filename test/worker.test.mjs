import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

import worker from "../cloudflare-worker/opencode-proxy.js";

test("Worker GET /api/health returns capabilities, model, and strict CORS origins", async () => {
  const env = { OPENCODE_API_KEY: "mock_secret", OPENCODE_API_BASE: "https://opencode.test/v1", OPENCODE_SESSION: "ses_test" };

  const allowedRes = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/health", {
      headers: { Origin: "https://mindset.brand.io.vn" }
    }),
    env
  );
  assert.equal(allowedRes.status, 200);
  assert.equal(allowedRes.headers.get("access-control-allow-origin"), "https://mindset.brand.io.vn");
  const health = await allowedRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.app, "brand-ai-gateway");
  assert.equal(health.model, "deepseek-v4.1-flash");
  assert.equal(health.hasApiKey, true);
  assert.deepEqual(health.capabilities, ["ask", "generate", "compose"]);

  const breatheRes = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/health", {
      headers: { Origin: "https://breathe.brand.io.vn" }
    }),
    env
  );
  assert.equal(breatheRes.headers.get("access-control-allow-origin"), "https://breathe.brand.io.vn");

  const evilRes = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/health", {
      headers: { Origin: "https://evil.example.com" }
    }),
    env
  );
  assert.equal(evilRes.headers.get("access-control-allow-origin"), null);
});

test("Worker GET /widget/ai-mini.js serves valid JS with proper Vietnamese diacritics", async () => {
  const res = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/widget/ai-mini.js", {
      headers: { Origin: "https://mindset.brand.io.vn" }
    }),
    {}
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /application\/javascript/i);
  const code = await res.text();

  // Must compile cleanly as ES5/browser script
  assert.doesNotThrow(() => new vm.Script(code, { filename: "ai-mini.js" }));

  // Must contain accented Vietnamese UI copy in widget template
  assert.ok(code.includes("Trợ lý AI Mini"), "should have accented 'Trợ lý AI Mini'");
  assert.ok(code.includes("Ngữ cảnh:"), "should have accented 'Ngữ cảnh:'");
  assert.ok(code.includes("Hỏi nhanh bất cứ điều gì"), "should have accented quick prompt intro");
  assert.ok(code.includes("Đang phân tích ngữ cảnh trang..."), "should have accented loading copy");
  assert.ok(code.includes("Mất kết nối Gateway"), "should have accented offline copy");

  // Must not retain old unaccented copy in the rendered HTML strings
  assert.equal(code.includes("aria-label=\\\"Tro ly AI Mini\\\""), false);
  assert.equal(code.includes("Hoi nhanh bat cu dieu gi"), false);
  assert.equal(code.includes("Ngu canh: <strong>"), false);
  assert.equal(code.includes("Dang phan tich ngu canh trang"), false);
  assert.equal(code.includes("Mat ket noi Gateway"), false);
});

test("Worker POST /api/ask enforces origin, PIN, API key, model allowlist, and drops reasoning_content", async () => {
  const baseBody = JSON.stringify({
    question: "Tóm tắt giúp tôi",
    pageContext: { title: "Mindset OS", text: "Đếm ngược 3-2-1" }
  });

  // 1. Disallowed origin -> 403
  const badOrigin = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example.com" },
      body: baseBody
    }),
    { OPENCODE_API_KEY: "k" }
  );
  assert.equal(badOrigin.status, 403);

  // 2. PIN mismatch when GATEWAY_PIN is configured -> 401
  const badPin = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://mindset.brand.io.vn", "X-Gateway-Pin": "wrong" },
      body: baseBody
    }),
    { OPENCODE_API_KEY: "k", GATEWAY_PIN: "1234" }
  );
  assert.equal(badPin.status, 401);

  // 3. Missing API key -> 503
  const noKey = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://mindset.brand.io.vn" },
      body: baseBody
    }),
    {}
  );
  assert.equal(noKey.status, 503);

  // 4. Blocked model -> 400
  const badModel = await worker.fetch(
    new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://mindset.brand.io.vn" },
      body: JSON.stringify({ model: "deepseek-v4-pro", question: "Hi" })
    }),
    { OPENCODE_API_KEY: "k" }
  );
  assert.equal(badModel.status, 400);

  // 5. Success path with mocked upstream fetch
  const origFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedInit = null;
  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              reasoning_content: "secret internal english thought",
              content: "Một câu tiếng Việt sạch sẽ."
            }
          }
        ]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  try {
    const okRes = await worker.fetch(
      new Request("https://brand-ai-gateway.brand-io-vn.workers.dev/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://mindset.brand.io.vn", "X-Gateway-Pin": "1234" },
        body: baseBody
      }),
      {
        OPENCODE_API_KEY: "mock_secret",
        OPENCODE_API_BASE: "https://opencode.test/v1",
        OPENCODE_SESSION: "ses_test",
        GATEWAY_PIN: "1234"
      }
    );
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(data.ok, true);
    assert.equal(data.answer, "Một câu tiếng Việt sạch sẽ.");
    assert.equal(JSON.stringify(data).includes("secret internal english thought"), false);
    assert.equal(capturedUrl, "https://opencode.test/v1/chat/completions");
    assert.ok(capturedInit.headers["User-Agent"].includes("Mozilla/5.0"));
    assert.equal(capturedInit.headers["x-opencode-session"], "ses_test");
    const sent = JSON.parse(capturedInit.body);
    assert.equal(sent.model, "deepseek-v4.1-flash");
  } finally {
    globalThis.fetch = origFetch;
  }
});
