const rand = (min, max) => min + Math.random() * (max - min);

/**
 * Manages temporary visual effects: laser beams, target explosion particles,
 * and projected HIT / MISS / -1 LIFE feedback labels.
 */
export function createEffectsManager({ scene, camera, feedbackEl, getHalfY, getCursor }) {
  const particleGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  const effects = [];

  function addEffect(object, life, velocity) {
    scene.add(object);
    effects.push({ object, life, max: life, velocity });
  }

  function burst(position, color) {
    const material = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < 5; i++) {
      const particle = new THREE.Mesh(particleGeo, material);
      particle.position.copy(position);
      addEffect(particle, 0.32, new THREE.Vector3(rand(-3, 3), rand(-3, 3), rand(-1, 1)));
    }
  }

  function beam(x) {
    const halfY = getHalfY();
    const cursor = getCursor();
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, -halfY - 0.15, 3),
      new THREE.Vector3(x, cursor.y, 3)
    ]);
    const material = new THREE.LineBasicMaterial({
      color: 0x87ffe8,
      transparent: true,
      opacity: 1
    });
    addEffect(new THREE.Line(geometry, material), 0.11, null);
  }

  function showShotFeedback(hit, red = false) {
    const projected = getCursor().clone().project(camera);
    feedbackEl.textContent = red ? '−1 LIFE' : hit ? 'HIT' : 'MISS';
    feedbackEl.style.color = red ? '#ff727f' : hit ? '#8dffcf' : '#ffd0a0';
    feedbackEl.style.left = `${(projected.x + 1) * 50}%`;
    feedbackEl.style.top = `${(1 - projected.y) * 50}%`;
    feedbackEl.classList.remove('show');
    // Force reflow so rapid consecutive shots restart the keyframe animation.
    void feedbackEl.offsetWidth;
    feedbackEl.classList.add('show');
  }

  function update(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      effect.life -= dt;
      if (effect.velocity) {
        effect.object.position.addScaledVector(effect.velocity, dt);
        effect.object.scale.setScalar(Math.max(0.01, effect.life / effect.max));
      } else {
        effect.object.material.opacity = Math.max(0, effect.life / effect.max);
      }

      if (effect.life <= 0) {
        scene.remove(effect.object);
        if (effect.object.geometry !== particleGeo) {
          effect.object.geometry.dispose();
        }
        const material = effect.object.material;
        effects.splice(i, 1);
        // Dispose shared burst materials only after the last sibling particle ends.
        if (!effects.some((other) => other.object.material === material)) {
          material.dispose();
        }
      }
    }
  }

  function clear() {
    const materials = new Set();
    for (const effect of effects) {
      scene.remove(effect.object);
      if (effect.object.geometry !== particleGeo) {
        effect.object.geometry.dispose();
      }
      materials.add(effect.object.material);
    }
    materials.forEach((material) => material.dispose());
    effects.length = 0;
  }

  function dispose() {
    clear();
    particleGeo.dispose();
  }

  return { burst, beam, showShotFeedback, update, clear, dispose };
}
