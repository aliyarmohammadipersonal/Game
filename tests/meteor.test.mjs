// Regression suite for two complaints:
//  1. "آرزوت قبول باشه" — the wish card sounded like a prayer. It must not.
//  2. Meteor showers were invisible and felt like a hidden timer. The
//     shower must actually show streaks on a steady beat.

import * as THREE from 'three';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

function fake2d() {
  return {
    clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    arc() {}, ellipse() {}, rect() {},
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set font(v) {},
    set textAlign(v) {}, set textBaseline(v) {}, set direction(v) {}, set globalAlpha(v) {},
  };
}
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: fake2d }) };
globalThis.window = globalThis;

const { SkyEvents } = await import('../src/skyEvents.js');

/* ================================================================== */
console.log('=== 1. NO PRAYER COPY ===');
const html = fs.readFileSync(new URL('../src/template.html', import.meta.url), 'utf8');
const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const evSrc = fs.readFileSync(new URL('../src/events.js', import.meta.url), 'utf8');
const all = html + mainSrc + evSrc;

for (const bad of ['آرزوت قبول', 'قبول باشه', 'آرزوی تولد', 'یه آرزو کن', 'آرزو کنی']) {
  check(`removed "${bad}"`, !all.includes(bad));
}
check('wish card is about blowing candles now', /شمع‌ها روشنن|شمع/.test(html));
check('celebration line is factual', /همهٔ شمع‌ها خاموش شد/.test(html));
check('meteor pickup says "collected", not "wished"', /شهاب جمع شد/.test(mainSrc));

/* ================================================================== */
console.log('\n=== 2. METEORS ARE ACTUALLY VISIBLE ===');
const scene = new THREE.Scene();
const sky = new SkyEvents(scene);

check('meteors are real meshes, not a Points cloud',
  sky.meteorData.every((m) => m.group && m.head && m.tail && m.halo));
check('every meteor has a tapered tail quad', sky.meteorData.every((m) => m.tail.isMesh));
check('every meteor has a bright head sprite', sky.meteorData.every((m) => m.head.isSprite));
check('every meteor has a large halo', sky.meteorData.every((m) => m.halo.isSprite));

// the pool starts hidden
sky.setActive('meteor');
check('all start hidden', sky.meteorData.every((m) => !m.group.visible));

// run two seconds: streaks must already be on screen
let spawned = 0;
sky.onMeteor = () => spawned++;
for (let i = 0; i < 120; i++) sky.update(1 / 60, i / 60);
check('streaks appear within 2s', spawned > 0, `${spawned} spawned`);
check('several are alive at once', sky.liveMeteors >= 2, `${sky.liveMeteors} live`);
check('live streaks are visible in the scene graph',
  sky.meteorData.filter((m) => m.life > 0).every((m) => m.group.visible));

// they must be in the sky, not at the origin, and inside a sensible radius
const live = sky.meteorData.filter((m) => m.life > 0);
// live streaks must be in the sky (dead ones are parked off-screen)
const reallyLive = sky.meteorData.filter((m) => m.life > 0 && m.group.visible);
check('streaks are high up', reallyLive.length > 0 && reallyLive.every((m) => m.y > 5),
  `min y=${Math.min(...reallyLive.map((m) => m.y)).toFixed(1)}`);
check('streaks are spread across the sky', (() => {
  const xs = reallyLive.map((m) => m.x);
  return xs.length > 1 && Math.max(...xs) - Math.min(...xs) > 4;
})());

// they MOVE and their tails stretch
const m0 = live[0];
const x0 = m0.x, y0 = m0.y;
for (let i = 0; i < 10; i++) sky.update(1 / 60, 2 + i / 60);
check('streaks travel', Math.abs(m0.x - x0) + Math.abs(m0.y - y0) > 0.5);
check('tails have real length', m0.tail.scale.y > 3, `${m0.tail.scale.y.toFixed(1)} units`);

/* ================================================================== */
console.log('\n=== 3. NOT A HIDDEN TIMER ===');
// spawning must be steady: over 10 s we should see a healthy stream,
// and the gaps must not be multi-second droughts.
const scene2 = new THREE.Scene();
const sky2 = new SkyEvents(scene2);
sky2.setActive('meteor');
const perSecond = [];
let spawnCount = 0;
sky2.onMeteor = () => spawnCount++;
for (let s = 0; s < 10; s++) {
  const before = spawnCount;
  for (let i = 0; i < 60; i++) sky2.update(1 / 60, s + i / 60);
  perSecond.push(spawnCount - before);
}
check('every second has at least one new streak', perSecond.every((n) => n >= 1), perSecond.join(','));
check('the shower is dense (>=15 in 10s)', spawnCount >= 15, `${spawnCount} in 10s`);
check('no second is empty', perSecond.filter((n) => n === 0).length === 0);
check('average rate is ~3/s', spawnCount / 10 > 1.5 && spawnCount / 10 < 8, `${(spawnCount / 10).toFixed(1)}/s`);

// never exceeds the pool
check('never exceeds the pool', sky2.liveMeteors <= sky2.meteorData.length);

/* ================================================================== */
console.log('\n=== 4. CLEANUP ===');
for (let i = 0; i < 60 * 6; i++) sky2.update(1 / 60, 10 + i / 60);
sky2.setActive(null);
check('switching off hides the group', !sky2.meteorGroup.visible);
check('switching off retires every streak', sky2.meteorData.every((m) => !m.group.visible));
check('no dead-but-visible streaks', sky2.meteorData.filter((m) => m.life <= 0 && m.group.visible).length === 0);

// long soak, no NaN, no drift to infinity
sky2.setActive('meteor');
let nan = false;
for (let i = 0; i < 60 * 60; i++) {
  sky2.update(1 / 60, i / 60);
  if (i % 600 === 0) {
    for (const m of sky2.meteorData) {
      if (!isFinite(m.x) || !isFinite(m.y) || !isFinite(m.z)) nan = true;
      // dead streaks are parked at y = -999 on purpose; only judge live ones
      if (m.life > 0 && (Math.abs(m.x) > 200 || Math.abs(m.y) > 200 || Math.abs(m.z) > 200)) {
        nan = true;
      }
    }
  }
}
check('60s of meteors -> no NaN and no runaway', !nan);

// alternating events must not leak meteors into other modes
for (const id of ['petals', 'fog', 'aurora', 'meteor', null]) sky2.setActive(id);
check('switching events leaves no streaks behind',
  sky2.meteorData.every((m) => m.life <= 0 && !m.group.visible));

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
