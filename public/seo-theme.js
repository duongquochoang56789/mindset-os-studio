(function(){
  var KEY = "mindset_seo_theme_v1";
  function apply(t){
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("mindset_os_theme_v1", t); localStorage.setItem("mindset_flashcards_theme_v2", t); localStorage.setItem(KEY, t); } catch(e){}
  }
  var saved = "light";
  try { saved = localStorage.getItem(KEY) || localStorage.getItem("mindset_os_theme_v1") || "light"; } catch(e){}
  apply(saved);
  var btn = document.getElementById("themeToggle");
  if (btn) btn.addEventListener("click", function(){
    var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    apply(next);
  });
})();
