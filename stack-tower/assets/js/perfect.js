(function () {
  const SG = window.SG;

  /* Transient 结算弹层 — shown on every perfect alignment, drawn above PlayScene. */
  class PerfectScene extends Phaser.Scene {
    constructor() {
      super('PerfectScene');
    }

    create(data) {
      const bonus = data && data.bonus ? data.bonus : 40;
      const streak = data && data.streak ? data.streak : 1;
      const cx = 360;
      const cy = 262;
      const w = 508;
      const h = 142;

      const box = this.add.container(cx, cy - 18).setAngle(-1.6).setAlpha(0).setScale(0.94);

      const bg = this.add.rectangle(0, 0, w, h, SG.C.paper, 0.95).setStrokeStyle(2, SG.C.amber, 0.95);

      const ticks = this.add.graphics();
      ticks.lineStyle(2.5, SG.C.amber, 0.9);
      const tw = w / 2;
      const th = h / 2;
      const t = 15;
      ticks.beginPath();
      ticks.moveTo(-tw - 5, -th + t); ticks.lineTo(-tw - 5, -th - 5); ticks.lineTo(-tw - 5 + t, -th - 5);
      ticks.moveTo(tw + 5 - t, -th - 5); ticks.lineTo(tw + 5, -th - 5); ticks.lineTo(tw + 5, -th - 5 + t);
      ticks.moveTo(-tw - 5, th + 5 - t); ticks.lineTo(-tw - 5, th + 5); ticks.lineTo(-tw - 5 + t, th + 5);
      ticks.moveTo(tw + 5 - t, th + 5); ticks.lineTo(tw + 5, th + 5); ticks.lineTo(tw + 5, th + 5 - t);
      ticks.strokePath();

      const rule = this.add.graphics();
      rule.lineStyle(1.5, SG.C.amber, 0.4);
      rule.beginPath();
      rule.moveTo(66, -34);
      rule.lineTo(66, 34);
      rule.strokePath();

      const title = SG.cn(this, -w / 2 + 26, -10, '完美对齐', 50, SG.CSS.amber, [0, 0.5], { spacing: 2 });
      const sub = SG.mono(this, -w / 2 + 28, 32, 'PERFECT ALIGNMENT', 17, SG.CSS.dim, [0, 0.5], 2);
      const gain = SG.mono(this, w / 2 - 26, -12, '+' + bonus, 54, SG.CSS.ink, [1, 0.5]);
      const combo = SG.mono(this, w / 2 - 26, 32, '连击 ×' + streak, 17, SG.CSS.dim, [1, 0.5], 2);

      box.add([bg, ticks, rule, title, sub, gain, combo]);
      box.setDepth(50);

      this.tweens.add({
        targets: box,
        y: cy,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 240,
        ease: 'Back.easeOut'
      });

      this.time.delayedCall(780, () => {
        this.tweens.add({
          targets: box,
          y: cy - 22,
          alpha: 0,
          duration: 240,
          ease: 'Quad.easeIn',
          onComplete: () => this.scene.stop()
        });
      });
    }
  }

  SG.PerfectScene = PerfectScene;
})();
