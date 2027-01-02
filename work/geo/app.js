(() => {
  'use strict';

  const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 46;

  const BOT_CATALOG = [
    { token: 'OAI-SearchBot', group: 'search', defaultAllow: true, note: 'ChatGPT Search index' },
    { token: 'PerplexityBot', group: 'search', defaultAllow: true, note: 'Perplexity citation index' },
    { token: 'Claude-SearchBot', group: 'search', defaultAllow: true, note: 'Claude web search index' },
    { token: 'GPTBot', group: 'train', defaultAllow: false, note: 'OpenAI training corpus' },
    { token: 'ClaudeBot', group: 'train', defaultAllow: false, note: 'Anthropic training corpus' },
    { token: 'Google-Extended', group: 'train', defaultAllow: false, note: 'Gemini/Vertex training control' },
    { token: 'Applebot-Extended', group: 'train', defaultAllow: false, optional: true, note: 'Apple Intelligence training control' },
    { token: 'CCBot', group: 'train', defaultAllow: false, optional: true, note: 'Common Crawl open corpus harvester' }
  ];

  const botState = new Map(BOT_CATALOG.map((item) => [item.token, item.defaultAllow]));

  const mk = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (v === null || v === undefined) return;
      if (k === 'text') {
        node.textContent = String(v);
      } else {
        node.setAttribute(k, String(v));
      }
    });
    children.forEach((child) => {
      if (child) node.appendChild(child);
    });
    return node;
  };

  const cleanDomain = (raw) => {
    const stripped = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/[^a-z0-9.-]/g, '');
    return stripped || 'example.org';
  };

  const renderToggles = () => {
    const searchHost = document.getElementById('gm-toggles-search');
    const trainHost = document.getElementById('gm-toggles-train');
    if (!searchHost || !trainHost) return;

    searchHost.replaceChildren();
    trainHost.replaceChildren();

    BOT_CATALOG.forEach((bot) => {
      const allowed = Boolean(botState.get(bot.token));
      const btn = mk('button', {
        type: 'button',
        class: 'gm-bot-switch',
        'data-token': bot.token,
        'aria-pressed': allowed ? 'true' : 'false',
        text: allowed ? 'Allow' : 'Disallow'
      });
      btn.addEventListener('click', () => {
        const next = !botState.get(bot.token);
        botState.set(bot.token, next);
        btn.setAttribute('aria-pressed', next ? 'true' : 'false');
        btn.textContent = next ? 'Allow' : 'Disallow';
        updateArtifacts();
      });

      const labelWrap = mk('div', {}, [
        mk('code', { text: bot.token })
      ]);
      const row = mk('div', { class: 'gm-bot-row', title: bot.note }, [labelWrap, btn]);

      if (bot.group === 'search') {
        searchHost.appendChild(row);
      } else {
        trainHost.appendChild(row);
      }
    });
  };

  const buildRobots = (domain, tdmEnabled) => {
    const lines = [
      '# Granular AI crawler policy',
      `# Canonical: https://${domain}/`
    ];
    if (tdmEnabled) {
      lines.push('# TDM-Reservation: 1 (Directive (EU) 2019/790 Art. 4(3))');
      lines.push(`# TDM-Policy: https://${domain}/.well-known/tdmrep.json`);
    }
    lines.push('');
    lines.push('User-agent: *');
    lines.push('Allow: /');
    lines.push('');

    BOT_CATALOG.forEach((bot) => {
      const allow = Boolean(botState.get(bot.token));
      lines.push(`User-agent: ${bot.token}`);
      lines.push(allow ? 'Allow: /' : 'Disallow: /');
      lines.push('');
    });

    lines.push(`Sitemap: https://${domain}/sitemap.xml`);
    return lines.join('\n');
  };

  const buildLlms = (brand, domain, summary, tdmEnabled) => {
    const lines = [
      `# ${brand}`,
      '',
      `> ${summary}`,
      '',
      `Canonical: https://${domain}/`,
      'Updated: 2027-01-02'
    ];
    if (tdmEnabled) {
      lines.push('TDM-Reservation: 1 (EU DSM Directive Article 4(3))');
    }
    lines.push(
      '',
      '## Primary Reference',
      `- [Product Specification Sheet](https://${domain}/specs/): Core parameters, tolerances, and compliance identifiers.`,
      `- [Frequently Asked Questions](https://${domain}/faq/): Direct answer-first explanations for citation extraction.`,
      `- [Glossary of Defined Terms](https://${domain}/glossary/): Canonical terminology mapped to Schema.org DefinedTerm nodes.`,
      '',
      '## Optional',
      `- [Press & Archive Index](https://${domain}/archive/): Historical release notes that parsers may skip under tight context limits.`
    );
    return lines.join('\n');
  };

  const buildJsonLd = (brand, domain, summary, includeFaq, tdmEnabled) => {
    const graph = [
      {
        '@type': 'Organization',
        '@id': `https://${domain}/#organization`,
        name: brand,
        url: `https://${domain}/`
      },
      {
        '@type': 'TechArticle',
        '@id': `https://${domain}/#primary-guide`,
        headline: `${brand} Reference Guide`,
        description: summary,
        inLanguage: 'en',
        dateModified: '2027-01-02',
        author: { '@id': `https://${domain}/#organization` }
      }
    ];

    if (tdmEnabled) {
      graph[1].usageInfo = `https://${domain}/.well-known/tdmrep.json`;
    }

    if (includeFaq) {
      graph.push(
        {
          '@type': 'DefinedTerm',
          '@id': `https://${domain}/#core-term`,
          name: `${brand} Specification`,
          description: summary
        },
        {
          '@type': 'FAQPage',
          '@id': `https://${domain}/#faq`,
          mainEntity: [
            {
              '@type': 'Question',
              name: `What does ${brand} provide?`,
              acceptedAnswer: {
                '@type': 'Answer',
                text: summary
              }
            }
          ]
        }
      );
    }

    return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
  };

  const evaluateScore = (summary, tdmEnabled, includeFaq) => {
    const searchBots = BOT_CATALOG.filter((b) => b.group === 'search');
    const coreTrainBots = BOT_CATALOG.filter((b) => b.group === 'train' && !b.optional);
    const searchAllowed = searchBots.filter((b) => botState.get(b.token)).length;
    const trainDenied = coreTrainBots.filter((b) => !botState.get(b.token)).length;
    const optTrainDenied = BOT_CATALOG.filter((b) => b.group === 'train' && b.optional && !botState.get(b.token)).length;
    const optTrainTotal = BOT_CATALOG.filter((b) => b.group === 'train' && b.optional).length;
    const hasTightSummary = summary.trim().length >= 45 && summary.trim().length <= 280;

    const checks = [
      {
        label: `Search citation bots allowed (${searchAllowed}/${searchBots.length})`,
        points: searchAllowed * 14,
        ok: searchAllowed === searchBots.length
      },
      {
        label: `Core training bots scoped (${trainDenied}/${coreTrainBots.length}; optional ${optTrainDenied}/${optTrainTotal})`,
        points: trainDenied === coreTrainBots.length ? 18 : trainDenied * 4,
        ok: trainDenied === coreTrainBots.length
      },
      {
        label: 'EU DSM Art. 4(3) TDM header signal',
        points: tdmEnabled ? 15 : 0,
        ok: tdmEnabled
      },
      {
        label: 'FAQPage + DefinedTerm JSON-LD nodes',
        points: includeFaq ? 15 : 4,
        ok: includeFaq
      },
      {
        label: 'Answer-first summary length (45 to 280 chars)',
        points: hasTightSummary ? 10 : 3,
        ok: hasTightSummary
      }
    ];

    const total = Math.min(100, checks.reduce((sum, item) => sum + item.points, 0));
    return { total, checks };
  };

  const updateArtifacts = () => {
    const nameInput = document.getElementById('gm-site-name');
    const domainInput = document.getElementById('gm-site-domain');
    const summaryInput = document.getElementById('gm-site-summary');
    const tdmInput = document.getElementById('gm-tdm-flag');
    const faqInput = document.getElementById('gm-faq-flag');

    const brand = (nameInput?.value || '').trim() || 'Example Publication';
    const domain = cleanDomain(domainInput?.value || 'example.org');
    const summary = (summaryInput?.value || '').trim() || 'Structured reference documentation optimized for verifiable retrieval.';
    const tdmEnabled = Boolean(tdmInput?.checked);
    const includeFaq = Boolean(faqInput?.checked);

    const robotsEl = document.getElementById('gm-out-robots');
    const llmsEl = document.getElementById('gm-out-llms');
    const jsonldEl = document.getElementById('gm-out-jsonld');

    if (robotsEl) robotsEl.textContent = buildRobots(domain, tdmEnabled);
    if (llmsEl) llmsEl.textContent = buildLlms(brand, domain, summary, tdmEnabled);
    if (jsonldEl) jsonldEl.textContent = buildJsonLd(brand, domain, summary, includeFaq, tdmEnabled);

    const { total, checks } = evaluateScore(summary, tdmEnabled, includeFaq);
    const arc = document.getElementById('gm-gauge-arc');
    const num = document.getElementById('gm-gauge-num');
    const verdict = document.getElementById('gm-score-verdict');
    const note = document.getElementById('gm-score-note');
    const rubricList = document.getElementById('gm-rubric-list');

    if (arc) {
      const offset = GAUGE_CIRCUMFERENCE * (1 - total / 100);
      arc.setAttribute('stroke-dashoffset', offset.toFixed(2));
      arc.setAttribute('stroke', total >= 80 ? '#7c3aed' : total >= 55 ? '#09090b' : '#dc2626');
    }
    if (num) num.textContent = String(total);
    if (verdict) {
      verdict.textContent = total >= 88
        ? 'Flagship Answer-Engine Profile'
        : total >= 68
          ? 'Solid Citation Baseline'
          : total >= 45
            ? 'Partial Visibility Policy'
            : 'Citation Blind Spots Detected';
    }
    if (note) {
      note.textContent = total >= 88
        ? 'Live search bots indexed, training rights reserved, graph schema complete.'
        : 'Review the rubric below to tighten bot separation, TDM headers, or summary length.';
    }
    if (rubricList) {
      rubricList.replaceChildren(
        ...checks.map((c) => mk('li', {}, [
          mk('span', { text: c.label }),
          mk('span', {
            class: c.ok ? 'gm-rubric-pass' : 'gm-rubric-warn',
            text: `+${c.points} pts`
          })
        ]))
      );
    }
  };

  const wireFilters = () => {
    const chips = Array.from(document.querySelectorAll('.gm-filter-chip'));
    const rows = Array.from(document.querySelectorAll('#gm-crawler-tbody tr'));
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const filter = chip.getAttribute('data-bot-filter') || 'all';
        chips.forEach((btn) => {
          const active = btn === chip;
          btn.classList.toggle('is-selected', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        rows.forEach((row) => {
          const kind = row.getAttribute('data-kind');
          row.hidden = filter !== 'all' && kind !== filter;
        });
      });
    });
  };

  const wireTabs = () => {
    const tabs = Array.from(document.querySelectorAll('.gm-tab'));
    const panels = new Map([
      ['robots', document.getElementById('gm-panel-robots')],
      ['llms', document.getElementById('gm-panel-llms')],
      ['jsonld', document.getElementById('gm-panel-jsonld')]
    ]);
    const copyBtn = document.getElementById('gm-copy-btn');
    const copyStatus = document.getElementById('gm-copy-status');
    let activeKey = 'robots';

    const activate = (key) => {
      activeKey = key;
      tabs.forEach((t) => {
        const selected = t.getAttribute('data-tab') === key;
        t.classList.toggle('is-active', selected);
        t.setAttribute('aria-selected', selected ? 'true' : 'false');
      });
      panels.forEach((panel, k) => {
        if (panel) panel.hidden = k !== key;
      });
      if (copyStatus) copyStatus.textContent = '';
    };

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => activate(tab.getAttribute('data-tab') || 'robots'));
      tab.addEventListener('keydown', (evt) => {
        let targetIdx = null;
        if (evt.key === 'ArrowRight') targetIdx = (idx + 1) % tabs.length;
        if (evt.key === 'ArrowLeft') targetIdx = (idx - 1 + tabs.length) % tabs.length;
        if (targetIdx !== null) {
          evt.preventDefault();
          tabs[targetIdx].focus();
          activate(tabs[targetIdx].getAttribute('data-tab') || 'robots');
        }
      });
    });

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const codeId = activeKey === 'robots' ? 'gm-out-robots' : activeKey === 'llms' ? 'gm-out-llms' : 'gm-out-jsonld';
        const text = document.getElementById(codeId)?.textContent || '';
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            if (copyStatus) copyStatus.textContent = `Copied ${activeKey} snippet to clipboard.`;
          } else if (copyStatus) {
            copyStatus.textContent = 'Select the preview text and copy manually.';
          }
        } catch {
          if (copyStatus) copyStatus.textContent = 'Clipboard unavailable. Select the snippet manually.';
        }
      });
    }
  };

  const wireContactForm = () => {
    const form = document.getElementById('gm-contact-form');
    const status = document.getElementById('gm-form-status');
    if (!form || !status) return;

    form.addEventListener('submit', async (evt) => {
      evt.preventDefault();
      status.classList.remove('is-error');

      const hp = form.querySelector('input[name="website"]');
      if (hp && hp.value.trim() !== '') {
        status.textContent = 'Submission received.';
        form.reset();
        return;
      }

      if (!form.checkValidity()) {
        status.classList.add('is-error');
        status.textContent = 'Complete name, valid email, and audit summary (12+ characters).';
        form.reportValidity();
        return;
      }

      const payload = {
        name: form.querySelector('input[name="name"]')?.value.trim() || '',
        email: form.querySelector('input[name="email"]')?.value.trim() || '',
        message: form.querySelector('textarea[name="message"]')?.value.trim() || '',
        website: '',
        concept: 'GEO · AI Citation Lab'
      };

      status.textContent = 'Dispatching audit request...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          status.textContent = 'Request logged. Expect a technical scope reply from contact@originzero.art.';
          form.reset();
        } else {
          status.classList.add('is-error');
          status.textContent = 'Endpoint returned an error. Use the contact@originzero.art email fallback.';
        }
      } catch {
        status.classList.add('is-error');
        status.textContent = 'Network unreachable. Use contact@originzero.art to send your audit note directly.';
      }
    });
  };

  renderToggles();
  wireFilters();
  wireTabs();
  wireContactForm();

  ['gm-site-name', 'gm-site-domain', 'gm-site-summary', 'gm-tdm-flag', 'gm-faq-flag'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', updateArtifacts);
      el.addEventListener('change', updateArtifacts);
    }
  });

  updateArtifacts();
})();
