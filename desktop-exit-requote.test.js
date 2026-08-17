const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, 'drip/app.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, 'drip/index.html'), 'utf8');

test('desktop Exit cache pin matches the reviewed runtime', () => {
  assert.match(index, /app\.js\?v=ecb03e301470/);
});

test('desktop Exit classifier preserves favorable movement and fails closed on material changes', () => {
  const start = app.indexOf('function classifyExitReview');
  const end = app.indexOf('\nfunction friendlyTransactionError', start);
  assert.ok(start > 0 && end > start);
  const classify = vm.runInNewContext(`(${app.slice(start, end)})`);

  assert.deepEqual(
    { ...classify('same-position', 100n, 'same-position', 125n) },
    { requiresRequote: false, minimumPayout: 100n },
  );
  assert.deepEqual(
    { ...classify('same-position', 100n, 'same-position', 99n) },
    { requiresRequote: true, minimumPayout: 99n },
  );
  assert.equal(classify('old-position', 100n, 'new-position', 125n).requiresRequote, true);
  assert.equal(classify('same-position', null, 'same-position', 125n).requiresRequote, true);
});

test('desktop Exit preserves the reviewed payout as a minimum floor', () => {
  assert.match(app, /exitMinimumPayout:\s*action === 'exit' \? minimumPayout : null/);
  assert.match(app, /const reviewedMinimumPayout = action\.exitMinimumPayout/);
  assert.match(app, /classifyExitReview\(action\.exitFingerprint, reviewedMinimumPayout, freshExitFingerprint, freshPayout\)/);
  assert.match(app, /const freshMinimumPayout = action\.action === 'exit' \? exitReview\.minimumPayout : null/);
  assert.match(app, /buildGameInstruction\(client, action\.action[^;]*freshMinimumPayout/s);
});

test('desktop Exit ignores unrelated protocol churn but re-quotes material changes without submission', () => {
  const fingerprint = app.match(/function exitReviewFingerprint\([^]*?\n\}/)?.[0] || '';
  assert.match(fingerprint, /state\.position\.glowWeight/);
  assert.match(fingerprint, /state\.position\.deferredExitReserve/);
  assert.doesNotMatch(fingerprint, /claimable|totalGlowWeight|vaultXnm|actualVaultXnm|stateVersion|payout/);

  const mismatchStart = app.indexOf("const freshPayout = action.action === 'exit'");
  const submitStart = app.indexOf('const signature = await client.submitTransaction', mismatchStart);
  const mismatch = app.slice(mismatchStart, submitStart);
  assert.ok(mismatchStart > 0 && submitStart > mismatchStart);
  assert.match(mismatch, /applyLiveState\(freshState/);
  assert.match(mismatch, /pendingLiveAction =/);
  assert.match(mismatch, /Exit quote updated/);
  assert.match(mismatch, /return;/);
  assert.doesNotMatch(mismatch, /submitTransaction/);
});
