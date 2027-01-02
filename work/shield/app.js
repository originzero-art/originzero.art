(function () {
  'use strict';

  const DEFAULT_EDGE = '192.0.2.10';
  const DEFAULT_SSH = '203.0.113.50';
  const DOC_IPV6 = '2001:db8::10';

  const sanitizeIp = (value, fallback) => {
    const trimmed = String(value || '').trim();
    const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/.exec(trimmed);
    if (!match) return fallback;
    const octets = [match[1], match[2], match[3], match[4]].map(Number);
    if (octets.some((n) => n < 0 || n > 255)) return fallback;
    if (match[5] !== undefined) {
      const mask = Number(match[5]);
      if (mask < 0 || mask > 32) return fallback;
    }
    return trimmed;
  };

  const state = {
    edgeIp: DEFAULT_EDGE,
    sshIp: DEFAULT_SSH,
    restrictEdge: true,
    restrictBastion: true,
    enableIpv6: true,
    deadman: true,
    snapshot: true,
    wormLock: true,
    readCheck: true,
    retentionDays: 90,
    activeView: 'nft'
  };

  const listeners = [];
  const notify = () => listeners.forEach((fn) => fn(state));

  function buildNftables(cfg) {
    const lines = [];
    if (cfg.snapshot) {
      lines.push('# Step 0: pre-change filesystem snapshot');
      lines.push('# btrfs subvolume snapshot -r / /.snapshots/pre-nft');
      lines.push('');
    }
    lines.push('# Step 1: validate nftables syntax before touching live rules');
    lines.push('# nft -c -f /etc/nftables.conf');
    if (cfg.deadman) {
      lines.push('# Arm 120s dead-man rollback before loading');
      lines.push('# systemd-run --collect --unit=nft-rollback --on-active=120s /usr/sbin/nft -f /etc/nftables.conf.bak');
    }
    lines.push('');
    lines.push('#!/usr/sbin/nft -f');
    lines.push('flush ruleset');
    lines.push('');
    lines.push('table inet filter {');
    lines.push('  chain input {');
    lines.push('    type filter hook input priority filter; policy drop;');
    lines.push('    iif "lo" accept');
    lines.push('    ct state established,related accept');
    lines.push('    ct state invalid drop');
    if (cfg.enableIpv6) {
      lines.push('    meta l4proto icmpv6 icmpv6 type { destination-unreachable, packet-too-big, time-exceeded, parameter-problem, nd-router-solicit, nd-router-advert, nd-neighbor-solicit, nd-neighbor-advert, echo-request } accept');
    }
    if (cfg.restrictBastion) {
      lines.push('    ip saddr ' + cfg.sshIp + ' tcp dport 22 ct state new accept');
    } else {
      lines.push('    # WARNING: open SSH port exposes origin to brute-force traffic');
      lines.push('    tcp dport 22 ct state new accept');
    }
    if (cfg.restrictEdge) {
      lines.push('    ip saddr ' + cfg.edgeIp + ' tcp dport { 80, 443 } ct state new accept');
      if (cfg.enableIpv6) {
        lines.push('    ip6 saddr ' + DOC_IPV6 + ' tcp dport { 80, 443 } ct state new accept');
      }
    } else {
      lines.push('    # WARNING: direct origin HTTP/HTTPS bypasses edge WAF');
      lines.push('    tcp dport { 80, 443 } ct state new accept');
    }
    lines.push('    log prefix "nft-drop: " limit rate 5/minute counter drop');
    lines.push('  }');
    lines.push('');
    lines.push('  chain forward {');
    lines.push('    type filter hook forward priority filter; policy drop;');
    lines.push('  }');
    lines.push('');
    lines.push('  chain output {');
    lines.push('    type filter hook output priority filter; policy accept;');
    lines.push('  }');
    lines.push('}');
    if (cfg.deadman) {
      lines.push('');
      lines.push('# Step 2: verify SSH session, then cancel rollback timer:');
      lines.push('# systemctl stop nft-rollback.timer');
    }
    return lines.join('\n');
  }

  function buildNginx(cfg) {
    const lines = [
      '# Zero-origin NGINX edge listener (PROXY Protocol v2)',
      '# Public :443 relay (HAProxy/Caddy/edge LB) forwards TCP with PROXY v2 -> 127.0.0.1:8443',
      'server {',
      '  listen 127.0.0.1:8443 ssl proxy_protocol;',
      '  http2 on;',
      '  server_name app.example.org;',
      ''
    ];
    if (cfg.restrictEdge) {
      lines.push('  # Trust PROXY Protocol v2 strictly from allowlisted edge relay');
      lines.push('  set_real_ip_from ' + cfg.edgeIp + ';');
      if (cfg.enableIpv6) {
        lines.push('  set_real_ip_from ' + DOC_IPV6 + ';');
      }
      lines.push('  real_ip_header proxy_protocol;');
      lines.push('  real_ip_recursive off;');
    } else {
      lines.push('  # WARNING: real_ip trust not pinned to a dedicated edge proxy!');
      lines.push('  # Clients may spoof source IP headers unless allowlisted.');
    }
    lines.push('');
    lines.push('  add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;');
    lines.push('  add_header X-Content-Type-Options "nosniff" always;');
    lines.push('');
    lines.push('  location / {');
    lines.push('    proxy_pass http://127.0.0.1:8080;');
    lines.push('    proxy_set_header Host $host;');
    lines.push('    proxy_set_header X-Real-IP $remote_addr;');
    lines.push('    proxy_set_header X-Forwarded-Proto https;');
    lines.push('  }');
    lines.push('}');
    return lines.join('\n');
  }

  function buildRestic(cfg) {
    const lines = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '',
      '# 3-2-1-1-0 encrypted backup job (restic AES-256-CTR + Poly1305-AES)',
      'export RESTIC_REPOSITORY="s3:https://vault.example.org/prod-immutable"',
      'export RESTIC_PASSWORD_FILE="/etc/restic/repo.key"',
      ''
    ];
    if (cfg.snapshot) {
      lines.push('# Consistent pre-backup snapshot with guaranteed cleanup on exit/failure');
      lines.push("trap 'btrfs subvolume delete /srv/.snap-daily 2>/dev/null || true' EXIT");
      lines.push('btrfs subvolume snapshot -r /srv/data /srv/.snap-daily');
      lines.push('');
    }
    lines.push('restic backup /srv/.snap-daily /etc \\');
    lines.push('  --tag automated --tag origin-zero \\');
    lines.push('  --exclude-caches');
    lines.push('');
    if (cfg.wormLock) {
      lines.push('# S3 Object Lock COMPLIANCE MODE (' + cfg.retentionDays + ' days immutable)');
      lines.push('# Configure bucket default retention at creation time:');
      lines.push('#   Mode: COMPLIANCE | Days: ' + cfg.retentionDays);
      lines.push('# WARNING: Neither root nor admin keys can delete locked versions early.');
      lines.push('# Do not run `restic prune` against locked packs before retention expires,');
      lines.push('# and keep offline escrow copies of the repository password key.');
    } else {
      lines.push('# WARNING: Object Lock Compliance Mode disabled.');
      lines.push('# Compromised backup credentials could erase repository history.');
    }
    lines.push('');
    if (cfg.readCheck) {
      lines.push('# Weekly data integrity proof (0 unverified recovery errors)');
      lines.push('restic check --read-data-subset=10%');
    } else {
      lines.push('# WARNING: automated read-data verification disabled.');
    }
    return lines.join('\n');
  }

  function scorePosture(cfg) {
    let score = 15;
    const advisories = [];

    if (cfg.restrictEdge) {
      score += 20;
      advisories.push({ ok: true, text: 'PASS: Ingress TCP/443 & PROXY v2 pinned to ' + cfg.edgeIp });
    } else {
      advisories.push({ ok: false, text: 'WARN: Origin accepts unpinned HTTP/HTTPS traffic.' });
    }

    if (cfg.restrictBastion) {
      score += 15;
      advisories.push({ ok: true, text: 'PASS: SSH TCP/22 restricted to bastion ' + cfg.sshIp });
    } else {
      advisories.push({ ok: false, text: 'WARN: SSH exposed beyond bastion allowlist.' });
    }

    if (cfg.deadman) {
      score += 10;
      advisories.push({ ok: true, text: 'PASS: 120s dead-man firewall rollback armed.' });
    } else {
      advisories.push({ ok: false, text: 'WARN: No dead-man timer guards against SSH lockout.' });
    }

    if (cfg.snapshot) {
      score += 10;
      advisories.push({ ok: true, text: 'PASS: Pre-change Btrfs/ZFS snapshot captured.' });
    } else {
      advisories.push({ ok: false, text: 'WARN: Missing atomic filesystem rollback point.' });
    }

    if (cfg.wormLock) {
      score += 18;
      advisories.push({ ok: true, text: 'PASS: S3 Object Lock Compliance Mode (' + cfg.retentionDays + 'd) active.' });
    } else {
      advisories.push({ ok: false, text: 'WARN: Backups lack immutable WORM lock protection.' });
    }

    if (cfg.readCheck) {
      score += 12;
      advisories.push({ ok: true, text: 'PASS: Weekly restic check --read-data-subset=10% enabled.' });
    } else {
      advisories.push({ ok: false, text: 'WARN: Silent bit-rot or corrupt packs go undetected.' });
    }

    return { score: Math.min(100, score), advisories: advisories };
  }

  const outNft = document.getElementById('sh-out-nft');
  const outNginx = document.getElementById('sh-out-nginx');
  const outRestic = document.getElementById('sh-out-restic');
  const scoreNum = document.getElementById('sh-score-num');
  const scoreMsg = document.getElementById('sh-score-msg');
  const meterFill = document.getElementById('sh-meter-fill');
  const advList = document.getElementById('sh-advisories');

  listeners.push((cfg) => {
    if (outNft) outNft.textContent = buildNftables(cfg);
    if (outNginx) outNginx.textContent = buildNginx(cfg);
    if (outRestic) outRestic.textContent = buildRestic(cfg);

    const { score, advisories } = scorePosture(cfg);
    if (scoreNum) scoreNum.textContent = score + ' / 100';
    if (meterFill) {
      meterFill.setAttribute('width', String(Math.round((score / 100) * 320)));
      meterFill.setAttribute('fill', score >= 85 ? '#34d399' : score >= 55 ? '#facc15' : '#f43f5e');
    }
    if (scoreMsg) {
      scoreMsg.textContent = score >= 95
        ? 'Bunker posture: zero-origin isolation, safe rollback, and immutable verified backups active.'
        : score >= 65
          ? 'Partial hardening: review caution advisories below to close remaining exposure gaps.'
          : 'High exposure: origin bypass or backup destruction paths remain open.';
    }
    if (advList) {
      advList.replaceChildren(
        ...advisories.map((item) => {
          const li = document.createElement('li');
          li.className = item.ok ? 'sh-adv-ok' : 'sh-adv-warn';
          li.textContent = item.text;
          return li;
        })
      );
    }
  });

  const bindToggle = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => {
      state[key] = el.checked;
      notify();
    });
  };

  bindToggle('sh-opt-edge', 'restrictEdge');
  bindToggle('sh-opt-bastion', 'restrictBastion');
  bindToggle('sh-opt-ipv6', 'enableIpv6');
  bindToggle('sh-opt-deadman', 'deadman');
  bindToggle('sh-opt-snap', 'snapshot');
  bindToggle('sh-opt-worm', 'wormLock');
  bindToggle('sh-opt-check', 'readCheck');

  document.getElementById('sh-edge-ip')?.addEventListener('input', (evt) => {
    state.edgeIp = sanitizeIp(evt.target.value, DEFAULT_EDGE);
    notify();
  });
  document.getElementById('sh-ssh-ip')?.addEventListener('input', (evt) => {
    state.sshIp = sanitizeIp(evt.target.value, DEFAULT_SSH);
    notify();
  });
  document.getElementById('sh-retention')?.addEventListener('change', (evt) => {
    state.retentionDays = Number(evt.target.value) || 90;
    notify();
  });

  /* Output tabs & copy */
  const viewTabs = Array.from(document.querySelectorAll('.sh-out-tab'));
  const views = {
    nft: document.getElementById('sh-view-nft'),
    nginx: document.getElementById('sh-view-nginx'),
    restic: document.getElementById('sh-view-restic')
  };
  const copyNote = document.getElementById('sh-copy-note');

  viewTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-view') || 'nft';
      state.activeView = target;
      viewTabs.forEach((b) => {
        const active = b === tab;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      Object.entries(views).forEach(([k, node]) => {
        if (node) node.hidden = k !== target;
      });
      if (copyNote) copyNote.textContent = '';
    });
  });

  document.getElementById('sh-copy-btn')?.addEventListener('click', async () => {
    const idMap = { nft: 'sh-out-nft', nginx: 'sh-out-nginx', restic: 'sh-out-restic' };
    const text = document.getElementById(idMap[state.activeView])?.textContent || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        if (copyNote) copyNote.textContent = 'Copied ' + state.activeView + ' snippet.';
      } else if (copyNote) {
        copyNote.textContent = 'Clipboard unavailable; select and copy manually.';
      }
    } catch {
      if (copyNote) copyNote.textContent = 'Copy blocked in current browser context.';
    }
  });

  /* Accessible motion pause toggle */
  const motionBtn = document.getElementById('sh-motion-toggle');
  if (motionBtn) {
    motionBtn.addEventListener('click', () => {
      const paused = document.body.classList.toggle('is-motion-paused');
      motionBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      motionBtn.textContent = paused ? 'Resume Sweep' : 'Pause Sweep';
    });
  }

  /* Contact form */
  const form = document.getElementById('sh-contact-form');
  const status = document.getElementById('sh-form-status');
  if (form && status) {
    form.addEventListener('submit', async (evt) => {
      evt.preventDefault();
      status.classList.remove('is-warn');
      const hp = form.querySelector('input[name="website"]');
      if (hp && hp.value.trim() !== '') {
        status.textContent = 'Request logged.';
        form.reset();
        return;
      }
      if (!form.checkValidity()) {
        status.classList.add('is-warn');
        status.textContent = 'Provide name, valid email, and hardening notes (12+ chars).';
        form.reportValidity();
        return;
      }
      const payload = {
        name: form.querySelector('input[name="name"]').value.trim(),
        email: form.querySelector('input[name="email"]').value.trim(),
        message: form.querySelector('textarea[name="message"]').value.trim(),
        website: '',
        concept: 'Shield · Zero-Origin Hardening'
      };
      status.textContent = 'Encrypting and sending request...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          status.textContent = 'Logged. Expect reply from contact@originzero.art.';
          form.reset();
        } else {
          status.classList.add('is-warn');
          status.textContent = 'Endpoint error. Use contact@originzero.art directly.';
        }
      } catch {
        status.classList.add('is-warn');
        status.textContent = 'Offline context. Send details to contact@originzero.art.';
      }
    });
  }

  notify();
})();
