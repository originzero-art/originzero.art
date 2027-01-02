const FIXTURES = Object.freeze({
  order: {
    id: 'ord_9481',
    event: 'order.created',
    currency: 'EUR',
    customer_email: 'buyer@shop.example',
    total: 99.5,
    status: 'paid'
  },
  lead: {
    id: 'lead_302',
    event: 'crm.lead_qualified',
    contact: 'Dana Novak',
    company: 'Northline GmbH',
    seats: 45,
    region: 'eu-central'
  },
  billing: {
    id: 'inv_2027_104',
    event: 'invoice.settled',
    amount_cents: 120000,
    currency: 'USD',
    retry_count: 0,
    idempotent: true
  }
});

function flattenObject(input, prefix, acc) {
  const out = acc || {};
  Object.entries(input).forEach(([k, v]) => {
    const key = prefix ? `${prefix}_${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      flattenObject(v, key, out);
    } else if (Array.isArray(v)) {
      out[key] = v.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join('|');
    } else {
      out[key] = v;
    }
  });
  return out;
}

function escapeCsvCell(val) {
  const str = String(val === undefined || val === null ? '' : val);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function escapeSqlLiteral(val) {
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function formatSink(parsed, target) {
  const flat = flattenObject(parsed, '', {});
  const keys = Object.keys(flat);
  if (keys.length === 0) return '-- empty object --';

  if (target === 'sql') {
    const cols = keys.join(', ');
    const vals = keys.map((k) => escapeSqlLiteral(flat[k])).join(', ');
    return `INSERT INTO webhook_events (${cols})\nVALUES (${vals});`;
  }
  if (target === 'canonical') {
    const sorted = keys.sort().reduce((memo, key) => {
      memo[key] = flat[key];
      return memo;
    }, {});
    return JSON.stringify(sorted, null, 2);
  }
  return `${keys.join(',')}\n${keys.map((k) => escapeCsvCell(flat[k])).join(',')}`;
}

function mountTransformer() {
  const input = document.getElementById('kxw-json-input');
  const output = document.getElementById('kxw-json-output');
  const formatSelect = document.getElementById('kxw-target-fmt');
  const formatBtn = document.getElementById('kxw-format-btn');
  const log = document.getElementById('kxw-parse-log');
  const presets = Array.from(document.querySelectorAll('.kxw-preset'));
  if (!input || !output || !formatSelect || !log) return;

  function runTransform() {
    const start = performance.now();
    try {
      const obj = JSON.parse(input.value);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        throw new Error('Root payload must be a JSON object.');
      }
      output.textContent = formatSink(obj, formatSelect.value);
      const elapsed = Math.max(1, Math.round(performance.now() - start));
      const fieldCount = Object.keys(flattenObject(obj, '', {})).length;
      log.classList.remove('is-warn');
      log.textContent = `OK: normalized ${fieldCount} fields to ${formatSelect.value.toUpperCase()} in ${elapsed}ms.`;
    } catch (err) {
      log.classList.add('is-warn');
      log.textContent = `SCHEMA ERROR: ${err.message}`;
      output.textContent = '// Fix JSON syntax on the left pane to resume output.';
    }
  }

  presets.forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.getAttribute('data-fixture') || 'order';
      presets.forEach((peer) => {
        const hit = peer === btn;
        peer.classList.toggle('is-active', hit);
        peer.setAttribute('aria-pressed', hit ? 'true' : 'false');
      });
      input.value = JSON.stringify(FIXTURES[name] || FIXTURES.order, null, 2);
      runTransform();
    });
  });

  if (formatBtn) {
    formatBtn.addEventListener('click', () => {
      try {
        input.value = JSON.stringify(JSON.parse(input.value), null, 2);
        runTransform();
      } catch (err) {
        log.classList.add('is-warn');
        log.textContent = `FORMAT ERROR: ${err.message}`;
      }
    });
  }

  input.value = JSON.stringify(FIXTURES.order, null, 2);
  input.addEventListener('input', runTransform);
  formatSelect.addEventListener('change', runTransform);
  runTransform();
}

function mountThroughput() {
  const eventsEl = document.getElementById('kxw-events');
  const sizeEl = document.getElementById('kxw-size');
  const eventsLbl = document.getElementById('kxw-events-lbl');
  const sizeLbl = document.getElementById('kxw-size-lbl');
  const ingressOut = document.getElementById('kxw-ingress-gb');
  const peakOut = document.getElementById('kxw-peak-rps');
  const tierOut = document.getElementById('kxw-tier-name');
  const costOut = document.getElementById('kxw-est-cost');
  const retBtns = Array.from(document.querySelectorAll('.kxw-ret-btn'));
  let retentionDays = 30;

  function recompute() {
    if (!eventsEl || !sizeEl) return;
    const thousands = Number(eventsEl.value);
    const totalEvents = thousands * 1000;
    const kb = Number(sizeEl.value);
    const monthlyGb = (totalEvents * kb) / (1024 * 1024);
    const peakRps = (totalEvents / 2592000) * 32;
    const retMultiplier = retentionDays === 90 ? 1.35 : retentionDays === 30 ? 1.12 : 1;

    let tier = 'Starter';
    let base = 39;
    if (thousands > 1500) {
      tier = 'Scale';
      base = 249;
    } else if (thousands > 300) {
      tier = 'Growth';
      base = 99;
    }

    const totalCost = Math.round((base + monthlyGb * 1.4 + thousands * 0.08) * retMultiplier);

    if (eventsLbl) eventsLbl.textContent = totalEvents.toLocaleString('en-US');
    if (sizeLbl) sizeLbl.textContent = `${kb} KB`;
    if (ingressOut) ingressOut.textContent = `${monthlyGb.toFixed(2)} GB`;
    if (peakOut) peakOut.textContent = `${peakRps.toFixed(1)} req/s`;
    if (tierOut) tierOut.textContent = tier;
    if (costOut) costOut.textContent = `$${totalCost}/mo`;
  }

  retBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      retentionDays = Number(btn.getAttribute('data-days') || 30);
      retBtns.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      recompute();
    });
  });

  if (eventsEl) eventsEl.addEventListener('input', recompute);
  if (sizeEl) sizeEl.addEventListener('input', recompute);
  recompute();
}

function mountDispatch() {
  const form = document.getElementById('kxw-dispatch-form');
  const sendBtn = document.getElementById('kxw-send-btn');
  const log = document.getElementById('kxw-dispatch-log');
  if (!form || !log) return;

  function serializeInquiry() {
    const nameEl = form.elements.namedItem('name');
    const emailEl = form.elements.namedItem('email');
    const volumeEl = form.elements.namedItem('volume');
    const msgEl = form.elements.namedItem('message');
    const trapEl = form.elements.namedItem('website');
    return {
      ok: Boolean(nameEl && emailEl && msgEl && nameEl.checkValidity() && emailEl.checkValidity() && msgEl.checkValidity()),
      payload: {
        name: nameEl ? nameEl.value.trim() : '',
        email: emailEl ? emailEl.value.trim() : '',
        concept: 'Kinetix Cloud',
        website: trapEl ? trapEl.value.trim() : '',
        message: `[Volume: ${volumeEl ? volumeEl.value : 'Unspecified'}] ${msgEl ? msgEl.value.trim() : ''}`
      }
    };
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const record = serializeInquiry();
    if (!record.ok) {
      log.classList.add('is-warn');
      log.textContent = 'ERR 400: supply name, valid email, and engineering message (min 10 chars).';
      return;
    }

    log.classList.remove('is-warn');
    log.textContent = 'POST /api/contact -> transmitting JSON payload...';
    if (sendBtn) sendBtn.disabled = true;

    const req = new Request('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record.payload)
    });

    fetch(req)
      .then((res) => res.json().catch(() => ({})).then((body) => ({ res, body })))
      .then(({ res, body }) => {
        if (!res.ok) {
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        log.textContent = `200 OK: ${body.message || 'inquiry queued for solutions engineering.'}`;
        form.reset();
      })
      .catch((err) => {
        log.classList.add('is-warn');
        log.textContent = `FAIL: ${err.message || 'network error'} · fallback: contact@originzero.art`;
      })
      .finally(() => {
        if (sendBtn) sendBtn.disabled = false;
      });
  });
}

function mountRailHighlight() {
  const links = Array.from(document.querySelectorAll('.kxw-node'));
  links.forEach((link) => {
    link.addEventListener('click', () => {
      links.forEach((node) => node.classList.toggle('is-current', node === link));
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  mountRailHighlight();
  mountTransformer();
  mountThroughput();
  mountDispatch();
});
