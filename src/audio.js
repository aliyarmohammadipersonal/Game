// ---------------------------------------------------------------
//  Rich procedural music engine — no audio files needed.
//  A full chiptune-pop arrangement: melody, bass, pad chords,
//  kick/snare/hat drums, arpeggios. Runs on the Web Audio clock so
//  it stays perfectly in time.
// ---------------------------------------------------------------
let ctx = null;
let master = null;
let musicBus = null;
let sfxBus = null;
let reverb = null;
let musicOn = false;
let schedulerId = null;

// ---------------------------------------------------------------- setup
export function initAudio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();

  master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(ctx.destination);

  // gentle master limiter so the mix never clips
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 8;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;
  comp.connect(master);

  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.9;
  sfxBus.connect(comp);

  musicBus = ctx.createGain();
  musicBus.gain.value = 0.0; // faded in by startMusic()
  musicBus.connect(comp);

  // simple algorithmic reverb (feedback delay network) for lushness
  reverb = ctx.createGain();
  reverb.gain.value = 0.32;
  const delay1 = ctx.createDelay(1.0);
  delay1.delayTime.value = 0.19;
  const delay2 = ctx.createDelay(1.0);
  delay2.delayTime.value = 0.31;
  const fb1 = ctx.createGain();
  fb1.gain.value = 0.42;
  const fb2 = ctx.createGain();
  fb2.gain.value = 0.36;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2600;

  reverb.connect(tone);
  tone.connect(delay1);
  tone.connect(delay2);
  delay1.connect(fb1);
  fb1.connect(delay2);
  delay2.connect(fb2);
  fb2.connect(delay1);
  delay1.connect(reverb);
  delay2.connect(reverb);
  reverb.connect(musicBus);

  return ctx;
}

export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

const now = () => ctx.currentTime;

// ---------------------------------------------------------------- voices
function voice({
  freq,
  start,
  dur,
  type = 'sine',
  gain = 0.2,
  attack = 0.008,
  release = 0.12,
  detune = 0,
  pan = 0,
  send = 0,
  slideTo = null,
}) {
  if (!ctx) return;
  const t0 = start ?? now();
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t0 + dur);
  if (detune) osc.detune.value = detune;

  const peak = Math.max(gain, 0.0002);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.setValueAtTime(peak, t0 + Math.max(dur - release, attack + 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  let out = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    out.connect(p);
    out = p;
  }
  osc.connect(g);
  out.connect(sfxBus);
  if (send > 0 && reverb) {
    const s = ctx.createGain();
    s.gain.value = send;
    out.connect(s);
    s.connect(reverb);
  }
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({
  start,
  dur = 0.15,
  gain = 0.15,
  type = 'bandpass',
  freq = 1200,
  q = 1,
  pan = 0,
  send = 0,
  decay = true,
}) {
  if (!ctx) return;
  const t0 = start ?? now();
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = decay ? 1 - i / len : 1;
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  src.connect(f);
  f.connect(g);
  let out = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    out.connect(p);
    out = p;
  }
  out.connect(sfxBus);
  if (send > 0 && reverb) {
    const s = ctx.createGain();
    s.gain.value = send;
    out.connect(s);
    s.connect(reverb);
  }
  src.start(t0);
}

// ---------------------------------------------------------------- sfx
export const SFX = {
  step() {
    noise({ dur: 0.07, gain: 0.05, type: 'lowpass', freq: 500 + Math.random() * 200, q: 0.7 });
  },
  jump() {
    if (!ctx) return;
    voice({ freq: 340, slideTo: 760, dur: 0.2, type: 'triangle', gain: 0.13, send: 0.1 });
    noise({ dur: 0.08, gain: 0.04, type: 'highpass', freq: 1800 });
  },
  land() {
    noise({ dur: 0.14, gain: 0.1, type: 'lowpass', freq: 240, q: 0.8 });
  },
  pop() {
    if (!ctx) return;
    voice({ freq: 720, slideTo: 1450, dur: 0.11, type: 'sine', gain: 0.16, send: 0.25 });
    voice({ freq: 1080, dur: 0.09, type: 'sine', gain: 0.07 });
  },
  collect() {
    if (!ctx) return;
    const t = now();
    // sparkly ascending arpeggio
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => {
      voice({ freq: f, start: t + i * 0.055, dur: 0.34, type: 'triangle', gain: 0.13, send: 0.35 });
    });
    voice({ freq: 2637, start: t + 0.22, dur: 0.5, type: 'sine', gain: 0.05, send: 0.5 });
  },
  sparkle() {
    if (!ctx) return;
    const t = now();
    [1174, 1480, 1975, 2637].forEach((f, i) => {
      voice({ freq: f, start: t + i * 0.07, dur: 0.6, type: 'sine', gain: 0.055, send: 0.6 });
    });
  },
  chime() {
    if (!ctx) return;
    const t = now();
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      voice({ freq: f, start: t + i * 0.1, dur: 1.3, type: 'sine', gain: 0.08, send: 0.55, pan: (i - 2) * 0.2 });
    });
  },
  fanfare() {
    if (!ctx) return;
    const t = now();
    const seq = [
      [523.25, 0.16], [659.25, 0.16], [783.99, 0.16], [1046.5, 0.5],
      [880.0, 0.14], [1046.5, 0.14], [1318.5, 0.9],
    ];
    let at = 0;
    seq.forEach(([f, d]) => {
      voice({ freq: f, start: t + at, dur: d + 0.2, type: 'triangle', gain: 0.15, send: 0.35 });
      voice({ freq: f / 2, start: t + at, dur: d + 0.2, type: 'sine', gain: 0.07 });
      at += d;
    });
    // shimmer on top
    [2093, 2637, 3136].forEach((f, i) =>
      voice({ freq: f, start: t + at + i * 0.05, dur: 1.2, type: 'sine', gain: 0.05, send: 0.7 })
    );
  },
  candle() {
    noise({ dur: 0.35, gain: 0.16, type: 'bandpass', freq: 700, q: 0.5 });
    voice({ freq: 230, slideTo: 80, dur: 0.26, type: 'sine', gain: 0.1 });
    voice({ freq: 1240, dur: 0.7, type: 'sine', gain: 0.05, send: 0.6 });
  },
  ui() {
    voice({ freq: 880, dur: 0.07, type: 'sine', gain: 0.07 });
  },
};

// ---------------------------------------------------------------- music
// A warm, bouncy birthday-pop loop in C major.
const BPM = 104;
const BEAT = 60 / BPM;          // seconds per beat
const BAR = BEAT * 4;
const STEP = BEAT / 4;          // 16th note

const N = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, E6: 1318.5, G6: 1568.0,
};

// I – V – vi – IV  (the "happy" pop progression), 4 bars
const CHORDS = [
  { root: 'C3', notes: ['C4', 'E4', 'G4'], arp: ['C5', 'E5', 'G5', 'E5'] },
  { root: 'G3', notes: ['B3', 'D4', 'G4'], arp: ['D5', 'G5', 'B5', 'G5'] },
  { root: 'A3', notes: ['C4', 'E4', 'A4'], arp: ['E5', 'A5', 'C6', 'A5'] },
  { root: 'F3', notes: ['A3', 'C4', 'F4'], arp: ['C5', 'F5', 'A5', 'F5'] },
];

// 8 bars of melody. null = rest, the number is beats held.
const MELODY = [
  // bar 1
  [['E5', 0.75], ['E5', 0.25], ['G5', 1], ['E5', 0.5], ['C5', 0.5], ['D5', 1]],
  // bar 2
  [['D5', 0.75], ['D5', 0.25], ['G5', 1], ['D5', 0.5], ['B4', 0.5], ['G4', 1]],
  // bar 3
  [['E5', 0.75], ['E5', 0.25], ['A5', 1], ['G5', 0.5], ['E5', 0.5], ['C5', 1]],
  // bar 4
  [['F5', 1], ['E5', 0.5], ['D5', 0.5], ['C5', 2]],
  // bar 5 (lift)
  [['G5', 0.75], ['A5', 0.25], ['G5', 0.5], ['E5', 0.5], ['C5', 1], ['D5', 1]],
  // bar 6
  [['E5', 0.75], ['F5', 0.25], ['E5', 0.5], ['D5', 0.5], ['B4', 2]],
  // bar 7
  [['C5', 0.5], ['E5', 0.5], ['G5', 0.5], ['A5', 0.5], ['G5', 1], ['E5', 1]],
  // bar 8
  [['D5', 1], ['E5', 0.5], ['D5', 0.5], ['C5', 2]],
];

const hat = (t, gain = 0.03, open = false) =>
  noise({ start: t, dur: open ? 0.16 : 0.045, gain, type: 'highpass', freq: 7000, pan: (Math.random() - 0.5) * 0.5 });

const kick = (t) => {
  voice({ freq: 120, slideTo: 46, start: t, dur: 0.2, type: 'sine', gain: 0.34 });
  noise({ start: t, dur: 0.03, gain: 0.06, type: 'lowpass', freq: 900 });
};

const snare = (t) => {
  noise({ start: t, dur: 0.14, gain: 0.13, type: 'bandpass', freq: 1900, q: 0.8 });
  voice({ freq: 190, slideTo: 120, start: t, dur: 0.1, type: 'triangle', gain: 0.06 });
};

function scheduleBar(bar, t0) {
  const chord = CHORDS[bar % 4];

  // ---- pads: sustained triad, very soft, wide ----
  chord.notes.forEach((n, i) => {
    voice({
      freq: N[n] * 0.5,
      start: t0,
      dur: BAR * 0.96,
      type: 'sine',
      gain: 0.035,
      attack: 0.35,
      release: 0.5,
      detune: (i - 1) * 7,
      pan: (i - 1) * 0.4,
      send: 0.5,
    });
  });

  // ---- bass: root on 1 and 3, octave bounce ----
  voice({ freq: N[chord.root], start: t0, dur: BEAT * 0.9, type: 'triangle', gain: 0.17 });
  voice({ freq: N[chord.root], start: t0 + BEAT * 2, dur: BEAT * 0.9, type: 'triangle', gain: 0.15 });
  voice({ freq: N[chord.root] * 2, start: t0 + BEAT * 3.5, dur: BEAT * 0.4, type: 'triangle', gain: 0.1 });

  // ---- drums ----
  kick(t0);
  kick(t0 + BEAT * 2);
  kick(t0 + BEAT * 2.5);
  snare(t0 + BEAT);
  snare(t0 + BEAT * 3);
  for (let s = 0; s < 16; s++) {
    const tt = t0 + s * STEP;
    if (s % 4 === 2) hat(tt, 0.035, true);      // open hat on the off-beat
    else hat(tt, s % 2 === 0 ? 0.028 : 0.018);  // 16th hats
  }

  // ---- arpeggio: sparkly, panned, every other 16th ----
  for (let s = 0; s < 8; s++) {
    const n = chord.arp[s % chord.arp.length];
    voice({
      freq: N[n],
      start: t0 + s * (STEP * 2),
      dur: STEP * 1.6,
      type: 'triangle',
      gain: 0.028,
      pan: s % 2 ? 0.45 : -0.45,
      send: 0.6,
    });
  }

  // ---- melody ----
  const phrase = MELODY[bar % MELODY.length];
  let cursor = 0;
  for (const [note, beats] of phrase) {
    voice({
      freq: N[note],
      start: t0 + cursor * BEAT,
      dur: Math.max(beats * BEAT * 0.92, 0.1),
      type: 'squareWave' === 'x' ? 'square' : 'triangle',
      gain: 0.085,
      attack: 0.012,
      release: 0.1,
      send: 0.28,
    });
    // soft octave doubling for body
    voice({
      freq: N[note] * 2,
      start: t0 + cursor * BEAT,
      dur: Math.max(beats * BEAT * 0.7, 0.08),
      type: 'sine',
      gain: 0.025,
      send: 0.4,
    });
    cursor += beats;
  }
}

// ---------------------------------------------------------------- scheduler
let nextBarTime = 0;
let barIndex = 0;
const LOOKAHEAD = 0.35; // seconds

function scheduler() {
  if (!ctx || !musicOn) return;
  while (nextBarTime < ctx.currentTime + LOOKAHEAD + BAR) {
    scheduleBar(barIndex, nextBarTime);
    barIndex++;
    nextBarTime += BAR;
  }
}

export function startMusic() {
  if (!ctx || musicOn) return;
  musicOn = true;
  musicBus.gain.cancelScheduledValues(now());
  musicBus.gain.setValueAtTime(musicBus.gain.value, now());
  musicBus.gain.linearRampToValueAtTime(0.42, now() + 1.6);

  nextBarTime = now() + 0.15;
  barIndex = 0;
  scheduler();
  schedulerId = setInterval(scheduler, 120);
}

export function stopMusic() {
  if (!ctx || !musicOn) return;
  musicOn = false;
  clearInterval(schedulerId);
  schedulerId = null;
  musicBus.gain.cancelScheduledValues(now());
  musicBus.gain.setValueAtTime(musicBus.gain.value, now());
  musicBus.gain.linearRampToValueAtTime(0.0001, now() + 0.7);
}

export function setMusicEnabled(on) {
  initAudio();
  if (on) startMusic();
  else stopMusic();
}

export const isMusicOn = () => musicOn;

// ---------------------------------------------------------------- ambience
let ambienceStarted = false;
let birdTimer = null;

export function startAmbience() {
  if (!ctx || ambienceStarted) return;
  ambienceStarted = true;

  const chirp = () => {
    if (!ctx) return;
    const base = 2100 + Math.random() * 1400;
    const n = 2 + Math.floor(Math.random() * 3);
    const t = now();
    for (let i = 0; i < n; i++) {
      voice({
        freq: base,
        slideTo: base * (0.75 + Math.random() * 0.6),
        start: t + i * 0.1,
        dur: 0.09,
        type: 'sine',
        gain: 0.03,
        pan: (Math.random() - 0.5) * 1.2,
        send: 0.5,
      });
    }
    birdTimer = setTimeout(chirp, 3000 + Math.random() * 6500);
  };
  birdTimer = setTimeout(chirp, 2200);
}

export function stopAmbience() {
  clearTimeout(birdTimer);
  birdTimer = null;
  ambienceStarted = false;
}
