/**
 * @module CC.Ocean
 * Dynamic ocean simulation: directional currents, waves, orbiting whirlpools, temperature cycles, and storms.
 */
window.CC = window.CC || {};

CC.Ocean = (() => {
  const state = {
    time: 0,
    waveAmplitude: 1,
    waveSpeed: 1.4,
    currents: [],
    whirlpools: [],
    obstacles: [],
    movingObstacles: [],
    pickups: [],
    tempConfig: { enabled: false, period: 26, amplitude: 0.9 },
    tempValue: 0, // -1 (cold) to +1 (hot)
    stormConfig: { enabled: false, baseWindX: 0, baseWindY: 0, lightningInterval: 9, magStormPeriod: 0 },
    windX: 0,
    windY: 0,
    stormIntensity: 0,
    lightningFlash: 0,
    nextLightningTimer: 7,
    visibilityDarkness: 0,
    currentShiftPeriod: 0,
    currentShiftPhase: 0,
    grandCollapsePeriod: 0,
    grandCollapseIndex: 0,
    grandCollapseTimer: 0,
    theme: 'tropical',
    restoredCalm: false
  };

  const GRAND_PATTERNS = [
    { name: 'Clockwise Vortex Tide', dirFn: (x, y) => ({ vx: -(y - 360) * 0.22, vy: (x - 600) * 0.18 }) },
    { name: 'Cross-Tidal Shear', dirFn: (x, y) => ({ vx: y < 360 ? 68 : -68, vy: x < 600 ? 24 : -24 }) },
    { name: 'Outward Abyssal Surge', dirFn: (x, y) => {
      const dx = x - 600, dy = y - 360;
      const len = Math.max(40, Math.hypot(dx, dy));
      return { vx: (dx / len) * 65, vy: (dy / len) * 65 };
    }},
    { name: 'Counter-Clockwise Rift', dirFn: (x, y) => ({ vx: (y - 360) * 0.22, vy: -(x - 600) * 0.18 }) }
  ];

  function initLevel(cfg) {
    state.time = 0;
    state.waveAmplitude = cfg.ocean.waveAmplitude || 1;
    state.waveSpeed = cfg.ocean.waveSpeed || 1.3;
    state.currents = (cfg.ocean.currents || []).map(c => ({ ...c }));
    state.whirlpools = (cfg.ocean.whirlpools || []).map(w => ({
      ...w,
      baseX: w.x,
      baseY: w.y,
      angle: 0
    }));
    state.obstacles = (cfg.obstacles || []).map(o => ({ ...o }));
    state.movingObstacles = (cfg.movingObstacles || []).map(m => ({
      ...m,
      baseX: m.x,
      baseY: m.y
    }));
    state.pickups = (cfg.pickups || []).map(p => ({ ...p, collected: false }));
    state.tempConfig = { enabled: false, period: 26, amplitude: 0.9, ...(cfg.ocean.temperature || {}) };
    state.tempValue = 0;
    state.stormConfig = {
      enabled: false,
      baseWindX: 0,
      baseWindY: 0,
      lightningInterval: 10,
      magStormPeriod: 0,
      ...(cfg.ocean.storm || {})
    };
    state.windX = state.stormConfig.baseWindX;
    state.windY = state.stormConfig.baseWindY;
    state.stormIntensity = state.stormConfig.enabled ? 0.65 : 0;
    state.lightningFlash = 0;
    state.nextLightningTimer = state.stormConfig.lightningInterval || 9;
    state.visibilityDarkness = state.stormConfig.enabled ? 0.34 : 0;
    state.currentShiftPeriod = cfg.ocean.currentShiftPeriod || 0;
    state.currentShiftPhase = 0;
    state.grandCollapsePeriod = cfg.ocean.grandCollapsePeriod || 0;
    state.grandCollapseIndex = 0;
    state.grandCollapseTimer = 0;
    state.theme = cfg.theme || 'tropical';
    state.restoredCalm = false;
  }

  function update(dt) {
    state.time += dt;

    if (state.restoredCalm) {
      state.stormIntensity = Math.max(0, state.stormIntensity - dt * 0.5);
      state.visibilityDarkness = Math.max(0, state.visibilityDarkness - dt * 0.4);
      state.lightningFlash = Math.max(0, state.lightningFlash - dt * 2);
      state.windX *= 0.94;
      state.windY *= 0.94;
      return { shifted: false, lightning: false };
    }

    // Temperature cycle
    if (state.tempConfig.enabled) {
      state.tempValue = Math.sin((state.time / state.tempConfig.period) * Math.PI * 2) * state.tempConfig.amplitude;
    } else {
      state.tempValue = 0;
    }

    // Moving whirlpools
    for (const w of state.whirlpools) {
      w.angle += dt * 3.2;
      if (w.orbitR) {
        const a = state.time * (w.orbitSpeed || 0.4) + (w.phase || 0);
        w.x = w.baseX + Math.cos(a) * w.orbitR;
        w.y = w.baseY + Math.sin(a) * (w.orbitRY || w.orbitR * 0.65);
      }
    }

    // Moving obstacles (e.g. Level 2 roaming shark, Level 3 drifting reefs)
    for (const m of state.movingObstacles) {
      const prevX = m.x;
      const prevY = m.y;
      const s = Math.sin(state.time * (m.speed || 0.7) + (m.phase || 0));
      m.x = m.baseX + (m.ampX || 0) * s;
      m.y = m.baseY + (m.ampY || 0) * s;
      const vx = m.x - prevX;
      const vy = m.y - prevY;
      if (Math.hypot(vx, vy) > 0.01) {
        const targetAng = Math.atan2(vy, vx);
        if (m.angle === undefined) m.angle = targetAng;
        let diff = targetAng - m.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        m.angle += diff * Math.min(1, dt * 8);
      }
    }

    let shifted = false;

    // Level 2 periodic current reversal/shift
    if (state.currentShiftPeriod > 0) {
      const nextPhase = Math.floor(state.time / state.currentShiftPeriod) % 2;
      if (nextPhase !== state.currentShiftPhase) {
        state.currentShiftPhase = nextPhase;
        shifted = true;
      }
    }

    // Level 4 Grand Compass Collapse
    if (state.grandCollapsePeriod > 0) {
      state.grandCollapseTimer += dt;
      if (state.grandCollapseTimer >= state.grandCollapsePeriod) {
        state.grandCollapseTimer = 0;
        state.grandCollapseIndex = (state.grandCollapseIndex + 1) % GRAND_PATTERNS.length;
        shifted = true;
      }
    }

    // Storm winds & lightning
    let lightning = false;
    if (state.stormConfig.enabled) {
      const gust = Math.sin(state.time * 0.45) * 0.4 + Math.cos(state.time * 0.23) * 0.25;
      const rot = Math.sin(state.time * 0.16) * 0.55;
      const cos = Math.cos(rot), sin = Math.sin(rot);
      const bx = state.stormConfig.baseWindX;
      const by = state.stormConfig.baseWindY;
      state.windX = (bx * cos - by * sin) * (1 + gust);
      state.windY = (bx * sin + by * cos) * (1 + gust);

      state.stormIntensity = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(state.time * 0.32));
      state.visibilityDarkness = 0.26 + state.stormIntensity * 0.24;

      state.nextLightningTimer -= dt;
      if (state.nextLightningTimer <= 0) {
        state.lightningFlash = 1.0;
        state.nextLightningTimer = (state.stormConfig.lightningInterval || 9) * (0.65 + Math.random() * 0.7);
        lightning = true;
      }
      if (state.lightningFlash > 0) {
        state.lightningFlash = Math.max(0, state.lightningFlash - dt * 2.6);
      }
    }

    return { shifted, lightning };
  }

  function getChainTempFactor() {
    // Hot (>0) expands chain up to +18%; Cold (<0) contracts chain down to -20%
    return 1 + state.tempValue * 0.18;
  }

  function getTemperatureInfo() {
    const v = state.tempValue;
    if (!state.tempConfig.enabled) {
      return { label: 'Mild (Nominal)', mode: 'mild', value: 0 };
    }
    if (v > 0.3) {
      return { label: 'Hot (Chain Expanding)', mode: 'hot', value: v };
    }
    if (v < -0.3) {
      return { label: 'Cold (Chain Contracting)', mode: 'cold', value: v };
    }
    return { label: 'Temperate (Balanced)', mode: 'mild', value: v };
  }

  function sampleCurrentAt(x, y) {
    if (state.restoredCalm) return { vx: 0, vy: 0 };
    let vx = 0;
    let vy = 0;

    for (const c of state.currents) {
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
        let mult = 1;
        if (c.flipsWithPhase && state.currentShiftPhase === 1) {
          mult = -0.85;
        }
        vx += c.vx * mult;
        vy += c.vy * mult;
      }
    }

    if (state.grandCollapsePeriod > 0) {
      const p = GRAND_PATTERNS[state.grandCollapseIndex];
      const g = p.dirFn(x, y);
      vx += g.vx;
      vy += g.vy;
    }

    return { vx, vy };
  }

  function sampleForcesAt(x, y) {
    const cur = sampleCurrentAt(x, y);

    // Dynamic wave oscillation force
    const wavePhase = state.time * state.waveSpeed + x * 0.012 + y * 0.008;
    const waveFx = Math.cos(wavePhase) * 10 * state.waveAmplitude;
    const waveFy = Math.sin(wavePhase * 1.17) * 12 * state.waveAmplitude;

    // Whirlpool pull & tangential swirl
    let wpFx = 0;
    let wpFy = 0;
    let whirlpoolDanger = 0;

    if (!state.restoredCalm) {
      for (const w of state.whirlpools) {
        const dx = w.x - x;
        const dy = w.y - y;
        const d = Math.hypot(dx, dy);
        if (d < w.radius && d > 1) {
          const falloff = Math.pow(1 - d / w.radius, 1.35);
          whirlpoolDanger = Math.max(whirlpoolDanger, falloff);
          const nx = dx / d;
          const ny = dy / d;
          // Tangential swirl (counter-clockwise) + inward pull
          const pull = (w.strength || 120) * falloff;
          const swirl = pull * 0.85;
          wpFx += nx * pull - ny * swirl;
          wpFy += ny * pull + nx * swirl;
        }
      }
    }

    return {
      currentVx: cur.vx,
      currentVy: cur.vy,
      waveFx,
      waveFy,
      whirlpoolFx: wpFx,
      whirlpoolFy: wpFy,
      whirlpoolDanger,
      windFx: state.windX,
      windFy: state.windY,
      waveSway: Math.sin(wavePhase) * 0.06 * state.waveAmplitude
    };
  }

  function getGrandCollapseName() {
    if (state.grandCollapsePeriod <= 0) return null;
    return GRAND_PATTERNS[state.grandCollapseIndex].name;
  }

  function setRestoredCalm() {
    state.restoredCalm = true;
  }

  return {
    state,
    initLevel,
    update,
    sampleCurrentAt,
    sampleForcesAt,
    getChainTempFactor,
    getTemperatureInfo,
    getGrandCollapseName,
    setRestoredCalm
  };
})();
