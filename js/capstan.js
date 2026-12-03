/**
 * @module CC.Capstan
 * Mechanical capstan and anchor-chain simulation handling tension, temperature stress, and overload snap.
 */
window.CC = window.CC || {};

CC.Capstan = (() => {
  let capstans = [];
  let activeIndex = 0;

  function initForBarges(barges) {
    capstans = barges.map((b, idx) => ({
      id: idx,
      label: `Capstan ${['I', 'II', 'III', 'IV'][idx] || idx + 1}`,
      wheelAngle: 0,
      rpm: 0,
      chainLength: 1.0, // 0.45 to 1.45
      baseTetherPx: 95,
      anchored: false,
      anchorX: b.x,
      anchorY: b.y,
      tension: 12,
      overloadTimer: 0,
      snapped: false,
      haulDrive: 0, // -1 (pay out), 0, +1 (haul)
      headingDeg: b.initialHeadingDeg !== undefined ? b.initialHeadingDeg : CC.Compass.state.selectedHeadingDeg
    }));
    activeIndex = 0;
  }

  function getActive() {
    return capstans[activeIndex] || capstans[0];
  }

  function getAll() {
    return capstans;
  }

  function getActiveIndex() {
    return activeIndex;
  }

  function setActiveIndex(idx) {
    if (idx >= 0 && idx < capstans.length) {
      activeIndex = idx;
      // Sync compass dial to this capstan's remembered heading
      CC.Compass.setHeading(capstans[idx].headingDeg);
    }
  }

  function toggleAnchor(idx = activeIndex, barge = null) {
    const cap = capstans[idx];
    if (!cap || cap.snapped) return;
    cap.anchored = !cap.anchored;
    if (cap.anchored && barge) {
      cap.anchorX = barge.x;
      cap.anchorY = barge.y;
    }
    CC.Audio.playAnchorClank(cap.anchored);
    return cap.anchored;
  }

  function adjustChain(idx, deltaLength, playSound = true) {
    const cap = capstans[idx];
    if (!cap || cap.snapped) return;
    cap.chainLength = CC.Utils.clamp(cap.chainLength + deltaLength, 0.45, 1.45);
    cap.wheelAngle += deltaLength * 18;
    if (playSound) {
      CC.Audio.playCapstanRatchet(deltaLength < 0);
    }
  }

  function setHaulDrive(idx, drive) {
    const cap = capstans[idx];
    if (cap) cap.haulDrive = drive;
  }

  function updateCapstan(idx, dt, barge, forces, tempValue, isActive) {
    const cap = capstans[idx];
    if (!cap || cap.snapped) return { snappedNow: false };

    if (isActive) {
      cap.headingDeg = CC.Compass.state.selectedHeadingDeg;
    }

    // Rotate wheel when hauling or paying out
    if (Math.abs(cap.haulDrive) > 0.05) {
      cap.wheelAngle += cap.haulDrive * dt * 5.2;
      cap.rpm = CC.Utils.lerp(cap.rpm, cap.haulDrive, dt * 8);
      if (cap.haulDrive > 0) {
        // Hauling contracts slack slightly while pulling forward
        cap.chainLength = CC.Utils.clamp(cap.chainLength - dt * 0.06, 0.48, 1.45);
      } else {
        cap.chainLength = CC.Utils.clamp(cap.chainLength + dt * 0.14, 0.48, 1.45);
      }
      if (isActive) CC.Audio.playCapstanRatchet(cap.haulDrive > 0);
    } else {
      cap.rpm = CC.Utils.lerp(cap.rpm, 0, dt * 6);
    }

    // Calculate physical tension from multiple real gameplay sources
    let targetTension = 10;

    // 1. Temperature contraction / expansion effect
    if (tempValue < 0) {
      // Cold contracts the metal chain, raising tension unless chain is paid out > 1.05
      const coldStress = Math.abs(tempValue) * 34 * CC.Utils.clamp(1.3 - cap.chainLength, 0.25, 1.2);
      targetTension += coldStress;
    } else if (tempValue > 0) {
      // Hot expands chain (lowers baseline tension, increases slack)
      targetTension -= tempValue * 6;
    }

    // 2. Hauling against strong currents / whirlpool / uncalibrated heading
    const speed = Math.hypot(barge.vx, barge.vy);
    const currentMag = Math.hypot(forces.currentVx, forces.currentVy);
    if (cap.haulDrive > 0) {
      const headingRad = CC.Utils.degToCompassRad(cap.headingDeg);
      const hx = Math.cos(headingRad);
      const hy = Math.sin(headingRad);
      // Dot product with current (negative means fighting against current)
      const align = currentMag > 1 ? (hx * forces.currentVx + hy * forces.currentVy) / currentMag : 0;
      const opposeFactor = align < 0 ? Math.abs(align) * (currentMag / 55) : 0;
      targetTension += 22 + opposeFactor * 36 + (CC.Compass.state.calibrated ? 0 : 12);
    }

    // 3. Anchor tether stretch tension
    if (cap.anchored) {
      const tempFactor = CC.Ocean.getChainTempFactor();
      const maxDist = cap.baseTetherPx * cap.chainLength * tempFactor;
      const dist = CC.Utils.dist(barge.x, barge.y, cap.anchorX, cap.anchorY);
      const ratio = dist / Math.max(20, maxDist);
      if (ratio > 0.65) {
        targetTension += (ratio - 0.65) * 85;
      }
    }

    // 4. Whirlpool & storm load
    targetTension += forces.whirlpoolDanger * 46;
    targetTension += Math.hypot(forces.windFx, forces.windFy) * 0.22;

    // Paying out chain relieves tension quickly
    if (cap.haulDrive < 0) {
      targetTension *= 0.62;
    }

    // Active Aether Stabilizer gadget shields chain from spikes & overload
    if (barge.stabilizerTimer > 0) {
      targetTension = Math.min(targetTension * 0.5, 42);
    }

    targetTension = CC.Utils.clamp(targetTension, 4, 100);
    cap.tension = CC.Utils.lerp(cap.tension, targetTension, dt * 3.8);

    // Overload check
    let snappedNow = false;
    if (cap.tension >= 94 && !barge.docked) {
      cap.overloadTimer += dt;
      if (isActive) CC.Audio.playWarning();
      if (cap.overloadTimer >= 2.2) {
        cap.snapped = true;
        snappedNow = true;
        CC.Audio.playChainSnap();
        CC.Particles.emitSpark(barge.x, barge.y, '#ff5666', 24);
      }
    } else {
      cap.overloadTimer = Math.max(0, cap.overloadTimer - dt * 1.5);
    }

    return { snappedNow, speed };
  }

  function renderWidget(canvas) {
    if (!canvas) return;
    const cap = getActive();
    if (!cap) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.42;

    ctx.clearRect(0, 0, w, h);

    // Tension halo
    const tRatio = cap.tension / 100;
    const ringColor = tRatio > 0.8 ? '#ff5666' : tRatio > 0.58 ? '#ffb03a' : '#3be8d8';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.04, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * tRatio);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Drum body
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(cap.wheelAngle);

    const drumGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, r * 0.88);
    drumGrad.addColorStop(0, '#ffe39c');
    drumGrad.addColorStop(0.6, '#b8822d');
    drumGrad.addColorStop(1, '#54350b');

    // 6 capstan handles/spokes
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
      ctx.strokeStyle = '#d9a44a';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fff0c2';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = drumGrad;
    ctx.fill();
    ctx.strokeStyle = '#1b2c3b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Center lock indicator
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = cap.anchored ? '#ffd569' : '#10354d';
    ctx.fill();
    ctx.restore();
  }

  return {
    initForBarges,
    getActive,
    getAll,
    getActiveIndex,
    setActiveIndex,
    toggleAnchor,
    adjustChain,
    setHaulDrive,
    updateCapstan,
    renderWidget
  };
})();
