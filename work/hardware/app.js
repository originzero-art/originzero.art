(() => {
  'use strict';

  const SVG_URI = 'http://www.w3.org/2000/svg';

  const OPTIC_CLASSES = {
    dr8: { label: '800G-DR8', band: '1310 nm O-band', maxDb: 3.0, defaultKm: 0.5, typDbKm: 0.35, wcDbKm: 0.40 },
    fr4: { label: '800G-2xFR4', band: '1310 nm O-band', maxDb: 4.0, defaultKm: 2.0, typDbKm: 0.35, wcDbKm: 0.40 },
    lr4: { label: '800G-2xLR4', band: '1310 nm O-band', maxDb: 6.3, defaultKm: 8.0, typDbKm: 0.35, wcDbKm: 0.40 },
    zr: { label: '800G-ZR DWDM', band: '1550 nm C-band', maxDb: 22.0, defaultKm: 60.0, typDbKm: 0.20, wcDbKm: 0.23 }
  };

  const MEMORY_TIERS = [
    {
      id: 'l1',
      label: 'L1d Cache',
      latNs: 1.0,
      latTxt: '1.0 ns',
      bwGbs: 256,
      bwTxt: '256 GB/s',
      detail: '4 cycles @ 4 GHz · 64 B MESI coherent line · private per core'
    },
    {
      id: 'l2',
      label: 'L2 Cache',
      latNs: 4.0,
      latTxt: '4.0 ns',
      bwGbs: 128,
      bwTxt: '128 GB/s',
      detail: '~14 cycles · private unified slice · victim / write-back'
    },
    {
      id: 'l3',
      label: 'L3 / LLC Slice',
      latNs: 15.0,
      latTxt: '15 ns',
      bwGbs: 64,
      bwTxt: '64 GB/s',
      detail: '12-20 ns · shared mesh/ring · coherence directory lookup'
    },
    {
      id: 'hbm',
      label: 'HBM3e (GPU Pkg)',
      latNs: 110.0,
      latTxt: '~110 ns',
      bwGbs: 4800,
      bwTxt: '4.8 TB/s (H200)',
      detail: '4.8 TB/s (H200) / 8.0 TB/s (B200) · 1024-bit silicon interposer stacks · AI tensor feed'
    },
    {
      id: 'dram',
      label: 'Local DDR5 DRAM',
      latNs: 78.0,
      latTxt: '78 ns',
      bwGbs: 460,
      bwTxt: '460 GB/s',
      detail: '12-channel socket aggregate · ECC SECDED protected'
    },
    {
      id: 'numa',
      label: 'Remote NUMA (1-hop)',
      latNs: 145.0,
      latTxt: '145 ns',
      bwGbs: 180,
      bwTxt: '180 GB/s',
      detail: 'Cross-socket UPI/xGMI hop · ~1.8x local DRAM cliff'
    },
    {
      id: 'cxl',
      label: 'CXL 3.0 Pooled',
      latNs: 215.0,
      latTxt: '215 ns',
      bwGbs: 121,
      bwTxt: '121 GB/s (unidir)',
      detail: 'PCIe Gen6 PAM4 FLIT-layer x16 unidirectional practical · switch hop'
    },
    {
      id: 'nvme',
      label: 'NVMe Gen5 SSD',
      latNs: 75000.0,
      latTxt: '75 us',
      bwGbs: 14,
      bwTxt: '14 GB/s',
      detail: 'Block I/O queue depth · ~1,000x DRAM latency cliff'
    }
  ];

  // Immutable-style state snapshot + reducer
  const initialState = Object.freeze({
    opticKey: 'fr4',
    km: 2.0,
    splices: 4,
    connectors: 4,
    worstCase: true,
    chartMode: 'lat',
    selectedTierId: 'l1'
  });

  function reduce(state, action) {
    switch (action.type) {
      case 'SET_OPTIC':
        return { ...state, opticKey: action.key, km: OPTIC_CLASSES[action.key].defaultKm };
      case 'SET_PARAMS':
        return { ...state, ...action.patch };
      case 'SET_CHART':
        return { ...state, chartMode: action.mode };
      case 'SELECT_TIER':
        return { ...state, selectedTierId: action.id };
      default:
        return state;
    }
  }

  function svgNode(tag, attrs) {
    const el = document.createElementNS(SVG_URI, tag);
    Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
    return el;
  }

  function renderOpticalSvg(svg, fiberLoss, spliceLoss, connLoss, maxDb) {
    const total = fiberLoss + spliceLoss + connLoss;
    const scaleMax = Math.max(maxDb * 1.25, total * 1.08, 4);
    const trackX = 14;
    const trackW = 512;
    const y = 26;
    const h = 24;

    const toW = (db) => Math.max(0, Math.round((db / scaleMax) * trackW));
    const wF = toW(fiberLoss);
    const wS = toW(spliceLoss);
    const wC = toW(connLoss);
    const specX = trackX + Math.min(trackW, toW(maxDb));

    const t = svgNode('title', { id: 'hw-lsvg-t' });
    t.textContent = '800G Optical Link Insertion Loss Gauge';
    const d = svgNode('desc', { id: 'hw-lsvg-d' });
    d.textContent = `Total loss ${total.toFixed(2)} dB compared to ${maxDb.toFixed(2)} dB transceiver budget.`;

    const lblSpec = svgNode('text', { x: specX, y: 17, 'text-anchor': 'middle', class: 'hw-svg-lbl' });
    lblSpec.textContent = `SPEC ${maxDb.toFixed(1)} dB`;

    const lblFoot = svgNode('text', { x: trackX, y: 74, class: 'hw-svg-lbl' });
    lblFoot.textContent = `Fiber: ${fiberLoss.toFixed(2)} dB  ·  Splices: ${spliceLoss.toFixed(2)} dB  ·  Connectors: ${connLoss.toFixed(2)} dB  ·  Total: ${total.toFixed(2)} dB`;

    svg.replaceChildren(
      t,
      d,
      svgNode('rect', { x: trackX, y, width: trackW, height: h, class: 'hw-bar-track' }),
      svgNode('rect', { x: trackX, y, width: wF, height: h, class: 'hw-bar-fiber' }),
      svgNode('rect', { x: trackX + wF, y, width: wS, height: h, class: 'hw-bar-splice' }),
      svgNode('rect', { x: trackX + wF + wS, y, width: wC, height: h, class: 'hw-bar-conn' }),
      svgNode('line', { x1: specX, y1: 20, x2: specX, y2: 56, class: 'hw-bar-spec' }),
      lblSpec,
      lblFoot
    );
  }

  function renderOptical(state) {
    const spec = OPTIC_CLASSES[state.opticKey];
    const atten = state.worstCase ? spec.wcDbKm : spec.typDbKm;
    const fiberLoss = state.km * atten;
    const spliceLoss = state.splices * 0.10;
    const connLoss = state.connectors * 0.50;
    const total = fiberLoss + spliceLoss + connLoss;
    const margin = spec.maxDb - total;

    const wcLabel = document.getElementById('hw-wc-label');
    if (wcLabel) {
      wcLabel.textContent = `Use worst-case ${spec.band} attenuation (${spec.wcDbKm.toFixed(2)} dB/km vs ${spec.typDbKm.toFixed(2)} dB/km typical)`;
    }

    document.getElementById('hw-in-km').value = String(state.km);
    document.getElementById('hw-val-km').textContent = `${state.km.toFixed(1)} km`;
    document.getElementById('hw-val-sp').textContent = String(state.splices);
    document.getElementById('hw-val-cn').textContent = String(state.connectors);

    document.getElementById('hw-loss-fiber').textContent = `${fiberLoss.toFixed(2)} dB`;
    document.getElementById('hw-loss-splice').textContent = `${spliceLoss.toFixed(2)} dB`;
    document.getElementById('hw-loss-conn').textContent = `${connLoss.toFixed(2)} dB`;
    document.getElementById('hw-loss-total').textContent = `${total.toFixed(2)} dB`;
    document.getElementById('hw-loss-spec').textContent = `${spec.maxDb.toFixed(2)} dB`;
    document.getElementById('hw-loss-margin').textContent = `${margin >= 0 ? '+' : ''}${margin.toFixed(2)} dB`;

    const banner = document.getElementById('hw-budget-banner');
    const status = document.getElementById('hw-budget-status');
    const note = document.getElementById('hw-budget-note');

    banner.classList.remove('hw-banner-warn', 'hw-banner-fail');
    if (margin < 0) {
      banner.classList.add('hw-banner-fail');
      status.textContent = 'FAIL · OVER BUDGET';
      note.textContent = `Exceeds ${spec.label} limit by ${Math.abs(margin).toFixed(2)} dB. Pre-FEC BER will surge past 2.4e-4 KP4 recovery; upgrade optic class or reduce connectors.`;
    } else if (margin < 1.0) {
      banner.classList.add('hw-banner-warn');
      status.textContent = 'PASS (LOW MARGIN)';
      note.textContent = `Passes passive IL with ${margin.toFixed(2)} dB spare headroom for splice aging, dirty ferrules, or TDECQ/dBm budget variations. Aim for >= 1.5 dB margin.`;
    } else {
      status.textContent = 'PASS';
      note.textContent = `Healthy ${margin.toFixed(2)} dB passive IL margin inside ${spec.label} (${spec.band}) channel spec. Verify Rx sensitivity (dBm) and TDECQ separately.`;
    }

    renderOpticalSvg(document.getElementById('hw-loss-svg'), fiberLoss, spliceLoss, connLoss, spec.maxDb);
  }

  function renderStaircase(state, dispatch) {
    const container = document.getElementById('hw-bars');
    const isLat = state.chartMode === 'lat';
    const maxLogLat = Math.log10(100000);
    const maxBw = 4800;

    const rows = MEMORY_TIERS.map((tier) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = tier.id === state.selectedTierId ? 'hw-barrow hw-barrow-sel' : 'hw-barrow';
      btn.addEventListener('click', () => dispatch({ type: 'SELECT_TIER', id: tier.id }));

      const name = document.createElement('span');
      name.textContent = tier.label;

      const track = document.createElement('div');
      track.className = 'hw-track';

      const pct = isLat
        ? Math.max(4, Math.min(100, ((Math.log10(tier.latNs) + 0.2) / (maxLogLat + 0.2)) * 100))
        : Math.max(3, Math.min(100, (tier.bwGbs / maxBw) * 100));

      const barSvg = svgNode('svg', { viewBox: '0 0 100 12', preserveAspectRatio: 'none', class: 'hw-svg' });
      barSvg.appendChild(svgNode('rect', { x: 0, y: 0, width: pct.toFixed(1), height: 12, class: 'hw-bar-fiber' }));
      track.appendChild(barSvg);

      const val = document.createElement('span');
      val.className = 'hw-val-cell';
      val.textContent = isLat ? tier.latTxt : tier.bwTxt;

      btn.append(name, track, val);
      return btn;
    });

    container.replaceChildren(...rows);

    const active = MEMORY_TIERS.find((t) => t.id === state.selectedTierId) || MEMORY_TIERS[0];
    document.getElementById('hw-td-name').textContent = active.label;
    document.getElementById('hw-td-meta').textContent = `${active.latTxt} · ${active.bwTxt} · ${active.detail}`;
  }

  function wireBriefForm() {
    const form = document.getElementById('hw-contact-form');
    const out = document.getElementById('hw-form-status');
    if (!form || !out) return;

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      out.className = 'hw-status';

      if (form.elements.website?.value?.trim()) {
        out.textContent = 'Brief captured.';
        out.classList.add('hw-ok');
        form.reset();
        return;
      }

      if (!form.checkValidity()) {
        form.reportValidity();
        out.textContent = 'Please provide name, valid email, and hardware scope.';
        out.classList.add('hw-err');
        return;
      }

      out.textContent = 'Dispatching hardware brief...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.elements.name.value.trim(),
            email: form.elements.email.value.trim(),
            message: form.elements.message.value.trim(),
            concept: 'Hardware · Silicon & Optics',
            website: ''
          })
        });
        if (!res.ok) throw new Error('status');
        out.textContent = 'Brief received. Response within one business day under Mutual NDA.';
        out.classList.add('hw-ok');
        form.reset();
      } catch {
        out.textContent = 'Unable to reach /api/contact in preview. Write to contact@originzero.art.';
        out.classList.add('hw-err');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    let state = { ...initialState };
    const dispatch = (action) => {
      state = reduce(state, action);
      renderOptical(state);
      renderStaircase(state, dispatch);
    };

    const sel = document.getElementById('hw-optic-class');
    const km = document.getElementById('hw-in-km');
    const sp = document.getElementById('hw-in-sp');
    const cn = document.getElementById('hw-in-cn');
    const wc = document.getElementById('hw-in-wc');
    const bLat = document.getElementById('hw-btn-lat');
    const bBw = document.getElementById('hw-btn-bw');

    sel.addEventListener('change', () => dispatch({ type: 'SET_OPTIC', key: sel.value }));
    km.addEventListener('input', () => dispatch({ type: 'SET_PARAMS', patch: { km: Number(km.value) } }));
    sp.addEventListener('input', () => dispatch({ type: 'SET_PARAMS', patch: { splices: Number(sp.value) } }));
    cn.addEventListener('input', () => dispatch({ type: 'SET_PARAMS', patch: { connectors: Number(cn.value) } }));
    wc.addEventListener('change', () => dispatch({ type: 'SET_PARAMS', patch: { worstCase: wc.checked } }));

    bLat.addEventListener('click', () => {
      bLat.classList.add('hw-tab-on');
      bBw.classList.remove('hw-tab-on');
      bLat.setAttribute('aria-pressed', 'true');
      bBw.setAttribute('aria-pressed', 'false');
      dispatch({ type: 'SET_CHART', mode: 'lat' });
    });

    bBw.addEventListener('click', () => {
      bBw.classList.add('hw-tab-on');
      bLat.classList.remove('hw-tab-on');
      bBw.setAttribute('aria-pressed', 'true');
      bLat.setAttribute('aria-pressed', 'false');
      dispatch({ type: 'SET_CHART', mode: 'bw' });
    });

    renderOptical(state);
    renderStaircase(state, dispatch);
    wireBriefForm();

    document.querySelectorAll('.hw-die-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.hw-die');
        if (!card) return;
        const tilted = card.classList.toggle('hw-die-tilted');
        btn.setAttribute('aria-pressed', String(tilted));
        btn.textContent = tilted ? 'Flat' : 'Tilt';
      });
    });
  });
})();
