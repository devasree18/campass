/**
 * @module CC.Audio
 * Procedural Web Audio synthesizer for ocean waves, whirlpools, capstan ratchets, storms, and chimes.
 */
window.CC = window.CC || {};

CC.Audio = (() => {
  let ctx = null;
  let masterGain = null;
  let oceanGain = null;
  let oceanFilter = null;
  let whirlpoolGain = null;
  let initialized = false;
  let lastRatchetTime = 0;
  let lastWarningTime = 0;

  function ensureContext() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);
    syncVolume();

    // Synthesize continuous ocean wave pink-noise bed
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.0990460;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.06;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 340;

    oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.16;

    noiseSrc.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(masterGain);
    noiseSrc.start();

    // Subtle whirlpool rumble layer
    const wpOsc = ctx.createOscillator();
    wpOsc.type = 'triangle';
    wpOsc.frequency.value = 62;
    whirlpoolGain = ctx.createGain();
    whirlpoolGain.gain.value = 0;
    wpOsc.connect(whirlpoolGain);
    whirlpoolGain.connect(masterGain);
    wpOsc.start();

    initialized = true;
  }

  function syncVolume() {
    if (!masterGain || !ctx) return;
    const settings = CC.Storage.getState().settings;
    const target = settings.soundEnabled ? settings.volume : 0;
    masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
  }

  function isEnabled() {
    return CC.Storage.getState().settings.soundEnabled;
  }

  function updateAmbience(waveIntensity, stormIntensity, whirlpoolProximity) {
    if (!initialized || !ctx || !isEnabled()) return;
    const t = ctx.currentTime;
    const cutoff = 260 + waveIntensity * 220 + stormIntensity * 520;
    const gainVal = 0.12 + waveIntensity * 0.09 + stormIntensity * 0.12;
    oceanFilter.frequency.setTargetAtTime(cutoff, t, 0.25);
    oceanGain.gain.setTargetAtTime(gainVal, t, 0.25);
    whirlpoolGain.gain.setTargetAtTime(CC.Utils.clamp(whirlpoolProximity, 0, 1) * 0.09, t, 0.15);
  }

  function playTone(freq, duration, type = 'sine', vol = 0.14, slideTo = null) {
    if (!isEnabled()) return;
    ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function playCapstanRatchet(hauling = true) {
    if (!isEnabled()) return;
    const now = performance.now();
    if (now - lastRatchetTime < 95) return;
    lastRatchetTime = now;
    playTone(hauling ? 190 + Math.random() * 45 : 135 + Math.random() * 25, 0.055, 'triangle', 0.11, hauling ? 250 : 95);
  }

  function playAnchorClank(locked) {
    if (!isEnabled()) return;
    playTone(locked ? 140 : 210, 0.14, 'square', 0.09, locked ? 78 : 280);
    setTimeout(() => playTone(locked ? 96 : 310, 0.16, 'triangle', 0.12), 45);
  }

  function playCalibrateSuccess() {
    if (!isEnabled()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, 0.28, 'sine', 0.13), idx * 55);
    });
  }

  function playWarning() {
    if (!isEnabled()) return;
    const now = performance.now();
    if (now - lastWarningTime < 900) return;
    lastWarningTime = now;
    playTone(440, 0.12, 'sawtooth', 0.07, 360);
  }

  function playChainSnap() {
    if (!isEnabled()) return;
    playTone(580, 0.25, 'sawtooth', 0.2, 70);
    setTimeout(() => playTone(180, 0.35, 'square', 0.15, 55), 60);
  }

  function playThunder() {
    if (!isEnabled()) return;
    ensureContext();
    if (!ctx) return;
    playTone(92, 0.85, 'sawtooth', 0.16, 38);
    setTimeout(() => playTone(68, 0.95, 'triangle', 0.18, 32), 110);
  }

  function playDockChime() {
    if (!isEnabled()) return;
    [440, 554.37, 659.25].forEach((n, i) => setTimeout(() => playTone(n, 0.32, 'triangle', 0.14), i * 80));
  }

  function playLevelComplete(isFinal = false) {
    if (!isEnabled()) return;
    const notes = isFinal
      ? [392, 493.88, 587.33, 783.99, 987.77, 1174.66]
      : [392, 493.88, 587.33, 783.99];
    notes.forEach((n, i) => setTimeout(() => playTone(n, 0.45, 'triangle', 0.15), i * 110));
  }

  function playCinematicChord() {
    if (!isEnabled()) return;
    [261.63, 329.63, 392.0, 523.25].forEach((n, i) => setTimeout(() => playTone(n, 0.9, 'sine', 0.09), i * 160));
  }

  function playBoostEngage() {
    if (!isEnabled()) return;
    playTone(180, 0.35, 'sawtooth', 0.11, 520);
    setTimeout(() => playTone(360, 0.3, 'triangle', 0.12, 720), 60);
  }

  function playPickupChime() {
    if (!isEnabled()) return;
    [587.33, 783.99, 1046.5].forEach((n, i) => setTimeout(() => playTone(n, 0.22, 'sine', 0.12), i * 45));
  }

  return {
    ensureContext,
    syncVolume,
    updateAmbience,
    playCapstanRatchet,
    playAnchorClank,
    playCalibrateSuccess,
    playWarning,
    playChainSnap,
    playThunder,
    playDockChime,
    playLevelComplete,
    playCinematicChord,
    playBoostEngage,
    playPickupChime
  };
})();
