// Drives the player + all animation code for a full simulated minute and
// asserts the model never produces NaN transforms.
const noop = () => {};
globalThis.document = {
  createElement: (t) => {
    if (t === 'canvas') {
      const c = { width: 0, height: 0, style: {} };
      c.getContext = () => new Proxy({}, { get: () => () => ({ addColorStop: noop, width: 10 }), set: () => true });
      return c;
    }
    return { style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false } };
  },
  body: { appendChild: noop },
};
globalThis.window = globalThis;
globalThis.performance = { now: () => Date.now() };
globalThis.innerWidth = 390;
globalThis.innerHeight = 844;
globalThis.devicePixelRatio = 2;
globalThis.addEventListener = noop;
try { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'iPhone' }, configurable: true }); } catch (e) {}

import * as THREE from 'three';
const { Player } = await import('../src/player.js');

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

const scene = new THREE.Scene();
const p = new Player(scene);
p.pos.set(0, 0.35, 18);

const mk = (x, y) => ({
  move: { x, y }, sprint: false, keys: new Set(),
  readMove() { return { x, y, mag: Math.hypot(x, y) }; },
  consumeJump() { return this._j || false; },
  consumeLook() { return { x: 0, y: 0 }; },
  consumeZoom() { return 0; },
  consumeInteract() { return false; },
  consumeTap() { return null; },
});

console.log('\n=== 1. ARTICULATED RIG ===');
check('has head pivot', !!p.headPivot);
check('has 2 leg pivots', p.legPivots.length === 2);
check('has 2 arm pivots', p.armPivots.length === 2);
check('has blinking eyelids', !!p.eyeLidL && !!p.eyeLidR);
check('has backpack buddy', !!p.buddy);

console.log('\n=== 2. WALK CYCLE ===');
const inp = mk(0, 1);
const angles = [];
for (let i = 0; i < 120; i++) {
  p.update(1 / 60, inp, Math.PI);
  angles.push(p.legPivots[0].rotation.x);
}
const range = Math.max(...angles) - Math.min(...angles);
check('legs actually swing while walking', range > 0.3, `range=${range.toFixed(2)} rad`);

console.log('\n=== 3. JUMP / AIR POSE ===');
const p2 = new Player(scene);
p2.pos.set(0, 0.35, 0);
const ji = mk(0, 0);
ji._j = true;
p2.update(1 / 60, ji, Math.PI);
ji._j = false;
let airArmZ = 0;
for (let i = 0; i < 20; i++) { p2.update(1 / 60, ji, Math.PI); airArmZ = Math.max(airArmZ, Math.abs(p2.armPivots[0].rotation.z)); }
check('arms spread in the air', airArmZ > 0.2, `z=${airArmZ.toFixed(2)}`);

console.log('\n=== 4. BLINK ===');
p2.blinkTimer = 0.01;
let lidMin = 1;
for (let i = 0; i < 30; i++) {
  p2.update(1 / 60, ji, Math.PI);
  lidMin = Math.min(lidMin, p2.eyeLidL.scale.y);
}
check('eyelid closes during a blink', lidMin < 0.5, `min=${lidMin.toFixed(2)}`);

console.log('\n=== 5. CELEBRATE SPIN ===');
const p3 = new Player(scene);
p3.pos.set(0, 0.35, 0);
const before = p3.group.rotation.y;
p3.celebrate();
const spins = [];
for (let i = 0; i < 80; i++) { p3.update(1 / 60, ji, Math.PI); spins.push(p3.group.rotation.y); }
const travelled = Math.max(...spins) - Math.min(...spins);
check('celebrate() performs a full rotation', travelled > Math.PI, `Δyaw=${travelled.toFixed(2)}`);

console.log('\n=== 6. STABILITY: 60s RANDOM PLAY ===');
const p4 = new Player(scene);
p4.pos.set(0, 0.35, 18);
let bad = null;
for (let i = 0; i < 3600; i++) {
  const a = Math.random() * 6.28;
  const inp2 = mk(Math.cos(a), Math.sin(a));
  if (Math.random() < 0.02) inp2._j = true;
  p4.update(1 / 60, inp2, Math.random() * 6.28);
  if (Math.random() < 0.01) p4.celebrate();
  for (const v of [p4.group.position.x, p4.group.position.y, p4.group.position.z,
                   p4.group.scale.x, p4.group.rotation.y, p4.group.rotation.x]) {
    if (!Number.isFinite(v)) { bad = v; break; }
  }
  if (bad) break;
}
check('no NaN transforms after 60s of play', !bad, String(bad));
check('player stayed on the island', Math.hypot(p4.pos.x, p4.pos.z) < 62,
      Math.hypot(p4.pos.x, p4.pos.z).toFixed(1));

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
