import * as THREE from 'three';

/* ==================================================================
   DAY CYCLE — the island changes time of day on its own
   The world already has an event palette system (world events tint the
   sky for 45 s). A permanent cycle would fight it, so this module only
   supplies a LOOK, and main.js decides who wins:

     event running  -> the event palette wins, always
     otherwise      -> the day cycle supplies sky / fog / sun

   It runs on a slow clock: a full day is twelve minutes, which is long
   enough that you never watch it happen and short enough that a session
   sees one sunrise. Dawn and dusk are the reasons this exists.
   ================================================================== */

const PHASES = [
  {
    // 0.00 - 0.13  night
    name: 'شب',
    sky: 0x1b2340,
    fog: 0x2a3352,
    fogNear: 40,
    fogFar: 150,
    sun: 0x9fb8ff,
    sunI: 0.55,
    hemiSky: 0x2c3a63,
    hemiGround: 0x1a2038,
    hemiI: 0.75,
    rim: 0x4a6cff,
    stars: 1,
  },
  {
    // 0.13 - 0.24  dawn
    name: 'طلوع',
    sky: 0xffb894,
    fog: 0xffd0b0,
    fogNear: 42,
    fogFar: 165,
    sun: 0xffb066,
    sunI: 1.5,
    hemiSky: 0xffc9a8,
    hemiGround: 0xd9a689,
    hemiI: 1.15,
    rim: 0xff8fab,
    stars: 0.35,
  },
  {
    // 0.24 - 0.70  day
    name: 'روز',
    sky: 0xa8d8f0,
    fog: 0xffe7d6,
    fogNear: 55,
    fogFar: 190,
    sun: 0xfff2d5,
    sunI: 2.4,
    hemiSky: 0xbfe3ff,
    hemiGround: 0xffd9be,
    hemiI: 1.5,
    rim: 0xffc2d6,
    stars: 0,
  },
  {
    // 0.70 - 0.85  golden hour into dusk
    name: 'غروب',
    sky: 0xff9e7a,
    fog: 0xffc4a8,
    fogNear: 40,
    fogFar: 160,
    sun: 0xff8a4c,
    sunI: 1.6,
    hemiSky: 0xffb08a,
    hemiGround: 0xc98a6e,
    hemiI: 1.1,
    rim: 0xff6b8a,
    stars: 0.25,
  },
  {
    // 0.85 - 1.00  back to night
    name: 'شب',
    sky: 0x1b2340,
    fog: 0x2a3352,
    fogNear: 40,
    fogFar: 150,
    sun: 0x9fb8ff,
    sunI: 0.55,
    hemiSky: 0x2c3a63,
    hemiGround: 0x1a2038,
    hemiI: 0.75,
    rim: 0x4a6cff,
    stars: 1,
  },
];

// boundaries first, so phaseAt is pure data
PHASES[0].start = 0.0;
PHASES[1].start = 0.13;
PHASES[2].start = 0.24;
PHASES[3].start = 0.70;
PHASES[4].start = 0.85;

/** Which phase a 0..1 clock value falls in, and how far through it we are. */
export function phaseAt(clock) {
  const t = ((clock % 1) + 1) % 1;
  // the first phase ends where the second begins
  for (let i = PHASES.length - 1; i >= 0; i--) {
    const p = PHASES[i];
    if (t >= p.start) {
      const next = i === PHASES.length - 1 ? 1 : PHASES[i + 1].start;
      const span = Math.max(next - p.start, 1e-6);
      return { index: i, phase: p, progress: (t - p.start) / span };
    }
  }
  // unreachable unless the first phase starts above 0
  return { index: 0, phase: PHASES[0], progress: 0 };
}

const DAY_SECONDS = 12 * 60;   // twelve real minutes per in-game day

export class DayCycle {
  constructor(opts = {}) {
    // start at midday so a new player gets the bright island first
    this.clock = opts.start ?? 0.45;
    this.speed = 1 / DAY_SECONDS;
    this.enabled = opts.enabled !== false;

    // the palette we are currently asking for, eased toward
    this.sky = new THREE.Color();
    this.fog = new THREE.Color();
    this.sun = new THREE.Color();
    this.hemiSky = new THREE.Color();
    this.hemiGround = new THREE.Color();
    this.rim = new THREE.Color();
    this.fogNear = 55;
    this.fogFar = 190;
    this.sunI = 2.4;
    this.hemiI = 1.5;
    this.stars = 0;

    this._snapToCurrent();
    this.onPhaseChange = null;
    this._lastName = this.phase.name;
  }

  get phase() {
    return phaseAt(this.clock).phase;
  }

  get phaseName() {
    return this.phase.name;
  }

  /** Fill the palette immediately, used at construction and on hard resets. */
  _snapToCurrent() {
    const { phase } = phaseAt(this.clock);
    this.sky.set(phase.sky);
    this.fog.set(phase.fog);
    this.sun.set(phase.sun);
    this.hemiSky.set(phase.hemiSky);
    this.hemiGround.set(phase.hemiGround);
    this.rim.set(phase.rim);
    this.fogNear = phase.fogNear;
    this.fogFar = phase.fogFar;
    this.sunI = phase.sunI;
    this.hemiI = phase.hemiI;
    this.stars = phase.stars;
  }

  update(dt) {
    if (!this.enabled) return;
    // clamp so a backgrounded tab does not jump a whole day
    this.clock = (this.clock + Math.min(dt, 0.25) * this.speed) % 1;

    const { phase } = phaseAt(this.clock);
    // ease slowly: a 40 s time constant means you never see a hard switch
    const k = 1 - Math.exp(-Math.min(dt, 0.25) / 2.5);

    this.sky.lerp(new THREE.Color(phase.sky), k);
    this.fog.lerp(new THREE.Color(phase.fog), k);
    this.sun.lerp(new THREE.Color(phase.sun), k);
    this.hemiSky.lerp(new THREE.Color(phase.hemiSky), k);
    this.hemiGround.lerp(new THREE.Color(phase.hemiGround), k);
    this.rim.lerp(new THREE.Color(phase.rim), k);
    this.fogNear += (phase.fogNear - this.fogNear) * k;
    this.fogFar += (phase.fogFar - this.fogFar) * k;
    this.sunI += (phase.sunI - this.sunI) * k;
    this.hemiI += (phase.hemiI - this.hemiI) * k;
    this.stars += (phase.stars - this.stars) * k;

    if (phase.name !== this._lastName) {
      this._lastName = phase.name;
      this.onPhaseChange?.(phase.name);
    }
  }

  /** Jump to a phase by name — handy for testing and for a "make it dusk" cheat. */
  setPhase(name) {
    const i = PHASES.findIndex((p) => p.name === name);
    if (i < 0) return false;
    this.clock = PHASES[i].start + 0.001;
    this._snapToCurrent();
    this._lastName = name;
    return true;
  }
}
