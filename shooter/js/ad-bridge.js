/* ============================================================
   SurveyAd — rewarded video slot.

   A deliberately thin adapter so a real ad SDK can be dropped in
   without touching game code:

       SurveyAd.isReady("revive")            -> boolean
       SurveyAd.showRewarded({placement:"revive"})
                                            -> Promise<{rewarded:boolean}>

   To go live: replace the `mockPlay` function with the vendor SDK
   call (e.g. preload -> show -> resolve on the "rewarded" callback)
   and flip CONFIG.mode to "live". Nothing else needs to change.
   ============================================================ */

window.SurveyAd = (function () {
  "use strict";

  var CONFIG = {
    mode: "mock", // "mock" | "live"
    enabled: true,
    perRunLimit: 1,
    placements: {
      revive: { enabled: true, reward: "extra-hull" }
    }
  };

  function isReady(placement) {
    try {
      if (!CONFIG.enabled) return false;
      var p = CONFIG.placements[placement];
      return !!(p && p.enabled);
    } catch (err) {
      return false;
    }
  }

  function mockPlay(placement, duration) {
    return new Promise(function (resolve) {
      var overlay = document.getElementById("adOverlay");
      var bar = document.getElementById("adBar");
      var counter = document.getElementById("adCountdown");

      if (!overlay || !bar) {
        resolve({ rewarded: true, placement: placement, simulated: true });
        return;
      }

      overlay.hidden = false;
      bar.style.transform = "scaleX(0)";
      var started = performance.now();
      var settled = false;

      function finish(rewarded) {
        if (settled) return;
        settled = true;
        overlay.hidden = true;
        resolve({ rewarded: rewarded, placement: placement, simulated: true });
      }

      function frame(now) {
        if (settled) return;
        var k = Math.min(1, (now - started) / duration);
        bar.style.transform = "scaleX(" + k.toFixed(3) + ")";
        if (counter) {
          counter.textContent = String(Math.max(1, Math.ceil((1 - k) * 3)));
        }
        if (k < 1) requestAnimationFrame(frame);
        else finish(true);
      }

      requestAnimationFrame(frame);
    });
  }

  function showRewarded(opts) {
    var placement = (opts && opts.placement) || "revive";
    try {
      if (!isReady(placement)) {
        return Promise.resolve({
          rewarded: false,
          placement: placement,
          reason: "not-ready"
        });
      }
      if (CONFIG.mode === "live" && typeof CONFIG.sdkShow === "function") {
        return CONFIG.sdkShow(placement);
      }
      return mockPlay(placement, 1900);
    } catch (err) {
      console.error("[SurveyAd] showRewarded failed", err);
      return Promise.resolve({
        rewarded: false,
        placement: placement,
        reason: "exception"
      });
    }
  }

  return {
    config: CONFIG,
    isReady: isReady,
    showRewarded: showRewarded
  };
})();
