(() => {
  'use strict';

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function copyWithFeedback(btn, text, idleLabel) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(() => {
        btn.textContent = 'Copied';
        window.setTimeout(() => { btn.textContent = idleLabel; }, 1600);
      }).catch(() => {
        btn.textContent = 'Copy manually';
        window.setTimeout(() => { btn.textContent = idleLabel; }, 1600);
      });
    }
  }

  function appendSignalGroup(parent, headingText, signals, noteText) {
    const card = el('div', 'signal-card');
    card.appendChild(el('p', 'card-tag', headingText));
    const list = el('div', 'check-list');
    signals.forEach((sig) => {
      const row = el('div', 'check-row');
      const st = String(sig.status || 'INCONCLUSIVE');
      const badgeCls = st === 'OBSERVED' ? 'check-badge is-signal-obs' : (st === 'NOT_DETECTED' ? 'check-badge is-warn' : 'check-badge is-signal-inc');
      row.appendChild(el('span', badgeCls, st));
      const body = el('div');
      body.appendChild(el('strong', '', String(sig.clause || '') + ' · ' + String(sig.area || '')));
      body.appendChild(el('p', 'tool-note', String(sig.evidence || '')));
      row.appendChild(body);
      list.appendChild(row);
    });
    card.appendChild(list);
    if (noteText) {
      card.appendChild(el('p', 'tool-note', noteText));
    }
    parent.appendChild(card);
  }

  function renderResult(out, data) {
    const frag = document.createDocumentFragment();
    const banner = el('div', 'score-banner');
    const left = el('div');
    left.appendChild(el('p', 'card-tag', data.domain + ' · Grade ' + data.grade));
    left.appendChild(el('div', 'score-num', String(data.score) + ' / 100'));
    banner.appendChild(left);

    const tlsText = data.tls && data.tls.version
      ? data.tls.version + ' · ' + String(data.tls.cipher || '') + (typeof data.tls.daysRemaining === 'number' ? ' · ' + data.tls.daysRemaining + 'd left' : '')
      : 'TLS unavailable';
    banner.appendChild(el('span', 'studio-status', tlsText));
    frag.appendChild(banner);

    const encDomain = encodeURIComponent(String(data.domain || ''));
    const shareUrl = 'https://audit.originzero.art/?domain=' + encDomain;
    const badgeUrl = 'https://audit.originzero.art/api/badge?domain=' + encDomain;
    const badgeMd = '[![originZero Audit](' + badgeUrl + ')](' + shareUrl + ')';

    // Evidence actions directly under banner for high visibility & truthful /api/report tracking
    const actions = el('div', 'studio-row');
    const dlJsonLink = el('a', 'studio-btn', 'Download Evidence JSON');
    dlJsonLink.href = '/api/report?domain=' + encDomain + '&format=json';
    dlJsonLink.setAttribute('download', String(data.domain || 'report').replace(/[^a-z0-9.-]/gi, '_') + '-evidence.json');
    actions.appendChild(dlJsonLink);

    const dlMdLink = el('a', 'studio-btn studio-btn-ghost', 'Download Evidence Markdown');
    dlMdLink.href = '/api/report?domain=' + encDomain + '&format=md';
    dlMdLink.setAttribute('download', String(data.domain || 'report').replace(/[^a-z0-9.-]/gi, '_') + '-evidence.md');
    actions.appendChild(dlMdLink);

    const copyShareBtn = el('button', 'studio-btn studio-btn-ghost', 'Copy Report Link');
    copyShareBtn.type = 'button';
    copyShareBtn.addEventListener('click', () => copyWithFeedback(copyShareBtn, shareUrl, 'Copy Report Link'));
    actions.appendChild(copyShareBtn);

    const copyBadgeBtn = el('button', 'studio-btn studio-btn-ghost', 'Copy Badge Markdown');
    copyBadgeBtn.type = 'button';
    copyBadgeBtn.addEventListener('click', () => copyWithFeedback(copyBadgeBtn, badgeMd, 'Copy Badge Markdown'));
    actions.appendChild(copyBadgeBtn);
    frag.appendChild(actions);

    if (data.evidenceSha256) {
      const hashBar = el('div', 'evidence-panel');
      hashBar.appendChild(el('p', 'card-tag', 'VERIFIABLE EVIDENCE SHA-256'));
      hashBar.appendChild(el('code', 'evidence-hash', String(data.evidenceSha256)));
      frag.appendChild(hashBar);
    }

    const badgeBox = el('div', 'badge-box');
    badgeBox.appendChild(el('p', 'card-tag', 'EMBEDDABLE README SCORE BADGE'));
    badgeBox.appendChild(el('pre', 'spec-code badge-snippet', badgeMd));
    frag.appendChild(badgeBox);

    const rawChecks = Array.isArray(data.checks) ? data.checks.slice() : [];
    const rank = { fail: 0, warn: 1, pass: 2 };
    rawChecks.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));

    const counts = { pass: 0, warn: 0, fail: 0 };
    rawChecks.forEach((c) => {
      if (c.status === 'pass') counts.pass += 1;
      else if (c.status === 'warn') counts.warn += 1;
      else counts.fail += 1;
    });

    const summaryStrip = el('div', 'audit-summary-strip');
    const mkFilter = (key, label) => {
      const b = el('button', key === 'all' ? 'filter-pill is-active' : 'filter-pill', label);
      b.type = 'button';
      b.setAttribute('data-audit-filter', key);
      return b;
    };
    summaryStrip.appendChild(mkFilter('all', 'All (' + rawChecks.length + ')'));
    if (counts.fail) summaryStrip.appendChild(mkFilter('fail', 'Failures (' + counts.fail + ')'));
    if (counts.warn) summaryStrip.appendChild(mkFilter('warn', 'Warnings (' + counts.warn + ')'));
    summaryStrip.appendChild(mkFilter('pass', 'Passed (' + counts.pass + ')'));
    frag.appendChild(summaryStrip);

    const list = el('div', 'check-list');
    const patches = [];
    rawChecks.forEach((chk) => {
      const row = el('div', 'check-row');
      row.setAttribute('data-status', chk.status);
      const badgeCls = chk.status === 'pass' ? 'check-badge is-pass' : (chk.status === 'warn' ? 'check-badge is-warn' : 'check-badge is-fail');
      row.appendChild(el('span', badgeCls, chk.status.toUpperCase()));
      const body = el('div');
      const title = el('strong', '', chk.label + ' (' + chk.earned + '/' + chk.weight + ')');
      body.appendChild(title);
      body.appendChild(el('p', 'tool-note', String(chk.detail || '').replace(/->/g, '\u2192')));
      if (chk.remediation) {
        patches.push('# ' + chk.label + '\n' + chk.remediation);
        const fix = el('pre', 'spec-code', chk.remediation);
        body.appendChild(fix);
      }
      row.appendChild(body);
      list.appendChild(row);
    });
    frag.appendChild(list);

    summaryStrip.querySelectorAll('[data-audit-filter]').forEach((fbtn) => {
      fbtn.addEventListener('click', () => {
        const key = fbtn.getAttribute('data-audit-filter');
        summaryStrip.querySelectorAll('[data-audit-filter]').forEach((b) => b.classList.toggle('is-active', b === fbtn));
        list.querySelectorAll('.check-row').forEach((r) => {
          r.hidden = key !== 'all' && r.getAttribute('data-status') !== key;
        });
      });
    });

    // External-only NIS2 Art. 21(2) & EU AI Act Art. 50 signals (NEVER legal compliance certification)
    const cs = data.complianceSignals;
    if (cs && typeof cs === 'object') {
      const sigPanel = el('div', 'evidence-panel');
      sigPanel.appendChild(el('p', 'card-tag', String(cs.label || 'EXTERNAL SIGNAL ONLY (NOT COMPLIANCE)')));
      sigPanel.appendChild(el('p', 'tool-note', String(cs.disclaimer || '')));
      const sGrid = el('div', 'signal-grid');
      if (cs.nis2Art21 && Array.isArray(cs.nis2Art21.signals)) {
        const unobs = Array.isArray(cs.nis2Art21.notExternallyObservable)
          ? 'Not externally observable (require internal audit): ' + cs.nis2Art21.notExternallyObservable.join(', ') + '.'
          : '';
        appendSignalGroup(sGrid, 'NIS2 Art. 21(2) External Signals', cs.nis2Art21.signals, unobs);
      }
      if (cs.euAiActArt50 && Array.isArray(cs.euAiActArt50.signals)) {
        appendSignalGroup(sGrid, 'EU AI Act Art. 50 External Heuristics', cs.euAiActArt50.signals, String(cs.euAiActArt50.scope || ''));
      }
      sigPanel.appendChild(sGrid);
      frag.appendChild(sigPanel);
    }

    if (patches.length) {
      const patchText = '# originZero.Art Audit Remediation for ' + data.domain + '\n\n' + patches.join('\n\n') + '\n';
      const remRow = el('div', 'studio-row');
      const dl = el('button', 'studio-btn', 'Download Remediation Patch');
      dl.type = 'button';
      dl.addEventListener('click', () => {
        const blob = new Blob([patchText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = data.domain.replace(/[^a-z0-9.-]/gi, '_') + '-remediation.txt';
        a.click();
        URL.revokeObjectURL(url);
      });
      remRow.appendChild(dl);
      frag.appendChild(remRow);

      const previewDet = el('details', 'deep-panel');
      const sum = el('summary', 'deep-summary');
      const st = el('span', 'deep-summary-text');
      st.appendChild(el('span', 'deep-kicker', 'REMEDIATION PATCH PREVIEW'));
      st.appendChild(el('span', 'deep-title', 'Inspect Copy-Paste Patch (' + patches.length + ' item' + (patches.length === 1 ? '' : 's') + ')'));
      sum.appendChild(st);
      sum.appendChild(el('span', 'deep-toggle'));
      const pb = el('div', 'deep-body');
      pb.appendChild(el('pre', 'spec-code', patchText));
      previewDet.appendChild(sum);
      previewDet.appendChild(pb);
      frag.appendChild(previewDet);
    }

    out.replaceChildren(frag);
  }

  function init() {
    const input = document.getElementById('audit-domain');
    const btn = document.getElementById('audit-run');
    const statusLine = document.getElementById('audit-live-status');
    const out = document.getElementById('audit-output');
    if (!input || !btn || !out) return;

    function setStatus(msg) {
      if (statusLine) statusLine.textContent = msg;
      else out.replaceChildren(el('p', 'studio-status', msg));
    }

    async function runScan(skipUrlUpdate) {
      const domain = input.value.trim();
      if (!domain) {
        setStatus('Enter a public domain such as originzero.art.');
        return;
      }
      if (!skipUrlUpdate && window.history && typeof window.history.replaceState === 'function') {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('domain', domain);
        window.history.replaceState(null, '', nextUrl.toString());
      }
      btn.disabled = true;
      setStatus('Running 21 TLS, header, DNS, RFC 9116, and /llms.txt checks for ' + domain + '...');
      out.replaceChildren();
      try {
        const res = await fetch('/api/audit?domain=' + encodeURIComponent(domain), { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) {
          setStatus(data.error || ('Request rejected (HTTP ' + res.status + ').'));
          return;
        }
        setStatus('Completed ' + String((data.checks || []).length) + ' checks for ' + data.domain + ': score ' + data.score + '/100 (Grade ' + data.grade + ').');
        renderResult(out, data);
      } catch (_) {
        setStatus('Audit API unreachable from this origin. Verify network connectivity.');
      } finally {
        btn.disabled = false;
      }
    }

    btn.addEventListener('click', () => runScan(false));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runScan(false);
      }
    });

    document.querySelectorAll('[data-sample-domain]').forEach((chip) => {
      chip.addEventListener('click', () => {
        input.value = chip.getAttribute('data-sample-domain') || '';
        runScan(false);
      });
    });

    const params = new URLSearchParams(window.location.search);
    const initialDomain = params.get('domain');
    if (initialDomain) {
      input.value = initialDomain.trim();
      runScan(true);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
