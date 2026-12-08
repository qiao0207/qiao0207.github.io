(function () {
  const SG = window.SG;

  class PlayScene extends Phaser.Scene {
    constructor() {
      super('PlayScene');
    }

    create() {
      this.cfg = {
        baseY: 1122,
        baseW: 320,
        blockH: 36,
        target: 20,
        tol: 9,
        pad: 92
      };

      this.slabs = [];
      this.layerCount = 0;
      this.score = 0;
      this.streak = 0;
      this.state = 'moving';
      this.dir = 1;
      this.speed = 190;
      this.topX = 360;
      this.topW = this.cfg.baseW;
      this.block = null;
      this.transitioning = false;

      this.buildFoundation();
      this.buildHud();
      this.buildRuler();
      this.guide = this.add.graphics().setDepth(460);

      this.spawnBlock(1);
      SG.startBgm(this);

      this.input.on('pointerdown', this.onTap, this);
      this.input.keyboard.on('keydown-SPACE', this.onKey, this);
      this.input.keyboard.on('keydown-ENTER', this.onKey, this);

      this.events.once('shutdown', () => {
        SG.stopBgm(this);
        if (this.scene.isActive('PerfectScene')) this.scene.stop('PerfectScene');
      });
    }

    /* ---------- scenery ---------- */
    buildFoundation() {
      const base = SG.makeSlab(this, 360, this.cfg.baseY + 22, this.cfg.baseW, 44, {
        fill: 0xdfeff8, alpha: 0.14, face: SG.C.ink, faceAlpha: 0.26,
        line: SG.C.ink, lineAlpha: 0.55, lineW: 2, depth: 10
      });
      base.setDepth(10);

      const g = this.add.graphics().setDepth(9);
      g.lineStyle(1, SG.C.ink, 0.16);
      g.beginPath();
      g.moveTo(24, this.cfg.baseY + 66);
      g.lineTo(696, this.cfg.baseY + 66);
      g.strokePath();
      for (let x = 30; x < 690; x += 18) {
        g.beginPath();
        g.moveTo(x, this.cfg.baseY + 66);
        g.lineTo(x - 10, this.cfg.baseY + 76);
        g.strokePath();
      }
      SG.mono(this, 672, this.cfg.baseY + 70, 'DATUM ±0.000', 10, SG.CSS.dimSoft, [1, 0], 2);
    }

    buildHud() {
      SG.mono(this, 48, 32, 'LAYER 层数', 21, SG.CSS.dim, [0, 0], 2);
      this.hudLayer = SG.num(this, 46, 58, '00', 68, SG.CSS.ink, [0, 0]);
      SG.mono(this, 154, 96, '/ 20', 25, SG.CSS.dimSoft, [0, 0], 1);

      SG.mono(this, 566, 32, 'SCORE 得分', 21, SG.CSS.dim, [1, 0], 2);
      this.hudScore = SG.num(this, 566, 58, '0', 68, SG.CSS.ink, [1, 0]);

      const line = this.add.graphics();
      line.lineStyle(1, SG.C.ink, 0.14);
      line.beginPath();
      line.moveTo(48, 166);
      line.lineTo(672, 166);
      line.strokePath();
    }

    buildRuler() {
      this.ruler = this.add.graphics().setDepth(20);
      for (let i = 0; i <= this.cfg.target; i += 5) {
        const y = this.cfg.baseY - i * this.cfg.blockH;
        SG.mono(this, 50, y, String(i), 19, SG.CSS.dimSoft, [1, 0.5], 1).setDepth(21);
      }
      this.drawRuler();
    }

    drawRuler() {
      const g = this.ruler;
      if (!g) return;
      const x = 64;
      const y0 = this.cfg.baseY;
      const step = this.cfg.blockH;
      g.clear();

      g.lineStyle(1.4, SG.C.ink, 0.24);
      g.beginPath();
      g.moveTo(x, y0);
      g.lineTo(x, y0 - this.cfg.target * step);
      g.strokePath();

      for (let i = 0; i <= this.cfg.target; i++) {
        const y = y0 - i * step;
        const done = i > 0 && i <= this.layerCount;
        const long = i % 5 === 0;
        g.lineStyle(long ? 2 : 1.2, done ? SG.C.amber : SG.C.ink, done ? 0.9 : (long ? 0.42 : 0.2));
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (long ? 13 : 8), y);
        g.strokePath();
      }

      const cy = y0 - this.layerCount * step;
      g.fillStyle(SG.C.amber, 0.95);
      g.beginPath();
      g.moveTo(x + 18, cy);
      g.lineTo(x + 30, cy - 5);
      g.lineTo(x + 30, cy + 5);
      g.closePath();
      g.fillPath();
    }

    /* ---------- blocks ---------- */
    spawnBlock(n) {
      const w = this.topW;
      const destY = this.cfg.baseY - n * this.cfg.blockH + this.cfg.blockH / 2;
      const y = destY - 88;
      this.dir = n % 2 === 1 ? 1 : -1;

      const min = this.cfg.pad + w / 2;
      const max = SG.W - this.cfg.pad - w / 2;
      const x = this.dir > 0 ? min : max;

      const c = this.add.container(x, y).setDepth(500);
      const g = this.add.graphics();
      SG.drawSlab(g, w, this.cfg.blockH, {
        fill: SG.C.amber, alpha: 0.92, face: SG.C.amber, faceAlpha: 0.7,
        line: 0xffe6b0, lineAlpha: 1, lineW: 2.5, depth: 10
      });
      c.add(g);

      this.block = { n: n, x: x, w: w, container: c, destY: destY };
      this.speed = Math.min(430, 186 + n * 12);
      this.state = 'moving';

      c.setScale(0.92, 0.92);
      this.tweens.add({ targets: c, scaleX: 1, scaleY: 1, duration: 170, ease: 'Cubic.easeOut' });
    }

    update(time, delta) {
      if (this.state !== 'moving' || !this.block) {
        if (this.guide) this.guide.clear();
        return;
      }
      const dt = Math.min(delta, 48) / 1000;
      const b = this.block;
      b.x += this.dir * this.speed * dt;

      const min = this.cfg.pad + b.w / 2;
      const max = SG.W - this.cfg.pad - b.w / 2;
      if (b.x >= max) { b.x = max; this.dir = -1; }
      if (b.x <= min) { b.x = min; this.dir = 1; }
      b.container.x = b.x;

      this.drawGuide();
    }

    drawGuide() {
      const g = this.guide;
      g.clear();
      if (!this.block) return;
      const topY = this.cfg.baseY - this.layerCount * this.cfg.blockH;
      const from = this.block.container.y + this.cfg.blockH / 2 + 6;
      const to = topY - 3;
      if (to - from < 10) return;
      g.lineStyle(1.4, SG.C.amber, 0.34);
      for (let y = from; y < to; y += 15) {
        g.beginPath();
        g.moveTo(this.block.x, y);
        g.lineTo(this.block.x, Math.min(y + 7, to));
        g.strokePath();
      }
    }

    /* ---------- input ---------- */
    onTap(pointer) {
      if (SG.isMuteHit(pointer)) return;
      this.drop();
    }

    onKey() {
      this.drop();
    }

    drop() {
      if (this.state !== 'moving' || !this.block || this.transitioning) return;
      this.state = 'dropping';
      SG.sfx(this, 'click');
      this.guide.clear();
      const b = this.block;
      this.tweens.add({
        targets: b.container,
        y: b.destY,
        duration: 95,
        ease: 'Quad.easeIn',
        onComplete: () => this.resolve(b)
      });
    }

    /* ---------- resolution ---------- */
    resolve(b) {
      const prev = this.slabs.length
        ? this.slabs[this.slabs.length - 1]
        : { x: 360, w: this.cfg.baseW };

      const w = b.w;
      const left = Math.max(b.x - w / 2, prev.x - prev.w / 2);
      const right = Math.min(b.x + w / 2, prev.x + prev.w / 2);
      const overlap = right - left;

      if (overlap <= 2) {
        this.failDrop(b);
        return;
      }

      const off = b.x - prev.x;
      let newW;
      let newX;
      let perfect = false;

      if (Math.abs(off) <= this.cfg.tol) {
        perfect = true;
        newW = Math.min(prev.w + 8, this.cfg.baseW);
        newX = prev.x;
      } else {
        newW = overlap;
        newX = (left + right) / 2;
      }

      if (!perfect) {
        let cutW;
        let cutX;
        if (b.x > prev.x) {
          cutW = (b.x + w / 2) - right;
          cutX = (right + b.x + w / 2) / 2;
        } else {
          cutW = left - (b.x - w / 2);
          cutX = ((b.x - w / 2) + left) / 2;
        }
        if (cutW > 1.5) this.spawnCut(cutX, cutW, b.container.y);
      }

      const destY = b.destY;
      b.container.destroy();
      this.block = null;

      this.placeSlab(newX, newW, destY, b.n, perfect);
    }

    placeSlab(x, w, y, n, perfect) {
      const c = SG.makeSlab(this, x, y, w, this.cfg.blockH, perfect ? {
        fill: SG.C.amber, alpha: 0.14, face: SG.C.amber, faceAlpha: 0.45,
        line: SG.C.amber, lineAlpha: 0.95, lineW: 2.2, depth: 10
      } : {
        fill: 0xdfeff8, alpha: 0.1, face: SG.C.ink, faceAlpha: 0.34,
        line: SG.C.ink, lineAlpha: 0.8, lineW: 2, depth: 10
      });
      c.setDepth(100 + n);
      c.setScale(1.03, 0.94);
      this.tweens.add({ targets: c, scaleX: 1, scaleY: 1, duration: 130, ease: 'Quad.easeOut' });

      const seam = this.add.rectangle(x, y - this.cfg.blockH / 2, w, 2, SG.C.amber, perfect ? 1 : 0.55);
      seam.setDepth(400);
      this.tweens.add({
        targets: seam,
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => seam.destroy()
      });

      this.slabs.push({ x: x, w: w });
      this.topX = x;
      this.topW = w;
      this.layerCount = n;
      this.drawRuler();

      let bonus = 0;
      let gained = 10;
      if (perfect) {
        this.streak += 1;
        bonus = 40 + 10 * Math.min(this.streak - 1, 5);
        gained += bonus;
        SG.sfx(this, 'settle');
      } else {
        this.streak = 0;
        SG.sfx(this, 'score');
        this.floatText(x, y - 18, '+10');
      }
      this.score += gained;
      this.updateHud();

      if (perfect) this.openPerfect(bonus, this.streak);

      if (n >= this.cfg.target) {
        this.win();
        return;
      }

      this.time.delayedCall(110, () => {
        if (this.scene.isActive()) this.spawnBlock(n + 1);
      });
    }

    spawnCut(x, w, y) {
      const c = SG.makeSlab(this, x, y, w, this.cfg.blockH, {
        fill: SG.C.ink, alpha: 0.05, face: SG.C.ink, faceAlpha: 0.2,
        line: SG.C.ink, lineAlpha: 0.6, lineW: 1.5, depth: 8, hatch: true
      });
      c.setDepth(700);
      this.tweens.add({
        targets: c,
        y: y + 540,
        angle: x > 360 ? 34 : -34,
        alpha: 0,
        duration: 780,
        ease: 'Quad.easeIn',
        onComplete: () => c.destroy()
      });
    }

    floatText(x, y, str) {
      const t = SG.mono(this, x, y, str, 26, SG.CSS.ink, [0.5, 0.5]);
      t.setDepth(860);
      this.tweens.add({
        targets: t,
        y: y - 48,
        alpha: 0,
        duration: 720,
        ease: 'Quad.easeOut',
        onComplete: () => t.destroy()
      });
    }

    updateHud() {
      this.hudLayer.setText(String(this.layerCount).padStart(2, '0'));
      this.hudScore.setText(String(this.score));
      this.tweens.killTweensOf(this.hudScore);
      this.hudScore.setScale(1);
      this.tweens.add({
        targets: this.hudScore,
        scaleX: 1.14,
        scaleY: 1.14,
        duration: 90,
        yoyo: true,
        ease: 'Quad.easeOut'
      });
    }

    openPerfect(bonus, streak) {
      if (this.scene.isActive('PerfectScene')) return;
      this.scene.launch('PerfectScene', { bonus: bonus, streak: streak, layer: this.layerCount });
    }

    /* ---------- end states ---------- */
    finalizeBest() {
      const prev = SG.getBest();
      const record = this.score > prev;
      if (record) SG.setBest(this.score);
      return { value: Math.max(prev, this.score), record: record };
    }

    towerData() {
      return this.slabs.map((s) => ({ x: Math.round(s.x), w: Math.round(s.w) }));
    }

    win() {
      this.transitioning = true;
      this.state = 'over';
      this.time.delayedCall(260, () => {
        SG.stopBgm(this);
        SG.sfx(this, 'pass');
        const best = this.finalizeBest();
        this.time.delayedCall(620, () => {
          this.scene.start('PassScene', {
            score: this.score,
            best: best.value,
            record: best.record,
            layers: this.layerCount,
            tower: this.towerData()
          });
        });
      });
    }

    failDrop(b) {
      this.transitioning = true;
      this.state = 'over';
      SG.stopBgm(this);
      SG.sfx(this, 'fail');
      this.guide.clear();

      this.tweens.add({
        targets: b.container,
        y: b.container.y + 460,
        angle: b.x > 360 ? 26 : -26,
        alpha: 0.15,
        duration: 700,
        ease: 'Quad.easeIn'
      });

      const flash = this.add.rectangle(360, 640, SG.W, SG.H, SG.C.red, 0.14).setDepth(900);
      this.tweens.add({ targets: flash, alpha: 0, duration: 460, onComplete: () => flash.destroy() });

      this.time.delayedCall(180, () => this.cameras.main.shake(200, 0.005));

      const best = this.finalizeBest();
      this.time.delayedCall(1000, () => {
        this.scene.start('FailScene', {
          score: this.score,
          best: best.value,
          record: best.record,
          layers: this.layerCount,
          tower: this.towerData()
        });
      });
    }
  }

  SG.PlayScene = PlayScene;
})();
