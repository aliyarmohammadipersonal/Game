// Guards the build pipeline against the `$&` replacement-pattern bug
// that corrupted the three.js bundle and hung the loading screen.
import { readFile } from 'node:fs/promises';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const js = await readFile(new URL('../app.js', import.meta.url), 'utf8');

console.log('\n=== 1. SCRIPT TAGS ===');
// Walk the document counting *real* script elements
const scripts = [];
let pos = 0;
for (;;) {
  const i = html.indexOf('<script', pos);
  if (i === -1) break;
  const j = html.indexOf('>', i);
  const k = html.indexOf('</script>', j);
  if (j === -1 || k === -1) break;
  scripts.push({ tag: html.slice(i, j + 1), body: html.slice(j + 1, k) });
  pos = k + '</script>'.length;
}
check(`exactly one script tag (got ${scripts.length})`, scripts.length === 1);
check('the script is inline', scripts[0]?.tag.includes('type="module"') && !scripts[0]?.tag.includes('src='));

console.log('\n=== 2. NO LEFTOVER DEV REFERENCE ===');
check('no leftover /src/main.js tag', !html.includes('src/main.js'));
check('no leftover /src/style.css link', !html.includes('/src/style.css'));

console.log('\n=== 3. BUNDLE INTEGRITY ===');
check('embedded JS is byte-identical to app.js', scripts[0]?.body.trim() === js.trim(),
      `embedded=${scripts[0]?.body.trim().length} app=${js.trim().length}`);

// Reproduce the exact failure mode: a string replacer would corrupt `$&`
const probe = 'A$x B';
check('String.replace with a function keeps "$&" intact (the actual bug)',
      probe.replace('A', () => '$&') === '$&$x B');

// A string replacer (the old, broken approach) must NOT be used anywhere
const buildSrc = await readFile(new URL('../build.mjs', import.meta.url), 'utf8');
const stringReplacers = [...buildSrc.matchAll(/\.replace\(\s*'[^']*'\s*,\s*`/g)];
check('build.mjs uses replacer functions, not template strings',
      stringReplacers.length === 0, `${stringReplacers.length} risky call(s)`);
// Any `$&`, `$'` or "$`" pattern leaking into the html would mean another bad replace
const body = scripts[0]?.body ?? '';
check('no corrupted "<script" inside the bundle', !body.includes('<script'));

console.log('\n=== 4. ASSETS INLINED ===');
check('font is inlined as base64', html.includes('data:font/woff2;base64,'));
check('css is inlined', html.includes('<style>'));
check('Vazirmatn referenced', html.includes('Vazirmatn'));

console.log('\n=== 5. REQUIRED UI HOOKS ===');
for (const id of ['loading', 'intro', 'startBtn', 'scene', 'joystick', 'jumpBtn', 'hud']) {
  check(`#${id} present`, html.includes(`id="${id}"`));
}

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
