(function installMobileX1ProviderModule(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PandaDripMobileX1 = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function createModule() {
  'use strict';

  const NETWORK_FIELDS = ['chain', 'chainId', 'network', 'networkId', 'cluster'];

  function normalizedLabel(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  }

  function isGenericMainnet(label) {
    return label === 'mainnet' || label === 'mainnet-beta';
  }

  function isExplicitX1Mainnet(label) {
    return label === 'x1:mainnet' || label === 'x1 mainnet';
  }

  function collectNetworkLabels(value) {
    if (!value || typeof value !== 'object') return [];
    const labels = [];
    for (const field of NETWORK_FIELDS) {
      let candidate;
      try { candidate = value[field]; } catch { continue; }
      const label = normalizedLabel(candidate);
      if (label) labels.push(label);
    }
    return labels;
  }

  function assertConflictFreeMainnet(result, provider, walletName = 'Wallet') {
    const labels = [...collectNetworkLabels(result), ...collectNetworkLabels(provider)];
    if (labels.some(label => !isGenericMainnet(label) && !isExplicitX1Mainnet(label))) {
      throw new Error(`${walletName} returned conflicting network evidence. Switch to X1 Mainnet and try again.`);
    }
  }

  function bindOptional(provider, name) {
    return typeof provider[name] === 'function'
      ? (...args) => provider[name].call(provider, ...args)
      : undefined;
  }

  const arrayBufferByteLength = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength').get;
  const typedArrayPrototype = Object.getPrototypeOf(Uint8Array.prototype);
  const typedArrayBuffer = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'buffer').get;
  const typedArrayByteOffset = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'byteOffset').get;
  const typedArrayByteLength = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'byteLength').get;
  const dataViewBuffer = Object.getOwnPropertyDescriptor(DataView.prototype, 'buffer').get;
  const dataViewByteOffset = Object.getOwnPropertyDescriptor(DataView.prototype, 'byteOffset').get;
  const dataViewByteLength = Object.getOwnPropertyDescriptor(DataView.prototype, 'byteLength').get;

  function intrinsicView(value) {
    if (!ArrayBuffer.isView(value)) return null;
    for (const [readBuffer, readOffset, readLength] of [
      [typedArrayBuffer, typedArrayByteOffset, typedArrayByteLength],
      [dataViewBuffer, dataViewByteOffset, dataViewByteLength],
    ]) {
      try {
        const buffer = readBuffer.call(value);
        arrayBufferByteLength.call(buffer);
        return {
          buffer,
          byteOffset: readOffset.call(value),
          byteLength: readLength.call(value),
        };
      } catch {}
    }
    return null;
  }

  function appBinaryCopy(value) {
    const view = intrinsicView(value);
    if (view && view.byteLength) {
      return Uint8Array.from(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    }
    try {
      const byteLength = arrayBufferByteLength.call(value);
      if (byteLength) return Uint8Array.from(new Uint8Array(value, 0, byteLength));
    } catch {}
    return null;
  }

  function isolatedSigningTransaction(transaction) {
    const clone = Object.create(
      Object.getPrototypeOf(transaction),
      Object.getOwnPropertyDescriptors(transaction),
    );
    const signatures = Object.getOwnPropertyDescriptor(transaction, 'signatures');
    if (signatures) {
      Object.defineProperty(clone, 'signatures', {
        ...signatures,
        value: Array.isArray(signatures.value)
          ? signatures.value.map(entry => ({
              ...entry,
              signature: entry && entry.signature != null
                ? appBinaryCopy(entry.signature)
                : entry && entry.signature,
            }))
          : signatures.value,
      });
    }
    const instructions = Object.getOwnPropertyDescriptor(transaction, 'instructions');
    if (instructions && Array.isArray(instructions.value)) {
      Object.defineProperty(clone, 'instructions', {
        ...instructions,
        value: instructions.value.slice(),
      });
    }
    return clone;
  }

  function serializeX1SigningPayload(transaction) {
    if (!transaction || typeof transaction.serialize !== 'function') {
      throw new Error('X1 Wallet signing requires a serializable transaction.');
    }
    const isolated = isolatedSigningTransaction(transaction);
    const payload = appBinaryCopy(isolated.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    }));
    if (!payload) throw new Error('X1 Wallet signing requires non-empty transaction bytes.');
    return payload;
  }

  function normalizeMobileSignedResponse(response) {
    const direct = appBinaryCopy(response);
    if (direct) return { _signedBytes: direct };
    if (!response || typeof response !== 'object') return response;
    for (const property of ['signedTransaction', '_signedBytes']) {
      const payload = response[property];
      if (payload == null) continue;
      if (typeof payload === 'string') return response;
      const copied = appBinaryCopy(payload);
      return copied ? { [property]: copied } : response;
    }
    if (typeof response.serialize !== 'function') return response;
    const copied = appBinaryCopy(response.serialize.call(response));
    if (!copied) throw new Error('X1 Wallet returned a malformed signed transaction.');
    return { _signedBytes: copied };
  }

  function createMobileX1Provider(provider, { expectedChain = 'x1:mainnet' } = {}) {
    if (!provider || provider.isX1Wallet !== true || typeof provider.connect !== 'function') {
      throw new Error('A native X1 Wallet provider is required.');
    }
    if (expectedChain !== 'x1:mainnet') throw new Error('Mobile X1 Wallet adapter supports only x1:mainnet.');

    let explicitMainnetAccepted = false;
    const facade = {
      isX1Wallet: true,
      get publicKey() { return provider.publicKey || null; },
      get chain() { return explicitMainnetAccepted ? expectedChain : (provider.chain || null); },
      get network() { return explicitMainnetAccepted ? expectedChain : (provider.network || null); },
      async connect(options = {}) {
        const requested = options && typeof options === 'object' ? options : {};
        if (requested.chain != null && requested.chain !== expectedChain) {
          throw new Error('X1 Wallet connection requested a conflicting network.');
        }
        const result = await provider.connect.call(provider, { ...requested, chain: expectedChain });
        assertConflictFreeMainnet(result, provider);
        explicitMainnetAccepted = true;
        if (result && typeof result === 'object') return { ...result, chain: expectedChain };
        return { publicKey: result, chain: expectedChain };
      },
    };

    if (typeof provider.signTransaction === 'function') {
      facade.signTransaction = async (transaction, ...args) => {
        const payload = serializeX1SigningPayload(transaction);
        const response = await provider.signTransaction.call(provider, payload, ...args);
        return normalizeMobileSignedResponse(response);
      };
    }
    for (const method of ['on', 'off', 'removeListener', 'disconnect', 'signAndSendTransaction', 'switchChain']) {
      const bound = bindOptional(provider, method);
      if (bound) facade[method] = bound;
    }
    facade.getChain = async () => explicitMainnetAccepted
      ? expectedChain
      : (typeof provider.getChain === 'function' ? provider.getChain.call(provider) : provider.chain || provider.network || null);
    return facade;
  }

  function createMobileBackpackProvider(provider, { expectedChain = 'x1:mainnet' } = {}) {
    if (!provider || typeof provider.connect !== 'function' || typeof provider.signTransaction !== 'function') {
      throw new Error('A Backpack provider with split signing is required.');
    }
    if (expectedChain !== 'x1:mainnet') throw new Error('Mobile Backpack adapter supports only x1:mainnet.');

    let explicitMainnetAccepted = false;
    const facade = {
      isBackpack: true,
      name: 'Backpack',
      get publicKey() { return provider.publicKey || null; },
      get chain() { return explicitMainnetAccepted ? expectedChain : (provider.chain || null); },
      get network() { return explicitMainnetAccepted ? expectedChain : (provider.network || null); },
      async connect(options = {}) {
        const requested = options && typeof options === 'object' ? options : {};
        if (requested.chain != null && requested.chain !== expectedChain) {
          throw new Error('Backpack connection requested a conflicting network.');
        }
        const result = await provider.connect.call(provider, { ...requested, chain: expectedChain });
        assertConflictFreeMainnet(result, provider, 'Backpack');
        explicitMainnetAccepted = true;
        if (result && typeof result === 'object') return { ...result, chain: expectedChain };
        return { publicKey: result, chain: expectedChain };
      },
      signTransaction(transaction) {
        return provider.signTransaction.call(provider, transaction);
      },
    };

    for (const method of ['on', 'off', 'removeListener', 'disconnect']) {
      const bound = bindOptional(provider, method);
      if (bound) facade[method] = bound;
    }
    facade.getChain = async () => explicitMainnetAccepted
      ? expectedChain
      : (typeof provider.getChain === 'function' ? provider.getChain.call(provider) : provider.chain || provider.network || null);
    return facade;
  }

  function createMobileResumeRefresh({ root, document, shouldRefresh, refresh }) {
    if (!root || !document || typeof root.addEventListener !== 'function'
      || typeof document.addEventListener !== 'function'
      || typeof shouldRefresh !== 'function' || typeof refresh !== 'function') {
      throw new Error('Mobile resume refresh requires lifecycle targets and passive refresh callbacks.');
    }
    let inFlight = null;
    let disposed = false;
    const trigger = () => {
      if (disposed || document.visibilityState === 'hidden' || !shouldRefresh()) return Promise.resolve(null);
      if (inFlight) return inFlight;
      inFlight = Promise.resolve()
        .then(() => refresh())
        .catch(() => null)
        .finally(() => { inFlight = null; });
      return inFlight;
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') void trigger();
    };
    const onResume = () => { void trigger(); };
    root.addEventListener('focus', onResume);
    root.addEventListener('pageshow', onResume);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return {
      trigger,
      whenIdle: () => inFlight || Promise.resolve(null),
      dispose() {
        disposed = true;
        root.removeEventListener('focus', onResume);
        root.removeEventListener('pageshow', onResume);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      },
    };
  }

  function createMobileWalletRequestGuard({ getProvider, getOwner }) {
    if (typeof getProvider !== 'function' || typeof getOwner !== 'function') {
      throw new Error('Mobile wallet request guard requires provider and owner readers.');
    }
    let generation = 0;
    return {
      invalidate() { generation += 1; },
      snapshot() {
        const requestGeneration = generation;
        const requestProvider = getProvider();
        const requestOwner = String(getOwner() || '');
        return Object.freeze({
          isCurrent: () => generation === requestGeneration
            && getProvider() === requestProvider
            && String(getOwner() || '') === requestOwner,
        });
      },
    };
  }

  function createMobileSafeUnlockCoordinator() {
    let release = null;
    return {
      arm(nextRelease) {
        if (typeof nextRelease !== 'function') throw new Error('Safe unlock requires a release callback.');
        release = nextRelease;
      },
      accept(appliedState) {
        if (!appliedState || !release) return false;
        const currentRelease = release;
        release = null;
        currentRelease();
        return true;
      },
      pending: () => Boolean(release),
    };
  }

  function createMobileProviderSessionRegistry() {
    const sessions = new WeakMap();
    const deactivate = provider => {
      if (!provider) return;
      const session = sessions.get(provider);
      if (!session) return;
      session.epoch = 0;
      sessions.delete(provider);
      const remove = typeof provider.off === 'function'
        ? provider.off.bind(provider)
        : typeof provider.removeListener === 'function'
          ? provider.removeListener.bind(provider)
          : null;
      if (!remove) return;
      try { remove('accountChanged', session.accountChanged); } catch { /* Epoch guard remains authoritative. */ }
      try { remove('disconnect', session.disconnect); } catch { /* Epoch guard remains authoritative. */ }
    };
    return {
      deactivate,
      has: provider => Boolean(provider && sessions.has(provider)),
      install(provider, epoch, createCallbacks) {
        if (!provider || typeof provider.on !== 'function' || typeof createCallbacks !== 'function') {
          throw new Error('Provider session installation requires an event provider and callback factory.');
        }
        deactivate(provider);
        const session = { epoch };
        const callbacks = createCallbacks(session) || {};
        if (typeof callbacks.accountChanged !== 'function' || typeof callbacks.disconnect !== 'function') {
          throw new Error('Provider session callbacks are incomplete.');
        }
        session.accountChanged = callbacks.accountChanged;
        session.disconnect = callbacks.disconnect;
        sessions.set(provider, session);
        try {
          provider.on('accountChanged', session.accountChanged);
          provider.on('disconnect', session.disconnect);
        } catch (error) {
          deactivate(provider);
          throw error;
        }
        return session;
      },
    };
  }

  return {
    createMobileX1Provider,
    createMobileBackpackProvider,
    createMobileResumeRefresh,
    createMobileWalletRequestGuard,
    createMobileSafeUnlockCoordinator,
    createMobileProviderSessionRegistry,
  };
}));
