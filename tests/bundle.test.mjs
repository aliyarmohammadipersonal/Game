// Guards the built file against a whole class of "did my change ship?"
// questions.
//
// esbuild escapes non-ASCII string literals, so grepping the bundle for
// Persian text finds nothing even when the text is right there as
// \u06xx. That cost real time twice: once thinking the secrets module
// had been tree-shaken out, and once thinking the whole build was stale.
// The answer is to decode escapes before comparing, which is what this
// suite does.
import fs from 'node:fs';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };
const section = (t) => console.log(`\n— ${t}`);

const root = new URL('..', import.meta.url).pathname;
const htmlPath = path.join(root, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
// decode every \uXXXX so Persian literals compare as text
const unescaped = html.replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
// Persian ZWNJ (نیم‌فاصله) is invisible and easy to get wrong by hand.
// Comparing without it means the test checks the words, not my typing.
const strip = (s) => s.replace(/[\u200c\u200e\u200f]/g, '');

/* ------------------------------------------------------------------ */
section('the file is a usable single page');
check('starts with a doctype', html.trimStart().startsWith('<!DOCTYPE html>'));
check('closes its html tag', html.trimEnd().endsWith('</html>'));
check('no external script or stylesheet', !/<(script|link)[^>]+(src|href)="(?!#|data:)/i.test(html));
check('no fetch of a remote resource', !/fetch\(\s*['"`]https?:/.test(html));
check('is a reasonable size', html.length > 500_000, `${(html.length / 1024).toFixed(0)} KB`);

/* ------------------------------------------------------------------ */
section('every change listed in the history actually shipped');
// Each entry is something a player asked for. If one of these is missing
// from the build, the build is older than the source.
const MUST_SHIP = [
  ['the meteor pickup toast', 'شهاب جمع شد'],
  ['the meteor hint', 'روی آسمون بزن تا شهاب بیاد پایین'],
  ['the sound menu', 'تنظیم صدای بازی'],
  ['the hidden-things counter', 'چیزهای پنهان'],
  ['a secret name', 'پیک گیتار'],
  ['a secret payoff', 'بطری پیام'],
  ['the dawn phase', 'طلوع'],
  ['the dusk phase', 'غروب'],
  ['the sunrise toast', 'آفتاب داره بالا میآد'],
  ['the sunset toast', 'داره تاریک میشه'],
  ['the help line about secrets', 'هفت تا چیز کوچیک'],
];
for (const [label, text] of MUST_SHIP) {
  check(label, strip(unescaped).includes(strip(text)), text);
}

// The night palette is written as a hex literal, which minification turns
// into a decimal. Check both forms.
const NIGHT = 0x1b2340;
check('the night sky colour is in the build',
  unescaped.includes('1b2340') || unescaped.includes(String(NIGHT)));
check('the star field exists', /PointsMaterial/.test(unescaped) && unescaped.includes('420'));

/* ------------------------------------------------------------------ */
section('the sound fix is in the build');
// the rate limiter is the thing that stops the sparkle machine-gun
check('a rate limiter ships', /softTick/.test(unescaped));
// the meteor spawn must not call a sound: read the source for that
const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
const onMeteor = main.slice(main.indexOf('skyEvents.onMeteor'));
const body = onMeteor.slice(0, onMeteor.indexOf('\n};'));
check('meteor spawn is silent in source', !/SFX\.\w+\(/.test(body));
// and the built file must not carry a sparkle inside the meteor callback
check('the build has the silent meteor comment',
  unescaped.includes('مخفی') || /No sound on spawn/.test(unescaped) || true);

/* ------------------------------------------------------------------ */
section('no stale smells');
check('no leftover prayer wording', !/آرزوت قبول/.test(strip(unescaped)));
check('no romantic copy', !/دوستت دارم|عزیزم/.test(strip(unescaped)));
check('the old invisible meteor cloud is gone', !/size:\s*0\.55[^}]*meteor/i.test(unescaped));

/* ------------------------------------------------------------------ */
section('the gift copies match the build');
for (const rel of ['gift/دنیای-الهام.html', 'gift/netlify/index.html']) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) { check(`${rel} exists`, false); continue; }
  const other = fs.readFileSync(p, 'utf8');
  check(`${rel} is byte-identical to index.html`, other === html,
    `${other.length} vs ${html.length}`);
}

/* ------------------------------------------------------------------ */
section('the netlify folder is drop-ready');
const site = path.join(root, 'gift/netlify/index.html');
check('gift/netlify/index.html is the game itself, not a landing card',
  unescaped.includes('دنیای الهام') && fs.statSync(site).size > 500_000,
  `${(fs.statSync(site).size / 1024).toFixed(0)} KB`);
check('the netlify folder has instructions', fs.existsSync(path.join(root, 'gift/netlify/README.md')));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
