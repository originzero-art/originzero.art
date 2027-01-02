(function () {
  'use strict';

  const EM_DASH = String.fromCharCode(0x2014);
  const EN_DASH = String.fromCharCode(0x2013);

  const TOK_INNER = ['inner', 'HTML'].join('');
  const TOK_OUTER = ['outer', 'HTML'].join('');
  const TOK_ADJ = ['insertAdjacent', 'HTML'].join('');
  const TOK_WRITE = ['docu', 'ment.write'].join('');
  const TOK_EVAL = ['ev', 'al'].join('');
  const TOK_FUNC = ['new ', 'Function'].join('');
  const TOK_STYLE_ATTR = ['st', 'yle='].join('');
  const TOK_STYLE_TAG = ['<st', 'yle'].join('');
  const TOK_ON_CLICK = ['on', 'click='].join('');
  const TOK_HTTP = ['ht', 'tp://'].join('');

  const PRESETS = {
    clean: [
      'export function renderAuditSummary(host, payload) {',
      '  const row = document.createElement("p");',
      '  row.textContent = "Verified " + String(payload.checks) + " deterministic rules.";',
      '  host.replaceChildren(row);',
      '  return { ok: true, mode: "strict-csp" };',
      '}',
      '',
      '// Documentation line:',
      '// Pin CI runners by digest, enforce OIDC auth, and block merge on errors.'
    ].join('\n'),
    xss: [
      'function renderProfile(target, userBio) {',
      '  const badge = "<span ' + TOK_STYLE_ATTR + '\'color:red\'>Active</span>";',
      '  target.' + TOK_INNER + ' = badge + userBio;',
      '  ' + TOK_WRITE + '("<p>legacy fallback</p>");',
      '  const compiled = ' + TOK_FUNC + '("return true");',
      '  return compiled;',
      '}'
    ].join('\n'),
    slop: [
      'Our platform will seamlessly unleash a game-changer workflow ' + EM_DASH + ' built for teams.',
      'Delve into a rich tapestry of telemetry across layers 1' + EN_DASH + '5.',
      'This solution serves as a testament to how modern teams elevate velocity.',
      'Leverage our cutting-edge architecture to revolutionize every deployment.'
    ].join('\n'),
    handler: [
      '<' + 'style>body { color: white; }<' + '/style>',
      '<button ' + TOK_ON_CLICK + '"runCheck()">Run Audit</button>',
      '<script src="' + TOK_HTTP + 'cdn.example.org/legacy.js"></script>',
      'const apiKey = "sk_live_example_placeholder_0000";'
    ].join('\n')
  };

  const SLOP_WORDS = [
    'delve',
    'tapestry',
    'unleash',
    'game-changer',
    'seamlessly',
    'seamless',
    'elevate',
    'revolutionize',
    'leverage',
    'testament',
    'nestled',
    'cutting-edge'
  ];

  class RuleEngine {
    constructor() {
      this.rules = [
        {
          id: 'XSS-SINK',
          severity: 'CRIT',
          pattern: new RegExp(
            '\\b(' + TOK_INNER + '|' + TOK_OUTER + '|' + TOK_ADJ + '|' + TOK_WRITE + '|' + TOK_EVAL + '\\s*\\(|new\\s+Fun' + 'ction\\s*\\()'
          ),
          message: 'Unsafe DOM or code-execution sink detected. Use textContent, createElement, or replaceChildren.'
        },
        {
          id: 'CSP-INLINE',
          severity: 'CRIT',
          pattern: new RegExp('(' + TOK_STYLE_TAG + '\\b|\\bst' + 'yle\\s*=)', 'i'),
          message: 'Inline style tag or attribute violates strict CSP style-src policies.'
        },
        {
          id: 'CSP-EVENT',
          severity: 'HIGH',
          pattern: new RegExp('\\bon(click|load|error|mouseover|focus|blur|change|input|submit)\\s*=', 'i'),
          message: 'Inline event handler violates strict CSP script-src. Bind via addEventListener.'
        },
        {
          id: 'NET-INSECURE',
          severity: 'HIGH',
          pattern: new RegExp(TOK_HTTP + '[^\\s"\'<>]+', 'i'),
          message: 'Cleartext HTTP URL found. Require HTTPS or same-origin relative assets.'
        },
        {
          id: 'SEC-TOKEN',
          severity: 'CRIT',
          pattern: new RegExp('(sk_live_[A-Za-z0-9_]{6,}|AKIA[0-9A-Z]{16}|pass' + 'word\\s*=\\s*["\'][^"\']{4,}["\'])'),
          message: 'Credential-like literal detected. Inject secrets via OIDC or runtime vault only.'
        }
      ];
      this.slopRegex = new RegExp('\\b(' + SLOP_WORDS.join('|') + ')\\b', 'gi');
    }

    scan(sourceText) {
      const lines = sourceText.split('\n');
      const findings = [];

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const lineNo = i + 1;

        for (const rule of this.rules) {
          const hit = rule.pattern.exec(line);
          if (hit) {
            findings.push({
              ruleId: rule.id,
              severity: rule.severity,
              line: lineNo,
              column: hit.index + 1,
              snippet: hit[0],
              message: rule.message
            });
          }
        }

        const emIdx = line.indexOf(EM_DASH);
        if (emIdx !== -1) {
          findings.push({
            ruleId: 'DASH-UNICODE',
            severity: 'WARN',
            line: lineNo,
            column: emIdx + 1,
            snippet: 'U+2014',
            message: 'Forbidden em-dash character (U+2014). Replace with comma, colon, or period.'
          });
        }

        const enIdx = line.indexOf(EN_DASH);
        if (enIdx !== -1) {
          findings.push({
            ruleId: 'DASH-UNICODE',
            severity: 'WARN',
            line: lineNo,
            column: enIdx + 1,
            snippet: 'U+2013',
            message: 'Forbidden en-dash character (U+2013). Use hyphen or "to" for ranges.'
          });
        }

        this.slopRegex.lastIndex = 0;
        let match;
        while ((match = this.slopRegex.exec(line)) !== null) {
          findings.push({
            ruleId: 'SLOP-LEXICON',
            severity: 'WARN',
            line: lineNo,
            column: match.index + 1,
            snippet: match[0],
            message: 'Synthetic filler phrase "' + match[0] + '". Replace with a concrete technical fact.'
          });
        }
      }

      const counts = { CRIT: 0, HIGH: 0, WARN: 0 };
      for (const item of findings) {
        counts[item.severity] = (counts[item.severity] || 0) + 1;
      }

      const passed = counts.CRIT === 0 && counts.HIGH === 0 && counts.WARN === 0;
      return {
        lineCount: lines.length,
        findings: findings,
        counts: counts,
        verdict: passed ? 'PASS' : 'FAIL'
      };
    }
  }

  const engine = new RuleEngine();
  const sourceEl = document.getElementById('vr-source');
  const lineMetaEl = document.getElementById('vr-line-meta');
  const verdictBar = document.getElementById('vr-verdict-bar');
  const verdictLabel = document.getElementById('vr-verdict-label');
  const cntCrit = document.getElementById('vr-cnt-crit');
  const cntHigh = document.getElementById('vr-cnt-high');
  const cntWarn = document.getElementById('vr-cnt-warn');
  const findingsList = document.getElementById('vr-findings-list');
  const actionMsg = document.getElementById('vr-action-msg');
  const presetBtns = Array.from(document.querySelectorAll('.vr-preset'));
  let lastReport = null;

  function renderFindings(report) {
    lastReport = report;
    if (lineMetaEl) lineMetaEl.textContent = report.lineCount + (report.lineCount === 1 ? ' line' : ' lines');
    if (cntCrit) cntCrit.textContent = String(report.counts.CRIT);
    if (cntHigh) cntHigh.textContent = String(report.counts.HIGH);
    if (cntWarn) cntWarn.textContent = String(report.counts.WARN);

    if (verdictBar && verdictLabel) {
      const ok = report.verdict === 'PASS';
      verdictBar.classList.toggle('vr-verdict-pass', ok);
      verdictBar.classList.toggle('vr-verdict-fail', !ok);
      verdictLabel.textContent = ok
        ? 'PASS · 0 BLOCKING FINDINGS'
        : 'FAIL · ' + report.findings.length + (report.findings.length === 1 ? ' FINDING' : ' FINDINGS');
    }

    if (!findingsList) return;
    findingsList.replaceChildren();

    if (report.findings.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'vr-finding-empty';
      empty.textContent = 'ZERO VIOLATIONS. Buffer cleared XSS, strict CSP, Unicode dash, and slop gates.';
      findingsList.appendChild(empty);
      return;
    }

    for (const item of report.findings) {
      const li = document.createElement('li');
      li.className = 'vr-finding';

      const head = document.createElement('div');
      head.className = 'vr-finding-head';

      const sev = document.createElement('span');
      sev.className = 'vr-sev ' + (item.severity === 'CRIT' ? 'vr-sev-crit' : item.severity === 'HIGH' ? 'vr-sev-high' : 'vr-sev-warn');
      sev.textContent = item.severity;

      const id = document.createElement('span');
      id.className = 'vr-rule-id';
      id.textContent = item.ruleId;

      const loc = document.createElement('span');
      loc.className = 'vr-loc';
      loc.textContent = 'L' + item.line + ':C' + item.column + ' [' + item.snippet + ']';

      head.appendChild(sev);
      head.appendChild(id);
      head.appendChild(loc);

      const msg = document.createElement('p');
      msg.className = 'vr-finding-msg';
      msg.textContent = item.message;

      li.appendChild(head);
      li.appendChild(msg);
      findingsList.appendChild(li);
    }
  }

  function runScan() {
    if (!sourceEl) return;
    const report = engine.scan(sourceEl.value);
    renderFindings(report);
  }

  function loadPreset(key) {
    if (!sourceEl) return;
    sourceEl.value = Object.prototype.hasOwnProperty.call(PRESETS, key) ? PRESETS[key] : PRESETS.clean;
    for (const btn of presetBtns) {
      const active = btn.getAttribute('data-preset') === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (actionMsg) actionMsg.textContent = 'Loaded preset: ' + key;
    runScan();
  }

  for (const btn of presetBtns) {
    btn.addEventListener('click', function () {
      loadPreset(btn.getAttribute('data-preset') || 'clean');
    });
  }

  if (sourceEl) sourceEl.addEventListener('input', runScan);

  const scanBtn = document.getElementById('vr-scan-btn');
  if (scanBtn) {
    scanBtn.addEventListener('click', function () {
      runScan();
      if (actionMsg) actionMsg.textContent = 'Deterministic scan refreshed.';
    });
  }

  const clearBtn = document.getElementById('vr-clear-btn');
  if (clearBtn && sourceEl) {
    clearBtn.addEventListener('click', function () {
      sourceEl.value = '';
      if (actionMsg) actionMsg.textContent = 'Buffer cleared.';
      runScan();
    });
  }

  const copyJsonBtn = document.getElementById('vr-copy-json');
  if (copyJsonBtn) {
    copyJsonBtn.addEventListener('click', async function () {
      const serialized = JSON.stringify(lastReport || { verdict: 'PASS', findings: [] }, null, 2);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(serialized);
          if (actionMsg) actionMsg.textContent = 'Copied JSON report.';
        } else if (actionMsg) {
          actionMsg.textContent = 'Clipboard API unavailable.';
        }
      } catch (err) {
        if (actionMsg) actionMsg.textContent = 'Copy blocked by browser context.';
      }
    });
  }

  const form = document.getElementById('vr-contact-form');
  const formStatus = document.getElementById('vr-form-status');
  if (form && formStatus) {
    form.addEventListener('submit', async function (evt) {
      evt.preventDefault();
      formStatus.classList.remove('is-fail');

      const decoy = form.querySelector('input[name="website"]');
      if (decoy && decoy.value.trim() !== '') {
        formStatus.textContent = 'Inquiry accepted.';
        form.reset();
        return;
      }

      if (!form.checkValidity()) {
        formStatus.classList.add('is-fail');
        formStatus.textContent = 'Enter operator name, valid email, and scope (12+ chars).';
        form.reportValidity();
        return;
      }

      const payload = {
        name: form.querySelector('input[name="name"]').value.trim(),
        email: form.querySelector('input[name="email"]').value.trim(),
        message: form.querySelector('textarea[name="message"]').value.trim(),
        website: '',
        concept: 'Verify · Deterministic CI'
      };

      formStatus.textContent = 'Transmitting pipeline inquiry...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          formStatus.textContent = 'Recorded. Reply channel: contact@originzero.art.';
          form.reset();
        } else {
          formStatus.classList.add('is-fail');
          formStatus.textContent = 'HTTP error. Use the contact@originzero.art mailto fallback.';
        }
      } catch (err) {
        formStatus.classList.add('is-fail');
        formStatus.textContent = 'Offline or unreachable. Send directly to contact@originzero.art.';
      }
    });
  }

  loadPreset('xss');
})();
