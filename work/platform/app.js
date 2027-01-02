/* Alpine Ice Control Plane · Factory Module for Tabs, SLO Lab, etcd & Intake */

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (typeof text === "string") {
    el.textContent = text;
  }
  return el;
}

function createControlPlane() {
  const ALERT_TIERS = [
    { tier: "Page (Fast)", mult: 14.4, windows: "1h / 5m", budget: "2%" },
    { tier: "Page (Slow)", mult: 6.0, windows: "6h / 30m", budget: "5%" },
    { tier: "Ticket", mult: 1.0, windows: "3d / 6h", budget: "10%" }
  ];

  const MINUTES_IN_30_DAYS = 30 * 24 * 60;
  const ETCD_CEILING_GIB = 8.0;

  let activeSubmitController = null;

  function buildRouteYaml(canaryWeight) {
    const stableWeight = 100 - canaryWeight;
    return [
      "apiVersion: gateway.networking.k8s.io/v1",
      "kind: HTTPRoute",
      "metadata:",
      "  name: payments-api-canary",
      "  namespace: edge",
      "spec:",
      "  parentRefs:",
      "    - name: public-gateway",
      "      namespace: ingress-system",
      "  hostnames:",
      "    - api.example.test",
      "  rules:",
      "    - matches:",
      "        - path:",
      "            type: PathPrefix",
      "            value: /v2/",
      "      backendRefs:",
      "        - name: payments-v2-stable",
      "          namespace: payments",
      "          port: 8443",
      `          weight: ${stableWeight}`,
      "        - name: payments-v2-canary",
      "          namespace: payments",
      "          port: 8443",
      `          weight: ${canaryWeight}`
    ].join("\n");
  }

  function wireTabs() {
    const tablist = document.querySelector(".cp-tab-strip");
    if (!tablist) {
      return;
    }
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));

    function activateTab(nextTab, moveFocus) {
      tabs.forEach((tab) => {
        const isTarget = tab === nextTab;
        tab.setAttribute("aria-selected", isTarget ? "true" : "false");
        tab.setAttribute("tabindex", isTarget ? "0" : "-1");
        const panelId = tab.getAttribute("aria-controls");
        const panel = panelId ? document.getElementById(panelId) : null;
        if (panel) {
          panel.hidden = !isTarget;
        }
      });
      if (moveFocus) {
        nextTab.focus();
      }
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activateTab(tab, false));
      tab.addEventListener("keydown", (event) => {
        let nextIndex = index;
        if (event.key === "ArrowRight") {
          nextIndex = (index + 1) % tabs.length;
        } else if (event.key === "ArrowLeft") {
          nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = tabs.length - 1;
        } else {
          return;
        }
        event.preventDefault();
        activateTab(tabs[nextIndex], true);
      });
    });

    const jumpBtns = Array.from(document.querySelectorAll("[data-cp-jump]"));
    jumpBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-cp-jump");
        const targetTab = targetId ? document.getElementById(targetId) : null;
        if (!targetTab) {
          return;
        }
        activateTab(targetTab, false);
        const workspace = document.getElementById("cp-workspace");
        if (workspace && typeof workspace.scrollIntoView === "function") {
          const reduceMotion =
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          workspace.scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "start"
          });
        }
        targetTab.focus({ preventScroll: true });
      });
    });
  }

  function wireSloLab() {
    const targetSel = document.getElementById("cp-slo-target");
    const errRange = document.getElementById("cp-err-rate");
    const canaryRange = document.getElementById("cp-canary-wt");
    const daysRange = document.getElementById("cp-days-elapsed");

    if (!targetSel || !errRange || !canaryRange || !daysRange) {
      return;
    }

    const errOut = document.getElementById("cp-err-out");
    const canaryOut = document.getElementById("cp-canary-out");
    const daysOut = document.getElementById("cp-days-out");
    const outBurn = document.getElementById("cp-out-burn");
    const outAlert = document.getElementById("cp-out-alert");
    const outRemMin = document.getElementById("cp-out-rem-min");
    const outRemPct = document.getElementById("cp-out-rem-pct");
    const outTte = document.getElementById("cp-out-tte");
    const outStable = document.getElementById("cp-out-stable");
    const alertRows = document.getElementById("cp-alert-rows");
    const yamlCode = document.getElementById("cp-httproute-yaml");
    const copyBtn = document.getElementById("cp-copy-yaml");
    const copyFeedback = document.getElementById("cp-copy-feedback");

    function renderSlo() {
      const sloPct = Number(targetSel.value);
      const errPct = Number(errRange.value);
      const canaryWt = Number(canaryRange.value);
      const daysElapsed = Number(daysRange.value);

      const allowedErrPct = 100 - sloPct;
      const monthlyBudgetMin = MINUTES_IN_30_DAYS * (allowedErrPct / 100);
      const burnRate = allowedErrPct > 0 ? errPct / allowedErrPct : 0;

      const baselineBurnedFrac = daysElapsed / 30;
      const remainingFrac = Math.max(0, 1 - baselineBurnedFrac);
      const remainingMin = monthlyBudgetMin * remainingFrac;

      errOut.textContent = `${errPct.toFixed(2)}%`;
      canaryOut.textContent = `${canaryWt}%`;
      daysOut.textContent = `${daysElapsed} d`;

      outBurn.textContent = `${burnRate.toFixed(2)}x`;
      outRemMin.textContent = `${remainingMin.toFixed(remainingMin < 10 ? 2 : 1)} min`;
      outRemPct.textContent = `${(remainingFrac * 100).toFixed(1)}% of ${monthlyBudgetMin.toFixed(monthlyBudgetMin < 10 ? 2 : 1)} min`;
      outStable.textContent = `Stable weight: ${100 - canaryWt}%`;

      if (burnRate >= 14.4) {
        outAlert.textContent = "PAGE: 14.4x FAST BURN";
        outAlert.setAttribute("data-severity", "crit");
      } else if (burnRate >= 6.0) {
        outAlert.textContent = "PAGE: 6x SLOW BURN";
        outAlert.setAttribute("data-severity", "warn");
      } else if (burnRate >= 1.0) {
        outAlert.textContent = "TICKET: 1x SUSTAINED BURN";
        outAlert.setAttribute("data-severity", "warn");
      } else {
        outAlert.textContent = "NOMINAL: WITHIN BUDGET";
        outAlert.setAttribute("data-severity", "ok");
      }

      if (burnRate <= 0) {
        outTte.textContent = "No drain";
      } else {
        const hoursToZero = (remainingMin / (burnRate * (monthlyBudgetMin / 720)));
        outTte.textContent =
          hoursToZero >= 72
            ? `${(hoursToZero / 24).toFixed(1)} d`
            : `${hoursToZero.toFixed(1)} h`;
      }

      const frag = document.createDocumentFragment();
      ALERT_TIERS.forEach((row) => {
        const firing = burnRate >= row.mult;
        const tr = makeEl("tr");
        tr.appendChild(makeEl("th", "", row.tier));
        tr.appendChild(makeEl("td", "", `${row.mult}x`));
        tr.appendChild(makeEl("td", "", row.windows));
        tr.appendChild(makeEl("td", "", row.budget));
        const tdState = makeEl("td");
        const pill = makeEl("span", "cp-state-tag", firing ? "FIRING" : "OK");
        pill.setAttribute("data-firing", firing ? "true" : "false");
        tdState.appendChild(pill);
        tr.appendChild(tdState);
        frag.appendChild(tr);
      });
      alertRows.replaceChildren(frag);

      yamlCode.textContent = buildRouteYaml(canaryWt);
      copyFeedback.textContent = "";
    }

    [targetSel, errRange, canaryRange, daysRange].forEach((el) => {
      el.addEventListener("input", renderSlo);
      el.addEventListener("change", renderSlo);
    });

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(yamlCode.textContent || "");
            copyFeedback.textContent = "HTTPRoute YAML copied.";
            return;
          }
          throw new Error("no-clipboard");
        } catch {
          copyFeedback.textContent = "Copy manually from the YAML block above.";
        }
      });
    }

    renderSlo();
  }

  function wireEtcdCalc() {
    const usedInput = document.getElementById("cp-etcd-used");
    const revInput = document.getElementById("cp-etcd-rev");
    if (!usedInput || !revInput) {
      return;
    }

    const usedOut = document.getElementById("cp-etcd-used-out");
    const revOut = document.getElementById("cp-etcd-rev-out");
    const totalOut = document.getElementById("cp-etcd-total");
    const statusOut = document.getElementById("cp-etcd-status");

    function updateEtcd() {
      const used = Number(usedInput.value);
      const rev = Number(revInput.value);
      const total = used + rev;
      const pct = (total / ETCD_CEILING_GIB) * 100;

      usedOut.textContent = `${used.toFixed(1)} GiB`;
      revOut.textContent = `${rev.toFixed(1)} GiB`;
      totalOut.textContent = `${total.toFixed(1)} GiB`;

      if (total > ETCD_CEILING_GIB) {
        statusOut.textContent = `EXCEEDS 8 GiB (${pct.toFixed(0)}%)`;
      } else if (pct >= 75) {
        statusOut.textContent = `COMPACT + DEFRAG (${pct.toFixed(0)}%)`;
      } else {
        statusOut.textContent = `HEALTHY (${pct.toFixed(1)}%)`;
      }
    }

    usedInput.addEventListener("input", updateEtcd);
    revInput.addEventListener("input", updateEtcd);
    updateEtcd();
  }

  function wireIntakeForm() {
    const form = document.getElementById("cp-contact-form");
    const statusNode = document.getElementById("cp-form-status");
    const submitBtn = document.getElementById("cp-submit-btn");
    if (!form || !statusNode || !submitBtn) {
      return;
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        statusNode.textContent = "Please complete all required fields.";
        statusNode.setAttribute("data-tone", "err");
        return;
      }

      const fd = new FormData(form);
      const honeypot = String(fd.get("website") || "").trim();
      if (honeypot.length > 0) {
        statusNode.textContent = "Request recorded.";
        statusNode.setAttribute("data-tone", "ok");
        form.reset();
        return;
      }

      if (activeSubmitController) {
        activeSubmitController.abort();
      }
      activeSubmitController = new AbortController();

      const body = {
        name: String(fd.get("name") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        message: String(fd.get("message") || "").trim(),
        concept: String(fd.get("concept") || "Platform · Kubernetes SRE"),
        website: honeypot
      };

      submitBtn.setAttribute("disabled", "disabled");
      statusNode.textContent = "Sending SRE intake...";
      statusNode.setAttribute("data-tone", "pending");

      try {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: activeSubmitController.signal
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        statusNode.textContent = "SRE intake received. Our team will respond via email.";
        statusNode.setAttribute("data-tone", "ok");
        form.reset();
      } catch (err) {
        if (err && err.name === "AbortError") {
          return;
        }
        statusNode.textContent =
          "Preview endpoint offline. Send details to contact@originzero.art directly.";
        statusNode.setAttribute("data-tone", "err");
      } finally {
        submitBtn.removeAttribute("disabled");
      }
    });
  }

  return {
    start() {
      wireTabs();
      wireSloLab();
      wireEtcdCalc();
      wireIntakeForm();
    }
  };
}

document.addEventListener("DOMContentLoaded", () => {
  const app = createControlPlane();
  app.start();
});
