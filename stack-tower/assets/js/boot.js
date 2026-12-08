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

      this.load.on('progress', (v) => {
        this.bar.scaleX = Math.max(0.001, v);
        this.percent.setText(Math.round(v * 100) + '%');
      });

      const A = 'assets/audio/';
      const AD = window.AUDIO_DATA;
      this.load.audio('bgm', AD ? AD.bgm : A + 'bgm.wav');
      this.load.audio('click', AD ? AD.click : A + 'click.wav');
      this.load.audio('score', AD ? AD.score : A + 'score.wav');
      this.load.audio('settle', AD ? AD.settle : A + 'settle.wav');
      this.load.audio('pass', AD ? AD.pass : A + 'pass.wav');
      this.load.audio('fail', AD ? AD.fail : A + 'fail.wav');
    }

    create() {
      const muted = SG.storage.get(SG.MUTE_KEY, '0') === '1';
      this.sound.mute = muted;
      SG.fadeVeil();
      this.scene.start('StartScene');
    }
  }

  SG.BootScene = BootScene;
})();
