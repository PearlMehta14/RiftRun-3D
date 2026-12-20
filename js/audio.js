// Quiet, original world-specific ambient note scales (Hz); played only during active play.
export const WORLD_MUSIC_SCALES = [
  [196, 247, 294, 392],       // Sky Isles
  [174.6, 220, 261.6, 349.2], // Ember Dunes
  [220, 293.7, 329.6, 440],   // Frost Realm
  [146.8, 220, 293.7, 440],   // Neon District
  [130.8, 196, 261.6, 392]    // Orbit Zero
];

/**
 * Creates a procedural Web Audio manager.
 * Uses a single AudioContext and master gain node, disconnecting finished
 * oscillators and noise buffers automatically to avoid node leaks.
 */
export function createAudioManager({ getWorldIndex, getPhase }) {
  let audio = null;
  let audioMaster = null;
  let noiseBuffer = null;
  let muted = false;
  let musicNext = 0;
  let musicStep = 0;

  function unlock() {
    try {
      if (!audio) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        audio = new AudioCtx();
        audioMaster = audio.createGain();
        audioMaster.gain.value = muted ? 0 : 0.7;
        audioMaster.connect(audio.destination);

        const bufferLength = Math.max(1, Math.floor(audio.sampleRate * 0.13));
        noiseBuffer = audio.createBuffer(1, bufferLength, audio.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferLength; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / bufferLength);
        }
      }
      if (audio.state === 'suspended') {
        audio.resume().catch(() => {});
      }
    } catch {
      // Ignore Web Audio initialization restrictions.
    }
  }

  function tone(from, to, duration, volume = 0.045, waveform = 'sine', delay = 0) {
    if (muted || !audio || audio.state !== 'running' || !audioMaster) return;
    try {
      const now = audio.currentTime + delay;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = waveform;
      oscillator.frequency.setValueAtTime(Math.max(20, from), now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(audioMaster);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + duration + 0.015);
    } catch {
      // Ignore transient Web Audio scheduling errors.
    }
  }

  function noise(duration = 0.075, volume = 0.024, frequency = 1250) {
    if (muted || !audio || audio.state !== 'running' || !audioMaster || !noiseBuffer) return;
    try {
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      const now = audio.currentTime;
      source.buffer = noiseBuffer;
      filter.type = 'lowpass';
      filter.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(audioMaster);
      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      source.start(now);
      source.stop(now + duration);
    } catch {
      // Ignore transient Web Audio scheduling errors.
    }
  }

  function playSfx(name) {
    if (muted) return;
    switch (name) {
      case 'select':
        tone(440, 620, 0.075, 0.045, 'triangle');
        break;
      case 'start':
        tone(392, 392, 0.12, 0.055, 'triangle');
        tone(523, 523, 0.14, 0.052, 'sine', 0.1);
        tone(784, 880, 0.22, 0.05, 'triangle', 0.2);
        break;
      case 'shot':
        tone(660, 150, 0.095, 0.055, 'sawtooth');
        tone(1200, 480, 0.065, 0.026, 'triangle');
        noise(0.065, 0.022, 2200);
        break;
      case 'hit':
        tone(720, 1080, 0.115, 0.058, 'triangle');
        tone(1080, 1350, 0.11, 0.034, 'sine', 0.065);
        break;
      case 'gem':
        tone(620, 920, 0.1, 0.052, 'sine');
        tone(930, 1320, 0.15, 0.046, 'triangle', 0.08);
        tone(1320, 1580, 0.18, 0.027, 'sine', 0.16);
        break;
      case 'bonus':
        tone(460, 680, 0.12, 0.05, 'triangle');
        tone(690, 990, 0.14, 0.044, 'sine', 0.09);
        break;
      case 'hazard':
        tone(180, 63, 0.31, 0.09, 'triangle');
        noise(0.105, 0.048, 640);
        tone(110, 72, 0.21, 0.035, 'sine', 0.09);
        break;
      case 'miss':
        tone(180, 120, 0.11, 0.026, 'sine');
        break;
      case 'wave':
        tone(440, 440, 0.14, 0.045, 'triangle');
        tone(550, 550, 0.14, 0.045, 'triangle', 0.12);
        tone(660, 880, 0.22, 0.046, 'sine', 0.24);
        break;
      case 'combo':
        tone(880, 1175, 0.09, 0.036, 'sine');
        tone(1320, 1600, 0.12, 0.03, 'sine', 0.08);
        break;
      case 'over':
        tone(330, 285, 0.25, 0.055, 'triangle', 0.09);
        tone(260, 220, 0.26, 0.048, 'triangle', 0.3);
        tone(164, 82, 0.4, 0.045, 'sine', 0.55);
        break;
      case 'pause':
        tone(480, 260, 0.12, 0.035, 'sine');
        break;
      case 'resume':
        tone(260, 480, 0.13, 0.035, 'sine');
        break;
      default:
        break;
    }
  }

  function updateMusic() {
    if (muted || !audio || audio.state !== 'running' || getPhase() !== 'playing') {
      musicNext = 0;
      return;
    }
    const now = audio.currentTime;
    if (now < musicNext) return;

    const scale = WORLD_MUSIC_SCALES[getWorldIndex()] || WORLD_MUSIC_SCALES[0];
    const freq = scale[musicStep++ % scale.length];
    tone(freq, freq, 0.4, 0.01, 'sine');
    if (musicStep % 4 === 1) {
      tone(scale[0] / 2, scale[0] / 2, 0.48, 0.012, 'sine');
    }
    musicNext = now + 0.52;
  }

  function resetMusic(resetStep = false) {
    musicNext = 0;
    if (resetStep) musicStep = 0;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    unlock();
    if (audioMaster && audio) {
      try {
        audioMaster.gain.cancelScheduledValues(audio.currentTime);
        audioMaster.gain.setTargetAtTime(muted ? 0 : 0.7, audio.currentTime, 0.025);
      } catch {
        // Ignore gain scheduling errors.
      }
    }
    if (!muted) playSfx('select');
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted,
    playSfx,
    updateMusic,
    resetMusic
  };
}
