/* ============================================================================
 * ChessPulse (برق الشطرنج) — Ultra-Fast Application Controller (js/app.js)
 * Connects ChessVision (tracked CV + move snapping), ChessEngine (pre-warmed
 * race-free Stockfish with Bullet/Blitz/Puzzle/Deep modes), Live Camera +
 * Screen Share, Quad Lock, Side Lock, and Strict Move/Bounds Validation.
 * ============================================================================ */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
  var AR_NAME = { k: "الملك", q: "الوزير", r: "الرخ", b: "الفيل", n: "الحصان", p: "البيدق" };
  var FILES = "abcdefgh";

  var START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  var DEMO_PUZZLES = [
    {
      title: "لغز مات في نقلة (الأبيض يلعب)",
      fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1",
      orient: "w",
      theme: ["#e8edf5", "#5a7fa6"]
    },
    {
      title: "لغز تكتيكي سريع — هجوم الوسط (الأبيض يلعب)",
      fen: "r1bq1rk1/ppp2ppp/2n2n2/3p4/3P4/2NB1N2/PPP2PPP/R1BQ1RK1 w - - 0 1",
      orient: "w",
      theme: ["#f0d9b5", "#b58863"]
    },
    {
      title: "لغز ختام الرخ — كش مات بالصف الأخير (الأبيض يلعب)",
      fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      orient: "w",
      theme: ["#eeeed2", "#769656"]
    }
  ];

  var state = {
    pos: {},
    turn: "w",
    orient: "w",
    sideLock: "auto",   // "auto" | "w" | "b"
    speedMode: "blitz", // "bullet" | "blitz" | "puzzle" | "deep"
    elo: 2600,
    multiPv: false,
    soundOn: false,
    pipActive: false,
    pipCanvas: null,
    pipCtx: null,
    pipVideo: null,
    pipTimer: null,
    lastPipMeta: null,
    cloudEval: true,
    lines: [],
    activeLineIdx: 0,
    boardMode: "play",  // "play" (legal tap-to-move) | "edit" (fix camera pieces)
    legalTargets: {},
    tool: null,
    selected: null,
    uncertain: {},
    confMap: {},
    best: null,
    analyzing: false,
    undoStack: [],
    photoQuad: null,
    photoOrient: "w",
    photoAspect: 1,
    seq: 0,
    // Live streaming state (camera or screen share)
    camStream: null,
    liveSource: null,   // "camera" | "screen"
    facing: "environment",
    torchOn: false,
    liveTimer: null,
    liveFrameW: 0,
    liveFrameH: 0,
    prevQuadPx: null,   // tracked quad in live frame pixel coords
    lockedQuadPx: null, // user-locked quad in live frame pixel coords
    prevSig: null,      // 64-square RGB signature for <1ms diff
    voteTracker: null,
    lockedKey: null,
    lastAnalyzedKey: null,
    hasPosition: false,
    demoIdx: 0
  };

  /* ---------------- Subtle Tactical Audio Ping ---------------- */
  var audioCtx = null;
  function playPing(isMate) {
    if (!state.soundOn) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = isMate ? 880 : 620;
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.11);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.12);
    } catch (e) {}
  }

  /* ---------------- Theme Management (Dark-First) ---------------- */
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem("cp_theme"); } catch (e) {}
    var theme = (saved === "light" || saved === "dark") ? saved : "dark";
    document.documentElement.setAttribute("data-theme", theme);
    syncThemeIcon();
  }

  function isDarkActive() {
    return document.documentElement.getAttribute("data-theme") !== "light";
  }

  function syncThemeIcon() {
    var btn = $("btnTheme");
    if (!btn) return;
    btn.textContent = isDarkActive() ? "☀️" : "🌙";
    btn.title = isDarkActive() ? "تفعيل الوضع النهاري" : "تفعيل الوضع الليلي";
  }

  function toggleTheme() {
    var next = isDarkActive() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("cp_theme", next); } catch (e) {}
    syncThemeIcon();
  }

  /* ---------------- Position & Validation ---------------- */
  function sqName(file, rank) { return FILES[file] + rank; }

  function parseFen(fen) {
    var parts = fen.trim().split(/\s+/), rows = parts[0].split("/");
    if (rows.length !== 8) return false;
    var pos = {};
    for (var r = 0; r < 8; r++) {
      var file = 0, rank = 8 - r;
      for (var i = 0; i < rows[r].length; i++) {
        var ch = rows[r][i];
        if (/\d/.test(ch)) { file += parseInt(ch, 10); continue; }
        var type = ch.toLowerCase();
        if (!GLYPH[type] || file > 7) return false;
        pos[sqName(file, rank)] = { type: type, color: ch === ch.toUpperCase() ? "w" : "b" };
        file++;
      }
      if (file !== 8) return false;
    }
    state.pos = pos;
    state.turn = parts[1] === "b" ? "b" : "w";
    state.uncertain = {};
    state.confMap = {};
    state.hasPosition = true;
    return true;
  }

  function buildFen() {
    return window.ChessVision.posToFen(state.pos, state.turn);
  }

  function fenErrorAr(fen) {
    var wk = 0, bk = 0, total = 0, nw = 0, pawnsBad = false;
    Object.keys(state.pos).forEach(function (sq) {
      var pc = state.pos[sq];
      total++;
      if (pc.color === "w") nw++;
      if (pc.type === "k") { if (pc.color === "w") wk++; else bk++; }
      if (pc.type === "p" && (sq[1] === "1" || sq[1] === "8")) pawnsBad = true;
    });
    if (wk !== 1 || bk !== 1) {
      return "يلزم وجود ملك أبيض واحد وملك أسود واحد (الحالي: أبيض " + wk + "، أسود " + bk + ").";
    }
    if (total > 32 || nw > 16 || total - nw > 16 || pawnsBad) {
      return "توجد قطع زائدة أو بيدق على الصف الأخير — قرّب الكاميرا أو صحّح المربع.";
    }
    if (typeof Chess === "undefined") return "مكتبة الشطرنج لم تُحمّل بعد.";
    var v = new Chess().validate_fen(fen);
    if (!v.valid) return "الوضع المقروء غير قانوني — افتح «تصحيح الرقعة» لتعديله.";
    var opp = state.turn === "w" ? "b" : "w";
    if (new Chess(window.ChessVision.posToFen(state.pos, opp)).in_check()) {
      return "ملك الطرف الآخر في حالة كش! اضغط تبديل الدور أو راجع القطع.";
    }
    var c = new Chess(fen);
    if (c.in_checkmate()) return "الوضع كش مات بالفعل — لا توجد نقلة متاحة.";
    if (c.in_stalemate() || c.in_draw()) return "الوضع تعادل/جمود — لا توجد نقلة متاحة.";
    return "";
  }

  /* ---------------- UI Helpers ---------------- */
  function showBadge(text, kind) {
    $("scanText").textContent = text;
    var el = $("scanBadge");
    el.className = "scan-badge on" + (kind ? " " + kind : "");
  }

  function hideBadge() {
    $("scanBadge").className = "scan-badge";
  }

  function setStatus(msg, kind) {
    var el = $("status");
    el.textContent = msg;
    el.className = "status-box" + (kind ? " " + kind : "");
  }

  function showHud(san, shortAr, ms) {
    $("hudSan").textContent = san || "—";
    $("hudAr").textContent = shortAr || "";
    $("hudMs").textContent = ms != null ? (ms + "ms") : "";
    $("hudMove").hidden = !san;
  }

  function hideHud() {
    $("hudMove").hidden = true;
  }

  function updateEvalBar(whiteCp, mateWhite) {
    var pct = 50;
    if (mateWhite !== null && mateWhite !== undefined) {
      pct = mateWhite > 0 ? 97 : 3;
    } else if (whiteCp !== null && whiteCp !== undefined) {
      var sig = 1 / (1 + Math.exp(-0.004 * whiteCp));
      pct = Math.max(4, Math.min(96, Math.round(sig * 100)));
    }
    $("evalBarFill").style.height = pct + "%";
  }

  function hideResult() {
    $("resultCard").classList.remove("on");
    hideHud();
  }

  function renderMultiPvList(fen) {
    var listEl = $("multipvList");
    if (!state.multiPv || !state.lines || state.lines.length <= 1) {
      listEl.hidden = true;
      listEl.innerHTML = "";
      return;
    }
    listEl.hidden = false;
    listEl.innerHTML = "";
    state.lines.forEach(function (ln, idx) {
      if (!ln.pv || !ln.pv[0]) return;
      var uci = ln.pv[0];
      if (!window.ChessEngine.isLegalUci(fen, uci, Chess)) return;
      var d = window.ChessEngine.describeMove(fen, uci, ln, Chess);
      var evTxt = "—";
      if (ln.mate !== null && ln.mate !== undefined) {
        var mw = state.turn === "w" ? ln.mate : -ln.mate;
        evTxt = (mw > 0 ? "+M" : "-M") + Math.abs(mw);
      } else if (ln.cp !== null && ln.cp !== undefined) {
        var wcp = state.turn === "w" ? ln.cp : -ln.cp;
        evTxt = (wcp >= 0 ? "+" : "") + (wcp / 100).toFixed(2);
      }
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mpv-item" + (idx === state.activeLineIdx ? " active" : "");
      btn.innerHTML =
        '<span class="mpv-san">' + d.san + "</span>" +
        '<span class="mpv-pv">' + window.ChessEngine.uciToSanLine(fen, ln.pv, 6, Chess) + "</span>" +
        '<span class="mpv-eval">' + evTxt + "</span>";
      btn.addEventListener("click", function () {
        state.activeLineIdx = idx;
        state.best = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4], fen: fen, uci: uci };
        showHud(d.san, d.shortAr, null);
        drawArrows();
        renderMultiPvList(fen);
      });
      listEl.appendChild(btn);
    });
  }

  function showResult(info, fen) {
    $("resSan").textContent = info.san;
    $("resDesc").textContent = info.desc;
    $("resReason").textContent = info.reason || "";
    $("resEval").textContent = info.evalText;
    $("resElo").textContent = state.elo;
    $("resDepth").textContent = info.depth || "—";
    $("resTime").textContent = info.elapsedMs != null ? (info.elapsedMs + "ms") : "—";
    $("resTurnLabel").textContent = state.turn === "w" ? "دور الأبيض ⇄" : "دور الأسود ⇄";
    if (info.mate) {
      $("resMateChip").hidden = false;
      $("resMate").textContent = Math.abs(info.mate);
    } else {
      $("resMateChip").hidden = true;
    }
    $("resPv").textContent = info.pvSan || "";
    renderMultiPvList(fen);
    $("resultCard").classList.add("on");
  }

  /* ---------------- Strict Validated SVG Overlay (NEVER Draws Outside Board!) ---------------- */
  function validSquareName(sq) {
    return typeof sq === "string" && /^[a-h][1-8]$/.test(sq);
  }

  function arrowSvg(from, to, center, cell, isSecondary) {
    if (!validSquareName(from) || !validSquareName(to) || from === to) return "";
    var a = center(from), b = center(to);
    if (!a || !b || !isFinite(a.x) || !isFinite(a.y) || !isFinite(b.x) || !isFinite(b.y)) return "";
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return "";
    var ux = dx / len, uy = dy / len, px = -uy, py = ux;
    var sx = a.x + ux * cell * 0.28, sy = a.y + uy * cell * 0.28;
    var ex = b.x - ux * cell * 0.34, ey = b.y - uy * cell * 0.34;
    var hx1 = ex - ux * cell * 0.26 + px * cell * 0.20;
    var hy1 = ey - uy * cell * 0.26 + py * cell * 0.20;
    var hx2 = ex - ux * cell * 0.26 - px * cell * 0.20;
    var hy2 = ey - uy * cell * 0.26 - py * cell * 0.20;

    if (isSecondary) {
      return (
        '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#94a3b8" stroke-width="' + (cell * 0.10) + '" stroke-linecap="round" opacity="0.55"/>' +
        '<polygon points="' + b.x + "," + b.y + " " + hx1 + "," + hy1 + " " + hx2 + "," + hy2 + '" fill="#94a3b8" opacity="0.65"/>'
      );
    }

    return (
      '<circle cx="' + a.x + '" cy="' + a.y + '" r="' + (cell * 0.42) + '" fill="rgba(6,182,212,0.18)" stroke="#22d3ee" stroke-width="' + (cell * 0.095) + '">' +
        '<animate attributeName="r" values="' + (cell * 0.37) + ";" + (cell * 0.46) + ";" + (cell * 0.37) + '" dur="1.15s" repeatCount="indefinite"/>' +
        '<animate attributeName="stroke-opacity" values="1;0.45;1" dur="1.15s" repeatCount="indefinite"/>' +
      "</circle>" +
      '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#082f49" stroke-width="' + (cell * 0.22) + '" stroke-linecap="round" opacity="0.68"/>' +
      '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#22d3ee" stroke-width="' + (cell * 0.15) + '" stroke-linecap="round" opacity="0.96"/>' +
      '<polygon points="' + b.x + "," + b.y + " " + hx1 + "," + hy1 + " " + hx2 + "," + hy2 + '" fill="#fbbf24" stroke="#082f49" stroke-width="' + (cell * 0.03) + '" opacity="0.98"/>' +
      '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + (cell * 0.13) + '" fill="#fef3c7" stroke="#b45309" stroke-width="' + (cell * 0.045) + '"/>'
    );
  }

  function displayCell(file, rank) {
    return state.orient === "w" ? { col: file, row: 8 - rank } : { col: 7 - file, row: rank - 1 };
  }

  function cellToSquare(col, row) {
    return state.orient === "w" ? sqName(col, 8 - row) : sqName(7 - col, row + 1);
  }

  function boardCenter(sq) {
    var c = displayCell(FILES.indexOf(sq[0]), parseInt(sq[1], 10));
    return { x: (c.col + 0.5) * 100, y: (c.row + 0.5) * 100 };
  }

  function photoCenter(sq) {
    var file = FILES.indexOf(sq[0]), rank = parseInt(sq[1], 10);
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
    var col = state.photoOrient === "w" ? file : 7 - file;
    var row = state.photoOrient === "w" ? 8 - rank : rank - 1;
    var u = Math.max(0.06, Math.min(0.94, (col + 0.5) / 8));
    var v = Math.max(0.06, Math.min(0.94, (row + 0.5) / 8));
    var p = window.ChessVision.quadPoint(state.photoQuad, u, v);
    // Strict clamp inside normalized image bounds [0, 1]
    var x = Math.max(0.01, Math.min(0.99, p.x)) * 1000;
    var y = Math.max(0.01, Math.min(0.99, p.y)) * 1000 * state.photoAspect;
    return { x: x, y: y };
  }

  function drawArrows() {
    var bo = $("boardOverlay"), po = $("photoOverlay");
    var secArrowsBoard = "";
    var secArrowsPhoto = "";

    // Strict guard: only draw state.best if it's legal on the current board!
    var safeBest = null;
    if (state.best && validSquareName(state.best.from) && validSquareName(state.best.to)) {
      var curFen = buildFen();
      if (state.best.fen === curFen && window.ChessEngine.isLegalUci(curFen, state.best.uci, Chess)) {
        safeBest = state.best;
      }
    }

    if (safeBest && state.multiPv && state.lines && state.lines.length > 1) {
      state.lines.forEach(function (ln, idx) {
        if (idx === state.activeLineIdx || !ln.pv || !ln.pv[0]) return;
        var u = ln.pv[0];
        if (!window.ChessEngine.isLegalUci(safeBest.fen, u, Chess)) return;
        secArrowsBoard += arrowSvg(u.slice(0, 2), u.slice(2, 4), boardCenter, 100, true);
      });
    }

    bo.innerHTML = safeBest
      ? '<svg viewBox="0 0 800 800" aria-hidden="true">' +
        secArrowsBoard +
        arrowSvg(safeBest.from, safeBest.to, boardCenter, 100, false) +
        "</svg>"
      : "";

    if (!state.photoQuad) {
      po.hidden = true;
      po.innerHTML = "";
      return;
    }

    var H = 1000 * state.photoAspect;
    var pts = state.photoQuad.map(function (p) {
      return (Math.max(0, Math.min(1, p.x)) * 1000) + "," + (Math.max(0, Math.min(1, p.y)) * H);
    }).join(" ");
    var bb = window.ChessVision.quadBounds(state.photoQuad);
    var cell = Math.max(bb.w, bb.h / state.photoAspect) * 1000 / 8;

    if (safeBest && state.multiPv && state.lines && state.lines.length > 1) {
      state.lines.forEach(function (ln, idx) {
        if (idx === state.activeLineIdx || !ln.pv || !ln.pv[0]) return;
        var u = ln.pv[0];
        if (!window.ChessEngine.isLegalUci(safeBest.fen, u, Chess)) return;
        secArrowsPhoto += arrowSvg(u.slice(0, 2), u.slice(2, 4), photoCenter, cell, true);
      });
    }

    var frameColor = state.lockedQuadPx ? "#fbbf24" : "#22d3ee";
    var svg = '<svg viewBox="0 0 1000 ' + H + '" preserveAspectRatio="none" aria-hidden="true">';
    svg += '<polygon points="' + pts + '" fill="none" stroke="' + frameColor + '" stroke-width="' + Math.max(2.5, cell * 0.045) + '" opacity="0.9"/>';
    state.photoQuad.forEach(function (p) {
      svg += '<circle cx="' + (Math.max(0, Math.min(1, p.x)) * 1000) + '" cy="' + (Math.max(0, Math.min(1, p.y)) * H) + '" r="' + Math.max(4, cell * 0.075) + '" fill="' + frameColor + '"/>';
    });

    Object.keys(state.uncertain).forEach(function (sq) {
      var pt = photoCenter(sq);
      if (pt) {
        svg += '<circle cx="' + (pt.x + cell * 0.28) + '" cy="' + (pt.y - cell * 0.28) + '" r="' + Math.max(4, cell * 0.085) + '" fill="#fbbf24" stroke="#070b12" stroke-width="2"/>';
      }
    });

    if (safeBest) {
      svg += secArrowsPhoto + arrowSvg(safeBest.from, safeBest.to, photoCenter, cell, false);
    }
    svg += "</svg>";
    po.innerHTML = svg;
    po.hidden = false;
  }

  /* ---------------- Correction Board & Quick Swap ---------------- */
  function updateUncertainPill() {
    var count = Object.keys(state.uncertain).length;
    var pill = $("uncPill");
    if (count > 0) {
      pill.textContent = count + " غير مؤكد";
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }
  }

  function updateConfidencePill(pct) {
    var pill = $("confPill");
    if (!pill) return;
    if (pct == null) { pill.hidden = true; return; }
    pill.textContent = "دقة " + pct + "%";
    pill.className = "conf-pill " + (pct >= 82 ? "high" : pct >= 65 ? "mid" : "low");
    pill.hidden = false;
  }

  function showQuickSwap(sq) {
    var box = $("quickSwap");
    if (!sq) { box.hidden = true; return; }
    box.hidden = false;
    $("quickSwapSq").textContent = sq.toUpperCase();
    var grid = $("quickSwapGrid");
    grid.innerHTML = "";
    ["w", "b"].forEach(function (color) {
      ["k", "q", "r", "b", "n", "p"].forEach(function (type) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = GLYPH[type];
        b.className = color === "w" ? "pw" : "pb";
        b.title = (color === "w" ? "أبيض " : "أسود ") + AR_NAME[type];
        b.addEventListener("click", function () {
          state.pos[sq] = { type: type, color: color };
          delete state.uncertain[sq];
          state.selected = null;
          box.hidden = true;
          renderBoard();
          analyzeCurrent();
        });
        grid.appendChild(b);
      });
    });
    var emptyBtn = document.createElement("button");
    emptyBtn.type = "button";
    emptyBtn.className = "tool";
    emptyBtn.textContent = "تفريغ المربع";
    emptyBtn.addEventListener("click", function () {
      delete state.pos[sq];
      delete state.uncertain[sq];
      state.selected = null;
      box.hidden = true;
      renderBoard();
      analyzeCurrent();
    });
    grid.appendChild(emptyBtn);
  }

  function renderBoard() {
    var board = $("board");
    board.innerHTML = "";
    for (var row = 0; row < 8; row++) {
      for (var col = 0; col < 8; col++) {
        var sq = cellToSquare(col, row);
        var file = FILES.indexOf(sq[0]), rank = parseInt(sq[1], 10);
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sq " + ((file + rank) % 2 === 0 ? "d" : "l");
        btn.dataset.sq = sq;
        btn.setAttribute("aria-label", sq);
        if (state.selected === sq) btn.classList.add("sel");
        if (state.boardMode === "play" && state.legalTargets[sq]) btn.classList.add("legal-dst");
        var pc = state.pos[sq];
        if (pc) {
          var s = document.createElement("span");
          s.className = "pc " + pc.color;
          s.textContent = GLYPH[pc.type];
          btn.appendChild(s);
        }
        if (col === 0) {
          var rc = document.createElement("span");
          rc.className = "coord rank";
          rc.textContent = rank;
          btn.appendChild(rc);
        }
        if (row === 7) {
          var fc = document.createElement("span");
          fc.className = "coord file";
          fc.textContent = sq[0];
          btn.appendChild(fc);
        }
        if (state.uncertain[sq]) {
          var u = document.createElement("span");
          u.className = "unc-dot";
          btn.appendChild(u);
        }
        btn.addEventListener("click", onSquareTap);
        board.appendChild(btn);
      }
    }
    updateUncertainPill();
    drawArrows();
  }

  function computeLegalTargets(sq) {
    var map = {};
    if (!sq) return map;
    try {
      var c = new Chess(buildFen());
      var moves = c.moves({ square: sq, verbose: true });
      moves.forEach(function (m) { map[m.to] = true; });
    } catch (e) {}
    return map;
  }

  function onSquareTap(e) {
    var sq = e.currentTarget.dataset.sq;

    // PLAY MODE: fast, 100%-legal tap-to-move for Bullet/Blitz/Puzzles
    if (state.boardMode === "play") {
      if (state.selected && state.legalTargets[sq]) {
        var fenBefore = buildFen();
        try {
          var c = new Chess(fenBefore);
          var mv = c.move({ from: state.selected, to: sq, promotion: "q" });
          if (mv) {
            state.undoStack.push(fenBefore);
            parseFen(c.fen());
            state.selected = null;
            state.legalTargets = {};
            state.best = null;
            hideResult();
            renderBoard();
            if (c.game_over()) {
              showBadge(c.in_checkmate() ? "كش مات! ♚" : "تعادل");
              setStatus(c.in_checkmate() ? "انتهت اللعبة بكش مات ♚" : "انتهت اللعبة بالتعادل.");
              return;
            }
            analyzeCurrent();
            return;
          }
        } catch (err) {}
      }
      var pc = state.pos[sq];
      if (pc && pc.color === state.turn && state.selected !== sq) {
        state.selected = sq;
        state.legalTargets = computeLegalTargets(sq);
      } else {
        state.selected = null;
        state.legalTargets = {};
      }
      renderBoard();
      return;
    }

    // EDIT MODE: fix misread pieces with 1 tap
    if (state.tool === "erase") {
      delete state.pos[sq];
      delete state.uncertain[sq];
      state.selected = null;
      showQuickSwap(null);
      renderBoard();
      return;
    }
    if (state.tool) {
      state.pos[sq] = { type: state.tool.type, color: state.tool.color };
      delete state.uncertain[sq];
      state.selected = null;
      showQuickSwap(null);
      renderBoard();
      return;
    }
    if (state.selected && state.selected !== sq && state.pos[state.selected]) {
      state.pos[sq] = state.pos[state.selected];
      delete state.pos[state.selected];
      delete state.uncertain[sq];
      delete state.uncertain[state.selected];
      state.selected = null;
      showQuickSwap(null);
      renderBoard();
      analyzeCurrent();
      return;
    }
    state.selected = state.selected === sq ? null : sq;
    showQuickSwap(state.selected);
    renderBoard();
  }

  function buildPalette() {
    var pal = $("palette");
    pal.innerHTML = "";
    ["w", "b"].forEach(function (color) {
      ["k", "q", "r", "b", "n", "p"].forEach(function (type) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = GLYPH[type];
        b.className = color === "w" ? "pw" : "pb";
        b.setAttribute("aria-pressed", "false");
        b.dataset.tool = color + type;
        b.addEventListener("click", function () {
          var same = state.tool && state.tool.type === type && state.tool.color === color;
          state.tool = same ? null : { type: type, color: color };
          showQuickSwap(null);
          refreshPalette();
        });
        pal.appendChild(b);
      });
    });
    var er = document.createElement("button");
    er.type = "button"; er.className = "tool"; er.textContent = "ممحاة"; er.dataset.tool = "erase";
    er.setAttribute("aria-pressed", "false");
    er.addEventListener("click", function () {
      state.tool = state.tool === "erase" ? null : "erase";
      showQuickSwap(null);
      refreshPalette();
    });
    pal.appendChild(er);

    var mv = document.createElement("button");
    mv.type = "button"; mv.className = "tool"; mv.textContent = "نقل سريع"; mv.dataset.tool = "move";
    mv.setAttribute("aria-pressed", "true");
    mv.addEventListener("click", function () { state.tool = null; refreshPalette(); });
    pal.appendChild(mv);
  }

  function refreshPalette() {
    $("palette").querySelectorAll("button").forEach(function (b) {
      var t = b.dataset.tool, on = false;
      if (t === "move") on = !state.tool;
      else if (t === "erase") on = state.tool === "erase";
      else on = !!(state.tool && state.tool.color + state.tool.type === t);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  /* ---------------- Speed Mode, Side Lock & Elo UI ---------------- */
  function syncSpeedUI() {
    document.querySelectorAll("#modeGroup .seg-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.mode === state.speedMode);
    });
    var m = window.ChessEngine.getSpeedMode(state.speedMode);
    if (state.voteTracker) state.voteTracker.setRequiredFrames(m.voteFrames);
    syncEloUI();
  }

  function syncSideUI() {
    document.querySelectorAll("#sideGroup .seg-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.side === state.sideLock);
    });
  }

  function syncEloUI() {
    $("eloVal").textContent = state.elo;
    $("eloTier").textContent = window.ChessEngine.eloTierName(state.elo);
    $("eloSlider").value = state.elo;
    var p = window.ChessEngine.eloParams(state.elo, state.speedMode);
    $("eloNote").textContent =
      p.mode.label + " • " + p.mode.desc + " — مهارة " + p.skill + "/20، عمق حتى " + p.depth + " (" + p.movetime + "ms).";
    document.querySelectorAll(".preset-btn").forEach(function (btn) {
      btn.classList.toggle("active", parseInt(btn.dataset.elo, 10) === state.elo);
    });
  }

  /* ---------------- Analysis Pipeline (Zero-Lag Streaming + Strict Legality) ---------------- */
  function finishWithMove(fen, uci, info, lines, elapsedMs, note) {
    if (!window.ChessEngine.isLegalUci(fen, uci, Chess)) return null;
    state.lines = lines && lines.length ? lines : (info ? [info] : []);
    state.activeLineIdx = 0;
    state.best = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4], fen: fen, uci: uci };
    state.lastAnalyzedKey = fen + "|" + state.elo + "|" + state.speedMode + "|" + (state.multiPv ? 3 : 1);
    drawArrows();

    var d = window.ChessEngine.describeMove(fen, uci, info, Chess);
    var evalText = "—", mateWhite = null, whiteCp = null;
    if (info && info.mate !== null && info.mate !== undefined) {
      mateWhite = state.turn === "w" ? info.mate : -info.mate;
      evalText = mateWhite > 0 ? "مات للأبيض" : "مات للأسود";
    } else if (info && info.cp !== null && info.cp !== undefined) {
      whiteCp = state.turn === "w" ? info.cp : -info.cp;
      evalText = (whiteCp >= 0 ? "+" : "") + (whiteCp / 100).toFixed(2);
    }
    updateEvalBar(whiteCp, mateWhite);
    showHud(d.san, d.shortAr, elapsedMs);
    showResult({
      san: d.san,
      desc: d.desc,
      reason: d.reason,
      evalText: evalText,
      depth: info ? info.depth : 0,
      elapsedMs: elapsedMs,
      mate: mateWhite,
      pvSan: info && info.pv ? window.ChessEngine.uciToSanLine(fen, info.pv, 8, Chess) : d.san
    }, fen);

    state.lastPipMeta = {
      san: d.san,
      from: from,
      to: to,
      evalText: evalText,
      depth: info ? info.depth : 0,
      mate: !!(info && info.mate)
    };
    if (state.pipActive) renderPipFrame();
    playPing(!!(info && info.mate));
    showBadge("⚡ " + d.san + (d.reason ? " • " + d.reason : ""));
    setStatus((note || "") + d.desc + (elapsedMs != null ? " (" + elapsedMs + "ms)" : "") + ".");
    return d;
  }

  function analyzeCurrent(opts) {
    opts = opts || {};
    var fen = buildFen();
    var err = fenErrorAr(fen);
    if (err) {
      state.best = null;
      drawArrows();
      hideHud();
      setStatus(err, "warn");
      showBadge("الوضع يحتاج تصحيحًا", "warn");
      return Promise.resolve(null);
    }

    var modeId = opts.mode || state.speedMode;
    var modeCfg = window.ChessEngine.getSpeedMode(modeId);
    state.analyzing = true;
    var seq = ++state.seq;
    var tStart = Date.now();
    var turnAr = state.turn === "w" ? "الأبيض" : "الأسود";
    showBadge(opts.verify ? "🔍 إعادة حساب عميقة للتأكد…" : ("⚡ تحليل " + turnAr + " (" + modeCfg.label + ")…"));

    var lastShown = "";
    var watchdogMs = Math.max(4500, modeCfg.movetime * 4);
    var watchdog = setTimeout(function () {
      if (seq !== state.seq || !state.analyzing) return;
      state.seq++;
      state.analyzing = false;
      var fb = window.ChessEngine.fallbackAnalyze(fen, state.elo, state.multiPv ? 3 : 1, Chess);
      if (fb) finishWithMove(fen, fb.bestmove, fb.info, fb.lines, Date.now() - tStart, "محرك محلي فوري: ");
    }, watchdogMs);

    return window.ChessEngine.analyze(fen, {
      elo: opts.verify ? Math.max(state.elo, 3000) : state.elo,
      mode: modeId,
      multiPv: state.multiPv ? 3 : 1,
      cloudEval: state.cloudEval
    }, function (topInfo, allLines) {
      if (seq !== state.seq) return;
      if (topInfo && topInfo.pv && topInfo.pv[0]) {
        var uci = topInfo.pv[0];
        if (!window.ChessEngine.isLegalUci(fen, uci, Chess)) return;
        state.lines = allLines || [topInfo];
        state.activeLineIdx = 0;
        var d = window.ChessEngine.describeMove(fen, uci, topInfo, Chess);
        if (uci !== lastShown) {
          lastShown = uci;
          state.best = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4], fen: fen, uci: uci };
          drawArrows();
          showHud(d.san, d.shortAr, Date.now() - tStart);
        }
        if (topInfo.mate !== null && topInfo.mate !== undefined) {
          updateEvalBar(null, state.turn === "w" ? topInfo.mate : -topInfo.mate);
        } else if (topInfo.cp !== null && topInfo.cp !== undefined) {
          updateEvalBar(state.turn === "w" ? topInfo.cp : -topInfo.cp, null);
        }
      }
    }).then(function (res) {
      clearTimeout(watchdog);
      if (seq !== state.seq) return null;
      state.analyzing = false;
      if (!res || res.superseded || !res.bestmove || res.bestmove === "(none)") return null;
      var info = res.info || { depth: 0, cp: null, mate: null, pv: [res.bestmove] };
      var srcNote = res.source === "cloud" ? "☁️ سحابي (عمق " + (info.depth || 40) + "): " : "";
      if (opts.verify) {
        if (opts.prevUci && res.bestmove === opts.prevUci) {
          srcNote = "✅ مؤكدة (أفضل نقلة • عمق " + (info.depth || "—") + "): " + srcNote;
        } else if (opts.prevUci && res.bestmove !== opts.prevUci) {
          srcNote = "⚡ وُجدت نقلة أقوى (عمق " + (info.depth || "—") + "): " + srcNote;
        } else {
          srcNote = "✅ تحقق عميق: " + srcNote;
        }
      }
      var dDone = finishWithMove(fen, res.bestmove, info, res.lines, res.elapsedMs || (Date.now() - tStart), srcNote);
      if (opts.verify && dDone) {
        if (opts.prevUci && res.bestmove === opts.prevUci) {
          showBadge("✅ مؤكدة: " + dDone.san + " (عمق " + (info.depth || "—") + ")");
        } else if (opts.prevUci && res.bestmove !== opts.prevUci) {
          showBadge("⚡ نقلة أقوى: " + dDone.san + " (عمق " + (info.depth || "—") + ")");
        }
      }
      return res;
    }).catch(function () {
      clearTimeout(watchdog);
      if (seq !== state.seq) return null;
      state.analyzing = false;
      var fb = window.ChessEngine.fallbackAnalyze(fen, state.elo, state.multiPv ? 3 : 1, Chess);
      if (fb) {
        finishWithMove(fen, fb.bestmove, fb.info, fb.lines, Date.now() - tStart, "محرك محلي سريع: ");
        return fb;
      }
      showBadge("تعذّر التحليل — أعد المحاولة", "err");
      setStatus("تعذّر تشغيل المحرك. اضغط «حلّل الآن» أو حدّث الصفحة.", "err");
      return null;
    });
  }

  function recalculateDeep() {
    var btn = $("btnRecalc");
    var fen = buildFen();
    var prevUci = (state.best && state.best.fen === fen) ? state.best.uci : null;
    if (btn) {
      btn.disabled = true;
      btn.classList.add("verifying");
      btn.textContent = "⏳ جارٍ التحقق…";
    }
    setStatus("جارٍ إعادة الحساب بأقصى عمق (3000 Elo + عميق) للتأكد من أفضل نقلة…");
    return analyzeCurrent({ mode: "deep", verify: true, prevUci: prevUci }).then(function (res) {
      if (btn) {
        btn.disabled = false;
        btn.classList.remove("verifying");
        btn.textContent = "🔄 إعادة الحساب";
      }
      return res;
    });
  }

  function applyBestAndReply() {
    if (!state.best || state.analyzing) return;
    var fen = buildFen();
    if (state.best.fen !== fen) {
      analyzeCurrent();
      return;
    }
    state.undoStack.push(fen);
    var c = new Chess(fen);
    var mv = c.move({ from: state.best.from, to: state.best.to, promotion: state.best.promotion || "q" });
    if (!mv) return;
    parseFen(c.fen());
    state.best = null;
    hideResult();
    renderBoard();
    if (c.game_over()) {
      showBadge(c.in_checkmate() ? "كش مات! تم حل اللغز ♚" : "تعادل");
      setStatus(c.in_checkmate() ? "كش مات! تم حل اللغز بنجاح ♚" : "انتهت اللعبة بالتعادل.");
      return;
    }
    setStatus("تم تنفيذ " + mv.san + " — جارٍ حساب رد الخصم…");
    analyzeCurrent({ mode: "bullet" }).then(function (res) {
      if (!res || !state.best) return;
      var c2 = new Chess(buildFen());
      var reply = c2.move({ from: state.best.from, to: state.best.to, promotion: state.best.promotion || "q" });
      if (!reply) return;
      parseFen(c2.fen());
      state.best = null;
      hideResult();
      renderBoard();
      if (c2.game_over()) {
        setStatus(c2.in_checkmate() ? "كش مات بعد رد الخصم." : "انتهت اللعبة بعد رد الخصم.");
        return;
      }
      setStatus("رد الخصم بـ " + reply.san + " — جارٍ حساب نقلتك التالية…");
      analyzeCurrent();
    });
  }

  /* ---------------- Image Capture, Upload, Drop & Paste ---------------- */
  function canvasToImg(canvas) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var d = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { data: d.data, width: canvas.width, height: canvas.height };
  }

  function showShot(canvas) {
    var shot = $("shot");
    shot.src = canvas.toDataURL("image/jpeg", 0.92);
    shot.hidden = false;
    $("video").hidden = true;
    $("stageEmpty").style.display = "none";
    $("guide").hidden = true;
    $("livePill").hidden = true;
    state.photoAspect = canvas.height / canvas.width;
    var stage = $("stage");
    stage.style.aspectRatio = canvas.width + " / " + canvas.height;
    stage.style.setProperty("--ar", canvas.width / canvas.height);
  }

  function applyRecognition(res, sourceLabel, imgW, imgH) {
    state.pos = res.pos;
    state.uncertain = res.uncertain || {};
    state.confMap = res.confMap || {};
    state.orient = res.orient;
    state.turn = state.sideLock !== "auto" ? state.sideLock : res.turn;
    state.selected = null;
    state.best = null;
    hideResult();
    state.hasPosition = true;
    state.photoOrient = res.orient;
    state.photoQuad = res.quad.map(function (p) { return { x: p.x / imgW, y: p.y / imgH }; });
    renderBoard();
    updateConfidencePill(res.confidencePct);

    var unc = Object.keys(state.uncertain).length;
    var err = fenErrorAr(buildFen());
    if (err && state.sideLock !== "auto") {
      // If locked side isn't legal (e.g. opponent is in check), fallback to detected turn
      state.turn = res.turn;
      err = fenErrorAr(buildFen());
    }
    if (err) {
      showBadge("قرأت الرقعة لكن الوضع غير قانوني — صحّح القطع تحت", "warn");
      setStatus(sourceLabel + ": تم رصد " + res.occupied + " قطعة، لكن " + err, "warn");
      if (window._setBoardMode) window._setBoardMode("edit");
      return false;
    }
    var msg = sourceLabel + ": رُصدت " + res.occupied + " قطعة (" +
      (res.orient === "w" ? "الأبيض بالأسفل" : "الأسود بالأسفل") +
      "، الدور على " + (state.turn === "w" ? "الأبيض" : "الأسود") + ").";
    if (unc) msg += " (" + unc + " مربع للمراجعة).";
    showBadge("تم رصد الرقعة ✓ جارٍ التحليل…");
    setStatus(msg);
    analyzeCurrent();
    return true;
  }

  function recognizeCanvas(canvas, sourceLabel) {
    try {
      var img = canvasToImg(canvas);
      var side = Math.min(canvas.width, canvas.height) * 0.94;
      var fb = { x: (canvas.width - side) / 2, y: (canvas.height - side) / 2, w: side, h: side, found: false };
      var lockedOrient = state.sideLock !== "auto" ? state.sideLock : null;
      var res = window.ChessVision.recognizeImage(img, fb, Chess, lockedOrient);
      if (!res || res.occupied < 2) {
        state.photoQuad = null;
        state.best = null;
        drawArrows();
        showBadge("لم تُرصد رقعة واضحة — قرّب الصورة", "warn");
        setStatus("لم أجد رقعة شطرنج واضحة. صوّر الرقعة كاملة بإضاءة جيدة أو الصق لقطة شاشة مباشرة.", "warn");
        return;
      }
      applyRecognition(res, sourceLabel, canvas.width, canvas.height);
    } catch (e) {
      showBadge("تعذّرت قراءة الصورة", "err");
      setStatus("حدث خطأ أثناء تحليل الصورة. جرّب لقطة أوضح.", "err");
    }
  }

  function handleFile(file, label) {
    if (!file) return;
    showBadge("جارٍ فتح الصورة…");
    function process(source, w, h) {
      var scale = Math.min(1, 1200 / Math.max(w, h));
      var cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(w * scale));
      cv.height = Math.max(1, Math.round(h * scale));
      cv.getContext("2d").drawImage(source, 0, 0, cv.width, cv.height);
      stopLive(true);
      state.photoQuad = null;
      state.best = null;
      showShot(cv);
      drawArrows();
      showBadge("جارٍ قراءة الرقعة…");
      setTimeout(function () { recognizeCanvas(cv, label || "الصورة"); }, 30);
    }
    if (window.createImageBitmap) {
      createImageBitmap(file, { imageOrientation: "from-image" })
        .then(function (bmp) { process(bmp, bmp.width, bmp.height); })
        .catch(function () { loadViaImg(); });
    } else {
      loadViaImg();
    }
    function loadViaImg() {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { process(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(url); };
      img.onerror = function () { URL.revokeObjectURL(url); showBadge("ملف غير صالح", "err"); };
      img.src = url;
    }
  }

  /* ---------------- Ultra-Fast Live Mode (Camera & Screen Share) ---------------- */
  var liveCanvas = null;
  var liveCtx = null;

  function layoutGuide() {
    var g = $("guide");
    if (g.hidden) return;
    var stage = $("stage"), w = stage.clientWidth, h = stage.clientHeight;
    var size = Math.min(w, h) * 0.88;
    g.style.left = (w - size) / 2 + "px";
    g.style.top = (h - size) / 2 + "px";
    g.style.width = size + "px";
    g.style.height = size + "px";
  }

  function captureVideoFrame(maxSize) {
    var video = $("video");
    if (!video.videoWidth || !video.videoHeight) return null;
    var vw = video.videoWidth, vh = video.videoHeight;

    // For Screen Share: preserve full video frame aspect ratio (no square crop!)
    // For Camera: crop center square to match 1:1 stage object-fit: cover
    var sx = 0, sy = 0, sw = vw, sh = vh, outW, outH;
    if (state.liveSource === "screen") {
      var scale = Math.min(1, (maxSize || 900) / Math.max(vw, vh));
      outW = Math.max(1, Math.round(vw * scale));
      outH = Math.max(1, Math.round(vh * scale));
      if (Math.abs(state.photoAspect - outH / outW) > 0.01) {
        state.photoAspect = outH / outW;
        $("stage").style.aspectRatio = outW + " / " + outH;
        $("stage").style.setProperty("--ar", outW / outH);
      }
    } else {
      var side = Math.min(vw, vh);
      sx = (vw - side) / 2;
      sy = (vh - side) / 2;
      sw = sh = side;
      outW = outH = Math.min(maxSize || 640, side);
    }

    if (!liveCanvas || liveCanvas.width !== outW || liveCanvas.height !== outH) {
      liveCanvas = document.createElement("canvas");
      liveCanvas.width = outW;
      liveCanvas.height = outH;
      liveCtx = liveCanvas.getContext("2d", { willReadFrequently: true });
    }
    liveCtx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    state.liveFrameW = outW;
    state.liveFrameH = outH;
    return liveCanvas;
  }

  function scheduleLiveTick() {
    if (!state.camStream) return;
    var m = window.ChessEngine.getSpeedMode(state.speedMode);
    state.liveTimer = setTimeout(runLiveTick, m.liveInterval);
  }

  function runLiveTick() {
    if (!state.camStream) return;
    var cv = captureVideoFrame(state.liveSource === "screen" ? 860 : 600);
    if (!cv) { scheduleLiveTick(); return; }

    var img = canvasToImg(cv);
    var lockedOrient = state.sideLock !== "auto" ? state.sideLock : null;
    var res = window.ChessVision.recognizeLiveFrame(img, Chess, {
      prevQuad: state.prevQuadPx,
      lockedQuad: state.lockedQuadPx,
      lockedOrient: lockedOrient,
      prevOrient: state.photoOrient,
      prevPos: state.hasPosition ? state.pos : null,
      prevTurn: state.turn,
      prevSig: state.prevSig,
      hasLockedPos: !!state.lockedKey
    });

    if (!res) {
      if (!state.lockedQuadPx) {
        state.prevQuadPx = null;
        state.photoQuad = null;
        state.prevSig = null;
        state.best = null;
        hideHud();
        drawArrows();
      }
      showBadge("وجّه الكاميرا نحو الرقعة…");
      scheduleLiveTick();
      return;
    }

    // Board unchanged -> 0ms skip! Keep existing arrow rock-solid!
    if (res.unchanged) {
      scheduleLiveTick();
      return;
    }

    state.prevQuadPx = res.quad;
    state.prevSig = res.sig;
    state.photoQuad = res.quad.map(function (p) { return { x: p.x / cv.width, y: p.y / cv.height }; });

    if (res.occupied < 2) {
      state.best = null;
      hideHud();
      drawArrows();
      scheduleLiveTick();
      return;
    }

    // If orientation changed, invalidate stale arrow immediately
    if (state.photoOrient !== res.orient) {
      state.photoOrient = res.orient;
      state.best = null;
    }
    drawArrows();

    var mCfg = window.ChessEngine.getSpeedMode(state.speedMode);
    if (!state.voteTracker) state.voteTracker = window.ChessVision.createVoteTracker(mCfg.voteFrames);

    // If a big board change happened (new puzzle or >4 squares changed), reset stale votes immediately!
    if (res.changedCount >= 5) {
      state.voteTracker.reset();
    }

    var vote = state.voteTracker.add(res.pos, res.quality / 12, !!res.snappedMove);
    var desiredTurn = res.snappedMove ? res.turn : (state.sideLock !== "auto" ? state.sideLock : res.turn);
    var fen = window.ChessVision.posToFen(vote.pos, desiredTurn);

    var consensusLegal = false;
    try {
      consensusLegal = new Chess().validate_fen(fen).valid &&
        !new Chess(window.ChessVision.posToFen(vote.pos, desiredTurn === "w" ? "b" : "w")).in_check();
      if (!consensusLegal && desiredTurn !== res.turn) {
        desiredTurn = res.turn;
        fen = window.ChessVision.posToFen(vote.pos, desiredTurn);
        consensusLegal = new Chess().validate_fen(fen).valid &&
          !new Chess(window.ChessVision.posToFen(vote.pos, desiredTurn === "w" ? "b" : "w")).in_check();
      }
    } catch (e) { consensusLegal = false; }

    updateConfidencePill(res.confidencePct);
    if (res.confidencePct != null && res.confidencePct < 55 && !res.snappedMove) {
      state.best = null;
      hideHud();
      drawArrows();
      showBadge("⚠️ قراءة ضعيفة (" + res.confidencePct + "%) — ثبّت الكاميرا أو حسّن الإضاءة", "warn");
      scheduleLiveTick();
      return;
    }
    if (!consensusLegal || !vote.ready) {
      showBadge(
        consensusLegal ? ("تثبيت سريع… " + Math.round(vote.support * 100) + "٪") : "جارٍ توضيح القطع…",
        consensusLegal ? "" : "warn"
      );
      scheduleLiveTick();
      return;
    }

    state.lockedKey = vote.key;
    var key = fen + "|" + state.elo + "|" + state.speedMode + "|" + (state.multiPv ? 3 : 1);
    if (key === state.lastAnalyzedKey) {
      scheduleLiveTick();
      return;
    }

    state.lastAnalyzedKey = key;
    state.pos = vote.pos;
    state.uncertain = res.uncertain || {};
    state.confMap = res.confMap || {};
    state.orient = res.orient;
    state.turn = desiredTurn;
    state.hasPosition = true;
    state.best = null;
    renderBoard();

    // If the user locked their color (e.g., playing White) and it's currently opponent's turn
    // after a snapped move, wait quietly or still show threat? Always analyze the active side,
    // and label clearly!
    analyzeCurrent().then(function () {
      scheduleLiveTick();
    });
  }

  function startLiveStream(sourceType) {
    if (state.camStream && state.liveSource === sourceType) {
      stopLive(false);
      setStatus("تم إيقاف البث المباشر.");
      return;
    }
    if (state.camStream) stopLive(true);

    var promise;
    if (sourceType === "screen") {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        setStatus("بث الشاشة غير مدعوم في هذا المتصفح (يعمل على متصفحات الكمبيوتر). استخدم بث الكاميرا أو لصق الصورة.", "warn");
        return;
      }
      showBadge("اختر نافذة الشطرنج للبث…");
      promise = navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "never", frameRate: { ideal: 15, max: 30 } },
        audio: false
      });
    } else {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus("البث المباشر غير مدعوم في هذا المتصفح — استخدم «صوّر لغز».", "warn");
        return;
      }
      showBadge("جارٍ تشغيل الكاميرا…");
      promise = navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: state.facing },
          width: { ideal: 1280 },
          height: { ideal: 1280 }
        },
        audio: false
      });
    }

    promise.then(function (stream) {
      state.camStream = stream;
      state.liveSource = sourceType;
      state.torchOn = false;
      state.prevQuadPx = null;
      state.lockedQuadPx = null;
      state.prevSig = null;
      state.lockedKey = null;
      state.lastAnalyzedKey = null;
      state.voteTracker = window.ChessVision.createVoteTracker(
        window.ChessEngine.getSpeedMode(state.speedMode).voteFrames
      );

      // Handle user clicking browser "Stop sharing" button
      var track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = function () { stopLive(false); };
      }

      var video = $("video");
      video.srcObject = stream;
      video.hidden = false;
      $("shot").hidden = true;
      $("stageEmpty").style.display = "none";
      if (sourceType === "camera") {
        $("stage").style.aspectRatio = "1 / 1";
        $("stage").style.setProperty("--ar", 1);
        state.photoAspect = 1;
        $("guide").hidden = false;
        layoutGuide();
      } else {
        $("guide").hidden = true;
      }

      state.photoQuad = null;
      state.best = null;
      hideHud();
      drawArrows();

      $("livePill").hidden = false;
      $("livePillText").textContent = sourceType === "screen" ? "بث شاشة" : "مباشر";
      $("liveControls").hidden = false;
      $("btnFlipCam").hidden = sourceType !== "camera";
      $("btnLockQuad").classList.remove("locked");
      $("btnLockQuad").textContent = "📌 قفل إطار الرقعة";

      if (sourceType === "screen") {
        $("btnScreen").classList.add("active");
        $("btnScreen").textContent = "⏹ إيقاف الشاشة";
      } else {
        $("btnLive").classList.add("active");
        $("btnLive").textContent = "⏹ إيقاف الكاميرا";
      }

      video.play();

      var caps = track && track.getCapabilities ? track.getCapabilities() : {};
      $("btnTorch").hidden = !(sourceType === "camera" && caps.torch);

      showBadge(sourceType === "screen" ? "بث الشاشة يعمل — جارٍ رصد الرقعة…" : "البث المباشر يعمل — وجّه الكاميرا على الرقعة");
      setStatus(sourceType === "screen" ? "بث الشاشة يعمل — اضغط «🪟 نافذة عائمة (PiP)» لتبقى الرقعة والأسهم عائمة فوق تطبيق الشطرنج عند خروجك من الموقع!" : "نصيحة للبوليت والبليتس: بمجرد ظهور الإطار السماوي حول الرقعة، اضغط «قفل الإطار» وحدد لونك لتصل السرعة لأقل من ثلث ثانية!");
      scheduleLiveTick();
    }).catch(function () {
      hideBadge();
      setStatus(
        sourceType === "screen"
          ? "تم إلغاء مشاركة الشاشة أو لم يتم السماح بها."
          : "لم يتم السماح بالوصول للكاميرا. استخدم «صوّر لغز» أو «رفع صورة».",
        "warn"
      );
    });
  }


  function drawPipArrow(ctx, x1, y1, x2, y2, secondary, isMate) {
    var dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 6) return;
    var ux = dx / len, uy = dy / len;
    var head = secondary ? 16 : 24;
    var shaftW = secondary ? 7 : 11;
    var sx = x1 + ux * 10, sy = y1 + uy * 10;
    var ex = x2 - ux * (head * 0.72), ey = y2 - uy * (head * 0.72);
    var color = secondary ? "rgba(148,163,184,0.65)" : (isMate ? "#facc15" : "#38bdf8");
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (!secondary) {
      ctx.shadowColor = isMate ? "rgba(250,204,21,0.75)" : "rgba(56,189,248,0.8)";
      ctx.shadowBlur = 14;
    }
    ctx.strokeStyle = "rgba(9,14,26,0.75)";
    ctx.lineWidth = shaftW + 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = shaftW;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Arrowhead
    var px = -uy, py = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * head + px * (head * 0.52), y2 - uy * head + py * (head * 0.52));
    ctx.lineTo(x2 - ux * head - px * (head * 0.52), y2 - uy * head - py * (head * 0.52));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderPipFrame() {
    if (!state.pipCanvas || !state.pipCtx) return;
    var W = 520, H = 584, HUD_H = 64, BOARD_SZ = 520;
    var ctx = state.pipCtx;

    // Background & Top HUD Bar
    ctx.fillStyle = "#090e1a";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, W, HUD_H);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, HUD_H - 2, W, 2);

    var curFen = buildFen();
    var safeBest = null;
    if (state.best && validSquareName(state.best.from) && validSquareName(state.best.to) &&
        state.best.fen === curFen && window.ChessEngine.isLegalUci(curFen, state.best.uci, Chess)) {
      safeBest = state.best;
    }

    var meta = state.lastPipMeta;
    ctx.textBaseline = "middle";
    if (safeBest) {
      var label = (meta && meta.from === safeBest.from && meta.to === safeBest.to && meta.san)
        ? ("⚡ " + meta.san + " (" + safeBest.from + "→" + safeBest.to + ")")
        : ("⚡ " + safeBest.from + " → " + safeBest.to);
      ctx.font = "800 24px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = (meta && meta.mate) ? "#facc15" : "#38bdf8";
      ctx.textAlign = "left";
      ctx.fillText(label, 16, HUD_H / 2);

      var rightTxt = (meta && meta.evalText ? meta.evalText : "") + (meta && meta.depth ? ("  D" + meta.depth) : "");
      if (rightTxt) {
        ctx.font = "700 18px system-ui, -apple-system, sans-serif";
        ctx.fillStyle = "#e2e8f0";
        ctx.textAlign = "right";
        ctx.fillText(rightTxt, W - 16, HUD_H / 2);
      }
    } else {
      ctx.font = "700 20px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.textAlign = "center";
      ctx.fillText(state.analyzing ? "⏳ جارٍ حساب أفضل نقلة…" : "ChessPulse • بانتظار الرقعة", W / 2, HUD_H / 2);
    }

    // Main Board Area (y = HUD_H .. H)
    var video = $("video");
    var hasVideo = !!(state.camStream && video && video.readyState >= 2 && video.videoWidth > 0);
    if (hasVideo && state.photoQuad && state.photoQuad.length === 4) {
      var vw = video.videoWidth, vh = video.videoHeight;
      var q = state.photoQuad;
      var minX = Math.min(q[0].x, q[1].x, q[2].x, q[3].x);
      var maxX = Math.max(q[0].x, q[1].x, q[2].x, q[3].x);
      var minY = Math.min(q[0].y, q[1].y, q[2].y, q[3].y);
      var maxY = Math.max(q[0].y, q[1].y, q[2].y, q[3].y);
      var padX = (maxX - minX) * 0.025, padY = (maxY - minY) * 0.025;
      var sx = Math.max(0, (minX - padX) * vw);
      var sy = Math.max(0, (minY - padY) * vh);
      var sw = Math.min(vw - sx, (maxX - minX + padX * 2) * vw);
      var sh = Math.min(vh - sy, (maxY - minY + padY * 2) * vh);

      if (sw > 20 && sh > 20) {
        ctx.drawImage(video, sx, sy, sw, sh, 0, HUD_H, BOARD_SZ, BOARD_SZ);

        // Helper to map square to cropped PiP canvas coordinates
        var mapSq = function (sq) {
          var file = FILES.indexOf(sq[0]), rank = parseInt(sq[1], 10);
          var col = state.photoOrient === "w" ? file : 7 - file;
          var row = state.photoOrient === "w" ? 8 - rank : rank - 1;
          var u = Math.max(0.06, Math.min(0.94, (col + 0.5) / 8));
          var v = Math.max(0.06, Math.min(0.94, (row + 0.5) / 8));
          var p = window.ChessVision.quadPoint(q, u, v);
          var px = ((p.x * vw - sx) / sw) * BOARD_SZ;
          var py = HUD_H + ((p.y * vh - sy) / sh) * BOARD_SZ;
          return { x: Math.max(8, Math.min(BOARD_SZ - 8, px)), y: Math.max(HUD_H + 8, Math.min(H - 8, py)) };
        };

        if (safeBest) {
          if (state.multiPv && state.lines && state.lines.length > 1) {
            state.lines.forEach(function (ln, idx) {
              if (idx === state.activeLineIdx || !ln.pv || !ln.pv[0]) return;
              var u = ln.pv[0];
              if (!window.ChessEngine.isLegalUci(safeBest.fen, u, Chess)) return;
              var a = mapSq(u.slice(0, 2)), b = mapSq(u.slice(2, 4));
              drawPipArrow(ctx, a.x, a.y, b.x, b.y, true, false);
            });
          }
          var p1 = mapSq(safeBest.from), p2 = mapSq(safeBest.to);
          drawPipArrow(ctx, p1.x, p1.y, p2.x, p2.y, false, !!(meta && meta.mate));
        }
        return;
      }
    }

    if (hasVideo) {
      // Uncropped live feed while waiting for board lock
      var vw2 = video.videoWidth, vh2 = video.videoHeight;
      var scale = Math.min(BOARD_SZ / vw2, BOARD_SZ / vh2);
      var dw = vw2 * scale, dh = vh2 * scale;
      ctx.drawImage(video, (BOARD_SZ - dw) / 2, HUD_H + (BOARD_SZ - dh) / 2, dw, dh);
      ctx.fillStyle = "rgba(9,14,26,0.72)";
      ctx.fillRect(0, H - 38, W, 38);
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.fillStyle = "#fde047";
      ctx.textAlign = "center";
      ctx.fillText("وجّه البث على رقعة الشطرنج ليتم قصّها تلقائيًا…", W / 2, H - 19);
      return;
    }

    // Fallback: crisp digital board + arrow
    var sqSz = BOARD_SZ / 8;
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#cbd5e1" : "#475569";
        ctx.fillRect(c * sqSz, HUD_H + r * sqSz, sqSz, sqSz);
        var sq = cellToSquare(c, r);
        var piece = state.pos[sq];
        if (piece) {
          var glyph = GLYPH[piece.type] || piece.type;
          ctx.font = "700 44px serif";
          ctx.textAlign = "center";
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = piece.color === "w" ? "#0f172a" : "#e2e8f0";
          ctx.strokeText(glyph, c * sqSz + sqSz / 2, HUD_H + r * sqSz + sqSz / 2 + 2);
          ctx.fillStyle = piece.color === "w" ? "#ffffff" : "#090e1a";
          ctx.fillText(glyph, c * sqSz + sqSz / 2, HUD_H + r * sqSz + sqSz / 2 + 2);
        }
      }
    }
    if (safeBest) {
      var c1 = displayCell(FILES.indexOf(safeBest.from[0]), parseInt(safeBest.from[1], 10));
      var c2 = displayCell(FILES.indexOf(safeBest.to[0]), parseInt(safeBest.to[1], 10));
      drawPipArrow(
        ctx,
        (c1.col + 0.5) * sqSz, HUD_H + (c1.row + 0.5) * sqSz,
        (c2.col + 0.5) * sqSz, HUD_H + (c2.row + 0.5) * sqSz,
        false, !!(meta && meta.mate)
      );
    }
  }

  function closePip() {
    if (state.pipTimer) { clearInterval(state.pipTimer); state.pipTimer = null; }
    state.pipActive = false;
    var btn = $("btnPip");
    if (btn) {
      btn.classList.remove("active");
      btn.textContent = "🪟 نافذة عائمة (PiP)";
    }
    if (document.pictureInPictureElement) {
      try { document.exitPictureInPicture(); } catch (e) {}
    }
  }

  function togglePip() {
    if (state.pipActive || document.pictureInPictureElement) {
      closePip();
      setStatus("تم إغلاق النافذة العائمة.");
      return;
    }
    if (!document.pictureInPictureEnabled || !HTMLVideoElement.prototype.requestPictureInPicture) {
      setStatus("المتصفح الحالي لا يدعم النافذة العائمة (Picture-in-Picture). جرّب Chrome أو Edge على الكمبيوتر أو أندرويد.", "warn");
      return;
    }
    if (!state.pipCanvas) {
      state.pipCanvas = document.createElement("canvas");
      state.pipCanvas.width = 520;
      state.pipCanvas.height = 584;
      state.pipCtx = state.pipCanvas.getContext("2d");
    }
    if (!state.pipVideo) {
      state.pipVideo = document.createElement("video");
      state.pipVideo.muted = true;
      state.pipVideo.playsInline = true;
      state.pipVideo.autoplay = true;
      state.pipVideo.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;";
      document.body.appendChild(state.pipVideo);
      state.pipVideo.addEventListener("leavepictureinpicture", function () {
        closePip();
      });
    }
    renderPipFrame();
    if (!state.pipVideo.srcObject && state.pipCanvas.captureStream) {
      state.pipVideo.srcObject = state.pipCanvas.captureStream(12);
    }
    state.pipVideo.play().then(function () {
      return state.pipVideo.requestPictureInPicture();
    }).then(function () {
      state.pipActive = true;
      var btn = $("btnPip");
      if (btn) {
        btn.classList.add("active");
        btn.textContent = "🪟 إغلاق العائمة";
      }
      if (state.pipTimer) clearInterval(state.pipTimer);
      state.pipTimer = setInterval(renderPipFrame, 160);
      setStatus("🪟 النافذة العائمة مفعّلة! يمكنك الآن الانتقال لتطبيق الشطرنج وستبقى الرقعة والأسهم ظاهرة فوق الشاشة.");
    }).catch(function () {
      closePip();
      setStatus("تعذّر فتح النافذة العائمة — تأكد من السماح بالنافذة المنبثقة أو جرّب الضغط مجددًا.", "warn");
    });
  }

  function stopLive(silent) {
    if (state.pipActive) closePip();
    if (state.liveTimer) { clearTimeout(state.liveTimer); state.liveTimer = null; }
    if (state.camStream) {
      state.camStream.getTracks().forEach(function (t) { t.stop(); });
      state.camStream = null;
    }
    state.liveSource = null;
    state.prevQuadPx = null;
    state.lockedQuadPx = null;
    state.prevSig = null;
    $("liveControls").hidden = true;
    $("guide").hidden = true;
    $("livePill").hidden = true;
    $("btnLive").classList.remove("active");
    $("btnLive").textContent = "🎥 بث الكاميرا";
    $("btnScreen").classList.remove("active");
    $("btnScreen").textContent = "🖥️ بث الشاشة";
    if (!silent) {
      $("video").hidden = true;
      hideBadge();
      if ($("shot").hidden) $("stageEmpty").style.display = "";
    }
  }

  function toggleLockQuad() {
    if (state.lockedQuadPx) {
      state.lockedQuadPx = null;
      $("btnLockQuad").classList.remove("locked");
      $("btnLockQuad").textContent = "📌 قفل إطار الرقعة";
      setStatus("تم فك قفل إطار الرقعة — يعود التتبع التلقائي.");
    } else if (state.prevQuadPx) {
      state.lockedQuadPx = state.prevQuadPx.map(function (p) { return { x: p.x, y: p.y }; });
      $("btnLockQuad").classList.add("locked");
      $("btnLockQuad").textContent = "🔓 الإطار مقفل";
      setStatus("تم قفل إطار الرقعة! لن يهتز أو ينزاح الآن، والتركيز 100% على حركة القطع.");
      drawArrows();
    } else {
      setStatus("انتظر حتى يظهر الإطار السماوي حول الرقعة أولًا ثم اضغط قفل.", "warn");
    }
  }

  function toggleTorch() {
    if (!state.camStream) return;
    var track = state.camStream.getVideoTracks()[0];
    if (!track || !track.applyConstraints) return;
    state.torchOn = !state.torchOn;
    track.applyConstraints({ advanced: [{ torch: state.torchOn }] }).catch(function () {
      state.torchOn = false;
    });
    $("btnTorch").textContent = state.torchOn ? "🔦 إطفاء" : "🔦";
  }

  /* ---------------- Demo Puzzles ---------------- */
  function loadDemo(idx) {
    stopLive(true);
    var p = DEMO_PUZZLES[idx % DEMO_PUZZLES.length];
    state.demoIdx = (idx + 1) % DEMO_PUZZLES.length;
    parseFen(p.fen);
    state.orient = p.orient;

    var cv = document.createElement("canvas");
    cv.width = cv.height = 880;
    var ctx = cv.getContext("2d"), cell = 110;
    for (var row = 0; row < 8; row++) {
      for (var col = 0; col < 8; col++) {
        var sq = cellToSquare(col, row);
        var file = FILES.indexOf(sq[0]), rank = parseInt(sq[1], 10);
        ctx.fillStyle = (file + rank) % 2 === 0 ? p.theme[1] : p.theme[0];
        ctx.fillRect(col * cell, row * cell, cell, cell);
        var pc = state.pos[sq];
        if (pc) {
          ctx.font = '82px "Segoe UI Symbol","Noto Sans Symbols 2","DejaVu Sans",serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 5;
          ctx.strokeStyle = pc.color === "w" ? "#0f172a" : "#000";
          ctx.fillStyle = pc.color === "w" ? "#ffffff" : "#111827";
          ctx.strokeText(GLYPH[pc.type], col * cell + cell / 2, row * cell + cell / 2 + 4);
          ctx.fillText(GLYPH[pc.type], col * cell + cell / 2, row * cell + cell / 2 + 4);
        }
      }
    }
    showShot(cv);
    state.photoOrient = p.orient;
    state.photoQuad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    state.best = null;
    hideResult();
    renderBoard();
    setStatus("لغز جاهز — " + p.title + ". جرّب التبديل بين بوليت وبليتس ولغز.");
    analyzeCurrent();
  }

  /* ---------------- Event Wiring ---------------- */
  function wireEvents() {
    $("btnTheme").addEventListener("click", toggleTheme);
    $("btnCloud").addEventListener("click", function () {
      state.cloudEval = !state.cloudEval;
      $("btnCloud").classList.toggle("on", state.cloudEval);
      setStatus(state.cloudEval
        ? "تم تفعيل التحليل السحابي السريع (Lichess Cloud عمق 40+ مع Stockfish المحلي)."
        : "تم إيقاف السحابة — التحليل الآن محلي 100% عبر Stockfish على جهازك.");
    });
    $("btnSound").addEventListener("click", function () {
      state.soundOn = !state.soundOn;
      $("btnSound").textContent = state.soundOn ? "🔔" : "🔕";
      $("btnSound").classList.toggle("on", state.soundOn);
      if (state.soundOn) playPing(false);
    });

    // Desktop keyboard shortcuts for ultra-fast Blitz & Puzzles
    window.addEventListener("keydown", function (e) {
      var tag = e.target && e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key.toLowerCase();
      if (k === " " && state.best && !state.analyzing) {
        e.preventDefault();
        applyBestAndReply();
      } else if (k === "f") {
        $("btnFlipBoard").click();
      } else if (k === "t") {
        $("btnFlipTurn").click();
      } else if (k === "r") {
        recalculateDeep();
      } else if (k === "p") {
        togglePip();
      } else if (k === "z") {
        $("btnUndo").click();
      } else if (k === "l" && state.camStream) {
        toggleLockQuad();
      } else if (k === "1" || k === "2" || k === "3" || k === "4") {
        var modes = ["bullet", "blitz", "puzzle", "deep"];
        state.speedMode = modes[parseInt(k, 10) - 1];
        syncSpeedUI();
        if (state.hasPosition && !fenErrorAr(buildFen())) analyzeCurrent();
      }
    });

    // Speed mode pills
    document.querySelectorAll("#modeGroup .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.speedMode = btn.dataset.mode;
        syncSpeedUI();
        if (state.hasPosition && !fenErrorAr(buildFen())) analyzeCurrent();
      });
    });

    // Side lock pills
    document.querySelectorAll("#sideGroup .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.sideLock = btn.dataset.side;
        syncSideUI();
        if (state.sideLock !== "auto") {
          state.orient = state.sideLock;
          state.photoOrient = state.sideLock;
          state.turn = state.sideLock;
          state.best = null;
          renderBoard();
          if (state.hasPosition && !fenErrorAr(buildFen())) analyzeCurrent();
        }
      });
    });

    $("btnPhoto").addEventListener("click", function () { $("camInput").click(); });
    $("camInput").addEventListener("change", function (e) { handleFile(e.target.files[0], "صورة الكاميرا"); e.target.value = ""; });
    $("btnUpload").addEventListener("click", function () { $("fileInput").click(); });
    $("fileInput").addEventListener("change", function (e) { handleFile(e.target.files[0], "لقطة الشاشة"); e.target.value = ""; });
    $("btnLive").addEventListener("click", function () { startLiveStream("camera"); });
    $("btnScreen").addEventListener("click", function () { startLiveStream("screen"); });
    $("btnDemo").addEventListener("click", function () { loadDemo(state.demoIdx); });

    $("btnPip").addEventListener("click", togglePip);
    $("btnLockQuad").addEventListener("click", toggleLockQuad);
    $("btnFreeze").addEventListener("click", function () {
      var cv = captureVideoFrame(1100);
      if (!cv) { setStatus("انتظر لحظة حتى تجهز الصورة.", "warn"); return; }
      stopLive(true);
      state.photoQuad = null;
      state.best = null;
      showShot(cv);
      drawArrows();
      showBadge("تم تثبيت اللقطة — جارٍ التحليل…");
      setTimeout(function () { recognizeCanvas(cv, "اللقطة المثبّتة"); }, 30);
    });
    $("btnFlipCam").addEventListener("click", function () {
      state.facing = state.facing === "environment" ? "user" : "environment";
      stopLive(true);
      startLiveStream("camera");
    });
    $("btnTorch").addEventListener("click", toggleTorch);

    // Paste & Drag-Drop
    $("btnPaste").addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.read) {
        navigator.clipboard.read().then(function (items) {
          for (var i = 0; i < items.length; i++) {
            var imgType = items[i].types.find(function (t) { return t.indexOf("image/") === 0; });
            if (imgType) {
              items[i].getType(imgType).then(function (blob) { handleFile(blob, "صورة ملصوقة"); });
              return;
            }
          }
          setStatus("لا توجد صورة في الحافظة. انسخ لقطة شاشة ثم اضغط لصق.", "warn");
        }).catch(function () {
          setStatus("اضغط Ctrl+V أو Cmd+V مباشرة للصق الصورة.", "warn");
        });
      } else {
        setStatus("اضغط Ctrl+V أو Cmd+V للصق لقطة الشاشة هنا.", "warn");
      }
    });

    window.addEventListener("paste", function (e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf("image/") === 0) {
          handleFile(items[i].getAsFile(), "صورة ملصوقة");
          e.preventDefault();
          return;
        }
      }
    });

    var stage = $("stage");
    ["dragenter", "dragover"].forEach(function (ev) {
      stage.addEventListener(ev, function (e) { e.preventDefault(); stage.classList.add("drag-over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      stage.addEventListener(ev, function (e) { e.preventDefault(); stage.classList.remove("drag-over"); });
    });
    stage.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && f.type.indexOf("image/") === 0) handleFile(f, "صورة مسحوبة");
    });

    // Elo slider & presets
    var eloTimer = null;
    function onEloChange(val) {
      state.elo = Math.max(1000, Math.min(3000, parseInt(val, 10) || 2600));
      syncEloUI();
      if (eloTimer) clearTimeout(eloTimer);
      eloTimer = setTimeout(function () {
        if (state.hasPosition && !fenErrorAr(buildFen())) analyzeCurrent();
      }, 300);
    }
    $("eloSlider").addEventListener("input", function (e) { onEloChange(e.target.value); });
    document.querySelectorAll(".preset-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { onEloChange(btn.dataset.elo); });
    });

    // MultiPV
    $("btnMultiPv").addEventListener("click", function () {
      state.multiPv = !state.multiPv;
      $("btnMultiPv").classList.toggle("on", state.multiPv);
      $("btnMultiPv").textContent = state.multiPv ? "أفضل 3 نقلات ✓" : "عرض أفضل 3 نقلات";
      if (state.hasPosition && !fenErrorAr(buildFen())) analyzeCurrent();
    });

    // Result actions
    $("btnApply").addEventListener("click", applyBestAndReply);
    $("btnRecalc").addEventListener("click", recalculateDeep);
    $("btnUndo").addEventListener("click", function () {
      var fen = state.undoStack.pop();
      if (!fen) { setStatus("لا توجد نقلة سابقة للتراجع عنها."); return; }
      parseFen(fen);
      state.best = null;
      hideResult();
      renderBoard();
      analyzeCurrent();
    });
    $("btnQuickTurn").addEventListener("click", function () {
      state.turn = state.turn === "w" ? "b" : "w";
      state.best = null;
      hideResult();
      renderBoard();
      analyzeCurrent();
    });

    // Board Play vs Edit mode toggle
    function setBoardMode(m) {
      state.boardMode = m === "edit" ? "edit" : "play";
      state.selected = null;
      state.legalTargets = {};
      showQuickSwap(null);
      document.querySelectorAll("#boardModeGroup .seg-btn").forEach(function (b) {
        b.classList.toggle("active", b.dataset.bmode === state.boardMode);
      });
      $("palette").hidden = state.boardMode !== "edit";
      $("boardHint").textContent = state.boardMode === "play"
        ? "وضع اللعب السريع: حرّك القطع بنقرتين لتحليل فوري بدقة 100%، أو بدّل إلى «تصحيح» لتعديل أي قطعة قرأتها الكاميرا."
        : "وضع التصحيح: اضغط أي مربع (خاصةً المعلّم بنقطة ذهبية) لتبديل قطعته وإعادة التحليل فورًا.";
      renderBoard();
    }
    window._setBoardMode = setBoardMode;
    document.querySelectorAll("#boardModeGroup .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { setBoardMode(btn.dataset.bmode); });
    });

    $("btnPasteFen").addEventListener("click", function () {
      var applyFenOrPgn = function (txt) {
        if (!txt) return;
        txt = txt.trim();
        var loaded = false, label = "FEN";
        if (parseFen(txt)) {
          loaded = true;
        } else if (typeof Chess !== "undefined") {
          try {
            var cg = new Chess();
            if (cg.load_pgn(txt, { sloppy: true }) || cg.load_pgn(txt.replace(/\]\r?\n(?!\[|\r?\n)/g, "]\n\n"), { sloppy: true })) {
              parseFen(cg.fen());
              loaded = true;
              label = "PGN";
            }
          } catch (e) {}
        }
        if (loaded) {
          stopLive(true);
          state.photoQuad = null;
          state.best = null;
          updateConfidencePill(null);
          hideResult();
          renderBoard();
          setStatus("تم استيراد الموقف (" + label + ") بدقة 100% — جارٍ التحليل…");
          analyzeCurrent();
        } else {
          setStatus("الصيغة غير صحيحة — الصق رمز FEN أو مباراة PGN من Chess.com أو Lichess.", "warn");
        }
      };
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          if (t && (t.indexOf("/") > 0 || /\d+\./.test(t))) applyFenOrPgn(t);
          else applyFenOrPgn(window.prompt("الصق رمز FEN أو مباراة PGN:"));
        }).catch(function () {
          applyFenOrPgn(window.prompt("الصق رمز FEN أو مباراة PGN:"));
        });
      } else {
        applyFenOrPgn(window.prompt("الصق رمز FEN أو مباراة PGN:"));
      }
    });

    // Correction panel buttons
    $("btnCloseSwap").addEventListener("click", function () { state.selected = null; showQuickSwap(null); renderBoard(); });
    $("btnAnalyze").addEventListener("click", function () { analyzeCurrent(); });
    $("btnFlipTurn").addEventListener("click", function () {
      state.turn = state.turn === "w" ? "b" : "w";
      state.best = null;
      hideResult();
      renderBoard();
      analyzeCurrent();
    });
    $("btnFlipBoard").addEventListener("click", function () {
      state.orient = state.orient === "w" ? "b" : "w";
      state.photoOrient = state.orient;
      renderBoard();
      setStatus("تم قلب الرقعة: " + (state.orient === "w" ? "الأبيض بالأسفل" : "الأسود بالأسفل") + ".");
    });
    $("btnStart").addEventListener("click", function () {
      parseFen(START_FEN);
      state.best = null;
      hideResult();
      renderBoard();
      analyzeCurrent();
    });
    $("btnClear").addEventListener("click", function () {
      state.pos = {};
      state.uncertain = {};
      state.best = null;
      hideResult();
      renderBoard();
      setStatus("تم تفريغ الرقعة.");
    });
    $("btnCopyFen").addEventListener("click", function () {
      var fen = buildFen();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(fen).then(function () {
          setStatus("تم نسخ FEN: " + fen);
        }).catch(function () {});
      }
    });

    window.addEventListener("resize", layoutGuide);
  }

  /* ---------------- Pre-Warm Stockfish & Service Worker ---------------- */
  function initEnginePrewarm() {
    var pill = $("enginePill");
    window.ChessEngine.ensureEngine().then(function () {
      pill.textContent = "⚡ جاهز";
      pill.classList.add("ready");
    }).catch(function () {
      pill.textContent = "⚙️ محلي";
    });
  }

  function registerSW() {
    if (!("serviceWorker" in navigator) || window.location.protocol.indexOf("http") !== 0) return;
    navigator.serviceWorker.register("./sw.js").then(function (reg) {
      function showUpdate() {
        var b = $("updateBanner");
        if (!b) return;
        b.hidden = false;
        b.onclick = function () { window.location.reload(); };
      }
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
      reg.addEventListener("updatefound", function () {
        var nw = reg.installing;
        if (!nw) return;
        nw.addEventListener("statechange", function () {
          if (nw.state === "installed" && navigator.serviceWorker.controller) showUpdate();
        });
      });
    }).catch(function () {});
  }

  /* ---------------- Init ---------------- */
  initTheme();
  buildPalette();
  syncSpeedUI();
  syncSideUI();
  wireEvents();
  registerSW();
  initEnginePrewarm();
  loadDemo(0);
})();
