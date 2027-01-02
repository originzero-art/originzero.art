/* Codex MMXXVII · 3D Book Engine, Astrolabe Canvas, Local Marginalia & Keepsake Export */
(function () {
  'use strict';

  var AXIOMS = [
    {
      roman: 'I',
      theme: 'CLARITY',
      spread: 1,
      quote: 'When answers become free, the craft moves upstream into the question.',
      gloss: 'Abundant synthesis punishes vague intent. The builder who defines the constraint before prompting saves days of polishing the wrong shape.',
      practice: 'Write one sentence stating what must be false before asking for options.'
    },
    {
      roman: 'II',
      theme: 'VERIFICATION',
      spread: 1,
      quote: 'Let machines draft at full speed; let deterministic tests sign the receipt.',
      gloss: 'Fluency feels identical to truth until reality sends the invoice. Measure every output against an oracle that cannot flatter you.',
      practice: 'Write the failure check first whenever an automated pipeline moves fast.'
    },
    {
      roman: 'III',
      theme: 'ATTENTION',
      spread: 2,
      quote: 'Silence is now a luxury material; spend it on fewer things that actually compound.',
      gloss: 'Every open tab taxes the same finite mind. Close nine tolerable loops so one remarkable piece of work can finish cleanly.',
      practice: 'Silence non-essential notifications for ninety unbroken minutes each morning.'
    },
    {
      roman: 'IV',
      theme: 'RESTRAINT',
      spread: 2,
      quote: 'Subtract one layer before you add a feature, then listen to what remains.',
      gloss: 'Complexity arrives disguised as ambition and stays disguised as maintenance. Elegance is the discipline of removing the clever part nobody needed.',
      practice: 'Delete one ornament, step, or toggle that serves habit rather than the reader.'
    },
    {
      roman: 'V',
      theme: 'OWNERSHIP',
      spread: 3,
      quote: 'Never outsource a decision whose failure you are unwilling to read at three in the morning.',
      gloss: 'Tools amplify judgment; they never carry liability. Keep accountability human, written, and traceable to a single calm hand.',
      practice: 'Put one clear owner name and rollback note beside every irreversible change.'
    },
    {
      roman: 'VI',
      theme: 'CRAFT',
      spread: 3,
      quote: 'Speed wins attention for a second; proportion earns trust for a decade.',
      gloss: 'Visitors sense rushed alignment long before they read a sentence. Give edges air, align every rule, and let quiet precision speak first.',
      practice: 'Inspect spacing, margins, and line length once with fresh eyes before publishing.'
    },
    {
      roman: 'VII',
      theme: 'EVIDENCE',
      spread: 4,
      quote: 'Replace every comforting claim with one reproducible step anyone can rerun.',
      gloss: 'Confidence without lineage decays into theater. Show the source, mark the assumption, and leave the ledger open for challenge.',
      practice: 'Pair every assertion in your memo with one verifiable link or check.'
    },
    {
      roman: 'VIII',
      theme: 'TIME',
      spread: 4,
      quote: 'Design for the reader who arrives tired, on a small screen, with two minutes left.',
      gloss: 'Empathy is measurable in legible contrast, honest hierarchy, and zero friction. Respecting a stranger hour is the rarest form of hospitality.',
      practice: 'Read your own work at arm length on a phone before showing it to anyone else.'
    },
    {
      roman: 'IX',
      theme: 'ADAPTATION',
      spread: 5,
      quote: 'Keep your principles etched in stone and your numbers computed from live ground.',
      gloss: 'Hardcoded snapshots age the moment the world turns. Bind structure to durable values and let every changing fact derive itself fresh.',
      practice: 'Replace one static count or copied figure with a live calculation today.'
    },
    {
      roman: 'X',
      theme: 'BEGINNING',
      spread: 5,
      quote: 'A small finished artifact outranks an infinite cathedral that never leaves the draft.',
      gloss: 'Momentum is born from closing loops, not widening plans. Ship the first honest edition today, learn from contact, and bind volume two tomorrow.',
      practice: 'Name one piece of work that can finish cleanly before dusk, and ship it whole.'
    }
  ];

  var SPREAD_LABELS = [
    'Cover closed · Select Open or press Right Arrow',
    'Spread I to II · Clarity & Verification',
    'Spread III to IV · Attention & Restraint',
    'Spread V to VI · Ownership & Craft',
    'Spread VII to VIII · Evidence & Time',
    'Spread IX to X · Adaptation & Beginning',
    'Edition Colophon & Keepsake'
  ];

  var NOTE_KEY_PREFIX = 'wx_codex_note_v1_';
  var bookEl = document.getElementById('wx-book');
  var leaves = Array.from(document.querySelectorAll('.wx-leaf'));
  var ribbonBtns = Array.from(document.querySelectorAll('.wx-ribbon-btn'));
  var prevBtn = document.getElementById('wx-prev-btn');
  var nextBtn = document.getElementById('wx-next-btn');
  var statusEl = document.getElementById('wx-spread-status');
  var deskStage = document.getElementById('wx-desk-stage');
  var noteInput = document.getElementById('wx-note-input');
  var noteScope = document.getElementById('wx-note-scope');

  var mNum = document.getElementById('wx-m-num');
  var mTheme = document.getElementById('wx-m-theme');
  var mQuote = document.getElementById('wx-m-quote');
  var mGloss = document.getElementById('wx-m-gloss');
  var mPractice = document.getElementById('wx-m-practice');

  var spreadIndex = 0;
  var mobileIndex = 0;
  var isNarrow = function () { return window.innerWidth <= 900; };

  function loadNote(slot) {
    try {
      return window.localStorage.getItem(NOTE_KEY_PREFIX + slot) || '';
    } catch (_e) {
      return '';
    }
  }

  function saveNote(slot, val) {
    try {
      window.localStorage.setItem(NOTE_KEY_PREFIX + slot, val);
    } catch (_e) {
      return;
    }
  }

  function renderMobileCard() {
    var ax = AXIOMS[mobileIndex];
    if (!ax || !mNum) return;
    mNum.textContent = ax.roman;
    mTheme.textContent = ax.theme;
    mQuote.textContent = ax.quote;
    mGloss.textContent = ax.gloss;
    mPractice.textContent = 'Practice: ' + ax.practice;
    if (statusEl) {
      statusEl.textContent = 'Axiom ' + ax.roman + ' of ' + AXIOMS.length + ' · ' + ax.theme;
    }
    if (prevBtn) prevBtn.disabled = mobileIndex <= 0;
    if (nextBtn) nextBtn.disabled = mobileIndex >= AXIOMS.length - 1;
    if (noteScope) noteScope.textContent = 'Axiom ' + ax.roman;
    if (noteInput) noteInput.value = loadNote('m_' + ax.roman);
  }

  function renderSpread(target) {
    spreadIndex = Math.max(0, Math.min(6, target));
    if (bookEl) {
      bookEl.setAttribute('data-spread', String(spreadIndex));
    }
    leaves.forEach(function (leaf) {
      var idx = Number(leaf.getAttribute('data-leaf'));
      leaf.classList.toggle('is-turned', idx < spreadIndex);
    });
    ribbonBtns.forEach(function (btn) {
      var j = Number(btn.getAttribute('data-jump'));
      btn.classList.toggle('is-current', j === spreadIndex);
    });
    if (isNarrow()) {
      renderMobileCard();
      return;
    }
    if (prevBtn) prevBtn.disabled = spreadIndex <= 0;
    if (nextBtn) nextBtn.disabled = spreadIndex >= 6;
    if (statusEl) statusEl.textContent = SPREAD_LABELS[spreadIndex];
    if (noteScope) noteScope.textContent = SPREAD_LABELS[spreadIndex].split(' · ')[0];
    if (noteInput) noteInput.value = loadNote('s_' + spreadIndex);
  }

  function stepPrev() {
    if (isNarrow()) {
      mobileIndex = Math.max(0, mobileIndex - 1);
      renderMobileCard();
    } else {
      renderSpread(spreadIndex - 1);
    }
  }

  function stepNext() {
    if (isNarrow()) {
      mobileIndex = Math.min(AXIOMS.length - 1, mobileIndex + 1);
      renderMobileCard();
    } else {
      renderSpread(spreadIndex + 1);
    }
  }

  if (prevBtn) prevBtn.addEventListener('click', stepPrev);
  if (nextBtn) nextBtn.addEventListener('click', stepNext);

  var openNowBtn = document.getElementById('wx-open-now');
  if (openNowBtn) {
    openNowBtn.addEventListener('click', function () {
      document.body.setAttribute('data-view', 'codex');
      syncModeChips('codex');
      renderSpread(1);
      var sec = document.getElementById('wx-codex-section');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  var coverTrigger = document.getElementById('wx-cover-trigger');
  if (coverTrigger) {
    coverTrigger.addEventListener('click', function () { renderSpread(1); });
  }

  var resetBtn = document.getElementById('wx-reset-book');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () { renderSpread(0); });
  }

  ribbonBtns.forEach(function (btn, idx) {
    btn.addEventListener('click', function () {
      var jump = Number(btn.getAttribute('data-jump'));
      if (isNarrow()) {
        if (idx >= 1 && idx <= AXIOMS.length) {
          mobileIndex = idx - 1;
        } else if (idx === 0) {
          mobileIndex = 0;
        } else {
          mobileIndex = AXIOMS.length - 1;
        }
        renderMobileCard();
      } else {
        renderSpread(jump);
      }
    });
  });

  if (deskStage) {
    deskStage.addEventListener('keydown', function (evt) {
      if (evt.key === 'ArrowRight') {
        evt.preventDefault();
        renderSpread(spreadIndex + 1);
      } else if (evt.key === 'ArrowLeft') {
        evt.preventDefault();
        renderSpread(spreadIndex - 1);
      }
    });
  }

  if (noteInput) {
    noteInput.addEventListener('input', function () {
      if (isNarrow()) {
        var ax = AXIOMS[mobileIndex];
        saveNote('m_' + ax.roman, noteInput.value);
      } else {
        saveNote('s_' + spreadIndex, noteInput.value);
      }
    });
  }

  // Build Reading Scroll DOM without innerHTML
  var scrollList = document.getElementById('wx-scroll-list');
  if (scrollList) {
    AXIOMS.forEach(function (ax) {
      var li = document.createElement('li');
      li.className = 'wx-scroll-item wx-paper';

      var meta = document.createElement('div');
      meta.className = 'wx-page-meta';
      var s1 = document.createElement('span');
      s1.textContent = ax.roman;
      var s2 = document.createElement('span');
      s2.textContent = ax.theme;
      meta.appendChild(s1);
      meta.appendChild(s2);

      var bq = document.createElement('blockquote');
      bq.className = 'wx-quote';
      bq.textContent = ax.quote;

      var gl = document.createElement('p');
      gl.className = 'wx-gloss';
      gl.textContent = ax.gloss;

      var pr = document.createElement('p');
      pr.className = 'wx-practice';
      pr.textContent = 'Practice: ' + ax.practice;

      li.appendChild(meta);
      li.appendChild(bq);
      li.appendChild(gl);
      li.appendChild(pr);
      scrollList.appendChild(li);
    });
  }

  // Mode & Paper Switchers
  var modeChips = Array.from(document.querySelectorAll('[data-mode]'));
  function syncModeChips(mode) {
    modeChips.forEach(function (c) {
      var active = c.getAttribute('data-mode') === mode;
      c.classList.toggle('is-selected', active);
      c.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  modeChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var mode = chip.getAttribute('data-mode') || 'codex';
      document.body.setAttribute('data-view', mode);
      syncModeChips(mode);
    });
  });

  var paperChips = Array.from(document.querySelectorAll('[data-paper]'));
  paperChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var stock = chip.getAttribute('data-paper') || 'ivory';
      document.body.setAttribute('data-stock', stock);
      paperChips.forEach(function (c) {
        var active = c === chip;
        c.classList.toggle('is-selected', active);
        c.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  });

  // Keepsake Download (.txt)
  var exportBtn = document.getElementById('wx-export-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', function () {
      var lines = [
        'CODEX MMXXVII · WISE WORDS @2027',
        'originZero.Art (100% AI-generated Art edition · No liability assumed)',
        '================================================================',
        ''
      ];
      AXIOMS.forEach(function (ax) {
        lines.push(ax.roman + ' · ' + ax.theme);
        lines.push('"' + ax.quote + '"');
        lines.push(ax.gloss);
        lines.push('Practice: ' + ax.practice);
        lines.push('');
      });
      var noteLines = [];
      for (var s = 0; s <= 6; s += 1) {
        var val = loadNote('s_' + s).trim();
        if (val) noteLines.push('[Spread ' + s + '] ' + val);
      }
      AXIOMS.forEach(function (ax) {
        var mval = loadNote('m_' + ax.roman).trim();
        if (mval) noteLines.push('[Axiom ' + ax.roman + '] ' + mval);
      });
      if (noteLines.length) {
        lines.push('READER MARGIN NOTES (LOCAL ONLY)');
        lines.push('--------------------------------');
        noteLines.forEach(function (nl) { lines.push(nl); });
      }
      var blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'codex-2027-wise-words.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  // Oracle Axiom Draw Dialog
  var oracleBtn = document.getElementById('wx-oracle-btn');
  var oracleDlg = document.getElementById('wx-oracle-dialog');
  var oracleKicker = document.getElementById('wx-oracle-kicker');
  var oracleQuote = document.getElementById('wx-oracle-quote');
  var oracleGloss = document.getElementById('wx-oracle-gloss');
  var oraclePractice = document.getElementById('wx-oracle-practice');
  var oracleJump = document.getElementById('wx-oracle-jump');
  var oracleClose = document.getElementById('wx-oracle-close');
  var lastDrawn = 0;

  if (oracleBtn && oracleDlg && typeof oracleDlg.showModal === 'function') {
    oracleBtn.addEventListener('click', function () {
      var pick = Math.floor(Math.random() * AXIOMS.length);
      lastDrawn = pick;
      var ax = AXIOMS[pick];
      oracleKicker.textContent = 'DRAWN AXIOM · ' + ax.roman + ' · ' + ax.theme;
      oracleQuote.textContent = ax.quote;
      oracleGloss.textContent = ax.gloss;
      oraclePractice.textContent = 'Practice: ' + ax.practice;
      oracleDlg.showModal();
    });
    if (oracleClose) oracleClose.addEventListener('click', function () { oracleDlg.close(); });
    if (oracleJump) {
      oracleJump.addEventListener('click', function () {
        oracleDlg.close();
        document.body.setAttribute('data-view', 'codex');
        syncModeChips('codex');
        if (isNarrow()) {
          mobileIndex = lastDrawn;
          renderMobileCard();
        } else {
          renderSpread(AXIOMS[lastDrawn].spread);
        }
        var sec = document.getElementById('wx-codex-section');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  // Exhibition Plate Lightbox
  var plateDlg = document.getElementById('wx-plate-dialog');
  var plateImg = document.getElementById('wx-dialog-img');
  var plateCap = document.getElementById('wx-dialog-cap');
  var plateClose = document.getElementById('wx-dialog-close');
  Array.from(document.querySelectorAll('.wx-plate-btn')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!plateDlg || typeof plateDlg.showModal !== 'function') return;
      plateImg.src = btn.getAttribute('data-plate') || '';
      plateCap.textContent = btn.getAttribute('data-caption') || '';
      plateImg.alt = btn.getAttribute('data-caption') || 'Companion exhibition plate';
      plateDlg.showModal();
    });
  });
  if (plateClose && plateDlg) {
    plateClose.addEventListener('click', function () { plateDlg.close(); });
  }

  // Celestial Astrolabe Canvas (DPR-capped + WCAG Pause control)
  var canvas = document.getElementById('wx-astrolabe');
  var motionBtn = document.getElementById('wx-motion-btn');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var paused = reduced.matches;
    var angle = 0;
    var raf = 0;

    var drawAstrolabe = function () {
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(300, Math.round(rect.width));
      var h = Math.max(260, Math.round(rect.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var cx = w * 0.5;
      var cy = h * 0.42;
      var baseR = Math.min(w, h) * 0.58;

      ctx.strokeStyle = 'rgba(214, 179, 106, 0.16)';
      ctx.lineWidth = 1;
      [0.52, 0.78, 1.02].forEach(function (mult, idx) {
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * mult, 0, Math.PI * 2);
        ctx.stroke();

        var ticks = idx === 1 ? 36 : 12;
        for (var t = 0; t < ticks; t += 1) {
          var a = (t / ticks) * Math.PI * 2 + angle * (idx === 1 ? -0.6 : 0.4);
          var r1 = baseR * mult - 4;
          var r2 = baseR * mult + 4;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
          ctx.stroke();
        }
      });

      ctx.strokeStyle = 'rgba(245, 244, 240, 0.08)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, baseR * 0.92, baseR * 0.34, angle * 0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, baseR * 0.34, baseR * 0.92, -angle * 0.22, 0, Math.PI * 2);
      ctx.stroke();
    };

    var loop = function () {
      raf = 0;
      if (paused || document.hidden) return;
      angle += 0.0018;
      drawAstrolabe();
      raf = window.requestAnimationFrame(loop);
    };

    var syncMotionBtn = function () {
      if (!motionBtn) return;
      motionBtn.textContent = paused ? 'Play Motion' : 'Pause Motion';
      motionBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    };

    if (motionBtn) {
      syncMotionBtn();
      motionBtn.addEventListener('click', function () {
        paused = !paused;
        syncMotionBtn();
        if (!paused && !raf) raf = window.requestAnimationFrame(loop);
      });
    }
    window.addEventListener('resize', drawAstrolabe);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !paused && !raf) raf = window.requestAnimationFrame(loop);
    });
    drawAstrolabe();
    if (!paused) raf = window.requestAnimationFrame(loop);
  }

  window.addEventListener('resize', function () {
    renderSpread(spreadIndex);
  });
  renderSpread(0);

  // Live Contact Form -> POST /api/contact
  var form = document.getElementById('wx-contact-form');
  var formStatus = document.getElementById('wx-form-status');
  if (form && formStatus) {
    form.addEventListener('submit', async function (evt) {
      evt.preventDefault();
      var nameEl = document.getElementById('wx-name');
      var emailEl = document.getElementById('wx-email');
      var msgEl = document.getElementById('wx-msg');
      var fd = new FormData(form);
      var nameVal = String(fd.get('name') || '').trim();
      var emailVal = String(fd.get('email') || '').trim();
      var msgVal = String(fd.get('message') || '').trim();
      var emailOk = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(emailVal);

      if (nameEl) nameEl.classList.toggle('is-invalid', !nameVal);
      if (emailEl) emailEl.classList.toggle('is-invalid', !emailOk);
      if (msgEl) msgEl.classList.toggle('is-invalid', !msgVal);
      if (!nameVal || !emailOk || !msgVal) {
        formStatus.className = 'wx-form-status is-err';
        formStatus.textContent = 'Enter your name, a valid email, and a short edition brief.';
        return;
      }

      var submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      formStatus.className = 'wx-form-status';
      formStatus.textContent = 'Delivering brief to contact@originzero.art...';

      try {
        var resp = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: nameVal,
            email: emailVal,
            concept: String(fd.get('concept') || 'Codex 2027 · Wise Words').trim(),
            message: msgVal,
            website: String(fd.get('website') || '').trim()
          })
        });
        var data = await resp.json().catch(function () { return {}; });
        if (!resp.ok) throw new Error(data.error || 'Unable to deliver message.');
        formStatus.className = 'wx-form-status is-ok';
        formStatus.textContent = 'Brief received. Confirmation sent via contact@originzero.art.';
        form.reset();
      } catch (err) {
        formStatus.className = 'wx-form-status is-err';
        formStatus.textContent = (err && err.message ? err.message : 'Delivery error.') + ' Email contact@originzero.art directly.';
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
