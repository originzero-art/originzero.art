(function () {
  "use strict";

  const ROLE_PROFILES = {
    "edge-dsr": {
      comment: "Edge DSR load balancer (VIP 203.0.113.10/32 on lo, asymmetric return)",
      lines: [
        "net.ipv4.conf.all.rp_filter = 0",
        "net.ipv4.conf.default.rp_filter = 0",
        "net.ipv4.conf.eth0.rp_filter = 0",
        "net.ipv4.conf.all.arp_ignore = 1",
        "net.ipv4.conf.eth0.arp_ignore = 1",
        "net.ipv4.conf.all.arp_announce = 2",
        "net.ipv4.conf.eth0.arp_announce = 2",
        "net.core.somaxconn = 16384",
        "net.ipv4.tcp_max_syn_backlog = 16384",
        "net.ipv4.tcp_syncookies = 1",
        "kernel.io_uring_disabled = 2"
      ]
    },
    "compute-host": {
      comment: "Multi-tenant compute host (rootless Quadlets / Firecracker microVMs)",
      lines: [
        "net.ipv4.conf.all.rp_filter = 2",
        "net.ipv4.conf.default.rp_filter = 2",
        "kernel.io_uring_disabled = 2",
        "kernel.kptr_restrict = 2",
        "kernel.dmesg_restrict = 1",
        "kernel.unprivileged_bpf_disabled = 1",
        "fs.protected_hardlinks = 1",
        "fs.protected_symlinks = 1",
        "user.max_user_namespaces = 15000"
      ]
    },
    "confidential-vm": {
      comment: "AMD SEV-SNP / Intel TDX confidential VM (strict TCB surface)",
      lines: [
        "net.ipv4.conf.all.rp_filter = 1",
        "net.ipv4.conf.default.rp_filter = 1",
        "kernel.io_uring_disabled = 2",
        "kernel.kexec_load_disabled = 1",
        "kernel.sysrq = 0",
        "kernel.unprivileged_bpf_disabled = 1",
        "kernel.yama.ptrace_scope = 2",
        "vm.unprivileged_userfaultfd = 0"
      ]
    },
    "stateful-db": {
      comment: "Dedicated PostgreSQL 18 NVMe host (restricted io_uring group)",
      lines: [
        "net.ipv4.conf.all.rp_filter = 1",
        "net.ipv4.conf.default.rp_filter = 1",
        "kernel.io_uring_disabled = 1",
        "kernel.io_uring_group = 994",
        "vm.swappiness = 1",
        "vm.dirty_background_ratio = 3",
        "vm.dirty_ratio = 10",
        "vm.overcommit_memory = 2",
        "net.core.somaxconn = 4096"
      ]
    }
  };

  let activeRole = "edge-dsr";

  function addAlert(container, kind, text) {
    const div = document.createElement("div");
    div.className = "rb-alert rb-alert-" + kind;
    div.textContent = text;
    container.appendChild(div);
  }

  function evaluateProfile() {
    const profile = ROLE_PROFILES[activeRole] || ROLE_PROFILES["edge-dsr"];
    const flags = {
      strictRp: document.getElementById("rb-t-rp").checked,
      openUring: document.getElementById("rb-t-uring").checked,
      twRecycle: document.getElementById("rb-t-tw").checked,
      rootful: document.getElementById("rb-t-rootful").checked,
      rwUsr: document.getElementById("rb-t-rwusr").checked
    };
    const quadlets = [
      document.getElementById("rb-q-nnp").checked,
      document.getElementById("rb-q-ro").checked,
      document.getElementById("rb-q-cap").checked,
      document.getElementById("rb-q-tmp").checked,
      document.getElementById("rb-q-mem").checked
    ];

    let score = 50;
    quadlets.forEach(function (enabled) {
      if (enabled) {
        score += 10;
      }
    });

    const alertsBox = document.getElementById("rb-alerts");
    alertsBox.replaceChildren();

    const dropinLines = [
      "# /etc/sysctl.d/90-originzero-role.conf",
      "# Role: " + activeRole,
      "# " + profile.comment
    ].concat(profile.lines);

    if (flags.strictRp) {
      if (activeRole === "edge-dsr") {
        score -= 28;
        addAlert(
          alertsBox,
          "bad",
          "CRITICAL: all.rp_filter=1 overrides per-interface 0 via max(all, iface) and drops DSR packets destined for 203.0.113.10."
        );
        dropinLines.push("# [CONFLICT] net.ipv4.conf.all.rp_filter = 1  <-- breaks DSR!");
      } else if (activeRole === "compute-host") {
        score -= 8;
        addAlert(
          alertsBox,
          "warn",
          "WARN: strict rp_filter=1 can drop asymmetric Anycast or multi-homed ECMP ingress; prefer loose mode (2)."
        );
      }
    }

    if (flags.openUring) {
      score -= activeRole === "stateful-db" ? 10 : 20;
      addAlert(
        alertsBox,
        "bad",
        activeRole === "stateful-db"
          ? "WARN: io_uring_disabled=0 grants ring access to all users; set =1 with kernel.io_uring_group instead."
          : "FAULT: unrestricted io_uring widens kernel exploit surface; set kernel.io_uring_disabled=2."
      );
      dropinLines.push("# [RISK] kernel.io_uring_disabled = 0");
    }

    if (flags.twRecycle) {
      score -= 12;
      addAlert(
        alertsBox,
        "warn",
        "CARGO-CULT: net.ipv4.tcp_tw_recycle was removed in Linux 4.12 and broke NAT clients. Delete this line."
      );
    }

    if (flags.rootful) {
      score -= 16;
      addAlert(
        alertsBox,
        "bad",
        "EXPOSURE: rootful container socket grants host-root equivalence; migrate to rootless Podman Quadlets."
      );
    }

    if (flags.rwUsr) {
      score -= 14;
      addAlert(
        alertsBox,
        "warn",
        "DRIFT: writable /usr disables atomic bootc rollback and invites silent binary tampering."
      );
    }

    if (alertsBox.childNodes.length === 0) {
      addAlert(
        alertsBox,
        "ok",
        "NOMINAL: Zero cargo-cult traps detected for role '" + activeRole + "'."
      );
    }

    score = Math.max(0, Math.min(100, score));
    const pill = document.getElementById("rb-score-pill");
    const num = document.getElementById("rb-score-num");
    const bar = document.getElementById("rb-score-bar");

    pill.textContent = "SCORE: " + score + " / 100";
    num.textContent = score + " / 100";
    bar.value = score;
    bar.className = "rb-prog";
    if (score < 55) {
      bar.className = "rb-prog rb-prog-bad";
    } else if (score < 80) {
      bar.className = "rb-prog rb-prog-warn";
    }

    const codeTarget = document.querySelector("#rb-sysctl-out code");
    if (codeTarget) {
      codeTarget.textContent = dropinLines.join("\n");
    }
  }

  function wireAuditor() {
    const roleBtns = document.querySelectorAll(".rb-role-btn");
    roleBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        roleBtns.forEach(function (other) {
          other.classList.remove("rb-active");
        });
        btn.classList.add("rb-active");
        activeRole = btn.getAttribute("data-role") || "edge-dsr";
        evaluateProfile();
      });
    });

    const inputs = document.querySelectorAll(".rb-switch-pane input[type='checkbox']");
    inputs.forEach(function (box) {
      box.addEventListener("change", evaluateProfile);
    });

    const copyBtn = document.getElementById("rb-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        const text = document.querySelector("#rb-sysctl-out code").textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            copyBtn.textContent = "Copied";
            window.setTimeout(function () {
              copyBtn.textContent = "Copy";
            }, 1400);
          });
        }
      });
    }

    evaluateProfile();
  }

  function wireRackForm() {
    const form = document.getElementById("rb-contact-form");
    const status = document.getElementById("rb-status");
    if (!form || !status) {
      return;
    }

    form.addEventListener("submit", async function (evt) {
      evt.preventDefault();
      status.className = "rb-status";

      if (!form.checkValidity()) {
        form.reportValidity();
        status.className = "rb-status rb-status-err";
        status.textContent = "Complete all required operator fields.";
        return;
      }

      const data = new FormData(form);
      const body = {
        name: String(data.get("name") || "").trim(),
        email: String(data.get("email") || "").trim(),
        message: String(data.get("message") || "").trim(),
        website: String(data.get("website") || "").trim(),
        concept: "Server · Immutable Linux"
      };

      status.textContent = "Transmitting console inquiry...";

      try {
        const resp = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        if (!resp.ok) {
          throw new Error("HTTP " + resp.status);
        }
        form.reset();
        status.className = "rb-status rb-status-ok";
        status.textContent = "Logged. Response will route to " + body.email + ".";
      } catch (_e) {
        status.className = "rb-status rb-status-err";
        status.textContent = "Static preview mode: write directly to contact@originzero.art.";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    wireAuditor();
    wireRackForm();
  });
})();
