'use strict';
(() => {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Touch devices & macOS trackpads already have native hardware momentum; enhance mouse-wheel on desktop smoothly
  const isTouch = 'ontouchstart' in window && navigator.maxTouchPoints > 0 && window.innerWidth <= 1024;
  if (isTouch) return;

  let currentY = window.scrollY;
  let targetY = window.scrollY;
  let rafId = null;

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

  function step() {
    const diff = targetY - currentY;
    if (Math.abs(diff) < 0.45) {
      currentY = targetY;
      window.scrollTo(0, currentY);
      rafId = null;
      return;
    }
    currentY += diff * 0.13;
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
    targetY = Math.max(0, Math.min(maxScroll(), targetY + delta * 0.92));
    if (!rafId) rafId = requestAnimationFrame(step);
  }, { passive: false });

  // Keep synced when user drags native scrollbar, uses keyboard arrows/PageUp/Home, or clicks anchors
  window.addEventListener('scroll', () => {
    if (!rafId) {
      currentY = window.scrollY;
      targetY = currentY;
    }
  }, { passive: true });

  window.addEventListener('keydown', () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }, { passive: true });

  window.addEventListener('mousedown', () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }, { passive: true });

  // Smooth anchor jumps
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
    if (!rafId) rafId = requestAnimationFrame(step);
  });
})();
