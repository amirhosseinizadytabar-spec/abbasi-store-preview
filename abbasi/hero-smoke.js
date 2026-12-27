'use strict';
(() => {
  const canvas = document.getElementById('ab-hero-smoke');
  if (!canvas) return;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const hero = canvas.closest('.ab-hero');
  const hookahImg = hero?.querySelector('.ab-hero-hookah-layer img');

  let width = 0;
  let height = 0;
  let anchorX = 0;
  let anchorY = 0;
  let plumeHeight = 360;
  let rafId = null;
  let isInView = true;

  // 14 organic wispy smoke tendrils (ZERO expensive ctx.filter blur!)
  const STRAND_COUNT = 14;
  const strands = Array.from({ length: STRAND_COUNT }, (_, i) => ({
    offsetX: (Math.random() - 0.5) * 84,
    offsetY: (Math.random() - 0.35) * 60,
    heightScale: 0.72 + Math.random() * 0.52,
    amp1: 20 + Math.random() * 32,
    amp2: 9 + Math.random() * 16,
    driftX: (Math.random() - 0.5) * 80,
    speed: 0.55 + Math.random() * 0.6,
    phase: (i / STRAND_COUNT) * Math.PI * 2 + Math.random() * 2,
    baseWidth: 7 + Math.random() * 16,
    alpha: 0.08 + Math.random() * 0.08,
    emeraldTint: i % 3 === 0,
  }));

  // Pre-rendered soft sprites (fast GPU drawImage, zero per-frame blur!)
  function createPuff(size, r, g, b, alpha) {
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d');
    const h = size / 2;
    const gRad = c.createRadialGradient(h, h, 0, h, h, h);
    gRad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
    gRad.addColorStop(0.45, `rgba(${r},${g},${b},${alpha * 0.38})`);
    gRad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = gRad;
    c.fillRect(0, 0, size, size);
    return off;
  }

  const softMist = createPuff(160, 220, 245, 232, 0.22);
  const greenMist = createPuff(160, 36, 235, 148, 0.18);
  const sparkleSprite = createPuff(24, 255, 255, 255, 0.95);

  const wispPuffs = [];
  function spawnPuff(prewarm) {
    const life = 4.6 + Math.random() * 3.6;
    return {
      x: anchorX + (Math.random() - 0.5) * 80,
      y: anchorY + (Math.random() - 0.3) * 55,
      vx: (Math.random() - 0.5) * 16,
      vy: -(22 + Math.random() * 26),
      age: prewarm ? Math.random() * life : 0,
      life,
      s0: 68 + Math.random() * 44,
      s1: 190 + Math.random() * 88,
      green: Math.random() < 0.35,
      phase: Math.random() * Math.PI * 2,
    };
  }

  // Fine white ambient particles using pre-rendered sprite (ultra fast)
  const whiteParticles = [];
  function spawnWhiteParticle(randomY) {
    return {
      x: Math.random() * Math.max(320, width),
      y: randomY ? Math.random() * Math.max(320, height) : height + 10 + Math.random() * 40,
      r: 0.45 + Math.random() * 0.95,
      vy: -(7 + Math.random() * 14),
      vx: (Math.random() - 0.5) * 6,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.2 + Math.random() * 2.2,
      baseAlpha: 0.24 + Math.random() * 0.48,
    };
  }

  function updateAnchor() {
    if (!hero) return;
    const heroRect = hero.getBoundingClientRect();
    width = Math.max(320, Math.round(heroRect.width));
    height = Math.max(320, Math.round(heroRect.height));

    if (hookahImg && hookahImg.getBoundingClientRect().width > 40) {
      const imgRect = hookahImg.getBoundingClientRect();
      anchorX = (imgRect.left - heroRect.left) + imgRect.width * 0.525;
      anchorY = (imgRect.top - heroRect.top) + imgRect.height * 0.56;
      plumeHeight = Math.min(height * 0.72, imgRect.height * 0.92);

      const ring = hero.querySelector('.ab-hero-ring');
      if (ring) {
        const ringSize = Math.round(Math.min(imgRect.height * 0.68, width <= 860 ? 260 : 370));
        ring.style.width = ringSize + 'px';
        ring.style.height = ringSize + 'px';
        ring.style.left = anchorX + 'px';
        ring.style.top = ((imgRect.top - heroRect.top) + imgRect.height * 0.44) + 'px';
      }
    } else {
      const isMobile = width <= 860;
      anchorX = isMobile ? width * 0.50 : width * 0.34;
      anchorY = isMobile ? height * 0.74 : height * 0.58;
      plumeHeight = isMobile ? 280 : 400;
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    updateAnchor();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    wispPuffs.length = 0;
    const n = width <= 860 ? 12 : 16;
    for (let i = 0; i < n; i++) wispPuffs.push(spawnPuff(true));

    whiteParticles.length = 0;
    const pCount = width <= 860 ? 34 : 56;
    for (let i = 0; i < pCount; i++) whiteParticles.push(spawnWhiteParticle(true));
  }

  // Zero-filter multi-pass soft ribbon stroke (15x faster than ctx.filter blur!)
  function drawTendril(s, time) {
    const steps = 18;
    const h = plumeHeight * s.heightScale;
    const startX = anchorX + s.offsetX;
    const startY = anchorY + s.offsetY;

    const pts = new Array(steps + 1);
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const y = startY - t * h;
      const spread = t * Math.sqrt(t);
      const wave1 = Math.sin(t * 7.0 - time * s.speed * 1.55 + s.phase) * s.amp1 * spread;
      const wave2 = Math.cos(t * 11.8 - time * s.speed * 2.1 + s.phase * 1.4) * s.amp2 * spread;
      pts[j] = { x: startX + s.driftX * t * t + wave1 + wave2, y };
    }

    const grad = ctx.createLinearGradient(startX, startY, pts[steps].x, pts[steps].y);
    const rgb = s.emeraldTint ? '110, 245, 182' : '228, 244, 236';
    grad.addColorStop(0.0, `rgba(${rgb}, 0)`);
    grad.addColorStop(0.20, `rgba(${rgb}, ${s.alpha})`);
    grad.addColorStop(0.55, `rgba(${rgb}, ${s.alpha * 0.72})`);
    grad.addColorStop(0.86, `rgba(${rgb}, ${s.alpha * 0.22})`);
    grad.addColorStop(1.0, `rgba(${rgb}, 0)`);

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let j = 1; j < steps; j++) {
      const mx = (pts[j].x + pts[j + 1].x) * 0.5;
      const my = (pts[j].y + pts[j + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[j].x, pts[j].y, mx, my);
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = grad;

    // 3 concentric feathered strokes simulate Gaussian blur at 0% filter cost
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = s.baseWidth * 2.6;
    ctx.stroke();

    ctx.globalAlpha = 0.55;
    ctx.lineWidth = s.baseWidth * 1.3;
    ctx.stroke();

    ctx.globalAlpha = 0.9;
    ctx.lineWidth = Math.max(2, s.baseWidth * 0.45);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  let last = performance.now();

  function frame(now) {
    if (!isInView || document.hidden) {
      rafId = null;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const time = reduced ? 1.8 : now * 0.001;

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'screen';

    for (let i = 0; i < wispPuffs.length; i++) {
      const p = wispPuffs[i];
      if (!reduced) {
        p.age += dt;
        if (p.age >= p.life) {
          wispPuffs[i] = spawnPuff(false);
          continue;
        }
        p.x += (p.vx + Math.sin(time + p.phase) * 14) * dt;
        p.y += p.vy * dt;
      }
      const t = p.age / p.life;
      const a = Math.min(1, t * 3) * Math.pow(1 - t, 1.5) * 0.55;
      if (a <= 0.01) continue;
      const sz = p.s0 + (p.s1 - p.s0) * t;
      ctx.globalAlpha = a;
      ctx.drawImage(p.green ? greenMist : softMist, p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < strands.length; i++) {
      drawTendril(strands[i], time);
    }

    for (let i = 0; i < whiteParticles.length; i++) {
      const pt = whiteParticles[i];
      if (!reduced) {
        pt.y += pt.vy * dt;
        pt.x += (pt.vx + Math.sin(time * 0.9 + pt.phase) * 6) * dt;
        if (pt.y < -12) {
          whiteParticles[i] = spawnWhiteParticle(false);
          continue;
        }
        if (pt.x < -10) pt.x = width + 10;
        if (pt.x > width + 10) pt.x = -10;
      }
      const twinkle = 0.55 + 0.45 * Math.sin(time * pt.twinkleSpeed + pt.phase);
      const sz = pt.r * 5.2;
      ctx.globalAlpha = pt.baseAlpha * twinkle;
      ctx.drawImage(sparkleSprite, pt.x - sz / 2, pt.y - sz / 2, sz, sz);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!reduced) rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId || reduced || !isInView || document.hidden) return;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  // Pause hero canvas completely when scrolled past hero -> 0 CPU/GPU drag while scrolling!
  if ('IntersectionObserver' in window && hero) {
    new IntersectionObserver(entries => {
      isInView = entries[0]?.isIntersecting ?? true;
      if (isInView) startLoop();
    }, { rootMargin: '120px 0px' }).observe(hero);
  }

  if (hookahImg) {
    hookahImg.addEventListener('load', resize, { once: true });
    if (hookahImg.decode) hookahImg.decode().then(resize).catch(() => {});
  }
  window.addEventListener('load', resize, { once: true });
  setTimeout(resize, 180);
  resize();
  frame(performance.now());

  let rTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(rTimer);
    rTimer = setTimeout(resize, 140);
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) startLoop();
  });
})();
