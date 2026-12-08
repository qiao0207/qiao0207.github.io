(function () {
  const SG = window.SG;

  function start() {
    if (SG.game) return;

    SG.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      transparent: true,
      width: SG.W,
      height: SG.H,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: SG.W,
        height: SG.H
      },
      render: {
        antialias: true,
        roundPixels: false,
        powerPreference: 'high-performance'
      },
      audio: {
        disableWebAudio: false,
        noAudio: false
      },
      scene: [
        SG.BootScene,
        SG.StartScene,
        SG.PlayScene,
        SG.PerfectScene,
        SG.PassScene,
        SG.FailScene
      ]
    });

    /* Browsers only allow audio after a gesture: resume on the very first one. */
    const unlock = function () {
      try {
        const sm = SG.game.sound;
        if (sm.context && sm.context.state === 'suspended') sm.context.resume();
      } catch (e) {}
    };
    ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, unlock, { passive: true });
    });
  }

  const boot = function () {
    window.setTimeout(start, 0);
  };

  /* Measure text with the real faces, then boot. */
  if (document.fonts && document.fonts.load) {
    Promise.race([
      Promise.all([
        document.fonts.load('400 100px "Archivo Black"', 'TOWER STACK 0123456789'),
        document.fonts.load('400 20px "IBM Plex Mono"', '0123456789'),
        document.fonts.load('600 20px "IBM Plex Mono"', '0123456789')
      ]).then(function () { return document.fonts.ready; }),
      new Promise(function (resolve) { window.setTimeout(resolve, 2200); })
    ]).then(boot, boot);
  } else {
    boot();
  }
})();
