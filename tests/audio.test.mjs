// Verifies the music engine builds a real arrangement and schedules it.
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null }) };
globalThis.window = globalThis;

let scheduled = [];
let created = 0;

// A recording fake AudioContext
class FakeParam {
  constructor(v = 0) { this.value = v; this.events = []; }
  setValueAtTime(v, t) { this.events.push(['set', v, t]); this.value = v; return this; }
  exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); return this; }
  linearRampToValueAtTime(v, t) { this.events.push(['lin', v, t]); return this; }
  setTargetAtTime(v, t, tc) { this.events.push(['target', v, t, tc]); this.value = v; return this; }
  cancelScheduledValues(t) { return this; }
}
class FakeNode {
  constructor() { this.gain = new FakeParam(1); this.frequency = new FakeParam(0); this.detune = new FakeParam(0); this.Q = new FakeParam(0); this.pan = new FakeParam(0); this.delayTime = new FakeParam(0); this.threshold = new FakeParam(); this.knee = new FakeParam(); this.ratio = new FakeParam(); this.attack = new FakeParam(); this.release = new FakeParam(); this.type = ''; }
  connect() { return this; }
  disconnect() { return this; }
  start(t) { this._start = t; }
  stop(t) { this._stop = t; }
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
  resume() { this.state = 'running'; }
};

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

const audio = await import('../src/audio.js');
audio.initAudio();
check('audio context created', created > 0, `${created} nodes`);

const before = created;
audio.startMusic();
check('startMusic schedules voices', created > before, `+${created - before} nodes`);
check('isMusicOn() true', audio.isMusicOn());

// Advance the clock and let the interval scheduler top up the queue
audio.startMusic();  // idempotent
const baseTime = created;
const ctxRef = audio.initAudio();
ctxRef.currentTime = 3.0;
await new Promise((r) => setTimeout(r, 300));
check('scheduler keeps filling the look-ahead window', created > baseTime, `+${created - baseTime} nodes`);

audio.stopMusic();
check('stopMusic -> isMusicOn() false', !audio.isMusicOn());

// --- metal mode ---
const beforeMetal = created;
audio.startMetal();
check('startMetal schedules a riff', created > beforeMetal, `+${created - beforeMetal} nodes`);
check('isMetalOn() true', audio.isMetalOn());
audio.startMetal();     // idempotent
audio.stopMetal();
check('stopMetal -> isMetalOn() false', !audio.isMetalOn());
// riff must be dense: a 4-bar phrase should create many voices
const beforeBars = created;
audio.startMetal();
check('metal riff is dense (>60 voices)', created - beforeBars > 60, `${created - beforeBars} voices`);
audio.stopMetal();

// SFX should never throw
for (const k of Object.keys(audio.SFX)) {
  let threw = false;
  try { audio.SFX[k](); } catch (e) { threw = true; }
  check(`SFX.${k}() is safe`, !threw);
}

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
