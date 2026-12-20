const $ = (id) => document.getElementById(id);

/**
 * Manages DOM references and UI updates for the start menu, HUD, pause menu,
 * and game-over overlay. Contains no game simulation logic.
 */
export function createUI({
  worlds,
  onSelectWorld,
  onStart,
  onResume,
  onPause,
  onRetryCamera,
  onToggleSound
}) {
  const els = {
    stage: $('stage'),
    hud: $('hud'),
    score: $('score'),
    life: $('life'),
    wave: $('wave'),
    combo: $('combo'),
    sound: $('sound'),
    retryCamera: $('retry-camera'),
    pause: $('pause'),
    shotFeedback: $('shot-feedback'),
    notice: $('notice'),
    hint: $('hint'),
    video: $('video'),
    overlay: $('overlay'),
    best: $('best'),
    subtitle: $('subtitle'),
    result: $('result'),
    worlds: $('worlds'),
    start: $('start'),
    resume: $('resume'),
    message: $('message')
  };

  els.start.onclick = () => {
    els.result.style.display = 'none';
    els.resume.hidden = true;
    onStart();
  };
  els.resume.onclick = onResume;
  els.pause.onclick = onPause;
  els.retryCamera.onclick = onRetryCamera;
  els.sound.onclick = onToggleSound;

  function renderWorlds(selectedIndex, bestScore) {
    els.worlds.replaceChildren();
    worlds.forEach((world, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'world' + (index === selectedIndex ? ' selected' : '');
      button.style.setProperty('--world', world.ui);
      button.setAttribute('aria-pressed', String(index === selectedIndex));
      button.innerHTML =
        `<span class="glyph" aria-hidden="true">${world.glyph}</span>` +
        `<b>${world.name}</b><small>${world.desc}</small>`;
      button.onclick = () => onSelectWorld(index);
      els.worlds.append(button);
    });
    updateBest(bestScore);
  }

  function updateBest(bestScore) {
    els.best.textContent = `BEST ${bestScore}`;
  }

  function updateHud({ score, lives, wave, multiplier }) {
    els.score.textContent = score;
    els.life.textContent = '♥'.repeat(Math.max(0, lives));
    els.wave.textContent = wave;
    els.combo.textContent = `×${multiplier}`;
  }

  function setNotice(text) {
    if (els.notice.textContent !== text) {
      els.notice.textContent = text;
    }
  }

  function setHint(text) {
    els.hint.textContent = text;
  }

  function setMessage(text) {
    els.message.textContent = text;
  }

  function setSubtitle(text) {
    els.subtitle.textContent = text;
  }

  function setSoundState(muted) {
    els.sound.textContent = muted ? 'Sound off' : 'Sound on';
    els.sound.setAttribute('aria-pressed', String(!muted));
  }

  function setStartButton({ disabled, text }) {
    if (typeof disabled === 'boolean') els.start.disabled = disabled;
    if (typeof text === 'string') els.start.textContent = text;
  }

  function setResumeButton({ hidden, disabled }) {
    if (typeof hidden === 'boolean') els.resume.hidden = hidden;
    if (typeof disabled === 'boolean') els.resume.disabled = disabled;
  }

  function setCameraStatus({ phase, cameraError, cameraStarting }) {
    els.retryCamera.hidden = phase !== 'playing' || (!cameraError && !cameraStarting);
    els.retryCamera.disabled = cameraStarting;
    els.retryCamera.textContent = cameraStarting ? 'Connecting…' : 'Retry camera';
  }

  function setGameplayVisibility({ active, showVideo }) {
    els.hud.hidden = !active;
    els.notice.hidden = !active;
    els.hint.hidden = !active;
    els.video.style.display = showVideo ? 'block' : 'none';
  }

  function setVideoVisible(visible) {
    els.video.style.display = visible ? 'block' : 'none';
  }

  function hideOverlay() {
    els.overlay.classList.add('hidden');
  }

  function showOverlay({ subtitle, showResume, startText, resultHtml = null }) {
    els.overlay.classList.remove('hidden');
    if (typeof subtitle === 'string') els.subtitle.textContent = subtitle;
    if (typeof showResume === 'boolean') els.resume.hidden = !showResume;
    if (typeof startText === 'string') els.start.textContent = startText;
    if (resultHtml === null) {
      els.result.style.display = 'none';
    } else {
      els.result.style.display = 'block';
      els.result.innerHTML = resultHtml;
    }
  }

  return {
    renderWorlds,
    updateBest,
    updateHud,
    setNotice,
    setHint,
    setMessage,
    setSubtitle,
    setSoundState,
    setStartButton,
    setResumeButton,
    setCameraStatus,
    setGameplayVisibility,
    setVideoVisible,
    hideOverlay,
    showOverlay,
    getStageElement: () => els.stage,
    getVideoElement: () => els.video,
    getFeedbackElement: () => els.shotFeedback
  };
}
