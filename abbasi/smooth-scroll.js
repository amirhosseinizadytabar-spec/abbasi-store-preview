'use strict';
(() => {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const isTouch = 'ontouchstart' in window && navigator.maxTouchPoints > 0 && window.innerWidth <= 1024;
  if (isTouch) return;

  let currentY = window.scrollY;
  let targetY = window.scrollY;
  let rafId = null;
  let lastTime = 0;

  function maxScroll() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function hasScrollableParent(el, deltaY) {
    let node = el;
    while (node && node !== document.body && node !== document.documentElement) {
      const style = window.getComputedStyle(node);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 2) {
        if ((deltaY < 0 && node.scrollTop > 0) || (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1)) {
          return true;
        }
      }
      node = node.parentElement;
    }
    return false;
  }

  function step(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;
    const diff = targetY - currentY;
    if (Math.abs(diff) < 0.5) {
      currentY = targetY;
      window.scrollTo(0, currentY);
      rafId = null;
      lastTime = 0;
      return;
    }
    // Frame-rate independent exponential smoothing (silky on 60Hz / 120Hz / 144Hz)
    const ease = 1 - Math.exp(-11.5 * dt);
    currentY += diff * ease;
    window.scrollTo(0, currentY);
    rafId = requestAnimationFrame(step);
  }

  window.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (hasScrollableParent(e.target, e.deltaY)) return;
    e.preventDefault();
    if (!rafId) {
      currentY = window.scrollY;
      targetY = currentY;
    }
    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 32;
    else if (e.deltaMode === 2) delta *= window.innerHeight;

    // Instant zero-lag direction reversal
    if ((delta < 0 && targetY > currentY) || (delta > 0 && targetY < currentY)) {
      targetY = currentY;
    }
    targetY = Math.max(0, Math.min(maxScroll(), targetY + delta * 0.95));
    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(step);
    }
  }, { passive: false });

  window.addEventListener('scroll', () => {
    if (!rafId) {
      currentY = window.scrollY;
      targetY = currentY;
    }
  }, { passive: true });

  const cancel = () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; lastTime = 0; }
  };
  window.addEventListener('keydown', cancel, { passive: true });
  window.addEventListener('mousedown', cancel, { passive: true });

  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"], a[href^="/#"]');
    if (!link) return;
    const hash = link.getAttribute('href').replace(/^\//, '');
    if (hash.length < 2) return;
    const target = document.querySelector(hash);
    if (!target) return;
    e.preventDefault();
    currentY = window.scrollY;
    targetY = Math.max(0, Math.min(maxScroll(), target.getBoundingClientRect().top + window.scrollY - 84));
    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(step);
    }
  });
})();
