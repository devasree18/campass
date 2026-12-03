/**
 * @module CC.Renderer
 * HTML5 Canvas top-down renderer for ocean waves, currents, whirlpools, sharks, pickups, and barges.
 */
window.CC = window.CC || {};

CC.Renderer = (() => {
  const THEMES = {
    tropical: {
      bgTop: '#083a54',
      bgBot: '#0a5e72',
      waveColor: 'rgba(130, 245, 240, 0.16)',
      islandFill: '#d8b778',
      islandInner: '#368a5c',
      currentColor: 'rgba(84, 248, 226, 0.34)'
    },
    emerald: {
      bgTop: '#062c3d',
      bgBot: '#094f56',
      waveColor: 'rgba(94, 242, 195, 0.15)',
      islandFill: '#9db18e',
      islandInner: '#286655',
      currentColor: 'rgba(94, 242, 195, 0.36)'
    },
    tempest: {
      bgTop: '#040e1d',
      bgBot: '#092238',
      waveColor: 'rgba(92, 178, 224, 0.14)',
      islandFill: '#3b4b5c',
      islandInner: '#1e2c3a',
      currentColor: 'rgba(96, 206, 255, 0.32)'
    },
    abyssal: {
      bgTop: '#050819',
      bgBot: '#0f1f3d',
      waveColor: 'rgba(180, 145, 255, 0.15)',
      islandFill: '#453e59',
      islandInner: '#211c33',
      currentColor: 'rgba(255, 213, 105, 0.32)'
    },
    restored: {
      bgTop: '#0c3f63',
      bgBot: '#136d7c',
      waveColor: 'rgba(255, 228, 158, 0.22)',
      islandFill: '#e6c88a',
      islandInner: '#3ea88e',
      currentColor: 'rgba(255, 228, 158, 0.3)'
    }
  };

  function getViewportTransform(canvas) {
    const cw = canvas.width;
    const ch = canvas.height;
    const compact = cw < 900;
    const padL = compact ? 186 : 254;
    const padR = compact ? 186 : 260;
    const padT = 70;
    const padB = compact ? 132 : 102;

    const availW = Math.max(240, cw - padL - padR);
    const availH = Math.max(200, ch - padT - padB);
    const scale = Math.min(availW / CC.CONSTANTS.WORLD_W, availH / CC.CONSTANTS.WORLD_H);
    const offsetX = padL + (availW - CC.CONSTANTS.WORLD_W * scale) * 0.5;
    const offsetY = padT + (availH - CC.CONSTANTS.WORLD_H * scale) * 0.5;
    return { scale, offsetX, offsetY };
  }

  function renderOceanBackdrop(ctx, w, h, time, themeKey, waveAmp = 1) {
    const th = THEMES[themeKey] || THEMES.tropical;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, th.bgTop);
    grad.addColorStop(1, th.bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Animated caustic / wave ribbons
    ctx.strokeStyle = th.waveColor;
    ctx.lineWidth = 2;
    const stepY = 46;
    for (let y = -20; y < h + 40; y += stepY) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 28) {
        const wy = y + Math.sin(x * 0.015 + time * 1.3 + y * 0.02) * 8 * waveAmp
                     + Math.cos(x * 0.008 - time * 0.9) * 5 * waveAmp;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  }

  function renderWorld(canvas, levelCfg, barges, activeIdx) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const time = CC.Ocean.state.time;
    const themeKey = CC.Ocean.state.restoredCalm ? 'restored' : levelCfg.theme;
    const th = THEMES[themeKey] || THEMES.tropical;

    renderOceanBackdrop(ctx, w, h, time, themeKey, CC.Ocean.state.waveAmplitude);

    const vt = getViewportTransform(canvas);
    ctx.save();
    ctx.translate(vt.offsetX, vt.offsetY);
    ctx.scale(vt.scale, vt.scale);

    // Subtle sea chart boundary frame
    ctx.strokeStyle = CC.Ocean.state.restoredCalm ? 'rgba(255, 228, 158, 0.5)' : 'rgba(232, 180, 76, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, CC.CONSTANTS.WORLD_W - 12, CC.CONSTANTS.WORLD_H - 12);

    // Current Flow Arrows (if enabled)
    if (CC.Storage.getState().settings.showVectors && !CC.Ocean.state.restoredCalm) {
      drawCurrentField(ctx, time, th.currentColor);
    }

    // Whirlpools
    if (!CC.Ocean.state.restoredCalm) {
      for (const wp of CC.Ocean.state.whirlpools) {
        drawWhirlpool(ctx, wp, time);
      }
    }

    // Destination Harbors / Ancient Stations
    for (const hb of levelCfg.harbors) {
      drawHarbor(ctx, hb, time, levelCfg.id === 4);
    }

    // Static & Moving Obstacles
    for (const obs of CC.Ocean.state.obstacles) {
      drawObstacle(ctx, obs, th, time);
    }
    for (const mobs of CC.Ocean.state.movingObstacles) {
      drawObstacle(ctx, mobs, th, time, true);
    }

    // Collectible Ocean Boosters / Gadgets
    for (const pk of CC.Ocean.state.pickups) {
      if (!pk.collected) drawPickup(ctx, pk, time);
    }

    // Active Barge Compass Trajectory & Anchor Chains
    const tempFactor = CC.Ocean.getChainTempFactor();
    for (let i = 0; i < barges.length; i++) {
      const b = barges[i];
      const cap = CC.Capstan.getAll()[i];
      if (!cap) continue;

      // Draw anchor tether chain if anchored
      if (cap.anchored && !cap.snapped) {
        drawChainLine(ctx, cap.anchorX, cap.anchorY, b.x, b.y, cap.tension, tempFactor, true);
      }

      // Draw route guide & heading vector for active barge
      if (i === activeIdx && !b.docked) {
        const targetHarbor = levelCfg.harbors.find(hb => hb.id === b.targetHarborId);
        if (targetHarbor) {
          ctx.save();
          ctx.setLineDash([7, 8]);
          ctx.strokeStyle = 'rgba(255, 224, 140, 0.25)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(targetHarbor.x, targetHarbor.y);
          ctx.stroke();
          ctx.restore();
        }

        if (CC.Storage.getState().settings.showVectors) {
          const hRad = CC.Utils.degToCompassRad(CC.Compass.state.selectedHeadingDeg);
          ctx.save();
          ctx.strokeStyle = CC.Compass.state.calibrated ? 'rgba(59, 232, 216, 0.85)' : 'rgba(255, 176, 58, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + Math.cos(hRad) * 68, b.y + Math.sin(hRad) * 68);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x + Math.cos(hRad) * 68, b.y + Math.sin(hRad) * 68, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffe49e';
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Barges
    for (let i = 0; i < barges.length; i++) {
      drawBarge(ctx, barges[i], i === activeIdx, CC.Capstan.getAll()[i], time);
    }

    // Particles
    CC.Particles.render(ctx);

    ctx.restore();

    // Storm rain, darkness & lightning overlay (screen-space)
    if (CC.Ocean.state.stormIntensity > 0.05) {
      drawStormOverlay(ctx, w, h, time);
    }

    // Restored golden glow in Level 4 ending
    if (CC.Ocean.state.restoredCalm) {
      const g = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, Math.max(w, h) * 0.65);
      g.addColorStop(0, 'rgba(255, 228, 158, 0.18)');
      g.addColorStop(1, 'rgba(59, 232, 216, 0.04)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawCurrentField(ctx, time, color) {
    const gx = 95, gy = 90;
    ctx.save();
    for (let y = 75; y < CC.CONSTANTS.WORLD_H - 45; y += gy) {
      for (let x = 75; x < CC.CONSTANTS.WORLD_W - 45; x += gx) {
        const cur = CC.Ocean.sampleCurrentAt(x, y);
        const mag = Math.hypot(cur.vx, cur.vy);
        if (mag < 5) continue;
        const a = Math.atan2(cur.vy, cur.vx);
        const shift = ((time * 26) % 24) - 12;
        const px = x + Math.cos(a) * shift;
        const py = y + Math.sin(a) * shift;
        const len = Math.min(26, 10 + mag * 0.25);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(len * 0.5, 0);
        ctx.lineTo(len * 0.5 - 6, -4.5);
        ctx.moveTo(len * 0.5, 0);
        ctx.lineTo(len * 0.5 - 6, 4.5);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawWhirlpool(ctx, wp, time) {
    ctx.save();
    ctx.translate(wp.x, wp.y);

    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, wp.radius);
    grad.addColorStop(0, 'rgba(2, 10, 24, 0.92)');
    grad.addColorStop(0.35, 'rgba(18, 92, 128, 0.52)');
    grad.addColorStop(1, 'rgba(18, 92, 128, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, wp.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(wp.angle);
    for (let arm = 0; arm < 4; arm++) {
      ctx.save();
      ctx.rotate((arm * Math.PI) / 2);
      ctx.beginPath();
      for (let t = 0.2; t < 1; t += 0.08) {
        const rr = t * wp.radius * 0.88;
        const ang = t * 3.8;
        const px = Math.cos(ang) * rr;
        const py = Math.sin(ang) * rr;
        if (t === 0.2) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = 'rgba(120, 236, 255, 0.45)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // Core danger ring
    ctx.beginPath();
    ctx.arc(0, 0, 20 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 105, 130, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  function drawHarbor(ctx, hb, time, isAncientStation) {
    ctx.save();
    ctx.translate(hb.x, hb.y);

    const pulse = 1 + Math.sin(time * 3) * 0.06;
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, hb.radius * 1.3);
    grad.addColorStop(0, hb.color + '55');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, hb.radius * 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, hb.radius * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = hb.color;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isAncientStation) {
      ctx.rotate(time * 0.4);
      ctx.strokeStyle = hb.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(-18, -18, 36, 36);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-18, -18, 36, 36);
    } else {
      // Lighthouse / Harbor Quay pier
      ctx.fillStyle = '#d9a44a';
      ctx.fillRect(-16, -8, 32, 16);
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#fff5cc';
      ctx.fill();
    }

    ctx.restore();

    ctx.save();
    ctx.font = '700 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3c4';
    ctx.fillText(hb.name, hb.x, hb.y - hb.radius - 10);
    ctx.restore();
  }

  function drawObstacle(ctx, obs, th, time, isMoving = false) {
    if (obs.kind === 'shark') {
      drawShark(ctx, obs, time);
      return;
    }

    ctx.save();
    ctx.translate(obs.x, obs.y);

    // Shallow foam ring
    ctx.beginPath();
    ctx.arc(0, 0, obs.r + 5 + Math.sin(time * 2.5 + obs.x) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = isMoving ? 'rgba(255, 160, 110, 0.45)' : 'rgba(200, 248, 255, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (obs.kind === 'ruin') {
      ctx.fillStyle = '#2d2744';
      ctx.beginPath();
      ctx.arc(0, 0, obs.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e8b44c';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, obs.r * 0.6, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(59, 232, 216, 0.65)';
      ctx.stroke();
    } else {
      ctx.fillStyle = isMoving ? '#66534e' : th.islandFill;
      ctx.beginPath();
      ctx.arc(0, 0, obs.r, 0, Math.PI * 2);
      ctx.fill();

      if (obs.kind === 'island') {
        ctx.fillStyle = th.islandInner;
        ctx.beginPath();
        ctx.arc(-obs.r * 0.12, -obs.r * 0.1, obs.r * 0.66, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawShark(ctx, obs, time) {
    const r = obs.r; // 34px collision radius
    const swim = Math.sin(time * 7.5);
    const tailWag = swim * 0.34;
    const finFlex = Math.sin(time * 7.5 + 0.8) * 0.08;
    const heading = obs.angle !== undefined ? obs.angle : Math.PI / 2;

    ctx.save();
    ctx.translate(obs.x, obs.y);

    // Subtle predator danger water aura
    const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.25);
    aura.addColorStop(0, 'rgba(59, 232, 216, 0.16)');
    aura.addColorStop(0.7, 'rgba(255, 110, 88, 0.14)');
    aura.addColorStop(1, 'rgba(255, 110, 88, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Faint collision boundary ripple
    ctx.beginPath();
    ctx.arc(0, 0, r + 2 + Math.sin(time * 3) * 1.8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 138, 101, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.rotate(heading);

    // Water V-wake behind shark snout
    ctx.strokeStyle = 'rgba(195, 248, 255, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r * 0.88, 0);
    ctx.quadraticCurveTo(r * 0.15, -r * 0.58, -r * 0.95, -r * 0.72);
    ctx.moveTo(r * 0.88, 0);
    ctx.quadraticCurveTo(r * 0.15, r * 0.58, -r * 0.95, r * 0.72);
    ctx.stroke();

    // Swept Pectoral Fins
    ctx.fillStyle = '#1b4158';
    ctx.strokeStyle = '#6fe3ea';
    ctx.lineWidth = 1.2;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * finFlex);
      ctx.beginPath();
      ctx.moveTo(r * 0.16, side * r * 0.22);
      ctx.quadraticCurveTo(-r * 0.08, side * r * 0.72, -r * 0.34, side * r * 0.84);
      ctx.quadraticCurveTo(-r * 0.22, side * r * 0.45, -r * 0.12, side * r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Articulated Tail & Crescent Caudal Fin
    ctx.save();
    ctx.translate(-r * 0.26, 0);
    ctx.rotate(tailWag);
    ctx.fillStyle = '#1d465f';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.17);
    ctx.quadraticCurveTo(-r * 0.35, -r * 0.1, -r * 0.56, -r * 0.05);
    ctx.lineTo(-r * 0.82, -r * 0.42);
    ctx.quadraticCurveTo(-r * 0.64, 0, -r * 0.82, r * 0.42);
    ctx.lineTo(-r * 0.56, r * 0.05);
    ctx.quadraticCurveTo(-r * 0.35, r * 0.1, 0, r * 0.17);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#68dce6';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // Main Torpedo Body
    const bodyGrad = ctx.createLinearGradient(r * 0.9, 0, -r * 0.5, 0);
    bodyGrad.addColorStop(0, '#4d8aa8');
    bodyGrad.addColorStop(0.55, '#255572');
    bodyGrad.addColorStop(1, '#153449');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#92f0f5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r * 0.92, 0); // Sharp snout
    ctx.quadraticCurveTo(r * 0.52, -r * 0.36, -r * 0.34, -r * 0.2);
    ctx.quadraticCurveTo(-r * 0.42, 0, -r * 0.34, r * 0.2);
    ctx.quadraticCurveTo(r * 0.52, r * 0.36, r * 0.92, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle Gill Slits
    ctx.strokeStyle = 'rgba(130, 225, 240, 0.55)';
    ctx.lineWidth = 1.2;
    for (let g = 0; g < 3; g++) {
      const gx = r * (0.28 - g * 0.07);
      ctx.beginPath();
      ctx.moveTo(gx, -r * 0.18);
      ctx.lineTo(gx - 3, -r * 0.27);
      ctx.moveTo(gx, r * 0.18);
      ctx.lineTo(gx - 3, r * 0.27);
      ctx.stroke();
    }

    // Glowing Predatory Eyes
    ctx.fillStyle = '#ff9852';
    ctx.beginPath();
    ctx.arc(r * 0.58, -r * 0.14, 2.5, 0, Math.PI * 2);
    ctx.arc(r * 0.58, r * 0.14, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Dorsal Fin (curving backward with bright ridge highlight)
    ctx.fillStyle = '#112a3d';
    ctx.strokeStyle = '#ffd569';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.14, 0);
    ctx.quadraticCurveTo(-r * 0.06, -r * 0.16, -r * 0.28, -r * 0.04);
    ctx.quadraticCurveTo(-r * 0.12, 0, -r * 0.24, r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawChainLine(ctx, x1, y1, x2, y2, tension, tempFactor, anchored) {
    const color = tension > 80 ? '#ff5666' : tension > 55 ? '#ffb03a' : '#d9b56c';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (anchored) {
      ctx.beginPath();
      ctx.arc(x1, y1, 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBarge(ctx, b, isActive, cap, time) {
    ctx.save();
    ctx.translate(b.x, b.y);

    // Active Gadget Buff Auras (Steam-Jet / Aether Stabilizer)
    if (b.stabilizerTimer > 0 && !b.docked) {
      ctx.beginPath();
      ctx.arc(0, 0, 36 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 213, 105, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    if (b.boostTimer > 0 && !b.docked) {
      ctx.beginPath();
      ctx.arc(0, 0, 29 + Math.sin(time * 12) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(59, 232, 216, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Active selection ring
    if (isActive && !b.docked) {
      ctx.beginPath();
      ctx.arc(0, 0, 32 + Math.sin(time * 4) * 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(59, 232, 216, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.rotate(b.angle + b.roll);

    // Hull shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.roundRect(-24, -12, 48, 28, 9);
    ctx.fill();

    // Barge timber hull
    ctx.fillStyle = b.docked ? '#38e59b' : b.color;
    ctx.strokeStyle = '#142230';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(25, 0);
    ctx.lineTo(14, -13);
    ctx.lineTo(-22, -13);
    ctx.lineTo(-25, 0);
    ctx.lineTo(-22, 13);
    ctx.lineTo(14, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cargo deck & miniature rotating capstan on barge
    ctx.fillStyle = '#243a4d';
    ctx.fillRect(-13, -7, 18, 14);
    ctx.beginPath();
    ctx.arc(7, 0, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe08c';
    ctx.fill();

    ctx.restore();

    // Label & mini hull bar
    ctx.save();
    ctx.font = '700 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = isActive ? '#3be8d8' : '#d2e9f2';
    ctx.fillText(b.docked ? '✓ DOCKED' : b.name.split(':')[0], b.x, b.y - 28);
    if (cap?.anchored && !b.docked) {
      ctx.fillStyle = '#ffd569';
      ctx.fillText('⚓ ANCHORED', b.x, b.y + 34);
    }
    ctx.restore();
  }

  function drawPickup(ctx, pk, time) {
    const bobY = Math.sin(time * 3.5 + pk.x * 0.04) * 4;
    const colors = {
      jet: { main: '#3be8d8', glow: 'rgba(59, 232, 216, 0.4)', sym: '⚡' },
      stabilizer: { main: '#ffd569', glow: 'rgba(255, 213, 105, 0.4)', sym: '🛡' },
      gyro: { main: '#d48aff', glow: 'rgba(212, 138, 255, 0.4)', sym: '🧭' },
      wind: { main: '#ff9e64', glow: 'rgba(255, 158, 100, 0.4)', sym: '⏱' }
    };
    const cfg = colors[pk.kind] || colors.jet;

    ctx.save();
    ctx.translate(pk.x, pk.y + bobY);

    // Outer rotating beacon ring
    ctx.beginPath();
    ctx.arc(0, 0, 20 + Math.sin(time * 4) * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = cfg.glow;
    ctx.fill();

    ctx.save();
    ctx.rotate(time * 1.4);
    ctx.strokeStyle = cfg.main;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#072238';
    ctx.fill();
    ctx.strokeStyle = cfg.main;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.sym, 0, 1);

    ctx.restore();
  }

  function drawStormOverlay(ctx, w, h, time) {
    const dark = CC.Ocean.state.visibilityDarkness;
    const flash = CC.Ocean.state.lightningFlash;

    if (dark > 0) {
      ctx.fillStyle = `rgba(3, 9, 20, ${dark})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Rain streaks driven by wind
    const count = CC.Storage.getState().settings.quality === 'HIGH' ? 75 : 35;
    ctx.save();
    ctx.strokeStyle = 'rgba(180, 225, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const rx = ((i * 97 + time * 420) % (w + 120)) - 60;
      const ry = ((i * 53 + time * 680) % (h + 80)) - 40;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + 26);
    }
    ctx.stroke();
    ctx.restore();

    if (flash > 0.02) {
      ctx.fillStyle = `rgba(215, 240, 255, ${flash * 0.55})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  return { renderOceanBackdrop, renderWorld, getViewportTransform };
})();
