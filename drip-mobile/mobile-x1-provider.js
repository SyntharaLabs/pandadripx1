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

    for (const method of ['on', 'off', 'removeListener', 'disconnect', 'signTransaction', 'signAndSendTransaction', 'switchChain']) {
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

  return { createMobileX1Provider, createMobileBackpackProvider };
}));
