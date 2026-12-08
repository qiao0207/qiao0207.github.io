(function () {
  const SG = window.SG;

  const pad = function (n) {
    return String(n).padStart(4, '0');
  };

  class StartScene extends Phaser.Scene {
    constructor() {
      super('StartScene');
    }

    create() {
      this.starting = false;
      const still = /[?&]thumbnail=1/.test(window.location.search);

      SG.mono(this, 48, 40, '结构设计部 / STRUCTURAL DIVISION', 21, SG.CSS.dim, [0, 0], 1);
      SG.mono(this, 48, 74, '图纸 NO.001 · 竖向堆叠试验', 19, SG.CSS.dimSoft, [0, 0], 1);
      SG.mono(this, 672, 138, 'SHEET 01', 17, SG.CSS.dimSoft, [1, 1], 3);

      /* --- hero title --- */
      const tagSquare = this.add.rectangle(48, 214, 14, 14, SG.C.amber, 1).setOrigin(0, 0);
      const tagText = SG.mono(this, 76, 202, 'TOWER STACK', 24, SG.CSS.amber, [0, 0], 7);
      const titleAmber = SG.cn(this, 51, 252, '叠塔大师', 100, SG.CSS.amber, [0, 0], { spacing: 4 });
      titleAmber.setAlpha(0.85);
      const titleInk = SG.cn(this, 44, 244, '叠塔大师', 100, SG.CSS.ink, [0, 0], { spacing: 4 });

      /* --- rule + note --- */
      const rule = this.add.graphics();
      rule.lineStyle(1, SG.C.ink, 0.28);
      rule.beginPath();
      rule.moveTo(44, 392);
      rule.lineTo(676, 392);
      rule.strokePath();
      rule.lineStyle(1, SG.C.ink, 0.45);
      rule.beginPath();
      rule.moveTo(44, 385); rule.lineTo(44, 399);
      rule.moveTo(676, 385); rule.lineTo(676, 399);
      rule.strokePath();
      SG.mono(this, 676, 402, 'MAX 20 LAYERS', 17, SG.CSS.dimSoft, [1, 0], 2);

      const intro = SG.cn(
        this, 44, 424,
        '点击或触摸，让左右摆动的方块落下。\n对准塔顶才不损失宽度，叠满 20 层即通过。',
        31, SG.CSS.dim, [0, 0], { weight: 'bold' }
      );
      intro.setLineSpacing(20);

      this.buildDemo(still);

      /* --- CTA --- */
      const btn = SG.makeButton(this, 360, 1088, 440, 96, '开始施工', null, {
        fill: SG.C.amber,
        fillAlpha: 1,
        stroke: SG.C.amber,
        strokeAlpha: 1,
        hoverFill: 0xffc451,
        labelColor: '#062033',
        labelSize: 40,
        onClick: () => this.begin()
      });

      const best = SG.getBest();
      SG.mono(this, 366, 1180, '最高分 BEST', 21, SG.CSS.dim, [1, 0.5], 2);
      SG.num(this, 382, 1180, best > 0 ? pad(best) : '----', 32, best > 0 ? SG.CSS.amber : SG.CSS.dimSoft, [0, 0.5], 2);
      SG.mono(this, 360, 1238, '点击 · 触摸 · 空格 ── 落块', 18, SG.CSS.dimSoft, [0.5, 0.5], 2);

      SG.addMute(this);

      this.input.keyboard.on('keydown-SPACE', this.begin, this);
      this.input.keyboard.on('keydown-ENTER', this.begin, this);

      if (!still) {
        const parts = [tagSquare, tagText, titleAmber, titleInk, rule, intro, btn];
        parts.forEach((obj, i) => {
          const target = obj === titleAmber ? 0.85 : 1;
          obj.setAlpha(0);
          this.tweens.add({
            targets: obj,
            alpha: target,
            duration: 420,
            delay: 60 + i * 70,
            ease: 'Quad.easeOut'
          });
        });
        if (this.demoGhost) {
          this.demoGhost.setAlpha(0);
          this.tweens.add({ targets: this.demoGhost, alpha: 1, duration: 500, delay: 420 });
        }
      }
    }

    buildDemo(still) {
      const baseY = 968;
      const bh = 28;
      const layers = [
        { x: 360, w: 252 },
        { x: 372, w: 238 },
        { x: 364, w: 224 },
        { x: 378, w: 212 },
        { x: 370, w: 200 },
        { x: 380, w: 188 }
      ];
      const ink = {
        fill: 0xdfeff8,
        alpha: 0.06,
        face: SG.C.ink,
        faceAlpha: 0.16,
        line: SG.C.ink,
        lineAlpha: 0.36,
        lineW: 1.4,
        depth: 7
      };

      SG.makeSlab(this, 360, baseY + 14, 300, 28, {
        fill: 0xdfeff8, alpha: 0.09, face: SG.C.ink, faceAlpha: 0.2,
        line: SG.C.ink, lineAlpha: 0.45, lineW: 1.6, depth: 7
      });

      for (let i = 0; i < layers.length; i++) {
        const y = baseY - i * bh - bh / 2;
        SG.makeSlab(this, layers[i].x, y, layers[i].w, bh, ink);
      }

      // the swinging block, with its plumb line
      const gy = baseY - layers.length * bh - 64;
      const ghost = this.add.container(300, gy);
      const g = SG.makeSlab(this, 0, 0, 188, bh, {
        fill: SG.C.amber, alpha: 0.9, face: SG.C.amber, faceAlpha: 0.65,
        line: 0xffe6b0, lineAlpha: 0.95, lineW: 2, depth: 7
      });
      const plumb = this.add.graphics();
      plumb.lineStyle(1.4, SG.C.amber, 0.4);
      for (let y = bh / 2 + 6; y < 58; y += 12) {
        plumb.beginPath();
        plumb.moveTo(0, y);
        plumb.lineTo(0, Math.min(y + 6, 58));
        plumb.strokePath();
      }
      ghost.add([plumb, g]);
      this.demoGhost = ghost;

      if (!still) {
        this.tweens.add({
          targets: ghost,
          x: 430,
          duration: 1750,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      } else {
        ghost.x = 372;
      }
    }

    begin() {
      if (this.starting) return;
      this.starting = true;
      SG.sfx(this, 'click');
      this.time.delayedCall(120, () => this.scene.start('PlayScene'));
    }
  }

  SG.StartScene = StartScene;
})();
