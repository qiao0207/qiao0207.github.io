/* ===== 全局异常兜底：任何未捕获的报错都显示一行中文提示，不白屏、不静默 ===== */
(function () {
  var BOX_ID = "__crashBanner";
  var shown = false;
  var TIP = "出了点状况，刷新一下再来";

  function show(text) {
    if (shown) return;
    shown = true;
    var box = null;
    try {
      box = document.getElementById(BOX_ID);
      if (!box) {
        box = document.createElement("div");
        box.id = BOX_ID;
        box.setAttribute("role", "alert");
        box.style.cssText = [
          "position:fixed",
          "left:50%",
          "bottom:16px",
          "transform:translateX(-50%)",
          "max-width:86vw",
          "padding:16px 22px",
          "border-radius:12px",
          "background:rgba(24,18,44,.94)",
          "color:#ffffff",
          "font-size:15px",
          "line-height:1.6",
          "text-align:center",
          "z-index:2147483000",
          "box-shadow:0 8px 26px rgba(0,0,0,.4)"
        ].join(";");
        (document.body || document.documentElement).appendChild(box);
      }
      box.textContent = text;
    } catch (e) {
      /* 连浮层都画不出来时，退成最朴素的一行字，保证不是白屏 */
      try {
        if (document.body) {
          document.body.style.background = document.body.style.background || "#141026";
          var p = document.createElement("p");
          p.style.cssText = "position:relative;z-index:9;padding:24px;color:#fff;font-size:16px;text-align:center";
          p.textContent = text;
          document.body.appendChild(p);
        }
      } catch (e2) {}
    }
  }

  /* ① 同步报错：注册 window.onerror */
  window.onerror = function (msg, src, line, col, err) {
    show(TIP);
    return false;
  };

  /* ② 捕获阶段再挂一次，防止别人覆盖 window.onerror 后漏掉 */
  window.addEventListener("error", function (ev) {
    show(TIP);
  }, true);

  /* ③ Promise 未处理的拒绝 */
  window.addEventListener("unhandledrejection", function (ev) {
    show(TIP);
  });

  /* 供自测触发用 */
  window.__crashBannerShow = show;
})();
