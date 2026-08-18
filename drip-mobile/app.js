'use strict';

const BASE = 1_000_000_000n;
const MAX_U64 = 18_446_744_073_709_551_615n;
const MAX_INTEGER_DIGITS = 11;
const EXAMPLE_GLOW_WEIGHT = 1_284_375_000_000n;
const X1P_MARKET_SOURCE = 'https://x1.ninja/pair/2YxJ2gyBL96ucHbK52zCURuPcjkwZ6D4zzAy6ofxThML';
const RECEIPT_STORAGE_KEY = 'pandadrip:last-receipt-v1';
const EFFECTS_STORAGE_KEY = 'pandadrip:effects';
const RECEIPT_SIGNATURE_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
let effectsMuted = false;

function parseXnm(input) {
  if (typeof input !== 'string' || !/^\d+(\.\d{0,9})?$/.test(input)) {
    throw new Error('Enter a positive X1P amount with no more than 9 decimal places.');
  }
  const [whole, fraction = ''] = input.split('.');
  if (whole.length > MAX_INTEGER_DIGITS) {
    throw new Error('Amount exceeds the maximum on-chain value.');
  }
  const value = BigInt(whole) * BASE + BigInt((fraction + '000000000').slice(0, 9));
  if (value > MAX_U64) throw new Error('Amount exceeds the maximum on-chain value.');
  return value;
}

function formatXnm(value) {
  const whole = value / BASE;
  const fraction = (value % BASE).toString().padStart(9, '0');
  return `${whole.toLocaleString('en-US')}.${fraction}`;
}

function formatXnmDisplay(value) {
  const displayScale = 10_000_000n;
  const roundedHundredths = (value + displayScale / 2n) / displayScale;
  const whole = roundedHundredths / 100n;
  const fraction = (roundedHundredths % 100n).toString().padStart(2, '0');
  return `${whole.toLocaleString('en-US')}.${fraction}`;
}

function formatXnmInput(value) {
  const whole = value / BASE;
  const fraction = (value % BASE).toString().padStart(9, '0');
  return `${whole}.${fraction}`;
}

function describeBambooCelebration(action, bambooAmount, preview = false) {
  if (!['deposit', 'reinvest'].includes(action)) {
    throw new Error('BAMBOO celebration supports deposit or reinvest only.');
  }
  if (typeof bambooAmount !== 'bigint' || bambooAmount < 0n || bambooAmount > MAX_U64) {
    throw new Error('BAMBOO celebration requires a valid on-chain amount.');
  }
  const reinvest = action === 'reinvest';
  return {
    eyebrow: preview ? 'Animation preview' : reinvest ? 'Reinvest confirmed' : 'Deposit confirmed',
    amount: `+${formatXnm(bambooAmount)} BAMBOO`,
    note: preview
      ? 'Visual preview only · no transaction'
      : reinvest
        ? 'Verified X1P reinvestment · position updated'
        : 'Verified X1P deposit · position updated',
  };
}

function describeDepositCelebration(bambooAmount, preview = false) {
  return describeBambooCelebration('deposit', bambooAmount, preview);
}

function describeExitCelebration(x1pReturned, preview = false) {
  if (typeof x1pReturned !== 'bigint' || x1pReturned < 0n || x1pReturned > MAX_U64) {
    throw new Error('Exit celebration requires a valid on-chain amount.');
  }
  return {
    eyebrow: preview ? 'Exit preview' : 'Exit confirmed',
    amount: `+${formatXnm(x1pReturned)} X1P returned`,
    note: preview ? 'Visual preview only · no transaction' : 'Verified X1P exit · position closed',
  };
}

let depositCelebrationSleepTimer = null;
let depositCelebrationHideTimer = null;

function playEffect(media) {
  if (!media || effectsMuted) return false;
  media.currentTime = 0;
  media.play().catch(() => {});
  return true;
}

function playReinvestCelebrationVideo(video, muted = effectsMuted) {
  if (!video) return false;
  video.pause();
  video.load();
  video.currentTime = 0;
  video.muted = Boolean(muted);
  const playback = video.play();
  if (playback && typeof playback.catch === 'function') {
    playback.catch(() => {
      if (video.muted) return;
      video.muted = true;
      const fallback = video.play();
      if (fallback && typeof fallback.catch === 'function') fallback.catch(() => {});
    });
  }
  return true;
}

function renderEffectsToggle() {
  const control = typeof document !== 'undefined' ? document.getElementById('effectsToggle') : null;
  if (!control) return;
  control.textContent = effectsMuted ? 'FX muted' : 'FX on';
  control.setAttribute('aria-label', effectsMuted ? 'Turn Panda Drip sound effects on' : 'Mute Panda Drip sound effects');
  control.setAttribute('aria-pressed', String(!effectsMuted));
}

function setEffectsMuted(muted) {
  effectsMuted = Boolean(muted);
  try { window.localStorage.setItem(EFFECTS_STORAGE_KEY, effectsMuted ? 'muted' : 'on'); } catch { /* Preference remains active for this page. */ }
  renderEffectsToggle();
}

function setCelebrationReceipt(signature, preview = false, runtimeConfig = window.PANDADRIP_CONFIG || {}) {
  const link = document.getElementById('celebrationReceipt');
  if (!link) return false;
  const href = preview ? null : receiptExplorerUrl(signature, runtimeConfig);
  link.hidden = !href;
  if (!href) {
    link.removeAttribute('href');
    return false;
  }
  link.href = href;
  return true;
}

function showActionCelebration(action, copy, preview = false, signature = null) {
  const celebration = document.getElementById('depositCelebration');
  if (!celebration) return false;
  window.clearTimeout(depositCelebrationSleepTimer);
  window.clearTimeout(depositCelebrationHideTimer);
  celebration.hidden = false;
  celebration.dataset.action = action;
  celebration.classList.remove('is-playing', 'is-sleeping');
  document.getElementById('celebrationEyebrow').textContent = copy.eyebrow;
  document.getElementById('celebrationAmount').textContent = copy.amount;
  document.getElementById('celebrationNote').textContent = copy.note;
  setCelebrationReceipt(signature, preview);
  const isConfirmedReinvest = !preview && action === 'reinvest';
  if (isConfirmedReinvest) {
    playReinvestCelebrationVideo(document.getElementById('reinvestCelebrationVideo'), effectsMuted);
  }
  if (!preview && action === 'deposit') {
    const crunch = document.getElementById('bambooCrunch');
    playEffect(crunch);
  }
  if (!preview && action === 'exit') {
    const whoosh = document.getElementById('exitWhoosh');
    playEffect(whoosh);
  }
  // Restart the bounded effect without morphing or replacing the reference-locked panda.
  void celebration.offsetWidth;
  celebration.classList.add('is-playing');
  depositCelebrationSleepTimer = window.setTimeout(() => {
    celebration.classList.add('is-sleeping');
    document.getElementById('celebrationNote').textContent = preview
      ? 'Preview complete · panda back to sleep 😴'
      : action === 'exit'
        ? 'Position closed · panda drifting home 😴'
        : 'BAMBOO secured · panda back to sleep 😴';
  }, isConfirmedReinvest ? 5200 : 2400);
  depositCelebrationHideTimer = window.setTimeout(() => {
    celebration.classList.remove('is-playing', 'is-sleeping');
    celebration.hidden = true;
  }, 6400);
  return true;
}

function playBambooCelebration(action, bambooAmount, preview = false, signature = null) {
  return showActionCelebration(action, describeBambooCelebration(action, bambooAmount, preview), preview, signature);
}

function playDepositCelebration(bambooAmount, preview = false, signature = null) {
  return playBambooCelebration('deposit', bambooAmount, preview, signature);
}

function playExitCelebration(x1pReturned, preview = false, signature = null) {
  return showActionCelebration('exit', describeExitCelebration(x1pReturned, preview), preview, signature);
}

function playClaimCelebration(x1pClaimed, signature = null) {
  return showActionCelebration('claim', {
    eyebrow: 'Claim confirmed',
    amount: `+${formatXnm(x1pClaimed)} X1P claimed`,
    note: 'Verified X1P claim · wallet updated',
  }, false, signature);
}

function playConfirmedActionResult(action, before, after, signature = null) {
  if (!action || !before || !after) return false;
  if ((action.action === 'deposit' || action.action === 'reinvest') && after.position) {
    const bambooAdded = after.position.glowWeight - (before.position ? before.position.glowWeight : 0n);
    return bambooAdded > 0n && playBambooCelebration(action.action, bambooAdded, false, signature);
  }
  if (action.action === 'exit' || action.action === 'claim') {
    const x1pReturned = after.walletXnm - before.walletXnm;
    if (x1pReturned <= 0n) return false;
    return action.action === 'exit' ? playExitCelebration(x1pReturned, false, signature) : playClaimCelebration(x1pReturned, signature);
  }
  return false;
}

function calculateDeposit(input) {
  const deposit = parseXnm(input);
  if (deposit < BASE) throw new Error('Minimum deposit is 1.000000000 X1P.');
  const immediateFee = deposit * 200n / 10_000n;
  const deferredFee = deposit * 200n / 10_000n;
  return {
    deposit,
    immediateFee,
    deferredFee,
    glowWeight: deposit - immediateFee - deferredFee,
  };
}

function calculateExit(principalInput, liquidInput, deferredInput, isFinalPosition) {
  const principal = parseXnm(principalInput);
  const liquidDividends = parseXnm(liquidInput);
  const deferredReserve = parseXnm(deferredInput);
  const distributedToRemaining = isFinalPosition ? 0n : deferredReserve;
  const payout = principal + liquidDividends + (isFinalPosition ? deferredReserve : 0n);
  if (payout > MAX_U64) throw new Error('Exit payout exceeds the maximum on-chain value.');
  return {
    principal,
    liquidDividends,
    deferredReserve,
    exitDeduction: 0n,
    distributedToRemaining,
    payout,
  };
}

function formatMarketSnapshot(payload) {
  const priceUsd = Number(payload && payload.priceUsd);
  const xntPerX1x = Number(payload && payload.xntPerX1x);
  const x1pPerXnt = Number(payload && payload.x1pPerXnt);
  const change24h = Number(payload && payload.change24h);
  const updatedAt = new Date(payload && payload.updatedAt);
  if (payload?.source !== X1P_MARKET_SOURCE
    || !Number.isFinite(priceUsd) || priceUsd <= 0
    || !Number.isFinite(xntPerX1x) || xntPerX1x <= 0
    || !Number.isFinite(x1pPerXnt) || x1pPerXnt <= 0
    || !Number.isFinite(change24h) || Number.isNaN(updatedAt.getTime())) {
    throw new Error('Live X1P market data is invalid.');
  }
  const direction = change24h > 0 ? 'up' : change24h < 0 ? 'down' : 'flat';
  const sign = change24h > 0 ? '+' : change24h < 0 ? '−' : '';
  return {
    price: `$${priceUsd.toFixed(9)}`,
    ratio: `1 X1P = ${xntPerX1x.toFixed(8)} XNT`,
    inverse: `1 XNT ≈ ${Math.round(x1pPerXnt).toLocaleString('en-US')} X1P`,
    change: `${sign}${Math.abs(change24h).toFixed(2)}% · 24h`,
    changeDirection: direction,
    updated: updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    source: X1P_MARKET_SOURCE,
  };
}

async function refreshMarketSnapshot() {
  const price = document.getElementById('marketPrice');
  const ratio = document.getElementById('marketRatio');
  const inverse = document.getElementById('marketInverse');
  const change = document.getElementById('marketChange');
  const updated = document.getElementById('marketUpdated');
  if (!price || !ratio || !inverse || !change || !updated) return;
  try {
    const response = await fetch('/api/x1p-market', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Market endpoint returned ${response.status}.`);
    const market = formatMarketSnapshot(await response.json());
    price.textContent = market.price;
    ratio.textContent = market.ratio;
    inverse.textContent = market.inverse;
    change.textContent = market.change;
    change.dataset.direction = market.changeDirection;
    updated.textContent = `Updated ${market.updated}`;
  } catch (_error) {
    price.textContent = 'Unavailable';
    ratio.textContent = 'Ratio unavailable';
    inverse.textContent = 'Live source could not be reached';
    change.textContent = '—';
    change.dataset.direction = 'flat';
    updated.textContent = 'No cached market value shown';
  }
}

const ACTION_CONTENT = {
  claim: ['Claim dividends', '42.681000000 X1P is available in this fictional preview. Claims carry no protocol fee.'],
  reinvest: ['Reinvest dividends', 'Minimum reinvestment: 1 X1P. A 4% distribution fee applies and 96% becomes new BAMBOO.'],
  exit: ['Exit position', 'Preview redemption of principal and liquid dividends. No transaction will be submitted.'],
};

function append(parent, tag, text, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.appendChild(element);
  return element;
}

function appendQuoteRow(parent, label, amount, className) {
  const row = document.createElement('div');
  row.className = `row${className ? ` ${className}` : ''}`;
  append(row, 'span', label);
  append(row, 'strong', `${formatXnm(amount)} X1P`, 'mono');
  parent.appendChild(row);
}

function renderExitPanel(panel, state = null) {
  const isLive = Boolean(state && state.position && state.protocol);
  const isFinal = isLive && state.protocol.totalGlowWeight === state.position.glowWeight;
  const quote = isLive ? {
    principal: state.position.glowWeight,
    liquidDividends: state.claimable,
    deferredReserve: state.position.deferredExitReserve,
    exitDeduction: 0n,
    distributedToRemaining: isFinal ? 0n : state.position.deferredExitReserve,
    payout: isFinal ? state.protocol.vaultXnm : state.position.glowWeight + state.claimable,
  } : calculateExit('1284.375000000', '42.681000000', '71.354000000', false);
  const finalPayout = isLive ? state.protocol.vaultXnm : calculateExit('1284.375000000', '42.681000000', '71.354000000', true).payout;
  panel.replaceChildren();
  const wrapper = document.createElement('div');
  wrapper.className = 'exitquote';
  const heading = document.createElement('div');
  append(heading, 'span', isLive ? 'Live exit quote' : 'Illustrative exit quote', 'label');
  append(heading, 'h3', 'Total X1P returned');
  append(heading, 'div', `${formatXnm(quote.payout)} X1P`, 'exit-total mono');
  wrapper.appendChild(heading);
  const breakdown = document.createElement('div');
  breakdown.className = 'exit-breakdown';
  appendQuoteRow(breakdown, 'Redeemable principal', quote.principal);
  appendQuoteRow(breakdown, 'Liquid dividends', quote.liquidDividends);
  appendQuoteRow(breakdown, 'Additional exit deduction', quote.exitDeduction);
  appendQuoteRow(breakdown, 'Distributed to remaining holders', quote.distributedToRemaining, 'exit-distribution');
  wrapper.appendChild(breakdown);
  append(wrapper, 'p', 'Your displayed principal is returned in full. The deferred exit reserve was allocated when the position was created; it is not newly deducted from principal.', 'exit-note');
  append(wrapper, 'p', isFinal ? `This is the final live position, so the current payout includes residual contract reserves and is ${formatXnm(finalPayout)} X1P.` : `If this becomes the final position, residual contract reserves and rounding dust are also returned.`, 'exit-final');
  const button = append(wrapper, 'button', 'Exit and receive X1P', 'button primary');
  button.type = 'button';
  button.dataset.submitAction = 'exit';
  panel.appendChild(wrapper);
}

function renderActionPanel(panel, action, state = null) {
  if (action === 'exit') {
    renderExitPanel(panel, state);
    return;
  }
  const [title, description] = ACTION_CONTENT[action];
  panel.replaceChildren();
  const wrapper = document.createElement('div');
  wrapper.className = 'emptyaction';
  append(wrapper, 'span', 'Illustrative preview', 'label');
  append(wrapper, 'h3', title);
  append(wrapper, 'p', description);
  if (action === 'claim' || action === 'reinvest') {
    const input = document.createElement('input');
    input.id = `${action}Amount`;
    input.className = 'action-amount';
    input.value = action === 'reinvest' ? '1.000000000' : '0.000000001';
    input.inputMode = 'decimal';
    input.maxLength = 21;
    input.setAttribute('aria-label', `${title} amount`);
    wrapper.appendChild(input);
  }
  const buttonLabel = action === 'claim' ? 'Claim X1P' : action === 'reinvest' ? 'Reinvest X1P' : 'Exit position';
  const button = append(wrapper, 'button', buttonLabel, 'button primary');
  button.type = 'button';
  button.dataset.submitAction = action;
  panel.appendChild(wrapper);
}

let modalOpener = null;
let activeReceiptSignature = null;

function receiptExplorerUrl(signature, runtimeConfig = window.PANDADRIP_CONFIG || {}) {
  if (!RECEIPT_SIGNATURE_PATTERN.test(String(signature || ''))) return null;
  const network = runtimeConfig.cluster === 'x1:mainnet' ? 'mainnet' : 'testnet';
  return `https://x1bench.vercel.app/?network=${network}#${encodeURIComponent(signature)}`;
}

function setPersistentReceipt(signature, status, title, runtimeConfig = window.PANDADRIP_CONFIG || {}) {
  const href = receiptExplorerUrl(signature, runtimeConfig);
  if (!href) return false;
  const record = { version: 1, signature, status, title, href, updatedAt: Date.now() };
  try { window.localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(record)); } catch { /* Receipt remains visible for this page. */ }
  const dock = document.getElementById('persistentReceipt');
  if (!dock) return true;
  document.getElementById('persistentReceiptStatus').textContent = status;
  document.getElementById('persistentReceiptTitle').textContent = title;
  const link = document.getElementById('persistentReceiptExplorer');
  link.href = href;
  dock.hidden = false;
  return true;
}

function restorePersistentReceipt() {
  let record = null;
  try { record = JSON.parse(window.localStorage.getItem(RECEIPT_STORAGE_KEY) || 'null'); } catch { record = null; }
  if (!record || record.version !== 1 || !RECEIPT_SIGNATURE_PATTERN.test(String(record.signature || ''))) return false;
  return setPersistentReceipt(record.signature, String(record.status || 'Receipt ready'), String(record.title || 'Latest Panda Drip transaction'));
}

function dismissPersistentReceipt() {
  try { window.localStorage.removeItem(RECEIPT_STORAGE_KEY); } catch { /* Keep dismissal usable without storage. */ }
  const dock = document.getElementById('persistentReceipt');
  if (dock) dock.hidden = true;
}

function resetTransactionFlow(enabled = true) {
  activeReceiptSignature = null;
  const steps = [...document.querySelectorAll('#transactionSteps li')];
  steps.forEach((step, index) => {
    step.classList.toggle('active', enabled && index === 0);
    step.classList.remove('done');
  });
  document.getElementById('transactionSteps').hidden = !enabled;
  document.getElementById('advanceTransaction').hidden = !enabled;
  document.getElementById('advanceTransaction').textContent = 'Preview flow';
  document.getElementById('receipt').hidden = true;
  document.getElementById('walletChoices').hidden = true;
  document.getElementById('transactionSafety').hidden = false;
  document.getElementById('transactionSafety').textContent = 'NO TRANSACTION WAS CREATED OR SUBMITTED';
}

function openModal(title, text, opener, transaction = true) {
  const modal = document.getElementById('modal');
  modalOpener = opener || document.activeElement;
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalText').textContent = text;
  resetTransactionFlow(transaction);
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.querySelector('main').setAttribute('inert', '');
  document.querySelector('nav').setAttribute('inert', '');
  modal.querySelector('button').focus();
}

function openReceiptModal(title, text, signature, opener, status = 'confirmed') {
  openModal(title, text, opener, false);
  activeReceiptSignature = signature || null;
  document.getElementById('receipt').hidden = false;
  document.getElementById('receiptChanges').textContent = text;
  document.getElementById('transactionSafety').hidden = false;
  document.getElementById('transactionSafety').textContent = status === 'submitted'
    ? 'SUBMITTED · WAITING FOR X1 CONFIRMATION'
    : 'CONFIRMED · REVIEWED TRANSACTION VERIFIED';
}

function updateActiveReceipt(signature, title, text) {
  const modal = document.getElementById('modal');
  if (!modal.classList.contains('open') || !signature || activeReceiptSignature !== signature) return false;
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalText').textContent = text;
  document.getElementById('receiptChanges').textContent = text;
  document.getElementById('transactionSafety').textContent = 'CONFIRMED · REVIEWED TRANSACTION VERIFIED';
  return true;
}

function closeModal() {
  const modal = document.getElementById('modal');
  modal.classList.remove('open');
  document.querySelector('main').removeAttribute('inert');
  document.querySelector('nav').removeAttribute('inert');
  if (modalOpener && modalOpener.isConnected) modalOpener.focus();
  else if (modal.contains(document.activeElement)) document.activeElement.blur();
  modal.setAttribute('aria-hidden', 'true');
  modalOpener = null;
  activeReceiptSignature = null;
}

function isMobileDevice() {
  return window.matchMedia('(max-width: 760px)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(window.navigator.userAgent || '');
}

function backpackBrowseUrl() {
  const url = new URL('/drip-mobile/', window.location.origin).href;
  const ref = window.location.origin;
  return `https://backpack.app/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}`;
}

const mobileX1Facades = new WeakMap();
const mobileBackpackFacades = new WeakMap();

function getWalletProvider(kind) {
  if (kind === 'x1') {
    const candidates = [window.x1Wallet, window.x1, window.solana];
    const nativeProvider = candidates.find(provider => provider && provider.isX1Wallet) || null;
    if (!nativeProvider || !isMobileDevice() || !window.PandaDripMobileX1) return nativeProvider;
    if (!mobileX1Facades.has(nativeProvider)) {
      mobileX1Facades.set(nativeProvider, window.PandaDripMobileX1.createMobileX1Provider(nativeProvider, { expectedChain: 'x1:mainnet' }));
    }
    return mobileX1Facades.get(nativeProvider);
  }
  if (kind === 'backpack') {
    const backpack = window.backpack;
    const nested = backpack && backpack.solana;
    const xnft = window.xnft && window.xnft.solana;
    const isBackpackRuntime = /Backpack/i.test(window.navigator.userAgent || '');
    const marked = provider => provider && (provider.isBackpack === true || provider.name === 'Backpack');
    let nativeProvider = null;
    if (nested && (marked(nested) || marked(backpack) || isBackpackRuntime)) nativeProvider = nested;
    else if (xnft && (marked(xnft) || isBackpackRuntime) && typeof xnft.connect === 'function') nativeProvider = xnft;
    else if (marked(backpack) && typeof backpack.connect === 'function') nativeProvider = backpack;
    else if (window.solana && (marked(window.solana) || isBackpackRuntime) && typeof window.solana.connect === 'function') nativeProvider = window.solana;
    if (!nativeProvider || !isMobileDevice() || !window.PandaDripMobileX1) return nativeProvider;
    if (!mobileBackpackFacades.has(nativeProvider)) {
      mobileBackpackFacades.set(nativeProvider, window.PandaDripMobileX1.createMobileBackpackProvider(nativeProvider, { expectedChain: 'x1:mainnet' }));
    }
    return mobileBackpackFacades.get(nativeProvider);
  }
  return null;
}

async function waitForWallet(kind, timeoutMs = 2000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const provider = getWalletProvider(kind);
    if (provider) return provider;
    await new Promise(resolve => window.setTimeout(resolve, 50));
  }
  return null;
}

function requestedActionLanded(action, before, after) {
  if (!before || !after || !action) return false;
  const previous = before.position;
  const current = after.position;
  if (action.action === 'deposit') {
    const fee = action.amount * 200n / 10_000n;
    const expectedWeight = action.amount - fee - fee;
    return Boolean(current && current.glowWeight - (previous ? previous.glowWeight : 0n) === expectedWeight);
  }
  if (action.action === 'claim') return Boolean(previous && current && after.walletXnm - before.walletXnm === action.amount);
  if (action.action === 'reinvest') {
    const fee = action.amount * 400n / 10_000n;
    return Boolean(previous && current && current.glowWeight - previous.glowWeight === action.amount - fee);
  }
  if (action.action === 'exit') return Boolean(previous && !current && after.walletXnm > before.walletXnm);
  return false;
}

function confirmedActionSnapshot(action, before, state) {
  return requestedActionLanded(action, before, state) ? state : null;
}

async function reconcileActionState({
  readState,
  matches,
  onProgress = () => {},
  delays = [0, 250, 750, 1500, 2500, 4000],
  wait = delay => new Promise(resolve => setTimeout(resolve, delay)),
}) {
  if (typeof readState !== 'function' || typeof matches !== 'function') throw new Error('State reconciliation requires a reader and exact action matcher.');
  let latestState = null;
  let latestError = null;
  let previousDelay = 0;
  for (let index = 0; index < delays.length; index += 1) {
    const delay = Math.max(0, delays[index]);
    const waitFor = Math.max(0, delay - previousDelay);
    if (waitFor > 0) await wait(waitFor);
    previousDelay = Math.max(previousDelay, delay);
    onProgress({ attempt: index + 1, total: delays.length, delay });
    try {
      latestState = await readState();
      latestError = null;
      if (matches(latestState)) return { matched: true, state: latestState, attempts: index + 1, error: null };
    } catch (error) {
      latestError = error;
    }
  }
  return { matched: false, state: latestState, attempts: delays.length, error: latestError };
}

function liveExitFinality(state) {
  if (!state || !state.protocol || !state.position) throw new Error('No live position is available for exit.');
  return state.protocol.totalGlowWeight === state.position.glowWeight;
}

function liveExitPayout(state) {
  if (!state || !state.protocol || !state.position) throw new Error('No live position is available for exit.');
  return liveExitFinality(state)
    ? (state.protocol.actualVaultXnm || state.protocol.vaultXnm)
    : state.position.glowWeight + state.claimable;
}

function exitReviewFingerprint(owner, state) {
  if (!owner || !state || !state.position) return null;
  return [
    publicKeyText(owner),
    state.position.glowWeight,
    state.position.deferredExitReserve,
    liveExitFinality(state),
  ].join(':');
}

function classifyExitReview(reviewedFingerprint, reviewedMinimumPayout, freshFingerprint, freshPayout) {
  const validReviewedFloor = typeof reviewedMinimumPayout === 'bigint' && reviewedMinimumPayout >= 0n;
  const validFreshPayout = typeof freshPayout === 'bigint' && freshPayout >= 0n;
  const requiresRequote = !validReviewedFloor
    || !validFreshPayout
    || !reviewedFingerprint
    || reviewedFingerprint !== freshFingerprint
    || freshPayout < reviewedMinimumPayout;
  return {
    requiresRequote,
    minimumPayout: requiresRequote ? freshPayout : reviewedMinimumPayout,
  };
}

function friendlyTransactionError(error) {
  const message = error && error.message ? error.message : String(error || 'Unknown wallet error.');
  const details = `${message}\n${Array.isArray(error && error.logs) ? error.logs.join('\n') : ''}`;
  if (/0x1773|custom program error:\s*6003|ClaimExceedsAvailable/i.test(details)) {
    return 'Your available dividends changed before submission. Nothing was submitted. The dashboard is refreshing—review the new amount and try again.';
  }
  if (/0x1779|custom program error:\s*6009/i.test(message)) {
    return 'This deposit would exceed the game capacity limit. Enter a smaller amount or use Max.';
  }
  return message;
}

function walletPublicKey(value, depth = 0) {
  if (!value || depth > 4) return null;
  if (value.publicKey && value.publicKey !== value) return walletPublicKey(value.publicKey, depth + 1);
  if (value.address && value.address !== value) return walletPublicKey(value.address, depth + 1);
  if (value.account && value.account !== value) return walletPublicKey(value.account, depth + 1);
  return value;
}

function publicKeyText(value) {
  if (!value) return '';
  return typeof value.toBase58 === 'function' ? value.toBase58() : String(value);
}

async function readX1xWalletBalance({ rpcUrl, owner, mint, tokenProgram, fetchImpl = fetch }) {
  if (!/^https:\/\//.test(rpcUrl || '') || !owner || !mint || !tokenProgram) {
    throw new Error('Wallet balance requires the pinned X1 Mainnet RPC and X1P identity.');
  }
  const id = Date.now();
  const response = await fetchImpl(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0', id, method: 'getTokenAccountsByOwner',
      params: [owner, { mint }, { commitment: 'finalized', encoding: 'jsonParsed' }],
    }),
  });
  if (!response.ok) throw new Error(`X1 RPC returned HTTP ${response.status}.`);
  const payload = await response.json();
  const slot = payload?.result?.context?.slot;
  const accounts = payload?.result?.value;
  if (payload?.error || !Number.isSafeInteger(slot) || slot < 0 || !Array.isArray(accounts)) {
    throw new Error('X1 RPC returned an invalid wallet balance response.');
  }
  let amount = 0n;
  for (const entry of accounts) {
    const account = entry?.account;
    const info = account?.data?.parsed?.info;
    const tokenAmount = info?.tokenAmount;
    if (account?.owner !== tokenProgram || account?.data?.program !== 'spl-token-2022'
      || info?.mint !== mint || info?.owner !== owner || info?.state !== 'initialized'
      || tokenAmount?.decimals !== 9 || !/^\d+$/.test(tokenAmount?.amount || '')) {
      throw new Error('X1 RPC returned an invalid X1P token account.');
    }
    amount += BigInt(tokenAmount.amount);
    if (amount > MAX_U64) throw new Error('Wallet X1P balance exceeds the supported on-chain range.');
  }
  return { amount, slot };
}

function transactionsEnabled(config, client) {
  return Boolean(
    config
    && config.enabled
    && config.mint
    && client
    && config.programId === client.PROGRAM_ID.toBase58()
    && config.tokenProgram === client.TOKEN_PROGRAM_ID.toBase58(),
  );
}

function buildGameInstruction(client, action, owner, mint, amount, minimumPayout = null, tokenProgramId = client.TOKEN_PROGRAM_ID, state = null) {
  if (publicKeyText(tokenProgramId) !== client.TOKEN_PROGRAM_ID.toBase58()) {
    throw new Error('X1P actions require the pinned Token-2022 Program.');
  }
  if (action === 'deposit') return client.buildDeposit({ owner, mint, amount, tokenProgramId });
  if (action === 'claim') return client.buildClaim({ owner, mint, amount, tokenProgramId });
  if (action === 'reinvest') return client.buildReinvest({ owner, mint, amount, tokenProgramId });
  if (action === 'exit') {
    if (!state || !state.protocol || !state.position || !Number.isSafeInteger(state.observedSlot)) throw new Error('Exit requires a fresh versioned state observation.');
    return client.buildExit({
      owner,
      mint,
      minimumPayout,
      expectedPositionVersion: state.position.stateVersion,
      expirySlot: BigInt(state.observedSlot + 150),
      expectedFinalExit: liveExitFinality(state),
      tokenProgramId,
    });
  }
  throw new Error('Unknown Panda Drip action.');
}

function initializePage() {
  document.documentElement.classList.toggle('mobile-device', isMobileDevice());
  const mobileMedia = window.matchMedia('(max-width: 760px)');
  if (typeof mobileMedia.addEventListener === 'function') mobileMedia.addEventListener('change', () => {
    document.documentElement.classList.toggle('mobile-device', isMobileDevice());
  });
  const ids = ['amount', 'maxDeposit', 'walletBalance', 'validation', 'send', 'immediate', 'deferred', 'weight', 'principal', 'projectedWeight', 'previewBtn', 'previewDepositCelebration', 'depositPanel', 'otherPanel', 'actionCard', 'actionTitle', 'closeAction', 'disconnectedState', 'loadingState', 'emptyState', 'position', 'activityHistory', 'walletAssetBar', 'connectedWalletBalance', 'connectedWalletAddress', 'walletBalanceSource', 'connectWallet', 'disconnectWallet', 'walletAddress', 'viewExample', 'advanceTransaction', 'closeModal', 'receipt', 'receiptChanges', 'transactionSafety', 'walletChoices', 'connectX1', 'connectBackpack'];
  const elements = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
  const client = window.PandaDripClient || null;
  const runtimeConfig = Object.freeze({ ...(client ? client.DEFAULT_CONFIG : {}), ...(window.PANDADRIP_CONFIG || {}) });
  restorePersistentReceipt();
  document.getElementById('dismissPersistentReceipt')?.addEventListener('click', dismissPersistentReceipt);
  try { effectsMuted = window.localStorage.getItem(EFFECTS_STORAGE_KEY) === 'muted'; } catch { effectsMuted = false; }
  const effectsToggle = document.getElementById('effectsToggle');
  renderEffectsToggle();
  effectsToggle?.addEventListener('click', () => setEffectsMuted(!effectsMuted));
  const liveTransactions = transactionsEnabled(runtimeConfig, client);
  let connectedPublicKey = null;
  const walletNames = new WeakMap();
  const walletProviderSessions = window.PandaDripMobileX1
    && typeof window.PandaDripMobileX1.createMobileProviderSessionRegistry === 'function'
    ? window.PandaDripMobileX1.createMobileProviderSessionRegistry()
    : null;
  const deactivateWalletProviderSession = provider => {
    if (walletProviderSessions) walletProviderSessions.deactivate(provider);
  };
  let pendingLiveAction = null;
  let liveGameState = null;
  let liveWalletXnm = 0n;
  let liveDepositMax = 0n;
  let hasShownDefaultAction = false;
  let currentAction = null;
  let transactionInFlight = false;
  let liveStateRequestEpoch = 0;

  function setFundsActionControlsLocked(locked) {
    document.querySelectorAll('[data-action-target]').forEach(button => {
      if (locked) {
        if (!button.dataset.readyLabel) button.dataset.readyLabel = button.textContent;
        button.disabled = true;
        button.textContent = '⌛ Please wait';
        button.setAttribute('aria-busy', 'true');
      } else {
        button.disabled = false;
        if (button.dataset.readyLabel) {
          button.textContent = button.dataset.readyLabel;
          delete button.dataset.readyLabel;
        }
        button.removeAttribute('aria-busy');
      }
    });
  }

  function shortWalletAddress(address) {
    return address.length > 12 ? `${address.slice(0, 5)}…${address.slice(-5)}` : address;
  }

  function updateWalletConnectControls(address = '') {
    document.querySelectorAll('[data-wallet-menu]').forEach((button) => {
      const connected = Boolean(address);
      button.classList.toggle('connected', connected);
      button.textContent = connected
        ? (button === elements.connectWallet ? shortWalletAddress(address) : 'Wallet connected')
        : 'Connect wallet';
      button.title = connected ? `Connected wallet · ${address}` : '';
    });
  }

  function renderConnectedWalletBalance(address, amount, slot = null, commitment = 'finalized') {
    liveWalletXnm = amount;
    const commitmentLabel = commitment === 'confirmed' ? 'Confirmed' : 'Finalized';
    elements.walletAssetBar.hidden = false;
    elements.connectedWalletAddress.textContent = address;
    elements.connectedWalletBalance.textContent = `${formatXnmDisplay(amount)} X1P`;
    elements.walletBalanceSource.textContent = slot === null
      ? `${commitmentLabel} X1 Mainnet balance`
      : `${commitmentLabel} X1 Mainnet balance · slot ${slot.toLocaleString('en-US')}`;
    elements.walletBalance.textContent = `${walletProvider ? (walletNames.get(walletProvider) || 'Connected wallet') : 'Connected wallet'} balance · ${formatXnmDisplay(amount)} X1P`;
    elements.connectWallet.textContent = shortWalletAddress(address);
  }

  function applyLiveState(state, commitment = 'finalized') {
    liveGameState = state;
    renderConnectedWalletBalance(publicKeyText(connectedPublicKey), state.walletXnm || 0n, state.observedSlot || null, commitment);
    const capRoom = state.protocol && state.protocol.protocolCap > state.protocol.vaultXnm ? state.protocol.protocolCap - state.protocol.vaultXnm : 0n;
    liveDepositMax = liveWalletXnm < capRoom ? liveWalletXnm : capRoom;
    elements.maxDeposit.disabled = liveDepositMax < BASE;
    elements.maxDeposit.title = capRoom < liveWalletXnm ? `Limited by remaining game capacity: ${formatXnm(capRoom)} X1P` : 'Use wallet balance';
    document.querySelector('.action-card-head .label').textContent = 'Live game action';
    if (!elements.actionCard.hidden && currentAction === 'deposit') updateDepositPreview();
    const protocol = state.protocol;
    if (protocol) document.getElementById('heroContractBalance').textContent = `${formatXnmDisplay(protocol.vaultXnm)} X1P`;
    if (!state.position) return;
    const position = state.position;
    const shareThousandths = protocol.totalGlowWeight ? position.glowWeight * 100_000n / protocol.totalGlowWeight : 0n;
    document.querySelector('.weight-card .tag').textContent = 'Live position';
    document.querySelector('.weight-value').textContent = formatXnmDisplay(position.glowWeight);
    document.querySelector('.poolshare').textContent = `${shareThousandths / 1000n}.${String(shareThousandths % 1000n).padStart(3, '0')}% of live pool`;
    document.querySelector('.reward-card .tag').textContent = 'Live position';
    document.querySelector('.reward-value').textContent = formatXnmDisplay(state.claimable);
    document.querySelector('.reward-gains').hidden = true;
    const facts = document.querySelectorAll('.quickfacts .fact b');
    facts[0].textContent = `${formatXnmDisplay(position.glowWeight)} X1P`;
    facts[1].textContent = `${formatXnmDisplay(position.deferredExitReserve)} X1P`;
    facts[2].textContent = `${formatXnmDisplay(position.glowWeight + state.claimable)} X1P`;
    facts[3].textContent = `${formatXnmDisplay(protocol.vaultXnm)} X1P`;
    document.querySelector('.quickfacts .contract small').textContent = 'Live global game balance';
    if (!elements.actionCard.hidden && currentAction === 'exit') {
      renderExitPanel(elements.otherPanel, state);
    } else if (!elements.actionCard.hidden && (currentAction === 'claim' || currentAction === 'reinvest')) {
      const input = document.getElementById(`${currentAction}Amount`);
      const button = elements.otherPanel.querySelector('[data-submit-action]');
      if (input && button) {
        let unavailable = true;
        try {
          const amount = parseXnm(input.value);
          unavailable = amount <= 0n || amount > state.claimable || (currentAction === 'reinvest' && amount < BASE);
        } catch (_error) {}
        button.disabled = unavailable;
      }
    }
    elements.activityHistory.hidden = true;
  }

  function updateDepositPreview() {
    try {
      const result = calculateDeposit(elements.amount.value);
      if (liveGameState && result.deposit > liveWalletXnm) throw new Error(`Wallet balance is ${formatXnm(liveWalletXnm)} X1P.`);
      if (liveGameState && result.deposit > liveDepositMax) throw new Error(`Amount exceeds remaining game capacity. Maximum deposit is ${formatXnm(liveDepositMax)} X1P.`);
      elements.send.textContent = `${formatXnm(result.deposit)} X1P`;
      elements.immediate.textContent = `${formatXnm(result.immediateFee)} X1P`;
      elements.deferred.textContent = `${formatXnm(result.deferredFee)} X1P`;
      elements.weight.textContent = formatXnm(result.glowWeight);
      elements.principal.textContent = `${formatXnm(result.glowWeight)} X1P`;
      const currentWeight = liveGameState ? (liveGameState.position ? liveGameState.position.glowWeight : 0n) : EXAMPLE_GLOW_WEIGHT;
      elements.projectedWeight.textContent = formatXnm(currentWeight + result.glowWeight);
      elements.validation.textContent = 'Your existing BAMBOO participates in the immediate distribution. Newly created weight does not.';
      elements.validation.style.color = '';
      elements.previewBtn.disabled = false;
    } catch (error) {
      ['send', 'immediate', 'deferred', 'weight', 'principal', 'projectedWeight'].forEach(id => { elements[id].textContent = '—'; });
      elements.validation.textContent = error.message;
      elements.validation.style.color = 'var(--red)';
      elements.previewBtn.disabled = true;
    }
  }

  elements.amount.addEventListener('input', updateDepositPreview);
  elements.maxDeposit.addEventListener('click', () => {
    if (!liveGameState || liveDepositMax < BASE) return;
    elements.amount.value = formatXnmInput(liveDepositMax);
    updateDepositPreview();
  });
  elements.previewBtn.addEventListener('click', () => reviewGameAction('deposit', elements.previewBtn));
  elements.previewDepositCelebration.addEventListener('click', () => {
    try {
      playDepositCelebration(calculateDeposit(elements.amount.value).glowWeight, true);
    } catch (error) {
      elements.validation.textContent = error.message;
      elements.validation.style.color = 'var(--red)';
    }
  });

  const viewStates = ['disconnected', 'loading', 'empty', 'position'];
  function setViewState(state) {
    if (!viewStates.includes(state)) state = 'disconnected';
    elements.disconnectedState.hidden = state !== 'disconnected';
    elements.loadingState.hidden = state !== 'loading';
    elements.emptyState.hidden = state !== 'empty';
    elements.position.hidden = state !== 'position';
    elements.activityHistory.hidden = state !== 'position';
    // Keep an action the player is editing visible through loading and live refreshes.
    // Only an explicit disconnect should close it automatically.
    if (state === 'disconnected') elements.actionCard.hidden = true;
    document.body.dataset.viewState = state;
  }

  let walletProvider = null;
  let mobileConnectionAttemptEpoch = 0;
  let pendingMobileReconciliation = null;
  const mobileWalletRequestGuard = isMobileDevice()
    && window.PandaDripMobileX1
    && typeof window.PandaDripMobileX1.createMobileWalletRequestGuard === 'function'
    ? window.PandaDripMobileX1.createMobileWalletRequestGuard({
        getProvider: () => walletProvider,
        getOwner: () => publicKeyText(connectedPublicKey),
      })
    : null;
  const mobileSafeUnlockCoordinator = window.PandaDripMobileX1
    && typeof window.PandaDripMobileX1.createMobileSafeUnlockCoordinator === 'function'
    ? window.PandaDripMobileX1.createMobileSafeUnlockCoordinator()
    : null;
  async function showConnectedWallet(publicKey, reportErrors = true) {
    const address = publicKeyText(publicKey);
    const previousAddress = publicKeyText(connectedPublicKey);
    if (previousAddress && previousAddress !== address) {
      if (mobileWalletRequestGuard) mobileWalletRequestGuard.invalidate();
      pendingMobileReconciliation = null;
      liveGameState = null;
      liveWalletXnm = 0n;
      liveDepositMax = 0n;
      pendingLiveAction = null;
      if (!transactionInFlight) closeModal();
    }
    connectedPublicKey = publicKey;
    const requestEpoch = ++liveStateRequestEpoch;
    const providerAtRefresh = walletProvider;
    const walletRefreshSnapshot = mobileWalletRequestGuard ? mobileWalletRequestGuard.snapshot() : null;
    const walletRefreshIsCurrent = () => walletRefreshSnapshot
      ? walletRefreshSnapshot.isCurrent()
      : walletProvider === providerAtRefresh
        && Boolean(connectedPublicKey)
        && publicKeyText(connectedPublicKey) === address;
    elements.walletAddress.textContent = address;
    elements.connectedWalletAddress.textContent = address;
    elements.connectedWalletBalance.textContent = 'Reading finalized balance…';
    elements.walletBalanceSource.textContent = 'Verifying Token-2022 X1P accounts on X1 Mainnet';
    elements.walletAssetBar.hidden = false;
    updateWalletConnectControls(address);
    // Background RPC refreshes must not hide an action the player is editing.
    if (reportErrors) setViewState('loading');
    try {
      const walletBalance = await readX1xWalletBalance({
        rpcUrl: runtimeConfig.rpcUrl,
        owner: address,
        mint: runtimeConfig.mint,
        tokenProgram: runtimeConfig.tokenProgram,
      });
      if (requestEpoch !== liveStateRequestEpoch || !walletRefreshIsCurrent()
        || !connectedPublicKey || publicKeyText(connectedPublicKey) !== address) return null;
      renderConnectedWalletBalance(address, walletBalance.amount, walletBalance.slot);
    } catch (_error) {
      if (requestEpoch !== liveStateRequestEpoch || !walletRefreshIsCurrent()) return null;
      elements.connectedWalletBalance.textContent = 'Balance unavailable';
      elements.walletBalanceSource.textContent = 'Finalized X1 Mainnet balance could not be verified';
      elements.walletBalance.textContent = 'Connected wallet balance unavailable';
    }
    if (!walletRefreshIsCurrent()) return null;
    if (!liveTransactions) {
      setViewState('empty');
      const state = { walletXnm: liveWalletXnm, position: null, protocol: null };
      if (mobileSafeUnlockCoordinator) mobileSafeUnlockCoordinator.accept(state);
      return state;
    }
    try {
      const state = await client.readGameState({ owner: address, mint: runtimeConfig.mint, tokenProgramId: runtimeConfig.tokenProgram, rpcUrl: runtimeConfig.rpcUrl, independentRpcUrl: runtimeConfig.independentRpcUrl, rpcPolicy: runtimeConfig.rpcPolicy, valuable: runtimeConfig.valuable });
      if (requestEpoch !== liveStateRequestEpoch || !walletRefreshIsCurrent()
        || !connectedPublicKey || publicKeyText(connectedPublicKey) !== address) return null;
      setViewState(state.position ? 'position' : 'empty');
      applyLiveState(state);
      if (!hasShownDefaultAction) {
        hasShownDefaultAction = true;
        showAction('deposit', null);
      }
      if (mobileSafeUnlockCoordinator) mobileSafeUnlockCoordinator.accept(state);
      return state;
    } catch (error) {
      if (requestEpoch !== liveStateRequestEpoch || !walletRefreshIsCurrent()) return null;
      if (reportErrors) {
        setViewState('empty');
        openModal('Could not read Panda Drip', error.message, elements.connectWallet, false);
      }
    }
  }

  function scheduleConnectedWalletRefresh(publicKey, onRefresh = null, delays = [1500, 4000, 8000, 15000, 30000]) {
    for (const delay of delays) {
      window.setTimeout(async () => {
        if (connectedPublicKey && publicKeyText(connectedPublicKey) === publicKeyText(publicKey)) {
          const state = await showConnectedWallet(publicKey, false);
          if (state && onRefresh) onRefresh(state);
        }
      }, delay);
    }
  }

  function acceptPendingMobileReconciliation(state) {
    const pending = pendingMobileReconciliation;
    if (!pending || !state || !connectedPublicKey
      || publicKeyText(connectedPublicKey) !== pending.owner
      || !pending.matches(state)) return false;
    pendingMobileReconciliation = null;
    pending.accept(state);
    return true;
  }

  const mobileResumeRefresh = isMobileDevice()
    && window.PandaDripMobileX1
    && typeof window.PandaDripMobileX1.createMobileResumeRefresh === 'function'
    ? window.PandaDripMobileX1.createMobileResumeRefresh({
        root: window,
        document,
        shouldRefresh: () => Boolean(
          isMobileDevice()
          && connectedPublicKey
          && walletProvider
          && (walletProvider.isX1Wallet === true || walletProvider.isBackpack === true)
        ),
        refresh: async () => {
          const publicKey = connectedPublicKey;
          if (!publicKey) return null;
          const state = await showConnectedWallet(publicKey, false);
          if (state) acceptPendingMobileReconciliation(state);
          return state;
        },
      })
    : null;

  function openWalletChooser(opener) {
    const mobile = isMobileDevice();
    const backpackInjected = Boolean(getWalletProvider('backpack'));
    openModal('Choose a wallet', mobile
      ? 'Use Backpack’s in-app browser for the smoothest mobile connection.'
      : 'Connect with X1 Wallet or Backpack. Backpack must be configured for the X1 network before signing.', opener, false);
    elements.connectBackpack.textContent = mobile && !backpackInjected ? 'Open in Backpack' : 'Backpack';
    elements.walletChoices.classList.toggle('mobile-wallet-choices', mobile);
    elements.walletChoices.hidden = false;
    elements.transactionSafety.hidden = true;
    elements.connectX1.focus();
  }

  async function connectSelectedWallet(kind, automatic = false) {
    const connectionAttempt = ++mobileConnectionAttemptEpoch;
    deactivateWalletProviderSession(walletProvider);
    walletProvider = null;
    if (mobileWalletRequestGuard) mobileWalletRequestGuard.invalidate();
    pendingMobileReconciliation = null;
    connectedPublicKey = null;
    liveStateRequestEpoch += 1;
    liveGameState = null;
    liveWalletXnm = 0n;
    liveDepositMax = 0n;
    pendingLiveAction = null;
    hasShownDefaultAction = false;
    window.localStorage.removeItem('pandadrip.walletKind');
    elements.walletAddress.textContent = '';
    elements.connectedWalletAddress.textContent = '';
    elements.connectedWalletBalance.textContent = '';
    elements.walletBalanceSource.textContent = '';
    updateWalletConnectControls();
    elements.walletAssetBar.hidden = true;
    setViewState('disconnected');
    const name = kind === 'backpack' ? 'Backpack' : 'X1 Wallet';
    if (!automatic) {
      elements.connectX1.disabled = true;
      elements.connectBackpack.disabled = true;
      closeModal();
    }
    elements.connectWallet.disabled = true;
    elements.connectWallet.textContent = automatic ? `Restoring ${name}…` : `Opening ${name}…`;
    try {
      let detectedProvider = getWalletProvider(kind);
      if (!detectedProvider && kind === 'backpack' && isMobileDevice() && !automatic) {
        window.location.assign(backpackBrowseUrl());
        return;
      }
      if (!detectedProvider) detectedProvider = await waitForWallet(kind, automatic ? 3500 : 2000);
      if (connectionAttempt !== mobileConnectionAttemptEpoch) return;
      if (!detectedProvider) throw new Error(isMobileDevice()
        ? `${name} was not detected. Open this site inside the ${name} app and try again.`
        : `${name} was not detected. Install or enable the ${name} browser extension, then reload.`);
      const selectedProvider = detectedProvider;
      walletProvider = selectedProvider;
      walletNames.set(selectedProvider, name);
      const connectOptions = automatic ? { onlyIfTrusted: true } : {};
      const backpackConnectOptions = kind === 'backpack' && isMobileDevice()
        ? { ...connectOptions, chain: runtimeConfig.cluster }
        : connectOptions;
      const result = kind === 'x1'
        ? await selectedProvider.connect({ ...connectOptions, chain: runtimeConfig.cluster })
        : await selectedProvider.connect(backpackConnectOptions);
      if (connectionAttempt !== mobileConnectionAttemptEpoch || walletProvider !== selectedProvider) return;
      if (kind === 'x1' && !automatic && (result.chain || selectedProvider.chain) !== runtimeConfig.cluster && typeof selectedProvider.switchChain === 'function') {
        await selectedProvider.switchChain(runtimeConfig.cluster);
        if (connectionAttempt !== mobileConnectionAttemptEpoch || walletProvider !== selectedProvider) return;
      }
      const publicKey = walletPublicKey(result) || walletPublicKey(selectedProvider.publicKey);
      if (!publicKey) throw new Error(`${name} connected without returning a Solana address.`);
      if (client) {
        await client.validateProviderSnapshot(selectedProvider, publicKey, runtimeConfig);
        if (connectionAttempt !== mobileConnectionAttemptEpoch || walletProvider !== selectedProvider) return;
      }
      if (typeof selectedProvider.on === 'function' && walletProviderSessions) {
        walletProviderSessions.install(selectedProvider, connectionAttempt, providerSession => ({
          accountChanged: accountChange => {
            if (providerSession.epoch !== connectionAttempt || mobileConnectionAttemptEpoch !== connectionAttempt
              || walletProvider !== selectedProvider) return;
            const changedPublicKey = walletPublicKey(accountChange);
            if (changedPublicKey) {
              void showConnectedWallet(changedPublicKey);
              return;
            }
            deactivateWalletProviderSession(selectedProvider);
            walletProvider = null;
            if (mobileWalletRequestGuard) mobileWalletRequestGuard.invalidate();
            pendingMobileReconciliation = null;
            connectedPublicKey = null;
            hasShownDefaultAction = false;
            window.localStorage.removeItem('pandadrip.walletKind');
            elements.walletAddress.textContent = '';
            updateWalletConnectControls();
            elements.walletAssetBar.hidden = true;
            setViewState('disconnected');
          },
          disconnect: () => {
            if (providerSession.epoch !== connectionAttempt || mobileConnectionAttemptEpoch !== connectionAttempt
              || walletProvider !== selectedProvider) return;
            deactivateWalletProviderSession(selectedProvider);
            walletProvider = null;
            if (mobileWalletRequestGuard) mobileWalletRequestGuard.invalidate();
            pendingMobileReconciliation = null;
            connectedPublicKey = null;
            hasShownDefaultAction = false;
            window.localStorage.removeItem('pandadrip.walletKind');
            elements.walletAddress.textContent = '';
            updateWalletConnectControls();
            elements.walletAssetBar.hidden = true;
            setViewState('disconnected');
          },
        }));
      }
      window.localStorage.setItem('pandadrip.walletKind', kind);
      await showConnectedWallet(publicKey);
    } catch (error) {
      if (connectionAttempt !== mobileConnectionAttemptEpoch) return;
      deactivateWalletProviderSession(walletProvider);
      walletProvider = null;
      if (mobileWalletRequestGuard) mobileWalletRequestGuard.invalidate();
      pendingMobileReconciliation = null;
      connectedPublicKey = null;
      hasShownDefaultAction = false;
      window.localStorage.removeItem('pandadrip.walletKind');
      elements.walletAddress.textContent = '';
      updateWalletConnectControls();
      elements.walletAssetBar.hidden = true;
      setViewState('disconnected');
      if (!automatic) {
        openModal('Could not connect', error.message || `${name} rejected the connection request.`, elements.connectWallet, false);
      }
    } finally {
      if (connectionAttempt !== mobileConnectionAttemptEpoch) return;
      if (!automatic) {
        elements.connectX1.disabled = false;
        elements.connectBackpack.disabled = false;
      }
      elements.connectWallet.disabled = false;
      if (!connectedPublicKey) {
        updateWalletConnectControls();
          elements.walletAssetBar.hidden = true;
      }
    }
  }

  document.addEventListener('pointerdown', event => {
    const actionButton = event.target.closest('button');
    if (!actionButton) return;
    const buttonSound = actionButton.matches('[data-submit-action="exit"]')
      ? document.getElementById('exitButtonSound')
      : document.getElementById('dashboardButtonSound');
    playEffect(buttonSound);
  }, { passive: true });

  elements.connectWallet.addEventListener('click', event => openWalletChooser(event.currentTarget));
  document.querySelectorAll('[data-wallet-menu]').forEach(button => button.addEventListener('click', event => openWalletChooser(event.currentTarget)));
  elements.connectX1.addEventListener('click', () => connectSelectedWallet('x1'));
  elements.connectBackpack.addEventListener('click', () => connectSelectedWallet('backpack'));

  elements.disconnectWallet.addEventListener('click', async () => {
    const disconnectingProvider = walletProvider;
    deactivateWalletProviderSession(disconnectingProvider);
    walletProvider = null;
    try {
      if (disconnectingProvider && typeof disconnectingProvider.disconnect === 'function') await disconnectingProvider.disconnect();
    } finally {
      if (mobileWalletRequestGuard) mobileWalletRequestGuard.invalidate();
      pendingMobileReconciliation = null;
      connectedPublicKey = null;
      hasShownDefaultAction = false;
      window.localStorage.removeItem('pandadrip.walletKind');
      elements.walletAddress.textContent = '';
      updateWalletConnectControls();
      elements.walletAssetBar.hidden = true;
      setViewState('disconnected');
    }
  });
  elements.viewExample.addEventListener('click', () => {
    setViewState('loading');
    window.setTimeout(() => setViewState('position'), 550);
  });

  const requestedState = new URLSearchParams(window.location.search).get('state');
  setViewState(viewStates.includes(requestedState) ? requestedState : 'disconnected');
  const rememberedWallet = window.localStorage.getItem('pandadrip.walletKind');
  if (rememberedWallet === 'x1' || rememberedWallet === 'backpack') {
    window.setTimeout(() => { void connectSelectedWallet(rememberedWallet, true); }, 0);
  }

  const actionTitles = {
    deposit: 'Add X1P',
    claim: 'Claim X1P',
    reinvest: 'Reinvest rewards',
    exit: 'Exit position',
  };
  let actionOpener = null;

  function reviewGameAction(action, opener) {
    const amountInput = action === 'deposit' ? elements.amount : document.getElementById(`${action}Amount`);
    let amount = null;
    if (amountInput) amount = parseXnm(amountInput.value);
    if (action === 'claim' && amount <= 0n) throw new Error('Claim amount must be greater than zero.');
    if (action === 'reinvest' && amount < BASE) throw new Error('Minimum reinvestment is 1.000000000 X1P.');
    if ((action === 'claim' || action === 'reinvest') && (!liveGameState || !liveGameState.position)) throw new Error('No live position is available for this action.');
    if ((action === 'claim' || action === 'reinvest') && amount > liveGameState.claimable) throw new Error(`Only ${formatXnm(liveGameState.claimable)} X1P is currently claimable.`);
    const title = actionTitles[action];
    if (!liveTransactions) {
      openModal(`${title} unavailable`, 'This button is wired, but it cannot submit until Panda Drip is deployed and a verified X1P mint is configured.', opener, false);
      return;
    }
    if (!walletProvider || !connectedPublicKey) {
      openModal('Connect wallet first', 'Connect X1 Wallet before reviewing a game transaction.', opener, false);
      return;
    }
    const ownerAtReview = publicKeyText(connectedPublicKey);
    const minimumPayout = action === 'exit' ? liveExitPayout(liveGameState) : null;
    const instruction = buildGameInstruction(client, action, ownerAtReview, runtimeConfig.mint, amount, minimumPayout, runtimeConfig.tokenProgram, liveGameState);
    pendingLiveAction = {
      action, instruction, amount, title, opener, ownerAtReview,
      exitFingerprint: action === 'exit' ? exitReviewFingerprint(ownerAtReview, liveGameState) : null,
      exitMinimumPayout: action === 'exit' ? minimumPayout : null,
    };
    if (action === 'exit') {
      const payout = minimumPayout;
      const deferred = liveGameState && liveGameState.position ? liveGameState.position.deferredExitReserve : 0n;
      openModal(
        'Confirm position exit',
        `Review carefully: this closes the position, returns approximately ${formatXnm(payout)} X1P, and distributes ${formatXnm(deferred)} X1P of its pre-allocated deferred reserve according to the game rules. Wallet: ${ownerAtReview}.`,
        opener,
        true,
      );
      elements.advanceTransaction.textContent = 'Confirm exit in wallet';
      return;
    }
    // Deposit, claim and reinvest already show an exact action panel. The wallet owns
    // the final approval UI after this site-level review.
    elements.advanceTransaction.click();
  }

  function showAction(action, opener, shouldScroll = true) {
    currentAction = action;
    actionOpener = opener;
    elements.actionTitle.textContent = actionTitles[action];
    elements.actionCard.hidden = false;
    if (action === 'deposit') {
      elements.depositPanel.hidden = false;
      elements.otherPanel.hidden = true;
    } else {
      elements.depositPanel.hidden = true;
      elements.otherPanel.hidden = false;
      renderActionPanel(elements.otherPanel, action, liveGameState);
      if ((action === 'claim' || action === 'reinvest') && liveGameState) {
        const input = document.getElementById(`${action}Amount`);
        const button = elements.otherPanel.querySelector('[data-submit-action]');
        input.value = formatXnmInput(liveGameState.claimable);
        const unavailable = liveGameState.claimable === 0n || (action === 'reinvest' && liveGameState.claimable < BASE);
        button.disabled = unavailable;
        if (unavailable) {
          button.textContent = action === 'reinvest' ? 'At least 1 X1P claimable required' : 'Nothing claimable yet';
        }
      }
    }
    if (!client) {
      elements.previewBtn.disabled = true;
      elements.previewBtn.textContent = 'Preview only';
      elements.actionCard.querySelectorAll('[data-submit-action]').forEach(button => {
        button.disabled = true;
        button.textContent = 'Preview only';
      });
    }
    if (shouldScroll) elements.actionCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function hideAction() {
    currentAction = null;
    elements.actionCard.hidden = true;
    if (actionOpener && actionOpener.isConnected) actionOpener.focus();
    actionOpener = null;
  }

  document.querySelectorAll('[data-action-target]').forEach(button => {
    button.addEventListener('click', () => showAction(button.dataset.actionTarget, button));
  });
  elements.actionCard.addEventListener('click', event => {
    const button = event.target.closest('[data-submit-action]');
    if (!button) return;
    if (transactionInFlight) {
      openModal('Action already pending', 'Wait for the current transaction to finish verification before starting another action.', button, false);
      return;
    }
    try {
      reviewGameAction(button.dataset.submitAction, button);
    } catch (error) {
      openModal('Check the amount', error.message, button, false);
    }
  });
  elements.closeAction.addEventListener('click', hideAction);

  const modal = document.getElementById('modal');
  modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
  elements.closeModal.addEventListener('click', () => {
    pendingLiveAction = null;
    closeModal();
  });
  elements.advanceTransaction.addEventListener('click', async () => {
    if (pendingLiveAction) {
      if (transactionInFlight) return;
      transactionInFlight = true;
      setFundsActionControlsLocked(true);
      const action = pendingLiveAction;
      pendingLiveAction = null;
      const actionButton = action.opener;
      const actionButtonLabel = actionButton ? actionButton.textContent : '';
      if (actionButton) {
        actionButton.disabled = true;
        actionButton.textContent = 'Preparing…';
      }
      elements.advanceTransaction.disabled = true;
      elements.advanceTransaction.textContent = 'Preparing transaction…';
      // The website review modal must never sit behind the extension while approval
      // is pending. X1 Wallet owns the approval UI from this point onward.
      closeModal();
      const walletProviderAtRequest = walletProvider;
      const ownerAtRequest = action.ownerAtReview;
      const walletRequestSnapshot = mobileWalletRequestGuard ? mobileWalletRequestGuard.snapshot() : null;
      const walletRequestIsCurrent = () => walletRequestSnapshot
        ? walletRequestSnapshot.isCurrent()
        : walletProvider === walletProviderAtRequest
          && Boolean(connectedPublicKey)
          && publicKeyText(connectedPublicKey) === ownerAtRequest;
      const assertWalletRequestCurrent = message => {
        if (walletRequestIsCurrent()) return;
        const error = new Error(message);
        error.notSubmitted = true;
        error.staleWalletRequest = true;
        throw error;
      };
      let stateBeforeRequest = liveGameState;
      let controlsReleased = false;
      let keepControlsLocked = false;
      const releaseActionControls = () => {
        if (controlsReleased) return;
        controlsReleased = true;
        transactionInFlight = false;
        setFundsActionControlsLocked(false);
        elements.advanceTransaction.disabled = false;
        if (actionButton && actionButton.isConnected) {
          actionButton.disabled = false;
          actionButton.textContent = actionButtonLabel;
        }
      };
      try {
        if (!walletProviderAtRequest || !ownerAtRequest) throw new Error('The reviewed wallet is no longer connected. Review the action again.');
        // A trusted reconnect may refresh provider state, but it must never silently
        // replace the exact account whose balances and action the player reviewed.
        if (walletProviderAtRequest.isX1Wallet === true && typeof walletProviderAtRequest.connect === 'function') {
          const trustedStatus = await walletProviderAtRequest.connect({ onlyIfTrusted: true, chain: runtimeConfig.cluster });
          assertWalletRequestCurrent('Wallet changed during trusted reconnection. No transaction was submitted; review the action again.');
          const trustedKey = walletPublicKey(trustedStatus);
          const trustedOwner = publicKeyText(trustedKey);
          if (!trustedOwner || trustedOwner !== ownerAtRequest) {
            if (trustedKey) {
              connectedPublicKey = trustedKey;
              await showConnectedWallet(trustedKey, false);
            }
            throw new Error('Wallet account changed after review. No transaction was submitted. Review the action again for the newly selected account.');
          }
        }
        // Re-read every validated account and re-check the wallet immediately before
        // constructing the instruction that will be handed to the extension.
        await client.validateProviderSnapshot(walletProviderAtRequest, ownerAtRequest, runtimeConfig);
        assertWalletRequestCurrent('Wallet changed before submission. No transaction was submitted; review the action again.');
        if (walletProvider !== walletProviderAtRequest) {
          throw new Error('Wallet provider changed before submission. Review the transaction again.');
        }
        const freshState = await client.readGameState({ owner: ownerAtRequest, mint: runtimeConfig.mint, tokenProgramId: runtimeConfig.tokenProgram, rpcUrl: runtimeConfig.rpcUrl, independentRpcUrl: runtimeConfig.independentRpcUrl, rpcPolicy: runtimeConfig.rpcPolicy, valuable: runtimeConfig.valuable });
        assertWalletRequestCurrent('Wallet changed while refreshing protocol state. No transaction was submitted; review the action again.');
        await client.validateProviderSnapshot(walletProviderAtRequest, ownerAtRequest, runtimeConfig);
        assertWalletRequestCurrent('Wallet changed during final validation. No transaction was submitted; review the action again.');
        if (walletProvider !== walletProviderAtRequest) {
          throw new Error('Wallet provider changed during final validation. Review the transaction again.');
        }
        client.validateActionState(action.action, action.amount, freshState);
        const freshPayout = action.action === 'exit' ? liveExitPayout(freshState) : null;
        const reviewedMinimumPayout = action.exitMinimumPayout;
        const freshExitFingerprint = action.action === 'exit' ? exitReviewFingerprint(ownerAtRequest, freshState) : null;
        const exitReview = action.action === 'exit'
          ? classifyExitReview(action.exitFingerprint, reviewedMinimumPayout, freshExitFingerprint, freshPayout)
          : { requiresRequote: false, minimumPayout: null };
        if (exitReview.requiresRequote) {
          const refreshedInstruction = buildGameInstruction(client, 'exit', ownerAtRequest, runtimeConfig.mint, action.amount, freshPayout, runtimeConfig.tokenProgram, freshState);
          setViewState(freshState.position ? 'position' : 'empty');
          applyLiveState(freshState);
          pendingLiveAction = {
            ...action,
            instruction: refreshedInstruction,
            exitFingerprint: exitReviewFingerprint(ownerAtRequest, freshState),
            exitMinimumPayout: freshPayout,
          };
          const deferred = freshState.position ? freshState.position.deferredExitReserve : 0n;
          openModal(
            'Exit quote updated',
            `Review the fresh minimum payout of ${formatXnm(freshPayout)} X1P and deferred reserve of ${formatXnm(deferred)} X1P. Nothing was submitted.`,
            actionButton,
            true,
          );
          elements.advanceTransaction.textContent = 'Confirm updated exit in wallet';
          return;
        }
        stateBeforeRequest = freshState;
        const freshMinimumPayout = action.action === 'exit' ? exitReview.minimumPayout : null;
        const freshInstruction = buildGameInstruction(client, action.action, ownerAtRequest, runtimeConfig.mint, action.amount, freshMinimumPayout, runtimeConfig.tokenProgram, freshState);
        if (actionButton && actionButton.isConnected) actionButton.textContent = 'Review in X1 Wallet…';
        let celebrationPlayed = false;
        assertWalletRequestCurrent('Wallet changed before wallet approval. No transaction was submitted; review the action again.');
        const signature = await client.submitTransaction({
          provider: walletProviderAtRequest,
          owner: ownerAtRequest,
          instruction: freshInstruction,
          config: runtimeConfig,
          onSubmitted: submittedSignature => {
            if (actionButton && actionButton.isConnected) actionButton.textContent = '⌛ Please wait';
            setPersistentReceipt(submittedSignature, '⌛ Please wait', action.title);
            openReceiptModal(
              '⌛ Please wait',
              'Transaction submitted. Please wait…',
              submittedSignature,
              actionButton,
              'submitted',
            );
          },
          onConfirmed: confirmedSignature => {
            if (actionButton && actionButton.isConnected) actionButton.textContent = '⌛ Please wait';
            setPersistentReceipt(confirmedSignature, '⌛ Please wait', action.title);
            const confirmedReceiptText = 'Confirmed. Please wait…';
            updateActiveReceipt(
              confirmedSignature,
              '⌛ Please wait',
              confirmedReceiptText,
            );
            // Confirmation is not sufficient to expose another funds-moving action.
            // Finalized reconciliation below owns the atomic UI update and unlock.
          },
        });
        if (actionButton && actionButton.isConnected) actionButton.textContent = '⌛ Please wait';
        setPersistentReceipt(signature, '⌛ Please wait', action.title);
        updateActiveReceipt(
          signature,
          '⌛ Please wait',
          'Finalized. Updating…',
        );
        const reconciliation = await reconcileActionState({
          readState: () => client.readGameState({ owner: ownerAtRequest, mint: runtimeConfig.mint, tokenProgramId: runtimeConfig.tokenProgram, rpcUrl: runtimeConfig.rpcUrl, independentRpcUrl: runtimeConfig.independentRpcUrl, rpcPolicy: runtimeConfig.rpcPolicy, valuable: runtimeConfig.valuable }),
          matches: state => requestedActionLanded(action, stateBeforeRequest, state),
          onProgress: ({ attempt, total }) => updateActiveReceipt(
            signature,
            '⌛ Please wait',
            `Updating… (${attempt}/${total})`,
          ),
        });
        const stateRefreshMatched = reconciliation.matched;
        if (!walletRequestIsCurrent()) {
          pendingMobileReconciliation = null;
          keepControlsLocked = true;
          if (mobileSafeUnlockCoordinator) mobileSafeUnlockCoordinator.arm(releaseActionControls);
          if (connectedPublicKey) await showConnectedWallet(connectedPublicKey, false);
          return;
        }
        keepControlsLocked = !stateRefreshMatched;
        if (stateRefreshMatched && reconciliation.state) {
          pendingMobileReconciliation = null;
          setViewState(reconciliation.state.position ? 'position' : 'empty');
          applyLiveState(reconciliation.state);
          if (activeReceiptSignature === signature && document.getElementById('modal').classList.contains('open')) closeModal();
          if (!celebrationPlayed) celebrationPlayed = playConfirmedActionResult(action, stateBeforeRequest, reconciliation.state, signature);
          const nextAction = action.action === 'exit' || !reconciliation.state.position ? 'deposit' : action.action;
          showAction(nextAction, null, false);
        }
        const walletAtConfirmation = connectedPublicKey;
        if (!stateRefreshMatched
          && walletAtConfirmation
          && publicKeyText(walletAtConfirmation) === ownerAtRequest) {
          let backgroundMatched = false;
          const acceptBackgroundState = state => {
            if (backgroundMatched || !walletRequestIsCurrent()
              || !requestedActionLanded(action, stateBeforeRequest, state)) return;
            backgroundMatched = true;
            pendingMobileReconciliation = null;
            if (!celebrationPlayed) celebrationPlayed = playConfirmedActionResult(action, stateBeforeRequest, state, signature);
            setPersistentReceipt(signature, 'Finalized · updated', `${action.title} complete`);
            updateActiveReceipt(
              signature,
              `${action.title} confirmed · position updated`,
              `${action.title} finalized on X1 and your BAMBOO, position, and wallet balance are now updated.`,
            );
            const nextAction = action.action === 'exit' || !state.position ? 'deposit' : action.action;
            showAction(nextAction, null, false);
            keepControlsLocked = false;
            releaseActionControls();
          };
          pendingMobileReconciliation = {
            owner: ownerAtRequest,
            matches: state => walletRequestIsCurrent()
              && requestedActionLanded(action, stateBeforeRequest, state),
            accept: acceptBackgroundState,
          };
          scheduleConnectedWalletRefresh(walletAtConfirmation, acceptBackgroundState, [1500, 4000, 8000, 15000, 30000, 60000]);
          if (mobileResumeRefresh) void mobileResumeRefresh.trigger();
        }
        const finalReceiptText = stateRefreshMatched
          ? `${action.title} finalized on X1. Your BAMBOO, position, and wallet balance are updated.`
          : `${action.title} finalized on X1. Account indexing is still catching up; this page will keep updating automatically—no reload or retry needed.`;
        setPersistentReceipt(
          signature,
          stateRefreshMatched ? 'Finalized · updated' : 'Finalized · indexing',
          finalReceiptText,
        );
        updateActiveReceipt(signature, `${action.title} finalized`, finalReceiptText);
        if (activeReceiptSignature === signature && document.getElementById('modal').classList.contains('open')) closeModal();
      } catch (error) {
        const hasSignature = Boolean(error && error.signature);
        const staleWalletRequest = !walletRequestIsCurrent();
        if (staleWalletRequest && !hasSignature) {
          pendingMobileReconciliation = null;
          keepControlsLocked = true;
          if (mobileSafeUnlockCoordinator) mobileSafeUnlockCoordinator.arm(releaseActionControls);
          if (connectedPublicKey) await showConnectedWallet(connectedPublicKey, false);
          return;
        }
        const explicitFailure = /failed on-chain/i.test(error && error.message ? error.message : '');
        const submissionUncertain = Boolean(error && error.submissionUnknown) || (hasSignature && !explicitFailure);
        keepControlsLocked = submissionUncertain;
        const title = submissionUncertain ? 'Submission status unknown' : hasSignature ? 'Transaction failed' : 'Transaction was not submitted';
        const guidance = submissionUncertain
          ? `${friendlyTransactionError(error)} Do not retry while this signature or blockhash remains unresolved; account-balance changes alone cannot identify this transaction.`
          : friendlyTransactionError(error);
        if (!staleWalletRequest && error.notSubmitted && connectedPublicKey && publicKeyText(connectedPublicKey) === ownerAtRequest) {
          void showConnectedWallet(connectedPublicKey, false);
        }
        if (!staleWalletRequest) openModal(title, guidance, elements.advanceTransaction, false);
        if (hasSignature) {
          elements.transactionSafety.textContent = submissionUncertain
            ? 'SIGNATURE KNOWN · DO NOT RETRY UNTIL RESOLVED'
            : 'TRANSACTION FAILED ON-CHAIN';
          elements.receipt.hidden = false;
          elements.receiptChanges.textContent = submissionUncertain
            ? 'A signature exists, but confirmation or exact-message verification is unresolved.'
            : 'X1 reported that this transaction failed; no state change was accepted.';
          setReceiptExplorer(error.signature);
          setPersistentReceipt(
            error.signature,
            submissionUncertain ? 'Status unresolved · do not retry' : 'Failed on X1',
            title,
          );
        } else if (submissionUncertain) {
          elements.transactionSafety.textContent = 'WALLET MAY HAVE BROADCAST · DO NOT RETRY YET';
        }
      } finally {
        if (!keepControlsLocked) releaseActionControls();
      }
      return;
    }
    const steps = [...document.querySelectorAll('#transactionSteps li')];
    const current = Math.max(0, steps.findIndex(step => step.classList.contains('active')));
    const next = Math.min(current + 1, steps.length - 1);
    steps.forEach((step, index) => {
      step.classList.toggle('done', index < next);
      step.classList.toggle('active', index === next);
    });
    const labels = ['Preview flow', 'Simulate approval', 'Simulate confirmation', 'Confirmed'];
    elements.advanceTransaction.textContent = labels[next];
    if (next === steps.length - 1) {
      elements.receipt.hidden = false;
      elements.advanceTransaction.hidden = true;
      const title = document.getElementById('modalTitle').textContent;
      const receiptCopy = title.includes('Deposit')
        ? 'Example changes: wallet −10.000000000 X1P · principal +9.600000000 X1P · BAMBOO +9.600000000.'
        : title.includes('Exit')
          ? 'Example changes: wallet +1,327.056000000 X1P · principal closed · BAMBOO removed.'
          : title.includes('Reinvest')
            ? 'Example changes: rewards −25.000000000 X1P · principal and BAMBOO +24.000000000.'
            : 'Example changes: wallet +42.681000000 X1P · claimable rewards −42.681000000 X1P.';
      elements.receiptChanges.textContent = receiptCopy;
      setReceiptExplorer(null);
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (modal.classList.contains('open')) closeModal();
    else if (!elements.actionCard.hidden) hideAction();
  });
  updateDepositPreview();
  refreshMarketSnapshot();
  window.setInterval(refreshMarketSnapshot, 60_000);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BASE, MAX_U64, parseXnm, formatXnm, formatXnmInput, describeDepositCelebration, describeBambooCelebration, describeExitCelebration, playReinvestCelebrationVideo, calculateDeposit, calculateExit, formatMarketSnapshot, friendlyTransactionError, readX1xWalletBalance, transactionsEnabled, buildGameInstruction, requestedActionLanded, confirmedActionSnapshot, reconcileActionState, exitReviewFingerprint };
}
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initializePage);
}
