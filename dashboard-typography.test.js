const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const route of ['drip', 'drip-mobile']) {
  test(`${route} uses one identical value typography rule for BAMBOO and Sleepy Yield`, () => {
    const html = fs.readFileSync(path.join(__dirname, route, 'index.html'), 'utf8');
    assert.match(html, /\.weight-value,\.reward-value\{[^}]*font-size:clamp\(38px,5\.4vw,70px\)[^}]*font-weight:520[^}]*line-height:1[^}]*letter-spacing:-\.065em[^}]*\}/);
    assert.match(html, /\.reward-value\{color:var\(--gold-light\)\}/);
    const rightOnlyRules = [...html.matchAll(/(?:^|})\.reward-value\{([^}]*)\}/gm)].map((match) => match[1]);
    assert.ok(rightOnlyRules.length > 0);
    for (const declarations of rightOnlyRules) assert.doesNotMatch(declarations, /font-size:/);
    assert.match(html, /\.dashboard \.cardtop \.label\{font-size:13px;line-height:1\.35\}/);
    assert.match(html, /\.weight-unit,\.reward-unit\{color:var\(--ivory-soft\);font-size:15px;font-weight:600\}/);
    assert.match(html, /<strong>1 BAMBOO = 1 X1P of redeemable principal when you exit\.<\/strong> BAMBOO also determines your share of future activity distributions\./);
    assert.match(html, /\.weight-copy strong\{color:var\(--ivory\);font-weight:700\}/);
    assert.match(html, /class="weight-value mono"/);
    assert.match(html, /class="reward-value mono"/);
  });
}
