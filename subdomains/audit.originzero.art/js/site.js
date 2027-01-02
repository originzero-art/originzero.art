/* originZero.Art Audit Helper · Code Copy & Scroll Reveal Fallback */
(function () {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initSpecCodeCopy() {
    const blocks = Array.from(document.querySelectorAll('pre.spec-code'));
    if (!blocks.length) return;

    blocks.forEach(function (pre) {
      if (pre.parentElement && pre.parentElement.classList.contains('spec-code-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'spec-code-wrap';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy-btn';
      btn.textContent = 'Copy';
      btn.setAttribute('aria-label', 'Copy snippet');

      btn.addEventListener('click', function () {
        const text = pre.textContent || '';
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(function () {
            btn.textContent = 'Copied';
            window.setTimeout(function () { btn.textContent = 'Copy'; }, 1600);
          }).catch(function () {
            btn.textContent = 'Manual';
            window.setTimeout(function () { btn.textContent = 'Copy'; }, 1600);
          });
        }
      });

      wrap.appendChild(btn);
    });
  }

  function initScrollFallback() {
    const supportsNative = typeof CSS !== 'undefined'
      && CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
    if (supportsNative || reducedMotionQuery.matches) return;

    document.body.classList.add('scroll-fallback');
    const slabs = document.querySelectorAll('.reveal-slab');
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    slabs.forEach(function (el) { observer.observe(el); });
  }

  initSpecCodeCopy();
  initScrollFallback();
})();
