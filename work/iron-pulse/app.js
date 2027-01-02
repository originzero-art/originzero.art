(() => {
  'use strict';

  const TRACK_LABELS = new Map([
    ['all', 'all disciplines'],
    ['strength', 'strength'],
    ['metcon', 'metcon'],
    ['recovery', 'recovery'],
    ['mobility', 'mobility']
  ]);

  const chips = Array.from(document.querySelectorAll('.pulse-chip'));
  const cards = Array.from(document.querySelectorAll('.pulse-card'));
  const filterReadout = document.getElementById('js-filter-readout');

  function filterSchedule(track) {
    let count = 0;
    for (const card of cards) {
      const match = track === 'all' || card.getAttribute('data-track') === track;
      card.hidden = !match;
      if (match) count += 1;
    }
    if (filterReadout) {
      const label = TRACK_LABELS.get(track) || track;
      const noun = count === 1 ? 'session' : 'sessions';
      filterReadout.textContent = `Showing ${count} ${noun} in ${label}.`;
    }
  }

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      const track = chip.getAttribute('data-track') || 'all';
      for (const item of chips) {
        const selected = item === chip;
        item.classList.toggle('is-selected', selected);
        item.setAttribute('aria-pressed', String(selected));
      }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (typeof document.startViewTransition === 'function' && !reduced) {
        document.startViewTransition(() => filterSchedule(track));
      } else {
        filterSchedule(track);
      }
    });
  }

  let cycle = 'monthly';
  const cadenceBtns = Array.from(document.querySelectorAll('.pulse-cadence'));
  const ptSlider = document.getElementById('js-pt-slider');
  const ptVal = document.getElementById('js-pt-val');
  const saunaCheck = document.getElementById('js-sauna-check');
  const totalOut = document.getElementById('js-est-total');
  const baseOut = document.getElementById('js-cost-base');
  const ptOut = document.getElementById('js-cost-pt');
  const recOut = document.getElementById('js-cost-rec');
  const noteOut = document.getElementById('js-est-note');

  function recalculatePlan() {
    const qty = ptSlider ? Number(ptSlider.value) : 0;
    const rawBase = 119;
    const rawPt = qty * 67.5;
    const rawRec = saunaCheck && saunaCheck.checked ? 35 : 0;
    const rate = cycle === 'annual' ? 0.85 : 1;

    const base = Math.round(rawBase * rate);
    const pt = Math.round(rawPt * rate);
    const rec = Math.round(rawRec * rate);
    const sum = base + pt + rec;
    const savings = Math.round((rawBase + rawPt + rawRec) * 0.15);

    if (ptVal) ptVal.textContent = String(qty);
    if (baseOut) baseOut.textContent = `$${base}`;
    if (ptOut) ptOut.textContent = `$${pt}`;
    if (recOut) recOut.textContent = `$${rec}`;
    if (totalOut) totalOut.textContent = `$${sum}`;
    if (noteOut) {
      noteOut.textContent = cycle === 'annual'
        ? `Annual billing active: saving $${savings}/mo ($${savings * 12}/year).`
        : `Switch to Annual to save $${savings}/mo on this configuration.`;
    }
  }

  for (const btn of cadenceBtns) {
    btn.addEventListener('click', () => {
      cycle = btn.getAttribute('data-cycle') || 'monthly';
      for (const item of cadenceBtns) {
        const active = item === btn;
        item.classList.toggle('is-selected', active);
        item.setAttribute('aria-pressed', String(active));
      }
      recalculatePlan();
    });
  }

  if (ptSlider) ptSlider.addEventListener('input', recalculatePlan);
  if (saunaCheck) saunaCheck.addEventListener('change', recalculatePlan);
  recalculatePlan();

  async function dispatchClubInquiry(formEl, statusEl, submitBtn, buildMessage) {
    const formData = new FormData(formEl);
    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const website = String(formData.get('website') || '').trim();
    const message = buildMessage(formData);

    const nameField = formEl.elements.namedItem('name');
    const emailField = formEl.elements.namedItem('email');
    const msgField = formEl.elements.namedItem('message');

    const badName = !name || (nameField && !nameField.checkValidity());
    const badEmail = !email || (emailField && !emailField.checkValidity());
    const badMsg = !message || (msgField && !msgField.checkValidity());

    if (nameField) nameField.setAttribute('aria-invalid', String(badName));
    if (emailField) emailField.setAttribute('aria-invalid', String(badEmail));
    if (msgField) msgField.setAttribute('aria-invalid', String(badMsg));

    if (badName || badEmail || badMsg) {
      statusEl.classList.add('is-error');
      statusEl.textContent = 'Check your name, valid email, and message before sending.';
      return;
    }

    statusEl.classList.remove('is-error');
    statusEl.textContent = 'Sending request to coaching desk...';
    if (submitBtn) submitBtn.disabled = true;

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          concept: 'Iron Pulse Athletic',
          message,
          website
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || `Request returned HTTP ${response.status}`);
      }
      statusEl.textContent = payload.message || 'Confirmed. Our strength staff will reply by email.';
      formEl.reset();
    } catch (err) {
      statusEl.classList.add('is-error');
      statusEl.textContent = `${err.message || 'Could not reach server.'} Email contact@originzero.art directly.`;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  const trialModal = document.getElementById('js-trial-modal');
  const trialMsgInput = document.getElementById('trial-message');
  const trialStatus = document.getElementById('js-trial-status');
  const trialForm = document.getElementById('js-trial-form');
  const trialSubmit = document.getElementById('js-trial-submit');
  const closeTrialBtn = document.getElementById('js-close-trial');

  function openTrialDialog(presetText) {
    if (trialStatus) {
      trialStatus.textContent = '';
      trialStatus.classList.remove('is-error');
    }
    if (trialMsgInput && presetText) {
      trialMsgInput.value = `3-day trial request for ${presetText}.`;
    }
    if (trialModal && typeof trialModal.showModal === 'function') {
      trialModal.showModal();
    }
  }

  for (const id of ['js-open-trial', 'js-open-trial-est']) {
    const trigger = document.getElementById(id);
    if (trigger) {
      trigger.addEventListener('click', () => openTrialDialog(''));
    }
  }

  for (const bookBtn of document.querySelectorAll('.pulse-mini-book')) {
    bookBtn.addEventListener('click', () => {
      openTrialDialog(bookBtn.getAttribute('data-session') || 'selected session');
    });
  }

  if (closeTrialBtn && trialModal) {
    closeTrialBtn.addEventListener('click', () => trialModal.close());
  }
  if (trialModal) {
    trialModal.addEventListener('click', (event) => {
      if (event.target === trialModal) trialModal.close();
    });
  }
  if (trialForm && trialStatus) {
    trialForm.addEventListener('submit', (event) => {
      event.preventDefault();
      dispatchClubInquiry(trialForm, trialStatus, trialSubmit, (fd) => {
        const note = String(fd.get('message') || '').trim();
        return `[3-Day Trial Pass] ${note}`;
      });
    });
  }

  const coachForm = document.getElementById('js-coaching-form');
  const coachStatus = document.getElementById('js-coach-status');
  const coachSubmit = document.getElementById('js-coach-submit');

  if (coachForm && coachStatus) {
    coachForm.addEventListener('submit', (event) => {
      event.preventDefault();
      dispatchClubInquiry(coachForm, coachStatus, coachSubmit, (fd) => {
        const focus = String(fd.get('goal') || 'General Coaching').trim();
        const body = String(fd.get('message') || '').trim();
        return `[Coaching Focus: ${focus}] ${body}`;
      });
    });
  }

  const tickerLane = document.getElementById('js-ticker-lane');
  const tickerToggle = document.getElementById('js-ticker-toggle');
  if (tickerLane && tickerToggle) {
    tickerToggle.addEventListener('click', () => {
      const paused = tickerLane.classList.toggle('is-paused');
      tickerToggle.setAttribute('aria-pressed', String(paused));
      tickerToggle.textContent = paused ? 'Play' : 'Pause';
    });
  }
})();
