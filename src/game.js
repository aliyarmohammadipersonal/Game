/* منطق بازی — سرور معتبر (authoritative) */
'use strict';

const S = require('../public/js/shared.js');

const COLORS = ['#22d3ee', '#f472b6', '#facc15', '#4ade80', '#a78bfa', '#fb923c', '#38bdf8', '#f87171'];
const MAX_PLAYERS = 16;
const MAX_POWERUPS = 6;
const POWERUP_INTERVAL = 6500;

class Game {
  constructor() {
    this.players = new Map();
    this.bullets = new Map();
    this.powerups = new Map();
    this.events = [];
    this.idSeq = 1;
    this.colorSeq = 0;
    this.lastTick = 0;
    this.lastPowerup = Date.now();
  }

  /* ---------- بازیکن ---------- */

  addPlayer(meta, name) {
    if (this.players.size >= MAX_PLAYERS) return null;
    const now = Date.now();
    const id = 'p' + this.idSeq++;
    const spawn = S.findSpawn(S.OBSTACLES, S.WORLD, [...this.players.values()]);
    const p = {
      id,
      transport: (meta && meta.transport) || 'ws',
      ws: (meta && meta.ws) || null,
      token: (meta && meta.token) || null,
      lastSeen: now,
      name: S.sanitizeName(name),
      x: spawn.x, y: spawn.y, a: 0,
      z: 0, vz: 0, grounded: true,
      hp: S.PLAYER.hp, alive: true, respawnAt: 0,
      weapon: 'pistol', ammo: S.WEAPONS.pistol.mag,
      reloading: 0, nextShot: 0, speedUntil: 0,
      vx: 0, vy: 0, // سرعت فعلی (فیزیک نرم + لیز خوردن ضربه)
      input: { u: 0, d: 0, l: 0, r: 0, a: 0, f: 0, rl: 0, j: 0, jp: 0 },
      kills: 0, deaths: 0,
      color: COLORS[this.colorSeq++ % COLORS.length],
      msgCount: 0, windowStart: now,
    };
    this.players.set(id, p);
    this.events.push({ k: 'join', id, n: p.name, c: p.color });
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.events.push({ k: 'leave', id, n: p.name });
  }

  rateOk(p, now) {
    if (now - p.windowStart > 1000) { p.windowStart = now; p.msgCount = 0; }
    return ++p.msgCount <= 130;
  }

  setInput(id, msg, now) {
    const p = this.players.get(id);
    if (!p || !p.alive) return;
    if (!this.rateOk(p, now)) return;
    const i = p.input;
    i.u = msg.u ? 1 : 0;
    i.d = msg.d ? 1 : 0;
    i.l = msg.l ? 1 : 0;
    i.r = msg.r ? 1 : 0;
    i.f = msg.f ? 1 : 0;
    i.rl = msg.rl ? 1 : 0;
    const jump = msg.j ? 1 : 0;
    if (jump && !i.j) i.jp = 1; // پرش با لبهٔ فشردن، نه تکرار خودکار هنگام نگه‌داشتن
    i.j = jump;
    if (typeof msg.a === 'number' && isFinite(msg.a)) i.a = msg.a;
  }

  /* ---------- حلقه بازی ---------- */

  tick(now) {
    if (!this.lastTick) this.lastTick = now;
    const dt = Math.min((now - this.lastTick) / 1000, 0.1);
    this.lastTick = now;

    for (const p of this.players.values()) {
      if (!p.alive) {
        if (now >= p.respawnAt) this.respawn(p, now);
        continue;
      }
      this.stepPlayer(p, now, dt);
    }
    this.stepBullets(dt, now);
    this.stepPowerups(now);
  }

  stepPlayer(p, now, dt) {
    const W = S.WEAPONS[p.weapon];
    const i = p.input;

    // خشاب‌گذاری
    if (p.reloading && now >= p.reloading) {
      p.ammo = W.mag;
      p.reloading = 0;
    }
    if (i.rl && !p.reloading && p.ammo < W.mag) {
      p.reloading = now + W.reload;
    }

    // حرکت نرم با شتاب‌دهی تدریجی
    let tvx = 0, tvy = 0;
    let dx = (i.r ? 1 : 0) - (i.l ? 1 : 0);
    let dy = (i.d ? 1 : 0) - (i.u ? 1 : 0);
    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      const speed = S.PLAYER.speed * (now < p.speedUntil ? 1.35 : 1);
      tvx = (dx / len) * speed;
      tvy = (dy / len) * speed;
    }
    // پرش عمودی: ارتفاع کافی اجازه می‌دهد از دیوار بگذریم یا روی سکوی پارکور فرود بیاییم.
    const jumpRequested = !!i.jp;
    i.jp = 0;
    const wasGrounded = p.grounded;
    const jumpVelocity = wasGrounded && jumpRequested ? S.JUMP_VELOCITY : p.vz;
    const airborneForMove = !wasGrounded || (wasGrounded && jumpRequested);
    const moveHeight = airborneForMove
      ? Math.max(p.z, p.z + jumpVelocity * dt - 0.5 * S.GRAVITY * dt * dt)
      : p.z;
    const mv = S.moveWithVel(
      p.x, p.y, p.vx, p.vy, tvx, tvy, dt, S.PLAYER.r, S.OBSTACLES, S.WORLD,
      S.MOVE_ACCEL, moveHeight,
    );
    p.x = mv.x; p.y = mv.y; p.vx = mv.vx; p.vy = mv.vy;
    const support = S.surfaceHeightAt(p.x, p.y, S.OBSTACLES, S.PLAYER.r * 0.8);
    const vz = S.stepVertical(p.z, p.vz, wasGrounded, jumpRequested, support, dt);
    p.z = vz.z; p.vz = vz.vz; p.grounded = vz.grounded;
    if (typeof i.a === 'number') p.a = i.a;

    // تیراندازی
    if (p.ammo <= 0 && !p.reloading) {
      p.reloading = now + W.reload;
    }
    if (i.f && now >= p.nextShot && !p.reloading && p.ammo > 0) {
      this.fire(p, now);
    }
  }

  fire(p, now) {
    const W = S.WEAPONS[p.weapon];
    p.nextShot = now + W.rate;
    p.ammo--;
    const mx = p.x + Math.cos(p.a) * (S.PLAYER.r + 8);
    const my = p.y + Math.sin(p.a) * (S.PLAYER.r + 8);
    for (let k = 0; k < W.pellets; k++) {
      let ang = p.a + (Math.random() - 0.5) * 2 * W.spread;
      if (W.pellets > 1) {
        const fan = (k / (W.pellets - 1) - 0.5) * 2 * W.spread;
        ang = p.a + fan + (Math.random() - 0.5) * 0.06;
      }
      const id = 'b' + this.idSeq++;
      this.bullets.set(id, {
        id,
        x: mx, y: my, z: p.z + S.BULLET_HEIGHT,
        vx: Math.cos(ang) * W.speed,
        vy: Math.sin(ang) * W.speed,
        o: p.id, w: p.weapon, dmg: W.dmg,
        born: now, life: 0,
      });
    }
    this.events.push({ k: 'shot', id: p.id, a: Math.round(p.a * 100) / 100, w: p.weapon });
  }

  stepBullets(dt, now) {
    const dead = [];
    for (const b of this.bullets.values()) {
      const travel = Math.hypot(b.vx, b.vy) * dt;
      const steps = Math.max(1, Math.ceil(travel / 12));
      const sdt = dt / steps;
      let remove = false;

      for (let s = 0; s < steps && !remove; s++) {
        const px = b.x, py = b.y;
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;

        if (b.x < 0 || b.y < 0 || b.x > S.WORLD.w || b.y > S.WORLD.h) {
          remove = true;
          break;
        }
        for (let oi = 0; oi < S.OBSTACLES.length; oi++) {
          const wall = S.OBSTACLES[oi];
          const top = Number.isFinite(wall.height) ? wall.height : 22;
          if ((Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT) <= top && S.pointHitsRect(b.x, b.y, wall, 3)) {
            remove = true;
            this.events.push({ k: 'wall', x: S.r1(b.x), y: S.r1(b.y) });
            break;
          }
        }
        if (remove) break;

        for (const p of this.players.values()) {
          if (!p.alive || p.id === b.o) continue;
          const bulletZ = Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT;
          if (bulletZ < p.z - 3 || bulletZ > p.z + S.PLAYER.height + 3) continue;
          if (S.segHitsCircle(px, py, b.x, b.y, p.x, p.y, S.PLAYER.r + 3)) {
            this.damage(p, b, now);
            remove = true;
            break;
          }
        }
      }

      b.life += dt;
      if (remove || b.life > 2.2) dead.push(b.id);
    }
    for (const id of dead) this.bullets.delete(id);
  }

  damage(p, b, now) {
    if (!p.alive) return;
    p.hp -= b.dmg;

    // لیز خوردن نرم ناشی از برخورد گلوله (فیزیک جذاب)
    const bl = Math.hypot(b.vx, b.vy) || 1;
    const kb = b.w === 'sniper' ? 300 : b.w === 'shotgun' ? 200 : b.w === 'smg' ? 90 : 130;
    p.vx = (p.vx || 0) + (b.vx / bl) * kb;
    p.vy = (p.vy || 0) + (b.vy / bl) * kb;

    this.events.push({ k: 'hit', t: p.id, by: b.o, dmg: b.dmg, x: S.r1(p.x), y: S.r1(p.y) });
    if (p.hp <= 0) {
      p.hp = 0;
      p.alive = false;
      p.deaths++;
      p.respawnAt = now + S.PLAYER.respawnMs;
      const killer = this.players.get(b.o);
      if (killer && killer.id !== p.id) killer.kills++;
      this.events.push({
        k: 'kill', by: b.o, d: p.id, wd: b.w,
        ra: p.respawnAt, x: S.r1(p.x), y: S.r1(p.y), c: p.color, n: p.name,
      });
    }
  }

  respawn(p, now) {
    const spawn = S.findSpawn(S.OBSTACLES, S.WORLD, [...this.players.values()]);
    p.x = spawn.x; p.y = spawn.y;
    p.z = 0; p.vz = 0; p.grounded = true;
    p.hp = S.PLAYER.hp;
    p.alive = true;
    p.respawnAt = 0;
    p.weapon = 'pistol';
    p.ammo = S.WEAPONS.pistol.mag;
    p.reloading = 0;
    p.speedUntil = 0;
    p.vx = 0; p.vy = 0;
    p.nextShot = now + 300;
    this.events.push({ k: 'rsp', id: p.id, x: spawn.x, y: spawn.y });
  }

  /* ---------- آیتم‌ها ---------- */

  stepPowerups(now) {
    if (this.powerups.size < MAX_POWERUPS && now - this.lastPowerup > POWERUP_INTERVAL) {
      this.lastPowerup = now;
      const players = [...this.players.values()];
      const platforms = S.OBSTACLES.filter(o => o.parkour && o.w >= 44 && o.h >= 44);
      let spot;
      if (platforms.length && Math.random() < 0.35) {
        const platform = platforms[Math.floor(Math.random() * platforms.length)];
        spot = {
          x: Math.round(platform.x + platform.w / 2),
          y: Math.round(platform.y + platform.h / 2),
          z: platform.height,
        };
      } else {
        const ground = S.findSpawn(S.OBSTACLES, S.WORLD, [], 60);
        spot = { x: ground.x, y: ground.y, z: 0 };
      }
      const far = players.every(p => !p.alive || Math.hypot(p.x - spot.x, p.y - spot.y) > 110);
      if (far) {
        const roll = Math.random();
        const type = roll < 0.2 ? 'health'
          : roll < 0.34 ? 'speed'
          : roll < 0.46 ? 'smg'
          : roll < 0.57 ? 'shotgun'
          : roll < 0.67 ? 'sniper'
          : roll < 0.79 ? 'rifle'
          : roll < 0.9 ? 'revolver'
          : 'crossbow';
        const id = 'u' + this.idSeq++;
        this.powerups.set(id, { id, type, x: spot.x, y: spot.y, z: spot.z, born: now });
      }
    }
    const taken = [];
    for (const pu of this.powerups.values()) {
      for (const p of this.players.values()) {
        if (!p.alive) continue;
        if (Math.abs(p.z - (Number.isFinite(pu.z) ? pu.z : 0)) > 24) continue;
        if (Math.hypot(p.x - pu.x, p.y - pu.y) >= S.PLAYER.r + 15) continue;
        if (pu.type === 'health' && p.hp >= S.PLAYER.hp) continue;
        if (pu.type === 'health') {
          p.hp = Math.min(S.PLAYER.hp, p.hp + 45);
        } else if (pu.type === 'speed') {
          p.speedUntil = now + 8000;
        } else {
          p.weapon = pu.type;
          p.ammo = S.WEAPONS[pu.type].mag;
          p.reloading = 0;
          p.nextShot = Math.min(p.nextShot, now + 150);
        }
        this.events.push({ k: 'pick', id: p.id, ty: pu.type, x: S.r1(pu.x), y: S.r1(pu.y) });
        taken.push(pu.id);
        break;
      }
    }
    for (const id of taken) this.powerups.delete(id);
  }

  /* ---------- خروجی ---------- */

  snapshot(now) {
    const players = [];
    for (const p of this.players.values()) {
      players.push({
        id: p.id, n: p.name, c: p.color,
        x: S.r1(p.x), y: S.r1(p.y), z: S.r1(p.z), vz: S.r1(p.vz), gr: p.grounded ? 1 : 0,
        a: Math.round(p.a * 100) / 100,
        hp: Math.max(0, Math.round(p.hp)), w: p.weapon, am: p.ammo,
        rl: p.reloading ? 1 : 0, al: p.alive ? 1 : 0,
        sp: now < p.speedUntil ? 1 : 0,
        k: p.kills, d: p.deaths,
      });
    }
    const bullets = [];
    for (const b of this.bullets.values()) {
      bullets.push({
        id: b.id, x: S.r1(b.x), y: S.r1(b.y), z: S.r1(Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT),
        vx: Math.round(b.vx), vy: Math.round(b.vy),
        o: b.o, w: b.w,
      });
    }
    const powerups = [];
    for (const pu of this.powerups.values()) {
      powerups.push({ id: pu.id, ty: pu.type, x: pu.x, y: pu.y, z: Number.isFinite(pu.z) ? pu.z : 0 });
    }
    return {
      t: 'state',
      now,
      players,
      bullets,
      powerups,
      ev: this.events.length ? this.events.splice(0, 400) : [],
    };
  }
}

module.exports = { Game, MAX_PLAYERS };
