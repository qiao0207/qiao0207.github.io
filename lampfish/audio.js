/* 小灯摸鱼生存战 · 音频引擎
 * 循环 BGM + 5 类音效（点击 / 得分 / 摸鱼 / 警告 / 失败结算）
 * 首次交互后解锁；右上角静音键往返生效；全部由 WebAudio 合成，无外部音频文件。
 */
(function () {
  'use strict';

  var STORE_KEY = 'lamp-moyu-muted-v1';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null;
  var master = null;
  var musicBus = null;
  var sfxBus = null;
  var comp = null;

  var muted = false;
  try { muted = localStorage.getItem(STORE_KEY) === '1'; } catch (e) {}

  var unlocked = false;
  var bgmRunning = false;
  var schedTimer = null;
  var stepIndex = 0;
  var nextStepTime = 0;
  var duck = 1;
  var lastAlertAt = 0;

  var BPM = 100;
  var STEP = 60 / BPM / 2; // 八分音符
  var STEPS = 32;          // 4 小节循环

  // ---- 音乐素材（C 大调五声，轻快摸鱼感）----
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  // 主旋律：每小节 8 个八分音符，0 表示休止
  var LEAD = [
    76, 79, 81, 79, 76, 74, 72, 0,
    69, 72, 76, 74, 72, 69, 67, 0,
    65, 69, 72, 69, 67, 69, 72, 74,
    76, 74, 71, 67, 72, 0, 0, 0
  ];
  // 和声根音（每小节一个和弦，八分音符分解）
  var CHORDS = [
    [48, 52, 55, 59], // Cmaj7
    [45, 48, 52, 55], // Am7
    [41, 45, 48, 52], // Fmaj7
    [43, 47, 50, 53]  // G7
  ];

  function ensureCtx() {
    if (!AC) return null;
    if (ctx) return ctx;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;

    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.5;
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.85;

    musicBus.connect(comp);
    sfxBus.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) { try { ctx.suspend(); } catch (e) {} }
      else if (unlocked) { try { ctx.resume(); } catch (e) {} }
    });
    return ctx;
  }

  function unlock() {
    var c = ensureCtx();
    if (!c) return;
    unlocked = true;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    if (!bgmRunning) startBgm();
  }

  // ---- 基础发声 ----
  function tone(opts) {
    var c = ctx, t = opts.at || c.currentTime;
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.f0, t);
    if (opts.f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f1), t + (opts.dur || 0.15));
    var peak = opts.gain == null ? 0.2 : opts.gain;
    var atk = opts.attack == null ? 0.008 : opts.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (opts.dur || 0.2));
    var dest = opts.bus || sfxBus;
    if (opts.filter) {
      var f = c.createBiquadFilter();
      f.type = opts.filter.type || 'lowpass';
      f.frequency.setValueAtTime(opts.filter.f0 || 1200, t);
      if (opts.filter.f1) f.frequency.exponentialRampToValueAtTime(opts.filter.f1, t + (opts.dur || 0.2));
      o.connect(f); f.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(dest);
    o.start(t);
    o.stop(t + (opts.dur || 0.2) + 0.05);
  }

  function noise(opts) {
    var c = ctx, t = opts.at || c.currentTime;
    var dur = opts.dur || 0.12;
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = opts.type || 'bandpass';
    f.frequency.setValueAtTime(opts.f0 || 1200, t);
    if (opts.f1) f.frequency.exponentialRampToValueAtTime(Math.max(60, opts.f1), t + dur);
    f.Q.value = opts.q || 1;
    var g = c.createGain();
    g.gain.setValueAtTime(opts.gain == null ? 0.18 : opts.gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(opts.bus || sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // ---- 5 类音效 ----
  var SFX = {
    // 1. 点击：短促木鱼感
    click: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ f0: 520, f1: 760, dur: 0.07, gain: 0.16, type: 'triangle' });
      noise({ at: t, f0: 2400, f1: 900, dur: 0.05, gain: 0.06, q: 2 });
    },
    // 2. 得分（金币）：亮晶晶上行两音
    coin: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ f0: 1046.5, dur: 0.1, gain: 0.2, type: 'triangle', at: t });
      tone({ f0: 1568, dur: 0.16, gain: 0.17, type: 'triangle', at: t + 0.075 });
      tone({ f0: 2093, dur: 0.1, gain: 0.07, type: 'sine', at: t + 0.075 });
      noise({ at: t, f0: 5200, f1: 3200, dur: 0.09, gain: 0.05, type: 'highpass' });
    },
    // 3. 摸鱼：水泡下潜 + 一拍
    fish: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ f0: 430, f1: 210, dur: 0.22, gain: 0.2, type: 'sine', at: t });
      tone({ f0: 620, f1: 320, dur: 0.14, gain: 0.1, type: 'triangle', at: t + 0.09 });
      noise({ at: t, f0: 900, f1: 260, dur: 0.2, gain: 0.1, q: 0.8 });
    },
    // 4. 警告：老板警觉升，两声上行警铃
    warning: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      for (var i = 0; i < 2; i++) {
        var at = t + i * 0.16;
        tone({ f0: 587, dur: 0.12, gain: 0.15, type: 'square', at: at, filter: { f0: 2200, type: 'lowpass' } });
        tone({ f0: 784, dur: 0.12, gain: 0.12, type: 'square', at: at + 0.07, filter: { f0: 2600, type: 'lowpass' } });
      }
      noise({ at: t, f0: 3200, f1: 1600, dur: 0.06, gain: 0.04, type: 'highpass' });
    },
    // 5. 失败结算：下行叹息 + 落地闷响
    fail: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ f0: 392, f1: 130, dur: 0.55, gain: 0.22, type: 'sawtooth', at: t, filter: { f0: 1600, f1: 300 } });
      tone({ f0: 196, f1: 98, dur: 0.6, gain: 0.14, type: 'triangle', at: t + 0.02 });
      noise({ at: t + 0.32, f0: 500, f1: 90, dur: 0.3, gain: 0.16, type: 'lowpass' });
    },
    // 附加：咖啡回血（暖心上行三音）
    coffee: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      [523, 659, 784].forEach(function (f, i) {
        tone({ f0: f, dur: 0.12, gain: 0.12, type: 'sine', at: t + i * 0.045 });
      });
    },
    // 附加：踩雷（低闷撞击）
    hit: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ f0: 160, f1: 60, dur: 0.16, gain: 0.24, type: 'sine', at: t });
      noise({ at: t, f0: 700, f1: 120, dur: 0.14, gain: 0.13, type: 'lowpass' });
    }
  };

  // ---- BGM 调度 ----
  function playStep(step, at) {
    var bar = Math.floor(step / 8) % 4;
    var beat = step % 8;
    var chord = CHORDS[bar];
    var lead = LEAD[step];

    // 旋律
    if (lead) {
      var dur = STEP * 0.85;
      tone({
        f0: midi(lead), dur: dur, gain: 0.09, type: 'triangle',
        at: at, bus: musicBus, attack: 0.012,
        filter: { f0: 2800, type: 'lowpass' }
      });
      tone({ f0: midi(lead - 12), dur: dur * 0.7, gain: 0.03, type: 'sine', at: at, bus: musicBus });
    }
    // 和弦音（每两拍一次，轻）
    if (beat === 0 || beat === 4) {
      chord.forEach(function (n, i) {
        tone({ f0: midi(n + 12), dur: STEP * 1.9, gain: 0.018, type: 'sine', at: at + i * 0.008, bus: musicBus, attack: 0.05 });
      });
    }
    // 贝斯：八分音符跳根音
    var bassNote = chord[0] - 12 + (beat % 2 === 1 ? 7 : 0);
    tone({
      f0: midi(bassNote), dur: STEP * 0.8, gain: 0.085, type: 'triangle',
      at: at, bus: musicBus, attack: 0.01,
      filter: { f0: 700, type: 'lowpass' }
    });
    // 打击：软底鼓 + 沙锤
    if (beat === 0 || beat === 4) {
      tone({ f0: 120, f1: 48, dur: 0.13, gain: 0.12, type: 'sine', at: at, bus: musicBus });
    }
    if (beat % 2 === 1) {
      noise({ at: at, f0: 6800, f1: 5200, dur: 0.035, gain: 0.022, type: 'highpass', bus: musicBus });
    }
  }

  function scheduler() {
    if (!ctx || !bgmRunning) return;
    var lookahead = 0.18;
    while (nextStepTime < ctx.currentTime + lookahead) {
      playStep(stepIndex, nextStepTime);
      stepIndex = (stepIndex + 1) % STEPS;
      nextStepTime += STEP;
    }
  }

  function startBgm() {
    var c = ensureCtx();
    if (!c) return;
    bgmRunning = true;
    stepIndex = 0;
    nextStepTime = c.currentTime + 0.12;
    if (schedTimer) clearInterval(schedTimer);
    schedTimer = setInterval(scheduler, 40);
    scheduler();
  }

  function stopBgm() {
    bgmRunning = false;
    if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
  }

  // ---- 静音 ----
  function applyMute(instant) {
    if (!ctx) return;
    var now = ctx.currentTime;
    var target = muted ? 0 : 0.9;
    master.gain.cancelScheduledValues(now);
    if (instant) master.gain.setValueAtTime(target, now);
    else {
      master.gain.setValueAtTime(master.gain.value || 0.0001, now);
      master.gain.linearRampToValueAtTime(target, now + 0.18);
    }
  }

  function syncButton() {
    var btn = document.getElementById('muteBtn');
    if (!btn) return;
    btn.classList.toggle('muted', muted);
    btn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    btn.setAttribute('aria-label', muted ? '开启声音' : '关闭声音');
    btn.title = muted ? '开启声音' : '关闭声音';
  }

  function setMuted(v) {
    muted = !!v;
    try { localStorage.setItem(STORE_KEY, muted ? '1' : '0'); } catch (e) {}
    ensureCtx();
    unlock();
    applyMute(false);
    syncButton();
  }

  function toggleMute() {
    setMuted(!muted);
    if (ctx && !muted) SFX.click();
  }

  // 首次任意交互解锁（满足「首点页面才出声」）
  function bindFirstGesture() {
    var opts = { passive: true };
    var handler = function () {
      unlock();
      document.removeEventListener('pointerdown', handler, true);
      document.removeEventListener('keydown', handler, true);
      document.removeEventListener('touchstart', handler, true);
    };
    document.addEventListener('pointerdown', handler, true, opts);
    document.addEventListener('keydown', handler, true);
    document.addEventListener('touchstart', handler, true, opts);
  }

  function duckMusic(level) {
    duck = level;
    if (!ctx || !musicBus) return;
    var now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setValueAtTime(musicBus.gain.value || 0.0001, now);
    musicBus.gain.linearRampToValueAtTime(0.5 * level, now + 0.25);
  }

  // ---- 对外接口 ----
  var API = {
    unlock: unlock,
    startBgm: function () { unlock(); startBgm(); duckMusic(1); },
    stopBgm: stopBgm,
    duck: duckMusic,
    sfx: function (name) {
      if (!ctx) { ensureCtx(); }
      if (!ctx) return;
      if (muted) return;
      var fn = SFX[name];
      if (fn) fn();
    },
    alertUp: function () {
      if (!ctx || muted) return;
      var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (now - lastAlertAt < 1200) return;
      lastAlertAt = now;
      SFX.warning();
    },
    toggleMute: toggleMute,
    setMuted: setMuted,
    isMuted: function () { return muted; },
    isReady: function () { return !!ctx; }
  };

  window.LampAudio = API;

  function init() {
    var btn = document.getElementById('muteBtn');
    syncButton();
    if (btn) {
      btn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        toggleMute();
      });
    }
    bindFirstGesture();

    // 通用点击音（只作用于按钮，避免拖动时误响）
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('button')) API.sfx('click');
    }, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
