'use strict';

class AcousticStageController {
  constructor() {
    this.profiles = {
      studio: {
        label: 'STUDIO',
        summary: 'Flat reference curve · 0.0004% THD+N · 128 dB SNR',
        tilt: 0.0,
        amp: 0.25,
        freqX: 2.5,
        freqZ: 2.0,
        speed: 0.024,
        harmonic: 0.26,
        pulse: 0.16
      },
      mastering: {
        label: 'MASTERING',
        summary: 'High-current balanced gain · +6 dB headroom · linear phase',
        tilt: 0.18,
        amp: 0.37,
        freqX: 3.4,
        freqZ: 2.7,
        speed: 0.036,
        harmonic: 0.44,
        pulse: 0.28
      },
      field: {
        label: 'FIELD',
        summary: 'Low-impedance IEM mode · ultra-quiet -120 dBV noise floor',
        tilt: -0.14,
        amp: 0.15,
        freqX: 1.8,
        freqZ: 1.5,
        speed: 0.017,
        harmonic: 0.14,
        pulse: 0.08
      }
    };

    this.activeKey = 'studio';
    this.phase = 0.6;
    this.rotY = -0.46;
    this.rotX = 0.32;
    this.targetRotY = -0.46;
    this.targetRotX = 0.32;
    this.autoOrbit = true;
    this.dragging = false;
    this.dragX = 0;
    this.dragY = 0;
    this.rafHandle = 0;
    this.hidden = document.visibilityState === 'hidden';
    this.reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.paused = this.reducedQuery.matches;

    this.root = document.getElementById('m01-root');
    this.bezel = document.querySelector('.m01-dial-bezel');
    this.detents = Array.from(document.querySelectorAll('.m01-detent'));
    this.telemetry = document.getElementById('m01-telemetry');
    this.motionBtn = document.getElementById('m01-motion-toggle');
    this.canvas = document.getElementById('m01-spectrum');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.form = document.getElementById('m01-inquiry-form');
    this.statusNode = document.getElementById('m01-form-status');
    this.submitBtn = document.getElementById('m01-submit');
    this.viewW = 640;
    this.viewH = 320;
    this.dpr = 1;
  }

  mount() {
    this._syncCanvasSize();
    this._bindModes();
    this._bindMotionControl();
    this._bindOrbitControls();
    this._bindVisibility();
    this._bindFinishRedraw();
    this._bindInquiryForm();
    this._bindResize();
    this._renderChamber();
    this._syncLoop();
  }

  _syncCanvasSize() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(280, Math.round(rect.width || 640));
    const cssH = Math.max(150, Math.round(cssW * 0.5));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH || this.dpr !== dpr) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.viewW = cssW;
      this.viewH = cssH;
      this.dpr = dpr;
    }
  }

  _bindResize() {
    if (!this.canvas || typeof ResizeObserver !== 'function') {
      window.addEventListener('resize', () => {
        this._syncCanvasSize();
        this._renderChamber();
      });
      return;
    }
    const ro = new ResizeObserver(() => {
      this._syncCanvasSize();
      this._renderChamber();
    });
    ro.observe(this.canvas);
  }

  _accentHex() {
    if (!this.root) return '#e89c2e';
    const val = getComputedStyle(this.root).getPropertyValue('--dial-glow').trim();
    return val || '#e89c2e';
  }

  _hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 'rgba(232, 156, 46, ' + alpha + ')';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  _bindModes() {
    this.detents.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-voicing') || 'studio';
        if (!this.profiles[key]) return;
        this.activeKey = key;
        this.detents.forEach((node) => {
          const engaged = node === btn;
          node.classList.toggle('is-engaged', engaged);
          node.setAttribute('aria-pressed', engaged ? 'true' : 'false');
        });
        if (this.bezel) {
          this.bezel.setAttribute('data-dial-pos', key);
        }
        if (this.telemetry) {
          this.telemetry.textContent = this.profiles[key].summary;
        }
        this._renderChamber();
      });
    });
  }

  _bindFinishRedraw() {
    document.querySelectorAll('input[name="chassis-edition"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        this._renderChamber();
      });
    });
  }

  _updateMotionButton() {
    if (!this.motionBtn) return;
    this.motionBtn.textContent = this.paused ? 'Play 3D' : 'Pause 3D';
    this.motionBtn.setAttribute('aria-pressed', this.paused ? 'true' : 'false');
  }

  _bindMotionControl() {
    this._updateMotionButton();
    if (this.motionBtn) {
      this.motionBtn.addEventListener('click', () => {
        this.paused = !this.paused;
        this._updateMotionButton();
        this._syncLoop();
      });
    }
    const onReduceChange = (e) => {
      if (e.matches) {
        this.paused = true;
        this._updateMotionButton();
        this._syncLoop();
      }
    };
    if (typeof this.reducedQuery.addEventListener === 'function') {
      this.reducedQuery.addEventListener('change', onReduceChange);
    }
  }

  _bindVisibility() {
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.visibilityState === 'hidden';
      this._syncLoop();
    });
  }

  _bindOrbitControls() {
    if (!this.canvas) return;
    const stopDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.canvas.classList.remove('is-dragging');
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.autoOrbit = false;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
      this.canvas.classList.add('is-dragging');
      if (typeof this.canvas.setPointerCapture === 'function') {
        this.canvas.setPointerCapture(e.pointerId);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragX;
      const dy = e.clientY - this.dragY;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
      this.targetRotY += dx * 0.009;
      this.targetRotX = Math.max(-0.52, Math.min(0.88, this.targetRotX + dy * 0.007));
      this.rotY = this.targetRotY;
      this.rotX = this.targetRotX;
      if (this.paused || this.hidden) {
        this._renderChamber();
      }
    });

    this.canvas.addEventListener('pointerup', stopDrag);
    this.canvas.addEventListener('pointercancel', stopDrag);
    this.canvas.addEventListener('pointerleave', stopDrag);

    this.canvas.addEventListener('keydown', (e) => {
      let handled = true;
      if (e.key === 'ArrowLeft') {
        this.autoOrbit = false;
        this.targetRotY -= 0.14;
      } else if (e.key === 'ArrowRight') {
        this.autoOrbit = false;
        this.targetRotY += 0.14;
      } else if (e.key === 'ArrowUp') {
        this.autoOrbit = false;
        this.targetRotX = Math.min(0.88, this.targetRotX + 0.1);
      } else if (e.key === 'ArrowDown') {
        this.autoOrbit = false;
        this.targetRotX = Math.max(-0.52, this.targetRotX - 0.1);
      } else if (e.key === 'r' || e.key === 'R') {
        this.autoOrbit = true;
        this.targetRotX = 0.32;
        this.targetRotY = -0.46;
      } else {
        handled = false;
      }
      if (handled) {
        e.preventDefault();
        this.rotX = this.targetRotX;
        this.rotY = this.targetRotY;
        this._renderChamber();
      }
    });
  }

  _syncLoop() {
    if (this.paused || this.hidden) {
      if (this.rafHandle) {
        cancelAnimationFrame(this.rafHandle);
        this.rafHandle = 0;
      }
      return;
    }
    if (!this.rafHandle) {
      this._scheduleFrame();
    }
  }

  _scheduleFrame() {
    this.rafHandle = requestAnimationFrame(() => {
      this.rafHandle = 0;
      if (this.paused || this.hidden) return;
      const cfg = this.profiles[this.activeKey] || this.profiles.studio;
      this.phase += cfg.speed;
      if (this.autoOrbit && !this.dragging) {
        this.targetRotY = -0.42 + Math.sin(this.phase * 0.28) * 0.42;
        this.targetRotX = 0.31 + Math.cos(this.phase * 0.19) * 0.08;
      }
      this.rotY += (this.targetRotY - this.rotY) * 0.14;
      this.rotX += (this.targetRotX - this.rotX) * 0.14;
      this._renderChamber();
      this._scheduleFrame();
    });
  }

  _project(x, y, z, cosY, sinY, cosX, sinX, fov, camDist, cx, cy) {
    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;
    const y2 = y * cosX - z1 * sinX;
    const z2 = y * sinX + z1 * cosX;
    const depth = z2 + camDist;
    const scale = fov / Math.max(0.6, depth);
    return {
      sx: cx + x1 * scale,
      sy: cy - y2 * scale,
      z: z2,
      scale
    };
  }

  _drawSegment(ctx, a, b) {
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
  }

  _renderChamber() {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const cfg = this.profiles[this.activeKey] || this.profiles.studio;
    const accent = this._accentHex();

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Background obsidian gradient
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.46, 10, w * 0.5, h * 0.5, w * 0.62);
    bg.addColorStop(0, '#14171f');
    bg.addColorStop(1, '#06070a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cosY = Math.cos(this.rotY);
    const sinY = Math.sin(this.rotY);
    const cosX = Math.cos(this.rotX);
    const sinX = Math.sin(this.rotX);
    const fov = Math.min(w, h * 1.85) * 0.96;
    const camDist = 3.85;
    const cx = w * 0.5;
    const cy = h * 0.52;

    const proj = (x, y, z) => this._project(x, y, z, cosY, sinY, cosX, sinX, fov, camDist, cx, cy);

    // Chamber dimensions
    const bx = 1.48;
    const by = 0.84;
    const bz = 1.18;

    // Subtle back-wall acoustic diffuser ribs
    ctx.strokeStyle = 'rgba(238, 240, 243, 0.08)';
    ctx.lineWidth = 1;
    for (let i = -3; i <= 3; i += 1) {
      const rx = (i / 3) * (bx - 0.14);
      this._drawSegment(ctx, proj(rx, -by, -bz), proj(rx, by, -bz));
    }
    for (let j = -2; j <= 2; j += 1) {
      const ry = (j / 2) * (by - 0.12);
      this._drawSegment(ctx, proj(-bx, ry, -bz), proj(bx, ry, -bz));
    }

    // Side floor rails
    ctx.strokeStyle = 'rgba(238, 240, 243, 0.07)';
    for (let k = -2; k <= 2; k += 1) {
      const rz = (k / 2) * bz;
      this._drawSegment(ctx, proj(-bx, -by, rz), proj(bx, -by, rz));
    }

    // Rear concentric acoustic transducer ring
    const ringPulse = 1 + Math.sin(this.phase * 2.1) * cfg.pulse * 0.28;
    const rings = [
      { r: 0.34 * ringPulse, alpha: 0.45, color: accent },
      { r: 0.54 + Math.sin(this.phase * 1.4) * cfg.pulse * 0.1, alpha: 0.24, color: '#eef0f3' }
    ];
    rings.forEach((ring) => {
      ctx.beginPath();
      const segs = 36;
      for (let s = 0; s <= segs; s += 1) {
        const ang = (s / segs) * Math.PI * 2;
        const p = proj(Math.cos(ang) * ring.r, Math.sin(ang) * ring.r, -bz + 0.02);
        if (s === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.strokeStyle = ring.color === accent ? this._hexToRgba(accent, ring.alpha) : 'rgba(238, 240, 243, ' + ring.alpha + ')';
      ctx.lineWidth = ring.color === accent ? 1.5 : 1;
      ctx.stroke();
    });

    // Wireframe outer acoustic chamber edges
    const corners = [
      proj(-bx, -by, -bz), proj(bx, -by, -bz), proj(bx, by, -bz), proj(-bx, by, -bz),
      proj(-bx, -by, bz), proj(bx, -by, bz), proj(bx, by, bz), proj(-bx, by, bz)
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    ctx.strokeStyle = 'rgba(238, 240, 243, 0.22)';
    ctx.lineWidth = 1.1;
    edges.forEach(([i, j]) => this._drawSegment(ctx, corners[i], corners[j]));

    // Pulsing corner brackets in accent finish color
    ctx.fillStyle = accent;
    corners.forEach((pt) => {
      ctx.fillRect(pt.sx - 1.6, pt.sy - 1.6, 3.2, 3.2);
    });

    // Real-time 3D harmonic wavefield mesh
    const cols = 19;
    const rows = 13;
    const grid = [];
    for (let r = 0; r < rows; r += 1) {
      const rzNorm = r / (rows - 1);
      const z = (rzNorm - 0.5) * 2 * (bz - 0.14);
      const rowPts = [];
      for (let c = 0; c < cols; c += 1) {
        const cxNorm = c / (cols - 1);
        const x = (cxNorm - 0.5) * 2 * (bx - 0.12);
        const dist = Math.hypot(x * 0.85, z);
        const edgeFade = Math.sin(cxNorm * Math.PI) * (0.42 + 0.58 * Math.sin(rzNorm * Math.PI));
        const carrier = Math.sin(x * cfg.freqX + this.phase * 1.45) * Math.cos(z * cfg.freqZ - this.phase * 1.05);
        const overtone = Math.sin(dist * 4.4 - this.phase * 2.2) * cfg.harmonic;
        const slope = (cxNorm - 0.5) * cfg.tilt;
        const y = -0.14 + (carrier * 0.72 + overtone) * cfg.amp * edgeFade + slope * 0.45;
        rowPts.push({ p: proj(x, y, z), ampNorm: Math.min(1, Math.max(0, 0.5 + (y + 0.14) * 1.9)) });
      }
      grid.push(rowPts);
    }

    // Longitudinal mesh lines (Z-axis)
    ctx.lineWidth = 0.85;
    for (let c = 0; c < cols; c += 1) {
      const edgeWeight = Math.sin((c / (cols - 1)) * Math.PI);
      ctx.strokeStyle = this._hexToRgba(accent, 0.16 + edgeWeight * 0.24);
      ctx.beginPath();
      for (let r = 0; r < rows; r += 1) {
        const pt = grid[r][c].p;
        if (r === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.stroke();
    }

    // Transverse wave ribbons (X-axis) with back-to-front depth alpha
    for (let r = 0; r < rows; r += 1) {
      const depthNorm = r / (rows - 1);
      const isCenter = r === Math.floor(rows / 2);
      ctx.beginPath();
      for (let c = 0; c < cols; c += 1) {
        const pt = grid[r][c].p;
        if (c === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.strokeStyle = isCenter
        ? '#eef0f3'
        : this._hexToRgba(accent, 0.22 + depthNorm * 0.62);
      ctx.lineWidth = isCenter ? 1.85 : 1.0 + depthNorm * 0.35;
      ctx.stroke();
    }

    // Peak crest dots along center axis
    const midRow = grid[Math.floor(rows / 2)];
    for (let c = 1; c < cols - 1; c += 2) {
      const node = midRow[c];
      const rad = 1.6 + node.ampNorm * 1.4;
      ctx.beginPath();
      ctx.arc(node.p.sx, node.p.sy, rad, 0, Math.PI * 2);
      ctx.fillStyle = node.ampNorm > 0.68 ? '#eef0f3' : accent;
      ctx.fill();
    }

    // Crisp corner telemetry readout
    const azDeg = Math.round(((this.rotY * 180) / Math.PI + 360) % 360);
    const elDeg = Math.round((this.rotX * 180) / Math.PI);
    ctx.fillStyle = 'rgba(238, 240, 243, 0.68)';
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('MODE ' + cfg.label + ' · AZM ' + azDeg + ' DEG · ELV ' + elDeg + ' DEG', 12, h - 11);

    ctx.fillStyle = accent;
    ctx.textAlign = 'right';
    ctx.fillText(this.paused ? 'HOLD' : 'LIVE 3D', w - 12, 18);
    ctx.textAlign = 'left';

    ctx.restore();
  }

  _setStatus(text, tone) {
    if (!this.statusNode) return;
    this.statusNode.textContent = text;
    this.statusNode.setAttribute('data-tone', tone || '');
  }

  _bindInquiryForm() {
    if (!this.form) return;
    this.form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const fd = new FormData(this.form);
      const name = String(fd.get('name') || '').trim();
      const email = String(fd.get('email') || '').trim();
      const message = String(fd.get('message') || '').trim();
      const website = String(fd.get('website') || '').trim();

      if (!this.form.checkValidity() || name.length < 2 || message.length < 10) {
        this.form.reportValidity();
        this._setStatus('Complete your name, a valid email, and a short audition note.', 'err');
        return;
      }

      if (this.submitBtn) this.submitBtn.disabled = true;
      this._setStatus('Transmitting audition inquiry...', '');

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 12000);

      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            concept: 'Monolith Audio',
            name,
            email,
            message: `[Voicing: ${this.activeKey}] ${message}`,
            website
          })
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          this._setStatus(payload.error || 'Delivery rejected. Email contact@originzero.art directly.', 'err');
          return;
        }
        this.form.reset();
        this._setStatus('Audition request logged. Showroom concierge responds within one business day.', 'ok');
      } catch (_err) {
        this._setStatus('Network unreachable. Please write to contact@originzero.art instead.', 'err');
      } finally {
        window.clearTimeout(timer);
        if (this.submitBtn) this.submitBtn.disabled = false;
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const stage = new AcousticStageController();
  stage.mount();
});
