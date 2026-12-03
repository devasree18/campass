/**
 * @module CC.Cinematic
 * Animated World Map camera transitions, Bezier voyage routes, and Grand Compass Restoration finale.
 */
window.CC = window.CC || {};

CC.Cinematic = (() => {
  let rafId = null;
  let active = false;
  let startTime = 0;
  let duration = 6.8;
  let mode = 'transition'; // 'transition' | 'finale'
  let fromId = 1;
  let toId = 2;
  let onDoneCallback = null;

  const overlay = () => document.getElementById('overlay-cinematic');
  const canvas = () => document.getElementById('cinematic-canvas');

  function getCurvePoint(p0, p1, t) {
    const cx = (p0.x + p1.x) * 0.5;
    const cy = Math.min(p0.y, p1.y) - 0.14;
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * cx + t * t * p1.x,
      y: u * u * p0.y + 2 * u * t * cy + t * t * p1.y
    };
  }

  function start(completedLevelCfg, onDone) {
    fromId = completedLevelCfg.id;
    toId = fromId < 4 ? fromId + 1 : 4;
    mode = fromId === 4 ? 'finale' : 'transition';
    duration = mode === 'finale' ? 7.8 : 6.4;
    onDoneCallback = onDone;
    active = true;
    startTime = performance.now();

    const ov = overlay();
    ov.classList.remove('hidden');

    const cinTag = document.getElementById('cin-tag');
    const cinTitle = document.getElementById('cin-title');
    const cinSub = document.getElementById('cin-subtitle');
    const cinBadge = document.getElementById('cin-badge');
    const btnContinue = document.getElementById('btn-cin-continue');

    cinTag.textContent = completedLevelCfg.cinematicNext.tag;
    cinTitle.textContent = completedLevelCfg.cinematicNext.title;
    cinSub.textContent = completedLevelCfg.cinematicNext.subtitle;
    cinBadge.textContent = `${CC.CONSTANTS.BADGES[fromId].icon} ${completedLevelCfg.badge} Earned`;
    cinBadge.classList.remove('hidden');
    btnContinue.classList.add('hidden');

    CC.Audio.playCinematicChord();
    loop();
  }

  function finish() {
    if (!active) return;
    active = false;
    if (rafId) cancelAnimationFrame(rafId);
    overlay().classList.add('hidden');
    if (onDoneCallback) {
      const cb = onDoneCallback;
      onDoneCallback = null;
      cb();
    }
  }

  function loop() {
    if (!active) return;
    const now = performance.now();
    const elapsed = (now - startTime) / 1000;
    const progress = CC.Utils.clamp(elapsed / duration, 0, 1);

    renderFrame(elapsed, progress);

    if (progress >= 1) {
      document.getElementById('btn-cin-continue').classList.remove('hidden');
    }
    rafId = requestAnimationFrame(loop);
  }

  function renderFrame(elapsed, progress) {
    const c = canvas();
    if (!c) return;
    if (c.width !== window.innerWidth || c.height !== window.innerHeight) {
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    }
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;

    const themeKey = mode === 'finale'
      ? (progress > 0.45 ? 'restored' : 'abyssal')
      : (fromId === 2 ? 'tempest' : fromId === 3 ? 'abyssal' : 'emerald');

    CC.Renderer.renderOceanBackdrop(ctx, w, h, elapsed, themeKey, mode === 'finale' ? 0.55 : 0.9);

    // Camera zoom-out then zoom-in across World Map
    const nodes = CC.CONSTANTS.WORLD_NODES;
    const nFrom = nodes[fromId - 1];
    const nTo = nodes[toId - 1];

    let camZoom = 1;
    let focusX = 0.5;
    let focusY = 0.5;

    if (mode === 'transition') {
      if (progress < 0.25) {
        const k = progress / 0.25;
        camZoom = CC.Utils.lerp(1.55, 1.0, k);
        focusX = CC.Utils.lerp(nFrom.x, 0.5, k);
        focusY = CC.Utils.lerp(nFrom.y, 0.5, k);
      } else if (progress > 0.78) {
        const k = (progress - 0.78) / 0.22;
        camZoom = CC.Utils.lerp(1.0, 1.48, k);
        focusX = CC.Utils.lerp(0.5, nTo.x, k);
        focusY = CC.Utils.lerp(0.5, nTo.y, k);
      }
    } else {
      camZoom = CC.Utils.lerp(1.18, 1.0, Math.min(1, progress * 2));
    }

    ctx.save();
    ctx.translate(w * 0.5, h * 0.48);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-focusX * w, -focusY * h);

    // Decorative chart latitude/longitude lines
    ctx.strokeStyle = 'rgba(232, 180, 76, 0.1)';
    ctx.lineWidth = 1;
    for (let gx = 0.1; gx < 1; gx += 0.15) {
      ctx.beginPath();
      ctx.moveTo(gx * w, 0);
      ctx.lineTo(gx * w, h);
      ctx.stroke();
    }
    for (let gy = 0.15; gy < 1; gy += 0.18) {
      ctx.beginPath();
      ctx.moveTo(0, gy * h);
      ctx.lineTo(w, gy * h);
      ctx.stroke();
    }

    // Draw all completed routes + active animated route
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = { x: nodes[i].x * w, y: nodes[i].y * h };
      const b = { x: nodes[i + 1].x * w, y: nodes[i + 1].y * h };
      const isCurrentSeg = (i + 1 === fromId && mode === 'transition');
      const isDoneSeg = (i + 1 < fromId) || mode === 'finale';

      // Base dashed chart line
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) * 0.5, Math.min(a.y, b.y) - 0.14 * h, b.x, b.y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (isDoneSeg || isCurrentSeg) {
        const segP = isCurrentSeg
          ? CC.Utils.clamp((progress - 0.2) / 0.62, 0, 1)
          : (mode === 'finale' ? CC.Utils.clamp(progress * 1.4, 0, 1) : 1);

        ctx.beginPath();
        for (let s = 0; s <= 40 * segP; s++) {
          const t = s / 40;
          const pt = getCurvePoint(a, b, t);
          if (s === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = mode === 'finale' ? '#ffe082' : '#3be8d8';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Moving Ship Icon along active route
        if (isCurrentSeg && segP > 0 && segP < 1) {
          const shipPt = getCurvePoint(a, b, segP);
          const nextPt = getCurvePoint(a, b, Math.min(1, segP + 0.02));
          const ang = Math.atan2(nextPt.y - shipPt.y, nextPt.x - shipPt.x);
          drawShipIcon(ctx, shipPt.x, shipPt.y, ang);
        }
      }
    }

    // Draw Region Nodes
    nodes.forEach((n, idx) => {
      const nx = n.x * w;
      const ny = n.y * h;
      const lit = idx + 1 <= fromId || (idx + 1 === toId && progress > 0.72) || mode === 'finale';

      ctx.beginPath();
      ctx.arc(nx, ny, lit ? 22 : 16, 0, Math.PI * 2);
      ctx.fillStyle = lit ? 'rgba(13, 62, 88, 0.95)' : 'rgba(6, 20, 34, 0.85)';
      ctx.fill();
      ctx.strokeStyle = lit ? n.color : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = lit ? 3 : 1.5;
      ctx.stroke();

      ctx.font = '700 13px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = lit ? '#fff3cf' : '#7b99aa';
      ctx.fillText(`TRIAL ${idx + 1}`, nx, ny - 30);
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillText(n.name, nx, ny + 38);
    });

    // Grand Compass Centerpiece Bloom on Finale
    if (mode === 'finale') {
      const glowR = 90 + Math.sin(elapsed * 2.4) * 14 + progress * 55;
      const cx = w * 0.5;
      const cy = h * 0.44;
      const gg = ctx.createRadialGradient(cx, cy, 10, cx, cy, glowR);
      gg.addColorStop(0, 'rgba(255, 236, 165, 0.75)');
      gg.addColorStop(0.5, 'rgba(59, 232, 216, 0.25)');
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(elapsed * 0.35);
      ctx.strokeStyle = 'rgba(255, 224, 140, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
        ctx.lineTo(Math.cos(a) * 62, Math.sin(a) * 62);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // Fade-in from black at start
    if (progress < 0.08) {
      ctx.fillStyle = `rgba(2, 11, 20, ${1 - progress / 0.08})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawShipIcon(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#ffe082';
    ctx.strokeStyle = '#071b2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawWorldMapPreview(canvasEl) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    const w = canvasEl.width;
    const h = canvasEl.height;
    const save = CC.Storage.getState();

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#041a2e');
    grad.addColorStop(0.5, '#072c44');
    grad.addColorStop(1, '#081b33');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const nodes = CC.CONSTANTS.WORLD_NODES;
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = { x: nodes[i].x * w, y: nodes[i].y * h };
      const b = { x: nodes[i + 1].x * w, y: nodes[i + 1].y * h };
      const unlockedNext = save.unlockedLevel >= i + 2;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) * 0.5, Math.min(a.y, b.y) - 24, b.x, b.y);
      ctx.strokeStyle = unlockedNext ? 'rgba(59, 232, 216, 0.78)' : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = unlockedNext ? 3 : 2;
      ctx.setLineDash(unlockedNext ? [] : [6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    nodes.forEach((n, idx) => {
      const id = idx + 1;
      const done = Boolean(save.completedLevels[id]);
      const unlocked = id <= save.unlockedLevel;
      const nx = n.x * w;
      const ny = n.y * h;

      ctx.beginPath();
      ctx.arc(nx, ny, done ? 15 : 12, 0, Math.PI * 2);
      ctx.fillStyle = done ? n.color : unlocked ? '#135a73' : '#132233';
      ctx.fill();
      ctx.strokeStyle = unlocked ? '#ffe49e' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = '700 12px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = unlocked ? '#f0f8fa' : '#6c8596';
      ctx.fillText(`${id}. ${n.name}`, nx, ny + 30);
    });
  }

  return { start, finish, isActive: () => active, drawWorldMapPreview };
})();
