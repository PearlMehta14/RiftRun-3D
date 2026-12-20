const STORAGE_KEY = 'riftRunHighs';

/**
 * Loads the persisted high-score map from localStorage safely.
 * Returns an empty object if storage is unavailable or corrupted.
 */
function readHighScoreMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Builds the storage key matching the original RiftRun-3D format.
 */
export function buildBestKey(worldStyle, mode = 'blast', difficulty = 1) {
  return `${worldStyle}-${mode}-${difficulty}`;
}

/**
 * Creates a high-score store backed by localStorage.
 */
export function createScoreStorage() {
  const highs = readHighScoreMap();

  function getBest(key) {
    return Number(highs[key]) || 0;
  }

  function record(key, score) {
    if (score > getBest(key)) {
      highs[key] = score;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(highs));
      } catch {
        // Ignore quota or privacy-mode storage errors.
      }
      return true;
    }
    return false;
  }

  return { getBest, record };
}
