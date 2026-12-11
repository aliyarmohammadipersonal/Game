/**
 * Custom track support.
 *
 * WHY: the game's music is 100% generated, so it can never contain a
 * copyrighted recording. But Elham may own "Nothing Else Matters" on her
 * phone — this module lets her DROP HER OWN FILE into the island and have
 * the band perform to it.
 *
 * It also listens to the track and extracts an energy envelope, so the
 * band can headbang on the real beats instead of a fixed tempo.
 *
 * No audio leaves the device — everything is decoded locally in memory.
 */

let ctx = null;
let master = null;

export function initTrackPlayer(audioCtx, audioMaster) {
  ctx = audioCtx;
  master = audioMaster;
}

const state = {
  buffer: null,        // decoded AudioBuffer
  source: null,        // current BufferSourceNode
  gain: null,
  analyser: null,
  name: '',
  playing: false,
  startedAt: 0,
  offset: 0,
  duration: 0,
  peaks: null,         // Float32Array energy envelope
  bpm: 0,
};

/* ------------------------------------------------------------------ */
/*  decoding                                                           */
/* ------------------------------------------------------------------ */

/**
 * Read a user-picked File / Blob and decode it. Works for mp3, m4a, ogg,
 * wav — whatever the browser can decode.
 * @returns {Promise<{name:string, duration:number, bpm:number}>}
 */
export async function loadTrackFile(file, onProgress = () => {}) {
  if (!ctx) throw new Error('audio not ready');
  onProgress(0.05, 'در حال خواندن فایل...');
  const arrayBuffer = await file.arrayBuffer();
  onProgress(0.35, 'در حال باز کردن صدا...');
  // decodeAudioData detaches the buffer, so keep a copy for a retry
  let decoded;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer);
  } catch (e) {
    throw new Error('این فایل رو مرورگر نتونست باز کنه. mp3 یا m4a رو امتحان کن.');
  }
  onProgress(0.7, 'در حال تحلیل ریتم...');
  state.buffer = decoded;
  state.name = file.name || 'آهنگ من';
  state.duration = decoded.duration;
  const analysis = analyseBuffer(decoded);
  state.peaks = analysis.peaks;
  state.bpm = analysis.bpm;
  onProgress(1, 'آماده شد!');
  return { name: state.name, duration: state.duration, bpm: state.bpm };
}

/**
 * Compute a normalised energy envelope (for band syncing) and a rough
 * tempo estimate from inter-onset intervals of the low band.
 */
function analyseBuffer(buffer) {
  const sr = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  // analyse at ~86 fps (11.6 ms windows) which is plenty for headbanging
  const hop = Math.max(1, Math.floor(sr / 86));
  const frames = Math.floor(ch0.length / hop);
  const peaks = new Float32Array(frames);
  let maxE = 0;
  let prev = 0;
  const onsets = [];
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    const start = i * hop;
    for (let j = 0; j < hop; j += 4) {
      const v = ch0[start + j] || 0;
      sum += v * v;
    }
    const e = Math.sqrt(sum / (hop / 4));
    peaks[i] = e;
    if (e > maxE) maxE = e;
    // onset = a sharp rise in energy
    if (i > 0 && e - prev > 0.06 && e > 0.04 && onsets.length < 2000) onsets.push(i);
    prev = e;
  }
  // normalise
  if (maxE > 0) {
    for (let i = 0; i < frames; i++) peaks[i] = peaks[i] / maxE;
  }
  // crude tempo: median gap between onsets, folded into 60-180 BPM
  let bpm = 0;
  if (onsets.length > 12) {
    const gaps = [];
    for (let i = 1; i < onsets.length; i++) gaps.push(onsets[i] - onsets[i - 1]);
    gaps.sort((a, b) => a - b);
    const median = gaps[Math.floor(gaps.length / 2)] || 1;
    const gapSec = (median * hop) / sr;
    let guess = 60 / Math.max(gapSec, 0.001);
    while (guess < 60) guess *= 2;
    while (guess > 180) guess /= 2;
    bpm = Math.round(guess);
  }
  return { peaks, bpm };
}

/* ------------------------------------------------------------------ */
/*  playback                                                           */
/* ------------------------------------------------------------------ */

export function hasTrack() {
  return !!state.buffer;
}

export function trackInfo() {
  return { name: state.name, duration: state.duration, bpm: state.bpm, playing: state.playing };
}

export function playTrack(from = 0) {
  if (!ctx || !state.buffer) return false;
  stopTrack(0);
  const src = ctx.createBufferSource();
  src.buffer = state.buffer;
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  // fade in so it never clicks
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.linearRampToValueAtTime(0.95, ctx.currentTime + 0.35);
  const an = ctx.createAnalyser();
  an.fftSize = 512;
  src.connect(g);
  g.connect(an);
  an.connect(master);
  src.start(0, from);
  src.onended = () => {
    if (state.source !== src) return;
    state.playing = false;
    try { src.disconnect(); g.disconnect(); an.disconnect(); } catch (_) {}
  };
  state.source = src;
  state.gain = g;
  state.analyser = an;
  state.playing = true;
  state.startedAt = ctx.currentTime;
  state.offset = from;
  return true;
}

export function stopTrack(fade = 0.4) {
  if (!ctx) return;
  if (state.source) {
    const src = state.source;
    const g = state.gain;
    state.source = null;
    state.playing = false;
    try {
      if (g) {
        g.gain.cancelScheduledValues(ctx.currentTime);
        g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + fade);
      }
      src.stop(ctx.currentTime + fade + 0.02);
    } catch (_) { /* already stopped */ }
  }
  state.playing = false;
}

export function getTrackAnalyser() {
  return state.analyser;
}

export function isTrackPlaying() {
  return state.playing;
}

export function trackPosition() {
  if (!ctx || !state.playing) return 0;
  return Math.min(state.duration, state.offset + (ctx.currentTime - state.startedAt));
}

/**
 * Normalised 0..1 energy at the current playback position.
 * The band uses this to headbang with the actual music.
 */
export function currentEnergy() {
  if (!state.playing || !state.peaks) return 0;
  const pos = trackPosition();
  if (!state.duration) return 0;
  const i = Math.floor((pos / state.duration) * state.peaks.length);
  return state.peaks[Math.min(state.peaks.length - 1, Math.max(0, i))] || 0;
}

/** Live loudness straight off the analyser (0..1), for reactive props. */
export function liveLoudness() {
  if (!state.analyser) return 0;
  const buf = new Uint8Array(state.analyser.frequencyBinCount);
  state.analyser.getByteFrequencyData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i];
  return sum / (buf.length * 255);
}

export function clearTrack() {
  stopTrack(0.2);
  state.buffer = null;
  state.peaks = null;
  state.name = '';
  state.duration = 0;
  state.bpm = 0;
}
