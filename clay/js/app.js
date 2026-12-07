/* Meowdoku app — date-seeded daily trays, streaks, rewarded breaks, cat shelf. */
(function () {
  "use strict";

  var N = 6;
  var STORAGE_KEY = "meowdoku.v1";
  var DAY_MS = 86400000;
  var MAX_HINTS = 2;
  var MIN_ARCHIVE = 13;
  var AD_SECONDS = 5;
  var isThumbnail = new URLSearchParams(location.search).has("thumbnail");

  var REGIONS = [
    { color: "#c9765a", name: "陶土红" },
    { color: "#8fa785", name: "鼠尾草绿" },
    { color: "#d6ac5f", name: "黄油黄" },
    { color: "#85a0b8", name: "天空蓝" },
    { color: "#c48996", name: "玫瑰粉" },
    { color: "#ae8b67", name: "燕麦棕" }
  ];

  var SKINS = [
    { id: "cream", name: "奶油", color: "#f8e9ce", cost: 0 },
    { id: "matcha", name: "抹茶", color: "#c6d6a8", cost: 6 },
    { id: "berry", name: "莓果", color: "#efa9b4", cost: 12 },
    { id: "dusk", name: "暮紫", color: "#8d84a8", cost: 20 }
  ];

  var SPONSORS = [
    { mark: "陶", name: "碎屑陶艺社", line: "小批量陶器，专供有耐心的猫。", bg: "#a96a4c" },
    { mark: "盏", name: "歪歪工作室", line: "手工捏的碗，一个拇指一个印。", bg: "#7f9a78" },
    { mark: "喵", name: "呼噜窑", line: "每周二开窑，随时打盹。", bg: "#8a8fae" },
    { mark: "泥", name: "泥巴胡须", line: "专收爱坐东西的猫的作坊。", bg: "#b8874a" }
  ];

  var CAT_SVG = '<svg class="cat-svg" viewBox="0 0 48 48" aria-hidden="true"><use href="#cat-token"></use></svg>';
  var X_SVG = '<svg class="x-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>';

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  /* ---------------- storage ---------------- */

  var state = {
    days: {},
    fish: 0,
    best: 0,
    skin: "cream",
    unlocked: ["cream"],
    introSeen: false
  };

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      state.days = parsed.days && typeof parsed.days === "object" ? parsed.days : {};
      state.fish = typeof parsed.fish === "number" ? parsed.fish : 0;
      state.best = typeof parsed.best === "number" ? parsed.best : 0;
      state.skin = typeof parsed.skin === "string" ? parsed.skin : "cream";
      state.unlocked = Array.isArray(parsed.unlocked) && parsed.unlocked.length ? parsed.unlocked : ["cream"];
      state.introSeen = !!parsed.introSeen;
      if (state.unlocked.indexOf("cream") === -1) state.unlocked.unshift("cream");
      if (state.unlocked.indexOf(state.skin) === -1) state.skin = "cream";
    } catch (err) { /* private mode: play without persistence */ }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* ignore */ }
  }

  function dayState(key, create) {
    if (!state.days[key] && create) {
      state.days[key] = { marks: {}, hints: 0, hintCells: [], solved: false, doubled: false, fish: 0 };
    }
    return state.days[key] || { marks: {}, hints: 0, hintCells: [], solved: false, doubled: false, fish: 0 };
  }

  /* ---------------- dates ---------------- */

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseKey(k) {
    var p = k.split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function sameDay(a, b) { return dateKey(a) === dateKey(b); }
  function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS); }
  function puzzleNumber(key) {
    var epoch = new Date(2026, 0, 1);
    return daysBetween(epoch, parseKey(key)) + 1;
  }

  var today = startOfDay(new Date());
  var todayKey = dateKey(today);
  var viewDate = new Date(today);
  var puzzle = null;
  var history = [];
  var markMode = false;
  var toastTimer = null;

  /* ---------------- helpers ---------------- */

  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2400);
  }

  function puzzleFor(key) {
    var d = parseKey(key);
    var isWeekend = d.getDay() === 0 || d.getDay() === 6;
    return window.MeowEngine.puzzleFor(key, isWeekend ? 2 : 3);
  }

  function givensSet() {
    var set = {};
    puzzle.givens.forEach(function (p) { set[p[0] + "-" + p[1]] = true; });
    return set;
  }

  function computeStreak() {
    var n = 0;
    var d = new Date(today);
    if (!dayState(dateKey(d)).solved) d = addDays(d, -1);
    for (var i = 0; i < 400; i++) {
      if (dayState(dateKey(d)).solved) { n++; d = addDays(d, -1); } else break;
    }
    return n;
  }

  function allCats() {
    var key = dateKey(viewDate);
    var day = dayState(key);
    var given = givensSet();
    var list = [];
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var k = r + "-" + c;
        var isLocked = given[k] || day.hintCells.indexOf(k) !== -1;
        if (isLocked || day.marks[k] === "cat") list.push({ r: r, c: c });
      }
    }
    return list;
  }

  function findConflicts(cats) {
    var bad = {};
    for (var i = 0; i < cats.length; i++) {
      for (var j = i + 1; j < cats.length; j++) {
        var a = cats[i], b = cats[j];
        var same = a.r === b.r || a.c === b.c ||
          puzzle.region[a.r * N + a.c] === puzzle.region[b.r * N + b.c] ||
          (Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1);
        if (same) {
          bad[a.r + "-" + a.c] = true;
          bad[b.r + "-" + b.c] = true;
        }
      }
    }
    return bad;
  }

  /* ---------------- rendering ---------------- */

  function applySkin() {
    var skin = SKINS.filter(function (s) { return s.id === state.skin; })[0] || SKINS[0];
    document.documentElement.style.setProperty("--cat-color", skin.color);
  }

  function renderStats() {
    var streak = computeStreak();
    $("#streakNum").textContent = streak;
    $("#streakBig").textContent = streak;
    $("#bestStreak").textContent = Math.max(state.best, streak);
    $("#fishNum").textContent = state.fish;
  }

  function renderDay() {
    var key = dateKey(viewDate);
    var isToday = key === todayKey;
    var day = dayState(key);
    var weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

    $("#dayWeek").textContent = weekdays[viewDate.getDay()];
    $("#dayDate").textContent = (viewDate.getMonth() + 1) + "月" + viewDate.getDate() + "日";
    $("#puzzleNo").textContent = "第 " + puzzleNumber(key) + " 期";
    $("#diffPill").textContent = puzzle.difficulty;
    $("#trayLabel").textContent = isToday ? "今日拼盘" : "回放拼盘";

    var cats = allCats().length;
    $("#catCount").textContent = cats + " / " + N;
    $("#progressFill").style.width = (cats / N * 100) + "%";

    var note = $("#dayNote");
    if (isToday && day.solved) note.textContent = "今天已盖章，明天的拼盘已经在窑里。";
    else if (isToday) note.textContent = "每天一张新拼盘，按本地日期生成。";
    else if (day.solved) note.textContent = "回放拼盘已解出。只作练习——连签只算今天。";
    else note.textContent = "练习拼盘，连签只算今天。";

    $("#prevDay").disabled = daysBetween(viewDate, today) >= MIN_ARCHIVE;
    $("#nextDay").disabled = isToday;
  }

  function buildBoard() {
    var board = $("#board");
    board.innerHTML = "";
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cell";
        cell.dataset.r = r;
        cell.dataset.c = c;
        cell.style.setProperty("--tile", REGIONS[puzzle.region[r * N + c]].color);
        cell.style.setProperty("--tilt", ((((r * 5 + c * 3) % 7) - 3) * 0.14).toFixed(2) + "deg");
        cell.setAttribute("role", "gridcell");
        cell.addEventListener("click", onCellClick);
        board.appendChild(cell);
      }
    }
    paintBoard();
  }

  function paintBoard() {
    var key = dateKey(viewDate);
    var day = dayState(key);
    var given = givensSet();
    var cats = allCats();
    var bad = findConflicts(cats);
    var cells = $$("#board .cell");

    cells.forEach(function (cell) {
      var r = +cell.dataset.r, c = +cell.dataset.c;
      var k = r + "-" + c;
      var isGiven = !!given[k];
      var isHint = day.hintCells.indexOf(k) !== -1;
      var mark = isGiven || isHint ? "cat" : (day.marks[k] || "");

      cell.classList.toggle("given", isGiven || isHint);
      cell.classList.toggle("hinted", isHint);
      cell.classList.toggle("has-cat", mark === "cat");
      cell.classList.toggle("has-x", mark === "x");
      cell.classList.toggle("conflict", !!bad[k]);

      if (cell.dataset.mark !== mark) {
        cell.dataset.mark = mark;
        cell.innerHTML = mark === "cat" ? CAT_SVG : mark === "x" ? X_SVG : "";
      }

      if (cell.dataset.cellKey !== k + ":" + mark + ":" + (isGiven || isHint) + ":" + !!bad[k]) {
        cell.dataset.cellKey = k + ":" + mark + ":" + (isGiven || isHint) + ":" + !!bad[k];
        var region = REGIONS[puzzle.region[r * N + c]].name;
        var desc = mark === "cat" ? "猫" : mark === "x" ? "标记×" : "空";
        cell.setAttribute("aria-label", "第" + (r + 1) + "行 第" + (c + 1) + "列，" + region + "，" + desc + (isGiven ? "，提示" : ""));
      }
    });

    var solved = day.solved;
    $("#board").classList.toggle("solved", solved);
    $(".boardframe").classList.toggle("solved", solved);
    refreshRevive(solved, bad);

    var status = $("#boardStatus");
    if (solved) status.textContent = "六只猫各就各位，拼盘已盖章。";
    else if (Object.keys(bad).length) status.textContent = "有两只猫挤在同一行、列、色块或斜角上了。";
    else if (cats.length === N) status.textContent = "六只猫放好了——正在检查色块…";
    else status.textContent = "六只猫，互不相邻。还差 " + (N - cats.length) + " 只。";
  }

  function renderCalendar() {
    var wrap = $("#calendar");
    wrap.innerHTML = "";
    var start = addDays(today, -(MIN_ARCHIVE));
    for (var i = 0; i <= MIN_ARCHIVE; i++) {
      var d = addDays(start, i);
      var key = dateKey(d);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day";
      btn.textContent = d.getDate();
      btn.title = key;
      if (dayState(key).solved) btn.classList.add("done");
      if (!dayState(key).solved && key !== todayKey) btn.classList.add("arch");
      if (key === todayKey) btn.classList.add("today");
      if (key === dateKey(viewDate)) btn.style.outline = "2px solid rgba(58,45,40,.35)";
      btn.addEventListener("click", (function (target) {
        return function () { setViewDate(target); };
      })(d));
      wrap.appendChild(btn);
    }
  }

  function renderShelf() {
    var shelf = $("#shelf");
    shelf.innerHTML = "";
    SKINS.forEach(function (skin) {
      var owned = state.unlocked.indexOf(skin.id) !== -1;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "skin" + (state.skin === skin.id ? " active" : "") + (owned ? "" : " locked");
      btn.innerHTML = '<span class="swatch" style="--sw:' + skin.color + '"></span>' +
        '<span class="skin-name">' + skin.name + '</span>' +
        '<span class="skin-cost">' + (owned ? (state.skin === skin.id ? "在穿" : "已拥有") : skin.cost + " 条小鱼干") + "</span>";
      btn.setAttribute("aria-label", skin.name + "猫" + (owned ? "" : "，需要 " + skin.cost + " 条小鱼干"));
      btn.addEventListener("click", function () { pickSkin(skin); });
      shelf.appendChild(btn);
    });
  }

  function renderAds() {
    var key = dateKey(viewDate);
    var day = dayState(key);
    var isToday = key === todayKey;
    var hintsLeft = Math.max(0, MAX_HINTS - day.hints);
    var hintBtn = $("#hintBtn");
    var hintLabel = $("#hintLabel");
    var hintFoot = $("#hintFoot");

    if (day.solved) {
      hintBtn.disabled = true;
      hintLabel.textContent = "拼盘已解出";
      hintFoot.textContent = "明天再来玩新拼盘";
    } else if (hintsLeft === 0) {
      hintBtn.disabled = true;
      hintLabel.textContent = "今天的次数用完了";
      hintFoot.textContent = "明天拼盘刷新后重新计次";
    } else {
      hintBtn.disabled = false;
      hintLabel.textContent = "看完帮你放一只猫";
      hintFoot.textContent = "今天还剩 " + hintsLeft + " 次";
    }

    var doubleBtn = $("#doubleBtn");
    var doubleLabel = $("#doubleLabel");
    var doubleFoot = $("#doubleFoot");
    if (!isToday) {
      doubleBtn.disabled = true;
      doubleLabel.textContent = "只算今天的拼盘";
      doubleFoot.textContent = "回放拼盘不赚小鱼干";
    } else if (!day.solved) {
      doubleBtn.disabled = true;
      doubleLabel.textContent = "解出后解锁";
      doubleFoot.textContent = "解出拼盘即入账";
    } else if (day.doubled) {
      doubleBtn.disabled = true;
      doubleBtn.classList.add("is-done");
      doubleLabel.textContent = "已翻倍 · 入账 2 条";
      doubleFoot.textContent = "今天已领取";
    } else {
      doubleBtn.disabled = false;
      doubleBtn.classList.remove("is-done");
      doubleLabel.textContent = "看段小憩 · 小鱼干翻倍";
      doubleFoot.textContent = "多得一条，当天入账";
    }
  }

  function renderAll() {
    renderStats();
    renderDay();
    renderCalendar();
    renderShelf();
    renderAds();
    paintBoard();
  }

  /* ---------------- board interaction ---------------- */

  function onCellClick(e) {
    var cell = e.currentTarget;
    var r = +cell.dataset.r, c = +cell.dataset.c;
    var key = dateKey(viewDate);
    var day = dayState(key, true);
    var k = r + "-" + c;
    if (day.solved) { toast("这张拼盘已经盖章了。"); return; }
    if (givensSet()[k] || day.hintCells.indexOf(k) !== -1) { toast("这只猫是提示放的，动不了。"); return; }

    var cur = day.marks[k] || "";
    var next;
    if (markMode) next = cur === "x" ? "" : "x";
    else next = cur === "" ? "cat" : cur === "cat" ? "x" : "";

    history.push({ key: k, prev: cur, day: key });
    if (next) day.marks[k] = next; else delete day.marks[k];

    paintBoard();
    renderDay();
    save();
    evaluate();
  }

  var solveTimer = null;

  function evaluate() {
    var day = dayState(dateKey(viewDate));
    if (day.solved) return;
    var cats = allCats();
    var conflicts = Object.keys(findConflicts(cats)).length;
    var regions = {};
    cats.forEach(function (p) { regions[puzzle.region[p.r * N + p.c]] = true; });
    if (cats.length === N && conflicts === 0 && Object.keys(regions).length === N) {
      clearTimeout(solveTimer);
      solveTimer = setTimeout(function () { completeTray(); }, 520);
    }
  }

  function completeTray() {
    var key = dateKey(viewDate);
    var isToday = key === todayKey;
    var day = dayState(key, true);
    if (day.solved) return;
    day.solved = true;
    day.completedAt = Date.now();
    if (isToday) {
      day.fish = 1;
      state.fish += 1;
      var streak = computeStreak();
      state.best = Math.max(state.best, streak);
    }
    save();
    renderAll();
    confetti();
    setTimeout(function () { showResult(); }, 620);
  }

  function confetti() {
    var layer = document.createElement("div");
    layer.className = "confetti-layer";
    document.body.appendChild(layer);
    var colors = REGIONS.map(function (r) { return r.color; }).concat(["#f8e9ce", "#bd5c3f"]);
    for (var i = 0; i < 34; i++) {
      var p = document.createElement("span");
      p.className = "confetti";
      p.style.left = (Math.random() * 100) + "%";
      p.style.top = "-4vh";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--dx", (Math.random() * 220 - 110) + "px");
      p.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
      p.style.setProperty("--dur", (1.3 + Math.random() * 1.1) + "s");
      p.style.animationDelay = (Math.random() * 0.35) + "s";
      if (i % 3 === 0) p.style.borderRadius = "50%";
      layer.appendChild(p);
    }
    setTimeout(function () { layer.remove(); }, 2800);
  }

  function undo() {
    var key = dateKey(viewDate);
    var day = dayState(key);
    if (day.solved) { toast("已解出的拼盘不能改。"); return; }
    var last = history.pop();
    if (!last || last.day !== key) { toast("没有可撤销的了。"); return; }
    if (last.prev) day.marks[last.key] = last.prev; else delete day.marks[last.key];
    paintBoard();
    renderDay();
    save();
  }

  function resetTray() {
    var key = dateKey(viewDate);
    var day = dayState(key);
    if (day.solved) { toast("已解出的拼盘不能清空。"); return; }
    if (!Object.keys(day.marks).length && !day.hintCells.length) { toast("拼盘已经是空的了。"); return; }
    day.marks = {};
    day.hintCells = [];
    history = [];
    paintBoard();
    renderDay();
    save();
    toast("拼盘已清空。");
  }

  function setMarkMode(on) {
    markMode = on;
    $("#markBtn").setAttribute("aria-pressed", on ? "true" : "false");
    toast(on ? "标记模式：点一下落 ×。" : "放猫模式：点一下放一只猫。");
  }

  /* ---------------- revive (rewarded) ---------------- */

  function refreshRevive(solved, bad) {
    var btn = $("#reviveBtn");
    var nBad = Object.keys(bad).length;
    if (!solved && nBad > 0) {
      btn.disabled = false;
      btn.querySelector("span").textContent = "复活 · " + nBad + " 只打架";
    } else {
      btn.disabled = true;
      btn.querySelector("span").textContent = "复活";
    }
  }

  function watchForRevive() {
    var day = dayState(dateKey(viewDate));
    if (day.solved) { toast("这张拼盘已经解出了。"); return; }
    var bad = findConflicts(allCats());
    if (!Object.keys(bad).length) { toast("现在没有打架的猫，不用复活。"); return; }
    openAd("revive", function () { reviveTray(); });
  }

  function reviveTray() {
    var key = dateKey(viewDate);
    var day = dayState(key, true);
    var bad = findConflicts(allCats());
    var cleared = 0;
    Object.keys(bad).forEach(function (k) {
      if (day.marks[k] === "cat") { delete day.marks[k]; cleared += 1; }
    });
    var placed = placeSafeCat(day);
    history = [];
    save();
    renderAll();
    evaluate();
    toast(placed ? "拼盘复活了，帮你理顺了一只猫。" : "拼盘复活了，打架的猫已挪走。");
  }

  // place one correct cat into a row that has none, with no conflict against remaining cats
  function placeSafeCat(day) {
    var remaining = allCats();
    var rowsWithCat = {};
    remaining.forEach(function (p) { rowsWithCat[p.r] = true; });
    for (var r = 0; r < N; r++) {
      if (rowsWithCat[r]) continue;
      var c = puzzle.cols[r];
      var k = r + "-" + c;
      if (day.marks[k] === "cat" || day.hintCells.indexOf(k) !== -1) continue;
      var ok = remaining.every(function (p) {
        return p.c !== c &&
          puzzle.region[p.r * N + p.c] !== puzzle.region[r * N + c] &&
          !(Math.abs(p.r - r) <= 1 && Math.abs(p.c - c) <= 1);
      });
      if (ok) {
        day.hintCells.push(k);
        return true;
      }
    }
    return false;
  }

  /* ---------------- skins ---------------- */

  function pickSkin(skin) {
    if (state.unlocked.indexOf(skin.id) === -1) {
      if (state.fish < skin.cost) {
        toast("解锁" + skin.name + "还差 " + (skin.cost - state.fish) + " 条小鱼干。");
        return;
      }
      state.fish -= skin.cost;
      state.unlocked.push(skin.id);
      toast(skin.name + "猫已解锁，正在用。");
    } else {
      toast(skin.name + "猫已经上架了。");
    }
    state.skin = skin.id;
    applySkin();
    save();
    renderStats();
    renderShelf();
  }

  /* ---------------- rewarded breaks ---------------- */

  var ad = null;

  function renderSponsor() {
    var s = SPONSORS[Math.floor(Math.random() * SPONSORS.length)];
    var stage = $("#adSponsor");
    stage.style.background = "linear-gradient(165deg, " + s.bg + ", rgba(60,44,30,.55))";
    stage.innerHTML = '<span class="ad-mark" style="--ad-accent:' + s.bg + '">' + s.mark + "</span>" +
      '<span class="ad-name">' + s.name + "</span>" +
      '<span class="ad-line">' + s.line + "</span>";
    stage.style.animation = "none";
    void stage.offsetWidth;
    stage.style.animation = "";
  }

  function openAd(slot, onClaim, onCancel) {
    if (ad) return;
    $("#adSlotLabel").textContent = slot === "hint" ? "激励提示" : slot === "revive" ? "激励复活" : "激励收获";
    $("#adClaim").disabled = true;
    $("#adClaim").textContent = AD_SECONDS + " 秒后可领…";
    $("#adCounter").textContent = AD_SECONDS;
    $("#adProgress").style.width = "0%";
    renderSponsor();
    openSheet("#adSheet");
    ad = {
      started: performance.now(),
      duration: AD_SECONDS * 1000,
      done: false,
      onClaim: onClaim,
      onCancel: onCancel
    };
    requestAnimationFrame(tickAd);
  }

  function tickAd(now) {
    if (!ad) return;
    var elapsed = performance.now() - ad.started;
    var pct = Math.min(1, elapsed / ad.duration);
    $("#adProgress").style.width = (pct * 100) + "%";
    var left = Math.ceil(AD_SECONDS * (1 - pct));
    $("#adCounter").textContent = Math.max(0, left);
    var claim = $("#adClaim");
    if (pct >= 1) {
      if (!ad.done) {
        ad.done = true;
        claim.disabled = false;
        claim.textContent = "领取奖励";
        $("#adCounter").textContent = "0";
      }
    } else {
      claim.textContent = left + " 秒后可领…";
      requestAnimationFrame(tickAd);
    }
  }

  function claimAd() {
    if (!ad || !ad.done) return;
    var cb = ad.onClaim;
    ad = null;
    closeSheet("#adSheet");
    if (cb) cb();
  }

  function cancelAd(reason) {
    if (!ad) return;
    var cb = ad.onCancel;
    ad = null;
    closeSheet("#adSheet");
    if (reason) toast(reason);
    if (cb) cb();
  }

  /* ---------------- rewarded actions ---------------- */

  function watchForHint() {
    var key = dateKey(viewDate);
    var day = dayState(key, true);
    if (day.solved) { toast("这张拼盘已经解出了。"); return; }
    if (day.hints >= MAX_HINTS) { toast("今天的小憩次数用完了。"); return; }
    openAd("hint", function () {
      if (giveHint()) {
        toast("帮你放进了一只猫。");
      }
    });
  }

  function giveHint() {
    var key = dateKey(viewDate);
    var day = dayState(key, true);
    var cats = allCats();
    var rowsWithCat = {};
    cats.forEach(function (p) { rowsWithCat[p.r] = true; });
    var candidates = [];
    for (var r = 0; r < N; r++) {
      var k = r + "-" + puzzle.cols[r];
      if (!rowsWithCat[r] && day.marks[k] !== "cat") candidates.push([r, puzzle.cols[r]]);
    }
    if (!candidates.length) {
      for (var rr = 0; rr < N; rr++) {
        var kk = rr + "-" + puzzle.cols[rr];
        if (day.marks[kk] !== "cat" && day.hintCells.indexOf(kk) === -1) candidates.push([rr, puzzle.cols[rr]]);
      }
    }
    if (!candidates.length) return false;
    var pick = candidates[(day.hints + puzzleNumber(key)) % candidates.length];
    var cellKey = pick[0] + "-" + pick[1];

    // lift a wrong cat sitting in the same row, otherwise the hint would conflict
    for (var c = 0; c < N; c++) {
      var other = pick[0] + "-" + c;
      if (other !== cellKey && day.marks[other] === "cat") delete day.marks[other];
    }
    delete day.marks[cellKey];
    if (day.hintCells.indexOf(cellKey) === -1) day.hintCells.push(cellKey);
    day.hints += 1;
    history = [];
    save();
    renderAll();
    evaluate();
    return true;
  }

  function watchForDouble() {
    var key = dateKey(viewDate);
    var day = dayState(key, true);
    if (key !== todayKey) { toast("双倍收获只算今天的拼盘。"); return; }
    if (!day.solved) { toast("先解出今天的拼盘。"); return; }
    if (day.doubled) { toast("今天的收获已经翻倍了。"); return; }
    var resultOpen = !$("#resultSheet").hidden;
    openAd("double", function () {
      day.doubled = true;
      day.fish = 2;
      state.fish += 1;
      save();
      renderStats();
      renderAds();
      toast("已翻倍，今天入账两条小鱼干。");
      if (resultOpen) { closeSheet("#adSheet"); showResult(); }
    }, function () {
      if (resultOpen) showResult();
    });
  }

  /* ---------------- sheets ---------------- */

  function openSheet(sel) {
    closeSheets();
    $("#scrim").hidden = false;
    $(sel).hidden = false;
    document.body.style.overflow = "hidden";
    var focusable = $(sel).querySelector("button");
    if (focusable) focusable.focus({ preventScroll: true });
  }

  function closeSheets() {
    ["#introSheet", "#resultSheet", "#adSheet", "#helpSheet"].forEach(function (sel) {
      $(sel).hidden = true;
    });
    $("#scrim").hidden = true;
    document.body.style.overflow = "";
  }

  function closeSheet(sel) {
    $(sel).hidden = true;
    var anyOpen = ["#introSheet", "#resultSheet", "#adSheet", "#helpSheet"].some(function (s) {
      return !$(s).hidden;
    });
    if (!anyOpen) {
      $("#scrim").hidden = true;
      document.body.style.overflow = "";
    }
  }

  function showResult() {
    var key = dateKey(viewDate);
    var day = dayState(key);
    var isToday = key === todayKey;
    var streak = computeStreak();

    $("#resultEyebrow").textContent = isToday ? "拼盘完成" : "练习拼盘";
    $("#resultTitle").textContent = isToday
      ? (streak > 1 ? "连签第 " + streak + " 天。" : "每只猫都有座位了。")
      : "每只猫都有座位了。";
    $("#resultStreak").textContent = streak;
    $("#resultFish").textContent = isToday ? "+" + (day.fish || 1) : "0";
    $("#resultHint").textContent = day.hints;

    var doubleBtn = $("#resultDoubleBtn");
    var note = $("#resultNote");
    if (!isToday) {
      doubleBtn.hidden = true;
      note.textContent = "只作练习——小鱼干和连签只算今天。";
    } else if (day.doubled) {
      doubleBtn.hidden = true;
      note.textContent = "收获已翻倍：今天入账两条小鱼干。";
    } else {
      doubleBtn.hidden = false;
      doubleBtn.disabled = false;
      doubleBtn.querySelector("span").textContent = "看段小憩 · 小鱼干翻倍";
      note.textContent = "激励小憩：" + AD_SECONDS + " 秒，多得一条小鱼干。";
    }
    openSheet("#resultSheet");
  }

  function showIntro() {
    openSheet("#introSheet");
    state.introSeen = true;
    save();
  }

  /* ---------------- navigation ---------------- */

  function setViewDate(d) {
    viewDate = startOfDay(d);
    puzzle = puzzleFor(dateKey(viewDate));
    history = [];
    buildBoard();
    renderAll();
  }

  function stepDay(n) {
    var next = addDays(viewDate, n);
    if (daysBetween(today, next) > 0) return;            // never into the future
    if (daysBetween(next, today) > MIN_ARCHIVE) return;  // keep a 14-day archive
    setViewDate(next);
  }

  /* ---------------- wiring ---------------- */

  function init() {
    load();
    applySkin();
    puzzle = puzzleFor(todayKey);
    viewDate = new Date(today);
    buildBoard();
    renderAll();

    $("#prevDay").addEventListener("click", function () { stepDay(-1); });
    $("#nextDay").addEventListener("click", function () { stepDay(1); });
    $("#markBtn").addEventListener("click", function () { setMarkMode(!markMode); });
    $("#undoBtn").addEventListener("click", undo);
    $("#resetBtn").addEventListener("click", resetTray);
    $("#hintBtn").addEventListener("click", watchForHint);
    $("#reviveBtn").addEventListener("click", watchForRevive);
    $("#doubleBtn").addEventListener("click", watchForDouble);
    $("#resultDoubleBtn").addEventListener("click", function () { watchForDouble(); });
    $("#adClaim").addEventListener("click", claimAd);
    $("#helpBtn").addEventListener("click", function () { openSheet("#helpSheet"); });
    $("#footHelp").addEventListener("click", function () { openSheet("#helpSheet"); });
    $("#introStart").addEventListener("click", function () { closeSheets(); });
    $("#resultDone").addEventListener("click", function () { closeSheets(); });

    $$("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.classList.contains("sheet-close") && !$("#adSheet").hidden) {
          cancelAd("小憩提前结束，没有奖励。");
          return;
        }
        closeSheets();
      });
    });

    $("#scrim").addEventListener("click", function () {
      if (!$("#adSheet").hidden) { cancelAd("小憩提前结束，没有奖励。"); return; }
      closeSheets();
    });

    // ad sheet close button (injected here to keep markup lean)
    var adClose = document.createElement("button");
    adClose.className = "sheet-close";
    adClose.setAttribute("aria-label", "关闭小憩");
    adClose.textContent = "×";
    adClose.addEventListener("click", function () { cancelAd("小憩提前结束，没有奖励。"); });
    $("#adSheet .ad-sheet-card").appendChild(adClose);

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!$("#adSheet").hidden) { cancelAd("小憩提前结束，没有奖励。"); return; }
        closeSheets();
      }
      var board = $("#board");
      var active = document.activeElement;
      if (!board.contains(active) || !active.classList.contains("cell")) return;
      var r = +active.dataset.r, c = +active.dataset.c;
      var dr = 0, dc = 0;
      if (e.key === "ArrowUp") dr = -1;
      else if (e.key === "ArrowDown") dr = 1;
      else if (e.key === "ArrowLeft") dc = -1;
      else if (e.key === "ArrowRight") dc = 1;
      else return;
      e.preventDefault();
      var nr = Math.min(N - 1, Math.max(0, r + dr));
      var nc = Math.min(N - 1, Math.max(0, c + dc));
      var target = board.querySelector('.cell[data-r="' + nr + '"][data-c="' + nc + '"]');
      if (target) target.focus({ preventScroll: true });
    });

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        var fresh = dateKey(startOfDay(new Date()));
        if (fresh !== todayKey) {
          today = startOfDay(new Date());
          todayKey = fresh;
          viewDate = new Date(today);
          setViewDate(today);
          renderCalendar();
        }
      }
    });

    if (!state.introSeen && !isThumbnail) {
      setTimeout(showIntro, 420);
    }

    if (isThumbnail) document.body.dataset.thumbnail = "1";
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
