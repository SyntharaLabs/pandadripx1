'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const routes = ['drip', 'drip-mobile'];

for (const route of routes) {
  test(`${route} places active wallets prominently beside contract balance`, () => {
    const html = fs.readFileSync(path.join(ROOT, route, 'index.html'), 'utf8');
    assert.match(html, /class="hero-stats"/);
    assert.match(html, /id="heroActiveWallets"[^>]*>Loading/);
    assert.match(html, /Active wallets/);
    assert.match(html, /Unique wallets with an open Panda Drip position/);
    assert.match(html, /<script src="stats\.js\?v=[a-f0-9]{12}"><\/script>/);
  });
}

test('read-only stats client is mirrored between desktop and mobile', () => {
  const desktop = fs.readFileSync(path.join(ROOT, 'drip', 'stats.js'), 'utf8');
  const mobile = fs.readFileSync(path.join(ROOT, 'drip-mobile', 'stats.js'), 'utf8');
  assert.equal(desktop, mobile);
  assert.match(desktop, /fetch\('\/api\/pandadrip-stats'/);
  assert.match(desktop, /document\.visibilityState/);
  assert.match(desktop, /activeWallets/);
  assert.doesNotMatch(desktop, /sendTransaction|signTransaction|connect\(/);
});

test('stats API uses the exact finalized Position account filter and returns aggregates only', () => {
  const source = fs.readFileSync(path.join(ROOT, 'api', 'pandadrip-stats.js'), 'utf8');
  assert.match(source, /Ads4aDZffD1y3CrJ3GkMMqkDpxedKyYe6Q52qvKiFTqx/);
  assert.match(source, /VZMoMoKgZQb/);
  assert.match(source, /const POSITION_SPACE = 194;/);
  assert.match(source, /dataSize:\s*POSITION_SPACE/);
  assert.match(source, /commitment:\s*'finalized'/);
  assert.match(source, /const OWNER_OFFSET = 17;/);
  assert.match(source, /const OWNER_LENGTH = 32;/);
  assert.match(source, /dataSlice:\s*\{ offset: OWNER_OFFSET, length: OWNER_LENGTH \}/);
  assert.match(source, /new Set\(owners\)/);
  assert.doesNotMatch(source, /response[^\n]*owners|\.json\([^\n]*owners/);
});
