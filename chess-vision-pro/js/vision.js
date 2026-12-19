/* ============================================================================
 * Chess Vision Pro — Computer Vision & Board Recognition Module (vision.js)
 * Pure client-side perspective homography, multi-theme adaptive segmentation,
 * Otsu/bright-core piece color clustering, and multi-style template matching.
 * Works in both Browser (window.ChessVision) and Node.js (module.exports).
 * ============================================================================ */
(function (root) {
  "use strict";

  var FILES = "abcdefgh";

  /* ---------------- Piece Silhouette Templates (20x20) ----------------
   * Set A: Chess.com Neo / Modern (white & black)
   * Set B: Lichess Cburnett / Classic Staunton silhouettes
   */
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
    r: "..####.######.####../..################../..################../..################../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../...##############.../..################../####################/####################",
    b: ".........##........./........####......../.........##........./........####......../......########....../.....####.#####...../.....###....###...../....#####.######..../....############..../....############..../.....####.#####...../.....##########...../......########....../......########....../.....##########...../......########....../.......######......./####################/####################/#..................#",
    n: "........##........../.....##.###........./.....######........./.....########......./....##########....../...#############..../...##..##########.../...##############.../..#############.##../.#################../.###############.##./###.############.##./########..######.##./.#####...#######..##/.####...########..##/.......#########..##/......##########..##/......##########..##/.....###############/.....###############",
    p: ".......######......./.......######......./.......######......./.......######......./......########....../.....##########...../....############..../....############..../....############..../.....##########...../......########....../....############..../...##############.../..################../.##.###############./.#.#################/##.#################/##.#################/####################/####################"
  };

  var TEMPLATES_LICHESS = {
    k: ".........##........./........####......../.........##........./........####......../.....##########...../..################../.##################./####################/####################/.##################./..################../...##############.../....############..../....############..../...##############.../...##############.../..################../..################../...##############.../....############....",
    q: "..#.....####.....#../..##...######...##../###.#..######..#.###/####.##.####.##.####/.###################/..################../..################../...##############.../....############..../....############..../....############..../....############..../...##############.../..################../..################../..################../.##################./..################../...##############.../....############....",
    r: "####..########..####/####..########..####/####################/.##################./...##############.../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../....############..../...##############.../..################../.##################./####################/####################/####################",
    b: ".........##........./........####......../.......######......./......########....../.....##########...../....############..../....############..../....############..../.....##########...../......########....../......########....../.....##########...../.....##########...../....############..../...##############.../..################../.##################./####################/####################/.##################.",
    n: ".......####........./.....########......./....###########...../...#############..../..###############.../..################../.#################/###################./########.##########./#####....##########./.##......##########./.........##########./........###########./.......############./......#############./.....##############./....###############./...################./..##################/..##################",
    p: "........####......../.......######......./......########....../......########....../.......######......./........####......../......########....../.....##########...../.....##########...../......########....../......########....../.....##########...../....############..../...##############.../..################../.##################./####################/####################/####################/####################"
  };

  function flipRowsH(rows) {
    return rows.map(function (r) {
      return r.split("").reverse().join("");
    });
  }

  var TEMPLATE_ROWS = {};
  ["k", "q", "r", "b", "n", "p"].forEach(function (t) {
    var list = [
      TEMPLATES_A_W[t].split("/"),
      TEMPLATES_A_B[t].split("/"),
      TEMPLATES_LICHESS[t].split("/")
    ];
    // Knights can face left or right depending on theme
    if (t === "n") {
      list.push(flipRowsH(list[0]));
      list.push(flipRowsH(list[1]));
      list.push(flipRowsH(list[2]));
    }
    TEMPLATE_ROWS[t] = list;
  });

  var SIZE_PRIOR = {
    p: { h: 0.68, w: 0.55 },
    n: { h: 0.84, w: 0.66 },
    b: { h: 0.84, w: 0.60 },
    r: { h: 0.76, w: 0.62 },
    q: { h: 0.90, w: 0.78 },
    k: { h: 0.90, w: 0.72 }
  };

  /* ---------------- Basic Image & Color Utilities ---------------- */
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
    return [
      (d[i00] * (1 - fx) + d[i10] * fx) * (1 - fy) + (d[i01] * (1 - fx) + d[i11] * fx) * fy,
      (d[i00 + 1] * (1 - fx) + d[i10 + 1] * fx) * (1 - fy) + (d[i01 + 1] * (1 - fx) + d[i11 + 1] * fx) * fy,
      (d[i00 + 2] * (1 - fx) + d[i10 + 2] * fx) * (1 - fy) + (d[i01 + 2] * (1 - fx) + d[i11 + 2] * fx) * fy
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

  /* ---------------- Projective Homography (Unit Square -> Quad) ----------------
   * Maps board coordinates (u, v) in [0,1]x[0,1] to image pixel (x, y)
   * with exact perspective foreshortening.
   */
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
      // Degenerate / affine fallback
      return {
        a: x1 - x0, b: x3 - x0, c: x0,
        d: y1 - y0, e: y3 - y0, f: y0,
        g: 0, h: 0
      };
    }
    var g = (sx * dy2 - dx2 * sy) / denom;
    var h = (dx1 * sy - sx * dy1) / denom;
    var a = x1 - x0 + g * x1;
    var b = x3 - x0 + h * x3;
    var c = x0;
    var d = y1 - y0 + g * y1;
    var e = y3 - y0 + h * y3;
    var f = y0;
    return { a: a, b: b, c: c, d: d, e: e, f: f, g: g, h: h };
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

  function cloneQuad(q) {
    return [
      { x: q[0].x, y: q[0].y },
      { x: q[1].x, y: q[1].y },
      { x: q[2].x, y: q[2].y },
      { x: q[3].x, y: q[3].y }
    ];
  }

  /* ---------------- Downscale & Board Scoring ---------------- */
  function downscaleImg(img, maxDim) {
    var scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    if (scale >= 1) return { img: img, scale: 1 };
    var w = Math.max(1, Math.round(img.width * scale));
    var h = Math.max(1, Math.round(img.height * scale));
    var data = new Uint8ClampedArray(w * h * 4);
    for (var y = 0; y < h; y++) {
      var sy = Math.min(img.height - 1, Math.floor(y / scale));
      for (var x = 0; x < w; x++) {
        var sx = Math.min(img.width - 1, Math.floor(x / scale));
        var si = (sy * img.width + sx) * 4;
        var di = (y * w + x) * 4;
        data[di] = img.data[si];
        data[di + 1] = img.data[si + 1];
        data[di + 2] = img.data[si + 2];
        data[di + 3] = 255;
      }
    }
    return { img: { data: data, width: w, height: h }, scale: scale };
  }

  function medianColor(list) {
    var out = [0, 0, 0];
    for (var ch = 0; ch < 3; ch++) {
      var vals = new Float32Array(list.length);
      for (var i = 0; i < list.length; i++) vals[i] = list[i][ch];
      vals.sort();
      out[ch] = vals[vals.length >> 1];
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
        // Per-cell median: a piece/highlight covering one or two corners
        // must not drag the cell colour (muted brown/beige boards have far
        // less colour separation than green ones, so robustness matters).
        var med = medianColor(cellSamples);
        var idx = (r * 8 + c) * 3;
        cells[idx] = med[0];
        cells[idx + 1] = med[1];
        cells[idx + 2] = med[2];
      }
    }
    var mean = [medianColor(samples[0]), medianColor(samples[1])];
    var sep = colorDist(mean[0], mean[1]);
    var devs = [];
    for (var j = 0; j < 64; j++) {
      var m = mean[((j >> 3) + (j & 7)) & 1];
      var dr = cells[j * 3] - m[0];
      var dg = cells[j * 3 + 1] - m[1];
      var db = cells[j * 3 + 2] - m[2];
      devs.push(Math.sqrt(dr * dr + dg * dg + db * db));
    }
    devs.sort(function (a, b) { return a - b; });
    // Trimmed deviation: highlighted last-move squares and piece-covered
    // corners are legitimate board cells, not evidence against the board.
    var dev = 0, keep = 48;
    for (var dj = 0; dj < keep; dj++) dev += devs[dj];
    dev /= keep;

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
      score: sep - 1.15 * dev - edge * sep * 0.9,
      sep: sep,
      dev: dev,
      mean: mean
    };
  }

  function boardScore(img, x, y, size, sizeH) {
    return boardScoreQuad(img, quadFromBox({ x: x, y: y, w: size, h: sizeH || size }));
  }

  // Mean colour jump across the 9x9 grid lines. True board borders/grid
  // lines maximise this; an inset or one-cell-shifted quad (which the
  // periodic checker colours alone reward) scores much lower.
  function gridLineScore(img, q) {
    var H = computeHomography(q), tot = 0, n = 0, off = 0.035 / 8;
    for (var k = 0; k <= 8; k++) {
      for (var ti = 0; ti <= 32; ti++) {
        var t = ti / 32;
        var a = applyHomography(H, k / 8 - off, t), b = applyHomography(H, k / 8 + off, t);
        tot += colorDist(pxAt(img, a.x, a.y), pxAt(img, b.x, b.y)); n++;
        var c = applyHomography(H, t, k / 8 - off), d = applyHomography(H, t, k / 8 + off);
        tot += colorDist(pxAt(img, c.x, c.y), pxAt(img, d.x, d.y)); n++;
      }
    }
    return n ? tot / n : 0;
  }

  function quadAlignScore(img, q) {
    return boardScoreQuad(img, q).score + gridLineScore(img, q) * 0.45;
  }

  function refineQuad(img, q) {
    var b = quadBounds(q);
    var cell = Math.max(b.w, b.h) / 8;
    var origin = cloneQuad(q);
    var best = cloneQuad(q);
    function penalised(cand) {
      var disp = 0;
      for (var i = 0; i < 4; i++) {
        disp += Math.sqrt(Math.pow(cand[i].x - origin[i].x, 2) + Math.pow(cand[i].y - origin[i].y, 2));
      }
      // Regularise against invented shear from glare/UI edges.
      return quadAlignScore(img, cand) - (disp / 4 / cell) * 22;
    }
    var bestScore = penalised(best);
    var fracs = [0.12, 0.06, 0.03, 0.015];
    for (var fi = 0; fi < fracs.length; fi++) {
      var step = cell * fracs[fi];
      var improved = true, guard = 0;
      while (improved && guard++ < 6) {
        improved = false;
        for (var ci = 0; ci < 4; ci++) {
          var dirs = [
            [step, 0], [-step, 0], [0, step], [0, -step],
            [step, step], [step, -step], [-step, step], [-step, -step]
          ];
          for (var di = 0; di < 8; di++) {
            var cand = cloneQuad(best);
            cand[ci].x += dirs[di][0];
            cand[ci].y += dirs[di][1];
            if (Math.abs(cand[ci].x - origin[ci].x) > cell * 0.34 ||
                Math.abs(cand[ci].y - origin[ci].y) > cell * 0.34) continue;
            var sc = penalised(cand);
            if (sc > bestScore + 0.01) {
              bestScore = sc;
              best = cand;
              improved = true;
            }
          }
        }
      }
    }
    return best;
  }

  var _dsCacheImg = null, _dsCache = null;
  function refineQuadFull(img, q) {
    var ds = _dsCacheImg === img ? _dsCache : (_dsCacheImg = img, _dsCache = downscaleImg(img, 460));
    var scaled = q.map(function (p) { return { x: p.x * ds.scale, y: p.y * ds.scale }; });
    var refined = refineQuad(ds.img, scaled);
    var inv = 1 / ds.scale;
    return refined.map(function (p) { return { x: p.x * inv, y: p.y * inv }; });
  }

  function alignGrid(img, box) {
    var W = img.width, H = img.height, d = img.data;
    var colProj = new Float32Array(W), rowProj = new Float32Array(H);
    var y0 = Math.max(1, Math.floor(box.y)), y1 = Math.min(H - 2, Math.ceil(box.y + box.h));
    var x0 = Math.max(1, Math.floor(box.x)), x1 = Math.min(W - 2, Math.ceil(box.x + box.w));
    for (var y = y0; y <= y1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var i = (y * W + x) * 4;
        colProj[x] += Math.abs(d[i + 4] - d[i - 4]) + Math.abs(d[i + 5] - d[i - 3]) + Math.abs(d[i + 6] - d[i - 2]);
      }
    }
    for (var y2 = 1; y2 < H - 1; y2++) {
      for (var x2 = x0; x2 <= x1; x2++) {
        var j = (y2 * W + x2) * 4;
        rowProj[y2] += Math.abs(d[j + W * 4] - d[j - W * 4]) + Math.abs(d[j + W * 4 + 1] - d[j - W * 4 + 1]) + Math.abs(d[j + W * 4 + 2] - d[j - W * 4 + 2]);
      }
    }
    function energy(b) {
      var cellX = b.w / 8, cellY = (b.h || b.w) / 8, s = 0;
      for (var k = 0; k <= 8; k++) {
        var gx = Math.round(b.x + k * cellX);
        var gy = Math.round(b.y + k * cellY);
        if (gx >= 0 && gx < W) s += colProj[gx];
        if (gy >= 0 && gy < H) s += rowProj[gy];
      }
      return s;
    }
    var origin = { x: box.x, y: box.y, w: box.w, h: box.h || box.w };
    var best = { x: box.x, y: box.y, w: box.w, h: box.h };
    var bestE = energy(best) + boardScore(img, best.x, best.y, best.w, best.h).score * 300;
    var cell = box.w / 8, maxDrift = cell * 0.30;
    for (var iter = 0; iter < 3; iter++) {
      var step = Math.max(0.5, cell * 0.05 / Math.pow(2, iter));
      var range = cell * 0.16 / Math.pow(1.6, iter);
      for (var dx = -range; dx <= range; dx += step) {
        for (var dy = -range; dy <= range; dy += step) {
          for (var dsz = -range; dsz <= range; dsz += step) {
            // Uniform scale plus aspect tweak: a photographed board is a
            // perspective rectangle (wider or taller than square), not a
            // square. Colour pattern itself is theme-agnostic.
            for (var dasp = -range; dasp <= range; dasp += step * 2) {
              var cand = { x: best.x + dx, y: best.y + dy, w: best.w + dsz + dasp, h: best.h + dsz - dasp };
              if (cand.w < 40 || cand.h < 40 || cand.x < -3 || cand.y < -3 || cand.x + cand.w > W + 3 || cand.y + cand.h > H + 3) continue;
              if (Math.abs(cand.x - origin.x) > maxDrift || Math.abs(cand.y - origin.y) > maxDrift ||
                  Math.abs(cand.w - origin.w) > maxDrift || Math.abs(cand.h - origin.h) > maxDrift) continue;
              var e = energy(cand) + boardScore(img, cand.x, cand.y, cand.w, cand.h).score * 300;
              if (e > bestE) { bestE = e; best = cand; }
            }
          }
        }
      }
    }
    return best;
  }

  function axisCandidates(proj, dim, minCell, maxCell) {
    var cands = [];
    for (var cell = minCell; cell <= maxCell; cell += 0.75) {
      var size = cell * 8;
      for (var start = 0; start + size <= dim + 1; start += 1.5) {
        var score = 0;
        for (var k = 0; k <= 8; k++) {
          var idx = Math.round(start + k * cell);
          if (idx >= 0 && idx < dim) score += proj[idx];
        }
        cands.push({ start: start, cell: cell, score: score * Math.pow(cell, 0.35) });
      }
    }
    cands.sort(function (a, b) { return b.score - a.score; });
    var picked = [];
    for (var i = 0; i < cands.length && picked.length < 14; i++) {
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

  function detectBoard(fullImg) {
    var ds = downscaleImg(fullImg, 460), img = ds.img;
    var W = img.width, H = img.height, minDim = Math.min(W, H), d = img.data;
    var colProj = new Float32Array(W), rowProj = new Float32Array(H);
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var i = (y * W + x) * 4;
        var gx = Math.abs(d[i + 4] - d[i - 4]) + Math.abs(d[i + 5] - d[i - 3]) + Math.abs(d[i + 6] - d[i - 2]);
        var gy = Math.abs(d[i + W * 4] - d[i - W * 4]) + Math.abs(d[i + W * 4 + 1] - d[i - W * 4 + 1]) + Math.abs(d[i + W * 4 + 2] - d[i - W * 4 + 2]);
        colProj[x] += gx; rowProj[y] += gy;
      }
    }
    var minCell = minDim * 0.42 / 8;
    var xs = axisCandidates(colProj, W, minCell, W / 8);
    var ys = axisCandidates(rowProj, H, minCell, H / 8);
    var best = null, combos = [];
    xs.forEach(function (cx) {
      ys.forEach(function (cy) {
        var ratio = cx.cell / cy.cell;
        // Perspective foreshortening: photographed boards routinely appear
        // up to ~25% wider/taller than square. The checker test itself is
        // colour-agnostic (two parity medians), so any contrasting theme
        // (brown/beige, green, blue, grey) qualifies.
        if (ratio < 0.76 || ratio > 1.32) return;
        var bw = cx.cell * 8, bh = cy.cell * 8;
        var sc = boardScore(img, cx.start, cy.start, bw, bh);
        var total = sc.score + Math.min(bw, bh) / minDim * 7;
        combos.push({ x: cx.start, y: cy.start, w: bw, h: bh, total: total, sep: sc.sep, dev: sc.dev });
        if (!best || total > best.total) {
          best = { x: cx.start, y: cy.start, w: bw, h: bh, total: total, sep: sc.sep, dev: sc.dev };
        }
      });
    });
    // Raw checker score rewards a quad shifted into the UI above the board
    // (dark badge row + muted squares can separate better than the board
    // itself). Refine the top combos as perspective quads and judge by
    // grid-line alignment, which only the true board maximises.
    combos.forEach(function (cb) {
      cb.align = quadAlignScore(img, quadFromBox(cb)) + Math.min(cb.w, cb.h) / minDim * 7;
    });
    combos.sort(function (a, b) { return b.align - a.align; });
    var refinedBest = null, tried = [];
    for (var ci3 = 0; ci3 < combos.length && tried.length < 24; ci3++) {
      var cb = combos[ci3], dup3 = false;
      for (var tj = 0; tj < tried.length; tj++) {
        if (Math.abs(tried[tj].x - cb.x) < cb.w * 0.12 &&
            Math.abs(tried[tj].y - cb.y) < cb.h * 0.12 &&
            Math.abs(tried[tj].w - cb.w) < cb.w * 0.08 &&
            Math.abs(tried[tj].h - cb.h) < cb.h * 0.08) { dup3 = true; break; }
      }
      if (dup3) continue;
      tried.push(cb);
      var rq = refineQuad(img, quadFromBox(cb));
      var rbs = boardScoreQuad(img, rq);
      if (rbs.sep < 20 || rbs.dev > rbs.sep * 0.72) continue;
      var rb = quadBounds(rq);
      var rTotal = quadAlignScore(img, rq) + Math.min(rb.w, rb.h) / minDim * 7;
      if (!refinedBest || rTotal > refinedBest.total) {
        refinedBest = { x: rb.x, y: rb.y, w: rb.w, h: rb.h, quad: rq, total: rTotal, sep: rbs.sep, dev: rbs.dev };
      }
    }
    if (refinedBest) best = refinedBest;
    if (!best || best.sep < 22 || best.dev > best.sep * 0.65) {
      var coarse = Math.max(4, minDim / 56);
      var aspects = [0.84, 0.92, 1, 1.09, 1.18];
      for (var size2 = minDim * 0.42; size2 <= minDim; size2 += coarse * 1.6) {
        var pstep = Math.max(4, size2 / 24);
        for (var ai = 0; ai < aspects.length; ai++) {
          var bw2 = size2 * aspects[ai], bh2 = size2 / aspects[ai];
          for (var y2 = 0; y2 + bh2 <= H + 2; y2 += pstep) {
            for (var x2 = 0; x2 + bw2 <= W + 2; x2 += pstep) {
              var sc2 = boardScore(img, x2, y2, bw2, bh2);
              var tot2 = sc2.score + size2 / minDim * 7;
              if (!best || tot2 > best.total) {
                best = { x: x2, y: y2, w: bw2, h: bh2, total: tot2, sep: sc2.sep, dev: sc2.dev };
              }
            }
          }
        }
      }
    }
    if (!best || best.sep < 20 || best.dev > best.sep * 0.72) return null;
    if (!best.quad) {
      var aligned = alignGrid(img, best);
      var sc4 = boardScore(img, aligned.x, aligned.y, aligned.w, aligned.h);
      if (sc4.sep >= 20 && sc4.dev <= sc4.sep * 0.72) best = aligned;
    }
    var inv = 1 / ds.scale;
    var out = { x: best.x * inv, y: best.y * inv, w: best.w * inv, h: (best.h || best.w) * inv, found: true };
    if (best.quad) out.quad = best.quad.map(function (pt) { return { x: pt.x * inv, y: pt.y * inv }; });
    return out;
  }

  function coarseCandidates(img) {
    var ds = downscaleImg(img, 460), im = ds.img;
    var W = im.width, H = im.height, minDim = Math.min(W, H), cands = [];
    var aspects2 = [0.84, 0.92, 1, 1.09, 1.18];
    for (var size = minDim * 0.45; size <= minDim * 1.001; size += Math.max(3, minDim * 0.02)) {
      var step = Math.max(3, size / 22);
      for (var ai2 = 0; ai2 < aspects2.length; ai2++) {
        var bw3 = size * aspects2[ai2], bh3 = size / aspects2[ai2];
        for (var y = 0; y + bh3 <= H + 1; y += step) {
          for (var x = 0; x + bw3 <= W + 1; x += step) {
            var sc = boardScoreQuad(im, quadFromBox({ x: x, y: y, w: bw3, h: bh3 }), true);
            if (sc.sep < 12) continue;
            cands.push({ x: x, y: y, w: bw3, h: bh3, score: sc.score + size / minDim * 30 });
          }
        }
      }
    }
    // Only board-sized candidates, ranked by grid-line alignment: raw
    // checker score is dominated by small fragments / dark UI with huge
    // separation, which pushed the true muted board past rank 100.
    cands = cands.filter(function (c) { return Math.min(c.w, c.h) >= minDim * 0.60; });
    cands.forEach(function (c) {
      c.align = quadAlignScore(im, quadFromBox({ x: c.x, y: c.y, w: c.w, h: c.h })) +
        Math.min(c.w, c.h) / minDim * 30;
    });
    cands.sort(function (a, b) { return b.align - a.align; });
    var picked = [];
    for (var i = 0; i < cands.length && picked.length < 60; i++) {
      var c = cands[i], dup = false;
      for (var j = 0; j < picked.length; j++) {
        if (Math.abs(picked[j].x - c.x) < c.w * 0.35 &&
            Math.abs(picked[j].y - c.y) < c.w * 0.35 &&
            Math.abs(picked[j].w - c.w) < c.w * 0.22 &&
            Math.abs((picked[j].h || picked[j].w) - c.h) < c.h * 0.22) {
          dup = true; break;
        }
      }
      if (!dup) picked.push(c);
    }
    // Raw checker score alone rewards board fragments and dark UI (huge
    // separation, huge deviation). Grid-line alignment is the discriminator:
    // only the true 8x8 board has colour jumps on all 9x9 lines.
    picked.forEach(function (c) {
      c.align = quadAlignScore(im, quadFromBox({ x: c.x, y: c.y, w: c.w, h: c.h || c.w })) +
        Math.min(c.w, c.h || c.w) / minDim * 30;
    });
    picked.sort(function (a, b) { return b.align - a.align; });
    var quads = [];
    picked.slice(0, 12).forEach(function (c) {
      var q0 = quadFromBox({ x: c.x, y: c.y, w: c.w, h: c.h || c.w });
      quads.push(q0);
      quads.push(refineQuad(im, q0));
    });
    quads.sort(function (a, b) {
      var ba = quadBounds(a), bb2 = quadBounds(b);
      return (quadAlignScore(im, b) + Math.min(bb2.w, bb2.h) / minDim * 30) -
             (quadAlignScore(im, a) + Math.min(ba.w, ba.h) / minDim * 30);
    });
    var out = [], inv = 1 / ds.scale;
    quads.forEach(function (q) {
      if (out.length >= 5) return;
      var b = quadBounds(q), dup = false;
      out.forEach(function (o) {
        var ob = quadBounds(o);
        if (Math.abs(ob.x - b.x * inv) < b.w * inv * 0.3 &&
            Math.abs(ob.y - b.y * inv) < b.h * inv * 0.3 &&
            Math.abs(ob.w - b.w * inv) < b.w * inv * 0.2) dup = true;
      });
      if (!dup) out.push(q.map(function (p) { return { x: p.x * inv, y: p.y * inv }; }));
    });
    return out;
  }

  /* ---------------- Morphology Helpers ---------------- */
  function largestComponent(mask, N) {
    var seen = new Uint8Array(N * N);
    var best = [];
    for (var i = 0; i < N * N; i++) {
      if (!mask[i] || seen[i]) continue;
      var comp = [], stack = [i];
      seen[i] = 1;
      while (stack.length) {
        var cur = stack.pop();
        comp.push(cur);
        var cx = cur % N, cy = (cur / N) | 0;
        if (cx + 1 < N && mask[cur + 1] && !seen[cur + 1]) { seen[cur + 1] = 1; stack.push(cur + 1); }
        if (cx - 1 >= 0 && mask[cur - 1] && !seen[cur - 1]) { seen[cur - 1] = 1; stack.push(cur - 1); }
        if (cy + 1 < N && mask[cur + N] && !seen[cur + N]) { seen[cur + N] = 1; stack.push(cur + N); }
        if (cy - 1 >= 0 && mask[cur - N] && !seen[cur - N]) { seen[cur - N] = 1; stack.push(cur - N); }
      }
      if (comp.length > best.length) best = comp;
    }
    var out = new Uint8Array(N * N);
    for (var j = 0; j < best.length; j++) out[best[j]] = 1;
    return out;
  }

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

  // Pick the component that looks like a centred piece, not glare/badges at an edge.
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
      // A component glued to the left/right rim is usually the neighbouring
      // piece bleeding into this cell, not this cell's own piece.
      if (minX <= 3 || maxX >= N - 4) score *= 0.45;
      if (Math.abs(mx - 0.5) > 0.22) score *= 0.5;
      if (maxX - minX < N * 0.14 || maxY - minY < N * 0.24) score *= 0.25;
      if (score > bestScore) { bestScore = score; best = comp; }
    }
    var out = new Uint8Array(N * N);
    if (best) for (var j = 0; j < best.length; j++) out[best[j]] = 1;
    return out;
  }

  /* ---------------- Cell Segmentation & Classification ---------------- */
  function classifyCell(sample, refColors) {
    // 8 border samples around the perimeter for illumination-resilient local bg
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
    // A dark UI badge covering a corner can win the medoid vote and become
    // the "background", destroying that cell. The real background is one of
    // the two board colours, so prefer a border sample close to either.
    if (refColors) {
      var refBg = null, refDist = 1e18;
      for (var ri2 = 0; ri2 < borderPts.length; ri2++) {
        var rd = Math.min(colorDist(borderPts[ri2], refColors[0]), colorDist(borderPts[ri2], refColors[1]));
        if (rd < refDist) { refDist = rd; refBg = borderPts[ri2]; }
      }
      var medoidDist = Math.min(colorDist(bg, refColors[0]), colorDist(bg, refColors[1]));
      if (refBg && refDist < 48 && medoidDist > 55) bg = refBg;
    }
    var bgLum = luma(bg);
    var highlighted = refColors &&
      Math.min(colorDist(bg, refColors[0]), colorDist(bg, refColors[1])) > 30;
    // Photographed boards often have a strong vertical illumination
    // gradient (top rows darker/more saturated than bottom rows), so a
    // single background colour makes the far half of the cell look like
    // piece. Interpolate the background from top border to bottom border.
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

    var N = 40;
    var mask = new Uint8Array(N * N);
    var darkMask = new Uint8Array(N * N);
    var brightMask = new Uint8Array(N * N);
    var lums = new Float32Array(N * N);
    var dists = new Float32Array(N * N);
    for (var gy = 0; gy < N; gy++) {
      var fy = 0.03 + 0.94 * gy / (N - 1);
      for (var gx = 0; gx < N; gx++) {
        var fx = 0.07 + 0.86 * gx / (N - 1);
        var p = sample(fx, fy);
        var lm = luma(p);
        lums[gy * N + gx] = lm;
        var rowBg = bgAt(fy);
        var dLocal = colorDist(p, rowBg);
        dists[gy * N + gx] = dLocal;
        var isPiece;
        if (highlighted || !refColors) {
          isPiece = dLocal > 28 || Math.abs(lm - luma(rowBg)) > 26;
        } else {
          var dRef = Math.min(colorDist(p, refColors[0]), colorDist(p, refColors[1]));
          isPiece = (dLocal > 26 && dRef > 26) || dLocal > 44;
        }
        if (isPiece) mask[gy * N + gx] = 1;
        if (lm < 122 && dLocal > 22) darkMask[gy * N + gx] = 1;
        if (lm > 166 && dLocal > 20) brightMask[gy * N + gx] = 1;
      }
    }

    // Ignore the outermost rim: coordinates, neighbouring pieces and glare live there.
    for (var by = 0; by < N; by++) for (var bx = 0; bx < N; bx++) {
      if (bx < 2 || bx >= N - 2 || by < 1) {
        mask[by * N + bx] = 0; darkMask[by * N + bx] = 0; brightMask[by * N + bx] = 0;
      }
    }
    // White pieces on light squares are mostly a dark outline around a
    // near-background interior. Closing (dilate -> fill -> erode) turns that
    // outline into the solid silhouette the templates expect; without it
    // every white pawn looked like a narrow bishop.
    mask = dilateMask(mask, N, 1);
    mask = bestPieceComponent(mask, N);
    // On low-contrast themes (grey/brown) the colour-distance mask often
    // swallows much of the square itself, so a black piece's filled
    // silhouette is mostly light background and its brightScore flips it
    // white (black queen read as white, Qxa8). The dark/bright core masks
    // isolate the piece body: if one core dominates inside the mask,
    // rebuild the silhouette from that core instead.
    (function () {
      var tot = 0, darkIn = 0, brightIn = 0;
      for (var i = 0; i < N * N; i++) {
        if (!mask[i]) continue;
        tot++;
        if (darkMask[i]) darkIn++;
        if (brightMask[i]) brightIn++;
      }
      if (!tot) return;
      var meanLum = 0;
      for (var mi2 = 0; mi2 < N * N; mi2++) if (mask[mi2]) meanLum += lums[mi2];
      meanLum /= tot;
      var core = null;
      // Only rebuild when the mask's overall brightness contradicts its
      // dominant core — the signature of swallowed square background.
      // Rebuilding unconditionally strips white pieces' dark outlines
      // and hurts type recognition on themes that already worked.
      if (darkIn > tot * 0.22 && (darkIn > brightIn * 1.35 || (meanLum > 148 && darkIn > brightIn * 0.85))) core = darkMask;
      else if (brightIn > tot * 0.22 && brightIn > darkIn * 1.35 && meanLum < 130) core = brightMask;
      if (!core) return;
      var cm = bestPieceComponent(dilateMask(core, N, 1), N);
      var cn = 0;
      for (var j = 0; j < N * N; j++) if (cm[j]) cn++;
      // Only swap when the core is a plausible piece, not a sliver or the
      // whole cell (glare/highlight can make a bright core of the square).
      if (cn > N * N * 0.03 && cn < tot * 0.92) mask = cm;
    })();
    var count = 0;
    for (var mi = 0; mi < N * N; mi++) if (mask[mi]) count++;
    if (count / (N * N) < 0.032 || count / (N * N) > 0.84) return null;

    var filledMask = fillHoles(mask, N), filledCount = 0;
    for (var fi = 0; fi < N * N; fi++) if (filledMask[fi]) filledCount++;
    if (filledCount <= count * 3.2) mask = filledMask;
    mask = erodeMask(mask, N, 1);
    mask = bestPieceComponent(mask, N);
    // Opening on the filled silhouette severs thin bridges to neighbouring
    // pieces / board-edge strips that merged through the base row. Only
    // when the silhouette spans (nearly) the whole cell width — applied
    // unconditionally it eats the thin outlines of white pieces.
    var spanMinX = N, spanMaxX = -1;
    for (var sy2 = 0; sy2 < N; sy2++) for (var sx2 = 0; sx2 < N; sx2++) {
      if (!mask[sy2 * N + sx2]) continue;
      if (sx2 < spanMinX) spanMinX = sx2;
      if (sx2 > spanMaxX) spanMaxX = sx2;
    }
    if (spanMaxX - spanMinX + 1 >= N * 0.95) {
      var openedMask = bestPieceComponent(erodeMask(mask, N, 1), N);
      var openedCount2 = 0;
      for (var oi2 = 0; oi2 < N * N; oi2++) if (openedMask[oi2]) openedCount2++;
      if (openedCount2 > N * N * 0.02) mask = dilateMask(openedMask, N, 1);
    }

    // Drop side strips separated from the piece body in the upper half
    // (board-edge/bezel or neighbour bleed joined only through the base).
    var upperMask = new Uint8Array(N * N);
    for (var uy = 0; uy < N * 0.72; uy++) for (var ux = 0; ux < N; ux++) {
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
    var interiorLums = [];
    var lumSum = 0, filled = 0;
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        if (!mask[y * N + x]) continue;
        filled++;
        var lv = lums[y * N + x];
        lumSum += lv;
        // Collect interior (non-outline) pixels for robust white/black clustering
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

    // Bright-core metric: luminance of pixels that are clearly not the
    // square background (large colour distance). Averaging the whole
    // filled silhouette lets swallowed light-square background flip a
    // black piece white on grey/brown themes.
    var coreLums = [];
    for (var ci = 0; ci < N * N; ci++) {
      if (mask[ci] && dists[ci] > 38) coreLums.push(lums[ci]);
    }
    var brightScore = lumSum / filled;
    if (coreLums.length >= 12) {
      coreLums.sort(function (a, b) { return a - b; });
      // Median of the core: black pieces have a dark body with light
      // detail lines, white pieces a light body with a dark outline;
      // the median tracks the body, not the detail.
      brightScore = coreLums[Math.floor(coreLums.length * 0.50)];
    } else if (interiorLums.length >= 6) {
      interiorLums.sort(function (a, b) { return a - b; });
      var q75 = interiorLums[Math.floor(interiorLums.length * 0.72)];
      var q50 = interiorLums[Math.floor(interiorLums.length * 0.50)];
      brightScore = q75 * 0.65 + q50 * 0.35;
    }

    // Normalize silhouette to 20x20
    var grid = [];
    for (var ty = 0; ty < 20; ty++) {
      var grow = new Float32Array(20);
      var sy0 = minY + (maxY - minY + 1) * ty / 20;
      var sy1 = minY + (maxY - minY + 1) * (ty + 1) / 20;
      for (var tx = 0; tx < 20; tx++) {
        var sx0 = minX + (maxX - minX + 1) * tx / 20;
        var sx1 = minX + (maxX - minX + 1) * (tx + 1) / 20;
        var hit = 0, tot = 0;
        for (var yy = Math.floor(sy0); yy < Math.ceil(sy1); yy++) {
          for (var xx = Math.floor(sx0); xx < Math.ceil(sx1); xx++) {
            tot++;
            if (mask[yy * N + xx]) hit++;
          }
        }
        grow[tx] = tot ? hit / tot : 0;
      }
      grid.push(grow);
    }
    // Internal detail (outline strokes on white pieces, light lines on
    // black pieces) in the same bbox-normalised 20x20 frame.
    var detailGrid = [];
    for (var dy3 = 0; dy3 < 20; dy3++) {
      var drow = [];
      var dsy0 = minY + (maxY - minY + 1) * dy3 / 20;
      var dsy1 = minY + (maxY - minY + 1) * (dy3 + 1) / 20;
      for (var dx3 = 0; dx3 < 20; dx3++) {
        var dsx0 = minX + (maxX - minX + 1) * dx3 / 20;
        var dsx1 = minX + (maxX - minX + 1) * (dx3 + 1) / 20;
        var dhit = 0, dtot = 0;
        for (var dyy = Math.floor(dsy0); dyy < Math.ceil(dsy1); dyy++) {
          for (var dxx = Math.floor(dsx0); dxx < Math.ceil(dsx1); dxx++) {
            if (!mask[dyy * N + dxx]) continue;
            dtot++;
            var dl = lums[dyy * N + dxx];
            if (brightScore > 142 ? dl < 135 : dl > 145) dhit++;
          }
        }
        drow.push(dtot && dhit / dtot > 0.35 ? 1 : 0);
      }
      detailGrid.push(drow);
    }

    // Shape descriptors
    function rowFill(ry) {
      var n = 0;
      for (var x = 0; x < 20; x++) if (grid[ry][x] > 0.3) n++;
      return n / 20;
    }
    function rowSpan(ry) {
      var lo = 20, hi = -1;
      for (var x = 0; x < 20; x++) {
        if (grid[ry][x] > 0.3) { if (x < lo) lo = x; if (x > hi) hi = x; }
      }
      return hi < 0 ? 0 : (hi - lo + 1) / 20;
    }
    function transitions(ry) {
      var n = 0, prev = false;
      for (var x = 0; x < 20; x++) {
        var on = grid[ry][x] > 0.3;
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
        if (grid[fy2][fx2] <= 0.3) continue;
        if (fx2 >= 8 && fx2 <= 11) centerTop++; else sideTop++;
      }
    }
    var massL = 0, massR = 0;
    for (var ay = 0; ay < 13; ay++) {
      for (var ax = 0; ax < 20; ax++) {
        if (grid[ay][ax] <= 0.3) continue;
        if (ax < 10) massL++; else massR++;
      }
    }
    var asym = Math.abs(massL - massR) / Math.max(1, massL + massR);
    var crownSpan = 0;
    for (var cy2 = 0; cy2 < 4; cy2++) crownSpan = Math.max(crownSpan, rowSpan(cy2));
    var bodySpan = 0;
    for (var by2 = 9; by2 < 16; by2++) bodySpan += rowSpan(by2) / 7;
    var crownFlare = crownSpan - bodySpan;
    // Top width profile: king = narrow cross then wide crown, queen =
    // medium crown then flare, rook = flat wide top from row 0, knight =
    // tiny ear widening gradually, bishop = narrow point widening slowly.
    var prof = [];
    for (var py = 0; py < 8; py++) prof.push(rowFill(py));

    var scored = ["k", "q", "r", "b", "n", "p"].map(function (type) {
      var iou = 0;
      var tList = TEMPLATE_ROWS[type];
      for (var ti = 0; ti < tList.length; ti++) {
        var rows = tList[ti];
        // Tolerate 1-2px board-alignment error: best IoU over +-1 shifts.
        for (var shy = -1; shy <= 1; shy++) for (var shx = -1; shx <= 1; shx++) {
          var inter = 0, union = 0;
          for (var gy2 = 0; gy2 < 20; gy2++) {
            for (var gx2 = 0; gx2 < 20; gx2++) {
              var a = grid[gy2][gx2] > 0.3;
              var ty2 = gy2 + shy, tx2 = gx2 + shx;
              var b = ty2 >= 0 && ty2 < 20 && tx2 >= 0 && tx2 < 20 && rows[ty2][tx2] === "#";
              if (a && b) inter++;
              if (a || b) union++;
            }
          }
          var sc = union ? inter / union : 0;
          if (sc > iou) iou = sc;
        }
      }
      var pr = SIZE_PRIOR[type];
      var score = iou - Math.abs(hFrac - pr.h) * 0.25 - Math.abs(wFrac - pr.w) * 0.18;
      if (type === "k") {
        // A king is a narrow cross above a wide crown. Solid-blob templates
        // otherwise make every knight/bishop/queen look king-like.
        if (centerTop >= 6 && sideTop <= 5 && topSpan < 0.65) score += 0.08;
        else score -= 0.13;
        if (asym > 0.12) score -= 0.16;
        if (topFill > 0.58) score -= 0.08;
        if (prof[0] <= 0.30 && prof[1] <= 0.35 && prof[3] <= 0.50 && Math.max(prof[5], prof[6]) >= 0.80) score += 0.17;
        if (prof[0] >= 0.45) score -= 0.10;
      } else if (type === "q") {
        if (topTrans >= 6) score += 0.05;
        if (crownFlare > 0.18) score += 0.09;
        if (hFrac >= 0.80) score += 0.03;
        if (asym > 0.14) score -= 0.14;
        if (prof[0] >= 0.32 && prof[0] <= 0.58 && prof[4] >= 0.92) score += 0.15;
        if (prof[0] <= 0.20) score -= 0.08;
      } else if (type === "r") {
        if (topFill > 0.55) score += 0.05;
        if (topSpan < 0.58) score -= 0.06;
        if (crownFlare > 0.32) score -= 0.07;
        if (asym > 0.14) score -= 0.14;
        if (hFrac >= 0.84) score -= 0.06;
      } else if (type === "n") {
        if (asym > 0.10) score += 0.11;
        else score -= 0.03;
        if (prof[0] <= 0.22 && prof[4] >= 0.58) score += 0.09;
        if (prof[0] >= 0.45) score -= 0.13;
      } else if (type === "b") {
        if (centerTop >= 4 && topSpan >= 0.25 && topSpan < 0.80) score += 0.03;
        if (hFrac >= 0.76) score += 0.04;
        if (hFrac <= 0.72) score -= 0.11;
        if (topFill > 0.62) score -= 0.06;
        if (asym > 0.14) score -= 0.12;
        if (prof[0] <= 0.30 && prof[4] <= 0.48 && prof[6] >= 0.58) score += 0.14;
      } else if (type === "p") {
        if (hFrac <= 0.73) score += 0.07;
        if (wFrac <= 0.58) score += 0.03;
        if (hFrac >= 0.80) score -= 0.11;
        if (asym > 0.16) score -= 0.10;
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
      asym: asym,
      topSpan: topSpan,
      centerTop: centerTop,
      sideTop: sideTop,
      maskGrid: grid.map(function (row) {
        return Array.prototype.map.call(row, function (v) { return v > 0.3 ? 1 : 0; });
      }),
      detailGrid: detailGrid
    };
  }

  /* ---------------- Adaptive Board-Level White/Black Clustering ---------------- */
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
    // Only apply adaptive split if both dark and light pieces are clearly present
    if (maxV - minV < 45) return;

    // 1D 2-means clustering initialized at min and max
    var c0 = minV, c1 = maxV;
    for (var iter = 0; iter < 10; iter++) {
      var s0 = 0, n0 = 0, s1 = 0, n1 = 0;
      var mid = (c0 + c1) * 0.5;
      for (var i = 0; i < vals.length; i++) {
        if (vals[i] <= mid) { s0 += vals[i]; n0++; }
        else { s1 += vals[i]; n1++; }
      }
      if (!n0 || !n1) break;
      c0 = s0 / n0;
      c1 = s1 / n1;
    }
    var thresh = (c0 + c1) * 0.5;
    // 2-means centres are pulled by glare-inflated black pieces (a black
    // bishop under glare at 176 vs white at 204+), flipping them white.
    // Choose the split by Otsu separation plus row consistency: armies
    // occupy opposite board halves, so a threshold that puts one white
    // piece alone in the black back rank is likely wrong.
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
        var between = lo.length * (mLo - mean) * (mLo - mean) +
                      hi.length * (mHi - mean) * (mHi - mean);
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
    // Clamp threshold to sensible bounds so extreme glare doesn't invert everything
    thresh = Math.max(92, Math.min(198, thresh));
    for (var j = 0; j < pieces.length; j++) {
      pieces[j].color = pieces[j].brightScore >= thresh ? "w" : "b";
    }
  }

  /* Global type assignment for one colour.
   * Greedy demotion used to sacrifice the true knight (smallest score loss)
   * while a phantom neighbour-bleed "knight" kept its slot. Instead choose
   * every cell's type jointly: maximise total score subject to piece-count
   * limits (K=1, Q<=1, R/B/N<=2, P<=8, no pawns on edge ranks), with an
   * explicit "empty" option so bleed artefacts can be dropped. Exact DP
   * over count states (2*2*3*3*3*9 = 972 states, <=16 cells). */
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
      var s = 0.46;
      if (cell.wFrac < 0.30 || cell.asym > 0.45) s += 0.12; // bleed artefact
      if (cell.conf > 0.72 && cell.wFrac > 0.40) s -= 0.10; // clearly a piece
      return s;
    }
    function keyOf(counts) { return counts.join(","); }
    var dp = {};
    dp[keyOf([0, 0, 0, 0, 0, 0])] = { total: 0, counts: [0, 0, 0, 0, 0, 0], picks: [] };
    cells.forEach(function (item) {
      var next = {};
      var scoreOf = {};
      item.cell.scores.forEach(function (s) { scoreOf[s.type] = s.score; });
      Object.keys(dp).forEach(function (key) {
        var state = dp[key];
        // Option: empty
        var eKey = key;
        var eTotal = state.total + emptyScore(item.cell);
        if (!next[eKey] || eTotal > next[eKey].total) {
          next[eKey] = { total: eTotal, counts: state.counts, picks: state.picks.concat([null]) };
        }
        TYPES.forEach(function (t, ti) {
          if (state.counts[ti] >= LIMITS[t]) return;
          if (t === "p" && (item.r === 0 || item.r === 7)) return;
          var counts = state.counts.slice(); counts[ti]++;
          var k2 = keyOf(counts);
          var total = state.total + (scoreOf[t] != null ? scoreOf[t] : 0);
          // Soft positional prior: an uncastled/back-rank king is far more
          // common in photographed puzzles than a king on f3 while a
          // king-shaped piece sits on e1.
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
      var total = state.total + (state.counts[0] === 1 ? 0.12 : -0.12); // exactly one king
      // Structural completeness: bishop/rook/knight pairs and a queen are
      // the norm in photographed puzzles; tiny bonuses break near-ties
      // toward the complete set instead of a duplicated/missing type.
      if (state.counts[3] === 2) total += 0.08;
      if (state.counts[2] === 2) total += 0.04;
      if (state.counts[4] === 2) total += 0.04;
      if (state.counts[1] === 1) total += 0.02;
      if (!best || total > best.total) best = { total: total, counts: state.counts, picks: state.picks };
    });
    var finalCounts = {};
    TYPES.forEach(function (t, ti) { finalCounts[t] = best.counts[ti]; });
    cells.forEach(function (item, i) {
      var pick = best.picks[i];
      var cell = item.cell;
      if (!pick) { grid[item.r][item.c] = null; return; }
      var scoreOf = {};
      cell.scores.forEach(function (s) { scoreOf[s.type] = s.score; });
      if (cell.rawType == null) {
        cell.rawType = cell.type; cell.rawConf = cell.conf; cell.rawMargin = cell.margin;
      }
      cell.type = pick;
      cell.conf = scoreOf[pick];
      // Margin against the best alternative that the count limits still
      // allow (or empty): global context is real evidence, so a queen
      // forced by elimination is not "uncertain" merely because the raw
      // knight template scored higher on a full knight quota.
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
    var quad = boxOrQuad.quad || quadFromBox(boxOrQuad);
    var H = computeHomography(quad);
    var grid = [], occupied = 0;
    var ref = boardScoreQuad(img, quad).mean;
    for (var r = 0; r < 8; r++) {
      grid.push([]);
      for (var c = 0; c < 8; c++) {
        (function (r, c) {
          var sample = function (fx, fy) {
            var p = applyHomography(H, (c + fx) / 8, (r + fy) / 8);
            return sampleImg(img, p.x, p.y);
          };
          var res = classifyCell(sample, ref);
          grid[r].push(res);
          if (res) occupied++;
        })(r, c);
      }
    }

    // Adaptive illumination-invariant white/black clustering
    clusterPieceColors(grid);

    // Joint type assignment under piece-count limits (see assignTypes).
    if (!opts || !opts.raw) {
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

  function evalQuad(img, quad, ChessCtor, preGrid) {
    var cg = preGrid || classifyGrid(img, { quad: quad });
    var sW = orientationScore(cg.grid, "w", ChessCtor);
    var sB = orientationScore(cg.grid, "b", ChessCtor);
    var orient = sW >= sB ? "w" : "b";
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
          q += Math.min(res.rawMargin != null ? res.rawMargin : res.margin, 0.2) + Math.min(res.rawConf != null ? res.rawConf : res.conf, 0.8) * 0.2;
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
    q += Math.min(boardScoreQuad(img, quad).score, 120) * 0.02;

    var uncertain = {}, confMap = {};
    Object.keys(pos).forEach(function (sq) {
      confMap[sq] = pos[sq].confPct;
      if (pos[sq].margin < 0.055) uncertain[sq] = true;
      delete pos[sq].margin;
      delete pos[sq].confPct;
    });
    return {
      quad: quad,
      grid: cg.grid,
      occupied: cg.occupied,
      orient: orient,
      turn: turn,
      pos: pos,
      uncertain: uncertain,
      confMap: confMap,
      quality: q,
      legal: legal,
      bad: cg.occupied > 34 || cg.occupied < 2 || !legal
    };
  }

  /* Ensemble over nearby quads: classification of a photographed board is
   * extremely sensitive to a 2px grid shift (neighbour bleed flips piece
   * types), so no single quad is trustworthy. Classify the board under
   * ~10 nearby quads (detected, refined, small shifts/scales), average the
   * per-square type scores weighted by board alignment, then run the
   * global count-constrained assignment once on the averaged evidence. */
  function candidateQuads(img, baseQuad, live) {
    var bb = quadBounds(baseQuad);
    var cell = Math.max(bb.w, bb.h) / 8;
    var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2;
    var quads = [baseQuad, refineQuadFull(img, baseQuad)];
    var shifts = live
      ? [[0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]]
      : [[0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03],
         [0.02, 0.02], [-0.02, -0.02], [0.02, -0.02], [-0.02, 0.02]];
    shifts.forEach(function (sh) {
      quads.push(baseQuad.map(function (p) {
        return { x: p.x + sh[0] * cell, y: p.y + sh[1] * cell };
      }));
    });
    if (!live) [0.99, 1.01].forEach(function (s) {
      quads.push(baseQuad.map(function (p) {
        return { x: cx + (p.x - cx) * s, y: cy + (p.y - cy) * s };
      }));
    });
    return quads;
  }

  function ensembleGrid(img, baseQuad, live) {
    var quads = candidateQuads(img, baseQuad, live);
    var agg = [], totalW = 0;
    for (var r = 0; r < 8; r++) { agg.push([]); for (var c = 0; c < 8; c++) agg[r].push(null); }
    quads.forEach(function (q) {
      var bs = boardScoreQuad(img, q);
      var cg = classifyGrid(img, { quad: q }, { raw: true });
      // Weight by how well this quad's reading hangs together, not just
      // board alignment: confident margins and legal piece counts.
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

  function ensembleEval(img, baseQuad, ChessCtor, live) {
    var cg = ensembleGrid(img, baseQuad, live);
    return evalQuad(img, baseQuad, ChessCtor, cg);
  }

  function bestOfQuad(img, quad, ChessCtor) {
    var plain = evalQuad(img, quad, ChessCtor);
    var refined = evalQuad(img, refineQuadFull(img, quad), ChessCtor);
    return refined.quality > plain.quality + 0.8 ? refined : plain;
  }

  function recognizeImage(img, fallbackBox, ChessCtor) {
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    var best = null, usedFallback = false;
    var box = detectBoard(img);
    if (box) best = ensembleEval(img, quadFromBox(box), ChessCtor, false);

    if (best && (best.bad || best.quality < 5.5)) {
      var q0 = best.quad;
      var ex = { x: (q0[1].x - q0[0].x) / 8, y: (q0[1].y - q0[0].y) / 8 };
      var ey = { x: (q0[3].x - q0[0].x) / 8, y: (q0[3].y - q0[0].y) / 8 };
      [[ex.x, ex.y], [-ex.x, -ex.y], [ey.x, ey.y], [-ey.x, -ey.y]].forEach(function (sh) {
        var shifted = q0.map(function (p) { return { x: p.x + sh[0], y: p.y + sh[1] }; });
        var ev = bestOfQuad(img, shifted, ChessCtor);
        if (ev.quality > best.quality) best = ev;
      });
    }

    if (!best || best.bad || best.quality < 13 || best.occupied < 29) {
      // Judge candidate boards by the reading they produce, not board
      // colour score alone: a shifted quad can outscore the true board on
      // muted themes, and an aspect-distorted box can degrade a green one.
      // Screen many candidates cheaply (refine + single classification),
      // then run the full ensemble only on the best few.
      var pool = [];
      if (box) {
        var sq = Math.min(box.w, box.h);
        pool.push(quadFromBox({ x: box.x + (box.w - sq) / 2, y: box.y + (box.h - sq) / 2, w: sq, h: sq }));
        pool.push(quadFromBox(box));
      }
      coarseCandidates(img).slice(0, 1).forEach(function (q) { pool.push(q); });
      // Cell shifts of every pool quad: a board shifted into the UI above
      // it is the common muted-theme failure, and the true quad is often
      // 0.5-1 cell away from the detected one.
      var shiftFracs = [[0, 0.5], [0, 0.75], [0, 1], [0, -0.5], [0, -0.75], [0, -1],
                        [0.75, 0], [-0.75, 0]];
      var basePool = pool.slice();
      basePool.forEach(function (q) {
        var qb = quadBounds(q), cx2 = qb.w / 8, cy2 = qb.h / 8;
        shiftFracs.forEach(function (sh) {
          pool.push(q.map(function (pt) {
            return { x: pt.x + sh[0] * cx2, y: pt.y + sh[1] * cy2 };
          }));
        });
      });
      var screened = [];
      pool.forEach(function (q) {
        var rq = refineQuadFull(img, q);
        screened.push({ quad: rq, align: quadAlignScore(img, rq) });
      });
      screened.sort(function (a, b) { return b.align - a.align; });
      var maxAlign = screened.length ? screened[0].align : 0;
      var bestEnsemble = null;
      for (var i = 0; i < Math.min(screened.length, 3); i++) {
        var ev2 = ensembleEval(img, screened[i].quad, ChessCtor, false);
        ev2._align = screened[i].align;
        if (screened[i].align < maxAlign * 0.88) continue;
        if (!bestEnsemble || ev2.quality > bestEnsemble.quality) bestEnsemble = ev2;
      }
      // Grid alignment identifies the true board even when a shifted quad
      // produces a confident-looking wrong reading, so prefer the aligned
      // ensemble unless its reading is drastically worse.
      if (bestEnsemble && (!best || best.bad || bestEnsemble.quality > best.quality - 2.0)) {
        best = bestEnsemble;
      }
    }
    if (!best && fallbackBox) {
      best = evalQuad(img, quadFromBox(fallbackBox), ChessCtor);
      usedFallback = true;
    }
    if (!best) return null;
    var finalBs = boardScoreQuad(img, best.quad);
    if (finalBs.sep < 20 || finalBs.dev > finalBs.sep * 0.68 || finalBs.score < 10) {
      return null;
    }

    best.box = quadBounds(best.quad);
    best.usedFallback = usedFallback;
    return best;
  }

  /* Fast scan specifically tuned for Live Camera frames (600-900ms loop) */
  function recognizeLiveFrame(img, ChessCtor) {
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    var box = detectBoard(img);
    if (!box) return null;
    var lbs = boardScoreQuad(img, quadFromBox(box));
    if (lbs.sep < 18) return null;
    var ev = ensembleEval(img, quadFromBox(box), ChessCtor, true);
    ev.box = quadBounds(ev.quad);
    return ev;
  }

  /* Temporal vote tracker for live frames.
   * A single live frame jitters (one square flips type/colour), and the old
   * logic re-analysed whenever two consecutive frames were 88% similar, so
   * the suggested move jumped every second. Instead accumulate decaying
   * per-square votes across frames and only expose a consensus position
   * once it is stable and well supported. */
  function createVoteTracker() {
    var votes = {};   // sq -> { "wN"|"bq"|"" : weight }
    var frames = 0;
    var lastKey = null, streak = 0;
    function add(pos, weight) {
      frames++;
      var w = weight == null ? 1 : Math.max(0.5, Math.min(1.3, weight));
      for (var r = 1; r <= 8; r++) for (var c = 0; c < 8; c++) {
        var sq = FILES[c] + r;
        var cell = votes[sq] || (votes[sq] = {});
        Object.keys(cell).forEach(function (k) {
          cell[k] *= 0.80;
          if (cell[k] < 0.01) delete cell[k];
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
      var key = Object.keys(consensus).sort().map(function (sq) {
        return sq + consensus[sq].color + consensus[sq].type;
      }).join(" ");
      if (key === lastKey) streak++; else { lastKey = key; streak = 1; }
      var support = supportN ? supportSum / supportN : 0;
      return {
        pos: consensus,
        key: key,
        frames: frames,
        streak: streak,
        support: support,
        ready: frames >= 4 && streak >= 2 && support >= 0.60
      };
    }
    function reset() { votes = {}; frames = 0; lastKey = null; streak = 0; }
    return { add: add, reset: reset };
  }

  var api = {
    computeHomography: computeHomography,
    applyHomography: applyHomography,
    quadFromBox: quadFromBox,
    quadPoint: quadPoint,
    quadBounds: quadBounds,
    detectBoard: detectBoard,
    coarseCandidates: coarseCandidates,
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
