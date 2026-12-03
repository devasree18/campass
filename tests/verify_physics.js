const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// Minimal browser/DOM/Storage mock for testing core modules directly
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
const assert = (cond, msg) => {
  if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
};

// 1. Test all 4 levels initialize and have unique mechanics
assert(CC.Levels.length === 4, 'Must have 4 levels');
for (const lvl of CC.Levels) {
  CC.Ocean.initLevel(lvl);
  CC.Compass.initLevel(lvl);
  const barges = lvl.barges.map((b, i) => CC.Physics.createBarge(b, i));
  CC.Capstan.initForBarges(barges);
  assert(barges.length === lvl.id, `Level ${lvl.id} should have ${lvl.id} barge(s)`);
}

// 2. Test ocean currents physically move barges
CC.Ocean.initLevel(CC.Levels[1]); // Level 2 has strong opposing currents
CC.Compass.initLevel(CC.Levels[1]);
let barges = CC.Levels[1].barges.map((b, i) => CC.Physics.createBarge(b, i));
CC.Capstan.initForBarges(barges);
barges[0].x = 500; barges[0].y = 180; // In North Tailwind (+vx)
const x0 = barges[0].x;
for (let k = 0; k < 40; k++) CC.Physics.stepBarges(barges, CC.Levels[1].harbors, 0.05, 0, null);
assert(barges[0].x > x0 + 15, `Current should push barge East (before=${x0}, after=${barges[0].x})`);

// 3. Test whirlpool pulls nearby barge inward (Level 3)
CC.Ocean.initLevel(CC.Levels[2]);
CC.Compass.initLevel(CC.Levels[2]);
barges = CC.Levels[2].barges.map((b, i) => CC.Physics.createBarge(b, i));
CC.Capstan.initForBarges(barges);
const wp = CC.Ocean.state.whirlpools[0];
barges[0].x = wp.x + 70;
barges[0].y = wp.y;
const dBefore = Math.hypot(barges[0].x - wp.x, barges[0].y - wp.y);
for (let k = 0; k < 25; k++) CC.Physics.stepBarges(barges, CC.Levels[2].harbors, 0.05, 0, null);
const dAfter = Math.hypot(barges[0].x - wp.x, barges[0].y - wp.y);
assert(dAfter < dBefore, `Whirlpool must pull barge inward (before=${dBefore.toFixed(1)}, after=${dAfter.toFixed(1)})`);

// 4. Test temperature cycle alters chain factor & tension
CC.Ocean.initLevel(CC.Levels[1]);
CC.Ocean.state.time = CC.Levels[1].ocean.temperature.period * 0.25; // Peak HOT
CC.Ocean.update(0.01);
const hotFactor = CC.Ocean.getChainTempFactor();
CC.Ocean.state.time = CC.Levels[1].ocean.temperature.period * 0.75; // Peak COLD
CC.Ocean.update(0.01);
const coldFactor = CC.Ocean.getChainTempFactor();
assert(hotFactor > 1.05 && coldFactor < 0.95, `Temp must expand/contract chain (hot=${hotFactor.toFixed(2)}, cold=${coldFactor.toFixed(2)})`);

// 5. Test Compass rotation, calibration, and magnetic distortion
CC.Compass.initLevel(CC.Levels[2]);
CC.Compass.setHeading(45);
CC.Compass.rotateBy(30);
assert(Math.round(CC.Compass.state.selectedHeadingDeg) === 75, 'Compass rotation failed');
const calRes = CC.Compass.calibrate();
assert(calRes.success && CC.Compass.state.calibrated, 'Compass calibration failed');

// 6. Test Capstan haul, anchor lock, and chain overload snap under real extreme ocean stress
CC.Ocean.initLevel(CC.Levels[2]); // Level 3 has whirlpools + cold temp + currents
CC.Ocean.state.time = CC.Levels[2].ocean.temperature.period * 0.75; // Peak cold
CC.Ocean.update(0.01);
barges = CC.Levels[2].barges.map((b, i) => CC.Physics.createBarge(b, i));
CC.Capstan.initForBarges(barges);
CC.Capstan.toggleAnchor(0, barges[0]);
assert(CC.Capstan.getActive().anchored === true, 'Anchor lock failed');
// Position near whirlpool rim and shorten chain while hauling against it
const wp3 = CC.Ocean.state.whirlpools[0];
barges[0].x = wp3.x + 12;
barges[0].y = wp3.y;
CC.Capstan.getActive().chainLength = 0.45;
CC.Capstan.setHaulDrive(0, 1);
let snapped = false;
for (let k = 0; k < 120; k++) {
  CC.Physics.stepBarges(barges, CC.Levels[2].harbors, 0.05, 0, (ev) => { if (ev === 'chain_snap') snapped = true; });
}
assert(snapped, `Chain overload snap should trigger under extreme whirlpool+cold+haul stress (tension=${CC.Capstan.getActive().tension.toFixed(1)})`);

// 7. Test Level 4 Grand Collapse shifts global current
CC.Ocean.initLevel(CC.Levels[3]);
const g0 = CC.Ocean.getGrandCollapseName();
CC.Ocean.update(18.5);
const g1 = CC.Ocean.getGrandCollapseName();
assert(g0 !== g1, `Grand Compass Collapse must shift global pattern (${g0} -> ${g1})`);

// 8. Test Sequential Level Unlocking & Persistence
CC.Storage.resetAll();
assert(CC.Storage.getState().unlockedLevel === 1, 'Initial unlock should be 1');
CC.Storage.recordLevelWin(1, 1450, 3, 52);
assert(CC.Storage.getState().unlockedLevel === 2, 'Level 2 should unlock after Level 1 win');
CC.Storage.load();
assert(CC.Storage.getState().completedLevels[1].stars === 3, 'Stars must persist across reload');

console.log('ALL_SIMULATION_TESTS_PASSED');
