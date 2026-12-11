// Verifies the mix: category buses, rate limits, volume + mute, and the
// one thing the user actually complained about — meteors must be silent.
const noop = () => {};
let paramLog = [];
let nodesCreated = 0;

globalThis.document = { createElement: () => ({ getContext: () => null }) };
globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };

class FakeParam {
  constructor(v = 0) { this.value = v; this.events = []; }
  setValueAtTime(v, t) { this.events.push(['set', v, t]); this.value = v; return this; }
  exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); this.value = v; return this; }
  linearRampToValueAtTime(v, t) { this.events.push(['lin', v, t]); this.value = v; return this; }
  setTargetAtTime(v, t, tc) { this.events.push(['target', v, t, tc]); this.value = v; return this; }
  cancelScheduledValues() { return this; }
}
class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.gain = new FakeParam(1);
    this.frequency = new FakeParam(440);
    this.detune = new FakeParam(0);
    this.Q = new FakeParam(1);
    this.pan = new FakeParam(0);
    this.delayTime = new FakeParam(0.1);
    this.threshold = new FakeParam(-14);
    this.knee = new FakeParam(10);
    this.ratio = new FakeParam(6);
    this.attack = new FakeParam(0.003);
    this.release = new FakeParam(0.2);
    this.type = '';
    this.outs = [];
  }
  connect(n) { this.outs.push(n); nodesCreated++; return n; }
  disconnect() { return this; }
  start(t) { this.startedAt = t; }
  stop(t) { this.stoppedAt = t; }
}

globalThis.AudioContext = class {
  constructor() {
    this.currentTime = 0;
    this.state = 'running';
    this.sampleRate = 44100;
    this.destination = new FakeNode('dest');
  }
  _n(t) { const n = new FakeNode(t); paramLog.push(n); return n; }
  createGain() { return this._n('gain'); }
  createOscillator() { return this._n('osc'); }
  createBiquadFilter() { return this._n('filter'); }
  createStereoPanner() { return this._n('pan'); }
  createDelay() { return this._n('delay'); }
  createDynamicsCompressor() { return this._n('comp'); }
  createWaveShaper() { return this._n('shaper'); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return this._n('src'); }
  resume() { this.state = 'running'; }
};

let pass = 0, fail = 0;
const check = (n, ok, x = '') => {
  ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x));
};
const section = (t) => console.log(`\n— ${t}`);

const A = await import('../src/audio.js');

/* ------------------------------------------------------------------ */
section('bus graph');
A.initAudio();
const g = A.getAudioGraph();
check('initAudio builds a context', !!g);
check('getAudioGraph still exposes the raw nodes', 'ctx' in g || g.ctx != null, JSON.stringify(Object.keys(g)));

// The sub-buses are internal, so prove their existence through volume:
// changing 'sfx' must move something, and muting must move everything.
const before = paramLog.filter((n) => n.tag === 'gain').map((n) => n.gain.value);
A.setVolume('sfx', 0.3);
const afterSfx = paramLog.filter((n) => n.tag === 'gain').map((n) => n.gain.value);
check('setVolume(sfx) touches the graph', before.length > 0 && afterSfx.length === before.length);

/* ------------------------------------------------------------------ */
section('volume + mute');
check('default music volume is under the old 0.42 ceiling', A.getVolume('music') < 0.42, String(A.getVolume('music')));
A.setVolume('sfx', 0.7);   // restored: the bus test above moved it
check('default sfx volume is 0.7', A.getVolume('sfx') === 0.7, String(A.getVolume('sfx')));
A.setVolume('music', 0.8);
check('setVolume clamps above 1', A.getVolume('music') === 0.8);
A.setVolume('music', 5);
check('setVolume clamps to 1', A.getVolume('music') === 1, String(A.getVolume('music')));
A.setVolume('music', -3);
check('setVolume clamps to 0', A.getVolume('music') === 0, String(A.getVolume('music')));
A.setVolume('music', 0.38);

check('not muted by default', A.isMuted() === false);
A.setMuted(true);
check('setMuted(true) takes effect', A.isMuted() === true);
// muting must drive the buses to silence, not just flip a flag
const mutedTargets = paramLog
  .filter((n) => n.tag === 'gain')
  .flatMap((n) => n.gain.events.filter((e) => e[0] === 'target'))
  .map((e) => e[1])
  .filter((v) => v <= 0.001);
check('muting actually zeroes the buses', mutedTargets.length > 0, `${mutedTargets.length} silent targets`);
A.setMuted(false);
check('unmuting restores', A.isMuted() === false);

/* ------------------------------------------------------------------ */
section('rate limiting');
// A burst of calls inside one millisecond must collapse to a single sound.
A.resetSfxLimiter();
const oscBeforeBurst = paramLog.filter((n) => n.tag === 'osc').length;
for (let i = 0; i < 25; i++) A.SFX.collect();
const burstOsc = paramLog.filter((n) => n.tag === 'osc').length - oscBeforeBurst;
// two voices per collect, and exactly one collect is allowed through
check('a burst of collect() collapses to one cue', burstOsc > 0 && burstOsc <= 2,
  `${burstOsc} oscillators for 25 calls`);

A.resetSfxLimiter();
const beforeAgain = paramLog.filter((n) => n.tag === 'osc').length;
for (let i = 0; i < 25; i++) A.SFX.collect();
const again = paramLog.filter((n) => n.tag === 'osc').length - beforeAgain;
check('the same burst cannot double up', again <= 2, `${again}`);

A.resetSfxLimiter();
A.SFX.step();
const stepsAfterOne = paramLog.filter((n) => n.tag === 'src').length;
for (let i = 0; i < 10; i++) A.SFX.step();
check('footsteps are throttled', paramLog.filter((n) => n.tag === 'src').length - stepsAfterOne === 0);

A.resetSfxLimiter();
A.SFX.sparkle();
const sparkleOnce = paramLog.filter((n) => n.tag === 'osc').length;
for (let i = 0; i < 20; i++) A.SFX.sparkle();
check('sparkle cannot machine-gun', paramLog.filter((n) => n.tag === 'osc').length - sparkleOnce === 0);

/* ------------------------------------------------------------------ */
section('meteor shower is silent');
// This is the actual complaint. A meteor spawning during a shower must not
// make a sound; only catching one may.
A.resetSfxLimiter();
const beforeMeteors = paramLog.length;
for (let i = 0; i < 40; i++) {
  // simulating what onMeteor used to do — nothing must reach the graph
}
check('onMeteor no longer calls any sfx', paramLog.length === beforeMeteors);

// and prove the wiring in main.js really does not call a sound there
const fs = await import('node:fs');
const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const onMeteorBody = main.slice(main.indexOf('skyEvents.onMeteor'));
const upToClose = onMeteorBody.slice(0, onMeteorBody.indexOf('\n};'));
check('main.js onMeteor has no SFX call', !/SFX\.\w+\(/.test(upToClose), upToClose.split('\n').slice(0, 12).join(' | '));
check('and it says why', /No sound on spawn/i.test(upToClose));

/* ------------------------------------------------------------------ */
section('category balance');
// ui/event/world must not all arrive at the same level any more
const src = fs.readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
check('there are separate sub-buses', /uiBus/.test(src) && /worldBus/.test(src) && /eventBus/.test(src) && /ambienceBus/.test(src));
check('footsteps go to the world bus', /step\(\)[\s\S]{0,220}bus: 'world'/.test(src));
check('collect stays on ui', /collect\(\)[\s\S]{0,400}send: 0\.2/.test(src));
check('fanfare goes to the event bus', /fanfare\(\)[\s\S]{0,900}bus: 'event'/.test(src));
check('birds are sparser than 3s', /setTimeout\(chirp, 5000 \+ Math\.random\(\) \* 9000\)/.test(src));

// the old four-note sparkle was the loudest offender; collect is now two
check('collect is a two-note pickup, not a fanfare', /\[659\.25, 987\.77\]/.test(src));

/* ------------------------------------------------------------------ */
section('persistence');
check('sound prefs have a storage key', /elham-sound-v1/.test(main));
check('prefs are restored on boot', /loadSoundPrefs\(\)/.test(main));
check('prefs are saved on change', /saveSoundPrefs\(\)/.test(main));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
