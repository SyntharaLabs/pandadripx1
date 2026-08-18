const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const videoPath = path.join(root, 'assets', 'reinvest-divs.mp4');
const videoSha256 = '9b90e0b1097f18d70c275e417c59be74d2e650fd13813e41d2a070f59631005f';

for (const route of ['drip', 'drip-mobile']) {
  test(`${route} reinvest celebration video resets and plays once`, async () => {
    const app = require(`./${route}/app.js`);
    const calls = [];
    const video = {
      currentTime: 4.8,
      muted: false,
      pause() { calls.push('pause'); },
      load() { calls.push('load'); },
      play() { calls.push('play'); return Promise.resolve(); },
    };

    assert.equal(app.playReinvestCelebrationVideo(video, true), true);
    assert.equal(video.currentTime, 0);
    assert.equal(video.muted, true);
    assert.deepEqual(calls, ['pause', 'load', 'play']);
    await Promise.resolve();
  });

  test(`${route} reinvest celebration video fails inertly when unavailable`, () => {
    const app = require(`./${route}/app.js`);
    assert.equal(app.playReinvestCelebrationVideo(null, false), false);
  });
}

test('the exact approved reinvest animation is packaged once at the shared path', () => {
  assert.equal(fs.existsSync(videoPath), true);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(videoPath)).digest('hex'), videoSha256);
  assert.equal(fs.existsSync(path.join(root, 'drip', 'assets', 'reinvest-divs.mp4')), false);
  assert.equal(fs.existsSync(path.join(root, 'drip-mobile', 'assets', 'reinvest-divs.mp4')), false);
});

for (const route of ['drip', 'drip-mobile']) {
  test(`${route} embeds the reinvest video without page-load autoplay`, () => {
    const html = fs.readFileSync(path.join(root, route, 'index.html'), 'utf8');
    assert.match(html, /<video id="reinvestCelebrationVideo" class="reinvest-celebration-video"[^>]*playsinline[^>]*webkit-playsinline[^>]*preload="metadata"[^>]*>/);
    assert.match(html, /<source src="\.\.\/assets\/reinvest-divs\.mp4\?v=9b90e0b1097f" type="video\/mp4">/);
    assert.doesNotMatch(html.match(/<video id="reinvestCelebrationVideo"[^>]*>/)?.[0] || '', /\bautoplay\b/);
    const cinemaRule = html.match(/\.reinvest-cinema\{[^}]+\}/)?.[0] || '';
    assert.match(cinemaRule, /position:absolute/);
    assert.match(cinemaRule, /visibility:hidden/);
    assert.match(cinemaRule, /opacity:0/);
    assert.doesNotMatch(cinemaRule, /display:none/);
    assert.match(html, /\.deposit-celebration\[data-action="reinvest"\] \.reinvest-cinema\{position:relative;[^}]*visibility:visible;opacity:1/);
  });

  test(`${route} triggers cinema only for confirmed non-preview reinvest`, () => {
    const app = fs.readFileSync(path.join(root, route, 'app.js'), 'utf8');
    assert.match(app, /const isConfirmedReinvest = !preview && action === 'reinvest';/);
    assert.match(app, /if \(isConfirmedReinvest\) \{\s*playReinvestCelebrationVideo\(document\.getElementById\('reinvestCelebrationVideo'\), effectsMuted\);\s*\}/s);
    assert.match(app, /if \(!preview && action === 'deposit'\) \{\s*const crunch/s);
    assert.doesNotMatch(app, /action === 'deposit' \|\| action === 'reinvest'\) \{\s*const crunch/s);
  });
}
