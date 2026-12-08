(function () {
  const SG = window.SG;

  const pad4 = function (n) {
    return String(n).padStart(4, '0');
  };

  const pad2 = function (n) {
    return String(n).padStart(2, '0');
  };

  function startGame(scene) {
    if (scene.__busy) return;
    scene.__busy = true;
    SG.sfx(scene, 'click');
    scene.scene.start('PlayScene');
  }

  function goHome(scene) {
    if (scene.__busy) return;
    scene.__busy = true;
    SG.sfx(scene, 'click');
    scene.scene.start('StartScene');
  }

  function buildStamp(scene, y, title, sub, colorNum, colorCss) {
    const c = scene.add.container(360, y).setAngle(-5).setAlpha(0).setScale(1.4);
    const w = 472;
    const h = 174;
    const outer = scene.add.rectangle(0, 0, w, h, SG.C.paper, 0.62).setStrokeStyle(3, colorNum, 0.95);
    const inner = scene.add.rectangle(0, 0, w - 20, h - 20, SG.C.paper, 0).setStrokeStyle(1.4, colorNum, 0.5);
    const t = SG.cn(scene, 0, -24, title, 70, colorCss, [0.5, 0.5], { spacing: 6 });
    const s = SG.mono(scene, 0, 48, sub, 19, colorCss, [0.5, 0.5], 2);
    c.add([outer, inner, t, s]);
    scene.tweens.add({
      targets: c,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 280,
      delay: 280,
      ease: 'Cubic.easeOut'
    });
    return c;
  }

  function statColumn(scene, x, label, value, colorCss) {
    SG.mono(scene, x, 796, label, 21, SG.CSS.dim, [0.5, 0.5], 2);
    SG.num(scene, x, 840, value, 50, colorCss || SG.CSS.ink, [0.5, 0.5]);
  }

  function buildResult(scene, data, pass) {
    const d = data || {};
    const layers = Math.max(0, d.layers || 0);
    const score = d.score || 0;
    const best = d.best || 0;
    const tower = d.tower || [];

    SG.mono(scene, 360, 44, '结构试验记录 / TEST RECORD', 21, SG.CSS.dim, [0.5, 0.5], 2);
    SG.mono(scene, 360, 76, 'NO.001 — ' + (pass ? 'ACCEPTED' : 'COLLAPSED'), 17, SG.CSS.dimSoft, [0.5, 0.5], 2);

    const baseY = 500;
    const scale = 0.44;
    SG.drawTowerMini(scene, tower, 360, baseY, scale);

    const h = Math.max(1, tower.length) * 36 * scale;
    const dx = 244;
    const dim = scene.add.graphics();
    dim.lineStyle(1, SG.C.ink, 0.36);
    dim.beginPath();
    dim.moveTo(dx, baseY);
    dim.lineTo(dx, baseY - h);
    dim.strokePath();
    for (let i = 0; i <= 4; i++) {
      const y = baseY - (h * i) / 4;
      dim.beginPath();
      dim.moveTo(dx - 6, y);
      dim.lineTo(dx + 6, y);
      dim.strokePath();
    }
    const hLabel = SG.mono(scene, dx - 15, baseY - h / 2, 'H ' + pad2(layers) + 'F', 17, SG.CSS.dim, [0.5, 0.5], 1);
    hLabel.setAngle(-90);

    if (pass) {
      buildStamp(scene, 650, '验收通过', 'PASSED — 20 / 20 层', SG.C.amber, SG.CSS.amber);
    } else {
      buildStamp(scene, 650, '结构失稳', 'COLLAPSED AT LAYER ' + pad2(layers), SG.C.red, SG.CSS.red);
    }

    const rule = scene.add.graphics();
    rule.lineStyle(1, SG.C.ink, 0.14);
    rule.beginPath();
    rule.moveTo(110, 772);
    rule.lineTo(610, 772);
    rule.strokePath();

    statColumn(scene, 172, '层数 LAYERS', pad2(layers) + '/20');
    statColumn(scene, 360, '本局得分 SCORE', String(score), SG.CSS.amber);
    statColumn(scene, 548, '最高分 BEST', pad4(best));

    if (d.record) {
      const tag = scene.add.container(360, 932);
      const r = scene.add.rectangle(0, 0, 268, 38, SG.C.amber, 0.14).setStrokeStyle(1.2, SG.C.amber, 0.8);
      const tt = SG.mono(scene, 0, 0, '新纪录 · NEW RECORD', 17, SG.CSS.amber, [0.5, 0.5], 2);
      tag.add([r, tt]);
    } else if (!pass) {
      SG.cn(scene, 360, 932, '方块需与塔顶重叠，否则结构失稳。', 23, SG.CSS.dimSoft, [0.5, 0.5], { weight: 'bold' });
    }

    SG.makeButton(scene, 360, 1020, 440, 94, '再来一局', null, {
      fill: SG.C.amber,
      fillAlpha: 1,
      stroke: SG.C.amber,
      strokeAlpha: 1,
      hoverFill: 0xffc451,
      labelColor: '#062033',
      labelSize: 38,
      onClick: function () { startGame(scene); }
    });

    SG.makeButton(scene, 360, 1122, 440, 70, '返回封面', null, {
      fill: SG.C.paper,
      fillAlpha: 0.3,
      stroke: SG.C.ink,
      strokeAlpha: 0.36,
      hoverFill: 0x0d3752,
      labelColor: SG.CSS.ink,
      labelSize: 24,
      onClick: function () { goHome(scene); }
    });

    SG.mono(scene, 360, 1216, pass ? '空格 ── 再来一局' : '点击 · 触摸 · 空格 ── 重试', 17, SG.CSS.dimSoft, [0.5, 0.5], 2);

    SG.addMute(scene);
    scene.input.keyboard.on('keydown-SPACE', function () { startGame(scene); });
    scene.input.keyboard.on('keydown-ENTER', function () { startGame(scene); });
  }

  class PassScene extends Phaser.Scene {
    constructor() {
      super('PassScene');
    }

    create(data) {
      this.__busy = false;
      buildResult(this, data, true);
    }
  }

  class FailScene extends Phaser.Scene {
    constructor() {
      super('FailScene');
    }

    create(data) {
      this.__busy = false;
      buildResult(this, data, false);
    }
  }

  SG.PassScene = PassScene;
  SG.FailScene = FailScene;
})();
