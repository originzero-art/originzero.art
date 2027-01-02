'use strict';

const PosterEngine = {
  archive: {
    katalog: {
      meta: 'CASE 01 · EDITORIAL · 2026',
      title: 'Katalog Press',
      body: 'Modular book-jacket system spanning 48 architectural monographs using two spot inks and a single monospace coordinate grid.',
      figs: ['48', '2 Ink', '+62%']
    },
    synth: {
      meta: 'CASE 02 · HARDWARE · 2026',
      title: 'Werkstadt Synth',
      body: 'Silkscreen panel typography, custom manual schematics, and launch site built for a Berlin analog drum machine collective.',
      figs: ['1,200', '4h', 'Sold Out']
    },
    biennale: {
      meta: 'CASE 03 · CAMPAIGN · 2025',
      title: 'Nord Biennale',
      body: 'Street-poster grid, wayfinding signage, and mobile schedule spanning twelve coastal gallery venues.',
      figs: ['12', '84k', '3 Weeks']
    },
    velo: {
      meta: 'CASE 04 · RETAIL · 2025',
      title: 'Velo Cargo',
      body: 'Direct-to-rider configurator, warranty handbook, and anodized frame stencil system for urban cargo bicycles.',
      figs: ['4 Models', '100%', 'WCAG AA']
    }
  },
  sizeLabels: ['28px', '37px', '46px', '58px', '72px', '86px', '101px', '118px'],
  trackLabels: ['-0.06em', '-0.04em', '-0.02em', '0em', '+0.04em', '+0.09em', '+0.16em'],
  weightLabels: ['400', '500', '600', '700'],

  init() {
    document.body.addEventListener('click', (e) => this.handleClick(e));
    document.body.addEventListener('input', (e) => this.handleInput(e));
    document.body.addEventListener('change', (e) => this.handleInput(e));
    document.body.addEventListener('submit', (e) => this.handleSubmit(e));
    this.syncSpecimen();
  },

  handleClick(event) {
    const trigger = event.target.closest('[data-act]');
    if (!trigger) return;
    const action = trigger.getAttribute('data-act');

    if (action === 'theme') {
      const next = trigger.getAttribute('data-val') || 'poster';
      document.documentElement.setAttribute('data-palette', next);
      document.querySelectorAll('.pal-btn').forEach((btn) => {
        const hit = btn === trigger;
        btn.classList.toggle('is-lit', hit);
        btn.setAttribute('aria-pressed', hit ? 'true' : 'false');
      });
    } else if (action === 'marquee') {
      const track = document.getElementById('marquee-track');
      if (!track) return;
      const halted = track.classList.toggle('is-halted');
      trigger.setAttribute('aria-pressed', halted ? 'true' : 'false');
      trigger.textContent = halted ? 'Play Tape' : 'Pause Tape';
    } else if (action === 'face') {
      const face = trigger.getAttribute('data-val') || 'front';
      const cube = document.getElementById('type-cube');
      if (!cube) return;
      cube.setAttribute('data-face', face);
      document.querySelectorAll('.cube-btn').forEach((btn) => {
        const hit = btn === trigger;
        btn.classList.toggle('is-lit', hit);
        btn.setAttribute('aria-pressed', hit ? 'true' : 'false');
      });
    } else if (action === 'case') {
      const entry = this.archive[trigger.getAttribute('data-val')];
      if (!entry) return;
      document.querySelectorAll('.idx-row').forEach((row) => {
        row.classList.toggle('is-open', row === trigger);
      });
      this.paintCase(entry);
    }
  },

  paintCase(entry) {
    const pairs = [
      ['cs-meta', entry.meta],
      ['cs-title', entry.title],
      ['cs-body', entry.body],
      ['cs-f1', entry.figs[0]],
      ['cs-f2', entry.figs[1]],
      ['cs-f3', entry.figs[2]]
    ];
    pairs.forEach(([id, value]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    });
  },

  handleInput(event) {
    const id = event.target.id;
    if (id === 'spec-text' || id === 'spec-font' || id === 'spec-size' || id === 'spec-track' || id === 'spec-weight') {
      this.syncSpecimen();
    }
  },

  syncSpecimen() {
    const out = document.getElementById('spec-output');
    if (!out) return;
    const textEl = document.getElementById('spec-text');
    const fontEl = document.getElementById('spec-font');
    const sizeEl = document.getElementById('spec-size');
    const trackEl = document.getElementById('spec-track');
    const weightEl = document.getElementById('spec-weight');

    const sz = Number(sizeEl ? sizeEl.value : 5);
    const tr = Number(trackEl ? trackEl.value : 3);
    const wt = Number(weightEl ? weightEl.value : 4);
    const fontCls = fontEl && fontEl.value === 'mono' ? 'font-mono' : 'font-syne';

    out.textContent = (textEl && textEl.value.trim()) ? textEl.value : 'FORMA // 08';
    out.className = 'spec-output ' + fontCls + ' sz-' + sz + ' tr-' + tr + ' wt-' + wt;

    const sLbl = document.getElementById('spec-size-val');
    const tLbl = document.getElementById('spec-track-val');
    const wLbl = document.getElementById('spec-weight-val');
    if (sLbl) sLbl.textContent = this.sizeLabels[sz - 1] || '72px';
    if (tLbl) tLbl.textContent = this.trackLabels[tr - 1] || '-0.02em';
    if (wLbl) wLbl.textContent = this.weightLabels[wt - 1] || '700';
  },

  handleSubmit(event) {
    if (event.target.id !== 'brief-ticket') return;
    event.preventDefault();
    this.dispatchTicket(event.target);
  },

  dispatchTicket(form) {
    const status = document.getElementById('t-status');
    const button = document.getElementById('t-submit');
    const nameEl = document.getElementById('t-name');
    const emailEl = document.getElementById('t-email');
    const msgEl = document.getElementById('t-msg');
    const trapEl = document.getElementById('ticket-site');

    const scopes = Array.from(form.querySelectorAll('input[name="scope"]:checked'))
      .map((box) => box.value);

    if (!form.checkValidity()) {
      form.reportValidity();
      this.setTicketStatus(status, 'FILL NAME, EMAIL, AND BRIEF BEFORE STAMPING.', 'err');
      return;
    }

    const prefix = scopes.length ? '[Scope: ' + scopes.join(', ') + '] ' : '';
    if (button) button.disabled = true;
    this.setTicketStatus(status, 'TRANSMITTING JOB TICKET...', '');

    fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        concept: 'FORMA // 08',
        name: nameEl ? nameEl.value.trim() : '',
        email: emailEl ? emailEl.value.trim() : '',
        message: prefix + (msgEl ? msgEl.value.trim() : ''),
        website: trapEl ? trapEl.value.trim() : ''
      })
    })
      .then((res) => res.json().catch(() => ({})).then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) {
          this.setTicketStatus(status, (data.error || 'DISPATCH FAILED') + ' -> contact@originzero.art', 'err');
          return;
        }
        form.reset();
        this.setTicketStatus(status, 'TICKET LOGGED. BERLIN DESK REPLIES WITHIN 48H.', 'ok');
      })
      .catch(() => {
        this.setTicketStatus(status, 'OFFLINE. SEND BRIEF TO contact@originzero.art', 'err');
      })
      .finally(() => {
        if (button) button.disabled = false;
      });
  },

  setTicketStatus(el, msg, flag) {
    if (!el) return;
    el.textContent = msg;
    if (flag) {
      el.setAttribute('data-flag', flag);
    } else {
      el.removeAttribute('data-flag');
    }
  }
};

PosterEngine.init();
