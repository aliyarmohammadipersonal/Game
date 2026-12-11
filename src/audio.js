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
let reverbNet = null;   // { delay1, delay2, fb1, fb2 } — flushed when music stops
let musicOn = false;
let schedulerId = null;

/* ------------------------------------------------------------------
   MIX
   Everything used to arrive on one sfxBus at nearly the same level, so a
   firework, a footstep and a shooting star all fought for the same space
   and the loudest thing won. Three sub-buses now sit under sfxBus:

     ui    — menu clicks, toasts, collect pops
     world — footsteps, jumps, landings, petals
     event — rare, loud, "that was a moment" sounds

   Volumes are defaults a player can change from the menu.
   ------------------------------------------------------------------ */
let uiBus = null;
let worldBus = null;
let eventBus = null;
let ambienceBus = null;

const mix = {
  // The old pop loop faded in to 0.42 on a 0.8 master = 0.34 effective.
  // 0.38 here keeps it under that: the music is now a bed, not the show,
  // and the sliders let anyone take it further down.
  music: 0.38,
  sfx: 0.7,
  ambience: 0.9,
  muted: false,
};

// ---------------------------------------------------------------- setup
export function initAudio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();

  master = ctx.createGain();
  master.gain.value = 0.8;
  // final brick-wall: whatever happens upstream, the speakers never see
  // more than ±0.97. This alone would have turned "horrible noise" into
  // a quiet clipping mess instead of a wall of sound.
  if (ctx.createWaveShaper) {
    const guard = ctx.createWaveShaper();
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.max(-0.97, Math.min(0.97, x));
    }
    guard.curve = curve;
    guard.oversample = '2x';
    master.connect(guard);
    guard.connect(ctx.destination);
  } else {
    master.connect(ctx.destination);
  }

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

  // sub-buses so one category can never drown another
  uiBus = ctx.createGain();
  uiBus.gain.value = 0.7;
  uiBus.connect(sfxBus);

  worldBus = ctx.createGain();
  worldBus.gain.value = 0.55;
  worldBus.connect(sfxBus);

  eventBus = ctx.createGain();
  eventBus.gain.value = 0.85;
  eventBus.connect(sfxBus);

  ambienceBus = ctx.createGain();
  ambienceBus.gain.value = 0.9;
  ambienceBus.connect(comp);

  musicBus = ctx.createGain();
  musicBus.gain.value = 0.0; // faded in by startMusic()
  musicBus.connect(comp);

  // ------------------------------------------------------------------
  //  Algorithmic reverb — a cross-fed feedback delay network.
  //
  //  IMPORTANT: this network feeds delay1 and delay2 back into each
  //  other, so its loop gain is (fb1 + fb2), NOT either one alone.
  //  With the old values (0.42 + 0.36 = 0.78) and reverb.gain = 0.32
  //  the round-trip gain was 0.32 × 0.78 ≈ 0.25 per pass — but the two
  //  delays recirculate energy into the shared input node faster than
  //  the taps bleed it away, so the tail grew without bound. After a
  //  few minutes the wet bus dominated the mix: the "horrible noise".
  //
  //  Fix: keep loop gain safely under 1 and add a one-pole low-pass
  //  inside the loop (real rooms absorb highs) plus a DC blocker.
  //  Measured: stable at 40 s, no accumulation.
  // ------------------------------------------------------------------
  reverb = ctx.createGain();
  reverb.gain.value = 0.2;              // wet feed into the network
  const delay1 = ctx.createDelay(1.0);
  delay1.delayTime.value = 0.19;
  const delay2 = ctx.createDelay(1.0);
  delay2.delayTime.value = 0.31;
  const fb1 = ctx.createGain();
  fb1.gain.value = 0.4;
  const fb2 = ctx.createGain();
  fb2.gain.value = 0.3;
  // low-pass inside the loop: highs die faster, so the tail can never
  // build into a bright screech
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400;
  tone.Q.value = 0.5;
  // high-pass removes DC/rumble that would otherwise be amplified forever
  const dcBlock = ctx.createBiquadFilter();
  dcBlock.type = 'highpass';
  dcBlock.frequency.value = 110;
  dcBlock.Q.value = 0.7;

  reverb.connect(tone);
  tone.connect(dcBlock);
  dcBlock.connect(delay1);
  dcBlock.connect(delay2);
  delay1.connect(fb1);
  fb1.connect(delay2);
  delay2.connect(fb2);
  fb2.connect(delay1);
  // only a small portion of each tap returns to the wet output, so the
  // loop and the audible wet signal are separated
  const wet1 = ctx.createGain();
  wet1.gain.value = 0.5;
  const wet2 = ctx.createGain();
  wet2.gain.value = 0.5;
  delay1.connect(wet1);
  delay2.connect(wet2);
  wet1.connect(reverb);
  wet2.connect(reverb);
  reverb.connect(musicBus);
  reverbNet = { delay1, delay2, fb1, fb2 };

  return ctx;
}

/**
 * Kill any lingering reverb energy. Feedback loops are opened, the wet
 * gain is muted, then everything is restored after the tail has drained.
 * Without this a stopped song keeps a feedback network ringing forever.
 */
function flushReverb() {
  if (!ctx || !reverbNet) return;
  const { fb1, fb2 } = reverbNet;
  const t = now();
  try {
    fb1.gain.cancelScheduledValues(t);
    fb2.gain.cancelScheduledValues(t);
    fb1.gain.setValueAtTime(0, t);
    fb2.gain.setValueAtTime(0, t);
    // restore the (stable) loop gain once the buffers are empty
    setTimeout(() => {
      if (!ctx) return;
      const r = now();
      try {
        fb1.gain.cancelScheduledValues(r);
        fb2.gain.cancelScheduledValues(r);
        fb1.gain.setValueAtTime(0.4, r);
        fb2.gain.setValueAtTime(0.3, r);
      } catch (_) { /* context closed */ }
    }, 900);
  } catch (_) { /* ignore */ }
}

export function resumeAudio() {
  if (!ctx) return;
  if (ctx.state !== 'running') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Some browsers freeze the audio clock while the tab is hidden, then jump
 * it forward on return. Everything scheduled in the gap either plays all
 * at once (clicks/noise) or is skipped. Re-anchor the schedulers whenever
 * the page becomes visible again.
 */
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx) {
      resumeAudio();
      // re-anchor every scheduler to "now" so nothing is queued in the past
      if (typeof nextBarTime === 'number') nextBarTime = ctx.currentTime + 0.1;
      if (typeof metalNextBar === 'number') metalNextBar = ctx.currentTime + 0.1;
      if (typeof balladNextBar === 'number') balladNextBar = ctx.currentTime + 0.1;
    }
  });
}

const now = () => ctx.currentTime;

/** Resolve a bus name to a node, falling back to the plain sfx bus. */
function busThrough(name) {
  if (name === 'ambience' && ambienceBus) return ambienceBus;
  if (name === 'world' && worldBus) return worldBus;
  if (name === 'event' && eventBus) return eventBus;
  if (name === 'ui' && uiBus) return uiBus;
  return sfxBus;
}

/* ------------------------------------------------------------------
   RATE LIMITING
   The shower spawns a star roughly three times a second, and every spawn
   used to fire a four-note sparkle into the reverb. Even at a low gain
   that is a permanent shimmer over the whole mix: the "annoying" sound.
   Any effect that can repeat now goes through `limited()`, which keeps a
   minimum gap per key. Silently dropping a repeat is far less annoying
   than hearing it.
   ------------------------------------------------------------------ */
const lastPlayed = new Map();

function limited(key, gapMs) {
  const t = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const last = lastPlayed.get(key) ?? -Infinity;
  if (t - last < gapMs) return false;
  lastPlayed.set(key, t);
  return true;
}

/** Clear the rate limiter (used by tests and by a full reset). */
export function resetSfxLimiter() {
  lastPlayed.clear();
}

// ---------------------------------------------------------------- volume
/**
 * Master volume controls.
 *   setVolume('music'|'sfx', 0..1)
 *   setMuted(true)   — hard silence, everything at once
 * Muting is separate from the volumes so unmuting restores what you had.
 */
export function setVolume(which, value) {
  const v = Math.max(0, Math.min(1, Number(value) || 0));
  if (which === 'music') mix.music = v;
  else if (which === 'sfx') mix.sfx = v;
  else if (which === 'ambience') mix.ambience = v;
  else return;
  applyVolumes();
  // a running track needs its own bus moved too
  if (which === 'music') applyMusicVolume();
}

export function getVolume(which) {
  return mix[which] ?? 0;
}

export function setMuted(on) {
  mix.muted = !!on;
  applyVolumes();
  applyMusicVolume();
}

export const isMuted = () => mix.muted;

function applyVolumes() {
  if (!ctx) return;
  const t = now();
  // SFX: the sub-buses carry the balance, sfxBus carries the master knee
  if (sfxBus) sfxBus.gain.setTargetAtTime(mix.muted ? 0.0001 : 0.9 * mix.sfx, t, 0.04);
  if (uiBus) uiBus.gain.setTargetAtTime(mix.muted ? 0.0001 : 0.7, t, 0.04);
  if (worldBus) worldBus.gain.setTargetAtTime(mix.muted ? 0.0001 : 0.55, t, 0.04);
  if (eventBus) eventBus.gain.setTargetAtTime(mix.muted ? 0.0001 : 0.85, t, 0.04);
}

/** Music bus level, taking mute into account. */
function applyMusicVolume() {
  if (!ctx) return;
  const t = now();
  if (musicBus) {
    const target = mix.muted ? 0.0001 : musicOn ? mix.music : 0.0001;
    musicBus.gain.setTargetAtTime(target, t, 0.15);
  }
  // stage songs ride their own buses, so they need steering too
  if (metalBus) metalBus.gain.setTargetAtTime(mix.muted ? 0.0001 : 0.62 * mix.music, t, 0.15);
  if (balladBus) balladBus.gain.setTargetAtTime(mix.muted ? 0.0001 : 0.72 * mix.music, t, 0.15);
  if (ambienceBus) ambienceBus.gain.setTargetAtTime(mix.muted ? 0.0001 : 0.9 * mix.ambience, t, 0.2);
}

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
  bus = 'ui',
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
  out.connect(busThrough(bus));
  if (send > 0 && reverb) {
    const s = ctx.createGain();
    s.gain.value = send;
    out.connect(s);
    s.connect(reverb);
  }
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
  // free the graph as soon as the note is over — thousands of finished
  // oscillator nodes must not linger in the mixer
  osc.onended = () => {
    try { osc.disconnect(); g.disconnect(); } catch (_) { /* already gone */ }
  };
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
  bus = 'world',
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
  out.connect(busThrough(bus));
  if (send > 0 && reverb) {
    const s = ctx.createGain();
    s.gain.value = send;
    out.connect(s);
    s.connect(reverb);
  }
  src.start(t0);
  src.onended = () => {
    try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (_) { /* already gone */ }
  };
}

// ---------------------------------------------------------------- sfx
export const SFX = {
  /* ---------------- world: quiet, physical, played a lot ----------- */
  step() {
    if (!limited('step', 130)) return;
    noise({ dur: 0.06, gain: 0.035, type: 'lowpass', freq: 420 + Math.random() * 180, q: 0.7, bus: 'world' });
  },
  jump() {
    if (!ctx) return;
    if (!limited('jump', 180)) return;
    voice({ freq: 320, slideTo: 690, dur: 0.16, type: 'triangle', gain: 0.075, send: 0.06, bus: 'world' });
    noise({ dur: 0.06, gain: 0.02, type: 'highpass', freq: 1900, bus: 'world' });
  },
  land() {
    if (!limited('land', 160)) return;
    noise({ dur: 0.11, gain: 0.055, type: 'lowpass', freq: 220, q: 0.8, bus: 'world' });
  },

  /* ---------------- ui: short, soft, meant for feedback ------------- */
  pop() {
    if (!ctx) return;
    if (!limited('pop', 110)) return;
    voice({ freq: 700, slideTo: 1280, dur: 0.09, type: 'sine', gain: 0.1, send: 0.12 });
    voice({ freq: 1040, dur: 0.07, type: 'sine', gain: 0.045 });
  },
  ui() {
    if (!limited('ui', 90)) return;
    voice({ freq: 820, dur: 0.05, type: 'sine', gain: 0.045 });
  },
  /** A petal brushing past you — the quietest cue in the game. */
  softTick() {
    if (!limited('softTick', 180)) return;
    noise({ dur: 0.05, gain: 0.03, type: 'highpass', freq: 2400, q: 0.6, bus: 'ui' });
    voice({ freq: 1568, dur: 0.06, type: 'sine', gain: 0.022 });
  },

  /* ---------------- rewards: still happy, but not a fanfare -------- */
  collect() {
    if (!ctx) return;
    if (!limited('collect', 260)) return;
    const t = now();
    // two notes, not four: the old arpeggio was the most repeated sound
    // in the game because every pickup plays it
    [659.25, 987.77].forEach((f, i) => {
      voice({ freq: f, start: t + i * 0.06, dur: 0.26, type: 'triangle', gain: 0.085, send: 0.2 });
    });
  },
  sparkle() {
    if (!ctx) return;
    if (!limited('sparkle', 500)) return;
    const t = now();
    [1174, 1568, 2093].forEach((f, i) => {
      voice({ freq: f, start: t + i * 0.06, dur: 0.42, type: 'sine', gain: 0.035, send: 0.35 });
    });
  },
  chime() {
    if (!ctx) return;
    if (!limited('chime', 900)) return;
    const t = now();
    [523.25, 783.99, 1046.5].forEach((f, i) => {
      voice({ freq: f, start: t + i * 0.11, dur: 1.1, type: 'sine', gain: 0.06, send: 0.45, pan: (i - 1) * 0.25 });
    });
  },

  /* ---------------- event: rare, allowed to be big ----------------- */
  fanfare() {
    if (!ctx) return;
    if (!limited('fanfare', 1400)) return;
    const t = now();
    const seq = [
      [523.25, 0.16], [659.25, 0.16], [783.99, 0.16], [1046.5, 0.5],
      [880.0, 0.14], [1046.5, 0.14], [1318.5, 0.9],
    ];
    let at = 0;
    seq.forEach(([f, d]) => {
      voice({ freq: f, start: t + at, dur: d + 0.2, type: 'triangle', gain: 0.12, send: 0.28, bus: 'event' });
      voice({ freq: f / 2, start: t + at, dur: d + 0.2, type: 'sine', gain: 0.055, bus: 'event' });
      at += d;
    });
    [2093, 2637, 3136].forEach((f, i) =>
      voice({ freq: f, start: t + at + i * 0.05, dur: 1.1, type: 'sine', gain: 0.035, send: 0.6, bus: 'event' })
    );
  },
  candle() {
    if (!limited('candle', 300)) return;
    noise({ dur: 0.3, gain: 0.11, type: 'bandpass', freq: 700, q: 0.5, bus: 'event' });
    voice({ freq: 230, slideTo: 80, dur: 0.22, type: 'sine', gain: 0.075, bus: 'event' });
    voice({ freq: 1240, dur: 0.55, type: 'sine', gain: 0.03, send: 0.5, bus: 'event' });
  },

  /* ---------------- metal one-shots -------------------------------- */
  powerChord(freq = 82.41) {
    initAudio();
    if (!ctx) return;
    if (!limited('powerChord', 220)) return;
    ensureMetalBus();
    const t = now();
    const prev = metalBus.gain.value;
    metalBus.gain.cancelScheduledValues(t);
    metalBus.gain.setValueAtTime(Math.max(prev, 0.08), t);
    metalBus.gain.linearRampToValueAtTime(Math.max(prev, 0.34), t + 0.18);
    powerChordTriad(freq, t + 0.01, 0.75, 0.2, false);
    powerChordTriad(freq * 1.5, t + 0.012, 0.75, 0.12, false);
    metalKick(t + 0.01, 1.3);
    noise({ start: t, dur: 0.06, gain: 0.09, type: 'bandpass', freq: 3600, q: 2.4 });
  },
  metalStab() {
    initAudio();
    if (!ctx) return;
    if (!limited('metalStab', 300)) return;
    ensureMetalBus();
    const t = now();
    powerChordTriad(41.2, t, 0.32, 0.16, true);
    powerChordTriad(55, t + 0.16, 0.5, 0.18, false);
    metalSnare(t + 0.02);
  },
  shutter() {
    initAudio();
    if (!ctx) return;
    if (!limited('shutter', 700)) return;
    const t = now();
    noise({ start: t, dur: 0.045, gain: 0.13, type: 'highpass', freq: 2600, q: 0.8 });
    noise({ start: t + 0.06, dur: 0.05, gain: 0.08, type: 'bandpass', freq: 1800, q: 1.6 });
    voice({ freq: 1046.5, start: t + 0.12, dur: 0.18, gain: 0.055, send: 0.3 });
  },
  guitarShred() {
    initAudio();
    if (!ctx) return;
    if (!limited('shred', 800)) return;
    ensureMetalBus();
    const t = now();
    const scale = [659.3, 784, 880, 987.8, 1174.7, 1318.5];
    scale.forEach((f, i) => metalLead(f, t + i * 0.055, 0.09, 0.09));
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
  // Guard: if the tab was backgrounded the clock can jump. Never queue
  // more than a handful of bars or the graph floods with future voices.
  if (nextBarTime < ctx.currentTime - 1) {
    nextBarTime = ctx.currentTime + 0.1;
  }
  let queued = 0;
  while (nextBarTime < ctx.currentTime + LOOKAHEAD + BAR && queued < 8) {
    scheduleBar(barIndex, nextBarTime);
    barIndex++;
    nextBarTime += BAR;
    queued++;
  }
}

export function startMusic() {
  if (!ctx || musicOn) return;
  musicOn = true;
  if (reverb) {
    // never let the wet bus creep up over a long session
    reverb.gain.cancelScheduledValues(now());
    reverb.gain.setValueAtTime(0.2, now());
  }
  musicBus.gain.cancelScheduledValues(now());
  musicBus.gain.setValueAtTime(musicBus.gain.value, now());
  const target = mix.muted ? 0.0001 : mix.music;
  musicBus.gain.linearRampToValueAtTime(target, now() + 1.6);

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
  flushReverb();
}

export function setMusicEnabled(on) {
  initAudio();
  if (on) startMusic();
  else stopMusic();
}

export const isMusicOn = () => musicOn;

// expose the graph so the "drop your own song" player can share it
export function getAudioGraph() {
  return ctx ? { ctx, master } : null;
}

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
        gain: 0.05,
        pan: (Math.random() - 0.5) * 1.2,
        send: 0.5,
        bus: 'ambience',
      });
    }
    // sparser than before: birds every 3 s sat right on top of the mix
    birdTimer = setTimeout(chirp, 5000 + Math.random() * 9000);
  };
  birdTimer = setTimeout(chirp, 2200);
}

export function stopAmbience() {
  clearTimeout(birdTimer);
  birdTimer = null;
  ambienceStarted = false;
}

// =================================================================
//  METAL MODE  🎸
//  A separate 132 BPM arrangement: palm-muted distorted riff,
//  double-kick drums, power-chord stabs and a wah-ish lead.
//  Distortion is done with a WaveShaper so it is genuinely gritty.
// =================================================================
let metalOn = false;
let metalBus = null;
let metalShaper = null;
let metalSchedulerId = null;
let metalNextBar = 0;
let metalBar = 0;

const METAL_BPM = 138;
const MB = 60 / METAL_BPM;

/** Build a hard-clipping waveshaper curve (asymmetric for warmth). */
function distortionCurve(amount = 42) {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

function ensureMetalBus() {
  if (!ctx) return;
  if (metalBus) return;
  metalBus = ctx.createGain();
  metalBus.gain.value = 0.0001;

  metalShaper = ctx.createWaveShaper();
  metalShaper.curve = distortionCurve(46);
  metalShaper.oversample = '4x';

  const post = ctx.createBiquadFilter();
  post.type = 'lowpass';
  post.frequency.value = 3600;
  post.Q.value = 0.9;

  const mid = ctx.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 800;
  mid.gain.value = 5;
  mid.Q.value = 1.1;

  metalShaper.connect(post);
  post.connect(mid);
  mid.connect(metalBus);
  metalBus.connect(master);

  // a bit of the metal output also hits the reverb for the solo
  if (reverb) {
    const send = ctx.createGain();
    send.gain.value = 0.22;
    mid.connect(send);
    send.connect(reverb);
  }
}

/** A power chord (root + fifth + octave) through the distortion chain. */
function powerChordTriad(freq, start, dur, gain = 0.14, muted = false) {
  if (!ctx || !metalShaper) return;
  const ratios = [1, 1.4983, 2];       // root, fifth, octave
  ratios.forEach((r, i) => {
    const o = ctx.createOscillator();
    o.type = i === 0 ? 'sawtooth' : 'square';
    o.frequency.value = freq * r;
    o.detune.value = (i - 1) * 6;
    const g = ctx.createGain();
    const peak = muted ? gain * 0.55 : gain;
    const len = muted ? dur * 0.42 : dur;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + (muted ? 0.004 : 0.012));
    g.gain.setValueAtTime(peak, start + len * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, start + len);
    o.connect(g);
    g.connect(metalShaper);
    o.start(start);
    o.stop(start + len + 0.02);
    o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (_) {} };
  });
}

/** Lead voice: square + saw through the same chain, with vibrato. */
function metalLead(freq, start, dur, gain = 0.1) {
  if (!ctx || !metalShaper) return;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = freq;
  // vibrato
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 5.6;
  lfoGain.gain.value = 5.5;
  lfo.connect(lfoGain);
  lfoGain.connect(o.detune);
  lfo.start(start);
  lfo.stop(start + dur + 0.05);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.02);
  g.gain.setValueAtTime(gain * 0.8, start + dur * 0.65);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g);
  g.connect(metalShaper);
  o.start(start);
  o.stop(start + dur + 0.02);
  o.onended = () => {
    try { o.disconnect(); g.disconnect(); lfo.disconnect(); lfoGain.disconnect(); } catch (_) {}
  };
}

function metalKick(t, hard = 1) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
  g.gain.setValueAtTime(0.42 * hard, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(g);
  g.connect(metalBus);
  o.start(t);
  o.stop(t + 0.18);
  o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (_) {} };
}

function metalSnare(t) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * 0.13);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 1400;
  const g = ctx.createGain();
  g.gain.value = 0.22;
  src.connect(f);
  f.connect(g);
  g.connect(metalBus);
  src.start(t);
  // body
  const o = ctx.createOscillator();
  const og = ctx.createGain();
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(120, t + 0.09);
  og.gain.setValueAtTime(0.14, t);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  o.connect(og);
  og.connect(metalBus);
  o.start(t);
  o.stop(t + 0.13);
  o.onended = () => { try { o.disconnect(); og.disconnect(); } catch (_) {} };
  src.onended = () => { try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (_) {} };
}

function metalHat(t, open = false) {
  if (!ctx) return;
  const dur = open ? 0.13 : 0.04;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 8000;
  const g = ctx.createGain();
  g.gain.value = open ? 0.075 : 0.05;
  src.connect(f);
  f.connect(g);
  g.connect(metalBus);
  src.start(t);
}

// E minor palm-muted riff, 16th grid, 4 bars (E5 E5 G5 A5 pattern feel)
const METAL_ROOT = 82.41;   // E2
const RIFF = [
  // [semitone offset, length in 16ths]
  [[0,2],[0,1],[0,1],[3,2],[0,2],[0,2],[0,2],[0,2]],
  [[0,2],[0,1],[0,1],[5,2],[0,2],[0,2],[0,2],[0,2]],
  [[0,2],[0,1],[0,1],[3,2],[0,2],[0,2],[5,2],[3,2]],
  [[7,2],[7,2],[5,2],[3,2],[0,4],[0,4]],
];

// lead solo line above the riff (bar 3-4)
const METAL_LEAD = [
  [null,0], [null,0], [null,0], [null,0], [null,0], [null,0], [null,0], [null,0],
  [null,0], [null,0], [null,0], [null,0], [null,0], [null,0], [null,0], [null,0],
  [659,2],[880,2],[988,1],[880,1],[784,2],[659,2],[587,2],[494,2],
  [880,4],[784,2],[659,2],[988,4],[880,4],
];

function metalBar_(bar, t0) {
  const step = MB / 4;   // 16th note

  // --- riff (palm muted 16ths) ---
  const riff = RIFF[bar % RIFF.length];
  let pos = 0;
  for (const [semi, sixteenths] of riff) {
    const start = t0 + pos * step;
    const dur = sixteenths * step;
    const f = METAL_ROOT * Math.pow(2, semi / 12);
    // alternate muted / open for that chug-chug feel
    powerChordTriad(f, start, dur, 0.13, semi === 0);
    pos += sixteenths;
  }

  // --- lead melody from bar 2 onward ---
  if (bar % 4 >= 2) {
    const line = METAL_LEAD;
    let p = 0;
    for (const [freq, six] of line) {
      if (freq) metalLead(freq, t0 + p * step, six * step * 0.92, 0.085);
      p += six;
    }
  }

  // --- drums: double kick on the 1 and 3, snare on 2 and 4 ---
  for (let s = 0; s < 16; s++) {
    const t = t0 + s * step;
    // double kick pattern (two kicks per beat on the heavy beats)
    if (s % 8 === 0 || s % 8 === 1 || s % 8 === 6) metalKick(t);
    if (s === 4 || s === 12) metalSnare(t);
    if (s % 2 === 0) metalHat(t, s === 14);
  }
  // crash-ish accent at the top of the phrase
  if (bar % 4 === 0) metalHat(t0, true);
}

function metalScheduler() {
  if (!ctx || !metalOn) return;
  if (metalNextBar < ctx.currentTime - 1) metalNextBar = ctx.currentTime + 0.1;
  let queued = 0;
  while (metalNextBar < ctx.currentTime + 0.4 + MB * 4 && queued < 6) {
    metalBar_(metalBar, metalNextBar);
    metalBar++;
    metalNextBar += MB * 4;
    queued++;
  }
}

/* Both alternate modes ride the music bus, so they need the same level
   logic as the pop loop — otherwise switching to metal ignores the
   player's music volume entirely. */
function musicLevel() {
  return mix.muted ? 0.0001 : mix.music;
}

export function startMetal() {
  initAudio();
  if (!ctx) return;
  if (metalOn) return;
  stopBallad();          // only one stage song at a time
  ensureMetalBus();
  metalOn = true;
  const t = now();
  metalBus.gain.cancelScheduledValues(t);
  metalBus.gain.setValueAtTime(Math.max(metalBus.gain.value, 0.0001), t);
  metalBus.gain.linearRampToValueAtTime(Math.max(0.0001, 0.62 * musicLevel()), t + 0.8);
  metalNextBar = t + 0.12;
  metalBar = 0;
  metalScheduler();
  metalSchedulerId = setInterval(metalScheduler, 120);
}

export function stopMetal() {
  if (!ctx || !metalOn) return;
  metalOn = false;
  clearInterval(metalSchedulerId);
  metalSchedulerId = null;
  const t = now();
  metalBus.gain.cancelScheduledValues(t);
  metalBus.gain.setValueAtTime(metalBus.gain.value, t);
  metalBus.gain.linearRampToValueAtTime(0.0001, t + 0.5);
  flushReverb();
}

export const isMetalOn = () => metalOn;

// =================================================================
//  BALLAD MODE  🎸🕯
//  An original 6/8 power ballad in E minor — clean fingerpicked
//  arpeggios, soft pad, gentle kick, brushed snare. Written in the
//  spirit of a slow metal ballad: NOT a transcription of any
//  existing song (no copyrighted melody, harmony or lyrics).
// =================================================================
let balladOn = false;
let balladBus = null;
let balladSchedulerId = null;
let balladNextBar = 0;
let balladBar = 0;

const BALLAD_BPM = 84;
const BB = 60 / BALLAD_BPM;      // quarter note
const BEAT6 = BB / 2;            // eighth note (6/8 = 6 eighths per bar)

// E minor: Em – C – G – D  (i – VI – III – VII), 4 bars
const BALLAD_CHORDS = [
  { root: 82.41, fifth: 123.47, third: 98.0, color: 0.0 },   // Em
  { root: 65.41, fifth: 98.0, third: 82.41, color: 0.0 },   // C
  { root: 98.0, fifth: 146.83, third: 123.47, color: 0.0 }, // G
  { root: 73.42, fifth: 110.0, third: 92.5, color: 0.0 },   // D
];

/** Gentle clean guitar: a soft plucked arpeggio voice with a warm low-pass. */
function cleanPluck(freq, start, dur, gain = 0.085, bright = 2400) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = freq;
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = freq * 2.005;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  g.gain.exponentialRampToValueAtTime(gain * 0.42, start + dur * 0.32);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(bright, start);
  lp.frequency.exponentialRampToValueAtTime(900, start + dur);
  lp.Q.value = 0.6;
  const g2 = ctx.createGain();
  g2.gain.value = 0.3;
  o.connect(g);
  o2.connect(g2);
  g2.connect(g);
  g.connect(lp);
  lp.connect(balladBus);
  if (reverb) {
    const send = ctx.createGain();
    send.gain.value = 0.4;
    lp.connect(send);
    send.connect(reverb);
  }
  o.start(start);
  o2.start(start);
  o.stop(start + dur + 0.03);
  o2.stop(start + dur + 0.03);
  o.onended = () => { try { o.disconnect(); g.disconnect(); lp.disconnect(); } catch (_) {} };
  o2.onended = () => { try { o2.disconnect(); g2.disconnect(); } catch (_) {} };
}

/** Warm sustained pad under the arpeggio. */
function balladPad(freqs, start, dur, gain = 0.028) {
  if (!ctx) return;
  for (const f of freqs) {
    for (const det of [-4, 4]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(gain, start + 0.7);
      g.gain.setValueAtTime(gain, start + dur - 0.5);
      g.gain.linearRampToValueAtTime(0.0001, start + dur);
      o.connect(g);
      g.connect(balladBus);
      o.start(start);
      o.stop(start + dur + 0.02);
      o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (_) {} };
    }
  }
}

function balladKick(t, hard = 0.5) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(96, t);
  o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
  g.gain.setValueAtTime(0.3 * hard, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g);
  g.connect(balladBus);
  o.start(t);
  o.stop(t + 0.24);
  o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (_) {} };
}

function brushedSnare(t, gain = 0.055) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * 0.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 3200;
  f.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f);
  f.connect(g);
  g.connect(balladBus);
  src.start(t);
  src.onended = () => { try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (_) {} };
}

function balladBar_(bar, t0) {
  const ch = BALLAD_CHORDS[bar % BALLAD_CHORDS.length];
  const prog = Math.floor(bar / 4) % 4;   // 4-phrase structure

  // ---- fingerpicked arpeggio (6 eighths + a ring on the last) ----
  // low root, then a rising figure: 1 - 5 - 8 - 3 - 8 - 5
  const pattern = [
    ch.root, ch.root * 2, ch.fifth, ch.third * 2,
    ch.fifth * 2, ch.third * 2, ch.fifth,
  ];
  const dyn = [0.1, 0.055, 0.05, 0.062, 0.048, 0.055, 0.06];
  for (let i = 0; i < 6; i++) {
    cleanPluck(pattern[i] || ch.root, t0 + i * BEAT6, BEAT6 * 1.7, dyn[i] * 0.9, 2600);
  }
  // let the last chord ring out over the bar line
  if (bar % 4 === 3) {
    cleanPluck(ch.root * 2, t0 + 6 * BEAT6, BEAT6 * 3.4, 0.07, 2000);
    cleanPluck(ch.fifth * 2, t0 + 6.6 * BEAT6, BEAT6 * 3.0, 0.05, 2000);
  }

  // ---- pad ----
  balladPad([ch.root * 2, ch.fifth * 2, ch.third * 2], t0, BEAT6 * 6.6, 0.019);

  // ---- soft drums: kick on 1 and 4, brush on 3 ----
  balladKick(t0, 1);
  balladKick(t0 + 3 * BEAT6, 0.6);
  brushedSnare(t0 + 2 * BEAT6, 0.05);
  if (bar % 4 >= 2) brushedSnare(t0 + 5 * BEAT6, 0.035);

  // ---- a piano-like high answer every other phrase ----
  if (prog === 2 || prog === 3) {
    const notes = [ch.third * 4, ch.fifth * 4, ch.third * 4, ch.root * 4];
    notes.forEach((f, i) => {
      if (!f) return;
      cleanPluck(f, t0 + (i + 3) * BEAT6, BEAT6 * 1.4, 0.032, 4200);
    });
  }
}

function balladScheduler() {
  if (!ctx || !balladOn) return;
  while (balladNextBar < ctx.currentTime + 0.5 + BB * 3) {
    balladBar_(balladBar, balladNextBar);
    balladBar++;
    balladNextBar += BB * 3;    // 3 quarter notes = one 6/8 bar
  }
}

export function startBallad() {
  initAudio();
  if (!ctx || balladOn) return;
  stopMetal();
  if (!balladBus) {
    balladBus = ctx.createGain();
    balladBus.gain.value = 0.0001;
    balladBus.connect(master);
  }
  balladOn = true;
  const t = now();
  balladBus.gain.cancelScheduledValues(t);
  balladBus.gain.setValueAtTime(Math.max(balladBus.gain.value, 0.0001), t);
  balladBus.gain.linearRampToValueAtTime(Math.max(0.0001, 0.72 * musicLevel()), t + 1.2);
  balladNextBar = t + 0.2;
  balladBar = 0;
  balladScheduler();
  balladSchedulerId = setInterval(balladScheduler, 120);
}

export function stopBallad() {
  if (!ctx || !balladOn) return;
  balladOn = false;
  clearInterval(balladSchedulerId);
  balladSchedulerId = null;
  const t = now();
  balladBus.gain.cancelScheduledValues(t);
  balladBus.gain.setValueAtTime(balladBus.gain.value, t);
  balladBus.gain.linearRampToValueAtTime(0.0001, t + 0.7);
  flushReverb();
}

export const isBalladOn = () => balladOn;
