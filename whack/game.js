/* ===== 打地鼠 · 星球版 =====
   玩法：30 秒一局，地鼠从 9 个洞里冒头，点中得分；连击加成最高 5 倍。
   约束：不请求任何外部素材（地鼠用 emoji，洞口用纯 CSS），不用后台、不用账号。
   兜底：window.onerror / unhandledrejection 各注册一处，出错给中文提示，不白屏；
        音效、存储、分享、复制全部 try/catch 兜住，单点失败不影响玩法。 */
(function (global) {
  "use strict";

  /* ========== 一、共用小工具层 ========== */
  var GS = {};

  GS.$ = function (id) { return document.getElementById(id); };

  GS.on = function (node, type, fn, opts) {
    if (!node) return;
    try { node.addEventListener(type, fn, opts || false); } catch (e) { /* 绑定失败不影响玩法 */ }
  };

  /* ---------- 崩溃兜底：任一未捕获错误都给一行中文提示，绝不白屏 ---------- */
  var crashShown = 0;
  function showCrash(line, where) {
    try {
      var bar = GS.$("crashBar");
      if (bar) {
        bar.textContent = "出了点小问题：" + line + "。刷新页面就能接着玩（" + where + "）";
        bar.classList.add("is-on");
      }
      crashShown++;
    } catch (e) { /* 提示条都挂不上时只能静默，不影响页面已有内容 */ }
  }

  // 注册点 1：脚本运行时错误、资源加载错误都会走到这里
  global.onerror = function (message, source, lineno, colno, error) {
    var text = (error && error.message) ? error.message : (message || "未知错误");
    showCrash(String(text).slice(0, 120), "脚本第 " + (lineno || "?") + " 行");
    return false; /* 不吞掉浏览器默认日志 */
  };

  // 注册点 2：Promise 里没被 catch 的拒绝
  global.addEventListener("unhandledrejection", function (ev) {
    var reason = ev && ev.reason;
    var text = (reason && reason.message) ? reason.message : String(reason || "未知的异步错误");
    showCrash(text.slice(0, 120), "异步任务");
    if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
  });

  /* ---------- toast ---------- */
  var toastTimer = null;
  GS.toast = function (msg, ms) {
    try {
      var el = GS.$("toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("is-on");
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, ms || 1300);
    } catch (e) { /* 提示失败不影响玩法 */ }
  };

  /* ---------- 本地成绩：localStorage 不可用（隐私模式/被禁用）时自动降级为内存 ---------- */
  var memoryStore = {};
  var storeOK = (function () {
    try {
      var k = "__mole_probe__";
      global.localStorage.setItem(k, "1");
      global.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  })();

  GS.store = {
    available: storeOK,
    get: function (key, fallback) {
      try {
        var raw = storeOK ? global.localStorage.getItem(key) : (memoryStore[key] === undefined ? null : memoryStore[key]);
        if (raw === null || raw === undefined) return fallback;
        var n = parseInt(raw, 10);
        return isNaN(n) ? fallback : n;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try {
        if (storeOK) global.localStorage.setItem(key, String(value));
        else memoryStore[key] = String(value);
      } catch (e) { memoryStore[key] = String(value); }
    }
  };

  /* ---------- 埋点钩子：宿主覆盖 window.__GAME_TRACK__ 即可接走，未接入时为空操作 ---------- */
  GS.track = function (event, data) {
    try {
      if (typeof global.__GAME_TRACK__ === "function") global.__GAME_TRACK__(event, data || {});
    } catch (e) { /* 埋点异常不得影响游戏 */ }
  };

  /* ---------- 广告位接入点预留 ---------- */
  GS.ads = {
    slots: {},
    register: function (slotId, node) { if (slotId && node) GS.ads.slots[slotId] = node; },
    fill: function (slotId, html) {
      var node = GS.ads.slots[slotId];
      if (!node) return false;
      try {
        node.innerHTML = html;
        node.classList.add("is-filled");
        node.setAttribute("data-ad-state", "filled");
        GS.track("ad_fill", { slot: slotId });
        return true;
      } catch (e) { return false; }
    },
    reward: function (slotId) {
      var impl = global.__GAME_ADS__;
      if (impl && typeof impl.reward === "function") {
        try { return Promise.resolve(impl.reward(slotId)); } catch (e) { return Promise.resolve(false); }
      }
      return Promise.resolve(false);
    }
  };
  if (!global.__GAME_ADS__) global.__GAME_ADS__ = GS.ads;

  /* ---------- 分享：四级降级，失败必有中文提示 ----------
     navigator.share → clipboard.writeText → execCommand('copy') → 手动复制面板
     返回值 {ok, via}，via 说明走的是哪一级。 */
  GS.share = (function () {
    function execCopy(text) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-1000px";
        ta.style.left = "0";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        if (ta.setSelectionRange) ta.setSelectionRange(0, ta.value.length);
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return Promise.resolve({ ok: ok, via: ok ? "execCommand" : "" });
      } catch (e) {
        return Promise.resolve({ ok: false, via: "" });
      }
    }

    function viaClipboard(text) {
      try {
        var nav = global.navigator;
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
          return nav.clipboard.writeText(text).then(
            function () { return { ok: true, via: "clipboard" }; },
            function () { return execCopy(text); }
          );
        }
      } catch (e) { /* 落到下一级 */ }
      return execCopy(text);
    }

    function share(opts) {
      var o = opts || {};
      var url = o.url || "";
      var text = o.text || "";
      var full = text ? (url ? text + " " + url : text) : url;
      var nav = global.navigator;
      if (nav && typeof nav.share === "function") {
        try {
          /* 原生面板也先把文字写进剪贴板：用户取消时至少已经复制出去了 */
          var primer = viaClipboard(full);
          return Promise.resolve(nav.share({ title: o.title || "", text: text, url: url })).then(
            function () { return { ok: true, via: "native" }; },
            function () { return primer; }
          );
        } catch (e) { /* 落到剪贴板 */ }
      }
      return viaClipboard(full);
    }

    return { share: share, copy: viaClipboard, execCopy: execCopy };
  })();

  /* ---------- 音效：现场合成，不加载任何音频文件 ----------
     WebAudio 不可用、创建失败、系统策略拦下时，全部调用静默返回，不影响玩法。 */
  GS.sfx = (function () {
    var AC = (global.AGKit ? null : (global.AudioContext || global.webkitAudioContext));
    var supported = !!AC;
    var ctx = null, master = null;
    var enabled = true;

    try { enabled = GS.store.get("mole.sound.muted", 0) !== 1; } catch (e) { enabled = true; }

    function ensure() {
      if (!supported) return null;
      if (ctx) return ctx;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = enabled ? 1 : 0;
        master.connect(ctx.destination);
      } catch (e) {
        supported = false;
        ctx = null;
        return null;
      }
      return ctx;
    }

    function resume() {
      if (!ctx) return;
      try { if (ctx.state === "suspended" && ctx.resume) ctx.resume(); } catch (e) { /* 恢复失败不影响玩法 */ }
    }

    function beep(freq, dur, type, gain, slideTo) {
      if (!enabled) return;
      var c = ensure();
      if (!c) return;
      try {
        var osc = c.createOscillator();
        var g = c.createGain();
        osc.type = type || "sine";
        osc.frequency.value = freq;
        if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, c.currentTime + dur);
        g.gain.value = gain || 0.16;
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
        osc.connect(g);
        g.connect(master);
        osc.start();
        osc.stop(c.currentTime + dur);
      } catch (e) { /* 单次音效失败忽略 */ }
    }

    return {
      supported: supported,
      unlock: function () { ensure(); resume(); },
      hit: function () { beep(680, 0.1, "triangle", 0.2, 940); },
      gold: function () { beep(880, 0.14, "triangle", 0.22, 1320); },
      miss: function () { beep(190, 0.12, "sawtooth", 0.1, 120); },
      over: function () { beep(420, 0.26, "sine", 0.16, 220); },
      toggle: function () {
        enabled = !enabled;
        try { GS.store.set("mole.sound.muted", enabled ? 0 : 1); } catch (e) { /* 存不下也无所谓 */ }
        if (master) { try { master.gain.value = enabled ? 1 : 0; } catch (e) { /* 忽略 */ } }
        return enabled;
      },
      isOn: function () { return enabled; }
    };
  })();

  /* ========== 二、游戏本体 ========== */
  var HOLES = 9;
  var ROUND_SEC = 30;
  var SPAWN_MS_START = 620;   /* 开局出鼠间隔 */
  var SPAWN_MS_MIN = 300;     /* 越玩越快，最快到这里 */
  var UP_MS_START = 1150;     /* 地鼠停留时间 */
  var UP_MS_MIN = 620;
  var BASE_NORMAL = 10;
  var BASE_GOLD = 30;
  var MAX_MULT = 5;

  var state = {
    running: false,
    score: 0,
    combo: 0,
    hits: 0,
    misses: 0,
    golds: 0,
    leftMs: ROUND_SEC * 1000,
    best: 0,
    holes: [],          /* {node, mole, up, gold, until, id} */
    spawnTimer: 0,
    rafId: 0,
    lastTs: 0,
    nextSpawnMs: SPAWN_MS_START,
    upMs: UP_MS_START,
    ending: false
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function buildGrid() {
    var grid = GS.$("grid");
    if (!grid) return;
    grid.innerHTML = "";
    state.holes = [];
    for (var i = 0; i < HOLES; i++) {
      var hole = el("div", "hole");
      hole.setAttribute("data-hole", String(i));
      var mole = el("span", "mole", "🐹");
      mole.setAttribute("aria-hidden", "true");
      hole.appendChild(mole);
      grid.appendChild(hole);
      state.holes.push({ node: hole, mole: mole, up: false, gold: false, until: 0, id: i });
    }
    GS.on(grid, "pointerdown", onPointerDown, { passive: false });
  }

  function multiplier() {
    if (state.combo >= 10) return 5;
    if (state.combo >= 7) return 4;
    if (state.combo >= 5) return 3;
    if (state.combo >= 3) return 2;
    return 1;
  }

  function paintHud() {
    try {
      var sc = GS.$("statScore"); if (sc) sc.textContent = String(state.score);
      var cb = GS.$("statCombo"); if (cb) {
        cb.textContent = "x" + multiplier();
        if (state.combo >= 3) cb.classList.add("hot"); else cb.classList.remove("hot");
      }
      var tm = GS.$("statTime");
      var secs = Math.max(0, Math.ceil(state.leftMs / 1000));
      if (tm) tm.textContent = String(secs);
      var statTime = tm ? tm.parentNode : null;
      if (statTime) {
        if (secs <= 5 && state.running) statTime.classList.add("is-low"); else statTime.classList.remove("is-low");
      }
      var best = GS.$("bestLine");
      if (best) best.textContent = "最高纪录：" + state.best + " 分";
    } catch (e) { /* HUD 出错不影响点击判定 */ }
  }

  function holeAt(ev) {
    var node = ev.target;
    while (node && node !== document.body) {
      if (node.classList && node.classList.contains("hole")) return node;
      node = node.parentNode;
    }
    return null;
  }

  function onPointerDown(ev) {
    if (!state.running) return;
    try { ev.preventDefault(); } catch (e) { /* 某些浏览器不给拦，忽略 */ }
    var hole = holeAt(ev);
    if (!hole) return;
    var idx = parseInt(hole.getAttribute("data-hole"), 10);
    tapAt(idx, hole);
  }

  function tapAt(idx, holeNode) {
    var h = state.holes[idx];
    if (!h) return false;
    var hole = holeNode || h.node;
    if (h.up) {
      var base = h.gold ? BASE_GOLD : BASE_NORMAL;
      var gain = base * multiplier();
      state.score += gain;
      state.combo += 1;
      state.hits += 1;
      if (h.gold) state.golds += 1;
      h.up = false;
      h.until = 0;
      h.mole.classList.remove("is-up");
      h.mole.classList.add("is-hit");
      setTimeout(function () {
        try { h.mole.classList.remove("is-hit"); } catch (e) { /* 忽略 */ }
      }, 130);
      if (h.gold) GS.sfx.gold(); else GS.sfx.hit();
      hole.classList.add("is-boost");
      setTimeout(function () { try { hole.classList.remove("is-boost"); } catch (e) {} }, 180);
      floatScore(hole, "+" + gain + (h.gold ? " 金星!" : ""));
      paintHud();
      GS.track("hit", { score: gain, gold: h.gold, combo: state.combo });
      return true;
    }
    /* 点空：断连击，给红框反馈 */
    state.combo = 0;
    state.misses += 1;
    GS.sfx.miss();
    hole.classList.add("is-fault");
    setTimeout(function () { try { hole.classList.remove("is-fault"); } catch (e) {} }, 200);
    paintHud();
    GS.track("miss", {});
    return false;
  }

  function floatScore(hole, text) {
    try {
      var p = el("span", "pop", text);
      hole.appendChild(p);
      setTimeout(function () {
        try { if (p.parentNode) p.parentNode.removeChild(p); } catch (e) { /* 忽略 */ }
      }, 760);
    } catch (e) { /* 浮分数失败不影响得分 */ }
  }

  function spawnOne() {
    if (!state.running) return;
    var free = [];
    for (var i = 0; i < state.holes.length; i++) if (!state.holes[i].up) free.push(i);
    if (!free.length) return;
    var idx = free[Math.floor(Math.random() * free.length)];
    var h = state.holes[idx];
    var goldChance = 0.15;
    h.gold = Math.random() < goldChance;
    h.up = true;
    h.mole.textContent = h.gold ? "⭐🐹" : "🐹";
    h.mole.classList.toggle("is-gold", h.gold);
    h.mole.classList.add("is-up");
    h.until = performance.now() + state.upMs * (h.gold ? 0.8 : 1);
    GS.track("spawn", { gold: h.gold });
  }

  function tick(ts) {
    if (!state.running) return;
    if (!state.lastTs) state.lastTs = ts;
    var dt = Math.min(200, ts - state.lastTs);
    state.lastTs = ts;

    state.leftMs -= dt;
    /* 到点缩回的地鼠自动收，超时不算分 */
    for (var i = 0; i < state.holes.length; i++) {
      var h = state.holes[i];
      if (h.up && h.until && ts >= h.until) {
        h.up = false;
        h.mole.classList.remove("is-up", "is-gold");
      }
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnOne();
      state.spawnTimer = state.nextSpawnMs;
    }

    /* 越玩越快，但有下限 */
    if (state.leftMs > 0) {
      var progress = 1 - state.leftMs / (ROUND_SEC * 1000);
      state.nextSpawnMs = SPAWN_MS_START - (SPAWN_MS_START - SPAWN_MS_MIN) * progress;
      state.upMs = UP_MS_START - (UP_MS_START - UP_MS_MIN) * progress;
    }

    paintHud();
    if (state.leftMs <= 0) { endRound(); return; }
    state.rafId = global.requestAnimationFrame(tick);
  }

  function startRound() {
    try {
      state.running = true;
      state.ending = false;
      state.score = 0;
      state.combo = 0;
      state.hits = 0;
      state.misses = 0;
      state.revived = false;
      state.golds = 0;
      state.leftMs = ROUND_SEC * 1000;
      state.nextSpawnMs = SPAWN_MS_START;
      state.upMs = UP_MS_START;
      state.spawnTimer = 260;
      state.lastTs = 0;
      for (var i = 0; i < state.holes.length; i++) {
        var h = state.holes[i];
        h.up = false; h.gold = false; h.until = 0;
        h.mole.classList.remove("is-up", "is-gold", "is-hit");
        h.node.classList.remove("is-boost", "is-fault");
      }
      var field = GS.$("field");
      if (field) { field.classList.remove("is-idle"); field.classList.add("is-running"); }
      GS.hideModal("startScreen");
      GS.hideModal("resultScreen");
      GS.sfx.unlock();
      paintHud();
      if (state.rafId) { try { global.cancelAnimationFrame(state.rafId); } catch (e) {} }
      state.rafId = global.requestAnimationFrame(tick);
      GS.track("round_start", {});
    } catch (e) {
      showCrash("开局失败", "开始游戏");
    }
  }

  function endRound(reason) {
    if (!state.running || state.ending) return;
    state.ending = true;
    state.running = false;
    try { if (state.rafId) global.cancelAnimationFrame(state.rafId); } catch (e) {}
    state.rafId = 0;
    for (var i = 0; i < state.holes.length; i++) {
      var h = state.holes[i];
      h.up = false; h.mole.classList.remove("is-up", "is-gold");
    }
    var field = GS.$("field");
    if (field) {
      field.classList.remove("is-running");
      field.classList.add("is-idle");
    }
    var isBest = false;
    if (state.score > state.best) { state.best = state.score; isBest = true; GS.store.set("mole.best", state.best); }
    GS.sfx.over();
    try {
      var kick = GS.$("resultKicker");
      if (kick) kick.textContent = reason === "revive" ? "复活结束" : "时间到";
      var rs = GS.$("resultScore");
      if (rs) rs.textContent = String(state.score);
      var lead = GS.$("resultLead");
      if (lead) {
        lead.innerHTML = "点中 <b>" + state.hits + "</b> 只，金星 <b>" + state.golds + "</b> 只，点空 " + state.misses +
          " 次。" + (isBest ? "<br><b>新纪录！</b>" : "<br>最高纪录 " + state.best + " 分");
      }
      var share = GS.$("shareStatus");
      if (share) share.textContent = "";
      var revive = GS.$("btnRevive");
      if (revive) revive.disabled = !!state.revived;
      GS.showModal("resultScreen");
    } catch (e) {
      showCrash("结算页没能正常显示", "结算");
    }
    GS.track("round_end", { score: state.score, hits: state.hits, misses: state.misses, golds: state.golds });
  }

  /* 覆盖层显隐（数据与 DOM 都兜住） */
  GS.showModal = function (id) {
    try {
      var n = GS.$(id);
      if (n) { n.classList.remove("is-hidden"); n.removeAttribute("aria-hidden"); }
    } catch (e) { /* 忽略 */ }
  };
  GS.hideModal = function (id) {
    try {
      var n = GS.$(id);
      if (n) { n.classList.add("is-hidden"); n.setAttribute("aria-hidden", "true"); }
    } catch (e) { /* 忽略 */ }
  };

  /* ---------- 分享入口 ---------- */
  function shareResult() {
    var status = GS.$("shareStatus");
    var text = "我在《打地鼠·星球版》打了 " + state.score + " 分（点中 " + state.hits + " 只，最高连击 x" +
      multiplier() + "），你能超过我吗？";
    var url = location.href.split("#")[0];
    var done = function (res) {
      try {
        if (res && res.ok) {
          if (res.via === "native") {
            status.textContent = "已打开系统分享面板，也可以手动粘贴给朋友";
          } else {
            status.textContent = "成绩已复制，去粘贴给朋友";
          }
        } else {
          /* 所有自动复制都失败时，给手动复制兜底，不静默失败 */
          status.textContent = "自动复制没成功，长按下面这行成绩手动复制：" + text;
        }
      } catch (e) { /* 提示失败不影响其他功能 */ }
      GS.track("share", { ok: !!(res && res.ok), via: (res && res.via) || "none" });
    };
    try {
      GS.share.share({ title: "打地鼠 · 星球版", text: text, url: url }).then(done, function () { done({ ok: false }); });
    } catch (e) {
      done({ ok: false });
    }
  }

  /* ---------- 复活：走广告位接入点，未接广告时明确提示，不假装成功 ---------- */
  function revive() {
    if (state.revived) { GS.toast("本局复活机会已用完"); return; }
    var btn = GS.$("btnRevive");
    if (btn) btn.disabled = true;
    GS.ads.reward("reward_revive").then(function (ok) {
      if (ok === true) {
        state.ending = false;
        state.running = true;
        state.leftMs = 10000;
        state.revived = true;
        state.spawnTimer = 160;
        state.lastTs = 0;
        var field = GS.$("field");
        if (field) { field.classList.remove("is-idle"); field.classList.add("is-running"); }
        GS.hideModal("resultScreen");
        GS.toast("复活成功，再给 10 秒");
        state.rafId = global.requestAnimationFrame(tick);
      } else {
        if (btn) btn.disabled = false;
        GS.toast("这局没接广告，复活先不开");
      }
    }, function () {
      if (btn) btn.disabled = false;
      GS.toast("这局没接广告，复活先不开");
    });
  }

  /* ---------- 启动 ---------- */
  function init() {
    try {
      buildGrid();
      state.best = GS.store.get("mole.best", 0);
      paintHud();
      var field = GS.$("field");
      if (field) field.classList.add("is-idle");

      GS.on(GS.$("btnStart"), "click", function () { startRound(); });
      GS.on(GS.$("btnAgain"), "click", function () { startRound(); });
      GS.on(GS.$("btnRestart"), "click", function () { startRound(); });
      GS.on(GS.$("btnShareLink"), "click", shareResult);
      GS.on(GS.$("btnRevive"), "click", revive);
      GS.on(GS.$("btnSound"), "click", function () {
        var on = GS.sfx.toggle();
        var btn = GS.$("btnSound");
        if (btn) {
          btn.textContent = on ? "音效开" : "音效关";
          btn.setAttribute("aria-pressed", on ? "true" : "false");
        }
        GS.toast(on ? "音效已打开" : "音效已关闭");
      });

      /* 首次手势解锁音频，符合移动端自动播放策略 */
      var unlock = function () { GS.sfx.unlock(); };
      GS.on(document, "pointerdown", unlock, { once: true, passive: true });
      GS.on(document, "keydown", unlock, { once: true });

      GS.ads.register("reward_revive", GS.$("adSlot"));
      GS.on(document, "visibilitychange", function () {
        if (document.hidden && state.running) { state.lastTs = 0; }
      });
    } catch (e) {
      showCrash("初始化没跑完", "启动");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  /* 调试/自检用：只读查询与手动驱动，不影响正常玩法 */
  global.__MOLE__ = {
    start: function () { startRound(); },
    stop: function () { endRound(); },
    spawnAt: function (i, gold) {
      if (!state.running) return false;
      var h = state.holes[i];
      if (!h) return false;
      h.up = true;
      h.gold = !!gold;
      h.mole.textContent = h.gold ? "⭐🐹" : "🐹";
      h.mole.classList.toggle("is-gold", h.gold);
      h.mole.classList.add("is-up");
      h.until = performance.now() + state.upMs;
      return true;
    },
    tap: function (i) { return tapAt(i); },
    state: function () {
      return {
        running: state.running, score: state.score, combo: state.combo, hits: state.hits,
        misses: state.misses, golds: state.golds, leftMs: Math.round(state.leftMs),
        up: state.holes.map(function (h) { return h.up; }), best: state.best,
        crashes: crashShown, sound: GS.sfx.isOn(), store: GS.store.available
      };
    }
  };
})(window);
