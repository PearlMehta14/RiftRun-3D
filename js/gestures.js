const REQUIRED_LANDMARKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const INDEX_LANDMARKS = [5, 6, 7, 8];
const THUMB_LANDMARKS = [2, 3, 4];
const HAND_LOST_TIMEOUT_MS = 650;
const POSE_GAP_RESET_MS = 750;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * Single-stage, low-latency adaptive pointer filter with no multi-frame buffer.
 * - Sub-pixel stationary tremor inside the tiny dead zone is ignored.
 * - Outside the dead zone, the full delta is used (no asymptotic offset lag).
 * - Deliberate movements follow index fingertip landmark 8 nearly 1:1 on the
 *   very first frame; tiny drifts get light damping to prevent jitter.
 */
export function createAimFilter() {
  let value = null;
  let lastTime = null;

  return {
    reset() {
      value = null;
      lastTime = null;
    },
    update(x, y, now) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(now)) {
        return value;
      }
      x = clamp01(x);
      y = clamp01(y);
      if (!value || now - lastTime > 350) {
        value = { x, y };
        lastTime = now;
        return { ...value };
      }

      const dt = Math.max(1 / 120, Math.min(0.1, (now - lastTime) / 1000));
      lastTime = now;
      const dx = x - value.x;
      const dy = y - value.y;
      const d = Math.hypot(dx, dy);
      const deadZone = 0.0018;

      if (d <= deadZone) {
        return { ...value };
      }

      // Snap fast on deliberate moves (tau ~ 4 ms), damp softly on tiny jitters (tau ~ 16 ms).
      const speedFactor = Math.min(1, (d - deadZone) / 0.022);
      const tau = 0.016 - 0.012 * speedFactor;
      const gain = 1 - Math.exp(-dt / tau);
      value.x = clamp01(value.x + dx * gain);
      value.y = clamp01(value.y + dy * gain);

      return { ...value };
    }
  };
}

/**
 * Pistol-pose trigger: index stays extended while thumb lowers toward the
 * palm/index knuckle. Distances normalized by palm length keep the trigger
 * independent from hand translation and most camera rotations.
 */
export function createThumbTrigger() {
  let baseline = null;
  let baseStraight = 1;
  let armed = false;
  let locked = false;
  let low = 1e9;
  let lastTime = null;
  let bendOnly = false;

  function reset() {
    baseline = null;
    baseStraight = 1;
    armed = false;
    locked = false;
    low = 1e9;
    lastTime = null;
    bendOnly = false;
  }

  return {
    reset,
    update(gap, straight, now) {
      if (!Number.isFinite(gap) || !Number.isFinite(straight)) {
        reset();
        return { aim: false, fire: false, ready: false };
      }
      if (lastTime !== null && now - lastTime > POSE_GAP_RESET_MS) {
        reset();
      }
      lastTime = now;

      if (locked) {
        low = Math.min(low, gap);
        const released = bendOnly
          ? gap >= 0.4
          : gap >= Math.max(0.4, baseline - 0.085, low + 0.1);
        if (released && straight > 0.77) {
          locked = false;
          armed = true;
          baseline = gap;
          baseStraight = straight;
          bendOnly = false;
          return { aim: true, fire: false, ready: true };
        }
        return { aim: true, fire: false, ready: false };
      }

      if (!armed) {
        if (gap >= 0.4 && straight > 0.73) {
          baseline = gap;
          baseStraight = straight;
          armed = true;
        }
        return { aim: true, fire: false, ready: armed };
      }

      const drop = baseline - gap;
      const gapPull = drop >= Math.max(0.12, baseline * 0.2);
      const bendPull =
        (baseStraight - straight > 0.2 && straight < 0.68) ||
        (drop > 0.075 && straight < 0.67);

      if (gapPull || bendPull) {
        locked = true;
        low = gap;
        bendOnly = !gapPull;
        return { aim: false, fire: true, ready: false };
      }

      // Allow the thumb to rest partway down without blocking cursor aiming.
      if (drop > 0.045 || baseStraight - straight > 0.11 || straight < 0.7) {
        return { aim: true, fire: false, ready: false };
      }

      baseline = Math.max(gap, baseline * 0.975);
      baseStraight = Math.max(straight, baseStraight * 0.985);
      return { aim: true, fire: false, ready: true };
    }
  };
}

/**
 * Aspect-corrected 3D Euclidean distance between two MediaPipe landmarks.
 */
export function landmarkDistance(a, b, aspect) {
  return Math.hypot(
    (a.x - b.x) * aspect,
    a.y - b.y,
    ((a.z || 0) - (b.z || 0)) * aspect
  );
}

/**
 * Ratio of end-to-end distance to total bone path length (1.0 = straight).
 */
export function fingerStraightness(landmarks, indices, aspect) {
  const points = indices.map((i) => landmarks[i]);
  let path = 0;
  for (let i = 1; i < points.length; i++) {
    path += landmarkDistance(points[i - 1], points[i], aspect);
  }
  return path > 1e-6
    ? landmarkDistance(points[0], points[points.length - 1], aspect) / path
    : 0;
}

/**
 * Coordinates landmark validation, continuous index-finger aiming (landmark 8),
 * and non-blocking thumb-trigger firing. When a shot fires, the crosshair
 * position at the instant of firing is preserved for that shot, and aiming
 * resumes immediately on the next camera frame.
 */
export function createGestureProcessor({
  getVideoDimensions,
  getPhase,
  getShotClock,
  isTracking,
  onPoseReady,
  onFire,
  onAim
}) {
  const aimFilter = createAimFilter();
  const thumbTrigger = createThumbTrigger();

  let handDetected = false;
  let handLast = 0;
  let validPose = false;
  let triggerReady = false;

  function reset() {
    aimFilter.reset();
    thumbTrigger.reset();
    validPose = false;
    triggerReady = false;
  }

  function clearHandDetection() {
    handDetected = false;
    triggerReady = false;
  }

  function processResults(results, now = performance.now(), meta = null) {
    if (!isTracking()) return;

    const landmarks = results.multiHandLandmarks?.[0];
    const dims = getVideoDimensions();
    const aspect = dims.width && dims.height ? dims.width / dims.height : 4 / 3;
    const usable =
      landmarks &&
      REQUIRED_LANDMARKS.every(
        (i) =>
          landmarks[i] &&
          Number.isFinite(landmarks[i].x) &&
          Number.isFinite(landmarks[i].y)
      );

    if (!usable) {
      triggerReady = false;
      thumbTrigger.reset();
      validPose = false;
      if (now - handLast > HAND_LOST_TIMEOUT_MS) {
        handDetected = false;
        aimFilter.reset();
      }
      return;
    }

    const oldGap = now - handLast;
    handDetected = true;
    handLast = now;

    let fire = false;
    // Thumb trigger state is evaluated independently and never blocks aiming.
    if (fingerStraightness(landmarks, INDEX_LANDMARKS, aspect) >= 0.57) {
      if (!validPose || oldGap > POSE_GAP_RESET_MS) {
        thumbTrigger.reset();
        validPose = true;
        if (getPhase() === 'playing') onPoseReady();
      }
      const palm = Math.max(0.035, landmarkDistance(landmarks[0], landmarks[9], aspect));
      const thumbGap =
        (landmarkDistance(landmarks[4], landmarks[5], aspect) * 0.65 +
          landmarkDistance(landmarks[4], landmarks[9], aspect) * 0.35) /
        palm;
      const straight = fingerStraightness(landmarks, THUMB_LANDMARKS, aspect);
      const action = thumbTrigger.update(thumbGap, straight, now);
      triggerReady = action.ready;
      fire = action.fire;
    } else {
      triggerReady = false;
      thumbTrigger.reset();
      validPose = false;
    }

    if (fire && getPhase() === 'playing' && getShotClock() <= 0) {
      // Preserve the exact crosshair position at the instant of firing;
      // the very next camera frame resumes index-finger aiming immediately.
      onFire();
      return;
    }

    const filtered = aimFilter.update(1 - landmarks[8].x, landmarks[8].y, now);
    if (filtered) {
      onAim(filtered.x, filtered.y, meta?.frameTime ?? now);
    }
  }

  function hasActiveHand(now) {
    return handDetected && now - handLast <= HAND_LOST_TIMEOUT_MS;
  }

  function markHandDetected(now = performance.now()) {
    handDetected = false;
    handLast = now;
  }

  function getState() {
    return {
      handDetected,
      handLast,
      validPose,
      triggerReady
    };
  }

  return {
    reset,
    clearHandDetection,
    processResults,
    hasActiveHand,
    markHandDetected,
    getState
  };
}
