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
