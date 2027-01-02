'use strict';

function createRoasteryStore() {
  const brewerSpecs = {
    v60: { bloomSec: 40, temp: '93 C', targetTime: '2:45' },
    kalita: { bloomSec: 45, temp: '92 C', targetTime: '3:05' },
    origami: { bloomSec: 35, temp: '94 C', targetTime: '2:35' },
    aeropress: { bloomSec: 30, temp: '90 C', targetTime: '1:55' }
  };

  const bagMap = new Map();

  function unitPrice(base) {
    const size = document.getElementById('bag-weight');
    const sub = document.getElementById('recurring-toggle');
    const weightFactor = size && size.value === '1kg' ? 3.4 : 1;
    const subFactor = sub && sub.checked ? 0.85 : 1;
    return Math.round(base * weightFactor * subFactor * 100) / 100;
  }

  function updateCalculator() {
    const methodEl = document.getElementById('brew-method');
    const doseEl = document.getElementById('brew-dose');
    const ratioEl = document.getElementById('brew-ratio');

    const dose = Number(doseEl ? doseEl.value : 18);
    const ratio = Number(ratioEl ? ratioEl.value : 16);
    const spec = brewerSpecs[methodEl ? methodEl.value : 'v60'] || brewerSpecs.v60;

    const totalWater = Math.round(dose * ratio);
    const bloom = Math.round(dose * 3);
    const remaining = Math.max(0, totalWater - bloom);
    const half = Math.round(remaining / 2);

    const setText = (id, text) => {
      const node = document.getElementById(id);
      if (node) node.textContent = text;
    };

    setText('dose-label', dose + ' g');
    setText('ratio-label', String(ratio));
    setText('out-water', totalWater + ' mL');
    setText('out-bloom', bloom + ' mL · ' + spec.bloomSec + 's');
    setText('out-split', half + ' mL + ' + (remaining - half) + ' mL');
    setText('out-temp', spec.temp + ' · ' + spec.targetTime);
  }

  function updatePrices() {
    document.querySelectorAll('.lot-price').forEach((node) => {
      const base = Number(node.getAttribute('data-unit')) || 0;
      node.textContent = '$' + unitPrice(base).toFixed(2).replace(/\.00$/, '');
    });
  }

  function renderDrawer() {
    const list = document.getElementById('drawer-items');
    const empty = document.getElementById('drawer-empty');
    const totalEl = document.getElementById('drawer-total');
    const qtyEl = document.getElementById('bag-qty');
    if (!list || !empty || !totalEl || !qtyEl) return;

    const frag = document.createDocumentFragment();
    let count = 0;
    let sum = 0;

    bagMap.forEach((entry, key) => {
      count += entry.qty;
      sum += entry.qty * entry.price;

      const li = document.createElement('li');
      li.className = 'drawer-row';

      const desc = document.createElement('span');
      desc.textContent = entry.qty + 'x ' + entry.name + ' (' + entry.size + ', ' + entry.grind + ') - $' + (entry.qty * entry.price).toFixed(2);

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'drawer-rm';
      rm.textContent = 'Remove';
      rm.addEventListener('click', () => {
        bagMap.delete(key);
        renderDrawer();
      });

      li.appendChild(desc);
      li.appendChild(rm);
      frag.appendChild(li);
    });

    list.replaceChildren(frag);
    empty.hidden = count > 0;
    qtyEl.textContent = String(count);
    totalEl.textContent = '$' + sum.toFixed(2);
  }

  function addLot(name, base) {
    const sizeEl = document.getElementById('bag-weight');
    const grindEl = document.getElementById('bag-grind');
    const size = sizeEl ? sizeEl.value : '250g';
    const grind = grindEl ? grindEl.value : 'Whole Bean';
    const key = name + '|' + size + '|' + grind;
    const price = unitPrice(base);

    const existing = bagMap.get(key);
    if (existing) {
      existing.qty += 1;
      existing.price = price;
    } else {
      bagMap.set(key, { name, size, grind, price, qty: 1 });
    }
    renderDrawer();
  }

  function serializeBag() {
    if (!bagMap.size) return '';
    const lines = [];
    bagMap.forEach((entry) => {
      lines.push(entry.qty + 'x ' + entry.name + ' (' + entry.size + ', ' + entry.grind + ')');
    });
    return 'Bag summary: ' + lines.join('; ') + '. ';
  }

  return Object.freeze({
    updateCalculator,
    updatePrices,
    renderDrawer,
    addLot,
    serializeBag
  });
}

const roastery = createRoasteryStore();
const drawer = document.getElementById('order-drawer');

['brew-method', 'brew-dose', 'brew-ratio'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', roastery.updateCalculator);
    el.addEventListener('change', roastery.updateCalculator);
  }
});

document.querySelectorAll('.filter-chip[data-filter]').forEach((chip) => {
  chip.addEventListener('click', () => {
    const target = chip.getAttribute('data-filter') || 'all';
    document.querySelectorAll('.filter-chip[data-filter]').forEach((node) => {
      const match = node === chip;
      node.classList.toggle('is-selected', match);
      node.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
    document.querySelectorAll('.lot-card').forEach((card) => {
      card.hidden = target !== 'all' && card.getAttribute('data-profile') !== target;
    });
  });
});

const weightSel = document.getElementById('bag-weight');
const recurringEl = document.getElementById('recurring-toggle');
if (weightSel) weightSel.addEventListener('change', roastery.updatePrices);
if (recurringEl) recurringEl.addEventListener('change', roastery.updatePrices);

document.querySelectorAll('.lot-card').forEach((card) => {
  const frontFace = card.querySelector('.lot-face-front');
  const backFace = card.querySelector('.lot-face-back');
  card.querySelectorAll('[data-flip-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const flipped = card.classList.toggle('is-flipped');
      if (frontFace) frontFace.inert = flipped;
      if (backFace) backFace.inert = !flipped;
      card.querySelectorAll('[data-flip-toggle]').forEach((ctrl) => {
        ctrl.setAttribute('aria-pressed', flipped ? 'true' : 'false');
      });
      const focusTarget = flipped
        ? (backFace ? backFace.querySelector('[data-flip-toggle]') : null)
        : (frontFace ? frontFace.querySelector('[data-flip-toggle]') : null);
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    });
  });
});

document.querySelectorAll('.lot-add-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    roastery.addLot(btn.getAttribute('data-lot') || 'Coffee Lot', Number(btn.getAttribute('data-unit')) || 18);
    if (drawer && typeof drawer.showModal === 'function') {
      drawer.showModal();
    }
  });
});

const openBag = document.getElementById('open-bag-btn');
const closeBag = document.getElementById('close-bag-btn');
if (openBag && drawer) openBag.addEventListener('click', () => drawer.showModal());
if (closeBag && drawer) closeBag.addEventListener('click', () => drawer.close());
if (drawer) {
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer) drawer.close();
  });
}

const bagToForm = document.getElementById('bag-to-form-btn');
if (bagToForm) {
  bagToForm.addEventListener('click', () => {
    const msg = document.getElementById('ws-msg');
    if (msg) {
      const summary = roastery.serializeBag();
      if (summary) msg.value = summary + msg.value;
    }
    if (drawer) drawer.close();
    const target = document.getElementById('wholesale');
    if (target) target.scrollIntoView({ behavior: 'smooth' });
  });
}

const wsForm = document.getElementById('roast-contact-form');
if (wsForm) {
  wsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = document.getElementById('ws-status');
    const submitBtn = document.getElementById('ws-submit');
    const nameInput = document.getElementById('ws-name');
    const emailInput = document.getElementById('ws-email');
    const msgInput = document.getElementById('ws-msg');
    const trapInput = document.getElementById('roast-website');

    if (!wsForm.checkValidity()) {
      wsForm.reportValidity();
      if (status) {
        status.setAttribute('data-tone', 'err');
        status.textContent = 'Enter your name, email address, and wholesale details.';
      }
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (status) {
      status.removeAttribute('data-tone');
      status.textContent = 'Sending roastery inquiry...';
    }

    try {
      const reply = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept: 'Kohi Nord',
          name: nameInput ? nameInput.value.trim() : '',
          email: emailInput ? emailInput.value.trim() : '',
          message: msgInput ? msgInput.value.trim() : '',
          website: trapInput ? trapInput.value.trim() : ''
        })
      });
      const json = await reply.json().catch(() => ({}));
      if (!reply.ok) {
        if (status) {
          status.setAttribute('data-tone', 'err');
          status.textContent = json.error || 'Could not submit inquiry. Email contact@originzero.art.';
        }
        return;
      }
      wsForm.reset();
      if (status) {
        status.setAttribute('data-tone', 'ok');
        status.textContent = 'Inquiry received. Our Copenhagen roasting desk will follow up with cupping dates.';
      }
    } catch (_error) {
      if (status) {
        status.setAttribute('data-tone', 'err');
        status.textContent = 'Network unreachable. Please write to contact@originzero.art.';
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

roastery.updateCalculator();
roastery.updatePrices();
roastery.renderDrawer();
