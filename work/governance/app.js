/* Geneva Diplomatic Broadsheet · Interactive Quorum Docket & Dispatch Form */

class GovernanceDocket {
  constructor() {
    this.sectorInput = document.getElementById("gd-sector");
    this.oversightInput = document.getElementById("gd-oversight");
    this.roleInput = document.getElementById("gd-role");
    this.extFlag = document.getElementById("gd-ext-flag");
    this.synthFlag = document.getElementById("gd-synth-flag");

    this.codeNode = document.getElementById("gd-out-code");
    this.tierNode = document.getElementById("gd-out-tier");
    this.summaryNode = document.getElementById("gd-out-summary");
    this.quorumNode = document.getElementById("gd-out-quorum");
    this.ttlNode = document.getElementById("gd-out-ttl");
    this.madrNode = document.getElementById("gd-out-madr");
    this.listNode = document.getElementById("gd-out-obligations");
    this.deadlineNode = document.getElementById("gd-out-deadline");

    this.contactForm = document.getElementById("gd-contact-form");
    this.statusNode = document.getElementById("gd-form-status");
    this.submitBtn = document.getElementById("gd-submit-btn");
    this.stackStage = document.getElementById("gd-stack-stage");
    this.spreadBtns = Array.prototype.slice.call(
      document.querySelectorAll("[data-gd-spread]")
    );

    this.sectorProfiles = new Map([
      [
        "internal_ops",
        {
          tier: 4,
          code: "TIER-04",
          title: "Minimal Risk",
          summary: "Internal workflow tooling without direct rights impact. 1-of-2 quorum is strictly for non-production sandboxes; production overrides require 2-of-3.",
          quorum: "1-of-2 (sandbox)",
          ttlMinutes: 240,
          madr: "Stream Lead",
          deadline: "Voluntary code of conduct; maintain inventory row inside ISO/IEC 42001 Clause 8.",
          obligations: [
            "Record system owner, model lineage, and sunset date in the AIMS asset register.",
            "Keep internal prompts free of regulated personal identifiers.",
            "Enforce 2-of-3 quorum before any production environment override."
          ]
        }
      ],
      [
        "customer_chat",
        {
          tier: 3,
          code: "TIER-03",
          title: "Limited Risk (Article 50)",
          summary: "Direct interaction with natural persons triggers clear AI disclosure before substantive engagement.",
          quorum: "2-of-3",
          ttlMinutes: 60,
          madr: "Stream + Security",
          deadline: "Statutory Horizon: Article 50 active since August 2, 2026 (up to EUR 15M or 3% turnover).",
          obligations: [
            "Inform natural persons clearly that responses come from an AI system.",
            "Log escalation handoffs to named human support agents.",
            "Map user-facing controls to ISO/IEC 42001 Annex A.8."
          ]
        }
      ],
      [
        "synthetic_media",
        {
          tier: 3,
          code: "TIER-03",
          title: "Limited Risk (Article 50 Marking)",
          summary: "Synthetic text, audio, image, or video outputs require verifiable provenance marking and disclosure.",
          quorum: "2-of-3",
          ttlMinutes: 45,
          madr: "Stream + Legal",
          deadline: "Statutory Horizon: Legacy marking transition ended December 2, 2026 for Art. 50(2).",
          obligations: [
            "Embed machine-readable provenance marks detectable by downstream verification tools.",
            "Label public-interest automated text or deepfake assets visibly for end users.",
            "Verify watermark resilience inside CI regression suites."
          ]
        }
      ],
      [
        "employment_credit",
        {
          tier: 2,
          code: "TIER-02",
          title: "High Risk (Annex III)",
          summary: "Decisions affecting employment, creditworthiness, or education require full QMS and human oversight.",
          quorum: "3-of-5",
          ttlMinutes: 30,
          madr: "Architecture + Legal + Risk",
          deadline: "Statutory Horizon: Annex III high-risk enforcement deferred to December 2, 2027 (Art. 50 active Aug 2026).",
          obligations: [
            "Operate documented risk management, bias evaluation, and drift monitoring under Clause 6.1 and 8.2.",
            "Preserve append-only decision logs enabling external conformity assessment.",
            "Provide affected individuals with a meaningful right to human review."
          ]
        }
      ],
      [
        "critical_infra",
        {
          tier: 2,
          code: "TIER-02",
          title: "High Risk (Critical Infrastructure)",
          summary: "Safety-relevant operational controls require hardware-backed custody and strict rollback guarantees.",
          quorum: "3-of-5",
          ttlMinutes: 15,
          madr: "SRE + Security + Exec Sponsor",
          deadline: "Statutory Horizon: Annex III high-risk enforcement deferred to December 2, 2027; prepare QMS early.",
          obligations: [
            "Enforce deterministic fallback paths isolated from probabilistic model outputs.",
            "Bind every override action to FIDO2 dual-control ceremony with automatic 15-minute expiry.",
            "Run scheduled tabletop recovery drills with blameless 48-hour reviews."
          ]
        }
      ],
      [
        "social_scoring",
        {
          tier: 1,
          code: "TIER-01",
          title: "Unacceptable Risk (Prohibited)",
          summary: "Prohibited practice under the EU AI Act. Architecture must halt deployment before staging or release.",
          quorum: "BLOCKED",
          ttlMinutes: 0,
          madr: "Executive Prohibition Gate",
          deadline: "Statutory Horizon: Prohibited immediately; zero break-glass lease permitted.",
          obligations: [
            "Halt model promotion and revoke deployment credentials immediately.",
            "Document formal MADR rejection record (Deprecated or Superseded) with Legal counsel.",
            "Escalate alternative non-prohibited design options through NIST AI RMF MAP review."
          ]
        }
      ]
    ]);
  }

  init() {
    if (this.sectorInput) {
      var controls = [
        this.sectorInput,
        this.oversightInput,
        this.roleInput,
        this.extFlag,
        this.synthFlag
      ];
      for (var i = 0; i < controls.length; i += 1) {
        controls[i].addEventListener("change", this.recalculate.bind(this));
      }
      this.recalculate();
    }

    if (this.contactForm) {
      this.contactForm.addEventListener("submit", this.handleSubmit.bind(this));
    }

    if (this.stackStage && this.spreadBtns.length > 0) {
      var self = this;
      this.spreadBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var mode = btn.getAttribute("data-gd-spread") === "fanned" ? "fanned" : "layered";
          self.stackStage.setAttribute("data-spread", mode);
          self.spreadBtns.forEach(function (other) {
            other.setAttribute("aria-pressed", other === btn ? "true" : "false");
          });
        });
      });
    }
  }

  recalculate() {
    var sectorKey = this.sectorInput.value;
    var oversight = this.oversightInput.value;
    var role = this.roleInput.value;
    var hasExternal = this.extFlag.checked;
    var hasSynthetic = this.synthFlag.checked;

    var base = this.sectorProfiles.get(sectorKey);
    if (!base) {
      return;
    }

    var tier = base.tier;
    var code = base.code;
    var title = base.title;
    var summary = base.summary;
    var quorum = base.quorum;
    var ttlMinutes = base.ttlMinutes;
    var madr = base.madr;
    var deadline = base.deadline;
    var obligations = base.obligations.slice();

    if (tier > 1) {
      if (hasExternal && tier === 4) {
        tier = 3;
        code = "TIER-03";
        title = "Limited Risk (Elevated via Exposure)";
        summary = "External interaction with natural persons upgrades an internal tool into Article 50 disclosure scope.";
        quorum = "2-of-3";
        ttlMinutes = 60;
        madr = "Stream + Security";
        deadline = "Statutory Horizon: Article 50 disclosure active since August 2, 2026.";
        obligations.push("Disclose AI interaction explicitly inside user interface headers or session openings.");
      }

      if (hasSynthetic) {
        if (tier > 3) {
          tier = 3;
          code = "TIER-03";
          title = "Limited Risk (Synthetic Marking)";
          summary = "Synthetic audio, image, video, or deepfake output elevates this system into Article 50(2) provenance marking and deployer disclosure scope.";
          quorum = "2-of-3";
          ttlMinutes = 45;
          madr = "Stream + Legal";
          deadline = "Statutory Horizon: Legacy marking transition ended December 2, 2026 for Art. 50(2).";
        }
        obligations.push("Attach machine-readable provenance metadata per Article 50(2) (legacy cutoff December 2, 2026).");
      }

      if (role === "provider" || role === "both") {
        obligations.push("Maintain technical documentation, model cards, and downstream marking specs as Provider.");
        if (ttlMinutes > 30) {
          ttlMinutes -= 15;
        }
      }

      if (oversight === "autonomous") {
        obligations.push("Autonomous execution requires automated kill-switch verification, daily drift alerting, and TTL capped at 60 min.");
        if (quorum === "1-of-2 (sandbox)" || quorum === "1-of-2") {
          quorum = "2-of-3";
        } else if (quorum === "2-of-3") {
          quorum = "3-of-5";
        }
        if (ttlMinutes > 20) {
          ttlMinutes = Math.max(15, ttlMinutes - 15);
        }
        if (ttlMinutes > 60) {
          ttlMinutes = 60;
        }
      } else if (oversight === "hotl") {
        obligations.push("Verify on-call override SLA and real-time suspension telemetry under NIST RMF MANAGE.");
      }
    }

    this.codeNode.textContent = code;
    this.tierNode.textContent = title;
    this.summaryNode.textContent = summary;
    this.quorumNode.textContent = quorum;
    this.ttlNode.textContent = ttlMinutes === 0 ? "0 min (Denied)" : String(ttlMinutes) + " min";
    this.madrNode.textContent = madr;
    this.deadlineNode.textContent = deadline;

    var fragment = document.createDocumentFragment();
    for (var j = 0; j < obligations.length; j += 1) {
      var li = document.createElement("li");
      li.textContent = obligations[j];
      fragment.appendChild(li);
    }
    this.listNode.replaceChildren(fragment);
  }

  setStatus(message, tone) {
    this.statusNode.textContent = message;
    this.statusNode.setAttribute("data-tone", tone);
  }

  handleSubmit(event) {
    event.preventDefault();
    if (!this.contactForm.checkValidity()) {
      this.contactForm.reportValidity();
      this.setStatus("Please review highlighted fields before dispatching.", "error");
      return;
    }

    var formData = new FormData(this.contactForm);
    var websiteTrap = String(formData.get("website") || "").trim();
    if (websiteTrap.length > 0) {
      this.setStatus("Request received. Our desk will follow up shortly.", "ok");
      this.contactForm.reset();
      return;
    }

    var payload = {
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      message: String(formData.get("message") || "").trim(),
      concept: String(formData.get("concept") || "Governance · AI Risk"),
      website: websiteTrap
    };

    var self = this;
    this.submitBtn.setAttribute("disabled", "disabled");
    this.setStatus("Transmitting briefing dossier...", "pending");

    fetch("/api/contact", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP " + String(response.status));
        }
        return response.json().catch(function () {
          return { ok: true };
        });
      })
      .then(function () {
        self.setStatus("Briefing logged. Response sent to your work email within one business day.", "ok");
        self.contactForm.reset();
      })
      .catch(function () {
        self.setStatus("Direct endpoint unavailable in preview. Please email contact@originzero.art directly.", "error");
      })
      .then(function () {
        self.submitBtn.removeAttribute("disabled");
      });
  }
}

document.addEventListener("DOMContentLoaded", function () {
  var docket = new GovernanceDocket();
  docket.init();
});
