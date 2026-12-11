// Verifies Naseem: the chibi model, its rig, and her living behaviour.
import * as THREE from 'three';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

// --- DOM stub (CanvasTexture + name tag canvas) ---
function fakeCtx() {
  return {
    clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    arc() {}, ellipse() {}, rect() {},
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set font(v) {},
    set textAlign(v) {}, set textBaseline(v) {}, set direction(v) {},
  };
}
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: fakeCtx }) };
globalThis.performance = globalThis.performance || { now: () => Date.now() };

const { createNaseem } = await import('../src/naseemModel.js');
const { NaseemFriend } = await import('../src/naseemFriend.js');

// ============================ MODEL ============================
console.log('=== 1. MODEL ===');
const rig = createNaseem();
check('model builds', !!rig.group);
check('has head pivot', !!rig.headPivot);
check('two arms', rig.armPivots.length === 2);
check('two legs', rig.legPivots.length === 2);
check('has glasses', !!rig.glasses);
check('has phone', !!rig.phone);
check('phone is in her hand (child of arm)', rig.armPivots[1].children.includes(rig.phone));

let meshes = 0, nanGeo = 0;
rig.group.traverse((o) => {
  if (!o.isMesh) return;
  meshes++;
  const p = o.geometry?.attributes?.position;
  if (!p) return;
  for (let i = 0; i < p.array.length; i++) {
    if (!isFinite(p.array[i])) { nanGeo++; break; }
  }
});
check('detailed model (>25 meshes)', meshes > 25, `${meshes} meshes`);
check('no NaN geometry', nanGeo === 0, `${nanGeo} bad`);

const box = new THREE.Box3().setFromObject(rig.group);
check('model is upright and sensibly sized', box.max.y > 2.5 && box.max.y < 4.0, box.max.y.toFixed(2));
check('feet near the ground plane', box.min.y > -0.3, box.min.y.toFixed(2));

// colours: must actually contain the tones from her photos
const colors = new Set();
rig.group.traverse((o) => {
  if (!o.isMesh) return;
  const c = o.geometry?.attributes?.color;
  if (!c) return;
  const step = Math.max(1, Math.floor(c.count / 60));
  for (let i = 0; i < c.count; i += step) {
    const hex = new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).getHex();
    colors.add(hex);
  }
});
const near = (hex, target, tol = 30) => {
  const a = new THREE.Color(hex), b = new THREE.Color(target);
  const d = Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  return d < tol / 255 * 3;
};
const has = (target, tol) => [...colors].some((h) => near(h, target, tol));
check('has light-blue top from her photo', has(0xa8d8ee, 34));
check('has dark brown hair', has(0x2c1b14, 40) || has(0x40261b, 40));
check('has warm skin tone', has(0xe8b48c, 34));
check('has pink lips', has(0xd9647f, 30));

// ============================ BEHAVIOUR ============================
console.log('\n=== 2. BEHAVIOUR ===');
const scene = new THREE.Scene();
const n = new NaseemFriend(scene, { x: 4, z: 11 });
check('friend adds itself to the scene', scene.children.includes(n.group));
check('name tag added', !!n.nameTag && scene.children.includes(n.nameTag));
check('name tag sits above her head', n.nameTag.position.y > 2.4);

const player = { x: 4, z: 13 };
// run 30 seconds at 60fps
let threw = null;
try {
  for (let i = 0; i < 30 * 60; i++) {
    n.update(1 / 60, player);
    player.x = 4 + Math.sin(i / 200) * 2;
  }
} catch (e) { threw = e; }
check('30s of updates never throws', !threw, threw?.message || '');
check('stays above the waterline', n.pos.y > 0.02, n.pos.y.toFixed(2));

const b = new THREE.Box3().setFromObject(n.group);
check('no NaN in group transform', isFinite(n.group.position.x) && isFinite(n.group.position.y));

// she should have greeted the player at some point in 30s
check('greets when you come close', n.waveCooldown > 0 || n.selfieCooldown < 9, `cd=${n.selfieCooldown.toFixed(1)}`);

// react()
n.react();
check('react() triggers happy hop', n.happyT > 0);
n.update(1 / 60, player);
check('happy hop raises her a little', n.group.position.y > n.pos.y, `${n.group.position.y.toFixed(3)} vs ${n.pos.y.toFixed(3)}`);

// selfie pose: arms must go UP (negative X rotation ≈ raised in front)
n.selfieT = 3.2;
n.happyT = 0;
for (let i = 0; i < 30; i++) n.update(1 / 60, player);
check('selfie pose raises the phone arm', n.rig.armPivots[1].rotation.x < -1.2, n.rig.armPivots[1].rotation.x.toFixed(2));

// blinking
let blinked = false;
for (let i = 0; i < 60 * 8; i++) {
  n.update(1 / 60, player);
  if (n.rig.eyeLidL.scale.y < 0.3 && n.rig.eyeLidR.scale.y < 0.3) blinked = true;
}
check('blinks', blinked);

// walking: legs must swing while she travels
n.selfieT = 0; n.waveT = 0; n.happyT = 0;
n.target.set(n.pos.x + 3, n.pos.y, n.pos.z);
let maxSwing = 0;
for (let i = 0; i < 60 * 3; i++) {
  n.selfieCooldown = 99; n.waveCooldown = 99;
  n.update(1 / 60, player);
  maxSwing = Math.max(maxSwing, Math.abs(n.rig.legPivots[0].rotation.x));
}
check('legs swing when walking', maxSwing > 0.3, `max ${maxSwing.toFixed(2)} rad`);

// selfie callback fires once
let shots = 0;
n.onSelfie = () => shots++;
n.selfieT = 3.4;
n.flashFired = false;
for (let i = 0; i < 120; i++) n.update(1 / 60, player);
check('selfie fires the shutter callback once', shots === 1, `${shots} shots`);

// head world helper
const hw = n.headWorld();
check('headWorld() points at her head', Math.abs(hw.y - (n.pos.y + 1.75)) < 0.01);

// dispose
n.dispose();
check('dispose() removes her from the scene', !scene.children.includes(n.group));

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
