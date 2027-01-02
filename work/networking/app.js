(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const CONCEPT_TAG = 'Networking · Protocols';

  const BGP_SCENARIOS = new Map([
    ['valid-v4', {
      prefix: '198.51.100.0/24',
      roa: 'AS64512 · maxLen /24',
      peer: 'Customer (AS64520)',
      ttl: '255 -> PASS',
      hops: [
        { asn: 'AS64520', role: 'cust', flag: 'ok' },
        { asn: 'AS64512', role: 'origin', flag: 'ok' }
      ],
      rov: 'VALID',
      aspa: 'VALID',
      action: 'ACCEPT',
      warn: false,
      reason: 'Prefix matches signed ROA for origin AS64512 with prefix length <= 24, and AS64520 is an authorized provider of AS64512.'
    }],
    ['invalid-maxlen', {
      prefix: '198.51.100.128/25',
      roa: 'AS64512 · maxLen /24',
      peer: 'Transit (AS64530)',
      ttl: '255 -> PASS',
      hops: [
        { asn: 'AS64530', role: 'prov', flag: 'ok' },
        { asn: 'AS64520', role: 'prov', flag: 'ok' },
        { asn: 'AS64512', role: 'origin', flag: 'leak' }
      ],
      rov: 'INVALID',
      aspa: 'VALID',
      action: 'DROP',
      warn: true,
      reason: 'Sub-prefix hijack risk: origin AS64512 matches, yet /25 exceeds the ROA maxLength of /24. ROV drops the route before installation.'
    }],
    ['invalid-origin', {
      prefix: '203.0.113.0/24',
      roa: 'AS64512 · maxLen /24',
      peer: 'Peer (AS64599)',
      ttl: '255 -> PASS',
      hops: [
        { asn: 'AS64599', role: 'peer', flag: 'ok' },
        { asn: 'AS64588', role: 'rogue', flag: 'leak' }
      ],
      rov: 'INVALID',
      aspa: 'INVALID',
      action: 'DROP',
      warn: true,
      reason: 'Both ROV and ASPA reject under SIDROPS: AS64588 is unauthorized to originate 203.0.113.0/24, and its ASPA lists {AS64540} only, not peer AS64599 (Not Provider+).'
    }],
    ['leak-aspa', {
      prefix: '2001:db8:10::/48',
      roa: 'AS64512 · maxLen /48',
      peer: 'Customer (AS64599)',
      ttl: '255 -> PASS',
      hops: [
        { asn: 'AS64599', role: 'leak', flag: 'leak' },
        { asn: 'AS64530', role: 'prov', flag: 'ok' },
        { asn: 'AS64520', role: 'prov', flag: 'ok' },
        { asn: 'AS64512', role: 'origin', flag: 'ok' }
      ],
      rov: 'VALID',
      aspa: 'INVALID',
      action: 'DROP',
      warn: true,
      reason: 'SIDROPS upstream route-leak detection: origin AS64512 passes ROV, yet AS64530 authorizes {AS0} (none), so hop AS64530 -> customer AS64599 is Not Provider+ (max_up_ramp = 3 < 4).'
    }],
    ['unknown-roa', {
      prefix: '192.0.2.0/24',
      roa: 'No covering ROA',
      peer: 'Peer (AS64550)',
      ttl: '255 -> PASS',
      hops: [
        { asn: 'AS64550', role: 'unreg', flag: 'unk' },
        { asn: 'AS64551', role: 'origin', flag: 'unk' }
      ],
      rov: 'UNKNOWN',
      aspa: 'UNKNOWN',
      action: 'ACCEPT (LOW PREF)',
      warn: false,
      reason: 'No ROA or ASPA record exists for AS64550/AS64551. Operators accept Unknown paths during global rollout with lower local-pref.'
    }],
    ['valid-v6', {
      prefix: '2001:db8:42::/48',
      roa: 'AS64512 · maxLen /48',
      peer: 'Transit (AS64530)',
      ttl: '255 -> PASS',
      hops: [
        { asn: 'AS64530', role: 'prov', flag: 'ok' },
        { asn: 'AS64520', role: 'prov', flag: 'ok' },
        { asn: 'AS64512', role: 'origin', flag: 'ok' }
      ],
      rov: 'VALID',
      aspa: 'VALID',
      action: 'ACCEPT',
      warn: false,
      reason: 'IPv6 RFC 3849 prefix matches signed ROA and preserves strictly ascending provider hops from AS64512 to AS64530.'
    }]
  ]);

  const makeSvgEl = (tag, attrs = {}) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  };

  const renderMtuChart = (svg, linkMtu, outerBytes, l2Bytes, innerMtu) => {
    const title = makeSvgEl('title', { id: 'nw-mtu-svg-t' });
    title.textContent = 'WireGuard Packet Envelope Breakdown';
    const desc = makeSvgEl('desc', { id: 'nw-mtu-svg-d' });
    desc.textContent = `Out of ${linkMtu} bytes: ${outerBytes + l2Bytes} outer IP and L2 overhead, 24 bytes UDP and WireGuard header, 16 bytes Poly1305 tag, leaving ${innerMtu} bytes inner MTU.`;

    const total = Math.max(linkMtu, 1);
    const barW = 576;
    const barX = 12;
    const barY = 14;
    const barH = 30;

    const wOuter = Math.max(12, Math.round(((outerBytes + l2Bytes) / total) * barW));
    const wEncap = Math.max(12, Math.round((24 / total) * barW));
    const wTag = Math.max(10, Math.round((16 / total) * barW));
    const wPayload = Math.max(20, barW - wOuter - wEncap - wTag);

    const nodes = [
      title,
      desc,
      makeSvgEl('rect', { x: barX, y: barY, width: wOuter, height: barH, class: 'nw-seg-outer' }),
      makeSvgEl('rect', { x: barX + wOuter, y: barY, width: wEncap, height: barH, class: 'nw-seg-encap' }),
      makeSvgEl('rect', { x: barX + wOuter + wEncap, y: barY, width: wTag, height: barH, class: 'nw-seg-tag' }),
      makeSvgEl('rect', { x: barX + wOuter + wEncap + wTag, y: barY, width: wPayload, height: barH, class: 'nw-seg-payload' })
    ];

    const payloadLabel = makeSvgEl('text', {
      x: barX + wOuter + wEncap + wTag + wPayload / 2,
      y: barY + 19,
      'text-anchor': 'middle',
      class: 'nw-svg-text'
    });
    payloadLabel.textContent = `Inner MTU: ${innerMtu} B`;
    nodes.push(payloadLabel);

    const legend = makeSvgEl('text', { x: barX, y: 62, class: 'nw-svg-text' });
    legend.textContent = `L2+Outer IP: ${outerBytes + l2Bytes} B  |  UDP+WG: 24 B  |  Poly1305: 16 B  |  Link: ${linkMtu} B`;
    nodes.push(legend);

    svg.replaceChildren(...nodes);
  };

  const initMtuCalculator = () => {
    const linkSel = document.getElementById('nw-link-mtu');
    const pppoeChk = document.getElementById('nw-opt-pppoe');
    const vlanChk = document.getElementById('nw-opt-vlan');
    const qinqChk = document.getElementById('nw-opt-qinq');
    const radios = Array.from(document.querySelectorAll('input[name="nwOuterIp"]'));

    const outOverhead = document.getElementById('nw-out-overhead');
    const outMtu = document.getElementById('nw-out-mtu');
    const outMss4 = document.getElementById('nw-out-mss4');
    const outMss6 = document.getElementById('nw-out-mss6');
    const outNote = document.getElementById('nw-out-note');
    const svg = document.getElementById('nw-mtu-svg');

    if (!linkSel || !svg) return;

    const recalc = () => {
      const linkMtu = Number(linkSel.value);
      const isPreClampedPppoe = linkMtu === 1492;
      pppoeChk.disabled = isPreClampedPppoe;
      if (isPreClampedPppoe) pppoeChk.checked = false;

      const outerFamily = radios.find((r) => r.checked)?.value || 'ipv6';
      const outerIpBytes = outerFamily === 'ipv6' ? 40 : 20;
      const l2Extra = (pppoeChk.checked ? 8 : 0) + (vlanChk.checked ? 4 : 0) + (qinqChk.checked ? 4 : 0);
      const wgFixed = 8 + 16 + 16; // UDP + WG header + Poly1305
      const overhead = outerIpBytes + l2Extra + wgFixed;
      const mtu = linkMtu - overhead;
      const mss4 = mtu - 40;
      const mss6 = mtu - 60;

      outOverhead.textContent = `${overhead} B`;
      outMtu.textContent = `${mtu} B`;
      outMss4.textContent = `${mss4} B`;
      outMss6.textContent = `${mss6} B`;

      outNote.classList.toggle('nw-note-warn', mtu < 1280);
      if (mtu < 1280) {
        outNote.textContent = `Warning: ${mtu} B drops below the RFC 8200 IPv6 minimum MTU of 1,280 B. Enable outer PMTU relief or avoid stacked encapsulations.`;
      } else if (isPreClampedPppoe) {
        outNote.textContent = `Pre-clamped PPPoE link (${mtu} B inner MTU): +8 B PPPoE overhead is already excluded from 1,492 B so it is not double-subtracted. Apply TCP MSS clamping (${mss4} B IPv4 / ${mss6} B IPv6).`;
      } else if (outerFamily === 'ipv4' && mtu > 1420 && linkMtu === 1500) {
        outNote.textContent = `IPv4-only fit yields ${mtu} B (60 B overhead). Consider clamping to 1,420 B if peers may roam onto outer IPv6 networks.`;
      } else {
        outNote.textContent = `Healthy envelope: ${mtu} B inner MTU satisfies the 1,280 B IPv6 floor. Apply TCP MSS clamping (${mss4} B IPv4 / ${mss6} B IPv6) on transit routers.`;
      }

      renderMtuChart(svg, linkMtu, outerIpBytes, l2Extra, mtu);
    };

    [linkSel, pppoeChk, vlanChk, qinqChk, ...radios].forEach((el) => {
      el.addEventListener('change', recalc);
    });
    recalc();
  };

  const applyVerdictClass = (el, verdict) => {
    el.classList.remove('nw-v-valid', 'nw-v-invalid', 'nw-v-unknown');
    if (verdict === 'VALID') el.classList.add('nw-v-valid');
    else if (verdict === 'INVALID') el.classList.add('nw-v-invalid');
    else el.classList.add('nw-v-unknown');
  };

  const initBgpValidator = () => {
    const sel = document.getElementById('nw-bgp-case');
    if (!sel) return;

    const prefixEl = document.getElementById('nw-bgp-prefix');
    const roaEl = document.getElementById('nw-bgp-roa');
    const peerEl = document.getElementById('nw-bgp-peer');
    const ttlEl = document.getElementById('nw-bgp-ttl');
    const pathEl = document.getElementById('nw-bgp-path');
    const rovEl = document.getElementById('nw-bgp-rov');
    const aspaEl = document.getElementById('nw-bgp-aspa');
    const actionEl = document.getElementById('nw-bgp-action');
    const reasonEl = document.getElementById('nw-bgp-reason');

    const renderScenario = () => {
      const scenario = BGP_SCENARIOS.get(sel.value);
      if (!scenario) return;

      prefixEl.textContent = scenario.prefix;
      roaEl.textContent = scenario.roa;
      peerEl.textContent = scenario.peer;
      ttlEl.textContent = scenario.ttl;
      rovEl.textContent = scenario.rov;
      aspaEl.textContent = scenario.aspa;
      actionEl.textContent = scenario.action;
      reasonEl.textContent = scenario.reason;

      applyVerdictClass(rovEl, scenario.rov);
      applyVerdictClass(aspaEl, scenario.aspa);
      reasonEl.classList.toggle('nw-note-warn', scenario.warn);

      const hopNodes = [];
      scenario.hops.forEach((hop, idx) => {
        if (idx > 0) {
          const arrow = document.createElement('span');
          arrow.className = 'nw-hop-arrow';
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '<-';
          hopNodes.push(arrow);
        }
        const chip = document.createElement('span');
        chip.className = 'nw-hop';
        if (hop.flag === 'leak') chip.classList.add('nw-hop-leak');
        if (hop.flag === 'unk') chip.classList.add('nw-hop-unk');
        chip.textContent = `${hop.asn} (${hop.role})`;
        hopNodes.push(chip);
      });
      pathEl.replaceChildren(...hopNodes);
    };

    sel.addEventListener('change', renderScenario);
    renderScenario();
  };

  const initContactForm = () => {
    const form = document.getElementById('nw-contact-form');
    const status = document.getElementById('nw-form-status');
    if (!form || !status) return;

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      status.className = 'nw-status';

      const hp = form.elements.website?.value?.trim();
      if (hp) {
        status.textContent = 'Brief accepted.';
        status.classList.add('nw-status-ok');
        form.reset();
        return;
      }

      if (!form.checkValidity()) {
        form.reportValidity();
        status.textContent = 'Please complete name, valid email, and protocol scope.';
        status.classList.add('nw-status-err');
        return;
      }

      const payload = {
        name: form.elements.name.value.trim(),
        email: form.elements.email.value.trim(),
        message: form.elements.message.value.trim(),
        concept: CONCEPT_TAG,
        website: ''
      };

      status.textContent = 'Transmitting network brief...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        status.textContent = 'Brief logged. We respond under Mutual NDA within one business day.';
        status.classList.add('nw-status-ok');
        form.reset();
      } catch {
        status.textContent = 'API endpoint unavailable in this preview. Send directly to contact@originzero.art.';
        status.classList.add('nw-status-err');
      }
    });
  };

  document.addEventListener('DOMContentLoaded', () => {
    initMtuCalculator();
    initBgpValidator();
    initContactForm();
  });
})();
