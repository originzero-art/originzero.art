(() => {
  'use strict';

  const C4_CAPTIONS = Object.freeze({
    '1': 'Level 1 Context: Clarifies system scope, human actors, external payment dependencies, and primary trust boundaries before touching infrastructure.',
    '2': 'Level 2 Containers: Maps deployable runtimes, datastores, logical replication relays, and protocol edges across the Settlement boundary.',
    '3': 'Level 3 Components: Breaks the Order Service into cohesive modules with clear single responsibilities (Ingress Guard, Pure FSM Reducer, Ledger Writer, Outbox Sink).',
    '4': 'Level 4 Code: Lives directly in version control and SQL migrations alongside co-located ADRs so architecture never drifts from reality.'
  });

  const BASE_FMEA = Object.freeze([
    { id: 'fm1', name: 'Broker outage during dual-write commit', mit: 'Transactional outbox row committed in same DB transaction', s: 9, o: 5, d: 7 },
    { id: 'fm2', name: 'Stale leader writes after GC pause', mit: 'Monotonic fencing token rejected on storage engine write', s: 10, o: 4, d: 6 },
    { id: 'fm3', name: 'Duplicate POST /charges on client retry', mit: 'Unique (tenant_id, idempotency_key) with SHA-256 body check', s: 8, o: 6, d: 4 },
    { id: 'fm4', name: 'PostgreSQL XID wraparound freeze', mit: 'Autovacuum tuning plus age(datfrozenxid) alerting at 400M', s: 10, o: 2, d: 5 },
    { id: 'fm5', name: 'Queue consumer poison-pill retry storm', mit: 'Bounded retry budget with exponential jitter and DLQ quarantine', s: 7, o: 5, d: 3 },
    { id: 'fm6', name: 'Replica read-after-write stale UI flash', mit: 'Sticky primary session window for 2s after mutation', s: 4, o: 6, d: 3 }
  ]);

  let fmeaItems = BASE_FMEA.map((row) => ({ ...row }));

  const TRANSITIONS = Object.freeze({
    DRAFT: Object.freeze({
      SUBMIT: () => ({ next: 'SUBMITTED', note: 'Schema validated and persisted.' }),
      CANCEL: () => ({ next: 'CANCELED', note: 'Canceled prior to reservation.' })
    }),
    SUBMITTED: Object.freeze({
      RESERVE: (g) => g.inv
        ? { next: 'RESERVED', note: 'Inventory lock acquired with 15m TTL.' }
        : { error: 'Guard rejected: inventory_available must be true.' },
      CANCEL: () => ({ next: 'CANCELED', note: 'Customer aborted before hold.' })
    }),
    RESERVED: Object.freeze({
      CHARGE: (g) => g.pay
        ? { next: 'CHARGED', note: 'Double-entry ledger posted; outbox event queued.' }
        : { error: 'Guard rejected: payment_authorized must be true.' },
      TIMEOUT: () => ({ next: 'EXPIRED', note: 'Hold TTL elapsed; stock released atomically.' }),
      CANCEL: () => ({ next: 'CANCELED', note: 'Hold released explicitly.' })
    }),
    CHARGED: Object.freeze({
      REFUND: () => ({ next: 'REFUNDED', note: 'Compensating ledger entry appended.' })
    }),
    REFUNDED: Object.freeze({}),
    CANCELED: Object.freeze({}),
    EXPIRED: Object.freeze({})
  });

  let fsmState = 'DRAFT';
  const fsmLog = ['[INIT] Order initialized in DRAFT. Legal events: SUBMIT, CANCEL.'];

  const el = (tag, props = {}) => {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else node.setAttribute(k, String(v));
    });
    return node;
  };

  /* Tabs */
  const tabBtns = Array.from(document.querySelectorAll('.ld-tab'));

  /* 3D Brass-Ring Blueprint Flip-Folio */
  const FOLIO_LABELS = Object.freeze([
    'Spread 0 of 4: Cover',
    'Spread 1 of 4: 01. C4 Context',
    'Spread 2 of 4: 02. MADR ADRs',
    'Spread 3 of 4: 03. FMEA Risk & FSM',
    'Spread 4 of 4: 04. Capacity Model'
  ]);
  const folioBook = document.getElementById('ld-folio-book');
  const folioStage = document.querySelector('.ld-folio-stage');
  const folioStatus = document.getElementById('ld-folio-status');
  const folioPrev = document.getElementById('ld-folio-prev');
  const folioNext = document.getElementById('ld-folio-next');
  const folioPills = Array.from(document.querySelectorAll('[data-set-folio]'));
  let folioIndex = 0;

  function setFolio(next) {
    const clamped = Math.max(0, Math.min(4, Number(next)));
    folioIndex = clamped;
    if (folioBook) folioBook.setAttribute('data-folio', String(clamped));
    if (folioStatus) folioStatus.textContent = FOLIO_LABELS[clamped];
    if (folioPrev) folioPrev.disabled = clamped === 0;
    if (folioNext) folioNext.disabled = clamped === 4;
    folioPills.forEach((pill) => {
      const on = Number(pill.getAttribute('data-set-folio')) === clamped;
      pill.classList.toggle('is-on', on);
      pill.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('#ld-folio-book [data-mobile-spread]').forEach((face) => {
      const visible = Number(face.getAttribute('data-mobile-spread')) === clamped;
      face.inert = !visible;
      if (visible) face.removeAttribute('aria-hidden');
      else face.setAttribute('aria-hidden', 'true');
    });
  }

  folioPrev?.addEventListener('click', () => setFolio(folioIndex - 1));
  folioNext?.addEventListener('click', () => setFolio(folioIndex + 1));
  folioPills.forEach((pill) => {
    pill.addEventListener('click', () => setFolio(Number(pill.getAttribute('data-set-folio'))));
  });

  folioBook?.addEventListener('click', (evt) => {
    if (window.matchMedia('(max-width: 767px)').matches) return;
    const interactive = evt.target && evt.target.closest ? evt.target.closest('button, a') : null;
    if (interactive) return;
    const rect = folioBook.getBoundingClientRect();
    const clickX = evt.clientX - rect.left;
    if (clickX > rect.width * 0.5) {
      setFolio(folioIndex + 1);
    } else {
      setFolio(folioIndex - 1);
    }
  });

  folioStage?.addEventListener('keydown', (evt) => {
    if (evt.key === 'ArrowRight') {
      evt.preventDefault();
      setFolio(folioIndex + 1);
    } else if (evt.key === 'ArrowLeft') {
      evt.preventDefault();
      setFolio(folioIndex - 1);
    } else if (evt.key === 'Home') {
      evt.preventDefault();
      setFolio(0);
    } else if (evt.key === 'End') {
      evt.preventDefault();
      setFolio(4);
    }
  });

  setFolio(0);
  const panes = new Map([
    ['c4', document.getElementById('ld-pane-c4')],
    ['adr', document.getElementById('ld-pane-adr')],
    ['fmea', document.getElementById('ld-pane-fmea')],
    ['fsm', document.getElementById('ld-pane-fsm')],
    ['cap', document.getElementById('ld-pane-cap')]
  ]);

  function activateTab(key) {
    tabBtns.forEach((btn) => {
      const active = btn.getAttribute('data-tab') === key;
      btn.classList.toggle('is-current', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    panes.forEach((pane, name) => {
      if (pane) pane.hidden = name !== key;
    });
  }

  tabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => activateTab(btn.getAttribute('data-tab') || 'c4'));
    btn.addEventListener('keydown', (evt) => {
      let nextIdx = null;
      if (evt.key === 'ArrowRight') nextIdx = (idx + 1) % tabBtns.length;
      if (evt.key === 'ArrowLeft') nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;
      if (evt.key === 'Home') nextIdx = 0;
      if (evt.key === 'End') nextIdx = tabBtns.length - 1;
      if (nextIdx !== null) {
        evt.preventDefault();
        tabBtns[nextIdx].focus();
        activateTab(tabBtns[nextIdx].getAttribute('data-tab') || 'c4');
      }
    });
  });

  document.querySelectorAll('[data-open-tab]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const target = trigger.getAttribute('data-open-tab') || 'fmea';
      activateTab(target);
      const section = document.getElementById('ld-dossier');
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (section) section.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* C4 Switcher */
  const c4Btns = Array.from(document.querySelectorAll('[data-c4]'));
  const c4Caption = document.getElementById('ld-c4-caption');
  function setC4(level) {
    c4Btns.forEach((btn) => {
      const on = btn.getAttribute('data-c4') === level;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    ['1', '2', '3', '4'].forEach((n) => {
      const g = document.getElementById('ld-c4-layer-' + n);
      if (g) g.hidden = n !== level;
    });
    if (c4Caption) c4Caption.textContent = C4_CAPTIONS[level] || C4_CAPTIONS['1'];
  }
  c4Btns.forEach((btn) => btn.addEventListener('click', () => setC4(btn.getAttribute('data-c4') || '1')));

  /* FMEA Calculator */
  const fmeaHost = document.getElementById('ld-fmea-list');
  const peakOut = document.getElementById('ld-peak-rpn');
  const critOut = document.getElementById('ld-crit-count');
  const meanOut = document.getElementById('ld-mean-rpn');

  function calcRpn(item) {
    return item.s * item.o * item.d;
  }

  function rpnTier(score) {
    if (score >= 200) return { label: 'CRITICAL', cls: 'ld-rpn-crit' };
    if (score >= 100) return { label: 'ELEVATED', cls: 'ld-rpn-elev' };
    return { label: 'MONITOR', cls: 'ld-rpn-ok' };
  }

  function updateFmeaStats() {
    const scores = fmeaItems.map(calcRpn);
    const peak = Math.max(...scores);
    const crit = scores.filter((v) => v >= 200).length;
    const mean = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    if (peakOut) peakOut.textContent = String(peak);
    if (critOut) critOut.textContent = String(crit);
    if (meanOut) meanOut.textContent = String(mean);
  }

  function renderFmea() {
    if (!fmeaHost) return;
    fmeaItems.sort((a, b) => calcRpn(b) - calcRpn(a));
    const nodes = fmeaItems.map((item) => {
      const score = calcRpn(item);
      const tier = rpnTier(score);

      const meta = el('div');
      meta.appendChild(el('p', { class: 'ld-fmea-title', text: item.name }));
      meta.appendChild(el('p', { class: 'ld-fmea-mit', text: 'Mitigation: ' + item.mit }));

      const sliders = el('div', { class: 'ld-sliders' });
      [['s', 'Sev'], ['o', 'Occ'], ['d', 'Det']].forEach(([field, label]) => {
        const box = el('label', { class: 'ld-slider-box' });
        const lbl = el('span', { text: label + ': ' + item[field] });
        const input = el('input', { type: 'range', min: '1', max: '10', value: String(item[field]) });
        input.addEventListener('input', () => {
          item[field] = Number(input.value);
          lbl.textContent = label + ': ' + item[field];
          const updated = calcRpn(item);
          const nextTier = rpnTier(updated);
          pillNum.textContent = String(updated);
          pillTag.textContent = nextTier.label;
          pill.className = 'ld-rpn-pill ' + nextTier.cls;
          updateFmeaStats();
        });
        input.addEventListener('change', renderFmea);
        box.appendChild(lbl);
        box.appendChild(input);
        sliders.appendChild(box);
      });

      const pill = el('div', { class: 'ld-rpn-pill ' + tier.cls });
      const pillNum = el('span', { class: 'ld-rpn-num', text: String(score) });
      const pillTag = el('span', { class: 'ld-rpn-tag', text: tier.label });
      pill.appendChild(pillNum);
      pill.appendChild(pillTag);

      const row = el('div', { class: 'ld-fmea-row' });
      row.appendChild(meta);
      row.appendChild(sliders);
      row.appendChild(pill);
      return row;
    });

    fmeaHost.replaceChildren(...nodes);
    updateFmeaStats();
  }

  document.getElementById('ld-fmea-sort')?.addEventListener('click', renderFmea);
  document.getElementById('ld-fmea-reset')?.addEventListener('click', () => {
    fmeaItems = BASE_FMEA.map((row) => ({ ...row }));
    renderFmea();
  });

  /* FSM Guard Tester */
  const fsmLabel = document.getElementById('ld-fsm-current');
  const fsmLogHost = document.getElementById('ld-fsm-log');
  const guardInv = document.getElementById('ld-g-inv');
  const guardPay = document.getElementById('ld-g-pay');
  const stateNodes = Array.from(document.querySelectorAll('.ld-state-node'));

  function drawFsm(rejected) {
    if (fsmLabel) fsmLabel.textContent = fsmState;
    stateNodes.forEach((n) => {
      const name = n.getAttribute('data-node');
      n.classList.toggle('is-active', name === fsmState && !rejected);
      n.classList.toggle('is-rejected', name === fsmState && Boolean(rejected));
    });
    if (fsmLogHost) {
      fsmLogHost.replaceChildren(
        ...fsmLog.slice(0, 8).map((entry) => {
          const isErr = entry.startsWith('[REJECTED]');
          return el('li', { class: isErr ? 'ld-log-err' : 'ld-log-ok', text: entry });
        })
      );
    }
  }

  function dispatchFsm(eventName) {
    if (eventName === 'RESET') {
      fsmState = 'DRAFT';
      fsmLog.unshift('[RESET] Returned order to DRAFT.');
      drawFsm(false);
      return;
    }

    const guards = {
      inv: Boolean(guardInv?.checked),
      pay: Boolean(guardPay?.checked)
    };
    const row = TRANSITIONS[fsmState] || {};
    const handler = Object.prototype.hasOwnProperty.call(row, eventName) ? row[eventName] : null;

    if (!handler) {
      fsmLog.unshift('[REJECTED] Illegal event ' + eventName + ' from state ' + fsmState + '.');
      drawFsm(true);
      return;
    }

    const outcome = handler(guards);
    if (outcome.error) {
      fsmLog.unshift('[REJECTED] ' + eventName + ' in ' + fsmState + ' -> ' + outcome.error);
      drawFsm(true);
      return;
    }

    const prev = fsmState;
    fsmState = outcome.next;
    fsmLog.unshift('[OK] ' + prev + ' --' + eventName + '--> ' + fsmState + ' (' + outcome.note + ')');
    drawFsm(false);
  }

  document.querySelectorAll('.ld-ev-btn').forEach((btn) => {
    btn.addEventListener('click', () => dispatchFsm(btn.getAttribute('data-ev') || 'RESET'));
  });

  /* Capacity Math */
  const qpsIn = document.getElementById('ld-cap-qps');
  const multIn = document.getElementById('ld-cap-mult');
  const writeIn = document.getElementById('ld-cap-write');
  const bytesIn = document.getElementById('ld-cap-bytes');

  function updateCapacity() {
    if (!qpsIn || !multIn || !writeIn || !bytesIn) return;
    const qps = Number(qpsIn.value);
    const mult = Number(multIn.value);
    const writePct = Number(writeIn.value) / 100;
    const bytes = Number(bytesIn.value);

    const peakQps = Math.round(qps * mult);
    const writeIops = Math.round(peakQps * writePct * 2.5);
    const dailyGb = (qps * writePct * 86400 * bytes) / (1024 * 1024 * 1024);
    const hotRamGb = dailyGb * 2.0;

    document.getElementById('ld-cap-qps-v').textContent = qps.toLocaleString('en-US');
    document.getElementById('ld-cap-mult-v').textContent = mult.toFixed(1) + 'x';
    document.getElementById('ld-cap-write-v').textContent = Math.round(writePct * 100) + '%';
    document.getElementById('ld-cap-bytes-v').textContent = bytes + ' B';

    document.getElementById('ld-out-peak').textContent = peakQps.toLocaleString('en-US') + ' QPS';
    document.getElementById('ld-out-iops').textContent = writeIops.toLocaleString('en-US') + ' IOPS';
    document.getElementById('ld-out-disk').textContent = dailyGb.toFixed(1) + ' GiB / day';
    document.getElementById('ld-out-ram').textContent = hotRamGb.toFixed(1) + ' GiB';
  }

  [qpsIn, multIn, writeIn, bytesIn].forEach((input) => input?.addEventListener('input', updateCapacity));

  /* Contact form */
  const form = document.getElementById('ld-contact-form');
  const status = document.getElementById('ld-form-status');
  if (form && status) {
    form.addEventListener('submit', async (evt) => {
      evt.preventDefault();
      status.classList.remove('is-err');
      const trap = form.querySelector('input[name="website"]');
      if (trap && trap.value.trim() !== '') {
        status.textContent = 'Commission slip filed.';
        form.reset();
        return;
      }
      if (!form.checkValidity()) {
        status.classList.add('is-err');
        status.textContent = 'Complete name, valid email, and system scope (12+ chars).';
        form.reportValidity();
        return;
      }
      const body = {
        name: form.querySelector('input[name="name"]').value.trim(),
        email: form.querySelector('input[name="email"]').value.trim(),
        message: form.querySelector('textarea[name="message"]').value.trim(),
        website: '',
        concept: 'LLD · Architecture Studio'
      };
      status.textContent = 'Filing review slip...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (res.ok) {
          status.textContent = 'Slip recorded. Follow-up will arrive from contact@originzero.art.';
          form.reset();
        } else {
          status.classList.add('is-err');
          status.textContent = 'Submission failed. Use the contact@originzero.art fallback link.';
        }
      } catch {
        status.classList.add('is-err');
        status.textContent = 'Offline context. Send your brief to contact@originzero.art.';
      }
    });
  }

  setC4('1');
  renderFmea();
  drawFsm(false);
  updateCapacity();
})();
