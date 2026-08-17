const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
const desktopHtml = fs.readFileSync(path.join(root, 'drip/index.html'), 'utf8');

function runRouter({ userAgent, mobile = false, pathname = '/drip/', search = '', hash = '' }) {
  const replacements = [];
  const source = fs.readFileSync(path.join(root, 'drip/mobile-route.js'), 'utf8');
  vm.runInNewContext(source, {
    navigator: { userAgent, userAgentData: { mobile } },
    location: {
      origin: 'https://pandadripx1.vercel.app', pathname, search, hash,
      replace(value) { replacements.push(value); },
    },
    URL,
  });
  return replacements;
}

test('desktop route loads the mobile router before application code', () => {
  assert.match(desktopHtml, /mobile-route\.js\?v=[^"']+[^]*app\.js\?v=ff5971b932bf/);
});

test('iOS and Android route to the canonical mobile path with query and hash preserved', () => {
  for (const fixture of [
    { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', mobile: true },
    { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile', mobile: true },
  ]) {
    assert.deepEqual(runRouter({ ...fixture, search: '?campaign=friend', hash: '#position' }), [
      'https://pandadripx1.vercel.app/drip-mobile/?campaign=friend#position',
    ]);
  }
});

test('desktop and touchscreen desktop identities remain on the desktop route', () => {
  assert.deepEqual(runRouter({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }), []);
  assert.deepEqual(runRouter({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', mobile: false }), []);
});

test('router is inert outside the desktop drip entrypoint', () => {
  assert.deepEqual(runRouter({ userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile', mobile: true, pathname: '/drip-mobile/' }), []);
});
