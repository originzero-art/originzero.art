(() => {
  'use strict';

  const NS_SVG = 'http://www.w3.org/2000/svg';

  class FabricBoard {
    constructor() {
      this.svg = document.getElementById('tp-fabric-svg');
      this.btnUec = document.getElementById('tp-btn-uec');
      this.btnRoce = document.getElementById('tp-btn-roce');
      this.btnReset = document.getElementById('tp-btn-reset');
      this.btnFlat = document.getElementById('tp-btn-flat');
      this.btnIso = document.getElementById('tp-btn-iso');
      this.isoStage = document.getElementById('tp-iso-stage');
      this.outLinks = document.getElementById('tp-out-links');
      this.outBw = document.getElementById('tp-out-bw');
      this.outMode = document.getElementById('tp-out-mode');
      this.outP99 = document.getElementById('tp-out-p99');
      this.note = document.getElementById('tp-fabric-msg');
      this.kbdBox = document.getElementById('tp-link-buttons');

      this.mode = 'uec';
      this.spines = [180, 380, 580, 780];
      this.leaves = [180, 380, 580, 780];
      this.cutSet = new Set();

      if (!this.svg) return;
      this.bindControls();
      this.render();
    }

    el(tag, attrs) {
      const node = document.createElementNS(NS_SVG, tag);
      for (const key of Object.keys(attrs)) {
        node.setAttribute(key, String(attrs[key]));
      }
      return node;
    }

    linkKey(s, l) {
      return `S${s + 1}-L${l + 1}`;
    }

    toggleLink(key) {
      if (this.cutSet.has(key)) this.cutSet.delete(key);
      else this.cutSet.add(key);
      this.render();
    }

    bindControls() {
      this.btnUec.addEventListener('click', () => {
        this.mode = 'uec';
        this.btnUec.classList.add('tp-active');
        this.btnRoce.classList.remove('tp-active');
        this.btnUec.setAttribute('aria-pressed', 'true');
        this.btnRoce.setAttribute('aria-pressed', 'false');
        this.render();
      });

      this.btnRoce.addEventListener('click', () => {
        this.mode = 'roce';
        this.btnRoce.classList.add('tp-active');
        this.btnUec.classList.remove('tp-active');
        this.btnRoce.setAttribute('aria-pressed', 'true');
        this.btnUec.setAttribute('aria-pressed', 'false');
        this.render();
      });

      this.btnReset.addEventListener('click', () => {
        this.cutSet.clear();
        this.render();
      });

      if (this.btnFlat && this.btnIso && this.isoStage) {
        const setIso = (enabled) => {
          this.isoStage.classList.toggle('tp-iso-active', enabled);
          this.btnIso.classList.toggle('tp-view-active', enabled);
          this.btnFlat.classList.toggle('tp-view-active', !enabled);
          this.btnIso.setAttribute('aria-pressed', String(enabled));
          this.btnFlat.setAttribute('aria-pressed', String(!enabled));
        };

        this.btnFlat.addEventListener('click', () => setIso(false));
        this.btnIso.addEventListener('click', () => setIso(true));
      }
    }

    computeMetrics() {
      const total = 16;
      const alive = total - this.cutSet.size;
      const bwGbps = alive * 800;
      const pct = Math.round((alive / total) * 100);
      const cuts = this.cutSet.size;

      let p99;
      if (this.mode === 'uec') {
        p99 = alive === 0 ? 'PARTITION' : `${18 + cuts * 3} us`;
      } else {
        p99 = alive === 0 ? 'PARTITION' : cuts === 0 ? '42 us' : `${42 + cuts * 48 + (cuts > 2 ? 190 : 0)} us`;
      }
      return { alive, total, bwTbps: (bwGbps / 1000).toFixed(1), pct, cuts, p99 };
    }

    render() {
      const children = [];
      const t = this.el('title', { id: 'tp-svg-t' });
      t.textContent = 'Interactive 4-by-4 Clos Leaf-Spine Fabric';
      const d = this.el('desc', { id: 'tp-svg-d' });
      d.textContent = 'Blueprint fabric diagram where clicking any trunk toggles a fiber cut and recomputes bisection bandwidth and p99 latency.';
      children.push(t, d);

      // Subtle guide lines
      for (const y of [80, 195, 310]) {
        children.push(this.el('line', { x1: 36, y1: y, x2: 924, y2: y, class: 'tp-svg-bg-grid' }));
      }

      const stageSpine = this.el('text', { x: 40, y: 54, class: 'tp-stage-tag' });
      stageSpine.textContent = 'SPINE TIER · AS 4200000100';
      children.push(stageSpine);

      const stageLeaf = this.el('text', { x: 40, y: 356, class: 'tp-stage-tag' });
      stageLeaf.textContent = 'LEAF RACKS · UNIQUE PRIVATE ASNs (4200000201 - 204)';
      children.push(stageLeaf);

      const metrics = this.computeMetrics();
      const kbdNodes = [];

      // Draw all 16 trunks
      for (let s = 0; s < this.spines.length; s++) {
        for (let l = 0; l < this.leaves.length; l++) {
          const key = this.linkKey(s, l);
          const isCut = this.cutSet.has(key);
          let cls = 'tp-link-up-uec';
          if (isCut) cls = 'tp-link-cut';
          else if (this.mode === 'roce') cls = metrics.cuts >= 1 && (s === l) ? 'tp-link-up-roce-warn' : 'tp-link-up-roce';

          const sx = this.spines[s];
          const lx = this.leaves[l];
          const line = this.el('line', { x1: sx, y1: 112, x2: lx, y2: 278, class: cls });
          const hit = this.el('line', { x1: sx, y1: 112, x2: lx, y2: 278, class: 'tp-link-hit' });
          hit.addEventListener('click', () => this.toggleLink(key));

          children.push(line, hit);

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = isCut ? 'tp-link-btn tp-link-btn-cut' : 'tp-link-btn';
          btn.textContent = isCut ? `${key} CUT` : `${key} UP`;
          btn.addEventListener('click', () => this.toggleLink(key));
          kbdNodes.push(btn);
        }
      }

      // Draw Spine boxes
      this.spines.forEach((x, idx) => {
        children.push(this.el('rect', { x: x - 62, y: 68, width: 124, height: 46, rx: 3, class: 'tp-node-spine' }));
        const label = this.el('text', { x, y: 89, 'text-anchor': 'middle', class: 'tp-node-label' });
        label.textContent = `SPINE-0${idx + 1}`;
        const sub = this.el('text', { x, y: 105, 'text-anchor': 'middle', class: 'tp-node-sub' });
        sub.textContent = '3.2 Tbps · ECMP';
        children.push(label, sub);
      });

      // Draw Leaf boxes
      this.leaves.forEach((x, idx) => {
        children.push(this.el('rect', { x: x - 66, y: 276, width: 132, height: 48, rx: 3, class: 'tp-node-leaf' }));
        const label = this.el('text', { x, y: 298, 'text-anchor': 'middle', class: 'tp-node-label' });
        label.textContent = `LEAF-0${idx + 1}`;
        const sub = this.el('text', { x, y: 314, 'text-anchor': 'middle', class: 'tp-node-sub' });
        sub.textContent = `AS 420000020${idx + 1}`;
        children.push(label, sub);
      });

      this.svg.replaceChildren(...children);
      this.kbdBox.replaceChildren(...kbdNodes);

      this.outLinks.textContent = `${metrics.alive} / ${metrics.total}`;
      this.outBw.textContent = `${metrics.bwTbps} Tbps bidir (${metrics.pct}%)`;
      this.outMode.textContent = this.mode === 'uec' ? 'UEC 1.0 · UET' : 'RoCEv2 · PFC';
      this.outP99.textContent = metrics.p99;

      const p99Wrap = this.outP99.closest('.tp-t-cell');
      const warn = (this.mode === 'roce' && metrics.cuts > 0) || metrics.alive === 0;
      p99Wrap.classList.toggle('tp-t-bad', warn);
      this.note.classList.toggle('tp-note-bad', warn);

      const unidirTbps = (Number(metrics.bwTbps) / 2).toFixed(1);
      if (metrics.alive === 0) {
        this.note.textContent = 'Total spine-leaf partition: zero surviving cross-rack trunks remain.';
      } else if (this.mode === 'uec') {
        this.note.textContent = `${metrics.cuts} link cut(s) simulated. ${metrics.bwTbps} Tbps bidirectional bisection (${unidirTbps} Tbps unidirectional cut). UEC 1.0 sprays packets across ${metrics.alive} healthy trunks without PFC pause propagation (illustrative model curve).`;
      } else if (metrics.cuts === 0) {
        this.note.textContent = `RoCEv2 steady state (${metrics.bwTbps} Tbps bidir / ${unidirTbps} Tbps unidir cut) looks clean, yet a single link cut triggers ECMP hash polarization and PFC pause backpressure. Click any trunk to simulate it (illustrative model curve).`;
      } else {
        this.note.textContent = `PFC congestion alert: ${metrics.cuts} cut link(s) concentrate elephant flows onto remaining RoCEv2 trunks, inflating illustrative model p99 latency to ${metrics.p99}.`;
      }
    }
  }

  class QuorumBench {
    constructor() {
      this.slider = document.getElementById('tp-node-slider');
      this.val = document.getElementById('tp-node-val');
      this.quorum = document.getElementById('tp-out-quorum');
      this.fault = document.getElementById('tp-out-fault');
      this.eff = document.getElementById('tp-out-eff');
      this.dots = document.getElementById('tp-raft-dots');
      this.advice = document.getElementById('tp-raft-advice');
      if (!this.slider) return;
      this.slider.addEventListener('input', () => this.update());
      this.update();
    }

    update() {
      const n = Number(this.slider.value);
      const q = Math.floor(n / 2) + 1;
      const f = Math.floor((n - 1) / 2);
      const isOdd = n % 2 === 1;

      this.val.textContent = String(n);
      this.quorum.textContent = String(q);
      this.fault.textContent = String(f);
      this.eff.textContent = isOdd ? 'Optimal (Odd)' : 'Wasted Node (Even)';

      const nodes = [];
      for (let i = 1; i <= n; i++) {
        const badge = document.createElement('span');
        badge.className = i <= q ? 'tp-voter' : 'tp-voter tp-voter-spare';
        badge.textContent = i <= q ? `V${i} · Q` : `V${i} · F`;
        nodes.push(badge);
      }
      this.dots.replaceChildren(...nodes);

      this.advice.classList.toggle('tp-note-bad', !isOdd);
      if (n === 1) {
        this.advice.textContent = 'Single voter has zero fault tolerance (F = 0). Suitable only for ephemeral lab runs.';
      } else if (isOdd) {
        this.advice.textContent = `${n} voters tolerate ${f} simultaneous node loss(es) while keeping quorum at ${q}. Minimal write-amplification footprint.`;
      } else {
        this.advice.textContent = `Even cluster warning: ${n} voters tolerate only ${f} failure(s), identical to ${n - 1} voters while increasing replication latency and split-vote odds.`;
      }
    }
  }

  class DispatchForm {
    constructor() {
      this.form = document.getElementById('tp-contact-form');
      this.status = document.getElementById('tp-form-status');
      if (!this.form || !this.status) return;
      this.form.addEventListener('submit', (e) => this.handle(e));
    }

    async handle(ev) {
      ev.preventDefault();
      this.status.className = 'tp-form-status';

      if (this.form.elements.website?.value?.trim()) {
        this.status.textContent = 'Inquiry received.';
        this.status.classList.add('tp-status-ok');
        this.form.reset();
        return;
      }

      if (!this.form.checkValidity()) {
        this.form.reportValidity();
        this.status.textContent = 'Fill out name, valid email, and fabric requirements.';
        this.status.classList.add('tp-status-bad');
        return;
      }

      const body = {
        name: this.form.elements.name.value.trim(),
        email: this.form.elements.email.value.trim(),
        message: this.form.elements.message.value.trim(),
        concept: 'Topology · Clos & Consensus',
        website: ''
      };

      this.status.textContent = 'Sending inquiry...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (!res.ok) throw new Error('Bad status');
        this.status.textContent = 'Inquiry transmitted. Expect a technical reply within one business day.';
        this.status.classList.add('tp-status-ok');
        this.form.reset();
      } catch {
        this.status.textContent = 'Preview mode cannot reach /api/contact. Email contact@originzero.art directly.';
        this.status.classList.add('tp-status-bad');
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new FabricBoard();
    new QuorumBench();
    new DispatchForm();
  });
})();
