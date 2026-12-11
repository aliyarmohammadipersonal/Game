/**
 * Event system — three layers that all feed the same reward track.
 *
 *  1. WORLD EVENTS   : scheduled, ambient, change the sky/water/light
 *                      (meteor shower, mushroom fog, petal rain, aurora)
 *  2. FESTIVALS      : a timed celebration at one landmark, with a
 *                      countdown and a group activity
 *  3. QUESTS         : short 2-3 minute objectives with a progress bar
 *
 * Rewards are cosmetics (hats/outfits for the panda) plus album stamps.
 * Everything is deterministic-ish and cheap: no new assets.
 */

export const WORLD_EVENTS = [
  {
    id: 'meteor',
    name: 'بارش شهاب‌سنگ',
    emoji: '🌠',
    dur: 45,
    sky: 0x1b1b3a,
    fog: 0x2a2a4a,
    sunTint: 0xffd9a0,
    lights: 0.55,
    blurb: 'آسمون پر از شهاب شد! روی آسمون بزن و برشون دار ✨',
    tint: 0xffd9a0,
  },
  {
    id: 'fog',
    name: 'مه قارچی',
    emoji: '🌫️',
    dur: 50,
    sky: 0xcfd8e8,
    fog: 0xd6dcea,
    sunTint: 0xe8f0ff,
    lights: 1.0,
    blurb: 'مه نرم قارچی جزیره رو پوشوند 🍄',
    tint: 0xd6dcea,
  },
  {
    id: 'petals',
    name: 'بارون گلبرگ',
    emoji: '🌸',
    dur: 45,
    sky: 0xffd8e6,
    fog: 0xffe0ea,
    sunTint: 0xffc6d8,
    lights: 1.1,
    blurb: 'گلبرگ‌های صورتی از آسمون می‌بارن 🌸',
    tint: 0xffb3c6,
  },
  {
    id: 'aurora',
    name: 'شفق قطبی',
    emoji: '🌌',
    dur: 55,
    sky: 0x141a34,
    fog: 0x1e2a48,
    sunTint: 0xa8ffe0,
    lights: 0.6,
    blurb: 'شفق قطبی سبز و بنفش بالای جزیره رقصید 🌌',
    tint: 0x7dffd0,
  },
];

export const FESTIVALS = [
  {
    id: 'lakeFest',
    name: 'جشنوارهٔ دریاچه',
    emoji: '✨',
    landmark: 'lake',
    quest: 'hillStars',
    blurb: 'شب ستاره‌ها روی دریاچه! ستاره‌های درخشان رو بگیر.',
    tint: 0x7fdbff,
    sky: 0x1e2a48,
  },
  {
    id: 'beachFest',
    name: 'فستیوال ساحل',
    emoji: '🐚',
    landmark: 'beach',
    quest: 'findShells',
    blurb: 'صدف‌های طلایی ساحل رو جمع کن!',
    tint: 0xffd6a5,
    sky: 0xffe8c8,
  },
  {
    id: 'metalFest',
    name: 'کنسرت باغ متال',
    emoji: '🤘',
    landmark: 'metal',
    quest: 'headbang',
    blurb: 'دکمهٔ راک رو بزن و با بند هدبنگ کن!',
    tint: 0x8a2be2,
    sky: 0x1b1430,
  },
  {
    id: 'hillFest',
    name: 'شب ستاره‌ها',
    emoji: '⭐',
    landmark: 'hill',
    quest: 'wishStars',
    blurb: 'بالای تپه ۳ ستارهٔ آرزو پیدا کن.',
    tint: 0xffd93d,
    sky: 0x100c24,
  },
];

export const QUESTS = [
  {
    id: 'catchMushrooms',
    name: 'قارچ‌های پرنده',
    icon: '🍄',
    hint: '۵ قارچ درخشان جمع کن',
    goal: 5,
    counter: 'mushroom',
    reward: 'hat:mushroom',
    rewardName: 'کلاه قارچ',
  },
  {
    id: 'jumpHigh',
    name: 'پرش‌های شاد',
    icon: '⚡',
    hint: '۸ بار بپر',
    goal: 8,
    counter: 'jump',
    reward: 'hat:bolt',
    rewardName: 'کلاه آذرخش',
  },
  {
    id: 'exploreSpots',
    name: 'گردشگر جزیره',
    icon: '🗺️',
    hint: '۳ جای جدید کشف کن',
    goal: 3,
    counter: 'landmark',
    reward: 'hat:crown',
    rewardName: 'تاج طلایی',
  },
  {
    id: 'greetNaseem',
    name: 'سلفی با نسیم',
    icon: '📸',
    hint: '۲ بار به نسیم سلام کن',
    goal: 2,
    counter: 'naseem',
    reward: 'outfit:party',
    rewardName: 'لباس جشن',
  },
  {
    id: 'hillStars',
    name: 'ستاره‌چین تپه',
    icon: '⭐',
    hint: 'برو تپه ستاره‌ها و ۴ ستارهٔ افتاده بگیر',
    goal: 4,
    counter: 'hillStar',
    reward: 'hat:star',
    rewardName: 'کلاه ستاره',
  },
  {
    id: 'findShells',
    name: 'صدف‌چین ساحل',
    icon: '🐚',
    hint: 'برو ساحل و ۳ جا رو بکن',
    goal: 3,
    counter: 'beachTreasure',
    reward: 'outfit:beach',
    rewardName: 'لباس ساحلی',
  },
  {
    id: 'headbang',
    name: 'هدبنگر',
    icon: '🤘',
    hint: 'آهنگ متال رو روشن کن و ۱۵ ثانیه باهاش باش',
    goal: 15,
    counter: 'metalTime',
    reward: 'hat:metal',
    rewardName: 'کلاه متال',
  },
  {
    id: 'wishStars',
    name: 'شهاب‌گیر',
    icon: '🌠',
    hint: 'موقع بارش شهاب، ۳ تا شهاب بگیر',
    goal: 3,
    counter: 'wish',
    reward: 'outfit:aurora',
    rewardName: 'لباس شفق',
  },
];

/* ------------------------------------------------------------------ */
/*  Event engine                                                       */
/* ------------------------------------------------------------------ */

const GAP_WORLD = 38;      // seconds between ambient world events
const GAP_FESTIVAL = 95;   // seconds between festivals
const GAP_QUEST = 26;      // pause between quests

export class EventEngine {
  /**
   * @param {object} opts
   * @param {(text:string, ms?:number)=>void} opts.toast
   * @param {(quest:object)=>void} opts.onQuestStart
   * @param {(quest:object)=>void} opts.onQuestProgress
   * @param {(quest:object)=>void} opts.onQuestDone
   * @param {(ev:object)=>void} opts.onWorldEvent
   * @param {(fest:object)=>void} opts.onFestival
   * @param {(state:object)=>void} opts.onStateChange
   */
  constructor(opts = {}) {
    this.opts = opts;
    this.t = 0;
    this.enabled = true;

    // friendly pacing: let the player settle into the island first
    this.worldTimer = 30;
    this.festivalTimer = 80;
    this.questTimer = 20;

    this.world = null;        // { def, timeLeft }
    this.festival = null;     // { def, timeLeft, quest }
    this.quest = null;        // { def, count }

    // counters that quests can watch
    this.counters = {
      mushroom: 0,
      star: 0,
      jump: 0,
      landmark: 0,
      naseem: 0,
      beach: 0,
      metalTime: 0,
      meteor: 0,
      // landmark activities
      hillStar: 0,
      beachTreasure: 0,
      // event activities
      wish: 0,
      petal: 0,
      fogFind: 0,
      auroraCharge: 0,
    };

    this.completedQuests = new Set();
    this.rewards = new Set();       // 'hat:crown' | 'outfit:party'
    this.stamps = new Set();        // album stamps

    this.questPool = [...QUESTS];
    this.worldPool = [...WORLD_EVENTS];
    this.festivalPool = [...FESTIVALS];
  }

  /* ---------------- public: count something ---------------- */
  /** Bump a counter. Quests listening on it make progress. */
  bump(key, amount = 1) {
    if (key in this.counters) this.counters[key] += amount;
    if (this.quest && this.quest.def.counter === key) {
      this.quest.count += amount;
      this.opts.onQuestProgress?.(this.quest);
      if (this.quest.count >= this.quest.def.goal) this.finishQuest();
    }
  }

  /* ---------------- public: manual triggers ---------------- */
  triggerWorldEvent(id) {
    const def = this.worldPool.find((e) => e.id === id) || this.worldPool[0];
    if (!def || this.world) return false;
    this.world = { def, timeLeft: def.dur, elapsed: 0 };
    this.opts.onWorldEvent?.(def);
    this.emitState();
    return true;
  }

  triggerFestival(id) {
    const def = this.festivalPool.find((e) => e.id === id) || this.festivalPool[0];
    if (!def || this.festival) return false;
    const quest = QUESTS.find((q) => q.id === def.quest) || null;
    this.festival = { def, timeLeft: 75, quest: quest ? { def: quest, count: 0 } : null };
    this.opts.onFestival?.(def, quest);
    this.emitState();
    return true;
  }

  startQuest(id) {
    if (this.quest) return false;
    const def = id ? QUESTS.find((q) => q.id === id) : this.pickQuest();
    if (!def) return false;
    this.quest = { def, count: 0 };
    this.opts.onQuestStart?.(def);
    this.emitState();
    return true;
  }

  pickQuest() {
    const remaining = this.questPool.filter((q) => !this.completedQuests.has(q.id));
    const pool = remaining.length ? remaining : QUESTS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  finishQuest() {
    if (!this.quest) return;
    const { def } = this.quest;
    this.completedQuests.add(def.id);
    this.grantReward(def.reward, def.rewardName);
    this.stamps.add(`quest:${def.id}`);
    this.opts.onQuestDone?.(def, this.quest.count);
    this.quest = null;
    this.questTimer = GAP_QUEST;
    this.emitState();
  }

  grantReward(reward, name) {
    if (!reward) return;
    const isNew = !this.rewards.has(reward);
    this.rewards.add(reward);
    if (isNew && name) {
      this.opts.toast?.(`🎁 جایزه گرفتی: ${name}!`, 2600);
      this.stamps.add(`reward:${reward}`);
    }
  }

  get unlockedHats() {
    return [...this.rewards].filter((r) => r.startsWith('hat:')).map((r) => r.slice(4));
  }

  get unlockedOutfits() {
    return [...this.rewards].filter((r) => r.startsWith('outfit:')).map((r) => r.slice(7));
  }

  emitState() {
    this.opts.onStateChange?.(this.state());
  }

  state() {
    return {
      world: this.world ? { def: this.world.def, timeLeft: this.world.timeLeft } : null,
      festival: this.festival
        ? { def: this.festival.def, timeLeft: this.festival.timeLeft, quest: this.festival.quest }
        : null,
      quest: this.quest,
      rewards: [...this.rewards],
      stamps: [...this.stamps],
      completed: [...this.completedQuests],
    };
  }

  /* ---------------- tick ---------------- */
  update(dt, player = null) {
    if (!this.enabled) return;
    this.t += dt;

    // ---- world event life cycle ----
    if (this.world) {
      this.world.timeLeft -= dt;
      this.world.elapsed += dt;
      if (this.world.timeLeft <= 0) {
        const ended = this.world.def;
        this.world = null;
        this.opts.onWorldEvent?.(null, ended);
        this.worldTimer = GAP_WORLD;
        this.emitState();
      }
    } else {
      this.worldTimer -= dt;
      if (this.worldTimer <= 0) this.triggerWorldEvent();
    }

    // ---- festival life cycle ----
    if (this.festival) {
      this.festival.timeLeft -= dt;
      if (this.festival.quest) {
        // festival quests progress from the same counters
        const q = this.festival.quest;
        const counter = q.def.counter;
        if (counter && counter in this.counters) {
          const want = Math.min(this.counters[counter], q.def.goal);
          if (want > q.count) {
            q.count = want;
            if (q.count >= q.def.goal) {
              this.grantReward(q.def.reward, q.def.rewardName);
              this.stamps.add(`festival:${this.festival.def.id}`);
              this.opts.onQuestDone?.(q.def, q.count);
            }
          }
        }
      }
      if (this.festival.timeLeft <= 0) {
        const ended = this.festival.def;
        this.festival = null;
        this.opts.onFestival?.(null, null, ended);
        this.festivalTimer = GAP_FESTIVAL;
        this.emitState();
      }
    } else {
      this.festivalTimer -= dt;
      if (this.festivalTimer <= 0) this.triggerFestival();
    }

    // ---- quest life cycle ----
    if (this.quest) {
      // no countdown: quests wait for the player, but announce every 10s
      this.quest.elapsed = (this.quest.elapsed || 0) + dt;
    } else {
      this.questTimer -= dt;
      if (this.questTimer <= 0 && this.completedQuests.size < QUESTS.length) {
        this.startQuest();
      }
    }
  }
}
