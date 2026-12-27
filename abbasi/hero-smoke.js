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

  // Build 18 distinct organic wispy smoke tendrils (رشته‌های دود طبیعی)
  const STRAND_COUNT = 18;
  const strands = Array.from({ length: STRAND_COUNT }, (_, i) => ({
    offsetX: (Math.random() - 0.5) * 90,
    offsetY: (Math.random() - 0.35) * 65,
    heightScale: 0.72 + Math.random() * 0.55,
    freq1: 0.011 + Math.random() * 0.008,
    freq2: 0.023 + Math.random() * 0.012,
    amp1: 22 + Math.random() * 34,
    amp2: 10 + Math.random() * 18,
    driftX: (Math.random() - 0.5) * 85,
    speed: 0.55 + Math.random() * 0.65,
    phase: (i / STRAND_COUNT) * Math.PI * 2 + Math.random() * 2,
    baseWidth: 8 + Math.random() * 20,
    alpha: 0.14 + Math.random() * 0.16,
    emeraldTint: i % 3 === 0,
  }));

  // Soft billowing secondary mist wisps
  const wispPuffs = [];
  // Floating ambient white sparkle particles (پارتیکل‌های سفید رنگ)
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
  function createPuff(size, r, g, b, alpha) {
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d');
    const h = size / 2;
    const gRad = c.createRadialGradient(h, h, 0, h, h, h);
    gRad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
    gRad.addColorStop(0.45, `rgba(${r},${g},${b},${alpha * 0.4})`);
    gRad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = gRad;
    c.fillRect(0, 0, size, size);
    return off;
  }
  const softMist = createPuff(192, 220, 245, 232, 0.20);
  const greenMist = createPuff(192, 36, 235, 148, 0.16);

  function spawnPuff(prewarm) {
    const life = 4.5 + Math.random() * 3.8;
    return {
      x: anchorX + (Math.random() - 0.5) * 80,
      y: anchorY + (Math.random() - 0.3) * 55,
      vx: (Math.random() - 0.5) * 18,
      vy: -(24 + Math.random() * 28),
      age: prewarm ? Math.random() * life : 0,
      life,
      s0: 65 + Math.random() * 45,
      s1: 185 + Math.random() * 90,
      green: Math.random() < 0.35,
      phase: Math.random() * Math.PI * 2,
    };
  }

  function updateAnchor() {
    const heroRect = hero.getBoundingClientRect();
    width = Math.max(320, Math.round(heroRect.width));
    height = Math.max(320, Math.round(heroRect.height));

    if (hookahImg && hookahImg.getBoundingClientRect().width > 40) {
      const imgRect = hookahImg.getBoundingClientRect();
      // In trimmed 748x648 PNG, hookah stem is at ~52.5% X, mid-upper stem/bowl at ~42% Y
      anchorX = (imgRect.left - heroRect.left) + imgRect.width * 0.525;
      anchorY = (imgRect.top - heroRect.top) + imgRect.height * 0.56;
      plumeHeight = Math.min(height * 0.72, imgRect.height * 0.92);
    } else {
      const isMobile = width <= 860;
      anchorX = isMobile ? width * 0.50 : width * 0.34;
      anchorY = isMobile ? height * 0.74 : height * 0.58;
      plumeHeight = isMobile ? 280 : 400;
    }

    // Align glowing neon ring directly behind the hookah stem automatically
    const ring = hero?.querySelector('.ab-hero-ring');
    if (ring && hookahImg && hookahImg.getBoundingClientRect().width > 40) {
      const imgRect = hookahImg.getBoundingClientRect();
      const ringSize = Math.round(Math.min(imgRect.height * 0.68, width <= 860 ? 260 : 370));
      ring.style.width = ringSize + 'px';
      ring.style.height = ringSize + 'px';
      ring.style.left = anchorX + 'px';
      ring.style.top = ((imgRect.top - heroRect.top) + imgRect.height * 0.44) + 'px';
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    updateAnchor();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    wispPuffs.length = 0;
    const n = width <= 860 ? 12 : 18;
    for (let i = 0; i < n; i++) wispPuffs.push(spawnPuff(true));

    whiteParticles.length = 0;
    const pCount = width <= 860 ? 38 : 64;
    for (let i = 0; i < pCount; i++) whiteParticles.push(spawnWhiteParticle(true));
  }

  function drawTendril(s, time) {
    const steps = 26;
    const h = plumeHeight * s.heightScale;
    const startX = anchorX + s.offsetX;
    const startY = anchorY + s.offsetY;

    const pts = [];
    for (let j = 0; j <= steps; j++) {
      const t = j / steps; // 0 at bottom -> 1 at top
      const y = startY - t * h;
      const spread = Math.pow(t, 1.25);
      const wave1 = Math.sin(t * 7.2 - time * s.speed * 1.6 + s.phase) * s.amp1 * spread;
      const wave2 = Math.cos(t * 12.5 - time * s.speed * 2.2 + s.phase * 1.4) * s.amp2 * spread;
      const x = startX + s.driftX * t * t + wave1 + wave2;
      pts.push({ x, y });
    }

    const grad = ctx.createLinearGradient(startX, startY, pts[steps].x, pts[steps].y);
    const rgb = s.emeraldTint ? '110, 245, 182' : '228, 244, 236';
    grad.addColorStop(0.0, `rgba(${rgb}, 0)`);
    grad.addColorStop(0.18, `rgba(${rgb}, ${s.alpha * 0.95})`);
    grad.addColorStop(0.55, `rgba(${rgb}, ${s.alpha * 0.72})`);
    grad.addColorStop(0.85, `rgba(${rgb}, ${s.alpha * 0.25})`);
    grad.addColorStop(1.0, `rgba(${rgb}, 0)`);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer soft volumetric smoke pass
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let j = 1; j < steps; j++) {
      const mx = (pts[j].x + pts[j + 1].x) * 0.5;
      const my = (pts[j].y + pts[j + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[j].x, pts[j].y, mx, my);
    }
    ctx.strokeStyle = grad;
    ctx.lineWidth = s.baseWidth * 1.9;
    ctx.filter = 'blur(8px)';
    ctx.stroke();

    // Inner crisp silky smoke filament pass
    ctx.lineWidth = Math.max(2, s.baseWidth * 0.42);
    ctx.filter = 'blur(2.5px)';
    ctx.stroke();
    ctx.filter = 'none';
  }

  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const time = reduced ? 1.8 : now * 0.001;

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'screen';

    // 1. Soft rising atmospheric mist pockets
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

    // 2. Flowing wispy smoke strands (رشته‌های دود)
    for (let i = 0; i < strands.length; i++) {
      drawTendril(strands[i], time);
    }

    // 3. Ambient floating white particles (پارتیکل‌های سفید رنگ)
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
      const a = pt.baseAlpha * twinkle;
      // Soft halo
      const halo = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, pt.r * 2.4);
      halo.addColorStop(0, `rgba(255,255,255,${a})`);
      halo.addColorStop(0.45, `rgba(235,255,245,${a * 0.35})`);
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      // Fine white core
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, a * 1.1)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    if (!reduced) rafId = requestAnimationFrame(frame);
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
    rTimer = setTimeout(resize, 120);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden && !reduced && !rafId) {
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  });
})();
