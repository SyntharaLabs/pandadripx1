'use strict';

(function initializeLandingAudio(root) {
  const SOUND_KEY = 'pandadrip:sound';
  const HANDOFF_KEY = 'pandadrip:audio-handoff-v1';

  function storageGet(storage, key) {
    try { return storage.getItem(key); } catch { return null; }
  }

  function storageSet(storage, key, value) {
    try { storage.setItem(key, value); } catch { /* Keep audio usable without storage. */ }
  }

  function storageRemove(storage, key) {
    try { storage.removeItem(key); } catch { /* Ignore unavailable storage. */ }
  }

  function mount() {
    const audio = document.getElementById('pandaDripTheme');
    const control = document.getElementById('soundToggle');
    if (!audio || !control) return;

    // A landing-page load is a fresh listen. Only an explicit drip navigation creates a handoff.
    storageRemove(root.sessionStorage, HANDOFF_KEY);
    audio.loop = false;
    audio.volume = 0.72;
    audio.muted = storageGet(root.localStorage, SOUND_KEY) === 'muted';

    function render(blocked = false) {
      if (audio.ended) {
        control.textContent = 'Theme finished';
        control.setAttribute('aria-label', 'Replay the Panda Drip theme');
        control.dataset.audioState = 'ended';
      } else if (audio.paused) {
        control.textContent = 'Play sound';
        control.setAttribute('aria-label', 'Play the Panda Drip theme');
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
          new Promise((_, reject) => root.setTimeout(() => reject(new Error('Audio start timed out')), 3000)),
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

    async function start() {
      if (await requestPlay()) return;
      document.addEventListener('pointerdown', unlock, true);
      document.addEventListener('keydown', unlock, true);
      document.addEventListener('touchstart', unlock, { capture: true, passive: true });
    }

    function saveHandoff() {
      storageSet(root.sessionStorage, HANDOFF_KEY, JSON.stringify({
        version: 1,
        currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        muted: audio.muted,
        wasPlaying: !audio.paused && !audio.ended,
        ended: audio.ended,
        createdAt: Date.now(),
      }));
    }

    document.querySelectorAll('a[href="drip/"]').forEach(link => {
      link.addEventListener('click', saveHandoff, { capture: true });
    });

    control.addEventListener('click', async () => {
      removeUnlock();
      if (audio.paused) {
        if (audio.ended) audio.currentTime = 0;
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
    start();
  }

  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', mount);
})(globalThis);
