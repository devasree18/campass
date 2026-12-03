/**
 * @module CC.Engine
 * Main requestAnimationFrame game loop, scoring, keyboard shortcuts, and Level 4 Grand Compass puzzle.
 */
window.CC = window.CC || {};

CC.Engine = (() => {
  let running = false;
  let paused = false;
  let rafId = null;
  let lastTs = 0;

  let currentLevelCfg = null;
  let barges = [];
  let timeRemaining = 180;
  let elapsed = 0;
  let score = 0;
  let scorePenalties = 0;
  let calibrationAwarded = false;
  let finalPuzzleActive = false;
  let finalPuzzleSolved = false;
  let tutStage = 0;
  let gadgets = { boostCharges: 1, stabCharges: 1 };

  const keys = {};

  // Grand Compass Puzzle state
  let ringAngles = [45, 135, 225, 315];
  const ringTargets = [0, 90, 180, 270];

  function startLevel(levelId) {
    const cfg = CC.Levels.find(l => l.id === levelId) || CC.Levels[0];
    currentLevelCfg = cfg;
    elapsed = 0;
    timeRemaining = cfg.timeLimit;
    score = 1000;
    scorePenalties = 0;
    calibrationAwarded = false;
    finalPuzzleActive = false;
    finalPuzzleSolved = false;
    tutStage = 0;
    paused = false;
    gadgets = { boostCharges: 1, stabCharges: 1 };

    CC.Particles.clear();
    CC.Ocean.initLevel(cfg);
    CC.Compass.initLevel(cfg);

    barges = cfg.barges.map((b, i) => CC.Physics.createBarge(b, i));
    CC.Capstan.initForBarges(barges);

    // Sync initial target bearing
    updateActiveTargetBearing();

    CC.HUD.initLevel(cfg, barges);
    document.getElementById('overlay-pause').classList.add('hidden');
    document.getElementById('overlay-result').classList.add('hidden');
    document.getElementById('overlay-grand-puzzle').classList.add('hidden');

    if (cfg.tutorials && cfg.tutorials.length > 0) {
      CC.HUD.showToast(`${cfg.roman}: ${cfg.title}`, cfg.tutorials[0].text);
    } else {
      CC.HUD.hideToast();
    }

    running = true;
    lastTs = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
  }

  function togglePause(forceState = null) {
    if (!running || finalPuzzleActive) return;
    paused = forceState !== null ? forceState : !paused;
    document.getElementById('overlay-pause').classList.toggle('hidden', !paused);
    if (!paused) lastTs = performance.now();
  }

  function selectBarge(idx) {
    if (idx < 0 || idx >= barges.length) return;
    CC.Capstan.setActiveIndex(idx);
    updateActiveTargetBearing();
    CC.HUD.renderBargePills(barges, idx);
  }

  function updateActiveTargetBearing() {
    const idx = CC.Capstan.getActiveIndex();
    const b = barges[idx];
    if (!b || !currentLevelCfg) return;
    const hb = currentLevelCfg.harbors.find(h => h.id === b.targetHarborId);
    if (hb) {
      CC.Compass.updateTargetBearing(b.x, b.y, hb.x, hb.y);
    }
  }

  function handleCalibrate() {
    if (!running || paused) return;
    const wasCalibrated = CC.Compass.state.calibrated;
    const res = CC.Compass.calibrate();
    if (res.success) {
      if (!calibrationAwarded) {
        score += 200;
        calibrationAwarded = true;
      }
      // If pressed while already calibrated (or in Level 1), gently align heading to target bearing as a recalibration reset
      const diff = Math.abs(CC.Utils.angleDiffDeg(CC.Compass.state.selectedHeadingDeg, CC.Compass.state.targetBearingDeg));
      if (wasCalibrated || (currentLevelCfg.id === 1 && diff > 28)) {
        CC.Compass.setHeading(CC.Compass.state.targetBearingDeg);
      }

      if (currentLevelCfg.id === 1 && tutStage === 0) {
        tutStage = 1;
        CC.HUD.showToast('COMPASS CALIBRATED', currentLevelCfg.tutorials[1].text);
      } else {
        CC.HUD.showToast('COMPASS CALIBRATED', 'True maritime azimuth locked! Steer with A/D or mouse drag, and haul with W / E.');
      }
    } else {
      CC.HUD.showToast('MAGNETIC SURGE', res.reason);
    }
  }

  function toggleActiveAnchor() {
    if (!running || paused || finalPuzzleActive) return;
    const idx = CC.Capstan.getActiveIndex();
    CC.Capstan.toggleAnchor(idx, barges[idx]);
  }

  function activateBoost() {
    if (!running || paused || finalPuzzleActive) return;
    const idx = CC.Capstan.getActiveIndex();
    const b = barges[idx];
    if (!b || b.docked || b.boostTimer > 0 || gadgets.boostCharges <= 0) return;
    gadgets.boostCharges -= 1;
    b.boostTimer = 5.5;
    if (CC.Capstan.getActive()?.anchored) {
      CC.Capstan.toggleAnchor(idx, b);
    }
    CC.Audio.playBoostEngage();
    CC.Particles.emitSpark(b.x, b.y, '#3be8d8', 18);
    CC.HUD.showToast('STEAM-JET ENGAGED', `${b.name} surges forward at 1.65x thrust with 55% drift resistance!`);
  }

  function activateStabilizer() {
    if (!running || paused || finalPuzzleActive) return;
    const idx = CC.Capstan.getActiveIndex();
    const b = barges[idx];
    const cap = CC.Capstan.getAll()[idx];
    if (!b || b.docked || gadgets.stabCharges <= 0) return;
    gadgets.stabCharges -= 1;
    b.stabilizerTimer = 6.5;
    b.hull = Math.min(100, b.hull + 15);
    if (cap) {
      cap.tension = Math.max(8, cap.tension - 50);
      cap.overloadTimer = 0;
    }
    CC.Compass.state.interference = 0;
    CC.Compass.state.calibrated = true;
    CC.Audio.playCalibrateSuccess();
    CC.Particles.emitSpark(b.x, b.y, '#ffd569', 18);
    CC.HUD.showToast('AETHER STABILIZER', 'Chain tension vented, +15% hull repaired, and magnetic shield active for 6.5s!');
  }

  function handleCanvasClick(wx, wy) {
    if (!running || paused || finalPuzzleActive) return;
    // Check if user clicked on a barge to switch control
    for (let i = 0; i < barges.length; i++) {
      if (CC.Utils.dist(wx, wy, barges[i].x, barges[i].y) <= 36) {
        selectBarge(i);
        return;
      }
    }
    // Otherwise aim active compass toward clicked water/marker point
    const b = barges[CC.Capstan.getActiveIndex()];
    if (b && !b.docked) {
      const deg = CC.Utils.radToCompassDeg(Math.atan2(wy - b.y, wx - b.x));
      CC.Compass.setHeading(deg);
    }
  }

  function handlePhysicsEvent(type, payload) {
    if (type === 'obstacle_hit') {
      scorePenalties += 45;
      score = Math.max(0, score - 45);
      if (payload.barge.hull <= 0) {
        triggerLoss('Barge Hull Destroyed', `${payload.barge.name} suffered critical hull damage on the reefs.`);
      }
    } else if (type === 'whirlpool_core') {
      scorePenalties += 35;
      score = Math.max(0, score - 35);
      if (payload.barge.hull <= 0) {
        triggerLoss('Swallowed by Whirlpool', `${payload.barge.name} was torn apart inside a vortex core.`);
      }
    } else if (type === 'barge_collision') {
      scorePenalties += 80;
      score = Math.max(0, score - 80);
      CC.HUD.showToast('COLLISION ALERT', 'Barges collided! Use Anchor Lock (Space) to space your crossings.');
      if (payload.a.hull <= 0 || payload.b.hull <= 0) {
        triggerLoss('Catastrophic Collision', 'A cargo barge sank following a collision.');
      }
    } else if (type === 'chain_snap') {
      scorePenalties += 150;
      triggerLoss('Anchor Chain Snapped', `${payload.barge.name}'s chain overloaded! Pay out slack (Q) during cold contractions or heavy currents.`);
    } else if (type === 'pickup_collected') {
      const pk = payload.pickup;
      const b = payload.barge;
      if (pk.kind === 'jet') {
        gadgets.boostCharges += 1;
        score += 120;
        CC.HUD.showToast('BOOSTER COLLECTED', 'Hydro-Jet Buoy (+1 Steam-Jet [F] charge, +120 pts)!');
      } else if (pk.kind === 'stabilizer') {
        gadgets.stabCharges += 1;
        b.hull = Math.min(100, b.hull + 20);
        const cap = CC.Capstan.getAll()[b.id];
        if (cap) cap.tension = Math.max(8, cap.tension * 0.4);
        score += 120;
        CC.HUD.showToast('STABILIZER COLLECTED', 'Chain Stabilizer (+1 Stabilizer [G] charge, +20% hull, tension eased)!');
      } else if (pk.kind === 'gyro') {
        CC.Compass.state.interference = 0;
        CC.Compass.state.calibrated = true;
        b.stabilizerTimer = Math.max(b.stabilizerTimer, 8.0);
        score += 150;
        CC.HUD.showToast('AETHER GYRO-LOCK', 'Magnetic interference cleared and compass locked (+150 pts)!');
      } else if (pk.kind === 'wind') {
        timeRemaining += 18;
        score += 100;
        CC.HUD.showToast('CHRONOS BUOY', '+18s mission time & +100 pts!');
      }
    } else if (type === 'barge_docked') {
      score += 450;
      CC.HUD.renderBargePills(barges, CC.Capstan.getActiveIndex());

      // Auto-select next undocked barge
      const nextIdx = barges.findIndex(x => !x.docked);
      if (nextIdx !== -1) {
        selectBarge(nextIdx);
        CC.HUD.showToast('HARBOR DOCKED', `${payload.barge.name} anchored safely! Switching command to ${barges[nextIdx].name}.`);
      } else {
        // All barges delivered!
        if (currentLevelCfg.hasFinalPuzzle && !finalPuzzleSolved) {
          openGrandCompassPuzzle();
        } else {
          triggerWin();
        }
      }
    }
  }

  function openGrandCompassPuzzle() {
    finalPuzzleActive = true;
    ringAngles = [45, 225, 90, 135];
    const ov = document.getElementById('overlay-grand-puzzle');
    ov.classList.remove('hidden');
    buildPuzzleControls();
    renderGrandPuzzle();
  }

  function buildPuzzleControls() {
    const container = document.getElementById('grand-puzzle-controls');
    const names = ['North Ring', 'East Ring', 'South Ring', 'West Ring'];
    container.innerHTML = '';
    names.forEach((name, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ring-btn';
      btn.id = `ring-btn-${idx}`;
      btn.textContent = `⟳ ${name}`;
      btn.addEventListener('click', () => rotatePuzzleRing(idx));
      container.appendChild(btn);
    });
  }

  function rotatePuzzleRing(idx) {
    if (!finalPuzzleActive || finalPuzzleSolved) return;
    ringAngles[idx] = (ringAngles[idx] + 45) % 360;
    CC.Audio.playCapstanRatchet(true);
    renderGrandPuzzle();

    const alignedCount = ringAngles.filter((a, i) => a === ringTargets[i]).length;
    document.getElementById('grand-puzzle-status').textContent = `Align all 4 rings (${alignedCount}/4 Resonating)`;
    ringAngles.forEach((a, i) => {
      const btn = document.getElementById(`ring-btn-${i}`);
      if (btn) btn.classList.toggle('aligned', a === ringTargets[i]);
    });

    if (alignedCount === 4) {
      finalPuzzleSolved = true;
      CC.Audio.playLevelComplete(true);
      CC.Ocean.setRestoredCalm();
      document.getElementById('grand-puzzle-status').textContent = '✦ GRAND COMPASS RESTORED! ✦';
      score += 800;
      setTimeout(() => {
        document.getElementById('overlay-grand-puzzle').classList.add('hidden');
        finalPuzzleActive = false;
        triggerWin();
      }, 1500);
    }
  }

  function renderGrandPuzzle() {
    const c = document.getElementById('grand-puzzle-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height, cx = w / 2, cy = h / 2;
    ctx.clearRect(0, 0, w, h);

    // Target cardinal beams
    const colors = ['#ff82a9', '#ffd569', '#3be8d8', '#a58bff'];
    const labels = ['N', 'E', 'S', 'W'];
    ringTargets.forEach((tDeg, i) => {
      const rad = CC.Utils.degToCompassRad(tDeg);
      ctx.strokeStyle = colors[i] + '88';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rad) * 155, cy + Math.sin(rad) * 155);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '700 14px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colors[i];
      ctx.fillText(labels[i], cx + Math.cos(rad) * 154, cy + Math.sin(rad) * 154);
    });

    // 4 Concentric rotating rings
    const radii = [128, 98, 68, 38];
    ringAngles.forEach((ang, i) => {
      const r = radii[i];
      const aligned = ang === ringTargets[i];
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = aligned ? '#38e59b' : colors[i];
      ctx.lineWidth = aligned ? 7 : 5;
      ctx.stroke();

      const rad = CC.Utils.degToCompassRad(ang);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r, 9, 0, Math.PI * 2);
      ctx.fillStyle = aligned ? '#ffffff' : colors[i];
      ctx.fill();
      ctx.strokeStyle = '#071b2c';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  function triggerWin() {
    running = false;
    const timeBonus = Math.round(timeRemaining * 4.5);
    const hullAvg = barges.reduce((acc, b) => acc + b.hull, 0) / barges.length;
    const hullBonus = Math.round(hullAvg * 4);
    const finalScore = Math.max(300, Math.round(score + timeBonus + hullBonus));

    let stars = 1;
    if (elapsed <= currentLevelCfg.parTime * 1.35 && scorePenalties < 150) stars = 2;
    if (elapsed <= currentLevelCfg.parTime && hullAvg >= 78 && scorePenalties < 90) stars = 3;

    CC.Storage.recordLevelWin(currentLevelCfg.id, finalScore, stars, elapsed);
    CC.Audio.playLevelComplete(currentLevelCfg.id === 4);

    // Launch mandatory Cinematic Level Transition!
    CC.Cinematic.start(currentLevelCfg, () => {
      showResultModal(true, finalScore, stars, timeBonus, hullBonus, hullAvg);
    });
  }

  function triggerLoss(title, reason) {
    running = false;
    CC.Audio.playWarning();
    showResultModal(false, Math.round(score), 0, 0, 0, 0, title, reason);
  }

  function showResultModal(won, finalScore, stars, timeBonus, hullBonus, hullAvg, lossTitle, lossReason) {
    const ov = document.getElementById('overlay-result');
    ov.classList.remove('hidden');

    document.getElementById('res-eyebrow').textContent = won ? `${currentLevelCfg.roman} COMPLETE` : `${currentLevelCfg.roman} FAILED`;
    document.getElementById('res-title').textContent = won
      ? (currentLevelCfg.id === 4 ? 'LEGENDARY GRAND NAVIGATOR' : 'TRIAL ACCOMPLISHED')
      : (lossTitle || 'MISSION FAILED');

    document.getElementById('res-stars').textContent = won ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆';
    const badgeEl = document.getElementById('res-badge');
    if (won) {
      badgeEl.classList.remove('hidden');
      badgeEl.textContent = `${CC.CONSTANTS.BADGES[currentLevelCfg.id].icon} ${currentLevelCfg.badge}`;
    } else {
      badgeEl.classList.add('hidden');
    }

    document.getElementById('res-reason').textContent = won
      ? `Completed in ${CC.Utils.formatTime(elapsed)} with ${Math.round(hullAvg)}% average hull integrity.`
      : lossReason;

    const bd = document.getElementById('res-breakdown');
    bd.innerHTML = won ? `
      <div class="bd-row"><span>Navigation &amp; Deliveries</span><strong>${Math.round(score)}</strong></div>
      <div class="bd-row"><span>Time Efficiency Bonus</span><strong>+${timeBonus}</strong></div>
      <div class="bd-row"><span>Hull Preservation Bonus</span><strong>+${hullBonus}</strong></div>
      <div class="bd-row"><span>Total Score</span><strong class="gold">${finalScore}</strong></div>
    ` : `
      <div class="bd-row"><span>Elapsed Time</span><strong>${CC.Utils.formatTime(elapsed)}</strong></div>
      <div class="bd-row"><span>Deliveries</span><strong>${barges.filter(b => b.docked).length} / ${barges.length}</strong></div>
    `;

    const nextBtn = document.getElementById('btn-res-next');
    if (won && currentLevelCfg.id < 4) {
      nextBtn.classList.remove('hidden');
      nextBtn.textContent = `Next: Trial ${currentLevelCfg.id + 1} →`;
    } else {
      nextBtn.classList.add('hidden');
    }
  }

  function processKeyboard(dt) {
    const activeIdx = CC.Capstan.getActiveIndex();
    const activeBarge = barges[activeIdx];
    const cap = CC.Capstan.getActive();
    if (!activeBarge || !cap || activeBarge.docked) return;

    // Rotate Compass Heading (A/D or Left/Right)
    const rotSpeed = 125 * dt;
    if (keys['KeyA'] || keys['ArrowLeft']) CC.Compass.rotateBy(-rotSpeed);
    if (keys['KeyD'] || keys['ArrowRight']) CC.Compass.rotateBy(rotSpeed);

    // Haul or Pay Out (W/S, Up/Down, Q/E)
    let drive = 0;
    if (keys['KeyW'] || keys['ArrowUp'] || keys['KeyE'] || uiHaulHeld) drive = 1;
    else if (keys['KeyS'] || keys['ArrowDown'] || keys['KeyQ'] || uiExtendHeld) drive = -1;

    if (currentLevelCfg.id === 1 && !CC.Compass.state.calibrated && drive > 0) {
      drive = 0.25;
    }

    CC.Capstan.setHaulDrive(activeIdx, drive);

    if (currentLevelCfg.id === 1 && tutStage === 1 && drive > 0.5) {
      tutStage = 2;
      CC.HUD.showToast('ANCHOR & TENSION CONTROL', currentLevelCfg.tutorials[2].text);
    }
  }

  let uiHaulHeld = false;
  let uiExtendHeld = false;
  function setUiDrive(mode) {
    uiHaulHeld = mode === 'haul';
    uiExtendHeld = mode === 'extend';
  }

  function loop(ts) {
    if (!running) return;
    const rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!paused && !finalPuzzleActive) {
      elapsed += dt;
      timeRemaining -= dt;

      if (timeRemaining <= 0) {
        timeRemaining = 0;
        triggerLoss('Time Expired', 'The ocean disturbance closed the sea lanes before all barges docked.');
        return;
      }

      processKeyboard(dt);

      const oceanEvt = CC.Ocean.update(dt);
      if (oceanEvt.lightning) CC.Audio.playThunder();
      if (oceanEvt.shifted) {
        if (currentLevelCfg.id === 2) {
          CC.HUD.showToast('TIDAL SHIFT', 'Twin currents have reversed phase! Adjust your compass heading.');
        } else if (currentLevelCfg.id === 4) {
          CC.HUD.showToast('GRAND COMPASS COLLAPSE', `Global ocean current shifted to: ${CC.Ocean.getGrandCollapseName()}`);
        }
        CC.Audio.playWarning();
      }

      CC.Compass.update(dt, CC.Ocean.state.time);
      updateActiveTargetBearing();

      CC.Physics.stepBarges(barges, currentLevelCfg.harbors, dt, CC.Capstan.getActiveIndex(), handlePhysicsEvent);
      CC.Particles.update(dt);

      // Ambience audio modulation
      const activeIdx = CC.Capstan.getActiveIndex();
      const b = barges[activeIdx];
      const f = b ? CC.Ocean.sampleForcesAt(b.x, b.y) : { whirlpoolDanger: 0 };
      CC.Audio.updateAmbience(CC.Ocean.state.waveAmplitude, CC.Ocean.state.stormIntensity, f.whirlpoolDanger);
    }

    // Resize & Render main game canvas
    const canvas = document.getElementById('game-canvas');
    if (canvas) {
      if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
      CC.Renderer.renderWorld(canvas, currentLevelCfg, barges, CC.Capstan.getActiveIndex());
    }

    CC.HUD.update(currentLevelCfg, barges, CC.Capstan.getActiveIndex(), timeRemaining, score, gadgets);

    if (running) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function onKeyDown(e) {
    keys[e.code] = true;

    if (CC.Cinematic.isActive() && (e.code === 'Space' || e.code === 'Escape')) {
      e.preventDefault();
      CC.Cinematic.finish();
      return;
    }

    if (!running) return;

    if (e.code === 'Space') {
      e.preventDefault();
      toggleActiveAnchor();
    } else if (e.code === 'KeyR') {
      handleCalibrate();
    } else if (e.code === 'KeyF') {
      activateBoost();
    } else if (e.code === 'KeyG') {
      activateStabilizer();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      togglePause();
    } else if (e.code === 'Tab') {
      e.preventDefault();
      selectBarge((CC.Capstan.getActiveIndex() + 1) % barges.length);
    } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
      const idx = Number(e.code.replace('Digit', '')) - 1;
      if (finalPuzzleActive && idx < 4) rotatePuzzleRing(idx);
      else selectBarge(idx);
    }
  }

  function onKeyUp(e) {
    keys[e.code] = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return {
    startLevel,
    stop,
    togglePause,
    selectBarge,
    handleCalibrate,
    toggleActiveAnchor,
    activateBoost,
    activateStabilizer,
    handleCanvasClick,
    setUiDrive,
    getGadgets: () => ({ ...gadgets }),
    getBarges: () => barges,
    getCurrentLevelId: () => currentLevelCfg?.id || 1,
    isRunning: () => running
  };
})();
