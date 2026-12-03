/**
 * @module CC.Main
 * Application bootstrap, screen router, Level Selection cards, Settings, and interactive pointer bindings.
 */
window.CC = window.CC || {};

CC.Main = (() => {
  let bgTime = 0;
  let menuCompassAngle = 28;
  let returnToPauseFromSettings = false;

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById(id);
    if (target) target.classList.add('active');
    if (id === 'screen-levels') renderLevelsScreen();
    if (id === 'screen-menu') refreshMenuStats();
  }

  function refreshMenuStats() {
    const save = CC.Storage.getState();
    const completed = CC.Storage.getCompletedCount();
    const bestTotal = CC.Storage.getBestTotalScore();
    const rank = CC.Storage.getHighestRank();

    document.getElementById('menu-best-score').textContent = bestTotal;
    document.getElementById('menu-progress').textContent = `${completed} / 4 TRIALS`;
    document.getElementById('menu-rank').textContent = rank;

    const emblemEl = document.querySelector('.emblem-code');
    if (emblemEl) {
      emblemEl.textContent = completed === 4
        ? 'SYSTEM G1109 // GRAND COMPASS RESTORED'
        : `SYSTEM G1109 // ${completed}/4 SECTORS RESTORED`;
    }

    const nextLvl = CC.Levels[Math.min(3, save.unlockedLevel - 1)];
    if (completed === 4) {
      document.getElementById('btn-play-label').textContent = 'Replay Grand Trial';
      document.getElementById('btn-play-sub').textContent = 'All 4 Ocean Trials Mastered — Replay Trial IV';
    } else {
      document.getElementById('btn-play-label').textContent = save.completedLevels[1] ? 'Continue Voyage' : 'Play Game';
      document.getElementById('btn-play-sub').textContent = `Embark on ${nextLvl.roman}: ${nextLvl.title}`;
    }

    syncSoundUI();
  }

  function syncSoundUI() {
    const s = CC.Storage.getState().settings;
    const on = s.soundEnabled;
    document.getElementById('menu-sound-icon').textContent = on ? '🔊' : '🔇';
    document.getElementById('menu-sound-label').textContent = `Sound: ${on ? 'ON' : 'OFF'}`;
    const pill = document.getElementById('menu-sound-pill');
    pill.textContent = on ? 'ACTIVE' : 'MUTED';
    pill.classList.toggle('off', !on);

    const hudMute = document.getElementById('hud-mute-btn');
    if (hudMute) hudMute.textContent = on ? '🔊' : '🔇';

    const setSoundBtn = document.getElementById('set-sound-btn');
    if (setSoundBtn) {
      setSoundBtn.textContent = on ? 'ON' : 'OFF';
      setSoundBtn.classList.toggle('off', !on);
    }

    const vecBtn = document.getElementById('set-vectors-btn');
    if (vecBtn) {
      vecBtn.textContent = s.showVectors ? 'ON' : 'OFF';
      vecBtn.classList.toggle('off', !s.showVectors);
    }

    const qBtn = document.getElementById('set-quality-btn');
    if (qBtn) qBtn.textContent = s.quality;

    const volSlider = document.getElementById('set-volume');
    if (volSlider) volSlider.value = Math.round(s.volume * 100);
  }

  function renderLevelsScreen() {
    const save = CC.Storage.getState();
    document.getElementById('levels-total-stars').textContent = `★ ${CC.Storage.getTotalStars()} / 12`;
    CC.Cinematic.drawWorldMapPreview(document.getElementById('world-map-preview'));

    const grid = document.getElementById('levels-grid');
    grid.innerHTML = '';

    CC.Levels.forEach(lvl => {
      const unlocked = lvl.id <= save.unlockedLevel;
      const rec = save.completedLevels[lvl.id];

      const card = document.createElement('article');
      card.className = 'level-card' + (unlocked ? '' : ' locked');

      const previewBox = document.createElement('div');
      previewBox.className = 'level-preview-box';
      const pCanvas = document.createElement('canvas');
      pCanvas.className = 'level-preview-canvas';
      pCanvas.width = 280;
      pCanvas.height = 110;
      drawLevelMiniPreview(pCanvas, lvl);

      const diffPill = document.createElement('span');
      diffPill.className = `level-diff-pill ${lvl.diffClass}`;
      diffPill.textContent = lvl.difficulty;
      previewBox.appendChild(pCanvas);
      previewBox.appendChild(diffPill);

      const body = document.createElement('div');
      body.className = 'level-card-body';

      const starsStr = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
      const badgeLine = rec ? `${CC.CONSTANTS.BADGES[lvl.id].icon} ${lvl.badge}` : (unlocked ? 'Ready to sail' : '🔒 Complete previous trial');

      body.innerHTML = `
        <div class="level-num">${lvl.roman}</div>
        <h3>${lvl.title}</h3>
        <p class="level-obj">${lvl.objective}</p>
        <div class="level-stats-row">
          <span class="level-stars">${starsStr}</span>
          <span class="mono">${rec ? `Best: ${rec.score}` : 'Best: —'}</span>
        </div>
        <div class="level-badge-line">${badgeLine}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-level-launch';
      btn.disabled = !unlocked;
      btn.textContent = !unlocked ? 'Locked' : rec ? 'Replay Trial' : 'Launch Trial';
      btn.addEventListener('click', () => {
        CC.Audio.ensureContext();
        showScreen('screen-game');
        CC.Engine.startLevel(lvl.id);
      });

      body.appendChild(btn);
      card.appendChild(previewBox);
      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  function drawLevelMiniPreview(c, lvl) {
    const ctx = c.getContext('2d');
    CC.Renderer.renderOceanBackdrop(ctx, c.width, c.height, lvl.id * 1.4, lvl.theme, 0.7);
    const sx = c.width / CC.CONSTANTS.WORLD_W;
    const sy = c.height / CC.CONSTANTS.WORLD_H;

    for (const o of lvl.obstacles) {
      ctx.beginPath();
      ctx.arc(o.x * sx, o.y * sy, Math.max(3, o.r * sx), 0, Math.PI * 2);
      ctx.fillStyle = lvl.theme === 'tropical' ? '#d8b778' : lvl.theme === 'abyssal' ? '#4e446b' : '#58707d';
      ctx.fill();
    }
    for (const w of lvl.ocean.whirlpools || []) {
      ctx.beginPath();
      ctx.arc(w.x * sx, w.y * sy, w.radius * sx * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(110, 232, 255, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    for (const h of lvl.harbors) {
      ctx.beginPath();
      ctx.arc(h.x * sx, h.y * sy, 6, 0, Math.PI * 2);
      ctx.fillStyle = h.color;
      ctx.fill();
    }
    for (const b of lvl.barges) {
      ctx.beginPath();
      ctx.arc(b.x * sx, b.y * sy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
  }

  function buildMenuCompassTicks() {
    const g = document.getElementById('menu-compass-ticks');
    if (!g) return;
    for (let d = 0; d < 360; d += 10) {
      const r = CC.Utils.degToCompassRad(d);
      const major = d % 30 === 0;
      const r1 = major ? 85 : 92;
      const r2 = 98;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', (130 + Math.cos(r) * r1).toFixed(1));
      line.setAttribute('y1', (130 + Math.sin(r) * r1).toFixed(1));
      line.setAttribute('x2', (130 + Math.cos(r) * r2).toFixed(1));
      line.setAttribute('y2', (130 + Math.sin(r) * r2).toFixed(1));
      if (major) line.setAttribute('stroke-width', '2.2');
      g.appendChild(line);
    }
  }

  function bindInteractiveCompassAndCapstan() {
    // Mouse drag on HUD Azimuth Compass
    const compCanvas = document.getElementById('hud-compass-canvas');
    let draggingCompass = false;
    const setHeadingFromPointer = (ev) => {
      const rect = compCanvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const rad = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      CC.Compass.setHeading(CC.Utils.radToCompassDeg(rad));
    };
    compCanvas.addEventListener('pointerdown', (e) => {
      draggingCompass = true;
      compCanvas.setPointerCapture(e.pointerId);
      setHeadingFromPointer(e);
    });
    compCanvas.addEventListener('pointermove', (e) => {
      if (draggingCompass) setHeadingFromPointer(e);
    });
    compCanvas.addEventListener('pointerup', () => { draggingCompass = false; });
    compCanvas.addEventListener('pointercancel', () => { draggingCompass = false; });

    // Mouse drag on HUD Capstan Wheel (clockwise = haul, counter-clockwise = pay out)
    const capCanvas = document.getElementById('hud-capstan-canvas');
    let draggingCap = false;
    let lastAngle = 0;
    capCanvas.addEventListener('pointerdown', (e) => {
      draggingCap = true;
      capCanvas.setPointerCapture(e.pointerId);
      const rect = capCanvas.getBoundingClientRect();
      lastAngle = Math.atan2(e.clientY - (rect.top + rect.height / 2), e.clientX - (rect.left + rect.width / 2));
    });
    capCanvas.addEventListener('pointermove', (e) => {
      if (!draggingCap) return;
      const rect = capCanvas.getBoundingClientRect();
      const ang = Math.atan2(e.clientY - (rect.top + rect.height / 2), e.clientX - (rect.left + rect.width / 2));
      let d = ang - lastAngle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      lastAngle = ang;
      if (d > 0.02) CC.Engine.setUiDrive('haul');
      else if (d < -0.02) CC.Engine.setUiDrive('extend');
    });
    const endCapDrag = () => {
      draggingCap = false;
      CC.Engine.setUiDrive(null);
    };
    capCanvas.addEventListener('pointerup', endCapDrag);
    capCanvas.addEventListener('pointercancel', endCapDrag);

    // Capstan buttons (hold to haul / extend)
    const btnHaul = document.getElementById('btn-chain-haul');
    const btnExtend = document.getElementById('btn-chain-extend');
    btnHaul.addEventListener('pointerdown', () => CC.Engine.setUiDrive('haul'));
    btnHaul.addEventListener('pointerup', () => CC.Engine.setUiDrive(null));
    btnHaul.addEventListener('pointerleave', () => CC.Engine.setUiDrive(null));

    btnExtend.addEventListener('pointerdown', () => CC.Engine.setUiDrive('extend'));
    btnExtend.addEventListener('pointerup', () => CC.Engine.setUiDrive(null));
    btnExtend.addEventListener('pointerleave', () => CC.Engine.setUiDrive(null));

    document.getElementById('btn-chain-anchor').addEventListener('click', () => {
      CC.Engine.toggleActiveAnchor();
    });
    document.getElementById('btn-gadget-boost').addEventListener('click', () => {
      CC.Engine.activateBoost();
    });
    document.getElementById('btn-gadget-stab').addEventListener('click', () => {
      CC.Engine.activateStabilizer();
    });

    // Click on main game canvas to select a barge or aim compass toward a marker/point
    const gameCanvas = document.getElementById('game-canvas');
    gameCanvas.addEventListener('pointerdown', (e) => {
      const rect = gameCanvas.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (gameCanvas.width / rect.width);
      const sy = (e.clientY - rect.top) * (gameCanvas.height / rect.height);
      const vt = CC.Renderer.getViewportTransform(gameCanvas);
      const wx = (sx - vt.offsetX) / vt.scale;
      const wy = (sy - vt.offsetY) / vt.scale;
      CC.Engine.handleCanvasClick(wx, wy);
    });

    // Compass buttons
    document.getElementById('btn-compass-left').addEventListener('click', () => CC.Compass.rotateBy(-15));
    document.getElementById('btn-compass-right').addEventListener('click', () => CC.Compass.rotateBy(15));
    document.getElementById('btn-calibrate').addEventListener('click', () => CC.Engine.handleCalibrate());
  }

  function bindAllEvents() {
    // Unlock WebAudio on first user gesture
    document.addEventListener('pointerdown', () => CC.Audio.ensureContext(), { once: true });

    // Menu buttons
    document.getElementById('btn-play-game').addEventListener('click', () => {
      CC.Audio.ensureContext();
      const lvl = CC.Storage.getState().unlockedLevel;
      showScreen('screen-game');
      CC.Engine.startLevel(lvl);
    });
    document.getElementById('btn-level-select').addEventListener('click', () => showScreen('screen-levels'));
    document.getElementById('btn-how-to-play').addEventListener('click', () => showScreen('screen-howto'));
    document.getElementById('btn-settings').addEventListener('click', () => {
      returnToPauseFromSettings = false;
      showScreen('screen-settings');
    });
    document.getElementById('btn-sound-toggle').addEventListener('click', toggleSound);

    document.getElementById('menu-compass-stage').addEventListener('click', () => {
      menuCompassAngle += 90;
      CC.Audio.playCalibrateSuccess();
    });

    // Back buttons
    document.getElementById('btn-levels-back').addEventListener('click', () => showScreen('screen-menu'));
    document.getElementById('btn-howto-back').addEventListener('click', () => showScreen('screen-menu'));
    document.getElementById('btn-settings-back').addEventListener('click', () => {
      if (returnToPauseFromSettings && CC.Engine.isRunning()) {
        showScreen('screen-game');
      } else {
        showScreen('screen-menu');
      }
    });

    // Settings controls
    document.getElementById('set-sound-btn').addEventListener('click', toggleSound);
    document.getElementById('set-volume').addEventListener('input', (e) => {
      CC.Storage.updateSettings({ volume: Number(e.target.value) / 100 });
      CC.Audio.syncVolume();
    });
    document.getElementById('set-vectors-btn').addEventListener('click', () => {
      const cur = CC.Storage.getState().settings.showVectors;
      CC.Storage.updateSettings({ showVectors: !cur });
      syncSoundUI();
    });
    document.getElementById('set-quality-btn').addEventListener('click', () => {
      const cur = CC.Storage.getState().settings.quality;
      CC.Storage.updateSettings({ quality: cur === 'HIGH' ? 'BALANCED' : 'HIGH' });
      syncSoundUI();
    });
    document.getElementById('set-reset-btn').addEventListener('click', () => {
      if (confirm('Reset all unlocked levels, stars, badges, and best scores?')) {
        CC.Storage.resetAll();
        refreshMenuStats();
        alert('Progress reset.');
      }
    });

    // In-Game Top & Bottom actions
    document.getElementById('hud-mute-btn').addEventListener('click', toggleSound);
    document.getElementById('hud-pause-btn').addEventListener('click', () => CC.Engine.togglePause());
    document.getElementById('btn-hint').addEventListener('click', () => CC.HUD.toggleHint());
    document.getElementById('toast-close').addEventListener('click', () => CC.HUD.hideToast());

    // Pause Modal
    document.getElementById('btn-resume').addEventListener('click', () => CC.Engine.togglePause(false));
    document.getElementById('btn-restart-pause').addEventListener('click', () => {
      CC.Engine.startLevel(CC.Engine.getCurrentLevelId());
    });
    document.getElementById('btn-settings-pause').addEventListener('click', () => {
      returnToPauseFromSettings = true;
      showScreen('screen-settings');
    });
    document.getElementById('btn-quit-pause').addEventListener('click', () => {
      CC.Engine.stop();
      showScreen('screen-levels');
    });

    // Result Modal
    document.getElementById('btn-res-retry').addEventListener('click', () => {
      CC.Engine.startLevel(CC.Engine.getCurrentLevelId());
    });
    document.getElementById('btn-res-levels').addEventListener('click', () => {
      CC.Engine.stop();
      showScreen('screen-levels');
    });
    document.getElementById('btn-res-next').addEventListener('click', () => {
      const next = Math.min(4, CC.Engine.getCurrentLevelId() + 1);
      CC.Engine.startLevel(next);
    });

    // Cinematic Skip & Continue
    document.getElementById('btn-skip-cinematic').addEventListener('click', () => CC.Cinematic.finish());
    document.getElementById('btn-cin-continue').addEventListener('click', () => CC.Cinematic.finish());

    // Keep canvases synced immediately on viewport resize
    window.addEventListener('resize', () => {
      for (const id of ['bg-canvas', 'game-canvas', 'cinematic-canvas']) {
        const c = document.getElementById(id);
        if (c && (c.width !== window.innerWidth || c.height !== window.innerHeight)) {
          c.width = window.innerWidth;
          c.height = window.innerHeight;
        }
      }
    });
  }

  function toggleSound() {
    const cur = CC.Storage.getState().settings.soundEnabled;
    CC.Storage.updateSettings({ soundEnabled: !cur });
    CC.Audio.syncVolume();
    syncSoundUI();
    // Sync across tabs or direct storage updates
    window.addEventListener('storage', () => {
      CC.Storage.load();
      refreshMenuStats();
      if (document.getElementById('screen-levels').classList.contains('active')) {
        renderLevelsScreen();
      }
    });
  }

  function bgLoop() {
    bgTime += 0.016;
    const bgCanvas = document.getElementById('bg-canvas');
    if (bgCanvas && !CC.Engine.isRunning()) {
      if (bgCanvas.width !== window.innerWidth || bgCanvas.height !== window.innerHeight) {
        bgCanvas.width = window.innerWidth;
        bgCanvas.height = window.innerHeight;
      }
      const ctx = bgCanvas.getContext('2d');
      CC.Renderer.renderOceanBackdrop(ctx, bgCanvas.width, bgCanvas.height, bgTime, 'tropical', 0.9);
    }

    const needle = document.getElementById('menu-compass-needle');
    if (needle) {
      const swing = menuCompassAngle + Math.sin(bgTime * 1.1) * 14 + Math.cos(bgTime * 0.45) * 8;
      needle.setAttribute('transform', `rotate(${swing.toFixed(1)} 130 130)`);
    }
    requestAnimationFrame(bgLoop);
  }

  function init() {
    buildMenuCompassTicks();
    bindAllEvents();
    bindInteractiveCompassAndCapstan();
    refreshMenuStats();
    bgLoop();
  }

  document.addEventListener('DOMContentLoaded', init);

  return { showScreen, refreshMenuStats };
})();
