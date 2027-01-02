'use strict';

// --- Corridor Telemetry Registry ---
const CORRIDOR_DATA = new Map([
  ['rtm-nyc', {
    vessel: 'MV Nordstar',
    nm: '3,380 nm',
    knots: '18.4 kn',
    cong: 'Low (0.4 d)',
    cutoff: 'Thu 18:00 UTC',
    ratePerTeu: 2400,
    days: 12,
    co2PerTeu: 1.4,
    from: { code: 'RTM', lat: 51.9, lon: 4.5 },
    to: { code: 'NYC', lat: 40.7, lon: -74.0 }
  }],
  ['ham-sin', {
    vessel: 'MV Baltic Line',
    nm: '8,410 nm',
    knots: '16.9 kn',
    cong: 'Moderate (1.1 d)',
    cutoff: 'Sat 12:00 UTC',
    ratePerTeu: 2950,
    days: 27,
    co2PerTeu: 2.9,
    from: { code: 'HAM', lat: 53.5, lon: 10.0 },
    to: { code: 'SIN', lat: 1.3, lon: 103.8 }
  }],
  ['cnd-dxb', {
    vessel: 'MV Blacksea Arc',
    nm: '3,890 nm',
    knots: '17.6 kn',
    cong: 'Low (0.3 d)',
    cutoff: 'Fri 20:00 UTC',
    ratePerTeu: 1850,
    days: 15,
    co2PerTeu: 1.8,
    from: { code: 'CND', lat: 44.2, lon: 28.6 },
    to: { code: 'DXB', lat: 25.3, lon: 55.3 }
  }]
]);

const EQUIP_FACTOR = new Map([
  ['dry', { cost: 1, co2: 1 }],
  ['hc', { cost: 1.12, co2: 1.08 }],
  ['reefer', { cost: 1.46, co2: 1.42 }]
]);

const TERM_SURCHARGE = new Map([
  ['FOB', 0],
  ['CIF', 190],
  ['DDP', 410]
]);

const GLOBE_LABEL_OFFSETS = new Map([
  ['HAM', { dx: 12, dy: -12, align: 'left' }],
  ['RTM', { dx: -16, dy: 14, align: 'right' }]
]);

// Simplified continental clusters (lat, lon) for zero-dependency wireframe globe
const LAND_CLUSTERS = [
  // North America
  [60, -135], [56, -120], [54, -102], [52, -84], [48, -70], [45, -122], [43, -108],
  [42, -94], [41, -80], [40, -74], [36, -118], [35, -102], [34, -86], [28, -98],
  [26, -82], [22, -102], [18, -92], [12, -84],
  // South America
  [6, -72], [2, -62], [-4, -74], [-6, -54], [-10, -42], [-15, -58], [-18, -46],
  [-24, -64], [-26, -50], [-34, -60], [-42, -68], [-50, -72],
  // Europe
  [64, 14], [60, 22], [58, -4], [54, 10], [52, 4], [50, 18], [48, 2], [46, 14],
  [44, 28], [42, -6], [40, 16], [40, 24], [56, 36], [50, 38],
  // Africa
  [34, -6], [33, 10], [31, 28], [24, 4], [22, 20], [20, 34], [14, -14], [12, 6],
  [10, 26], [8, 42], [2, 18], [0, 36], [-6, 16], [-10, 34], [-18, 22], [-22, 34],
  [-28, 20], [-33, 22],
  // Middle East & Asia
  [38, 36], [34, 46], [26, 44], [25, 55], [18, 48], [62, 62], [58, 86], [56, 114],
  [52, 134], [48, 66], [46, 90], [44, 112], [38, 124], [36, 76], [36, 102], [35, 138],
  [30, 88], [30, 116], [24, 72], [22, 92], [22, 114], [18, 78], [14, 102], [10, 78],
  [8, 100], [1, 104], [-4, 112], [-6, 126],
  // Australia
  [-16, 128], [-18, 142], [-24, 118], [-24, 136], [-28, 150], [-34, 122], [-34, 144]
];

let globeController = null;

// --- Real-Time 3D Rotating Earth Globe ---
class MaritimeGlobe3D {
  constructor(canvas, toggleBtn, onSelectCorridor) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.toggleBtn = toggleBtn;
    this.onSelectCorridor = onSelectCorridor;

    this.activeKey = 'rtm-nyc';
    this.lonRot = 0.62;
    this.latRot = 0.56;
    this.targetLon = 0.62;
    this.targetLat = 0.56;
    this.autoSpin = true;
    this.pulsePhase = 0;
    this.dragging = false;
    this.dragX = 0;
    this.dragY = 0;
    this.rafId = 0;
    this.hidden = document.visibilityState === 'hidden';
    this.reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.paused = this.reducedQuery.matches;
    this.viewW = 480;
    this.viewH = 320;
    this.dpr = 1;
    this.portScreens = [];
  }

  mount() {
    this._syncSize();
    this._bindControls();
    this._bindResize();
    this._focusCorridor(this.activeKey, false);
    this._draw();
    this._syncLoop();
  }

  setCorridor(key) {
    if (!CORRIDOR_DATA.has(key)) return;
    this.activeKey = key;
    this._focusCorridor(key, true);
    this._draw();
  }

  _degToVec(latDeg, lonDeg) {
    const lat = (latDeg * Math.PI) / 180;
    const lon = (lonDeg * Math.PI) / 180;
    const cosLat = Math.cos(lat);
    return {
      x: cosLat * Math.sin(lon),
      y: Math.sin(lat),
      z: cosLat * Math.cos(lon)
    };
  }

  _slerp(a, b, t) {
    const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
    const omega = Math.acos(dot);
    if (omega < 0.001) {
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t
      };
    }
    const sinO = Math.sin(omega);
    const k1 = Math.sin((1 - t) * omega) / sinO;
    const k2 = Math.sin(t * omega) / sinO;
    return {
      x: a.x * k1 + b.x * k2,
      y: a.y * k1 + b.y * k2,
      z: a.z * k1 + b.z * k2
    };
  }

  _focusCorridor(key, resumeEase) {
    const lane = CORRIDOR_DATA.get(key);
    if (!lane) return;
    const midLon = (lane.from.lon + lane.to.lon) * 0.5;
    const midLat = (lane.from.lat + lane.to.lat) * 0.5;
    this.targetLon = (-midLon * Math.PI) / 180;
    this.targetLat = Math.max(-0.85, Math.min(0.95, (midLat * Math.PI) / 180));
    if (!resumeEase || this.paused) {
      this.lonRot = this.targetLon;
      this.latRot = this.targetLat;
    }
    this.autoSpin = false;
    window.setTimeout(() => {
      if (!this.dragging) this.autoSpin = true;
    }, 3600);
  }

  _syncSize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(260, Math.round(rect.width || 480));
    const cssH = Math.max(180, Math.round(cssW * (320 / 480)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const tw = Math.round(cssW * dpr);
    const th = Math.round(cssH * dpr);
    if (this.canvas.width !== tw || this.canvas.height !== th || this.dpr !== dpr) {
      this.canvas.width = tw;
      this.canvas.height = th;
      this.viewW = cssW;
      this.viewH = cssH;
      this.dpr = dpr;
    }
  }

  _bindResize() {
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        this._syncSize();
        this._draw();
      });
      ro.observe(this.canvas);
    } else {
      window.addEventListener('resize', () => {
        this._syncSize();
        this._draw();
      });
    }
  }

  _updateToggleBtn() {
    if (!this.toggleBtn) return;
    this.toggleBtn.textContent = this.paused ? 'Play Globe' : 'Pause Globe';
    this.toggleBtn.setAttribute('aria-pressed', this.paused ? 'true' : 'false');
  }

  _bindControls() {
    this._updateToggleBtn();
    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', () => {
        this.paused = !this.paused;
        this._updateToggleBtn();
        this._syncLoop();
      });
    }

    if (typeof this.reducedQuery.addEventListener === 'function') {
      this.reducedQuery.addEventListener('change', (e) => {
        if (e.matches) {
          this.paused = true;
          this._updateToggleBtn();
          this._syncLoop();
        }
      });
    }

    document.addEventListener('visibilitychange', () => {
      this.hidden = document.visibilityState === 'hidden';
      this._syncLoop();
    });

    let moved = false;
    const endDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.canvas.classList.remove('is-dragging');
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.autoSpin = false;
      moved = false;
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
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
      this.targetLon += dx * 0.0085;
      this.targetLat = Math.max(-1.05, Math.min(1.05, this.targetLat + dy * 0.007));
      this.lonRot = this.targetLon;
      this.latRot = this.targetLat;
      if (this.paused || this.hidden) this._draw();
    });

    this.canvas.addEventListener('pointerup', (e) => {
      const wasClick = !moved;
      endDrag();
      if (wasClick) this._handlePortHit(e);
    });
    this.canvas.addEventListener('pointercancel', endDrag);
    this.canvas.addEventListener('pointerleave', endDrag);

    this.canvas.addEventListener('keydown', (e) => {
      let used = true;
      if (e.key === 'ArrowLeft') {
        this.autoSpin = false;
        this.targetLon -= 0.16;
      } else if (e.key === 'ArrowRight') {
        this.autoSpin = false;
        this.targetLon += 0.16;
      } else if (e.key === 'ArrowUp') {
        this.autoSpin = false;
        this.targetLat = Math.min(1.05, this.targetLat + 0.1);
      } else if (e.key === 'ArrowDown') {
        this.autoSpin = false;
        this.targetLat = Math.max(-1.05, this.targetLat - 0.1);
      } else {
        used = false;
      }
      if (used) {
        e.preventDefault();
        this.lonRot = this.targetLon;
        this.latRot = this.targetLat;
        this._draw();
      }
    });
  }

  _handlePortHit(event) {
    const rect = this.canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let best = null;
    let bestDist = 26;
    this.portScreens.forEach((entry) => {
      if (entry.z < -0.15) return;
      const d = Math.hypot(entry.sx - px, entry.sy - py);
      if (d < bestDist) {
        bestDist = d;
        best = entry;
      }
    });
    if (best && typeof this.onSelectCorridor === 'function') {
      this.onSelectCorridor(best.laneKey);
    }
  }

  _syncLoop() {
    if (this.paused || this.hidden) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this._draw();
      return;
    }
    if (!this.rafId) this._tick();
  }

  _tick() {
    this.rafId = requestAnimationFrame(() => {
      this.rafId = 0;
      if (this.paused || this.hidden) return;
      this.pulsePhase = (this.pulsePhase + 0.0085) % 1;
      if (this.autoSpin && !this.dragging) {
        this.targetLon += 0.0022;
      }
      this.lonRot += (this.targetLon - this.lonRot) * 0.1;
      this.latRot += (this.targetLat - this.latRot) * 0.1;
      this._draw();
      this._tick();
    });
  }

  _projectVec(vec, cosLon, sinLon, cosLat, sinLat, rad, cx, cy) {
    const x1 = vec.x * cosLon + vec.z * sinLon;
    const z1 = -vec.x * sinLon + vec.z * cosLon;
    const y2 = vec.y * cosLat - z1 * sinLat;
    const z2 = vec.y * sinLat + z1 * cosLat;
    const persp = 3.1 / (3.1 - z2 * 0.72);
    return {
      sx: cx + x1 * rad * persp,
      sy: cy - y2 * rad * persp,
      z: z2
    };
  }

  _draw() {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const cx = w * 0.5;
    const cy = h * 0.51;
    const rad = Math.min(w, h) * 0.39;

    const cosLon = Math.cos(this.lonRot);
    const sinLon = Math.sin(this.lonRot);
    const cosLat = Math.cos(this.latRot);
    const sinLat = Math.sin(this.latRot);
    const proj = (v) => this._projectVec(v, cosLon, sinLon, cosLat, sinLat, rad, cx, cy);

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Dark maritime radar background
    const bg = ctx.createRadialGradient(cx, cy, rad * 0.18, cx, cy, w * 0.68);
    bg.addColorStop(0, '#101824');
    bg.addColorStop(1, '#070b10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Atmospheric rim glow
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.015, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(228, 236, 244, 0.22)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Latitude wireframe parallels
    ctx.lineWidth = 0.7;
    for (let lat = -60; lat <= 60; lat += 30) {
      let prev = null;
      for (let lon = -180; lon <= 180; lon += 6) {
        const pt = proj(this._degToVec(lat, lon));
        if (prev) {
          ctx.beginPath();
          ctx.moveTo(prev.sx, prev.sy);
          ctx.lineTo(pt.sx, pt.sy);
          const avgZ = (prev.z + pt.z) * 0.5;
          ctx.strokeStyle = avgZ >= 0 ? 'rgba(139, 153, 168, 0.2)' : 'rgba(139, 153, 168, 0.06)';
          ctx.stroke();
        }
        prev = pt;
      }
    }

    // Longitude meridians
    for (let lon = -180; lon < 180; lon += 30) {
      let prev = null;
      for (let lat = -84; lat <= 84; lat += 6) {
        const pt = proj(this._degToVec(lat, lon));
        if (prev) {
          ctx.beginPath();
          ctx.moveTo(prev.sx, prev.sy);
          ctx.lineTo(pt.sx, pt.sy);
          const avgZ = (prev.z + pt.z) * 0.5;
          ctx.strokeStyle = avgZ >= 0 ? 'rgba(139, 153, 168, 0.18)' : 'rgba(139, 153, 168, 0.05)';
          ctx.stroke();
        }
        prev = pt;
      }
    }

    // Subtle continent clusters
    LAND_CLUSTERS.forEach(([lat, lon]) => {
      const pt = proj(this._degToVec(lat, lon));
      const front = pt.z >= 0;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, front ? 2.2 : 1.15, 0, Math.PI * 2);
      ctx.fillStyle = front ? 'rgba(16, 185, 129, 0.42)' : 'rgba(139, 153, 168, 0.14)';
      ctx.fill();
    });

    // Great-circle shipping arcs
    this.portScreens = [];
    CORRIDOR_DATA.forEach((lane, key) => {
      const active = key === this.activeKey;
      const vA = this._degToVec(lane.from.lat, lane.from.lon);
      const vB = this._degToVec(lane.to.lat, lane.to.lon);
      const liftMax = active ? 0.24 : 0.13;
      const steps = 40;

      let prev = null;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const pUnit = this._slerp(vA, vB, t);
        const lift = 1 + Math.sin(t * Math.PI) * liftMax;
        const pt = proj({ x: pUnit.x * lift, y: pUnit.y * lift, z: pUnit.z * lift });
        if (prev) {
          ctx.beginPath();
          ctx.moveTo(prev.sx, prev.sy);
          ctx.lineTo(pt.sx, pt.sy);
          const front = (prev.z + pt.z) * 0.5 >= -0.05;
          if (active) {
            ctx.strokeStyle = front ? '#f59e0b' : 'rgba(245, 158, 11, 0.3)';
            ctx.lineWidth = front ? 2.5 : 1.15;
          } else {
            ctx.strokeStyle = front ? 'rgba(16, 185, 129, 0.52)' : 'rgba(16, 185, 129, 0.14)';
            ctx.lineWidth = 1.1;
          }
          ctx.stroke();
        }
        prev = pt;
      }

      // Live vessel pulse traveling active corridor
      if (active) {
        const pUnit = this._slerp(vA, vB, this.pulsePhase);
        const lift = 1 + Math.sin(this.pulsePhase * Math.PI) * liftMax;
        const beacon = proj({ x: pUnit.x * lift, y: pUnit.y * lift, z: pUnit.z * lift });
        if (beacon.z >= -0.08) {
          ctx.beginPath();
          ctx.arc(beacon.sx, beacon.sy, 6.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(beacon.sx, beacon.sy, 2.7, 0, Math.PI * 2);
          ctx.fillStyle = '#fff3d6';
          ctx.fill();
        }
      }

      // Endpoint nodes & labels
      [lane.from, lane.to].forEach((port) => {
        const p = proj(this._degToVec(port.lat, port.lon));
        this.portScreens.push({ laneKey: key, sx: p.sx, sy: p.sy, z: p.z });
        if (p.z < -0.08) return;

        ctx.beginPath();
        ctx.arc(p.sx, p.sy, active ? 5.8 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = active ? 'rgba(245, 158, 11, 0.26)' : 'rgba(16, 185, 129, 0.2)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.sx, p.sy, active ? 2.8 : 2, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#f59e0b' : '#10b981';
        ctx.fill();

        ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = active ? '#fef3c7' : '#cbd5e1';
        const labelOffset = GLOBE_LABEL_OFFSETS.get(port.code) || { dx: 6, dy: -5, align: 'left' };
        ctx.textAlign = labelOffset.align;
        ctx.fillText(port.code, p.sx + labelOffset.dx, p.sy + labelOffset.dy);
        ctx.textAlign = 'left';
      });
    });

    // Top-left active arc readout
    const cur = CORRIDOR_DATA.get(this.activeKey);
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(cur ? 'ARC ' + cur.from.code + ' -> ' + cur.to.code + ' · ' + cur.nm : 'ARC', 12, 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(228, 236, 244, 0.65)';
    ctx.fillText(this.paused ? 'PAUSED' : 'ORBIT LIVE', w - 12, h - 10);
    ctx.textAlign = 'left';

    ctx.restore();
  }
}

// --- UTC Clock Helper ---
function paintUtcClock() {
  const el = document.getElementById('utc-clock');
  if (!el) return;
  const now = new Date();
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  el.textContent = 'UTC ' + hh + ':' + mm;
}

// --- Interactive SVG + 3D Globe Corridor Selection ---
function activateCorridor(key) {
  const data = CORRIDOR_DATA.get(key);
  if (!data) return;

  document.querySelectorAll('.lane-tab').forEach((btn) => {
    const active = btn.getAttribute('data-lane-key') === key;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  document.querySelectorAll('.lane-arc').forEach((arc) => {
    arc.classList.toggle('is-selected', arc.getAttribute('data-arc') === key);
  });

  if (globeController) {
    globeController.setCorridor(key);
  }

  const laneSel = document.getElementById('est-lane');
  if (laneSel && laneSel.value !== key) {
    laneSel.value = key;
    recomputeLaneQuote();
  }

  const bindings = [
    ['tel-vessel', data.vessel],
    ['tel-nm', data.nm],
    ['tel-knots', data.knots],
    ['tel-cong', data.cong],
    ['tel-cutoff', data.cutoff]
  ];
  bindings.forEach(([id, val]) => {
    const node = document.getElementById(id);
    if (node) node.textContent = val;
  });
}

// --- Live TEU / CO2 Estimator ---
function recomputeLaneQuote() {
  const laneKey = (document.getElementById('est-lane') || {}).value || 'rtm-nyc';
  const teu = Number((document.getElementById('est-teu') || {}).value || 2);
  const equipKey = (document.getElementById('est-equip') || {}).value || 'dry';
  const termKey = (document.getElementById('est-term') || {}).value || 'FOB';
  const fuelKey = (document.getElementById('est-fuel') || {}).value || 'vlsfo';

  const lane = CORRIDOR_DATA.get(laneKey) || CORRIDOR_DATA.get('rtm-nyc');
  const eq = EQUIP_FACTOR.get(equipKey) || EQUIP_FACTOR.get('dry');
  const termFee = TERM_SURCHARGE.get(termKey) || 0;
  const fuelCo2 = fuelKey === 'lng' ? 0.78 : 1;

  const perTeu = Math.round(lane.ratePerTeu * eq.cost + termFee);
  const grandTotal = perTeu * teu;
  const totalCo2 = (lane.co2PerTeu * teu * eq.co2 * fuelCo2).toFixed(1);

  const label = document.getElementById('teu-label');
  if (label) label.textContent = teu + ' TEU';

  const setOut = (id, text) => {
    const target = document.getElementById(id);
    if (target) target.textContent = text;
  };

  setOut('ro-total', '$' + grandTotal.toLocaleString('en-US'));
  setOut('ro-per-teu', '$' + perTeu.toLocaleString('en-US'));
  setOut('ro-days', lane.days + ' days');
  setOut('ro-co2', totalCo2 + ' t');
}

// --- Sortable Vessel Schedule ---
function initSailingSort() {
  const tbody = document.getElementById('berth-tbody');
  const thList = Array.from(document.querySelectorAll('#berth-table thead th'));
  if (!tbody || !thList.length) return;

  let activeCol = 3;
  let direction = 'asc';

  thList.forEach((th, colIdx) => {
    const trigger = th.querySelector('.sort-head');
    if (!trigger) return;
    trigger.addEventListener('click', () => {
      const numeric = trigger.getAttribute('data-kind') === 'num';
      if (activeCol === colIdx) {
        direction = direction === 'asc' ? 'desc' : 'asc';
      } else {
        activeCol = colIdx;
        direction = 'asc';
      }

      thList.forEach((cell) => cell.setAttribute('aria-sort', 'none'));
      th.setAttribute('aria-sort', direction === 'asc' ? 'ascending' : 'descending');

      const sortedRows = Array.from(tbody.querySelectorAll('tr')).sort((rowA, rowB) => {
        const aCell = rowA.children[colIdx];
        const bCell = rowB.children[colIdx];
        if (numeric) {
          const diff = Number(aCell.getAttribute('data-num') || 0) - Number(bCell.getAttribute('data-num') || 0);
          return direction === 'asc' ? diff : -diff;
        }
        const cmp = aCell.textContent.trim().localeCompare(bCell.textContent.trim());
        return direction === 'asc' ? cmp : -cmp;
      });

      const batch = document.createDocumentFragment();
      sortedRows.forEach((tr) => batch.appendChild(tr));
      tbody.replaceChildren(batch);
    });
  });
}

// --- Charter Dispatch Submission ---
async function dispatchCharterRequest(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const status = document.getElementById('ch-status');
  const btn = document.getElementById('ch-submit');

  const name = ((document.getElementById('ch-name') || {}).value || '').trim();
  const email = ((document.getElementById('ch-email') || {}).value || '').trim();
  const message = ((document.getElementById('ch-msg') || {}).value || '').trim();
  const website = ((document.getElementById('ops-website') || {}).value || '').trim();

  if (!form.checkValidity() || !name || !email || message.length < 10) {
    form.reportValidity();
    if (status) {
      status.setAttribute('data-level', 'err');
      status.textContent = 'Complete contact, operations email, and shipment brief.';
    }
    return;
  }

  if (btn) btn.disabled = true;
  if (status) {
    status.removeAttribute('data-level');
    status.textContent = 'Routing charter request to dispatch...';
  }

  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        concept: 'Meridian Logistics',
        name,
        email,
        message,
        website
      })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (status) {
        status.setAttribute('data-level', 'err');
        status.textContent = body.error || 'Dispatch rejected. Use contact@originzero.art.';
      }
      return;
    }
    form.reset();
    if (status) {
      status.setAttribute('data-level', 'ok');
      status.textContent = 'Charter RFQ logged. Dispatch desk responds with vessel options.';
    }
  } catch (_err) {
    if (status) {
      status.setAttribute('data-level', 'err');
      status.textContent = 'Telemetry offline. Email contact@originzero.art directly.';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

// --- Bootstrap ---
function bootCommandDeck() {
  paintUtcClock();
  window.setInterval(paintUtcClock, 60000);

  const globeCanvas = document.getElementById('earth-globe');
  const globeToggle = document.getElementById('globe-motion-btn');
  if (globeCanvas) {
    globeController = new MaritimeGlobe3D(globeCanvas, globeToggle, activateCorridor);
    globeController.mount();
  }

  document.querySelectorAll('.lane-tab').forEach((btn) => {
    btn.addEventListener('click', () => activateCorridor(btn.getAttribute('data-lane-key')));
  });

  document.querySelectorAll('.lane-arc').forEach((arc) => {
    arc.addEventListener('click', () => activateCorridor(arc.getAttribute('data-arc')));
  });

  ['est-lane', 'est-teu', 'est-equip', 'est-term', 'est-fuel'].forEach((id) => {
    const node = document.getElementById(id);
    if (!node) return;
    node.addEventListener('input', recomputeLaneQuote);
    node.addEventListener('change', () => {
      if (id === 'est-lane') activateCorridor(node.value);
      recomputeLaneQuote();
    });
  });

  initSailingSort();
  recomputeLaneQuote();

  const charterForm = document.getElementById('charter-form');
  if (charterForm) {
    charterForm.addEventListener('submit', dispatchCharterRequest);
  }
}

window.addEventListener('DOMContentLoaded', bootCommandDeck);
