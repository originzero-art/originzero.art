"use strict";

const KEX_CATALOG = Object.freeze({
  x25519: Object.freeze({ label: "X25519", clientShare: 32, serverShare: 32 }),
  mlkem768: Object.freeze({ label: "ML-KEM-768", clientShare: 1184, serverShare: 1088 }),
  hybrid: Object.freeze({ label: "X25519MLKEM768 (0x11EC)", clientShare: 1216, serverShare: 1120 }),
  mlkem1024: Object.freeze({ label: "ML-KEM-1024", clientShare: 1568, serverShare: 1568 })
});

const SIG_CATALOG = Object.freeze({
  ed25519: Object.freeze({ label: "Ed25519", pk: 32, sig: 64 }),
  ecdsa256: Object.freeze({ label: "ECDSA P-256", pk: 65, sig: 72 }),
  mldsa65: Object.freeze({ label: "ML-DSA-65", pk: 1952, sig: 3309 }),
  mldsa87: Object.freeze({ label: "ML-DSA-87", pk: 2592, sig: 4627 }),
  slh128s: Object.freeze({ label: "SLH-DSA-SHA2-128s", pk: 32, sig: 7856 })
});

const AEAD_CATALOG = Object.freeze({
  "gcm-rand": Object.freeze({
    safePow: 32,
    label: "AES-256-GCM (random 96b)",
    guidance: "SP 800-38D caps random 96-bit nonces at 2^32 messages per key to keep collision odds <= 2^-32."
  }),
  "gcm-ctr": Object.freeze({
    safePow: 32,
    label: "AES-256-GCM (counter)",
    guidance: "NIST SP 800-38D limits each invocation to 2^32 - 2 blocks (~64 GiB plaintext); deterministic counters prevent nonce reuse, but rotate keys across invocations before cumulative limits."
  }),
  xchacha: Object.freeze({
    safePow: 72,
    label: "XChaCha20-Poly1305 (192b)",
    guidance: "192-bit nonce yields negligible random collision risk even across stateless horizontally scaled emitters."
  }),
  gcmsiv: Object.freeze({
    safePow: 32,
    label: "AES-GCM-SIV (RFC 8452)",
    guidance: "RFC 8452 Sec. 6: cap random-nonce usage around 2^32 messages per key to keep bounds tight; accidental repeat leaks only plaintext equality while preserving POLYVAL integrity."
  })
});

function formatBytes(n) {
  return Math.round(n).toLocaleString("en-US") + " B";
}

function formatPow(exp) {
  const approx = Math.pow(2, exp);
  if (approx >= 1e12) {
    return "2^" + exp + " (~" + (approx / 1e12).toFixed(1) + "T)";
  }
  if (approx >= 1e9) {
    return "2^" + exp + " (~" + (approx / 1e9).toFixed(1) + "B)";
  }
  return "2^" + exp + " (~" + (approx / 1e6).toFixed(1) + "M)";
}

function computeFlightBudget(kexKey, sigKey, chainDepth) {
  const kex = KEX_CATALOG[kexKey] || KEX_CATALOG.hybrid;
  const sig = SIG_CATALOG[sigKey] || SIG_CATALOG.mldsa65;
  const clientBaseOverhead = 310;
  const serverBaseOverhead = 240;
  const certMetadataPerCert = 220;

  const clientHello = clientBaseOverhead + kex.clientShare;
  const certChainBytes = chainDepth * (certMetadataPerCert + sig.pk + sig.sig);
  const certVerifyBytes = sig.sig + 8;
  const serverFlight = serverBaseOverhead + kex.serverShare + certChainBytes + certVerifyBytes;

  return {
    kex,
    sig,
    clientHello,
    serverFlight,
    total: clientHello + serverFlight,
    clientPackets: Math.ceil(clientHello / 1200),
    serverPackets: Math.ceil(serverFlight / 1200)
  };
}

function renderInspector() {
  const kexEl = document.getElementById("ov-sel-kex");
  const sigEl = document.getElementById("ov-sel-sig");
  const chainEl = document.getElementById("ov-sel-chain");
  const aeadEl = document.getElementById("ov-sel-aead");
  const powEl = document.getElementById("ov-in-pow");

  if (!kexEl || !sigEl || !chainEl || !aeadEl || !powEl) {
    return;
  }

  const budget = computeFlightBudget(kexEl.value, sigEl.value, Number(chainEl.value));
  const aead = AEAD_CATALOG[aeadEl.value] || AEAD_CATALOG["gcm-rand"];
  const msgPow = Number(powEl.value);

  document.getElementById("ov-out-msgs").textContent = formatPow(msgPow);
  document.getElementById("ov-res-ch").textContent = formatBytes(budget.clientHello);
  document.getElementById("ov-res-sh").textContent = formatBytes(budget.serverFlight);
  document.getElementById("ov-res-total").textContent = formatBytes(budget.total);
  document.getElementById("ov-res-pkts").textContent =
    budget.clientPackets + " client / " + budget.serverPackets + " server";

  const chWidth = Math.min(598, Math.max(8, (budget.clientHello / 3000) * 598));
  const shWidth = Math.min(598, Math.max(8, (budget.serverFlight / 12000) * 598));
  const barCh = document.getElementById("ov-bar-ch");
  const barSh = document.getElementById("ov-bar-sh");

  barCh.setAttribute("width", chWidth.toFixed(1));
  barCh.setAttribute("fill", budget.clientHello > 1200 ? "#d97706" : "#d4af37");

  barSh.setAttribute("width", shWidth.toFixed(1));
  barSh.setAttribute("fill", budget.serverFlight > 3600 ? "#d97706" : "#d4d8e0");

  document.getElementById("ov-res-ch-note").textContent =
    budget.clientHello > 1200
      ? "Exceeds 1,200 B single QUIC Initial by " + formatBytes(budget.clientHello - 1200) +
        ": splits into " + budget.clientPackets + " packets (raises 3x server allowance to " +
        formatBytes(budget.clientPackets * 3600) + " once received)."
      : "Fits inside a single 1,200 B QUIC Initial datagram (" +
        formatBytes(1200 - budget.clientHello) + " headroom).";

  const ampCap = Math.max(3600, budget.clientPackets * 3600);
  document.getElementById("ov-res-sh-note").textContent =
    budget.serverFlight > ampCap
      ? "Exceeds " + formatBytes(ampCap) + " anti-amplification budget by " +
        formatBytes(budget.serverFlight - ampCap) + ": triggers extra RTT stall until address validates."
      : "Fits inside " + formatBytes(ampCap) + " anti-amplification ceiling (" +
        formatBytes(ampCap - budget.serverFlight) + " margin).";

  const margin = aead.safePow - msgPow;
  const verdictEl = document.getElementById("ov-res-aead");
  if (margin >= 2) {
    verdictEl.textContent = "SAFE (+2^" + margin + ")";
  } else if (margin >= 0) {
    verdictEl.textContent = "ROTATE SOON";
  } else {
    verdictEl.textContent = "UNSAFE (LIMIT)";
  }
  document.getElementById("ov-res-aead-note").textContent = aead.label + ": " + aead.guidance;
}

const LATTICE_MODES = Object.freeze({
  hybrid: Object.freeze({
    label: "MODE: X25519MLKEM768 (1,216 B / 1,120 B · Group 0x11EC)",
    edgeRgb: "212, 175, 55",
    secRgb: "212, 216, 224",
    nodeColor: "#f3d879",
    glowAlpha: 0.36,
    speedXW: 0.0072,
    speedYZ: 0.0046,
    speedZW: 0.0031,
    harmonic: "kem",
    edgeCountLabel: "32 primary + 12 hybrid KEM ribs"
  }),
  mlkem768: Object.freeze({
    label: "MODE: ML-KEM-768 (FIPS 203 · pk 1,184 B / ct 1,088 B)",
    edgeRgb: "212, 175, 55",
    secRgb: "212, 216, 224",
    nodeColor: "#f3d879",
    glowAlpha: 0.34,
    speedXW: 0.0065,
    speedYZ: 0.0042,
    speedZW: 0.0028,
    harmonic: "kem",
    edgeCountLabel: "32 primary + 12 octahedral KEM ribs"
  }),
  mldsa65: Object.freeze({
    label: "MODE: ML-DSA-65 (FIPS 204 · pk 1,952 B / sig 3,309 B)",
    edgeRgb: "230, 198, 96",
    secRgb: "212, 216, 224",
    nodeColor: "#e8ca6f",
    glowAlpha: 0.42,
    speedXW: 0.009,
    speedYZ: 0.0062,
    speedZW: 0.0044,
    harmonic: "dsa65",
    edgeCountLabel: "32 primary + 16 cell diagonals"
  }),
  mldsa87: Object.freeze({
    label: "MODE: ML-DSA-87 (FIPS 204 · pk 2,592 B / sig 4,627 B)",
    edgeRgb: "245, 185, 66",
    secRgb: "212, 175, 55",
    nodeColor: "#fde68a",
    glowAlpha: 0.52,
    speedXW: 0.0115,
    speedYZ: 0.0078,
    speedZW: 0.0061,
    harmonic: "dsa87",
    edgeCountLabel: "32 primary + 32 Cat-5 dual-shell edges"
  }),
  slh128s: Object.freeze({
    label: "MODE: SLH-DSA-SHA2-128s (FIPS 205 · pk 32 B / sig 7,856 B)",
    edgeRgb: "212, 216, 224",
    secRgb: "212, 175, 55",
    nodeColor: "#f8fafc",
    glowAlpha: 0.38,
    speedXW: 0.004,
    speedYZ: 0.0055,
    speedZW: 0.0036,
    harmonic: "slh",
    edgeCountLabel: "32 orthogonal Merkle hypercube edges"
  })
});

let setLatticeModeFn = null;

function createLatticeEngine() {
  const canvas = document.getElementById("ov-tesseract-canvas");
  const motionBtn = document.getElementById("ov-btn-motion");
  const labelEl = document.getElementById("ov-lattice-label");
  const statsEl = document.getElementById("ov-lattice-stats");
  const pills = document.querySelectorAll(".ov-mode-pill");

  if (!canvas || !motionBtn || !labelEl || !statsEl) {
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  const reducedQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const prefersReduced = reducedQuery ? reducedQuery.matches : false;

  // 16 vertices of 4D hypercube {-1, +1}^4
  const baseVertices = [];
  for (let i = 0; i < 16; i += 1) {
    baseVertices.push([
      (i & 1) ? 1 : -1,
      (i & 2) ? 1 : -1,
      (i & 4) ? 1 : -1,
      (i & 8) ? 1 : -1
    ]);
  }

  // Primary edges (Hamming distance 1)
  const primaryEdges = [];
  for (let i = 0; i < 16; i += 1) {
    for (let j = i + 1; j < 16; j += 1) {
      const diff = i ^ j;
      if (diff === 1 || diff === 2 || diff === 4 || diff === 8) {
        primaryEdges.push([i, j]);
      }
    }
  }

  // Secondary harmonic diagonals per PQ scheme
  const kemEdges = [];
  const dsa65Edges = [];
  const dsa87Edges = [];
  for (let i = 0; i < 16; i += 1) {
    const opp = 15 - i;
    if (i < opp) {
      dsa65Edges.push([i, opp]);
      dsa87Edges.push([i, opp]);
    }
    for (let j = i + 1; j < 16; j += 1) {
      const diff = i ^ j;
      const bits = ((diff & 1) ? 1 : 0) + ((diff & 2) ? 1 : 0) + ((diff & 4) ? 1 : 0) + ((diff & 8) ? 1 : 0);
      if (bits === 2 && kemEdges.length < 12 && ((i + j) % 2 === 0)) {
        kemEdges.push([i, j]);
      }
      if (bits === 3 && dsa87Edges.length < 32) {
        dsa87Edges.push([i, j]);
      }
    }
  }

  let activeKey = "mldsa65";
  let angXW = 0.55;
  let angYZ = 0.42;
  let angZW = 0.28;
  let yaw = 0.3;
  let pitch = -0.22;
  let velYaw = 0;
  let velPitch = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let paused = prefersReduced;
  let rafId = 0;
  let phase = 0;
  let cssW = 900;
  let cssH = 420;

  function syncCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(280, Math.round(rect.width || 900));
    cssH = Math.max(220, Math.round(rect.height || 420));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rot4(v, aXW, aYZ, aZW, aYaw, aPitch) {
    let x = v[0];
    let y = v[1];
    let z = v[2];
    let w = v[3];

    const cXW = Math.cos(aXW);
    const sXW = Math.sin(aXW);
    const tx = x * cXW - w * sXW;
    const tw = x * sXW + w * cXW;
    x = tx;
    w = tw;

    const cYZ = Math.cos(aYZ);
    const sYZ = Math.sin(aYZ);
    const ty = y * cYZ - z * sYZ;
    const tz = y * sYZ + z * cYZ;
    y = ty;
    z = tz;

    const cZW = Math.cos(aZW);
    const sZW = Math.sin(aZW);
    const tz2 = z * cZW - w * sZW;
    const tw2 = z * sZW + w * cZW;
    z = tz2;
    w = tw2;

    // 4D -> 3D perspective projection
    const d4 = 3.15;
    const p4 = d4 / (d4 - w);
    let x3 = x * p4;
    let y3 = y * p4;
    let z3 = z * p4;

    // Interactive orbit rotation
    const cy = Math.cos(aYaw);
    const sy = Math.sin(aYaw);
    const ox = x3 * cy + z3 * sy;
    const oz = -x3 * sy + z3 * cy;
    x3 = ox;
    z3 = oz;

    const cp = Math.cos(aPitch);
    const sp = Math.sin(aPitch);
    const oy = y3 * cp - z3 * sp;
    const oz2 = y3 * sp + z3 * cp;
    y3 = oy;
    z3 = oz2;

    const d3 = 4.6;
    const scale = Math.min(cssW, cssH) * 0.255;
    const p3 = d3 / (d3 - z3);
    return {
      x: cssW * 0.5 + x3 * p3 * scale,
      y: cssH * 0.5 + y3 * p3 * scale,
      depth: z3,
      w: w
    };
  }

  function renderFrame() {
    const mode = LATTICE_MODES[activeKey] || LATTICE_MODES.mldsa65;
    ctx.clearRect(0, 0, cssW, cssH);

    // Subtle concentric reticle echoing precision gimbal
    const cx = cssW * 0.5;
    const cy = cssH * 0.5;
    const rOuter = Math.min(cssW, cssH) * 0.41;

    ctx.save();
    ctx.strokeStyle = "rgba(212, 175, 55, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = "rgba(212, 216, 224, 0.11)";
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const projected = baseVertices.map(function (v) {
      return rot4(v, angXW, angYZ, angZW, yaw, pitch);
    });

    // Optional harmonic inner lattice
    let secEdges = [];
    if (mode.harmonic === "kem") {
      secEdges = kemEdges;
    } else if (mode.harmonic === "dsa65") {
      secEdges = dsa65Edges;
    } else if (mode.harmonic === "dsa87") {
      secEdges = dsa87Edges;
    }

    secEdges.forEach(function (pair) {
      const a = projected[pair[0]];
      const b = projected[pair[1]];
      const alpha = Math.max(0.08, Math.min(0.45, 0.24 + (a.depth + b.depth) * 0.04));
      ctx.strokeStyle = "rgba(" + mode.secRgb + ", " + alpha.toFixed(3) + ")";
      ctx.lineWidth = mode.harmonic === "dsa87" ? 1.1 : 0.85;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });

    // Depth-sorted primary tesseract edges
    const sorted = primaryEdges.map(function (pair) {
      const a = projected[pair[0]];
      const b = projected[pair[1]];
      return { a: a, b: b, d: (a.depth + b.depth) * 0.5 };
    });
    sorted.sort(function (u, v) {
      return u.d - v.d;
    });

    sorted.forEach(function (edge) {
      const norm = Math.max(0.18, Math.min(1, 0.56 + edge.d * 0.2));
      const lw = 0.9 + norm * 1.45;
      ctx.strokeStyle = "rgba(" + mode.edgeRgb + ", " + (norm * 0.92).toFixed(3) + ")";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(edge.a.x, edge.a.y);
      ctx.lineTo(edge.b.x, edge.b.y);
      ctx.stroke();
    });

    // Vertices with subtle glow halo
    const pulse = 1 + Math.sin(phase * 2.1) * 0.14;
    projected.forEach(function (p, idx) {
      const depthNorm = Math.max(0.25, Math.min(1, 0.62 + p.depth * 0.18));
      const radius = (mode.harmonic === "slh" ? 2.4 : 2.1) + depthNorm * 1.9;
      if (mode.harmonic === "slh" && (idx % 2 === 0)) {
        ctx.strokeStyle = "rgba(" + mode.secRgb + ", " + (depthNorm * 0.5).toFixed(3) + ")";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius + 3.5 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(" + mode.edgeRgb + ", " + (mode.glowAlpha * depthNorm).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * 2.2 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = mode.nodeColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  function step() {
    rafId = 0;
    if (paused || document.visibilityState !== "visible") {
      return;
    }
    const mode = LATTICE_MODES[activeKey] || LATTICE_MODES.mldsa65;
    angXW += mode.speedXW;
    angYZ += mode.speedYZ;
    angZW += mode.speedZW;
    phase += 0.024;
    if (!dragging) {
      yaw += velYaw;
      pitch = Math.max(-1.2, Math.min(1.2, pitch + velPitch));
      velYaw *= 0.92;
      velPitch *= 0.92;
    }
    renderFrame();
    rafId = window.requestAnimationFrame(step);
  }

  function updateMotionButton() {
    motionBtn.setAttribute("aria-pressed", String(paused));
    motionBtn.textContent = paused ? "Play 3D" : "Pause 3D";
  }

  function startLoopIfAllowed() {
    if (!paused && document.visibilityState === "visible" && !rafId) {
      rafId = window.requestAnimationFrame(step);
    }
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function setMode(key) {
    const target = LATTICE_MODES[key] ? key : "mldsa65";
    activeKey = target;
    const mode = LATTICE_MODES[target];
    labelEl.textContent = mode.label;
    statsEl.textContent = "16 vertices · " + mode.edgeCountLabel + " · drag to orbit";
    pills.forEach(function (pill) {
      const active = pill.getAttribute("data-lattice") === target;
      pill.classList.toggle("ov-mode-active", active);
      pill.setAttribute("aria-pressed", String(active));
    });
    renderFrame();
  }

  setLatticeModeFn = setMode;

  pills.forEach(function (pill) {
    pill.addEventListener("click", function () {
      const target = pill.getAttribute("data-lattice") || "mldsa65";
      setMode(target);
      const kexSel = document.getElementById("ov-sel-kex");
      const sigSel = document.getElementById("ov-sel-sig");
      if (target === "mlkem768" || target === "hybrid") {
        if (kexSel) {
          kexSel.value = target;
        }
      } else if ((target === "mldsa65" || target === "mldsa87" || target === "slh128s") && sigSel) {
        sigSel.value = target;
      }
      renderInspector();
    });
  });

  motionBtn.addEventListener("click", function () {
    paused = !paused;
    updateMotionButton();
    if (paused) {
      stopLoop();
      renderFrame();
    } else {
      startLoopIfAllowed();
    }
  });

  canvas.addEventListener("pointerdown", function (ev) {
    dragging = true;
    lastX = ev.clientX;
    lastY = ev.clientY;
    if (canvas.setPointerCapture) {
      canvas.setPointerCapture(ev.pointerId);
    }
  });

  canvas.addEventListener("pointermove", function (ev) {
    if (!dragging) {
      return;
    }
    const dx = ev.clientX - lastX;
    const dy = ev.clientY - lastY;
    lastX = ev.clientX;
    lastY = ev.clientY;
    velYaw = dx * 0.008;
    velPitch = dy * 0.006;
    yaw += velYaw;
    pitch = Math.max(-1.2, Math.min(1.2, pitch + velPitch));
    if (paused) {
      renderFrame();
    }
  });

  function endDrag() {
    dragging = false;
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      startLoopIfAllowed();
    } else {
      stopLoop();
    }
  });

  if (reducedQuery && typeof reducedQuery.addEventListener === "function") {
    reducedQuery.addEventListener("change", function (ev) {
      paused = Boolean(ev.matches);
      updateMotionButton();
      if (paused) {
        stopLoop();
        renderFrame();
      } else {
        startLoopIfAllowed();
      }
    });
  }

  window.addEventListener("resize", function () {
    syncCanvasSize();
    renderFrame();
  }, { passive: true });

  syncCanvasSize();
  updateMotionButton();
  setMode("mldsa65");
  startLoopIfAllowed();
}

function mountInspector() {
  const ids = ["ov-sel-kex", "ov-sel-sig", "ov-sel-chain", "ov-sel-aead", "ov-in-pow"];
  ids.forEach(function (id) {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", renderInspector);
      el.addEventListener("change", function () {
        if (setLatticeModeFn) {
          if (id === "ov-sel-kex" && el.value === "mlkem768") {
            setLatticeModeFn("mlkem768");
          } else if (id === "ov-sel-sig" && LATTICE_MODES[el.value]) {
            setLatticeModeFn(el.value);
          } else if (id === "ov-sel-kex" && el.value === "hybrid") {
            setLatticeModeFn("hybrid");
          }
        }
        renderInspector();
      });
    }
  });
  renderInspector();
}

function mountVaultForm() {
  const form = document.getElementById("ov-contact-form");
  const status = document.getElementById("ov-status");
  if (!form || !status) {
    return;
  }

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    status.className = "ov-status";

    if (!form.checkValidity()) {
      form.reportValidity();
      status.className = "ov-status ov-status-warn";
      status.textContent = "Complete all required brief fields prior to dispatch.";
      return;
    }

    const fd = new FormData(form);
    const payload = {
      name: String(fd.get("name") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      message: String(fd.get("message") || "").trim(),
      website: String(fd.get("website") || "").trim(),
      concept: "Crypto · Post-Quantum"
    };

    status.textContent = "Submitting sealed brief...";

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }
      form.reset();
      status.className = "ov-status ov-status-ok";
      status.textContent = "Accepted. Direct reply scheduled for " + payload.email + ".";
    } catch (_err) {
      status.className = "ov-status ov-status-warn";
      status.textContent = "Static preview mode: email contact@originzero.art directly.";
    }
  });
}

document.addEventListener("DOMContentLoaded", function () {
  mountInspector();
  createLatticeEngine();
  mountVaultForm();
});
