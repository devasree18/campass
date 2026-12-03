/**
 * @module CC.Physics
 * 2D Newtonian barge movement, obstacle/barge collisions, pickup collection, and harbor docking.
 */
window.CC = window.CC || {};

CC.Physics = (() => {
  function createBarge(cfg, idx) {
    return {
      id: idx,
      name: cfg.name || `Barge ${['I', 'II', 'III', 'IV'][idx]}`,
      x: cfg.x,
      y: cfg.y,
      vx: 0,
      vy: 0,
      angle: CC.Utils.degToCompassRad(cfg.initialHeadingDeg !== undefined ? cfg.initialHeadingDeg : 90),
      roll: 0,
      radius: 21,
      hull: 100,
      targetHarborId: cfg.targetHarborId,
      docked: false,
      dockProgress: 0,
      color: cfg.color || '#d9a24b',
      collisionCooldown: 0,
      boostTimer: 0,
      stabilizerTimer: 0,
      initialHeadingDeg: cfg.initialHeadingDeg
    };
  }

  function stepBarges(barges, harbors, dt, activeIdx, onEvent) {
    const W = CC.CONSTANTS.WORLD_W;
    const H = CC.CONSTANTS.WORLD_H;
    const tempVal = CC.Ocean.state.tempValue;
    const tempFactor = CC.Ocean.getChainTempFactor();
    const allObstacles = [...CC.Ocean.state.obstacles, ...CC.Ocean.state.movingObstacles];

    for (let i = 0; i < barges.length; i++) {
      const b = barges[i];
      const cap = CC.Capstan.getAll()[i];
      if (!b || !cap) continue;

      if (b.collisionCooldown > 0) b.collisionCooldown -= dt;
      if (b.boostTimer > 0) b.boostTimer = Math.max(0, b.boostTimer - dt);
      if (b.stabilizerTimer > 0) b.stabilizerTimer = Math.max(0, b.stabilizerTimer - dt);

      if (b.docked) {
        b.vx *= 0.85;
        b.vy *= 0.85;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        continue;
      }

      const forces = CC.Ocean.sampleForcesAt(b.x, b.y);
      b.roll = forces.waveSway;

      // Apply ocean currents, waves, whirlpools, storm winds (Steam-Jet Booster resists 55% of adverse drift)
      const resist = b.boostTimer > 0 ? 0.45 : 1.0;
      let ax = (forces.currentVx * 1.45 * resist) + forces.waveFx + (forces.whirlpoolFx * resist) + (forces.windFx * resist);
      let ay = (forces.currentVy * 1.45 * resist) + forces.waveFy + (forces.whirlpoolFy * resist) + (forces.windFy * resist);

      // Apply Compass-directed Capstan Haul Force
      if (!cap.snapped && (cap.haulDrive > 0 || b.boostTimer > 0)) {
        const eff = (i === activeIdx)
          ? CC.Compass.getEfficiency()
          : (CC.Compass.state.calibrated ? 0.92 : 0.68);
        // Hot expansion causes slight chain slack sluggishness
        const slackFactor = tempVal > 0.3 ? 0.84 : 1.0;
        const boostMult = b.boostTimer > 0 ? 1.65 : 1.0;
        const driveAmt = b.boostTimer > 0 ? Math.max(0.85, cap.haulDrive) : cap.haulDrive;
        const thrust = 195 * eff * slackFactor * boostMult * driveAmt;
        const hRad = CC.Utils.degToCompassRad(cap.headingDeg);
        ax += Math.cos(hRad) * thrust;
        ay += Math.sin(hRad) * thrust;
        if (b.boostTimer > 0 && Math.random() < 0.65) {
          CC.Particles.emitSpark(b.x - Math.cos(hRad) * 18, b.y - Math.sin(hRad) * 18, '#3be8d8', 2);
        }
      } else if (!cap.snapped && cap.haulDrive < 0) {
        // Braking / paying out dampens velocity
        b.vx *= Math.pow(0.28, dt);
        b.vy *= Math.pow(0.28, dt);
      }

      // Anchor Lock spring tether constraint
      if (cap.anchored && !cap.snapped) {
        const maxDist = cap.baseTetherPx * cap.chainLength * tempFactor;
        const dx = b.x - cap.anchorX;
        const dy = b.y - cap.anchorY;
        const dist = Math.hypot(dx, dy);
        if (dist > maxDist * 0.72 && dist > 1) {
          const stretch = dist - maxDist * 0.72;
          const pull = Math.min(480, stretch * 9.5);
          ax -= (dx / dist) * pull;
          ay -= (dy / dist) * pull;
        }
        // Extra sea-anchor hydrodynamic damping
        b.vx *= Math.pow(0.45, dt);
        b.vy *= Math.pow(0.45, dt);
      }

      // Integrate velocity & water drag
      b.vx += ax * dt;
      b.vy += ay * dt;
      const drag = Math.pow(0.22, dt);
      b.vx *= drag;
      b.vy *= drag;

      const speed = Math.hypot(b.vx, b.vy);
      const maxSpeed = b.boostTimer > 0 ? 245 : 165;
      if (speed > maxSpeed) {
        b.vx = (b.vx / speed) * maxSpeed;
        b.vy = (b.vy / speed) * maxSpeed;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Smooth hull orientation toward velocity or heading
      if (speed > 8) {
        const targetAngle = Math.atan2(b.vy, b.vx);
        let diff = targetAngle - b.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.angle += diff * Math.min(1, dt * 4.5);
        if (Math.random() < 0.35) CC.Particles.emitWake(b.x, b.y, b.angle, speed);
      }

      // World margins (keep barges inside navigable sea channel)
      const marginX = 36;
      const marginY = 36;
      if (b.x < marginX) { b.x = marginX; b.vx = Math.abs(b.vx) * 0.4; }
      if (b.x > W - marginX) { b.x = W - marginX; b.vx = -Math.abs(b.vx) * 0.4; }
      if (b.y < marginY) { b.y = marginY; b.vy = Math.abs(b.vy) * 0.4; }
      if (b.y > H - marginY) { b.y = H - marginY; b.vy = -Math.abs(b.vy) * 0.4; }

      // Obstacle collisions (Islands, Rocks, Reefs)
      for (const obs of allObstacles) {
        const dx = b.x - obs.x;
        const dy = b.y - obs.y;
        const minD = b.radius + obs.r;
        const d = Math.hypot(dx, dy);
        if (d < minD && d > 0.01) {
          const nx = dx / d;
          const ny = dy / d;
          b.x = obs.x + nx * (minD + 1);
          b.y = obs.y + ny * (minD + 1);
          const impact = Math.hypot(b.vx, b.vy);
          b.vx = nx * Math.max(25, impact * 0.45);
          b.vy = ny * Math.max(25, impact * 0.45);
          if (b.collisionCooldown <= 0) {
            const dmg = Math.max(6, Math.min(22, impact * 0.16));
            b.hull = Math.max(0, b.hull - dmg);
            b.collisionCooldown = 0.65;
            CC.Particles.emitSplash(b.x - nx * b.radius, b.y - ny * b.radius, 10, '#c8f7ff');
            CC.Audio.playAnchorClank(true);
            if (onEvent) onEvent('obstacle_hit', { barge: b, dmg });
          }
        }
      }

      // Whirlpool core hazard check
      for (const w of CC.Ocean.state.whirlpools) {
        const d = CC.Utils.dist(b.x, b.y, w.x, w.y);
        if (d < 26) {
          b.hull = Math.max(0, b.hull - dt * 16);
          if (b.collisionCooldown <= 0) {
            b.collisionCooldown = 0.7;
            if (onEvent) onEvent('whirlpool_core', { barge: b });
          }
        }
      }

      // Update Capstan & Chain tension
      const capRes = CC.Capstan.updateCapstan(i, dt, b, forces, tempVal, i === activeIdx);
      if (capRes.snappedNow && onEvent) {
        onEvent('chain_snap', { barge: b });
      }

      // Collectible Ocean Boosters & Gadgets
      for (const pk of CC.Ocean.state.pickups) {
        if (pk.collected) continue;
        if (CC.Utils.dist(b.x, b.y, pk.x, pk.y) <= b.radius + 20) {
          pk.collected = true;
          CC.Particles.emitSpark(pk.x, pk.y, '#ffe49e', 18);
          CC.Audio.playPickupChime();
          if (onEvent) onEvent('pickup_collected', { barge: b, pickup: pk });
        }
      }

      // Harbor arrival check
      const targetHarbor = harbors.find(h => h.id === b.targetHarborId);
      if (targetHarbor) {
        const hd = CC.Utils.dist(b.x, b.y, targetHarbor.x, targetHarbor.y);
        if (hd <= targetHarbor.radius) {
          b.dockProgress += dt;
          // Gentle magnetic dock pull
          b.x = CC.Utils.lerp(b.x, targetHarbor.x, dt * 2.2);
          b.y = CC.Utils.lerp(b.y, targetHarbor.y, dt * 2.2);
          if (b.dockProgress >= 0.65) {
            b.docked = true;
            cap.anchored = true;
            cap.haulDrive = 0;
            CC.Particles.emitSpark(targetHarbor.x, targetHarbor.y, '#ffe49e', 22);
            CC.Audio.playDockChime();
            if (onEvent) onEvent('barge_docked', { barge: b, harbor: targetHarbor });
          }
        } else {
          b.dockProgress = Math.max(0, b.dockProgress - dt * 2);
        }
      }
    }

    // Barge-to-barge collisions (Levels 2, 3, 4)
    for (let i = 0; i < barges.length; i++) {
      for (let j = i + 1; j < barges.length; j++) {
        const a = barges[i];
        const b = barges[j];
        if (a.docked || b.docked) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = a.radius + b.radius + 2;
        if (d < minD && d > 0.01) {
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (minD - d) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          a.vx -= nx * 38;
          a.vy -= ny * 38;
          b.vx += nx * 38;
          b.vy += ny * 38;
          if (a.collisionCooldown <= 0 && b.collisionCooldown <= 0) {
            a.hull = Math.max(0, a.hull - 12);
            b.hull = Math.max(0, b.hull - 12);
            a.collisionCooldown = 0.8;
            b.collisionCooldown = 0.8;
            CC.Particles.emitSplash((a.x + b.x) / 2, (a.y + b.y) / 2, 14, '#ffe49e');
            CC.Audio.playAnchorClank(true);
            if (onEvent) onEvent('barge_collision', { a, b });
          }
        }
      }
    }
  }

  return { createBarge, stepBarges };
})();
