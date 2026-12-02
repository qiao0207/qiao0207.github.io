/* ============================================================
   Orbital Survey — game engine (Canvas 2D, native JS)
   ============================================================ */

window.OrbitalGame = (function () {
  "use strict";

  var TAU = Math.PI * 2;
  var SECTORS = [
    "碎石带",
    "静默环",
    "灰烬轨道",
    "双星阴影",
    "远星尘幕",
    "无名公转带",
    "冷却壳层",
    "外缘暗带"
  ];

  var canvas, ctx, W = 0, H = 0, dpr = 1;
  var state = "menu";
  var rafId = 0, lastT = 0;
  var hooks = {};

  var player;
  var bullets = [], shotsE = [], foes = [], pickups = [], parts = [], floats = [];
  var stars = [];
  var score = 0, kills = 0, wave = 1, waveT = 0, spawnT = 0;
  var combo = 0, comboT = 0, shake = 0, nowT = 0, menuT = 0;
  var bossPending = false, bossAlive = false;
  var keys = { left: false, right: false, up: false, down: false };
  var pointer = { active: false, x: 0, y: 0, id: null };

  var PLAYER_SPEED = 430;
  var FIRE_BASE = 0.155;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }
  function sectorName(i) { return SECTORS[(i - 1) % SECTORS.length]; }

  /* ---------------- setup ---------------- */

  function init(cv, h) {
    canvas = cv;
    ctx = canvas.getContext("2d", { alpha: true });
    hooks = h || {};
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", function () {
      setTimeout(resize, 220);
    });
    bindInput();
    buildSpritesRef();
    menuT = 0;
    state = "menu";
    startLoop();
  }

  var G = null;
  function buildSpritesRef() {
    try {
      if (window.Sprites) G = window.Sprites.giant();
    } catch (err) {
      console.error("[orbital] sprite build failed", err);
      G = null;
    }
  }

  function resize() {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width || window.innerWidth));
    H = Math.max(320, Math.round(rect.height || window.innerHeight));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildStars();
    if (player) {
      player.x = clamp(player.x, 24, W - 24);
      player.y = clamp(player.y, H * 0.3, H - 26);
    }
  }

  function buildStars() {
    var target = Math.min(190, Math.round((W * H) / 8200));
    stars = [];
    for (var i = 0; i < target; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        z: rand(0.28, 1),
        r: rand(0.4, 1.5),
        tw: Math.random() * TAU
      });
    }
  }

  function bindInput() {
    window.addEventListener("keydown", function (e) {
      var k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") { keys.left = true; e.preventDefault(); }
      else if (k === "arrowright" || k === "d") { keys.right = true; e.preventDefault(); }
      else if (k === "arrowup" || k === "w") { keys.up = true; e.preventDefault(); }
      else if (k === "arrowdown" || k === "s") { keys.down = true; e.preventDefault(); }
      else if (k === " " || k === "spacebar") { e.preventDefault(); }
      else if (k === "p" || k === "escape") {
        e.preventDefault();
        if (hooks.onPauseToggle) hooks.onPauseToggle();
      }
    });
    window.addEventListener("keyup", function (e) {
      var k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") keys.left = false;
      else if (k === "arrowright" || k === "d") keys.right = false;
      else if (k === "arrowup" || k === "w") keys.up = false;
      else if (k === "arrowdown" || k === "s") keys.down = false;
    });

    canvas.addEventListener("pointerdown", function (e) {
      if (state !== "playing") return;
      pointer.active = true;
      pointer.id = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      aimPointer(e);
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!pointer.active || e.pointerId !== pointer.id) return;
      aimPointer(e);
    });
    function release(e) {
      if (e.pointerId !== pointer.id) return;
      pointer.active = false;
      pointer.id = null;
    }
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse") release(e);
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden && state === "playing" && hooks.onAutoPause) {
        hooks.onAutoPause();
      }
    });
  }

  function aimPointer(e) {
    var r = canvas.getBoundingClientRect();
    var lift = e.pointerType === "touch" ? 36 : 0;
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top - lift;
  }

  /* ---------------- lifecycle ---------------- */

  function startLoop() {
    if (rafId) return;
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function loop(t) {
    rafId = requestAnimationFrame(loop);
    var dt = (t - lastT) / 1000;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    lastT = t;
    dt = Math.min(dt, 0.05);
    try {
      update(dt);
      render(dt);
    } catch (err) {
      console.error("[orbital] frame error", err);
    }
  }

  function reset() {
    player = {
      x: W / 2, y: H - Math.min(110, H * 0.18), r: 13,
      hull: 3, maxHull: 3, invuln: 2.2, fireT: 0,
      spread: 0, shield: 0, tilt: 0, ring: 0, thrust: 0
    };
    bullets = [];
    shotsE = [];
    foes = [];
    pickups = [];
    parts = [];
    floats = [];
    score = 0;
    kills = 0;
    wave = 1;
    waveT = 0;
    spawnT = 1.1;
    combo = 0;
    comboT = 0;
    shake = 0;
    bossPending = false;
    bossAlive = false;
    pointer.active = false;
    keys.left = keys.right = keys.up = keys.down = false;
    syncHud();
  }

  function start() {
    try {
      reset();
      state = "playing";
      startLoop();
      announce(1);
      syncHud();
    } catch (err) {
      console.error("[orbital] start failed", err);
    }
  }

  function restart() { start(); }

  function pause() {
    if (state !== "playing") return;
    state = "paused";
    stopLoop();
  }

  function resume() {
    if (state !== "paused") return;
    state = "playing";
    keys.left = keys.right = keys.up = keys.down = false;
    startLoop();
  }

  function quitToMenu() {
    state = "menu";
    menuT = 0;
    startLoop();
    syncHud();
  }

  function revive() {
    if (!player) return;
    player.hull = 2;
    player.invuln = 3;
    player.shield = 1;
    state = "playing";
    shake = 14;
    for (var i = foes.length - 1; i >= 0; i--) {
      var f = foes[i];
      var dx = f.x - player.x, dy = f.y - player.y;
      if (dx * dx + dy * dy < 300 * 300) {
        burst(f.x, f.y, "#c69a52", 14);
        foes.splice(i, 1);
      }
    }
    shotsE.length = 0;
    burst(player.x, player.y, "#5aada3", 26);
    startLoop();
    syncHud();
  }

  function announce(n) {
    if (window.AK && n > 1) AK.sfx("pass");
    if (hooks.onWave) {
      hooks.onWave({ index: n, name: pad2(n) + " · " + sectorName(n) });
    }
  }

  function syncHud() {
    if (!hooks.onHud || !player) return;
    hooks.onHud({
      score: Math.round(score),
      hull: player.hull,
      maxHull: player.maxHull,
      shield: player.shield > 0,
      wave: wave,
      sector: pad2(wave) + " · " + sectorName(wave)
    });
  }

  /* ---------------- update ---------------- */

  function update(dt) {
    nowT += dt;
    updateStars(dt);
    updateParticles(dt);

    if (state === "playing") {
      updatePlay(dt);
    } else if (state === "menu") {
      menuT += dt;
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 34);
  }

  function updateStars(dt) {
    var speed = state === "playing" ? 1 : 0.16;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.y += (14 + s.z * 62) * dt * speed;
      s.tw += dt * 1.6;
      if (s.y > H + 4) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    }
  }

  function updatePlay(dt) {
    waveT += dt;
    var waveLen = 23;
    if (waveT >= waveLen) {
      waveT = 0;
      wave++;
      bossPending = wave % 3 === 0;
      announce(wave);
      syncHud();
    }

    if (bossPending && !bossAlive) {
      bossPending = false;
      spawnGiant();
    }

    updatePlayer(dt);
    updateSpawn(dt);

    var i, j;
    for (i = foes.length - 1; i >= 0; i--) {
      var f = foes[i];
      updateFoe(f, dt);
      if (f.dead) { foes.splice(i, 1); continue; }
      if (f.y - f.r > H + 90 || f.x < -200 || f.x > W + 200) {
        if (f.kind !== "giant") foes.splice(i, 1);
      }
    }

    for (i = bullets.length - 1; i >= 0; i--) {
      var b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.y < -30 || b.x < -30 || b.x > W + 30 || b.life <= 0) bullets.splice(i, 1);
    }

    for (i = shotsE.length - 1; i >= 0; i--) {
      var eb = shotsE[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.y > H + 30 || eb.x < -40 || eb.x > W + 40) shotsE.splice(i, 1);
    }

    for (i = pickups.length - 1; i >= 0; i--) {
      var pk = pickups[i];
      pk.y += pk.vy * dt;
      pk.rot += dt * 1.6;
      var pdx = player.x - pk.x, pdy = player.y - pk.y;
      var d2 = pdx * pdx + pdy * pdy;
      if (d2 < 130 * 130 && d2 > 1) {
        var d = Math.sqrt(d2);
        pk.x += (pdx / d) * 260 * dt;
        pk.y += (pdy / d) * 260 * dt;
      }
      if (pk.y > H + 30) { pickups.splice(i, 1); continue; }
      if (d2 < (player.r + 16) * (player.r + 16)) {
        collect(pk);
        pickups.splice(i, 1);
      }
    }

    collide();

    if (comboT > 0) {
      comboT -= dt;
      if (comboT <= 0) combo = 0;
    }

    for (i = floats.length - 1; i >= 0; i--) {
      var fl = floats[i];
      fl.y -= 42 * dt;
      fl.life -= dt;
      if (fl.life <= 0) floats.splice(i, 1);
    }
  }

  function updatePlayer(dt) {
    var p = player;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.spread > 0) p.spread -= dt;
    p.ring += dt * 1.4;
    p.thrust = Math.max(0, p.thrust - dt * 4);

    var ax = 0, ay = 0;
    if (keys.left) ax -= 1;
    if (keys.right) ax += 1;
    if (keys.up) ay -= 1;
    if (keys.down) ay += 1;

    if (ax !== 0 || ay !== 0) {
      var len = Math.hypot(ax, ay) || 1;
      p.x += (ax / len) * PLAYER_SPEED * dt;
      p.y += (ay / len) * PLAYER_SPEED * dt;
      p.tilt += (ax * 0.32 - p.tilt) * Math.min(1, 12 * dt);
      p.thrust = Math.min(1, p.thrust + dt * 6);
    } else if (pointer.active) {
      var tx = clamp(pointer.x, 22, W - 22);
      var ty = clamp(pointer.y, H * 0.26, H - 26);
      var k = Math.min(1, 13 * dt);
      var beforeX = p.x;
      p.x += (tx - p.x) * k;
      p.y += (ty - p.y) * k;
      p.tilt += ((p.x - beforeX) * 0.09 - p.tilt) * Math.min(1, 10 * dt);
      p.thrust = Math.min(1, p.thrust + dt * 5);
    } else {
      p.tilt += (0 - p.tilt) * Math.min(1, 8 * dt);
    }

    p.x = clamp(p.x, 22, W - 22);
    p.y = clamp(p.y, H * 0.26, H - 26);

    p.fireT -= dt;
    if (p.fireT <= 0) {
      fire();
      p.fireT = p.spread > 0 ? 0.135 : FIRE_BASE;
    }
  }

  function fire() {
    var p = player;
    var y = p.y - 16;
    if (p.spread > 0) {
      bullets.push(mkBullet(p.x, y, -70, -900));
      bullets.push(mkBullet(p.x, y + 2, 0, -940));
      bullets.push(mkBullet(p.x, y, 70, -900));
    } else {
      bullets.push(mkBullet(p.x - 5, y, 0, -930));
      bullets.push(mkBullet(p.x + 5, y, 0, -930));
    }
    p.thrust = 1;
  }

  function mkBullet(x, y, vx, vy) {
    return { x: x, y: y, vx: vx, vy: vy, r: 3.2, life: 1.6 };
  }

  function updateSpawn(dt) {
    var aliveCap = 9 + wave * 2;
    if (foes.length >= aliveCap) return;

    spawnT -= dt;
    if (spawnT > 0) return;
    spawnT = Math.max(0.34, 1.35 - wave * 0.1) * rand(0.8, 1.2);

    var roll = Math.random();
    var droneChance = clamp(0.12 + wave * 0.07, 0.12, 0.62);
    if (wave >= 5 && roll < droneChance) {
      spawnDrone();
    } else {
      spawnMoon();
      if (wave >= 4 && Math.random() < 0.22) spawnMoon();
    }
  }

  function spawnMoon() {
    var r = rand(15, 27);
    var hp = 2 + Math.floor(wave / 2);
    foes.push({
      kind: "moon",
      x: rand(r + 12, Math.max(r + 20, W - r - 12)),
      y: -r - 12,
      r: r,
      hp: hp,
      maxHp: hp,
      vx: rand(-48, 48),
      vy: rand(58, 92) + wave * 7,
      rot: rand(0, TAU),
      spin: rand(-0.9, 0.9),
      variant: Math.floor(rand(0, window.Sprites ? window.Sprites.count : 4)),
      flash: 0
    });
  }

  function spawnDrone() {
    var hp = 4 + Math.floor(wave * 0.8);
    foes.push({
      kind: "drone",
      x: rand(50, W - 50),
      y: -36,
      r: 16,
      hp: hp,
      maxHp: hp,
      vx: rand(-50, 50),
      vy: rand(110, 150),
      targetY: rand(0.12, 0.34) * H,
      phase: rand(0, TAU),
      shootT: rand(0.7, 1.5),
      wobble: rand(0.6, 1.3),
      flash: 0
    });
  }

  function spawnGiant() {
    bossAlive = true;
    foes.push({
      kind: "giant",
      x: W / 2,
      y: -Math.min(190, H * 0.24),
      r: Math.min(94, Math.max(62, W * 0.17)),
      hp: 64 + wave * 18,
      maxHp: 64 + wave * 18,
      vx: 58,
      vy: 46,
      targetY: H * 0.2,
      shootT: 1.6,
      flash: 0,
      landed: false
    });
    if (hooks.onBanner) hooks.onBanner("检测到巨行星 · 建议规避");
  }

  function updateFoe(f, dt) {
    if (f.flash > 0) f.flash -= dt;

    if (f.kind === "moon") {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.spin * dt;
      if (f.x < f.r * 0.4 || f.x > W - f.r * 0.4) f.vx *= -1;
      return;
    }

    if (f.kind === "drone") {
      if (f.y < f.targetY) {
        f.y += f.vy * dt;
        f.x += f.vx * dt;
      } else {
        f.y += Math.sin(nowT * 1.4 + f.phase) * 12 * dt;
        f.x += Math.sin(nowT * 0.8 + f.phase) * 46 * dt;
      }
      f.x = clamp(f.x, 36, W - 36);
      f.shootT -= dt;
      if (f.shootT <= 0 && f.y > 40) {
        shootAt(f.x, f.y + 12, player.x, player.y, 260 + wave * 8, "#d4604a");
        f.shootT = Math.max(0.85, 2.1 - wave * 0.09);
      }
      return;
    }

    if (f.kind === "giant") {
      if (!f.landed) {
        f.y += f.vy * dt;
        if (f.y >= f.targetY) { f.y = f.targetY; f.landed = true; }
      } else {
        f.y = f.targetY + Math.sin(nowT * 0.7) * 10;
        f.x += f.vx * dt;
        var margin = Math.min(f.r * 1.1, W * 0.2);
        if (f.x < margin) { f.x = margin; f.vx = Math.abs(f.vx); }
        if (f.x > W - margin) { f.x = W - margin; f.vx = -Math.abs(f.vx); }
        f.shootT -= dt;
        if (f.shootT <= 0) {
          f.shootT = Math.max(0.95, 1.8 - wave * 0.04);
          for (var s = -1; s <= 1; s++) {
            shootAt(f.x, f.y + f.r * 0.6, player.x + s * 90, player.y, 240 + wave * 5, "#c69a52");
          }
        }
      }
    }
  }

  function shootAt(x, y, tx, ty, speed, color) {
    var dx = tx - x, dy = ty - y;
    var len = Math.hypot(dx, dy) || 1;
    shotsE.push({
      x: x, y: y,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      r: 4.6,
      color: color
    });
  }

  function collide() {
    var i, j;
    for (i = bullets.length - 1; i >= 0; i--) {
      var b = bullets[i];
      for (j = 0; j < foes.length; j++) {
        var f = foes[j];
        var rr = f.r + b.r;
        var dx = f.x - b.x, dy = f.y - b.y;
        if (dx * dx + dy * dy <= rr * rr) {
          f.hp -= 1;
          f.flash = 0.12;
          burst(b.x, b.y, "#e6c188", 4, 0.32);
          bullets.splice(i, 1);
          if (f.hp <= 0) killFoe(f, j);
          break;
        }
      }
    }

    var p = player;
    for (j = foes.length - 1; j >= 0; j--) {
      var fo = foes[j];
      var r2 = (fo.r + p.r) * (fo.r + p.r);
      var ddx = fo.x - p.x, ddy = fo.y - p.y;
      if (ddx * ddx + ddy * ddy < r2) {
        if (fo.kind !== "giant") {
          killFoe(fo, j, true);
        }
        damagePlayer();
      }
    }

    for (i = shotsE.length - 1; i >= 0; i--) {
      var eb = shotsE[i];
      var rr2 = (eb.r + p.r) * (eb.r + p.r);
      var ex = eb.x - p.x, ey = eb.y - p.y;
      if (ex * ex + ey * ey < rr2) {
        shotsE.splice(i, 1);
        damagePlayer();
      }
    }
  }

  function killFoe(f, index, silent) {
    var base = f.kind === "giant" ? 220 : f.kind === "drone" ? 26 : 12;
    combo += 1;
    comboT = 2.6;
    var mult = 1 + Math.min(3, Math.floor(combo / 5));
    var gain = Math.round(base * mult * (1 + (wave - 1) * 0.08));
    score += gain;
    kills += 1;
    if (window.AK) AK.sfx("score");

    if (f.kind === "giant") {
      bossAlive = false;
      burst(f.x, f.y, "#e6c188", 46, 1.5);
      burst(f.x, f.y, "#5aada3", 24, 1.1);
      shake = 18;
      dropPickup(f.x, f.y, "repair");
      dropPickup(f.x + 34, f.y - 20, "shield");
      if (hooks.onBanner) hooks.onBanner("巨行星轨道已清空");
    } else {
      burst(f.x, f.y, f.kind === "drone" ? "#d4604a" : "#b7ae97", f.kind === "drone" ? 18 : 12, 0.9);
      if (!silent) shake = Math.max(shake, f.r * 0.22);
      if (Math.random() < (f.kind === "drone" ? 0.3 : 0.13)) {
        dropPickup(f.x, f.y, pickType());
      }
    }

    if (index !== undefined) foes.splice(index, 1);
    if (!silent) {
      floats.push({
        x: f.x, y: f.y - 8,
        text: "+" + gain + (mult > 1 ? " ×" + mult : ""),
        life: 1.05
      });
    }
    syncHud();
  }

  function pickType() {
    var r = Math.random();
    if (r < 0.36) return "repair";
    if (r < 0.7) return "spread";
    return "shield";
  }

  function dropPickup(x, y, type) {
    pickups.push({ x: x, y: y, vy: 62, rot: 0, type: type });
  }

  function collect(pk) {
    if (pk.type === "repair") {
      player.hull = Math.min(player.maxHull, player.hull + 1);
      if (hooks.onBanner) hooks.onBanner("船体已修复");
    } else if (pk.type === "spread") {
      player.spread = 9;
      if (hooks.onBanner) hooks.onBanner("散射弹道 · 9 秒");
    } else {
      player.shield = 1;
      if (hooks.onBanner) hooks.onBanner("护盾已展开");
    }
    burst(pk.x, pk.y, pk.type === "repair" ? "#e6c188" : pk.type === "spread" ? "#d4604a" : "#5aada3", 14, 0.7);
    syncHud();
  }

  function damagePlayer() {
    var p = player;
    if (p.invuln > 0) return;
    if (p.shield > 0) {
      p.shield = 0;
      p.invuln = 0.9;
      shake = 8;
      burst(p.x, p.y, "#5aada3", 18, 0.8);
      syncHud();
      return;
    }
    p.hull -= 1;
    p.invuln = 1.9;
    combo = 0;
    comboT = 0;
    shake = 12;
    burst(p.x, p.y, "#d4604a", 20, 0.9);
    syncHud();
    if (p.hull <= 0) die();
  }

  function die() {
    if (state !== "playing") return;
    if (window.AK) AK.sfx("fail");
    state = "over";
    burst(player.x, player.y, "#e6c188", 40, 1.4);
    burst(player.x, player.y, "#d4604a", 24, 1.0);
    var stats = {
      score: Math.round(score),
      wave: wave,
      sector: pad2(wave) + " · " + sectorName(wave),
      kills: kills
    };
    if (hooks.onGameOver) {
      try { hooks.onGameOver(stats); }
      catch (err) { console.error("[orbital] gameover hook failed", err); }
    }
  }

  /* ---------------- particles ---------------- */

  function burst(x, y, color, n, scale) {
    scale = scale || 1;
    var count = Math.min(60, Math.round(n * (scale > 0.5 ? 1 : 0.6)));
    for (var i = 0; i < count; i++) {
      var a = rand(0, TAU);
      var sp = rand(30, 240) * scale;
      parts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: rand(0.25, 0.8) * (scale > 0.8 ? 1.4 : 1),
        max: 1,
        size: rand(1, 2.8) * (scale > 0.8 ? 1.5 : 1),
        color: color
      });
      parts[parts.length - 1].max = parts[parts.length - 1].life;
    }
  }

  function updateParticles(dt) {
    if (!parts || !parts.length) return;
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.2 * dt;
      p.vy *= 1 - 2.2 * dt;
      p.life -= dt;
      if (p.life <= 0) parts.splice(i, 1);
    }
  }

  /* ---------------- render ---------------- */

  function render(dt) {
    if (!ctx || !W || !H) return;
    ctx.clearRect(0, 0, W, H);
    if (state === "menu") {
      renderAmbient(dt);
      return;
    }
    drawStars(1);
    ctx.save();
    if (shake > 0.4) {
      ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    }
    drawPickups();
    drawFoes();
    drawBullets();
    drawPlayer();
    drawParticles();
    drawFloats();
    ctx.restore();
  }

  function drawStars(alpha) {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var tw = 0.55 + Math.sin(s.tw) * 0.28;
      ctx.globalAlpha = clamp(tw * alpha * (0.35 + s.z * 0.65), 0, 1);
      ctx.fillStyle = s.r > 1.15 ? "#e6c188" : "#ece3d2";
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawBody(spr, x, y, r, rot) {
    if (!spr) return;
    var k = r / spr.r;
    var size = spr.size * k;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(spr.img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  function drawFoes() {
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (f.kind === "moon") {
        drawBody(window.Sprites.moon(f.variant), f.x, f.y, f.r, f.rot);
        if (f.flash > 0) flashRing(f.x, f.y, f.r);
      } else if (f.kind === "drone") {
        drawDrone(f);
      } else if (f.kind === "giant") {
        drawBody(G, f.x, f.y, f.r, 0);
        drawGiantHud(f);
        if (f.flash > 0) flashRing(f.x, f.y, f.r);
      }
    }
  }

  function flashRing(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r * 1.04, 0, TAU);
    ctx.strokeStyle = "rgba(236,227,210,0.55)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  function drawDrone(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    var wob = Math.sin(nowT * 3 + f.phase) * 0.12;
    ctx.rotate(wob);

    ctx.beginPath();
    ctx.moveTo(0, 15);
    ctx.lineTo(15, 4);
    ctx.lineTo(11, -11);
    ctx.lineTo(0, -6);
    ctx.lineTo(-11, -11);
    ctx.lineTo(-15, 4);
    ctx.closePath();
    ctx.fillStyle = "#1b2422";
    ctx.fill();
    ctx.strokeStyle = "rgba(236,227,210,0.42)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, TAU);
    ctx.fillStyle = f.flash > 0 ? "#ece3d2" : "#d4604a";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-9, 5);
    ctx.lineTo(9, 5);
    ctx.strokeStyle = "rgba(212,96,74,0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawGiantHud(f) {
    var ratio = clamp(f.hp / f.maxHp, 0, 1);
    var w = f.r * 1.4;
    var y = f.y - f.r * 1.28;
    ctx.strokeStyle = "rgba(198,154,82,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(f.x - w, y);
    ctx.lineTo(f.x + w, y);
    ctx.stroke();
    ctx.strokeStyle = "#c69a52";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.x - w, y);
    ctx.lineTo(f.x - w + w * 2 * ratio, y);
    ctx.stroke();

    if (W > 520) {
      ctx.font = '9px "IBM Plex Mono", monospace';
      ctx.fillStyle = "rgba(236,227,210,0.62)";
      ctx.textAlign = "center";
      ctx.fillText("KEPLER-452 b · GIANT", f.x, y - 8);
      ctx.textAlign = "left";
    }
  }

  function drawBullets() {
    var i;
    for (i = 0; i < bullets.length; i++) {
      var b = bullets[i];
      ctx.strokeStyle = "#e6c188";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - 7);
      ctx.lineTo(b.x, b.y + 5);
      ctx.stroke();
      ctx.strokeStyle = "rgba(230,193,136,0.25)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - 9);
      ctx.lineTo(b.x, b.y + 6);
      ctx.stroke();
    }
    for (i = 0; i < shotsE.length; i++) {
      var e = shotsE[i];
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, TAU);
      ctx.fillStyle = e.color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 3.4, 0, TAU);
      ctx.fillStyle = e.color === "#c69a52" ? "rgba(198,154,82,0.18)" : "rgba(212,96,74,0.18)";
      ctx.fill();
    }
  }

  function drawPickups() {
    for (var i = 0; i < pickups.length; i++) {
      var pk = pickups[i];
      var col = pk.type === "repair" ? "#e6c188" : pk.type === "spread" ? "#d4604a" : "#5aada3";
      ctx.save();
      ctx.translate(pk.x, pk.y);
      ctx.rotate(pk.rot);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-11, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = "rgba(5,11,12,0.7)";
      ctx.fill();
      ctx.fillStyle = col;
      if (pk.type === "repair") {
        ctx.fillRect(-1.4, -5, 2.8, 10);
        ctx.fillRect(-5, -1.4, 10, 2.8);
      } else if (pk.type === "spread") {
        ctx.fillRect(-5, -1.2, 3.2, 2.4);
        ctx.fillRect(-0.6, -1.2, 3.2, 2.4);
        ctx.fillRect(3.8, -1.2, 1.8, 2.4);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 3.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPlayer() {
    var p = player;
    if (!p) return;
    if (p.invuln > 0 && Math.floor(nowT * 14) % 2 === 0) return;

    /* instrument ring — the probe's brass gimbal */
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ring);
    ctx.strokeStyle = "rgba(198,154,82,0.5)";
    ctx.lineWidth = 1;
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * TAU;
      var r1 = 19, r2 = i % 4 === 0 ? 25 : 22;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, TAU);
    ctx.strokeStyle = "rgba(198,154,82,0.22)";
    ctx.stroke();
    ctx.restore();

    if (p.shield > 0) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 29, 0, TAU);
      ctx.strokeStyle = "rgba(90,173,163,0.72)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 25, 0, TAU);
      ctx.fillStyle = "rgba(90,173,163,0.10)";
      ctx.fill();
    }

    /* exhaust */
    var flick = 8 + Math.sin(nowT * 42) * 3 + p.thrust * 6;
    ctx.beginPath();
    ctx.moveTo(p.x - 3.4, p.y + 9);
    ctx.lineTo(p.x, p.y + 9 + flick);
    ctx.lineTo(p.x + 3.4, p.y + 9);
    ctx.closePath();
    ctx.fillStyle = "rgba(90,173,163,0.55)";
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.tilt);

    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(9, 6);
    ctx.lineTo(0, 2);
    ctx.lineTo(-9, 6);
    ctx.closePath();
    ctx.fillStyle = "#e8e0cd";
    ctx.fill();
    ctx.strokeStyle = "rgba(20,16,10,0.55)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(0, 1);
    ctx.strokeStyle = "#c69a52";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -4, 2.4, 0, TAU);
    ctx.fillStyle = "#5aada3";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-9, 6);
    ctx.lineTo(-13, 11);
    ctx.moveTo(9, 6);
    ctx.lineTo(13, 11);
    ctx.strokeStyle = "rgba(198,154,82,0.75)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.restore();
  }

  function drawParticles() {
    if (!parts) return;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats() {
    if (!floats) return;
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.textAlign = "center";
    for (var i = 0; i < floats.length; i++) {
      var f = floats[i];
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = "#e6c188";
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "left";
  }

  /* ---------------- ambient menu scene ---------------- */

  function renderAmbient(dt) {
    drawStars(0.85);

    var wide = W > 820;
    var cx = wide ? W * 0.7 : W * 0.52;
    var cy = wide ? H * 0.4 : H * 0.27;
    var R = wide ? Math.min(W * 0.19, H * 0.34) : Math.min(W * 0.28, H * 0.17);

    /* engraved gimbal ring around the specimen */
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(menuT * 0.06);
    var rr = R * 1.34;
    ctx.strokeStyle = "rgba(198,154,82,0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, rr * 1.06, 0, TAU);
    ctx.strokeStyle = "rgba(198,154,82,0.12)";
    ctx.stroke();
    for (var i = 0; i < 72; i++) {
      var a = (i / 72) * TAU;
      var long = i % 6 === 0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      ctx.lineTo(Math.cos(a) * (rr + (long ? 12 : 6)), Math.sin(a) * (rr + (long ? 12 : 6)));
      ctx.strokeStyle = long ? "rgba(198,154,82,0.45)" : "rgba(198,154,82,0.2)";
      ctx.stroke();
    }
    ctx.restore();

    /* a slow sweep line, like a survey instrument scanning */
    ctx.save();
    ctx.translate(cx, cy);
    var sweep = (menuT * 0.32) % TAU;
    var grad = ctx.createLinearGradient(0, 0, Math.cos(sweep) * rr, Math.sin(sweep) * rr);
    grad.addColorStop(0, "rgba(90,173,163,0.22)");
    grad.addColorStop(1, "rgba(90,173,163,0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(sweep) * rr, Math.sin(sweep) * rr);
    ctx.stroke();
    ctx.restore();

    drawBody(G, cx, cy, R, 0);

    /* annotation hairlines */
    if (W > 640) {
      annotate(cx - R * 1.28, cy - R * 0.34, -1, "KEPLER-452 b", "CLASS · GAS GIANT", cx - R * 1.28 - 96, cy - R * 0.34);
      annotate(cx + R * 1.2, cy + R * 0.46, 1, "R 6.4×10³ KM", "ORBIT 412 d", cx + R * 1.2 + 96, cy + R * 0.46);
    }

    /* a couple of drifting moons for depth */
    var m1 = window.Sprites.moon(2);
    drawBody(m1, cx - R * 1.6, cy - R * 0.9 + Math.sin(menuT * 0.5) * 6, R * 0.13, menuT * 0.2);
    drawBody(window.Sprites.moon(1), cx + R * 1.62, cy - R * 0.62 + Math.cos(menuT * 0.4) * 5, R * 0.085, -menuT * 0.3);
  }

  function annotate(x1, y1, dir, label, sub, x2, y2) {
    ctx.strokeStyle = "rgba(198,154,82,0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x1, y1, 2.6, 0, TAU);
    ctx.strokeStyle = "rgba(198,154,82,0.7)";
    ctx.stroke();

    ctx.textAlign = dir < 0 ? "right" : "left";
    var tx = x2 + dir * 6;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillStyle = "rgba(236,227,210,0.72)";
    ctx.fillText(label, tx, y2 - 4);
    ctx.font = '8.5px "IBM Plex Mono", monospace';
    ctx.fillStyle = "rgba(198,154,82,0.65)";
    ctx.fillText(sub, tx, y2 + 9);
    ctx.textAlign = "left";
  }

  /* ---------------- public API ---------------- */

  return {
    init: init,
    start: start,
    restart: restart,
    pause: pause,
    resume: resume,
    revive: revive,
    quitToMenu: quitToMenu,
    getState: function () { return state; },
    getScore: function () { return Math.round(score); }
  };
})();
