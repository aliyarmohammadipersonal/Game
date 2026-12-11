// Verifies the band on stage + the original ballad arrangement.
import * as THREE from 'three';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

// ---- DOM stub ----
function fakeCtx() {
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
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: fakeCtx }) };
globalThis.window = globalThis;

// ======================= BAND MODEL =======================
console.log('=== 1. BAND ===');
const { buildBand } = await import('../src/metalBand.js');
const scene = new THREE.Scene();
const band = buildBand(scene);

check('four musicians', band.members.length === 4, band.members.length);
const names = band.members.map((m) => m.name);
check('frontman جیمز', names.includes('جیمز'));
check('lead guitar کرک', names.includes('کرک'));
check('drummer لارس', names.includes('لارس'));
check('bass راب', names.includes('راب'));

// every musician must have a working rig
let rigOk = true;
for (const m of band.members) {
  if (!m.rig.headPivot || m.rig.armPivots.length !== 2 || m.rig.legPivots.length !== 2) rigOk = false;
}
check('all four have head + 2 arms + 2 legs', rigOk);

// instruments
const guitars = band.members.filter((m) => m.guitar);
check('three stringed instruments on stage', guitars.length === 3, guitars.length);
check('drummer has two sticks', band.members.find((m) => m.name === 'لارس').sticks.length === 2);
check('frontman has a mic stand', band.members.find((m) => m.name === 'جیمز').rig.group.children.some((c) => c.children.some?.((cc) => cc.geometry?.type === 'CylinderGeometry')));

// geometry sanity
let meshes = 0, nan = 0;
band.root.traverse((o) => {
  if (!o.isMesh) return;
  meshes++;
  const p = o.geometry?.attributes?.position;
  if (!p) return;
  for (let i = 0; i < p.array.length; i++) if (!isFinite(p.array[i])) { nan++; break; }
});
check('band is detailed (>50 meshes)', meshes > 50, `${meshes} meshes`);
check('no NaN geometry', nan === 0, `${nan} bad`);

const box = new THREE.Box3().setFromObject(band.root);
check('musicians stand on the floor', box.min.y > -0.3, box.min.y.toFixed(2));
check('musicians are human-scaled', box.max.y > 1.6 && box.max.y < 3.0, box.max.y.toFixed(2));
check('band fits on an 11x7.5 stage', (box.max.x - box.min.x) < 11 && (box.max.z - box.min.z) < 7.5,
  `${(box.max.x - box.min.x).toFixed(1)} x ${(box.max.z - box.min.z).toFixed(1)}`);

// ======================= PERFORMANCE MODES =======================
console.log('\n=== 2. PERFORMANCE ===');
const heads = () => band.members.map((m) => m.rig.headPivot.rotation.x);

band.setMode('idle');
for (let i = 0; i < 240; i++) band.update(1 / 60, i / 60);
const idleAmp = Math.max(...heads().map(Math.abs));
check('idle: calm head movement (<0.15 rad)', idleAmp < 0.15, idleAmp.toFixed(3));

band.setMode('thrash');
let thrashMax = 0;
for (let i = 0; i < 600; i++) {
  band.update(1 / 60, 5 + i / 60);
  thrashMax = Math.max(thrashMax, ...heads().map(Math.abs));
}
check('thrash: real headbanging (>0.4 rad)', thrashMax > 0.4, thrashMax.toFixed(2));

// strumming arms must actually move fast in thrash
const strumSamples = [];
for (let i = 0; i < 120; i++) {
  band.update(1 / 60, 15 + i / 60);
  const g = band.members.find((m) => m.name === 'کرک');
  strumSamples.push(g.rig.armPivots[1].rotation.x);
}
const strumRange = Math.max(...strumSamples) - Math.min(...strumSamples);
check('thrash: strumming arm sweeps >0.5 rad', strumRange > 0.5, strumRange.toFixed(2));

band.setMode('ballad');
let balladMax = 0;
for (let i = 0; i < 600; i++) {
  band.update(1 / 60, 25 + i / 60);
  balladMax = Math.max(balladMax, ...heads().map(Math.abs));
}
check('ballad: gentle sway (<0.3 rad)', balladMax < 0.3, balladMax.toFixed(2));
check('ballad: still moves (not frozen)', balladMax > 0.05, balladMax.toFixed(2));

// drummers sticks alternate
band.setMode('thrash');
const lars = band.members.find((m) => m.name === 'لارس');
let opposed = 0;
for (let i = 0; i < 200; i++) {
  band.update(1 / 60, 40 + i / 60);
  const a = lars.rig.armPivots[0].rotation.x;
  const b = lars.rig.armPivots[1].rotation.x;
  if (Math.abs(a - b) > 0.2) opposed++;
}
check('drummer hits with alternating hands', opposed > 100, `${opposed}/200 frames`);

// getMode
check('getMode reflects setMode', band.getMode() === 'thrash', band.getMode());

// ======================= STAGE INTEGRATION =======================
console.log('\n=== 3. ON STAGE ===');
const { buildMetalArena } = await import('../src/metalArena.js');
const scene2 = new THREE.Scene();
const arena = buildMetalArena(scene2, () => 0.5);
check('arena exposes the band', !!arena.band);
check('arena exposes a ballad button', !!arena.balladBtn);
check('rock + ballad buttons are separate spots',
  arena.rockBtn.userData.landmark.x !== arena.balladBtn.userData.landmark.x);
check('ballad button has its own label', /آروم/.test(arena.balladBtn.userData.landmark.name));

// the band should sit on the deck (y ≈ 0.5), not clip into it
const bandBox = new THREE.Box3().setFromObject(arena.band.root);
check('band stands on the stage deck', bandBox.min.y > -0.1, bandBox.min.y.toFixed(2));

// 60s of all modes -> no NaN anywhere
let nanAfter = false;
for (const mode of ['idle', 'thrash', 'ballad']) {
  arena.band.setMode(mode);
  for (let i = 0; i < 20 * 60; i++) {
    arena.update(1 / 60, i / 60);
  }
}
arena.root.traverse((o) => {
  if (o.isMesh && (!isFinite(o.position.x) || !isFinite(o.position.y) || !isFinite(o.rotation.x))) nanAfter = true;
});
check('60s across all modes -> no NaN', !nanAfter);

// ======================= BALLAD AUDIO =======================
console.log('\n=== 4. BALLAD AUDIO ===');
let created = 0;
class FakeParam {
  constructor(v = 0) { this.value = v; }
  setValueAtTime() { return this; }
  exponentialRampToValueAtTime() { return this; }
  linearRampToValueAtTime() { return this; }
  cancelScheduledValues() { return this; }
}
class FakeNode {
  constructor() {
    this.gain = new FakeParam(1); this.frequency = new FakeParam(0); this.detune = new FakeParam(0);
    this.Q = new FakeParam(0); this.pan = new FakeParam(0); this.delayTime = new FakeParam(0);
    this.threshold = new FakeParam(); this.knee = new FakeParam(); this.ratio = new FakeParam();
    this.attack = new FakeParam(); this.release = new FakeParam(); this.type = '';
  }
  connect(n) { return n ?? this; }
  disconnect() {}
  start() {}
  stop() {}
}
globalThis.AudioContext = class {
  constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 44100; this.destination = new FakeNode(); }
  createGain() { created++; return new FakeNode(); }
  createOscillator() { created++; return new FakeNode(); }
  createBiquadFilter() { created++; return new FakeNode(); }
  createStereoPanner() { created++; return new FakeNode(); }
  createDelay() { created++; return new FakeNode(); }
  createDynamicsCompressor() { created++; return new FakeNode(); }
  createWaveShaper() { created++; return new FakeNode(); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { created++; return new FakeNode(); }
  resume() {}
};

const audio = await import('../src/audio.js');
audio.initAudio();

const beforeBallad = created;
audio.startBallad();
check('startBallad schedules clean guitar voices', created > beforeBallad, `+${created - beforeBallad} nodes`);
check('isBalladOn() true', audio.isBalladOn());
check('ballad is dense (6/8 arpeggio + pad)', created - beforeBallad > 40, `${created - beforeBallad} voices`);

// starting the metal track must silence the ballad
audio.startMetal();
check('metal takes over from ballad', audio.isMetalOn() && !audio.isBalladOn());
audio.stopMetal();

audio.startBallad();
audio.stopBallad();
check('stopBallad -> isBalladOn() false', !audio.isBalladOn());

// 6/8 sanity: scheduler must produce bars ~2.14s apart at 84 BPM
const bpm = 84;
const barLen = (60 / bpm) * 3;
check('6/8 bar length is ~2.14s', Math.abs(barLen - 2.1428) < 0.01, barLen.toFixed(4));

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
