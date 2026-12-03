/**
 * @module CC.CONSTANTS / CC.Utils
 * Global logical world dimensions, localStorage keys, navigator badges, and math helpers.
 */
window.CC = window.CC || {};

CC.CONSTANTS = {
  WORLD_W: 1200,
  WORLD_H: 720,
  STORAGE_KEY: 'compass_capstan_g1109_save_v1',
  DEG_TO_RAD: Math.PI / 180,
  RAD_TO_DEG: 180 / Math.PI,
  BADGES: {
    1: { name: 'Bronze Navigator Badge', icon: '🥉', rank: 'BRONZE NAVIGATOR' },
    2: { name: 'Silver Navigator Badge', icon: '🥈', rank: 'SILVER NAVIGATOR' },
    3: { name: 'Gold Navigator Badge', icon: '🥇', rank: 'GOLD NAVIGATOR' },
    4: { name: 'Legendary Grand Navigator', icon: '👑', rank: 'LEGENDARY GRAND NAVIGATOR' }
  },
  WORLD_NODES: [
    { id: 1, name: 'Awakening Waters', x: 0.16, y: 0.62, color: '#3be8d8' },
    { id: 2, name: 'Twin Current Strait', x: 0.39, y: 0.36, color: '#58f0b0' },
    { id: 3, name: 'Tempest Labyrinth', x: 0.64, y: 0.64, color: '#ff8f5c' },
    { id: 4, name: 'Abyssal Grand Compass', x: 0.85, y: 0.35, color: '#ffd978' }
  ]
};

CC.Utils = {
  clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  },
  lerp(a, b, t) {
    return a + (b - a) * t;
  },
  normDeg(deg) {
    let d = deg % 360;
    if (d < 0) d += 360;
    return d;
  },
  angleDiffDeg(a, b) {
    let d = ((b - a + 540) % 360) - 180;
    return d;
  },
  degToCompassRad(deg) {
    // 0 deg = North (up = -PI/2), 90 deg = East (right = 0)
    return (deg - 90) * CC.CONSTANTS.DEG_TO_RAD;
  },
  radToCompassDeg(rad) {
    return CC.Utils.normDeg(rad * CC.CONSTANTS.RAD_TO_DEG + 90);
  },
  dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  },
  formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }
};
