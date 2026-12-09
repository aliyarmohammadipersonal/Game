/* تست منطق بازی سرور — بدون شبکه */
'use strict';

const { Game } = require('../src/game.js');
const S = require('../public/js/shared.js');

let failed = 0;
function assert(cond, msg) {
  if (cond) {
    console.log('  ✅ ' + msg);
  } else {
    failed++;
    console.log('  ❌ ' + msg);
  }
}

const fakeWs = { readyState: 1, send() {} };

console.log('— تست تولد و نام —');
{
  const g = new Game();
  const a = g.addPlayer(fakeWs, '  <b>الف</b>  ');
  assert(a !== null, 'بازیکن اضافه شد');
  assert(!a.name.includes('<') && !a.name.includes('>'), 'نام پاک‌سازی شد: ' + JSON.stringify(a.name));
  assert(a.hp === 100, 'سلامتی اولیه 100');
  assert(a.alive, 'زنده است');
  const occupied = g.players.values();
  const clear = S.circleHitsRect(a.x, a.y, S.PLAYER.r, S.OBSTACLES[0]);
  assert(!S.OBSTACLES.some(o => S.circleHitsRect(a.x, a.y, S.PLAYER.r, o)), 'در مانع تولد نشده');
  void occupied;
}

console.log('— تست شلیک، برخورد و کشتن —');
{
  const g = new Game();
  const a = g.addPlayer(fakeWs, 'تیرانداز');
  const b = g.addPlayer(fakeWs, 'قربانی');
  // مسیر تیر قطعی و باز: کانال افقی y=1300 (زیر همه موانع)
  a.x = 300; a.y = 1300;
  b.x = 400; b.y = 1300;
  a.input.a = 0; // راست — مستقیم به سمت b
  a.input.f = 1;

  const t0 = Date.now();
  for (let i = 0; i < 90; i++) g.tick(t0 + i * 33);

  const snap = g.snapshot(t0 + 90 * 33);
  const hits = snap.ev.filter(e => e.k === 'hit');
  const kills = snap.ev.filter(e => e.k === 'kill');
  assert(hits.length > 0, `گلوله برخورد کرد (${hits.length} برخورد)`);
  assert(kills.length === 1, 'دقیقاً یک کشته ثبت شد');
  assert(a.kills === 1, 'امتیاز کشته به تیرانداز رسید');
  assert(b.deaths === 1, 'مرگ قربانی ثبت شد');
  const bState = snap.players.find(p => p.id === b.id);
  assert(bState.al === 0, 'قربانی مرده نمایش داده می‌شود');

  // تولد دوباره پس از 3 ثانیه
  g.tick(t0 + 90 * 33 + 3200);
  const snap2 = g.snapshot(t0 + 90 * 33 + 3300);
  const b2 = snap2.players.find(p => p.id === b.id);
  assert(b2.al === 1 && b2.hp === 100, 'تولد دوباره بعد از 3 ثانیه');
}

console.log('— تست گلوله به دیوار —');
{
  const g = new Game();
  const a = g.addPlayer(fakeWs, 'تیر');
  // شلیک قطعی به سمت بالا از کانال پایین — به مانع مرکزی/پایینی می‌خورد
  a.x = 1000; a.y = 1300;
  a.input.a = -Math.PI / 2;
  a.input.f = 1;
  const t0 = Date.now();
  let sawWall = false, bulletsGone = false;
  for (let i = 0; i < 200; i++) {
    g.tick(t0 + i * 33);
    const snap = g.snapshot(t0 + i * 33);
    if (snap.ev.some(e => e.k === 'wall')) sawWall = true;
    if (sawWall && snap.bullets.length === 0) { bulletsGone = true; break; }
  }
  assert(sawWall, 'برخورد گلوله با دیوار ثبت شد');
  assert(bulletsGone, 'گلوله‌ها بعد از برخورد حذف شدند');
}

console.log('— تست تیراندازی از ارتفاع پارکور —');
{
  const high = new Game();
  high.bullets.set('above', {
    id: 'above', x: 900, y: 700, z: 60, vx: 760, vy: 0,
    o: 'shooter', w: 'rifle', dmg: S.WEAPONS.rifle.dmg, life: 0,
  });
  high.stepBullets(0.12, Date.now());
  assert(high.bullets.has('above'), 'گلولهٔ بالای جعبه از روی مانع رد می‌شود');

  const low = new Game();
  low.bullets.set('ground', {
    id: 'ground', x: 900, y: 700, z: S.BULLET_HEIGHT, vx: 760, vy: 0,
    o: 'shooter', w: 'pistol', dmg: S.WEAPONS.pistol.dmg, life: 0,
  });
  low.stepBullets(0.12, Date.now());
  assert(!low.bullets.has('ground'), 'گلولهٔ زمینی همچنان به جعبه برخورد می‌کند');
}

console.log('— تست آیتم‌ها —');
{
  const g = new Game();
  g.addPlayer(fakeWs, 'الف');
  const t0 = Date.now();
  let spawned = false;
  for (let i = 0; i < 400; i++) {
    g.tick(t0 + i * 100); // با فاصله زمانی بیشتر تا تولید آیتم سریع‌تر شود
    const snap = g.snapshot(t0 + i * 100);
    if (snap.powerups.length > 0) { spawned = true; break; }
  }
  assert(spawned, 'آیتم روی زمین تولید شد');
}

console.log('— تست لوت قابل‌برداشت روی سکو —');
{
  const g = new Game();
  const now = Date.now();
  g.lastPowerup = now - 7000;
  const random = Math.random;
  Math.random = () => 0; // مسیر قطعی: انتخاب اولین سکوی پارکور
  g.stepPowerups(now);
  Math.random = random;
  const pu = [...g.powerups.values()][0];
  assert(pu && pu.z > 0, 'جعبهٔ اسلحه روی ارتفاع سکوی پارکور تولید می‌شود');
}

console.log('— تست جعبهٔ سلاح روی سکوی پارکور —');
{
  const g = new Game();
  const a = g.addPlayer(fakeWs, 'سلاح');
  const platform = S.OBSTACLES.find(o => o.parkour && o.w >= 44 && o.h >= 44);
  a.x = platform.x + platform.w / 2;
  a.y = platform.y + platform.h / 2;
  a.z = platform.height; a.grounded = true;
  const now = Date.now();
  g.lastPowerup = now + 5000;
  g.powerups.set('test-rifle', { id: 'test-rifle', type: 'rifle', x: a.x, y: a.y, z: a.z });
  g.stepPowerups(now);
  assert(a.weapon === 'rifle' && a.ammo === S.WEAPONS.rifle.mag, 'جعبه روی سکو تفنگ تهاجمی می‌دهد');
}

console.log('— تست پرش، فرود روی سکو و عبور از مانع —');
{
  assert(S.OBSTACLES.length >= 24, 'موانع/سکوهای پارکور به نقشه اضافه شدند');
  assert(Object.keys(S.WEAPONS).length >= 7, 'هفت سلاح برای لوت وجود دارد');
  const g = new Game();
  const a = g.addPlayer(fakeWs, 'پارکور');
  a.x = 800; a.y = 700; a.vx = 0; a.vy = 0;
  const t0 = Date.now();
  g.lastTick = t0;
  let sawAir = false, landedOnBox = false, crossedBox = false;
  for (let i = 1; i <= 45; i++) {
    // Space را نگه می‌داریم: باید یک پرش کند، نه پرش خودکارِ تکراری.
    g.setInput(a.id, { r: 1, j: true, a: 0 }, t0 + i * 33);
    g.tick(t0 + i * 33);
    if (a.z > 1) sawAir = true;
    if (a.grounded && a.z >= 40 && a.x > 910 && a.x < 1090) landedOnBox = true;
    if (a.x > 1106) crossedBox = true;
  }
  assert(sawAir, 'Space بازیکن را از زمین بلند کرد');
  assert(landedOnBox, 'بازیکن روی جعبهٔ مرکزی فرود آمد');
  assert(crossedBox, 'بازیکن از روی جعبهٔ مرکزی عبور کرد');

  const held = new Game();
  const b = held.addPlayer(fakeWs, 'پرش یک‌باره');
  b.x = 320; b.y = 500; b.vx = 0; b.vy = 0;
  const t1 = Date.now();
  held.lastTick = t1;
  for (let i = 1; i <= 36; i++) {
    held.setInput(b.id, { j: true }, t1 + i * 33);
    held.tick(t1 + i * 33);
  }
  assert(b.grounded && b.z === 0, 'نگه‌داشتن Space باعث پرش تکراری نشد');
}

console.log('— تست حرکت و برخورد با مانع —');
{
  const g = new Game();
  const a = g.addPlayer(fakeWs, 'حرکت');
  // حرکت طولانی به راست — نباید از دنیا بیرون بزند یا داخل مانع برود
  a.input.r = 1;
  const t0 = Date.now();
  for (let i = 0; i < 300; i++) g.tick(t0 + i * 33);
  assert(a.x >= S.PLAYER.r && a.x <= S.WORLD.w - S.PLAYER.r, 'در مرزهای جهان ماند: ' + Math.round(a.x));
  assert(!S.OBSTACLES.some(o => S.circleHitsRect(a.x, a.y, S.PLAYER.r, o)), 'وارد مانع نشد');
}

console.log('— تست محدودیت بازیکن —');
{
  const g = new Game();
  for (let i = 0; i < 16; i++) g.addPlayer(fakeWs, 'n' + i);
  const extra = g.addPlayer(fakeWs, 'extra');
  assert(extra === null, 'سقف 16 بازیکن اعمال شد');
}

console.log('');
if (failed) {
  console.log(`❌ ${failed} تست رد شد`);
  process.exit(1);
} else {
  console.log('✅ همه تست‌های منطق پاس شد');
}
