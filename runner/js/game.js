/* =========================================================
   重力跑酷·星球版 — vanilla Canvas 2D game
   ========================================================= */
(function () {
  "use strict";

  var STORE_BEST = "gr_best_v1";
  var STORE_RUNS = "gr_runs_v1";

  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, min, max) { return Math.max(min, Math.min(max, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var EPS = 0.0001;
  var FONT_MONO = '"IBM Plex Mono", monospace';

  function format(n) {
    try { return Math.round(n).toLocaleString("en-US"); } catch (err) { return String(Math.round(n)); }
  }

  function readStore(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      var num = parseInt(raw, 10);
      return isFinite(num) ? num : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try { window.localStorage.setItem(key, String(value)); } catch (err) { /* private mode */ }
  }

  function roundRect(c, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr);
    c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr);
    c.quadraticCurveTo(x, y, x + rr, y);
    c.closePath();
  }

  var stage = $("stage");
  var canvas = $("game");
  var ctx = canvas.getContext("2d", { alpha: false });

  if (!ctx) {
    showFatal("浏览器未提供 Canvas 2D 上下文，无法渲染游戏。建议更换 Chrome / Safari 最新版。");
    return;
  }

  var sound = new SoundKit();
  var dpr = 1;
  var W = 1280;
  var H = 720;
  var L = { ceilY: 170, groundY: 570 };

  var stars = [];

  var game = {
    mode: "menu",
    time: 0,
    distance: 0,
    meters: 0,
    shards: 0,
    score: 0,
    best: readStore(STORE_BEST, 0),
    runs: readStore(STORE_RUNS, 0),
    speed: 320,
    baseSpeed: 320,
    maxSpeed: 600,
    spawnTimer: 1.2,
    invuln: 0,
    reviveUsed: false,
    doubleUsed: false,
    lastLane: null,
    shake: 0,
    crashAt: 0,
    crashReason: "",
    hintTimer: 0,
    obstacles: [],
    pickups: [],
    particles: [],
    lastHudAt: 0
  };

  var runner = {
    x: 300,
    y: 0,
    vy: 0,
    lane: 1,
    rot: 0,
    h: 60,
    w: 46,
    runPhase: 0,
    onSurface: true
  };

  var rafId = 0;
  var lastFrame = 0;
  var fatalLock = false;
  var debriefTimer = 0;

  /* ---------- DOM refs ---------- */

  var ui = {
    menu: $("menu"),
    menuBest: $("menuBest"),
    hud: $("hud"),
    hudScore: $("hudScore"),
    hudMeters: $("hudMeters"),
    hudShards: $("hudShards"),
    hudSpeed: $("hudSpeed"),
    hudBest: $("hudBest"),
    speedFill: $("speedFill"),
    hint: $("controlHint"),
    pause: $("pauseScreen"),
    debrief: $("debrief"),
    debriefKicker: $("debriefKicker"),
    debriefCode: $("debriefCode"),
    finalScore: $("finalScore"),
    finalMeters: $("finalMeters"),
    finalShards: $("finalShards"),
    finalBest: $("finalBest"),
    reviveSlot: $("reviveSlot"),
    reviveBtn: $("reviveBtn"),
    doubleBtn: $("doubleBtn"),
    toast: $("toast"),
    shareModal: $("shareModal"),
    shareText: $("shareText"),
    shareScoreLine: $("shareScoreLine"),
    impact: $("impactFlash"),
    soundBtn: $("soundBtn"),
    menuSoundBtn: $("menuSoundBtn"),
    errorScreen: $("errorScreen"),
    errorMessage: $("errorMessage")
  };

  /* ---------- fatal fallback ---------- */

  function showFatal(message) {
    try {
      if (ui && ui.errorScreen) {
        if (message) ui.errorMessage.textContent = "游戏遇到了一点问题：" + message + " 成绩仍保存在本机，重新载入即可继续。";
        ui.errorScreen.classList.remove("is-hidden");
      }
    } catch (err) { /* last resort */ }
  }

  function fatal(err) {
    if (fatalLock) return;
    fatalLock = true;
    try { stopLoop(); } catch (e) { /* no-op */ }
    try {
      console.error("[GravityRun]", err);
      showFatal("");
    } catch (e) { /* no-op */ }
  }

  /* ---------- sizing ---------- */

  function buildStars() {
    stars = [];
    var count = Math.round(clamp(W * H / 12000, 46, 130));
    for (var i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        r: rand(0.5, 1.9),
        a: rand(0.18, 0.85),
        p: rand(0.25, 1.6),
        tw: rand(0, 6.28)
      });
    }
  }

  function layout() {
    var portrait = H > W * 1.12;
    L.ceilY = H * (portrait ? 0.235 : 0.225);
    L.groundY = H * (portrait ? 0.8 : 0.8);
    runner.h = clamp(H * 0.085, 40, 64);
    runner.w = runner.h * 0.74;
    runner.x = W * (W < 620 ? 0.21 : 0.235);
    if (game.mode === "menu") {
      runner.y = restY(runner.lane);
      runner.vy = 0;
    } else {
      var target = restY(runner.lane);
      if (Math.abs(runner.y - target) < 2) runner.y = target;
      runner.y = clamp(runner.y, L.ceilY + runner.h / 2, L.groundY - runner.h / 2);
    }
    game.baseSpeed = clamp(W * 0.32 + 100, 255, 520);
    game.maxSpeed = game.baseSpeed * 1.82;
    if (game.mode === "playing") game.speed = clamp(game.speed, game.baseSpeed, game.maxSpeed);
  }

  function resize() {
    var rect = stage.getBoundingClientRect();
    var w = Math.max(300, Math.round(rect.width));
    var h = Math.max(320, Math.round(rect.height));
    dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    W = w;
    H = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildStars();
    layout();
    if (game.mode !== "playing" && game.mode !== "crash") drawFrame(performance.now());
  }

  function restY(lane) {
    return lane === 1 ? L.groundY - runner.h / 2 : L.ceilY + runner.h / 2;
  }

  /* ---------- HUD ---------- */

  function syncHud(force) {
    var now = performance.now();
    if (!force && now - game.lastHudAt < 80) return;
    game.lastHudAt = now;
    ui.hudScore.textContent = format(game.score);
    ui.hudMeters.textContent = format(game.meters);
    ui.hudShards.textContent = format(game.shards);
    ui.hudSpeed.textContent = (game.speed / game.baseSpeed).toFixed(1) + "×";
    ui.hudBest.textContent = "BEST " + format(game.best);
    var pct = clamp((game.speed - game.baseSpeed) / Math.max(1, game.maxSpeed - game.baseSpeed), 0, 1);
    ui.speedFill.style.width = (10 + pct * 90).toFixed(1) + "%";
    ui.menuBest.textContent = format(game.best);
  }

  function refreshSoundLabels() {
    var label = ui.menuSoundBtn.querySelector(".sound-label");
    if (label) label.textContent = sound.muted ? "声音关闭" : "声音开启";
    ui.soundBtn.setAttribute("aria-label", sound.muted ? "开启声音" : "关闭声音");
    ui.soundBtn.title = sound.muted ? "开启声音" : "关闭声音";
  }

  var toastTimer = 0;
  function toast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.remove("is-hidden");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      ui.toast.classList.add("is-hidden");
    }, 2600);
  }

  /* ---------- loop ---------- */

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function startLoop() {
    stopLoop();
    lastFrame = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    var dt = clamp((now - lastFrame) / 1000, 0, 0.034);
    lastFrame = now;
    try {
      update(dt);
      drawFrame(now);
    } catch (err) {
      fatal(err);
    }
  }

  function drawFrame(now) {
    try {
      render(now);
    } catch (err) {
      fatal(err);
    }
  }

  function update(dt) {
    game.time += dt;

    if (game.mode === "menu" || game.mode === "debrief") {
      updateParticles(dt);
      game.shake = Math.max(0, game.shake - dt * 40);
      return;
    }

    if (game.mode === "paused") return;

    if (game.mode === "crash") {
      updateParticles(dt);
      game.shake *= Math.pow(0.0015, dt);
      if (game.time - game.crashAt > 0.62) finalizeDebrief();
      return;
    }

    if (game.mode !== "playing") return;

    game.speed = Math.min(game.maxSpeed, game.speed + 8.5 * dt);
    game.distance += game.speed * dt;
    game.meters = Math.floor(game.distance / 22);
    game.score = game.meters + game.shards * 10;
    if (window.AK) { var _pm = Math.floor(game.meters / 500); if (_pm > 0 && _pm !== game.passMk) { game.passMk = _pm; AK.sfx("pass"); } }
    game.invuln = Math.max(0, game.invuln - dt);

    if (game.hintTimer > 0) {
      game.hintTimer -= dt;
      if (game.hintTimer <= 0) ui.hint.classList.add("is-hidden");
    }

    updateRunner(dt);
    updateSpawner(dt);
    moveWorld(dt);
    checkCollisions();
    updateParticles(dt);

    game.shake = Math.max(0, game.shake - dt * 34);
    syncHud(false);
  }

  function updateRunner(dt) {
    var target = restY(runner.lane);
    var dir = target > runner.y ? 1 : -1;
    var gap = Math.abs(L.groundY - L.ceilY);
    var accel = gap * 10.2;
    runner.vy += dir * accel * dt;
    runner.vy = clamp(runner.vy, -accel * 0.52, accel * 0.52);
    runner.y += runner.vy * dt;

    if ((dir > 0 && runner.y >= target) || (dir < 0 && runner.y <= target)) {
      if (Math.abs(runner.y - target) < runner.h) {
        runner.y = target;
        runner.vy = 0;
        runner.onSurface = true;
      }
    } else {
      runner.onSurface = false;
    }

    if (runner.onSurface) {
      runner.runPhase += dt * (game.speed / 44);
    }

    var targetRot = runner.lane === 1 ? 0 : Math.PI;
    runner.rot += (targetRot - runner.rot) * clamp(dt * 8.5, 0, 1);

    if (!runner.onSurface && Math.random() < dt * 20) {
      game.particles.push({
        x: runner.x + rand(-8, 8),
        y: runner.y + rand(-10, 10),
        vx: -rand(30, 90),
        vy: rand(-12, 12),
        life: rand(0.25, 0.5),
        max: 0.5,
        size: rand(1, 2.4),
        color: Math.random() < 0.5 ? "#8BD6BE" : "#F4EAD5",
        ring: false
      });
    }
  }

  function moveWorld(dt) {
    var i;
    var speed = game.speed;
    for (i = game.obstacles.length - 1; i >= 0; i -= 1) {
      var ob = game.obstacles[i];
      ob.x -= speed * dt;
      ob.passed = ob.x < runner.x;
      if (ob.x < -140) game.obstacles.splice(i, 1);
    }
    for (i = game.pickups.length - 1; i >= 0; i -= 1) {
      var pk = game.pickups[i];
      pk.x -= speed * dt;
      if (pk.x < -60) game.pickups.splice(i, 1);
    }
  }

  function updateSpawner(dt) {
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      spawnPattern();
      var ratio = clamp(500 / game.speed, 0.82, 1.32);
      game.spawnTimer = rand(0.95, 1.32) * ratio;
    }
  }

  function spawnPattern() {
    var lane = Math.random() < 0.5 ? 0 : 1;
    if (game.lastLane !== null && Math.random() < 0.62) lane = 1 - game.lastLane;

    var scale = clamp(H * 0.08, 42, 58);
    var wide = Math.random() < 0.2 && game.speed > game.baseSpeed * 1.12;
    var ow = scale * (wide ? 1.85 : 1);
    var oh = scale;
    var x = W + 90 + ow / 2;

    game.obstacles.push({
      x: x,
      y: lane === 1 ? L.groundY - oh : L.ceilY,
      w: ow,
      h: oh,
      lane: lane,
      type: wide ? "wide" : "crate",
      wob: rand(0, 6.28)
    });
    game.lastLane = lane;

    if (Math.random() < 0.82) {
      var opp = 1 - lane;
      var count = Math.random() < 0.32 ? 4 : 3;
      var gap = Math.max(30, scale * 0.62);
      var center = x + rand(-0.4, 0.4) * ow;
      for (var i = 0; i < count; i += 1) {
        game.pickups.push({
          x: center + (i - (count - 1) / 2) * gap,
          y: laneCenter(opp),
          r: clamp(scale * 0.28, 10, 16),
          phase: rand(0, 6.28),
          taken: false
        });
      }
    }
  }

  function laneCenter(lane) {
    return lane === 1 ? L.groundY - runner.h * 0.58 : L.ceilY + runner.h * 0.58;
  }

  function checkCollisions() {
    var rb = {
      x: runner.x - runner.w / 2 + 5,
      y: runner.y - runner.h / 2 + 4,
      w: runner.w - 10,
      h: runner.h - 8
    };

    var i;
    for (i = game.pickups.length - 1; i >= 0; i -= 1) {
      var pk = game.pickups[i];
      if (pk.taken) continue;
      var nx = clamp(pk.x, rb.x, rb.x + rb.w);
      var ny = clamp(pk.y, rb.y, rb.y + rb.h);
      var dx = pk.x - nx;
      var dy = pk.y - ny;
      if (dx * dx + dy * dy < pk.r * pk.r * 0.92) {
        pk.taken = true;
        game.shards += 1;
        game.score = game.meters + game.shards * 10;
        sound.coin(720 + Math.min(game.shards, 18) * 26);
        for (var k = 0; k < 7; k += 1) {
          game.particles.push({
            x: pk.x, y: pk.y,
            vx: rand(-90, 90), vy: rand(-90, 90),
            life: rand(0.2, 0.5), max: 0.5,
            size: rand(1.5, 3.2), color: "#F7C948", ring: false
          });
        }
        game.pickups.splice(i, 1);
        syncHud(true);
      }
    }

    if (game.invuln > 0) return;

    for (i = 0; i < game.obstacles.length; i += 1) {
      var ob = game.obstacles[i];
      var ox = ob.x - ob.w / 2;
      var oy = ob.lane === 1 ? L.groundY - ob.h : L.ceilY;
      if (rb.x < ox + ob.w && rb.x + rb.w > ox && rb.y < oy + ob.h && rb.y + rb.h > oy) {
        triggerCrash(ob.lane === 1 ? "撞上地表货箱" : "撞上舱底残骸");
        return;
      }
    }
  }

  /* ---------- run lifecycle ---------- */

  function clearButtonFocus() {
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } catch (err) { /* no-op */ }
  }

  function startRun() {
    try {
      clearButtonFocus();
      sound.unlock();
      sound.start();
      game.mode = "playing";
      game.distance = 0;
      game.meters = 0;
      game.shards = 0;
      game.score = 0;
      game.speed = game.baseSpeed;
      game.spawnTimer = 1.45;
      game.invuln = 1.1;
      game.reviveUsed = false;
      game.doubleUsed = false;
      game.lastLane = null;
      game.shake = 0;
      game.hintTimer = 6.5;
      game.obstacles.length = 0;
      game.pickups.length = 0;
      game.particles.length = 0;
      runner.lane = 1;
      runner.vy = 0;
      runner.rot = 0;
      runner.onSurface = true;
      runner.runPhase = 0;
      runner.y = restY(1);
      ui.menu.classList.add("is-hidden");
      ui.debrief.classList.add("is-hidden");
      ui.pause.classList.add("is-hidden");
      ui.hud.classList.remove("is-hidden");
      ui.hint.classList.remove("is-hidden");
      syncHud(true);
      startLoop();
    } catch (err) {
      fatal(err);
    }
  }

  function flip() {
    if (game.mode !== "playing") return;
    runner.lane = runner.lane === 1 ? 0 : 1;
    var dir = runner.lane === 1 ? 1 : -1;
    runner.vy = dir * Math.min(230, H * 0.3);
    runner.onSurface = false;
    sound.flip();
    game.hintTimer = Math.min(game.hintTimer, 0.8);
    for (var i = 0; i < 6; i += 1) {
      game.particles.push({
        x: runner.x + rand(-6, 6),
        y: runner.y,
        vx: rand(-70, 30),
        vy: rand(-60, 60),
        life: rand(0.2, 0.45), max: 0.45,
        size: rand(1.2, 2.6),
        color: "#8BD6BE", ring: false
      });
    }
  }

  function triggerCrash(reason) {
    if (game.mode !== "playing") return;
    game.mode = "crash";
    game.crashAt = game.time;
    game.crashReason = reason;
    game.shake = 16;
    ui.hint.classList.add("is-hidden");
    sound.crash();
    try {
      ui.impact.classList.remove("fire");
      void ui.impact.offsetWidth;
      ui.impact.classList.add("fire");
    } catch (err) { /* no-op */ }
    for (var i = 0; i < 30; i += 1) {
      var colors = ["#F0532D", "#F4EAD5", "#F7C948", "#8BD6BE"];
      game.particles.push({
        x: runner.x + rand(-14, 14),
        y: runner.y + rand(-18, 18),
        vx: rand(-240, 80),
        vy: rand(-200, 200),
        life: rand(0.35, 0.9), max: 0.9,
        size: rand(1.4, 4),
        color: colors[i % colors.length],
        ring: false
      });
    }
    game.particles.push({
      x: runner.x, y: runner.y, vx: 0, vy: 0,
      life: 0.5, max: 0.5, size: runner.h * 0.5, color: "#F4EAD5", ring: true
    });
  }

  function finalizeDebrief() {
    if (game.mode === "debrief") return;
    game.mode = "debrief";
    if (window.AK) AK.sfx("settle");
    stopLoop();
    drawFrame(performance.now());
    syncHud(true);

    var isRecord = game.score > game.best;
    if (isRecord) {
      game.best = game.score;
      writeStore(STORE_BEST, game.best);
    }
    game.runs += 1;
    writeStore(STORE_RUNS, game.runs);

    ui.debriefKicker.textContent = isRecord ? "新纪录 · 任务报告" : "任务终止 · " + game.crashReason;
    ui.debriefCode.textContent = "GR-" + String(game.runs).padStart(4, "0");
    ui.finalScore.textContent = format(game.score);
    ui.finalMeters.textContent = format(game.meters);
    ui.finalShards.textContent = format(game.shards);
    ui.finalBest.textContent = format(game.best);
    ui.menuBest.textContent = format(game.best);

    ui.reviveSlot.classList.toggle("is-hidden", game.reviveUsed);
    ui.doubleBtn.disabled = game.doubleUsed || game.shards <= 0;
    if (game.doubleUsed) {
      ui.doubleBtn.textContent = "本局已翻倍";
    } else if (game.shards <= 0) {
      ui.doubleBtn.textContent = "本局无星屑可翻倍";
    } else {
      ui.doubleBtn.textContent = "看广告 · 星屑翻倍 ×2";
    }
    ui.doubleBtn.classList.toggle("is-hidden", game.mode !== "debrief");

    ui.hud.classList.add("is-hidden");
    ui.debrief.classList.remove("is-hidden");
    ui.pause.classList.add("is-hidden");
    refreshAdSlots();
  }

  function refreshAdSlots() {
    ui.reviveSlot.classList.toggle("is-hidden", game.mode !== "debrief" || game.reviveUsed);
    ui.reviveBtn.disabled = game.mode !== "debrief" || game.reviveUsed;
  }

  function reviveRun() {
    if (game.mode !== "debrief" || game.reviveUsed) return;
    ui.reviveBtn.disabled = true;
    window.GameAds.showRewarded("revive").then(function (result) {
      ui.reviveBtn.disabled = false;
      if (!result || !result.granted) {
        toast("未领取奖励，本次没有复活");
        return;
      }
      clearButtonFocus();
      game.reviveUsed = true;
      game.mode = "playing";
      game.invuln = 2.2;
      game.spawnTimer = Math.max(game.spawnTimer, 1.15);
      game.shake = 0;
      game.obstacles = game.obstacles.filter(function (ob) {
        return ob.x < runner.x - 90 || ob.x > runner.x + W * 0.72;
      });
      game.pickups = game.pickups.filter(function (pk) {
        return pk.x < runner.x - 60 || pk.x > runner.x + W * 0.72;
      });
      runner.y = restY(runner.lane);
      runner.vy = 0;
      runner.onSurface = true;
      runner.rot = runner.lane === 1 ? 0 : Math.PI;
      game.particles.length = 0;
      ui.debrief.classList.add("is-hidden");
      ui.hud.classList.remove("is-hidden");
      ui.hint.classList.add("is-hidden");
      sound.revive();
      syncHud(true);
      startLoop();
      toast("已复活 · 2 秒护盾");
    }).catch(function () {
      ui.reviveBtn.disabled = false;
      toast("广告加载失败，请稍后再试");
    });
  }

  function doubleShards() {
    if (game.mode !== "debrief" || game.doubleUsed || game.shards <= 0) return;
    ui.doubleBtn.disabled = true;
    window.GameAds.showRewarded("double").then(function (result) {
      if (!result || !result.granted) {
        ui.doubleBtn.disabled = false;
        toast("未领取奖励，本局星屑未翻倍");
        return;
      }
      game.doubleUsed = true;
      game.shards *= 2;
      game.score = game.meters + game.shards * 10;
      if (game.score > game.best) {
        game.best = game.score;
        writeStore(STORE_BEST, game.best);
      }
      ui.finalScore.textContent = format(game.score);
      ui.finalShards.textContent = format(game.shards);
      ui.finalBest.textContent = format(game.best);
      ui.menuBest.textContent = format(game.best);
      ui.hudBest.textContent = "BEST " + format(game.best);
      ui.doubleBtn.disabled = true;
      ui.doubleBtn.textContent = "已翻倍 · 星屑 ×2 已到账";
      sound.coin(1040);
      toast("星屑翻倍 · 评分已更新");
    }).catch(function () {
      ui.doubleBtn.disabled = false;
      toast("广告加载失败，请稍后再试");
    });
  }

  function updateParticles(dt) {
    for (var i = game.particles.length - 1; i >= 0; i -= 1) {
      var p = game.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        game.particles.splice(i, 1);
        continue;
      }
      if (p.ring) {
        p.size += dt * 180;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.vx *= 0.99;
      }
    }
  }

  /* ---------- pause ---------- */

  function pauseGame() {
    if (game.mode !== "playing") return;
    game.mode = "paused";
    stopLoop();
    drawFrame(performance.now());
    ui.pause.classList.remove("is-hidden");
    ui.hint.classList.add("is-hidden");
  }

  function resumeGame() {
    if (game.mode !== "paused") return;
    clearButtonFocus();
    game.mode = "playing";
    ui.pause.classList.add("is-hidden");
    startLoop();
  }

  /* ---------- share ---------- */

  function sharePayload() {
    var link = "https://example.com/gravity-run";
    try {
      link = window.location.origin + window.location.pathname;
    } catch (err) { /* keep fallback */ }
    return "【重力跑酷·星球版】本局 " + format(game.score) + " PTS · " + format(game.meters) + " m · " + format(game.shards) +
      " 星屑。一键翻转重力，来超过我：\n" + link;
  }

  function openShareModal() {
    var text = sharePayload();
    ui.shareText.value = text;
    ui.shareScoreLine.textContent = "本局评分 " + format(game.score) + " PTS · " + format(game.meters) + " m";
    ui.shareModal.classList.remove("is-hidden");
    try { ui.shareText.focus(); ui.shareText.select(); } catch (err) { /* no-op */ }
  }

  function shareScore() {
    var text = sharePayload();
    sound.click();

    if (navigator.share) {
      navigator.share({ title: "重力跑酷·星球版", text: text }).then(function () {
        toast("战绩已分享");
      }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        openShareModal();
      });
      return;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast("战绩文案已复制，去群里晒一局");
      }).catch(function () {
        openShareModal();
      });
      return;
    }

    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        toast("战绩文案已复制，去群里晒一局");
      } else {
        openShareModal();
      }
    } catch (err) {
      openShareModal();
    }
  }

  function copyShareText() {
    var text = ui.shareText.value;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast("已复制分享文案");
      }).catch(function () {
        ui.shareText.focus();
        ui.shareText.select();
        toast("请长按选中文案后复制");
      });
      return;
    }
    try {
      ui.shareText.focus();
      ui.shareText.select();
      var ok = document.execCommand("copy");
      toast(ok ? "已复制分享文案" : "请长按选中文案后复制");
    } catch (err) {
      toast("请长按选中文案后复制");
    }
  }

  /* ---------- render ---------- */

  function render(now) {
    var t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);

    drawBackground(t);

    ctx.save();
    if (game.shake > 0.4) {
      ctx.translate(rand(-game.shake, game.shake) * 0.5, rand(-game.shake, game.shake) * 0.5);
    }

    drawDistantPlanet(t);
    drawTracks(t);

    if (game.mode === "menu") {
      drawMenuDrifter(t);
    } else {
      drawPickups(t);
      drawObstacles(t);
      drawRunner(t);
      drawParticles();
      drawShield(t);
    }
    ctx.restore();

    if (game.mode === "playing" || game.mode === "crash") drawSpeedLines();
  }

  function drawBackground(t) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#080918");
    g.addColorStop(0.48, "#0d0e24");
    g.addColorStop(1, "#151332");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var neb = ctx.createRadialGradient(W * 0.78, H * 0.12, 0, W * 0.78, H * 0.12, Math.max(W, H) * 0.62);
    neb.addColorStop(0, "rgba(108, 99, 217, 0.2)");
    neb.addColorStop(0.5, "rgba(108, 99, 217, 0.05)");
    neb.addColorStop(1, "rgba(108, 99, 217, 0)");
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);

    var neb2 = ctx.createRadialGradient(W * 0.08, H * 0.74, 0, W * 0.08, H * 0.74, Math.max(W, H) * 0.46);
    neb2.addColorStop(0, "rgba(240, 83, 45, 0.1)");
    neb2.addColorStop(1, "rgba(240, 83, 45, 0)");
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, W, H);

    var travel = game.mode === "playing" || game.mode === "crash" ? game.distance : t * 9;
    for (var i = 0; i < stars.length; i += 1) {
      var s = stars[i];
      var x = s.x * W - travel * 0.012 * s.p;
      x = ((x % W) + W) % W;
      var alpha = s.a * (0.66 + Math.sin(t * 1.4 + s.tw) * 0.32);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 11 === 0 ? "#8BD6BE" : "#F4EAD5";
      ctx.beginPath();
      ctx.arc(x, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = "rgba(244, 234, 213, 0.045)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 8]);
    ctx.beginPath();
    ctx.ellipse(W * 0.62, H * 0.5, W * 0.3, H * 0.23, -0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawDistantPlanet(t) {
    var r = Math.max(W, H) * 0.34;
    var cx = W * 0.04;
    var cy = H * 1.02;
    var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.5, r * 0.1, cx, cy, r);
    g.addColorStop(0, "#2c2a58");
    g.addColorStop(0.7, "#1b1a3d");
    g.addColorStop(1, "#121127");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(139, 214, 190, 0.24)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();

    var px = W * 0.88;
    var py = H * 0.2;
    var pr = Math.min(W, H) * 0.058;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.38);
    ctx.strokeStyle = "rgba(244, 234, 213, 0.28)";
    ctx.lineWidth = Math.max(1, pr * 0.1);
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 1.9, pr * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    var pg = ctx.createRadialGradient(-pr * 0.3, -pr * 0.3, 1, 0, 0, pr);
    pg.addColorStop(0, "#3b386e");
    pg.addColorStop(1, "#1d1c3c");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, 0, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(139, 214, 190, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, pr, Math.PI * 0.9, Math.PI * 1.7);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(244, 234, 213, 0.2)";
    ctx.font = "8px " + FONT_MONO;
    ctx.textAlign = "right";
    ctx.fillText("KEPLER-186f / 低轨", W - 22, H * 0.31);
    ctx.textAlign = "left";
  }

  function drawTracks(t) {
    var off = (game.mode === "playing" || game.mode === "crash" ? game.distance : t * 13) % 150;

    // upper orbital platform
    var cg = ctx.createLinearGradient(0, 0, 0, L.ceilY);
    cg.addColorStop(0, "#0d0d20");
    cg.addColorStop(1, "#232144");
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, W, L.ceilY);

    ctx.strokeStyle = "rgba(244, 234, 213, 0.045)";
    ctx.lineWidth = 1;
    for (var rx = -off; rx < W + 150; rx += 150) {
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx - 60, L.ceilY);
      ctx.stroke();
    }

    for (var bx = -off; bx < W + 200; bx += 300) {
      ctx.strokeStyle = "rgba(139, 214, 190, 0.1)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 84, L.ceilY - 10);
      ctx.stroke();
    }

    ctx.fillStyle = "#F4EAD5";
    ctx.globalAlpha = 0.7;
    ctx.fillRect(0, L.ceilY - 6, W, 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#8BD6BE";
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, L.ceilY - 1, W, 1.5);
    ctx.globalAlpha = 1;

    for (var nx = -off; nx < W + 70; nx += 70) {
      ctx.fillStyle = "rgba(244, 234, 213, 0.22)";
      ctx.beginPath();
      ctx.arc(nx, L.ceilY - 16, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(244, 234, 213, 0.14)";
    ctx.font = "7px " + FONT_MONO;
    ctx.fillText("ORBITAL PLATFORM  /  UPPER DECK", 24, 20);

    // lower planet surface
    var gg = ctx.createLinearGradient(0, L.groundY, 0, H);
    gg.addColorStop(0, "#242146");
    gg.addColorStop(0.25, "#191734");
    gg.addColorStop(1, "#0c0c1e");
    ctx.fillStyle = gg;
    ctx.fillRect(0, L.groundY, W, H - L.groundY);

    ctx.fillStyle = "#F4EAD5";
    ctx.globalAlpha = 0.78;
    ctx.fillRect(0, L.groundY, W, 2.5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#8BD6BE";
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, L.groundY + 2, W, 1);
    ctx.globalAlpha = 1;

    var goff = off % 210;
    for (var gx = -goff; gx < W + 220; gx += 210) {
      ctx.strokeStyle = "rgba(244, 234, 213, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(gx + 70, L.groundY + 34, 34, 8, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(139, 214, 190, 0.18)";
      ctx.beginPath();
      ctx.moveTo(gx, L.groundY + 16);
      ctx.lineTo(gx + 9, L.groundY + 6);
      ctx.lineTo(gx + 18, L.groundY + 16);
      ctx.fill();

      ctx.fillStyle = "rgba(244, 234, 213, 0.13)";
      ctx.beginPath();
      ctx.arc(gx + 120, L.groundY + 54, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(244, 234, 213, 0.16)";
    ctx.font = "7px " + FONT_MONO;
    ctx.fillText("PLANET SURFACE  /  LOWER DECK", 24, L.groundY + 24);

    // depth shadow just under each deck edge
    var sg = ctx.createLinearGradient(0, L.groundY + 3, 0, L.groundY + 54);
    sg.addColorStop(0, "rgba(0, 0, 0, 0.28)");
    sg.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, L.groundY + 3, W, 52);
  }

  function drawMenuDrifter(t) {
    var x = W * 0.56 + Math.sin(t * 0.34) * 16;
    var y = H * 0.55 + Math.sin(t * 0.62) * 12;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.translate(x, y);
    ctx.rotate(-0.24 + Math.sin(t * 0.4) * 0.08);
    drawAstronaut(0, 0, runner.h * 0.82, 0, t, true);
    ctx.restore();

    for (var i = 0; i < 3; i += 1) {
      var sx = W * 0.46 + i * 26;
      var sy = H * 0.38 + Math.sin(t * 0.5 + i) * 5;
      ctx.fillStyle = "rgba(244, 234, 213, 0.28)";
      ctx.font = "8px " + FONT_MONO;
      ctx.fillText(i === 0 ? "+" : "·", sx, sy);
    }
  }

  function drawPickups(t) {
    for (var i = 0; i < game.pickups.length; i += 1) {
      var pk = game.pickups[i];
      var pulse = 1 + Math.sin(t * 3.6 + pk.phase) * 0.12;
      var r = pk.r * pulse;
      ctx.save();
      ctx.translate(pk.x, pk.y);
      ctx.rotate(t * 1.1 + pk.phase);
      ctx.shadowColor = "rgba(247, 201, 72, 0.65)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#F7C948";
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.32, -r * 0.32);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.32, r * 0.32);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.32, r * 0.32);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-r * 0.32, -r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#FBF4E4";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawObstacles(t) {
    for (var i = 0; i < game.obstacles.length; i += 1) {
      var ob = game.obstacles[i];
      var x = ob.x - ob.w / 2;
      var y = ob.lane === 1 ? L.groundY - ob.h : L.ceilY;

      ctx.save();
      ctx.shadowColor = "rgba(240, 83, 45, 0.22)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = ob.lane === 1 ? 4 : -4;
      ctx.fillStyle = "#D94A2A";
      roundRect(ctx, x, y, ob.w, ob.h, 5);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = "rgba(24, 12, 18, 0.85)";
      ctx.lineWidth = 2;
      roundRect(ctx, x + 1, y + 1, ob.w - 2, ob.h - 2, 4);
      ctx.stroke();

      ctx.save();
      roundRect(ctx, x + 1, y + 1, ob.w - 2, ob.h - 2, 4);
      ctx.clip();
      ctx.strokeStyle = "rgba(244, 234, 213, 0.82)";
      ctx.lineWidth = 5;
      for (var sx = x - ob.h; sx < x + ob.w + ob.h; sx += 17) {
        ctx.beginPath();
        ctx.moveTo(sx, y + ob.h);
        ctx.lineTo(sx + ob.h, y);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(20, 20, 44, 0.24)";
      ctx.fillRect(x, y + ob.h * 0.34, ob.w, ob.h * 0.32);
      ctx.restore();

      ctx.fillStyle = "rgba(20, 20, 44, 0.9)";
      ctx.font = "bold 7px " + FONT_MONO;
      ctx.textAlign = "center";
      ctx.fillText("CARGO", ob.x, y + ob.h * 0.55);
      ctx.textAlign = "left";

      if (ob.lane === 0) {
        ctx.strokeStyle = "rgba(244, 234, 213, 0.34)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + ob.w * 0.2, y);
        ctx.lineTo(x + ob.w * 0.2, L.ceilY - 12);
        ctx.moveTo(x + ob.w * 0.8, y);
        ctx.lineTo(x + ob.w * 0.8, L.ceilY - 12);
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(247, 201, 72, 0.72)";
        ctx.fillRect(x + 5, y + ob.h - 4, ob.w - 10, 2);
      }
      ctx.restore();
    }
  }

  function drawAstronaut(x, y, size, rot, phase, ambient) {
    var s = size / 64;
    var swing = Math.sin(phase * 2.4) * 0.5;
    var legLift = Math.cos(phase * 2.4) * 0.22;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    // backpack
    ctx.fillStyle = "#F0532D";
    roundRect(ctx, -27, -19, 15, 40, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(20, 20, 44, 0.35)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, -27, -19, 15, 40, 5);
    ctx.stroke();
    ctx.fillStyle = "#F7C948";
    ctx.beginPath();
    ctx.arc(-19.5, 15, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // legs
    ctx.strokeStyle = "#F4EAD5";
    ctx.lineWidth = 7.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-7, 21);
    ctx.lineTo(-9 + swing * 9, 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 21);
    ctx.lineTo(10 - swing * 9, 34);
    ctx.stroke();
    ctx.strokeStyle = "#F0532D";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-9 + swing * 9, 33);
    ctx.lineTo(-11 + swing * 10, 38);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10 - swing * 9, 33);
    ctx.lineTo(12 - swing * 10, 38);
    ctx.stroke();

    // arms
    ctx.strokeStyle = "#E8DCC2";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(-20 - swing * 6, 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(20 + swing * 6, 14);
    ctx.stroke();

    // body
    ctx.fillStyle = "#F4EAD5";
    roundRect(ctx, -17, -19, 34, 44, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(20, 20, 44, 0.28)";
    ctx.lineWidth = 1.6;
    roundRect(ctx, -17, -19, 34, 44, 14);
    ctx.stroke();

    // chest panel
    ctx.fillStyle = "#F7C948";
    roundRect(ctx, -8, 1, 16, 10, 3);
    ctx.fill();
    ctx.fillStyle = "#F0532D";
    ctx.fillRect(-5, 4, 3, 4);
    ctx.fillStyle = "#8BD6BE";
    ctx.fillRect(0, 4, 3, 4);
    ctx.fillStyle = "#14142C";
    ctx.fillRect(5, 4, 3, 4);

    // helmet
    ctx.fillStyle = "#F4EAD5";
    roundRect(ctx, -18, -34, 36, 31, 15);
    ctx.fill();
    ctx.strokeStyle = "rgba(20, 20, 44, 0.32)";
    ctx.lineWidth = 1.6;
    roundRect(ctx, -18, -34, 36, 31, 15);
    ctx.stroke();

    // visor
    var vg = ctx.createLinearGradient(-13, -28, 13, -14);
    vg.addColorStop(0, "#A9E9D3");
    vg.addColorStop(0.55, "#4F9C8A");
    vg.addColorStop(1, "#1F4B4A");
    ctx.fillStyle = vg;
    roundRect(ctx, -13, -29, 26, 18, 8);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
    roundRect(ctx, -9, -26, 10, 4, 2);
    ctx.fill();

    // antenna
    ctx.strokeStyle = "rgba(244, 234, 213, 0.75)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(13, -33);
    ctx.lineTo(19, -42);
    ctx.stroke();
    ctx.fillStyle = "#F0532D";
    ctx.beginPath();
    ctx.arc(19, -42, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // belt
    ctx.strokeStyle = "rgba(20, 20, 44, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 17);
    ctx.lineTo(16, 17);
    ctx.stroke();

    if (!ambient && !runner.onSurface) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#8BD6BE";
      ctx.beginPath();
      ctx.moveTo(-19, 24);
      ctx.lineTo(-24, 36);
      ctx.lineTo(-14, 28);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function drawRunner(t) {
    var bob = runner.onSurface ? Math.sin(runner.runPhase * 2.4) * 1.2 : 0;
    var groundY = restY(runner.lane);
    var proximity = clamp(1 - Math.abs(runner.y - groundY) / (H * 0.22), 0, 1);

    ctx.save();
    ctx.globalAlpha = 0.2 * proximity;
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.ellipse(runner.x, groundY + (runner.lane === 1 ? 2 : -2), runner.w * 0.55, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (game.mode === "crash") {
      ctx.globalAlpha = clamp(1 - (game.time - game.crashAt) * 1.8, 0, 1);
    }
    drawAstronaut(runner.x, runner.y + bob, runner.h, runner.rot, runner.runPhase, false);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawShield(t) {
    if (game.invuln <= 0 || game.mode !== "playing") return;
    var r = runner.h * 0.86;
    ctx.save();
    ctx.translate(runner.x, runner.y);
    ctx.rotate(t * 1.2);
    ctx.strokeStyle = "rgba(139, 214, 190, " + (0.35 + Math.sin(t * 6) * 0.15 + Math.min(0.3, game.invuln)) + ")";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < game.particles.length; i += 1) {
      var p = game.particles[i];
      var alpha = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = alpha;
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSpeedLines() {
    var span = H * 0.2;
    ctx.strokeStyle = "rgba(244, 234, 213, 0.055)";
    ctx.lineWidth = 1;
    var offset = (game.distance * 1.7) % 180;
    for (var i = 0; i < 7; i += 1) {
      var y = L.ceilY + 44 + ((i * 61 + offset) % (L.groundY - L.ceilY - 80));
      var x = ((i * 233 + game.distance * 1.4) % (W + 260)) - 130;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + span * (0.4 + (i % 3) * 0.2), y);
      ctx.stroke();
    }
  }

  /* ---------- input & UI wiring ---------- */

  function bindUI() {
    $("startBtn").addEventListener("click", function (e) {
      e.stopPropagation();
      startRun();
    });

    $("replayBtn").addEventListener("click", function () {
      sound.unlock();
      sound.click();
      startRun();
    });

    $("shareBtn").addEventListener("click", shareScore);
    $("shareClose").addEventListener("click", function () { ui.shareModal.classList.add("is-hidden"); });
    $("shareModalClose").addEventListener("click", function () { ui.shareModal.classList.add("is-hidden"); });
    $("copyShareBtn").addEventListener("click", copyShareText);

    $("pauseBtn").addEventListener("click", pauseGame);
    $("resumeBtn").addEventListener("click", resumeGame);
    $("pauseRestartBtn").addEventListener("click", function () {
      ui.pause.classList.add("is-hidden");
      startRun();
    });

    $("reviveBtn").addEventListener("click", reviveRun);
    $("doubleBtn").addEventListener("click", doubleShards);

    ui.soundBtn.addEventListener("click", function () {
      sound.toggle();
      refreshSoundLabels();
    });
    ui.menuSoundBtn.addEventListener("click", function () {
      sound.toggle();
      refreshSoundLabels();
    });

    $("errorReloadBtn").addEventListener("click", function () {
      try { window.location.reload(); } catch (err) { ui.errorScreen.classList.add("is-hidden"); }
    });

    canvas.addEventListener("pointerdown", function (event) {
      event.preventDefault();
      if (game.mode === "playing") flip();
    });

    document.addEventListener("keydown", function (event) {
      var active = document.activeElement;
      var tag = active && active.tagName ? active.tagName : "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (event.code === "Space" || event.key === "ArrowUp" || event.key === "w" || event.key === "W") {
        if (tag === "BUTTON" && event.code === "Space") return;
        event.preventDefault();
        if (game.mode === "menu") startRun();
        else if (game.mode === "playing") flip();
        else if (game.mode === "paused") resumeGame();
        return;
      }

      if (event.key === "p" || event.key === "P") {
        if (game.mode === "playing") pauseGame();
        else if (game.mode === "paused") resumeGame();
        return;
      }

      if (event.key === "Escape") {
        if (!ui.shareModal.classList.contains("is-hidden")) {
          ui.shareModal.classList.add("is-hidden");
        } else if (game.mode === "paused") {
          resumeGame();
        }
      }
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden && game.mode === "playing") pauseGame();
    });

    window.addEventListener("resize", function () {
      try { resize(); } catch (err) { /* keep the last good size */ }
    });

    if (window.ResizeObserver) {
      try {
        new ResizeObserver(function () { resize(); }).observe(stage);
      } catch (err) { /* resize fallback already bound */ }
    }
  }

  /* ---------- boot ---------- */

  function boot() {
    try {
      refreshSoundLabels();
      syncHud(true);
      bindUI();
      resize();

      if (window.location.search.indexOf("thumbnail=1") !== -1) {
        // Poster frame for the app thumbnail: menu only, no autoplay.
        drawFrame(performance.now());
      } else {
        game.mode = "menu";
        game.time = 0;
        startLoop();
      }
    } catch (err) {
      fatal(err);
    }
  }

  window.addEventListener("error", function (event) {
    if (event && event.error) fatal(event.error);
  });
  window.addEventListener("unhandledrejection", function (event) {
    if (event && event.reason) fatal(event.reason);
  });

  boot();
})();
