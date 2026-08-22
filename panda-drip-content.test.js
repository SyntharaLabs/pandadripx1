const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const landingAudio = fs.readFileSync(path.join(root, 'landing-audio.js'), 'utf8');
const whitepaperAudio = fs.readFileSync(path.join(root, 'whitepaper-audio.js'), 'utf8');
const paperPath = path.join(root, 'whitepaper.html');
const paper = fs.existsSync(paperPath) ? fs.readFileSync(paperPath, 'utf8') : '';
const productionVercel = fs.readFileSync(path.join(root, 'vercel.json'), 'utf8');
const dashboardVercel = productionVercel;
const vercelIgnore = fs.readFileSync(path.join(root, '.vercelignore'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const homeScript = fs.readFileSync(path.join(root, 'script.js'), 'utf8');

test('all homepage action buttons use the exact supplied click sound', () => {
  const soundPath = path.join(root, 'assets', 'ui-button.mp3');
  assert.equal(fs.existsSync(soundPath), true);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(soundPath)).digest('hex'), 'c759891a15caca85c5445133f07067976c27feb34b7dcdf467e94f5ed4a5d06e');
  assert.match(home, /<audio id="uiButtonSound"[^>]*preload="auto"[^>]*><source src="assets\/ui-button\.mp3\?v=c759891a15ca" type="audio\/mpeg"><\/audio>/);
  assert.match(homeScript, /a\.button, a\.nav-cta, button';/);
  assert.match(homeScript, /buttonSound\.currentTime = 0/);
  assert.match(homeScript, /buttonSound\.play\(\)\.catch/);
});

test('homepage flashlight stays subtle with only a slight brightness and color lift', () => {
  const flashlight = styles.match(/\.cursor-glow\s*\{[^}]*\}/s)?.[0] || '';
  assert.match(flashlight, /width:\s*27rem;[^}]*height:\s*27rem;/s);
  assert.match(flashlight, /rgba\(102,225,255,\.075\)/);
  assert.match(flashlight, /rgba\(0,183,255,\.09\)/);
  assert.match(flashlight, /rgba\(245,168,0,\.035\)/);
  assert.match(flashlight, /rgba\(67,255,176,\.02\)/);
  assert.match(flashlight, /mix-blend-mode:\s*screen/);
  assert.doesNotMatch(flashlight, /rgba\(255,255,255,\.16\)|drop-shadow/);
});

test('allows only the reviewed Panda Drip runtime PNGs through Vercel packaging', () => {
  assert.match(vercelIgnore, /^\*\.png$/m);
  assert.match(vercelIgnore, /^!assets\/blue-panda-head\.png$/m);
  assert.match(vercelIgnore, /^!drip\/assets\/blue-panda-head\.png$/m);
  assert.match(vercelIgnore, /^!drip-mobile\/assets\/blue-panda-head\.png$/m);
  assert.match(vercelIgnore, /^!drip\/assets\/bamboo-icon\.png$/m);
  assert.match(vercelIgnore, /^!drip\/assets\/bamboo-diffuse-background\.png$/m);
  assert.match(vercelIgnore, /^!drip-mobile\/assets\/bamboo-icon\.png$/m);
  assert.match(vercelIgnore, /^!drip-mobile\/assets\/bamboo-diffuse-background\.png$/m);
});

test('allows the official X1 secure websocket so consecutive transactions release without refresh', () => {
  for (const config of [productionVercel, dashboardVercel]) {
    assert.match(config, /connect-src 'self' https:\/\/rpc\.mainnet\.x1\.xyz wss:\/\/rpc\.mainnet\.x1\.xyz/);
  }
});

test('reinvest celebration uses the cyan UI remaster on desktop and mobile', () => {
  const desktop = fs.readFileSync(path.join(root, 'drip', 'index.html'), 'utf8');
  const mobile = fs.readFileSync(path.join(root, 'drip-mobile', 'index.html'), 'utf8');
  const animation = fs.readFileSync(path.join(root, 'assets', 'reinvest-divs.mp4'));
  const expectedHash = '6146e36345e3157ceeedb3ae10a68c9c23d245c329dd2378345754d411c46ffe';
  assert.equal(crypto.createHash('sha256').update(animation).digest('hex'), expectedHash);
  assert.match(desktop, /\.\.\/assets\/reinvest-divs\.mp4\?v=6146e36345e3/);
  assert.match(mobile, /\.\.\/assets\/reinvest-divs\.mp4\?v=6146e36345e3/);
});

test('replaces the mismatched art gallery with a plain-English mechanics section', () => {
  assert.doesNotMatch(home, /class="art-drop section"/);
  assert.match(home, /id="how-drip-works"/);
  assert.match(home, /HOW DOES PANDA DRIP WORK\?/);
  assert.match(home, /96%.*pDRIP/is);
  assert.match(home, /remaining.*pDRIP/is);
  assert.match(home, /whitepaper\.html/);
});

test('top navigation replaces Proof with a compact Panda market menu', () => {
  assert.doesNotMatch(home, /<a href="#proof">Proof<\/a>/);
  assert.match(home, /<details class="market-menu">/);
  assert.match(home, /<summary>Market<\/summary>/);
  assert.match(home, /https:\/\/x1scr\.xyz\/token\/7nEco1MkUtvGPhPRB6VfZZ1Hb8WyTxi9pUNSQevQtu1g\?pool=2YxJ2gyBL96ucHbK52zCURuPcjkwZ6D4zzAy6ofxThML/);
  assert.match(home, /https:\/\/app\.xdex\.xyz\/swap/);
  assert.match(home, /Panda on X1Scr/);
  assert.match(home, /Swap on XDEX/);
});

test('landing page owns one-shot music and hands playback to Panda Drip only', () => {
  assert.match(home, /<audio id="pandaDripTheme"[^>]*autoplay/);
  assert.doesNotMatch(home, /<audio id="pandaDripTheme"[^>]*\bloop\b/);
  assert.match(home, /drip\/assets\/panda-drip-theme\.mp3/);
  assert.match(home, /drip\/assets\/panda-drip-theme\.mp3\?v=439b38ce1eff/);
  assert.match(home, /<button id="soundToggle" class="sound-toggle"/);
  assert.match(home, /<script src="landing-audio\.js\?v=/);
  assert.match(landingAudio, /pandadrip:audio-handoff-v1/);
  assert.match(landingAudio, /querySelectorAll\('a\[href="drip\/"\]'\)/);
  assert.match(landingAudio, /storageSet\(root\.sessionStorage, HANDOFF_KEY/);
  assert.doesNotMatch(paper, /drip\/assets\/panda-drip-theme|landing-audio\.js|id="pandaDripTheme"/);
});

test('white paper uses its distinct supplied one-shot theme with mute fallback', () => {
  assert.match(paper, /<audio id="pandaDripWhitepaperTheme"[^>]*autoplay/);
  assert.doesNotMatch(paper, /<audio id="pandaDripWhitepaperTheme"[^>]*\bloop\b/);
  assert.match(paper, /assets\/audio\/panda-drip-whitepaper-theme\.mp3/);
  assert.match(paper, /<button id="whitepaperSoundToggle" class="sound-toggle"/);
  assert.match(paper, /<script src="whitepaper-audio\.js\?v=/);
  assert.match(whitepaperAudio, /const SOUND_KEY = 'pandadrip:sound'/);
  assert.match(whitepaperAudio, /audio\.play\(\)/);
  assert.match(whitepaperAudio, /document\.addEventListener\('pointerdown', unlock, true\)/);
  assert.match(whitepaperAudio, /audio\.loop = false/);
});

test('marketing page presents the deployed protocol without stale preview claims', () => {
  assert.match(home, /DEPLOYED ON X1 MAINNET/);
  assert.match(home, /deployed protocol/i);
  assert.doesNotMatch(home, /TRANSACTION-DISABLED PREVIEW|public preview cannot submit transactions/i);
});

test('white paper matches the verified Panda DRIP branding and V1 UI language', () => {
  assert.match(paper, /<img class="brand-logo" src="assets\/blue-panda-head\.png\?v=634b3574bf63" alt="">\s*<span>Panda DRIP<\/span>/);
  assert.match(paper, /class="paper-hero-art"/);
  assert.match(paper, /Blue dripping Panda DRIP face/);
  assert.match(paper, /PLAIN-ENGLISH WHITE PAPER · CURRENT EDITION/);
  assert.doesNotMatch(paper, /DRAFT 0\.1|BAMBOO/);
  assert.match(paper, /pDRIP/g);
  assert.match(paper, /Total X1P converted to DRIP/);
  assert.match(paper, /Your DRIP rewards/);
  assert.match(paper, /Connect Wallet/);
  assert.match(paper, /cyan reinvest celebration/i);
  assert.match(paper, /<details><summary>Important notices<\/summary>/);
  assert.match(paper, /not affiliated with, endorsed by, or sponsored by HEX/);
  assert.match(paper, /href="drip\/"/);
  assert.match(styles, /\.paper-body\s*\{[^}]*--gold:#00b7ff;[^}]*--gold-2:#62cfff;[^}]*--line:rgba\(98,207,255,\.16\)/s);
  assert.match(styles, /\.paper-hero-art/);
  assert.match(styles, /\.paper-hero-art \{ position:absolute;[^}]*top:150px;/s);
});

test('white paper is approachable, exact, and candid about risk and release status', () => {
  assert.ok(paper.length > 3000, 'white paper must contain a substantive explanation');
  assert.match(paper, /plain[- ]English/i);
  assert.match(paper, /deployed/i);
  assert.match(paper, /initialized/i);
  assert.match(paper, /current protocol state/i);
  assert.doesNotMatch(paper, /initialized paused/i);
  assert.doesNotMatch(paper, /not yet deployed|not deployed/i);
  assert.match(paper, /2%/);
  assert.match(paper, /4%/);
  assert.match(paper, /96%/);
  assert.match(paper, /no additional exit fee|not an additional exit fee/i);
  assert.match(paper, /non-transferable/i);
  assert.match(paper, /large pDRIP holder/i);
  assert.match(paper, /market price/i);
  assert.match(paper, /smart-contract/i);
  assert.match(paper, /liquidity/i);
  assert.match(paper, /can lose.*entire|lose.*everything/i);
  assert.doesNotMatch(paper, /guaranteed|risk[- ]free|cannot lose more than/i);
});
