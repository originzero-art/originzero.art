(function () {
  "use strict";

  const PALETTE = {
    paper: "#fbfaf6",
    ink: "#141414",
    muted: "#6b6962",
    grid: "#e1ddd1",
    cobalt: "#1e3a8a",
    vermilion: "#dc2626",
    slate: "#73716a"
  };

  let rngSeed = 133791;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function prepCanvas(canvas) {
    const logicalW = 600;
    const logicalH = 280;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: logicalW, h: logicalH };
  }

  function amdahlFreeThreaded(threads, serialPct, overheadPct) {
    const s = serialPct / 100;
    const penalty = 1 + overheadPct / 100;
    return (1 / (s + (1 - s) / threads)) / penalty;
  }

  function gilThroughput(threads) {
    if (threads === 1) {
      return 1;
    }
    return Math.max(0.72, 1 - Math.min(0.24, Math.log2(threads) * 0.055));
  }

  function drawScalingChart(canvas, threads, serialPct, overheadPct) {
    const { ctx, w, h } = prepCanvas(canvas);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, w, h);

    const pad = { top: 28, right: 24, bottom: 44, left: 52 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const ideal = threads;
    const ft = amdahlFreeThreaded(threads, serialPct, overheadPct);
    const gil = gilThroughput(threads);
    const yMax = Math.max(2, Math.ceil(ideal * 1.15));

    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let i = 0; i <= 4; i += 1) {
      const val = (yMax / 4) * i;
      const y = pad.top + plotH - (val / yMax) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(1) + "x", pad.left - 8, y);
    }

    const bars = [
      { label: "GIL (3.14)", value: gil, color: PALETTE.vermilion },
      { label: "3.14t Free", value: ft, color: PALETTE.cobalt },
      { label: "Ideal Linear", value: ideal, color: PALETTE.slate }
    ];

    const slotW = plotW / bars.length;
    const barW = Math.min(86, slotW * 0.56);

    bars.forEach(function (item, idx) {
      const x = pad.left + idx * slotW + (slotW - barW) / 2;
      const barH = Math.max(2, (item.value / yMax) * plotH);
      const y = pad.top + plotH - barH;

      ctx.fillStyle = item.color;
      ctx.fillRect(x, y, barW, barH);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, barW, barH);

      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.font = "600 12px 'JetBrains Mono', monospace";
      ctx.fillText(item.value.toFixed(2) + "x", x + barW / 2, y - 5);

      ctx.fillStyle = PALETTE.ink;
      ctx.textBaseline = "top";
      ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.fillText(item.label, x + barW / 2, pad.top + plotH + 10);
    });

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(w - pad.right, pad.top + plotH);
    ctx.stroke();

    return { gil, ft, ideal };
  }

  function simulateBackoff(clients, baseMs, strategy, seed) {
    const rand = mulberry32(seed);
    const totalMs = 3600;
    const binMs = 60;
    const bins = Math.ceil(totalMs / binMs);
    const syncBins = new Array(bins).fill(0);
    const jitBins = new Array(bins).fill(0);
    const capMs = 1600;
    const attempts = 4;

    for (let c = 0; c < clients; c += 1) {
      let tSync = 0;
      let tJit = 0;
      let prevSleep = baseMs;

      for (let a = 0; a < attempts; a += 1) {
        const expDelay = Math.min(capMs, baseMs * Math.pow(2, a));
        tSync += expDelay;
        if (tSync < totalMs) {
          syncBins[Math.floor(tSync / binMs)] += 1;
        }

        let sleepMs = expDelay;
        if (strategy === "full") {
          sleepMs = rand() * expDelay;
        } else if (strategy === "equal") {
          sleepMs = expDelay * 0.5 + rand() * expDelay * 0.5;
        } else {
          sleepMs = Math.min(capMs, baseMs + rand() * (prevSleep * 3 - baseMs));
        }
        prevSleep = Math.max(baseMs, sleepMs);
        tJit += sleepMs;
        if (tJit < totalMs) {
          jitBins[Math.floor(tJit / binMs)] += 1;
        }
      }
    }

    return { syncBins, jitBins, bins, binMs, totalMs };
  }

  function drawBackoffChart(canvas, clients, baseMs, strategy, seed) {
    const { ctx, w, h } = prepCanvas(canvas);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, w, h);

    const data = simulateBackoff(clients, baseMs, strategy, seed);
    const pad = { top: 30, right: 20, bottom: 42, left: 50 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const peakSync = Math.max.apply(null, data.syncBins);
    const peakJit = Math.max.apply(null, data.jitBins);
    const yMax = Math.max(10, Math.ceil(Math.max(peakSync, peakJit) * 1.15));

    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let i = 0; i <= 4; i += 1) {
      const val = Math.round((yMax / 4) * i);
      const y = pad.top + plotH - (val / yMax) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.fillText(String(val), pad.left - 8, y);
    }

    function strokeSeries(arr, color, fillAlpha) {
      ctx.beginPath();
      arr.forEach(function (val, idx) {
        const x = pad.left + (idx / (data.bins - 1)) * plotW;
        const y = pad.top + plotH - (val / yMax) * plotH;
        if (idx === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (fillAlpha) {
        ctx.lineTo(pad.left + plotW, pad.top + plotH);
        ctx.lineTo(pad.left, pad.top + plotH);
        ctx.closePath();
        ctx.fillStyle = fillAlpha;
        ctx.fill();
      }
    }

    strokeSeries(data.syncBins, PALETTE.vermilion, "rgba(220, 38, 38, 0.14)");
    strokeSeries(data.jitBins, PALETTE.cobalt, "rgba(30, 58, 138, 0.18)");

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(w - pad.right, pad.top + plotH);
    ctx.stroke();

    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    [0, 900, 1800, 2700, 3600].forEach(function (ms) {
      const x = pad.left + (ms / data.totalMs) * plotW;
      ctx.fillText((ms / 1000).toFixed(1) + "s", x, pad.top + plotH + 8);
    });

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = PALETTE.vermilion;
    ctx.fillRect(pad.left + 8, 10, 12, 8);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText("Sync wave (no jitter)", pad.left + 25, 8);

    ctx.fillStyle = PALETTE.cobalt;
    ctx.fillRect(pad.left + 200, 10, 12, 8);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText("Jittered (" + strategy + ")", pad.left + 217, 8);

    return { peakSync, peakJit };
  }

  function wireSimulator() {
    const inThreads = document.getElementById("bm-in-threads");
    const inSerial = document.getElementById("bm-in-serial");
    const inOverhead = document.getElementById("bm-in-overhead");
    const inClients = document.getElementById("bm-in-clients");
    const inBase = document.getElementById("bm-in-base");
    const inStrategy = document.getElementById("bm-in-strategy");
    const btnReseed = document.getElementById("bm-btn-reseed");
    const scalingCanvas = document.getElementById("bm-canvas-scaling");
    const backoffCanvas = document.getElementById("bm-canvas-backoff");

    if (!scalingCanvas || !backoffCanvas) {
      return;
    }

    function update() {
      const threads = Number(inThreads.value);
      const serial = Number(inSerial.value);
      const overhead = Number(inOverhead.value);
      const clients = Number(inClients.value);
      const base = Number(inBase.value);
      const strategy = inStrategy.value;

      document.getElementById("bm-val-threads").textContent = String(threads);
      document.getElementById("bm-val-serial").textContent = serial + "%";
      document.getElementById("bm-val-overhead").textContent = overhead + "%";
      document.getElementById("bm-val-clients").textContent = String(clients);
      document.getElementById("bm-val-base").textContent = String(base);

      const sc = drawScalingChart(scalingCanvas, threads, serial, overhead);
      const bf = drawBackoffChart(backoffCanvas, clients, base, strategy, rngSeed);

      const gain = sc.ft / sc.gil;
      document.getElementById("bm-sim-verdict").textContent =
        "3.14t vs GIL: " + gain.toFixed(2) + "x throughput";

      document.getElementById("bm-readout-scaling").textContent =
        "GIL " + sc.gil.toFixed(2) + "x · 3.14t " + sc.ft.toFixed(2) +
        "x · Amdahl efficiency " + ((sc.ft / sc.ideal) * 100).toFixed(0) + "%";

      const dropPct = bf.peakSync > 0 ? ((1 - bf.peakJit / bf.peakSync) * 100).toFixed(0) : "0";
      document.getElementById("bm-readout-backoff").textContent =
        "Peak 60ms bucket: sync " + bf.peakSync + " req · jitter " + bf.peakJit +
        " req (-" + dropPct + "% crest)";
    }

    [inThreads, inSerial, inOverhead, inClients, inBase, inStrategy].forEach(function (el) {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });

    btnReseed.addEventListener("click", function () {
      rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
      update();
    });

    window.addEventListener("resize", update, { passive: true });
    update();
  }

  function wireForm() {
    const form = document.getElementById("bm-contact-form");
    const status = document.getElementById("bm-form-status");
    if (!form || !status) {
      return;
    }

    form.addEventListener("submit", async function (evt) {
      evt.preventDefault();
      status.className = "bm-status";

      if (!form.checkValidity()) {
        form.reportValidity();
        status.className = "bm-status bm-status-err";
        status.textContent = "Complete all required specification fields before transmitting.";
        return;
      }

      const data = new FormData(form);
      const payload = {
        name: String(data.get("name") || "").trim(),
        email: String(data.get("email") || "").trim(),
        message: String(data.get("message") || "").trim(),
        website: String(data.get("website") || "").trim(),
        concept: "Software · Systems & Runtime"
      };

      status.textContent = "Transmitting inquiry...";

      try {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        form.reset();
        status.className = "bm-status bm-status-ok";
        status.textContent = "Received. An engineer will respond directly to " + payload.email + ".";
      } catch (_err) {
        status.className = "bm-status bm-status-err";
        status.textContent = "Endpoint unavailable in static preview. Use contact@originzero.art via the mailto link.";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    wireSimulator();
    wireForm();
  });
})();
