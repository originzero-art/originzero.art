(function () {
  'use strict';

  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.chambers-toc-link'));
  tocLinks.forEach(function (anchor) {
    anchor.addEventListener('click', function () {
      tocLinks.forEach(function (node) {
        node.classList.toggle('is-current', node === anchor);
      });
    });
  });

  var filterButtons = Array.prototype.slice.call(document.querySelectorAll('.chambers-jur'));
  var partnerCards = Array.prototype.slice.call(document.querySelectorAll('.chambers-card'));
  var countEl = document.getElementById('chambers-dir-count');

  function applyOfficeFilter(office) {
    var shown = 0;
    var cities = new Set();
    partnerCards.forEach(function (card) {
      var city = card.dataset.office || '';
      var match = office === 'all' || city === office;
      card.hidden = !match;
      if (match) {
        shown += 1;
        cities.add(city);
      }
    });
    if (countEl) {
      var noun = shown === 1 ? 'partner' : 'partners';
      var place = office === 'all' ? 'across ' + cities.size + ' jurisdictions' : 'in ' + office;
      countEl.textContent = 'Displaying ' + shown + ' senior ' + noun + ' ' + place + '.';
    }
  }

  filterButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var selectedOffice = btn.dataset.office || 'all';
      filterButtons.forEach(function (peer) {
        var on = peer === btn;
        peer.classList.toggle('is-active', on);
        peer.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      applyOfficeFilter(selectedOffice);
    });
  });

  var intakeForm = document.querySelector('[data-intake-form]');
  var receipt = document.querySelector('[data-intake-status]');

  if (intakeForm && receipt) {
    var submitButton = intakeForm.querySelector('button[type="submit"]');

    intakeForm.addEventListener('submit', function (event) {
      event.preventDefault();

      var person = document.getElementById('vc-name');
      var mail = document.getElementById('vc-email');
      var desk = document.getElementById('vc-jurisdiction');
      var summary = document.getElementById('vc-message');
      var trap = document.getElementById('vc-website');

      if (!person.checkValidity() || !mail.checkValidity() || !summary.checkValidity()) {
        receipt.classList.add('is-rejected');
        receipt.textContent = 'Complete name, corporate email, and a matter overview of at least 12 characters.';
        return;
      }

      var envelope = JSON.stringify({
        name: person.value.trim(),
        email: mail.value.trim(),
        concept: 'Vanguard Chambers',
        website: trap ? trap.value.trim() : '',
        message: 'Jurisdiction: ' + (desk ? desk.value : 'General') + '\n' + summary.value.trim()
      });

      receipt.classList.remove('is-rejected');
      receipt.textContent = 'Transmitting preliminary docket note...';
      if (submitButton) submitButton.disabled = true;

      fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: envelope
      })
        .then(function (response) {
          switch (response.status) {
            case 200:
            case 201:
              return response.json().then(function () {
                receipt.textContent = 'Received. Our chamber desk acknowledges receipt of your matter note.';
                intakeForm.reset();
              });
            case 429:
              throw new Error('Rate limit active. Wait briefly before submitting again.');
            default:
              return response.json().catch(function () {
                return {};
              }).then(function (data) {
                throw new Error(data.error || 'Submission declined (HTTP ' + response.status + ').');
              });
          }
        })
        .catch(function (failure) {
          receipt.classList.add('is-rejected');
          receipt.textContent = (failure.message || 'Transmission unavailable.') + ' Contact contact@originzero.art directly.';
        })
        .then(function () {
          if (submitButton) submitButton.disabled = false;
        });
    });
  }
})();
