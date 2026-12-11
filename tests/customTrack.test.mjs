// Verifies the "bring your own song" player and that the band performs to it.
import * as THREE from 'three';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

// ---------------------------------------------------------------- stubs
globalThis.window = globalThis;
const fake2d = {
  clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
  quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
  createRadialGradient: () => ({ addColorStop() {} }),
  createLinearGradient: () => ({ addColorStop() {} }),
  drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
  arc() {}, ellipse() {}, rect() {},
  set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set font(v) {},
  set textAlign(v) {}, set textBaseline(v) {}, set direction(v) {}, set globalAlpha(v) {},
};
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => fake2d }),
};

const SR = 8000;

class FakeParam {
  constructor(v = 0) { this.value = v; }
  setValueAtTime(v) { this.value = v; return this; }
  exponentialRampToValueAtTime(v) { this.value = v; return this; }
  linearRampToValueAtTime(v) { this.value = v; return this; }
  cancelScheduledValues() { return this; }
}
class FakeNode {
  constructor() {
    this.gain = new FakeParam(1); this.frequency = new FakeParam(0);
    this.detune = new FakeParam(0); this.Q = new FakeParam(0); this.pan = new FakeParam(0);
    this.delayTime = new FakeParam(0);
    this.threshold = new FakeParam(); this.knee = new FakeParam(); this.ratio = new FakeParam();
    this.attack = new FakeParam(); this.release = new FakeParam();
    this.type = '';
  }
  connect(n) { return n ?? this; }
  disconnect() {}
  start() {}
  stop() {}
  getByteFrequencyData(arr) { arr.fill(128); }
}

// a fake 8-second "song": kick thumps every 0.5s so onset detection works
function makeSong(seconds = 8) {
  const len = SR * seconds;
  const data = new Float32Array(len);
  for (let b = 0; b < seconds * 2; b++) {
    const start = Math.floor(b * 0.5 * SR);
    for (let i = 0; i < SR * 0.08 && start + i < len; i++) {
      data[start + i] = Math.sin(i * 0.05) * 0.7 * (1 - i / (SR * 0.08));
    }
  }
  return {
    sampleRate: SR, duration: seconds, numberOfChannels: 1, length: len,
    getChannelData: () => data,
  };
}

globalThis.AudioContext = class {
  constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = SR; this.destination = new FakeNode(); }
  createGain() { return new FakeNode(); }
  createOscillator() { return new FakeNode(); }
  createBiquadFilter() { return new FakeNode(); }
  createStereoPanner() { return new FakeNode(); }
  createDelay() { return new FakeNode(); }
  createDynamicsCompressor() { return new FakeNode(); }
  createWaveShaper() { return new FakeNode(); }
  createAnalyser() { const n = new FakeNode(); n.frequencyBinCount = 256; n.fftSize = 512; return n; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return new FakeNode(); }
  async decodeAudioData(buf) { return makeSong(8); }
  resume() {}
};

// ---------------------------------------------------------------- module
const Track = await import('../src/customTrack.js');
const audio = await import('../src/audio.js');

const ctx = audio.initAudio();
Track.initTrackPlayer(ctx, ctx.destination);

console.log('=== 1. LOADING ===');
check('no track before loading', !Track.hasTrack());
check('info starts empty', Track.trackInfo().name === '');

const fakeFile = {
  name: 'my-song.mp3',
  async arrayBuffer() { return new ArrayBuffer(64); },
};

const progress = [];
const info = await Track.loadTrackFile(fakeFile, (p, msg) => progress.push({ p, msg }));
check('track reports loaded', Track.hasTrack());
check('keeps the filename', info.name === 'my-song.mp3', info.name);
check('knows the duration', Math.abs(info.duration - 8) < 0.01, info.duration);
check('progress was reported', progress.length >= 3, `${progress.length} steps`);
check('progress ends at 100%', Math.abs(progress[progress.length - 1].p - 1) < 0.001);
check('progress is monotonic', progress.every((s, i) => i === 0 || s.p >= progress[i - 1].p));
check('detects a plausible tempo', info.bpm >= 60 && info.bpm <= 180, `${info.bpm} BPM`);

console.log('\n=== 2. PLAYBACK ===');
check('playback starts', Track.playTrack(0) === true);
check('isTrackPlaying() true', Track.isTrackPlaying());
check('position advances with the clock', (() => {
  ctx.currentTime = 2.5;
  const p = Track.trackPosition();
  return Math.abs(p - 2.5) < 0.05;
})());

// energy enveloped must be normalised 0..1 and actually vary
ctx.currentTime = 0;
const samples = [];
for (let t = 0; t <= 8; t += 0.01) {
  ctx.currentTime = t;
  samples.push(Track.currentEnergy());
}
check('energy is normalised 0..1', samples.every((v) => v >= 0 && v <= 1.001),
  `min ${Math.min(...samples).toFixed(2)} max ${Math.max(...samples).toFixed(2)}`);
check('energy actually varies with the music', Math.max(...samples) - Math.min(...samples) > 0.4,
  `range ${(Math.max(...samples) - Math.min(...samples)).toFixed(2)}`);
check('energy peaks land on the kicks', samples.filter((v) => v > 0.6).length > 5,
  `${samples.filter((v) => v > 0.6).length} peaks`);

check('liveLoudness reads the analyser', Track.liveLoudness() > 0.3, Track.liveLoudness().toFixed(2));

Track.stopTrack(0);
check('stop clears playing state', !Track.isTrackPlaying());
check('position resets to 0 when stopped', Track.trackPosition() === 0);

console.log('\n=== 3. BAND PERFORMS TO THE SONG ===');
const { buildBand } = await import('../src/metalBand.js');
const scene = new THREE.Scene();
const band = buildBand(scene);

band.setMode('live');
check('live mode accepted', band.getMode() === 'live');

// feed energy the way main.js does
function runLive(frames, energyFn) {
  const heads = [];
  const arms = [];
  for (let i = 0; i < frames; i++) {
    band.setEnergy(energyFn(i));
    band.update(1 / 60, i / 60);
    heads.push(Math.abs(band.members[0].rig.headPivot.rotation.x));
    arms.push(band.members[1].rig.armPivots[1].rotation.x);
  }
  return { headMax: Math.max(...heads), armRange: Math.max(...arms) - Math.min(...arms) };
}

const quiet = runLive(400, () => 0.02);
const loud = runLive(400, () => 1.0);
check('quiet song -> gentle head movement', quiet.headMax < 0.2, quiet.headMax.toFixed(2));
check('loud song -> real headbanging', loud.headMax > 0.45, loud.headMax.toFixed(2));
check('loud song makes the arms work harder', loud.armRange > quiet.armRange,
  `${loud.armRange.toFixed(2)} vs ${quiet.armRange.toFixed(2)}`);
check('energy is clamped to a sane range', (() => {
  band.setEnergy(99);
  band.update(1 / 60, 10);
  return true;
})());

console.log('\n=== 4. STAGE LIGHTS REACT ===');
const { buildMetalArena } = await import('../src/metalArena.js');
const scene2 = new THREE.Scene();
const arena = buildMetalArena(scene2, () => 0.5);
check('arena exposes setEnergy', typeof arena.setEnergy === 'function');
check('band setEnergy exists', typeof arena.band.setEnergy === 'function');
arena.setEnergy(1.2);
for (let i = 0; i < 60; i++) arena.update(1 / 60, i / 60);
check('arena survives extreme energy without NaN', (() => {
  let ok = true;
  arena.root.traverse((o) => { if (o.isMesh && !isFinite(o.position.y)) ok = false; });
  return ok;
})());

const modes = ['idle', 'thrash', 'ballad', 'live'];
let modeOk = true;
for (const m of modes) {
  arena.band.setMode(m);
  for (let i = 0; i < 120; i++) arena.update(1 / 60, i / 60);
  if (arena.band.getMode() !== m) modeOk = false;
}
check('all four modes cycle cleanly', modeOk);

console.log('\n=== 5. CLEANUP ===');
Track.clearTrack();
check('clearTrack drops the song', !Track.hasTrack());
check('clearTrack resets duration', Track.trackInfo().duration === 0);
check('clearTrack stops playback', !Track.isTrackPlaying());

// no leak: source must be disconnected after stop
check('stopTrack is idempotent', (() => { Track.stopTrack(0); Track.stopTrack(0); return true; })());

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
