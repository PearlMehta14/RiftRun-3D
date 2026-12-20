import {
  WORLDS,
  createFlatMaterial,
  createWorldRenderer,
  getWorldDriftFactor,
  getWorldOscillationFreq,
  getWorldSpeedFactor
} from './worlds.js';
import { createEffectsManager } from './effects.js';
import { buildBestKey } from './storage.js';

export const GAME_CONFIG = {
  mode: 'blast',
  difficulty: 1,
  initialLives: 3,
  waveDurationSeconds: 20,
  maxItems: 18,
  aimLockMs: 70,
  weapon: {
    id: 'pulse',
    name: 'Pulse',
    cooldown: 0.12,
    radius: 0.48,
    spread: 0
  }
};

const rand = (min, max) => min + Math.random() * (max - min);

/**
 * Core game engine owning the single source of truth for game state,
 * the Three.js scene loop, target spawning, hit detection, and lifecycle.
 */
export function createGame({
  scene,
  camera,
  renderer,
  sun,
  scenery,
  audio,
  ui,
  storage,
  handTracker,
  gestures
}) {
  const state = {
    phase: 'menu',
    worldIndex: 0,
    score: 0,
    lives: GAME_CONFIG.initialLives,
    wave: 1,
    combo: 0,
    elapsed: 0,
    spawnClock: 0,
    shotClock: 0,
    invincible: 0,
    trackingNotice: '',
    halfX: 7,
    halfY: 5
  };

  const items = [];
  const target = new THREE.Vector3(0, 0, 2);
  const cursor = new THREE.Vector3(0, 0, 2);
  const raycaster = new THREE.Raycaster();
  const aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2);
  const ndc = new THREE.Vector2();

  const worldRenderer = createWorldRenderer({ scene, sun, scenery });
  const effects = createEffectsManager({
    scene,
    camera,
    feedbackEl: ui.getFeedbackElement(),
    getHalfY: () => state.halfY,
    getCursor: () => cursor
  });

  // Shared geometries and materials reused across falling target instances.
  const assets = {
    hazard: { geo: new THREE.OctahedronGeometry(0.42), mat: createFlatMaterial(0xf04a62, 0.22) },
    drone: { geo: new THREE.IcosahedronGeometry(0.37, 0), mat: createFlatMaterial(0x69edff, 0.42) },
    gem: { geo: new THREE.OctahedronGeometry(0.34), mat: createFlatMaterial(0xa88bff, 0.45) },
    shield: { geo: new THREE.DodecahedronGeometry(0.31, 0), mat: createFlatMaterial(0x57f3a8, 0.5) }
  };

  // Crosshair reticle group.
  const cross = new THREE.Group();
  scene.add(cross);
  const reticleRingGeo = new THREE.TorusGeometry(0.3, 0.035, 8, 32);
  const reticleRingMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  cross.add(new THREE.Mesh(reticleRingGeo, reticleRingMat));

  const reticleCoreGeo = new THREE.SphereGeometry(0.09, 12, 8);
  const reticleCoreMat = new THREE.MeshBasicMaterial({ color: 0x7bf3d6 });
  const reticleCore = new THREE.Mesh(reticleCoreGeo, reticleCoreMat);
  cross.add(reticleCore);

  const reticleTickGeo = new THREE.BoxGeometry(0.045, 0.15, 0.04);
  const reticleTickMat = new THREE.MeshBasicMaterial({ color: 0x7bf3d6 });
  for (let i = 0; i < 4; i++) {
    const tick = new THREE.Mesh(reticleTickGeo, reticleTickMat);
    tick.position.set(Math.cos((i * Math.PI) / 2) * 0.42, Math.sin((i * Math.PI) / 2) * 0.42, 0);
    tick.rotation.z = (i * Math.PI) / 2 - Math.PI / 2;
    cross.add(tick);
  }
  cross.visible = false;

  // Aim sightline laser.
  const aimLaserGeo = new THREE.BufferGeometry();
  aimLaserGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -5, 3, 0, 0, 3], 3));
  const aimLaserMat = new THREE.LineBasicMaterial({
    color: 0x9dffe4,
    transparent: true,
    opacity: 0.36,
    depthTest: false
  });
  const aimLaser = new THREE.Line(aimLaserGeo, aimLaserMat);
  aimLaser.frustumCulled = false;
  aimLaser.visible = false;
  scene.add(aimLaser);

  let rafId = null;
  let initialized = false;
  let prevTime = performance.now();
  let lastRender = 0;
  let frameAverage = 16.67;
  let slowFrames = 0;
  let fastFrames = 0;
  let qualityLevel = 'high'; // 'high' | 'medium' | 'low'
  let renderInterval = 0;    // 0 = native refresh rate (avoids 60 Hz rAF jitter skips)
  let lastLaserX = NaN;
  let lastLaserY = NaN;
  let lastLaserHalfY = NaN;

  // Live performance telemetry (always readable via window.__riftPerf).
  const QUALITY_PIXEL_BUDGET = {
    high: 800000,
    medium: 450000,
    low: 300000
  };
  let pendingCursorFrameTime = 0;
  let cursorLatencyMs = 0;
  let cursorLatencySamples = [];
  let avgCursorLatencyMs = 0;
  let renderFrameCount = 0;
  let renderRateStart = performance.now();
  let renderFps = 0;
  let perfOverlayEl = null;
  let lastPerfPaint = 0;

  function applyPixelRatio() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const budget = QUALITY_PIXEL_BUDGET[qualityLevel] || QUALITY_PIXEL_BUDGET.high;
    const pixelRatio = Math.min(1, Math.sqrt(budget / Math.max(1, width * height)));
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
  }

  function updateAdaptiveQuality(rawMs) {
    if (rawMs <= 0 || rawMs >= 1000) return;
    frameAverage = frameAverage * 0.94 + rawMs * 0.06;

    if (qualityLevel === 'high') {
      if (frameAverage > 28) {
        slowFrames++;
        if (slowFrames > 25) {
          qualityLevel = 'medium';
          renderInterval = 0;
          slowFrames = 0;
          fastFrames = 0;
          applyPixelRatio();
        }
      } else {
        slowFrames = Math.max(0, slowFrames - 1);
      }
    } else if (qualityLevel === 'medium') {
      if (frameAverage > 42) {
        slowFrames++;
        fastFrames = 0;
        if (slowFrames > 25) {
          qualityLevel = 'low';
          // 31 ms avoids dropping frames from slight 30 Hz jitter while capping GPU load.
          renderInterval = 31;
          slowFrames = 0;
          applyPixelRatio();
        }
      } else if (frameAverage < 19) {
        fastFrames++;
        slowFrames = 0;
        if (fastFrames > 45) {
          qualityLevel = 'high';
          renderInterval = 0;
          fastFrames = 0;
          applyPixelRatio();
        }
      }
    } else if (qualityLevel === 'low') {
      if (frameAverage < 28) {
        fastFrames++;
        if (fastFrames > 45) {
          qualityLevel = 'medium';
          renderInterval = 0;
          fastFrames = 0;
          applyPixelRatio();
        }
      } else {
        fastFrames = Math.max(0, fastFrames - 1);
      }
    }
  }

  function updatePerfSnapshot(now) {
    const camMetrics = handTracker.getMetrics ? handTracker.getMetrics() : {};
    const snapshot = {
      cameraFps: Number((camMetrics.cameraFps || 0).toFixed(1)),
      inferenceFps: Number((camMetrics.inferenceFps || 0).toFixed(1)),
      avgInferenceMs: Number((camMetrics.avgInferenceMs || 0).toFixed(1)),
      p95InferenceMs: Number((camMetrics.p95InferenceMs || 0).toFixed(1)),
      lastInferenceMs: Number((camMetrics.lastInferenceMs || 0).toFixed(1)),
      droppedCameraFrames: camMetrics.droppedFrames || 0,
      renderFps: Number(renderFps.toFixed(1)),
      avgFrameMs: Number(frameAverage.toFixed(1)),
      cursorLatencyMs: Number(cursorLatencyMs.toFixed(1)),
      avgCursorLatencyMs: Number(avgCursorLatencyMs.toFixed(1)),
      qualityLevel
    };
    window.__riftPerf = snapshot;

    if (perfOverlayEl && now - lastPerfPaint >= 250) {
      lastPerfPaint = now;
      perfOverlayEl.textContent =
        `CAM ${snapshot.cameraFps}fps | INF ${snapshot.inferenceFps}Hz ` +
        `(${snapshot.avgInferenceMs}ms avg, ${snapshot.p95InferenceMs}ms p95, drop ${snapshot.droppedCameraFrames}) | ` +
        `REN ${snapshot.renderFps}fps | CUR ${snapshot.avgCursorLatencyMs}ms | Q:${snapshot.qualityLevel}`;
    }
  }

  function initPerfOverlay() {
    if (typeof window === 'undefined' || !window.location?.search?.includes('perf=1')) return;
    if (perfOverlayEl) return;
    const el = document.createElement('div');
    el.id = 'perf-stats';
    el.style.cssText =
      'position:fixed;bottom:calc(48px + env(safe-area-inset-bottom));left:12px;z-index:40;' +
      'max-width:calc(100vw - 24px);padding:4px 8px;border-radius:6px;' +
      'background:rgba(5,10,20,0.82);color:#7bf3d6;font:11px/1.3 ui-monospace,monospace;' +
      'pointer-events:none;border:1px solid rgba(123,243,214,0.3);word-break:break-word';
    el.textContent = 'PERF collecting…';
    document.body.append(el);
    perfOverlayEl = el;
  }

  function bestKey() {
    return buildBestKey(WORLDS[state.worldIndex].style, GAME_CONFIG.mode, GAME_CONFIG.difficulty);
  }

  function refreshBest() {
    ui.updateBest(storage.getBest(bestKey()));
  }

  function getMultiplier() {
    return Math.min(5, 1 + Math.floor(state.combo / 5));
  }

  function syncHud() {
    ui.updateHud({
      score: state.score,
      lives: state.lives,
      wave: state.wave,
      multiplier: getMultiplier()
    });
  }

  function syncCameraStatus() {
    ui.setCameraStatus({
      phase: state.phase,
      cameraError: handTracker.getError(),
      cameraStarting: handTracker.isStarting()
    });
  }

  function updateControls() {
    const active = state.phase === 'playing';
    ui.setGameplayVisibility({
      active,
      showVideo: handTracker.isTracking() && active
    });
    cross.visible = active;
    aimLaser.visible = false;
    syncCameraStatus();
    ui.setHint('Index to aim • thumb down to fire • avoid red targets');
  }

  function updateLaser(hasHand) {
    const visible = state.phase === 'playing' && hasHand;
    aimLaser.visible = visible;
    if (!visible) return;

    if (
      cursor.x === lastLaserX &&
      cursor.y === lastLaserY &&
      state.halfY === lastLaserHalfY
    ) {
      return;
    }

    lastLaserX = cursor.x;
    lastLaserY = cursor.y;
    lastLaserHalfY = state.halfY;
    const positions = aimLaserGeo.getAttribute('position');
    positions.setXYZ(0, 0, -state.halfY, 3);
    positions.setXYZ(1, cursor.x, cursor.y, 3);
    positions.needsUpdate = true;
  }

  function aimAt(x, y, frameTime = 0) {
    ndc.set(x * 2 - 1, 1 - y * 2);
    raycaster.setFromCamera(ndc, camera);
    raycaster.ray.intersectPlane(aimPlane, target);
    target.x = THREE.MathUtils.clamp(target.x, -state.halfX + 0.25, state.halfX - 0.25);
    target.y = THREE.MathUtils.clamp(target.y, -state.halfY + 0.25, state.halfY - 0.25);
    // Single-stage filtering lives in gestures.js; copy directly with no extra lerp lag.
    cursor.copy(target);
    if (frameTime > 0) {
      pendingCursorFrameTime = frameTime;
    }
  }

  function removeItem(index) {
    scene.remove(items[index]);
    items.splice(index, 1);
  }

  function clearGame() {
    items.forEach((item) => scene.remove(item));
    items.length = 0;
    effects.clear();
    cross.visible = false;
    aimLaser.visible = false;
    lastLaserX = NaN;
    lastLaserY = NaN;
    lastLaserHalfY = NaN;
  }

  function resetRun() {
    state.trackingNotice = '';
    pendingCursorFrameTime = 0;
    cursorLatencyMs = 0;
    cursorLatencySamples.length = 0;
    avgCursorLatencyMs = 0;
    clearGame();
    state.score = 0;
    state.lives = GAME_CONFIG.initialLives;
    state.wave = 1;
    state.combo = 0;
    state.elapsed = 0;
    state.spawnClock = 0.7;
    state.shotClock = 0;
    state.invincible = 0;
    cursor.set(0, -1, 2);
    target.copy(cursor);
    cross.position.copy(cursor);
    gestures.reset();
    syncHud();
  }

  function spawnTarget() {
    const roll = Math.random();
    const type = roll < 0.08 ? 'shield' : roll < 0.17 ? 'gem' : roll < 0.34 ? 'hazard' : 'drone';
    const asset = assets[type];
    const object = new THREE.Mesh(asset.geo, asset.mat);
    object.position.set(rand(-state.halfX + 0.48, state.halfX - 0.48), state.halfY + 0.5, 2);

    const waveSpeedScale =
      1 + GAME_CONFIG.difficulty * 0.32 + Math.min(state.wave - 1, 12) * 0.11;
    object.userData = {
      type,
      speed: rand(0.85, 1.45) * waveSpeedScale * getWorldSpeedFactor(state.worldIndex),
      baseX: object.position.x,
      drift: rand(-0.38, 0.38) * getWorldDriftFactor(state.worldIndex),
      t: 0
    };

    scene.add(object);
    items.push(object);
  }

  function applyDamage() {
    state.combo = 0;
    state.invincible = 0.35;
    state.lives = Math.max(0, state.lives - 1);
    ui.setNotice('Red target hit • life lost');
    audio.playSfx('hazard');
    syncHud();
    if (state.lives === 0) {
      finishRun();
    }
  }

  function collectTarget(object) {
    const type = object.userData.type;
    if (type === 'hazard') {
      effects.burst(object.position, 0xff536d);
      applyDamage();
      return;
    }
    if (type === 'shield') {
      state.combo++;
      const gain = 3 * getMultiplier();
      state.score += gain;
      ui.setNotice(`Green bonus +${gain}`);
      audio.playSfx('bonus');
      effects.burst(object.position, 0x57f3a8);
      syncHud();
      return;
    }
    state.combo++;
    const gain = (type === 'gem' ? 5 : 2) * getMultiplier();
    state.score += gain;
    audio.playSfx(type === 'gem' ? 'gem' : 'hit');
    if (state.combo % 5 === 0) {
      audio.playSfx('combo');
    }
    effects.burst(object.position, type === 'gem' ? 0xa88bff : 0xffd45c);
    ui.setNotice(`+${gain}${state.combo >= 5 ? `  •  ${state.combo} streak` : ''}`);
    syncHud();
  }

  function shoot() {
    const gestureState = gestures.getState();
    if (state.phase !== 'playing' || state.shotClock > 0 || !gestureState.handDetected) {
      return;
    }

    // Lock target to last displayed cursor position to match original aim-freeze behavior.
    target.copy(cursor);
    const weapon = GAME_CONFIG.weapon;
    state.shotClock = weapon.cooldown;
    reticleCoreMat.color.setHex(0xffffff);
    audio.playSfx('shot');

    let hit = false;
    let hitRed = false;
    const offsets = weapon.spread ? [-0.64, 0, 0.64] : [0];

    for (const offset of offsets) {
      const x = cursor.x + offset;
      effects.beam(x);

      let closestIndex = -1;
      let bestDistance = weapon.radius + 0.33;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const dist = Math.hypot(item.position.x - x, item.position.y - cursor.y);
        if (dist < bestDistance) {
          bestDistance = dist;
          closestIndex = i;
        }
      }

      if (closestIndex >= 0) {
        hit = true;
        const hitObject = items[closestIndex];
        hitRed = hitRed || hitObject.userData.type === 'hazard';
        removeItem(closestIndex);
        collectTarget(hitObject);
        if (state.phase !== 'playing') break;
      }
    }

    effects.showShotFeedback(hit, hitRed);
    if (!hit) {
      audio.playSfx('miss');
    }
  }

  function finishRun() {
    state.phase = 'over';
    audio.playSfx('over');
    storage.record(bestKey(), state.score);
    handTracker.stop();
    clearGame();
    updateControls();
    refreshBest();
    ui.showOverlay({
      subtitle: 'Try a new world or beat your best score.',
      showResume: false,
      startText: 'Play again',
      resultHtml:
        `<strong>${state.score} points</strong> &nbsp; • &nbsp; ` +
        `Wave ${state.wave} &nbsp; • &nbsp; ${Math.floor(state.elapsed)}s survived`
    });
  }

  function renderWorldMenu() {
    ui.renderWorlds(state.worldIndex, storage.getBest(bestKey()));
  }

  function abandonPause() {
    handTracker.stop();
    clearGame();
    state.phase = 'menu';
    ui.setResumeButton({ hidden: true });
    ui.setStartButton({ text: 'Play with camera' });
    ui.setSubtitle('Aim with your index finger. Lower your thumb to fire. Avoid red targets.');
  }

  function selectWorld(index) {
    if (state.phase === 'paused') abandonPause();
    state.worldIndex = index;
    audio.unlock();
    audio.playSfx('select');
    worldRenderer.buildWorld(state.worldIndex);
    renderWorldMenu();
  }

  async function start() {
    if (state.phase === 'starting') return;
    state.phase = 'starting';
    ui.setStartButton({ disabled: true, text: 'Preparing…' });
    ui.setMessage('');
    audio.unlock();
    audio.playSfx('select');

    try {
      handTracker.stop();
      await handTracker.start();
      resetRun();
      state.phase = 'playing';
      audio.resetMusic(true);
      audio.playSfx('start');
      handTracker.clearError();
      ui.hideOverlay();
      ui.setNotice('Point index finger and raise thumb');
      updateControls();
    } catch (err) {
      handTracker.stop();
      state.phase = 'menu';
      ui.setMessage(`${err.message}. Open the game over HTTPS or localhost and allow camera access.`);
    } finally {
      ui.setStartButton({ disabled: false, text: 'Play with camera' });
    }
  }

  function pause() {
    if (state.phase !== 'playing') return;
    state.phase = 'paused';
    audio.playSfx('pause');
    handTracker.stop();
    ui.showOverlay({
      subtitle: 'Paused. Resume or choose another world.',
      showResume: true,
      startText: 'New run',
      resultHtml: null
    });
    updateControls();
  }

  async function resume() {
    if (state.phase !== 'paused') return;
    audio.unlock();
    if (!handTracker.isTracking()) {
      ui.setResumeButton({ disabled: true });
      ui.setStartButton({ disabled: true });
      try {
        await handTracker.start();
      } catch {
        handTracker.stop();
        ui.setMessage('Camera could not restart. Check permission and start a new run.');
        return;
      } finally {
        ui.setResumeButton({ disabled: false });
        ui.setStartButton({ disabled: false });
      }
    }
    state.phase = 'playing';
    audio.resetMusic(false);
    audio.playSfx('resume');
    ui.hideOverlay();
    ui.setResumeButton({ hidden: true });
    updateControls();
    ui.setNotice('Back in action');
  }

  async function retryCamera() {
    if (state.phase !== 'playing' || handTracker.isStarting()) return;
    handTracker.setStarting(true);
    syncCameraStatus();
    try {
      handTracker.stop();
      await handTracker.start();
      if (state.phase === 'playing') {
        ui.setVideoVisible(true);
        ui.setNotice('Camera restored • aim with index finger');
      }
    } catch (err) {
      handTracker.setError(err.message);
      ui.setNotice('Camera unavailable • retry when ready');
    } finally {
      handTracker.setStarting(false);
      syncCameraStatus();
    }
  }

  function toggleSound() {
    const isMuted = audio.toggleMute();
    ui.setSoundState(isMuted);
  }

  function handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const aspect = width / height;

    state.halfY = 5;
    state.halfX = state.halfY * aspect;
    if (state.halfX < 2.4) {
      state.halfX = 2.4;
      state.halfY = state.halfX / aspect;
    }

    camera.left = -state.halfX;
    camera.right = state.halfX;
    camera.top = state.halfY;
    camera.bottom = -state.halfY;
    camera.updateProjectionMatrix();

    applyPixelRatio();

    target.x = THREE.MathUtils.clamp(target.x, -state.halfX + 0.4, state.halfX - 0.4);
    target.y = THREE.MathUtils.clamp(target.y, -state.halfY + 0.4, state.halfY - 0.4);
    items.forEach((item) => {
      item.position.x = THREE.MathUtils.clamp(item.position.x, -state.halfX + 0.45, state.halfX - 0.45);
      item.userData.baseX = item.position.x;
    });
  }

  function handleKeyDown(event) {
    if (event.code === 'Escape' && state.phase === 'playing') {
      event.preventDefault();
      pause();
    }
  }

  function handlePageHide() {
    handTracker.stop();
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);

    const rawMs = Math.max(0, now - prevTime);
    const dt = Math.min(rawMs / 1000, 0.1);
    prevTime = now;
    const timeSec = now / 1000;

    updateAdaptiveQuality(rawMs);

    worldRenderer.updateDecor(timeSec, dt);

    let hasHand = false;
    if (state.phase === 'playing') {
      hasHand = gestures.hasActiveHand(now);
      if (!hasHand) {
        gestures.clearHandDetection();
        const message = handTracker.getError()
          ? 'Camera lost • tap Retry camera'
          : handTracker.isStarting()
            ? 'Connecting camera…'
            : 'Show your hand • game continues';
        if (message !== state.trackingNotice) {
          state.trackingNotice = message;
          ui.setNotice(message);
        }
      } else if (state.trackingNotice) {
        state.trackingNotice = '';
        ui.setNotice('Aim with index • lower thumb to shoot');
      }

      // Game time, spawning, and falling targets continue regardless of hand detection.
      cross.visible = true;
      state.elapsed += dt;

      const nextWave = 1 + Math.floor(state.elapsed / GAME_CONFIG.waveDurationSeconds);
      if (nextWave !== state.wave) {
        state.wave = nextWave;
        audio.playSfx('wave');
        syncHud();
        if (hasHand) ui.setNotice(`Wave ${state.wave}`);
      }

      const gestureState = gestures.getState();
      cross.position.copy(cursor);
      reticleCoreMat.color.setHex(
        state.invincible > 0
          ? 0xff6e8a
          : state.shotClock > 0
            ? 0xffffff
            : hasHand && gestureState.triggerReady
              ? 0x7bf3d6
              : 0xffc97b
      );

      state.invincible = Math.max(0, state.invincible - dt);
      state.shotClock = Math.max(0, state.shotClock - dt);

      state.spawnClock -= dt;
      if (state.spawnClock <= 0) {
        if (items.length < GAME_CONFIG.maxItems) {
          spawnTarget();
        }
        state.spawnClock = Math.max(
          0.3,
          1.08 - GAME_CONFIG.difficulty * 0.18 - (state.wave - 1) * 0.045
        );
      }

      const oscillationFreq = getWorldOscillationFreq(state.worldIndex);
      for (let i = items.length - 1; i >= 0 && state.phase === 'playing'; i--) {
        const item = items[i];
        const data = item.userData;
        data.t += dt;
        item.position.y -= dt * data.speed;
        item.position.x = THREE.MathUtils.clamp(
          data.baseX + Math.sin(data.t * oscillationFreq) * data.drift,
          -state.halfX + 0.3,
          state.halfX - 0.3
        );
        item.rotation.y += dt * 2.4;
        item.rotation.z += dt * 0.55;

        if (item.position.y < -state.halfY - 0.52) {
          removeItem(i);
          if (data.type === 'drone' || data.type === 'gem' || data.type === 'shield') {
            state.combo = 0;
            syncHud();
          }
        }
      }
    }

    effects.update(dt);
    audio.updateMusic();

    if (renderInterval === 0 || now - lastRender >= renderInterval) {
      updateLaser(hasHand);
      renderer.render(scene, camera);
      lastRender = now;

      renderFrameCount++;
      const rateElapsed = now - renderRateStart;
      if (rateElapsed >= 1000) {
        renderFps = (renderFrameCount * 1000) / rateElapsed;
        renderFrameCount = 0;
        renderRateStart = now;
      }

      if (pendingCursorFrameTime > 0) {
        cursorLatencyMs = Math.max(0, performance.now() - pendingCursorFrameTime);
        pendingCursorFrameTime = 0;
        cursorLatencySamples.push(cursorLatencyMs);
        if (cursorLatencySamples.length > 60) cursorLatencySamples.shift();
        let sum = 0;
        for (let i = 0; i < cursorLatencySamples.length; i++) sum += cursorLatencySamples[i];
        avgCursorLatencyMs = sum / cursorLatencySamples.length;
      }

      updatePerfSnapshot(now);
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pagehide', handlePageHide);
    handleResize();
    initPerfOverlay();
    worldRenderer.buildWorld(state.worldIndex);
    renderWorldMenu();
    prevTime = performance.now();
    renderRateStart = prevTime;
    rafId = requestAnimationFrame(animate);
  }

  function destroy() {
    if (!initialized) return;
    initialized = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (perfOverlayEl) {
      perfOverlayEl.remove();
      perfOverlayEl = null;
    }
    if (typeof window !== 'undefined' && '__riftPerf' in window) {
      delete window.__riftPerf;
    }
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('pagehide', handlePageHide);
    handTracker.stop();
    clearGame();
    worldRenderer.dispose();
    effects.dispose();
    Object.values(assets).forEach((asset) => {
      asset.geo.dispose();
      asset.mat.dispose();
    });
    reticleRingGeo.dispose();
    reticleRingMat.dispose();
    reticleCoreGeo.dispose();
    reticleCoreMat.dispose();
    reticleTickGeo.dispose();
    reticleTickMat.dispose();
    aimLaserGeo.dispose();
    aimLaserMat.dispose();
  }

  return {
    init,
    destroy,
    start,
    pause,
    resume,
    selectWorld,
    retryCamera,
    toggleSound,
    aimAt,
    shoot,
    syncCameraStatus,
    getState: () => ({ ...state })
  };
}
