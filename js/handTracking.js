export const HAND_TRACKING_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/';

const INFERENCE_WINDOW = 60;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      script.remove();
      reject(new Error('Hand tracking download timed out'));
    }, 25000);
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error('Hand tracking could not be downloaded'));
    };
    document.head.append(script);
  });
}

function withTimeout(work, ms, message) {
  let timer;
  return Promise.race([
    work,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    })
  ]).finally(() => clearTimeout(timer));
}

function computePercentile(samples, p) {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}

/**
 * Manages webcam permissions, MediaPipe Hands loading/initialization,
 * single-flight latest-frame inference decoupled from rendering,
 * stall detection, lightweight telemetry, and cleanup.
 */
export function createHandTracker({
  videoEl,
  onResults,
  onStatusChange,
  onCameraLost,
  onInitProgress,
  onResetAim,
  onSessionStarted
}) {
  let gestureToken = 0;
  let tracking = false;
  let cameraStarting = false;
  let cameraError = '';
  let videoStream = null;
  let hands = null;
  let fallbackTimer = null;
  let watchTimer = null;
  let rvfcHandle = null;

  // Live performance telemetry (zero allocation overhead on steady state).
  const metrics = {
    cameraFps: 0,
    inferenceFps: 0,
    lastInferenceMs: 0,
    avgInferenceMs: 0,
    p95InferenceMs: 0,
    droppedFrames: 0,
    activeFrameTime: 0
  };
  let infSamples = [];
  let camFrameCount = 0;
  let infDoneCount = 0;
  let lastRateTime = 0;

  function resetMetrics() {
    metrics.cameraFps = 0;
    metrics.inferenceFps = 0;
    metrics.lastInferenceMs = 0;
    metrics.avgInferenceMs = 0;
    metrics.p95InferenceMs = 0;
    metrics.droppedFrames = 0;
    metrics.activeFrameTime = 0;
    infSamples = [];
    camFrameCount = 0;
    infDoneCount = 0;
    lastRateTime = performance.now();
  }

  function updateRates(now) {
    const elapsed = now - lastRateTime;
    if (elapsed >= 1000) {
      metrics.cameraFps = (camFrameCount * 1000) / elapsed;
      metrics.inferenceFps = (infDoneCount * 1000) / elapsed;
      camFrameCount = 0;
      infDoneCount = 0;
      lastRateTime = now;
    }
  }

  function recordInference(ms, now) {
    metrics.lastInferenceMs = ms;
    infSamples.push(ms);
    if (infSamples.length > INFERENCE_WINDOW) infSamples.shift();
    let sum = 0;
    for (let i = 0; i < infSamples.length; i++) sum += infSamples[i];
    metrics.avgInferenceMs = sum / infSamples.length;
    metrics.p95InferenceMs = computePercentile(infSamples, 0.95);
    infDoneCount++;
    updateRates(now);
  }

  function emitStatus() {
    onStatusChange({ cameraError, cameraStarting, tracking });
  }

  function clearTimers() {
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (watchTimer !== null) {
      clearTimeout(watchTimer);
      watchTimer = null;
    }
    if (rvfcHandle !== null && typeof videoEl.cancelVideoFrameCallback === 'function') {
      try {
        videoEl.cancelVideoFrameCallback(rvfcHandle);
      } catch {
        // Ignore if element is already torn down.
      }
      rvfcHandle = null;
    }
  }

  function stop() {
    gestureToken++;
    tracking = false;
    cameraStarting = false;
    clearTimers();
    if (onResetAim) onResetAim();

    if (videoStream) {
      videoStream.getTracks().forEach((track) => track.stop());
      videoStream = null;
    }
    videoEl.srcObject = null;
    videoEl.style.display = 'none';

    const previousHands = hands;
    hands = null;
    // Close asynchronously so a stalled MediaPipe session cannot freeze gameplay.
    if (previousHands && typeof previousHands.close === 'function') {
      setTimeout(() => {
        try {
          Promise.resolve(previousHands.close()).catch(() => {});
        } catch {
          // Ignore close errors during teardown.
        }
      }, 0);
    }
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera requires HTTPS or localhost');
    }

    const token = ++gestureToken;
    cameraStarting = true;
    cameraError = '';
    resetMetrics();
    emitStatus();

    let localHands = null;
    let stream = null;

    try {
      if (!window.Hands) {
        await loadScript(`${HAND_TRACKING_URL}hands.js`);
      }
      if (token !== gestureToken) throw new Error('Cancelled');

      // Prefer 30+ fps at compact resolution for fast, low-latency hand inference.
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 320, max: 640 },
          height: { ideal: 240, max: 480 },
          frameRate: { ideal: 30, max: 60 }
        },
        audio: false
      });

      if (token !== gestureToken) {
        stream.getTracks().forEach((track) => track.stop());
        throw new Error('Cancelled');
      }

      videoStream = stream;
      videoEl.srcObject = stream;
      await withTimeout(videoEl.play(), 12000, 'Camera could not start');
      if (token !== gestureToken) throw new Error('Cancelled');

      // Token-scoped callbacks prevent stale sessions from interfering with a new run.
      localHands = new Hands({ locateFile: (file) => `${HAND_TRACKING_URL}${file}` });
      localHands.setOptions({
        maxNumHands: 1,
        modelComplexity: 0,
        minDetectionConfidence: 0.55,
        minTrackingConfidence: 0.55
      });
      localHands.onResults((results) => {
        if (token === gestureToken && tracking) {
          onResults(results, {
            frameTime: metrics.activeFrameTime,
            inferenceMs: metrics.lastInferenceMs
          });
        }
      });

      hands = localHands;
      tracking = true;
      lastRateTime = performance.now();
      if (onSessionStarted) onSessionStarted(lastRateTime);
      if (onInitProgress) onInitProgress('Loading hand tracker…');

      // Complete first inference before active play starts so model load time
      // does not eat into the player's run.
      const initStart = performance.now();
      metrics.activeFrameTime = initStart;
      await withTimeout(
        localHands.send({ image: videoEl }),
        25000,
        'Hand tracker did not initialize'
      );
      if (token !== gestureToken) throw new Error('Cancelled');
      recordInference(performance.now() - initStart, performance.now());

      cameraStarting = false;
      emitStatus();

      // Single-flight latest-frame scheduler decoupled from requestAnimationFrame:
      // never sleeps arbitrarily after inference and never queues duplicate calls.
      let lastFreshFrame = performance.now();
      let lastMediaTime = videoEl.currentTime;
      let latestFrameTime = lastFreshFrame;
      let hasPendingFrame = false;
      let inFlight = false;
      const supportsRvfc = typeof videoEl.requestVideoFrameCallback === 'function';

      function notifyCameraFrame(mediaTime, arrivalTime) {
        if (mediaTime !== lastMediaTime || arrivalTime - lastFreshFrame > 4) {
          lastMediaTime = mediaTime;
          lastFreshFrame = arrivalTime;
          latestFrameTime = arrivalTime;
          camFrameCount++;
          updateRates(arrivalTime);
          if (inFlight) {
            // Drop stale intermediate frame; the latest video buffer will be sent next.
            if (hasPendingFrame) metrics.droppedFrames++;
            hasPendingFrame = true;
          } else {
            runInference(arrivalTime);
          }
        }
      }

      async function runInference(frameTime) {
        if (!tracking || token !== gestureToken || inFlight || videoEl.readyState < 2) {
          return;
        }
        inFlight = true;
        hasPendingFrame = false;
        metrics.activeFrameTime = frameTime;
        const began = performance.now();

        try {
          await withTimeout(
            localHands.send({ image: videoEl }),
            8000,
            'Hand tracker stopped responding'
          );
          const finished = performance.now();
          recordInference(finished - began, finished);
          inFlight = false;

          if (!tracking || token !== gestureToken) return;
          // If a newer camera frame arrived during inference, process it immediately
          // with zero artificial sleep (yield one macrotask only to keep UI responsive).
          if (hasPendingFrame) {
            fallbackTimer = setTimeout(() => {
              fallbackTimer = null;
              if (tracking && token === gestureToken && hasPendingFrame && !inFlight) {
                runInference(latestFrameTime);
              }
            }, 0);
          }
        } catch (err) {
          inFlight = false;
          if (token !== gestureToken) return;
          stop();
          cameraError = err.message;
          emitStatus();
          if (onCameraLost) onCameraLost('Camera lost • tap Retry camera');
        }
      }

      function listenNextVideoFrame() {
        if (!tracking || token !== gestureToken) return;
        rvfcHandle = videoEl.requestVideoFrameCallback((_now, metadata) => {
          rvfcHandle = null;
          if (!tracking || token !== gestureToken) return;
          const mediaTime =
            metadata && Number.isFinite(metadata.mediaTime)
              ? metadata.mediaTime
              : videoEl.currentTime;
          notifyCameraFrame(mediaTime, performance.now());
          listenNextVideoFrame();
        });
      }

      function pollFallbackFrame() {
        if (!tracking || token !== gestureToken) return;
        if (videoEl.readyState >= 2 && videoEl.currentTime !== lastMediaTime) {
          notifyCameraFrame(videoEl.currentTime, performance.now());
        }
        fallbackTimer = setTimeout(pollFallbackFrame, 12);
      }

      if (supportsRvfc) {
        listenNextVideoFrame();
      } else {
        pollFallbackFrame();
      }

      for (const track of stream.getVideoTracks()) {
        track.addEventListener(
          'ended',
          () => {
            if (token !== gestureToken) return;
            stop();
            cameraError = 'Camera disconnected';
            emitStatus();
            if (onCameraLost) onCameraLost('Camera lost • tap Retry camera');
          },
          { once: true }
        );
      }

      function watchFrames() {
        if (!tracking || token !== gestureToken) return;
        const now = performance.now();
        updateRates(now);
        if (!inFlight && !document.hidden && now - lastFreshFrame > 5000) {
          stop();
          cameraError = 'Camera stopped providing frames';
          emitStatus();
          if (onCameraLost) onCameraLost('Camera stalled • tap Retry camera');
          return;
        }
        watchTimer = setTimeout(watchFrames, 1000);
      }

      watchTimer = setTimeout(watchFrames, 1000);
    } catch (err) {
      if (token === gestureToken) {
        stop();
        cameraStarting = false;
        cameraError = err.message;
        emitStatus();
      } else if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      throw err;
    }
  }

  function clearError() {
    cameraError = '';
    emitStatus();
  }

  function setError(message) {
    cameraError = message;
    emitStatus();
  }

  function setStarting(value) {
    cameraStarting = Boolean(value);
    emitStatus();
  }

  function getMetrics() {
    return { ...metrics };
  }

  return {
    start,
    stop,
    clearError,
    setError,
    setStarting,
    getMetrics,
    isTracking: () => tracking,
    isStarting: () => cameraStarting,
    getError: () => cameraError
  };
}
