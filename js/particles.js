/**
 * @module CC.Particles
 * Pre-allocated particle object pool for water splashes, barge wakes, and gadget/collision sparks.
 */
window.CC = window.CC || {};

CC.Particles = (() => {
  const MAX_PARTICLES = 320;
  const pool = [];

  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool.push({
      active: false,
      x: 0, y: 0, vx: 0, vy: 0,
      life: 0, maxLife: 1,
      size: 2, color: '#ffffff', kind: 'splash'
    });
  }

  function spawn(x, y, vx, vy, life, size, color, kind = 'splash') {
    const quality = CC.Storage.getState().settings.quality;
    if (quality === 'BALANCED' && Math.random() < 0.4) return;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = pool[i];
      if (!p.active) {
        p.active = true;
        p.x = x; p.y = y; p.vx = vx; p.vy = vy;
        p.life = life; p.maxLife = life;
        p.size = size; p.color = color; p.kind = kind;
        return;
      }
    }
  }

  function emitSplash(x, y, count = 6, color = 'rgba(180, 248, 255, 0.85)') {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 18 + Math.random() * 55;
      spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.45 + Math.random() * 0.45, 1.8 + Math.random() * 2.5, color, 'splash');
    }
  }

  function emitWake(x, y, dirRad, speed) {
    if (speed < 12) return;
    const spread = (Math.random() - 0.5) * 0.8;
    const back = dirRad + Math.PI + spread;
    spawn(
      x + Math.cos(back) * 14,
      y + Math.sin(back) * 14,
      Math.cos(back) * (12 + speed * 0.2),
      Math.sin(back) * (12 + speed * 0.2),
      0.55 + Math.random() * 0.35,
      2.2 + Math.random() * 2.2,
      'rgba(165, 245, 250, 0.55)',
      'wake'
    );
  }

  function emitSpark(x, y, color = '#ffe082', count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * 85;
      spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.4 + Math.random() * 0.45, 2.2 + Math.random() * 2, color, 'spark');
    }
  }

  function clear() {
    for (let i = 0; i < MAX_PARTICLES; i++) pool[i].active = false;
  }

  function update(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
  }

  function render(ctx) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = pool[i];
      if (!p.active) continue;
      const alpha = CC.Utils.clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      if (p.kind === 'wake') {
        ctx.arc(p.x, p.y, p.size * (1.8 - alpha * 0.8), 0, Math.PI * 2);
      } else {
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return { spawn, emitSplash, emitWake, emitSpark, clear, update, render };
})();
