class VermeilBroadsheet {
  constructor() {
    this.courses = Array.from(document.querySelectorAll('#vermeil-courses details.vermeil-course'));
    this.courseReadout = document.getElementById('vermeil-course-readout');
    this.gateStage = document.getElementById('vermeil-gate-stage');
    this.gateBtn = document.getElementById('vermeil-gate-btn');
    this.gateStatus = document.getElementById('vermeil-gate-status');
    this.wingLeft = document.getElementById('vermeil-wing-left');
    this.wingRight = document.getElementById('vermeil-wing-right');
    this.form = document.getElementById('vermeil-inquiry-form');
    this.submitBtn = document.getElementById('mv-submit-btn');
    this.statusLine = document.getElementById('vermeil-form-status');
    this.fields = {
      name: document.getElementById('mv-name'),
      email: document.getElementById('mv-email'),
      seating: document.getElementById('mv-seating'),
      date: document.getElementById('mv-date'),
      message: document.getElementById('mv-message'),
      trap: document.getElementById('mv-website')
    };
  }

  mount() {
    this.bindGatefold();
    this.bindCourses();
    if (this.form) {
      this.form.addEventListener('submit', (event) => this.handleLetterSubmit(event));
    }
  }

  setGatefoldOpen(isOpen) {
    if (!this.gateStage) return;
    this.gateStage.setAttribute('data-open', isOpen ? 'true' : 'false');
    if (this.gateBtn) {
      this.gateBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      this.gateBtn.textContent = isOpen ? 'Close Cover' : 'Open Evening Menu';
    }
    if (this.gateStatus) {
      this.gateStatus.textContent = isOpen
        ? 'Evening menu open. Select any course numeral to inspect pairings.'
        : 'Vellum gatefold closed. Open cover to reveal the six movements.';
    }
  }

  bindGatefold() {
    if (!this.gateStage || !this.gateBtn) return;
    this.gateBtn.addEventListener('click', () => {
      const nextState = this.gateStage.getAttribute('data-open') !== 'true';
      this.setGatefoldOpen(nextState);
    });
    [this.wingLeft, this.wingRight].forEach((wing) => {
      if (wing) {
        wing.addEventListener('click', () => {
          if (this.gateStage.getAttribute('data-open') !== 'true') {
            this.setGatefoldOpen(true);
          }
        });
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.gateStage.getAttribute('data-open') === 'true') {
        this.setGatefoldOpen(false);
        this.gateBtn.focus();
      }
    });
  }

  bindCourses() {
    this.courses.forEach((entry) => {
      entry.addEventListener('toggle', () => {
        if (!entry.open) return;
        this.courses.forEach((sibling) => {
          if (sibling !== entry && sibling.open) sibling.open = false;
        });
        const numeral = entry.querySelector('.vermeil-roman');
        const label = numeral ? numeral.textContent.trim() : '';
        if (this.courseReadout && label) {
          this.courseReadout.textContent = `Inspecting Course ${label} pairing ledger.`;
        }
      });
    });
  }

  setStatus(copy, isFault) {
    if (!this.statusLine) return;
    this.statusLine.textContent = copy;
    this.statusLine.classList.toggle('is-fault', Boolean(isFault));
  }

  collectPayload() {
    const guest = this.fields.name ? this.fields.name.value.trim() : '';
    const mail = this.fields.email ? this.fields.email.value.trim() : '';
    const table = this.fields.seating ? this.fields.seating.value : 'Main Dining Room';
    const evening = this.fields.date && this.fields.date.value ? this.fields.date.value : 'Flexible';
    const note = this.fields.message ? this.fields.message.value.trim() : '';
    const trap = this.fields.trap ? this.fields.trap.value.trim() : '';

    return {
      name: guest,
      email: mail,
      concept: 'Maison Vermeil',
      website: trap,
      message: `Arrangement: ${table} | Desired Evening: ${evening}\n${note}`
    };
  }

  handleLetterSubmit(event) {
    event.preventDefault();

    const validName = this.fields.name && this.fields.name.checkValidity();
    const validMail = this.fields.email && this.fields.email.checkValidity();
    const validNote = this.fields.message && this.fields.message.checkValidity();

    if (!validName || !validMail || !validNote) {
      this.setStatus('Kindly provide your name, a valid email address, and a brief note.', true);
      return;
    }

    const body = this.collectPayload();
    if (this.submitBtn) this.submitBtn.disabled = true;
    this.setStatus('Presenting your correspondence to the dining room desk...', false);

    fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
      .then((res) =>
        res.json().catch(() => ({})).then((json) => ({ ok: res.ok, status: res.status, json }))
      )
      .then((result) => {
        if (!result.ok) {
          throw new Error(result.json.error || `Server replied ${result.status}`);
        }
        this.setStatus('Merci. Your reservation correspondence has been recorded.', false);
        this.form.reset();
      })
      .catch((error) => {
        this.setStatus(`${error.message || 'Dispatch interrupted.'} Please write to contact@originzero.art.`, true);
      })
      .finally(() => {
        if (this.submitBtn) this.submitBtn.disabled = false;
      });
  }
}

new VermeilBroadsheet().mount();
