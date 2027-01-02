/* Phosphor Neural Lab · IIFE Canvas 2D KV-Cache Budgeter & Async Uplink */

(function (doc, win) {
  "use strict";

  var MAX_WINDOW = 128000;
  var PREFIX_FLOOR = 4096;
  var UNCACHED_PER_M = 2.0;
  var CACHED_PER_M = 0.25;

  function formatInt(num) {
    return Math.round(num).toLocaleString("en-US");
  }

  function formatDollars(val) {
    return "$" + val.toFixed(2);
  }

  function readState(els) {
    var prefix = Number(els.prefix.value);
    var rawHistory = Number(els.history.value);
    var rag = Number(els.rag.value);
    var compactPct = Number(els.compact.value);
    var hitRatePct = Number(els.hitrate.value);

    var compactedHistory = Math.round(rawHistory * (compactPct / 100));
    var totalTokens = prefix + compactedHistory + rag;
    var eligible = prefix >= PREFIX_FLOOR;
    var effectiveHitRate = eligible ? hitRatePct / 100 : 0;
    var cachedTokens = Math.round(prefix * effectiveHitRate);
    var uncachedTokens = Math.max(0, totalTokens - cachedTokens);

    var baseCost1k = (totalTokens / 1000) * UNCACHED_PER_M;
    var actualCost1k =
      (uncachedTokens / 1000) * UNCACHED_PER_M +
      (cachedTokens / 1000) * CACHED_PER_M;
    var savings1k = Math.max(0, baseCost1k - actualCost1k);

    var ttftMs = Math.round(
      110 + (uncachedTokens / 1000) * 11.4 + (cachedTokens / 1000) * 1.15
    );

    return {
      prefix: prefix,
      rawHistory: rawHistory,
      compactedHistory: compactedHistory,
      rag: rag,
      compactPct: compactPct,
      hitRatePct: hitRatePct,
      eligible: eligible,
      cachedTokens: cachedTokens,
      totalTokens: totalTokens,
      overflow: totalTokens > MAX_WINDOW,
      windowPct: Math.min(999, (totalTokens / MAX_WINDOW) * 100),
      actualCost1k: actualCost1k,
      savings1k: savings1k,
      ttftMs: ttftMs
    };
  }

  function drawBudgetCanvas(canvas, state) {
    if (!canvas || !canvas.getContext) {
      return;
    }

    var rect = canvas.getBoundingClientRect();
    var cssWidth = Math.max(280, Math.floor(rect.width));
    var cssHeight = Math.max(150, Math.floor(rect.height));
    var dpr = Math.min(win.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(cssWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);

    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, cssWidth, cssHeight);
    ctx.fillStyle = "#06080c";
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    var padX = 18;
    var barY = 58;
    var barH = 44;
    var barW = cssWidth - padX * 2;
    var denom = Math.max(MAX_WINDOW, state.totalTokens);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    for (var tick = 0; tick <= 4; tick += 1) {
      var tx = padX + (barW * tick) / 4;
      ctx.beginPath();
      ctx.moveTo(tx, 34);
      ctx.lineTo(tx, 128);
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textAlign = tick === 0 ? "left" : tick === 4 ? "right" : "center";
      ctx.fillText(String(Math.round((denom / 1000) * (tick / 4))) + "k", tx, 26);
    }

    var wPrefix = (state.prefix / denom) * barW;
    var wHist = (state.compactedHistory / denom) * barW;
    var wRag = (state.rag / denom) * barW;

    ctx.fillStyle = "#111827";
    ctx.fillRect(padX, barY, barW, barH);

    ctx.fillStyle = state.eligible ? "#2dd4bf" : "#0f766e";
    ctx.fillRect(padX, barY, wPrefix, barH);

    ctx.fillStyle = "#eab308";
    ctx.fillRect(padX + wPrefix, barY, wHist, barH);

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(padX + wPrefix + wHist, barY, wRag, barH);

    if (state.overflow) {
      var ceilX = padX + (MAX_WINDOW / denom) * barW;
      ctx.strokeStyle = "#f87171";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ceilX, barY - 12);
      ctx.lineTo(ceilX, barY + barH + 12);
      ctx.stroke();
    }

    ctx.fillStyle = "#e7eef6";
    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(
      "PREFIX " + formatInt(state.prefix) + " | HIST " + formatInt(state.compactedHistory) + " | RAG " + formatInt(state.rag),
      padX,
      146
    );
  }

  function updateUI(els, state) {
    els.prefixVal.textContent = formatInt(state.prefix);
    els.historyVal.textContent = formatInt(state.rawHistory);
    els.ragVal.textContent = formatInt(state.rag);
    els.compactVal.textContent = String(state.compactPct) + "%";
    els.hitrateVal.textContent = String(state.hitRatePct) + "%";

    els.windowPct.textContent = state.windowPct.toFixed(1) + "%";
    els.outTokens.textContent = formatInt(state.totalTokens) + " tok";
    els.outTtft.textContent = String(state.ttftMs) + " ms";
    els.outCost.textContent = formatDollars(state.actualCost1k);
    els.outSaved.textContent = "-" + formatDollars(state.savings1k);

    if (state.eligible) {
      els.floorBadge.textContent =
        "Threshold met: >= 4,096 tokens eligible for KV prefix cache.";
      els.floorBadge.setAttribute("data-state", "ok");
    } else {
      els.floorBadge.textContent =
        "Below 4,096-token floor: prefix cache inactive, full prefill billed.";
      els.floorBadge.setAttribute("data-state", "warn");
    }

    if (state.overflow) {
      els.outNote.textContent =
        "Warning: total tokens exceed 128K window. Increase compaction ratio or isolate tool payloads in a subagent.";
    } else if (!state.eligible) {
      els.outNote.textContent =
        "Raise static prefix above 4,096 tokens or fold reusable tool schemas ahead of dynamic turns.";
    } else {
      els.outNote.textContent =
        "Static prefix (" +
        formatInt(state.prefix) +
        " tok) stays byte-stable ahead of dynamic turns, skipping " +
        formatInt(state.cachedTokens) +
        " tokens of recompute per hit.";
    }

    drawBudgetCanvas(els.canvas, state);
  }

  function createConstellation3D(canvas, toggleBtn, statsEl) {
    if (!canvas || !canvas.getContext) {
      return { updateState: function () {} };
    }

    var reducedQuery = win.matchMedia
      ? win.matchMedia("(prefers-reduced-motion: reduce)")
      : { matches: false };

    var userPaused = Boolean(reducedQuery.matches);
    var docHidden = doc.visibilityState === "hidden";
    var rafId = 0;
    var lastTime = 0;
    var rotY = 0.42;
    var rotX = 0.24;
    var velY = 0.00028;
    var dragging = false;
    var dragX = 0;
    var dragY = 0;
    var pulsePhase = 0;
    var width = 560;
    var height = 315;
    var dpr = 1;

    var nodes = [];
    var edges = [];

    function pseudoRand(seed) {
      var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
      return x - Math.floor(x);
    }

    function rebuildGraph(state) {
      var prefixNorm = Math.min(1, state.prefix / 32768);
      var suffixNorm = Math.min(1, state.compactedHistory / 60000);
      var ragNorm = Math.min(1, state.rag / 40000);
      var hitNorm = state.eligible ? state.hitRatePct / 100 : 0.08;

      var prefixCount = Math.round(14 + prefixNorm * 20);
      var suffixCount = Math.round(10 + suffixNorm * 24);
      var ragCount = state.rag > 0 ? Math.round(4 + ragNorm * 14) : 0;

      nodes = [];
      edges = [];

      var goldenAngle = Math.PI * (3 - Math.sqrt(5));
      var i;

      // Static prefix crystalline core (mint-teal)
      for (i = 0; i < prefixCount; i += 1) {
        var frac = (i + 0.5) / prefixCount;
        var yP = 1 - frac * 2;
        var rP = Math.sqrt(Math.max(0, 1 - yP * yP));
        var theta = goldenAngle * i;
        var shellR = 0.34 + 0.22 * pseudoRand(i + 3);
        nodes.push({
          kind: "prefix",
          x: -0.26 + Math.cos(theta) * rP * shellR,
          y: yP * shellR * 0.88,
          z: Math.sin(theta) * rP * shellR,
          size: 2.3 + pseudoRand(i + 19) * 1.9,
          seed: i * 0.41
        });
      }

      // Dynamic suffix orbiting ring/cluster (gold)
      for (i = 0; i < suffixCount; i += 1) {
        var u = pseudoRand(i + 101);
        var v = pseudoRand(i + 211);
        var lon = u * Math.PI * 2;
        var lat = (v - 0.5) * Math.PI * 0.78;
        var rad = 0.72 + pseudoRand(i + 307) * 0.38;
        nodes.push({
          kind: "suffix",
          x: 0.22 + Math.cos(lat) * Math.cos(lon) * rad,
          y: Math.sin(lat) * rad * 0.72,
          z: Math.cos(lat) * Math.sin(lon) * rad,
          size: 2.0 + pseudoRand(i + 409) * 1.8,
          seed: i * 0.53 + 2.1
        });
      }

      // Optional RAG bridge nodes (sky blue)
      for (i = 0; i < ragCount; i += 1) {
        var ang = (i / Math.max(1, ragCount)) * Math.PI * 2 + 0.35;
        var rBridge = 0.52 + pseudoRand(i + 503) * 0.25;
        nodes.push({
          kind: "rag",
          x: Math.cos(ang) * rBridge * 0.9,
          y: -0.46 + (i % 3) * 0.46,
          z: Math.sin(ang) * rBridge,
          size: 1.9 + pseudoRand(i + 601) * 1.3,
          seed: i * 0.7 + 4.4
        });
      }

      // Internal prefix lattice edges (tight structural mesh)
      for (i = 0; i < prefixCount; i += 1) {
        var nextA = (i + 1) % prefixCount;
        edges.push({ a: i, b: nextA, kind: "prefix", alpha: 0.24 + hitNorm * 0.28 });
        if (i + 3 < prefixCount) {
          edges.push({ a: i, b: i + 3, kind: "prefix", alpha: 0.14 + hitNorm * 0.18 });
        }
      }

      // Cross-attention edges from dynamic suffix tokens to cached prefix anchors
      var suffixStart = prefixCount;
      var linksPerSuffix = state.eligible ? 2 : 1;
      for (i = 0; i < suffixCount; i += 1) {
        var sIdx = suffixStart + i;
        for (var l = 0; l < linksPerSuffix; l += 1) {
          var anchor = Math.floor(
            pseudoRand(i * 7 + l * 13 + state.prefix) * prefixCount
          );
          edges.push({
            a: sIdx,
            b: anchor,
            kind: "attn",
            alpha: 0.12 + hitNorm * 0.24
          });
        }
        if (i + 1 < suffixCount && i % 2 === 0) {
          edges.push({
            a: sIdx,
            b: sIdx + 1,
            kind: "suffix",
            alpha: 0.14
          });
        }
      }

      // RAG edges linking external payload nodes into both clusters
      var ragStart = prefixCount + suffixCount;
      for (i = 0; i < ragCount; i += 1) {
        var rIdx = ragStart + i;
        var pTarget = Math.floor(pseudoRand(i * 11 + 31) * prefixCount);
        var suTarget =
          suffixStart + Math.floor(pseudoRand(i * 17 + 47) * suffixCount);
        edges.push({ a: rIdx, b: pTarget, kind: "rag", alpha: 0.22 });
        edges.push({ a: rIdx, b: suTarget, kind: "rag", alpha: 0.16 });
      }

      if (statsEl) {
        statsEl.textContent =
          "Prefix " +
          formatInt(state.prefix) +
          " · Suffix " +
          formatInt(state.compactedHistory + state.rag) +
          " · " +
          String(nodes.length) +
          " nodes";
      }
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(240, Math.floor(rect.width));
      height = Math.max(150, Math.floor(rect.height));
      dpr = Math.min(win.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    function project(node, cosY, sinY, cosX, sinX, scale, fov, cx, cy) {
      var rx = node.x * cosY - node.z * sinY;
      var rz1 = node.x * sinY + node.z * cosY;
      var ry = node.y * cosX - rz1 * sinX;
      var rz = node.y * sinX + rz1 * cosX;
      var perspective = fov / (fov + rz + 2.4);
      return {
        sx: cx + rx * scale * perspective,
        sy: cy + ry * scale * perspective,
        z: rz,
        p: perspective,
        node: node
      };
    }

    function renderFrame() {
      var ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#05070c";
      ctx.fillRect(0, 0, width, height);

      // Subtle atmospheric aura matching hero prism refraction
      var glowL = ctx.createRadialGradient(
        width * 0.36,
        height * 0.5,
        8,
        width * 0.36,
        height * 0.5,
        Math.min(width, height) * 0.56
      );
      glowL.addColorStop(0, "rgba(45, 212, 191, 0.14)");
      glowL.addColorStop(1, "rgba(45, 212, 191, 0)");
      ctx.fillStyle = glowL;
      ctx.fillRect(0, 0, width, height);

      var glowR = ctx.createRadialGradient(
        width * 0.68,
        height * 0.46,
        6,
        width * 0.68,
        height * 0.46,
        Math.min(width, height) * 0.46
      );
      glowR.addColorStop(0, "rgba(234, 179, 8, 0.11)");
      glowR.addColorStop(1, "rgba(234, 179, 8, 0)");
      ctx.fillStyle = glowR;
      ctx.fillRect(0, 0, width, height);

      var cosY = Math.cos(rotY);
      var sinY = Math.sin(rotY);
      var cosX = Math.cos(rotX);
      var sinX = Math.sin(rotX);
      var cx = width * 0.5;
      var cy = height * 0.5;
      var scale = Math.min(width, height) * 0.56;
      var fov = 2.6;

      var projected = new Array(nodes.length);
      var i;
      for (i = 0; i < nodes.length; i += 1) {
        projected[i] = project(nodes[i], cosY, sinY, cosX, sinX, scale, fov, cx, cy);
      }

      // Draw attention & lattice edges
      ctx.lineCap = "round";
      for (i = 0; i < edges.length; i += 1) {
        var edge = edges[i];
        var pa = projected[edge.a];
        var pb = projected[edge.b];
        if (!pa || !pb) {
          continue;
        }
        var depthFade = Math.max(0.2, Math.min(1, (pa.p + pb.p) * 0.52));
        var alpha = edge.alpha * depthFade;
        if (edge.kind === "prefix") {
          ctx.strokeStyle = "rgba(45, 212, 191, " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 1.0;
        } else if (edge.kind === "attn") {
          var grad = ctx.createLinearGradient(pa.sx, pa.sy, pb.sx, pb.sy);
          grad.addColorStop(0, "rgba(234, 179, 8, " + (alpha * 0.9).toFixed(3) + ")");
          grad.addColorStop(1, "rgba(45, 212, 191, " + alpha.toFixed(3) + ")");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.85;
        } else if (edge.kind === "rag") {
          ctx.strokeStyle = "rgba(56, 189, 248, " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 0.85;
        } else {
          ctx.strokeStyle = "rgba(234, 179, 8, " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 0.7;
        }

        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
      }

      // Depth-sorted nodes (painter's algorithm)
      var sorted = projected.slice().sort(function (a, b) {
        return b.z - a.z;
      });

      for (i = 0; i < sorted.length; i += 1) {
        var pt = sorted[i];
        var pulse = 1 + 0.14 * Math.sin(pulsePhase + pt.node.seed);
        var radius = Math.max(1.2, pt.node.size * pt.p * pulse);
        var halo = radius * 2.7;

        var fillCore;
        var fillHalo;
        if (pt.node.kind === "prefix") {
          fillCore = "#2dd4bf";
          fillHalo = "rgba(45, 212, 191, 0.24)";
        } else if (pt.node.kind === "rag") {
          fillCore = "#38bdf8";
          fillHalo = "rgba(56, 189, 248, 0.22)";
        } else {
          fillCore = "#eab308";
          fillHalo = "rgba(234, 179, 8, 0.24)";
        }

        ctx.fillStyle = fillHalo;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, halo, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = fillCore;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Minimal corner coordinate readout (>= 4.5:1 contrast on #05070c)
      ctx.fillStyle = "#a3b3c6";
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(
        "YAW " + String(Math.round(((rotY * 180) / Math.PI) % 360)) + "\u00b0",
        10,
        height - 10
      );
      ctx.textAlign = "right";
      ctx.fillText(userPaused ? "PAUSED" : "LIVE 3D", width - 10, height - 10);
    }

    function syncButton() {
      if (!toggleBtn) {
        return;
      }
      toggleBtn.textContent = userPaused ? "Play 3D" : "Pause 3D";
      toggleBtn.setAttribute("aria-pressed", userPaused ? "true" : "false");
    }

    function stopLoop() {
      if (rafId) {
        win.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function tick(now) {
      if (userPaused || docHidden) {
        rafId = 0;
        return;
      }
      var dt = lastTime ? Math.min(48, now - lastTime) : 16;
      lastTime = now;
      if (!dragging) {
        rotY += velY * dt;
        pulsePhase += dt * 0.0022;
      }
      renderFrame();
      rafId = win.requestAnimationFrame(tick);
    }

    function ensureLoop() {
      if (userPaused || docHidden) {
        stopLoop();
        renderFrame();
        return;
      }
      if (!rafId) {
        lastTime = 0;
        rafId = win.requestAnimationFrame(tick);
      }
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        userPaused = !userPaused;
        syncButton();
        ensureLoop();
      });
    }

    canvas.addEventListener("pointerdown", function (evt) {
      dragging = true;
      dragX = evt.clientX;
      dragY = evt.clientY;
      if (canvas.setPointerCapture) {
        canvas.setPointerCapture(evt.pointerId);
      }
    });

    canvas.addEventListener("pointermove", function (evt) {
      if (!dragging) {
        return;
      }
      var dx = evt.clientX - dragX;
      var dy = evt.clientY - dragY;
      dragX = evt.clientX;
      dragY = evt.clientY;
      rotY += dx * 0.009;
      rotX = Math.max(-1.05, Math.min(1.05, rotX + dy * 0.007));
      if (userPaused || docHidden) {
        renderFrame();
      }
    });

    function endDrag(evt) {
      dragging = false;
      if (canvas.releasePointerCapture && evt && typeof evt.pointerId === "number") {
        try {
          canvas.releasePointerCapture(evt.pointerId);
        } catch (err) {
          // Ignore if capture was already released.
        }
      }
    }

    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    canvas.addEventListener("keydown", function (evt) {
      var step = 0.14;
      if (evt.key === "ArrowLeft") {
        rotY -= step;
      } else if (evt.key === "ArrowRight") {
        rotY += step;
      } else if (evt.key === "ArrowUp") {
        rotX = Math.max(-1.05, rotX - step);
      } else if (evt.key === "ArrowDown") {
        rotX = Math.min(1.05, rotX + step);
      } else {
        return;
      }
      evt.preventDefault();
      renderFrame();
    });

    doc.addEventListener("visibilitychange", function () {
      docHidden = doc.visibilityState === "hidden";
      ensureLoop();
    });

    if (typeof reducedQuery.addEventListener === "function") {
      reducedQuery.addEventListener("change", function (evt) {
        userPaused = Boolean(evt.matches);
        syncButton();
        ensureLoop();
      });
    }

    if (typeof win.ResizeObserver === "function") {
      var roConst = new win.ResizeObserver(function () {
        resize();
        renderFrame();
      });
      roConst.observe(canvas.parentElement);
    } else {
      win.addEventListener("resize", function () {
        resize();
        renderFrame();
      });
    }

    resize();
    syncButton();

    return {
      updateState: function (state) {
        rebuildGraph(state);
        renderFrame();
        ensureLoop();
      }
    };
  }

  async function submitLabForm(form, statusEl, sendBtn) {
    if (!form.checkValidity()) {
      form.reportValidity();
      statusEl.textContent = "Check required fields before transmitting.";
      statusEl.setAttribute("data-kind", "err");
      return;
    }

    var data = new FormData(form);
    var honeypot = String(data.get("website") || "").trim();
    if (honeypot.length > 0) {
      statusEl.textContent = "Telemetry received. We will reply shortly.";
      statusEl.setAttribute("data-kind", "ok");
      form.reset();
      return;
    }

    var body = {
      name: String(data.get("name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      message: String(data.get("message") || "").trim(),
      concept: String(data.get("concept") || "AI · Agentic Systems"),
      website: honeypot
    };

    sendBtn.setAttribute("disabled", "disabled");
    statusEl.textContent = "Sending inquiry to /api/contact...";
    statusEl.setAttribute("data-kind", "pending");

    try {
      var res = await fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        throw new Error("Status " + String(res.status));
      }

      statusEl.textContent =
        "Inquiry logged. Expect a technical reply at your work email.";
      statusEl.setAttribute("data-kind", "ok");
      form.reset();
    } catch (err) {
      statusEl.textContent =
        "Endpoint unavailable in this preview. Email contact@originzero.art directly.";
      statusEl.setAttribute("data-kind", "err");
    } finally {
      sendBtn.removeAttribute("disabled");
    }
  }

  function boot() {
    var els = {
      prefix: doc.getElementById("nl-static"),
      history: doc.getElementById("nl-history"),
      rag: doc.getElementById("nl-rag"),
      compact: doc.getElementById("nl-compact"),
      hitrate: doc.getElementById("nl-hitrate"),
      prefixVal: doc.getElementById("nl-static-val"),
      historyVal: doc.getElementById("nl-history-val"),
      ragVal: doc.getElementById("nl-rag-val"),
      compactVal: doc.getElementById("nl-compact-val"),
      hitrateVal: doc.getElementById("nl-hitrate-val"),
      floorBadge: doc.getElementById("nl-floor-badge"),
      windowPct: doc.getElementById("nl-window-pct"),
      outTokens: doc.getElementById("nl-out-tokens"),
      outTtft: doc.getElementById("nl-out-ttft"),
      outCost: doc.getElementById("nl-out-cost"),
      outSaved: doc.getElementById("nl-out-saved"),
      outNote: doc.getElementById("nl-out-note"),
      canvas: doc.getElementById("nl-kv-canvas")
    };

    var constellation = createConstellation3D(
      doc.getElementById("nl-constellation-canvas"),
      doc.getElementById("nl-const-toggle"),
      doc.getElementById("nl-const-stats")
    );

    var refresh = function () {
      win.requestAnimationFrame(function () {
        var current = readState(els);
        updateUI(els, current);
        constellation.updateState(current);
      });
    };

    if (els.prefix && els.canvas) {
      [els.prefix, els.history, els.rag, els.compact, els.hitrate].forEach(
        function (node) {
          node.addEventListener("input", refresh);
        }
      );

      if (typeof win.ResizeObserver === "function") {
        var ro = new win.ResizeObserver(refresh);
        ro.observe(els.canvas.parentElement);
      } else {
        win.addEventListener("resize", refresh);
      }

      refresh();
    }

    var form = doc.getElementById("nl-contact-form");
    var statusEl = doc.getElementById("nl-form-status");
    var sendBtn = doc.getElementById("nl-send-btn");
    if (form && statusEl && sendBtn) {
      form.addEventListener("submit", function (evt) {
        evt.preventDefault();
        submitLabForm(form, statusEl, sendBtn);
      });
    }
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(document, window);
