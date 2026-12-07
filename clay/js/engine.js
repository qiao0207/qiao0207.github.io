/* Meowdoku engine — deterministic, date-seeded 6x6 cat logic puzzles.
   Rules: one cat per row, per column, per color region; no two cats touch
   (orthogonally or diagonally). Puzzles are generated with a seed derived
   from the local date, then verified to have exactly one solution. */
(function () {
  "use strict";

  var N = 6;
  var NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function idx(r, c) { return r * N + c; }

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(rnd, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function genSolution(rnd) {
    var cols = new Array(N).fill(-1);
    var used = new Array(N).fill(false);
    var guard = 0;
    function bt(r) {
      if (r === N) return true;
      if (guard++ > 8000) return false;
      var order = shuffled(rnd, [0, 1, 2, 3, 4, 5]);
      for (var k = 0; k < order.length; k++) {
        var c = order[k];
        if (used[c]) continue;
        if (r > 0 && Math.abs(c - cols[r - 1]) <= 1) continue;
        used[c] = true; cols[r] = c;
        if (bt(r + 1)) return true;
        used[c] = false;
      }
      return false;
    }
    return bt(0) ? cols : null;
  }

  /* Grow one connected region per solution cat, balanced so shapes stay lovely. */
  function genRegions(cols, rnd) {
    var region = new Array(N * N).fill(-1);
    var sizes = new Array(N).fill(1);
    var i;
    for (i = 0; i < N; i++) region[idx(i, cols[i])] = i;
    var cells = N;

    while (cells < N * N) {
      var cands = [];
      var minSize = N + 1;
      for (var r = 0; r < N; r++) {
        if (sizes[r] >= N) continue;
        for (var rr = 0; rr < N; rr++) {
          for (var cc = 0; cc < N; cc++) {
            if (region[idx(rr, cc)] !== r) continue;
            for (var d = 0; d < 4; d++) {
              var nr = rr + NB[d][0], nc = cc + NB[d][1];
              if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
              if (region[idx(nr, nc)] !== -1) continue;
              if (sizes[r] < minSize) { minSize = sizes[r]; cands.length = 0; }
              if (sizes[r] === minSize) cands.push([r, idx(nr, nc)]);
            }
          }
        }
      }
      if (!cands.length) return null;
      var chosen = cands[Math.floor(rnd() * cands.length)];
      region[chosen[1]] = chosen[0];
      sizes[chosen[0]]++;
      cells++;
    }
    for (i = 0; i < N; i++) if (sizes[i] !== N) return null;
    return region;
  }

  function countSolutions(region, givens, limit) {
    limit = limit || 2;
    var colUsed = new Array(N).fill(false);
    var regUsed = new Array(N).fill(false);
    var prev = new Array(N).fill(-1);
    var givenByRow = new Array(N).fill(-1);
    var i;
    for (i = 0; i < givens.length; i++) givenByRow[givens[i][0]] = givens[i][1];
    var count = 0;

    function bt(r) {
      if (r === N) { count++; return count >= limit; }
      var forced = givenByRow[r];
      var c, reg;
      if (forced >= 0) {
        c = forced;
        reg = region[idx(r, c)];
        if (colUsed[c] || regUsed[reg]) return false;
        if (r > 0 && Math.abs(c - prev[r - 1]) <= 1) return false;
        colUsed[c] = true; regUsed[reg] = true; prev[r] = c;
        var stop = bt(r + 1);
        colUsed[c] = false; regUsed[reg] = false; prev[r] = -1;
        return stop;
      }
      for (c = 0; c < N; c++) {
        if (colUsed[c]) continue;
        reg = region[idx(r, c)];
        if (regUsed[reg]) continue;
        if (r > 0 && Math.abs(c - prev[r - 1]) <= 1) continue;
        colUsed[c] = true; regUsed[reg] = true; prev[r] = c;
        var s = bt(r + 1);
        colUsed[c] = false; regUsed[reg] = false; prev[r] = -1;
        if (s) return true;
      }
      return false;
    }
    bt(0);
    return count;
  }

  function difficultyFor(givens, rnd) {
    if (givens <= 2) return rnd() > 0.5 ? "烧脑" : "费劲";
    if (givens === 3) return "平稳";
    return "轻松";
  }

  var FALLBACK = {
    cols: [0, 3, 1, 4, 2, 5],
    region: [
      0, 0, 0, 1, 1, 1,
      0, 0, 0, 1, 1, 1,
      2, 2, 4, 3, 3, 3,
      2, 2, 4, 4, 3, 3,
      2, 4, 4, 4, 3, 5,
      2, 5, 5, 5, 5, 5
    ],
    givens: [[3, 4], [2, 1]]
  };

  function makePuzzle(key, targetGivens) {
    var rnd = mulberry32(hashString(key + ":meowdoku:v1"));
    var t0 = performance.now();
    var budget = 260;

    for (var round = 0; round < 8; round++) {
      var cols = null;
      for (var s = 0; s < 20 && !cols; s++) cols = genSolution(rnd);
      if (!cols) continue;

      for (var attempt = 0; attempt < 420; attempt++) {
        if (performance.now() - t0 > budget) break;
        var region = genRegions(cols, rnd);
        if (!region) continue;

        var rows = shuffled(rnd, [0, 1, 2, 3, 4, 5]);
        var givens = [];
        var uniqueAt = 0;
        for (var g = 0; g < 4; g++) {
          givens.push([rows[g], cols[rows[g]]]);
          if (countSolutions(region, givens) === 1) { uniqueAt = g + 1; break; }
        }
        if (!uniqueAt) continue;

        var target = Math.max(uniqueAt, targetGivens || 3);
        if (target > givens.length) {
          for (var r = 0; r < N && givens.length < target; r++) {
            var already = givens.some(function (p) { return p[0] === r; });
            if (!already) givens.push([r, cols[r]]);
          }
        }

        return {
          key: key,
          cols: cols,
          region: region,
          givens: givens,
          difficulty: difficultyFor(givens.length, rnd),
          genMs: performance.now() - t0
        };
      }
    }

    return {
      key: key,
      cols: FALLBACK.cols.slice(),
      region: FALLBACK.region.slice(),
      givens: FALLBACK.givens.map(function (p) { return p.slice(); }),
      difficulty: "平稳",
      genMs: performance.now() - t0
    };
  }

  var cache = {};

  function puzzleFor(key, targetGivens) {
    if (!cache[key]) cache[key] = makePuzzle(key, targetGivens);
    return cache[key];
  }

  window.MeowEngine = {
    size: N,
    puzzleFor: puzzleFor,
    makePuzzle: makePuzzle,
    countSolutions: countSolutions
  };
})();
