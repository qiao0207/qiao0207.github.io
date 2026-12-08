(function () {
  const SG = window.SG;

  class BootScene extends Phaser.Scene {
    constructor() {
      super('BootScene');
    }

    preload() {
      const cx = 360;
      const cy = 640;
      const barW = 300;

      SG.mono(this, cx, cy - 40, '图纸打印中', 16, SG.CSS.dim, [0.5, 0.5], 6);
      this.add.rectangle(cx, cy + 16, barW, 1, SG.C.ink, 0.2);
      this.bar = this.add.rectangle(cx - barW / 2, cy + 16, barW, 3, SG.C.amber, 0.95)
        .setOrigin(0, 0.5);
      this.bar.scaleX = 0.001;
      this.percent = SG.mono(this, cx, cy + 44, '0%', 12, SG.CSS.dim, [0.5, 0.5], 2);

      /* 手工装载音频：data URI / 文件统一走 fetch -> decodeAudioData -> 音频缓存，
         避开 Phaser loader 对 data URI 的解码不兼容问题。 */
      const NAMES = ['bgm', 'click', 'score', 'settle', 'pass', 'fail'];
      const AD = window.AUDIO_DATA;
      let done = 0;
      const tick = () => {
        done++;
        const v = Math.max(0.001, done / NAMES.length);
        this.bar.scaleX = v;
        this.percent.setText(Math.round(v * 100) + '%');
      };
      const ctx = this.sound.context || null;
      if (!ctx) { this.ready = true; return; }

      const decode = (buf) => new Promise((res, rej) => {
        let p;
        try { p = ctx.decodeAudioData(buf, res, rej); } catch (e) { rej(e); return; }
        if (p && p.then) p.then(res, rej);
      });

      const jobs = NAMES.map((n) => {
        const url = AD ? AD[n] : 'assets/audio/' + n + '.wav';
        return fetch(url)
          .then((r) => { if (!r.ok) throw new Error('audio http ' + r.status); return r.arrayBuffer(); })
          .then((buf) => decode(buf))
          .then((audioBuf) => { this.cache.audio.add(n, audioBuf); tick(); });
      });

      Promise.all(jobs)
        .then(() => { this.ready = true; })
        .catch((err) => { console.warn('audio load fallback:', err && err.message); this.ready = true; });
    }

    create() {
      const muted = SG.storage.get(SG.MUTE_KEY, '0') === '1';
      this.sound.mute = muted;

      const go = () => { SG.fadeVeil(); this.scene.start('StartScene'); };
      const t0 = this.time.now;
      const wait = () => {
        if (this.ready || this.time.now - t0 > 8000) go();
        else this.time.delayedCall(100, wait);
      };
      wait();
    }
  }

  SG.BootScene = BootScene;
})();
