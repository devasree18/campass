/**
 * @module CC.Levels
 * Configuration for all four Ocean Trials, barges, harbors, obstacles, ocean hazards, and pickups.
 */
window.CC = window.CC || {};

CC.Levels = [
  {
    id: 1,
    roman: 'TRIAL I',
    title: 'The Awakening Waters',
    difficulty: 'EASY',
    diffClass: 'diff-easy',
    theme: 'tropical',
    badge: 'Bronze Navigator Badge',
    timeLimit: 180,
    parTime: 65,
    requiresCalibration: true,
    initialHeadingDeg: 10,
    objective: 'Calibrate the Azimuth Compass (R), then haul Barge I past coral reefs to the Golden Quay.',
    hint: 'Rotate the compass toward the golden diamond (~60°–75°), press R to Calibrate, then hold W or E to haul! Watch the gentle southeast current.',
    tutorials: [
      { id: 'cal', text: 'Step 1: Drag the Compass dial (or press A / D) toward the golden Target Diamond, then click Calibrate (or press R).' },
      { id: 'haul', text: 'Step 2: Hold W / ↑ or E (or drag the Capstan Wheel clockwise) to haul Barge I toward the Golden Quay!' },
      { id: 'tension', text: 'Tip: Press Q to pay out chain if Tension rises, or Space to drop Anchor Lock and hold steady.' }
    ],
    barges: [
      { name: 'Barge I: Aurelia', x: 165, y: 525, targetHarborId: 'h1', initialHeadingDeg: 10, color: '#e5b152' }
    ],
    harbors: [
      { id: 'h1', name: 'Golden Quay', x: 1020, y: 180, radius: 54, color: '#ffe082' }
    ],
    obstacles: [
      { x: 400, y: 510, r: 62, kind: 'island', label: 'Coral Atoll' },
      { x: 560, y: 215, r: 66, kind: 'island', label: 'Sunlit Cay' },
      { x: 785, y: 470, r: 58, kind: 'island', label: 'Palm Reef' },
      { x: 300, y: 245, r: 30, kind: 'rock' },
      { x: 690, y: 345, r: 28, kind: 'rock' },
      { x: 925, y: 345, r: 32, kind: 'rock' }
    ],
    movingObstacles: [],
    pickups: [
      { x: 470, y: 365, kind: 'jet', label: 'Hydro-Jet Charge' },
      { x: 730, y: 245, kind: 'stabilizer', label: 'Chain Stabilizer' }
    ],
    ocean: {
      waveAmplitude: 0.75,
      waveSpeed: 1.15,
      currents: [
        { x: 240, y: 140, w: 720, h: 440, vx: 22, vy: 12, label: 'Trade Current' }
      ],
      whirlpools: [],
      temperature: { enabled: false, period: 30, amplitude: 0 },
      storm: { enabled: false }
    },
    cinematicNext: {
      tag: 'VOYAGE LOG // TRIAL I COMPLETE',
      title: 'Sailing to the Twin Current Strait',
      subtitle: 'With the Awakening Waters charted, Barge Aurelia docks safely. Ahead, two opposing ocean lanes collide through the Emerald Archipelago.'
    }
  },
  {
    id: 2,
    roman: 'TRIAL II',
    title: 'The Twin Current Trial',
    difficulty: 'MEDIUM',
    diffClass: 'diff-medium',
    theme: 'emerald',
    badge: 'Silver Navigator Badge',
    timeLimit: 215,
    parTime: 105,
    requiresCalibration: true,
    initialHeadingDeg: 90,
    objective: 'Guide BOTH barges across opposing currents and shifting tidal gates to their harbors without colliding.',
    hint: 'Use keys 1 & 2 (or top pills) to switch barges. Drop Anchor Lock (Space) on one barge while steering the other! Pay out chain (Q) during Cold contractions.',
    tutorials: [
      { id: 'dual', text: 'Dual Command: Press 1 or 2 to switch between Barge I and Barge II. Anchor one (Space) while piloting the other!' },
      { id: 'temp', text: 'Temperature Cycles active! Cold contracts chains (raise slack with Q). Hot expands chains (wind in with E).' }
    ],
    barges: [
      { name: 'Barge I: Northwind', x: 145, y: 185, targetHarborId: 'h2a', initialHeadingDeg: 90, color: '#e8b44c' },
      { name: 'Barge II: Tidewalker', x: 145, y: 535, targetHarborId: 'h2b', initialHeadingDeg: 90, color: '#3be8d8' }
    ],
    harbors: [
      { id: 'h2a', name: 'North Beacon', x: 1045, y: 185, radius: 50, color: '#ffe082' },
      { id: 'h2b', name: 'South Quay', x: 1045, y: 535, radius: 50, color: '#4ff3e4' }
    ],
    obstacles: [
      { x: 430, y: 360, r: 52, kind: 'island', label: 'Twin Spine' },
      { x: 770, y: 360, r: 52, kind: 'island', label: 'Split Rock' },
      { x: 320, y: 110, r: 30, kind: 'rock' },
      { x: 520, y: 245, r: 28, kind: 'rock' },
      { x: 680, y: 475, r: 28, kind: 'rock' },
      { x: 890, y: 615, r: 30, kind: 'rock' }
    ],
    movingObstacles: [
      { x: 600, y: 360, r: 34, ampX: 0, ampY: 145, speed: 0.55, phase: 0, kind: 'shark', label: 'Apex Reef Shark' }
    ],
    pickups: [
      { x: 600, y: 135, kind: 'jet', label: 'Hydro-Jet Charge' },
      { x: 520, y: 545, kind: 'stabilizer', label: 'Chain Stabilizer' },
      { x: 600, y: 360, kind: 'wind', label: 'Chronos Buoy (+18s)' }
    ],
    ocean: {
      waveAmplitude: 1.05,
      waveSpeed: 1.45,
      currentShiftPeriod: 28,
      currents: [
        { x: 190, y: 70, w: 800, h: 250, vx: 48, vy: 5, flipsWithPhase: true, label: 'North Tailwind' },
        { x: 190, y: 400, w: 800, h: 250, vx: -46, vy: -5, flipsWithPhase: true, label: 'South Headcurrent' }
      ],
      whirlpools: [],
      temperature: { enabled: true, period: 24, amplitude: 0.95 },
      storm: { enabled: false }
    },
    cinematicNext: {
      tag: 'VOYAGE LOG // TRIAL II COMPLETE',
      title: 'Entering the Tempest Labyrinth',
      subtitle: 'Mastery of twin currents earns the Silver Navigator seal. Dark storm clouds gather ahead—magnetic anomalies and rotating whirlpools await.'
    }
  },
  {
    id: 3,
    roman: 'TRIAL III',
    title: 'The Tempest Labyrinth',
    difficulty: 'HARD',
    diffClass: 'diff-hard',
    theme: 'tempest',
    badge: 'Gold Navigator Badge',
    timeLimit: 265,
    parTime: 145,
    requiresCalibration: true,
    initialHeadingDeg: 90,
    objective: 'Navigate THREE barges through whirlpools, drifting reefs, and magnetic storms to the Sanctuary Harbors.',
    hint: 'During Magnetic Storms, the compass needle wobbles—watch harbor beacon rings and current arrows, then press R during storm lulls to recalibrate! Keep clear of whirlpool cores.',
    tutorials: [
      { id: 'mag', text: 'Magnetic Distortion: Storm surges scramble the compass needle! Follow harbor beacons & recalibrate (R) when interference drops.' }
    ],
    barges: [
      { name: 'Barge I: Vigilant', x: 130, y: 170, targetHarborId: 'h3a', initialHeadingDeg: 90, color: '#e8b44c' },
      { name: 'Barge II: Bastion', x: 130, y: 360, targetHarborId: 'h3b', initialHeadingDeg: 90, color: '#3be8d8' },
      { name: 'Barge III: Horizon', x: 130, y: 550, targetHarborId: 'h3c', initialHeadingDeg: 90, color: '#ff9e64' }
    ],
    harbors: [
      { id: 'h3a', name: 'North Sanctuary', x: 1055, y: 165, radius: 48, color: '#ffe082' },
      { id: 'h3b', name: 'Central Haven', x: 1060, y: 360, radius: 48, color: '#4ff3e4' },
      { id: 'h3c', name: 'South Bastion', x: 1055, y: 555, radius: 48, color: '#ffb07a' }
    ],
    obstacles: [
      { x: 330, y: 265, r: 44, kind: 'reef' },
      { x: 330, y: 460, r: 44, kind: 'reef' },
      { x: 610, y: 150, r: 42, kind: 'reef' },
      { x: 610, y: 570, r: 42, kind: 'reef' },
      { x: 870, y: 265, r: 44, kind: 'reef' },
      { x: 870, y: 455, r: 44, kind: 'reef' }
    ],
    movingObstacles: [
      { x: 745, y: 360, r: 30, ampX: 0, ampY: 130, speed: 0.65, phase: 1.2, kind: 'gate', label: 'Storm Crag' }
    ],
    pickups: [
      { x: 475, y: 125, kind: 'jet', label: 'Hydro-Jet Charge' },
      { x: 600, y: 360, kind: 'gyro', label: 'Aether Gyro-Lock' },
      { x: 740, y: 565, kind: 'stabilizer', label: 'Chain Stabilizer' },
      { x: 750, y: 210, kind: 'wind', label: 'Chronos Buoy (+18s)' }
    ],
    ocean: {
      waveAmplitude: 1.35,
      waveSpeed: 1.8,
      currents: [
        { x: 200, y: 70, w: 780, h: 190, vx: 38, vy: 28, label: 'North Squall' },
        { x: 200, y: 260, w: 780, h: 200, vx: -42, vy: 18, label: 'Abyssal Drift' },
        { x: 200, y: 460, w: 780, h: 190, vx: 40, vy: -26, label: 'South Undertow' }
      ],
      whirlpools: [
        { x: 475, y: 240, radius: 135, strength: 130, orbitR: 48, orbitRY: 65, orbitSpeed: 0.45, phase: 0 },
        { x: 485, y: 495, radius: 135, strength: 130, orbitR: 48, orbitRY: 65, orbitSpeed: 0.45, phase: Math.PI },
        { x: 625, y: 360, radius: 120, strength: 125, orbitR: 30, orbitRY: 30, orbitSpeed: 0.6, phase: 1.5 }
      ],
      temperature: { enabled: true, period: 22, amplitude: 0.85 },
      storm: { enabled: true, baseWindX: -22, baseWindY: 16, lightningInterval: 8.5, magStormPeriod: 20 }
    },
    cinematicNext: {
      tag: 'VOYAGE LOG // TRIAL III COMPLETE',
      title: 'Approaching the Abyssal Grand Compass',
      subtitle: 'Gold Navigator achieved! Beyond the Tempest Labyrinth rises the sunken sanctum of the Grand Compass—its four ancient stations await restoration.'
    }
  },
  {
    id: 4,
    roman: 'TRIAL IV',
    title: 'The Abyssal Compass: Final Reckoning',
    difficulty: 'EXTREME',
    diffClass: 'diff-extreme',
    theme: 'abyssal',
    badge: 'Legendary Grand Navigator',
    timeLimit: 320,
    parTime: 185,
    requiresCalibration: true,
    initialHeadingDeg: 90,
    hasFinalPuzzle: true,
    objective: 'Deliver FOUR barges to the 4 Ancient Navigation Stations amidst Grand Compass Collapses, then synchronize the Grand Compass.',
    hint: 'Watch the Grand Compass Collapse notifications—every 18s the global current shifts! Anchor barges (Space) near monoliths during violent shifts and switch rapidly with keys 1–4.',
    tutorials: [
      { id: 'collapse', text: 'THE GRAND COMPASS COLLAPSE: Every 18s the entire ocean reverses or rotates! Deliver all 4 barges to awaken the Final Puzzle.' }
    ],
    barges: [
      { name: 'Barge I: Solis', x: 270, y: 175, targetHarborId: 'h4e', initialHeadingDeg: 110, color: '#ffd569' },
      { name: 'Barge II: Thalassa', x: 930, y: 175, targetHarborId: 'h4s', initialHeadingDeg: 200, color: '#3be8d8' },
      { name: 'Barge III: Boreas', x: 930, y: 545, targetHarborId: 'h4w', initialHeadingDeg: 290, color: '#a58bff' },
      { name: 'Barge IV: Notus', x: 270, y: 545, targetHarborId: 'h4n', initialHeadingDeg: 20, color: '#ff82a9' }
    ],
    harbors: [
      { id: 'h4n', name: 'North Station', x: 600, y: 140, radius: 48, color: '#ff82a9' },
      { id: 'h4e', name: 'East Station', x: 1065, y: 360, radius: 48, color: '#ffd569' },
      { id: 'h4s', name: 'South Station', x: 600, y: 590, radius: 48, color: '#3be8d8' },
      { id: 'h4w', name: 'West Station', x: 135, y: 360, radius: 48, color: '#a58bff' }
    ],
    obstacles: [
      { x: 600, y: 360, r: 58, kind: 'ruin', label: 'Grand Compass Dais' },
      { x: 435, y: 255, r: 34, kind: 'ruin' },
      { x: 765, y: 255, r: 34, kind: 'ruin' },
      { x: 765, y: 465, r: 34, kind: 'ruin' },
      { x: 435, y: 465, r: 34, kind: 'ruin' }
    ],
    movingObstacles: [
      { x: 600, y: 215, r: 24, ampX: 115, ampY: 0, speed: 0.72, phase: 0, kind: 'gate' },
      { x: 600, y: 505, r: 24, ampX: 115, ampY: 0, speed: 0.72, phase: Math.PI, kind: 'gate' }
    ],
    pickups: [
      { x: 435, y: 145, kind: 'jet', label: 'Hydro-Jet Charge' },
      { x: 765, y: 575, kind: 'jet', label: 'Hydro-Jet Charge' },
      { x: 765, y: 145, kind: 'gyro', label: 'Aether Gyro-Lock' },
      { x: 435, y: 575, kind: 'stabilizer', label: 'Chain Stabilizer' },
      { x: 600, y: 270, kind: 'wind', label: 'Chronos Buoy (+18s)' }
    ],
    ocean: {
      waveAmplitude: 1.5,
      waveSpeed: 2.0,
      grandCollapsePeriod: 18,
      currents: [],
      whirlpools: [
        { x: 350, y: 360, radius: 120, strength: 110, orbitR: 35, orbitRY: 55, orbitSpeed: 0.45, phase: 0 },
        { x: 850, y: 360, radius: 120, strength: 110, orbitR: 35, orbitRY: 55, orbitSpeed: 0.45, phase: Math.PI },
        { x: 600, y: 360, radius: 145, strength: 95, orbitR: 0, orbitRY: 0, orbitSpeed: 0, phase: 0 }
      ],
      temperature: { enabled: true, period: 18, amplitude: 1.0 },
      storm: { enabled: true, baseWindX: 28, baseWindY: 20, lightningInterval: 7.5, magStormPeriod: 17 }
    },
    cinematicNext: {
      tag: 'ETERNAL MARITIME RESTORATION',
      title: 'The Grand Compass Awakens',
      subtitle: 'All four ancient stations resonate in golden harmony. The abyssal storm dissolves into crystalline calm—you are crowned Legendary Grand Navigator!'
    }
  }
];
