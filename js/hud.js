/**
 * @module CC.HUD
 * Manages real-time DOM telemetry, compass/capstan widget updates, warnings, and gadget states.
 */
window.CC = window.CC || {};

CC.HUD = (() => {
  const els = {};

  function cache() {
    els.levelTag = document.getElementById('hud-level-tag');
    els.levelName = document.getElementById('hud-level-name');
    els.bargePills = document.getElementById('hud-barge-pills');
    els.timer = document.getElementById('hud-timer');
    els.score = document.getElementById('hud-score');
    els.delivered = document.getElementById('hud-delivered');
    els.compassCanvas = document.getElementById('hud-compass-canvas');
    els.capstanCanvas = document.getElementById('hud-capstan-canvas');
    els.calStatus = document.getElementById('hud-cal-status');
    els.headingDeg = document.getElementById('hud-heading-deg');
    els.targetDeg = document.getElementById('hud-target-deg');
    els.magWrap = document.getElementById('hud-mag-wrap');
    els.magPct = document.getElementById('hud-mag-pct');
    els.magBar = document.getElementById('hud-mag-bar');
    els.activeBarge = document.getElementById('hud-active-barge');
    els.tensionPct = document.getElementById('hud-tension-pct');
    els.tensionBar = document.getElementById('hud-tension-bar');
    els.chainLen = document.getElementById('hud-chain-len');
    els.bargeHp = document.getElementById('hud-barge-hp');
    els.currentArrow = document.getElementById('hud-current-arrow');
    els.currentText = document.getElementById('hud-current-text');
    els.tempOrb = document.getElementById('hud-temp-orb');
    els.tempText = document.getElementById('hud-temp-text');
    els.warnings = document.getElementById('hud-warnings');
    els.objectiveText = document.getElementById('hud-objective-text');
    els.hintBanner = document.getElementById('hud-hint-banner');
    els.btnAnchor = document.getElementById('btn-chain-anchor');
    els.lblAnchor = document.getElementById('lbl-anchor-state');
    els.btnHaul = document.getElementById('btn-chain-haul');
    els.btnExtend = document.getElementById('btn-chain-extend');
    els.btnBoost = document.getElementById('btn-gadget-boost');
    els.lblBoost = document.getElementById('lbl-gadget-boost');
    els.btnStab = document.getElementById('btn-gadget-stab');
    els.lblStab = document.getElementById('lbl-gadget-stab');
    els.toast = document.getElementById('hud-tutorial-toast');
    els.toastStep = document.getElementById('toast-step');
    els.toastBody = document.getElementById('toast-body');
  }

  function initLevel(levelCfg, barges) {
    if (!els.levelTag) cache();
    els.levelTag.textContent = levelCfg.roman;
    els.levelName.textContent = levelCfg.title;
    els.objectiveText.textContent = levelCfg.objective;
    els.hintBanner.classList.add('hidden');
    els.hintBanner.textContent = levelCfg.hint;
    els.magWrap.style.display = levelCfg.ocean?.storm?.magStormPeriod ? 'block' : 'none';
    renderBargePills(barges, 0);
  }

  function renderBargePills(barges, activeIdx) {
    if (!els.bargePills) return;
    els.bargePills.innerHTML = '';
    barges.forEach((b, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'barge-pill' + (idx === activeIdx ? ' active' : '') + (b.docked ? ' docked' : '');
      btn.textContent = `${idx + 1}: ${b.docked ? '✓' : b.name.split(':')[0]}`;
      btn.addEventListener('click', () => CC.Engine.selectBarge(idx));
      els.bargePills.appendChild(btn);
    });
  }

  function showToast(title, text) {
    if (!els.toast) cache();
    els.toastStep.textContent = title;
    els.toastBody.textContent = text;
    els.toast.classList.remove('hidden');
  }

  function hideToast() {
    if (!els.toast) return;
    els.toast.classList.add('hidden');
  }

  function toggleHint() {
    els.hintBanner.classList.toggle('hidden');
  }

  function update(levelCfg, barges, activeIdx, timeRemaining, score, gadgets) {
    if (!els.levelTag) cache();
    const b = barges[activeIdx] || barges[0];
    const cap = CC.Capstan.getAll()[activeIdx] || CC.Capstan.getActive();
    if (!b || !cap) return;

    // Top bar
    els.timer.textContent = CC.Utils.formatTime(timeRemaining);
    els.timer.style.color = timeRemaining < 30 ? '#ff6477' : '#e9f5f8';
    els.score.textContent = Math.max(0, Math.round(score));
    const dockedCount = barges.filter(x => x.docked).length;
    els.delivered.textContent = `${dockedCount} / ${barges.length}`;

    // Dynamic Mission Objective progress text
    if (els.objectiveText) {
      if (levelCfg.id === 1 && !CC.Compass.state.calibrated) {
        els.objectiveText.textContent = 'Step 1: Press R (or Calibrate) to lock the Azimuth Compass, then haul Barge I to Golden Quay.';
      } else if (barges.length > 1) {
        const remaining = barges.filter(x => !x.docked).map(x => x.name.split(':')[0]);
        els.objectiveText.textContent = remaining.length > 0
          ? `${levelCfg.objective} (Remaining: ${remaining.join(', ')})`
          : 'All stations reached! Synchronize the Grand Compass.';
      } else {
        els.objectiveText.textContent = levelCfg.objective;
      }
    }

    // Left Compass HUD
    const comp = CC.Compass.state;
    els.headingDeg.textContent = `${Math.round(comp.selectedHeadingDeg).toString().padStart(3, '0')}°`;
    els.targetDeg.textContent = comp.interference > 0.72
      ? '???°'
      : `${Math.round(comp.targetBearingDeg).toString().padStart(3, '0')}°`;

    if (comp.interferenceActive) {
      els.calStatus.textContent = 'MAG DISTORTION';
      els.calStatus.className = 'cal-pill distorted';
    } else if (comp.calibrated) {
      els.calStatus.textContent = 'CALIBRATED';
      els.calStatus.className = 'cal-pill calibrated';
    } else {
      els.calStatus.textContent = 'UNCALIBRATED';
      els.calStatus.className = 'cal-pill';
    }

    const magPct = Math.round(comp.interference * 100);
    els.magPct.textContent = `${magPct}%`;
    els.magBar.style.width = `${magPct}%`;

    const forces = CC.Ocean.sampleForcesAt(b.x, b.y);
    CC.Compass.renderWidget(els.compassCanvas, forces.currentVx, forces.currentVy);
    CC.Capstan.renderWidget(els.capstanCanvas);

    // Right Chain & Ocean HUD
    els.activeBarge.textContent = b.name.toUpperCase();
    const tPct = Math.round(cap.tension);
    els.tensionPct.textContent = `${tPct}%`;
    els.tensionBar.style.width = `${tPct}%`;
    els.chainLen.textContent = `Chain: ${Math.round(cap.chainLength * 100)}%`;
    els.bargeHp.textContent = `Hull: ${Math.round(b.hull)}%`;

    const curMag = Math.hypot(forces.currentVx, forces.currentVy);
    if (curMag > 3) {
      const cDeg = CC.Utils.radToCompassDeg(Math.atan2(forces.currentVy, forces.currentVx));
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const dirName = dirs[Math.round(cDeg / 45) % 8];
      els.currentArrow.style.transform = `rotate(${cDeg - 90}deg)`;
      els.currentText.textContent = `${dirName} (${(curMag / 18).toFixed(1)} kts)`;
    } else {
      els.currentText.textContent = CC.Ocean.state.restoredCalm ? 'Calm Golden Sea' : 'Slack Water (0.0 kts)';
    }

    const tInfo = CC.Ocean.getTemperatureInfo();
    els.tempText.textContent = tInfo.label;
    els.tempOrb.textContent = tInfo.mode === 'hot' ? '🔥' : tInfo.mode === 'cold' ? '❄️' : '🌡';

    // Capstan button states
    els.btnAnchor.classList.toggle('anchored', cap.anchored);
    els.lblAnchor.textContent = cap.anchored ? '⚓ Anchored' : '⚓ Anchor Lock';
    els.btnHaul.classList.toggle('active', cap.haulDrive > 0);
    els.btnExtend.classList.toggle('active', cap.haulDrive < 0);

    // Gadget buttons (Steam-Jet Booster & Aether Stabilizer)
    if (gadgets && els.btnBoost && els.btnStab) {
      const boostActive = b.boostTimer > 0;
      els.btnBoost.classList.toggle('active-buff', boostActive);
      els.btnBoost.disabled = !boostActive && gadgets.boostCharges <= 0;
      els.lblBoost.textContent = boostActive
        ? `ACTIVE ${b.boostTimer.toFixed(1)}s`
        : `Charges: ${gadgets.boostCharges}`;

      const stabActive = b.stabilizerTimer > 0;
      els.btnStab.classList.toggle('active-buff', stabActive);
      els.btnStab.disabled = !stabActive && gadgets.stabCharges <= 0;
      els.lblStab.textContent = stabActive
        ? `SHIELD ${b.stabilizerTimer.toFixed(1)}s`
        : `Charges: ${gadgets.stabCharges}`;
    }

    // Warnings Stack
    const warnings = [];
    if (cap.tension >= 75) {
      warnings.push({ text: `⚠️ CHAIN OVERLOAD (${tPct}%) — Pay Out (Q)!`, red: true });
    }
    if (forces.whirlpoolDanger > 0.28) {
      warnings.push({ text: '🌀 WHIRLPOOL PULL — Steer Away!', red: true });
    }
    if (comp.interferenceActive) {
      warnings.push({ text: '⚡ MAGNETIC INTERFERENCE — Recalibrate (R)', red: false });
    }
    if (curMag > 40) {
      warnings.push({ text: '🌊 STRONG CURRENT ZONE', red: false });
    }
    if (CC.Ocean.state.stormIntensity > 0.45) {
      warnings.push({ text: '⛈ STORM SQUALL — High Wind Drift', red: false });
    }
    // Barge collision risk check
    for (let i = 0; i < barges.length; i++) {
      if (i === activeIdx || barges[i].docked || b.docked) continue;
      if (CC.Utils.dist(b.x, b.y, barges[i].x, barges[i].y) < 95) {
        warnings.push({ text: '🚢 BARGE COLLISION RISK!', red: true });
        break;
      }
    }

    els.warnings.innerHTML = warnings.slice(0, 3).map(w =>
      `<div class="warning-pill ${w.red ? '' : 'amber'}">${w.text}</div>`
    ).join('');
  }

  return {
    initLevel,
    renderBargePills,
    showToast,
    hideToast,
    toggleHint,
    update
  };
})();
