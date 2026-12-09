/* تست حالت آفلاین — موتور بازی + ربات‌های روح ایرانی (بدون مرورگر) */
'use strict';

const { Game } = require('../src/game.js');
const { BotDriver, BOT_DEFS } = require('../src/bots.js');
const S = require('../public/js/shared.js');

function assert(cond, msg) {
  if (!cond) { console.error('❌ FAIL: ' + msg); process.exit(1); }
}

const g = new Game();
const human = g.addPlayer({ transport: 'local' }, 'انسان');
assert(human && human.id, 'addPlayer انسان');

const bots = [];
for (const d of BOT_DEFS.slice(0, 5)) {
  const b = g.addPlayer({ transport: 'local' }, d.name);
  assert(b && b.id, 'addPlayer ' + d.name);
  bots.push(b.id);
}
assert(g.players.size === 6, 'باید ۶ بازیکن باشد (انسان + ۵ روح) — ' + g.players.size);

const driver = new BotDriver(g, bots);
const t0 = Date.now();
let shots = 0, hits = 0, kills = 0;
const spawnPos = new Map();
for (const id of bots) {
  const p = g.players.get(id);
  spawnPos.set(id, { x: p.x, y: p.y });
}

const STEPS = 3600; // ~۲ دقیقه شبیه‌سازی
for (let i = 0; i < STEPS; i++) {
  const now = t0 + i * 33;
  // انسان هم بازی می‌کند (حرکت مارپیچی + شلیک)
  g.setInput(human.id, {
    u: i % 30 < 15, d: i % 30 >= 15,
    l: (i / 2) % 30 < 15, r: (i / 2) % 30 >= 15,
    a: i * 0.07, f: i % 4 === 0, rl: false,
  }, now);
  driver.tick(now, 0.033);
  g.tick(now);
  const snap = g.snapshot(now);
  for (const ev of snap.ev) {
    if (ev.k === 'shot' && bots.includes(ev.id)) shots++;
    if (ev.k === 'hit') hits++;
    if (ev.k === 'kill') kills++;
  }
  if (i % 100 === 0) {
    for (const p of g.players.values()) {
      assert(Number.isFinite(p.x) && Number.isFinite(p.y), 'مکان نامعتبر: ' + p.n);
      assert(p.x >= 0 && p.x <= S.WORLD.w && p.y >= 0 && p.y <= S.WORLD.h, 'خارج از میدان: ' + p.n);
      assert(Number.isFinite(p.vx || 0) && Number.isFinite(p.vy || 0), 'سرعت نامعتبر: ' + p.n);
    }
  }
}

console.log(`  روح‌ها: ${shots} شلیک، ${hits} اصابت، ${kills} کشته در ${STEPS} قدم`);

assert(shots > 100, 'روح‌ها باید شلیک کنند — ' + shots);
assert(hits > 8, 'روح‌ها باید بزنند — ' + hits);
assert(kills >= 1, 'روح‌ها باید کشته ثبت کنند — ' + kills);

// حرکت: روح‌ها از نقطه شروع جابه‌جا شده‌اند
let moved = 0;
for (const id of bots) {
  const p = g.players.get(id);
  const s0 = spawnPos.get(id);
  if (Math.hypot(p.x - s0.x, p.y - s0.y) > 60) moved++;
}
assert(moved >= 3, 'روح‌ها باید حرکت کنند — ' + moved + '/5');

console.log('✅ offline: موتور آفلاین + ربات‌های روح سالم‌اند');
