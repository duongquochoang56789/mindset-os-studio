(function () {
  "use strict";

  /* =========================================================================
     1. STATE MANAGEMENT & LOCAL PERSISTENCE
     ========================================================================= */
  const BUILTIN_BLUEPRINTS = Array.isArray(window.DEFAULT_BLUEPRINTS)
    ? window.DEFAULT_BLUEPRINTS
    : [];
  const BUILTIN_IDS = new Set(BUILTIN_BLUEPRINTS.map((bp) => bp.id));

  const STORAGE_KEY_BLUEPRINTS = "mindset_os_studio_blueprints_v1";
  const STORAGE_KEY_PROGRESS = "mindset_os_studio_progress_v1";
  const STORAGE_KEY_THEME = "mindset_os_studio_theme_v1";
  const PIN_STORAGE_KEY = "mindset_ai_gateway_pin";
  const CLOUDFLARE_WORKER_URL = "https://brand-ai-gateway.brand-io-vn.workers.dev";
  const IS_LOCAL_HOST = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";

  function safeGetStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeSetStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* ignore storage quota / sandbox restrictions */
    }
  }

  function loadInitialBlueprints() {
    const saved = safeGetStorage(STORAGE_KEY_BLUEPRINTS, null);
    if (Array.isArray(saved) && saved.length > 0) {
      const existingIds = new Set(saved.map((bp) => bp && bp.id));
      const missingBuiltins = BUILTIN_BLUEPRINTS.filter((bp) => !existingIds.has(bp.id));
      if (missingBuiltins.length > 0) {
        const merged = [...saved, ...JSON.parse(JSON.stringify(missingBuiltins))];
        safeSetStorage(STORAGE_KEY_BLUEPRINTS, merged);
        return merged;
      }
      return saved;
    }
    return JSON.parse(JSON.stringify(BUILTIN_BLUEPRINTS));
  }

  const state = {
    blueprints: loadInitialBlueprints(),
    activeOsId: null,
    activeView: "worldview",
    selectedStageIdx: 0,
    simIndex: 0,
    simSelectedOpt: null,
    simScore: 0,
    protocolProgress: safeGetStorage(STORAGE_KEY_PROGRESS, {}),
    theme: safeGetStorage("mindset_os_theme_v1", null) || safeGetStorage(STORAGE_KEY_THEME, "dark"),
    modalTab: "deepseek",
    api: {
      online: false,
      checked: false,
      model: "deepseek-v4.1-flash",
      provider: "unknown",
      hasApiKey: false,
      configSource: "none"
    },
    generating: false
  };

  state.activeOsId = state.blueprints[0].id;

  function getActiveOS() {
    return state.blueprints.find((b) => b.id === state.activeOsId) || state.blueprints[0];
  }

  /* =========================================================================
     2. SCHEMA & OPENCODE ENGINE HOOK (window.MINDSET_OS_ENGINE)
     ========================================================================= */
  const SCHEMA_TEMPLATE = {
    id: "kebab-case-id",
    title: "Tên hình mẫu / mục tiêu",
    badge: "Nhóm mục tiêu",
    identity: "Tuyên ngôn bản sắc gốc ngắn gọn, mạnh mẽ.",
    reframes: [
      {
        defaultView: "Cách người thường hiểu sai",
        masterView: "Cách người làm chủ định nghĩa lại",
        term: "Thuật ngữ tâm lý (tùy chọn)",
        termExplain: "Giải thích dễ hiểu bằng tiếng Việt (tùy chọn)"
      }
    ],
    principles: [
      { title: "Nguyên lý 1", desc: "Giải thích ngắn gọn cơ chế vận hành." }
    ],
    stages: [
      {
        step: "01",
        time: "Thời điểm trước hành động",
        name: "Thiết lập từ trước (Pre-Action)",
        summary: "Tóm tắt 1 câu",
        monologue: "Độc thoại nội tâm chân thực",
        trap: "Bẫy tâm lý dễ mắc",
        trapTerm: "Tên thuật ngữ (tùy chọn)",
        trapExplain: "Giải thích dễ hiểu (tùy chọn)",
        mentalSwitch: "Câu lệnh chuyển mạch tức thì",
        envLever: "Thiết kế môi trường đi kèm"
      }
    ],
    monologues: [
      {
        trigger: "Tình huống cản trở cụ thể",
        fail: "Suy nghĩ bỏ cuộc mặc định",
        master: "Câu chuyển mạch của người làm chủ",
        action: "Hành động vi mô làm ngay trong 30 giây"
      }
    ],
    simulator: [
      {
        scenario: "Tình huống ma sát thực tế?",
        options: [
          { text: "Lựa chọn A", isOptimal: false, explanation: "Phân tích tâm lý" },
          { text: "Lựa chọn B", isOptimal: true, explanation: "Phân tích tâm lý" }
        ]
      }
    ],
    protocol: [
      { day: "Ngày 1", title: "Tên bước ngày 1", task: "Hành động nhỏ cụ thể ngày 1" }
    ]
  };

  function buildOpenCodePrompt(topic) {
    const cleanTopic = (topic || "Mục tiêu của bạn").trim();
    return [
      "Hãy đóng vai chuyên gia tâm lý hành vi và kiến trúc sư hệ thống tư duy.",
      `Bóc tách toàn bộ thế giới quan suy nghĩ và hành động của: "${cleanTopic}".`,
      "Yêu cầu:",
      "- Viết bằng tiếng Việt sắc bén, thực tế, không sáo rỗng động lực chung chung.",
      "- Trả về DUY NHẤT một khối JSON hợp lệ (không bọc text thừa) tuân thủ đúng cấu trúc sau:",
      "  + 4 mục reframes (có term & termExplain cho các khái niệm tâm lý nếu có)",
      "  + 4 mục principles",
      "  + 4 mục stages (01 Thiết lập từ trước, 02 Điểm bùng phát ma sát, 03 Tự điều hướng trong lúc làm, 04 Neo bản sắc sau hành động)",
      "  + 5 mục monologues",
      "  + 4 kịch bản simulator",
      "  + 7 ngày protocol tuyến tính",
      "",
      "JSON Schema mẫu:",
      JSON.stringify(SCHEMA_TEMPLATE, null, 2)
    ].join("\n");
  }

  function validateBlueprint(obj) {
    if (!obj || typeof obj !== "object") return "Dữ liệu không phải JSON object hợp lệ.";
    if (!obj.title || !obj.identity) return "Thiếu trường 'title' hoặc 'identity'.";
    if (!Array.isArray(obj.stages) || obj.stages.length < 2) return "Cần ít nhất 2 chặng trong mảng 'stages'.";
    if (!Array.isArray(obj.reframes) || !Array.isArray(obj.principles)) return "Thiếu mảng 'reframes' hoặc 'principles'.";
    return null;
  }

  function registerBlueprint(rawObj) {
    const err = validateBlueprint(rawObj);
    if (err) throw new Error(err);
    const bp = {
      ...rawObj,
      id: rawObj.id || ("os-" + Date.now()),
      badge: rawObj.badge || "Mindset OS tùy chỉnh",
      reframes: Array.isArray(rawObj.reframes) ? rawObj.reframes : [],
      principles: Array.isArray(rawObj.principles) ? rawObj.principles : [],
      stages: Array.isArray(rawObj.stages) ? rawObj.stages : [],
      monologues: Array.isArray(rawObj.monologues) ? rawObj.monologues : [],
      simulator: Array.isArray(rawObj.simulator) ? rawObj.simulator : [],
      protocol: Array.isArray(rawObj.protocol) ? rawObj.protocol : []
    };
    const existingIdx = state.blueprints.findIndex((b) => b.id === bp.id);
    if (existingIdx >= 0) {
      state.blueprints[existingIdx] = bp;
    } else {
      state.blueprints.push(bp);
    }
    safeSetStorage(STORAGE_KEY_BLUEPRINTS, state.blueprints);
    state.activeOsId = bp.id;
    state.selectedStageIdx = 0;
    state.simIndex = 0;
    state.simSelectedOpt = null;
    state.simScore = 0;
    renderAll();
    return bp;
  }

  async function removeBlueprint(id) {
    if (BUILTIN_IDS.has(id)) {
      showToast("Không thể xóa các bộ mẫu mặc định của hệ thống.");
      return false;
    }
    state.blueprints = state.blueprints.filter((b) => b.id !== id);
    try {
      delete state.protocolProgress[id];
      safeSetStorage(STORAGE_KEY_PROGRESS, state.protocolProgress);
    } catch (e) { /* ignore */ }
    safeSetStorage(STORAGE_KEY_BLUEPRINTS, state.blueprints);
    if (state.blueprints.length === 0) {
      state.blueprints = JSON.parse(JSON.stringify(BUILTIN_BLUEPRINTS));
      safeSetStorage(STORAGE_KEY_BLUEPRINTS, state.blueprints);
    }
    state.activeOsId = state.blueprints[0].id;
    state.selectedStageIdx = 0;
    state.simIndex = 0;
    state.simSelectedOpt = null;
    state.simScore = 0;
    renderAll();

    if (state.api.online) {
      try {
        await fetch(`/api/blueprints/${encodeURIComponent(id)}`, { method: "DELETE" });
      } catch (e) { /* offline-safe */ }
    }
    return true;
  }

  async function requestServerGeneration(topic, context) {
    const headers = { "Content-Type": "application/json" };
    try {
      const pin = localStorage.getItem(PIN_STORAGE_KEY);
      if (pin) headers["X-Gateway-Pin"] = pin;
    } catch (e) { /* ignore */ }
    const endpoint = IS_LOCAL_HOST ? "/api/generate" : (CLOUDFLARE_WORKER_URL + "/api/generate");
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ topic, context: context || "" })
    });

    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }

    if (!res.ok || !data || !data.ok) {
      throw new Error((data && data.error) || `HTTP ${res.status}`);
    }
    return data;
  }

  async function persistBlueprintToServer(bp) {
    if (!IS_LOCAL_HOST || !state.api.online) return;
    try {
      await fetch("/api/blueprints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bp)
      });
    } catch (e) { /* offline-safe */ }
  }

  /* Public API Hook for OpenCode / console / extensions */
  window.MINDSET_OS_ENGINE = {
    schema: SCHEMA_TEMPLATE,
    buildPrompt: buildOpenCodePrompt,
    registerBlueprint,
    removeBlueprint,
    getBlueprints: () => state.blueprints,
    getActiveBlueprint: getActiveOS,
    customGenerator: null,
    setAIGenerator(fn) {
      if (typeof fn === "function") {
        this.customGenerator = fn;
      }
    },
    async generate(topic, context = "") {
      if (typeof this.customGenerator === "function") {
        const result = await this.customGenerator(topic, buildOpenCodePrompt(topic), context);
        return registerBlueprint(result);
      }
      const data = await requestServerGeneration(topic, context);
      return registerBlueprint(data.blueprint);
    }
  };

  // Auto-attach OpenCode Go DeepSeek v4.1 Flash backend generator
  window.MINDSET_OS_ENGINE.setAIGenerator(async (topic, _prompt, context = "") => {
    const data = await requestServerGeneration(topic, context);
    if (data && data.meta) {
      updateApiStateFromMeta(data.meta);
    }
    return data.blueprint;
  });

  /* =========================================================================
     3. UTILITIES (Escape HTML, Toast, Clipboard, Theme, Backend Health)
     ========================================================================= */
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fallback below */ }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme || "dark");
    const sun = document.getElementById("themeIconSun");
    const moon = document.getElementById("themeIconMoon");
    if (sun && moon) {
      if (state.theme === "dark") {
        sun.classList.remove("hidden");
        moon.classList.add("hidden");
      } else {
        sun.classList.add("hidden");
        moon.classList.remove("hidden");
      }
    }
  }

  function showBanner(elId, type, msg) {
    const el = document.getElementById(elId);
    if (!el) return;
    if (!msg) {
      el.className = "status-banner";
      el.textContent = "";
      return;
    }
    el.className = "status-banner show " + type;
    el.textContent = msg;
  }

  function updateApiUi() {
    const pill = document.getElementById("aiStatusPill");
    const text = document.getElementById("aiStatusText");
    const modalProvider = document.getElementById("modalProviderName");
    const modalSource = document.getElementById("modalConfigSource");
    const aiBar = document.getElementById("aiBar");
    const aiBarSubtitle = document.getElementById("aiBarSubtitle");
    const aiBarHeadline = document.getElementById("aiBarHeadline");
    const offlineActions = document.getElementById("offlineActions");
    const runDeepSeekBtn = document.getElementById("runDeepSeekBtn");

    if (!state.api.checked) return;

    if (state.api.online) {
      if (aiBar) aiBar.classList.remove("is-offline");
      if (offlineActions) offlineActions.classList.add("hidden");
      if (aiBarSubtitle) aiBarSubtitle.textContent = "OpenCode Go · DeepSeek v4.1 Flash";
      if (aiBarHeadline) aiBarHeadline.textContent = "Bóc tách bất kỳ mục tiêu nào thành Hệ điều hành tư duy 5 lớp";
      if (runDeepSeekBtn) {
        runDeepSeekBtn.disabled = false;
        runDeepSeekBtn.textContent = "Kích hoạt DeepSeek sinh Mindset OS";
      }
      pill.className = "ai-status-pill online";
      const isWorker = state.api.provider === "cloudflare-worker" || state.api.provider === "cloudflare-worker-opencode";
      const providerLabel = isWorker
        ? "Cloudflare Worker"
        : state.api.provider === "opencode-go"
          ? "OpenCode Go"
          : "agy-byom (dự phòng)";
      text.textContent = `DeepSeek v4.1 Flash · ${providerLabel}`;
      modalProvider.textContent = isWorker
        ? "Cloudflare Worker (sẵn sàng)"
        : state.api.provider === "opencode-go"
          ? "OpenCode Go (sẵn sàng)"
          : "agy-byom cục bộ (dự phòng)";
      modalSource.textContent = state.api.configSource || "-";
    } else {
      if (aiBar) aiBar.classList.add("is-offline");
      if (offlineActions) offlineActions.classList.remove("hidden");
      if (aiBarSubtitle) aiBarSubtitle.textContent = "Mindset OS Offline Studio";
      if (aiBarHeadline) aiBarHeadline.textContent = "Xem 5 lớp, tập dượt ma sát, tick checklist 7 ngày và nạp/xuất JSON ngay trên trình duyệt";
      if (runDeepSeekBtn) {
        runDeepSeekBtn.disabled = true;
        runDeepSeekBtn.textContent = IS_LOCAL_HOST
          ? "Chỉ hoạt động khi chạy máy chủ local (npm start)"
          : "Chưa kết nối được Cloudflare Worker AI";
      }
      pill.className = "ai-status-pill static";
      text.textContent = "Chế độ Offline · Lưu tiến độ trên trình duyệt";
      modalProvider.textContent = IS_LOCAL_HOST
        ? "Chế độ web tĩnh (chạy local npm start để sinh AI)"
        : "Chưa kết nối Cloudflare Worker AI (dùng Nạp JSON hoặc thử lại sau)";
      modalSource.textContent = "Trình duyệt (localStorage)";
    }
  }

  function updateApiStateFromMeta(meta) {
    if (!meta) return;
    state.api.online = true;
    state.api.checked = true;
    state.api.provider = meta.provider || state.api.provider;
    state.api.model = meta.model || "deepseek-v4.1-flash";
    updateApiUi();
  }

  async function checkBackendHealth() {
    if (!IS_LOCAL_HOST) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(CLOUDFLARE_WORKER_URL + "/api/health", { signal: controller.signal, cache: "no-store" });
        clearTimeout(timer);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        state.api.online = Boolean(data && data.ok && data.hasApiKey);
        state.api.checked = true;
        state.api.model = data.model || "deepseek-v4.1-flash";
        state.api.provider = data.provider === "cloudflare-worker" ? "cloudflare-worker" : (data.provider || "unknown");
        state.api.hasApiKey = Boolean(data.hasApiKey);
        state.api.configSource = data.pinRequired ? "Cloudflare Worker (PIN)" : "Cloudflare Worker";
        updateApiUi();
      } catch (e) {
        state.api.online = false;
        state.api.checked = true;
        updateApiUi();
      }
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch("/api/health", { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      state.api.online = Boolean(data && data.ok);
      state.api.checked = true;
      state.api.model = data.model || "deepseek-v4.1-flash";
      state.api.provider = data.provider || "unknown";
      state.api.hasApiKey = Boolean(data.hasApiKey);
      state.api.configSource = data.configSource || "none";
      updateApiUi();

      // Merge persisted server blueprints into state
      await syncServerBlueprints();
    } catch (e) {
      state.api.online = false;
      state.api.checked = true;
      updateApiUi();
    }
  }

  async function syncServerBlueprints() {
    try {
      const res = await fetch("/api/blueprints");
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !Array.isArray(data.blueprints)) return;
      let changed = false;
      for (const bp of data.blueprints) {
        if (!bp || !bp.id) continue;
        const idx = state.blueprints.findIndex((b) => b.id === bp.id);
        if (idx >= 0) {
          state.blueprints[idx] = bp;
        } else {
          state.blueprints.push(bp);
        }
        changed = true;
      }
      if (changed) {
        safeSetStorage(STORAGE_KEY_BLUEPRINTS, state.blueprints);
        if (!state.blueprints.some((b) => b.id === state.activeOsId)) {
          state.activeOsId = state.blueprints[0].id;
        }
        renderAll();
      }
    } catch (e) {
      /* ignore */
    }
  }

  /* =========================================================================
     4. LIVE AI GENERATION RUNNER
     ========================================================================= */
  async function runAiGeneration({ topic, context = "", statusElId, btnEl, labelEl, defaultLabel }) {
    const cleanTopic = String(topic || "").trim();
    if (!cleanTopic) {
      showBanner(statusElId, "err", "Vui lòng nhập mục tiêu cần bóc tách trước khi sinh.");
      return null;
    }

    if (state.generating) return null;

    state.generating = true;
    const startedAt = Date.now();
    const originalLabel = defaultLabel || (labelEl ? labelEl.textContent : "Tạo bằng DeepSeek AI");

    if (btnEl) btnEl.disabled = true;
    if (labelEl) {
      labelEl.innerHTML = `<span class="spinner" style="vertical-align: -2px; margin-right: 6px;"></span>Đang bóc tách... 0s`;
    } else if (btnEl) {
      btnEl.disabled = true;
    }
    showBanner(statusElId, "info", "Đang gọi OpenCode Go · DeepSeek v4.1 Flash để kiến tạo 5 lớp Mindset OS...");

    const elapsedTimer = setInterval(() => {
      const sec = Math.floor((Date.now() - startedAt) / 1000);
      if (labelEl) {
        labelEl.innerHTML = `<span class="spinner" style="vertical-align: -2px; margin-right: 6px;"></span>Đang bóc tách... ${sec}s`;
      }
    }, 1000);

    try {
      const data = await requestServerGeneration(cleanTopic, context);
      const bp = registerBlueprint(data.blueprint);
      if (data.meta) {
        updateApiStateFromMeta(data.meta);
      }
      const dur = data.meta && data.meta.durationMs ? (data.meta.durationMs / 1000).toFixed(1) : ((Date.now() - startedAt) / 1000).toFixed(1);
      const providerLabel = data.meta && data.meta.provider === "cloudflare-worker-opencode"
        ? "Cloudflare Worker"
        : data.meta && data.meta.provider === "agy-byom-fallback"
          ? "agy-byom dự phòng"
          : "OpenCode Go";
      showBanner(statusElId, "ok", `Đã tạo xong "${bp.title}" qua ${providerLabel} (${dur}s) và lưu vào Studio.`);
      showToast(`Đã tạo Mindset OS: ${bp.title}`);
      return bp;
    } catch (err) {
      const msg = String((err && err.message) || "Không thể kết nối AI.");
      const hint = msg.toLowerCase().includes("failed to fetch")
        ? "Không kết nối được máy chủ cục bộ. Hãy chạy `npm start` hoặc mở `start.command` ở thư mục dự án."
        : msg;
      showBanner(statusElId, "err", "Lỗi sinh AI: " + hint);
      return null;
    } finally {
      clearInterval(elapsedTimer);
      state.generating = false;
      if (btnEl) btnEl.disabled = false;
      if (labelEl) labelEl.textContent = originalLabel;
    }
  }

  /* =========================================================================
     5. RENDER FUNCTIONS
     ========================================================================= */
  function renderOsSwitcher() {
    const el = document.getElementById("osSwitcher");
    el.innerHTML = state.blueprints.map((bp) => `
      <button class="os-chip ${bp.id === state.activeOsId ? "active" : ""}" data-os-id="${esc(bp.id)}" type="button">
        <span class="dot"></span>
        <span>${esc(bp.title)}</span>
      </button>
    `).join("");

    el.querySelectorAll(".os-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeOsId = btn.getAttribute("data-os-id");
        state.selectedStageIdx = 0;
        state.simIndex = 0;
        state.simSelectedOpt = null;
        state.simScore = 0;
        renderAll();
      });
    });
  }

  function renderHero() {
    const os = getActiveOS();
    const doneDays = (state.protocolProgress[os.id] || []).length;
    const totalDays = (os.protocol && os.protocol.length) || 7;
    const isBuiltin = BUILTIN_IDS.has(os.id);
    document.getElementById("heroCard").innerHTML = `
      <div style="flex: 1; min-width: 260px;">
        <span class="micro-label">${esc(os.badge)}</span>
        <h2 class="hero-title" style="margin:0 0 8px;">${esc(os.title)}</h2>
        <p class="hero-identity"><strong>Bản sắc lõi:</strong> ${esc(os.identity)}</p>
        ${!isBuiltin ? `
          <div class="hero-actions">
            <button id="deleteOsBtn" class="pill-btn danger" type="button">Xóa bộ này khỏi Studio</button>
          </div>
        ` : ""}
      </div>
      <div class="hero-meta">
        <div class="stat-pill">
          <div class="stat-pill-val">${(os.stages || []).length} chặng</div>
          <div class="stat-pill-lbl">Hành trình tư duy</div>
        </div>
        <div class="stat-pill">
          <div class="stat-pill-val">${(os.monologues || []).length} mẫu</div>
          <div class="stat-pill-lbl">Chuyển mạch nội tâm</div>
        </div>
        <div class="stat-pill">
          <div class="stat-pill-val">${doneDays}/${totalDays}</div>
          <div class="stat-pill-lbl">Tiến độ 7 ngày</div>
        </div>
      </div>
    `;

    const delBtn = document.getElementById("deleteOsBtn");
    if (delBtn) {
      delBtn.addEventListener("click", async () => {
        const ok = await removeBlueprint(os.id);
        if (ok) showToast(`Đã xóa bộ "${os.title}".`);
      });
    }
  }

  function renderWorldviewView(os) {
    return `
      <div class="split-layout">
        <div class="card">
          <div class="card-header">
            <div>
              <span class="micro-label">Reframing Matrix</span>
              <h2 class="card-title">Đổi hệ quy chiếu tư duy</h2>
            </div>
          </div>
          <div class="reframe-grid">
            ${(os.reframes || []).map((r) => `
              <div class="reframe-row">
                <div>
                  <div class="reframe-col-label default">Não mặc định</div>
                  <p class="reframe-text muted">${esc(r.defaultView)}</p>
                </div>
                <div>
                  <div class="reframe-col-label master">Não làm chủ</div>
                  <p class="reframe-text">${esc(r.masterView)}</p>
                  ${r.term ? `
                    <details class="term-note">
                      <summary>Giải thích nhanh: ${esc(r.term)}</summary>
                      <p>${esc(r.termExplain)}</p>
                    </details>
                  ` : ""}
                </div>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <span class="micro-label">Operating Laws</span>
              <h2 class="card-title">Nguyên lý vận hành ngầm</h2>
            </div>
          </div>
          <div class="principle-list">
            ${(os.principles || []).map((p, i) => `
              <div class="principle-item">
                <div class="principle-num">${i + 1}</div>
                <div>
                  <div class="principle-head">${esc(p.title)}</div>
                  <p class="principle-desc">${esc(p.desc)}</p>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderJourneyView(os) {
    const stages = os.stages || [];
    const activeStage = stages[state.selectedStageIdx] || stages[0];
    if (!activeStage) {
      return `<div class="card"><p style="color: var(--text-secondary);">Chưa có dữ liệu hành trình cho bộ này.</p></div>`;
    }
    return `
      <div class="split-layout">
        <div class="card">
          <div class="card-header">
            <div>
              <span class="micro-label">4-Stage Cognitive Arc</span>
              <h2 class="card-title">Bản đồ hành trình tư duy theo dòng thời gian</h2>
            </div>
          </div>
          <div class="journey-track">
            ${stages.map((st, idx) => `
              <button class="stage-node ${idx === state.selectedStageIdx ? "selected" : ""}" data-stage-idx="${idx}" type="button">
                <div class="stage-badge">${esc(st.step || String(idx + 1).padStart(2, "0"))}</div>
                <div>
                  <div class="stage-time">${esc(st.time)}</div>
                  <div class="stage-name">${esc(st.name)}</div>
                  <div class="stage-summary">${esc(st.summary)}</div>
                </div>
              </button>
            `).join("")}
          </div>
        </div>

        <div class="card inspector-card">
          <div class="card-header">
            <div>
              <span class="micro-label">Stage Inspector · Chặng ${esc(activeStage.step || "01")}</span>
              <h2 class="card-title">${esc(activeStage.name)}</h2>
            </div>
          </div>

          <div class="inspector-block">
            <div class="block-title">Độc thoại nội tâm của người làm chủ</div>
            <p class="quote-text">"${esc(activeStage.monologue)}"</p>
          </div>

          <div class="inspector-block trap-block">
            <div class="block-title">Bẫy tâm lý ngầm cần né</div>
            <p class="reframe-text">${esc(activeStage.trap)}</p>
            ${activeStage.trapTerm ? `
              <details class="term-note">
                <summary>Hiểu rõ thuật ngữ: ${esc(activeStage.trapTerm)}</summary>
                <p>${esc(activeStage.trapExplain)}</p>
              </details>
            ` : ""}
          </div>

          <div class="inspector-block switch-block">
            <div class="block-title">Câu lệnh chuyển mạch (Mental Switch)</div>
            <p class="quote-text">${esc(activeStage.mentalSwitch)}</p>
          </div>

          <div class="inspector-block env-block" style="margin-bottom: 0;">
            <div class="block-title">Đòn bẩy môi trường đi kèm</div>
            <p class="reframe-text">${esc(activeStage.envLever)}</p>
          </div>
        </div>
      </div>
    `;
  }

  function renderMonologueView(os) {
    if (!os.monologues || !os.monologues.length) {
      return `<div class="card"><p style="color: var(--text-secondary);">Chưa có dữ liệu độc thoại cho bộ Mindset OS này.</p></div>`;
    }
    return `
      <div class="deck-grid">
        ${os.monologues.map((m) => `
          <article class="monologue-card">
            <span class="trigger-tag">${esc(m.trigger)}</span>
            <div class="mono-box fail">
              <div class="block-title" style="color: var(--red);">Vòng lặp bỏ cuộc</div>
              <div>"${esc(m.fail)}"</div>
            </div>
            <div class="mono-box master">
              <div class="block-title" style="color: var(--accent);">Câu lệnh chuyển mạch</div>
              <div style="font-weight: 500;">"${esc(m.master)}"</div>
            </div>
            <div class="mono-box action">
              <div class="block-title" style="color: var(--green);">Hành động 30 giây</div>
              <div>${esc(m.action)}</div>
            </div>
          </article>
        `).join("")}
      </div>
    `;
  }

  function renderSimulatorView(os) {
    const list = (os.simulator || []).filter((item) => item && Array.isArray(item.options) && item.options.length >= 2);
    if (!list.length) {
      return `<div class="card"><p style="color: var(--text-secondary);">Chưa có kịch bản tập dượt cho bộ Mindset OS này.</p></div>`;
    }

    if (state.simIndex >= list.length) {
      const pct = Math.round((state.simScore / list.length) * 100);
      return `
        <div class="card sim-box" style="text-align: center; padding: 34px 24px;">
          <span class="micro-label">Hoàn thành bài tập phản xạ</span>
          <h2 class="hero-title" style="margin-top: 6px;">Độ khớp Mindset OS: ${state.simScore}/${list.length} (${pct}%)</h2>
          <p style="color: var(--text-secondary); max-width: 520px; margin: 10px auto 22px;">
            Mỗi lần luyện trước phản ứng khi gặp ma sát là một lần bạn giảm tải cho ý chí ngoài đời thật.
          </p>
          <button id="simRestartBtn" class="pill-btn primary" type="button">Luyện lại từ đầu</button>
        </div>
      `;
    }

    const item = list[state.simIndex];
    const pct = Math.round((state.simIndex / list.length) * 100);
    const answered = state.simSelectedOpt !== null;
    const chosen = answered ? item.options[state.simSelectedOpt] : null;

    return `
      <div class="card sim-box">
        <div class="sim-progress">
          <span>Tình huống ${state.simIndex + 1} / ${list.length}</span>
          <span>Điểm phản xạ: ${state.simScore}</span>
        </div>
        <div class="progress-bar-track">
          <div class="progress-bar-fill" style="width: ${pct}%;"></div>
        </div>

        <h2 class="sim-scenario">${esc(item.scenario)}</h2>

        <div class="sim-options">
          ${item.options.map((opt, idx) => {
            let cls = "sim-opt-btn";
            if (answered) {
              if (opt.isOptimal) cls += " correct";
              else if (idx === state.simSelectedOpt) cls += " wrong";
            }
            return `
              <button class="${cls}" data-opt-idx="${idx}" type="button" ${answered ? "disabled" : ""}>
                ${esc(opt.text)}
              </button>
            `;
          }).join("")}
        </div>

        ${answered && chosen ? `
          <div class="sim-feedback">
            <div class="block-title" style="color: ${chosen.isOptimal ? "var(--green)" : "var(--red)"};">
              ${chosen.isOptimal ? "Phản xạ chuẩn Mindset OS" : "Rơi vào bẫy quán tính mặc định"}
            </div>
            <p style="font-size: 14px; color: var(--text-primary); margin-bottom: 14px;">${esc(chosen.explanation)}</p>
            <button id="simNextBtn" class="pill-btn primary" type="button">
              ${state.simIndex + 1 < list.length ? "Sang tình huống tiếp theo" : "Xem tổng kết"}
            </button>
          </div>
        ` : ""}
      </div>
    `;
  }

  function renderProtocolView(os) {
    const protocol = os.protocol || [];
    const doneSet = new Set(state.protocolProgress[os.id] || []);
    const total = protocol.length || 1;
    const pct = Math.round((doneSet.size / total) * 100);

    return `
      <div class="card" style="max-width: 820px; margin: 0 auto;">
        <div class="card-header">
          <div>
            <span class="micro-label">Linear 7-Day Install Protocol</span>
            <h2 class="card-title">Lộ trình cài đặt tuyến tính 7 ngày (${doneSet.size}/${protocol.length})</h2>
          </div>
          <button id="resetProtocolBtn" class="pill-btn" type="button">Đặt lại tiến độ</button>
        </div>
        <div class="progress-bar-track">
          <div class="progress-bar-fill" style="width: ${pct}%; background: var(--green);"></div>
        </div>
        <div class="protocol-list">
          ${protocol.map((d, idx) => {
            const isDone = doneSet.has(idx);
            return `
              <div class="day-row ${isDone ? "done" : ""}" data-day-idx="${idx}" role="checkbox" aria-checked="${isDone}" tabindex="0">
                <div class="check-circle">
                  ${isDone ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` : ""}
                </div>
                <div>
                  <div class="day-title">${esc(d.day)} — ${esc(d.title)}</div>
                  <div class="day-task">${esc(d.task)}</div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function renderMainStage() {
    const os = getActiveOS();
    const stageEl = document.getElementById("mainStage");

    if (state.activeView === "worldview") {
      stageEl.innerHTML = renderWorldviewView(os);
    } else if (state.activeView === "journey") {
      stageEl.innerHTML = renderJourneyView(os);
      stageEl.querySelectorAll(".stage-node").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.selectedStageIdx = Number(btn.getAttribute("data-stage-idx"));
          renderMainStage();
        });
      });
    } else if (state.activeView === "monologue") {
      stageEl.innerHTML = renderMonologueView(os);
    } else if (state.activeView === "simulator") {
      stageEl.innerHTML = renderSimulatorView(os);
      const list = (os.simulator || []).filter((item) => item && Array.isArray(item.options) && item.options.length >= 2);
      stageEl.querySelectorAll(".sim-opt-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-opt-idx"));
          state.simSelectedOpt = idx;
          const current = list[state.simIndex];
          if (current && current.options[idx] && current.options[idx].isOptimal) {
            state.simScore += 1;
          }
          renderMainStage();
        });
      });
      const nextBtn = document.getElementById("simNextBtn");
      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          state.simIndex += 1;
          state.simSelectedOpt = null;
          renderMainStage();
        });
      }
      const restartBtn = document.getElementById("simRestartBtn");
      if (restartBtn) {
        restartBtn.addEventListener("click", () => {
          state.simIndex = 0;
          state.simSelectedOpt = null;
          state.simScore = 0;
          renderMainStage();
        });
      }
    } else if (state.activeView === "protocol") {
      stageEl.innerHTML = renderProtocolView(os);
      stageEl.querySelectorAll(".day-row").forEach((row) => {
        const toggle = () => {
          const idx = Number(row.getAttribute("data-day-idx"));
          const current = new Set(state.protocolProgress[os.id] || []);
          if (current.has(idx)) current.delete(idx);
          else current.add(idx);
          state.protocolProgress[os.id] = Array.from(current);
          safeSetStorage(STORAGE_KEY_PROGRESS, state.protocolProgress);
          renderHero();
          renderMainStage();
        };
        row.addEventListener("click", toggle);
        row.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        });
      });
      const resetBtn = document.getElementById("resetProtocolBtn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          state.protocolProgress[os.id] = [];
          safeSetStorage(STORAGE_KEY_PROGRESS, state.protocolProgress);
          renderHero();
          renderMainStage();
          showToast("Đã đặt lại tiến độ 7 ngày.");
        });
      }
    }
  }

  function renderAll() {
    applyTheme();
    renderOsSwitcher();
    renderHero();
    renderMainStage();
  }

  /* =========================================================================
     6. EVENT WIRING
     ========================================================================= */
  document.getElementById("viewTabs").querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeView = btn.getAttribute("data-view");
      document.getElementById("viewTabs").querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderMainStage();
    });
  });

  const themeToggleBtn = document.getElementById("themeToggleBtn");
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      state.theme = state.theme === "light" ? "dark" : "light";
      safeSetStorage(STORAGE_KEY_THEME, state.theme);
      safeSetStorage("mindset_os_theme_v1", state.theme);
      applyTheme();
    });
  }

  // Main AI Generator Bar
  const aiTopicInput = document.getElementById("aiTopicInput");
  const aiGenerateBtn = document.getElementById("aiGenerateBtn");
  const aiGenerateBtnLabel = document.getElementById("aiGenerateBtnLabel");

  aiGenerateBtn.addEventListener("click", () => {
    runAiGeneration({
      topic: aiTopicInput.value,
      statusElId: "aiBarStatus",
      btnEl: aiGenerateBtn,
      labelEl: aiGenerateBtnLabel,
      defaultLabel: "Tạo bằng DeepSeek AI"
    });
  });

  aiTopicInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      aiGenerateBtn.click();
    }
  });

  document.querySelectorAll(".suggest-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      aiTopicInput.value = chip.getAttribute("data-suggest") || "";
      aiTopicInput.focus();
    });
  });

  // Bridge Sheet Modal
  const bridgeModal = document.getElementById("bridgeModal");
  const openCodeTopicInput = document.getElementById("opencodeTopicInput");
  const openCodePromptPreview = document.getElementById("opencodePromptPreview");

  function updateOpenCodePreview() {
    openCodePromptPreview.textContent = buildOpenCodePrompt(openCodeTopicInput.value);
  }

  function switchModalTab(target) {
    state.modalTab = target;
    document.getElementById("modalTabs").querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-mtab") === target);
    });
    ["deepseek", "json", "opencode"].forEach((id) => {
      document.getElementById("mtab-" + id).classList.toggle("hidden", id !== target);
    });
  }

  document.getElementById("openBridgeBtn").addEventListener("click", () => {
    if (!state.api.online && state.api.checked) {
      switchModalTab("json");
    }
    updateOpenCodePreview();
    bridgeModal.classList.add("open");
  });

  document.getElementById("quickJsonBtn").addEventListener("click", () => {
    switchModalTab("json");
    updateOpenCodePreview();
    bridgeModal.classList.add("open");
  });

  document.getElementById("quickPromptBtn").addEventListener("click", () => {
    switchModalTab("opencode");
    updateOpenCodePreview();
    bridgeModal.classList.add("open");
  });

  document.getElementById("closeBridgeBtn").addEventListener("click", () => {
    bridgeModal.classList.remove("open");
  });

  bridgeModal.addEventListener("click", (e) => {
    if (e.target === bridgeModal) bridgeModal.classList.remove("open");
  });

  openCodeTopicInput.addEventListener("input", updateOpenCodePreview);

  document.getElementById("modalTabs").querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchModalTab(btn.getAttribute("data-mtab"));
    });
  });

  // Modal Tab 1: DeepSeek AI
  const dsTopicInput = document.getElementById("dsTopicInput");
  const dsContextInput = document.getElementById("dsContextInput");
  const runDeepSeekBtn = document.getElementById("runDeepSeekBtn");

  runDeepSeekBtn.addEventListener("click", async () => {
    runDeepSeekBtn.disabled = true;
    runDeepSeekBtn.textContent = "Đang bóc tách thế giới quan...";
    showBanner("deepSeekStatus", "info", "Đang gọi OpenCode Go · DeepSeek v4.1 Flash...");
    try {
      const bp = await window.MINDSET_OS_ENGINE.generate(dsTopicInput.value, dsContextInput.value);
      showBanner("deepSeekStatus", "ok", `Đã tạo xong "${bp.title}" và lưu vào Studio.`);
      showToast(`Đã tạo Mindset OS: ${bp.title}`);
      setTimeout(() => bridgeModal.classList.remove("open"), 650);
    } catch (err) {
      showBanner("deepSeekStatus", "err", "Không thể tạo qua AI: " + ((err && err.message) || "Lỗi không xác định"));
    } finally {
      runDeepSeekBtn.disabled = false;
      runDeepSeekBtn.textContent = "Kích hoạt DeepSeek sinh Mindset OS";
    }
  });

  // Modal Tab 3: Prompt & Hook
  document.getElementById("copyOpenCodePromptBtn").addEventListener("click", async () => {
    const ok = await copyText(buildOpenCodePrompt(openCodeTopicInput.value));
    showToast(ok ? "Đã sao chép Prompt + Schema cho OpenCode." : "Không thể tự sao chép, hãy bôi đen khung mã.");
  });

  document.getElementById("copyEngineHookBtn").addEventListener("click", async () => {
    const snippet = "// Gắn bộ sinh AI từ OpenCode vào Mindset OS Studio:\nwindow.MINDSET_OS_ENGINE.setAIGenerator(async (topic, systemPrompt, context) => {\n  // Gọi AI engine của bạn tại đây và trả về JSON khớp window.MINDSET_OS_ENGINE.schema\n});\n\n// Hoặc nạp trực tiếp 1 bộ JSON mới:\nwindow.MINDSET_OS_ENGINE.registerBlueprint(yourGeneratedJsonObject);";
    const ok = await copyText(snippet);
    showToast(ok ? "Đã sao chép đoạn code Hook JS cho OpenCode." : "Sao chép thất bại.");
  });

  // Modal Tab 2: Import / Export / Upload JSON
  document.getElementById("loadCurrentJsonBtn").addEventListener("click", () => {
    document.getElementById("jsonInput").value = JSON.stringify(getActiveOS(), null, 2);
    showBanner("jsonStatus", "info", "Đã xuất dữ liệu JSON của bộ đang chọn ra khung.");
  });

  document.getElementById("importJsonBtn").addEventListener("click", async () => {
    const raw = document.getElementById("jsonInput").value.trim();
    if (!raw) {
      showBanner("jsonStatus", "err", "Vui lòng dán mã JSON trước khi nạp.");
      return;
    }
    try {
      const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      const bp = registerBlueprint(parsed);
      await persistBlueprintToServer(bp);
      showBanner("jsonStatus", "ok", `Đã nạp thành công bộ "${bp.title}" vào Studio.`);
      showToast(`Đã kích hoạt Mindset OS: ${bp.title}`);
      setTimeout(() => bridgeModal.classList.remove("open"), 600);
    } catch (err) {
      showBanner("jsonStatus", "err", "Lỗi dữ liệu JSON: " + err.message);
    }
  });

  document.getElementById("uploadJsonFile").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      document.getElementById("jsonInput").value = String(reader.result || "");
      showBanner("jsonStatus", "info", `Đã nạp tệp "${file.name}" vào khung. Bấm "Nạp vào Studio" để kích hoạt.`);
    };
    reader.onerror = () => {
      showBanner("jsonStatus", "err", "Không thể đọc tệp JSON.");
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  });

  document.getElementById("downloadJsonBtn").addEventListener("click", () => {
    const os = getActiveOS();
    const blob = new Blob([JSON.stringify(os, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${os.id || "mindset-os"}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Đã tải file JSON.");
  });

  /* Initial Boot */
  renderAll();
  updateOpenCodePreview();
  checkBackendHealth();
})();
