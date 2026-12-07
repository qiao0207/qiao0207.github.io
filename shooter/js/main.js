/* ============================================================
   Orbital Survey — UI shell, storage, share, rewarded ad flow.
   Every entry point is guarded so a failure never leaves a blank
   screen: the menu stays interactive and problems surface as a
   small in-game notice.
   ============================================================ */

(function () {
  "use strict";

  var STORE_KEY = "orbital-survey/v1";
  var record = { best: 0, bestWave: 0, runs: 0 };
  var lastStats = { score: 0, sector: "01 · 碎石带", kills: 0, wave: 1 };
  var revivesUsed = 0;
  var bannerTimer = 0;
  var toastTimer = 0;
  var lastHull = -1;
  var lastShield = null;

  var el = {};

  function $(id) { return document.getElementById(id); }

  function cacheEls() {
    el.canvas = $("game");
    el.menu = $("menu");
    el.hud = $("hud");
    el.hullPips = $("hullPips");
    el.scoreValue = $("scoreValue");
    el.sectorValue = $("sectorValue");
    el.bestValue = $("bestValue");
    el.btnPause = $("btnPause");
    el.btnStart = $("btnStart");
    el.btnResume = $("btnResume");
    el.btnQuit = $("btnQuit");
    el.btnRestart = $("btnRestart");
    el.btnShare = $("btnShare");
    el.btnAdRevive = $("btnAdRevive");
    el.adReviveNote = $("adReviveNote");
    el.pausePanel = $("pausePanel");
    el.resultPanel = $("resultPanel");
    el.resultScore = $("resultScore");
    el.resultNote = $("resultNote");
    el.statSector = $("statSector");
    el.statKills = $("statKills");
    el.statBest = $("statBest");
    el.menuBest = $("menuBest");
    el.menuWave = $("menuWave");
    el.menuRuns = $("menuRuns");
    el.banner = $("banner");
    el.bannerText = $("bannerText");
    el.toast = $("toast");
  }

  /* ---------------- storage ---------------- */

  function loadRecord() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        record.best = Number(parsed.best) || 0;
        record.bestWave = Number(parsed.bestWave) || 0;
        record.runs = Number(parsed.runs) || 0;
      }
    } catch (err) {
      /* private mode or blocked storage — keep in-memory defaults */
    }
  }

  function saveRecord() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(record));
    } catch (err) {
      /* non-fatal */
    }
  }

  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  function updateMenuStats() {
    if (el.menuBest) el.menuBest.textContent = String(record.best);
    if (el.menuWave) el.menuWave.textContent = record.bestWave ? pad2(record.bestWave) : "—";
    if (el.menuRuns) el.menuRuns.textContent = String(record.runs);
    if (el.bestValue) el.bestValue.textContent = String(record.best);
  }

  /* ---------------- notices ---------------- */

  function toast(message) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.remove("show");
    }, 2400);
  }

  function showBanner(text) {
    if (!el.banner || !el.bannerText) return;
    el.bannerText.textContent = text;
    el.banner.classList.add("show");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      el.banner.classList.remove("show");
    }, 1900);
  }

  /* ---------------- hud ---------------- */

  function renderHud(s) {
    if (el.scoreValue) el.scoreValue.textContent = String(s.score);
    if (el.sectorValue) el.sectorValue.textContent = s.sector;
    if (s.hull !== lastHull || s.shield !== lastShield) {
      lastHull = s.hull;
      lastShield = s.shield;
      if (el.hullPips) {
        el.hullPips.textContent = "";
        for (var i = 0; i < s.maxHull; i++) {
          var pip = document.createElement("span");
          pip.className = "pip" + (i < s.hull ? " on" : "") + (i < s.hull && s.shield ? " shielded" : "");
          el.hullPips.appendChild(pip);
        }
      }
    }
  }

  /* ---------------- flows ---------------- */

  function startRun() {
    try {
      if (el.menu) el.menu.hidden = true;
      if (el.resultPanel) el.resultPanel.hidden = true;
      if (el.pausePanel) el.pausePanel.hidden = true;
      document.body.classList.add("playing");
      revivesUsed = 0;
      lastHull = -1;
      lastShield = null;
      record.runs += 1;
      saveRecord();
      updateMenuStats();
      if (window.OrbitalGame) window.OrbitalGame.start();
      if (el.btnAdRevive) {
        el.btnAdRevive.disabled = false;
        if (el.adReviveNote) el.adReviveNote.textContent = "剩余 1 次 · 以 2 格船体继续本局";
      }
    } catch (err) {
      console.error("[ui] start failed", err);
      toast("启动失败，请刷新页面重试");
    }
  }

  function togglePause() {
    if (!window.OrbitalGame) return;
    var state = window.OrbitalGame.getState();
    if (state === "playing") {
      window.OrbitalGame.pause();
      if (el.pausePanel) el.pausePanel.hidden = false;
    } else if (state === "paused") {
      if (el.pausePanel) el.pausePanel.hidden = true;
      window.OrbitalGame.resume();
    }
  }

  function quitRun() {
    if (el.pausePanel) el.pausePanel.hidden = true;
    if (window.OrbitalGame) window.OrbitalGame.quitToMenu();
    document.body.classList.remove("playing");
    if (el.menu) el.menu.hidden = false;
    updateMenuStats();
  }

  function countUp(node, target) {
    if (!node) return;
    var reduce = false;
    try {
      reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (err) { /* noop */ }
    if (reduce) {
      node.textContent = String(target);
      return;
    }
    var started = performance.now();
    var duration = 700;
    function step(now) {
      var k = Math.min(1, (now - started) / duration);
      var eased = 1 - Math.pow(1 - k, 3);
      node.textContent = String(Math.round(target * eased));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function showResult(stats) {
    lastStats = stats;
    var isRecord = stats.score > record.best;
    if (isRecord) record.best = stats.score;
    if (stats.wave > record.bestWave) record.bestWave = stats.wave;
    saveRecord();
    updateMenuStats();

    if (el.statSector) el.statSector.textContent = pad2(stats.wave);
    if (el.statKills) el.statKills.textContent = String(stats.kills);
    if (el.statBest) el.statBest.textContent = String(record.best);
    if (el.resultNote) {
      el.resultNote.textContent = isRecord
        ? "新纪录 · 星表已更新"
        : "信号中断 · 探针未能返航";
    }
    if (el.resultScore) el.resultScore.textContent = "0";
    if (el.resultPanel) el.resultPanel.hidden = false;
    if (window.AK) AK.sfx("settle");
    countUp(el.resultScore, stats.score);

    if (el.btnAdRevive) {
      var available = !!(window.SurveyAd && window.SurveyAd.isReady("revive"));
      el.btnAdRevive.disabled = revivesUsed >= 1 || !available;
      if (el.adReviveNote) {
        el.adReviveNote.textContent = revivesUsed >= 1
          ? "本局已使用过 · 下局可再用一次"
          : available
            ? "剩余 1 次 · 以 2 格船体继续本局"
            : "广告位暂不可用";
      }
    }
  }

  function shareScore() {
    var text =
      "我在《ORBITAL SURVEY 轨道巡测》录得 " +
      lastStats.score +
      " 勘测值，抵达扇区 " +
      lastStats.sector +
      "。";
    var url = location.href.split("?")[0];
    var coarse = false;
    try {
      coarse = window.matchMedia("(pointer: coarse)").matches;
    } catch (err) { /* noop */ }

    if (coarse && navigator.share) {
      navigator
        .share({ title: "ORBITAL SURVEY · 轨道巡测", text: text, url: url })
        .then(function () {
          toast("已分享");
        })
        .catch(function (err) {
          if (err && err.name === "AbortError") return;
          copyText(text + " " + url);
        });
      return;
    }
    copyText(text + " " + url);
  }

  function copyText(payload) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(payload)
        .then(function () {
          toast("战绩已复制，去分享吧");
        })
        .catch(function () {
          legacyCopy(payload);
        });
      return;
    }
    legacyCopy(payload);
  }

  function legacyCopy(payload) {
    try {
      var ta = document.createElement("textarea");
      ta.value = payload;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      toast(ok ? "战绩已复制，去分享吧" : "复制失败，请手动截图分享");
    } catch (err) {
      toast("复制失败，请手动截图分享");
    }
  }

  function adRevive() {
    if (revivesUsed >= 1) {
      toast("本局已使用过机体再生");
      return;
    }
    if (!window.SurveyAd || !window.SurveyAd.isReady("revive")) {
      toast("广告位暂不可用");
      return;
    }
    if (el.btnAdRevive) el.btnAdRevive.disabled = true;

    var pending;
    try {
      pending = window.SurveyAd.showRewarded({ placement: "revive" });
    } catch (err) {
      console.error("[ui] ad threw", err);
      toast("广告加载失败");
      if (el.btnAdRevive) el.btnAdRevive.disabled = false;
      return;
    }

    Promise.resolve(pending)
      .then(function (res) {
        if (res && res.rewarded) {
          revivesUsed += 1;
          if (el.resultPanel) el.resultPanel.hidden = true;
          if (window.OrbitalGame) window.OrbitalGame.revive();
          toast("机体已再生 · 护盾已展开");
        } else {
          toast("未完成观看，奖励未发放");
          if (el.btnAdRevive) el.btnAdRevive.disabled = false;
        }
      })
      .catch(function (err) {
        console.error("[ui] ad failed", err);
        toast("广告加载失败");
        if (el.btnAdRevive) el.btnAdRevive.disabled = false;
      });
  }

  /* ---------------- boot ---------------- */

  function bindUi() {
    if (el.btnStart) el.btnStart.addEventListener("click", startRun);
    if (el.btnRestart) el.btnRestart.addEventListener("click", startRun);
    if (el.btnShare) el.btnShare.addEventListener("click", shareScore);
    if (el.btnAdRevive) el.btnAdRevive.addEventListener("click", adRevive);
    if (el.btnPause) el.btnPause.addEventListener("click", togglePause);
    if (el.btnResume) el.btnResume.addEventListener("click", togglePause);
    if (el.btnQuit) el.btnQuit.addEventListener("click", quitRun);
  }

  function boot() {
    cacheEls();
    loadRecord();
    updateMenuStats();
    bindUi();

    if (!el.canvas) {
      console.error("[ui] canvas missing");
      return;
    }

    try {
      if (!window.OrbitalGame) throw new Error("engine not loaded");
      window.OrbitalGame.init(el.canvas, {
        onHud: renderHud,
        onWave: function (info) {
          showBanner("扇区 " + info.name);
        },
        onBanner: showBanner,
        onGameOver: showResult,
        onPauseToggle: togglePause,
        onAutoPause: function () {
          if (window.OrbitalGame && window.OrbitalGame.getState() === "playing") {
            window.OrbitalGame.pause();
            if (el.pausePanel) el.pausePanel.hidden = false;
          }
        }
      });
    } catch (err) {
      console.error("[ui] init failed", err);
      if (el.btnStart) {
        el.btnStart.disabled = true;
        el.btnStart.textContent = "引擎初始化失败";
      }
      toast("游戏引擎未能启动，请刷新重试");
      return;
    }

    try {
      var params = new URLSearchParams(location.search);
      if (params.get("thumbnail") === "1") {
        document.body.classList.remove("playing");
      }
    } catch (err) { /* noop */ }
  }

  window.addEventListener("error", function (event) {
    console.error("[global] uncaught", event.error || event.message);
    try {
      if (el.toast) toast("出现异常，已恢复运行");
    } catch (err) { /* noop */ }
  });

  window.addEventListener("unhandledrejection", function (event) {
    console.error("[global] unhandled rejection", event.reason);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
