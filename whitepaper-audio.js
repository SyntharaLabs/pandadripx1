'use strict';

(function initializeWhitepaperAudio(root) {
  const SOUND_KEY = 'pandadrip:sound';

  function readPreference() {
    try { return root.localStorage.getItem(SOUND_KEY); } catch { return null; }
  }

  function savePreference(value) {
    try { root.localStorage.setItem(SOUND_KEY, value); } catch { /* Keep controls usable without storage. */ }
  }

  function mount() {
    const audio = document.getElementById('pandaDripWhitepaperTheme');
    const control = document.getElementById('whitepaperSoundToggle');
    if (!audio || !control) return;

    audio.loop = false;
    audio.volume = 0.72;
    audio.muted = readPreference() === 'muted';

    function render(blocked = false) {
      if (audio.ended) {
        control.textContent = 'Theme finished';
        control.setAttribute('aria-label', 'Replay the White Paper theme');
        control.dataset.audioState = 'ended';
      } else if (audio.paused) {
        control.textContent = 'Play sound';
        control.setAttribute('aria-label', 'Play the White Paper theme');
        control.dataset.audioState = blocked ? 'blocked' : 'paused';
      } else if (audio.muted) {
        control.textContent = 'Sound on';
        control.setAttribute('aria-label', 'Turn the White Paper theme sound on');
        control.dataset.audioState = 'playing';
      } else {
        control.textContent = 'Mute';
        control.setAttribute('aria-label', 'Mute the White Paper theme');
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

    control.addEventListener('click', async () => {
      removeUnlock();
      if (audio.paused) {
        if (audio.ended) audio.currentTime = 0;
        audio.muted = false;
        savePreference('on');
        await requestPlay();
      } else {
        audio.muted = !audio.muted;
        savePreference(audio.muted ? 'muted' : 'on');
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
