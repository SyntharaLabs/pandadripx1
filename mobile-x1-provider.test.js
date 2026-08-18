'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
const {
  createMobileX1Provider,
  createMobileBackpackProvider,
  createMobileResumeRefresh,
  createMobileWalletRequestGuard,
  createMobileSafeUnlockCoordinator,
  createMobileProviderSessionRegistry,
} = require('./drip-mobile/mobile-x1-provider.js');
const EXPECTED_CHAIN = 'x1:mainnet';
const OWNER = '11111111111111111111111111111111';

function strictProductionNetworkGuard(provider) {
  const chain = provider.chain || provider.network || null;
  if (typeof chain !== 'string' || chain.toLowerCase() !== EXPECTED_CHAIN) {
    throw new Error('Wallet network changed before submission. Switch to x1:mainnet and try again.');
  }
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
}

test('mobile dashboard rounds read-only balances to two decimals and promotes contract balance', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const mobileHtml = fs.readFileSync(path.join(root, 'drip-mobile/index.html'), 'utf8');
  const start = mobileApp.indexOf('function formatXnmDisplay');
  const end = mobileApp.indexOf('\nfunction formatXnmInput', start);
  assert.ok(start > 0 && end > start);
  const format = vm.runInNewContext(`(${mobileApp.slice(start, end)})`);
  assert.equal(format(4_698_926_578_860_980n), '4,698,926.58');
  assert.equal(format(97_840_140_000_000n), '97,840.14');
  assert.equal(format(13_223_006_750_557_763n), '13,223,006.75');
  assert.match(mobileHtml, /id="heroContractBalance"/);
  assert.match(mobileApp, /heroContractBalance[^\n]*formatXnmDisplay\(protocol\.vaultXnm\)/);
});

test('mobile X1 explicit Mainnet connect canonicalizes generic Mainnet without signing', async () => {
  let connects = 0;
  let signs = 0;
  let observedOptions = null;
  const native = {
    isX1Wallet: true,
    network: 'mainnet-beta',
    publicKey: OWNER,
    async connect(options) {
      connects += 1;
      observedOptions = options;
      return { publicKey: OWNER, network: 'mainnet' };
    },
    async signTransaction(transaction) {
      signs += 1;
      return transaction;
    },
  };

  assert.throws(() => strictProductionNetworkGuard(native), /network changed/i);
  const mobile = createMobileX1Provider(native, { expectedChain: EXPECTED_CHAIN });
  const result = await mobile.connect({});
  assert.deepEqual(observedOptions, { chain: EXPECTED_CHAIN });
  assert.equal(result.chain, EXPECTED_CHAIN);
  assert.equal(mobile.chain, EXPECTED_CHAIN);
  assert.doesNotThrow(() => strictProductionNetworkGuard(mobile));
  assert.equal(connects, 1);
  assert.equal(signs, 0);
});

test('mobile X1 explicit conflicting network remains blocked', async () => {
  const native = {
    isX1Wallet: true,
    chain: 'x1:testnet',
    publicKey: OWNER,
    async connect() { return { publicKey: OWNER, network: 'mainnet' }; },
    async signTransaction(transaction) { return transaction; },
  };
  const mobile = createMobileX1Provider(native, { expectedChain: EXPECTED_CHAIN });
  await assert.rejects(() => mobile.connect({}), /conflicting network/i);
  assert.throws(() => strictProductionNetworkGuard(mobile), /network changed/i);
});

test('mobile X1 sends isolated bytes once without mutating the reviewed transaction', async () => {
  const originalSignatures = [];
  const originalInstructions = [{ exact: true }];
  const transaction = Object.create({
    serialize(options) {
      assert.deepEqual(options, { requireAllSignatures: false, verifySignatures: false });
      this.signatures.push({ signature: null });
      this.instructions.push({ cloneOnly: true });
      return Uint8Array.of(1, 2, 3, 4);
    },
  });
  transaction.signatures = originalSignatures;
  transaction.instructions = originalInstructions;
  let observedThis = null;
  let observedPayload = null;
  let signCalls = 0;
  const native = {
    isX1Wallet: true,
    network: 'mainnet',
    publicKey: OWNER,
    async connect() { return { publicKey: OWNER, network: 'mainnet' }; },
    async signTransaction(value) {
      signCalls += 1;
      observedThis = this;
      observedPayload = value;
      if (!(value instanceof Uint8Array)) throw new TypeError("undefined is not an object (evaluating 'e._bn')");
      return Uint8Array.of(9, 8, 7, 6);
    },
  };
  const mobile = createMobileX1Provider(native, { expectedChain: EXPECTED_CHAIN });
  await mobile.connect({});
  const response = await mobile.signTransaction(transaction);
  assert.equal(observedThis, native);
  assert.deepEqual([...observedPayload], [1, 2, 3, 4]);
  assert.deepEqual([...response._signedBytes], [9, 8, 7, 6]);
  assert.equal(signCalls, 1);
  assert.equal(transaction.signatures, originalSignatures);
  assert.equal(transaction.instructions, originalInstructions);
  assert.deepEqual(transaction.signatures, []);
  assert.deepEqual(transaction.instructions, [{ exact: true }]);
});

test('mobile Backpack normalizes an explicit X1 connect and forces split signing', async () => {
  const transaction = { exact: true };
  let connects = 0;
  let signs = 0;
  let directSends = 0;
  let observedThis = null;
  let observedOptions = null;
  const native = {
    isBackpack: true,
    name: 'Backpack',
    publicKey: OWNER,
    async connect(options) {
      connects += 1;
      observedOptions = options;
      return { publicKey: OWNER };
    },
    async signTransaction(value) {
      signs += 1;
      observedThis = this;
      assert.equal(value, transaction);
      return value;
    },
    async signAndSendTransaction() {
      directSends += 1;
      throw new Error('must never be exposed');
    },
  };

  const mobile = createMobileBackpackProvider(native, { expectedChain: EXPECTED_CHAIN });
  const result = await mobile.connect({ chain: EXPECTED_CHAIN });
  assert.deepEqual(observedOptions, { chain: EXPECTED_CHAIN });
  assert.equal(result.chain, EXPECTED_CHAIN);
  assert.equal(mobile.chain, EXPECTED_CHAIN);
  assert.equal(typeof mobile.signAndSendTransaction, 'undefined');
  assert.equal(await mobile.signTransaction(transaction), transaction);
  assert.equal(observedThis, native);
  assert.equal(connects, 1);
  assert.equal(signs, 1);
  assert.equal(directSends, 0);
});

test('mobile Backpack still rejects explicit conflicting chain evidence', async () => {
  const native = {
    isBackpack: true,
    chain: 'solana:mainnet',
    publicKey: OWNER,
    async connect() { return { publicKey: OWNER }; },
    async signTransaction(transaction) { return transaction; },
  };
  const mobile = createMobileBackpackProvider(native, { expectedChain: EXPECTED_CHAIN });
  await assert.rejects(() => mobile.connect({ chain: EXPECTED_CHAIN }), /conflicting network/i);
  assert.throws(() => strictProductionNetworkGuard(mobile), /network changed/i);
});

test('mobile wallets resume with one passive refresh and no wallet calls', async () => {
  const listeners = target => {
    const events = new Map();
    target.addEventListener = (name, callback) => {
      if (!events.has(name)) events.set(name, new Set());
      events.get(name).add(callback);
    };
    target.removeEventListener = (name, callback) => events.get(name)?.delete(callback);
    target.dispatch = name => [...(events.get(name) || [])].forEach(callback => callback({ type: name }));
    return target;
  };
  const rootTarget = listeners({});
  const documentTarget = listeners({ visibilityState: 'visible' });
  let active = false;
  let refreshCalls = 0;
  let releaseRefresh;
  const resume = createMobileResumeRefresh({
    root: rootTarget,
    document: documentTarget,
    shouldRefresh: () => active,
    refresh: () => {
      refreshCalls += 1;
      return new Promise(resolve => { releaseRefresh = resolve; });
    },
  });

  rootTarget.dispatch('focus');
  await Promise.resolve();
  assert.equal(refreshCalls, 0);

  active = true;
  documentTarget.visibilityState = 'hidden';
  documentTarget.dispatch('visibilitychange');
  await Promise.resolve();
  assert.equal(refreshCalls, 0);

  documentTarget.visibilityState = 'visible';
  rootTarget.dispatch('focus');
  rootTarget.dispatch('pageshow');
  documentTarget.dispatch('visibilitychange');
  await Promise.resolve();
  assert.equal(refreshCalls, 1);

  releaseRefresh({ updated: true });
  await resume.whenIdle();
  rootTarget.dispatch('focus');
  await Promise.resolve();
  assert.equal(refreshCalls, 2);
  releaseRefresh({ updatedAgain: true });
  await resume.whenIdle();

  resume.dispose();
  rootTarget.dispatch('focus');
  await Promise.resolve();
  assert.equal(refreshCalls, 2);
});

test('mobile wallet request guard rejects stale async state after switch or reconnect', async () => {
  const providerA = {};
  const providerB = {};
  let provider = providerA;
  let owner = 'wallet-a';
  let resolveRead;
  let applied = 0;
  let released = 0;
  const guard = createMobileWalletRequestGuard({
    getProvider: () => provider,
    getOwner: () => owner,
  });
  const request = guard.snapshot();
  const pendingRead = new Promise(resolve => { resolveRead = resolve; }).then(state => {
    if (!request.isCurrent()) return false;
    applied += 1;
    released += 1;
    return state;
  });

  owner = 'wallet-b';
  guard.invalidate();
  owner = 'wallet-a';
  resolveRead({ position: 'stale-wallet-a' });
  assert.equal(await pendingRead, false);
  assert.equal(applied, 0);
  assert.equal(released, 0);

  const current = guard.snapshot();
  assert.equal(current.isCurrent(), true);
  provider = providerB;
  assert.equal(current.isCurrent(), false);
});

test('overlapping mobile connects cannot apply a superseded provider result', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const start = mobileApp.indexOf('async function connectSelectedWallet');
  const end = mobileApp.indexOf("\n  elements.connectWallet.addEventListener", start);
  const body = mobileApp.slice(start, end);
  const attemptStart = body.indexOf('const connectionAttempt = ++mobileConnectionAttemptEpoch');
  const resetProvider = body.indexOf('walletProvider = null', attemptStart);
  const resetOwner = body.indexOf('connectedPublicKey = null', attemptStart);
  const removePreference = body.indexOf("window.localStorage.removeItem('pandadrip.walletKind')", attemptStart);
  const clearAddress = body.indexOf("elements.walletAddress.textContent = ''", attemptStart);
  const disconnectedView = body.indexOf("setViewState('disconnected')", attemptStart);
  const backpackHandoff = body.indexOf('window.location.assign(backpackBrowseUrl())');
  const selectedProvider = body.indexOf('const selectedProvider = detectedProvider');
  const connectAwait = body.indexOf('await selectedProvider.connect');
  const staleGuard = body.indexOf('connectionAttempt !== mobileConnectionAttemptEpoch || walletProvider !== selectedProvider', connectAwait);
  const stateApply = body.indexOf('await showConnectedWallet(publicKey)', connectAwait);
  assert.ok(resetProvider > attemptStart && resetOwner > resetProvider);
  assert.ok(removePreference > resetOwner && clearAddress > removePreference && disconnectedView > clearAddress);
  assert.ok(backpackHandoff > disconnectedView);
  assert.ok(selectedProvider > backpackHandoff && connectAwait > selectedProvider);
  assert.ok(staleGuard > connectAwait && stateApply > staleGuard);
  assert.doesNotMatch(body.slice(connectAwait, stateApply), /walletPublicKey\(walletProvider\.publicKey\)/);
});

test('provider listener installation rolls back partial sessions with or without removal APIs', () => {
  for (const removable of [false, true]) {
    const listeners = new Map();
    let handled = 0;
    const provider = {
      on(event, callback) {
        if (event === 'disconnect') throw new Error('listener install failed');
        listeners.set(event, callback);
      },
    };
    if (removable) {
      provider.off = (event, callback) => {
        if (listeners.get(event) === callback) listeners.delete(event);
      };
    }
    const registry = createMobileProviderSessionRegistry();
    assert.throws(() => registry.install(provider, 7, session => ({
      accountChanged: () => {
        if (session.epoch !== 7) return;
        handled += 1;
      },
      disconnect: () => {},
    })), /listener install failed/);
    assert.equal(registry.has(provider), false);
    const retained = listeners.get('accountChanged');
    if (removable) assert.equal(retained, undefined);
    else {
      retained();
      assert.equal(handled, 0);
    }
  }
});

test('same-provider listener sessions reject superseded Connect events', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const start = mobileApp.indexOf('async function connectSelectedWallet');
  const end = mobileApp.indexOf("\n  elements.connectWallet.addEventListener", start);
  const body = mobileApp.slice(start, end);
  const finalValidation = body.lastIndexOf('await client.validateProviderSnapshot');
  const sessionCreate = body.indexOf('walletProviderSessions.install(selectedProvider, connectionAttempt', finalValidation);
  const accountGuard = body.indexOf('providerSession.epoch !== connectionAttempt || mobileConnectionAttemptEpoch !== connectionAttempt', sessionCreate);
  const persistKind = body.indexOf("window.localStorage.setItem('pandadrip.walletKind'", sessionCreate);
  assert.ok(finalValidation > 0 && sessionCreate > finalValidation && accountGuard > sessionCreate && persistKind > accountGuard);
  assert.match(body, /deactivateWalletProviderSession\(walletProvider\)[\s\S]*walletProvider = null/);
  assert.doesNotMatch(body, /boundWalletProviders/);
});

test('reviewed action generation is rechecked before submission and stale errors stay hidden', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const start = mobileApp.indexOf("elements.advanceTransaction.addEventListener('click', async () =>");
  const end = mobileApp.indexOf("\n  elements.disconnectWallet.addEventListener", start);
  const body = mobileApp.slice(start, end);
  const firstValidation = body.indexOf('await client.validateProviderSnapshot');
  const freshRead = body.indexOf('const freshState = await client.readGameState', firstValidation);
  const secondValidation = body.indexOf('await client.validateProviderSnapshot', freshRead);
  const submit = body.indexOf('const signature = await client.submitTransaction', secondValidation);
  assert.ok(firstValidation > 0 && freshRead > firstValidation && secondValidation > freshRead && submit > secondValidation);
  assert.match(body.slice(firstValidation, freshRead), /assertWalletRequestCurrent\(/);
  assert.match(body.slice(freshRead, secondValidation), /assertWalletRequestCurrent\(/);
  assert.match(body.slice(secondValidation, submit), /assertWalletRequestCurrent\(/);
  assert.match(body, /const staleWalletRequest = !walletRequestIsCurrent\(\);[\s\S]*if \(staleWalletRequest && !hasSignature\)[\s\S]*mobileSafeUnlockCoordinator\.arm\(releaseActionControls\)[\s\S]*return;/);
  assert.match(body, /if \(!staleWalletRequest\) openModal\(title, guidance/);
});

test('safe unlock waits through stale repaint for a current applied state', () => {
  const coordinator = createMobileSafeUnlockCoordinator();
  let unlocks = 0;
  coordinator.arm(() => { unlocks += 1; });

  assert.equal(coordinator.accept(null), false);
  assert.equal(unlocks, 0);
  assert.equal(coordinator.pending(), true);

  assert.equal(coordinator.accept({ owner: 'wallet-current' }), true);
  assert.equal(unlocks, 1);
  assert.equal(coordinator.pending(), false);

  assert.equal(coordinator.accept({ owner: 'wallet-later' }), false);
  assert.equal(unlocks, 1);
});

test('mobile wallet refresh rejects stale provider responses before rendering', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const refreshStart = mobileApp.indexOf('async function showConnectedWallet');
  const refreshEnd = mobileApp.indexOf('function scheduleConnectedWalletRefresh', refreshStart);
  const refreshBody = mobileApp.slice(refreshStart, refreshEnd);
  const setOwner = refreshBody.indexOf('connectedPublicKey = publicKey');
  const snapshot = refreshBody.indexOf('mobileWalletRequestGuard.snapshot()', setOwner);
  assert.ok(refreshStart > 0 && refreshEnd > refreshStart && setOwner > 0 && snapshot > setOwner);
  assert.ok((refreshBody.match(/walletRefreshIsCurrent\(\)/g) || []).length >= 5);
  assert.match(refreshBody, /providerAtRefresh = walletProvider/);
  assert.match(refreshBody, /walletProvider === providerAtRefresh/);
});

test('mobile transaction controls stay locked until exact state reconciliation', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const confirmedStart = mobileApp.indexOf('onConfirmed: confirmedSignature =>');
  const confirmedEnd = mobileApp.indexOf('\n          },\n        });', confirmedStart);
  const submitResolved = mobileApp.indexOf('const reconciliation = await reconcileActionState', confirmedEnd);
  assert.ok(confirmedStart > 0 && confirmedEnd > confirmedStart && submitResolved > confirmedEnd);
  const confirmedBlock = mobileApp.slice(confirmedStart, confirmedEnd);
  assert.doesNotMatch(confirmedBlock, /releaseActionControls\(\)|showAction\(|applyLiveState\(|setViewState\(/);
  assert.match(mobileApp, /function setFundsActionControlsLocked\(locked\)/);
  assert.match(mobileApp, /transactionInFlight = true;[\s\S]*?setFundsActionControlsLocked\(true\);/);
  assert.match(mobileApp, /transactionInFlight = false;[\s\S]*?setFundsActionControlsLocked\(false\);/);
  assert.match(mobileApp, /⌛ Please wait/);
  assert.match(mobileApp, /keepControlsLocked = !stateRefreshMatched/);
  const backgroundMatched = mobileApp.indexOf('backgroundMatched = true;', submitResolved);
  const backgroundUnlocked = mobileApp.indexOf('keepControlsLocked = false;', backgroundMatched);
  const backgroundReleased = mobileApp.indexOf('releaseActionControls();', backgroundUnlocked);
  assert.ok(backgroundMatched > submitResolved && backgroundUnlocked > backgroundMatched && backgroundReleased > backgroundUnlocked);
  const finalIdentityGuard = mobileApp.indexOf('if (!walletRequestIsCurrent())', submitResolved);
  const finalStateApply = mobileApp.indexOf('applyLiveState(reconciliation.state)', submitResolved);
  assert.ok(finalIdentityGuard > submitResolved && finalStateApply > finalIdentityGuard);
  assert.match(mobileApp.slice(finalIdentityGuard, finalStateApply), /keepControlsLocked = true;[\s\S]*mobileSafeUnlockCoordinator\.arm\(releaseActionControls\)[\s\S]*await showConnectedWallet\(connectedPublicKey, false\)/);
  assert.match(mobileApp, /mobileSafeUnlockCoordinator\.accept\(state\)/);
  assert.match(mobileApp, /matches: state => walletRequestIsCurrent\(\)[\s\S]{0,120}requestedActionLanded/);
  assert.match(mobileApp, /mobileWalletRequestGuard\.invalidate\(\)/);
  assert.match(mobileApp, /createMobileResumeRefresh\([\s\S]*isMobileDevice\(\)[\s\S]*showConnectedWallet/);
});

test('mobile celebration renders above the transaction modal while receipts stay attached', () => {
  const html = fs.readFileSync(path.join(root, 'drip-mobile/index.html'), 'utf8');
  const celebrationLayer = Number(html.match(/\.deposit-celebration\{position:fixed;z-index:(\d+)/)?.[1]);
  const modalLayer = Number(html.match(/\.modal\{position:fixed;inset:0;z-index:(\d+)/)?.[1]);
  assert.ok(celebrationLayer > modalLayer, `celebration z-index ${celebrationLayer} must exceed modal ${modalLayer}`);
  assert.match(html, /id="celebrationReceipt"[^>]*>View on X1Bench ↗<\/a>/);
  assert.match(html, /id="persistentReceipt"/);
});

test('mobile route installs the X1 facade before its app while desktop route stays untouched', () => {
  const mobileHtml = fs.readFileSync(path.join(root, 'drip-mobile/index.html'), 'utf8');
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const desktopApp = fs.readFileSync(path.join(root, 'drip/app.js'), 'utf8');
  assert.match(mobileHtml, /pandadrip-client\.js\?v=adf6917e5dd5[^]*mobile-x1-provider\.js\?v=374d75a724d7-live2[^]*app\.js\?v=7d3f7b33dd13/);
  assert.match(mobileApp, /PandaDripMobileX1\.createMobileX1Provider/);
  assert.match(mobileApp, /kind === 'x1'[\s\S]*isMobileDevice\(\)/);
  assert.doesNotMatch(desktopApp, /PandaDripMobileX1|createMobileX1Provider/);
});

test('mobile Backpack requests X1 Mainnet while keeping strict post-connect validation', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  assert.match(mobileApp, /const mobileBackpackFacades = new WeakMap\(\)/);
  assert.match(mobileApp, /PandaDripMobileX1\.createMobileBackpackProvider/);
  assert.match(mobileApp, /const backpackConnectOptions = kind === 'backpack' && isMobileDevice\(\)/);
  assert.match(mobileApp, /selectedProvider\.connect\(backpackConnectOptions\)/);
  assert.match(mobileApp, /backpackConnectOptions[\s\S]*chain: runtimeConfig\.cluster/);
  assert.match(mobileApp, /client\.validateProviderSnapshot\(selectedProvider, publicKey, runtimeConfig\)/);
  assert.match(mobileApp, /https:\/\/backpack\.app\/ul\/v1\/browse\/\$\{encodeURIComponent\(url\)\}\?ref=/);
  assert.match(mobileApp, /new URL\('\/drip-mobile\/', window\.location\.origin\)\.href/);
  assert.match(mobileApp, /window\.location\.assign\(backpackBrowseUrl\(\)\)/);
});

test('desktop UI application pin is current while wallet client and routing entry remain byte-identical', () => {
  assert.equal(sha256('drip/app.js'), 'ea1412a93d5b4971c2e7a1b84657ed0192125273dd0902be521e65991d3e297c');
  assert.equal(sha256('drip/pandadrip-client.js'), 'adf6917e5dd527335ac3125d87668e1fdab4e1c08aaa9cdffc2c4f9bc75cd269');
  assert.equal(sha256('drip/index.html'), '6fad76438976599d6d5e9df75368ac686cb24fca1e3f2eae9cce531e8b7bcb9c');
  assert.equal(sha256('drip/mobile-route.js'), '1bb1d87e5809885499e131fd908439150e4571434e37c1ecf9c3bdd1fbae9723');
});
