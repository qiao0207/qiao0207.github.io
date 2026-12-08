(function () {
  const SG = (window.SG = window.SG || {});

  SG.W = 720;
  SG.H = 1280;

  /* ---------- palette ---------- */
  SG.CSS = {
    ink: '#E6F2F8',
    dim: '#7FA5BC',
    dimSoft: '#4E7893',
    amber: '#FFB020',
    red: '#E4593F',
    paper: '#082A42',
    deep: '#04161F'
  };

  SG.C = {
    ink: 0xe6f2f8,
    dim: 0x7fa5bc,
    amber: 0xffb020,
    red: 0xe4593f,
    paper: 0x082a42
  };

  SG.F = {
    mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
    display: '"Archivo Black", "PingFang SC", "Microsoft YaHei", sans-serif',
    cn: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
  };

  /* ---------- persistence ---------- */
  SG.BEST_KEY = 'towerstack.best.v1';
  SG.MUTE_KEY = 'towerstack.muted.v1';

  SG.storage = {
    get: function (k, d) {
      try {
        const v = window.localStorage.getItem(k);
        return v === null ? d : v;
      } catch (e) {
        return d;
      }
    },
    set: function (k, v) {
      try { window.localStorage.setItem(k, String(v)); } catch (e) {}
    }
  };

  SG.getBest = function () {
    const n = parseInt(SG.storage.get(SG.BEST_KEY, '0'), 10);
    return isNaN(n) ? 0 : n;
  };

  SG.setBest = function (n) {
    SG.storage.set(SG.BEST_KEY, n);
  };

  /* ---------- text helpers ---------- */
  SG.text = function (scene, x, y, str, style, origin) {
    const t = scene.add.text(x, y, str, style);
    if (origin) t.setOrigin(origin[0], origin[1]);
    return t;
  };

  SG.mono = function (scene, x, y, str, size, color, origin, spacing) {
    const t = scene.add.text(x, y, str, {
      fontFamily: SG.F.mono,
      fontSize: size + 'px',
      color: color || SG.CSS.ink
    });
    if (origin) t.setOrigin(origin[0], origin[1]);
    if (spacing) t.setLetterSpacing(spacing);
    return t;
  };

  SG.num = function (scene, x, y, str, size, color, origin, spacing) {
    const t = scene.add.text(x, y, str, {
      fontFamily: SG.F.display,
      fontSize: size + 'px',
      color: color || SG.CSS.ink
    });
    if (origin) t.setOrigin(origin[0], origin[1]);
    if (spacing) t.setLetterSpacing(spacing);
    return t;
  };

  SG.cn = function (scene, x, y, str, size, color, origin, style) {
    const t = scene.add.text(x, y, str, {
      fontFamily: SG.F.cn,
      fontSize: size + 'px',
      color: color || SG.CSS.ink,
      fontStyle: (style && style.weight) || 'bold'
    });
    if (origin) t.setOrigin(origin[0], origin[1]);
    if (style && style.spacing) t.setLetterSpacing(style.spacing);
    return t;
  };

  /* ---------- drafting primitives ---------- */
  SG.makeSlab = function (scene, x, y, w, h, o) {
    const c = scene.add.container(x, y);
    const g = scene.add.graphics();
    SG.drawSlab(g, w, h, o);
    c.add(g);
    return c;
  };

  SG.diag = function (g, x, y, w, h, s) {
    const t0 = Math.max(0, -s);
    const t1 = Math.min(h, w - s);
    if (t1 <= t0) return;
    g.beginPath();
    g.moveTo(x + s + t0, y + h - t0);
    g.lineTo(x + s + t1, y + h - t1);
    g.strokePath();
  };

  /**
   * Draws one extruded slab centred on (0,0) into a Graphics object.
   * opts: { fill, alpha, face, faceAlpha, line, lineAlpha, lineW, depth, hatch }
   */
  SG.drawSlab = function (g, w, h, o) {
    const d = o.depth === undefined ? 10 : o.depth;
    const x = -w / 2;
    const y = -h / 2;
    const faceAlpha = o.faceAlpha === undefined ? 0.42 : o.faceAlpha;

    // top face
    g.fillStyle(o.face, faceAlpha);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w + d, y - d);
    g.lineTo(x + d, y - d);
    g.closePath();
    g.fillPath();

    // right face
    g.fillStyle(o.face, faceAlpha * 0.55);
    g.beginPath();
    g.moveTo(x + w, y);
    g.lineTo(x + w + d, y - d);
    g.lineTo(x + w + d, y + h - d);
    g.lineTo(x + w, y + h);
    g.closePath();
    g.fillPath();

    // front face
    if (o.hatch) {
      g.lineStyle(2, o.line, o.lineAlpha * 0.55);
      for (let s = -h; s <= w + h; s += 9) SG.diag(g, x, y, w, h, s);
    } else {
      g.fillStyle(o.fill, o.alpha);
      g.fillRect(x, y, w, h);
    }

    g.lineStyle(o.lineW || 2, o.line, o.lineAlpha);
    g.strokeRect(x, y, w, h);

    // depth silhouette
    g.lineStyle(1.2, o.line, o.lineAlpha * 0.45);
    g.beginPath();
    g.moveTo(x + d, y - d);
    g.lineTo(x + w + d, y - d);
    g.lineTo(x + w + d, y + h - d);
    g.strokePath();

    // corner ticks
    if (w > 30) {
      const t = 8;
      g.lineStyle(1.4, o.line, o.lineAlpha * 0.4);
      g.beginPath();
      g.moveTo(x - t, y); g.lineTo(x, y); g.lineTo(x, y - t);
      g.moveTo(x + w + t, y + h); g.lineTo(x + w, y + h); g.lineTo(x + w, y + h + t);
      g.strokePath();
    }
  };

  /* ---------- audio ---------- */
  const VOL = { bgm: 0.32, click: 0.5, score: 0.5, settle: 0.62, pass: 0.7, fail: 0.7 };

  SG.sfx = function (scene, key) {
    const sm = scene.sound;
    if (!sm || sm.mute) return;
    try {
      sm.play(key, { volume: VOL[key] === undefined ? 0.5 : VOL[key] });
    } catch (e) {}
  };

  SG.startBgm = function (scene) {
    if (scene.__bgm) return;
    try {
      const bgm = scene.sound.add('bgm', { loop: true, volume: VOL.bgm });
      bgm.play();
      scene.__bgm = bgm;
    } catch (e) {}
  };

  SG.stopBgm = function (scene) {
    if (!scene.__bgm) return;
    try {
      scene.__bgm.stop();
      scene.__bgm.destroy();
    } catch (e) {}
    scene.__bgm = null;
  };

  /* ---------- mute button (persists across scenes via sound manager) ---------- */
  SG.MUTE = { x: 660, y: 62, size: 84 };

  SG.isMuteHit = function (pointer) {
    return Math.abs(pointer.x - SG.MUTE.x) <= SG.MUTE.size / 2 + 4 &&
      Math.abs(pointer.y - SG.MUTE.y) <= SG.MUTE.size / 2 + 4;
  };

  function drawSpeaker(g, muted) {
    g.clear();
    const ink = muted ? SG.C.dim : SG.C.amber;
    g.fillStyle(ink, 0.95);
    g.beginPath();
    g.moveTo(-15, -5);
    g.lineTo(-7, -5);
    g.lineTo(3, -14);
    g.lineTo(3, 14);
    g.lineTo(-7, 5);
    g.lineTo(-15, 5);
    g.closePath();
    g.fillPath();

    if (!muted) {
      g.lineStyle(2, ink, 0.9);
      g.beginPath();
      g.arc(5, 0, 8, -0.85, 0.85, false);
      g.strokePath();
      g.beginPath();
      g.arc(5, 0, 14, -0.85, 0.85, false);
      g.strokePath();
    } else {
      g.lineStyle(2.4, SG.C.red, 0.95);
      g.beginPath();
      g.moveTo(8, -8); g.lineTo(20, 8);
      g.moveTo(20, -8); g.lineTo(8, 8);
      g.strokePath();
    }
  }

  SG.addMute = function (scene) {
    const c = scene.add.container(SG.MUTE.x, SG.MUTE.y).setDepth(1200);
    const bg = scene.add.rectangle(0, 0, SG.MUTE.size, SG.MUTE.size, SG.C.paper, 0.88);
    bg.setStrokeStyle(1.5, SG.C.ink, 0.32);
    const icon = scene.add.graphics();
    const hit = scene.add.rectangle(0, 0, SG.MUTE.size, SG.MUTE.size, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });

    drawSpeaker(icon, scene.sound.mute);

    const refresh = function () {
      drawSpeaker(icon, scene.sound.mute);
      bg.setStrokeStyle(1.5, scene.sound.mute ? SG.C.red : SG.C.amber, scene.sound.mute ? 0.7 : 0.55);
      SG.storage.set(SG.MUTE_KEY, scene.sound.mute ? 1 : 0);
    };

    hit.on('pointerover', function () { bg.setFillStyle(SG.C.paper, 1); });
    hit.on('pointerout', function () { bg.setFillStyle(SG.C.paper, 0.88); });
    hit.on('pointerdown', function (pointer, localX, localY, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      scene.sound.mute = !scene.sound.mute;
      refresh();
      if (!scene.sound.mute) SG.sfx(scene, 'click');
    });

    c.add([bg, icon, hit]);
    refresh();
    return c;
  };

  /* ---------- button ---------- */
  SG.makeButton = function (scene, x, y, w, h, label, sub, opts) {
    const o = opts || {};
    const c = scene.add.container(x, y);
    const bg = scene.add.rectangle(0, 0, w, h, o.fill, o.fillAlpha === undefined ? 1 : o.fillAlpha);
    bg.setStrokeStyle(2, o.stroke, o.strokeAlpha === undefined ? 1 : o.strokeAlpha);
    bg.setInteractive({ useHandCursor: true });

    const ticks = scene.add.graphics();
    ticks.lineStyle(2, o.stroke, 0.9);
    const tw = w / 2 + 7;
    const th = h / 2 + 7;
    const t = 12;
    ticks.beginPath();
    ticks.moveTo(-tw, -th + t); ticks.lineTo(-tw, -th); ticks.lineTo(-tw + t, -th);
    ticks.moveTo(tw - t, -th); ticks.lineTo(tw, -th); ticks.lineTo(tw, -th + t);
    ticks.moveTo(-tw, th - t); ticks.lineTo(-tw, th); ticks.lineTo(-tw + t, th);
    ticks.moveTo(tw - t, th); ticks.lineTo(tw, th); ticks.lineTo(tw, th - t);
    ticks.strokePath();

    const main = SG.cn(scene, 0, sub ? -8 : 0, label, o.labelSize || 34, o.labelColor, [0.5, 0.5], { weight: 'bold' });
    c.add([bg, ticks, main]);

    let subText = null;
    if (sub) {
      subText = SG.mono(scene, 0, h / 2 - 22, sub, 14, o.subColor, [0.5, 0.5], 3);
      c.add(subText);
    }

    bg.on('pointerover', function () {
      bg.setFillStyle(o.hoverFill, 1);
      ticks.setAlpha(1);
    });
    bg.on('pointerout', function () {
      bg.setFillStyle(o.fill, o.fillAlpha === undefined ? 1 : o.fillAlpha);
      ticks.setAlpha(0.75);
      c.setScale(1);
    });
    bg.on('pointerdown', function () {
      c.setScale(0.975);
      if (o.onClick) o.onClick();
    });
    bg.on('pointerup', function () { c.setScale(1); });

    ticks.setAlpha(0.75);
    return c;
  };

  SG.fadeVeil = function () {
    const v = document.getElementById('veil');
    if (v && !v.classList.contains('gone')) v.classList.add('gone');
  };

  /* ---------- result page drawing helper ---------- */
  SG.drawTowerMini = function (scene, tower, baseX, baseY, scale) {
    const g = scene.add.graphics();
    const bh = 36 * scale;
    const baseW = 320 * scale;

    // base slab
    g.fillStyle(SG.C.ink, 0.10);
    g.fillRect(baseX - baseW / 2, baseY, baseW, 14);
    g.lineStyle(1.4, SG.C.ink, 0.55);
    g.strokeRect(baseX - baseW / 2, baseY, baseW, 14);

    // ground hatch
    g.lineStyle(1, SG.C.dim, 0.4);
    for (let i = -baseW / 2; i < baseW / 2; i += 12) {
      g.beginPath();
      g.moveTo(baseX + i, baseY + 14);
      g.lineTo(baseX + i - 9, baseY + 23);
      g.strokePath();
    }

    for (let i = 0; i < tower.length; i++) {
      const w = tower[i].w * scale;
      const cx = baseX + (tower[i].x - 360) * scale;
      const top = baseY - (i + 1) * bh;
      g.fillStyle(SG.C.ink, 0.09);
      g.fillRect(cx - w / 2, top, w, bh);
      g.lineStyle(1.2, SG.C.ink, 0.72);
      g.strokeRect(cx - w / 2, top, w, bh);
      g.lineStyle(1, SG.C.ink, 0.22);
      g.beginPath();
      g.moveTo(cx - w / 2, top + bh);
      g.lineTo(cx + w / 2, top + bh);
      g.strokePath();
    }

    return g;
  };
})();
