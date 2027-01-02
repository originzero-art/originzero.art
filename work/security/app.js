/* Tactical SOC Deck · Frozen Vector Registry, Arrow Engine & Policy Forge */

const VECTORS = Object.freeze({
  memfd_exec: Object.freeze({
    filename: "policy-block-memfd-exec.yaml",
    attack: "T1620 · Reflective Code Loading",
    hook: "lsm/bprm_check_security",
    d3fend: "D3-EAL · Executable Allowlisting",
    action: "Sigkill + -EPERM Override",
    rationale:
      "Inspects resolved kernel bprm binary path inside bprm_check_security after kernel copy, blocking anonymous memfd executions before userspace handoff.",
    yaml: [
      "apiVersion: cilium.io/v1alpha1",
      "kind: TracingPolicy",
      "metadata:",
      "  name: block-memfd-exec",
      "spec:",
      "  lsmhooks:",
      "    - hook: bprm_check_security",
      "      args:",
      "        - index: 0",
      "          type: linux_binprm",
      "      selectors:",
      "        - matchArgs:",
      "            - index: 0",
      "              operator: Prefix",
      "              values:",
      "                - /memfd:",
      "          matchActions:",
      "            - action: Override",
      "              argError: -1",
      "            - action: Sigkill"
    ].join("\n")
  }),
  io_uring_escape: Object.freeze({
    filename: "policy-block-io-uring-setup.yaml",
    attack: "T1068 · Privilege Escalation (Ring)",
    hook: "kprobe/sys_io_uring_setup (syscall: true)",
    d3fend: "D3-SC · System Call Filtering",
    action: "Sigkill + Audit Event",
    rationale:
      "Uses arch-portable syscall: true matching sys_io_uring_setup to block new rings inside untrusted pods. Caveat: pre-created io_uring FDs inherited or passed over SCM_RIGHTS Unix sockets bypass setup hooks, so pair with seccomp/FD checks.",
    yaml: [
      "apiVersion: cilium.io/v1alpha1",
      "kind: TracingPolicy",
      "metadata:",
      "  name: deny-io-uring-in-agent-pods",
      "spec:",
      "  kprobes:",
      "    - call: sys_io_uring_setup",
      "      syscall: true",
      "      selectors:",
      "        - matchNamespaces:",
      "            - namespace: Mnt",
      "              operator: NotIn",
      "              values:",
      "                - host_ns",
      "          matchActions:",
      "            - action: Sigkill"
    ].join("\n")
  }),
  mcp_prompt_exfil: Object.freeze({
    filename: "policy-mcp-egress-fence.yaml",
    attack: "ATLAS AML.T0051 · OWASP ASI01 Prompt Exfil",
    hook: "lsm/socket_connect",
    d3fend: "D3-OTF · Outbound Traffic Filtering",
    action: "-EPERM Override on Unlisted Egress",
    rationale:
      "Blocks sandboxed MCP tool workers from connecting to RFC 5737 mock exfil ranges or metadata addresses outside the explicitly allowlisted internal API subnet.",
    yaml: [
      "apiVersion: cilium.io/v1alpha1",
      "kind: TracingPolicy",
      "metadata:",
      "  name: mcp-sandbox-egress-fence",
      "spec:",
      "  lsmhooks:",
      "    - hook: socket_connect",
      "      args:",
      "        - index: 1",
      "          type: sockaddr",
      "      selectors:",
      "        - matchArgs:",
      "            - index: 1",
      "              operator: NotDAddr",
      "              values:",
      "                - 203.0.113.0/24",
      "                - 127.0.0.1/32",
      "          matchActions:",
      "            - action: Override",
      "              argError: -1"
    ].join("\n")
  }),
  untrusted_binary: Object.freeze({
    filename: "policy-readonly-tmp-exec.yaml",
    attack: "T1204 · User Execution / Dropper",
    hook: "lsm/bprm_check_security",
    d3fend: "D3-SBE · Signed Binary Execution",
    action: "-EPERM Override on Writable Paths",
    rationale:
      "Rejects execution from mutable staging directories (/tmp, /dev/shm, /var/tmp), forcing workloads to execute solely immutable SLSA Level 3 signed image binaries.",
    yaml: [
      "apiVersion: cilium.io/v1alpha1",
      "kind: TracingPolicy",
      "metadata:",
      "  name: deny-writable-path-exec",
      "spec:",
      "  lsmhooks:",
      "    - hook: bprm_check_security",
      "      args:",
      "        - index: 0",
      "          type: linux_binprm",
      "      selectors:",
      "        - matchArgs:",
      "            - index: 0",
      "              operator: Prefix",
      "              values:",
      "                - /tmp/",
      "                - /var/tmp/",
      "                - /dev/shm/",
      "          matchActions:",
      "            - action: Override",
      "              argError: -1"
    ].join("\n")
  }),
  kprobe_toctou: Object.freeze({
    filename: "policy-lsm-shadow-open.yaml",
    attack: "T1003.008 · /etc/shadow Access",
    hook: "lsm/file_open",
    d3fend: "D3-RFI · Restricted File Integrity",
    action: "-EACCES Override (Path-Swap Safe)",
    rationale:
      "Evaluates the resolved kernel struct file inside security_file_open instead of racing userspace pathname strings via async kprobes. Caveat: hardlink aliasing and script-interpreter stdin execution require inode/policy coverage.",
    yaml: [
      "apiVersion: cilium.io/v1alpha1",
      "kind: TracingPolicy",
      "metadata:",
      "  name: protect-credential-files-lsm",
      "spec:",
      "  lsmhooks:",
      "    - hook: file_open",
      "      args:",
      "        - index: 0",
      "          type: file",
      "      selectors:",
      "        - matchArgs:",
      "            - index: 0",
      "              operator: Equal",
      "              values:",
      "                - /etc/shadow",
      "                - /etc/gshadow",
      "          matchActions:",
      "            - action: Override",
      "              argError: -13"
    ].join("\n")
  })
});

const renderVector = (key, refs) => {
  const entry = VECTORS[key];
  if (!entry) {
    return;
  }

  refs.buttons.forEach((btn) => {
    const active = btn.getAttribute("data-vector") === key;
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });

  refs.attack.textContent = entry.attack;
  refs.hook.textContent = entry.hook;
  refs.d3fend.textContent = entry.d3fend;
  refs.action.textContent = entry.action;
  refs.rationale.textContent = entry.rationale;
  refs.yamlTitle.textContent = entry.filename;
  refs.yamlCode.textContent = entry.yaml;
  refs.copyStatus.textContent = "";
};

const copyPolicyText = async (codeEl, statusEl) => {
  const content = codeEl.textContent || "";
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(content);
      statusEl.textContent = "Policy copied to clipboard.";
      return;
    }
    throw new Error("Clipboard API unavailable");
  } catch {
    statusEl.textContent = "Select YAML block manually to copy.";
  }
};

const dispatchSecurityForm = async (form, statusEl, btnEl) => {
  if (!form.checkValidity()) {
    form.reportValidity();
    statusEl.textContent = "Validation failed. Review required fields.";
    statusEl.setAttribute("data-level", "err");
    return;
  }

  const fd = new FormData(form);
  const trap = String(fd.get("website") || "").trim();
  if (trap) {
    statusEl.textContent = "Submission acknowledged.";
    statusEl.setAttribute("data-level", "ok");
    form.reset();
    return;
  }

  const payload = {
    name: String(fd.get("name") || "").trim(),
    email: String(fd.get("email") || "").trim(),
    message: String(fd.get("message") || "").trim(),
    concept: String(fd.get("concept") || "Security · Zero-Trust Runtime"),
    website: trap
  };

  btnEl.setAttribute("disabled", "disabled");
  statusEl.textContent = "Transmitting defensive review intake...";
  statusEl.setAttribute("data-level", "pending");

  try {
    const resp = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    statusEl.textContent = "Intake logged. Follow-up will arrive via work email.";
    statusEl.setAttribute("data-level", "ok");
    form.reset();
  } catch {
    statusEl.textContent =
      "API unreachable in preview mode. Contact contact@originzero.art directly.";
    statusEl.setAttribute("data-level", "err");
  } finally {
    btnEl.removeAttribute("disabled");
  }
};

const DEFENSE_LAYERS = Object.freeze({
  userspace: Object.freeze({
    code: "PLANE 04 / CONFINED",
    badge: "USER SPACE",
    tone: "slate",
    title: "User Space Isolation",
    body: "Unprivileged workers execute inside immutable read-only rootfs containers with dropped Linux capabilities, preventing ad-hoc binary staging even after application logic compromise.",
    guarantee: "Read-only fs + dropped caps",
    standard: "PSA restricted / User Namespaces",
    action: "EACCES + Egress Allowlist"
  }),
  syscall: Object.freeze({
    code: "PLANE 03 / FILTERED",
    badge: "SYSCALL GATE",
    tone: "amber",
    title: "Syscall Boundary",
    body: "Seccomp BPF profiles and io_uring ring restrictions close asynchronous submission bypasses before requests cross into sensitive kernel subsystems.",
    guarantee: "Blocks ring & unsafe syscalls",
    standard: "Seccomp RuntimeDefault + Tetragon",
    action: "ENOSYS / Audit Event"
  }),
  bpflsm: Object.freeze({
    code: "PLANE 02 / ENFORCED",
    badge: "SYNC LSM",
    tone: "crimson",
    title: "Kernel BPF LSM",
    body: "Executes inline inside kernel security hooks after argument copy, eliminating path-swap TOCTOU races and terminating anonymous memfd binaries with Override (-EPERM) or Sigkill. Script-interpreter stdin and hardlink aliasing require complementary inode/policy controls.",
    guarantee: "No path-swap TOCTOU window",
    standard: "Tetragon TracingPolicy v1alpha1",
    action: "Sigkill + -EPERM Override"
  }),
  tpm: Object.freeze({
    code: "PLANE 01 / ATTESTED",
    badge: "HW ROOT",
    tone: "ok",
    title: "Hardware TPM & WebAuthn",
    body: "Anchors boot measurements in TPM 2.0 PCR quotes and protects break-glass custody with 37-byte fixed WebAuthn headers plus SLSA Level 3 DSSE provenance. Caveat: discrete TPM SPI/LPC bus sniffing and cold-boot/DMA attacks require encrypted buses or memory encryption.",
    guarantee: "Hardware-bound identity root",
    standard: "TPM 2.0 + FIDO2 + SLSA L3",
    action: "Reject Unsigned Workload"
  })
});

const wireDepthStack = () => {
  const stage = document.getElementById("sd-plane-stage");
  const viewBtns = Array.from(document.querySelectorAll("[data-sd-view]"));
  const planeBtns = Array.from(document.querySelectorAll("[data-sd-layer]"));
  if (!stage || planeBtns.length === 0) {
    return;
  }

  const inspCode = document.getElementById("sd-insp-code");
  const inspBadge = document.getElementById("sd-insp-badge");
  const inspTitle = document.getElementById("sd-insp-title");
  const inspBody = document.getElementById("sd-insp-body");
  const inspGuarantee = document.getElementById("sd-insp-guarantee");
  const inspStd = document.getElementById("sd-insp-std");
  const inspAction = document.getElementById("sd-insp-action");

  viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-sd-view") === "flat" ? "flat" : "exploded";
      stage.setAttribute("data-view", mode);
      viewBtns.forEach((other) => {
        other.setAttribute("aria-pressed", other === btn ? "true" : "false");
      });
    });
  });

  const selectPlane = (key) => {
    const entry = DEFENSE_LAYERS[key];
    if (!entry) {
      return;
    }
    planeBtns.forEach((btn) => {
      btn.setAttribute(
        "aria-pressed",
        btn.getAttribute("data-sd-layer") === key ? "true" : "false"
      );
    });
    if (inspCode) inspCode.textContent = entry.code;
    if (inspBadge) {
      inspBadge.textContent = entry.badge;
      inspBadge.setAttribute("data-tone", entry.tone);
    }
    if (inspTitle) inspTitle.textContent = entry.title;
    if (inspBody) inspBody.textContent = entry.body;
    if (inspGuarantee) inspGuarantee.textContent = entry.guarantee;
    if (inspStd) inspStd.textContent = entry.standard;
    if (inspAction) inspAction.textContent = entry.action;
  };

  planeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-sd-layer") || "bpflsm";
      switch (key) {
        case "userspace":
        case "syscall":
        case "bpflsm":
        case "tpm":
          selectPlane(key);
          break;
        default:
          selectPlane("bpflsm");
      }
    });
  });

  selectPlane("bpflsm");
};

const initDeck = () => {
  wireDepthStack();

  const refs = {
    buttons: Array.from(document.querySelectorAll(".sd-vec-btn")),
    attack: document.getElementById("sd-map-attack"),
    hook: document.getElementById("sd-map-hook"),
    d3fend: document.getElementById("sd-map-d3fend"),
    action: document.getElementById("sd-map-action"),
    rationale: document.getElementById("sd-map-rationale"),
    yamlTitle: document.getElementById("sd-yaml-title"),
    yamlCode: document.getElementById("sd-yaml-code"),
    copyBtn: document.getElementById("sd-copy-btn"),
    copyStatus: document.getElementById("sd-copy-status")
  };

  if (refs.buttons.length > 0 && refs.yamlCode) {
    refs.buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-vector") || "memfd_exec";
        switch (key) {
          case "memfd_exec":
          case "io_uring_escape":
          case "mcp_prompt_exfil":
          case "untrusted_binary":
          case "kprobe_toctou":
            renderVector(key, refs);
            break;
          default:
            renderVector("memfd_exec", refs);
        }
      });
    });

    if (refs.copyBtn) {
      refs.copyBtn.addEventListener("click", () => {
        copyPolicyText(refs.yamlCode, refs.copyStatus);
      });
    }

    renderVector("memfd_exec", refs);
  }

  const form = document.getElementById("sd-contact-form");
  const statusEl = document.getElementById("sd-form-status");
  const submitBtn = document.getElementById("sd-submit-btn");
  if (form && statusEl && submitBtn) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      dispatchSecurityForm(form, statusEl, submitBtn);
    });
  }
};

document.addEventListener("DOMContentLoaded", initDeck);
