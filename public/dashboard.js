/* Mindset OS — Lovable-style AI Content Dashboard Engine
 * Lets user type a free-form prompt, calls Cloudflare Worker /api/compose (DeepSeek v4.1 Flash),
 * renders article markdown (with WYSIWYG tables), flashcards, Mindset OS 5-layer blueprint, and SEO metadata.
 * Supports saving into Mindset OS Studio, adding flashcards into the Flashcard deck, exporting HTML/MD/JSON,
 * and persistent history in localStorage.
 */
(function () {
  "use strict";

  var WORKER_URL = "https://brand-ai-gateway.brand-io-vn.workers.dev";
  var PIN_KEY = "mindset_ai_gateway_pin";
  var HISTORY_KEY = "mindset_dashboard_history_v1";
  var BLUEPRINTS_KEY = "mindset_os_studio_blueprints_v1";
  var PROGRESS_KEY = "mindset_os_studio_progress_v1";
  var FC_DECK_KEY = "mindset_flashcards_deck_v2";
  var FC_MASTERED_KEY = "mindset_flashcards_mastered_v2";
  var SEO_THEME_KEY = "mindset_seo_theme_v1";

  var state = {
    target: "article",
    tone: "thuc-chien-sac-ben",
    busy: false,
    abortController: null,
    currentResult: null,
    currentMeta: null,
    history: []
  };

  var TEMPLATES = [
    {
      tag: "Mindset OS 5 Lớp",
      tagCls: "",
      title: "Bóc tách 1 mục tiêu thành Mindset OS 5 lớp đầy đủ",
      desc: "Tạo trọn bộ Identity Kernel, 4 chặng 24h, 6 độc thoại, 5 kịch bản ma sát và giao thức 7 ngày.",
      target: "mindset_os",
      topic: "Người giao tiếp bình tĩnh khi bị phản bác",
      prompt: "Bóc tách mục tiêu 'Người giao tiếp bình tĩnh khi bị phản bác' thành bộ Mindset OS 5 lớp hoàn chỉnh. Bao gồm ma trận tái định khung Não mặc định vs Não làm chủ, 4 chặng hành trình 24h, 5 tình huống độc thoại nội tâm, 4 kịch bản tập dượt ma sát và lộ trình cài đặt 7 ngày. Kèm 2 flashcards tình huống ma sát trong công việc và 1 bảng tóm tắt nhanh."
    },
    {
      tag: "Bài viết + Bảng",
      tagCls: "green",
      title: "Bài viết thực chiến kèm bảng so sánh Não mặc định vs Não làm chủ",
      desc: "Sinh bài chuyên sâu 500-700 từ, bảng 3 cột WYSIWYG, 4 bước hành động và meta SEO.",
      target: "article",
      topic: "Cắt đứt vòng lặp thương lượng 5 phút nữa thôi khi chuông 4h sáng reo",
      prompt: "Viết bài viết thực chiến về cách cắt đứt vòng lặp thương lượng '5 phút nữa thôi' ngay khi chuông báo thức 4h sáng reo. Trình bày bảng Markdown 3 cột (Tình huống, Não mặc định, Não làm chủ) thật sắc bén, giải thích cơ chế Hyperbolic Discounting và Quán tính giấc ngủ, kèm 4 bước hành động làm được ngay từ 21h30 tối nay và 3 điểm mù tâm lý."
    },
    {
      tag: "Flashcards",
      tagCls: "amber",
      title: "Bộ 3 Flashcards ma sát độc lập tin nhắn",
      desc: "Sinh trực tiếp các thẻ 2 mặt (trigger, defaultBrain, mentalSwitch, microAction, identityLock).",
      target: "flashcards",
      topic: "Độc lập trước tin nhắn khi làm việc sâu",
      prompt: "Tạo gói nội dung gồm 1 bài ngắn hướng dẫn cách tách khỏi phản xạ chiều lòng khi có tin nhắn công việc lúc đang làm Deep Work, kèm 3 flashcards ma sát đầy đủ 2 mặt (mỗi thẻ có trigger, defaultBrain, mentalSwitch, microAction, identityLock, psychTerm, psychExplain) thuộc nhóm message và 3 mẹo thiết kế môi trường."
    }
  ];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function getPin() {
    try { return localStorage.getItem(PIN_KEY) || ""; } catch (e) { return ""; }
  }

  function showToast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(window.__dashToast);
    window.__dashToast = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }

  function showBanner(type, msg) {
    var el = document.getElementById("statusBanner");
    if (!el) return;
    if (!msg) {
      el.className = "status-banner";
      el.textContent = "";
      return;
    }
    el.className = "status-banner show " + type;
    el.textContent = msg;
  }

  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    try {
      localStorage.setItem(SEO_THEME_KEY, t);
      localStorage.setItem("mindset_os_theme_v1", t);
      localStorage.setItem("mindset_flashcards_theme_v2", t);
    } catch (e) {}
  }

  function slugify(text) {
    return String(text || "")
      .replace(/đ/g, "d").replace(/Đ/g, "D")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || ("ai-content-" + Date.now());
  }

  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      state.history = Array.isArray(arr) ? arr : [];
    } catch (e) {
      state.history = [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, 15)));
    } catch (e) {}
  }

  function renderHistory() {
    var el = document.getElementById("historyList");
    if (!el) return;
    if (!state.history.length) {
      el.innerHTML = '<div class="hist-empty">Chưa có bản nào được tạo</div>';
      return;
    }
    el.innerHTML = state.history.map(function (item, idx) {
      return '<div class="hist-item" data-idx="' + idx + '">' +
        '<span class="hist-item-title" title="' + esc(item.prompt) + '">' + esc(item.title || "Bản nội dung") + '</span>' +
        '<button type="button" class="hist-del" data-del="' + idx + '" aria-label="Xóa lịch sử">&#10005;</button>' +
        '</div>';
    }).join("");

    el.querySelectorAll(".hist-item").forEach(function (row) {
      row.addEventListener("click", function (ev) {
        if (ev.target && ev.target.getAttribute("data-del") !== null) return;
        var idx = Number(row.getAttribute("data-idx"));
        var item = state.history[idx];
        if (!item) return;
        state.currentResult = item.result;
        state.currentMeta = item.meta || null;
        document.getElementById("topicInput").value = item.topic || "";
        document.getElementById("promptInput").value = item.prompt || "";
        updatePromptCount();
        renderResult(item.result, item.meta || null);
        renderHistory();
      });
    });
    el.querySelectorAll(".hist-del").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var idx = Number(btn.getAttribute("data-del"));
        state.history.splice(idx, 1);
        saveHistory();
        renderHistory();
        showToast("Đã xóa khỏi lịch sử.");
      });
    });
  }

  function updatePromptCount() {
    var v = document.getElementById("promptInput").value || "";
    var el = document.getElementById("promptCount");
    if (el) el.textContent = v.length + " / 4000 ký tự";
  }

  function updateSideFcCount() {
    var el = document.getElementById("sideFcCount");
    if (!el) return;
    try {
      var saved = JSON.parse(localStorage.getItem(FC_DECK_KEY) || "null");
      el.textContent = Array.isArray(saved) && saved.length ? String(saved.length) : "18";
    } catch (e) {
      el.textContent = "18";
    }
  }

  function setBusy(busy) {
    state.busy = busy;
    var btn = document.getElementById("generateBtn");
    var lbl = document.getElementById("generateBtnLabel");
    var cancel = document.getElementById("cancelGenBtn");
    if (btn) btn.disabled = busy;
    if (cancel) cancel.style.display = busy ? "inline-flex" : "none";
    if (lbl) {
      if (busy) {
        lbl.innerHTML = '<span class="spinner" style="vertical-align:-2px; margin-right:6px;"></span>Đang đạo diễn nội dung...';
      } else {
        lbl.textContent = "Tạo nội dung bằng AI";
      }
    }
  }

  function renderArticleMarkdown(el, md) {
    if (!el) return;
    if (window.MINDSET_RICH_MD && typeof window.MINDSET_RICH_MD.render === "function") {
      el.innerHTML = window.MINDSET_RICH_MD.render(md || "");
    } else {
      el.textContent = md || "";
    }
  }

  function renderBlueprintPreview(el, bp) {
    if (!el) return;
    if (!bp) {
      el.innerHTML = '<p class="aim-p" style="color:var(--text-secondary);">Gói nội dung này không kèm Mindset OS 5 lớp. Chọn loại đầu ra <strong>Mindset OS 5 lớp</strong> hoặc <strong>Gói đầy đủ</strong> để AI sinh blueprint.</p>';
      return;
    }
    var html = [];
    html.push('<div class="aim-h2">' + esc(bp.title || bp.id || "Mindset OS 5 lớp") + '</div>');
    if (bp.badge) html.push('<div class="aim-p"><span class="tpl-tag">' + esc(bp.badge) + '</span></div>');
    if (bp.identity) html.push('<blockquote class="aim-quote">“' + esc(bp.identity) + '”</blockquote>');

    var reframes = Array.isArray(bp.reframes) ? bp.reframes : [];
    if (reframes.length) {
      html.push('<div class="aim-h3">Lớp 1 — Ma trận tái định khung</div>');
      html.push('<div class="aim-table-wrap"><table class="aim-table"><thead><tr><th>Trục / Não mặc định</th><th>Não làm chủ</th></tr></thead><tbody>');
      reframes.forEach(function (r) {
        html.push('<tr><td>' + esc(r.defaultView || "") + (r.term ? '<br><small><strong>' + esc(r.term) + '</strong>: ' + esc(r.termExplain || "") + '</small>' : '') + '</td><td>' + esc(r.masterView || "") + '</td></tr>');
      });
      html.push('</tbody></table></div>');
    }
    var principles = Array.isArray(bp.principles) ? bp.principles : [];
    if (principles.length) {
      html.push('<div class="aim-h3">Nguyên lý vận hành ngầm</div><ul class="aim-list">');
      principles.forEach(function (p) { html.push('<li><strong>' + esc(p.title || "") + ':</strong> ' + esc(p.desc || "") + '</li>'); });
      html.push('</ul>');
    }
    var stages = Array.isArray(bp.stages) ? bp.stages : [];
    if (stages.length) {
      html.push('<div class="aim-h3">Lớp 2 — Hành trình 4 chặng 24h</div><ul class="aim-list">');
      stages.forEach(function (s) {
        html.push('<li><strong>' + esc(s.step || "") + ' · ' + esc(s.name || "") + ' (' + esc(s.time || "") + '):</strong> ' + esc(s.summary || "") + (s.mentalSwitch ? ' <em>Chuyển mạch: ' + esc(s.mentalSwitch) + '</em>' : '') + '</li>');
      });
      html.push('</ul>');
    }
    var monos = Array.isArray(bp.monologues) ? bp.monologues : [];
    if (monos.length) {
      html.push('<div class="aim-h3">Lớp 3 — Độc thoại nội tâm (' + monos.length + ')</div><ul class="aim-list">');
      monos.forEach(function (m) { html.push('<li><strong>' + esc(m.trigger || "") + '</strong> → ' + esc(m.master || "") + '</li>'); });
      html.push('</ul>');
    }
    var sim = Array.isArray(bp.simulator) ? bp.simulator : [];
    if (sim.length) {
      html.push('<div class="aim-h3">Lớp 4 — Phòng tập dượt ma sát (' + sim.length + ')</div><ul class="aim-list">');
      sim.forEach(function (s) { html.push('<li>' + esc(s.scenario || "") + ' (' + ((s.options && s.options.length) || 0) + ' lựa chọn)</li>'); });
      html.push('</ul>');
    }
    var proto = Array.isArray(bp.protocol) ? bp.protocol : [];
    if (proto.length) {
      html.push('<div class="aim-h3">Lớp 5 — Giao thức 7 ngày</div><ul class="aim-list">');
      proto.forEach(function (d) { html.push('<li><strong>' + esc(d.day || "") + ' — ' + esc(d.title || "") + ':</strong> ' + esc(d.task || "") + '</li>'); });
      html.push('</ul>');
    }
    el.innerHTML = html.join("");
  }

  function buildStandaloneArticleHtml(res) {
    var bodyHtml = (window.MINDSET_RICH_MD && window.MINDSET_RICH_MD.render)
      ? window.MINDSET_RICH_MD.render(res.markdown || "")
      : "<pre>" + esc(res.markdown || "") + "</pre>";
    return '<!DOCTYPE html>\n<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(res.seoTitle || res.title || "Mindset OS Content") + '</title>' +
      '<meta name="description" content="' + esc(res.seoDescription || res.subtitle || "") + '">' +
      '<link rel="stylesheet" href="./seo-pages.css">' +
      '</head><body><main class="page-wrap"><article class="hero-card"><span class="eyebrow">' + esc(res.badge || "AI CONTENT") + '</span>' +
      '<h1>' + esc(res.title || "") + '</h1><p class="lead">' + esc(res.subtitle || "") + '</p></article>' +
      '<section class="card draft-html-body">' + bodyHtml + '</section>' +
      (Array.isArray(res.actionSteps) && res.actionSteps.length ? '<section class="card" style="margin-top:18px"><h2 style="margin-top:0">Hành động làm ngay</h2><ol>' + res.actionSteps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join("") + '</ol></section>' : '') +
      '</main></body></html>';
  }

  function renderResult(res, meta) {
    if (!res) return;
    document.getElementById("outputEmpty").style.display = "none";
    document.getElementById("outputResult").style.display = "block";

    document.getElementById("resBadge").textContent = res.badge || "AI CONTENT";
    document.getElementById("resTitle").textContent = res.title || "Nội dung Mindset OS";
    document.getElementById("resSub").textContent = res.subtitle || res.metaLine || "";
    var metaParts = [];
    if (meta && meta.model) metaParts.push(meta.model);
    if (meta && meta.provider) metaParts.push(meta.provider);
    if (meta && meta.durationMs) metaParts.push((meta.durationMs / 1000).toFixed(1) + "s");
    if (res.seoSlug) metaParts.push("/" + res.seoSlug);
    document.getElementById("resMeta").innerHTML = metaParts.map(function (m) { return "<span>" + esc(m) + "</span>"; }).join(" · ");

    // Article pane
    renderArticleMarkdown(document.getElementById("articlePreview"), res.markdown || "");

    // Flashcards pane & tab
    var fcs = Array.isArray(res.flashcards) ? res.flashcards : [];
    document.getElementById("rtabFcCount").textContent = String(fcs.length);
    var fcEl = document.getElementById("fcPreview");
    if (!fcs.length) {
      fcEl.innerHTML = '<div class="seo-field full" style="grid-column:1/-1; color:var(--text-secondary);">Gói này chưa có flashcards kèm theo. Hãy yêu cầu thêm flashcards trong prompt hoặc chọn mẫu Flashcards.</div>';
    } else {
      fcEl.innerHTML = fcs.map(function (c, i) {
        var catTxt = c.category === "gym" ? "Gym 4h" : (c.category === "message" ? "Tin nhắn" : "Phát triển");
        return '<article class="fc-mini"><div class="fc-top"><span>' + catTxt + ' · #' + (i + 1) + '</span><span>' + esc(c.psychTerm || "") + '</span></div>' +
          '<h4>' + esc(c.trigger || "") + '</h4>' +
          '<div class="fc-box-md" style="border-left:3px solid var(--red);"><strong>Độc thoại mặc định:</strong> ' + esc(c.defaultBrain || "") + '</div>' +
          '<div class="fc-box-md" style="border-left:3px solid var(--accent);"><strong>Câu chuyển mạch:</strong> ' + esc(c.mentalSwitch || "") + '</div>' +
          '<div class="fc-box-md" style="border-left:3px solid var(--green);"><strong>Hành động 30s:</strong> ' + esc(c.microAction || "") + '</div>' +
          (c.identityLock ? '<div style="font-size:12px; color:var(--text-secondary);"><strong>Neo bản sắc:</strong> ' + esc(c.identityLock) + '</div>' : '') +
          '</article>';
      }).join("");
    }

    // Mindset OS Blueprint pane
    renderBlueprintPreview(document.getElementById("bpPreview"), res.blueprint || null);

    // Raw markdown pane
    var mdText = res.markdown || "";
    document.getElementById("rawMdPreview").textContent = mdText;

    // SEO pane
    var safeSlug = res.seoSlug || slugify(res.title || "mindset-os");
    var kws = Array.isArray(res.seoKeywords) ? res.seoKeywords : [];
    document.getElementById("seoPreview").innerHTML =
      '<div class="seo-field"><div class="k">Tiêu đề SEO</div><div class="v">' + esc(res.seoTitle || res.title || "") + '</div></div>' +
      '<div class="seo-field"><div class="k">Slug đường dẫn</div><div class="v"><code>/tin-tuc/' + esc(safeSlug) + '/</code></div></div>' +
      '<div class="seo-field full"><div class="k">Meta Description</div><div class="v">' + esc(res.seoDescription || res.subtitle || "") + '</div></div>' +
      '<div class="seo-field full"><div class="k">Từ khóa SEO</div><div class="v">' + (kws.length ? kws.map(function (k) { return '<span class="tpl-tag" style="margin-right:6px;">' + esc(k) + '</span>'; }).join("") : "—") + '</div></div>';

    // Action buttons visibility
    document.getElementById("saveBlueprintBtn").style.display = res.blueprint ? "inline-flex" : "none";
    document.getElementById("saveFlashcardsBtn").style.display = fcs.length ? "inline-flex" : "none";
  }

  function saveBlueprintToSuite(bp) {
    if (!bp) return false;
    var id = bp.id || slugify(bp.title || "mindset-os-ai");
    var clean = {
      id: id,
      title: bp.title || "Mindset OS AI",
      badge: bp.badge || "AI Composer",
      identity: bp.identity || "Tôi là người tự xây hệ điều hành tư duy mỗi ngày.",
      reframes: Array.isArray(bp.reframes) ? bp.reframes : [],
      principles: Array.isArray(bp.principles) ? bp.principles : [],
      stages: Array.isArray(bp.stages) ? bp.stages : [],
      monologues: Array.isArray(bp.monologues) ? bp.monologues : [],
      simulator: Array.isArray(bp.simulator) ? bp.simulator : [],
      protocol: Array.isArray(bp.protocol) ? bp.protocol : []
    };
    if (clean.stages.length < 2 || clean.reframes.length === 0) {
      showToast("Blueprint thiếu trường bắt buộc (stages >= 2, reframes >= 1).");
      return false;
    }
    try {
      var saved = JSON.parse(localStorage.getItem(BLUEPRINTS_KEY) || "null");
      var list = Array.isArray(saved) ? saved : [];
      var idx = list.findIndex(function (b) { return b && b.id === clean.id; });
      if (idx >= 0) list[idx] = clean; else list.push(clean);
      localStorage.setItem(BLUEPRINTS_KEY, JSON.stringify(list));
      showToast("Đã lưu bộ '" + clean.title + "' vào Mindset OS Studio!");
      return true;
    } catch (e) {
      showToast("Không thể lưu vào localStorage.");
      return false;
    }
  }

  function saveFlashcardsToSuite(fcs) {
    if (!Array.isArray(fcs) || !fcs.length) return false;
    try {
      var saved = JSON.parse(localStorage.getItem(FC_DECK_KEY) || "null");
      var list = Array.isArray(saved) && saved.length ? saved : [];
      if (!list.length) {
        showToast("Hãy mở trang Flashcards 1 lần trước để khởi tạo bộ 18 thẻ gốc.");
        return false;
      }
      var existing = new Set(list.map(function (c) { return c && c.id; }));
      var added = 0;
      fcs.forEach(function (c, i) {
        var cardId = (c.id && !existing.has(c.id)) ? c.id : ("dash-" + Date.now() + "-" + (i + 1));
        var clean = {
          id: cardId,
          category: ["gym", "message", "growth"].indexOf(c.category) >= 0 ? c.category : "growth",
          trigger: c.trigger || "Tình huống ma sát",
          defaultBrain: c.defaultBrain || "Nghỉ một hôm cũng không sao.",
          mentalSwitch: c.mentalSwitch || "Không đàm phán — thực thi ngay bước nhỏ nhất.",
          microAction: c.microAction || "Làm hành động 30 giây ngay lập tức.",
          identityLock: c.identityLock || "Tôi là người giữ lời hứa với chính mình.",
          psychTerm: c.psychTerm || "Tái định khung nhận thức",
          psychExplain: c.psychExplain || "Đổi cách hiểu tình huống để giảm ma sát nội tâm."
        };
        list.push(clean);
        existing.add(clean.id);
        added++;
      });
      localStorage.setItem(FC_DECK_KEY, JSON.stringify(list));
      updateSideFcCount();
      showToast("Đã thêm " + added + " thẻ mới vào bộ Flashcards!");
      return true;
    } catch (e) {
      showToast("Không thể lưu flashcards vào trình duyệt.");
      return false;
    }
  }

  function pushHistory(res) {
    var item = {
      id: Date.now(),
      title: res.title || "Bản nội dung",
      topic: document.getElementById("topicInput").value.trim(),
      prompt: document.getElementById("promptInput").value.trim(),
      createdAt: new Date().toISOString(),
      result: res,
      meta: state.currentMeta
    };
    state.history.unshift(item);
    state.history = state.history.slice(0, 15);
    saveHistory();
    renderHistory();
  }

  async function runCompose() {
    if (state.busy) return;
    var prompt = document.getElementById("promptInput").value.trim();
    if (!prompt) {
      showBanner("err", "Vui lòng nhập prompt yêu cầu nội dung trước khi tạo.");
      document.getElementById("promptInput").focus();
      return;
    }
    var topic = document.getElementById("topicInput").value.trim();

    setBusy(true);
    showBanner("info", "Đang gọi Cloudflare Worker (DeepSeek v4.1 Flash) để đạo diễn nội dung...");
    var startAt = Date.now();
    var timer = setInterval(function () {
      var sec = Math.floor((Date.now() - startAt) / 1000);
      showBanner("info", "Đang đạo diễn nội dung... " + sec + "s (bài viết + bảng + flashcards + SEO)");
    }, 1000);

    state.abortController = new AbortController();
    try {
      var headers = { "Content-Type": "application/json" };
      var pin = getPin();
      if (pin) headers["X-Gateway-Pin"] = pin;

      var resp = await fetch(WORKER_URL + "/api/compose", {
        method: "POST",
        headers: headers,
        body: JSON.stringify({
          prompt: prompt,
          topic: topic,
          target: state.target,
          tone: state.tone
        }),
        signal: state.abortController.signal
      });

      var data = await resp.json().catch(function () { return null; });
      if (!resp.ok || !data || !data.ok) {
        throw new Error((data && data.error) || ("HTTP " + resp.status));
      }

      var res = data.result || {
        title: topic || "Nội dung Mindset OS",
        subtitle: "",
        badge: "AI CONTENT",
        markdown: data.rawMarkdown || "",
        actionSteps: [],
        tips: [],
        flashcards: [],
        blueprint: null,
        seoTitle: topic || "Nội dung Mindset OS",
        seoDescription: "",
        seoSlug: slugify(topic || "mindset-os-content"),
        seoKeywords: []
      };
      // If fallbackMarkdown was returned
      if (data.rawMarkdown && !res.markdown) res.markdown = data.rawMarkdown;
      if (!res.markdown && data.rawMarkdown) res.markdown = data.rawMarkdown;

      state.currentResult = res;
      state.currentMeta = data.meta || null;
      renderResult(res, data.meta || null);
      pushHistory(res);

      var dur = data.meta && data.meta.durationMs ? (data.meta.durationMs / 1000).toFixed(1) : ((Date.now() - startAt) / 1000).toFixed(1);
      showBanner("ok", 'Đã đạo diễn xong "' + (res.title || "Nội dung") + '" trong ' + dur + 's. Có thể lưu vào Mindset OS / Flashcards hoặc tải HTML/Markdown.');
      showToast("Đã tạo xong nội dung!");
    } catch (err) {
      if (err && err.name === "AbortError") {
        showBanner("info", "Đã hủy yêu cầu tạo nội dung.");
      } else {
        showBanner("err", "Lỗi tạo nội dung: " + (err && err.message ? err.message : "Không xác định"));
      }
    } finally {
      clearInterval(timer);
      setBusy(false);
      state.abortController = null;
    }
  }

  function renderTemplates() {
    var grid = document.getElementById("templatesGrid");
    if (!grid) return;
    grid.innerHTML = TEMPLATES.map(function (t, i) {
      return '<button type="button" class="tpl-card" data-tpl="' + i + '">' +
        '<span class="tpl-tag ' + esc(t.tagCls || "") + '">' + esc(t.tag) + '</span>' +
        '<span class="tpl-title">' + esc(t.title) + '</span>' +
        '<span class="tpl-desc">' + esc(t.desc) + '</span>' +
        '</button>';
    }).join("");
    grid.querySelectorAll(".tpl-card").forEach(function (card) {
      card.addEventListener("click", function () {
        var t = TEMPLATES[Number(card.getAttribute("data-tpl"))];
        if (!t) return;
        setTarget(t.target);
        document.getElementById("topicInput").value = t.topic || "";
        document.getElementById("promptInput").value = t.prompt || "";
        updatePromptCount();
        showToast("Đã nạp mẫu: " + t.title);
        document.getElementById("promptInput").focus();
      });
    });
  }

  function setTarget(target) {
    state.target = target;
    document.querySelectorAll("#targetSeg .seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-target") === target);
    });
  }

  async function checkWorkerHealth() {
    try {
      var r = await fetch(WORKER_URL + "/api/health", { cache: "no-store" });
      var j = await r.json();
      var ok = Boolean(j && j.ok && j.hasApiKey);
      document.getElementById("apiDot").className = ok ? "dot" : "dot warn";
      document.getElementById("composerDot").className = ok ? "dot" : "dot warn";
      var txt = ok
        ? ("Cloudflare Worker · " + (j.model || "deepseek-v4.1-flash"))
        : "Worker chưa nạp OPENCODE_API_KEY";
      document.getElementById("apiStatusShort").textContent = ok ? "Worker 24/7 sẵn sàng" : "Thiếu khóa API Worker";
      document.getElementById("composerStatus").textContent = txt;
    } catch (e) {
      document.getElementById("apiDot").className = "dot warn";
      document.getElementById("composerDot").className = "dot warn";
      document.getElementById("apiStatusShort").textContent = "Mất kết nối Cloudflare Worker";
      document.getElementById("composerStatus").textContent = "Mất kết nối Worker";
    }
  }

  function switchResultPane(paneId) {
    document.querySelectorAll(".rtab").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-pane") === paneId);
    });
    document.querySelectorAll(".rtab-pane").forEach(function (p) {
      p.classList.toggle("active", p.id === paneId);
    });
  }

  function init() {
    // Theme
    var savedTheme = "light";
    try { savedTheme = localStorage.getItem(SEO_THEME_KEY) || localStorage.getItem("mindset_os_theme_v1") || "light"; } catch (e) {}
    applyTheme(savedTheme);
    document.getElementById("themeToggle").addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });

    // Target segment
    document.querySelectorAll("#targetSeg .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { setTarget(btn.getAttribute("data-target")); });
    });
    // Tone segment
    document.querySelectorAll("#toneSeg .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.tone = btn.getAttribute("data-tone");
        document.querySelectorAll("#toneSeg .seg-btn").forEach(function (b) { b.classList.toggle("active", b === btn); });
      });
    });

    // Prompt count & quick append chips
    var promptEl = document.getElementById("promptInput");
    promptEl.addEventListener("input", updatePromptCount);
    document.querySelectorAll(".chip[data-append]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        promptEl.value = (promptEl.value || "") + chip.getAttribute("data-append");
        updatePromptCount();
        promptEl.focus();
      });
    });

    document.getElementById("clearPromptBtn").addEventListener("click", function () {
      document.getElementById("topicInput").value = "";
      promptEl.value = "";
      updatePromptCount();
      showBanner("", "");
      promptEl.focus();
    });

    document.getElementById("generateBtn").addEventListener("click", runCompose);
    document.getElementById("cancelGenBtn").addEventListener("click", function () {
      if (state.abortController) state.abortController.abort();
    });
    promptEl.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runCompose();
      }
    });

    // Result tabs
    document.querySelectorAll(".rtab").forEach(function (btn) {
      btn.addEventListener("click", function () { switchResultPane(btn.getAttribute("data-pane")); });
    });

    // Save to Suite
    document.getElementById("saveBlueprintBtn").addEventListener("click", function () {
      if (!state.currentResult || !state.currentResult.blueprint) return;
      saveBlueprintToSuite(state.currentResult.blueprint);
    });
    document.getElementById("saveFlashcardsBtn").addEventListener("click", function () {
      if (!state.currentResult || !state.currentResult.flashcards) return;
      saveFlashcardsToSuite(state.currentResult.flashcards);
    });

    // Preview full article modal
    document.getElementById("previewPageBtn").addEventListener("click", function () {
      var res = state.currentResult;
      if (!res) return;
      var wrap = document.getElementById("previewModalBody");
      var html = '<div style="background:var(--bg-surface-2);border:1px solid var(--border);border-radius:18px;padding:22px 24px;line-height:1.65">' +
        '<span class="tpl-tag">' + esc(res.badge || "AI CONTENT") + '</span>' +
        '<h1 style="margin:10px 0 6px;font-size:1.55rem;letter-spacing:-0.025em">' + esc(res.title || "") + '</h1>' +
        (res.subtitle ? '<p style="margin:0 0 16px;color:var(--text-secondary)">' + esc(res.subtitle) + '</p>' : '') +
        '<div id="modalArticleBody" class="draft-preview" style="padding:0;border:none;background:transparent"></div>' +
        (Array.isArray(res.actionSteps) && res.actionSteps.length ? '<h3 style="margin:18px 0 8px">Hành động làm ngay</h3><ol style="padding-left:20px">' + res.actionSteps.map(function (s) { return '<li style="margin:4px 0">' + esc(s) + '</li>'; }).join("") + '</ol>' : '') +
        (Array.isArray(res.tips) && res.tips.length ? '<h3 style="margin:16px 0 8px">Điểm mù &amp; Lưu ý</h3><ul style="padding-left:20px">' + res.tips.map(function (s) { return '<li style="margin:4px 0">' + esc(s) + '</li>'; }).join("") + '</ul>' : '') +
        '</div>';
      wrap.innerHTML = html;
      renderArticleMarkdown(document.getElementById("modalArticleBody"), res.markdown || "");
      document.getElementById("previewModal").classList.add("open");
    });
    document.getElementById("closePreviewBtn").addEventListener("click", function () {
      document.getElementById("previewModal").classList.remove("open");
    });
    document.getElementById("previewModal").addEventListener("click", function (e) {
      if (e.target === this) this.classList.remove("open");
    });

    // Downloads & copy
    document.getElementById("downloadHtmlBtn").addEventListener("click", function () {
      var res = state.currentResult;
      if (!res) return;
      var html = buildStandaloneArticleHtml(res);
      var blob = new Blob([html], { type: "text/html;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (res.seoSlug || slugify(res.title)) + ".html";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Đã tải file HTML tĩnh.");
    });
    document.getElementById("downloadMdBtn").addEventListener("click", function () {
      var res = state.currentResult;
      if (!res) return;
      var md = "# " + (res.title || "") + "\n\n" + (res.subtitle ? "_" + res.subtitle + "_\n\n" : "") + (res.markdown || "");
      var blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (res.seoSlug || slugify(res.title)) + ".md";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Đã tải file Markdown.");
    });
    document.getElementById("copyMdBtn").addEventListener("click", async function () {
      var res = state.currentResult;
      if (!res) return;
      var md = "# " + (res.title || "") + "\n\n" + (res.markdown || "");
      try {
        await navigator.clipboard.writeText(md);
        showToast("Đã sao chép Markdown vào bộ nhớ tạm.");
      } catch (e) {
        showToast("Không thể sao chép tự động.");
      }
    });
    document.getElementById("exportOneBtn").addEventListener("click", function () {
      var res = state.currentResult;
      if (!res) return;
      var blob = new Blob([JSON.stringify(res, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (res.seoSlug || "mindset-os-content") + ".json";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Đã xuất gói JSON.");
    });
    document.getElementById("exportJsonBtn").addEventListener("click", function () {
      var payload = {
        exportedAt: new Date().toISOString(),
        currentResult: state.currentResult,
        historyCount: state.history.length
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mindset-dashboard-export.json";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Đã xuất dữ liệu Dashboard.");
    });

    // Import JSON modal
    document.getElementById("importJsonBtn").addEventListener("click", function () {
      document.getElementById("importModal").classList.add("open");
      document.getElementById("importArea").focus();
    });
    document.getElementById("closeImportBtn").addEventListener("click", function () {
      document.getElementById("importModal").classList.remove("open");
    });
    document.getElementById("cancelImportBtn").addEventListener("click", function () {
      document.getElementById("importModal").classList.remove("open");
    });
    document.getElementById("confirmImportBtn").addEventListener("click", function () {
      var raw = document.getElementById("importArea").value.trim();
      if (!raw) return showToast("Vui lòng dán JSON trước.");
      try {
        var parsed = JSON.parse(raw);
        var res;
        if (parsed.currentResult) {
          res = parsed.currentResult;
        } else if (parsed.worldview && parsed.journey) {
          res = {
            title: parsed.meta && parsed.meta.name ? parsed.meta.name : "Mindset OS Blueprint",
            subtitle: parsed.worldview.identityStatement || "",
            badge: "IMPORTED BLUEPRINT",
            markdown: "### Bản sắc lõi\n" + (parsed.worldview.identityStatement || ""),
            actionSteps: [],
            tips: [],
            flashcards: [],
            blueprint: parsed,
            seoTitle: parsed.meta && parsed.meta.name ? parsed.meta.name : "Mindset OS",
            seoDescription: parsed.worldview.identityStatement || "",
            seoSlug: slugify(parsed.meta && parsed.meta.name ? parsed.meta.name : "mindset-os"),
            seoKeywords: []
          };
        } else {
          res = parsed;
        }
        state.currentResult = res;
        state.currentMeta = { provider: "imported", model: "json" };
        renderResult(res, state.currentMeta);
        document.getElementById("importModal").classList.remove("open");
        showToast("Đã nạp nội dung từ JSON.");
      } catch (e) {
        showToast("JSON không hợp lệ: " + e.message);
      }
    });

    // Render initial data
    renderTemplates();
    loadHistory();
    renderHistory();
    updatePromptCount();
    updateSideFcCount();
    checkWorkerHealth();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
