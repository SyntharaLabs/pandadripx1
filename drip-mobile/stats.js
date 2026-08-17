'use strict';

(() => {
  const REFRESH_MS = 60_000;
  let inFlight = null;
  let hasValue = false;

  async function refreshActiveWallets() {
    if (document.visibilityState === 'hidden') return null;
    if (inFlight) return inFlight;
    const value = document.getElementById('heroActiveWallets');
    const status = document.getElementById('heroActiveWalletsStatus');
    if (!value || !status) return null;

    inFlight = (async () => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch('/api/pandadrip-stats', {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Stats returned HTTP ${response.status}.`);
        const payload = await response.json();
        if (!Number.isSafeInteger(payload.activeWallets) || payload.activeWallets < 0 || payload.activeWallets > 1_000_000
          || payload.commitment !== 'finalized'
          || payload.definition !== 'Unique wallets with an open Panda Drip position') {
          throw new Error('Stats response is invalid.');
        }
        value.textContent = payload.activeWallets.toLocaleString('en-US');
        status.textContent = 'Unique wallets with an open Panda Drip position';
        hasValue = true;
        return payload.activeWallets;
      } catch (_error) {
        if (!hasValue) {
          value.textContent = 'Unavailable';
          status.textContent = 'Finalized count will retry automatically';
        }
        return null;
      } finally {
        window.clearTimeout(timeout);
        inFlight = null;
      }
    })();
    return inFlight;
  }

  function startActiveWalletStats() {
    refreshActiveWallets();
    window.setInterval(refreshActiveWallets, REFRESH_MS);
    window.addEventListener('focus', refreshActiveWallets);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refreshActiveWallets();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startActiveWalletStats, { once: true });
  else startActiveWalletStats();
})();
