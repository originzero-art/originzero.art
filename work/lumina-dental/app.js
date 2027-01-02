'use strict';

const USD_FORMAT = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0
});

const PLAN_MULTIPLIERS = Object.freeze({
  single: 1,
  member: 0.88
});

function readSelectedEstimate() {
  const checkedPlan = document.querySelector('input[name="visit-plan"]:checked');
  const planKey = checkedPlan ? checkedPlan.value : 'single';
  const discount = PLAN_MULTIPLIERS[planKey] || 1;
  const rows = Array.from(document.querySelectorAll('.fee-check'));

  return rows.reduce(
    (acc, box) => {
      if (!box.checked) return acc;
      acc.lo += Math.round((Number(box.dataset.lo) || 0) * discount);
      acc.hi += Math.round((Number(box.dataset.hi) || 0) * discount);
      acc.mins += Number(box.dataset.mins) || 0;
      acc.count += 1;
      const label = box.parentElement ? box.parentElement.querySelector('.proc-title') : null;
      if (label) acc.names.push(label.textContent.trim());
      return acc;
    },
    { lo: 0, hi: 0, mins: 0, count: 0, planKey, names: [] }
  );
}

function paintEstimate() {
  const rangeOut = document.getElementById('fee-output');
  const durOut = document.getElementById('duration-output');
  const summary = readSelectedEstimate();
  if (rangeOut) {
    rangeOut.textContent = summary.count
      ? USD_FORMAT.format(summary.lo) + ' - ' + USD_FORMAT.format(summary.hi)
      : 'Select care items';
  }
  if (durOut) {
    const blocks = Math.max(1, Math.ceil(summary.mins / 45));
    durOut.textContent = summary.count
      ? 'Chair time: ' + summary.mins + ' minutes (' + blocks + (blocks === 1 ? ' visit block)' : ' visit blocks)')
      : 'Choose one or more procedures to calculate duration.';
  }
}

function toggleAtmosphere(btn) {
  const root = document.documentElement;
  const evening = root.getAttribute('data-atmosphere') === 'evening';
  const next = evening ? 'daylight' : 'evening';
  root.setAttribute('data-atmosphere', next);
  btn.textContent = evening ? 'Evening Mode' : 'Daylight Mode';
  btn.setAttribute('aria-pressed', evening ? 'false' : 'true');
}

function appendEstimateToNote() {
  const noteField = document.getElementById('visitor-note');
  if (!noteField) return;
  const est = readSelectedEstimate();
  const planText = est.planKey === 'member' ? 'Preventive Membership' : 'Single Visit';
  const listText = est.names.length ? est.names.join(', ') : 'Initial Consultation';
  noteField.value =
    'Selected plan: ' + planText +
    ' | Care: ' + listText +
    ' | Estimate: ' + USD_FORMAT.format(est.lo) + ' - ' + USD_FORMAT.format(est.hi) +
    ' (' + est.mins + ' min). Preferred timing: ';
  noteField.focus();
}

function sendVisitRequest(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const statusEl = document.getElementById('visit-status');
  const btn = document.getElementById('visit-submit');
  const nameEl = document.getElementById('visitor-name');
  const emailEl = document.getElementById('visitor-email');
  const noteEl = document.getElementById('visitor-note');
  const trapEl = document.getElementById('clinic-website');

  if (!form.checkValidity()) {
    form.reportValidity();
    if (statusEl) {
      statusEl.setAttribute('data-state', 'error');
      statusEl.textContent = 'Please provide your name, a valid email, and preferred timing.';
    }
    return;
  }

  if (btn) btn.disabled = true;
  if (statusEl) {
    statusEl.removeAttribute('data-state');
    statusEl.textContent = 'Sending your first-visit request...';
  }

  fetch('/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      concept: 'Lumina Studio',
      name: nameEl ? nameEl.value.trim() : '',
      email: emailEl ? emailEl.value.trim() : '',
      message: noteEl ? noteEl.value.trim() : '',
      website: trapEl ? trapEl.value.trim() : ''
    })
  })
    .then((response) =>
      response.json().catch(() => ({})).then((body) => ({ ok: response.ok, body }))
    )
    .then((result) => {
      if (!result.ok) {
        if (statusEl) {
          statusEl.setAttribute('data-state', 'error');
          statusEl.textContent = result.body.error || 'Unable to submit right now. Email contact@originzero.art.';
        }
        return;
      }
      form.reset();
      if (statusEl) {
        statusEl.setAttribute('data-state', 'sent');
        statusEl.textContent = 'Thank you. Our reception desk will reply with two calm time slots.';
      }
    })
    .catch(() => {
      if (statusEl) {
        statusEl.setAttribute('data-state', 'error');
        statusEl.textContent = 'Connection error. Please write to contact@originzero.art directly.';
      }
    })
    .finally(() => {
      if (btn) btn.disabled = false;
    });
}

const atmosphereBtn = document.getElementById('atmosphere-switch');
if (atmosphereBtn) {
  atmosphereBtn.addEventListener('click', () => toggleAtmosphere(atmosphereBtn));
}

const depthBtn = document.getElementById('depth-toggle');
if (depthBtn) {
  const reducedPref = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedPref) {
    document.documentElement.setAttribute('data-motion', 'reduced');
    depthBtn.textContent = 'Enable Motion';
    depthBtn.setAttribute('aria-pressed', 'true');
  }
  depthBtn.addEventListener('click', () => {
    const isReduced = document.documentElement.getAttribute('data-motion') === 'reduced';
    if (isReduced) {
      document.documentElement.removeAttribute('data-motion');
      depthBtn.textContent = 'Reduce Motion';
      depthBtn.setAttribute('aria-pressed', 'false');
    } else {
      document.documentElement.setAttribute('data-motion', 'reduced');
      depthBtn.textContent = 'Enable Motion';
      depthBtn.setAttribute('aria-pressed', 'true');
    }
  });
}

document.querySelectorAll('.fee-check, input[name="visit-plan"]').forEach((input) => {
  input.addEventListener('change', paintEstimate);
});

const copyBtn = document.getElementById('copy-estimate-btn');
if (copyBtn) {
  copyBtn.addEventListener('click', appendEstimateToNote);
}

const visitForm = document.getElementById('visit-form');
if (visitForm) {
  visitForm.addEventListener('submit', sendVisitRequest);
}

paintEstimate();
