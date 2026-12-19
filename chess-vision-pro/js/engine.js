/* ============================================================================
 * Chess Vision Pro — Stockfish UCI & Fallback Engine Module (engine.js)
 * Lazy-loaded Stockfish Web Worker with UCI_LimitStrength / Skill Level,
 * MultiPV (1-3 lines), progressive streaming, Arabic tactical explanations,
 * and a strong PST + Alpha-Beta fallback engine.
 * ============================================================================ */
(function (root) {
  "use strict";

  var AR_NAME = { k: "الملك", q: "الوزير", r: "الرخ", b: "الفيل", n: "الحصان", p: "البيدق" };
  var PIECE_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  var FILES = "abcdefgh";

  // Simplified PeSTO-inspired piece-square tables (from White's perspective, rank 8 -> rank 1)
  var PST = {
    p: [
      0,  0,  0,  0,  0,  0,  0,  0,
     50, 50, 50, 50, 50, 50, 50, 50,
     10, 10, 20, 30, 30, 20, 10, 10,
      5,  5, 10, 25, 25, 10,  5,  5,
      0,  0,  0, 22, 22,  0,  0,  0,
      5, -5,-10,  0,  0,-10, -5,  5,
      5, 10, 10,-20,-20, 10, 10,  5,
      0,  0,  0,  0,  0,  0,  0,  0
    ],
    n: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 12, 16, 16, 12,  0,-30,
    -30,  5, 16, 22, 22, 16,  5,-30,
    -30,  0, 16, 22, 22, 16,  0,-30,
    -30,  5, 12, 16, 16, 12,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50
    ],
    b: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  8, 12, 12,  8,  0,-10,
    -10,  6,  6, 12, 12,  6,  6,-10,
    -10,  0, 10, 12, 12, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  6,  0,  0,  0,  0,  6,-10,
    -20,-10,-10,-10,-10,-10,-10,-20
    ],
    r: [
      0,  0,  0,  0,  0,  0,  0,  0,
      5, 10, 10, 10, 10, 10, 10,  5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
      0,  0,  0,  5,  5,  0,  0,  0
    ],
    q: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20
    ],
    k: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20
    ]
  };

  function eloTierName(elo) {
    if (elo < 1300) return "مبتدئ";
    if (elo < 1700) return "هاوٍ";
    if (elo < 2100) return "قوي";
    if (elo < 2500) return "خبير";
    if (elo < 2850) return "قوي جدًا";
    return "أستاذ خارق";
  }

  function eloParams(elo) {
    var clamped = Math.max(1000, Math.min(3000, elo));
    var t = (clamped - 1000) / 2000; // 0..1
    return {
      elo: clamped,
      skill: Math.max(0, Math.min(20, Math.round(t * 20))),
      limitStrength: clamped < 2850,
      uciElo: Math.max(1350, Math.min(2850, clamped)),
      depth: Math.round(6 + t * 16),              // 6 .. 22
      movetime: Math.round(280 * Math.pow(24, t)) // 280ms .. ~6.7s
    };
  }

  /* ---------------- Stockfish Worker Lifecycle ---------------- */
  var worker = null;
  var workerReadyPromise = null;
  var engineCaps = { limitStrength: false, uciElo: false, multiPv: true, name: "Stockfish" };
  var pending = null;
  var workerUrls = [
    "lib/stockfish.js",
    "https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js",
    "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js"
  ];

  function setWorkerUrls(urls) {
    if (Array.isArray(urls) && urls.length) workerUrls = urls.slice();
  }

  function bootWorker(makeWorker) {
    return new Promise(function (resolve, reject) {
      var w;
      try { w = makeWorker(); } catch (e) { reject(e); return; }
      var to = setTimeout(function () {
        try { w.terminate(); } catch (e) {}
        reject(new Error("Stockfish timeout"));
      }, 15000);
      w.onmessage = function (e) {
        var line = String(e.data || "");
        if (line.indexOf("id name ") === 0) {
          engineCaps.name = line.slice(8).trim();
        } else if (line.indexOf("option name UCI_LimitStrength") === 0) {
          engineCaps.limitStrength = true;
        } else if (line.indexOf("option name UCI_Elo") === 0) {
          engineCaps.uciElo = true;
        } else if (line.indexOf("uciok") === 0) {
          w.postMessage("setoption name Hash value 32");
          w.postMessage("isready");
        } else if (line.indexOf("readyok") === 0) {
          clearTimeout(to);
          resolve(w);
        }
      };
      w.onerror = function (err) {
        clearTimeout(to);
        try { w.terminate(); } catch (e) {}
        reject(err || new Error("worker error"));
      };
      w.postMessage("uci");
    });
  }

  function tryUrl(url) {
    // Local relative URL: try direct Worker first (same-origin on GitHub Pages)
    var isRemote = /^https?:\/\//.test(url);
    if (!isRemote) {
      return bootWorker(function () { return new Worker(url); }).catch(function () {
        return fetch(url)
          .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
          .then(function (code) {
            return bootWorker(function () {
              return new Worker(URL.createObjectURL(new Blob([code], { type: "application/javascript" })));
            });
          });
      });
    }
    return fetch(url)
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
      .then(function (code) {
        return bootWorker(function () {
          return new Worker(URL.createObjectURL(new Blob([code], { type: "application/javascript" })));
        });
      });
  }

  function ensureEngine() {
    if (workerReadyPromise) return workerReadyPromise;
    var chain = Promise.reject(new Error("init"));
    workerUrls.forEach(function (url) {
      chain = chain.catch(function () { return tryUrl(url); });
    });
    workerReadyPromise = chain
      .then(function (w) {
        worker = w;
        worker.onmessage = onEngineLine;
        return worker;
      })
      .catch(function (err) {
        workerReadyPromise = null;
        throw err;
      });
    return workerReadyPromise;
  }

  function onEngineLine(e) {
    var line = String(e.data || "");
    if (!pending) return;
    if (line.indexOf("info ") === 0 && line.indexOf(" pv ") > 0) {
      var depthM = line.match(/ depth (\d+)/);
      var mpvM = line.match(/ multipv (\d+)/);
      var cpM = line.match(/ score cp (-?\d+)/);
      var mateM = line.match(/ score mate (-?\d+)/);
      var pvM = line.match(/ pv (.+)$/);
      if (pvM) {
        var idx = mpvM ? parseInt(mpvM[1], 10) : 1;
        var entry = {
          multipv: idx,
          depth: depthM ? parseInt(depthM[1], 10) : 0,
          cp: cpM ? parseInt(cpM[1], 10) : null,
          mate: mateM ? parseInt(mateM[1], 10) : null,
          pv: pvM[1].trim().split(/\s+/)
        };
        pending.lines[idx] = entry;
        if (idx === 1) pending.latest = entry;
        if (pending.onInfo) {
          var arr = Object.keys(pending.lines)
            .map(function (k) { return pending.lines[k]; })
            .sort(function (a, b) { return a.multipv - b.multipv; });
          pending.onInfo(pending.latest || entry, arr);
        }
      }
    } else if (line.indexOf("bestmove") === 0) {
      var parts = line.split(/\s+/);
      var done = pending;
      pending = null;
      var linesArr = Object.keys(done.lines)
        .map(function (k) { return done.lines[k]; })
        .sort(function (a, b) { return a.multipv - b.multipv; });
      done.resolve({
        bestmove: parts[1],
        info: done.latest || linesArr[0] || null,
        lines: linesArr,
        engineName: engineCaps.name
      });
    }
  }

  function analyze(fen, opts, onInfo) {
    opts = opts || {};
    var params = eloParams(opts.elo || 2600);
    var depth = opts.quick ? Math.min(params.depth, 14) : params.depth;
    var movetime = opts.quick ? Math.min(params.movetime, 1400) : params.movetime;
    var multiPv = opts.multiPv ? Math.max(1, Math.min(3, opts.multiPv)) : 1;

    return ensureEngine().then(function () {
      return new Promise(function (resolve) {
        if (pending) {
          var old = pending;
          pending = null;
          worker.postMessage("stop");
          old.resolve({ bestmove: null, info: old.latest, lines: [], superseded: true });
        }
        pending = { resolve: resolve, latest: null, lines: {}, onInfo: onInfo };
        worker.postMessage("setoption name MultiPV value " + multiPv);
        worker.postMessage("setoption name Skill Level value " + params.skill);
        if (engineCaps.limitStrength) {
          worker.postMessage("setoption name UCI_LimitStrength value " + (params.limitStrength ? "true" : "false"));
          if (params.limitStrength && engineCaps.uciElo) {
            worker.postMessage("setoption name UCI_Elo value " + params.uciElo);
          }
        }
        worker.postMessage("position fen " + fen);
        worker.postMessage("go depth " + depth + " movetime " + movetime);
      });
    });
  }

  function stop() {
    if (worker && pending) {
      var old = pending;
      pending = null;
      worker.postMessage("stop");
      old.resolve({ bestmove: null, info: old.latest, lines: [], superseded: true });
    }
  }

  /* ---------------- Upgraded Built-in Fallback Engine ---------------- */
  function evalBoard(c) {
    var score = 0;
    for (var r = 8; r >= 1; r--) {
      for (var f = 0; f < 8; f++) {
        var pc = c.get(FILES[f] + r);
        if (!pc) continue;
        var v = PIECE_VAL[pc.type];
        var idx = pc.color === "w" ? (8 - r) * 8 + f : (r - 1) * 8 + f;
        v += PST[pc.type][idx] || 0;
        score += pc.color === "w" ? v : -v;
      }
    }
    return c.turn() === "w" ? score : -score;
  }

  function mvvLva(m) {
    var s = 0;
    if (m.captured) s += PIECE_VAL[m.captured] * 10 - PIECE_VAL[m.piece];
    if (m.promotion) s += 800;
    if (m.san && m.san.indexOf("+") >= 0) s += 60;
    return s;
  }

  function negamax(c, depth, alpha, beta) {
    if (depth === 0) return evalBoard(c);
    var moves = c.moves({ verbose: true });
    if (!moves.length) return c.in_check() ? -100000 - depth * 100 : 0;
    moves.sort(function (a, b) { return mvvLva(b) - mvvLva(a); });
    var best = -1e9;
    for (var i = 0; i < moves.length; i++) {
      c.move(moves[i]);
      var sc = -negamax(c, depth - 1, -beta, -alpha);
      c.undo();
      if (sc > best) best = sc;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  function fallbackAnalyze(fen, elo, multiPv, ChessCtor) {
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    if (!ChessCtor) return null;
    var c = new ChessCtor(fen);
    var moves = c.moves({ verbose: true });
    if (!moves.length) return null;
    moves.sort(function (a, b) { return mvvLva(b) - mvvLva(a); });
    var searchDepth = elo >= 2200 ? 3 : elo >= 1600 ? 2 : 1;
    var scored = [];
    for (var i = 0; i < moves.length; i++) {
      c.move(moves[i]);
      var sc;
      if (c.in_checkmate()) sc = 100000;
      else sc = -negamax(c, searchDepth - 1, -1e9, 1e9);
      c.undo();
      // Add calibrated human-like noise at lower Elo
      var noise = elo < 1500 ? (Math.random() - 0.5) * (1600 - elo) * 0.25 : 0;
      scored.push({ move: moves[i], score: sc + noise, rawScore: sc });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    var count = Math.min(multiPv || 1, scored.length);
    var lines = [];
    for (var k = 0; k < count; k++) {
      var m = scored[k].move;
      var uci = m.from + m.to + (m.promotion || "");
      var isMate = Math.abs(scored[k].rawScore) > 90000;
      lines.push({
        multipv: k + 1,
        depth: searchDepth + 1,
        cp: isMate ? null : Math.round(scored[k].rawScore),
        mate: isMate ? (scored[k].rawScore > 0 ? 1 : -1) : null,
        pv: [uci]
      });
    }
    return {
      bestmove: lines[0].pv[0],
      info: lines[0],
      lines: lines,
      engineName: "محرك احتياطي محلي"
    };
  }

  /* ---------------- Arabic Tactical Move Explainer ---------------- */
  function uciToSanLine(fen, pv, maxMoves, ChessCtor) {
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    if (!ChessCtor || !pv || !pv.length) return "";
    var c = new ChessCtor(fen), out = [];
    for (var i = 0; i < Math.min(pv.length, maxMoves || 8); i++) {
      var m = pv[i];
      if (!m || m.length < 4) break;
      var mv = c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] || "q" });
      if (!mv) break;
      out.push(mv.san);
    }
    return out.join(" ");
  }

  function describeMove(fen, uci, info, ChessCtor) {
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    if (!ChessCtor || !uci || uci.length < 4) return { san: uci || "—", desc: "", reason: "" };
    var c = new ChessCtor(fen);
    var pc = c.get(uci.slice(0, 2));
    var mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    if (!mv || !pc) return { san: uci, desc: "", reason: "" };

    var sideAr = pc.color === "w" ? "الأبيض" : "الأسود";
    var name = AR_NAME[pc.type];
    var desc = "";
    var reason = "";

    if (mv.flags.indexOf("k") >= 0) {
      desc = sideAr + ": تبييت قصير (O-O)";
      reason = "تأمين الملك وتفعيل الرخ";
    } else if (mv.flags.indexOf("q") >= 0) {
      desc = sideAr + ": تبييت طويل (O-O-O)";
      reason = "تأمين الملك والسيطرة على العمود";
    } else {
      desc = sideAr + ": " + name + " من " + uci.slice(0, 2) + " إلى " + uci.slice(2, 4);
      if (mv.captured) desc += " ويأخذ " + AR_NAME[mv.captured];
      if (mv.promotion) desc += " ويترقّى إلى " + AR_NAME[mv.promotion];
    }

    // Tactical motif detection
    if (mv.san.indexOf("#") >= 0) {
      reason = "كش مات فوري! ♚";
    } else if (info && info.mate !== null && info.mate !== undefined && info.mate > 0) {
      reason = "إجبار على كش مات في " + Math.abs(info.mate) + (Math.abs(info.mate) === 1 ? " نقلة" : " نقلات");
    } else if (mv.promotion) {
      reason = "ترقية حاسمة لكسب أفضلية مادية";
    } else if (mv.captured && PIECE_VAL[mv.captured] > PIECE_VAL[pc.type]) {
      reason = "كسب قطعة أعلى قيمة (" + AR_NAME[mv.captured] + ")";
    } else if (mv.san.indexOf("+") >= 0) {
      reason = "كش تكتيكي يجبر الخصم على الدفاع";
    } else if (mv.captured) {
      reason = "أخذ قطعة لتحسين التفوق المادي";
    } else {
      // Check if destination piece attacks 2+ higher/valuable undefended targets (fork hint)
      var followMoves = c.moves({ verbose: true });
      // Temporarily inspect attacks from destination square by switching turn
      var parts = c.fen().split(" ");
      parts[1] = pc.color;
      try {
        var probe = new ChessCtor(parts.join(" "));
        var attacks = probe.moves({ square: uci.slice(2, 4), verbose: true }).filter(function (m2) {
          return m2.captured && PIECE_VAL[m2.captured] >= 320;
        });
        if (attacks.length >= 2) {
          reason = "هجوم مزدوج يهدد أكثر من قطعة مهمة";
        } else if (info && info.cp !== null && info.cp > 250) {
          reason = "نقلة حاسمة تمنح أفضلية كاسحة";
        } else {
          reason = "تحسين تمركز القطع والسيطرة على الرقعة";
        }
      } catch (e) {
        reason = "أفضل نقلة تكتيكية متاحة في الموقف";
      }
    }

    return { san: mv.san, desc: desc, reason: reason };
  }

  var api = {
    AR_NAME: AR_NAME,
    eloTierName: eloTierName,
    eloParams: eloParams,
    setWorkerUrls: setWorkerUrls,
    ensureEngine: ensureEngine,
    analyze: analyze,
    stop: stop,
    fallbackAnalyze: fallbackAnalyze,
    uciToSanLine: uciToSanLine,
    describeMove: describeMove,
    getCaps: function () { return engineCaps; }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.ChessEngine = api;
  }
})(typeof window !== "undefined" ? window : global);
