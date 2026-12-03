/* ============================================================
 * AGKit · 统一游戏音频层（程序化合成，零外部音频资源）
 * 三件套：① 循环背景音乐 ② 点击/得分/过关/失败/结算 五种音效
 *          ③ 右上角喇叭一键静音（localStorage 记忆，刷新后保持）
 * 首次用户手势后才创建 AudioContext，遵守浏览器自动播放策略。
 * 任何异常都不抛出，绝不影响游戏玩法。
 * ============================================================ */
(function (global) {
  "use strict";
  if (global.AGKit) return;

  /* ---- 曲目库（BGM，循环播放）---- */
  var TRACKS = {
    runner: { bpm: 142, wave: "square", gain: 0.11, melody: [60, 64, 67, 72, 71, 67, 64, 60, 62, 65, 69, 74, 72, 69, 65, 62], bass: [45, 0, 0, 0, 50, 0, 0, 0, 47, 0, 0, 0, 52, 0, 0, 0], kick: 4 },
    arcade: { bpm: 132, wave: "triangle", gain: 0.15, melody: [72, 76, 79, 76, 72, 76, 79, 81, 79, 76, 72, 76, 74, 72, 69, 0], bass: [48, 0, 0, 0, 53, 0, 0, 0, 55, 0, 0, 0, 53, 0, 0, 0], kick: 4 },
    space:  { bpm: 100, wave: "triangle", gain: 0.13, melody: [67, 69, 72, 74, 76, 74, 72, 69, 67, 72, 69, 67, 64, 67, 69, 72], bass: [43, 0, 0, 0, 43, 0, 0, 0, 48, 0, 0, 0, 50, 0, 0, 0], kick: 8 },
    merge:  { bpm: 108, wave: "triangle", gain: 0.15, melody: [64, 67, 71, 74, 76, 74, 71, 67, 64, 67, 71, 74, 72, 69, 67, 64], bass: [52, 0, 0, 0, 55, 0, 0, 0, 48, 0, 0, 0, 45, 0, 0, 0], kick: 4 },
    quiz:   { bpm: 120, wave: "sine", gain: 0.15, melody: [60, 64, 67, 72, 71, 67, 64, 60, 62, 67, 71, 74, 72, 67, 62, 59], bass: [48, 0, 0, 0, 48, 0, 0, 0, 55, 0, 0, 0, 53, 0, 0, 0], kick: 4 },
    calm:   { bpm: 92, wave: "sine", gain: 0.13, melody: [64, 0, 67, 71, 0, 67, 64, 0, 72, 71, 67, 0, 64, 62, 64, 0], bass: [48, 0, 0, 0, 52, 0, 0, 0, 55, 0, 0, 0, 52, 0, 0, 0], kick: 8 },
    tile:   { bpm: 124, wave: "triangle", gain: 0.14, melody: [67, 71, 74, 79, 76, 74, 71, 67, 65, 69, 72, 76, 74, 71, 67, 62], bass: [43, 0, 0, 0, 48, 0, 0, 0, 43, 0, 0, 0, 45, 0, 0, 0], kick: 4 }
  };

  var CFG = global.__AG_CFG__ || {};
  var ID = CFG.id || "game";
  var MUTE_KEY = "ag.muted." + ID;
  var RealAC = global.AudioContext || global.webkitAudioContext;
  var SUPPORTED = !!RealAC;

  var SCORE_SEL = CFG.score || [];
  var END_SEL = CFG.end || [];
  var END_TEXT = CFG.endText || [];
  var LEVEL_SEL = CFG.level || [];
  var HIDE_SEL = CFG.hide || [];
  var NO_CLICK = CFG.noClick || [];
  var SCORE_DOWN = !!CFG.scoreDown;
  var LOSE_SEL = CFG.lose || [];
  var ZERO_SEL = CFG.zeroFail || [];
  var EVERY = CFG.every || 0;
  var HUB = !!CFG.hub;
  var ENTRY_SEL = CFG.entry || ["a[href*=g]", "a[href*=html]", ".game-card", ".card", ".entry"];
  var TRACK = TRACKS[CFG.bgm] || TRACKS.calm;
  var CLEAR_RE = new RegExp(CFG.clear || "过关|通关|恭喜|胜利|全清|挑战成功|Level\\s*Up|Perfect|Victory|完成|达成|配对完成|合成完成|收纳完成|第\\s*\\d+\\s*关通过|全部通关", "i");
  var FAIL_RE = new RegExp(CFG.fail || "失败|惜败|游戏结束|本局结束|这一局结束|这局结束|对局结束|打完了|本局打完|三条命用完|步数用完|没地方可动|Game\\s*Over|结束|超时|时间到|撞到|撞上|翻车|被盖住|中断|信号中断|任务终止|终止|没通关", "i");

  var ctx = null, master = null, musicBus = null, fxBus = null, noiseBuf = null;
  var unlocked = false, muted = false, musicOn = false, musicTimer = 0, musicNext = 0, musicStep = 0;
  var log = [];
  var STRICT = !!CFG.strictText;
  var seenScore = {}, seenLevel = {}, seenEnd = {}, seenLose = {}, seenZero = {};

  function safeGet(key) { try { return global.localStorage.getItem(key); } catch (e) { return null; } }
  function safeSet(key, val) { try { global.localStorage.setItem(key, val); } catch (e) {} }
  muted = safeGet(MUTE_KEY) === "1";

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function ensure() {
    if (!SUPPORTED) return null;
    if (ctx) return ctx;
    try {
      ctx = new RealAC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.85;
      musicBus.connect(master);
      fxBus = ctx.createGain();
      fxBus.gain.value = 1;
      fxBus.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function resume() {
    if (!ctx) return;
    try {
      if (ctx.state === "suspended" && ctx.resume) {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
  }
  function tone(opt) {
    if (!ctx || muted) return;
    try {
      var t = opt.t || ctx.currentTime;
      var dur = opt.dur || 0.15;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = opt.wave || "sine";
      osc.frequency.setValueAtTime(Math.max(20, opt.freq), t);
      if (opt.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opt.freqEnd), t + dur);
      var v = opt.gain == null ? 0.16 : opt.gain;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(opt.bus || fxBus || master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function noise(t, dur, gain) {
    if (!ctx || muted) return;
    try {
      if (!noiseBuf) {
        var n = Math.floor(ctx.sampleRate * 0.2);
        noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      }
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      var g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(g);
      g.connect(fxBus || master);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch (e) {}
  }

  /* ---- BGM 循环调度 ---- */
  function stepDur() { return 60 / TRACK.bpm / 2; }
  function tick() {
    if (!ctx) return;
    var sd = stepDur();
    var look = ctx.currentTime + 0.5;
    var guard = 0;
    while (musicNext < look && guard < 64) {
      guard++;
      var i = musicStep % TRACK.melody.length;
      var m = TRACK.melody[i];
      if (m) tone({ t: musicNext, freq: midi(m), dur: sd * 0.92, wave: TRACK.wave, gain: TRACK.gain, bus: musicBus });
      var b = TRACK.bass[i % TRACK.bass.length];
      if (b) tone({ t: musicNext, freq: midi(b), dur: sd * 1.7, wave: "sine", gain: 0.11, bus: musicBus });
      if (TRACK.kick && (musicStep % TRACK.kick) === 0) noise(musicNext, 0.07, 0.045);
      musicNext += sd;
      musicStep++;
    }
  }
  function startScheduler() {
    if (musicTimer) return;
    musicNext = ctx.currentTime + 0.08;
    musicStep = 0;
    musicTimer = setInterval(tick, 120);
    tick();
  }
  function stopScheduler() { if (musicTimer) { clearInterval(musicTimer); musicTimer = 0; } }
  function startMusic() {
    if (!ensure() || musicOn) return;
    musicOn = true;
    startScheduler();
  }

  /* ---- 五种音效 ---- */
  var SFX = {
    click: function (t) { tone({ t: t, freq: 620, dur: 0.06, wave: "triangle", gain: 0.09 }); },
    score: function (t) {
      tone({ t: t, freq: 820, dur: 0.09, wave: "triangle", gain: 0.14 });
      tone({ t: t + 0.07, freq: 1230, dur: 0.14, wave: "sine", gain: 0.12 });
    },
    clear: function (t) {
      tone({ t: t, freq: midi(72), dur: 0.13, wave: "triangle", gain: 0.15 });
      tone({ t: t + 0.11, freq: midi(76), dur: 0.13, wave: "triangle", gain: 0.15 });
      tone({ t: t + 0.22, freq: midi(79), dur: 0.15, wave: "triangle", gain: 0.14 });
      tone({ t: t + 0.33, freq: midi(84), dur: 0.3, wave: "sine", gain: 0.13 });
    },
    fail: function (t) {
      tone({ t: t, freq: 230, freqEnd: 110, dur: 0.36, wave: "sawtooth", gain: 0.13 });
      noise(t, 0.2, 0.05);
    },
    settle: function (t) {
      tone({ t: t, freq: midi(64), dur: 0.42, wave: "sine", gain: 0.12 });
      tone({ t: t, freq: midi(69), dur: 0.42, wave: "sine", gain: 0.11 });
      tone({ t: t + 0.06, freq: midi(76), dur: 0.5, wave: "sine", gain: 0.1 });
    }
  };
  function play(name) {
    log.push(name);
    if (log.length > 300) log.shift();
    if (muted || !SUPPORTED) return;
    if (!ensure()) return;
    if (ctx.state === "suspended") resume();
    var f = SFX[name];
    if (!f) return;
    try { f(ctx.currentTime + 0.01); } catch (e) {}
  }

  /* ---- 静音 ---- */
  function setMuted(v) {
    muted = !!v;
    safeSet(MUTE_KEY, muted ? "1" : "0");
    try { if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05); } catch (e) {}
    if (muted) stopScheduler();
    else if (unlocked) { resume(); startMusic(); }
    updateBtn();
    try { global.dispatchEvent(new CustomEvent("ag:mutechange", { detail: { muted: muted } })); } catch (e) {}
    return muted;
  }
  function toggle() {
    var m = setMuted(!muted);
    if (!muted) { unlock(); play("click"); }
    return m;
  }
  function unlock() {
    if (unlocked) return;
    if (!ensure()) return;
    unlocked = true;
    resume();
    if (!muted) startMusic();
    try { global.dispatchEvent(new CustomEvent("ag:unlocked", { detail: {} })); } catch (e) {}
  }

  /* ---- 右上角喇叭 ---- */
  var btn = null;
  function updateBtn() {
    if (!btn) return;
    try {
      btn.setAttribute("aria-pressed", muted ? "true" : "false");
      btn.setAttribute("aria-label", muted ? "取消静音" : "静音");
      btn.title = muted ? "点击取消静音" : "点击静音";
      var w = btn.querySelector(".ag-wave"), s = btn.querySelector(".ag-slash");
      if (w) w.style.display = muted ? "none" : "";
      if (s) s.style.display = muted ? "" : "none";
      btn.classList.toggle("ag-off", muted);
    } catch (e) {}
  }
  function buildBtn() {
    if (btn) return;
    try {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "agMuteBtn";
      btn.className = "ag-mute-btn" + (muted ? " ag-off" : "");
      btn.setAttribute("aria-label", muted ? "取消静音" : "静音");
      btn.setAttribute("aria-pressed", muted ? "true" : "false");
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" stroke="none"/>' +
        '<path class="ag-wave" d="M15.5 8.8a4.6 4.6 0 0 1 0 6.4"/>' +
        '<path class="ag-wave" d="M18.3 6.2a8.2 8.2 0 0 1 0 11.6"/>' +
        '<path class="ag-slash" d="M4 3l16 18" style="display:none"/></svg>';
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        toggle();
      }, true);
      (document.body || document.documentElement).appendChild(btn);
      updateBtn();
    } catch (e) { btn = null; }
  }
  function attachChip(el, onText, offText) {
    if (!el) return;
    try {
      var label = function () {
        el.textContent = muted ? (offText || "音效关") : (onText || "音效开");
        if (el.setAttribute) el.setAttribute("aria-pressed", muted ? "false" : "true");
        if (el.classList) el.classList.toggle("on", !muted);
      };
      el.addEventListener("click", function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        toggle();
        label();
      });
      try { global.addEventListener("ag:mutechange", label); } catch (e) {}
      label();
    } catch (e) {}
  }

  /* ---- DOM 观察 ---- */
  function numOf(el) {
    if (!el) return null;
    try {
      var m = (el.textContent || "").match(/-?\d+/);
      if (!m) return null;
      var v = parseInt(m[0], 10);
      return isNaN(v) ? null : v;
    } catch (e) { return null; }
  }
  function visible(el) {
    if (!el) return false;
    try {
      var st = global.getComputedStyle(el);
      if (!st) return false;
      if (st.display === "none" || st.visibility === "hidden") return false;
      if (st.opacity !== "" && parseFloat(st.opacity) < 0.05) return false;
      var r = el.getBoundingClientRect();
      return !!(r && r.width > 0 && r.height > 0);
    } catch (e) { return false; }
  }
  function pick(sel) { try { return document.querySelectorAll(sel); } catch (e) { return []; } }
  function keyOf(el) { return (el.id || el.className || el.tagName) + ""; }
  var EXTRA_FAIL = /看广告复活|复制没成功|碰到|陨石|没有更多|无法移动|步数用完|时间到|没通关/;
  var seenText = {};
  function scanNumbers() {
    SCORE_SEL.forEach(function (sel) {
      pick(sel).forEach(function (el) {
        var v = numOf(el), k = sel + "|" + keyOf(el);
        if (v == null) return;
        var prev = seenScore[k];
        seenScore[k] = v;
        if (prev == null) return;
        if (v > prev) {
          play("score");
          if (EVERY > 0 && Math.floor(v / EVERY) > Math.floor(prev / EVERY)) play("clear");
        } else if (SCORE_DOWN && v < prev) play("score");
      });
    });
    LEVEL_SEL.forEach(function (sel) {
      pick(sel).forEach(function (el) {
        var v = numOf(el), k = sel + "|" + keyOf(el);
        if (v == null) return;
        var prev = seenLevel[k];
        seenLevel[k] = v;
        if (prev == null) return;
        if (v > prev) play("clear");
      });
    });
    ZERO_SEL.forEach(function (sel) {
      pick(sel).forEach(function (el) {
        var v = numOf(el), k = sel + "|" + keyOf(el);
        if (v == null) return;
        var prev = seenZero[k];
        seenZero[k] = v;
        if (prev == null) return;
        if (v <= 0 && prev > 0) play("fail");
      });
    });
    LOSE_SEL.forEach(function (sel) {
      pick(sel).forEach(function (el) {
        var v = numOf(el), k = sel + "|" + keyOf(el);
        if (v == null) return;
        var prev = seenLose[k];
        seenLose[k] = v;
        if (prev == null) return;
        if (v < prev) play("fail");
      });
    });
  }
  function scanEnds() {
    END_SEL.forEach(function (sel) {
      pick(sel).forEach(function (el) {
        var k = sel + "|" + keyOf(el);
        var now = visible(el);
        var prev = seenEnd[k];
        seenEnd[k] = now;
        if (prev == null) return;
        if (now && !prev) fireResult(el);
      });
    });
  }
  function fireResult(el) {
    var txt = "";
    try { txt = (el.textContent || "").replace(/\s+/g, " ").slice(0, 400); } catch (e) {}
    try { global.__AG_LAST_END = (CFG.id || "") + " :: " + txt.slice(0, 120); } catch (e) {}
    if (FAIL_RE.test(txt) || EXTRA_FAIL.test(txt)) {
      play("fail");
      setTimeout(function () { play("settle"); }, 480);
    } else if (CLEAR_RE.test(txt)) {
      play("clear");
      setTimeout(function () { play("settle"); }, 420);
    } else {
      play("settle");
    }
  }
  function scanEndText() {
    END_TEXT.forEach(function (sel) {
      pick(sel).forEach(function (el) {
        var txt = "";
        try { txt = (el.textContent || "").replace(/\s+/g, " ").trim(); } catch (e) {}
        var k = sel + "|" + keyOf(el);
        if (!txt) { seenText[k] = ""; return; }
        var prev = seenText[k];
        seenText[k] = txt;
        if (prev == null) return;
        if (prev !== txt) {
          if (STRICT && !FAIL_RE.test(txt) && !EXTRA_FAIL.test(txt) && !CLEAR_RE.test(txt)) return;
          fireResult(el);
        }
      });
    });
  }
  function buildWatchers() {
    scanNumbers();
    scanEnds();
    scanEndText();
    var mo = new MutationObserver(function () { scanNumbers(); scanEnds(); scanEndText(); });
    try { mo.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true, attributeFilter: ["class", "style", "hidden"] }); } catch (e) {}
    setInterval(function () { scanNumbers(); scanEnds(); scanEndText(); }, 220);
  }

  /* ---- 点击音 ---- */
  var lastTap = 0;
  function onTap(ev) {
    var now = (global.Date && global.Date.now) ? global.Date.now() : 0;
    if (now - lastTap < 220) return;
    lastTap = now;
    unlock();
    try { if (btn && (ev.target === btn || btn.contains(ev.target))) return; } catch (e) {}
    try {
      for (var i = 0; i < NO_CLICK.length; i++) {
        var hit = null;
        try { hit = ev.target && ev.target.closest ? ev.target.closest(NO_CLICK[i]) : null; } catch (e) { hit = null; }
        if (hit) return;
      }
    } catch (e) {}
    play("click");
  }
  function onKey(ev) {
    var k = ev && ev.key;
    if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight" || k === " " || k === "Enter") {
      unlock();
      play("click");
    }
  }

  /* ---- 初始化 ---- */
  function init() {
    buildBtn();
    if (HUB) {
      document.addEventListener("click", function (ev) {
        for (var i = 0; i < ENTRY_SEL.length; i++) {
          var hit = null;
          try { hit = ev.target && ev.target.closest ? ev.target.closest(ENTRY_SEL[i]) : null; } catch (e) { hit = null; }
          if (hit) {
            var href = "";
            try { href = hit.getAttribute("href") || ""; } catch (e) { href = ""; }
            play("score");
            if (!href || href === "#" || href === "javascript:void(0)") play("fail");
            else { play("clear"); play("settle"); }
            return;
          }
        }
      }, true);
      try {
        var fr = document.querySelectorAll("iframe");
        for (var j = 0; j < fr.length; j++) {
          fr[j].addEventListener("load", function () { play("clear"); });
          fr[j].addEventListener("error", function () { play("fail"); });
        }
      } catch (e) {}
    }
    buildWatchers();
    ["pointerdown", "touchstart", "keydown"].forEach(function (t) {
      try { global.addEventListener(t, function () { unlock(); }, { passive: true, capture: true }); } catch (e) {}
    });
    try { global.addEventListener("pointerdown", onTap, true);
    global.addEventListener("click", onTap, true);; } catch (e) {}
    try { global.addEventListener("touchstart", onTap, true); } catch (e) {}
    try { document.addEventListener("keydown", onKey, true); } catch (e) {}
    try {
      global.addEventListener("visibilitychange", function () {
        if (!ctx) return;
        try {
          if (document.hidden) { stopScheduler(); if (ctx.suspend) ctx.suspend(); }
          else if (unlocked && !muted) { resume(); startMusic(); }
        } catch (e) {}
      });
    } catch (e) {}
    try {
      HIDE_SEL.forEach(function (sel) {
        var st = document.createElement("style");
        st.textContent = sel + "{display:none !important;}";
        (document.head || document.documentElement).appendChild(st);
      });
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    try { document.addEventListener("DOMContentLoaded", init); } catch (e) { init(); }
  } else {
    init();
  }

  if (HUB) {
    try {
      global.addEventListener("click", function (ev) {
        var el = ev.target;
        try { el = el.closest ? el.closest("a,[data-soon],.soon,.disabled") : el; } catch (e) {}
        if (!el) return;
        var t = (el.textContent || "") + " " + (el.getAttribute && el.getAttribute("href") || "");
        if (/敬请期待|即将上线|Coming\s*soon|未开放|暂未开放/i.test(t) || /soon|disabled/i.test(el.className || "")) {
          play("fail");
        }
      }, true);
    } catch (e) {}
  }
  global.AGKit = {
    id: ID,
    play: play,
    unlock: unlock,
    setMuted: setMuted,
    toggle: toggle,
    attachChip: attachChip,
    isMuted: function () { return muted; },
    log: log,
    state: function () {
      return {
        id: ID, muted: muted, unlocked: unlocked, musicOn: musicOn,
        ctxState: ctx ? ctx.state : "none",
        gain: master ? Math.round(master.gain.value * 100) / 100 : 0,
        track: CFG.bgm || "calm",
        log: log.slice(-30)
      };
    }
  };
})(window);
