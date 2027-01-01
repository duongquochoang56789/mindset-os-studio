/* Mindset OS Suite — Shared Lovable Theme Bootstrap
 * 1) Locks default theme to dark Lovable across every page via data-theme="dark".
 * 2) Injects subtle floating snowflakes on pages that do not already mount their own snow layer.
 * 3) Keeps legacy theme toggle buttons functional as an optional high-contrast fallback.
 */
(function () {
  "use strict";

  var html = document.documentElement;
  html.setAttribute("data-theme", "dark");

  // Mark pages that already have dashboard's dedicated backdrop to avoid double painting
  function hasDashboardBackdrop() {
    return Boolean(document.querySelector(".backdrop")) || /\/dashboard\.html$/i.test(location.pathname);
  }
  if (hasDashboardBackdrop()) {
    if (document.body) document.body.classList.add("has-dashboard-backdrop");
    else document.addEventListener("DOMContentLoaded", function () { document.body.classList.add("has-dashboard-backdrop"); });
  }

  // Inject soft Lovable snowflakes once on non-dashboard pages
  function mountSharedSnow() {
    if (hasDashboardBackdrop() || document.getElementById("lv-snow-layer")) return;
    var layer = document.createElement("div");
    layer.id = "lv-snow-layer";
    layer.setAttribute("aria-hidden", "true");
    var coords = [
      [7, 14, 17, 0.65], [15, 44, 20, 0.72], [23, 22, 15, 0.60], [31, 68, 19, 0.74],
      [39, 30, 23, 0.82], [47, 52, 16, 0.64], [55, 19, 20, 0.74], [63, 64, 18, 0.68],
      [71, 28, 22, 0.80], [79, 50, 16, 0.62], [87, 24, 19, 0.72], [93, 58, 15, 0.60]
    ];
    var svg = '<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="3.34" y1="7" x2="20.66" y2="17"/><line x1="20.66" y1="7" x2="3.34" y2="17"/><path d="M12 5l-2-2M12 5l2-2M12 19l-2 2M12 19l2 2M6.5 9l-2.8-.4M6.5 9l-.8-2.7M17.5 15l2.8.4M17.5 15l.8 2.7M17.5 9l2.8-.4M17.5 9l.8-2.7M6.5 15l-2.8.4M6.5 15l-.8 2.7"/></svg>';
    layer.innerHTML = coords.map(function (c, idx) {
      var delay = (idx * 0.45).toFixed(2);
      var dur = (7.0 + (idx % 4) * 1.2).toFixed(1);
      return '<span class="lv-snow" style="left:' + c[0] + '%;top:' + c[1] + '%;width:' + c[2] + 'px;height:' + c[2] + 'px;opacity:' + c[3] + ';animation-delay:-' + delay + 's;animation-duration:' + dur + 's;">' + svg + '</span>';
    }).join("");
    document.body.appendChild(layer);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountSharedSnow);
  } else {
    mountSharedSnow();
  }
})();
