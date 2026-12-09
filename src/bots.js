/* هوش مصنوعی ربات‌های آفلاین — روح‌های ایرانی */
'use strict';

const S = require('../public/js/shared.js');

/* روح‌های ایرانی: نام + نوع مدل سه‌بعدی */
const BOT_DEFS = [
  { name: 'لولو', ghost: 'looloo' },
  { name: 'دیو سرخ', ghost: 'div' },
  { name: 'پری', ghost: 'peri' },
  { name: 'حاجی فیروز', ghost: 'hajji' },
  { name: 'جن سیاه', ghost: 'jinn' },
  { name: 'عفریت', ghost: 'ifrit' },
];

const TAU = Math.PI * 2;

function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

class BotDriver {
  constructor(game, botIds) {
    this.game = game;
    this.ids = botIds;
    this.st = new Map();
  }

  _state(id) {
    let s = this.st.get(id);
    if (!s) {
      s = {
        aim: Math.random() * TAU,
        retarget: 0,
        target: null,
        tLastX: 0, tLastY: 0, tLastT: 0, tVx: 0, tVy: 0,
        strafe: Math.random() < 0.5 ? 1 : -1,
        strafeAt: 0,
        wanderX: S.WORLD.w / 2, wanderY: S.WORLD.h / 2,
        wanderAt: 0,
        seed: Math.random() * 1000,
        lastX: 0, lastY: 0, lastT: 0,
        jumpAt: 0,
      };
      this.st.set(id, s);
    }
    return s;
  }

  tick(now, dt) {
    const g = this.game;
    for (const id of this.ids) {
      const p = g.players.get(id);
      if (!p) continue;
      if (!p.alive) {
        // هنگام مرگ، هدف بعدی را فراموش کن
        const s0 = this.st.get(id);
        if (s0) s0.target = null;
        continue;
      }
      const s = this._state(id);

      /* --- انتخاب هدف (هر ۴۰۰ میلی‌ثانیه) --- */
      if (now >= s.retarget || !s.target || !g.players.get(s.target)) {
        s.retarget = now + 400;
        let best = null, bestD = Infinity;
        for (const q of g.players.values()) {
          if (q.id === id || !q.alive) continue;
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < bestD) { bestD = d; best = q; }
        }
        if (best && best.id !== s.target) {
          s.target = best.id;
          s.tLastX = best.x; s.tLastY = best.y; s.tLastT = now;
          s.tVx = 0; s.tVy = 0;
        } else if (!best) {
          s.target = null;
        }
      }

      const target = s.target ? g.players.get(s.target) : null;

      /* --- پیش‌بینی سرعت هدف --- */
      let aimX = p.x, aimY = p.y, dist = 9999;
      if (target && target.alive) {
        if (now > s.tLastT) {
          const el = (now - s.tLastT) / 1000;
          if (el > 0.001 && el < 1) {
            s.tVx = s.tVx * 0.5 + ((target.x - s.tLastX) / el) * 0.5;
            s.tVy = s.tVy * 0.5 + ((target.y - s.tLastY) / el) * 0.5;
          }
          s.tLastX = target.x; s.tLastY = target.y; s.tLastT = now;
        }
        dist = Math.hypot(target.x - p.x, target.y - p.y);
        const lead = Math.min(dist / 800, 0.5); // جلوتر گرفتن
        aimX = target.x + s.tVx * lead;
        aimY = target.y + s.tVy * lead;
      } else {
        /* --- بدون هدف: گشت زدن یا دنبال آیتم --- */
        if (now >= s.wanderAt) {
          s.wanderAt = now + 3500 + Math.random() * 2500;
          // اگر آیتم نزدیک هست، برو سمت آن
          let pu = null, puD = 550;
          for (const u of g.powerups.values()) {
            const d = Math.hypot(u.x - p.x, u.y - p.y);
            if (d < puD) { puD = d; pu = u; }
          }
          if (pu && (pu.type !== 'health' || p.hp < 80)) {
            s.wanderX = pu.x; s.wanderY = pu.y;
          } else {
            s.wanderX = 120 + Math.random() * (S.WORLD.w - 240);
            s.wanderY = 120 + Math.random() * (S.WORLD.h - 240);
          }
        }
        aimX = s.wanderX; aimY = s.wanderY;
        dist = Math.hypot(aimX - p.x, aimY - p.y);
      }

      /* --- جهت حرکت با فرار از دیوار --- */
      let desiredAim = Math.atan2(aimY - p.y, aimX - p.x);
      let moveAng = desiredAim;
      if (target && target.alive) {
        // نگه فاصله: خیلی نزدیک عقب، خیلی دور جلو، وسط استریف
        if (dist < 190) moveAng += Math.PI;
        else if (dist > 460) moveAng = desiredAim;
        else {
          if (now >= s.strafeAt) {
            s.strafeAt = now + 1200 + Math.random() * 1800;
            if (Math.random() < 0.55) s.strafe *= -1;
          }
          moveAng = desiredAim + (Math.PI / 2) * s.strafe;
        }
      }

      // اگر جلوتر دیوار است، زاویه را بچرخان
      const probe = 46;
      const px = p.x + Math.cos(moveAng) * probe;
      const py = p.y + Math.sin(moveAng) * probe;
      let blocked = false;
      for (const o of S.OBSTACLES) {
        const top = Number.isFinite(o.height) ? o.height : 22;
        if (p.z < top && S.circleHitsRect(px, py, S.PLAYER.r + 4, o)) { blocked = true; break; }
      }
      const jump = blocked && p.grounded && now >= s.jumpAt;
      if (jump) s.jumpAt = now + 1100;
      if (blocked || px < 30 || py < 30 || px > S.WORLD.w - 30 || py > S.WORLD.h - 30) {
        moveAng += (s.seed % 2 < 1 ? 1 : -1) * (Math.PI / 2.3);
      }

      /* --- نشانه‌روی نرم با خطای انسان‌وار --- */
      const wobble = Math.sin(now / 420 + s.seed) * 0.05;
      const noise = target ? 0.03 : 0.12;
      const err = (Math.random() - 0.5) * noise + wobble;
      const desired = desiredAim + err;
      const turn = 7 * dt; // سرعت چرخش (رادیان/ثانیه)
      const diff = angDiff(s.aim, desired);
      s.aim += Math.max(-turn, Math.min(turn, diff));

      /* --- کلیدها --- */
      let u = false, d = false, l = false, r = false;
      const md = Math.cos(moveAng), my = Math.sin(moveAng);
      if (md > 0.35) r = true;
      if (md < -0.35) l = true;
      if (my > 0.35) d = true;
      if (my < -0.35) u = true;

      let fire = false;
      if (target && target.alive && dist < 760) {
        const align = Math.abs(angDiff(s.aim, Math.atan2(aimY - p.y, aimX - p.x)));
        fire = align < 0.13 && Math.random() < 0.85;
      }
      const W = S.WEAPONS[p.weapon];
      const rl = p.ammo < W.mag * 0.25 && Math.random() < 0.05;

      g.setInput(id, { u, d, l, r, a: s.aim, f: fire, rl, j: jump }, now);
    }
  }
}

module.exports = { BotDriver, BOT_DEFS };
