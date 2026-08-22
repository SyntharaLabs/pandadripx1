const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const entry of ['drip', 'drip-mobile']) {
  test(`${entry} uses the blue panda cutout for the header and landing hero`, () => {
    const html = fs.readFileSync(path.join(__dirname, entry, 'index.html'), 'utf8');
    const asset = path.join(__dirname, entry, 'assets', 'blue-panda-head.png');

    assert.ok(fs.existsSync(asset), `${asset} must exist`);
    assert.match(
      html,
      /<img class="brand-logo" src="assets\/blue-panda-head\.png\?v=634b3574bf63" alt="">/,
    );
    assert.match(
      html,
      /<img class="hero-logo" src="assets\/blue-panda-head\.png\?v=634b3574bf63" alt="X1P" width="813" height="813">/,
    );
    assert.match(
      html,
      /<img class="celebration-panda" src="assets\/panda-drip-logo\.svg"/,
      'celebration artwork must remain unchanged',
    );
    assert.match(
      html,
      /\.hero-art:before,\.hero-art:after\{display:none\}/,
      'decorative lines around the landing hero logo must stay removed',
    );
    assert.match(html, /filter:blur\(6px\) saturate\(\.82\) contrast\(\.96\)/);
    assert.match(html, /\.hero-logo\{display:block;width:min\(100%,270px\)/);
    assert.match(html, /body:after\{display:none\}/);
    assert.equal(
      (html.match(/assets\/blue-panda-head\.png/g) || []).length,
      2,
      'the new cutout must be limited to the header and landing hero',
    );
  });
}
