/* Mindset OS — Shared Contextual AI Mini Assistant & PWA Registration */
(function () {
  "use strict";

  // 1. Register PWA Service Worker when supported
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  const PROXY_KEY = "mindset_ai_proxy_url";
  const PIN_KEY = "mindset_ai_gateway_pin";
  const DEFAULT_WORKER_URL = "https://brand-ai-gateway.brand-io-vn.workers.dev";
  const PAGE_META = detectPageMeta();

  function detectPageMeta() {
    const path = (location.pathname || "").toLowerCase();
    if (path.includes("dashboard")) return { pageType: "AI Dashboard", title: "Mindset OS AI Dashboard", file: "dashboard.html" };
    if (path.includes("mindset-flashcards")) return { pageType: "Flashcards 3D", title: "Mindset OS Flashcards", file: "mindset-flashcards.html" };
    if (path.includes("mindset-os")) return { pageType: "Mindset OS 5 Phân Hệ", title: "Mindset OS", file: "mindset-os.html" };
    if (path.includes("studio")) return { pageType: "AI Studio", title: "Mindset OS Studio", file: "studio.html" };
    return { pageType: "Trang Chủ Suite", title: "Mindset OS Suite", file: "index.html" };
  }

  function getSavedProxyUrl() {
    try {
      const v = localStorage.getItem(PROXY_KEY);
      return v ? v.replace(/\/+$/, "") : "";
    } catch {
      return "";
    }
  }

  function getSavedGatewayPin() {
    try {
      return localStorage.getItem(PIN_KEY) || "";
    } catch {
      return "";
    }
  }

  function isLocalHost() {
    return location.hostname === "127.0.0.1" || location.hostname === "localhost";
  }

  let resolvedApiBase = null;
  async function resolveApiBase(force = false) {
    if (resolvedApiBase && !force) return resolvedApiBase;

    if (isLocalHost()) {
      try {
        const r = await fetch("/api/health", { cache: "no-store" });
        if (r.ok) {
          resolvedApiBase = "";
          return resolvedApiBase;
        }
      } catch {}
    }

    const saved = getSavedProxyUrl();
    const candidates = [];
    if (saved) candidates.push(saved);
    if (!candidates.includes(DEFAULT_WORKER_URL)) {
      candidates.push(DEFAULT_WORKER_URL);
    }

    for (const base of candidates) {
      try {
        const r = await fetch(base + "/api/health", { cache: "no-store" });
        if (r.ok) {
          const j = await r.json();
          if (j && j.ok) {
            resolvedApiBase = base;
            return base;
          }
        }
      } catch {}
    }

    resolvedApiBase = saved || DEFAULT_WORKER_URL;
    return resolvedApiBase;
  }

  function scrubSecrets(text) {
    return String(text || "")
      .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "[REDACTED]")
      .replace(/\bsk-[A-Za-z0-9_-]{12,}/g, "[REDACTED]")
      .replace(/\bgh[po]_[A-Za-z0-9_]{12,}/g, "[REDACTED]");
  }

  function extractPageContext() {
    let container = null;
    let activeSection = PAGE_META.pageType;

    if (PAGE_META.file === "mindset-flashcards.html") {
      const fsActive = document.querySelector("#focusStage.active, #focusModeOverlay:not(.hidden) #fsCardContainer");
      const normal = document.querySelector("#normalCardContainer [data-flip], #normalCardContainer");
      container = (fsActive && fsActive.offsetParent !== null ? fsActive : normal) || document.querySelector("main");
      const counter = document.getElementById("deckCounter");
      const filterActive = document.querySelector("#filterBar .segment-btn.active");
      activeSection = (filterActive ? filterActive.textContent.trim() + " · " : "") + (counter ? "Thẻ " + counter.textContent.trim() : "Flashcards 3D");
    } else if (PAGE_META.file === "mindset-os.html") {
      const activeTabBtn = document.querySelector("nav.segmented-wrapper .segment-btn.active");
      container = document.querySelector(".tab-panel.active") || document.querySelector("main");
      if (activeTabBtn) activeSection = activeTabBtn.textContent.trim();
    } else if (PAGE_META.file === "studio.html") {
      const activeViewBtn = document.querySelector("#viewTabs .seg-btn.active");
      const activeOs = document.querySelector("#osSwitcher .os-tab.active, #osSwitcher .active");
      container = document.querySelector("main");
      activeSection = [activeOs ? activeOs.textContent.trim() : "", activeViewBtn ? activeViewBtn.textContent.trim() : "Studio"].filter(Boolean).join(" · ") || "Studio";
    } else {
      container = document.querySelector("main");
      activeSection = "Trang chủ kết nối";
    }

    let text = "";
    if (container) {
      const clone = container.cloneNode(true);
      clone.querySelectorAll("script, style, noscript, nav, footer, #ai-mini-root, [aria-hidden='true']").forEach((el) => el.remove());
      text = (clone.innerText || clone.textContent || "").replace(/\s+/g, " ").trim();
    }

    return {
      title: document.title || PAGE_META.title,
      pageType: PAGE_META.pageType,
      activeSection: activeSection || PAGE_META.pageType,
      url: location.href,
      text: scrubSecrets(text).slice(0, 4200)
    };
  }

  const QUICK_CHIPS = [
    "Tóm tắt ý chính & rút ra 1 bước hành động ngay",
    "Phân tích bẫy tâm lý / điểm mù ở mục đang xem",
    "Cho ví dụ thực chiến để áp dụng hôm nay"
  ];

  function buildUI() {
    const root = document.createElement("div");
    root.id = "ai-mini-root";
    root.innerHTML =
      '<div class="aim-panel" id="aimPanel" role="dialog" aria-label="Trợ lý AI Mini">' +
        '<div class="aim-head">' +
          '<div>' +
            '<div class="aim-head-title">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.7L18.6 9.6l-4.7 1.9L12 16.2l-1.9-4.7-4.7-1.9 4.7-1.9L12 3z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z"/></svg>' +
              '<span>AI Mini</span>' +
              '<span class="aim-head-sub" id="aimStatusLabel">DeepSeek v4.1 Flash</span>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:2px;align-items:center;">' +
            '<button class="aim-icon-btn" id="aimSettingsBtn" title="Cài đặt Proxy URL" aria-label="Cài đặt Proxy">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' +
            '</button>' +
            '<button class="aim-icon-btn" id="aimCloseBtn" title="Đóng" aria-label="Đóng">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="aim-settings" id="aimSettings">' +
          '<div>Cloudflare Worker URL (mặc định dùng chung cho *.brand.io.vn):</div>' +
          '<div class="aim-settings-row">' +
            '<input id="aimProxyInput" type="url" placeholder="https://brand-ai-gateway.brand-io-vn.workers.dev" />' +
            '<button id="aimProxySave" type="button">Lưu</button>' +
          '</div>' +
          '<div style="margin-top:6px;">Mã PIN Gateway (nếu có bật biến GATEWAY_PIN):</div>' +
          '<div class="aim-settings-row">' +
            '<input id="aimPinInput" type="password" placeholder="Để trống nếu không dùng PIN" />' +
            '<button id="aimPinSave" type="button">Lưu PIN</button>' +
          '</div>' +
        '</div>' +
        '<div class="aim-context-pill" id="aimContextPill">Ngữ cảnh: <strong>Đang đọc trang...</strong></div>' +
        '<div class="aim-messages" id="aimMessages">' +
          '<div class="aim-msg assistant">Hỏi nhanh bất cứ điều gì về nội dung đang mở trên trang này. Trợ lý đọc đúng phân hệ/thẻ hiện tại để trả lời sát thực chiến.</div>' +
        '</div>' +
        '<div class="aim-chips" id="aimChips"></div>' +
        '<form class="aim-form" id="aimForm">' +
          '<input class="aim-input" id="aimInput" type="text" autocomplete="off" placeholder="Hỏi về nội dung đang xem..." maxlength="1000" />' +
          '<button class="aim-send" id="aimSend" type="submit">Gửi</button>' +
        '</form>' +
      '</div>' +
      '<button class="aim-fab" id="aimFab" type="button" aria-label="Mở Trợ lý AI Mini">' +
        '<span class="aim-fab-dot" id="aimDot"></span>' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.7L18.6 9.6l-4.7 1.9L12 16.2l-1.9-4.7-4.7-1.9 4.7-1.9L12 3z"/></svg>' +
        '<span class="aim-fab-label">AI Mini</span>' +
      '</button>';

    document.body.appendChild(root);

    const panel = root.querySelector("#aimPanel");
    const fab = root.querySelector("#aimFab");
    const closeBtn = root.querySelector("#aimCloseBtn");
    const settingsBtn = root.querySelector("#aimSettingsBtn");
    const settingsBox = root.querySelector("#aimSettings");
    const proxyInput = root.querySelector("#aimProxyInput");
    const proxySave = root.querySelector("#aimProxySave");
    const pinInput = root.querySelector("#aimPinInput");
    const pinSave = root.querySelector("#aimPinSave");
    const contextPill = root.querySelector("#aimContextPill");
    const messagesEl = root.querySelector("#aimMessages");
    const chipsEl = root.querySelector("#aimChips");
    const form = root.querySelector("#aimForm");
    const input = root.querySelector("#aimInput");
    const sendBtn = root.querySelector("#aimSend");
    const statusLabel = root.querySelector("#aimStatusLabel");
    const dot = root.querySelector("#aimDot");

    const history = [];
    let busy = false;

    function refreshContextLabel() {
      const ctx = extractPageContext();
      contextPill.innerHTML = "Ngữ cảnh: <strong>" + esc(ctx.activeSection || ctx.pageType) + "</strong>";
    }

    function esc(s) {
      return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function renderMessageBody(el, text) {
      if (window.MINDSET_RICH_MD && typeof window.MINDSET_RICH_MD.render === "function") {
        var html = window.MINDSET_RICH_MD.render(text);
        if (html) {
          el.classList.add("rich");
          el.innerHTML = html;
          return;
        }
      }
      el.classList.remove("rich");
      el.textContent = text;
    }

    function appendMsg(role, text) {
      const div = document.createElement("div");
      div.className = "aim-msg " + role;
      if (role === "assistant") {
        renderMessageBody(div, text);
      } else {
        div.textContent = text;
      }
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return div;
    }

    function appendMeta(text) {
      const div = document.createElement("div");
      div.className = "aim-msg meta";
      div.textContent = text;
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    // Quick chips
    chipsEl.innerHTML = QUICK_CHIPS.map((q) => '<button type="button" class="aim-chip">' + esc(q) + "</button>").join("");
    chipsEl.querySelectorAll(".aim-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        input.value = btn.textContent;
        form.dispatchEvent(new Event("submit", { cancelable: true }));
      });
    });

    async function checkHealth() {
      const base = await resolveApiBase(true);
      if (base === "__offline__" || base === null || base === undefined) {
        dot.classList.add("offline");
        statusLabel.textContent = "Chưa nối proxy (bấm bánh răng)";
        return;
      }
      try {
        const r = await fetch(base + "/api/health", { cache: "no-store" });
        if (r.ok) {
          const j = await r.json();
          if (j.provider === "cloudflare-worker" && j.hasApiKey === false) {
            dot.classList.add("offline");
            statusLabel.textContent = "Worker đã bật · cần nạp OPENCODE_API_KEY";
            return;
          }
          dot.classList.remove("offline");
          statusLabel.textContent = (j.provider === "cloudflare-worker" ? "Cloudflare Worker" : "OpenCode Go") + " · " + (j.model || "deepseek-v4.1-flash") + (j.pinRequired ? " · PIN" : "");
          return;
        }
      } catch {}
      dot.classList.add("offline");
      statusLabel.textContent = "Mất kết nối proxy";
    }

    function toggleOpen(next) {
      const open = typeof next === "boolean" ? next : !panel.classList.contains("open");
      panel.classList.toggle("open", open);
      if (open) {
        refreshContextLabel();
        checkHealth();
        setTimeout(() => input.focus(), 80);
      }
    }

    fab.addEventListener("click", () => toggleOpen());
    closeBtn.addEventListener("click", () => toggleOpen(false));
    settingsBtn.addEventListener("click", () => {
      settingsBox.classList.toggle("open");
      proxyInput.value = getSavedProxyUrl();
      pinInput.value = getSavedGatewayPin();
    });
    proxySave.addEventListener("click", async () => {
      const val = proxyInput.value.trim().replace(/\/+$/, "");
      try {
        if (val) localStorage.setItem(PROXY_KEY, val);
        else localStorage.removeItem(PROXY_KEY);
      } catch {}
      settingsBox.classList.remove("open");
      resolvedApiBase = null;
      await checkHealth();
      appendMeta("Đã cập nhật Proxy URL.");
    });
    pinSave.addEventListener("click", async () => {
      const pin = pinInput.value.trim();
      try {
        if (pin) localStorage.setItem(PIN_KEY, pin);
        else localStorage.removeItem(PIN_KEY);
      } catch {}
      settingsBox.classList.remove("open");
      appendMeta(pin ? "Đã lưu mã PIN Gateway." : "Đã xóa mã PIN Gateway.");
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && panel.classList.contains("open")) toggleOpen(false);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const question = input.value.trim();
      if (!question) return;

      appendMsg("user", question);
      history.push({ role: "user", content: question });
      input.value = "";
      busy = true;
      sendBtn.disabled = true;
      const loadingMsg = appendMsg("assistant", "Đang suy nghĩ theo ngữ cảnh trang...");

      try {
        const base = await resolveApiBase();
        if (base === "__offline__" || base === null || base === undefined) {
          throw new Error("Chưa kết nối máy chủ AI (Local :3456 hoặc Cloudflare Worker). Bấm biểu tượng cài đặt để dán Proxy URL.");
        }
        const ctx = extractPageContext();
        refreshContextLabel();
        const headers = { "Content-Type": "application/json" };
        const pin = getSavedGatewayPin();
        if (pin) headers["X-Gateway-Pin"] = pin;
        const resp = await fetch(base + "/api/ask", {
          method: "POST",
          headers,
          body: JSON.stringify({
            appId: PAGE_META.file,
            question,
            pageContext: ctx,
            history: history.slice(-6)
          })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || "HTTP " + resp.status);
        }
        renderMessageBody(loadingMsg, data.answer);
        history.push({ role: "assistant", content: data.answer });
        const meta = data.meta || {};
        appendMeta((meta.provider || "opencode-go") + " · " + (meta.model || "deepseek-v4.1-flash") + (meta.durationMs ? " · " + (meta.durationMs / 1000).toFixed(1) + "s" : ""));
      } catch (err) {
        loadingMsg.classList.remove("rich");
        loadingMsg.textContent = "Lỗi: " + (err && err.message ? err.message : "Không thể kết nối AI Mini.");
      } finally {
        busy = false;
        sendBtn.disabled = false;
        messagesEl.scrollTop = messagesEl.scrollHeight;
      }
    });

    // Refresh context pill periodically if user navigates tabs/cards
    setInterval(() => {
      if (panel.classList.contains("open")) refreshContextLabel();
    }, 1500);

    checkHealth();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buildUI);
  } else {
    buildUI();
  }
})();
