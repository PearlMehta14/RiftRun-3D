# Rift Run

**Rift Run** is a browser-based 3D target-shooting arcade game controlled by real-time hand gestures through your webcam. Built with vanilla HTML, CSS, ES modules, **Three.js**, and **MediaPipe Hands**, it tracks your index finger to aim and detects a thumb-down "pistol trigger" gesture to fire—with no build step, backend, database, or runtime dependencies.

> **Repository:** [github.com/PearlMehta14/RiftRun-3D](https://github.com/PearlMehta14/RiftRun-3D)

---

## Features

- **Real-Time Hand-Gesture Controls** — Single-hand landmark tracking via MediaPipe Hands (`@mediapipe/hands`). Point with your index finger to aim and lower your thumb to fire.
- **Low-Latency Aim Pipeline** — Decoupled, single-flight, latest-frame camera scheduling (`requestVideoFrameCallback` with fallback poll), single-stage adaptive fingertip filtering, zero double smoothing, and immediate post-shot aim resumption.
- **5 Unique 3D Worlds** — Distinct low-poly WebGL environments with unique scenery, lighting, fog, ambient scales, and target physics.
- **Adaptive Rendering Quality** — Renders at native refresh rate (60/120 Hz) on capable devices and automatically adjusts pixel budget (800k → 450k → 300k px) on slower hardware.
- **Wave & Combo System** — Progressive waves begin every 20 seconds with faster spawns and speeds. Chain hits to build your score multiplier up to **×5**.
- **Procedural Audio** — Synthesized Web Audio API sound effects and quiet world-specific ambient notes with mute toggle and zero external audio files.
- **Local High Scores** — Per-world best scores stored locally in your browser via `localStorage`.
- **Resilient Gameplay & Camera Recovery** — Gameplay continues if hand tracking is temporarily lost, with a built-in **Retry camera** button, pause/resume, and restart.
- **Responsive Design** — Adapts from narrow portrait phones (`320px+`) and short landscape phones to tablets and widescreen desktops (`1920px+`).
- **Optional Performance Telemetry** — Append `?perf=1` to the URL (or read `window.__riftPerf` in DevTools) to inspect live camera FPS, inference latency, render FPS, cursor latency, and quality tier. Hidden during normal play.

---

## Gesture Controls

1. Select a world and click **Play with camera**.
2. Grant webcam permission when prompted and wait for MediaPipe Hands to initialize.
3. Hold your hand in view of the camera:
   - **Aim:** Extend and move your **index finger** (mirrored horizontally so screen movement matches your hand).
   - **Fire:** Lower your **thumb** toward your palm/index knuckle. Raise your thumb again to re-arm. Aiming is preserved at the instant of firing and resumes immediately on the next camera frame.
   - **Pause:** Click **Pause** or press `Esc`.

### Reticle Color Cues

| Color | Meaning |
| --- | --- |
| **Mint green** | Hand detected and thumb trigger is armed/ready to fire |
| **Amber** | Hand detected, waiting for thumb to raise/re-arm |
| **White** | Shot cooldown active |
| **Pink** | Brief invulnerability window after hitting a red hazard |

---

## Gameplay & Scoring Rules

- **Lives:** You start each run with **3 lives** (`♥♥♥`).
- **Red Hazard Hit:** Deducts **1 life** and resets your combo streak. **3 red hazard hits** end the run (**Game Over**).
- **Missed Shots / Falling Targets:** Do **not** deduct lives. Letting a scoring target fall off the bottom of the screen only resets your combo streak.
- **Continuous Play:** If hand detection is temporarily lost or the camera stalls, the game does **not** pause—targets keep falling until your hand returns or you tap **Retry camera**.
- **Waves:** A new wave begins every **20 seconds**, increasing spawn rate and falling speed (speed scaling caps after wave 13).
- **Combo Multiplier:** Increments from `×1` to **×5** (`1 + floor(combo / 5)`, capped at `5`). On each scoring hit, `combo` increments before the multiplier is applied.

| Target | Appearance | Points / Effect |
| --- | --- | --- |
| **Drone** | Cyan icosahedron | `+2 × multiplier` |
| **Green Bonus** | Green dodecahedron | `+3 × multiplier` |
| **Gem** | Purple octahedron | `+5 × multiplier` |
| **Red Hazard** | Red octahedron | **−1 life** and resets combo |

---

## Worlds

| World | Theme | Gameplay Behavior |
| --- | --- | --- |
| **Sky Isles** | Floating islands, trees & drifting clouds | Gentle drift (baseline speed & drift) |
| **Ember Dunes** | Desert mesas, cacti & warm clouds | Sideways gusts (`1.13×` fall speed, `3.2×` drift) |
| **Frost Realm** | Ice spires, frost crystals & clouds | Crystal glacier arena (baseline speed & drift) |
| **Neon District** | Night cityscape, glowing strips & stars | Fast zigzag targets (`2.6×` drift, `4.2 rad/s` oscillation) |
| **Orbit Zero** | Ringed planet, moon rocks & starfield | Low gravity (`0.70×` fall speed) |

---

## Technology Stack

- **HTML5 & CSS3** — Semantic UI markup, animations, and responsive media queries.
- **Vanilla JavaScript (ES Modules)** — Modular, acyclic architecture with zero build step.
- **[Three.js](https://threejs.org/) r160** (MIT License) — Bundled locally in `vendor/three.min.js`.
- **[MediaPipe Hands](https://developers.google.com/mediapipe)** (`0.4.1675469240` via jsDelivr CDN) — Real-time browser hand-landmark detection.
- **Web Audio API** — Procedural sound synthesis with automatic node disposal.
- **localStorage** — Client-side high-score storage (`riftRunHighs`).

---

## Project Structure

```text
RiftRun-3D/
├── index.html          # HTML structure and stylesheet/script references only
├── css/
│   └── style.css       # Styling, animations, and responsive layouts
├── js/
│   ├── main.js         # Application initialization and module wiring
│   ├── game.js         # Game state, rAF loop, adaptive quality, spawning, collisions
│   ├── worlds.js       # 5 world definitions, cached materials, scenery animation
│   ├── handTracking.js # Webcam permissions, latest-frame MediaPipe scheduler, recovery
│   ├── gestures.js     # Landmark validation, low-latency aim filter, thumb trigger
│   ├── audio.js        # Procedural SFX, world-specific ambient scales, mute toggle
│   ├── effects.js      # Laser beams, burst particles, HIT/MISS/−1 LIFE popups
│   ├── ui.js           # Menu, HUD, pause/resume, and game-over DOM management
│   └── storage.js      # localStorage high-score persistence
├── vendor/
│   └── three.min.js    # Bundled Three.js r160 (MIT license preserved)
├── tests/
│   ├── verify.mjs      # Automated static, syntax, lifecycle & gameplay regression suite
│   └── benchmark.mjs   # Simulated cursor scheduling & aim-filter benchmark
├── .gitignore          # OS, editor, log, and temp ignores
└── README.md           # Project documentation
```

---

## Module Responsibilities

| Module | Responsibility | Imports |
| --- | --- | --- |
| `js/main.js` | Composition root: sets up Three.js scene/camera/renderer, handles WebGL fallback, wires modules, and starts the game. | `worlds.js`, `storage.js`, `audio.js`, `gestures.js`, `handTracking.js`, `ui.js`, `game.js` |
| `js/game.js` | Single source of truth for state; owns `requestAnimationFrame` loop, adaptive pixel budget, targets, collisions, scoring, waves, lives, pause/resume/restart, `?perf=1` telemetry, and cleanup. | `worlds.js`, `effects.js`, `storage.js` |
| `js/worlds.js` | Defines the 5 worlds, caches materials per build, animates clouds/islands, and exposes world speed/drift/oscillation factors. | — |
| `js/handTracking.js` | Manages webcam stream, loads MediaPipe Hands, schedules single-flight latest-frame inference decoupled from rendering, detects stalls/disconnects, records camera/inference metrics, and cleans up resources. | — |
| `js/gestures.js` | Validates hand landmarks, runs the single-stage adaptive fingertip filter, detects the thumb-down pistol trigger, preserves crosshair position on fire frames, and resumes aiming immediately on the next frame. | — |
| `js/audio.js` | Single `AudioContext` + master gain node, auto-disconnecting SFX/music nodes, world-specific ambient scales, and mute toggle. | — |
| `js/effects.js` | Laser beams, explosion particle bursts, and projected `HIT` / `MISS` / `−1 LIFE` popups with GPU disposal. | — |
| `js/ui.js` | Manages the 21 DOM elements for start overlay, world cards, HUD counters, notices, hints, sound button, retry-camera button, pause/resume, and results. | — |
| `js/storage.js` | Safe `localStorage` read/write helpers for per-world high scores (`riftRunHighs`). | — |

---

## Running Locally

Serve the project over **`localhost`** or **HTTPS** (browsers block `getUserMedia` and ES modules over `file://`). No build step or runtime packages are needed.

```bash
git clone https://github.com/PearlMehta14/RiftRun-3D.git
cd RiftRun-3D
```

Start any static file server (Python is only used as an optional local dev server—the app itself has no Python dependency):

- **Python:**
  ```bash
  python -m http.server 8000
  ```
- **Node.js:**
  ```bash
  npx serve .
  ```

Open `http://localhost:8000` (or `http://localhost:8000/?perf=1` to enable the live telemetry readout).

### Running Automated Tests & Benchmarks (Node.js)

```bash
node tests/verify.mjs
node tests/benchmark.mjs
```

---

## Hosting (Netlify)

RiftRun-3D is a pure static frontend compatible with Netlify with no build configuration required:

- **Build command:** *(leave empty)*
- **Publish directory:** `.` (repository root)
- **Environment variables / API keys:** *(none required)*
- **HTTPS:** Provided automatically by Netlify, enabling webcam access (`getUserMedia`) out of the box.

No backend, database, Python runtime, or bundler is required.

---

## Camera Privacy

All webcam video is processed locally inside your browser by MediaPipe Hands to compute hand landmark coordinates. No video, images, or personal data are recorded, saved, or sent to any server.

---

## Testing Status

| Test Category | Status | Details |
| --- | --- | --- |
| **Static / security / hygiene audit** | Passed | Verified file structure, relative-only asset paths, 21 DOM IDs, balanced CSS braces, zero secrets/API keys/console logs in `js/`, and preserved MIT license header in `vendor/three.min.js`. |
| **Syntax & module graph checks** | Passed | `node --check` passed on all 9 ES modules; DFS confirmed zero circular dependencies. |
| **Automated regression suite (`tests/verify.mjs`)** | Passed | Tested `storage.js`, `audio.js` (SFX, music, mute, node disconnect), `gestures.js` (filter, trigger, preserve-on-fire, immediate-resume, timeout), `handTracking.js` (single-flight init, track stop, session close), and `game.js` (5 worlds, single rAF/listeners, wave scaling, hand-lost continuity, pause/resume, adaptive quality step-down, scoring, 3-hit Game Over, restart, `destroy()` cleanup). |
| **Simulated pipeline benchmark (`tests/benchmark.mjs`)** | Passed | Confirmed latest-frame scheduling rates (`30.0 Hz` at 30 fps/20 ms, `29.0 Hz` at 30 fps/35 ms, `60.0 Hz` at 60 fps/15 ms) and single-frame `100%` first-step filter response. |
| **Local HTTP & MIME-type checks** | Passed | All 12 frontend assets served HTTP `200` with valid `text/html`, `text/css`, and `application/javascript` headers. |
| **Responsive CSS audit (`320px`–`1920px`)** | Code-verified only | Inspected and updated narrow portrait (`≤420px`, `≤600px`) and short landscape (`≤500px` height) breakpoints to prevent HUD/`#notice` overlap and floating `#video` placement. |
| **Real browser & live webcam testing** | Not run (unavailable) | Automated Chrome testing was blocked in this environment (`chrome_devtools` MCP timeout). Live webcam FPS, real MediaPipe latency, audio output, and physical mobile rendering must be verified manually before release. |

---

## Troubleshooting

- **"Camera requires HTTPS or localhost"** — Open via `http://localhost:8000` or HTTPS (such as Netlify), not `file://`.
- **"Hand tracking could not be downloaded" / timed out** — Confirm internet access; MediaPipe Hands loads from `cdn.jsdelivr.net` on first play.
- **Camera stops or disconnects mid-game** — Gameplay continues automatically. Tap **Retry camera** once your camera is available again.
- **"3D graphics are unavailable"** — Enable WebGL / hardware acceleration in your browser or try another modern browser.
- **No audio** — Click **Sound on/off** or interact with the page once to unlock the Web Audio API.
- **Measuring cursor lag** — Open `?perf=1` and check `CAM`, `INF`, `REN`, `CUR`, and `Q` values in the bottom-left corner (or inspect `window.__riftPerf` in DevTools).

---

## License & Credits

- **Three.js r160** — MIT License (notice preserved in [`vendor/three.min.js`](vendor/three.min.js)).
- **MediaPipe Hands** — Loaded at runtime from jsDelivr (`@mediapipe/hands@0.4.1675469240`).
