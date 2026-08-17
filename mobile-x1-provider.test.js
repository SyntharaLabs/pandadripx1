'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const { createMobileX1Provider } = require('./drip-mobile/mobile-x1-provider.js');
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

test('mobile facade preserves native receiver and exact transaction identity', async () => {
  const transaction = { exact: true };
  let observedThis = null;
  let observedTransaction = null;
  const native = {
    isX1Wallet: true,
    network: 'mainnet',
    publicKey: OWNER,
    async connect() { return { publicKey: OWNER, network: 'mainnet' }; },
    async signTransaction(value) {
      observedThis = this;
      observedTransaction = value;
      return value;
    },
  };
  const mobile = createMobileX1Provider(native, { expectedChain: EXPECTED_CHAIN });
  await mobile.connect({});
  assert.equal(await mobile.signTransaction(transaction), transaction);
  assert.equal(observedThis, native);
  assert.equal(observedTransaction, transaction);
});

test('mobile route installs the X1 facade before its app while desktop route stays untouched', () => {
  const mobileHtml = fs.readFileSync(path.join(root, 'drip-mobile/index.html'), 'utf8');
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const desktopApp = fs.readFileSync(path.join(root, 'drip/app.js'), 'utf8');
  assert.match(mobileHtml, /mobile-x1-provider\.js[^]*app\.js/);
  assert.match(mobileApp, /PandaDripMobileX1\.createMobileX1Provider/);
  assert.match(mobileApp, /kind === 'x1'[\s\S]*isMobileDevice\(\)/);
  assert.doesNotMatch(desktopApp, /PandaDripMobileX1|createMobileX1Provider/);
});

test('mobile Backpack requests X1 Mainnet while keeping strict post-connect validation', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  assert.match(mobileApp, /const backpackConnectOptions = kind === 'backpack' && isMobileDevice\(\)/);
  assert.match(mobileApp, /walletProvider\.connect\(backpackConnectOptions\)/);
  assert.match(mobileApp, /backpackConnectOptions[\s\S]*chain: runtimeConfig\.cluster/);
  assert.match(mobileApp, /client\.validateProviderSnapshot\(walletProvider, publicKey, runtimeConfig\)/);
  assert.match(mobileApp, /https:\/\/backpack\.app\/ul\/browse\/\?url=/);
  assert.match(mobileApp, /window\.location\.assign\(backpackBrowseUrl\(\)\)/);
});

test('desktop production route remains byte-identical to frozen hashes', () => {
  assert.equal(sha256('drip/app.js'), 'a64e904965bc0d9e4620a30fcffc283e3842e3b2c0aaa2f76d551ee78dc857e1');
  assert.equal(sha256('drip/pandadrip-client.js'), '671b4e091ed42e8e149913ac8c29dc0fca72ef2f1cd7b65c28ad3010e0533246');
  assert.equal(sha256('drip/index.html'), 'f8a12f73f0f2c2f964bd2a2a5db106daabce316ed9831409bc153f058295c4ec');
});
