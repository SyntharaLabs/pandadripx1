const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const bundle = fs.readFileSync(path.join(__dirname, 'drip-mobile/pandadrip-client.js'), 'utf8');
const client = vm.runInNewContext(`${bundle}\n;PandaDripClient`, {
  console,
  crypto: globalThis.crypto,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  ArrayBuffer,
  setTimeout,
  clearTimeout,
});

const owner = '11111111111111111111111111111111';
const mint = '7nEco1MkUtvGPhPRB6VfZZ1Hb8WyTxi9pUNSQevQtu1g';
const discriminator = crypto.createHash('sha256').update('global:exit_live_checked').digest().subarray(0, 8);

test('mobile client encodes the additive live Exit instruction', () => {
  const instruction = client.buildExit({
    owner,
    mint,
    minimumPayout: 500n,
    expectedPositionVersion: 9n,
    expirySlot: 1_000n,
    expectedFinalExit: false,
  });
  const data = Buffer.from(instruction.data);
  assert.equal(data.length, 33);
  assert.deepEqual(data.subarray(0, 8), discriminator);
  assert.equal(data.readBigUInt64LE(8), 500n);
  assert.equal(data.readBigUInt64LE(16), 9n);
  assert.equal(data.readBigUInt64LE(24), 1_000n);
  assert.equal(data[32], 0);
  assert.equal(instruction.keys.length, 7);
});

test('mobile client requires the reviewed final Exit mode', () => {
  assert.throws(() => client.buildExit({
    owner,
    mint,
    minimumPayout: 500n,
    expectedPositionVersion: 9n,
    expirySlot: 1_000n,
  }), /final.*mode/i);
});
