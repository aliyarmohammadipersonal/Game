/* منطق مشترک بین سرور و کلاینت — هم در مرورگر و هم در Node کار می‌کند */
(function (root, factory) {
  const mod = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  root.SHARED = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WORLD = { w: 2000, h: 1400 };
  const TICK_MS = 1000 / 30;

  const PLAYER = {
    r: 16,
    height: 30,
    speed: 240,
    hp: 100,
    respawnMs: 3000,
    spawnGap: 160,
  };

  const JUMP_VELOCITY = 430;
  const GRAVITY = 980;
  const BULLET_HEIGHT = 15;

  const WEAPONS = {
    pistol: {
      key: 'pistol', name: 'تپانچه', dmg: 26, rate: 340, speed: 760,
      mag: 14, reload: 1100, spread: 0.035, pellets: 1, color: '#ffd166',
    },
    smg: {
      key: 'smg', name: 'مسلسل', dmg: 12, rate: 95, speed: 800,
      mag: 32, reload: 1500, spread: 0.1, pellets: 1, color: '#06d6a0',
    },
    shotgun: {
      key: 'shotgun', name: 'شات‌گان', dmg: 11, rate: 950, speed: 680,
      mag: 6, reload: 2100, spread: 0.3, pellets: 6, color: '#ef476f',
    },
    sniper: {
      key: 'sniper', name: 'تک‌تیرانداز', dmg: 75, rate: 1450, speed: 1300,
      mag: 5, reload: 2300, spread: 0.006, pellets: 1, color: '#a78bfa',
    },
    rifle: {
      key: 'rifle', name: 'تفنگ تهاجمی', dmg: 18, rate: 145, speed: 1040,
      mag: 30, reload: 1650, spread: 0.055, pellets: 1, color: '#38bdf8',
    },
    revolver: {
      key: 'revolver', name: 'هفت‌تیر', dmg: 48, rate: 520, speed: 930,
      mag: 6, reload: 1450, spread: 0.024, pellets: 1, color: '#fbbf24',
    },
    crossbow: {
      key: 'crossbow', name: 'کمان پولادی', dmg: 58, rate: 850, speed: 1500,
      mag: 4, reload: 1850, spread: 0.012, pellets: 1, color: '#e2e8f0',
    },
  };

  const POWERUP_TYPES = ['health', 'speed', 'smg', 'shotgun', 'sniper', 'rifle', 'revolver', 'crossbow'];

  // ارتفاع هر سکو/مانع در واحدهای سه‌بعدی؛ سکوهای مشخص‌شده، جای فرود و جعبه‌های پارکورند.
  const OBSTACLES = [
    { x: 910, y: 610, w: 180, h: 180, height: 44, parkour: true },
    { x: 840, y: 240, w: 320, h: 34, height: 24 },
    { x: 840, y: 1126, w: 320, h: 34, height: 24 },
    { x: 460, y: 520, w: 34, h: 360, height: 38 },
    { x: 1506, y: 520, w: 34, h: 360, height: 38 },
    { x: 220, y: 220, w: 200, h: 44, height: 28 },
    { x: 1580, y: 220, w: 200, h: 44, height: 28 },
    { x: 220, y: 1136, w: 200, h: 44, height: 28 },
    { x: 1580, y: 1136, w: 200, h: 44, height: 28 },
    { x: 660, y: 180, w: 44, h: 180, height: 46, parkour: true },
    { x: 1296, y: 180, w: 44, h: 180, height: 46, parkour: true },
    { x: 660, y: 1040, w: 44, h: 180, height: 46, parkour: true },
    { x: 1296, y: 1040, w: 44, h: 180, height: 46, parkour: true },
    { x: 180, y: 620, w: 160, h: 44, height: 30 },
    { x: 1660, y: 620, w: 160, h: 44, height: 30 },
    { x: 540, y: 385, w: 96, h: 54, height: 34, parkour: true },
    { x: 1364, y: 385, w: 96, h: 54, height: 34, parkour: true },
    { x: 540, y: 965, w: 96, h: 54, height: 34, parkour: true },
    { x: 1364, y: 965, w: 96, h: 54, height: 34, parkour: true },
    { x: 760, y: 430, w: 80, h: 42, height: 48, parkour: true },
    { x: 1160, y: 930, w: 80, h: 42, height: 48, parkour: true },
    { x: 760, y: 815, w: 80, h: 42, height: 48, parkour: true },
    { x: 1160, y: 543, w: 80, h: 42, height: 48, parkour: true },
    { x: 830, y: 510, w: 42, h: 80, height: 58, parkour: true },
    { x: 1128, y: 800, w: 42, h: 90, height: 58, parkour: true },
  ];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function sanitizeName(name) {
    if (typeof name !== 'string') return 'بازیکن';
    let clean = '';
    for (const ch of name) {
      const code = ch.codePointAt(0);
      if (code >= 32 && code !== 127 && ch !== '<' && ch !== '>') clean += ch;
    }
    clean = clean.trim().slice(0, 16);
    return clean || 'بازیکن';
  }

  function circleHitsRect(x, y, r, rect, pad) {
    const p = pad || 0;
    const cx = clamp(x, rect.x, rect.x + rect.w);
    const cy = clamp(y, rect.y, rect.y + rect.h);
    const dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy < (r + p) * (r + p);
  }

  function pointHitsRect(x, y, rect, pad) {
    const p = pad || 0;
    return x > rect.x - p && x < rect.x + rect.w + p &&
           y > rect.y - p && y < rect.y + rect.h + p;
  }

  function rectClearance(x, y, rect) {
    const cx = clamp(x, rect.x, rect.x + rect.w);
    const cy = clamp(y, rect.y, rect.y + rect.h);
    return Math.hypot(x - cx, y - cy);
  }

  function moveWithCollision(x, y, r, dx, dy, obstacles, world) {
    let nx = clamp(x + dx, r, world.w - r);
    for (let i = 0; i < obstacles.length; i++) {
      if (circleHitsRect(nx, y, r, obstacles[i])) { nx = x; break; }
    }
    let ny = clamp(y + dy, r, world.h - r);
    for (let i = 0; i < obstacles.length; i++) {
      if (circleHitsRect(nx, ny, r, obstacles[i])) { ny = y; break; }
    }
    return [nx, ny];
  }

  /* حرکت نرم (شتاب‌دهی/کاهش تدریجی) — مشترک بین سرور و کلاینت تا هماهنگ بمانند.
     tvx/tvy سرعت هدف است؛ vx/vy سرعت فعلی (برای لیز خوردن ناشی از برخورد/ضربه). */
  const MOVE_ACCEL = 9; // چند بار در ثانیه به سرعت هدف نزدیک می‌شویم

  function moveWithVel(x, y, vx, vy, tvx, tvy, dt, r, obstacles, world, accel, elevation) {
    const k = Math.min(1, (accel || MOVE_ACCEL) * dt);
    const z = Number.isFinite(elevation) ? elevation : 0;
    const blocksAtHeight = (o) => z < (Number.isFinite(o.height) ? o.height : 22) - 0.001;
    vx += (tvx - vx) * k;
    vy += (tvy - vy) * k;

    let nx = clamp(x + vx * dt, r, world.w - r);
    let hitX = false;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (blocksAtHeight(o) && circleHitsRect(nx, y, r, o)) { nx = x; hitX = true; break; }
    }
    let ny = clamp(y + vy * dt, r, world.h - r);
    let hitY = false;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (blocksAtHeight(o) && circleHitsRect(nx, ny, r, o)) { ny = y; hitY = true; break; }
    }
    if (hitX) vx = 0;
    if (hitY) vy = 0;
    return { x: nx, y: ny, vx, vy };
  }

  /* ارتفاع سکویی که زیر بازیکن است؛ برای فرود روی جعبه‌ها و سقوط از لبه */
  function surfaceHeightAt(x, y, obstacles, radius) {
    const r = radius == null ? PLAYER.r * 0.8 : Math.max(0, radius);
    let height = 0;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const top = Number.isFinite(o.height) ? o.height : 22;
      if (top > height && rectClearance(x, y, o) <= r) height = top;
    }
    return height;
  }

  /* فیزیک عمودی مشترک سرور/کلاینت — پرش فقط با فشردن تازهٔ Space */
  function stepVertical(z, vz, grounded, jumpPressed, support, dt) {
    let nextZ = Math.max(0, Number.isFinite(z) ? z : 0);
    let nextVz = Number.isFinite(vz) ? vz : 0;
    let onGround = !!grounded;
    const floor = Math.max(0, Number.isFinite(support) ? support : 0);
    const frame = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);

    if (onGround && jumpPressed) {
      nextVz = JUMP_VELOCITY;
      onGround = false;
    }
    if (onGround) {
      if (floor >= nextZ - 0.05) return { z: floor, vz: 0, grounded: true };
      onGround = false;
      nextVz = 0;
    }

    nextZ = Math.max(0, nextZ + nextVz * frame - 0.5 * GRAVITY * frame * frame);
    nextVz -= GRAVITY * frame;
    if (nextVz < 0 && nextZ <= floor + 0.5) {
      return { z: floor, vz: 0, grounded: true };
    }
    return { z: nextZ, vz: nextVz, grounded: false };
  }

  function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
  }

  function segHitsCircle(x1, y1, x2, y2, cx, cy, cr) {
    return distToSeg(cx, cy, x1, y1, x2, y2) <= cr;
  }

  function findSpawn(obstacles, world, occupied, tries) {
    tries = tries || 80;
    const margin = PLAYER.r + 44;
    for (let t = 0; t < tries; t++) {
      const x = margin + Math.random() * (world.w - margin * 2);
      const y = margin + Math.random() * (world.h - margin * 2);
      let ok = true;
      for (let i = 0; i < obstacles.length; i++) {
        if (rectClearance(x, y, obstacles[i]) < PLAYER.r + 18) { ok = false; break; }
      }
      if (!ok) continue;
      for (let i = 0; i < occupied.length; i++) {
        const o = occupied[i];
        if (o.alive === false) continue;
        if (Math.hypot(x - o.x, y - o.y) < PLAYER.spawnGap) { ok = false; break; }
      }
      if (ok) return { x: Math.round(x), y: Math.round(y) };
    }
    for (let t = 0; t < 200; t++) {
      const x = margin + Math.random() * (world.w - margin * 2);
      const y = margin + Math.random() * (world.h - margin * 2);
      let ok = true;
      for (let i = 0; i < obstacles.length; i++) {
        if (rectClearance(x, y, obstacles[i]) < PLAYER.r + 18) { ok = false; break; }
      }
      if (ok) return { x: Math.round(x), y: Math.round(y) };
    }
    return { x: world.w / 2, y: world.h / 2 };
  }

  function r1(v) { return Math.round(v * 10) / 10; }

  return {
    WORLD, TICK_MS, PLAYER, WEAPONS, POWERUP_TYPES, OBSTACLES, MOVE_ACCEL,
    JUMP_VELOCITY, GRAVITY, BULLET_HEIGHT,
    clamp, sanitizeName, circleHitsRect, pointHitsRect, rectClearance,
    moveWithCollision, moveWithVel, surfaceHeightAt, stepVertical,
    distToSeg, segHitsCircle, findSpawn, r1,
  };
});
