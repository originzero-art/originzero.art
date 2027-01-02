(() => {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';

  const NODES = {
    public: { label: 'PublicClient', x: 30, y: 150, w: 120, h: 42, core: false },
    gw: { label: 'EdgeGateway', x: 200, y: 74, w: 122, h: 42, core: true },
    agent: { label: 'AIAgent', x: 200, y: 244, w: 122, h: 42, core: false },
    app: { label: 'InternalAPI', x: 382, y: 74, w: 122, h: 42, core: true },
    broker: { label: 'PolicyBroker', x: 382, y: 244, w: 122, h: 42, core: true },
    vault: { label: 'SecretVault', x: 562, y: 38, w: 122, h: 42, core: false },
    db: { label: 'PrimaryDB', x: 562, y: 146, w: 122, h: 42, core: false },
    kernel: { label: 'HostKernel', x: 562, y: 266, w: 122, h: 42, core: false }
  };

  const EDGE_CATALOG = [
    { id: 'e_pub_gw', from: 'public', to: 'gw', label: 'PublicClient -> EdgeGateway', proto: 'HTTPS/ECH', illegal: false, on: true },
    { id: 'e_gw_app', from: 'gw', to: 'app', label: 'EdgeGateway -> InternalAPI', proto: 'mTLS 1.3', illegal: false, on: true },
    { id: 'e_app_db', from: 'app', to: 'db', label: 'InternalAPI -> PrimaryDB', proto: 'TLS/SCRAM', illegal: false, on: true },
    { id: 'e_app_vlt', from: 'app', to: 'vault', label: 'InternalAPI -> SecretVault', proto: 'mTLS read', illegal: false, on: true },
    { id: 'e_agt_brk', from: 'agent', to: 'broker', label: 'AIAgent -> PolicyBroker', proto: 'gRPC/Cap', illegal: false, on: true },
    { id: 'e_brk_krn', from: 'broker', to: 'kernel', label: 'PolicyBroker -> HostKernel', proto: 'BPF LSM', illegal: false, on: true },
    { id: 'v_pub_db', from: 'public', to: 'db', label: 'PublicClient -> PrimaryDB', proto: 'FORBIDDEN', illegal: true, on: false },
    { id: 'v_agt_krn', from: 'agent', to: 'kernel', label: 'AIAgent -> HostKernel', proto: 'FORBIDDEN', illegal: true, on: false },
    { id: 'v_plain_api', from: 'gw', to: 'app', label: 'UnencryptedEdge -> InternalAPI', proto: 'PLAINTEXT', illegal: true, on: false },
    { id: 'v_vlt_pub', from: 'vault', to: 'public', label: 'SecretVault -> PublicClient', proto: 'LEAK', illegal: true, on: false }
  ];

  function createSvg(tag, attrs) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function anchor(node, side) {
    if (side === 'right') return [node.x + node.w, node.y + node.h / 2];
    if (side === 'left') return [node.x, node.y + node.h / 2];
    if (side === 'top') return [node.x + node.w / 2, node.y];
    return [node.x + node.w / 2, node.y + node.h];
  }

  function evaluateInvariants(activeIds, titleText, descText) {
    return [
      {
        id: 'INV-01',
        name: 'No PublicClient -> PrimaryDB',
        pass: !activeIds.has('v_pub_db')
      },
      {
        id: 'INV-02',
        name: 'No AIAgent -> HostKernel',
        pass: !activeIds.has('v_agt_krn')
      },
      {
        id: 'INV-03',
        name: 'No UnencryptedEdge -> InternalAPI',
        pass: !activeIds.has('v_plain_api')
      },
      {
        id: 'INV-04',
        name: 'No SecretVault -> PublicClient',
        pass: !activeIds.has('v_vlt_pub')
      },
      {
        id: 'INV-05',
        name: 'SVG <title> & <desc> non-empty',
        pass: titleText.trim().length >= 5 && descText.trim().length >= 10
      }
    ];
  }

  function buildEdgePath(edge) {
    const a = NODES[edge.from];
    const b = NODES[edge.to];
    if (edge.id === 'v_pub_db') {
      return `M ${a.x + a.w / 2} ${a.y + a.h} C 160 220, 440 220, ${b.x} ${b.y + b.h / 2}`;
    }
    if (edge.id === 'v_agt_krn') {
      return `M ${a.x + a.w / 2} ${a.y + a.h} Q 420 355, ${b.x + b.w / 2} ${b.y + b.h}`;
    }
    if (edge.id === 'v_vlt_pub') {
      return `M ${a.x} ${a.y + 12} C 360 -2, 160 -2, ${b.x + b.w / 2} ${b.y}`;
    }
    if (edge.id === 'v_plain_api') {
      return `M ${a.x + a.w} ${a.y + 10} Q 352 44, ${b.x} ${b.y + 10}`;
    }
    const [x1, y1] = anchor(a, 'right');
    const [x2, y2] = anchor(b, 'left');
    const mid = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
  }

  function renderStudio() {
    const svg = document.getElementById('dg-graph-svg');
    const rulesUl = document.getElementById('dg-rules-list');
    const pill = document.getElementById('dg-overall-pill');
    const pillTxt = document.getElementById('dg-overall-txt');
    const d2Pre = document.getElementById('dg-d2-code');
    const tbody = document.getElementById('dg-eq-tbody');
    const titleVal = document.getElementById('dg-in-title').value;
    const descVal = document.getElementById('dg-in-desc').value;

    const activeIds = new Set(EDGE_CATALOG.filter((e) => e.on).map((e) => e.id));
    const results = evaluateInvariants(activeIds, titleVal, descVal);
    const passCount = results.filter((r) => r.pass).length;

    pillTxt.textContent = `${passCount} / ${results.length} INVARIANTS PASS`;
    pill.classList.toggle('dg-overall-fail', passCount !== results.length);

    rulesUl.replaceChildren(...results.map((r) => {
      const li = document.createElement('li');
      li.className = r.pass ? 'dg-rule-row' : 'dg-rule-row dg-rule-fail';
      const left = document.createElement('span');
      left.textContent = `${r.id} · ${r.name}`;
      const right = document.createElement('strong');
      right.textContent = r.pass ? 'PASS' : 'FAIL';
      li.append(left, right);
      return li;
    }));

    // Build CSP-pure SVG
    const children = [];
    const titleEl = createSvg('title', { id: 'dg-svg-t' });
    titleEl.textContent = titleVal.trim() || 'Missing title';
    const descEl = createSvg('desc', { id: 'dg-svg-d' });
    descEl.textContent = descVal.trim() || 'Missing description';
    children.push(titleEl, descEl);

    const defs = createSvg('defs', {});
    const mkOk = createSvg('marker', { id: 'dg-arr-ok', markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto' });
    mkOk.appendChild(createSvg('path', { d: 'M0,1 L7,4 L0,7 Z', fill: '#0891b2' }));
    const mkBad = createSvg('marker', { id: 'dg-arr-bad', markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto' });
    mkBad.appendChild(createSvg('path', { d: 'M0,1 L7,4 L0,7 Z', fill: '#be123c' }));
    defs.append(mkOk, mkBad);
    children.push(defs);

    // Trust-zone containers
    const zones = [
      { x: 18, y: 120, w: 144, h: 100, label: 'ZONE: UNTRUSTED' },
      { x: 184, y: 40, w: 336, h: 272, label: 'ZONE: MEDIATED CONTROL & API' },
      { x: 546, y: 18, w: 154, h: 312, label: 'ZONE: SENSITIVE PLANE' }
    ];
    zones.forEach((z) => {
      children.push(createSvg('rect', { x: z.x, y: z.y, width: z.w, height: z.h, rx: 4, class: 'dg-zone-box' }));
      const zt = createSvg('text', { x: z.x + 8, y: z.y + 14, class: 'dg-zone-title' });
      zt.textContent = z.label;
      children.push(zt);
    });

    // Active edges
    EDGE_CATALOG.filter((e) => e.on).forEach((edge) => {
      const p = createSvg('path', {
        d: buildEdgePath(edge),
        class: edge.illegal ? 'dg-edge-bad' : 'dg-edge-ok',
        'marker-end': edge.illegal ? 'url(#dg-arr-bad)' : 'url(#dg-arr-ok)'
      });
      children.push(p);

      if (edge.illegal) {
        const tag = createSvg('text', {
          x: edge.id === 'v_vlt_pub' ? 360 : edge.id === 'v_agt_krn' ? 420 : edge.id === 'v_plain_api' ? 352 : 310,
          y: edge.id === 'v_vlt_pub' ? 20 : edge.id === 'v_agt_krn' ? 348 : edge.id === 'v_plain_api' ? 54 : 210,
          'text-anchor': 'middle',
          class: 'dg-edge-tag'
        });
        tag.textContent = `VIOLATION: ${edge.proto}`;
        children.push(tag);
      }
    });

    // Nodes
    Object.values(NODES).forEach((n) => {
      children.push(createSvg('rect', {
        x: n.x,
        y: n.y,
        width: n.w,
        height: n.h,
        rx: 3,
        class: n.core ? 'dg-node-core' : 'dg-node-box'
      }));
      const txt = createSvg('text', { x: n.x + n.w / 2, y: n.y + 25, 'text-anchor': 'middle', class: 'dg-node-txt' });
      txt.textContent = n.label;
      children.push(txt);
    });

    svg.replaceChildren(...children);

    // D2 AST snippet
    const lines = [
      'vars: { d2-config: { layout-engine: elk } }',
      `# <title>: ${titleVal.trim() || '(EMPTY -> INV-05 FAIL)'}`,
      `# <desc>: ${descVal.trim().slice(0, 64) || '(EMPTY -> INV-05 FAIL)'}`,
      ''
    ];
    EDGE_CATALOG.filter((e) => e.on).forEach((e) => {
      const marker = e.illegal ? '  # [AST VIOLATION]' : '';
      lines.push(`${e.label}: "${e.proto}"${marker}`);
    });
    d2Pre.textContent = lines.join('\n');

    // Screen-reader equivalent table
    tbody.replaceChildren(...EDGE_CATALOG.map((e) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.textContent = e.label;
      const td2 = document.createElement('td');
      td2.textContent = e.illegal ? 'Forbidden shortcut' : `Allowed (${e.proto})`;
      const td3 = document.createElement('td');
      td3.textContent = e.on ? 'Active' : 'Inactive';
      tr.append(td1, td2, td3);
      return tr;
    }));
  }

  function buildControls() {
    const box = document.getElementById('dg-edge-controls');
    const items = EDGE_CATALOG.map((edge) => {
      const lbl = document.createElement('label');
      lbl.className = 'dg-edge-item';

      const left = document.createElement('span');
      left.className = 'dg-edge-left';

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = edge.on;
      chk.addEventListener('change', () => {
        edge.on = chk.checked;
        renderStudio();
      });

      const txt = document.createElement('span');
      txt.textContent = edge.label;

      left.append(chk, txt);

      const kind = document.createElement('span');
      kind.className = edge.illegal ? 'dg-edge-kind dg-kind-ban' : 'dg-edge-kind dg-kind-ok';
      kind.textContent = edge.illegal ? 'ILLEGAL' : 'OK';

      lbl.append(left, kind);
      return lbl;
    });
    box.replaceChildren(...items);
  }

  function initInquiry() {
    const form = document.getElementById('dg-contact-form');
    const status = document.getElementById('dg-form-status');
    if (!form || !status) return;

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      status.className = 'dg-status';

      if (form.elements.website?.value?.trim()) {
        status.textContent = 'Specification request logged.';
        status.classList.add('dg-st-ok');
        form.reset();
        return;
      }

      if (!form.checkValidity()) {
        form.reportValidity();
        status.textContent = 'Complete name, valid email, and diagramming scope.';
        status.classList.add('dg-st-err');
        return;
      }

      status.textContent = 'Sending specification request...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.elements.name.value.trim(),
            email: form.elements.email.value.trim(),
            message: form.elements.message.value.trim(),
            concept: 'Diagrams · Verified Visuals',
            website: ''
          })
        });
        if (!res.ok) throw new Error('HTTP error');
        status.textContent = 'Request submitted. Expect a reply within one business day.';
        status.classList.add('dg-st-ok');
        form.reset();
      } catch {
        status.textContent = 'Preview cannot reach /api/contact. Email contact@originzero.art directly.';
        status.classList.add('dg-st-err');
      }
    });
  }

  function initSheetProjection() {
    const stage = document.getElementById('dg-canvas-stage');
    const btnFlat = document.getElementById('dg-btn-flat');
    const btnIso = document.getElementById('dg-btn-iso');
    if (!stage || !btnFlat || !btnIso) return;

    const setSheet3d = (enabled) => {
      stage.classList.toggle('dg-sheet-3d', enabled);
      btnIso.classList.toggle('dg-mode-on', enabled);
      btnFlat.classList.toggle('dg-mode-on', !enabled);
      btnIso.setAttribute('aria-pressed', String(enabled));
      btnFlat.setAttribute('aria-pressed', String(!enabled));
    };

    btnFlat.addEventListener('click', () => setSheet3d(false));
    btnIso.addEventListener('click', () => setSheet3d(true));
  }

  document.addEventListener('DOMContentLoaded', () => {
    buildControls();
    initSheetProjection();
    document.getElementById('dg-in-title').addEventListener('input', renderStudio);
    document.getElementById('dg-in-desc').addEventListener('input', renderStudio);
    renderStudio();
    initInquiry();
  });
})();
