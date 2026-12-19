/* ============================================================================
 * ChessPulse (برق الشطرنج) — High-Speed Computer Vision Module (js/vision.js)
 * Features:
 *  - Precomputed Uint8Array(400) silhouette bitmasks (6-8x faster template IoU)
 *  - Strict quad convexity, bounds-clamping & per-rank checkerboard validation
 *    (eliminates off-board arrows and UI-bar drift)
 *  - Live quad tracking + user quad lock + <1ms 64-square pixel-diff signature
 *  - Smart legal Move-Transition Snapping for near-zero-error Bullet/Blitz live play
 *  - Fast detectBoardFast (320px) for live mode & full ensemble for still photos
 *  - Works in both Browser (window.ChessVision) and Node.js (module.exports)
 * ============================================================================ */
(function (root) {
  "use strict";

  var FILES = "abcdefgh";

  /* ---------------- Piece Silhouette Templates (20x20) ---------------- */
  var TEMPLATES_A_W = {
    k: ".........##........./........####......../.........##........./........####......../...######..######.../..#######..#######../.##.###.####.###.##./##.#####.##.#####.##/####################/####################/####################/##.##############.##/.##.####.##.####.##./..#################./...###############../....#.########.##.../...##############.../...##############.../...##.########.##.../....#############...",
    q: ".........##........./....###.####.###..../....###..##..####.../....##...##...##..../###..##..##..##..###/###..##..##..##..###/.##..##..##..##..##./..#..##..##..##.##../..##.###.##.##..##../...#.###.##.##.##.../...##.##.##.##.##.../...##############.../....############..../....############..../....#..........#..../....############..../....############..../....############..../....#..........#..../....############....",
    r: "#####..#####...#####/#####..######..#####/..################../..###..........###../..################../...##############.../....#############.../....#############.../....#############.../....#############.../....#############.../....#############.../....#############.../....#############.../...##############.../..################../..#..............#../.##################./####################/####################",
    b: "........####......../.......######......./......#######......./.......######......./......########....../....############..../....#####..#####..../...##..........##.../...#####...######.../....#####..#####..../.....##########...../......########....../.....##########...../.....##########...../.....#########....../.....##########...../...#############..../..###############.../.#################../###################.",
    n: "........##........../....#...###........./...###..###........./....#######........./....#########......./...########.##....../..##.##########...../..##############..../.#############.##.../.##############.#.../.#################../.###############.#../##.#############.##./#######.#########.#./.#####.##########.#./.....############.#./....#############.##/...##############.##/...##############..#/..#################.",
    p: "........####......../.......######......./.......######......./........####......../.......######......./......########....../.....##########...../.....##########...../.....##########...../.....##########...../......########....../....############..../...##############.../..################../.##################./.##################./####################/####################/####################/####################"
  };

  var TEMPLATES_A_B = {
    k: ".........##........./........####......../.........##........./........####......../...##...##.#...##.../.##################./##..##########.#..##/##.####.####.####.##/##.#################/##.#####.##.#####.##/.##.#######.#######./..######.##.####.#../...##.########.##.../....#############.../....#############.../...##############.../...#####....#####.../...##############.../...##############.../....############....",
    q: ".........##........./....###.#.##.###..../....#.#.####.###..../###.###..##..###.###/#.##.##..##..##.#.##/###..##..##..##..###/..#...#..##..#...#../...#..#..##.##..#.../...##.##.##.##.##.../...##.##.##.##.##.../....############..../....############..../....############..../.....##########...../.....###########..../.....###########..../.....###########..../....############..../.....##########...../......########......",
    r: "..####.######.####../..################../..################../..################../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../...##############.../..################../####################/####################",
    b: ".........##........./........####......../.........##........./........####......../......########....../.....####.#####...../.....###....###...../....#####.######..../....############..../....############..../.....####.#####...../.....##########...../......########....../......########....../.....##########...../......########....../.......######......./####################/####################/#..................#",
    n: "........##........../.....##.###........./.....######........./.....########......./....##########....../...#############..../...##..##########.../...##############.../..#############.##../.#################../.###############.##./###.############.##./########..######.##./.#####...#######..##/.####...########..##/.......#########..##/......##########..##/......##########..##/.....###############/.....###############",
    p: ".......######......./.......######......./.......######......./.......######......./......########....../.....##########...../....############..../....############..../....############..../.....##########...../......########....../....############..../...##############.../..################../.##.###############./.#.#################/##.#################/##.#################/####################/####################"
  };

  var TEMPLATES_LICHESS = {
    k: ".........##........./........####......../.........##........./........####......../.....##########...../..################../.##################./####################/####################/.##################./..################../...##############.../....############..../....############..../...##############.../...##############.../..################../..################../...##############.../....############....",
    q: "..#.....####.....#../..##...######...##../###.#..######..#.###/####.##.####.##.####/.###################/..################../..################../...##############.../....############..../....############..../....############..../....############..../...##############.../..################../..################../..################../.##################./..################../...##############.../....############....",
    r: "####..########..####/####..########..####/####################/.##################./...##############.../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../...##############.../..################../.##################./####################/####################/####################",
    b: ".........##........./........####......../.......######......./......########....../.....##########...../....############..../....############..../....############..../.....##########...../......########....../......########....../.....##########...../.....##########...../....############..../...##############.../..################../.##################./####################/####################/.##################.",
    n: ".......####........./.....########......./....###########...../...#############..../..###############.../..################../.#################/###################./########.##########./#####....##########./.##......##########./.........##########./........###########./.......############./......#############./.....##############./....###############./...################./..##################/..##################",
    p: "........####......../.......######......./......########....../......########....../.......######......./........####......../......########....../.....##########...../.....##########...../......########....../......########....../.....##########...../....############..../...##############.../..################../.##################./####################/####################/####################/####################"
  };

  function flipRowsH(rows) {
    return rows.map(function (r) { return r.split("").reverse().join(""); });
  }

  function rowsToMask(rows) {
    var m = new Uint8Array(400);
    var ones = 0;
    for (var y = 0; y < 20 && y < rows.length; y++) {
      var row = rows[y] || "";
      for (var x = 0; x < 20 && x < row.length; x++) {
        if (row.charCodeAt(x) === 35) { // '#'
          m[y * 20 + x] = 1;
          ones++;
        }
      }
    }
    return { mask: m, ones: ones };
  }

  var TEMPLATE_MASKS = {};
  ["k", "q", "r", "b", "n", "p"].forEach(function (t) {
    var rowsList = [
      TEMPLATES_A_W[t].split("/"),
      TEMPLATES_A_B[t].split("/"),
      TEMPLATES_LICHESS[t].split("/")
    ];
    if (t === "n") {
      rowsList.push(flipRowsH(rowsList[0]));
      rowsList.push(flipRowsH(rowsList[1]));
      rowsList.push(flipRowsH(rowsList[2]));
    }
    TEMPLATE_MASKS[t] = rowsList.map(rowsToMask);
  });

  var SIZE_PRIOR = {
    p: { h: 0.68, w: 0.55 },
    n: { h: 0.84, w: 0.66 },
    b: { h: 0.84, w: 0.60 },
    r: { h: 0.76, w: 0.62 },
    q: { h: 0.90, w: 0.78 },
    k: { h: 0.90, w: 0.72 }
  };

  /* ---------------- Basic Image, Color & Geometry Utilities ---------------- */
  function pxAt(img, x, y) {
    x = x < 0 ? 0 : x >= img.width ? img.width - 1 : x | 0;
    y = y < 0 ? 0 : y >= img.height ? img.height - 1 : y | 0;
    var i = (y * img.width + x) * 4;
    var d = img.data;
    return [d[i], d[i + 1], d[i + 2]];
  }

  function sampleImg(img, x, y) {
    x = Math.max(0, Math.min(img.width - 1.001, x));
    y = Math.max(0, Math.min(img.height - 1.001, y));
    var x0 = x | 0, y0 = y | 0;
    var fx = x - x0, fy = y - y0;
    var d = img.data, W = img.width;
    var i00 = (y0 * W + x0) * 4;
    var i10 = i00 + 4;
    var i01 = i00 + W * 4;
    var i11 = i01 + 4;
    var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
    return [
      d[i00] * w00 + d[i10] * w10 + d[i01] * w01 + d[i11] * w11,
      d[i00 + 1] * w00 + d[i10 + 1] * w10 + d[i01 + 1] * w01 + d[i11 + 1] * w11,
      d[i00 + 2] * w00 + d[i10 + 2] * w10 + d[i01 + 2] * w01 + d[i11 + 2] * w11
    ];
  }

  function colorDist(a, b) {
    var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }

  function luma(c) {
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  }

  function quadFromBox(b) {
    return [
      { x: b.x, y: b.y },
      { x: b.x + b.w, y: b.y },
      { x: b.x + b.w, y: b.y + b.h },
      { x: b.x, y: b.y + b.h }
    ];
  }

  function quadBounds(q) {
    var xs = [q[0].x, q[1].x, q[2].x, q[3].x];
    var ys = [q[0].y, q[1].y, q[2].y, q[3].y];
    var x = Math.min.apply(null, xs);
    var y = Math.min.apply(null, ys);
    return { x: x, y: y, w: Math.max.apply(null, xs) - x, h: Math.max.apply(null, ys) - y };
  }

  function cloneQuad(q) {
    return [
      { x: q[0].x, y: q[0].y },
      { x: q[1].x, y: q[1].y },
      { x: q[2].x, y: q[2].y },
      { x: q[3].x, y: q[3].y }
    ];
  }

  function clampQuad(q, W, H) {
    return q.map(function (p) {
      return {
        x: Math.max(0, Math.min(W - 1, p.x)),
        y: Math.max(0, Math.min(H - 1, p.y))
      };
    });
  }

  function distPt(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // Strict geometric sanity check: prevents folded, off-screen, or wildly skewed quads
  function isValidQuad(q, W, H) {
    if (!q || q.length !== 4) return false;
    var margin = Math.min(W, H) * 0.04;
    for (var i = 0; i < 4; i++) {
      if (!isFinite(q[i].x) || !isFinite(q[i].y)) return false;
      if (q[i].x < -margin || q[i].x > W + margin || q[i].y < -margin || q[i].y > H + margin) return false;
    }
    // Convexity check: all 4 cross products must be strictly positive (clockwise in image coords)
    for (var j = 0; j < 4; j++) {
      var p0 = q[j], p1 = q[(j + 1) & 3], p2 = q[(j + 2) & 3];
      var cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
      if (cross <= 1) return false;
    }
    var top = distPt(q[0], q[1]), right = distPt(q[1], q[2]);
    var bot = distPt(q[2], q[3]), left = distPt(q[3], q[0]);
    var minDim = Math.min(W, H);
    var minSide = Math.min(top, right, bot, left);
    if (minSide < minDim * 0.24) return false;
    var hRatio = top / Math.max(1, bot);
    var vRatio = left / Math.max(1, right);
    var aspect = ((top + bot) * 0.5) / Math.max(1, (left + right) * 0.5);
    if (hRatio < 0.62 || hRatio > 1.60 || vRatio < 0.62 || vRatio > 1.60) return false;
    if (aspect < 0.68 || aspect > 1.48) return false;
    return true;
  }

  /* ---------------- Projective Homography ---------------- */
  function computeHomography(q) {
    var x0 = q[0].x, y0 = q[0].y;
    var x1 = q[1].x, y1 = q[1].y;
    var x2 = q[2].x, y2 = q[2].y;
    var x3 = q[3].x, y3 = q[3].y;

    var dx1 = x1 - x2, dy1 = y1 - y2;
    var dx2 = x3 - x2, dy2 = y3 - y2;
    var sx = x0 - x1 + x2 - x3;
    var sy = y0 - y1 + y2 - y3;

    var denom = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(denom) < 1e-8) {
      return { a: x1 - x0, b: x3 - x0, c: x0, d: y1 - y0, e: y3 - y0, f: y0, g: 0, h: 0 };
    }
    var g = (sx * dy2 - dx2 * sy) / denom;
    var h = (dx1 * sy - sx * dy1) / denom;
    return {
      a: x1 - x0 + g * x1, b: x3 - x0 + h * x3, c: x0,
      d: y1 - y0 + g * y1, e: y3 - y0 + h * y3, f: y0,
      g: g, h: h
    };
  }

  function applyHomography(H, u, v) {
    var w = H.g * u + H.h * v + 1;
    if (Math.abs(w) < 1e-8) w = 1;
    return {
      x: (H.a * u + H.b * v + H.c) / w,
      y: (H.d * u + H.e * v + H.f) / w
    };
  }

  function quadPoint(q, u, v) {
    var H = q._H || (q._H = computeHomography(q));
    return applyHomography(H, u, v);
  }

  /* ---------------- Downscale & Board Scoring ---------------- */
  function downscaleImg(img, maxDim) {
    var scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    if (scale >= 1) return { img: img, scale: 1 };
    var w = Math.max(1, Math.round(img.width * scale));
    var h = Math.max(1, Math.round(img.height * scale));
    var data = new Uint8ClampedArray(w * h * 4);
    var src = img.data, sw = img.width, sh = img.height, invS = 1 / scale;
    for (var y = 0; y < h; y++) {
      var sy = Math.min(sh - 1, (y * invS) | 0) * sw;
      var dy = y * w;
      for (var x = 0; x < w; x++) {
        var sx = Math.min(sw - 1, (x * invS) | 0);
        var si = (sy + sx) * 4;
        var di = (dy + x) * 4;
        data[di] = src[si];
        data[di + 1] = src[si + 1];
        data[di + 2] = src[si + 2];
        data[di + 3] = 255;
      }
    }
    return { img: { data: data, width: w, height: h }, scale: scale };
  }

  function medianColor(list) {
    var len = list.length;
    if (len === 1) return list[0];
    if (len === 2) return [(list[0][0] + list[1][0]) * 0.5, (list[0][1] + list[1][1]) * 0.5, (list[0][2] + list[1][2]) * 0.5];
    var out = [0, 0, 0];
    for (var ch = 0; ch < 3; ch++) {
      var vals = new Float32Array(len);
      for (var i = 0; i < len; i++) vals[i] = list[i][ch];
      vals.sort();
      out[ch] = vals[len >> 1];
    }
    return out;
  }

  function boardScoreQuad(img, q, fast) {
    var H = computeHomography(q);
    var samples = [[], []];
    var cells = new Float32Array(64 * 3);
    var offs = fast
      ? [[0.11, 0.11], [0.89, 0.89]]
      : [[0.10, 0.10], [0.90, 0.10], [0.10, 0.90], [0.90, 0.90]];
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var cellSamples = [];
        for (var k = 0; k < offs.length; k++) {
          var p = applyHomography(H, (c + offs[k][0]) / 8, (r + offs[k][1]) / 8);
          var col = pxAt(img, p.x, p.y);
          cellSamples.push(col);
          samples[(r + c) & 1].push(col);
        }
        var med = medianColor(cellSamples);
        var idx = (r * 8 + c) * 3;
        cells[idx] = med[0];
        cells[idx + 1] = med[1];
        cells[idx + 2] = med[2];
      }
    }
    var mean = [medianColor(samples[0]), medianColor(samples[1])];
    var sep = colorDist(mean[0], mean[1]);
    var devs = new Float32Array(64);
    var topRowDev = 0, botRowDev = 0;
    for (var j = 0; j < 64; j++) {
      var rIdx = j >> 3, cIdx = j & 7;
      var m = mean[(rIdx + cIdx) & 1];
      var dr = cells[j * 3] - m[0];
      var dg = cells[j * 3 + 1] - m[1];
      var db = cells[j * 3 + 2] - m[2];
      var dv = Math.sqrt(dr * dr + dg * dg + db * db);
      devs[j] = dv;
      if (rIdx === 0) topRowDev += dv;
      if (rIdx === 7) botRowDev += dv;
    }
    topRowDev /= 8;
    botRowDev /= 8;
    devs.sort();
    var dev = 0, keep = 48;
    for (var dj = 0; dj < keep; dj++) dev += devs[dj];
    dev /= keep;

    // Penalize if the top or bottom rank is actually a solid UI bar outside the board!
    var borderRowPen = 0;
    if (sep > 10) {
      if (topRowDev > sep * 0.55) borderRowPen += (topRowDev - sep * 0.55) * 1.4;
      if (botRowDev > sep * 0.55) borderRowPen += (botRowDev - sep * 0.55) * 1.4;
    }

    // Edge penalty: checker pattern must terminate at the 4 borders
    var edgePen = 0, edgeN = 0;
    function outside(u, v, par) {
      var p = applyHomography(H, u, v);
      if (p.x < 0 || p.y < 0 || p.x >= img.width || p.y >= img.height) return;
      var col = pxAt(img, p.x, p.y);
      var dExp = colorDist(col, mean[par]);
      var dOther = colorDist(col, mean[1 - par]);
      edgeN++;
      if (dExp < sep * 0.5 && dExp < dOther) {
        edgePen += 1 - dExp / (sep * 0.5);
      }
    }
    for (var i2 = 0; i2 < 8; i2++) {
      var mid = (i2 + 0.5) / 8;
      outside(-0.5 / 8, mid, (i2 + 1) & 1);
      outside(1 + 0.5 / 8, mid, i2 & 1);
      outside(mid, -0.5 / 8, (i2 + 1) & 1);
      outside(mid, 1 + 0.5 / 8, i2 & 1);
    }
    var edge = edgeN ? edgePen / edgeN : 0;
    return {
      score: sep - 1.15 * dev - edge * sep * 0.9 - borderRowPen,
      sep: sep,
      dev: dev,
      mean: mean
    };
  }

  function boardScore(img, x, y, size, sizeH) {
    return boardScoreQuad(img, quadFromBox({ x: x, y: y, w: size, h: sizeH || size }), false);
  }

  function gridLineScore(img, q, fast) {
    var H = computeHomography(q), tot = 0, n = 0, off = 0.035 / 8;
    var steps = fast ? 16 : 32;
    for (var k = 0; k <= 8; k++) {
      for (var ti = 0; ti <= steps; ti++) {
        var t = ti / steps;
        var a = applyHomography(H, k / 8 - off, t), b = applyHomography(H, k / 8 + off, t);
        tot += colorDist(pxAt(img, a.x, a.y), pxAt(img, b.x, b.y)); n++;
        var c = applyHomography(H, t, k / 8 - off), d = applyHomography(H, t, k / 8 + off);
        tot += colorDist(pxAt(img, c.x, c.y), pxAt(img, d.x, d.y)); n++;
      }
    }
    return n ? tot / n : 0;
  }

  function quadAlignScore(img, q, fast) {
    return boardScoreQuad(img, q, fast).score + gridLineScore(img, q, fast) * 0.45;
  }

  function refineQuad(img, q, fast) {
    var b = quadBounds(q);
    var cell = Math.max(b.w, b.h) / 8;
    var origin = cloneQuad(q);
    var best = cloneQuad(q);
    var W = img.width, H = img.height;
    function penalised(cand) {
      if (!isValidQuad(cand, W, H)) return -1e9;
      var disp = 0;
      for (var i = 0; i < 4; i++) {
        disp += Math.hypot(cand[i].x - origin[i].x, cand[i].y - origin[i].y);
      }
      return quadAlignScore(img, cand, fast) - (disp / 4 / cell) * 22;
    }
    var bestScore = penalised(best);
    var fracs = fast ? [0.08, 0.03] : [0.12, 0.06, 0.03, 0.015];
    var maxGuard = fast ? 3 : 5;
    for (var fi = 0; fi < fracs.length; fi++) {
      var step = cell * fracs[fi];
      var improved = true, guard = 0;
      while (improved && guard++ < maxGuard) {
        improved = false;
        for (var ci = 0; ci < 4; ci++) {
          var dirs = fast
            ? [[step, 0], [-step, 0], [0, step], [0, -step]]
            : [[step, 0], [-step, 0], [0, step], [0, -step],
               [step, step], [step, -step], [-step, step], [-step, -step]];
          for (var di = 0; di < dirs.length; di++) {
            var cand = cloneQuad(best);
            cand[ci].x += dirs[di][0];
            cand[ci].y += dirs[di][1];
            if (Math.abs(cand[ci].x - origin[ci].x) > cell * 0.32 ||
                Math.abs(cand[ci].y - origin[ci].y) > cell * 0.32) continue;
            var sc = penalised(cand);
            if (sc > bestScore + 0.02) {
              bestScore = sc;
              best = cand;
              improved = true;
            }
          }
        }
      }
    }
    return clampQuad(best, W, H);
  }

  var _dsCacheImg = null, _dsCache = null;
  function refineQuadFull(img, q, fast) {
    var ds = _dsCacheImg === img ? _dsCache : (_dsCacheImg = img, _dsCache = downscaleImg(img, fast ? 320 : 420));
    var scaled = q.map(function (p) { return { x: p.x * ds.scale, y: p.y * ds.scale }; });
    var refined = refineQuad(ds.img, scaled, fast);
    var inv = 1 / ds.scale;
    return clampQuad(refined.map(function (p) { return { x: p.x * inv, y: p.y * inv }; }), img.width, img.height);
  }

  function axisCandidates(proj, dim, minCell, maxCell, fast) {
    var cands = [];
    var cellStep = fast ? 1.25 : 0.85;
    var startStep = fast ? 2.0 : 1.5;
    for (var cell = minCell; cell <= maxCell; cell += cellStep) {
      var size = cell * 8;
      for (var start = 0; start + size <= dim + 1; start += startStep) {
        var score = 0;
        for (var k = 0; k <= 8; k++) {
          var idx = Math.round(start + k * cell);
          if (idx >= 0 && idx < dim) score += proj[idx];
        }
        cands.push({ start: start, cell: cell, score: score * Math.pow(cell, 0.35) });
      }
    }
    cands.sort(function (a, b) { return b.score - a.score; });
    var picked = [], maxPick = fast ? 8 : 12;
    for (var i = 0; i < cands.length && picked.length < maxPick; i++) {
      var c = cands[i], dup = false;
      for (var j = 0; j < picked.length; j++) {
        if (Math.abs(picked[j].start - c.start) < c.cell * 0.45 &&
            Math.abs(picked[j].cell - c.cell) < c.cell * 0.09) {
          dup = true; break;
        }
      }
      if (!dup) picked.push(c);
    }
    return picked;
  }

  function snapQuadToGrid(img, q) {
    var b = quadBounds(q);
    var W = img.width, H = img.height;
    var cellX = b.w / 8, cellY = b.h / 8;
    var best = cloneQuad(q);
    var bestSc = quadAlignScore(img, best, true);
    var steps = [Math.max(1, cellX * 0.045), Math.max(1, cellX * 0.02), 1];
    for (var si = 0; si < steps.length; si++) {
      var st = steps[si];
      // Shift entire quad (x, y) and adjust width/height slightly at full resolution
      var deltas = [
        [st, 0, st, 0], [-st, 0, -st, 0], [0, st, 0, st], [0, -st, 0, -st],
        [st, 0, 0, 0], [-st, 0, 0, 0], [0, 0, st, 0], [0, 0, -st, 0],
        [0, st, 0, 0], [0, -st, 0, 0], [0, 0, 0, st], [0, 0, 0, -st]
      ];
      for (var di = 0; di < deltas.length; di++) {
        var dl = deltas[di];
        var cand = [
          { x: best[0].x + dl[0], y: best[0].y + dl[1] },
          { x: best[1].x + dl[2], y: best[1].y + dl[1] },
          { x: best[2].x + dl[2], y: best[2].y + dl[3] },
          { x: best[3].x + dl[0], y: best[3].y + dl[3] }
        ];
        if (!isValidQuad(cand, W, H)) continue;
        var sc = quadAlignScore(img, cand, true);
        if (sc > bestSc + 0.05) { bestSc = sc; best = cand; }
      }
    }
    return clampQuad(best, W, H);
  }

  function detectBoard(fullImg, fast) {
    var ds = downscaleImg(fullImg, fast ? 300 : 420), img = ds.img;
    var W = img.width, H = img.height, minDim = Math.min(W, H), d = img.data;
    var colProj = new Float32Array(W), rowProj = new Float32Array(H);
    for (var y = 1; y < H - 1; y++) {
      var rowOff = y * W;
      for (var x = 1; x < W - 1; x++) {
        var i = (rowOff + x) * 4;
        var gx = Math.abs(d[i + 4] - d[i - 4]) + Math.abs(d[i + 5] - d[i - 3]) + Math.abs(d[i + 6] - d[i - 2]);
        var gy = Math.abs(d[i + W * 4] - d[i - W * 4]) + Math.abs(d[i + W * 4 + 1] - d[i - W * 4 + 1]) + Math.abs(d[i + W * 4 + 2] - d[i - W * 4 + 2]);
        colProj[x] += gx; rowProj[y] += gy;
      }
    }
    var minCell = minDim * 0.38 / 8;
    var xs = axisCandidates(colProj, W, minCell, W / 8, fast);
    var ys = axisCandidates(rowProj, H, minCell, H / 8, fast);
    var best = null, combos = [];
    xs.forEach(function (cx) {
      ys.forEach(function (cy) {
        var ratio = cx.cell / cy.cell;
        if (ratio < 0.76 || ratio > 1.32) return;
        var bw = cx.cell * 8, bh = cy.cell * 8;
        var qBox = quadFromBox({ x: cx.start, y: cy.start, w: bw, h: bh });
        var sc = boardScoreQuad(img, qBox, fast);
        var total = sc.score + Math.min(bw, bh) / minDim * 7;
        combos.push({ x: cx.start, y: cy.start, w: bw, h: bh, total: total, sep: sc.sep, dev: sc.dev });
        if (!best || total > best.total) {
          best = { x: cx.start, y: cy.start, w: bw, h: bh, total: total, sep: sc.sep, dev: sc.dev };
        }
      });
    });

    combos.forEach(function (cb) {
      cb.align = quadAlignScore(img, quadFromBox(cb), fast) + Math.min(cb.w, cb.h) / minDim * 7;
    });
    combos.sort(function (a, b) { return b.align - a.align; });

    var refinedBest = null, tried = [], maxTry = fast ? 5 : 14;
    for (var ci3 = 0; ci3 < combos.length && tried.length < maxTry; ci3++) {
      var cb = combos[ci3], dup3 = false;
      for (var tj = 0; tj < tried.length; tj++) {
        if (Math.abs(tried[tj].x - cb.x) < cb.w * 0.14 &&
            Math.abs(tried[tj].y - cb.y) < cb.h * 0.14 &&
            Math.abs(tried[tj].w - cb.w) < cb.w * 0.10 &&
            Math.abs(tried[tj].h - cb.h) < cb.h * 0.10) { dup3 = true; break; }
      }
      if (dup3) continue;
      tried.push(cb);
      var rq = refineQuad(img, quadFromBox(cb), fast);
      var rbs = boardScoreQuad(img, rq, fast);
      if (rbs.sep < 18 || rbs.dev > rbs.sep * 0.72) continue;
      var rb = quadBounds(rq);
      var rTotal = quadAlignScore(img, rq, fast) + Math.min(rb.w, rb.h) / minDim * 7;
      if (!refinedBest || rTotal > refinedBest.total) {
        refinedBest = { x: rb.x, y: rb.y, w: rb.w, h: rb.h, quad: rq, total: rTotal, sep: rbs.sep, dev: rbs.dev };
      }
    }
    if (refinedBest) best = refinedBest;

    if (!best || best.sep < 20 || best.dev > best.sep * 0.68) {
      var coarse = Math.max(4, minDim / (fast ? 34 : 50));
      var aspects = fast ? [0.90, 1, 1.11] : [0.84, 0.92, 1, 1.09, 1.18];
      for (var size2 = minDim * 0.42; size2 <= minDim; size2 += coarse * 1.8) {
        var pstep = Math.max(4, size2 / (fast ? 16 : 22));
        for (var ai = 0; ai < aspects.length; ai++) {
          var bw2 = size2 * aspects[ai], bh2 = size2 / aspects[ai];
          for (var y2 = 0; y2 + bh2 <= H + 2; y2 += pstep) {
            for (var x2 = 0; x2 + bw2 <= W + 2; x2 += pstep) {
              var sc2 = boardScoreQuad(img, quadFromBox({ x: x2, y: y2, w: bw2, h: bh2 }), true);
              var tot2 = sc2.score + size2 / minDim * 7;
              if (!best || tot2 > best.total) {
                best = { x: x2, y: y2, w: bw2, h: bh2, total: tot2, sep: sc2.sep, dev: sc2.dev };
              }
            }
          }
        }
      }
    }
    if (!best || best.sep < 18 || best.dev > best.sep * 0.72) return null;
    var finalQuad = best.quad || refineQuad(img, quadFromBox(best), fast);
    var inv = 1 / ds.scale;
    var scaledQuad = clampQuad(
      finalQuad.map(function (pt) { return { x: pt.x * inv, y: pt.y * inv }; }),
      fullImg.width, fullImg.height
    );
    if (!isValidQuad(scaledQuad, fullImg.width, fullImg.height)) return null;
    scaledQuad = snapQuadToGrid(fullImg, scaledQuad);
    var fb = quadBounds(scaledQuad);
    return { x: fb.x, y: fb.y, w: fb.w, h: fb.h, quad: scaledQuad, found: true };
  }

  /* ---------------- Fast 64-Square Pixel Signature (for Live Diff) ---------------- */
  function boardSignature(img, quad) {
    var H = computeHomography(quad);
    var sig = new Float32Array(64 * 3);
    var offs = [[0.35, 0.35], [0.65, 0.35], [0.50, 0.50], [0.35, 0.65], [0.65, 0.65]];
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var sr = 0, sg = 0, sb = 0;
        for (var k = 0; k < 5; k++) {
          var p = applyHomography(H, (c + offs[k][0]) / 8, (r + offs[k][1]) / 8);
          var col = pxAt(img, p.x, p.y);
          sr += col[0]; sg += col[1]; sb += col[2];
        }
        var idx = (r * 8 + c) * 3;
        sig[idx] = sr * 0.2;
        sig[idx + 1] = sg * 0.2;
        sig[idx + 2] = sb * 0.2;
      }
    }
    return sig;
  }

  function diffSignatures(sigA, sigB, orient) {
    if (!sigA || !sigB || sigA.length !== sigB.length) return { changed: [], maxDiff: 999 };
    var changed = [], maxDiff = 0;
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var idx = (r * 8 + c) * 3;
        var dr = sigA[idx] - sigB[idx];
        var dg = sigA[idx + 1] - sigB[idx + 1];
        var db = sigA[idx + 2] - sigB[idx + 2];
        var d = Math.sqrt(dr * dr + dg * dg + db * db);
        if (d > maxDiff) maxDiff = d;
        if (d > 16) {
          var file = orient === "w" ? c : 7 - c;
          var rank = orient === "w" ? 8 - r : r + 1;
          changed.push({ r: r, c: c, sq: FILES[file] + rank, diff: d });
        }
      }
    }
    return { changed: changed, maxDiff: maxDiff };
  }

  /* ---------------- Morphology Helpers ---------------- */
  function fillHoles(mask, N) {
    var outside = new Uint8Array(N * N);
    var stack = [];
    for (var i = 0; i < N; i++) {
      var border = [i, (N - 1) * N + i, i * N, i * N + (N - 1)];
      for (var b = 0; b < 4; b++) {
        var idx = border[b];
        if (!mask[idx] && !outside[idx]) { outside[idx] = 1; stack.push(idx); }
      }
    }
    while (stack.length) {
      var cur = stack.pop();
      var cx = cur % N, cy = (cur / N) | 0;
      if (cx + 1 < N && !mask[cur + 1] && !outside[cur + 1]) { outside[cur + 1] = 1; stack.push(cur + 1); }
      if (cx - 1 >= 0 && !mask[cur - 1] && !outside[cur - 1]) { outside[cur - 1] = 1; stack.push(cur - 1); }
      if (cy + 1 < N && !mask[cur + N] && !outside[cur + N]) { outside[cur + N] = 1; stack.push(cur + N); }
      if (cy - 1 >= 0 && !mask[cur - N] && !outside[cur - N]) { outside[cur - N] = 1; stack.push(cur - N); }
    }
    var out = new Uint8Array(N * N);
    for (var j = 0; j < N * N; j++) out[j] = outside[j] ? 0 : 1;
    return out;
  }

  function dilateMask(mask, N, radius) {
    var out = new Uint8Array(N * N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      if (!mask[y * N + x]) continue;
      for (var dy = -radius; dy <= radius; dy++) for (var dx = -radius; dx <= radius; dx++) {
        var xx = x + dx, yy = y + dy;
        if (xx >= 0 && xx < N && yy >= 0 && yy < N) out[yy * N + xx] = 1;
      }
    }
    return out;
  }

  function erodeMask(mask, N, radius) {
    var out = new Uint8Array(N * N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var ok = 1;
      for (var dy = -radius; dy <= radius && ok; dy++) for (var dx = -radius; dx <= radius; dx++) {
        var xx = x + dx, yy = y + dy;
        if (xx < 0 || xx >= N || yy < 0 || yy >= N || !mask[yy * N + xx]) { ok = 0; break; }
      }
      out[y * N + x] = ok;
    }
    return out;
  }

  function bestPieceComponent(mask, N) {
    var seen = new Uint8Array(N * N), best = null, bestScore = -1;
    for (var i = 0; i < N * N; i++) {
      if (!mask[i] || seen[i]) continue;
      var comp = [], stack = [i]; seen[i] = 1;
      var sx = 0, sy = 0, minX = N, maxX = -1, minY = N, maxY = -1;
      while (stack.length) {
        var cur = stack.pop(); comp.push(cur);
        var cx = cur % N, cy = (cur / N) | 0;
        sx += cx; sy += cy;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        if (cx + 1 < N && mask[cur + 1] && !seen[cur + 1]) { seen[cur + 1] = 1; stack.push(cur + 1); }
        if (cx - 1 >= 0 && mask[cur - 1] && !seen[cur - 1]) { seen[cur - 1] = 1; stack.push(cur - 1); }
        if (cy + 1 < N && mask[cur + N] && !seen[cur + N]) { seen[cur + N] = 1; stack.push(cur + N); }
        if (cy - 1 >= 0 && mask[cur - N] && !seen[cur - N]) { seen[cur - N] = 1; stack.push(cur - N); }
      }
      var mx = sx / comp.length / N, my = sy / comp.length / N;
      var centrality = 1 - Math.min(1, Math.abs(mx - 0.5) * 1.7 + Math.abs(my - 0.55) * 0.8);
      var score = comp.length * (0.35 + 0.65 * centrality);
      if (minX <= 2 || maxX >= N - 3) score *= 0.45;
      if (Math.abs(mx - 0.5) > 0.22) score *= 0.5;
      if (maxX - minX < N * 0.14 || maxY - minY < N * 0.24) score *= 0.25;
      if (score > bestScore) { bestScore = score; best = comp; }
    }
    var out = new Uint8Array(N * N);
    if (best) for (var j = 0; j < best.length; j++) out[best[j]] = 1;
    return out;
  }

  /* ---------------- Fast Cell Segmentation & Classification ---------------- */
  function classifyCell(sample, refColors, fast) {
    var borderPts = [
      sample(0.09, 0.09), sample(0.91, 0.09), sample(0.09, 0.91), sample(0.91, 0.91),
      sample(0.50, 0.07), sample(0.07, 0.50), sample(0.93, 0.50), sample(0.25, 0.08)
    ];
    var bg = borderPts[0], bestS = 1e18;
    for (var bi = 0; bi < borderPts.length; bi++) {
      var s = 0;
      for (var bj = 0; bj < borderPts.length; bj++) s += colorDist(borderPts[bi], borderPts[bj]);
      if (s < bestS) { bestS = s; bg = borderPts[bi]; }
    }
    if (refColors) {
      var refBg = null, refDist = 1e18;
      for (var ri2 = 0; ri2 < borderPts.length; ri2++) {
        var rd = Math.min(colorDist(borderPts[ri2], refColors[0]), colorDist(borderPts[ri2], refColors[1]));
        if (rd < refDist) { refDist = rd; refBg = borderPts[ri2]; }
      }
      var medoidDist = Math.min(colorDist(bg, refColors[0]), colorDist(bg, refColors[1]));
      if (refBg && refDist < 48 && medoidDist > 55) bg = refBg;
    }

    var highlighted = refColors &&
      Math.min(colorDist(bg, refColors[0]), colorDist(bg, refColors[1])) > 30;
    var topBg = medianColor([borderPts[0], borderPts[1], borderPts[4], borderPts[7]]);
    var botBg = medianColor([borderPts[2], borderPts[3]]);
    var useGradient = colorDist(topBg, botBg) > 14 && colorDist(topBg, botBg) < 95 &&
      (!refColors || colorDist(refColors[0], refColors[1]) < 95);
    function bgAt(fy) {
      if (!useGradient) return bg;
      var t = Math.max(0, Math.min(1, fy));
      return [
        topBg[0] + (botBg[0] - topBg[0]) * t,
        topBg[1] + (botBg[1] - topBg[1]) * t,
        topBg[2] + (botBg[2] - topBg[2]) * t
      ];
    }

    var N = fast ? 28 : 40;
    var NN = N * N;
    var mask = new Uint8Array(NN);
    var darkMask = new Uint8Array(NN);
    var brightMask = new Uint8Array(NN);
    var lums = new Float32Array(NN);
    var dists = new Float32Array(NN);
    var fgRaw = 0;

    for (var gy = 0; gy < N; gy++) {
      var fy = 0.03 + 0.94 * gy / (N - 1);
      var rowBg = bgAt(fy);
      var rowBgLum = luma(rowBg);
      for (var gx = 0; gx < N; gx++) {
        var fx = 0.07 + 0.86 * gx / (N - 1);
        var p = sample(fx, fy);
        var lm = luma(p);
        var idx = gy * N + gx;
        lums[idx] = lm;
        var dLocal = colorDist(p, rowBg);
        dists[idx] = dLocal;
        var isPiece;
        if (highlighted || !refColors) {
          isPiece = dLocal > 28 || Math.abs(lm - rowBgLum) > 26;
        } else {
          var dRef = Math.min(colorDist(p, refColors[0]), colorDist(p, refColors[1]));
          isPiece = (dLocal > 26 && dRef > 26) || dLocal > 44;
        }
        if (isPiece) { mask[idx] = 1; fgRaw++; }
        if (lm < 122 && dLocal > 22) darkMask[idx] = 1;
        if (lm > 166 && dLocal > 20) brightMask[idx] = 1;
      }
    }
    // Ultra-fast early reject for empty squares!
    if (fgRaw < NN * 0.025) return null;

    var rim = fast ? 1 : 2;
    for (var by = 0; by < N; by++) for (var bx = 0; bx < N; bx++) {
      if (bx < rim || bx >= N - rim || by < 1) {
        var bidx = by * N + bx;
        mask[bidx] = 0; darkMask[bidx] = 0; brightMask[bidx] = 0;
      }
    }

    mask = dilateMask(mask, N, 1);
    mask = bestPieceComponent(mask, N);

    (function () {
      var tot = 0, darkIn = 0, brightIn = 0, meanLum = 0;
      for (var i = 0; i < NN; i++) {
        if (!mask[i]) continue;
        tot++;
        meanLum += lums[i];
        if (darkMask[i]) darkIn++;
        if (brightMask[i]) brightIn++;
      }
      if (!tot) return;
      meanLum /= tot;
      var core = null;
      if (darkIn > tot * 0.22 && (darkIn > brightIn * 1.35 || (meanLum > 148 && darkIn > brightIn * 0.85))) core = darkMask;
      else if (brightIn > tot * 0.22 && brightIn > darkIn * 1.35 && meanLum < 130) core = brightMask;
      if (!core) return;
      var cm = bestPieceComponent(dilateMask(core, N, 1), N);
      var cn = 0;
      for (var j = 0; j < NN; j++) if (cm[j]) cn++;
      if (cn > NN * 0.03 && cn < tot * 0.92) mask = cm;
    })();

    var count = 0;
    for (var mi = 0; mi < NN; mi++) if (mask[mi]) count++;
    if (count / NN < 0.032 || count / NN > 0.84) return null;

    var filledMask = fillHoles(mask, N), filledCount = 0;
    for (var fi = 0; fi < NN; fi++) if (filledMask[fi]) filledCount++;
    if (filledCount <= count * 3.2) mask = filledMask;
    mask = erodeMask(mask, N, 1);
    mask = bestPieceComponent(mask, N);

    var spanMinX = N, spanMaxX = -1;
    for (var sy2 = 0; sy2 < N; sy2++) for (var sx2 = 0; sx2 < N; sx2++) {
      if (!mask[sy2 * N + sx2]) continue;
      if (sx2 < spanMinX) spanMinX = sx2;
      if (sx2 > spanMaxX) spanMaxX = sx2;
    }
    if (spanMaxX - spanMinX + 1 >= N * 0.95) {
      var openedMask = bestPieceComponent(erodeMask(mask, N, 1), N);
      var openedCount2 = 0;
      for (var oi2 = 0; oi2 < NN; oi2++) if (openedMask[oi2]) openedCount2++;
      if (openedCount2 > NN * 0.02) mask = dilateMask(openedMask, N, 1);
    }

    var upperMask = new Uint8Array(NN);
    var uLim = (N * 0.72) | 0;
    for (var uy = 0; uy < uLim; uy++) for (var ux = 0; ux < N; ux++) {
      upperMask[uy * N + ux] = mask[uy * N + ux];
    }
    var upperComp = bestPieceComponent(upperMask, N);
    var uMinX = N, uMaxX = -1;
    for (var uy2 = 0; uy2 < N; uy2++) for (var ux2 = 0; ux2 < N; ux2++) {
      if (!upperComp[uy2 * N + ux2]) continue;
      if (ux2 < uMinX) uMinX = ux2;
      if (ux2 > uMaxX) uMaxX = ux2;
    }
    if (uMaxX >= 0) {
      for (var cy3 = 0; cy3 < N; cy3++) for (var cx3 = 0; cx3 < N; cx3++) {
        if (cx3 < uMinX - 2 || cx3 > uMaxX + 2) mask[cy3 * N + cx3] = 0;
      }
      mask = bestPieceComponent(mask, N);
    }

    var minX = N, maxX = -1, minY = N, maxY = -1;
    var interiorLums = [], lumSum = 0, filled = 0;
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        if (!mask[y * N + x]) continue;
        filled++;
        var lv = lums[y * N + x];
        lumSum += lv;
        if (x > 0 && x < N - 1 && y > 0 && y < N - 1 &&
            mask[y * N + x - 1] && mask[y * N + x + 1] &&
            mask[(y - 1) * N + x] && mask[(y + 1) * N + x]) {
          interiorLums.push(lv);
        }
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return null;
    if (maxX - minX + 1 > N * 0.94 && maxY - minY + 1 > N * 0.94 &&
        filled / ((maxX - minX + 1) * (maxY - minY + 1)) < 0.40) return null;

    var wFrac = (maxX - minX + 1) / N * 0.86;
    var hFrac = (maxY - minY + 1) / N * 0.94;
    if (hFrac < 0.28 || wFrac < 0.19) return null;

    var coreLums = [];
    for (var ci = 0; ci < NN; ci++) {
      if (mask[ci] && dists[ci] > 38) coreLums.push(lums[ci]);
    }
    var brightScore = lumSum / filled;
    if (coreLums.length >= 10) {
      coreLums.sort(function (a, b) { return a - b; });
      brightScore = coreLums[Math.floor(coreLums.length * 0.50)];
    } else if (interiorLums.length >= 5) {
      interiorLums.sort(function (a, b) { return a - b; });
      var q75 = interiorLums[Math.floor(interiorLums.length * 0.72)];
      var q50 = interiorLums[Math.floor(interiorLums.length * 0.50)];
      brightScore = q75 * 0.65 + q50 * 0.35;
    }

    // Normalize silhouette to flat Uint8Array(400) for fast IoU
    var binGrid = new Uint8Array(400);
    var gridOnes = 0;
    var bw = maxX - minX + 1, bh = maxY - minY + 1;
    for (var ty = 0; ty < 20; ty++) {
      var sy0 = Math.floor(minY + bh * ty / 20);
      var sy1 = Math.min(N, Math.ceil(minY + bh * (ty + 1) / 20));
      for (var tx = 0; tx < 20; tx++) {
        var sx0 = Math.floor(minX + bw * tx / 20);
        var sx1 = Math.min(N, Math.ceil(minX + bw * (tx + 1) / 20));
        var hit = 0, tot = 0;
        for (var yy = sy0; yy < sy1; yy++) {
          for (var xx = sx0; xx < sx1; xx++) {
            tot++;
            if (mask[yy * N + xx]) hit++;
          }
        }
        if (tot && hit / tot > 0.3) {
          binGrid[ty * 20 + tx] = 1;
          gridOnes++;
        }
      }
    }

    function rowFill(ry) {
      var n = 0, off = ry * 20;
      for (var x = 0; x < 20; x++) if (binGrid[off + x]) n++;
      return n / 20;
    }
    function rowSpan(ry) {
      var lo = 20, hi = -1, off = ry * 20;
      for (var x = 0; x < 20; x++) {
        if (binGrid[off + x]) { if (x < lo) lo = x; if (x > hi) hi = x; }
      }
      return hi < 0 ? 0 : (hi - lo + 1) / 20;
    }
    function transitions(ry) {
      var n = 0, prev = 0, off = ry * 20;
      for (var x = 0; x < 20; x++) {
        var on = binGrid[off + x];
        if (on !== prev) n++;
        prev = on;
      }
      return n;
    }

    var topFill = (rowFill(0) + rowFill(1) + rowFill(2)) / 3;
    var topSpan = Math.max(rowSpan(0), rowSpan(1), rowSpan(2));
    var topTrans = Math.max(transitions(1), transitions(2), transitions(3));
    var centerTop = 0, sideTop = 0;
    for (var fy2 = 0; fy2 < 4; fy2++) {
      for (var fx2 = 0; fx2 < 20; fx2++) {
        if (!binGrid[fy2 * 20 + fx2]) continue;
        if (fx2 >= 8 && fx2 <= 11) centerTop++; else sideTop++;
      }
    }
    var massL = 0, massR = 0;
    for (var ay = 0; ay < 13; ay++) {
      for (var ax = 0; ax < 20; ax++) {
        if (!binGrid[ay * 20 + ax]) continue;
        if (ax < 10) massL++; else massR++;
      }
    }
    var asym = Math.abs(massL - massR) / Math.max(1, massL + massR);
    var crownSpan = 0;
    for (var cy2 = 0; cy2 < 4; cy2++) crownSpan = Math.max(crownSpan, rowSpan(cy2));
    var bodySpan = 0;
    for (var by2 = 9; by2 < 16; by2++) bodySpan += rowSpan(by2) / 7;
    var crownFlare = crownSpan - bodySpan;
    var prof = [];
    for (var py = 0; py < 8; py++) prof.push(rowFill(py));

    var shifts = fast ? [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] : [
      [-1, -1], [0, -1], [1, -1],
      [-1, 0], [0, 0], [1, 0],
      [-1, 1], [0, 1], [1, 1]
    ];

    var scored = ["k", "q", "r", "b", "n", "p"].map(function (type) {
      var iou = 0;
      var tList = TEMPLATE_MASKS[type];
      for (var ti = 0; ti < tList.length; ti++) {
        var tMask = tList[ti].mask;
        var tOnes = tList[ti].ones;
        for (var si = 0; si < shifts.length; si++) {
          var shx = shifts[si][0], shy = shifts[si][1];
          var inter = 0;
          var yStart = shy < 0 ? -shy : 0, yEnd = shy > 0 ? 20 - shy : 20;
          var xStart = shx < 0 ? -shx : 0, xEnd = shx > 0 ? 20 - shx : 20;
          for (var gy2 = yStart; gy2 < yEnd; gy2++) {
            var gOff = gy2 * 20;
            var tOff = (gy2 + shy) * 20 + shx;
            for (var gx2 = xStart; gx2 < xEnd; gx2++) {
              if (binGrid[gOff + gx2] & tMask[tOff + gx2]) inter++;
            }
          }
          var union = gridOnes + tOnes - inter;
          var sc = union ? inter / union : 0;
          if (sc > iou) iou = sc;
        }
      }
      // Use aspect ratio (w/h) instead of absolute hFrac so smaller fonts/zoomed boards aren't biased toward pawns!
      var pr = SIZE_PRIOR[type];
      var aspect = wFrac / Math.max(0.1, hFrac);
      var prAspect = pr.w / pr.h;
      var score = iou - Math.abs(aspect - prAspect) * 0.14;
      if (type === "k") {
        if (centerTop >= 6 && sideTop <= 5 && topSpan < 0.65) score += 0.08;
        else score -= 0.13;
        if (asym > 0.12) score -= 0.16;
        if (topFill > 0.58) score -= 0.08;
        if (prof[0] <= 0.30 && prof[1] <= 0.35 && prof[3] <= 0.50 && Math.max(prof[5], prof[6]) >= 0.80) score += 0.17;
        if (prof[0] >= 0.45) score -= 0.10;
      } else if (type === "q") {
        if (topTrans >= 6) score += 0.06;
        if (crownFlare > 0.18) score += 0.09;
        if (asym > 0.14) score -= 0.14;
        if (prof[0] >= 0.32 && prof[0] <= 0.58 && prof[4] >= 0.90) score += 0.15;
        if (prof[0] <= 0.20) score -= 0.08;
      } else if (type === "r") {
        if (topFill > 0.55) score += 0.05;
        if (topSpan < 0.58) score -= 0.06;
        if (crownFlare > 0.32) score -= 0.07;
        if (asym > 0.14) score -= 0.14;
      } else if (type === "n") {
        if (asym > 0.10) score += 0.12;
        else score -= 0.03;
        if (prof[0] <= 0.22 && prof[4] >= 0.58) score += 0.09;
        if (prof[0] >= 0.45) score -= 0.13;
      } else if (type === "b") {
        if (centerTop >= 4 && topSpan >= 0.22 && topSpan < 0.78) score += 0.05;
        if (topFill > 0.62) score -= 0.06;
        if (asym > 0.14) score -= 0.12;
        if (prof[0] <= 0.30 && prof[4] <= 0.50 && prof[6] >= 0.56) score += 0.14;
      } else if (type === "p") {
        if (asym > 0.16) score -= 0.10;
        if (topTrans >= 6) score -= 0.06;
      }
      return { type: type, score: score };
    }).sort(function (a, b) { return b.score - a.score; });

    if (scored[0].score < 0.34) return null;
    return {
      type: scored[0].type,
      color: brightScore > 142 ? "w" : "b",
      brightScore: brightScore,
      conf: scored[0].score,
      margin: scored[0].score - scored[1].score,
      scores: scored,
      hFrac: hFrac,
      wFrac: wFrac,
      asym: asym
    };
  }

  /* ---------------- Adaptive White/Black Clustering ---------------- */
  function clusterPieceColors(grid) {
    var pieces = [];
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        if (grid[r][c]) pieces.push(grid[r][c]);
      }
    }
    if (pieces.length < 4) return;
    var vals = pieces.map(function (p) { return p.brightScore; }).sort(function (a, b) { return a - b; });
    var minV = vals[0], maxV = vals[vals.length - 1];
    if (maxV - minV < 45) return;

    var c0 = minV, c1 = maxV;
    for (var iter = 0; iter < 10; iter++) {
      var s0 = 0, n0 = 0, s1 = 0, n1 = 0, mid = (c0 + c1) * 0.5;
      for (var i = 0; i < vals.length; i++) {
        if (vals[i] <= mid) { s0 += vals[i]; n0++; } else { s1 += vals[i]; n1++; }
      }
      if (!n0 || !n1) break;
      c0 = s0 / n0; c1 = s1 / n1;
    }
    var thresh = (c0 + c1) * 0.5;
    (function () {
      var rowsOf = [];
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
        if (grid[r][c]) rowsOf.push({ v: grid[r][c].brightScore, r: r });
      }
      var mean = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
      var totalVar = vals.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0);
      if (!totalVar) return;
      var bestScore = -1, bestThresh = thresh;
      for (var i = 1; i < vals.length - 1; i++) {
        if (vals[i] === vals[i - 1]) continue;
        var t = (vals[i - 1] + vals[i]) * 0.5;
        var lo = vals.slice(0, i), hi = vals.slice(i);
        var mLo = lo.reduce(function (a, b) { return a + b; }, 0) / lo.length;
        var mHi = hi.reduce(function (a, b) { return a + b; }, 0) / hi.length;
        var between = lo.length * (mLo - mean) * (mLo - mean) + hi.length * (mHi - mean) * (mHi - mean);
        var rowCounts = {};
        rowsOf.forEach(function (p) {
          var rc = rowCounts[p.r] || (rowCounts[p.r] = [0, 0]);
          rc[p.v >= t ? 1 : 0]++;
        });
        var maj = 0;
        Object.keys(rowCounts).forEach(function (r2) {
          maj += Math.max(rowCounts[r2][0], rowCounts[r2][1]);
        });
        var score = between / totalVar + 0.55 * (maj / rowsOf.length);
        if (score > bestScore) { bestScore = score; bestThresh = t; }
      }
      thresh = bestThresh;
    })();
    thresh = Math.max(92, Math.min(198, thresh));
    for (var j = 0; j < pieces.length; j++) {
      pieces[j].color = pieces[j].brightScore >= thresh ? "w" : "b";
    }
  }

  /* ---------------- Global Count-Constrained Type Assignment ---------------- */
  function assignTypes(grid, color) {
    var TYPES = ["k", "q", "r", "b", "n", "p"];
    var LIMITS = { k: 1, q: 1, r: 2, b: 2, n: 2, p: 8 };
    var cells = [];
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var cell = grid[r][c];
      if (cell && cell.color === color) cells.push({ r: r, c: c, cell: cell });
    }
    if (!cells.length) return;
    var meanRow = cells.reduce(function (a, it) { return a + it.r; }, 0) / cells.length;
    var homeRow = meanRow > 3.5 ? 7 : 0;
    function emptyScore(cell) {
      var s = 0.36;
      if (cell.wFrac < 0.30 || cell.asym > 0.45) s += 0.12;
      if (cell.conf > 0.72 && cell.wFrac > 0.40) s -= 0.10;
      return s;
    }
    function keyOf(counts) { return counts.join(","); }
    var dp = {};
    dp[keyOf([0, 0, 0, 0, 0, 0])] = { total: 0, counts: [0, 0, 0, 0, 0, 0], picks: [] };
    cells.forEach(function (item) {
      var next = {}, scoreOf = {};
      item.cell.scores.forEach(function (s) { scoreOf[s.type] = s.score; });
      Object.keys(dp).forEach(function (key) {
        var state = dp[key];
        var eTotal = state.total + emptyScore(item.cell);
        if (!next[key] || eTotal > next[key].total) {
          next[key] = { total: eTotal, counts: state.counts, picks: state.picks.concat([null]) };
        }
        TYPES.forEach(function (t, ti) {
          if (state.counts[ti] >= LIMITS[t]) return;
          if (t === "p" && (item.r === 0 || item.r === 7)) return;
          var counts = state.counts.slice(); counts[ti]++;
          var k2 = keyOf(counts);
          var total = state.total + (scoreOf[t] != null ? scoreOf[t] : 0);
          if (t === "k") {
            if (item.r === homeRow) total += 0.07;
            else if (Math.abs(item.r - homeRow) === 1) total += 0.03;
            if (item.c === 3 || item.c === 4) total += 0.06;
            else if (item.c === 2 || item.c === 5 || item.c === 6) total += 0.03;
          }
          if (!next[k2] || total > next[k2].total) {
            next[k2] = { total: total, counts: counts, picks: state.picks.concat([t]) };
          }
        });
      });
      dp = next;
    });
    var best = null;
    Object.keys(dp).forEach(function (key) {
      var state = dp[key];
      var total = state.total + (state.counts[0] === 1 ? 0.12 : -0.12);
      if (state.counts[3] === 2) total += 0.08;
      if (state.counts[2] === 2) total += 0.04;
      if (state.counts[4] === 2) total += 0.04;
      if (state.counts[1] === 1) total += 0.02;
      if (!best || total > best.total) best = { total: total, counts: state.counts, picks: state.picks };
    });
    var finalCounts = {};
    TYPES.forEach(function (t, ti) { finalCounts[t] = best.counts[ti]; });
    cells.forEach(function (item, i) {
      var pick = best.picks[i], cell = item.cell;
      if (!pick) { grid[item.r][item.c] = null; return; }
      var scoreOf = {};
      cell.scores.forEach(function (s) { scoreOf[s.type] = s.score; });
      if (cell.rawType == null) {
        cell.rawType = cell.type; cell.rawConf = cell.conf; cell.rawMargin = cell.margin;
      }
      cell.type = pick;
      cell.conf = scoreOf[pick];
      var alt = emptyScore(cell);
      TYPES.forEach(function (t) {
        if (t === pick) return;
        if (finalCounts[t] >= LIMITS[t] && t !== "p") return;
        if (t === "p" && (item.r === 0 || item.r === 7)) return;
        if (scoreOf[t] != null && scoreOf[t] > alt) alt = scoreOf[t];
      });
      cell.margin = cell.conf - alt;
    });
  }

  function classifyGrid(img, boxOrQuad, opts) {
    opts = opts || {};
    var quad = boxOrQuad.quad || quadFromBox(boxOrQuad);
    var H = computeHomography(quad);
    var grid = [], occupied = 0;
    var ref = boardScoreQuad(img, quad, !!opts.fast).mean;
    for (var r = 0; r < 8; r++) {
      grid.push([]);
      for (var c = 0; c < 8; c++) {
        (function (r, c) {
          var sample = function (fx, fy) {
            var p = applyHomography(H, (c + fx) / 8, (r + fy) / 8);
            return sampleImg(img, p.x, p.y);
          };
          var res = classifyCell(sample, ref, !!opts.fast);
          grid[r].push(res);
          if (res) occupied++;
        })(r, c);
      }
    }
    clusterPieceColors(grid);
    // Board-relative height prior: only distinguishes tall (K/Q/B/N) vs short (P)
    // when this board actually exhibits height differences across pieces.
    (function () {
      var hs = [];
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
        if (grid[r][c]) hs.push(grid[r][c].hFrac);
      }
      if (hs.length < 4) return;
      hs.sort(function (a, b) { return a - b; });
      var loH = hs[Math.floor(hs.length * 0.15)];
      var hiH = hs[Math.floor(hs.length * 0.90)];
      if (hiH - loH < 0.07) return;
      for (var r2 = 0; r2 < 8; r2++) for (var c2 = 0; c2 < 8; c2++) {
        var cell = grid[r2][c2];
        if (!cell || !cell.scores) continue;
        var rel = (cell.hFrac - loH) / (hiH - loH); // 0 = shortest (pawn), 1 = tallest (K/Q)
        cell.scores.forEach(function (sc) {
          if (sc.type === "p") sc.score += rel < 0.35 ? 0.06 : rel > 0.70 ? -0.09 : 0;
          else if (sc.type === "k" || sc.type === "q") sc.score += rel > 0.65 ? 0.05 : rel < 0.25 ? -0.06 : 0;
          else if (sc.type === "b" || sc.type === "n") sc.score += rel > 0.50 ? 0.03 : 0;
        });
        cell.scores.sort(function (a, b) { return b.score - a.score; });
        cell.type = cell.scores[0].type;
        cell.conf = cell.scores[0].score;
        cell.margin = cell.scores[0].score - cell.scores[1].score;
      }
    })();
    if (!opts.raw) {
      assignTypes(grid, "w");
      assignTypes(grid, "b");
    }
    occupied = 0;
    for (var or2 = 0; or2 < 8; or2++) for (var oc2 = 0; oc2 < 8; oc2++) {
      if (grid[or2][oc2]) occupied++;
    }
    return { grid: grid, occupied: occupied };
  }

  /* ---------------- Orientation, FEN & Quality Scoring ---------------- */
  function gridToPos(grid, orient) {
    var pos = {};
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var res = grid[r][c];
        if (!res) continue;
        var file = orient === "w" ? c : 7 - c;
        var rank = orient === "w" ? 8 - r : r + 1;
        var pct = Math.max(15, Math.min(99, Math.round((res.conf * 0.7 + Math.min(res.margin, 0.25) * 1.4) * 100)));
        pos[FILES[file] + rank] = {
          type: res.type,
          color: res.color,
          margin: res.margin,
          confPct: pct
        };
      }
    }
    return pos;
  }

  function posToFen(pos, turn) {
    var rows = [];
    for (var rank = 8; rank >= 1; rank--) {
      var row = "", empty = 0;
      for (var file = 0; file < 8; file++) {
        var pc = pos[FILES[file] + rank];
        if (!pc) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += pc.color === "w" ? pc.type.toUpperCase() : pc.type;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    function is(sq, t, c) { return pos[sq] && pos[sq].type === t && pos[sq].color === c; }
    var cast = "";
    if (is("e1", "k", "w")) { if (is("h1", "r", "w")) cast += "K"; if (is("a1", "r", "w")) cast += "Q"; }
    if (is("e8", "k", "b")) { if (is("h8", "r", "b")) cast += "k"; if (is("a8", "r", "b")) cast += "q"; }
    return rows.join("/") + " " + turn + " " + (cast || "-") + " - 0 1";
  }

  function orientationScore(grid, orient, ChessCtor) {
    var pos = gridToPos(grid, orient), score = 0;
    var wPawnRanks = [], bPawnRanks = [], wRanks = [], bRanks = [];
    Object.keys(pos).forEach(function (sq) {
      var pc = pos[sq], rank = parseInt(sq[1], 10);
      if (pc.type === "p") {
        if (rank === 1 || rank === 8) score -= 6;
        (pc.color === "w" ? wPawnRanks : bPawnRanks).push(rank);
      }
      (pc.color === "w" ? wRanks : bRanks).push(rank);
    });
    function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
    var wp = avg(wPawnRanks), bp = avg(bPawnRanks), wa = avg(wRanks), ba = avg(bRanks);
    if (wp !== null && bp !== null) score += (bp - wp) * 1.6;
    if (wa !== null && ba !== null) score += (ba - wa) * 0.8;

    var wk = 0, bk = 0;
    Object.keys(pos).forEach(function (sq) {
      if (pos[sq].type === "k") { if (pos[sq].color === "w") wk++; else bk++; }
    });
    if (wk !== 1 || bk !== 1) score -= 20;
    if (ChessCtor) {
      ["w", "b"].forEach(function (turn) {
        var fen = posToFen(pos, turn);
        if (!new ChessCtor().validate_fen(fen).valid) return;
        var opp = turn === "w" ? "b" : "w";
        if (!new ChessCtor(posToFen(pos, opp)).in_check()) score += 3;
      });
    }
    return score;
  }

  function evalQuad(img, quad, ChessCtor, preGrid, lockedOrient) {
    var cg = preGrid || classifyGrid(img, { quad: quad });
    var orient;
    if (lockedOrient === "w" || lockedOrient === "b") {
      orient = lockedOrient;
    } else {
      var sW = orientationScore(cg.grid, "w", ChessCtor);
      var sB = orientationScore(cg.grid, "b", ChessCtor);
      orient = sW >= sB ? "w" : "b";
    }
    var pos = gridToPos(cg.grid, orient);
    var turn = orient, legal = false;
    if (ChessCtor) {
      var legalFor = function (t) {
        var fen = posToFen(pos, t);
        if (!new ChessCtor().validate_fen(fen).valid) return false;
        var opp = t === "w" ? "b" : "w";
        return !new ChessCtor(posToFen(pos, opp)).in_check();
      };
      if (legalFor(turn)) legal = true;
      else if (legalFor(turn === "w" ? "b" : "w")) { turn = turn === "w" ? "b" : "w"; legal = true; }
    }
    var q = 0, nw = 0, nb = 0, wk = 0, bk = 0, counts = { w: {}, b: {} };
    cg.grid.forEach(function (row) {
      row.forEach(function (res) {
        if (res) {
          q += Math.min(res.rawMargin != null ? res.rawMargin : res.margin, 0.2) +
               Math.min(res.rawConf != null ? res.rawConf : res.conf, 0.8) * 0.2;
          if (res.color === "w") nw++; else nb++;
          if (res.type === "k") { if (res.color === "w") wk++; else bk++; }
          counts[res.color][res.type] = (counts[res.color][res.type] || 0) + 1;
        }
      });
    });
    ["w", "b"].forEach(function (color) {
      var c = counts[color];
      q -= Math.max(0, (c.q || 0) - 1) * 0.6 + Math.max(0, (c.r || 0) - 2) * 0.6 +
           Math.max(0, (c.b || 0) - 2) * 0.6 + Math.max(0, (c.n || 0) - 2) * 0.6;
    });
    q -= Math.max(0, cg.occupied - 32) * 1.2;
    q -= Math.max(0, nw - 16) * 1.2 + Math.max(0, nb - 16) * 1.2;
    if (wk !== 1 || bk !== 1) q -= 4;
    if (!legal) q -= 4;
    q += orientationScore(cg.grid, orient, ChessCtor) * 0.2;
    q += Math.min(boardScoreQuad(img, quad, true).score, 120) * 0.02;

    var uncertain = {}, confMap = {}, confSum = 0, confN = 0, uncCount = 0;
    Object.keys(pos).forEach(function (sq) {
      confMap[sq] = pos[sq].confPct;
      confSum += pos[sq].confPct;
      confN++;
      if (pos[sq].margin < 0.055) { uncertain[sq] = true; uncCount++; }
      delete pos[sq].margin;
      delete pos[sq].confPct;
    });
    var avgCellConf = confN ? confSum / confN : 0;
    var confidencePct = Math.round(avgCellConf - uncCount * 3.5 - (legal ? 0 : 30));
    confidencePct = Math.max(10, Math.min(99, confidencePct));
    return {
      quad: quad,
      grid: cg.grid,
      occupied: cg.occupied,
      orient: orient,
      turn: turn,
      pos: pos,
      uncertain: uncertain,
      confMap: confMap,
      confidencePct: confidencePct,
      uncCount: uncCount,
      quality: q,
      legal: legal,
      bad: cg.occupied > 34 || cg.occupied < 2 || !legal
    };
  }

  /* ---------------- Smart Move-Transition Snapping (for Live Games) ----------------
   * When a user is playing Bullet/Blitz and a single legal move happens on the
   * tracked board (2-4 squares changed), match the changed squares against all
   * legal moves from the previous position. If uniquely matched, return the exact
   * chess.js resulting position — zero piece-type misclassification!
   */
  function trySnapLegalMove(prevPos, prevTurn, newPos, changedSqs, ChessCtor) {
    if (!ChessCtor || !prevPos || !changedSqs || changedSqs.length < 2 || changedSqs.length > 4) {
      return null;
    }
    var changedSet = {};
    changedSqs.forEach(function (ch) { changedSet[ch.sq] = true; });
    var turnsToTry = [prevTurn, prevTurn === "w" ? "b" : "w"];

    for (var ti = 0; ti < turnsToTry.length; ti++) {
      var t = turnsToTry[ti];
      var fen = posToFen(prevPos, t);
      var c;
      try {
        c = new ChessCtor(fen);
        if (!c.validate_fen(fen).valid) continue;
      } catch (e) { continue; }
      var moves = c.moves({ verbose: true });
      var bestMatch = null, matchCount = 0;
      for (var i = 0; i < moves.length; i++) {
        var mv = moves[i];
        var expectedChanged = [mv.from, mv.to];
        if (mv.flags.indexOf("k") >= 0) {
          expectedChanged.push(t === "w" ? "h1" : "h8", t === "w" ? "f1" : "f8");
        } else if (mv.flags.indexOf("q") >= 0) {
          expectedChanged.push(t === "w" ? "a1" : "a8", t === "w" ? "d1" : "d8");
        }
        // Every expected square must be in changedSet, and changedSet shouldn't have many extra squares
        var allHit = expectedChanged.every(function (sq) { return !!changedSet[sq]; });
        if (!allHit || changedSqs.length > expectedChanged.length + 1) continue;
        // Verify source is now empty (or rook in castling) and destination has same-color piece
        var destPc = newPos[mv.to];
        var fromPc = newPos[mv.from];
        if (!destPc || destPc.color !== t) continue;
        if (fromPc && mv.flags.indexOf("k") < 0 && mv.flags.indexOf("q") < 0) continue;
        matchCount++;
        bestMatch = { move: mv, turn: t };
      }
      if (matchCount === 1 && bestMatch) {
        c.move(bestMatch.move);
        // Convert chess.js board back to pos object
        var snappedPos = {};
        for (var r = 8; r >= 1; r--) {
          for (var f = 0; f < 8; f++) {
            var sq = FILES[f] + r;
            var pc = c.get(sq);
            if (pc) snappedPos[sq] = { type: pc.type, color: pc.color };
          }
        }
        return {
          pos: snappedPos,
          turn: c.turn(),
          snappedMove: bestMatch.move.san
        };
      }
    }
    return null;
  }

  /* ---------------- Still Photo Ensemble Recognition ---------------- */
  function candidateQuads(img, baseQuad) {
    var bb = quadBounds(baseQuad);
    var cell = Math.max(bb.w, bb.h) / 8;
    var quads = [baseQuad];
    var shifts = [[0.012, 0], [-0.012, 0], [0, 0.012], [0, -0.012]];
    shifts.forEach(function (sh) {
      var q2 = clampQuad(baseQuad.map(function (p) {
        return { x: p.x + sh[0] * cell, y: p.y + sh[1] * cell };
      }), img.width, img.height);
      if (isValidQuad(q2, img.width, img.height)) quads.push(q2);
    });
    return quads;
  }

  function ensembleGrid(img, baseQuad) {
    var quads = candidateQuads(img, baseQuad);
    var agg = [], totalW = 0;
    for (var r = 0; r < 8; r++) { agg.push([]); for (var c = 0; c < 8; c++) agg[r].push(null); }
    quads.forEach(function (q) {
      var bs = boardScoreQuad(img, q, false);
      var cg = classifyGrid(img, { quad: q }, { raw: true, fast: false });
      var qScore = 0, counts = { w: {}, b: {} };
      cg.grid.forEach(function (row) {
        row.forEach(function (res) {
          if (!res) return;
          qScore += Math.min(res.margin, 0.2) + Math.min(res.conf, 0.8) * 0.2;
          counts[res.color][res.type] = (counts[res.color][res.type] || 0) + 1;
        });
      });
      ["w", "b"].forEach(function (color) {
        var cc = counts[color];
        qScore -= Math.max(0, (cc.q || 0) - 1) + Math.max(0, (cc.r || 0) - 2) +
                  Math.max(0, (cc.b || 0) - 2) + Math.max(0, (cc.n || 0) - 2) +
                  Math.abs((cc.k || 0) - 1) * 1.5;
      });
      var w = Math.max(0.2, Math.min(1, bs.score / 80)) * Math.max(0.25, Math.min(1.6, qScore / 9));
      totalW += w;
      for (var r2 = 0; r2 < 8; r2++) for (var c2 = 0; c2 < 8; c2++) {
        var res = cg.grid[r2][c2];
        if (!res) continue;
        var a = agg[r2][c2];
        if (!a) a = agg[r2][c2] = { occ: 0, scores: {}, bright: 0, h: 0, wf: 0, asym: 0 };
        a.occ += w;
        a.bright += res.brightScore * w;
        a.h += res.hFrac * w; a.wf += res.wFrac * w; a.asym += res.asym * w;
        res.scores.forEach(function (s) {
          a.scores[s.type] = (a.scores[s.type] || 0) + s.score * w;
        });
      }
    });
    var grid = [], occupied = 0;
    for (var r3 = 0; r3 < 8; r3++) {
      grid.push([]);
      for (var c3 = 0; c3 < 8; c3++) {
        var a2 = agg[r3][c3];
        if (!a2 || a2.occ / totalW < 0.25) { grid[r3].push(null); continue; }
        var occFrac = a2.occ / totalW;
        var factor = 0.75 + 0.25 * occFrac;
        var scores = Object.keys(a2.scores).map(function (t) {
          return { type: t, score: a2.scores[t] / a2.occ * factor };
        }).sort(function (x, y) { return y.score - x.score; });
        var bright = a2.bright / a2.occ;
        grid[r3].push({
          type: scores[0].type,
          color: bright > 142 ? "w" : "b",
          brightScore: bright,
          conf: scores[0].score,
          margin: scores[0].score - (scores[1] ? scores[1].score : 0),
          scores: scores,
          hFrac: a2.h / a2.occ,
          wFrac: a2.wf / a2.occ,
          asym: a2.asym / a2.occ,
          occFrac: occFrac
        });
        occupied++;
      }
    }
    clusterPieceColors(grid);
    assignTypes(grid, "w");
    assignTypes(grid, "b");
    occupied = 0;
    for (var r4 = 0; r4 < 8; r4++) for (var c4 = 0; c4 < 8; c4++) {
      if (grid[r4][c4]) occupied++;
    }
    return { grid: grid, occupied: occupied };
  }

  function recognizeImage(img, fallbackBox, ChessCtor, lockedOrient) {
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    var best = null, usedFallback = false;
    var box = detectBoard(img, false);
    if (box) {
      var q0 = box.quad || quadFromBox(box);
      best = evalQuad(img, q0, ChessCtor, ensembleGrid(img, q0), lockedOrient);
    }

    if (best && (best.bad || best.quality < 6.0)) {
      var bq = best.quad;
      var ex = { x: (bq[1].x - bq[0].x) / 8, y: (bq[1].y - bq[0].y) / 8 };
      var ey = { x: (bq[3].x - bq[0].x) / 8, y: (bq[3].y - bq[0].y) / 8 };
      [[ex.x, ex.y], [-ex.x, -ex.y], [ey.x, ey.y], [-ey.x, -ey.y]].forEach(function (sh) {
        var shifted = clampQuad(bq.map(function (p) { return { x: p.x + sh[0], y: p.y + sh[1] }; }), img.width, img.height);
        if (!isValidQuad(shifted, img.width, img.height)) return;
        var ev = evalQuad(img, shifted, ChessCtor, null, lockedOrient);
        if (ev.quality > best.quality) best = ev;
      });
    }

    if (!best && fallbackBox) {
      var fq = clampQuad(quadFromBox(fallbackBox), img.width, img.height);
      best = evalQuad(img, fq, ChessCtor, null, lockedOrient);
      usedFallback = true;
    }
    if (!best) return null;
    var finalBs = boardScoreQuad(img, best.quad, false);
    if (finalBs.sep < 18 || finalBs.dev > finalBs.sep * 0.70 || finalBs.score < 8) {
      return null;
    }
    best.quad = clampQuad(best.quad, img.width, img.height);
    best.box = quadBounds(best.quad);
    best.usedFallback = usedFallback;
    return best;
  }

  /* ---------------- Ultra-Fast Live Frame Pipeline (< 20-80ms!) ---------------- */
  function recognizeLiveFrame(img, ChessCtor, opts) {
    opts = opts || {};
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    var quad = null;

    // 1. User-locked quad (0ms)
    if (opts.lockedQuad && isValidQuad(opts.lockedQuad, img.width, img.height)) {
      quad = opts.lockedQuad;
    }
    // 2. Tracked quad from previous frame (< 1ms check!)
    if (!quad && opts.prevQuad && isValidQuad(opts.prevQuad, img.width, img.height)) {
      var prevBs = boardScoreQuad(img, opts.prevQuad, true);
      if (prevBs.sep >= 18 && prevBs.dev <= prevBs.sep * 0.68 && prevBs.score >= 10) {
        quad = opts.prevQuad;
      }
    }
    // 3. Global fast board detection (~45-80ms)
    if (!quad) {
      var box = detectBoard(img, true);
      if (!box) return null;
      quad = box.quad || quadFromBox(box);
    }
    if (!isValidQuad(quad, img.width, img.height)) return null;

    // 4. Fast 64-square pixel diff (< 1ms)
    var sig = boardSignature(img, quad);
    var orientHint = opts.lockedOrient || opts.prevOrient || "w";
    var diff = opts.prevSig ? diffSignatures(sig, opts.prevSig, orientHint) : { changed: [], maxDiff: 999 };

    // If board is visually unchanged and we already have a locked position, skip classification completely!
    if (opts.prevSig && opts.hasLockedPos && diff.maxDiff < 14 && diff.changed.length === 0) {
      return {
        unchanged: true,
        quad: quad,
        sig: sig
      };
    }

    // 5. Single-quad fast classification (~15-25ms)
    var cg = classifyGrid(img, { quad: quad }, { fast: true });
    var ev = evalQuad(img, quad, ChessCtor, cg, opts.lockedOrient);
    ev.quad = clampQuad(ev.quad, img.width, img.height);
    ev.box = quadBounds(ev.quad);
    ev.sig = sig;
    ev.changedCount = diff.changed.length;

    // 6. Smart Move-Transition Snapping: if 2-4 squares changed from a known legal position,
    //    try snapping to the exact legal chess move!
    if (opts.prevPos && opts.prevTurn && diff.changed.length >= 2 && diff.changed.length <= 4) {
      var snapped = trySnapLegalMove(opts.prevPos, opts.prevTurn, ev.pos, diff.changed, ChessCtor);
      if (snapped) {
        ev.pos = snapped.pos;
        ev.turn = snapped.turn;
        ev.legal = true;
        ev.bad = false;
        ev.snappedMove = snapped.snappedMove;
        ev.uncertain = {};
      }
    }
    return ev;
  }

  /* ---------------- Fast Responsive Vote Tracker ---------------- */
  function createVoteTracker(requiredFrames) {
    var minFrames = Math.max(1, requiredFrames || 2);
    var votes = {};
    var frames = 0;
    var lastKey = null, streak = 0;

    function posKey(pos) {
      return Object.keys(pos).sort().map(function (sq) {
        return sq + pos[sq].color + pos[sq].type;
      }).join(" ");
    }

    function add(pos, weight, instantSnap) {
      // If snapped via legal move transition or Bullet 1-frame mode, lock immediately!
      if (instantSnap || minFrames === 1) {
        reset();
        var kFast = posKey(pos);
        lastKey = kFast;
        frames = 1;
        streak = 1;
        return { pos: pos, key: kFast, frames: 1, streak: 1, support: 1, ready: true };
      }

      frames++;
      var w = weight == null ? 1 : Math.max(0.6, Math.min(1.4, weight));
      for (var r = 1; r <= 8; r++) for (var c = 0; c < 8; c++) {
        var sq = FILES[c] + r;
        var cell = votes[sq] || (votes[sq] = {});
        Object.keys(cell).forEach(function (k) {
          cell[k] *= 0.62; // Faster decay so new moves lock in 2 frames instead of 10!
          if (cell[k] < 0.02) delete cell[k];
        });
        var piece = pos[sq] ? pos[sq].color + pos[sq].type : "";
        cell[piece] = (cell[piece] || 0) + w;
      }

      var consensus = {}, supportSum = 0, supportN = 0;
      Object.keys(votes).forEach(function (sq) {
        var cell = votes[sq], bestK = "", bestV = -1, total = 0;
        Object.keys(cell).forEach(function (k) {
          total += cell[k];
          if (cell[k] > bestV) { bestV = cell[k]; bestK = k; }
        });
        if (bestK) {
          consensus[sq] = { color: bestK[0], type: bestK[1] };
          supportSum += total ? bestV / total : 0;
          supportN++;
        }
      });

      var key = posKey(consensus);
      if (key === lastKey) streak++; else { lastKey = key; streak = 1; }
      var support = supportN ? supportSum / supportN : 0;
      return {
        pos: consensus,
        key: key,
        frames: frames,
        streak: streak,
        support: support,
        ready: frames >= minFrames && streak >= Math.min(2, minFrames) && support >= 0.58
      };
    }

    function reset() { votes = {}; frames = 0; lastKey = null; streak = 0; }
    function setRequiredFrames(n) { minFrames = Math.max(1, n || 2); }
    return { add: add, reset: reset, setRequiredFrames: setRequiredFrames };
  }

  var api = {
    computeHomography: computeHomography,
    applyHomography: applyHomography,
    quadFromBox: quadFromBox,
    quadPoint: quadPoint,
    quadBounds: quadBounds,
    clampQuad: clampQuad,
    isValidQuad: isValidQuad,
    boardSignature: boardSignature,
    diffSignatures: diffSignatures,
    detectBoard: detectBoard,
    boardScoreQuad: boardScoreQuad,
    gridLineScore: gridLineScore,
    refineQuadFull: refineQuadFull,
    classifyGrid: classifyGrid,
    classifyCell: classifyCell,
    gridToPos: gridToPos,
    posToFen: posToFen,
    orientationScore: orientationScore,
    recognizeImage: recognizeImage,
    recognizeLiveFrame: recognizeLiveFrame,
    ensembleGrid: ensembleGrid,
    assignTypes: assignTypes,
    createVoteTracker: createVoteTracker
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.ChessVision = api;
  }
})(typeof window !== "undefined" ? window : global);
