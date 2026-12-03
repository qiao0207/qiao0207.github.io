/* Small Web Audio sound kit for Gravity Run.
   All audio is synthesized at runtime — no asset downloads. */
(function () {
  "use strict";

  var STORE_KEY = "gr_muted_v1";

  function safeGetMuted() {
    try {
      return window.localStorage.getItem(STORE_KEY) === "1";
    } catch (err) {
      return false;
    }
  }

  function safeSetMuted(value) {
    try {
      window.localStorage.setItem(STORE_KEY, value ? "1" : "0");
    } catch (err) {
      /* private mode — sound preference simply won't persist */
    }
  }

  function SoundKit() {
    this.ctx = null;
    this.master = null;
    this.muted = safeGetMuted();
    this.applyMutedClass();
  }

  SoundKit.prototype.applyMutedClass = function () {
    try {
      document.body.classList.toggle("is-muted", this.muted);
    } catch (err) {
      /* no-op */
    }
  };

  SoundKit.prototype.unlock = function () { if (window.AGKit) { window.AGKit.unlock(); return; }
    try {
      if (!this.ctx) {
        var Ctx = (window.AGKit ? null : (window.AudioContext || window.webkitAudioContext));
        if (!Ctx) return;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
    } catch (err) {
      this.ctx = null;
    }
  };

  SoundKit.prototype.setMuted = function (muted) { if (window.AGKit) { window.AGKit.setMuted(muted); return; }
    this.muted = !!muted;
    safeSetMuted(this.muted);
    this.applyMutedClass();
  };

  SoundKit.prototype.toggle = function () { if (window.AGKit) { window.AGKit.toggle(); return this.muted; }
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.blip(660, 0.06, "triangle", 0.06);
    }
    return this.muted;
  };

  SoundKit.prototype.blip = function (freq, duration, type, volume, slideTo, delay) { if (window.AGKit) return;
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    try {
      var now = this.ctx.currentTime + (delay || 0);
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume || 0.08, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (err) {
      /* audio must never break the game */
    }
  };

  SoundKit.prototype.flip = function () {
    this.blip(300, 0.11, "triangle", 0.07, 640);
    this.blip(760, 0.07, "sine", 0.035, 520, 0.05);
  };

  SoundKit.prototype.coin = function (pitch) {
    var p = pitch || 880;
    this.blip(p, 0.08, "triangle", 0.045);
    this.blip(p * 1.5, 0.1, "sine", 0.04, p * 1.65, 0.055);
  };

  SoundKit.prototype.start = function () {
    this.blip(220, 0.16, "triangle", 0.07, 330);
    this.blip(440, 0.16, "triangle", 0.06, 660, 0.12);
    this.blip(660, 0.2, "sine", 0.05, 880, 0.24);
  };

  SoundKit.prototype.revive = function () {
    this.blip(330, 0.18, "sine", 0.06, 660);
    this.blip(660, 0.18, "triangle", 0.055, 990, 0.12);
    this.blip(990, 0.24, "sine", 0.045, 1320, 0.24);
  };

  SoundKit.prototype.crash = function () {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    try {
      var now = this.ctx.currentTime;
      var length = Math.floor(this.ctx.sampleRate * 0.3);
      var buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.2);
      }
      var src = this.ctx.createBufferSource();
      src.buffer = buffer;
      var filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.3);
      var gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(now);
      this.blip(120, 0.3, "sine", 0.12, 48, 0.02);
    } catch (err) {
      /* no-op */
    }
  };

  SoundKit.prototype.click = function () {
    this.blip(520, 0.045, "square", 0.035);
  };

  window.SoundKit = SoundKit;
})();
