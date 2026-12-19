/* ============================================================================
 * Chess Vision Pro — Main Application Controller (js/app.js)
 * Connects ChessVision (CV), ChessEngine (Stockfish UCI + fallback),
 * Live Camera Real-Time Analysis, Drag/Drop/Paste, MultiPV & Puzzle Stepper.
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
      theme: ["#eeeed2", "#769656"]
    },
    {
      title: "لغز شوكة الحصان التكتيكية (الأبيض يلعب)",
      fen: "r1bq1rk1/ppp2ppp/2n2n2/3p4/3P4/2NB1N2/PPP2PPP/R1BQ1RK1 w - - 0 1",
      orient: "w",
      theme: ["#f0d9b5", "#b58863"]
    },
    {
      title: "لغز ختام الرخ الحاسم (الأبيض يلعب)",
      fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      orient: "w",
      theme: ["#dee3e6", "#8ca2ad"]
    }
  ];

  var state = {
    pos: {},
    turn: "w",
    orient: "w",
    elo: 2600,
    multiPv: false,
    lines: [],
    activeLineIdx: 0,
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
    camStream: null,
    facing: "environment",
    torchOn: false,
    liveTimer: null,
    lastScanFen: null,
    lastScanPos: null,
    liveScans: 0,
    liveBest: null,
    stableCount: 0,
    voteTracker: null,
    lockedKey: null,
    lastAnalyzedKey: null,
    hasPosition: false,
    demoIdx: 0
  };

  /* ---------------- Theme Management ---------------- */
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem("cvp_theme"); } catch (e) {}
    if (saved === "dark" || saved === "light") {
      document.documentElement.setAttribute("data-theme", saved);
    }
    syncThemeIcon();
  }

  function isDarkActive() {
    var attr = document.documentElement.getAttribute("data-theme");
    if (attr === "dark") return true;
    if (attr === "light") return false;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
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
    try { localStorage.setItem("cvp_theme", next); } catch (e) {}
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
      return "يلزم وجود ملك أبيض واحد وملك أسود واحد (الحالي: أبيض " + wk + "، أسود " + bk + "). افتح «تصحيح الرقعة» تحت وعدّلها أو صوّر من زاوية أقرب.";
    }
    if (total > 32 || nw > 16 || total - nw > 16 || pawnsBad) {
      return "توجد قطع زائدة أو بيدق على الصف الأخير — غالبًا الصورة مائلة أو بعيدة. قرّب الكاميرا وصوّر الرقعة كاملة أو عدّل القطعة تحت.";
    }
    if (typeof Chess === "undefined") return "مكتبة الشطرنج لم تُحمّل بعد، حدّث الصفحة.";
    var v = new Chess().validate_fen(fen);
    if (!v.valid) return "الوضع المقروء غير قانوني. افتح «تصحيح الرقعة» وعدّل المربع المشكوك فيه.";
    var opp = state.turn === "w" ? "b" : "w";
    if (new Chess(window.ChessVision.posToFen(state.pos, opp)).in_check()) {
      return "ملك الطرف الذي ليس دوره في حالة كش! اضغط «بدّل الدور» أو راجع القطع.";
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

  /* ---------------- SVG Overlay (Circle + Tapered Arrow + Uncertain Dots) ---------------- */
  function arrowSvg(from, to, center, cell, isSecondary) {
    var a = center(from), b = center(to);
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len, uy = dy / len, px = -uy, py = ux;
    var sx = a.x + ux * cell * 0.28, sy = a.y + uy * cell * 0.28;
    var ex = b.x - ux * cell * 0.34, ey = b.y - uy * cell * 0.34;
    var hx1 = ex - ux * cell * 0.26 + px * cell * 0.19;
    var hy1 = ey - uy * cell * 0.26 + py * cell * 0.19;
    var hx2 = ex - ux * cell * 0.26 - px * cell * 0.19;
    var hy2 = ey - uy * cell * 0.26 - py * cell * 0.19;

    if (isSecondary) {
      return (
        '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#38bdf8" stroke-width="' + (cell * 0.11) + '" stroke-linecap="round" opacity="0.52"/>' +
        '<polygon points="' + b.x + "," + b.y + " " + hx1 + "," + hy1 + " " + hx2 + "," + hy2 + '" fill="#38bdf8" opacity="0.62"/>'
      );
    }

    return (
      '<circle cx="' + a.x + '" cy="' + a.y + '" r="' + (cell * 0.43) + '" fill="rgba(163,230,53,0.16)" stroke="#bef264" stroke-width="' + (cell * 0.10) + '">' +
        '<animate attributeName="r" values="' + (cell * 0.38) + ";" + (cell * 0.47) + ";" + (cell * 0.38) + '" dur="1.35s" repeatCount="indefinite"/>' +
        '<animate attributeName="stroke-opacity" values="1;0.5;1" dur="1.35s" repeatCount="indefinite"/>' +
      "</circle>" +
      '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#14532d" stroke-width="' + (cell * 0.21) + '" stroke-linecap="round" opacity="0.55"/>' +
      '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#84cc16" stroke-width="' + (cell * 0.15) + '" stroke-linecap="round" opacity="0.96"/>' +
      '<polygon points="' + b.x + "," + b.y + " " + hx1 + "," + hy1 + " " + hx2 + "," + hy2 + '" fill="#84cc16" stroke="#14532d" stroke-width="' + (cell * 0.03) + '" opacity="0.98"/>' +
      '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + (cell * 0.12) + '" fill="#ecfccb" stroke="#4d7c0f" stroke-width="' + (cell * 0.05) + '"/>'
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
    var col = state.photoOrient === "w" ? file : 7 - file;
    var row = state.photoOrient === "w" ? 8 - rank : rank - 1;
    var p = window.ChessVision.quadPoint(state.photoQuad, (col + 0.5) / 8, (row + 0.5) / 8);
    return { x: p.x * 1000, y: p.y * 1000 * state.photoAspect };
  }

  function drawArrows() {
    var bo = $("boardOverlay"), po = $("photoOverlay");
    var secArrowsBoard = "";
    var secArrowsPhoto = "";

    if (state.multiPv && state.lines && state.lines.length > 1) {
      state.lines.forEach(function (ln, idx) {
        if (idx === state.activeLineIdx || !ln.pv || !ln.pv[0]) return;
        var u = ln.pv[0];
        secArrowsBoard += arrowSvg(u.slice(0, 2), u.slice(2, 4), boardCenter, 100, true);
      });
    }

    bo.innerHTML = state.best
      ? '<svg viewBox="0 0 800 800" aria-hidden="true">' +
        secArrowsBoard +
        arrowSvg(state.best.from, state.best.to, boardCenter, 100, false) +
        "</svg>"
      : "";

    if (!state.photoQuad) {
      po.hidden = true;
      po.innerHTML = "";
      return;
    }

    var H = 1000 * state.photoAspect;
    var pts = state.photoQuad.map(function (p) { return p.x * 1000 + "," + p.y * H; }).join(" ");
    var bb = window.ChessVision.quadBounds(state.photoQuad);
    var cell = Math.max(bb.w, bb.h / state.photoAspect) * 1000 / 8;

    if (state.multiPv && state.lines && state.lines.length > 1) {
      state.lines.forEach(function (ln, idx) {
        if (idx === state.activeLineIdx || !ln.pv || !ln.pv[0]) return;
        var u = ln.pv[0];
        secArrowsPhoto += arrowSvg(u.slice(0, 2), u.slice(2, 4), photoCenter, cell, true);
      });
    }

    var svg = '<svg viewBox="0 0 1000 ' + H + '" preserveAspectRatio="none" aria-hidden="true">';
    svg += '<polygon points="' + pts + '" fill="none" stroke="#a3e635" stroke-width="' + Math.max(2.5, cell * 0.045) + '" opacity="0.88"/>';
    state.photoQuad.forEach(function (p) {
      svg += '<circle cx="' + (p.x * 1000) + '" cy="' + (p.y * H) + '" r="' + Math.max(4.5, cell * 0.08) + '" fill="#bef264"/>';
    });

    // Subtle amber markers on uncertain squares right on the photo
    Object.keys(state.uncertain).forEach(function (sq) {
      var pt = photoCenter(sq);
      svg += '<circle cx="' + (pt.x + cell * 0.28) + '" cy="' + (pt.y - cell * 0.28) + '" r="' + Math.max(4, cell * 0.09) + '" fill="#f59e0b" stroke="#fff" stroke-width="2"/>';
    });

    if (state.best) {
      svg += secArrowsPhoto + arrowSvg(state.best.from, state.best.to, photoCenter, cell, false);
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

  function onSquareTap(e) {
    var sq = e.currentTarget.dataset.sq;
    if (state.tool === "erase") {
      delete state.pos[sq];
      delete state.uncertain[sq];
      state.selected = null;
      showQuickSwap(null);
      renderBoard();
      setStatus("تم مسح المربع " + sq + ". اضغط «حلّل الآن» عند الانتهاء.");
      return;
    }
    if (state.tool) {
      state.pos[sq] = { type: state.tool.type, color: state.tool.color };
      delete state.uncertain[sq];
      state.selected = null;
      showQuickSwap(null);
      renderBoard();
      setStatus("تم وضع " + AR_NAME[state.tool.type] + " في " + sq + ". اضغط «حلّل الآن».");
      return;
    }
    // Quick swap mode: tap any square to open instant 1-tap swap bar (or move if another selected)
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
    mv.type = "button"; mv.className = "tool"; mv.textContent = "تعديل سريع / نقل"; mv.dataset.tool = "move";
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

  /* ---------------- Elo Slider & Presets ---------------- */
  function syncEloUI() {
    $("eloVal").textContent = state.elo;
    $("eloTier").textContent = window.ChessEngine.eloTierName(state.elo);
    $("eloSlider").value = state.elo;
    var p = window.ChessEngine.eloParams(state.elo);
    $("eloNote").textContent =
      "عند " + state.elo + ": مهارة " + p.skill + "/20، عمق حتى " + p.depth +
      " — التصنيف تقريبي لمحرك Stockfish ويعتمد على وقت التحليل وقدرة الجهاز.";
    document.querySelectorAll(".preset-btn").forEach(function (btn) {
      btn.classList.toggle("active", parseInt(btn.dataset.elo, 10) === state.elo);
    });
  }

  /* ---------------- Analysis Pipeline ---------------- */
  function finishWithMove(fen, uci, info, lines, note) {
    state.lines = lines && lines.length ? lines : (info ? [info] : []);
    state.activeLineIdx = 0;
    state.best = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4], fen: fen, uci: uci };
    state.lastAnalyzedKey = fen + "|" + state.elo + "|" + (state.multiPv ? 3 : 1);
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
    showResult({
      san: d.san,
      desc: d.desc,
      reason: d.reason,
      evalText: evalText,
      depth: info ? info.depth : 0,
      mate: mateWhite,
      pvSan: info && info.pv ? window.ChessEngine.uciToSanLine(fen, info.pv, 8, Chess) : d.san
    }, fen);

    showBadge("النقلة: " + d.san + (d.reason ? " • " + d.reason : ""));
    setStatus((note || ("النقلة جاهزة بقوة " + state.elo + ": ")) + d.desc + ".");
    return d;
  }

  function analyzeCurrent(opts) {
    opts = opts || {};
    var fen = buildFen();
    var err = fenErrorAr(fen);
    if (err) {
      setStatus(err, "warn");
      showBadge("الوضع يحتاج تصحيحًا — افتح الرقعة تحت", "warn");
      return Promise.resolve(null);
    }

    state.analyzing = true;
    var seq = ++state.seq;
    var turnAr = state.turn === "w" ? "الأبيض" : "الأسود";
    showBadge("جارٍ التحليل بقوة " + state.elo + "…");
    setStatus("Stockfish يحلّل نقلة " + turnAr + " بقوة " + state.elo + "… يظهر السهم فورًا ويتحسّن مع العمق.");

    var lastShown = "";
    var watchdog = setTimeout(function () {
      if (seq !== state.seq || !state.analyzing) return;
      state.seq++;
      state.analyzing = false;
      var fb = window.ChessEngine.fallbackAnalyze(fen, state.elo, state.multiPv ? 3 : 1, Chess);
      if (fb) finishWithMove(fen, fb.bestmove, fb.info, fb.lines, "المحرك الأساسي تأخّر، هذه نقلة المحرك المحلي: ");
    }, 18000);

    return window.ChessEngine.analyze(fen, {
      elo: state.elo,
      quick: !!opts.quick,
      multiPv: state.multiPv ? 3 : 1
    }, function (topInfo, allLines) {
      if (seq !== state.seq) return;
      if (topInfo && topInfo.pv && topInfo.pv[0]) {
        var uci = topInfo.pv[0];
        state.lines = allLines || [topInfo];
        state.activeLineIdx = 0;
        if (uci !== lastShown) {
          lastShown = uci;
          state.best = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4], fen: fen, uci: uci };
          drawArrows();
        }
        var d = window.ChessEngine.describeMove(fen, uci, topInfo, Chess);
        if (topInfo.mate !== null && topInfo.mate !== undefined) {
          updateEvalBar(null, state.turn === "w" ? topInfo.mate : -topInfo.mate);
        } else if (topInfo.cp !== null && topInfo.cp !== undefined) {
          updateEvalBar(state.turn === "w" ? topInfo.cp : -topInfo.cp, null);
        }
        showBadge("عمق " + topInfo.depth + " • الأفضل الآن: " + d.san);
      }
    }).then(function (res) {
      clearTimeout(watchdog);
      if (seq !== state.seq) return null;
      state.analyzing = false;
      if (!res || res.superseded || !res.bestmove || res.bestmove === "(none)") return null;
      var info = res.info || { depth: 0, cp: null, mate: null, pv: [res.bestmove] };
      finishWithMove(fen, res.bestmove, info, res.lines);
      return res;
    }).catch(function () {
      clearTimeout(watchdog);
      if (seq !== state.seq) return null;
      state.analyzing = false;
      var fb = window.ChessEngine.fallbackAnalyze(fen, state.elo, state.multiPv ? 3 : 1, Chess);
      if (fb) {
        finishWithMove(fen, fb.bestmove, fb.info, fb.lines, "تم التحليل بالمحرك المحلي الاحتياطي: ");
        return fb;
      }
      showBadge("تعذّر التحليل — أعد المحاولة", "err");
      setStatus("تعذّر تشغيل المحرك. اضغط «حلّل الآن» أو حدّث الصفحة.", "err");
      return null;
    });
  }

  function applyBestAndReply() {
    if (!state.best || state.analyzing) return;
    var fen = buildFen();
    if (state.best.fen !== fen) {
      setStatus("تغيّر الوضع بعد التحليل، أعد التحليل أولًا.", "warn");
      return;
    }
    state.undoStack.push(fen);
    var c = new Chess(fen);
    var mv = c.move({ from: state.best.from, to: state.best.to, promotion: state.best.promotion || "q" });
    if (!mv) { setStatus("النقلة غير قانونية على الوضع الحالي.", "warn"); return; }
    parseFen(c.fen());
    state.best = null;
    hideResult();
    renderBoard();
    if (c.game_over()) {
      showBadge(c.in_checkmate() ? "كش مات! تم حل اللغز ♚" : "انتهى اللغز بتعادل");
      setStatus(c.in_checkmate() ? "كش مات! تم حل اللغز بنجاح ♚" : "انتهت اللعبة بالتعادل.");
      return;
    }
    setStatus("تم تنفيذ نقلتك (" + mv.san + "). جارٍ حساب أفضل رد للخصم…");
    analyzeCurrent({ quick: true }).then(function (res) {
      if (!res || !state.best) return;
      var c2 = new Chess(buildFen());
      var reply = c2.move({ from: state.best.from, to: state.best.to, promotion: state.best.promotion || "q" });
      if (!reply) return;
      parseFen(c2.fen());
      state.best = null;
      hideResult();
      renderBoard();
      if (c2.game_over()) {
        setStatus(c2.in_checkmate() ? "انتهت اللعبة بكش مات بعد رد الخصم." : "انتهت اللعبة بعد رد الخصم.");
        return;
      }
      setStatus("رد الخصم بـ " + reply.san + ". جارٍ تحليل نقلتك التالية بقوة " + state.elo + "…");
      analyzeCurrent();
    });
  }

  /* ---------------- Image Capture, Upload, Drop & Paste ---------------- */
  function canvasToImg(canvas) {
    var ctx = canvas.getContext("2d");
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
    state.turn = res.turn;
    state.selected = null;
    state.best = null;
    hideResult();
    state.hasPosition = true;
    state.photoOrient = res.orient;
    state.photoQuad = res.quad.map(function (p) { return { x: p.x / imgW, y: p.y / imgH }; });
    renderBoard();

    var unc = Object.keys(state.uncertain).length;
    var err = fenErrorAr(buildFen());
    if (err) {
      showBadge("قرأت الرقعة لكن الوضع غير قانوني — صحّح القطع تحت", "warn");
      setStatus(sourceLabel + ": تم رصد " + res.occupied + " قطعة، لكن " + err, "warn");
      $("fixBox").open = true;
      return false;
    }
    var msg = sourceLabel + ": تم التعرّف تلقائيًا على " + res.occupied + " قطعة (" +
      (res.orient === "w" ? "الأبيض بالأسفل" : "الأسود بالأسفل") +
      "، الدور على " + (res.turn === "w" ? "الأبيض" : "الأسود") + ").";
    if (unc) msg += " يوجد " + unc + " مربع غير مؤكد (بنقطة صفراء للمراجعة).";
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
      var res = window.ChessVision.recognizeImage(img, fb, Chess);
      if (!res || res.occupied < 2) {
        state.photoQuad = null;
        state.best = null;
        drawArrows();
        showBadge("لم يتم العثور على رقعة واضحة — قرّب الصورة", "warn");
        setStatus("لم أجد رقعة شطرنج واضحة. خطوة الإصلاح: صوّر الرقعة كاملة من الأعلى بإضاءة جيدة دون قصّ أطرافها، أو الصق لقطة شاشة مباشرة.", "warn");
        return;
      }
      applyRecognition(res, sourceLabel, canvas.width, canvas.height);
    } catch (e) {
      showBadge("تعذّرت قراءة الصورة — جرّب لقطة أوضح", "err");
      setStatus("حدث خطأ أثناء تحليل الصورة. جرّب التقاط صورة أوضح أو رفع لقطة شاشة.", "err");
    }
  }

  function handleFile(file, label) {
    if (!file) return;
    showBadge("جارٍ فتح الصورة…");
    setStatus("جارٍ تجهيز الصورة وقراءة الرقعة…");
    function process(source, w, h) {
      var scale = Math.min(1, 1400 / Math.max(w, h));
      var cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(w * scale));
      cv.height = Math.max(1, Math.round(h * scale));
      cv.getContext("2d").drawImage(source, 0, 0, cv.width, cv.height);
      stopCamera(true);
      state.photoQuad = null;
      state.best = null;
      showShot(cv);
      drawArrows();
      showBadge("جارٍ قراءة الرقعة والقطع…");
      setStatus("وصلت الصورة. جارٍ اكتشاف حدود الرقعة وتصحيح المنظور…");
      setTimeout(function () { recognizeCanvas(cv, label || "الصورة"); }, 60);
    }
    function fail() {
      showBadge("تعذّر فتح الصورة — جرّب صورة أخرى", "err");
      setStatus("تعذّر فتح هذا الملف كصورة. جرّب لقطة شاشة بصيغة PNG أو JPG.", "err");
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
      img.onerror = function () { URL.revokeObjectURL(url); fail(); };
      img.src = url;
    }
  }

  /* ---------------- Live Real-Time Camera Mode ---------------- */
  function layoutGuide() {
    var g = $("guide");
    if (g.hidden) return;
    var stage = $("stage"), w = stage.clientWidth, h = stage.clientHeight;
    var size = Math.min(w, h) * 0.90;
    g.style.left = (w - size) / 2 + "px";
    g.style.top = (h - size) / 2 + "px";
    g.style.width = size + "px";
    g.style.height = size + "px";
  }

  function captureVideoFrame(maxSize) {
    var video = $("video");
    if (!video.videoWidth || !video.videoHeight) return null;
    var side = Math.min(video.videoWidth, video.videoHeight);
    var out = Math.min(maxSize || 720, side);
    var cv = document.createElement("canvas");
    cv.width = cv.height = out;
    cv.getContext("2d").drawImage(
      video,
      (video.videoWidth - side) / 2,
      (video.videoHeight - side) / 2,
      side, side, 0, 0, out, out
    );
    return cv;
  }

  function scheduleLiveTick() {
    if (!state.camStream) return;
    state.liveTimer = setTimeout(runLiveTick, 750);
  }

  function posSimilarity(a, b) {
    if (!a || !b) return 0;
    var keys = {}, same = 0, total = 0;
    Object.keys(a).forEach(function (k) { keys[k] = 1; });
    Object.keys(b).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      total++;
      if (a[k] && b[k] && a[k].type === b[k].type && a[k].color === b[k].color) same++;
    });
    return total ? same / total : 0;
  }

  function freezeLiveFrame() {
    var cv = captureVideoFrame(1000);
    if (!cv) return false;
    stopCamera(true);
    state.photoQuad = null;
    state.best = null;
    showShot(cv);
    drawArrows();
    showBadge("ثبّتّ اللقطة ✓ جارٍ تحليلها بعمق…");
    setStatus("لم تثبت القراءة المباشرة تمامًا، فثبّتّ لقطة وحلّلتها بدل الانتظار.");
    setTimeout(function () { recognizeCanvas(cv, "اللقطة المثبتة"); }, 60);
    return true;
  }

  function runLiveTick() {
    if (!state.camStream) return;
    var cv = captureVideoFrame(720);
    if (!cv) { scheduleLiveTick(); return; }

    var img = canvasToImg(cv);
    var res = window.ChessVision.recognizeLiveFrame(img, Chess);
    if (!res || res.occupied < 2) {
      state.stableCount = 0;
      state.lastScanFen = null;
      state.lastScanPos = null;
      state.photoQuad = null;
      drawArrows();
      showBadge("أبحث عن الرقعة… وجّه الكاميرا نحو الرقعة");
      scheduleLiveTick();
      return;
    }

    state.liveScans++;
    state.photoOrient = res.orient;
    state.photoQuad = res.quad.map(function (p) { return { x: p.x / cv.width, y: p.y / cv.height }; });
    drawArrows();

    // Temporal voting: accumulate per-square votes across frames and only
    // trust the consensus once it is stable and well supported. A single
    // jittery frame can no longer flip the suggested move.
    if (!state.voteTracker) state.voteTracker = window.ChessVision.createVoteTracker();
    var vote = state.voteTracker.add(res.pos, res.quality / 14);
    var fen = window.ChessVision.posToFen(vote.pos, res.turn);
    var consensusLegal = false;
    try {
      consensusLegal = new Chess().validate_fen(fen).valid &&
        !new Chess(window.ChessVision.posToFen(vote.pos, res.turn === "w" ? "b" : "w")).in_check();
    } catch (e) { consensusLegal = false; }
    if (consensusLegal && (!state.liveBest || vote.support > state.liveBest.support)) {
      state.liveBest = { pos: vote.pos, fen: fen, support: vote.support, res: res };
    }

    var deadline = state.liveScans >= 14; // ~10 seconds of detected board
    var ready = consensusLegal && vote.ready;
    // Hysteresis: once locked onto a position, a different consensus must
    // be strongly and persistently supported before we switch to it.
    if (ready && state.lockedKey && vote.key !== state.lockedKey &&
        !(vote.streak >= 3 && vote.support >= 0.68)) {
      ready = false;
    }
    if (!ready && deadline) {
      if (state.liveBest) {
        vote = { pos: state.liveBest.pos, key: state.lockedKey || fen, support: state.liveBest.support };
        fen = state.liveBest.fen;
        ready = true;
      } else if (freezeLiveFrame()) {
        return;
      }
    }
    if (!ready) {
      showBadge("تم رصد الرقعة ✓ جارٍ التثبيت بالتصويت… " +
        Math.round(vote.support * 100) + "٪", consensusLegal ? "" : "warn");
      scheduleLiveTick();
      return;
    }
    state.lockedKey = vote.key;
    res = Object.assign({}, res, { pos: vote.pos });

    var key = fen + "|" + state.elo + "|" + (state.multiPv ? 3 : 1);
    if (key === state.lastAnalyzedKey || state.analyzing) {
      state.liveScans = 0;
      scheduleLiveTick();
      return;
    }
    state.lastAnalyzedKey = key;
    state.liveScans = 0;
    state.pos = res.pos;
    state.uncertain = res.uncertain || {};
    state.confMap = res.confMap || {};
    state.orient = res.orient;
    state.turn = res.turn;
    state.hasPosition = true;
    state.best = null;
    state.photoOrient = res.orient;
    state.photoQuad = res.quad.map(function (p) { return { x: p.x / cv.width, y: p.y / cv.height }; });
    renderBoard();
    drawArrows();
    showBadge("ثبت الوضع ✓ جارٍ التحليل اللحظي…");
    analyzeCurrent({ quick: true }).then(function () {
      if (state.camStream) {
        showBadge("التحليل المباشر جاهز — حرّك قطعة أو ثبّت اللقطة");
      }
      scheduleLiveTick();
    });
  }

  function startCamera() {
    if (state.camStream) {
      stopCamera(false);
      setStatus("تم إيقاف البث المباشر.");
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus("البث المباشر غير مدعوم في هذا المتصفح — استخدم زر «صوّر اللغز» لفتح كاميرا الجوال.", "warn");
      return;
    }
    showBadge("جارٍ تشغيل الكاميرا المباشرة…");
    navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: state.facing },
        width: { ideal: 1280 },
        height: { ideal: 1280 }
      },
      audio: false
    }).then(function (stream) {
      state.camStream = stream;
      state.torchOn = false;
      var video = $("video");
      video.srcObject = stream;
      video.hidden = false;
      $("shot").hidden = true;
      $("stageEmpty").style.display = "none";
      $("stage").style.aspectRatio = "1 / 1";
      $("stage").style.setProperty("--ar", 1);
      state.photoAspect = 1;
      state.photoQuad = null;
      state.best = null;
      drawArrows();
      $("guide").hidden = false;
      $("livePill").hidden = false;
      $("liveControls").hidden = false;
      $("btnLive").classList.add("active");
      $("btnLive").textContent = "⏹ إيقاف البث";
      layoutGuide();
      video.play();

      // Check torch capability
      var track = stream.getVideoTracks()[0];
      var caps = track && track.getCapabilities ? track.getCapabilities() : {};
      $("btnTorch").hidden = !caps.torch;

      state.lastScanFen = null;
      state.lastScanPos = null;
      state.liveScans = 0;
      state.liveBest = null;
      state.lastAnalyzedKey = null;
      state.stableCount = 0;
      state.voteTracker = window.ChessVision.createVoteTracker();
      state.lockedKey = null;
      showBadge("البث المباشر يعمل — وجّه الكاميرا على الرقعة");
      setStatus("البث المباشر اللحظي مفعّل: سيقرأ الرقعة تلقائيًا عند ثباتها ويرسم الدائرة والسهم فوق الفيديو مباشرة.");
      scheduleLiveTick();
    }).catch(function () {
      hideBadge();
      setStatus("لم يتم السماح بالوصول للكاميرا المباشرة. استخدم زر «صوّر اللغز» أو ارفع لقطة شاشة.", "err");
    });
  }

  function stopCamera(silent) {
    if (state.liveTimer) { clearTimeout(state.liveTimer); state.liveTimer = null; }
    if (state.camStream) {
      state.camStream.getTracks().forEach(function (t) { t.stop(); });
      state.camStream = null;
    }
    $("liveControls").hidden = true;
    $("guide").hidden = true;
    $("livePill").hidden = true;
    $("btnLive").classList.remove("active");
    $("btnLive").textContent = "🎥 بث مباشر لحظي";
    if (!silent) {
      $("video").hidden = true;
      hideBadge();
      if ($("shot").hidden) $("stageEmpty").style.display = "";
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
    $("btnTorch").textContent = state.torchOn ? "🔦 إطفاء الفلاش" : "🔦 فلاش";
  }

  /* ---------------- Demo Puzzles ---------------- */
  function loadDemo(idx) {
    stopCamera(true);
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
          ctx.strokeStyle = pc.color === "w" ? "#222" : "#000";
          ctx.fillStyle = pc.color === "w" ? "#ffffff" : "#141414";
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
    setStatus("مثال جاهز — " + p.title + ". جرّب تحريك شريط القوة أو صوّر لغزك الخاص.");
    analyzeCurrent();
  }

  /* ---------------- Event Wiring ---------------- */
  function wireEvents() {
    $("btnTheme").addEventListener("click", toggleTheme);
    $("btnPhoto").addEventListener("click", function () { $("camInput").click(); });
    $("camInput").addEventListener("change", function (e) { handleFile(e.target.files[0], "صورة الكاميرا"); e.target.value = ""; });
    $("btnUpload").addEventListener("click", function () { $("fileInput").click(); });
    $("fileInput").addEventListener("change", function (e) { handleFile(e.target.files[0], "لقطة الشاشة"); e.target.value = ""; });
    $("btnLive").addEventListener("click", startCamera);
    $("btnDemo").addEventListener("click", function () { loadDemo(state.demoIdx); });

    // Paste from clipboard button + global Ctrl+V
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
          setStatus("لا توجد صورة في الحافظة حاليًا. انسخ لقطة شاشة ثم اضغط لصق.", "warn");
        }).catch(function () {
          setStatus("يمكنك الضغط مباشرة على Ctrl+V أو Cmd+V للصق الصورة.", "warn");
        });
      } else {
        setStatus("اضغط Ctrl+V أو Cmd+V للصق لقطة الشاشة مباشرة هنا.", "warn");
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

    // Drag & Drop onto stage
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

    // Live camera controls
    $("btnFreeze").addEventListener("click", function () {
      var cv = captureVideoFrame(1200);
      if (!cv) { setStatus("انتظر لحظة حتى تجهز الكاميرا.", "warn"); return; }
      stopCamera(true);
      state.photoQuad = null;
      state.best = null;
      showShot(cv);
      drawArrows();
      showBadge("تم تثبيت اللقطة — جارٍ التحليل العميق…");
      setTimeout(function () { recognizeCanvas(cv, "اللقطة المثبّتة"); }, 60);
    });
    $("btnFlipCam").addEventListener("click", function () {
      state.facing = state.facing === "environment" ? "user" : "environment";
      stopCamera(true);
      startCamera();
    });
    $("btnTorch").addEventListener("click", toggleTorch);

    // Elo slider & quick presets
    var eloTimer = null;
    function onEloChange(val) {
      state.elo = Math.max(1000, Math.min(3000, parseInt(val, 10) || 2600));
      syncEloUI();
      if (eloTimer) clearTimeout(eloTimer);
      eloTimer = setTimeout(function () {
        if (state.hasPosition && !fenErrorAr(buildFen())) {
          analyzeCurrent();
        }
      }, 450);
    }
    $("eloSlider").addEventListener("input", function (e) { onEloChange(e.target.value); });
    document.querySelectorAll(".preset-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { onEloChange(btn.dataset.elo); });
    });

    // MultiPV toggle
    $("btnMultiPv").addEventListener("click", function () {
      state.multiPv = !state.multiPv;
      $("btnMultiPv").classList.toggle("on", state.multiPv);
      $("btnMultiPv").textContent = state.multiPv ? "أفضل 3 نقلات ✓" : "عرض 3 نقلات مرشحة";
      if (state.hasPosition && !fenErrorAr(buildFen())) analyzeCurrent();
    });

    // Result actions & quick turn/orient flip
    $("btnApply").addEventListener("click", applyBestAndReply);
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
      renderBoard();
      setStatus("تم قلب اتجاه الرقعة: " + (state.orient === "w" ? "الأبيض بالأسفل" : "الأسود بالأسفل") + ".");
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
      setStatus("تم تفريغ الرقعة. ضع القطع أو صوّر لغزًا جديدًا.");
    });
    $("btnCopyFen").addEventListener("click", function () {
      var fen = buildFen();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(fen).then(function () {
          setStatus("تم نسخ رمز الموقف (FEN): " + fen);
        }).catch(function () { fallbackCopy(fen); });
      } else {
        fallbackCopy(fen);
      }
    });
    function fallbackCopy(txt) {
      var ta = document.createElement("textarea");
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); setStatus("تم نسخ رمز الموقف (FEN): " + txt); } catch (e) {}
      document.body.removeChild(ta);
    }

    window.addEventListener("resize", layoutGuide);
  }

  /* ---------------- Service Worker Registration (GitHub Pages PWA) ---------------- */
  function registerSW() {
    if ("serviceWorker" in navigator && window.location.protocol.indexOf("http") === 0) {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    }
  }

  /* ---------------- Init ---------------- */
  initTheme();
  buildPalette();
  syncEloUI();
  wireEvents();
  registerSW();
  loadDemo(0);
})();
