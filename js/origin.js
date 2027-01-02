/* originZero.Art · Real-Time 3D Perspective Stage, Dynamic Counts & Live Contact Form */
(function () {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pills = Array.from(document.querySelectorAll('.filter-pill'));
  const cards = Array.from(document.querySelectorAll('.demo-card'));
  const statusEl = document.getElementById('filter-status');
  const statCountEl = document.getElementById('stat-concept-count');

  function matchesFilter(card, key) {
    if (key === 'all') return true;
    const grp = card.getAttribute('data-group') || '';
    const tone = card.getAttribute('data-tone') || '';
    const feat = card.getAttribute('data-feature') || '';
    return grp === key || tone === key || feat === key;
  }

  function hydrateCounts() {
    if (statCountEl) {
      statCountEl.textContent = String(cards.length);
    }
    pills.forEach(function (pill) {
      const baseLabel = pill.getAttribute('data-label');
      if (!baseLabel) return;
      const key = pill.getAttribute('data-filter') || 'all';
      let count = 0;
      cards.forEach(function (card) {
        if (matchesFilter(card, key)) count += 1;
      });
      pill.textContent = baseLabel + ' (' + count + ')';
    });
  }

  function applyFilter(key) {
    let shown = 0;
    cards.forEach(function (card) {
      const match = matchesFilter(card, key);
      card.hidden = !match;
      if (match) shown += 1;
    });
    if (statusEl) {
      const suffix = key === 'all' ? '.' : ' (' + key + ').';
      statusEl.textContent = 'Showing ' + shown + ' of ' + cards.length + ' AI-generated Art concept models' + suffix;
    }
  }

  hydrateCounts();
  applyFilter('all');

  pills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      const key = pill.getAttribute('data-filter') || 'all';
      pills.forEach(function (p) {
        const active = p === pill;
        p.classList.toggle('is-active', active);
        p.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (typeof document.startViewTransition === 'function' && !reducedMotion.matches) {
        document.startViewTransition(function () { applyFilter(key); });
      } else {
        applyFilter(key);
      }
    });
  });

  // Zero-dependency 3D Architectural Polyhedron + 10-Layer Orbital Ring Engine
  const canvas = document.getElementById('hub-3d-stage');
  const toggleBtn = document.getElementById('hub-motion-toggle');
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    let paused = reducedMotion.matches;
    let rafId = 0;
    let yaw = 0.55;
    let pitch = 0.34;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    // 10-layer originZero architectural cube-octahedron vertices & edges
    const verts = [];
    const edges = [];
    const rings = 5;
    const segs = 18;
    for (let r = 0; r < rings; r += 1) {
      const y = (r - 2) * 0.44;
      const rad = r === 2 ? 1.18 : (r === 1 || r === 3 ? 0.98 : 0.62);
      for (let s = 0; s < segs; s += 1) {
        const a = (s / segs) * Math.PI * 2;
        verts.push([Math.cos(a) * rad, y, Math.sin(a) * rad, r]);
        const cur = r * segs + s;
        edges.push([cur, r * segs + ((s + 1) % segs), r === 2]);
        if (r < rings - 1 && s % 3 === 0) {
          edges.push([cur, (r + 1) * segs + s, false]);
        }
      }
    }

    // Inner unit originZero cube
    const cOff = verts.length;
    const cs = 0.34;
    for (let xi = -1; xi <= 1; xi += 2) {
      for (let yi = -1; yi <= 1; yi += 2) {
        for (let zi = -1; zi <= 1; zi += 2) {
          verts.push([xi * cs, yi * cs, zi * cs, -1]);
        }
      }
    }
    const cubePairs = [
      [0, 1], [2, 3], [4, 5], [6, 7],
      [0, 2], [1, 3], [4, 6], [5, 7],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    cubePairs.forEach(function (pair) {
      edges.push([cOff + pair[0], cOff + pair[1], true]);
    });

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(220, Math.round(w * 0.8125));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFrame(w, h);
    }

    function project(v, w, h) {
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const x1 = v[0] * cy - v[2] * sy;
      const z1 = v[0] * sy + v[2] * cy;
      const y2 = v[1] * cp - z1 * sp;
      const z2 = v[1] * sp + z1 * cp + 4.4;
      const fov = Math.min(w, h) * 0.92;
      const scale = fov / z2;
      return [w * 0.5 + x1 * scale, h * 0.48 + y2 * scale, z2];
    }

    function drawFrame(w, h) {
      ctx.clearRect(0, 0, w, h);

      // Vertical spine line
      ctx.strokeStyle = 'rgba(214, 179, 106, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.1);
      ctx.lineTo(w * 0.5, h * 0.88);
      ctx.stroke();

      const proj = verts.map(function (v) { return project(v, w, h); });

      edges.forEach(function (e) {
        const a = proj[e[0]];
        const b = proj[e[1]];
        const depth = Math.max(0.16, Math.min(0.95, 1.4 - (a[2] + b[2]) * 0.12));
        ctx.strokeStyle = e[2]
          ? 'rgba(214, 179, 106, ' + (depth * 0.72).toFixed(2) + ')'
          : 'rgba(188, 196, 210, ' + (depth * 0.34).toFixed(2) + ')';
        ctx.lineWidth = e[2] ? 1.25 : 0.85;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      });

      proj.forEach(function (p, idx) {
        const v = verts[idx];
        const isCore = v[3] === -1;
        const isGold = v[3] === 2 || isCore;
        const alpha = Math.max(0.25, Math.min(0.95, 1.45 - p[2] * 0.16));
        ctx.fillStyle = isGold
          ? 'rgba(214, 179, 106, ' + alpha.toFixed(2) + ')'
          : 'rgba(244, 244, 246, ' + (alpha * 0.72).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(p[0], p[1], isCore ? 2.6 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    function tick() {
      rafId = 0;
      if (paused || document.hidden) return;
      yaw += dragging ? 0 : 0.0042;
      const rect = canvas.getBoundingClientRect();
      drawFrame(Math.max(260, Math.round(rect.width)), Math.max(220, Math.round(rect.width * 0.8125)));
      rafId = window.requestAnimationFrame(tick);
    }

    function syncButton() {
      if (!toggleBtn) return;
      toggleBtn.textContent = paused ? 'Play 3D' : 'Pause 3D';
      toggleBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    }

    if (toggleBtn) {
      syncButton();
      toggleBtn.addEventListener('click', function () {
        paused = !paused;
        syncButton();
        if (!paused && !rafId) {
          rafId = window.requestAnimationFrame(tick);
        }
      });
    }

    canvas.addEventListener('pointerdown', function (e) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.008;
      pitch = Math.max(-0.95, Math.min(0.95, pitch + (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
      if (paused) {
        const rect = canvas.getBoundingClientRect();
        drawFrame(Math.max(260, Math.round(rect.width)), Math.max(220, Math.round(rect.width * 0.8125)));
      }
    });
    canvas.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { yaw -= 0.14; }
      else if (e.key === 'ArrowRight') { yaw += 0.14; }
      else if (e.key === 'ArrowUp') { pitch = Math.max(-0.95, pitch - 0.1); }
      else if (e.key === 'ArrowDown') { pitch = Math.min(0.95, pitch + 0.1); }
      else { return; }
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      drawFrame(Math.max(260, Math.round(rect.width)), Math.max(220, Math.round(rect.width * 0.8125)));
    });
    window.addEventListener('pointerup', function () { dragging = false; });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !paused && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    });
    window.addEventListener('resize', resize);
    resize();
    if (!paused) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  // Live Contact Form -> POST /api/contact
  const form = document.getElementById('hub-contact-form');
  const formStatus = document.getElementById('hf-status');
  if (form && formStatus) {
    form.addEventListener('submit', async function (evt) {
      evt.preventDefault();
      const nameEl = document.getElementById('hf-name');
      const emailEl = document.getElementById('hf-email');
      const msgEl = document.getElementById('hf-message');
      const fd = new FormData(form);
      const nameVal = String(fd.get('name') || '').trim();
      const emailVal = String(fd.get('email') || '').trim();
      const msgVal = String(fd.get('message') || '').trim();
      const emailOk = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(emailVal);
      if (nameEl) nameEl.classList.toggle('is-invalid', !nameVal);
      if (emailEl) emailEl.classList.toggle('is-invalid', !emailOk);
      if (msgEl) msgEl.classList.toggle('is-invalid', !msgVal);
      if (!nameVal || !emailOk || !msgVal) {
        formStatus.className = 'hf-status is-err';
        formStatus.textContent = 'Please complete your name, a valid email, and a short brief.';
        return;
      }
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      formStatus.className = 'hf-status';
      formStatus.textContent = 'Sending to contact@originzero.art...';

      const payload = {
        name: nameVal,
        email: emailVal,
        concept: String(fd.get('concept') || 'originZero.Art Portfolio Hub').trim(),
        message: msgVal,
        website: String(fd.get('website') || '').trim(),
      };

      try {
        const resp = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json().catch(function () { return {}; });
        if (!resp.ok) {
          throw new Error(data.error || 'Delivery failed.');
        }
        formStatus.className = 'hf-status is-ok';
        formStatus.textContent = 'Sent! Check your inbox for confirmation from contact@originzero.art.';
        form.reset();
      } catch (err) {
        formStatus.className = 'hf-status is-err';
        formStatus.textContent = (err && err.message ? err.message : 'Unable to send.') + ' Direct email: contact@originzero.art';
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }
})();
