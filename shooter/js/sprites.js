/* ============================================================
   Sprites — procedurally painted celestial bodies.
   Every body is rendered once to an offscreen canvas at 2x and
   reused, so the field can carry many bodies without cost.
   ============================================================ */

window.Sprites = (function () {
  "use strict";

  var TAU = Math.PI * 2;
  var cache = {};

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mix(hex, alpha) {
    return hex;
  }

  function drawRings(g, cx, cy, r, tilt, colors, mode) {
    var bands = [
      { rx: 1.92, ry: 0.4, w: 0.19 },
      { rx: 1.7, ry: 0.35, w: 0.055 },
      { rx: 2.14, ry: 0.46, w: 0.045 }
    ];
    g.save();
    g.translate(cx, cy);
    g.rotate(tilt);
    for (var i = 0; i < bands.length; i++) {
      var b = bands[i];
      g.beginPath();
      if (mode === "back") {
        g.ellipse(0, 0, r * b.rx, r * b.ry, 0, 0, TAU);
      } else {
        g.ellipse(0, 0, r * b.rx, r * b.ry, 0, 0.05, Math.PI - 0.05);
      }
      g.lineWidth = Math.max(1, r * b.w);
      g.strokeStyle = colors[i];
      g.stroke();
    }
    g.restore();
  }

  function paint(cfg) {
    var r = cfg.r;
    var rnd = mulberry32(cfg.seed || 7);
    var ringPad = cfg.rings ? r * 1.25 : 0;
    var size = Math.ceil((r + ringPad) * 2 + 6);
    var scaleFactor = 2;
    var canvas = document.createElement("canvas");
    canvas.width = size * scaleFactor;
    canvas.height = size * scaleFactor;
    var g = canvas.getContext("2d");
    g.scale(scaleFactor, scaleFactor);
    var cx = size / 2;
    var cy = size / 2;

    if (cfg.rings) {
      drawRings(g, cx, cy, r, -0.26, cfg.ringColors, "back");
    }

    if (cfg.atmosphere) {
      var glow = g.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.22);
      glow.addColorStop(0, cfg.atmosphere);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      g.beginPath();
      g.arc(cx, cy, r * 1.22, 0, TAU);
      g.fillStyle = glow;
      g.fill();
    }

    var body = g.createRadialGradient(
      cx - r * 0.38,
      cy - r * 0.44,
      r * 0.06,
      cx,
      cy,
      r * 1.04
    );
    body.addColorStop(0, cfg.light);
    body.addColorStop(0.52, cfg.mid);
    body.addColorStop(1, cfg.dark);
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fillStyle = body;
    g.fill();

    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.clip();

    if (cfg.bands) {
      for (var b = 0; b < 9; b++) {
        var by = cy - r + ((b + 0.5) / 9) * r * 2;
        var h = r * (0.05 + rnd() * 0.13);
        g.beginPath();
        g.ellipse(
          cx + (rnd() - 0.5) * r * 0.2,
          by,
          r * 1.1,
          h,
          0,
          0,
          TAU
        );
        g.fillStyle = b % 3 === 0 ? cfg.bandB : cfg.bandA;
        g.globalAlpha = 0.35 + rnd() * 0.35;
        g.fill();
      }
      g.globalAlpha = 1;
    }

    if (cfg.craters) {
      for (var c = 0; c < cfg.craters; c++) {
        var ang = rnd() * TAU;
        var dist = Math.sqrt(rnd()) * r * 0.88;
        var px = cx + Math.cos(ang) * dist;
        var py = cy + Math.sin(ang) * dist;
        var cr = r * (0.05 + rnd() * 0.17);
        g.beginPath();
        g.ellipse(px, py, cr, cr * (0.75 + rnd() * 0.35), rnd() * TAU, 0, TAU);
        g.fillStyle = "rgba(0,0,0,0.22)";
        g.fill();
        g.lineWidth = Math.max(0.6, cr * 0.16);
        g.strokeStyle = "rgba(255,255,255,0.13)";
        g.beginPath();
        g.arc(px, py, cr * 0.92, Math.PI * 1.05, Math.PI * 1.85);
        g.stroke();
      }
    }

    /* terminator — light falls from upper left */
    var shade = g.createRadialGradient(
      cx - r * 0.55,
      cy - r * 0.6,
      r * 0.1,
      cx - r * 0.1,
      cy - r * 0.05,
      r * 1.7
    );
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(0.55, "rgba(0,0,0,0.08)");
    shade.addColorStop(1, "rgba(0,0,0,0.72)");
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fillStyle = shade;
    g.fill();
    g.restore();

    /* rim light */
    g.beginPath();
    g.arc(cx, cy, r - 0.8, Math.PI * 0.72, Math.PI * 1.62);
    g.strokeStyle = cfg.rim;
    g.lineWidth = Math.max(1, r * 0.035);
    g.globalAlpha = 0.85;
    g.stroke();
    g.globalAlpha = 1;

    if (cfg.rings) {
      drawRings(g, cx, cy, r, -0.26, cfg.ringColors, "front");
    }

    return { img: canvas, r: r, size: size };
  }

  function build(key, cfg) {
    if (!cache[key]) {
      cache[key] = paint(cfg);
    }
    return cache[key];
  }

  var MOONS = [
    {
      key: "moon-stone",
      cfg: {
        r: 60, seed: 11, craters: 14,
        light: "#a9ab98", mid: "#5d6355", dark: "#20241f",
        rim: "#d6d2b4"
      }
    },
    {
      key: "moon-rust",
      cfg: {
        r: 60, seed: 29, craters: 16,
        light: "#c1926f", mid: "#74503c", dark: "#2a1d18",
        rim: "#e8bd93"
      }
    },
    {
      key: "moon-ice",
      cfg: {
        r: 60, seed: 43, craters: 10,
        light: "#b9cfd0", mid: "#5e7d80", dark: "#1d2c2f",
        rim: "#dff0ec"
      }
    },
    {
      key: "moon-basalt",
      cfg: {
        r: 60, seed: 57, craters: 18,
        light: "#8b887e", mid: "#4a4f4b", dark: "#141817",
        rim: "#b9b39c"
      }
    }
  ];

  var GIANT = {
    key: "giant",
    cfg: {
      r: 130, seed: 91, rings: true,
      bands: true,
      light: "#d9c193", mid: "#8d7f52", dark: "#2b3029",
      bandA: "rgba(198,154,82,0.35)",
      bandB: "rgba(90,173,163,0.22)",
      rim: "#f0d8a6",
      atmosphere: "rgba(198,154,82,0.18)",
      ringColors: [
        "rgba(198,154,82,0.42)",
        "rgba(230,193,136,0.5)",
        "rgba(90,173,163,0.28)"
      ]
    }
  };

  function moon(variant) {
    var m = MOONS[variant % MOONS.length];
    return build(m.key, m.cfg);
  }

  function giant() {
    return build(GIANT.key, GIANT.cfg);
  }

  return {
    moon: moon,
    giant: giant,
    count: MOONS.length
  };
})();
