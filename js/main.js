import { WORLDS } from './worlds.js';
import { createScoreStorage } from './storage.js';
import { createAudioManager } from './audio.js';
import { createGestureProcessor } from './gestures.js';
import { createHandTracker } from './handTracking.js';
import { createUI } from './ui.js';
import { createGame } from './game.js';

function bootstrap() {
  let game = null;

  const storage = createScoreStorage();

  const ui = createUI({
    worlds: WORLDS,
    onSelectWorld: (index) => game?.selectWorld(index),
    onStart: () => game?.start(),
    onResume: () => game?.resume(),
    onPause: () => game?.pause(),
    onRetryCamera: () => game?.retryCamera(),
    onToggleSound: () => game?.toggleSound()
  });

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-7, 7, 5, -5, 0.1, 100);
  camera.position.set(0, 0, 18);
  camera.lookAt(0, 0, 0);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance'
    });
    ui.getStageElement().append(renderer.domElement);
  } catch (err) {
    ui.setMessage('3D graphics are unavailable. Enable WebGL or use another browser.');
    ui.setStartButton({ disabled: true });
    throw err;
  }

  renderer.setPixelRatio(1);
  renderer.setClearColor(0x9bd6ef);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x52618c, 2.0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  sun.position.set(-6, 10, 9);
  scene.add(sun);

  const scenery = new THREE.Group();
  scene.add(scenery);

  const videoEl = ui.getVideoElement();

  const audio = createAudioManager({
    getWorldIndex: () => (game ? game.getState().worldIndex : 0),
    getPhase: () => (game ? game.getState().phase : 'menu')
  });

  let handTracker = null;

  const gestures = createGestureProcessor({
    getVideoDimensions: () => ({
      width: videoEl.videoWidth,
      height: videoEl.videoHeight
    }),
    getPhase: () => (game ? game.getState().phase : 'menu'),
    getShotClock: () => (game ? game.getState().shotClock : 0),
    isTracking: () => (handTracker ? handTracker.isTracking() : false),
    onPoseReady: () => ui.setNotice('Index to aim • lower thumb to shoot'),
    onFire: () => game?.shoot(),
    onAim: (x, y, frameTime) => game?.aimAt(x, y, frameTime)
  });

  handTracker = createHandTracker({
    videoEl,
    onResults: (results, meta) => gestures.processResults(results, performance.now(), meta),
    onStatusChange: () => game?.syncCameraStatus(),
    onCameraLost: (notice) => ui.setNotice(notice),
    onInitProgress: (text) => {
      if (game && game.getState().phase === 'starting') {
        ui.setStartButton({ text });
      }
    },
    onResetAim: () => {
      gestures.clearHandDetection();
      gestures.reset();
    },
    onSessionStarted: (timestamp) => gestures.markHandDetected(timestamp)
  });

  game = createGame({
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
  });

  game.init();
}

bootstrap();
