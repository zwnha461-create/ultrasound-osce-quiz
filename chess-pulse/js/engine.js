/* ============================================================================
 * ChessPulse (برق الشطرنج) — Ultra-Fast Stockfish UCI & Fallback Engine (js/engine.js)
 * Features:
 *  - Background pre-warming so Stockfish is ready before the first move
 *  - Race-free UCI search fencing (stop + isready -> readyok) so stale moves
 *    from previous positions can NEVER overwrite or corrupt the current board
 *  - Strict move legality verification via chess.js on every streamed & final move
 *  - 4 Speed Modes: Bullet (150ms), Blitz (380ms), Puzzle (1.1s), Deep (2.6s)
 *  - Forced-mate early exit (stops immediately on Mate-in-1 / fast Mate-in-2)
 *  - MultiPV (1-3 lines), real Elo/Skill scaling, and Arabic tactical explainer
 * ============================================================================ */
(function (root) {
  "use strict";

  var AR_NAME = { k: "الملك", q: "الوزير", r: "الرخ", b: "الفيل", n: "الحصان", p: "البيدق" };
  var PIECE_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  var FILES = "abcdefgh";

  var SPEED_MODES = {
    bullet: {
      id: "bullet",
      label: "بوليت ⚡",
      desc: "سريع وتكتيكي (~320ms) لمباريات البوليت",
      movetime: 320,
      depth: 14,
      liveInterval: 160,
      voteFrames: 1,
      earlyMateDepth: 4
    },
    blitz: {
      id: "blitz",
      label: "بليتس 🔥",
      desc: "قوة عالية وزمن ممتاز (~700ms)",
      movetime: 700,
      depth: 18,
      liveInterval: 220,
      voteFrames: 2,
      earlyMateDepth: 5
    },
    puzzle: {
      id: "puzzle",
      label: "لغز 🎯",
      desc: "عمق تكتيكي لحل الألغاز الصعبة (~1.8 ثانية)",
      movetime: 1800,
      depth: 22,
      liveInterval: 340,
      voteFrames: 2,
      earlyMateDepth: 6
    },
    deep: {
      id: "deep",
      label: "عميق 🧠",
      desc: "أقصى دقة وعمق للمواقف المعقدة (~3.5 ثانية)",
      movetime: 3500,
      depth: 26,
      liveInterval: 480,
      voteFrames: 2,
      earlyMateDepth: 8
    }
  };

  // PeSTO-inspired piece-square tables (White perspective, rank 8 -> rank 1)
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

  function getSpeedMode(id) {
    return SPEED_MODES[id] || SPEED_MODES.blitz;
  }

  function eloTierName(elo) {
    if (elo < 1300) return "مبتدئ";
    if (elo < 1700) return "هاوٍ";
    if (elo < 2100) return "قوي";
    if (elo < 2500) return "خبير";
    if (elo < 2850) return "أستاذ";
    return "أستاذ خارق";
  }

  function eloParams(elo, modeId) {
    var clamped = Math.max(1000, Math.min(3000, elo || 2600));
    var t = (clamped - 1000) / 2000; // 0..1
    var mode = getSpeedMode(modeId);
    // Scale depth/movetime cleanly within the active speed mode budget
    var depth = Math.max(5, Math.min(mode.depth, Math.round(5 + t * (mode.depth - 5))));
    var movetime = Math.max(90, Math.round(mode.movetime * (0.65 + 0.35 * t)));
    return {
      elo: clamped,
      mode: mode,
      skill: Math.max(0, Math.min(20, Math.round(t * 20))),
      limitStrength: clamped < 2850,
      uciElo: Math.max(1350, Math.min(2850, clamped)),
      depth: depth,
      movetime: movetime
    };
  }

  function isLegalUci(fen, uci, ChessCtor) {
    ChessCtor = ChessCtor || (typeof root.Chess !== "undefined" ? root.Chess : null);
    if (!ChessCtor || !uci || uci.length < 4) return false;
    var from = uci.slice(0, 2), to = uci.slice(2, 4);
    if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to)) return false;
    try {
      var c = new ChessCtor(fen);
      var mv = c.move({ from: from, to: to, promotion: uci[4] || "q" });
      return !!mv;
    } catch (e) {
      return false;
    }
  }

  /* ---------------- Race-Free Stockfish Worker Lifecycle ---------------- */
  var worker = null;
  var workerReadyPromise = null;
  var engineCaps = { limitStrength: false, uciElo: false, multiPv: true, name: "Stockfish" };
  var activeSearch = null;   // currently running UCI search
  var queuedSearch = null;   // next search waiting for readyok fence
  var waitingFence = false;  // true while waiting for readyok after stop
  var searchCounter = 0;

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
        } else if (line.indexOf("uciok") >= 0) {
          w.postMessage("isready");
        } else if (line.indexOf("readyok") >= 0) {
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

  function prewarm() {
    ensureEngine().catch(function () {});
  }

  function dispatchSearch(job) {
    activeSearch = job;
    worker.postMessage("setoption name MultiPV value " + job.multiPv);
    worker.postMessage("setoption name Skill Level value " + job.params.skill);
    if (engineCaps.limitStrength) {
      worker.postMessage("setoption name UCI_LimitStrength value " + (job.params.limitStrength ? "true" : "false"));
      if (job.params.limitStrength && engineCaps.uciElo) {
        worker.postMessage("setoption name UCI_Elo value " + job.params.uciElo);
      }
    }
    worker.postMessage("position fen " + job.fen);
    // At master/3000 strength, use pure movetime so Stockfish searches as deep as the CPU allows
    if (job.params.elo >= 2800) {
      worker.postMessage("go movetime " + job.movetime);
    } else {
      worker.postMessage("go depth " + job.depth + " movetime " + job.movetime);
    }
  }

  function onEngineLine(e) {
    var line = String(e.data || "");

    // Fence completion: Stockfish has fully stopped the previous search
    if (line.indexOf("readyok") >= 0) {
      if (waitingFence) {
        waitingFence = false;
        if (queuedSearch) {
          var next = queuedSearch;
          queuedSearch = null;
          dispatchSearch(next);
        }
      }
      return;
    }

    // Ignore all output while waiting for a stop fence to flush
    if (waitingFence || !activeSearch) return;

    var job = activeSearch;
    if (line.indexOf("info ") === 0 && line.indexOf(" pv ") > 0) {
      var depthM = line.match(/ depth (\d+)/);
      var mpvM = line.match(/ multipv (\d+)/);
      var cpM = line.match(/ score cp (-?\d+)/);
      var mateM = line.match(/ score mate (-?\d+)/);
      var pvM = line.match(/ pv (.+)$/);
      if (pvM) {
        var pv = pvM[1].trim().split(/\s+/);
        // Guard: verify the first move of the PV is actually legal on job.fen
        if (!pv[0] || !isLegalUci(job.fen, pv[0])) return;
        var idx = mpvM ? parseInt(mpvM[1], 10) : 1;
        var entry = {
          multipv: idx,
          depth: depthM ? parseInt(depthM[1], 10) : 0,
          cp: cpM ? parseInt(cpM[1], 10) : null,
          mate: mateM ? parseInt(mateM[1], 10) : null,
          pv: pv
        };
        job.lines[idx] = entry;
        if (idx === 1) job.latest = entry;
        if (job.onInfo) {
          var arr = Object.keys(job.lines)
            .map(function (k) { return job.lines[k]; })
            .sort(function (a, b) { return a.multipv - b.multipv; });
          job.onInfo(job.latest || entry, arr);
        }
        // Forced-mate early exit: don't waste time when Mate-in-1 (or fast Mate-in-2) is found!
        if (!job.earlyStopped && idx === 1 && entry.mate !== null && entry.mate > 0 &&
            job.multiPv === 1 && entry.depth >= job.earlyMateDepth &&
            (entry.mate === 1 || (entry.mate === 2 && job.params.mode.id !== "deep"))) {
          job.earlyStopped = true;
          worker.postMessage("stop");
        }
      }
    } else if (line.indexOf("bestmove") === 0) {
      var parts = line.split(/\s+/);
      var best = parts[1];
      activeSearch = null;
      var linesArr = Object.keys(job.lines)
        .map(function (k) { return job.lines[k]; })
        .sort(function (a, b) { return a.multipv - b.multipv; });
      // Final legality guard
      if (!best || best === "(none)" || !isLegalUci(job.fen, best)) {
        best = (job.latest && job.latest.pv && isLegalUci(job.fen, job.latest.pv[0]))
          ? job.latest.pv[0]
          : null;
      }
      job.resolve({
        bestmove: best,
        info: job.latest || linesArr[0] || null,
        lines: linesArr,
        engineName: engineCaps.name,
        fen: job.fen,
        elapsedMs: Date.now() - job.startedAt
      });
    }
  }

  function cancelActive() {
    if (queuedSearch) {
      var q = queuedSearch;
      queuedSearch = null;
      q.resolve({ bestmove: null, info: null, lines: [], superseded: true });
    }
    if (activeSearch) {
      var old = activeSearch;
      activeSearch = null;
      old.resolve({ bestmove: null, info: old.latest, lines: [], superseded: true });
      if (worker && !waitingFence) {
        waitingFence = true;
        worker.postMessage("stop");
        worker.postMessage("isready");
      }
    }
  }

  /* ---------------- Optional Lichess Cloud Eval (Depth 40-60 in ~90ms) ---------------- */
  function queryLichessCloud(fen, multiPv, timeoutMs) {
    if (typeof fetch !== "function" || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      return Promise.resolve(null);
    }
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || 550);
    var url = "https://lichess.org/api/cloud-eval?fen=" + encodeURIComponent(fen) + "&multiPv=" + (multiPv || 1);
    return fetch(url, {
      method: "GET",
      headers: { "Accept": "application/json" },
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) {
        clearTimeout(timer);
        if (!r.ok) return null;
        return r.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.pvs) || !data.pvs.length) return null;
        var turn = fen.split(" ")[1] === "b" ? "b" : "w";
        var lines = [];
        for (var i = 0; i < data.pvs.length; i++) {
          var item = data.pvs[i];
          if (!item || !item.moves) continue;
          var pv = item.moves.trim().split(/\s+/);
          if (!pv[0] || !isLegalUci(fen, pv[0])) continue;
          // Lichess cloud-eval returns cp/mate from White's perspective; convert to side-to-move perspective
          var cp = item.cp != null ? (turn === "w" ? item.cp : -item.cp) : null;
          var mate = item.mate != null ? (turn === "w" ? item.mate : -item.mate) : null;
          lines.push({
            multipv: i + 1,
            depth: data.depth || 40,
            cp: cp,
            mate: mate,
            pv: pv
          });
        }
        if (!lines.length) return null;
        return {
          bestmove: lines[0].pv[0],
          info: lines[0],
          lines: lines,
          engineName: "Lichess Cloud ☁️",
          source: "cloud",
          fen: fen
        };
      })
      .catch(function () {
        clearTimeout(timer);
        return null;
      });
  }

  function analyze(fen, opts, onInfo) {
    opts = opts || {};
    var modeId = opts.mode || (opts.quick ? "bullet" : "blitz");
    var params = eloParams(opts.elo || 2600, modeId);
    var depth = opts.depth ? Math.min(params.depth, opts.depth) : params.depth;
    var movetime = opts.movetime ? Math.min(params.movetime, opts.movetime) : params.movetime;
    var multiPv = opts.multiPv ? Math.max(1, Math.min(3, opts.multiPv)) : 1;
    var useCloud = opts.cloudEval !== false && params.elo >= 2500;
    var t0 = Date.now();

    var localPromise = ensureEngine().then(function () {
      return new Promise(function (resolve) {
        var job = {
          id: ++searchCounter,
          fen: fen,
          params: params,
          depth: depth,
          movetime: movetime,
          multiPv: multiPv,
          earlyMateDepth: params.mode.earlyMateDepth,
          earlyStopped: false,
          startedAt: t0,
          resolve: resolve,
          latest: null,
          lines: {},
          onInfo: onInfo
        };
        if (activeSearch || waitingFence) {
          cancelActive();
          queuedSearch = job;
          if (!waitingFence && worker) {
            waitingFence = true;
            worker.postMessage("isready");
          }
        } else {
          dispatchSearch(job);
        }
      });
    });

    if (!useCloud) return localPromise;

    // Race Lichess Cloud Eval (depth 40-60 in ~90ms) in parallel with local Stockfish:
    // Zero latency penalty on cache miss, instant grandmaster depth on cache hit!
    return new Promise(function (resolve, reject) {
      var settled = false;
      queryLichessCloud(fen, multiPv, Math.min(550, Math.max(260, movetime))).then(function (cloudRes) {
        if (settled || !cloudRes || !cloudRes.bestmove) return;
        settled = true;
        cloudRes.elapsedMs = Date.now() - t0;
        stop();
        resolve(cloudRes);
      });
      localPromise.then(function (localRes) {
        if (settled) return;
        settled = true;
        resolve(localRes);
      }).catch(function (err) {
        if (settled) return;
        settled = true;
        reject(err);
      });
    });
  }

  function stop() {
    cancelActive();
  }

  /* ---------------- Fast Built-in Fallback Engine ---------------- */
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
    var t0 = Date.now();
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
      engineName: "محرك سريع محلي",
      fen: fen,
      elapsedMs: Date.now() - t0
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
    if (!ChessCtor || !uci || uci.length < 4) return { san: uci || "—", desc: "", reason: "", shortAr: "" };
    var c = new ChessCtor(fen);
    var pc = c.get(uci.slice(0, 2));
    var mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    if (!mv || !pc) return { san: uci, desc: "", reason: "", shortAr: "" };

    var sideAr = pc.color === "w" ? "الأبيض" : "الأسود";
    var name = AR_NAME[pc.type];
    var fromSq = uci.slice(0, 2).toUpperCase();
    var toSq = uci.slice(2, 4).toUpperCase();
    var desc = "";
    var shortAr = name + " " + fromSq + " ← " + toSq;
    var reason = "";

    if (mv.flags.indexOf("k") >= 0) {
      desc = sideAr + ": تبييت قصير (O-O)";
      shortAr = "تبييت قصير O-O";
      reason = "تأمين الملك وتفعيل الرخ فورًا";
    } else if (mv.flags.indexOf("q") >= 0) {
      desc = sideAr + ": تبييت طويل (O-O-O)";
      shortAr = "تبييت طويل O-O-O";
      reason = "تأمين الملك والسيطرة على العمود";
    } else {
      desc = sideAr + ": " + name + " من " + fromSq + " إلى " + toSq;
      if (mv.captured) desc += " ويأخذ " + AR_NAME[mv.captured];
      if (mv.promotion) desc += " ويترقّى إلى " + AR_NAME[mv.promotion];
    }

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
      var parts = c.fen().split(" ");
      parts[1] = pc.color;
      try {
        var probe = new ChessCtor(parts.join(" "));
        var attacks = probe.moves({ square: uci.slice(2, 4), verbose: true }).filter(function (m2) {
          return m2.captured && PIECE_VAL[m2.captured] >= 320;
        });
        if (attacks.length >= 2) {
          reason = "هجوم مزدوج (شوكة) يهدد أكثر من قطعة مهمة";
        } else if (info && info.cp !== null && info.cp > 250) {
          reason = "نقلة حاسمة تمنح أفضلية كاسحة";
        } else {
          reason = "تحسين تمركز القطع والسيطرة على الرقعة";
        }
      } catch (e) {
        reason = "أفضل نقلة تكتيكية متاحة في الموقف";
      }
    }

    return { san: mv.san, desc: desc, reason: reason, shortAr: shortAr };
  }

  var api = {
    AR_NAME: AR_NAME,
    SPEED_MODES: SPEED_MODES,
    getSpeedMode: getSpeedMode,
    eloTierName: eloTierName,
    eloParams: eloParams,
    isLegalUci: isLegalUci,
    setWorkerUrls: setWorkerUrls,
    ensureEngine: ensureEngine,
    prewarm: prewarm,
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
