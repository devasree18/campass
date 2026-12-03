/**
 * @module CC.Compass
 * Interactive 360-degree Azimuth Compass with calibration, target bearing, and magnetic interference.
 */
window.CC = window.CC || {};

CC.Compass = (() => {
  const state = {
    selectedHeadingDeg: 90,
    displayedNeedleDeg: 90,
    targetBearingDeg: 90,
    calibrated: false,
    calibrationPulse: 0,
    interference: 0, // 0 to 1
    interferenceTimer: 0,
    interferenceActive: false,
    magneticEnabled: false,
    magPeriod: 18,
    requiresInitialCalibration: true
  };

  function initLevel(cfg) {
    state.selectedHeadingDeg = cfg.initialHeadingDeg !== undefined ? cfg.initialHeadingDeg : 0;
    state.displayedNeedleDeg = state.selectedHeadingDeg;
    state.targetBearingDeg = 90;
    state.requiresInitialCalibration = cfg.requiresCalibration !== false;
    state.calibrated = !state.requiresInitialCalibration;
    state.calibrationPulse = 0;
    state.interference = 0;
    state.interferenceTimer = 4;
    state.interferenceActive = false;
    state.magneticEnabled = Boolean(cfg.ocean?.storm?.magStormPeriod);
    state.magPeriod = cfg.ocean?.storm?.magStormPeriod || 18;
  }

  function rotateBy(deltaDeg) {
    state.selectedHeadingDeg = CC.Utils.normDeg(state.selectedHeadingDeg + deltaDeg);
  }

  function setHeading(deg) {
    state.selectedHeadingDeg = CC.Utils.normDeg(deg);
  }

  function updateTargetBearing(fromX, fromY, toX, toY) {
    const rad = Math.atan2(toY - fromY, toX - fromX);
    state.targetBearingDeg = CC.Utils.radToCompassDeg(rad);
  }

  function calibrate() {
    // If severe magnetic surge is peaking (>0.72), partial stabilization reduces interference
    if (state.interference > 0.72) {
      state.interference = Math.max(0.25, state.interference - 0.35);
      state.calibrated = false;
      return { success: false, reason: 'Magnetic surge too intense! Stabilizing...' };
    }
    state.calibrated = true;
    state.interference = Math.max(0, state.interference - 0.55);
    state.calibrationPulse = 1.0;
    CC.Audio.playCalibrateSuccess();
    return { success: true };
  }

  function update(dt, time) {
    if (state.calibrationPulse > 0) {
      state.calibrationPulse = Math.max(0, state.calibrationPulse - dt * 1.4);
    }

    if (state.magneticEnabled && !CC.Ocean.state.restoredCalm) {
      const wave = 0.5 + 0.5 * Math.sin((time / state.magPeriod) * Math.PI * 2 - 0.8);
      // Periodic magnetic spikes
      const spike = wave > 0.62 ? (wave - 0.62) / 0.38 : 0;
      state.interference = CC.Utils.lerp(state.interference, spike, dt * 1.8);
      state.interferenceActive = state.interference > 0.32;

      if (state.interference > 0.66 && state.calibrated) {
        state.calibrated = false;
        CC.Audio.playWarning();
      }
    } else {
      state.interference = Math.max(0, state.interference - dt * 0.8);
      state.interferenceActive = false;
    }

    // Needle wobble under magnetic interference
    const wobble = state.interference > 0.1
      ? (Math.sin(time * 9.5) * 34 + Math.cos(time * 14.3) * 20) * state.interference
      : 0;
    const targetDisplay = CC.Utils.normDeg(state.selectedHeadingDeg + wobble);
    const diff = CC.Utils.angleDiffDeg(state.displayedNeedleDeg, targetDisplay);
    state.displayedNeedleDeg = CC.Utils.normDeg(state.displayedNeedleDeg + diff * Math.min(1, dt * 12));
  }

  function getEfficiency() {
    if (!state.calibrated) return 0.62;
    const diff = Math.abs(CC.Utils.angleDiffDeg(state.selectedHeadingDeg, state.targetBearingDeg));
    // Aligned closely gives boost, moderate crabbing still good, completely backwards penalized
    if (diff <= 35) return 1.15;
    if (diff <= 75) return 0.96;
    if (diff <= 115) return 0.82;
    return 0.7;
  }

  function renderWidget(canvas, currentVx, currentVy) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.45;

    ctx.clearRect(0, 0, w, h);

    // Outer brass bezel
    const rimGrad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 1.08);
    rimGrad.addColorStop(0, '#ffe6a3');
    rimGrad.addColorStop(0.55, '#c69139');
    rimGrad.addColorStop(1, '#4c300a');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.05, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    // Inner ocean dial
    const dialGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r * 0.94);
    dialGrad.addColorStop(0, '#104468');
    dialGrad.addColorStop(0.75, '#072238');
    dialGrad.addColorStop(1, '#03111f');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.93, 0, Math.PI * 2);
    ctx.fillStyle = dialGrad;
    ctx.fill();

    // Calibration glow ring
    if (state.calibrated) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.87, 0, Math.PI * 2);
      ctx.strokeStyle = state.calibrationPulse > 0
        ? `rgba(255, 228, 158, ${0.5 + state.calibrationPulse * 0.5})`
        : 'rgba(56, 229, 155, 0.48)';
      ctx.lineWidth = 2.5 + state.calibrationPulse * 3;
      ctx.stroke();
    }

    // Degree ticks
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = CC.Utils.degToCompassRad(deg);
      const major = deg % 45 === 0;
      const r1 = r * (major ? 0.74 : 0.81);
      const r2 = r * 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
      ctx.lineTo(cx + Math.cos(rad) * r2, cy + Math.sin(rad) * r2);
      ctx.strokeStyle = major ? 'rgba(255, 224, 140, 0.85)' : 'rgba(137, 214, 211, 0.38)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.stroke();
    }

    // Cardinal labels
    ctx.font = '700 12px Cinzel, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cardinals = [
      { label: 'N', deg: 0, color: '#ffe49e' },
      { label: 'E', deg: 90, color: '#8de2de' },
      { label: 'S', deg: 180, color: '#8de2de' },
      { label: 'W', deg: 270, color: '#8de2de' }
    ];
    for (const c of cardinals) {
      const rad = CC.Utils.degToCompassRad(c.deg);
      ctx.fillStyle = c.color;
      ctx.fillText(c.label, cx + Math.cos(rad) * r * 0.62, cy + Math.sin(rad) * r * 0.62);
    }

    // Current vector hint arc inside dial
    const cMag = Math.hypot(currentVx, currentVy);
    if (cMag > 4) {
      const cRad = Math.atan2(currentVy, currentVx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(cRad);
      ctx.strokeStyle = 'rgba(59, 232, 216, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.48, 0);
      ctx.lineTo(r * 0.38, -5);
      ctx.moveTo(r * 0.48, 0);
      ctx.lineTo(r * 0.38, 5);
      ctx.stroke();
      ctx.restore();
    }

    // Target bearing marker (golden diamond on outer ring)
    if (state.interference < 0.72) {
      const tRad = CC.Utils.degToCompassRad(state.targetBearingDeg);
      const tx = cx + Math.cos(tRad) * r * 0.86;
      const ty = cy + Math.sin(tRad) * r * 0.86;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(tRad);
      ctx.fillStyle = '#ffd569';
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-7, 0);
      ctx.lineTo(0, -5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Magnetic distortion arcs
    if (state.interference > 0.2) {
      ctx.save();
      ctx.strokeStyle = `rgba(218, 108, 255, ${state.interference * 0.75})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = r * (0.3 + Math.random() * 0.55);
        ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        ctx.lineTo(cx + Math.cos(a + 0.35) * (rr + 8), cy + Math.sin(a + 0.35) * (rr + 8));
      }
      ctx.stroke();
      ctx.restore();
    }

    // Selected true heading ghostly guide line
    const selRad = CC.Utils.degToCompassRad(state.selectedHeadingDeg);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(selRad) * r * 0.78, cy + Math.sin(selRad) * r * 0.78);
    ctx.strokeStyle = 'rgba(255, 228, 158, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating Azimuth Needle (affected by magnetic wobble)
    const nRad = CC.Utils.degToCompassRad(state.displayedNeedleDeg);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nRad + Math.PI / 2);

    // North/Heading gold tip
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.76);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, -10);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fillStyle = state.interferenceActive ? '#ff79c6' : '#ffcf5c';
    ctx.fill();

    // South teal tail
    ctx.beginPath();
    ctx.moveTo(0, r * 0.65);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fillStyle = '#24b7be';
    ctx.fill();

    // Center brass cap
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#e8b44c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = state.calibrated ? '#38e59b' : '#ff9b42';
    ctx.fill();

    ctx.restore();
  }

  return {
    state,
    initLevel,
    rotateBy,
    setHeading,
    updateTargetBearing,
    calibrate,
    update,
    getEfficiency,
    renderWidget
  };
})();
