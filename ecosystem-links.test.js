const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const file of ['index.html', 'whitepaper.html']) {
  const html = fs.readFileSync(path.join(__dirname, file), 'utf8');
  test(`${file} links the official X1PANDA Telegram and approved ecosystem`, () => {
    assert.match(html, /https:\/\/t\.me\/X1PANDA/);
    assert.match(html, /https:\/\/synthara-ai\.vercel\.app/);
    assert.match(html, /https:\/\/moltlab\.vercel\.app/);
    assert.match(html, /https:\/\/x1bench\.vercel\.app\/#7nEco1MkUtvGPhPRB6VfZZ1Hb8WyTxi9pUNSQevQtu1g/);
    assert.match(html, /rel="noopener noreferrer"/);
  });
}

test('main page uses only compact footer links and no giant ecosystem section', () => {
  const main = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.doesNotMatch(main, /<section class="ecosystem section"/);
  assert.doesNotMatch(main, /JOIN THE<br><em>PANDA PACK/);
  assert.match(main, /class="footer-bottom"/);
});

test('main and game footers expose the same four visible links', () => {
  const main = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const game = fs.readFileSync(path.join(__dirname, 'drip', 'index.html'), 'utf8');
  for (const html of [main, game]) {
    for (const expected of [
      'https://t.me/X1PANDA',
      'https://synthara-ai.vercel.app',
      'https://moltlab.vercel.app',
      'https://x1bench.vercel.app/#7nEco1MkUtvGPhPRB6VfZZ1Hb8WyTxi9pUNSQevQtu1g',
    ]) assert.match(html, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('documents future confirmed-signature X1Bench receipts without enabling transactions', () => {
  const paper = fs.readFileSync(path.join(__dirname, 'whitepaper.html'), 'utf8');
  assert.match(paper, /confirmed Panda Drip transaction/i);
  assert.match(paper, /X1Bench/i);
});
