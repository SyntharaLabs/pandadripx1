'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const { createMobileX1Provider, createMobileBackpackProvider } = require('./drip-mobile/mobile-x1-provider.js');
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

test('mobile route installs the X1 facade before its app while desktop route stays untouched', () => {
  const mobileHtml = fs.readFileSync(path.join(root, 'drip-mobile/index.html'), 'utf8');
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  const desktopApp = fs.readFileSync(path.join(root, 'drip/app.js'), 'utf8');
  assert.match(mobileHtml, /mobile-x1-provider\.js\?v=21ce327f37dd[^]*app\.js\?v=85a605652468/);
  assert.match(mobileApp, /PandaDripMobileX1\.createMobileX1Provider/);
  assert.match(mobileApp, /kind === 'x1'[\s\S]*isMobileDevice\(\)/);
  assert.doesNotMatch(desktopApp, /PandaDripMobileX1|createMobileX1Provider/);
});

test('mobile Backpack requests X1 Mainnet while keeping strict post-connect validation', () => {
  const mobileApp = fs.readFileSync(path.join(root, 'drip-mobile/app.js'), 'utf8');
  assert.match(mobileApp, /const mobileBackpackFacades = new WeakMap\(\)/);
  assert.match(mobileApp, /PandaDripMobileX1\.createMobileBackpackProvider/);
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
