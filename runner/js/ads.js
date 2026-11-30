/* Rewarded video bridge — placeholder demo implementation.
 *
 * Integration point:
 *   Set window.RewardedAdProvider = { show({ placement, adUnitId }) => Promise<boolean|{granted}> }
 *   before this script loads, or swap showDemo() for the real SDK call.
 *
 * Placements:
 *   revive — AD-REVIVE-01 — continue the current run
 *   double — AD-DOUBLE-02 — double the shards collected this run
 */
(function () {
  "use strict";

  var PLACEMENTS = {
    revive: {
      id: "AD-REVIVE-01",
      name: "看广告复活",
      reward: "原地复活 + 2 秒护盾",
      seconds: 3
    },
    double: {
      id: "AD-DOUBLE-02",
      name: "星屑翻倍",
      reward: "本局星屑收益 ×2",
      seconds: 3
    }
  };

  var activePromise = null;

  function normalize(result) {
    if (result === true) return { granted: true, source: "provider" };
    if (result && typeof result === "object") {
      return {
        granted: !!(result.granted || result.completed || result.rewarded),
        source: result.source || "provider"
      };
    }
    return { granted: false, source: "provider", reason: "not_granted" };
  }

  function closeLayer(layer, timer) {
    if (timer) window.clearInterval(timer);
    try {
      layer.classList.add("is-hidden");
      window.setTimeout(function () {
        if (layer.parentNode) layer.parentNode.removeChild(layer);
      }, 240);
    } catch (err) {
      /* no-op */
    }
  }

  function showDemo(key) {
    var placement = PLACEMENTS[key];
    if (!placement) {
      return Promise.resolve({ granted: false, reason: "unknown_placement" });
    }

    return new Promise(function (resolve) {
      var layer = document.createElement("div");
      layer.className = "modal-layer ad-layer";
      layer.setAttribute("role", "dialog");
      layer.setAttribute("aria-modal", "true");
      layer.setAttribute("aria-labelledby", "adDemoTitle");
      layer.innerHTML =
        '<div class="ad-demo">' +
          '<div class="ad-demo-top">' +
            '<span class="ad-badge">' + placement.id + ' · 激励视频占位</span>' +
            '<button class="ad-demo-close" type="button" aria-label="关闭广告演示">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"></path></svg>' +
            '</button>' +
          '</div>' +
          '<div class="ad-demo-frame">' +
            '<div class="ad-demo-eyebrow">REWARDED VIDEO · SDK PLACEHOLDER</div>' +
            '<h2 id="adDemoTitle">' + placement.name + '</h2>' +
            '<p>这里将播放一段激励视频。接口已就绪，接入广告 SDK 后替换演示层；奖励：' + placement.reward + '。</p>' +
            '<div class="ad-progress"><i></i></div>' +
            '<div class="ad-count">广告演示播放中 · 3 秒</div>' +
          '</div>' +
          '<div class="ad-demo-actions">' +
            '<button class="btn btn-ghost ad-cancel" type="button">放弃奖励</button>' +
            '<button class="btn btn-primary ad-claim" type="button" disabled>看广告 · 领取奖励</button>' +
          '</div>' +
          '<p class="ad-demo-note">DEMO ONLY · window.GameAds.showRewarded("' + key + '")</p>' +
        '</div>';

      document.body.appendChild(layer);

      var fill = layer.querySelector(".ad-progress i");
      var count = layer.querySelector(".ad-count");
      var claim = layer.querySelector(".ad-claim");
      var cancel = layer.querySelector(".ad-cancel");
      var close = layer.querySelector(".ad-demo-close");
      var left = placement.seconds;
      var done = false;

      window.requestAnimationFrame(function () {
        fill.style.transition = "width " + placement.seconds + "s linear";
        fill.style.width = "100%";
      });

      var timer = window.setInterval(function () {
        left -= 1;
        if (left > 0) {
          count.textContent = "广告演示播放中 · " + left + " 秒";
        } else {
          window.clearInterval(timer);
          count.textContent = "广告播放完毕 · 奖励已就绪";
          claim.disabled = false;
          claim.textContent = "领取奖励";
        }
      }, 1000);

      function finish(granted, reason) {
        if (done) return;
        done = true;
        closeLayer(layer, timer);
        document.removeEventListener("keydown", onKey);
        resolve({ granted: granted, reason: reason || "", placement: key, adUnitId: placement.id, source: "demo" });
      }

      function onKey(event) {
        if (event.key === "Escape") finish(false, "cancelled");
      }

      claim.addEventListener("click", function () {
        if (!claim.disabled) finish(true, "completed");
      });
      cancel.addEventListener("click", function () { finish(false, "cancelled"); });
      close.addEventListener("click", function () { finish(false, "cancelled"); });
      document.addEventListener("keydown", onKey);
    });
  }

  function showRewarded(placement) {
    if (!PLACEMENTS[placement]) {
      return Promise.resolve({ granted: false, reason: "unknown_placement" });
    }
    if (activePromise) {
      return Promise.resolve({ granted: false, reason: "busy" });
    }

    var provider = window.RewardedAdProvider;
    if (provider && typeof provider.show === "function") {
      try {
        var result = provider.show({
          placement: placement,
          adUnitId: PLACEMENTS[placement].id
        });
        activePromise = Promise.resolve(result)
          .then(normalize)
          .catch(function () { return { granted: false, reason: "provider_error" }; })
          .then(function (value) {
            activePromise = null;
            return value;
          });
        return activePromise;
      } catch (err) {
        activePromise = null;
        return Promise.resolve({ granted: false, reason: "provider_error" });
      }
    }

    activePromise = showDemo(placement).then(function (value) {
      activePromise = null;
      return value;
    });
    return activePromise;
  }

  window.GameAds = {
    version: "1.0.0",
    placements: PLACEMENTS,
    showRewarded: showRewarded,
    isAvailable: function (placement) { return !!PLACEMENTS[placement]; }
  };
})();
