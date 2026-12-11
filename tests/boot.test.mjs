// Regression suite for the "blue page" boot failure.
//
// The renderer is created with alpha:false, so an opaque scene background
// is mandatory. scene.background was left null, and the event-palette code
// called scene.background.lerp() on the very first frame -> TypeError ->
// the requestAnimationFrame chain was never re-armed -> the player saw
// nothing but the CSS body colour.
//
// These checks guard both halves of the fix: the background must exist,
// and the frame loop must survive an exception.

import fs from 'node:fs';
import * as THREE from 'three';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

const src = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

console.log('=== 1. THE SCENE OWNS A BACKGROUND ===');
check('scene.background is assigned at construction',
  /const scene = new THREE\.Scene\(\);[\s\S]{0,400}scene\.background\s*=/.test(src));
check('background is a Color', /scene\.background\s*=\s*new THREE\.Color\(/.test(src));
check('renderer is opaque, so a background is required',
  /alpha:\s*false/.test(src));

// the actual behaviour: a null background throws when lerped
console.log('\n=== 2. WHY IT CRASHED ===');
const bareScene = new THREE.Scene();
let threw = false;
try {
  bareScene.background.lerp(new THREE.Color(0xff0000), 0.5);
} catch (e) {
  threw = e instanceof TypeError;
}
check('a null background throws on .lerp()', threw);

const fixedScene = new THREE.Scene();
fixedScene.background = new THREE.Color(0xa8d8f0);
let ok = true;
try {
  fixedScene.background.lerp(new THREE.Color(0x1b1b3a), 0.5);
} catch (e) { ok = false; }
check('an assigned background lerps fine', ok);
const start = new THREE.Color(0xa8d8f0);
const goal = new THREE.Color(0x1b1b3a);
const distBefore = Math.abs(start.r - goal.r) + Math.abs(start.g - goal.g) + Math.abs(start.b - goal.b);
const distAfter = Math.abs(fixedScene.background.r - goal.r)
  + Math.abs(fixedScene.background.g - goal.g)
  + Math.abs(fixedScene.background.b - goal.b);
check('the colour actually moved toward the target', distAfter < distBefore,
  `${distBefore.toFixed(3)} -> ${distAfter.toFixed(3)}`);

console.log('\n=== 3. THE LOOP IS DEFENSIVE ===');
// the blend may source its colour from an event palette OR the day cycle,
// so assert the guard exists rather than the variable name
check('palette blending is wrapped in try/catch',
  /try\s*\{[\s\S]{0,600}scene\.background\.lerp\(/.test(src));
check('background is null-guarded',
  /if \(scene\.background && scene\.background\.isColor\)/.test(src));
check('a missing background is created on the fly',
  /else if \(!scene\.background\)[\s\S]{0,80}scene\.background = wantSky\.clone\(\)/.test(src));

console.log('\n=== 4. THE RAF CHAIN CANNOT DIE ===');
check('animate is a guarded wrapper', /function animate\(\)\s*\{\s*try\s*\{/.test(src));
check('the real frame body is animateFrame', /function animateFrame\(\)/.test(src));
check('wrapper re-arms rAF in the catch block',
  /catch \(err\)[\s\S]{0,220}requestAnimationFrame\(animate\)/.test(src));
check('errors are throttled (not spammed every frame)',
  /frameErrors\s*<=\s*3/.test(src));

// simulate the wrapper's contract
let frames = 0, rearmed = 0;
let frameErrors = 0;
function raf(fn) { rearmed++; if (frames < 5) { frames++; fn(); } }
function body(shouldThrow) {
  if (shouldThrow) throw new Error('boom');
}
function animate() {
  try { body(true); } catch (err) { frameErrors++; raf(animate); }
}
frames = 0; rearmed = 0;
raf(animate);
check('a throwing frame still schedules the next one', rearmed > 1, `${rearmed} rAF calls`);
check('every failure was counted', frameErrors > 0, `${frameErrors} errors`);

console.log('\n=== 5. NOTHING ELSE THROWS ON FRAME 1 ===');
// every subsystem touched in the loop must exist before animate() runs.
const requiredDefs = [
  ['scene', /const scene = new THREE\.Scene\(\)/],
  ['player', /const player = new Player\(scene\)/],
  ['wardrobe', /const wardrobe = new Wardrobe\(player\)/],
  ['skyEvents', /const skyEvents = new SkyEvents\(scene\)/],
  ['events', /const events = new EventEngine\(/],
  ['world', /const world = buildWorld\(scene\)/],
  ['sun', /const sun = new THREE\.DirectionalLight/],
];
const animateIdx = src.indexOf('function animateFrame()');
check('animateFrame exists', animateIdx > 0);
for (const [name, re] of requiredDefs) {
  const m = src.match(re);
  const defIdx = m ? src.indexOf(m[0]) : -1;
  check(`${name} is defined before the loop`, defIdx > 0 && defIdx < animateIdx,
    defIdx > 0 ? `def@${defIdx} before loop@${animateIdx}` : 'missing');
}

console.log('\n=== 6. BUILT BUNDLE IS SANE ===');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
check('bundle loaded', html.length > 500_000, `${(html.length / 1024).toFixed(0)} KB`);
check('bundle sets a scene background',
  /background=new/.test(html) || /\.background=/.test(html));
// minified: the wrapper looks like `function X(){try{Y()}catch(e){...,requestAnimationFrame(X)}}`
check('bundle has the guarded rAF wrapper',
  /function \w+\(\)\{try\{\w+\(\)\}catch\(\w+\)\{[\s\S]{0,120}requestAnimationFrame\(\w+\)/.test(html));
check('bundle assigns a background colour',
  /\.background=new [A-Za-z_$][\w$]*\(/.test(html));
check('no stray </script> inside the JS payload',
  (html.match(/<\/script>/g) || []).length === 1,
  `${(html.match(/<\/script>/g) || []).length} closing tags`);

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
