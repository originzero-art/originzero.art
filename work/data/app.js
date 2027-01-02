"use strict";

class LedgerEngine {
  constructor() {
    this.quantBytes = new Map([
      ["fp32", 4],
      ["int8", 1],
      ["binary", 0.125]
    ]);

    this.ioProfiles = new Map([
      ["io_uring", { mult: 2.65, label: "2.65x vs sync (~3.4 GiB/s NVMe scan)" }],
      ["worker", { mult: 1.9, label: "1.90x vs sync (~2.4 GiB/s AIO pool)" }],
      ["sync", { mult: 1.0, label: "1.00x baseline (~1.28 GiB/s blocking)" }]
    ]);

    this.controls = {
      count: document.getElementById("fl-in-count"),
      dims: document.getElementById("fl-in-dims"),
      quant: document.getElementById("fl-in-quant"),
      m: document.getElementById("fl-in-m"),
      writeRatio: document.getElementById("fl-in-write"),
      engine: document.getElementById("fl-in-engine"),
      io: document.getElementById("fl-in-io"),
      dfiles: document.getElementById("fl-in-dfiles")
    };

    this.outputs = {
      count: document.getElementById("fl-out-count"),
      m: document.getElementById("fl-out-m"),
      writeRatio: document.getElementById("fl-out-write"),
      dfiles: document.getElementById("fl-out-dfiles"),
      ram: document.getElementById("fl-res-ram"),
      ramBreak: document.getElementById("fl-res-ram-break"),
      progRam: document.getElementById("fl-prog-ram"),
      nodeFit: document.getElementById("fl-res-node-fit"),
      waf: document.getElementById("fl-res-waf"),
      raf: document.getElementById("fl-res-raf"),
      saf: document.getElementById("fl-res-saf"),
      dv: document.getElementById("fl-res-dv"),
      dvSub: document.getElementById("fl-res-dv-sub"),
      io: document.getElementById("fl-res-io"),
      ioSub: document.getElementById("fl-res-io-sub")
    };
  }

  formatCount(n) {
    if (n >= 1000000) {
      return (n / 1000000).toFixed(1) + "M";
    }
    return Math.round(n / 1000) + "K";
  }

  computeHnswRam(count, dims, quantKey, mDegree) {
    const bpd = this.quantBytes.get(quantKey) || 4;
    const rawVecBytes = count * dims * bpd;
    const graphBytes = count * (2 * mDegree * 4 + 16);
    const gib = 1024 * 1024 * 1024;
    const vecGib = (rawVecBytes * 1.15) / gib;
    const graphGib = (graphBytes * 1.15) / gib;
    const totalGib = vecGib + graphGib;
    return { vecGib, graphGib, totalGib };
  }

  computeRum(engineKey, writePct) {
    const w = writePct / 100;
    if (engineKey === "leveled") {
      return {
        waf: (10 + w * 18).toFixed(1) + "x",
        raf: (1.15 + w * 0.4).toFixed(2) + "x",
        saf: "1.11x"
      };
    }
    if (engineKey === "tiered") {
      return {
        waf: (3.2 + w * 4.6).toFixed(1) + "x",
        raf: (2.8 + w * 2.1).toFixed(2) + "x",
        saf: (1.65 + w * 0.5).toFixed(2) + "x"
      };
    }
    return {
      waf: (2.4 + w * 6.5).toFixed(1) + "x",
      raf: (1.05 + w * 0.18).toFixed(2) + "x",
      saf: (1.22 + w * 0.35).toFixed(2) + "x"
    };
  }

  recommendNode(totalGib) {
    if (totalGib <= 16) {
      return "Fits comfortably on a 32 GiB RAM instance (with OS page cache headroom).";
    }
    if (totalGib <= 64) {
      return "Target 128 GiB RAM host or switch fp32 -> int8 to quarter memory cost.";
    }
    if (totalGib <= 192) {
      return "Requires 256 GiB+ node, binary quantization, or sharded HNSW partitions.";
    }
    return "Exceeds 256 GiB single-node budget: shard across cluster or adopt DiskANN / binary.";
  }

  recalculate() {
    const count = Number(this.controls.count.value);
    const dims = Number(this.controls.dims.value);
    const quant = this.controls.quant.value;
    const mDegree = Number(this.controls.m.value);
    const writePct = Number(this.controls.writeRatio.value);
    const engine = this.controls.engine.value;
    const ioKey = this.controls.io.value;
    const deleteFiles = Number(this.controls.dfiles.value);

    this.outputs.count.textContent = this.formatCount(count);
    this.outputs.m.textContent = String(mDegree);
    this.outputs.writeRatio.textContent = writePct + "%";
    this.outputs.dfiles.textContent = String(deleteFiles);

    const ram = this.computeHnswRam(count, dims, quant, mDegree);
    this.outputs.ram.textContent = ram.totalGib.toFixed(2) + " GiB";
    this.outputs.ramBreak.textContent =
      "Vectors: " + ram.vecGib.toFixed(2) + " GiB · Graph edges: " + ram.graphGib.toFixed(2) + " GiB";
    this.outputs.progRam.value = Math.min(256, Math.max(2, Math.round(ram.totalGib)));
    this.outputs.nodeFit.textContent = this.recommendNode(ram.totalGib);

    const rum = this.computeRum(engine, writePct);
    this.outputs.waf.textContent = rum.waf;
    this.outputs.raf.textContent = rum.raf;
    this.outputs.saf.textContent = rum.saf;

    const reduction = (((deleteFiles - 1) / deleteFiles) * 100).toFixed(1);
    this.outputs.dv.textContent = deleteFiles + " v2 files -> 1 Puffin DV (-" + reduction + "% lookup)";
    this.outputs.dvSub.textContent =
      "Iceberg v3 Roaring bitmap eliminates " + (deleteFiles - 1) +
      " redundant positional delete opens per data file scan.";

    const ioProf = this.ioProfiles.get(ioKey) || this.ioProfiles.get("sync");
    const vacMins = Math.max(4, Math.round((42 / ioProf.mult) * (0.65 + writePct / 100)));
    this.outputs.io.textContent = ioProf.label;
    this.outputs.ioSub.textContent =
      "Estimated 500 GiB VACUUM window: ~" + vacMins + " min (" + ioKey +
      " dispatch queue active).";
  }

  bind() {
    if (!this.controls.count) {
      return;
    }
    const self = this;
    Object.values(this.controls).forEach(function (el) {
      el.addEventListener("input", function () {
        self.recalculate();
      });
      el.addEventListener("change", function () {
        self.recalculate();
      });
    });
    this.recalculate();
  }
}

function attachLedgerForm() {
  const form = document.getElementById("fl-contact-form");
  const status = document.getElementById("fl-status");
  if (!form || !status) {
    return;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    status.className = "fl-status";

    if (!form.checkValidity()) {
      form.reportValidity();
      status.className = "fl-status fl-status-bad";
      status.textContent = "Please complete all required intake fields.";
      return;
    }

    const fd = new FormData(form);
    const body = {
      name: String(fd.get("name") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      message: String(fd.get("message") || "").trim(),
      website: String(fd.get("website") || "").trim(),
      concept: "Data · Storage Engines"
    };

    status.textContent = "Dispatching brief...";

    fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
      .then(function (resp) {
        if (!resp.ok) {
          throw new Error("Status " + resp.status);
        }
        form.reset();
        status.className = "fl-status fl-status-ok";
        status.textContent = "Brief logged. Reply will arrive at " + body.email + ".";
      })
      .catch(function () {
        status.className = "fl-status fl-status-bad";
        status.textContent = "Static preview mode: send directly via contact@originzero.art.";
      });
  });
}

function attachStackExplorer() {
  const stage = document.getElementById("fl-iso-stage");
  const btnFlat = document.getElementById("fl-btn-flat");
  const btnExplode = document.getElementById("fl-btn-explode");
  const slabs = document.querySelectorAll(".fl-slab");
  const tagEl = document.getElementById("fl-slab-tag");
  const titleEl = document.getElementById("fl-slab-title");
  const bodyEl = document.getElementById("fl-slab-body");
  const latEl = document.getElementById("fl-slab-lat");
  const ampEl = document.getElementById("fl-slab-amp");
  const invEl = document.getElementById("fl-slab-inv");

  if (!stage || !btnFlat || !btnExplode || !tagEl || !titleEl || !bodyEl) {
    return;
  }

  const planeDetails = new Map([
    ["ram", {
      tag: "PLANE 01 · HOT MEMORY",
      title: "Hot RAM / B+Tree",
      body: "Sub-millisecond point lookups hit pinned shared buffers backed by time-ordered uuidv7() leaf pages. Multi-column B-tree skip scans traverse low-cardinality leading keys without maintaining redundant composite indexes.",
      lat: "80 ns - 120 us",
      amp: "RAF 1.0x - 1.2x",
      inv: "Checksum-guarded 8 KiB pages"
    }],
    ["wal", {
      tag: "PLANE 02 · ASYNC DURABILITY",
      title: "WAL / io_uring",
      body: "PostgreSQL 18 pipelines sequential scans, bitmap heap scans, and VACUUM page reads across Linux io_uring submission queues instead of stalling on blocking OS read-ahead calls.",
      lat: "40 us - 400 us NVMe",
      amp: "WAF 2.4x - 8.2x (FPI + WAL)",
      inv: "2.1B MVCC XID horizon"
    }],
    ["puffin", {
      tag: "PLANE 03 · DELETE CONSOLIDATION",
      title: "Puffin DV",
      body: "Iceberg v3 replaces dozens of small positional delete files per partition with a single Roaring-bitmap Deletion Vector per data file stored inside Puffin sidecars and merged in RAM.",
      lat: "Sub-millisecond bitmap merge",
      amp: "1 active DV per data file",
      inv: "Zero-copy v2 -> v3 upgrade"
    }],
    ["parquet", {
      tag: "PLANE 04 · IMMUTABLE COLUMNAR",
      title: "Parquet Object Layer",
      body: "Cold telemetry and shredded VARIANT sub-paths compress under Zstd inside immutable object storage row groups, pruned via min/max stats and protected by rolling expire_snapshots retention.",
      lat: "15 ms - 120 ms TTFB",
      amp: "SAF ~1.05x post-compact",
      inv: "72h+ snapshot safety window"
    }]
  ]);

  function setMode(exploded) {
    stage.classList.toggle("fl-is-exploded", exploded);
    stage.classList.toggle("fl-is-flat", !exploded);
    btnExplode.classList.toggle("fl-tog-active", exploded);
    btnFlat.classList.toggle("fl-tog-active", !exploded);
    btnExplode.setAttribute("aria-pressed", String(exploded));
    btnFlat.setAttribute("aria-pressed", String(!exploded));
  }

  function selectSlab(key) {
    const info = planeDetails.get(key);
    if (!info) {
      return;
    }
    slabs.forEach(function (el) {
      el.classList.toggle("fl-slab-selected", el.getAttribute("data-slab") === key);
    });
    tagEl.textContent = info.tag;
    titleEl.textContent = info.title;
    bodyEl.textContent = info.body;
    latEl.textContent = info.lat;
    ampEl.textContent = info.amp;
    invEl.textContent = info.inv;
  }

  btnFlat.addEventListener("click", function () {
    setMode(false);
  });
  btnExplode.addEventListener("click", function () {
    setMode(true);
  });

  slabs.forEach(function (btn) {
    const key = btn.getAttribute("data-slab") || "ram";
    btn.addEventListener("click", function () {
      selectSlab(key);
    });
    btn.addEventListener("focus", function () {
      selectSlab(key);
    });
  });
}

document.addEventListener("DOMContentLoaded", function () {
  const engine = new LedgerEngine();
  engine.bind();
  attachStackExplorer();
  attachLedgerForm();
});
