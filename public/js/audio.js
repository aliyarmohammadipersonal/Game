/* صداهای پروسیجرال — بدون هیچ فایل صوتی */
(function () {
'use strict';

class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.enemyShotTimes = [];
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);

    // بافت نویز برای صداهای انفجار/شلیک
    const len = this.ctx.sampleRate * 0.5;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  tone(freq0, freq1, dur, type, vol, when) {
    if (!this.ctx) return;
    const t = (when || this.ctx.currentTime);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  noise(dur, vol, freq, when) {
    if (!this.ctx) return;
    const t = (when || this.ctx.currentTime);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 2000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  /* تیراندازی — distance 0..1 (0 = نزدیک) */
  shoot(weapon, dist) {
    if (!this.ctx) return;
    const d = Math.min(1, Math.max(0, dist || 0));
    const vol = (1 - d * 0.85);
    if (d > 0.05) {
      const now = performance.now();
      this.enemyShotTimes = this.enemyShotTimes.filter(t => now - t < 500);
      if (this.enemyShotTimes.length > 7) return;
      this.enemyShotTimes.push(now);
    }
    if (weapon === 'smg') {
      this.tone(880, 320, 0.06, 'square', 0.16 * vol);
      this.noise(0.05, 0.12 * vol, 3400);
    } else if (weapon === 'shotgun') {
      this.tone(240, 70, 0.16, 'sawtooth', 0.3 * vol);
      this.noise(0.2, 0.4 * vol, 1600);
    } else if (weapon === 'sniper' || weapon === 'revolver') {
      this.tone(weapon === 'sniper' ? 1400 : 720, 200, 0.14, 'sawtooth', 0.3 * vol);
      this.noise(0.16, 0.3 * vol, 2600);
    } else if (weapon === 'rifle') {
      this.tone(760, 250, 0.075, 'square', 0.2 * vol);
      this.noise(0.07, 0.18 * vol, 3000);
    } else if (weapon === 'crossbow') {
      this.tone(980, 320, 0.11, 'triangle', 0.22 * vol);
      this.noise(0.08, 0.12 * vol, 4200);
    } else {
      this.tone(520, 160, 0.09, 'square', 0.22 * vol);
      this.noise(0.08, 0.2 * vol, 2400);
    }
  }

  hit() {
    this.tone(980, 520, 0.07, 'sine', 0.22);
  }

  hurt() {
    this.tone(220, 90, 0.16, 'sawtooth', 0.3);
    this.noise(0.12, 0.18, 1200);
  }

  kill() {
    this.tone(300, 900, 0.16, 'square', 0.25);
    this.tone(150, 60, 0.4, 'sawtooth', 0.3);
    this.noise(0.3, 0.3, 1400);
  }

  death() {
    this.tone(420, 55, 0.55, 'sawtooth', 0.34);
    this.noise(0.5, 0.25, 900);
  }

  pickup() {
    this.tone(520, 1040, 0.12, 'sine', 0.28);
    this.tone(780, 1560, 0.14, 'sine', 0.18);
  }

  reload() {
    this.noise(0.05, 0.2, 1800);
    this.tone(300, 200, 0.05, 'square', 0.12);
  }

  jump() {
    this.tone(260, 620, 0.12, 'sine', 0.18);
    this.noise(0.06, 0.1, 1800);
  }

  spawn() {
    this.tone(400, 800, 0.18, 'sine', 0.24);
  }

  click() {
    this.tone(700, 500, 0.05, 'square', 0.18);
  }
}

window.GameAudio = GameAudio;
})();
