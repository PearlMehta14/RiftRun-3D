# Rift Run

**Rift Run** is a browser-based 3D target-shooting arcade game controlled entirely by real-time hand gestures through your webcam. Built as a single self-contained HTML file using **Three.js** and **MediaPipe Hands**, it tracks your index finger to aim and detects a thumb-down "pistol trigger" gesture to fire—no mouse, keyboard, or downloads required.

> **Repository:** [github.com/PearlMehta14/RiftRun-3D](https://github.com/PearlMehta14/RiftRun-3D)

---

## Features

- **Webcam Hand-Gesture Controls** — Real-time single-hand tracking powered by MediaPipe Hands (`@mediapipe/hands`). Point with your index finger to aim and lower your thumb to fire.
- **5 Unique 3D Worlds** — Distinct low-poly WebGL environments built with Three.js, each with its own atmosphere, lighting, scenery, and movement physics.
- **Wave & Combo System** — Waves escalate every 20 seconds with faster spawns and speeds. Chain hits to build your score multiplier up to **×5**.
- **Low-Latency Aim Stabilization** — Distance-sensitive pointer smoothing with a small dead zone minimizes camera jitter, while a brief aim-lock when pulling the trigger prevents thumb motion from throwing off your shot.
- **Procedural Audio** — Original Web Audio API sound effects and quiet, world-specific ambient notes with no external audio files.
- **Local High Scores** — Best scores are saved per world in your browser via `localStorage`.
- **Single-File Architecture** — The entire game (HTML, CSS, game loop, audio synthesizer, and bundled Three.js r160) lives in [`index.html`](index.html) with no build step.

---

## How to Play

1. Choose one of the five worlds on the start screen.
2. Click **Play with camera** and grant webcam permission.
3. Wait for the hand tracker to initialize (requires an internet connection on first load to fetch MediaPipe Hands from jsDelivr).
4. Hold your hand in front of the camera:
   - **Aim:** Extend and move your **index finger** (the webcam feed is mirrored so moving right moves the reticle right).
   - **Fire:** Lower your **thumb** toward your palm/index knuckle to shoot. Raise your thumb again to re-arm the trigger.
   - **Pause:** Click **Pause** or press `Esc`.

### Reticle Color Cues

| Color | Meaning |
| --- | --- |
| **Mint green** | Hand detected and thumb trigger is armed/ready to fire |
| **Amber** | Hand detected, waiting for thumb to raise/re-arm |
| **White** | Shot cooldown active |
| **Pink** | Brief invulnerability after hitting a red hazard |

---

## Worlds

| World | Theme | Gameplay Twist |
| --- | --- | --- |
| **Sky Isles** | Floating islands & clouds | Gentle drift |
| **Ember Dunes** | Desert mesas & cacti | Sideways gusts (stronger drift, faster drop speed) |
| **Frost Realm** | Ice spires & crystal glaciers | Balanced crystal arena |
| **Neon District** | Night cityscape & stars | Fast zigzagging targets |
| **Orbit Zero** | Ringed planet & starfield | Low gravity (slower drop speed) |

---

## Targets & Scoring

You start each run with **3 lives** (`♥♥♥`). Only shooting a **red hazard** costs a life. Letting a scoring target fall off the bottom of the screen resets your combo streak.

| Target | Appearance | Effect |
| --- | --- | --- |
| **Drone** | Cyan icosahedron | `+2 × multiplier` |
| **Green Bonus** | Green dodecahedron | `+3 × multiplier` |
| **Gem** | Purple octahedron | `+5 × multiplier` |
| **Red Hazard** | Red octahedron | **−1 life** and resets combo |

- **Combo Multiplier:** Increases by `1` for every 5 consecutive hits, up to **×5** (`×1` → `×2` → `×3` → `×4` → `×5`).
- **Waves:** Advance every **20 seconds**, increasing target speed and spawn frequency.

---

## Running Locally

Because browsers restrict webcam access (`getUserMedia`) to secure contexts, serve the folder over **`localhost`** or **HTTPS** rather than opening `index.html` directly via `file://`.

```bash
git clone https://github.com/PearlMehta14/RiftRun-3D.git
cd RiftRun-3D
```

Start any static local server, for example:

- **Python:**
  ```bash
  python -m http.server 8000
  ```
- **Node.js:**
  ```bash
  npx serve .
  ```

Then open `http://localhost:8000` in your browser.

---

## Requirements

- A modern browser with **WebGL** support
- A working **webcam**
- An **internet connection** (to load `@mediapipe/hands` from jsDelivr CDN when starting a run)
- Served over **HTTPS** or **`localhost`**

---

## Privacy

All webcam video is processed locally in your browser by MediaPipe Hands to extract hand landmark coordinates. No video, images, or personal data are recorded, stored, or sent to any server.

---

## Project Structure

```text
RiftRun-3D/
├── index.html   # Complete game (UI, styles, bundled Three.js r160, MediaPipe hand tracking, Web Audio, game loop)
└── README.md    # Project documentation
```

## Tech Stack & Credits

- **[Three.js](https://threejs.org/) r160** (MIT License) — Bundled inline for 3D WebGL rendering.
- **[MediaPipe Hands](https://developers.google.com/mediapipe)** (`0.4.1675469240` via jsDelivr) — Real-time hand landmark detection.
- **Web Audio API** — Procedural sound effects and ambient music.
