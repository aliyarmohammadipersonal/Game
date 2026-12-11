// The day cycle must move the light, and it must NEVER fight a running
// world event (both writing the sky turned it to mud once already).
import * as THREE from 'three';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };
const section = (t) => console.log(`\n— ${t}`);

globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.window = globalThis;

const { DayCycle, phaseAt } = await import('../src/dayCycle.js');

/* ------------------------------------------------------------------ */
section('phases');
const names = new Set([0.05, 0.18, 0.45, 0.78, 0.95].map((c) => phaseAt(c).phase.name));
check('there is a night phase', names.has('شب'));
check('there is a dawn phase', names.has('طلوع'));
check('there is a day phase', names.has('روز'));
check('there is a sunset phase', names.has('غروب'));
check('four distinct phases exist', names.size === 4, [...names].join(','));
check('phase lookup is stable at boundaries', phaseAt(0).phase.name === 'شب');
check('and wraps past 1', phaseAt(1.2).phase.name === phaseAt(0.2).phase.name);
check('negative clock wraps too', phaseAt(-0.1).phase.name === phaseAt(0.9).phase.name);

/* ------------------------------------------------------------------ */
section('it moves');
const c = new DayCycle({ start: 0.45 });
check('starts in daylight', c.phaseName === 'روز', c.phaseName);
const sky0 = c.sky.getHex();
const sun0 = c.sunI;

// run long enough to leave the middle of the day (0.24-0.70)
for (let i = 0; i < 60 * 240; i++) c.update(1 / 60);
check('the clock advanced', c.clock > 0.45, String(c.clock));
check('and it left the daytime window', c.phaseName !== 'روز', c.phaseName);
check('the sky colour changed', c.sky.getHex() !== sky0, `${sky0.toString(16)} -> ${c.sky.getHex().toString(16)}`);
check('the sun strength changed', Math.abs(c.sunI - sun0) > 0.01, `${sun0} -> ${c.sunI.toFixed(2)}`);

/* ------------------------------------------------------------------ */
section('every phase is a real palette');
c.setPhase('شب');
check('setPhase works', c.phaseName === 'شب');
check('night is dark', c.sky.r + c.sky.g + c.sky.b < 1.2, String(c.sky.r + c.sky.g + c.sky.b));
check('night has stars', c.stars > 0.5, String(c.stars));
check('night sun is dim', c.sunI < 1, String(c.sunI));
const nightSky = c.sky.getHex();

c.setPhase('روز');
check('day is bright', c.sky.r + c.sky.g + c.sky.b > 1.8, String(c.sky.r + c.sky.g + c.sky.b));
check('day has no stars', c.stars < 0.1, String(c.stars));
check('day sun is strong', c.sunI > 2, String(c.sunI));
check('day looks different from night', c.sky.getHex() !== nightSky);

c.setPhase('غروب');
const dusk = c.sky.getHex();
c.setPhase('طلوع');
const dawn = c.sky.getHex();
check('dawn and dusk are both warm and different', dusk !== dawn, `${dusk.toString(16)} vs ${dawn.toString(16)}`);
check('unknown phase is rejected', c.setPhase('ظهر') === false);

/* ------------------------------------------------------------------ */
section('stability');
const d = new DayCycle({ start: 0.45 });
// a backgrounded tab hands over a huge dt
d.update(30);
check('a huge dt does not skip a whole day', d.clock - 0.45 < 0.05, String(d.clock));
for (let i = 0; i < 60 * 120; i++) d.update(1 / 60);
check('two minutes of frames leave no NaN', Number.isFinite(d.clock) && Number.isFinite(d.sunI));
check('the clock stays in 0..1', d.clock >= 0 && d.clock < 1, String(d.clock));
check('enabled=false freezes it', (() => {
  const f = new DayCycle({ start: 0.5, enabled: false });
  const before = f.clock;
  for (let i = 0; i < 600; i++) f.update(1 / 60);
  return f.clock === before;
})());

/* ------------------------------------------------------------------ */
section('it does not fight world events');
const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
check('main.js owns a DayCycle', /new DayCycle\(/.test(main));
check('it is updated every frame', /dayCycle\.update\(/.test(main));
check('an active event wins the sky', /const wantSky = evtActive \? targetSky : dayCycle\.sky/.test(main));
check('the cycle is paused during an event', /dayCycle\.update\(events\.world \|\| events\.festival \? 0 : dt\)/.test(main));
check('lights only follow the clock when no event runs', /if \(!evtActive\) \{\s*\n\s*\/\/ the lights themselves/.test(main));
check('there is a real star field for night', /const skyStars = new THREE\.Points/.test(main));
check('the star field is hidden by day', /skyStars\.visible = dayCycle\.stars > 0\.3/.test(main));
check('phase changes get a gentle toast', /آفتاب داره بالا/.test(main) && /داره تاریک/.test(main));

// two writers to scene.background in the same loop would be the bug again
// one initial colour at boot, one blend, one guarded fallback — no more
const bgCode = main.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
const bgWrites = (bgCode.match(/scene\.background\s*(=\s*new|\.lerp|=[^=])/g) || []).length;
check('the background has one boot colour, one blend, one fallback', bgWrites <= 3, `${bgWrites} writes`);

/* ------------------------------------------------------------------ */
section('twelve minute day');
const full = new DayCycle({ start: 0 });
let frames = 0;
let wrapped = false;
while (frames < 60 * 60 * 30) {
  const before = full.clock;
  full.update(1 / 60);
  frames++;
  if (full.clock < before) { wrapped = true; break; }
}
check('the clock wraps around', wrapped);
const minutes = frames / 60 / 60;
check('a full day takes about twelve minutes', minutes > 10 && minutes < 14, `${minutes.toFixed(1)} min`);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
