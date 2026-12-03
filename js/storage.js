/**
 * @module CC.Storage
 * Persists unlocked levels, best scores, star ratings, badges, and user settings via localStorage.
 */
window.CC = window.CC || {};

CC.Storage = (() => {
  const DEFAULT_SAVE = {
    unlockedLevel: 1,
    completedLevels: {}, // { 1: { score, stars, bestTime, badge } }
    settings: {
      soundEnabled: true,
      volume: 0.7,
      showVectors: true,
      quality: 'HIGH' // 'HIGH' | 'BALANCED'
    }
  };

  let state = cloneDefault();

  function cloneDefault() {
    return JSON.parse(JSON.stringify(DEFAULT_SAVE));
  }

  function load() {
    try {
      const raw = localStorage.getItem(CC.CONSTANTS.STORAGE_KEY);
      if (!raw) {
        state = cloneDefault();
        return state;
      }
      const parsed = JSON.parse(raw);
      state = {
        unlockedLevel: Math.max(1, Math.min(4, Number(parsed.unlockedLevel) || 1)),
        completedLevels: parsed.completedLevels && typeof parsed.completedLevels === 'object' ? parsed.completedLevels : {},
        settings: {
          soundEnabled: parsed.settings?.soundEnabled !== undefined ? Boolean(parsed.settings.soundEnabled) : true,
          volume: parsed.settings?.volume !== undefined ? CC.Utils.clamp(Number(parsed.settings.volume), 0, 1) : 0.7,
          showVectors: parsed.settings?.showVectors !== undefined ? Boolean(parsed.settings.showVectors) : true,
          quality: parsed.settings?.quality === 'BALANCED' ? 'BALANCED' : 'HIGH'
        }
      };
    } catch (e) {
      state = cloneDefault();
    }
    return state;
  }

  function save() {
    try {
      localStorage.setItem(CC.CONSTANTS.STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore storage quota errors
    }
  }

  function getState() {
    return state;
  }

  function recordLevelWin(levelId, score, stars, timeSec) {
    const prev = state.completedLevels[levelId];
    const badge = CC.CONSTANTS.BADGES[levelId]?.name || 'Navigator';
    state.completedLevels[levelId] = {
      score: Math.max(prev?.score || 0, Math.round(score)),
      stars: Math.max(prev?.stars || 0, stars),
      bestTime: prev?.bestTime ? Math.min(prev.bestTime, timeSec) : timeSec,
      badge
    };
    if (levelId < 4 && state.unlockedLevel < levelId + 1) {
      state.unlockedLevel = levelId + 1;
    }
    save();
    if (window.CC?.Main?.refreshMenuStats) {
      window.CC.Main.refreshMenuStats();
    }
  }

  function getBestTotalScore() {
    return Object.values(state.completedLevels).reduce((acc, item) => acc + (item.score || 0), 0);
  }

  function getTotalStars() {
    return Object.values(state.completedLevels).reduce((acc, item) => acc + (item.stars || 0), 0);
  }

  function getCompletedCount() {
    return Object.keys(state.completedLevels).length;
  }

  function getHighestRank() {
    for (let i = 4; i >= 1; i--) {
      if (state.completedLevels[i]) {
        return CC.CONSTANTS.BADGES[i].rank;
      }
    }
    return 'INITIATE';
  }

  function updateSettings(partial) {
    Object.assign(state.settings, partial);
    save();
  }

  function resetAll() {
    state = cloneDefault();
    save();
    return state;
  }

  load();

  return {
    load,
    save,
    getState,
    recordLevelWin,
    getBestTotalScore,
    getTotalStars,
    getCompletedCount,
    getHighestRank,
    updateSettings,
    resetAll
  };
})();
