// Tiny procedural sound engine – no external files, works offline.
let ctx = null;
let master = null;
let musicTimer = null;
let musicStep = 0;
let musicOn = false;

export function initAudio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function now() {
  return ctx.currentTime;
}

function tone({ freq, dur = 0.3, type = 'sine', gain = 0.2, attack = 0.01, detune = 0, slideTo = null }) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, now());
  if (detune) o.detune.value = detune;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now() + dur);
  g.gain.setValueAtTime(0.0001, now());
  g.gain.exponentialRampToValueAtTime(gain, now() + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now() + dur);
  o.connect(g);
  g.connect(master);
  o.start();
  o.stop(now() + dur + 0.02);
}

function noiseBurst({ dur = 0.2, gain = 0.15, filter = 900, q = 1 }) {
  if (!ctx) return;
  const bufferSize = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filter;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start();
}

export const SFX = {
  step() {
    noiseBurst({ dur: 0.09, gain: 0.055, filter: 420, q: 0.8 });
  },
  jump() {
    tone({ freq: 320, slideTo: 620, dur: 0.18, type: 'triangle', gain: 0.12 });
  },
  land() {
    noiseBurst({ dur: 0.12, gain: 0.1, filter: 260, q: 0.7 });
  },
  pop() {
    tone({ freq: 700, slideTo: 1300, dur: 0.12, type: 'sine', gain: 0.16 });
    tone({ freq: 1050, dur: 0.08, type: 'sine', gain: 0.08 });
  },
  collect() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.28, type: 'triangle', gain: 0.14 }), i * 70));
  },
  sparkle() {
    [880, 1174.66, 1567.98].forEach((f, i) =>
      setTimeout(() => tone({ freq: f, dur: 0.5, type: 'sine', gain: 0.07 }), i * 90)
    );
  },
  chime() {
    [659.25, 830.61, 987.77, 1318.5].forEach((f, i) =>
      setTimeout(() => tone({ freq: f, dur: 1.1, type: 'sine', gain: 0.09 }), i * 130)
    );
  },
  fanfare() {
    const seq = [
      [523.25, 0.18], [523.25, 0.18], [523.25, 0.18], [659.25, 0.55],
      [523.25, 0.18], [659.25, 0.18], [783.99, 0.8],
    ];
    let t = 0;
    seq.forEach(([f, d]) => {
      setTimeout(() => tone({ freq: f, dur: d + 0.15, type: 'triangle', gain: 0.16 }), t * 1000);
      t += d;
    });
  },
  candle() {
    noiseBurst({ dur: 0.25, gain: 0.14, filter: 600, q: 0.6 });
    tone({ freq: 220, slideTo: 90, dur: 0.22, type: 'sine', gain: 0.1 });
  },
};

// Gentle ambient loop: soft pad chord + random bird chirps
const BIRDS = [2000, 2400, 2800, 3200];

export function startAmbience() {
  if (!ctx || musicOn) return;
  musicOn = true;
  const pad = ctx.createGain();
  pad.gain.value = 0.0;
  pad.gain.linearRampToValueAtTime(0.035, now() + 3);
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = 900;
  pad.connect(filt);
  filt.connect(master);

  const chord = [130.81, 164.81, 196.0, 261.63];
  const oscs = chord.map((f) => {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.detune.value = (Math.random() - 0.5) * 12;
    o.connect(pad);
    o.start();
    return o;
  });

  let birdTimer = null;
  const chirp = () => {
    if (!musicOn) return;
    const base = BIRDS[Math.floor(Math.random() * BIRDS.length)];
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      setTimeout(
        () => tone({ freq: base, slideTo: base * (0.8 + Math.random() * 0.5), dur: 0.09, type: 'sine', gain: 0.035 }),
        i * 110
      );
    }
    birdTimer = setTimeout(chirp, 2600 + Math.random() * 5200);
  };
  birdTimer = setTimeout(chirp, 1800);

  musicTimer = { oscs, pad, birdTimer };
}

export function setMusicEnabled(on) {
  if (!ctx) return;
  if (on) {
    startAmbience();
    if (musicTimer) musicTimer.pad.gain.linearRampToValueAtTime(0.035, now() + 1);
  } else {
    if (musicTimer) {
      musicTimer.pad.gain.linearRampToValueAtTime(0, now() + 0.6);
      clearTimeout(musicTimer.birdTimer);
      musicTimer.oscs.forEach((o) => {
        try {
          o.stop(now() + 0.8);
        } catch (e) {}
      });
      musicTimer = null;
    }
    musicOn = false;
  }
}
