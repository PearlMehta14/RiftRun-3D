# Rift Run

**Rift Run** is a browser-based 3D target-shooting arcade game controlled entirely by real-time hand gestures through your webcam. Built with vanilla HTML, CSS, ES modules, **Three.js**, and **MediaPipe Hands**, it tracks your index finger to aim and detects a thumb-down "pistol trigger" gesture to fire—no build step, frameworks, or backend required.

> **Repository:** [github.com/PearlMehta14/RiftRun-3D](https://github.com/PearlMehta14/RiftRun-3D)

---

## Features

- **Webcam Hand-Gesture Controls** — Real-time single-hand tracking powered by MediaPipe Hands (`@mediapipe/hands`). Point with your index finger to aim and lower your thumb to fire.
- **5 Unique 3D Worlds** — Distinct low-poly WebGL environments with unique scenery, lighting, fog, and target movement behavior.
- **Wave & Combo System** — Progressive waves begin every 20 seconds with faster spawns and speeds. Chain hits to build your score multiplier up to **×5**.
- **Low-Latency Aim Stabilization** — Distance-sensitive pointer smoothing with a small dead zone minimizes camera jitter, while a brief `70 ms` aim lock during firing prevents thumb recoil from throwing off your shot.
- **Procedural Audio** — Original Web Audio API sound effects and quiet, world-specific ambient background notes with mute toggle and zero external audio files.
- **Local High Scores** — Best scores are saved per world in your browser via `localStorage`.
- **Responsive Design** — Adapts cleanly to desktop, portrait phone, and short landscape mobile viewports.
- **Camera Recovery & Resilient Gameplay** — Gameplay continues if hand tracking is temporarily lost, with a built-in **Retry camera** control, pause/resume, and restart.
- **Modular Vanilla Architecture** — Clean ES modules with zero circular dependencies, no npm packages, and no build step.

---

## Technology Stack

- **HTML5 & CSS3** — Semantic UI structure, keyframe animations, and responsive media queries.
- **Vanilla JavaScript (ES Modules)** — Clean modular game engine and state coordination.
- **[Three.js](https://threejs.org/) r160** (MIT License) — Bundled locally in `vendor/three.min.js` for WebGL 3D rendering.
- **[MediaPipe Hands](https://developers.google.com/mediapipe)** (`0.4.1675469240` via jsDelivr CDN) — Real-time single-hand landmark detection.
- **Web Audio API** — Synthesized sound effects and ambient world music.
- **localStorage** — Client-side high-score persistence.

---

## Folder Structure

```text
RiftRun-3D/
├── index.html          # HTML structure and script/stylesheet references
├── css/
│   └── style.css       # Complete styling, animations, and responsive layouts
├── js/
│   ├── main.js         # Application initialization and module wiring
│   ├── game.js         # Core state, game loop, spawning, collisions, waves, lives
│   ├── worlds.js       # 5 3D world definitions, builders, and animation helpers
│   ├── handTracking.js # Camera permissions, MediaPipe lifecycle, recovery, cleanup
│   ├── gestures.js     # Aim filter, thumb trigger, landmark validation, aim lock
│   ├── audio.js        # Procedural SFX, world-specific ambient music, mute state
│   ├── effects.js      # Laser beams, burst particles, HIT/MISS feedback popups
│   ├── ui.js           # Start screen, HUD, pause/resume, and game-over UI
│   └── storage.js      # localStorage high-score helpers
├── vendor/
│   └── three.min.js    # Bundled Three.js r160 (MIT license preserved)
└── README.md           # Project documentation
```

---

## Module Descriptions

| Module | Responsibility | Imports |
| --- | --- | --- |
| `js/main.js` | Composition root: initializes Three.js scene/camera/renderer, handles WebGL fallback, wires modules together, starts the game loop. | `worlds.js`, `storage.js`, `audio.js`, `gestures.js`, `handTracking.js`, `ui.js`, `game.js` |
| `js/game.js` | Single source of truth for game state; owns the `requestAnimationFrame` loop, target spawning, collision detection, scoring, combo, lives, waves, pause/resume/restart, and cleanup. | `worlds.js`, `effects.js`, `storage.js` |
| `js/worlds.js` | Defines all 5 worlds (`Sky Isles`, `Ember Dunes`, `Frost Realm`, `Neon District`, `Orbit Zero`), builds/disposes 3D island geometry, animates clouds/bobbing, and provides speed/drift factors. | — |
| `js/handTracking.js` | Requests webcam permission, dynamically loads MediaPipe Hands, schedules single-flight inference, detects stalled/ended camera streams, and cleans up tracks/timers safely. | — |
| `js/gestures.js` | Validates MediaPipe hand landmarks, runs the low-latency aim filter, detects the thumb-down pistol trigger, enforces the `70 ms` aim lock on shots, and tracks hand-loss timeout (`650 ms`). | — |
| `js/audio.js` | Manages a single `AudioContext` and master gain node, synthesizes all SFX, plays world-specific ambient notes during active play, and handles mute toggling. | — |
| `js/effects.js` | Renders temporary laser beams, burst particle explosions, and projected `HIT` / `MISS` / `−1 LIFE` feedback popups with proper geometry/material disposal. | — |
| `js/ui.js` | Owns DOM references and updates the world menu, HUD counters, notices, hints, sound button, retry-camera button, pause/resume overlay, and game-over result summary. | — |
| `js/storage.js` | Safely reads and writes per-world high scores under the `riftRunHighs` `localStorage` key. | — |

---

## Gesture Controls

1. Select a world and click **Play with camera**.
2. Grant webcam permission when prompted and wait for MediaPipe Hands to finish initializing.
3. Hold your hand in view of the camera:
   - **Aim:** Extend and move your **index finger** (the webcam feed is mirrored horizontally so movement matches the screen).
   - **Fire:** Lower your **thumb** toward your palm/index knuckle. Raise your thumb again to re-arm the trigger.
   - **Pause:** Click **Pause** or press `Esc`.

### Reticle Color Cues

| Color | Meaning |
| --- | --- |
| **Mint green** | Hand detected and thumb trigger is armed/ready to fire |
| **Amber** | Hand detected, waiting for thumb to raise/re-arm |
| **White** | Shot cooldown active |
| **Pink** | Brief invulnerability window after hitting a red hazard |

---

## Gameplay Rules

- **Hand-Camera Controls Only:** Aim with your index finger and shoot by lowering your thumb.
- **Continuous Play:** If hand detection is temporarily lost (e.g., hand leaves the frame or camera stalls), the game **does not pause**—targets continue falling and you can keep playing as soon as your hand returns or you click **Retry camera**.
- **Pause & Resume:** Click **Pause** or press `Esc` at any time to pause; resume, choose a new world, or start a new run from the overlay.
- **Progressive Waves:** A new wave begins every **20 seconds**, increasing target spawn frequency and falling speed (speed scaling caps after wave 13).

---

## Scoring and Life System

You start every run with **3 lives** (`♥♥♥`).

- **Red Hazard Hit:** Deducts **1 life** and resets your combo streak. After **3 red hazard hits**, the run ends (**Game Over**).
- **Missed Shots / Falling Targets:** Do **not** deduct lives. Letting a scoring target fall off the bottom of the screen only resets your combo streak.
- **Combo Multiplier:** Increments from `×1` up to **×5** as your streak grows (`1 + floor(combo / 5)`, capped at `5`). On each scoring hit, the combo counter increments before the multiplier is applied.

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

## Running Locally

Because browsers restrict webcam access (`getUserMedia`) and ES module loading to HTTP(S) / secure contexts, serve the folder over **`localhost`** or **HTTPS** rather than opening `index.html` directly via `file://`.

```bash
git clone https://github.com/PearlMehta14/RiftRun-3D.git
cd RiftRun-3D
```

Start any static local server:

- **Python:**
  ```bash
  python -m http.server 8000
  ```
- **Node.js:**
  ```bash
  npx serve .
  ```

Open `http://localhost:8000` in a modern WebGL-capable browser.

---

## Deployed URL
---
https://riftrun.netlify.app/
---

## Camera Privacy

All webcam video is processed locally inside your browser using MediaPipe Hands to compute hand landmark coordinates. No video, images, or personal data are recorded, stored, or transmitted to any server.

---

## Troubleshooting

- **"Camera requires HTTPS or localhost"** — Open the game via `http://localhost:8000` (or an HTTPS URL) rather than double-clicking `index.html` (`file://`).
- **"Hand tracking could not be downloaded" / timed out** — Check your internet connection; `@mediapipe/hands` is fetched from `cdn.jsdelivr.net` on first camera start.
- **Camera stops or disconnects mid-game** — Gameplay continues automatically. Click **Retry camera** in the top HUD once your webcam is free or reconnected.
- **"3D graphics are unavailable"** — Enable hardware acceleration/WebGL in your browser settings or try a different modern browser.
- **No sound** — Click the **Sound on/off** button or interact with the page once; browsers require a user gesture to unlock the Web Audio API.
- **Inconsistent thumb trigger** — Keep your index finger clearly visible and open your thumb away from your index knuckle between shots so the trigger re-arms cleanly.

---

## Testing Status

| Test Type | Status | Details |
| --- | --- | --- |
| **Static / structural checks** | Passed | Verified all required files, preserved MIT license in `vendor/three.min.js`, balanced CSS braces (71 blocks), all 21 DOM ID bindings between `js/ui.js` and `index.html`, and relative-only asset paths. |
| **Syntax & module graph checks** | Passed | `node --check` passed for all 9 ES modules; DFS cycle check confirmed zero circular dependencies. |
| **Local HTTP & MIME-type checks** | Passed | All 12 files (`index.html`, `css/style.css`, `vendor/three.min.js`, `js/*.js`) served HTTP `200` via `python -m http.server` with valid `text/html`, `text/css`, and `application/javascript` headers. |
| **Simulated unit/logic tests (Node.js)** | Passed | Tested `storage.js` persistence, `gestures.js` aim filtering / dead zone / thumb trigger / `70 ms` aim lock / `650 ms` hand-lost timeout, and `game.js` world switching, duplicate-`init()` guard, wave progression, hand-lost continuity, pause/resume, missed-target safety, scoring (`+2`, `+3`, `+5`, `×2` combo), exact 3-hit Game Over, and restart reset using mocked Three.js/DOM objects. |
| **Real browser testing (Chrome)** | Not run (blocked) | Automated Chrome verification was blocked in this environment because the `chrome_devtools` MCP connection timed out. |
| **Physical webcam & mobile device tests** | Not run | Live webcam hand tracking, WebGL visual fidelity, real Web Audio playback, and touch/portrait/landscape mobile rendering should be verified on a real device before publishing. |

---

## License & Credits

- **Three.js r160** — MIT License (license header preserved in [`vendor/three.min.js`](vendor/three.min.js)).
- **MediaPipe Hands** — Loaded at runtime from jsDelivr (`@mediapipe/hands@0.4.1675469240`).
