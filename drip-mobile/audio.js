'use strict';

(function continuePandaDripAudio(root) {
  const SOUND_KEY = 'pandadrip:sound';
  const HANDOFF_KEY = 'pandadrip:audio-handoff-v1';
  const MAX_HANDOFF_AGE_MS = 15_000;

  function storageGet(storage, key) {
    try { return storage.getItem(key); } catch { return null; }
  }

  function storageSet(storage, key, value) {
    try { storage.setItem(key, value); } catch { /* Keep controls usable without storage. */ }
  }

  function readHandoff() {
    const raw = storageGet(root.sessionStorage, HANDOFF_KEY);
    try { root.sessionStorage.removeItem(HANDOFF_KEY); } catch { /* Consume once when possible. */ }
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      if (value.version !== 1 || !Number.isFinite(value.currentTime) || value.currentTime < 0) return null;
      if (!Number.isFinite(value.createdAt) || Date.now() - value.createdAt > MAX_HANDOFF_AGE_MS) return null;
      if (value.ended) return null;
      return value;
    } catch {
      return null;
    }
  }

  function mount() {
    const audio = document.getElementById('pandaDripTheme');
    const control = document.getElementById('soundToggle');
    if (!audio || !control) return;

    const handoff = readHandoff();
    if (!handoff) {
      control.hidden = true;
      audio.preload = 'none';
      return;
    }

    control.hidden = false;
    audio.loop = false;
    audio.preload = 'auto';
    audio.volume = 0.72;
    audio.muted = Boolean(handoff.muted) || storageGet(root.localStorage, SOUND_KEY) === 'muted';

    function render(blocked = false) {
      if (audio.ended) {
        control.textContent = 'Theme finished';
        control.setAttribute('aria-label', 'Panda Drip theme finished');
        control.dataset.audioState = 'ended';
      } else if (audio.paused) {
        control.textContent = 'Play sound';
        control.setAttribute('aria-label', 'Continue the Panda Drip theme');
        control.dataset.audioState = blocked ? 'blocked' : 'paused';
      } else if (audio.muted) {
        control.textContent = 'Sound on';
        control.setAttribute('aria-label', 'Turn the Panda Drip theme sound on');
        control.dataset.audioState = 'playing';
      } else {
        control.textContent = 'Mute';
        control.setAttribute('aria-label', 'Mute the Panda Drip theme');
        control.dataset.audioState = 'playing';
      }
      control.setAttribute('aria-pressed', String(!audio.paused && !audio.muted));
    }

    async function requestPlay() {
      try {
        await Promise.race([
          audio.play(),
          new Promise((_, reject) => root.setTimeout(() => reject(new Error('Audio continuation timed out')), 3000)),
        ]);
        render(false);
        return true;
      } catch {
        render(true);
        return false;
      }
    }

    function removeUnlock() {
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      document.removeEventListener('touchstart', unlock, true);
    }

    async function unlock(event) {
      if (event && event.target === control) return;
      if (await requestPlay()) removeUnlock();
    }

    async function continueAfterSeek() {
      const duration = Number.isFinite(audio.duration) ? audio.duration : handoff.currentTime + 1;
      audio.currentTime = Math.min(handoff.currentTime, Math.max(0, duration - 0.1));
      if (!handoff.wasPlaying) {
        render(false);
        return;
      }
      if (await requestPlay()) return;
      document.addEventListener('pointerdown', unlock, true);
      document.addEventListener('keydown', unlock, true);
      document.addEventListener('touchstart', unlock, { capture: true, passive: true });
    }

    control.addEventListener('click', async () => {
      removeUnlock();
      if (audio.paused) {
        audio.muted = false;
        storageSet(root.localStorage, SOUND_KEY, 'on');
        await requestPlay();
      } else {
        audio.muted = !audio.muted;
        storageSet(root.localStorage, SOUND_KEY, audio.muted ? 'muted' : 'on');
        render(false);
      }
    });

    audio.addEventListener('play', () => render(false));
    audio.addEventListener('pause', () => render(false));
    audio.addEventListener('volumechange', () => render(false));
    audio.addEventListener('ended', () => render(false));
    audio.addEventListener('error', () => {
      control.textContent = 'Sound unavailable';
      control.disabled = true;
      control.dataset.audioState = 'error';
    });

    render(false);
    audio.addEventListener('loadedmetadata', continueAfterSeek, { once: true });
    audio.load();
    if (audio.readyState >= 1) continueAfterSeek();
  }

  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', mount);
})(globalThis);
