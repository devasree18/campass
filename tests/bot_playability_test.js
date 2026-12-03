const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const store = {};
const noop = () => {};
const mockCtx = {
  clearRect: noop, fillRect: noop, strokeRect: noop, beginPath: noop, closePath: noop,
  moveTo: noop, lineTo: noop, arc: noop, fill: noop, stroke: noop, save: noop, restore: noop,
  translate: noop, rotate: noop, scale: noop, setLineDash: noop, fillText: noop, roundRect: noop,
  quadraticCurveTo: noop,
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop })
};

const sandbox = {
  window: {},
  document: {
    getElementById: () => ({ getContext: () => mockCtx, width: 210, height: 210, classList: { add: noop, remove: noop, toggle: noop }, style: {} }),
    querySelectorAll: () => [],
    addEventListener: noop
  },
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  },
  performance: { now: () => Date.now() },
  console, Math, Number, Object, Array, JSON, Boolean, String, setTimeout, clearTimeout
};
sandbox.window = sandbox;

for (const file of ['constants.js', 'storage.js', 'audio.js', 'particles.js', 'ocean.js', 'compass.js', 'capstan.js', 'physics.js', 'levels.js']) {
  const code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: file });
}
const CC = sandbox.CC;

function simulateBotLevel(levelCfg) {
  CC.Ocean.initLevel(levelCfg);
  CC.Compass.initLevel(levelCfg);
  const barges = levelCfg.barges.map((b, i) => CC.Physics.createBarge(b, i));
  CC.Capstan.initForBarges(barges);

  const dt = 0.05;
  let elapsed = 0;
  let failed = null;
  let activeIdx = 0;

  // Do NOT pre-anchor idle barges: verify a normal player who pilots 1->2->3->4 sequentially can still win!

  while (elapsed < levelCfg.timeLimit) {
    elapsed += dt;
    CC.Ocean.update(dt);
    CC.Compass.update(dt, CC.Ocean.state.time);

    // Switch to first undocked barge
    const nextActive = barges.findIndex(b => !b.docked);
    if (nextActive === -1) {
      return { won: true, level: levelCfg.id, elapsed: +elapsed.toFixed(1), limit: levelCfg.timeLimit, minHull: Math.min(...barges.map(b => Math.round(b.hull))) };
    }
    if (nextActive !== activeIdx) {
      activeIdx = nextActive;
      CC.Capstan.setActiveIndex(activeIdx);
      if (CC.Capstan.getActive().anchored) {
        CC.Capstan.toggleAnchor(activeIdx, barges[activeIdx]);
      }
    }

    const b = barges[activeIdx];
    const cap = CC.Capstan.getActive();
    const hb = levelCfg.harbors.find(h => h.id === b.targetHarborId);

    // Calibrate whenever needed and surge allows
    if (!CC.Compass.state.calibrated && CC.Compass.state.interference <= 0.72) {
      CC.Compass.calibrate();
    }

    // Desired vector toward harbor + obstacle/whirlpool avoidance + current compensation
    let dx = hb.x - b.x;
    let dy = hb.y - b.y;
    const distH = Math.max(1, Math.hypot(dx, dy));
    let vxDes = (dx / distH) * 180;
    let vyDes = (dy / distH) * 180;

    // Avoid obstacles & whirlpools smoothly
    const obsList = [...CC.Ocean.state.obstacles, ...CC.Ocean.state.movingObstacles];
    for (const o of obsList) {
      const ox = b.x - o.x, oy = b.y - o.y;
      const d = Math.hypot(ox, oy);
      const safe = o.r + b.radius + 45;
      if (d < safe && d > 0.1) {
        const push = ((safe - d) / safe) * 320;
        vxDes += (ox / d) * push;
        vyDes += (oy / d) * push;
      }
    }
    for (const w of CC.Ocean.state.whirlpools) {
      const wx = b.x - w.x, wy = b.y - w.y;
      const d = Math.hypot(wx, wy);
      const safe = w.radius * 0.95;
      if (d < safe && d > 0.1) {
        const push = ((safe - d) / safe) * 280;
        vxDes += (wx / d) * push;
        vyDes += (wy / d) * push;
      }
    }

    // Compensate partial ocean current & wind
    const forces = CC.Ocean.sampleForcesAt(b.x, b.y);
    vxDes -= forces.currentVx * 0.55;
    vyDes -= forces.currentVy * 0.55;

    const headingDeg = CC.Utils.radToCompassDeg(Math.atan2(vyDes, vxDes));
    CC.Compass.setHeading(headingDeg);
    CC.Compass.updateTargetBearing(b.x, b.y, hb.x, hb.y);

    // Manage chain tension: pay out (drive = -1) if tension > 82%, else haul (drive = 1)
    if (cap.tension > 82) {
      CC.Capstan.setHaulDrive(activeIdx, -1);
    } else {
      CC.Capstan.setHaulDrive(activeIdx, 1);
    }

    // Also pay out chain on anchored waiting barges if cold raises tension
    for (let i = 0; i < barges.length; i++) {
      if (i !== activeIdx && !barges[i].docked) {
        const c = CC.Capstan.getAll()[i];
        if (c.tension > 78) CC.Capstan.setHaulDrive(i, -1);
        else CC.Capstan.setHaulDrive(i, 0);
      }
    }

    CC.Physics.stepBarges(barges, levelCfg.harbors, dt, activeIdx, (ev, p) => {
      if (ev === 'chain_snap') failed = `Chain snapped on ${p.barge.name} at ${elapsed.toFixed(1)}s`;
      if (p?.barge?.hull <= 0) failed = `Hull destroyed on ${p.barge.name} at ${elapsed.toFixed(1)}s`;
    });
    if (failed) return { won: false, level: levelCfg.id, reason: failed, elapsed: +elapsed.toFixed(1) };
  }
  return { won: false, level: levelCfg.id, reason: 'Time expired', docked: barges.filter(b => b.docked).length };
}

const results = CC.Levels.map(simulateBotLevel);
console.log(JSON.stringify(results, null, 2));
