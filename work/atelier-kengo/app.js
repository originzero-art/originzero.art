const MONOGRAPH = [
  {
    id: 'pavilion',
    no: '01',
    name: 'Lakefront Pavilion',
    city: 'Zurich, CH',
    realLengthM: 28,
    realWidthM: 15,
    area: '420 m²',
    materials: 'Board-formed concrete, cedar soffit, low-iron glass',
    summary: 'Deep cantilevered roof planes shield high-summer azimuth glare while framing uninterrupted water reflections.'
  },
  {
    id: 'courtyard',
    no: '02',
    name: 'Kyoto Courtyard House',
    city: 'Kyoto, JP',
    realLengthM: 19,
    realWidthM: 15,
    area: '285 m²',
    materials: 'Hinoki timber, lime plaster, raked granite',
    summary: 'Two parallel residential bars enclose an acoustic moss court accessed across full-height cedar screens.'
  },
  {
    id: 'kunsthalle',
    no: '03',
    name: 'Kunsthalle North Wing',
    city: 'Basel, CH',
    realLengthM: 46,
    realWidthM: 40,
    area: '1,840 m²',
    materials: 'Exposed precast concrete, terrazzo, north skylights',
    summary: 'Column-free exhibition bays gather diffused northern light calibrated strictly for archival works on paper.'
  },
  {
    id: 'library',
    no: '04',
    name: 'Engadin Library',
    city: 'St. Moritz, CH',
    realLengthM: 30,
    realWidthM: 23,
    area: '690 m²',
    materials: 'Alpine larch joinery, Vals quartzite',
    summary: 'Stepped timber reading galleries terrace into the granite slope to preserve sightlines across the valley.'
  },
  {
    id: 'teastudy',
    no: '05',
    name: 'Naoshima Tea Study',
    city: 'Kagawa, JP',
    realLengthM: 14,
    realWidthM: 8.4,
    area: '118 m²',
    materials: 'Rammed earth, charred sugi, tatami',
    summary: 'A single north-lit hearth room tuned around the winter solstice aperture and natural thermal mass.'
  }
];

const SCALE_NOTES = {
  50: 'SCALE 1:50 · DETAIL & JOINERY COORDINATION (1 cm = 0.5 m)',
  100: 'SCALE 1:100 · FLOOR PLAN COORDINATION (1 cm = 1.0 m)',
  500: 'SCALE 1:500 · SITE MASTERPLAN COORDINATION (1 cm = 5.0 m)'
};

const mmFormat = new Intl.NumberFormat('en-CH', { maximumFractionDigits: 0 });

const pickSheetFormat = (lengthMm, widthMm) => {
  const longest = Math.max(lengthMm, widthMm);
  if (longest > 800) return 'A0 ROLL';
  if (longest > 560) return 'A1';
  if (longest > 380) return 'A2';
  return 'A3';
};

const makeCell = (text) => {
  const span = document.createElement('span');
  span.textContent = text;
  return span;
};

const renderScaleLedger = (ratio) => {
  const container = document.getElementById('kengo-ledger-rows');
  const caption = document.getElementById('kengo-scale-caption');
  const formScale = document.getElementById('kengo-form-scale');
  if (!container) return;

  if (caption) caption.textContent = SCALE_NOTES[ratio] || SCALE_NOTES[100];
  if (formScale) formScale.textContent = `1:${ratio}`;

  const frag = document.createDocumentFragment();
  const header = document.createElement('div');
  header.className = 'kengo-ledger-row kengo-ledger-head';
  header.setAttribute('role', 'row');
  ['NO', 'PROJECT', 'REAL FOOTPRINT', `PAPER @ 1:${ratio}`, 'SHEET'].forEach((label) => {
    header.appendChild(makeCell(label));
  });
  frag.appendChild(header);

  MONOGRAPH.forEach((item) => {
    const lMm = (item.realLengthM * 1000) / ratio;
    const wMm = (item.realWidthM * 1000) / ratio;
    const row = document.createElement('div');
    row.className = 'kengo-ledger-row';
    row.setAttribute('role', 'row');
    row.appendChild(makeCell(item.no));
    row.appendChild(makeCell(item.name));
    row.appendChild(makeCell(`${item.realLengthM} × ${item.realWidthM} m`));
    row.appendChild(makeCell(`${mmFormat.format(lMm)} × ${mmFormat.format(wMm)} mm`));
    row.appendChild(makeCell(pickSheetFormat(lMm, wMm)));
    frag.appendChild(row);
  });

  container.replaceChildren(frag);
};

const wireFilmstrip = () => {
  const rail = document.getElementById('kengo-filmstrip');
  const prev = document.getElementById('kengo-prev');
  const next = document.getElementById('kengo-next');
  const counter = document.getElementById('kengo-plate-counter');
  if (!rail) return;

  if (prev) prev.addEventListener('click', () => rail.scrollBy({ left: -440, behavior: 'smooth' }));
  if (next) next.addEventListener('click', () => rail.scrollBy({ left: 440, behavior: 'smooth' }));

  const plates = Array.from(rail.querySelectorAll('.kengo-plate-card'));
  if ('IntersectionObserver' in window && counter) {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          const idx = visible.target.getAttribute('data-plate') || '01';
          counter.textContent = `${idx} / 0${plates.length}`;
        }
      },
      { root: rail, threshold: [0.45, 0.7] }
    );
    plates.forEach((plate) => observer.observe(plate));
  }
};

const wireMonographDialog = () => {
  const dlg = document.getElementById('kengo-dialog');
  const titleNode = document.getElementById('kengo-dlg-name');
  const dlNode = document.getElementById('kengo-dlg-data');
  const summaryNode = document.getElementById('kengo-dlg-summary');
  const closeBtn = document.getElementById('kengo-dlg-close');
  if (!dlg) return;

  document.querySelectorAll('.kengo-sheet-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-project');
      const record = MONOGRAPH.find((entry) => entry.id === targetId);
      if (!record) return;

      if (titleNode) titleNode.textContent = `${record.no} · ${record.name}`;
      if (summaryNode) summaryNode.textContent = record.summary;
      if (dlNode) {
        const rows = [
          ['Location', record.city],
          ['Footprint', `${record.realLengthM} m × ${record.realWidthM} m`],
          ['Gross Area', record.area],
          ['Materials', record.materials]
        ];
        const frag = document.createDocumentFragment();
        rows.forEach(([k, v]) => {
          const dt = document.createElement('dt');
          dt.textContent = k;
          const dd = document.createElement('dd');
          dd.textContent = v;
          frag.append(dt, dd);
        });
        dlNode.replaceChildren(frag);
      }
      if (typeof dlg.showModal === 'function') dlg.showModal();
    });
  });

  if (closeBtn) closeBtn.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
};

const wireScaleButtons = () => {
  const btns = Array.from(document.querySelectorAll('.kengo-scale-btn'));
  btns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const ratio = Number(btn.getAttribute('data-ratio') || 100);
      btns.forEach((peer) => {
        const active = peer === btn;
        peer.classList.toggle('is-selected', active);
        peer.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      renderScaleLedger(ratio);
    });
  });
};

const wireCommissionForm = () => {
  const form = document.getElementById('kengo-commission-form');
  const status = document.getElementById('kengo-form-status');
  const submit = document.getElementById('kengo-submit-btn');
  if (!form || !status) return;

  const nameEl = document.getElementById('ak-name');
  const emailEl = document.getElementById('ak-email');
  const typeEl = document.getElementById('ak-typology');
  const msgEl = document.getElementById('ak-message');
  const trapEl = document.getElementById('ak-website');
  const scaleLabel = document.getElementById('kengo-form-scale');

  form.addEventListener('submit', async (evt) => {
    evt.preventDefault();
    const ok = Boolean(nameEl?.checkValidity() && emailEl?.checkValidity() && msgEl?.checkValidity());
    if (!ok) {
      status.classList.add('is-error');
      status.textContent = 'Complete client name, valid return email, and project brief.';
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    status.classList.remove('is-error');
    status.textContent = 'Logging commission title block...';
    if (submit) submit.disabled = true;

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          name: nameEl.value.trim(),
          email: emailEl.value.trim(),
          concept: 'Atelier Kengo',
          website: trapEl ? trapEl.value.trim() : '',
          message: `Typology: ${typeEl ? typeEl.value : 'Architecture'} | Scale View: ${scaleLabel ? scaleLabel.textContent : '1:100'}\n${msgEl.value.trim()}`
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      status.textContent = 'REV A logged. Studio principals respond within two business days.';
      form.reset();
    } catch (err) {
      status.classList.add('is-error');
      const reason = err.name === 'AbortError' ? 'Connection timed out.' : (err.message || 'Dispatch failed.');
      status.textContent = `${reason} Email contact@originzero.art directly.`;
    } finally {
      window.clearTimeout(timer);
      if (submit) submit.disabled = false;
    }
  });
};

const SPREAD_LABELS = [
  'Cover · 0 / 4',
  'I. Concrete & Light · 1 / 4',
  'II. Cedar Joinery · 2 / 4',
  'III. Kyoto Pavilion · 3 / 4',
  'IV. Commission Dossier · 4 / 4'
];

const wireMonographBook = () => {
  const stage = document.getElementById('kengo-book-stage');
  const status = document.getElementById('kengo-book-status');
  const prevBtn = document.getElementById('kengo-book-prev');
  const nextBtn = document.getElementById('kengo-book-next');
  const edgePrev = document.getElementById('kengo-edge-prev');
  const edgeNext = document.getElementById('kengo-edge-next');
  const jumpBtns = Array.from(document.querySelectorAll('[data-go-spread]'));
  const tabBtns = Array.from(document.querySelectorAll('.kengo-spread-tab'));
  const coverFace = document.querySelector('.kengo-leaf-1 .kengo-face-front');
  if (!stage) return;

  let current = 0;
  const maxSpread = SPREAD_LABELS.length - 1;

  const setFaceVisibility = (el, isVisible) => {
    if (!el) return;
    el.inert = !isVisible;
    if (isVisible) {
      el.removeAttribute('inert');
      el.setAttribute('aria-hidden', 'false');
    } else {
      el.setAttribute('aria-hidden', 'true');
    }
  };

  const syncBookA11y = (spreadIndex) => {
    const faceMap = [
      { el: stage.querySelector('.kengo-leaf-1 .kengo-face-front'), showAt: 0 },
      { el: stage.querySelector('.kengo-leaf-1 .kengo-face-back'), showAt: 1 },
      { el: stage.querySelector('.kengo-leaf-2 .kengo-face-front'), showAt: 1 },
      { el: stage.querySelector('.kengo-leaf-2 .kengo-face-back'), showAt: 2 },
      { el: stage.querySelector('.kengo-leaf-3 .kengo-face-front'), showAt: 2 },
      { el: stage.querySelector('.kengo-leaf-3 .kengo-face-back'), showAt: 3 },
      { el: stage.querySelector('.kengo-leaf-4 .kengo-face-front'), showAt: 3 },
      { el: stage.querySelector('.kengo-leaf-4 .kengo-face-back'), showAt: 4 },
      { el: stage.querySelector('.kengo-endpaper-right'), showAt: 4 }
    ];
    faceMap.forEach(({ el, showAt }) => setFaceVisibility(el, spreadIndex === showAt));
  };

  const setSpread = (index) => {
    const clamped = Math.max(0, Math.min(maxSpread, index));
    current = clamped;
    stage.setAttribute('data-spread', String(clamped));
    syncBookA11y(clamped);
    if (status) status.textContent = SPREAD_LABELS[clamped];
    if (prevBtn) prevBtn.disabled = clamped === 0;
    if (nextBtn) nextBtn.disabled = clamped === maxSpread;
    if (edgePrev) edgePrev.disabled = clamped === 0;
    if (edgeNext) edgeNext.disabled = clamped === maxSpread;
    tabBtns.forEach((tab) => {
      const target = Number(tab.getAttribute('data-go-spread'));
      const active = target === clamped;
      tab.classList.toggle('is-current', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  };

  if (prevBtn) prevBtn.addEventListener('click', () => setSpread(current - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => setSpread(current + 1));
  if (edgePrev) edgePrev.addEventListener('click', () => setSpread(current - 1));
  if (edgeNext) edgeNext.addEventListener('click', () => setSpread(current + 1));

  if (coverFace) {
    coverFace.addEventListener('click', () => {
      if (current === 0) setSpread(1);
    });
  }

  jumpBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.getAttribute('data-go-spread') || 0);
      setSpread(target);
    });
  });

  stage.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSpread(current + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSpread(current - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSpread(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSpread(maxSpread);
    }
  });

  setSpread(0);
};

renderScaleLedger(100);
wireScaleButtons();
wireMonographBook();
wireFilmstrip();
wireMonographDialog();
wireCommissionForm();
