/* Mindset OS — Lovable-style AI Content Dashboard Engine v2
 * Landing composer with live background prompt + dark gallery with filter pills + full-screen project workspace.
 * Calls Cloudflare Worker /api/compose (OpenCode Go · DeepSeek v4.1 Flash).
 */
(function () {
  "use strict";

  var WORKER_URL = "https://brand-ai-gateway.brand-io-vn.workers.dev";
  var PIN_KEY = "mindset_ai_gateway_pin";
  var USER_PROJECTS_KEY = "mindset_dashboard_projects_v1";
  var PUBLISHED_KEY = "mindset_dashboard_published_v1";

  var BLUEPRINTS_KEY = "mindset_os_studio_blueprints_v1";
  var FC_DECK_KEY = "mindset_flashcards_deck_v2";
  var CUSTOM_TC_KEY = "mindset_thinking_cards_custom_v1";
  var OS_PAGE_BP_KEY = "mindset_os_custom_blueprint_v1";

  var state = {
    target: "article",
    tone: "thuc-chien-sac-ben",
    recTone: "thuc-chien-sac-ben",
    filter: "recent",
    search: "",
    busy: false,
    abortController: null,
    currentResult: null,
    currentMeta: null,
    currentItemId: null,
    mode: "recent",
    userProjects: [],
    publishedIds: {}
  };

  var TONE_ROTATION = [
    { id: "thuc-chien-sac-ben", label: "Thực chiến sắc bén" },
    { id: "khoa-hoc-de-hieu", label: "Khoa học dễ hiểu" },
    { id: "cuon-hut-ke-chuyen", label: "Cuốn hút kể chuyện" }
  ];

  var TEMPLATES = [
    {
      target: "mindset_os",
      topic: "Người giao tiếp bình tĩnh khi bị phản bác",
      prompt: "Bóc tách mục tiêu 'Người giao tiếp bình tĩnh khi bị phản bác' thành bộ Mindset OS 5 lớp hoàn chỉnh. Bao gồm ma trận tái định khung Não mặc định vs Não làm chủ, 4 chặng hành trình 24h, 5 tình huống độc thoại nội tâm, 4 kịch bản tập dượt ma sát và lộ trình cài đặt 7 ngày. Kèm 2 flashcards tình huống ma sát trong công việc và 1 bảng tóm tắt nhanh."
    },
    {
      target: "article",
      topic: "Cắt đứt vòng lặp thương lượng 5 phút nữa thôi khi chuông 4h sáng reo",
      prompt: "Viết bài viết thực chiến về cách cắt đứt vòng lặp thương lượng '5 phút nữa thôi' ngay khi chuông báo thức 4h sáng reo. Trình bày bảng Markdown 3 cột (Tình huống, Não mặc định, Não làm chủ) thật sắc bén, giải thích cơ chế Hyperbolic Discounting và Quán tính giấc ngủ, kèm 4 bước hành động làm được ngay từ 21h30 tối nay và 3 điểm mù tâm lý."
    },
    {
      target: "flashcards",
      topic: "Độc lập trước tin nhắn khi làm việc sâu",
      prompt: "Tạo gói nội dung gồm 1 bài ngắn hướng dẫn cách tách khỏi phản xạ chiều lòng khi có tin nhắn công việc lúc đang làm Deep Work, kèm 3 flashcards ma sát đầy đủ 2 mặt (mỗi thẻ có trigger, defaultBrain, mentalSwitch, microAction, identityLock, psychTerm, psychExplain) thuộc nhóm message và 3 mẹo thiết kế môi trường."
    }
  ];

  /* Curated showcase tiles matching the Lovable screenshot aesthetic (3 published, 3 ready-to-open showcase cards) */
  var SHOWCASE_CARDS = [
    {
      id: "sc-tu-tuong-prototype",
      kind: "published",
      filterCat: "article",
      theme: "t-aurora",
      typeLabel: "TƯ DUY SẢN PHẨM",
      title: "Từ ý tưởng đến prototype nhanh như suy nghĩ",
      desc: "Khung tư duy 5 lớp biến ý tưởng mơ hồ thành bản chạy thử ngay trong ngày.",
      badge: "Đã xuất bản",
      badgeCls: "pub",
      href: "./mindset-os-5-lop/",
      mock: "center",
      chips: ["5 lớp tư duy", "24h", "Prototype nhanh"],
      launchPrompt: {
        target: "article",
        topic: "Từ ý tưởng đến prototype nhanh như suy nghĩ",
        prompt: "Viết bài chuyên sâu về cách chuyển từ ý tưởng mơ hồ sang bản prototype chạy thử được ngay trong 24 giờ, kèm bảng so sánh Não mặc định vs Não làm chủ, 4 bước hành động thực chiến và meta SEO."
      }
    },
    {
      id: "sc-khoa-hoc-day-som",
      kind: "published",
      filterCat: "mindset_os",
      theme: "t-slate",
      typeLabel: "KHÓA HỌC PM & P1",
      title: "Dậy 5h Không Mệt — Hệ Điều Hành Giấc Ngủ",
      desc: "Điểm neo ngược 22h30, chu kỳ 90 phút, giao thức 7 ngày dậy sớm không kiệt sức.",
      badge: "Đã xuất bản",
      badgeCls: "pub",
      href: "./he-dieu-hanh/day-som-5h-khong-met/",
      mock: "outline",
      chips: ["Ngủ trước · Dậy sau", "7 ngày cài đặt"],
      launchPrompt: {
        target: "mindset_os",
        topic: "Dậy 5h Không Mệt — Hệ Điều Hành Giấc Ngủ",
        prompt: "Bóc tách mục tiêu 'Dậy 5h Không Mệt bằng điểm neo ngược và chu kỳ ngủ 90 phút' thành Mindset OS 5 lớp đầy đủ, kèm bảng so sánh Não mặc định vs Não làm chủ, 5 độc thoại, 4 kịch bản ma sát, 7 ngày cài đặt và 2 flashcards."
      }
    },
    {
      id: "sc-deep-work-khong-ngat-quang",
      kind: "published",
      filterCat: "flashcards",
      theme: "t-moody",
      typeLabel: "DEEP WORK SYSTEM",
      title: "Deep Work 90 Phút Không Ngắt Quãng",
      desc: "Bảo vệ băng thông nhận thức trước Dư chấn chú ý và phản xạ trực chiến tin nhắn.",
      badge: "Đã xuất bản",
      badgeCls: "pub",
      href: "./he-dieu-hanh/day-som-4h-chong-thuong-luong/",
      mock: "deepwork",
      chips: ["Attention Residue", "Batching 2 khung giờ"],
      launchPrompt: {
        target: "flashcards",
        topic: "Deep Work 90 phút không ngắt quãng",
        prompt: "Tạo bài hướng dẫn thiết kế khối Deep Work 90 phút không ngắt quãng và 3 flashcards ma sát đầy đủ 2 mặt (trigger, defaultBrain, mentalSwitch, microAction, identityLock, psychTerm, psychExplain) về Dư chấn chú ý và Batching tin nhắn, kèm meta SEO."
      }
    },
    {
      id: "sc-snooze-4h",
      kind: "project",
      isSeedProject: true,
      filterCat: "article",
      theme: "t-indigo",
      typeLabel: "BÀI VIẾT + BẢNG",
      title: "Cắt vòng lặp Snooze 4h sáng trong 3 giây",
      desc: "Chiết khấu quá mức · Quán tính giấc ngủ · Bảng Não mặc định vs Não làm chủ.",
      badge: "Mẫu nhanh",
      badgeCls: "pub",
      href: "./tu-duy/bo-nut-snooze-cat-chiet-khau-qua-muc/",
      mock: "table",
      chips: ["Gym 4h sáng", "Bảng so sánh"],
      launchPrompt: TEMPLATES[1]
    },
    {
      id: "sc-gym-ben-bi",
      kind: "project",
      isSeedProject: true,
      filterCat: "mindset_os",
      theme: "t-cyan",
      typeLabel: "MINDSET OS 5 LỚP",
      title: "Người tập gym bền bỉ — Không bỏ 2 buổi liền",
      desc: "Tách quyết định đi tập khỏi tập nặng, xóa ma sát khởi động và luật không đứt chuỗi.",
      badge: "Mẫu 5 lớp",
      badgeCls: "pub",
      href: "./he-dieu-hanh/tap-gym-ben-bi/",
      mock: "stages",
      chips: ["Gym bền bỉ", "4 chặng 24h"],
      launchPrompt: {
        target: "mindset_os",
        topic: "Người tập gym bền bỉ không bỏ 2 buổi liền",
        prompt: "Bóc tách 'Người tập gym bền bỉ không bao giờ bỏ 2 buổi liền' thành Mindset OS 5 lớp, kèm bảng so sánh, 4 câu chuyển mạch và 2 flashcards."
      }
    },
    {
      id: "sc-doc-lap-tin-nhan",
      kind: "project",
      isSeedProject: true,
      filterCat: "flashcards",
      theme: "t-rose",
      typeLabel: "FLASHCARDS + BÀI",
      title: "Độc lập tin nhắn & ranh giới 21h30",
      desc: "Chặn phản xạ chiều lòng, hoãn trả lời chất lượng theo lô 11h30 và 17h30.",
      badge: "Mẫu thẻ",
      badgeCls: "pub",
      href: "./tu-duy/21h30-dong-may-khong-rep-nop-cho-xong/",
      mock: "flashcards",
      chips: ["Độc lập tin nhắn", "People-Pleasing"],
      launchPrompt: TEMPLATES[2]
    }
  ];

  /* Snowflake decorative overlay inspired by the Lovable screenshot */
  function mountSnowflakes() {
    var layer = document.getElementById("snowLayer");
    if (!layer) return;
    var coords = [
      [6, 18, 18, 0.75], [12, 62, 21, 0.82], [18, 36, 14, 0.68], [24, 22, 20, 0.85],
      [29, 74, 15, 0.65], [35, 46, 24, 0.90], [41, 15, 19, 0.80], [46, 58, 16, 0.72],
      [52, 31, 22, 0.84], [58, 78, 17, 0.76], [63, 42, 25, 0.92], [69, 18, 18, 0.78],
      [75, 65, 20, 0.82], [81, 34, 16, 0.70], [86, 56, 22, 0.86], [91, 24, 19, 0.78],
      [95, 49, 15, 0.65], [8, 80, 14, 0.62], [33, 84, 17, 0.72], [67, 82, 16, 0.68]
    ];
    var svg = '<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="3.34" y1="7" x2="20.66" y2="17"/><line x1="20.66" y1="7" x2="3.34" y2="17"/><path d="M12 5l-2-2M12 5l2-2M12 19l-2 2M12 19l2 2M6.5 9l-2.8-.4M6.5 9l-.8-2.7M17.5 15l2.8.4M17.5 15l.8 2.7M17.5 9l2.8-.4M17.5 9l.8-2.7M6.5 15l-2.8.4M6.5 15l-.8 2.7"/></svg>';
    layer.innerHTML = coords.map(function (c, idx) {
      var delay = (idx * 0.35).toFixed(2);
      var dur = (6.5 + (idx % 5) * 1.1).toFixed(1);
      return '<span class="snow" style="left:' + c[0] + '%;top:' + c[1] + '%;width:' + c[2] + 'px;height:' + c[2] + 'px;opacity:' + c[3] + ';animation-delay:-' + delay + 's;animation-duration:' + dur + 's;">' + svg + '</span>';
    }).join("");
  }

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
    window.__dashToast = setTimeout(function () { el.classList.remove("show"); }, 2500);
  }

  function setHeroStatus(type, msg) {
    var el = document.getElementById("statusBanner");
    var dot = document.getElementById("heroDot");
    var txt = document.getElementById("statusText");
    if (!el || !txt) return;
    if (!msg) { el.classList.remove("show"); return; }
    txt.textContent = msg;
    if (dot) dot.className = "hero-dot" + (type === "busy" ? " busy" : type === "err" ? " err" : "");
    el.classList.add("show");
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

  function loadPersistent() {
    try {
      var p = JSON.parse(localStorage.getItem(USER_PROJECTS_KEY) || "[]");
      state.userProjects = Array.isArray(p) ? p : [];
    } catch (e) { state.userProjects = []; }
    try {
      var pub = JSON.parse(localStorage.getItem(PUBLISHED_KEY) || "{}");
      state.publishedIds = (pub && typeof pub === "object") ? pub : {};
    } catch (e) { state.publishedIds = {}; }
  }

  function saveUserProjects() {
    try {
      localStorage.setItem(USER_PROJECTS_KEY, JSON.stringify(state.userProjects.slice(0, 12)));
    } catch (e) {}
    try {
      localStorage.setItem(PUBLISHED_KEY, JSON.stringify(state.publishedIds));
    } catch (e) {}
  }

  function updatePromptCount() {
    // Optional helper kept for smooth resizing
    var ta = document.getElementById("promptInput");
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(Math.max(ta.scrollHeight, 58), 190) + "px";
  }

  /* Render thumbnail interior mock depending on theme style */
  function buildThumbMarkup(item) {
    var b = item.badge || "Đã xuất bản";
    var badgeCls = item.badgeCls || "pub";
    var topPill = '<span class="card-type-pill">' + esc(item.typeLabel || "AI CONTENT") + '</span>';
    var bottomBadge = '<span class="card-badge ' + esc(badgeCls) + '">' + esc(b) + '</span>';

    var inner = "";
    if (item.mock === "center") {
      inner = '<div class="thumb-mock center">' +
        '<div class="thumb-kicker">✦ MINDSET SYSTEM</div>' +
        '<div class="thumb-title">' + esc(item.title) + '</div>' +
        '<div class="thumb-desc">' + esc(item.desc) + '</div>' +
        '<div class="thumb-chips"><span class="thumb-chip bright">Bắt đầu ngay</span><span class="thumb-chip">5 lớp tư duy</span></div>' +
        '</div>';
    } else if (item.mock === "outline") {
      var chips = (item.chips || []).map(function (c, idx) { return '<span class="thumb-chip' + (idx === 0 ? ' bright' : '') + '">' + esc(c) + '</span>'; }).join("");
      inner = '<div class="thumb-mock">' +
        '<div class="thumb-kicker">● MIND SET</div>' +
        '<div class="thumb-title">' + esc(item.title) + '</div>' +
        '<div class="thumb-chips">' + chips + '</div>' +
        '<div class="thumb-mini-row"><span>Chu kỳ 90 phút · Neo 22h30</span><small>7 ngày</small></div>' +
        '<div class="thumb-mini-bar"><span style="width:78%"></span></div>' +
        '<div class="thumb-mini-row"><span>Điểm rơi 5h sáng không ý chí</span><small>82%</small></div>' +
        '</div>';
    } else if (item.mock === "deepwork") {
      inner = '<div class="thumb-mock">' +
        '<div class="thumb-kicker">● DEEP WORK · 90 MIN</div>' +
        '<div class="thumb-title">' + esc(item.title) + '</div>' +
        '<div class="thumb-mini-row"><span>Tắt thông báo · Ghi giấy nháp</span><small>00:90</small></div>' +
        '<div class="thumb-mini-bar"><span style="width:92%"></span></div>' +
        '<div class="thumb-mini-row"><span>Batching 2 khung giờ · Không trực chiến</span><small>+3 thẻ</small></div>' +
        '</div>';
    } else if (item.mock === "table") {
      inner = '<div class="thumb-mock">' +
        '<div class="thumb-kicker">● BÀI VIẾT + BẢNG SO SÁNH</div>' +
        '<div class="thumb-title">' + esc(item.title) + '</div>' +
        '<div class="thumb-mini-row"><span><strong>Não mặc định</strong></span><span><strong>Não làm chủ</strong></span></div>' +
        '<div class="thumb-mini-row"><span>“5 phút nữa thôi”</span><span style="color:#86EFAC;">Chân chạm sàn 3s</span></div>' +
        '<div class="thumb-mini-row"><span>Snooze lặp 9 phút</span><span style="color:#86EFAC;">Quyết chốt 21h30</span></div>' +
        '</div>';
    } else if (item.mock === "stages") {
      inner = '<div class="thumb-mock">' +
        '<div class="thumb-kicker">● MINDSET OS 5 LỚP</div>' +
        '<div class="thumb-title">' + esc(item.title) + '</div>' +
        '<div class="thumb-mini-row"><span>01 · Thiết lập từ trước</span><small>21h30</small></div>' +
        '<div class="thumb-mini-row"><span>02 · Điểm bùng phát ma sát</span><small>5s</small></div>' +
        '<div class="thumb-mini-row"><span>03 · Tự điều hướng</span><small>4h15</small></div>' +
        '</div>';
    } else if (item.mock === "flashcards") {
      inner = '<div class="thumb-mock">' +
        '<div class="thumb-kicker">● FLASHCARDS 2 MẶT</div>' +
        '<div class="thumb-title">' + esc(item.title) + '</div>' +
        '<div class="thumb-mini-row"><span>Kích hoạt: Điện thoại rung giữa Deep Work</span><small>Thẻ 1</small></div>' +
        '<div class="thumb-mini-row"><span>⌁ Chuyển mạch: Không liếc 5 giây</span><small>30s</small></div>' +
        '<div class="thumb-mini-row"><span>✓ Neo: Tập trung đắt giá hơn tiếng rung</span><small>Đã thấm</small></div>' +
        '</div>';
    }

    return '<div class="thumb ' + esc(item.theme || "t-slate") + '">' + inner + '</div>' + topPill + bottomBadge +
      (item.href ? '' : '');
  }

  function getAllCards() {
    var userCards = state.userProjects.map(function (item) {
      var isPub = Boolean(state.publishedIds[item.id]);
      // Pick theme cyclically
      var themes = ["t-indigo", "t-aurora", "t-slate", "t-cyan", "t-rose", "t-moody"];
      return {
        id: item.id,
        kind: "user",
        filterCat: item.target === "mindset_os" || item.target === "combo" ? "mindset_os" : (item.target === "flashcards" ? "flashcards" : "article"),
        theme: themes[Math.abs(item.id) % themes.length],
        typeLabel: item.target === "mindset_os" ? "MINDSET OS 5 LỚP" : (item.target === "flashcards" ? "FLASHCARDS + BÀI" : (item.target === "combo" ? "COMBO ĐẦY ĐỦ" : "BÀI VIẾT + SEO")),
        title: item.title || "Nội dung AI",
        desc: item.desc || "Bản nội dung đã tạo từ prompt",
        badge: isPub ? "Đã xuất bản" : "Bản nháp",
        badgeCls: isPub ? "new" : "pub",
        mock: item.target === "mindset_os" ? "stages" : (item.target === "flashcards" ? "flashcards" : "table"),
        chips: item.chips || [],
        isUserItem: true,
        result: item.result,
        meta: item.meta
      };
    });

    var recentSeed = SHOWCASE_CARDS.map(function (c) {
      var isPub = c.kind === "published" || Boolean(state.publishedIds[c.id]);
      return {
        id: c.id,
        kind: c.kind,
        filterCat: c.filterCat,
        theme: c.theme,
        typeLabel: c.typeLabel,
        title: c.title,
        desc: c.desc,
        badge: isPub ? "Đã xuất bản" : "Bản nháp",
        badgeCls: isPub ? "pub" : "new",
        mock: c.mock,
        chips: c.chips,
        href: c.href,
        launchPrompt: c.launchPrompt
      };
    });

    // Recent filter: always show user projects first, then curated showcase; if user has none, show showcase.
    if (state.filter === "recent") {
      return userCards.concat(recentSeed);
    }
    if (state.filter === "mine") {
      // Show user projects + 3 seed projects
      var seedProjects = recentSeed.filter(function (c) { return c.id.startsWith("sc-snooze") || c.id.startsWith("sc-gym") || c.id.startsWith("sc-doc"); });
      return userCards.concat(seedProjects);
    }
    if (state.filter === "published") {
      return recentSeed.filter(function (c) { return c.badge === "Đã xuất bản" || c.id.startsWith("sc-tu-tuong") || c.id.startsWith("sc-khoa-hoc") || c.id.startsWith("sc-deep"); })
        .concat(userCards.filter(function (c) { return c.badge === "Đã xuất bản"; }));
    }
    // Category filters: article / mindset_os / flashcards
    return recentSeed.filter(function (c) { return c.filterCat === state.filter; })
      .concat(userCards.filter(function (c) { return c.filterCat === state.filter; }));
  }

  function renderGallery() {
    var grid = document.getElementById("cardGrid");
    if (!grid) return;
    var all = getAllCards();
    var q = (state.search || "").trim().toLowerCase();
    var filtered = q ? all.filter(function (c) {
      return (c.title + " " + c.desc + " " + c.typeLabel).toLowerCase().indexOf(q) !== -1;
    }) : all;

    // If showing "recent" and user has projects, show max 6-9 nicely; if viewAll toggled, show all
    if (state.filter === "recent" && !q && state.mode !== "all") {
      filtered = filtered.slice(0, 6);
    }

    if (!filtered.length) {
      grid.innerHTML = '<div class="gallery-empty">Chưa có dự án nào khớp bộ lọc. Hãy nhập prompt ở trên để tạo bản mới ngay!</div>';
      return;
    }

    grid.innerHTML = filtered.map(function (c) {
      return '<button type="button" class="project-card" data-card-id="' + esc(c.id) + '">' +
        buildThumbMarkup(c) +
        '</button>';
    }).join("");

    grid.querySelectorAll(".project-card").forEach(function (card) {
      card.addEventListener("click", function () {
        var id = card.getAttribute("data-card-id");
        var item = filtered.find(function (x) { return x.id === id; });
        if (!item) return;
        handleCardClick(item);
      });
    });
  }

  function handleCardClick(item) {
    if (item.isUserItem && item.result) {
      openWorkspace(item.result, item.meta || null, item.id);
      return;
    }
    if (item.href && !item.launchPrompt) {
      window.location.href = item.href;
      return;
    }
    // For showcase cards: pre-fill composer for instant ghost-launch, or if published link exists offer workspace preview
    // Better UX: if it's a showcase card with launchPrompt, fill composer + scroll to top + optionally open link in workspace button; let's prefill AND open its gallery preview in workspace or navigate
    // To match Lovable where clicking a project opens workspace: if it's a showcase card with href, pre-fill composer and show toast, OR open workspace preview using a cached result.
    // We'll synthesize a lightweight preview workspace containing link + launchPrompt and allow "Chạy prompt này bằng AI"
    if (item.launchPrompt) {
      document.getElementById("promptInput").value = item.launchPrompt.prompt;
      document.getElementById("promptInput").focus();
      setTarget(item.launchPrompt.target || "article");
      showToast('Đã nạp prompt "' + item.title + '". Bấm Tạo ngay hoặc mở trang gốc.');
      return;
    }
    if (item.href) window.location.href = item.href;
  }

  function setTarget(target) {
    state.target = target;
    var labels = {
      article: "Bài viết + SEO",
      mindset_os: "Mindset OS 5 lớp",
      flashcards: "Flashcards + Bài viết",
      combo: "Gói đầy đủ (Combo)"
    };
    var lbl = document.getElementById("modeLabel");
    if (lbl) lbl.textContent = labels[target] || "Bài viết + SEO";
    document.querySelectorAll("#modePopover .pop-item").forEach(function (b) {
      var active = b.getAttribute("data-target") === target;
      b.classList.toggle("active", active);
      var checkSpan = b.querySelector("span");
      if (checkSpan) checkSpan.textContent = active ? "✓" : "";
    });
  }

  function setTone(toneId) {
    state.tone = toneId;
    var found = TONE_ROTATION.find(function (t) { return t.id === toneId; }) || TONE_ROTATION[0];
    var btn = document.getElementById("toneBtn");
    if (btn) {
      btn.title = "Giọng điệu: " + found.label + " (bấm để đổi)";
      btn.classList.add("tone-active");
    }
  }

  function setBusy(busy) {
    state.busy = busy;
    var btn = document.getElementById("generateBtn");
    var lbl = document.getElementById("generateBtnLabel");
    var arrow = document.getElementById("sendArrow");
    if (btn) btn.disabled = busy;
    if (lbl) {
      if (busy) {
        lbl.innerHTML = '<span class="spinner" style="vertical-align:-2px;margin-right:6px;"></span>Đang tạo...';
      } else {
        lbl.textContent = "Tạo ngay";
      }
    }
    if (arrow) arrow.style.display = busy ? "none" : "inline-block";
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
      el.innerHTML = '<p class="aim-p" style="color:var(--muted);">Gói nội dung này không kèm Mindset OS 5 lớp. Chọn chế độ <strong>Mindset OS 5 lớp</strong> hoặc <strong>Gói đầy đủ</strong> ở nút chọn chế độ để AI sinh blueprint.</p>';
      return;
    }
    var html = [];
    html.push('<div class="aim-h2">' + esc(bp.title || bp.id || "Mindset OS 5 lớp") + '</div>');
    if (bp.badge) html.push('<div class="aim-p"><span class="kw-tag">' + esc(bp.badge) + '</span></div>');
    if (bp.identity) html.push('<blockquote class="aim-quote">“' + esc(bp.identity) + '”</blockquote>');

    var reframes = Array.isArray(bp.reframes) ? bp.reframes : (Array.isArray(bp.worldview && bp.worldview.reframingMatrix) ? bp.worldview.reframingMatrix : []);
    if (reframes.length) {
      html.push('<div class="aim-h3">Lớp 1 — Ma trận tái định khung</div>');
      html.push('<div class="aim-table-wrap"><table class="aim-table"><thead><tr><th>Trục / Não mặc định</th><th>Não làm chủ</th></tr></thead><tbody>');
      reframes.forEach(function (r) {
        var defaultTxt = r.defaultView || (r.axis ? r.axis + ': ' + (r.defaultMind || '') : '');
        var masterTxt = r.masterView || r.masterMind || '';
        var term = r.term || (r.glossary && r.glossary.term) || '';
        var termExp = r.termExplain || (r.glossary && r.glossary.explain) || '';
        html.push('<tr><td>' + esc(defaultTxt) + (term ? '<br><small><strong>' + esc(term) + '</strong>: ' + esc(termExp) + '</small>' : '') + '</td><td>' + esc(masterTxt) + '</td></tr>');
      });
      html.push('</tbody></table></div>');
    }
    var principles = Array.isArray(bp.principles) ? bp.principles : (Array.isArray(bp.worldview && bp.worldview.principles) ? bp.worldview.principles : []);
    if (principles.length) {
      html.push('<div class="aim-h3">Nguyên lý vận hành ngầm</div><ul class="aim-list">');
      principles.forEach(function (p) { html.push('<li><strong>' + esc(p.title || "") + ':</strong> ' + esc(p.desc || "") + '</li>'); });
      html.push('</ul>');
    }
    var stages = Array.isArray(bp.stages) ? bp.stages : (Array.isArray(bp.journey) ? bp.journey : []);
    if (stages.length) {
      html.push('<div class="aim-h3">Lớp 2 — Hành trình 4 chặng 24h</div><ul class="aim-list">');
      stages.forEach(function (s) {
        var name = s.name || s.title || "";
        var sw = s.mentalSwitch || s.mindsetSwitch || "";
        html.push('<li><strong>' + esc(s.step || "") + ' · ' + esc(name) + ' (' + esc(s.time || "") + '):</strong> ' + esc(s.summary || "") + (sw ? ' <em>Chuyển mạch: ' + esc(sw) + '</em>' : '') + '</li>');
      });
      html.push('</ul>');
    }
    var monos = Array.isArray(bp.monologues) ? bp.monologues : [];
    if (monos.length) {
      html.push('<div class="aim-h3">Lớp 3 — Độc thoại nội tâm (' + monos.length + ')</div><ul class="aim-list">');
      monos.forEach(function (m) { html.push('<li><strong>' + esc(m.trigger || "") + '</strong> → ' + esc(m.master || m.masterSwitch || "") + '</li>'); });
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
      '<section class="card">' + bodyHtml + '</section>' +
      (Array.isArray(res.actionSteps) && res.actionSteps.length ? '<section class="card" style="margin-top:18px"><h2 style="margin-top:0">Hành động làm ngay</h2><ol>' + res.actionSteps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join("") + '</ol></section>' : '') +
      '</main></body></html>';
  }

  function renderResult(res, meta) {
    if (!res) return;
    var isPub = Boolean(state.publishedIds[state.currentItemId]);
    document.getElementById("wsTitle").textContent = res.title || "Kết quả đạo diễn";
    var metaParts = [];
    if (meta && meta.model) metaParts.push(meta.model);
    if (meta && meta.provider) metaParts.push(meta.provider);
    if (meta && meta.durationMs) metaParts.push((meta.durationMs / 1000).toFixed(1) + "s");
    if (res.seoSlug) metaParts.push("/" + res.seoSlug);
    document.getElementById("wsMeta").textContent = metaParts.join(" · ");

    document.getElementById("resBadge").textContent = res.badge || "AI CONTENT";
    document.getElementById("resPubPill").style.display = isPub ? "inline-flex" : "none";
    document.getElementById("resTitle").textContent = res.title || "Nội dung Mindset OS";
    document.getElementById("resSub").textContent = res.subtitle || res.metaLine || "";
    document.getElementById("togglePubBtn").textContent = isPub ? "Bỏ đánh dấu xuất bản" : "Đánh dấu đã xuất bản";

    // Article pane
    renderArticleMarkdown(document.getElementById("articlePreview"), res.markdown || "");

    // Flashcards pane
    var fcs = Array.isArray(res.flashcards) ? res.flashcards : [];
    document.getElementById("rtabFcCount").textContent = String(fcs.length);
    var fcEl = document.getElementById("fcPreview");
    if (!fcs.length) {
      fcEl.innerHTML = '<div class="seo-field full" style="grid-column:1/-1; color:var(--muted);">Gói này chưa có flashcards kèm theo. Thêm yêu cầu flashcards trong prompt hoặc chọn chế độ Flashcards.</div>';
    } else {
      fcEl.innerHTML = fcs.map(function (c, i) {
        var catTxt = c.category === "gym" ? "Gym 4h" : (c.category === "message" ? "Tin nhắn" : "Phát triển");
        return '<article class="fc-mini"><div class="fc-top"><span>' + catTxt + ' · #' + (i + 1) + '</span><span>' + esc(c.psychTerm || "") + '</span></div>' +
          '<h4>' + esc(c.trigger || "") + '</h4>' +
          '<div class="fc-box-md" style="border-left:3px solid #FF6B62;"><strong>Độc thoại mặc định:</strong> ' + esc(c.defaultBrain || "") + '</div>' +
          '<div class="fc-box-md" style="border-left:3px solid #60A5FA;"><strong>Câu chuyển mạch:</strong> ' + esc(c.mentalSwitch || "") + '</div>' +
          '<div class="fc-box-md" style="border-left:3px solid #34D399;"><strong>Hành động 30s:</strong> ' + esc(c.microAction || "") + '</div>' +
          (c.identityLock ? '<div style="font-size:12px; color:var(--muted);"><strong>Neo bản sắc:</strong> ' + esc(c.identityLock) + '</div>' : '') +
          '</article>';
      }).join("");
    }

    // Blueprint pane
    renderBlueprintPreview(document.getElementById("bpPreview"), res.blueprint || null);

    // Raw markdown
    document.getElementById("rawMdPreview").textContent = res.markdown || "";

    // SEO pane
    var safeSlug = res.seoSlug || slugify(res.title || "mindset-os");
    var kws = Array.isArray(res.seoKeywords) ? res.seoKeywords : [];
    document.getElementById("seoPreview").innerHTML =
      '<div class="seo-field"><div class="k">Tiêu đề SEO</div><div class="v">' + esc(res.seoTitle || res.title || "") + '</div></div>' +
      '<div class="seo-field"><div class="k">Slug đường dẫn</div><div class="v"><code>/tin-tuc/' + esc(safeSlug) + '/</code></div></div>' +
      '<div class="seo-field full"><div class="k">Meta Description</div><div class="v">' + esc(res.seoDescription || res.subtitle || "") + '</div></div>' +
      '<div class="seo-field full"><div class="k">Từ khóa SEO</div><div class="v">' + (kws.length ? kws.map(function (k) { return '<span class="kw-tag">' + esc(k) + '</span>'; }).join("") : "—") + '</div></div>';

    document.getElementById("saveBlueprintBtn").style.display = (res.blueprint || res.title) ? "inline-flex" : "none";
    document.getElementById("saveFlashcardsBtn").style.display = fcs.length ? "inline-flex" : "none";

    // Thinking Card conversion button & saved state
    var saveTcBtn = document.getElementById("saveThinkingCardBtn");
    var openLibBtn = document.getElementById("openThinkingLibraryBtn");
    var savedPill = document.getElementById("resSavedCardPill");
    var alreadySaved = isThinkingCardSaved(state.currentItemId || "");
    if (saveTcBtn) {
      saveTcBtn.style.display = "inline-flex";
      saveTcBtn.textContent = alreadySaved ? "✓ Đã lưu Thẻ Tư Duy" : "✦ Lưu thành Thẻ Tư Duy";
      saveTcBtn.className = alreadySaved ? "btn green" : "btn primary";
    }
    if (openLibBtn) openLibBtn.style.display = "inline-flex";
    if (savedPill) savedPill.style.display = alreadySaved ? "inline-flex" : "none";
  }

  function openWorkspace(res, meta, itemId) {
    state.currentResult = res;
    state.currentMeta = meta || null;
    state.currentItemId = itemId || state.currentItemId || ("proj-" + Date.now());
    renderResult(res, meta || null);
    document.getElementById("workspaceOverlay").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeWorkspace() {
    document.getElementById("workspaceOverlay").classList.remove("open");
    document.body.style.overflow = "";
  }

  function switchResultPane(paneId) {
    document.querySelectorAll(".rtab").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-pane") === paneId);
    });
    document.querySelectorAll(".rtab-pane").forEach(function (p) {
      p.classList.toggle("active", p.id === paneId);
    });
  }

  function saveBlueprintToSuite(bp) {
    if (!bp) return false;
    var id = bp.id || slugify(bp.title || (bp.meta && bp.meta.name) || (bp.worldview && bp.worldview.identityStatement) || "mindset-os-ai");
    var clean = {
      id: id,
      title: bp.title || (bp.meta && bp.meta.name) || "Mindset OS AI",
      badge: bp.badge || "AI Composer",
      identity: bp.identity || (bp.worldview && bp.worldview.identityStatement) || "Tôi là người tự xây hệ điều hành tư duy mỗi ngày.",
      reframes: Array.isArray(bp.reframes) ? bp.reframes : (Array.isArray(bp.worldview && bp.worldview.reframingMatrix) ? bp.worldview.reframingMatrix.map(function (r) { return { defaultView: r.defaultMind || r.axis || "", masterView: r.masterMind || "", term: (r.glossary && r.glossary.term) || "", termExplain: (r.glossary && r.glossary.explain) || "" }; }) : []),
      principles: Array.isArray(bp.principles) ? bp.principles : (Array.isArray(bp.worldview && bp.worldview.principles) ? bp.worldview.principles : []),
      stages: Array.isArray(bp.stages) ? bp.stages : (Array.isArray(bp.journey) ? bp.journey.map(function (s) { return { step: s.step || "", time: s.time || "", name: s.title || s.name || "", summary: s.summary || "", monologue: s.monologue || "", trap: (s.traps && s.traps[0] && s.traps[0].term) || "", mentalSwitch: s.mindsetSwitch || "", envLever: (s.environmentLever || []).join(" "), comparison: s.comparison || null }; }) : []),
      monologues: Array.isArray(bp.monologues) ? bp.monologues.map(function (m) { return Object.assign({ fail: m.defaultThought || "", master: m.masterSwitch || "", action: m.microAction || "" }, m); }) : [],
      simulator: Array.isArray(bp.simulator) ? bp.simulator : [],
      protocol: Array.isArray(bp.protocol) ? bp.protocol.map(function (d) { return { day: "Ngày " + d.day, title: d.title || "", task: d.task || "" }; }) : []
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

  async function saveFlashcardsToSuite(fcs) {
    if (!Array.isArray(fcs) || !fcs.length) return false;
    try {
      var saved = JSON.parse(localStorage.getItem(FC_DECK_KEY) || "null");
      var list = Array.isArray(saved) && saved.length ? saved : [];
      if (!list.length) {
        var resp = await fetch("./data/flashcards-deck.json", { cache: "force-cache" });
        if (resp.ok) {
          var baseDeck = await resp.json();
          if (Array.isArray(baseDeck) && baseDeck.length) list = baseDeck;
        }
      }
      if (!list.length) {
        showToast("Không tìm thấy bộ thẻ gốc để thêm.");
        return false;
      }
      var existing = new Set(list.map(function (c) { return c && c.id; }));
      var added = 0;
      fcs.forEach(function (c, i) {
        var cardId = (c.id && !existing.has(c.id)) ? c.id : ("dash-" + Date.now() + "-" + (i + 1));
        list.push({
          id: cardId,
          category: ["gym", "message", "growth"].indexOf(c.category) >= 0 ? c.category : "growth",
          trigger: c.trigger || "Tình huống ma sát",
          defaultBrain: c.defaultBrain || "Nghỉ một hôm cũng không sao.",
          mentalSwitch: c.mentalSwitch || "Không đàm phán — thực thi ngay bước nhỏ nhất.",
          microAction: c.microAction || "Làm hành động 30 giây ngay lập tức.",
          identityLock: c.identityLock || "Tôi là người giữ lời hứa với chính mình.",
          psychTerm: c.psychTerm || "Tái định khung nhận thức",
          psychExplain: c.psychExplain || "Đổi cách hiểu tình huống để giảm ma sát nội tâm."
        });
        existing.add(cardId);
        added++;
      });
      localStorage.setItem(FC_DECK_KEY, JSON.stringify(list));
      showToast("Đã thêm " + added + " thẻ mới vào bộ Flashcards!");
      return true;
    } catch (e) {
      showToast("Không thể lưu flashcards vào trình duyệt.");
      return false;
    }
  }

  function getCustomThinkingCards() {
    try {
      var list = JSON.parse(localStorage.getItem(CUSTOM_TC_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function isThinkingCardSaved(itemId) {
    if (!itemId) return false;
    return getCustomThinkingCards().some(function (c) { return c && c.sourceProjectId === itemId; });
  }

  function normalizeStudioBlueprint(bp) {
    if (!bp || typeof bp !== "object") return null;
    var reframes = Array.isArray(bp.reframes) ? bp.reframes : (Array.isArray(bp.worldview && bp.worldview.reframingMatrix) ? bp.worldview.reframingMatrix.map(function (r) {
      return { defaultView: r.defaultMind || r.axis || "", masterView: r.masterMind || "", term: (r.glossary && r.glossary.term) || "", termExplain: (r.glossary && r.glossary.explain) || "" };
    }) : []);
    var principles = Array.isArray(bp.principles) ? bp.principles : (Array.isArray(bp.worldview && bp.worldview.principles) ? bp.worldview.principles : []);
    var stages = Array.isArray(bp.stages) ? bp.stages : (Array.isArray(bp.journey) ? bp.journey.map(function (s) {
      return { step: s.step || "", time: s.time || "", name: s.title || s.name || "", summary: s.summary || "", monologue: s.monologue || "", trap: (s.traps && s.traps[0] && s.traps[0].term) || "", trapTerm: (s.traps && s.traps[0] && s.traps[0].term) || "", trapExplain: (s.traps && s.traps[0] && s.traps[0].explain) || "", mentalSwitch: s.mindsetSwitch || "", envLever: (s.environmentLever || []).join(" ") };
    }) : []);
    var monologues = Array.isArray(bp.monologues) ? bp.monologues.map(function (m) {
      return { trigger: m.trigger || "", fail: m.fail || m.defaultThought || "", master: m.master || m.masterSwitch || "", action: m.action || m.microAction || "" };
    }) : [];
    var simulator = Array.isArray(bp.simulator) ? bp.simulator : [];
    var protocol = Array.isArray(bp.protocol) ? bp.protocol.map(function (d, i) {
      var dayStr = String(d.day || (i + 1)).replace(/^Ngày\s*/i, "");
      return { day: dayStr, title: d.title || ("Ngày " + (i + 1)), task: d.task || "" };
    }) : [];
    var title = bp.title || (bp.meta && bp.meta.name) || "Mindset OS AI";
    return {
      id: bp.id || slugify(title),
      title: title,
      badge: bp.badge || "AI Dashboard",
      identity: bp.identity || (bp.worldview && bp.worldview.identityStatement) || "Tôi là người tự xây hệ điều hành tư duy mỗi ngày.",
      reframes: reframes,
      principles: principles,
      stages: stages,
      monologues: monologues,
      simulator: simulator,
      protocol: protocol
    };
  }

  function toMindsetOsPageBlueprint(studioBp, res) {
    var title = (studioBp && studioBp.title) || (res && res.title) || "Mindset OS AI";
    var res = res || {};
    var fcs = Array.isArray(res.flashcards) ? res.flashcards : [];
    var steps = Array.isArray(res.actionSteps) ? res.actionSteps.filter(Boolean) : [];
    var tips = Array.isArray(res.tips) ? res.tips.filter(Boolean) : [];

    var reframes = (studioBp && studioBp.reframes && studioBp.reframes.length) ? studioBp.reframes : [];
    if (!reframes.length) {
      reframes = [
        { defaultView: (fcs[0] && fcs[0].defaultBrain) || "Phản ứng theo quán tính khi gặp ma sát, chờ có hứng mới hành động.", masterView: (fcs[0] && fcs[0].mentalSwitch) || "Tái định khung tình huống và thực thi bước nhỏ ngay lập tức.", term: (fcs[0] && fcs[0].psychTerm) || "Tái định khung nhận thức (Cognitive Reframing)", termExplain: (fcs[0] && fcs[0].psychExplain) || "Thay đổi cách diễn giải tình huống để giảm ma sát tâm lý trước khi hành động." },
        { defaultView: tips[0] || "Bỏ qua tín hiệu môi trường và dựa hoàn toàn vào ý chí.", masterView: steps[0] || "Thiết kế môi trường trước để lúc mệt không cần dùng quá nhiều ý chí." }
      ];
    }
    var principles = (studioBp && studioBp.principles && studioBp.principles.length) ? studioBp.principles : [];
    if (!principles.length) {
      principles = steps.slice(0, 4).map(function (st, i) {
        return { title: "Nguyên lý hành động #" + (i + 1), desc: st };
      });
      if (!principles.length) {
        principles = [
          { title: "Quyền ưu tiên nội tại", desc: "Khóa quyết định từ trước và ưu tiên mục tiêu dài hạn hơn cảm giác tức thời." },
          { title: "Đòn bẩy môi trường", desc: "Giảm ma sát khởi động bằng cách chuẩn bị công cụ và không gian sẵn sàng." }
        ];
      }
    }
    var stages = (studioBp && studioBp.stages && studioBp.stages.length) ? studioBp.stages : [];
    if (!stages.length) {
      stages = [
        { step: "01", time: "Tối hôm trước", name: "Thiết lập từ trước", summary: steps[0] || "Chuẩn bị môi trường và chốt quyết định trước khi bắt đầu.", monologue: "Mình đã chuẩn bị sẵn sàng, sáng mai chỉ cần thực thi.", mentalSwitch: "Không đàm phán lại quyết định đã chốt.", envLever: "Bày sẵn dụng cụ và tắt thông báo gây nhiễu." },
        { step: "02", time: "Khoảnh khắc ma sát", name: "Điểm bùng phát ma sát", summary: steps[1] || "Cắt vòng lặp trì hoãn ngay trong 3-5 giây đầu tiên.", monologue: "Cảm giác ngại chỉ là quán tính, hành động trước rồi cảm xúc sẽ theo sau.", mentalSwitch: "Đếm 3-2-1 và bắt tay vào bước nhỏ nhất.", envLever: "Đặt thiết bị gây xao nhãng ngoài tầm với." },
        { step: "03", time: "Trong lúc thực hiện", name: "Tự điều hướng trong lúc làm", summary: steps[2] || "Giữ nhịp tập trung vào một việc duy nhất và ghi chú ý nghĩ vãng lai.", monologue: "Mình chỉ cần hoàn thành phiên hiện tại thật trọn vẹn.", mentalSwitch: "Quay lại hơi thở và nhiệm vụ trước mắt.", envLever: "Để giấy nháp bên cạnh để xả ý nghĩ chợt nảy ra." },
        { step: "04", time: "Sau hành động", name: "Neo bản sắc sau hành động", summary: steps[3] || "Ghi nhận tiến bộ nhỏ và đánh dấu hoàn thành để củng cố bản sắc.", monologue: "Tôi là người giữ lời hứa với chính mình.", mentalSwitch: "Chốt lại 1 bài học nhỏ và lên lịch cho ngày mai.", envLever: "Ghi nhận trên bảng theo dõi tiến độ hàng ngày." }
      ];
    }
    var monologues = (studioBp && studioBp.monologues && studioBp.monologues.length) ? studioBp.monologues : fcs.map(function (c, i) {
      return { trigger: c.trigger || ("Tình huống ma sát #" + (i + 1)), fail: c.defaultBrain || "Để mai làm tiếp cũng được.", master: c.mentalSwitch || "Thực thi bước nhỏ ngay bây giờ.", action: c.microAction || "Bắt đầu 2 phút đầu tiên ngay lập tức." };
    });
    if (!monologues.length) {
      monologues = [{
        trigger: "Cảm giác trì hoãn nổi lên khi bắt đầu '" + title + "'",
        fail: "Hôm nay hơi mệt, để mai làm cho trọn vẹn.",
        master: "Chỉ cần chạm tay 2 phút, không cần hoàn hảo ngay từ đầu.",
        action: "Mở việc đang làm và thực hiện 1 bước nhỏ trong 30 giây."
      }];
    }
    var simulator = (studioBp && studioBp.simulator && studioBp.simulator.length) ? studioBp.simulator : [];
    if (!simulator.length) {
      var firstRef = reframes[0] || {};
      simulator = [{
        scenario: "Khi cảm giác lười biếng hoặc do dự xuất hiện lúc bắt đầu: '" + title + "'",
        options: [
          { text: firstRef.defaultView || "Nghỉ thêm một hôm cho thoải mái rồi tính tiếp.", isOptimal: false, explanation: "Đây là phản xạ trì hoãn quen thuộc cần cắt đứt." },
          { text: firstRef.masterView || "Thực thi ngay bước nhỏ nhất trong 2 phút để mở khóa đà.", isOptimal: true, explanation: "Chuẩn Hệ điều hành Master: hạ ngưỡng khởi động để áp đảo quán tính." },
          { text: "Đợi có cảm hứng thật mạnh mới bắt đầu.", isOptimal: false, explanation: "Chờ cảm hứng khiến kế hoạch phụ thuộc vào tâm trạng thất thường." }
        ]
      }];
    }
    var protocol = (studioBp && studioBp.protocol && studioBp.protocol.length) ? studioBp.protocol : [];
    if (protocol.length < 7) {
      var dayTitles = steps.length ? steps : ["Chuẩn bị môi trường & đặt mục tiêu nhỏ", "Thực hiện phiên 2 phút đầu tiên", "Giữ khung giờ cố định không gián đoạn", "Tắt thông báo gây nhiễu khi làm việc", "Ghi nhận 1 điểm tiến bộ hôm nay", "Vượt ngày mệt bằng bản tối thiểu 25 phút", "Tổng kết 7 ngày & khóa bản sắc mới"];
      var out = [];
      for (var d = 0; d < 7; d++) {
        out.push({ day: String(d + 1), title: "Ngày " + (d + 1) + " · " + (dayTitles[d] || ("Duy trì nhịp cho " + title)).slice(0, 72), task: dayTitles[d] || ("Thực hiện nhiệm vụ nhỏ theo chủ đề: " + title) });
      }
      protocol = out;
    }
    return {
      meta: { name: title, version: "1.0.0", source: "AI Dashboard" },
      worldview: {
        identityStatement: (studioBp && studioBp.identity) || res.subtitle || res.metaLine || ("Tôi là người làm chủ '" + title + "' bằng hành động nhỏ mỗi ngày."),
        reframingMatrix: reframes.map(function (r) {
          return {
            axis: r.term || (r.defaultView || "Trục tư duy").slice(0, 42),
            defaultMind: r.defaultView || "Phản ứng theo quán tính.",
            masterMind: r.masterView || "Tái định khung và hành động chủ động.",
            glossary: r.term ? { term: r.term, explain: r.termExplain || "Cơ chế tâm lý hành vi giúp tái định khung phản ứng." } : null
          };
        }),
        principles: principles.map(function (p, i) {
          return { num: String(i + 1).padStart(2, "0"), title: p.title || ("Nguyên lý " + (i + 1)), enTerm: "Operating Law", desc: p.desc || "", glossary: null };
        })
      },
      journey: stages.map(function (s, i) {
        var traps = [];
        if (s.trap) traps.push({ term: s.trapTerm || s.trap, explain: s.trapExplain || s.trap });
        return {
          id: "stage-" + (i + 1),
          step: "Chặng " + (i + 1),
          time: s.time || ("Chặng " + (i + 1)),
          title: s.name || s.title || ("Chặng " + (i + 1)),
          summary: s.summary || "",
          monologue: s.monologue || ("Tôi làm chủ chặng này của '" + title + "'."),
          traps: traps,
          mindsetSwitch: s.mentalSwitch || "Thực thi ngay bước nhỏ nhất trước mắt.",
          environmentLever: s.envLever ? (Array.isArray(s.envLever) ? s.envLever : [s.envLever]) : ["Thiết kế môi trường để hành động đúng trở thành lựa chọn dễ nhất."]
        };
      }),
      monologues: monologues.map(function (m, i) {
        return {
          id: i + 1,
          trigger: m.trigger || ("Tình huống ma sát #" + (i + 1)),
          defaultThought: m.fail || m.defaultThought || "Để mai làm tiếp cũng được.",
          masterSwitch: m.master || m.masterSwitch || "Hành động ngay bước nhỏ nhất.",
          microAction: m.action || m.microAction || "Bắt tay vào 30 giây đầu tiên."
        };
      }),
      simulator: simulator.map(function (sim, i) {
        return {
          id: "sim-" + (i + 1),
          scenario: sim.scenario || ("Kịch bản ma sát #" + (i + 1)),
          options: (sim.options || []).map(function (o) {
            return {
              text: o.text || "",
              level: o.isOptimal ? "best" : (o.level || "low"),
              score: o.isOptimal ? 20 : (typeof o.score === "number" ? o.score : 5),
              analysis: o.analysis || o.explanation || "",
              masterSwitch: o.masterSwitch || (o.isOptimal ? (o.explanation || "Giữ vững phản xạ làm chủ.") : "Tái định khung và chọn bước đi chủ động.")
            };
          })
        };
      }),
      protocol: protocol.map(function (d, i) {
        return { day: i + 1, title: d.title || ("Ngày " + (i + 1)), task: d.task || "" };
      })
    };
  }

  function buildThinkingCardFromResult(res, meta) {
    var cleanBp = normalizeStudioBlueprint(res && res.blueprint);
    var osBp = toMindsetOsPageBlueprint(cleanBp, res);
    var fcs = Array.isArray(res && res.flashcards) ? res.flashcards : [];
    var steps = Array.isArray(res && res.actionSteps) ? res.actionSteps.filter(Boolean) : [];
    var tips = Array.isArray(res && res.tips) ? res.tips.filter(Boolean) : [];
    var themes = ["t-aurora", "t-indigo", "t-rose", "t-cyan", "t-green", "t-amber"];
    var existingCount = getCustomThinkingCards().length;
    var ref0 = (cleanBp && cleanBp.reframes && cleanBp.reframes[0]) || osBp.worldview.reframingMatrix[0] || {};
    var firstFc = fcs[0] || {};
    var cardSteps = [];
    if (cleanBp && cleanBp.stages && cleanBp.stages.length) {
      cardSteps = cleanBp.stages.slice(0, 4).map(function (s) {
        return [s.name || s.time || "Chặng hành động", (s.summary || "") + (s.mentalSwitch ? " · Chuyển mạch: " + s.mentalSwitch : "")];
      });
    } else if (steps.length) {
      cardSteps = steps.slice(0, 4).map(function (st, i) { return ["Bước " + (i + 1) + " · Hành động ngay", st]; });
    } else if (osBp.journey && osBp.journey.length) {
      cardSteps = osBp.journey.slice(0, 4).map(function (j) { return [j.title, j.summary + (j.mindsetSwitch ? " · " + j.mindsetSwitch : "")]; });
    }
    if (!cardSteps.length) {
      cardSteps = [
        ["Khóa quyết định", "Chốt điều cần làm từ trước thay vì chờ cảm hứng."],
        ["Cắt ma sát 5 giây", "Thực hiện hành động vật lý nhỏ nhất trước khi não kịp thương lượng."],
        ["Giữ nhịp & ghi nhận", "Đánh dấu tiến độ để neo bản sắc mới."]
      ];
    }
    var cleanTitle = res.title || (cleanBp && cleanBp.title) || "Thẻ Tư Duy AI";
    var quote = (cleanBp && cleanBp.identity) || (osBp.worldview && osBp.worldview.identityStatement) || res.subtitle || res.metaLine || ("“" + cleanTitle + " — tái định khung và hành động ngay.”");
    if (quote.length > 170) quote = quote.slice(0, 167).trim() + "…";
    var desc = res.subtitle || res.metaLine || (res.markdown || "").replace(/[#*|`>\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
    var card = {
      id: "usr-" + Date.now() + "-" + Math.floor(Math.random() * 900 + 100),
      isCustom: true,
      sourceProjectId: state.currentItemId || null,
      title: "Thẻ tư duy " + cleanTitle,
      shortTitle: cleanTitle,
      desc: desc,
      kicker: "✦ Thẻ AI · " + (res.badge || "AI Dashboard"),
      themeClass: themes[existingCount % themes.length],
      quote: quote,
      defaultView: ref0.defaultMind || firstFc.defaultBrain || tips[0] || "Phản ứng theo quán tính cũ khi gặp ma sát.",
      masterView: ref0.masterMind || firstFc.mentalSwitch || steps[0] || "Tái định khung tình huống và thực thi hành động nhỏ ngay lập tức.",
      term: (ref0.glossary && ref0.glossary.term) || ref0.term || firstFc.psychTerm || "Tái định khung nhận thức (Cognitive Reframing)",
      steps: cardSteps.slice(0, 4),
      actions: [
        { label: "Mở trong Mindset OS 5 lớp →", href: "./mindset-os.html", primary: true },
        { label: "Luyện 18 Flashcards", href: "./mindset-flashcards.html", primary: false },
        { label: "Tạo thẻ mới ở Dashboard", href: "./dashboard.html", primary: false }
      ],
      meta: meta || null,
      createdAt: new Date().toISOString()
    };
    return { card: card, cleanBp: cleanBp, osBp: osBp };
  }

  function saveThinkingCard(res, meta) {
    if (!res) return null;
    var built = buildThinkingCardFromResult(res, meta);
    try {
      var list = getCustomThinkingCards().filter(function (c) { return c && c.sourceProjectId !== state.currentItemId; });
      list.unshift(built.card);
      localStorage.setItem(CUSTOM_TC_KEY, JSON.stringify(list.slice(0, 12)));
      // Bridge to Mindset OS 5 lớp page so "Mở trong Mindset OS" shows this exact blueprint
      localStorage.setItem(OS_PAGE_BP_KEY, JSON.stringify(built.osBp));
      if (built.cleanBp && built.cleanBp.reframes.length && built.cleanBp.stages.length >= 2) {
        var savedStudio = JSON.parse(localStorage.getItem(BLUEPRINTS_KEY) || "null");
        var studioList = Array.isArray(savedStudio) ? savedStudio : [];
        var idx = studioList.findIndex(function (b) { return b && b.id === built.cleanBp.id; });
        if (idx >= 0) studioList[idx] = built.cleanBp; else studioList.push(built.cleanBp);
        localStorage.setItem(BLUEPRINTS_KEY, JSON.stringify(studioList));
      }
      return built.card;
    } catch (e) {
      showToast("Không thể lưu Thẻ Tư Duy vào trình duyệt.");
      return null;
    }
  }

  function findUserProject(id) {
    return state.userProjects.find(function (p) { return p.id === id; }) || null;
  }

  async function runCompose() {
    if (state.busy) return;
    var prompt = document.getElementById("promptInput").value.trim();
    if (!prompt) {
      document.getElementById("promptInput").focus();
      showToast("Nhập điều Hoàng muốn tạo trước đã!");
      return;
    }

    // Close popovers
    document.getElementById("plusPopover").classList.remove("open");
    document.getElementById("modePopover").classList.remove("open");

    setBusy(true);
    setHeroStatus("busy", "Đang đạo diễn nội dung... 0s");
    var startAt = Date.now();
    var timer = setInterval(function () {
      var sec = Math.floor((Date.now() - startAt) / 1000);
      setHeroStatus("busy", "DeepSeek đang đạo diễn nội dung... " + sec + "s");
    }, 1000);

    state.abortController = new AbortController();
    try {
      var headers = { "Content-Type": "application/json" };
      var pin = getPin();
      if (pin) headers["X-Gateway-Pin"] = pin;

      var resp = await fetch(WORKER_URL + "/api/compose", {
        method: "POST",
        headers: headers,
        body: JSON.stringify({ prompt: prompt, target: state.target, tone: state.tone }),
        signal: state.abortController.signal
      });

      var data = await resp.json().catch(function () { return null; });
      if (!resp.ok || !data || !data.ok) {
        throw new Error((data && data.error) || ("HTTP " + resp.status));
      }

      var res = data.result || {
        title: prompt.slice(0, 80),
        subtitle: "",
        badge: "AI CONTENT",
        markdown: data.rawMarkdown || "",
        actionSteps: [],
        tips: [],
        flashcards: [],
        blueprint: null,
        seoTitle: prompt.slice(0, 65),
        seoDescription: "",
        seoSlug: slugify(prompt.slice(0, 60)),
        seoKeywords: []
      };
      if (data.rawMarkdown && !res.markdown) res.markdown = data.rawMarkdown;

      var projId = "proj-" + Date.now();
      var projectRecord = {
        id: projId,
        title: res.title || "Nội dung AI",
        desc: (res.subtitle || res.markdown || "").replace(/[#*|\n]/g, " ").trim().slice(0, 110),
        target: state.target,
        result: res,
        meta: data.meta || null,
        createdAt: new Date().toISOString()
      };
      state.userProjects.unshift(projectRecord);
      state.userProjects = state.userProjects.slice(0, 12);
      saveUserProjects();

      var dur = data.meta && data.meta.durationMs ? (data.meta.durationMs / 1000).toFixed(1) : ((Date.now() - startAt) / 1000).toFixed(1);
      setHeroStatus("ok", 'Đã xong "' + (res.title || "Nội dung") + '" trong ' + dur + 's — lưu vào thư viện');
      showToast("Đã tạo xong nội dung!");

      renderGallery();
      openWorkspace(res, data.meta || null, projId);
    } catch (err) {
      if (err && err.name === "AbortError") {
        setHeroStatus("info", "Đã hủy yêu cầu tạo nội dung.");
      } else {
        setHeroStatus("err", "Lỗi: " + (err && err.message ? err.message : "Không thể kết nối Worker"));
      }
    } finally {
      clearInterval(timer);
      setBusy(false);
      state.abortController = null;
    }
  }

  async function checkWorkerHealth() {
    try {
      var r = await fetch(WORKER_URL + "/api/health", { cache: "no-store" });
      var j = await r.json();
      if (!j || !j.hasApiKey) {
        setHeroStatus("err", "Worker chưa nạp OPENCODE_API_KEY");
      }
    } catch (e) {
      setHeroStatus("err", "Mất kết nối Cloudflare Worker");
    }
  }

  function init() {
    mountSnowflakes();
    loadPersistent();
    setTarget("article");
    setTone("thuc-chien-sac-ben");
    renderGallery();

    var promptEl = document.getElementById("promptInput");
    // Prefill from homepage composer link (?prompt=...&target=...)
    try {
      var params = new URLSearchParams(window.location.search);
      var preTarget = params.get("target");
      var prePrompt = params.get("prompt");
      if (preTarget === "article" || preTarget === "mindset_os" || preTarget === "flashcards" || preTarget === "combo") {
        setTarget(preTarget);
      }
      if (prePrompt) {
        promptEl.value = prePrompt;
        updatePromptCount();
        setTimeout(function () { promptEl.focus(); }, 80);
      }
    } catch (e) {}
    promptEl.addEventListener("input", updatePromptCount);
    promptEl.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runCompose();
      }
    });

    // Plus popover
    var plusBtn = document.getElementById("plusBtn");
    var plusPop = document.getElementById("plusPopover");
    plusBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      document.getElementById("modePopover").classList.remove("open");
      plusPop.classList.toggle("open");
    });

    plusPop.querySelectorAll("[data-append]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        promptEl.value = (promptEl.value || "") + btn.getAttribute("data-append");
        updatePromptCount();
        plusPop.classList.remove("open");
        promptEl.focus();
        showToast("Đã chèn yêu cầu vào prompt.");
      });
    });

    plusPop.querySelectorAll("[data-tpl]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var t = TEMPLATES[Number(btn.getAttribute("data-tpl"))];
        if (!t) return;
        setTarget(t.target);
        promptEl.value = t.prompt;
        updatePromptCount();
        plusPop.classList.remove("open");
        promptEl.focus();
        showToast("Đã nạp mẫu prompt.");
      });
    });

    // Mode popover
    var modeBtn = document.getElementById("modeBtn");
    var modePop = document.getElementById("modePopover");
    modeBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      plusPop.classList.remove("open");
      var open = modePop.classList.toggle("open");
      modeBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    modePop.querySelectorAll("[data-target]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setTarget(btn.getAttribute("data-target"));
        modePop.classList.remove("open");
        modeBtn.setAttribute("aria-expanded", "false");
      });
    });

    document.addEventListener("click", function (e) {
      if (!plusPop.contains(e.target) && e.target !== plusBtn) plusPop.classList.remove("open");
      if (!modePop.contains(e.target) && e.target !== modeBtn) {
        modePop.classList.remove("open");
        modeBtn.setAttribute("aria-expanded", "false");
      }
    });

    // Tone icon button cycles tone
    document.getElementById("toneBtn").addEventListener("click", function () {
      var idx = TONE_ROTATION.findIndex(function (t) { return t.id === state.tone; });
      var next = TONE_ROTATION[(idx + 1) % TONE_ROTATION.length];
      setTone(next.id);
      showToast("Giọng điệu: " + next.label);
    });

    // Microphone voice input via Web Speech API
    var rec = null;
    var micBtn = document.getElementById("micBtn");
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      micBtn.addEventListener("click", function () {
        showToast("Trình duyệt chưa hỗ trợ nhập giọng nói (hãy dùng Chrome/Safari mới).");
      });
    } else {
      micBtn.addEventListener("click", function () {
        if (rec) {
          try { rec.stop(); } catch (e) {}
          return;
        }
        try {
          rec = new SR();
          rec.lang = "vi-VN";
          rec.interimResults = true;
          rec.continuous = false;
          var baseVal = promptEl.value ? promptEl.value.trim() + " " : "";
          micBtn.classList.add("recording");
          setHeroStatus("busy", "Đang nghe giọng nói tiếng Việt...");
          rec.onresult = function (ev) {
            var transcript = "";
            for (var i = 0; i < ev.results.length; i++) {
              transcript += ev.results[i][0].transcript;
            }
            promptEl.value = baseVal + transcript;
            updatePromptCount();
          };
          rec.onerror = function () {
            setHeroStatus("ok", "Không nhận được giọng nói, anh có thể gõ trực tiếp.");
          };
          rec.onend = function () {
            micBtn.classList.remove("recording");
            rec = null;
            setHeroStatus("ok", "Cloudflare Worker · deepseek-v4.1-flash");
          };
          rec.start();
        } catch (e) {
          micBtn.classList.remove("recording");
          rec = null;
        }
      });
    }

    document.getElementById("generateBtn").addEventListener("click", runCompose);

    // Gallery filters
    document.getElementById("filterPills").querySelectorAll(".fpill").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.filter = btn.getAttribute("data-filter");
        document.querySelectorAll("#filterPills .fpill").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        renderGallery();
      });
    });

    // Search
    document.getElementById("searchInput").addEventListener("input", function (e) {
      state.search = e.target.value || "";
      renderGallery();
    });

    // View all toggles
    document.getElementById("viewAllBtn").addEventListener("click", function () {
      state.mode = state.mode === "all" ? "recent" : "all";
      document.getElementById("viewAllBtn").querySelector("span").textContent = state.mode === "all" ? "Thu gọn" : "Xem tất cả";
      renderGallery();
    });

    // Workspace overlay controls
    document.getElementById("wsBackBtn").addEventListener("click", closeWorkspace);
    document.getElementById("wsCloseBtn").addEventListener("click", closeWorkspace);
    document.getElementById("workspaceOverlay").addEventListener("click", function (e) {
      if (e.target === this) closeWorkspace();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (document.getElementById("workspaceOverlay").classList.contains("open")) closeWorkspace();
        document.getElementById("previewModal").classList.remove("open");
        document.getElementById("importModal").classList.remove("open");
      }
    });

    // Toggle published badge on current item
    document.getElementById("togglePubBtn").addEventListener("click", function () {
      if (!state.currentItemId) return;
      state.publishedIds[state.currentItemId] = !state.publishedIds[state.currentItemId];
      saveUserProjects();
      renderGallery();
      renderResult(state.currentResult, state.currentMeta);
      showToast(state.publishedIds[state.currentItemId] ? "Đã đánh dấu xuất bản!" : "Đã bỏ đánh dấu xuất bản.");
    });

    // Result tabs
    document.querySelectorAll(".rtab").forEach(function (btn) {
      btn.addEventListener("click", function () { switchResultPane(btn.getAttribute("data-pane")); });
    });

    // Save to Suite
    document.getElementById("saveThinkingCardBtn").addEventListener("click", function () {
      if (!state.currentResult) return;
      var card = saveThinkingCard(state.currentResult, state.currentMeta);
      if (!card) return;
      var openLib = document.getElementById("openThinkingLibraryBtn");
      if (openLib) {
        openLib.href = "./index.html?card=" + encodeURIComponent(card.id) + "#thinking-cards";
        openLib.style.display = "inline-flex";
      }
      renderResult(state.currentResult, state.currentMeta);
      showToast("✦ Đã lưu thành Thẻ Tư Duy! Bấm “Mở Thư viện Thẻ Tư Duy ↗” để học ngay.");
    });
    document.getElementById("saveBlueprintBtn").addEventListener("click", function () {
      if (state.currentResult) {
        var bp = state.currentResult.blueprint;
        if (bp) {
          saveBlueprintToSuite(bp);
          var clean = normalizeStudioBlueprint(bp);
          try { localStorage.setItem(OS_PAGE_BP_KEY, JSON.stringify(toMindsetOsPageBlueprint(clean, state.currentResult))); } catch (e) {}
        } else {
          // Synthesize Mindset OS 5 lớp blueprint from article/flashcards
          var built = buildThinkingCardFromResult(state.currentResult, state.currentMeta);
          try {
            localStorage.setItem(OS_PAGE_BP_KEY, JSON.stringify(built.osBp));
            showToast("✦ Đã tạo & lưu bộ Mindset OS 5 lớp từ nội dung này!");
          } catch (e) { showToast("Không thể lưu Mindset OS 5 lớp."); }
        }
      }
    });
    document.getElementById("saveFlashcardsBtn").addEventListener("click", function () {
      if (state.currentResult && state.currentResult.flashcards) {
        saveFlashcardsToSuite(state.currentResult.flashcards);
      }
    });

    // Preview modal
    document.getElementById("previewPageBtn").addEventListener("click", function () {
      var res = state.currentResult;
      if (!res) return;
      document.getElementById("previewModalBody").innerHTML =
        '<div style="background:#111115;border:1px solid var(--border);border-radius:18px;padding:22px 24px;line-height:1.65">' +
        '<span class="ws-pill">' + esc(res.badge || "AI CONTENT") + '</span>' +
        '<h1 style="margin:10px 0 6px;font-size:1.5rem;letter-spacing:-0.025em">' + esc(res.title || "") + '</h1>' +
        (res.subtitle ? '<p style="margin:0 0 16px;color:var(--muted)">' + esc(res.subtitle) + '</p>' : '') +
        '<div id="modalArticleBody" class="draft-preview" style="padding:0;border:none;background:transparent"></div>' +
        '</div>';
      renderArticleMarkdown(document.getElementById("modalArticleBody"), res.markdown || "");
      document.getElementById("previewModal").classList.add("open");
    });
    document.getElementById("closePreviewBtn").addEventListener("click", function () {
      document.getElementById("previewModal").classList.remove("open");
    });
    document.getElementById("previewModal").addEventListener("click", function (e) {
      if (e.target === this) this.classList.remove("open");
    });

    // Download / copy actions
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
      try {
        await navigator.clipboard.writeText("# " + (res.title || "") + "\n\n" + (res.markdown || ""));
        showToast("Đã sao chép Markdown.");
      } catch (e) { showToast("Không thể sao chép tự động."); }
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
      var payload = { exportedAt: new Date().toISOString(), currentResult: state.currentResult, userProjects: state.userProjects };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mindset-dashboard-export.json";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Đã xuất dữ liệu Dashboard.");
    });

    // Import modal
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
        if (parsed.currentResult) res = parsed.currentResult;
        else if (parsed.worldview && parsed.journey) {
          res = {
            title: parsed.meta && parsed.meta.name ? parsed.meta.name : "Mindset OS Blueprint",
            subtitle: parsed.worldview.identityStatement || "",
            badge: "IMPORTED BLUEPRINT",
            markdown: "### Bản sắc lõi\n" + (parsed.worldview.identityStatement || ""),
            actionSteps: [], tips: [], flashcards: [],
            blueprint: parsed,
            seoTitle: parsed.meta && parsed.meta.name ? parsed.meta.name : "Mindset OS",
            seoDescription: parsed.worldview.identityStatement || "",
            seoSlug: slugify(parsed.meta && parsed.meta.name ? parsed.meta.name : "mindset-os"),
            seoKeywords: []
          };
        } else res = parsed;
        var pid = "imp-" + Date.now();
        state.userProjects.unshift({ id: pid, title: res.title || "Imported", desc: res.subtitle || "", target: state.target, result: res, meta: { provider: "imported", model: "json" }, createdAt: new Date().toISOString() });
        saveUserProjects();
        renderGallery();
        document.getElementById("importModal").classList.remove("open");
        openWorkspace(res, { provider: "imported", model: "json" }, pid);
        showToast("Đã nạp nội dung từ JSON.");
      } catch (e) {
        showToast("JSON không hợp lệ: " + e.message);
      }
    });

    checkWorkerHealth();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
