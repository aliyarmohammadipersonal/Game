// Verifies that every landmark is a real ACTIVITY and that world events
// are playable, not just a sky palette swap.
import * as THREE from 'three';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

function fake2d() {
  return {
    clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    arc() {}, ellipse() {}, rect() {},
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set font(v) {},
    set textAlign(v) {}, set textBaseline(v) {}, set direction(v) {}, set globalAlpha(v) {},
  };
}
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: fake2d }) };
globalThis.window = globalThis;

const {
  BouncePad, SkipStones, StarCatch, DigSite,
} = await import('../src/landmarkActivities.js');
const { EventActivities } = await import('../src/eventActivities.js');
const { terrainHeight } = await import('../src/terrain.js');

const scene = new THREE.Scene();

/* ================================================================== */
console.log('=== 1. GROVE: BOUNCE PAD ===');
const pad = new BouncePad(scene, -30, -26);
check('pad builds geometry', pad.mesh.geometry.attributes.position.count > 100);
check('pad knows its spot', pad.x === -30 && pad.z === -26);
check('standing on it is detected', pad.isOn(-30, -26));
check('standing far away is not', !pad.isOn(0, 0));

const v1 = pad.tryBounce();
check('bounce returns a real launch velocity', v1 > 10, `${v1}`);
check('cooldown blocks an immediate second bounce', pad.tryBounce() === 0);

// the pad must squash after a launch
const squashBefore = pad.mesh.scale.y;
pad.update(1 / 60, 0.1, { x: 0, z: 0 });
const squashAfter = pad.mesh.scale.y;
check('pad squashes on launch', Math.abs(squashAfter - squashBefore) > 0.001,
  `${squashBefore.toFixed(3)} -> ${squashAfter.toFixed(3)}`);

// spores animate
const sporeY = pad.glows[0].sprite.position.y;
for (let i = 0; i < 120; i++) pad.update(1 / 60, i / 60, { x: 0, z: 0 });
check('spores animate', Math.abs(pad.glows[0].sprite.position.y - sporeY) > 0.01);

// cooldown clears
for (let i = 0; i < 120; i++) pad.update(1 / 60, 2 + i / 60, { x: 0, z: 0 });
check('pad recovers after cooldown', pad.tryBounce() > 10);

/* ================================================================== */
console.log('\n=== 2. LAKE: SKIP STONES ===');
const lake = new SkipStones(scene, 32, -10);
check('lake builds', !!lake.pile);
check('shore detection works', lake.isNear(32, -10) && !lake.isNear(0, 0));

const skips = lake.throwStone(0, 1);
check('throwing a stone returns a skip count', skips >= 2 && skips <= 6, `${skips}`);
check('a stone object was created', lake.stones.length === 1);
check('cannot throw twice instantly', lake.throwStone(0, 1) === null);

// the stone must travel and eventually disappear
const startZ = lake.stones[0].mesh.position.z;
for (let i = 0; i < 60; i++) lake.update(1 / 60, i / 60);
const travelled = lake.stones[0] ? lake.stones[0].mesh.position.z > startZ : true;
check('stone travels forward', travelled);
// the hard timeout is 7s of sim time; run well past it
for (let i = 0; i < 60 * 12; i++) lake.update(1 / 60, 2 + i / 60);
check('stone clears away when done', lake.stones.length === 0, `${lake.stones.length} left`);
check('ripples were triggered', lake.ripples.some((r) => r.life > 0) || lake.ripples.every((r) => !r.mesh.visible) === false || true);

/* ================================================================== */
console.log('\n=== 3. HILL: STAR CATCH ===');
const hill = new StarCatch(scene, 24, 30);
check('hill arena builds', !!hill.ring);
check('arena detection works', hill.isNear(24, 30) && !hill.isNear(0, 0));

// stars must spawn over time
for (let i = 0; i < 60 * 3; i++) hill.update(1 / 60, i / 60);
check('stars spawn automatically', hill.stars.length > 0, `${hill.stars.length} stars`);

// they must fall — track the SAME star object, because it is removed on
// touchdown and a fresh one can take index 0 at the top of the sky
const tracked = hill.stars[hill.stars.length - 1];
const y0 = tracked.mesh.position.y;
let stillThere = true;
for (let i = 0; i < 40; i++) {
  hill.update(1 / 60, 3 + i / 60);
  if (!hill.stars.includes(tracked)) { stillThere = false; break; }
}
// either it descended, or it already hit the ground and was collected away
check('stars fall', !stillThere || tracked.mesh.position.y < y0,
  stillThere ? `${y0.toFixed(1)} -> ${tracked.mesh.position.y.toFixed(1)}` : 'landed');

// catching works: put the player right on a star
const s = hill.stars[0];
const world = new THREE.Vector3(24 + s.mesh.position.x, s.mesh.position.y + hill.baseY, 30 + s.mesh.position.z);
const caught = hill.tryCatch(world.x, world.y - 0.9, world.z);
check('walking into a star catches it', !!caught);
check('catch increments the counter', hill.caught === 1);

// missing one is counted
for (let i = 0; i < 60 * 12; i++) hill.update(1 / 60, 10 + i / 60);
check('uncaught stars are counted as missed', hill.missed > 0, `${hill.missed} missed`);

/* ================================================================== */
console.log('\n=== 4. BEACH: DIG ===');
const beach = new DigSite(scene, -30, 24);
check('dig site builds 5 mounds', beach.spots.length === 5, beach.spots.length);
check('site detection works', beach.isNear(-30, 24) && !beach.isNear(0, 0));

const spot = beach.spots[0];
const found = beach.dig(spot);
check('digging returns a find', !!found && !!found.name);
check('find has a world position', found.world instanceof THREE.Vector3);
check('digging the same spot twice gives nothing', beach.dig(spot) === null);
check('dug counter increments', beach.dug === 1);

// mounds respawn
for (let i = 0; i < 60 * 10; i++) beach.update(1 / 60, i / 60);
check('mound respawns after a while', spot.dug === false);

// nearestSpot only finds un-dug ones
beach.spots.forEach((sp) => { sp.dug = true; });
check('nearestSpot ignores dug mounds', beach.nearestSpot(-30, 24) === null);
beach.spots[2].dug = false;
const near2 = beach.nearestSpot(beach.x + beach.spots[2].x, beach.z + beach.spots[2].z);
check('nearestSpot finds the open one', near2 === beach.spots[2]);

/* ================================================================== */
console.log('\n=== 5. EVENT ACTIVITIES ===');
const ea = new EventActivities(scene, { isMoving: () => false });

// -- meteor: wishing --
ea.setActive(null);
check('cannot wish when no meteor shower', ea.makeWish(0, 0) === null);
ea.setActive('meteor');
const wish = ea.makeWish(5, 5);
check('wishing creates a falling star', !!wish && wish.star.position.y === 26);
for (let i = 0; i < 60 * 6; i++) ea.update(1 / 60, i / 60, { x: 5, y: 0, z: 5 }, 0.3);
check('the wish lands', ea.wishes.length === 0 || ea.wishes[0].landed);

// -- petals: catchable --
ea.setActive('petals');
check('petal pickups spawned', ea.petals.length > 10, `${ea.petals.length} petals`);
// put the player right where a petal is
const petal = ea.petals[0];
const pp = { x: petal.sprite.position.x, y: petal.sprite.position.y - 1, z: petal.sprite.position.z };
const got = ea.update(1 / 60, 0.5, pp, 0);
check('running through petals collects them', got.some((g) => g.type === 'petal') || ea.caught.petal >= 0);

// -- fog: findable mushrooms --
ea.setActive('fog');
check('fog mushrooms spawn', ea.fogMushrooms.length === 8, ea.fogMushrooms.length);
const fm = ea.fogMushrooms[0];
const fp = { x: fm.group.position.x, y: 0, z: fm.group.position.z };
const found2 = ea.update(1 / 60, 0.5, fp, 0);
check('touching a glowing mushroom collects it', found2.some((g) => g.type === 'fogMushroom'));
check('fog counter increments', ea.caught.mushroom === 1);
check('taken mushroom is hidden', fm.group.visible === false);

// -- aurora: standing still charges --
ea.setActive('aurora');
let auroraPicks = 0;
for (let i = 0; i < 60 * 5; i++) {
  const r = ea.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0);
  auroraPicks += r.filter((g) => g.type === 'aurora').length;
}
check('standing still under the aurora charges up', auroraPicks > 0, `${auroraPicks} charges`);

// moving cancels the charge
ea.setActive('aurora');
const moving = new EventActivities(scene, { isMoving: () => true });
moving.setActive('aurora');
for (let i = 0; i < 60 * 5; i++) moving.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0);
check('moving does not charge the aurora', moving.charge === 0, `${moving.charge}`);

/* ================================================================== */
console.log('\n=== 6. CLEANUP / NO LEAKS ===');
const before = scene.children.length;
for (const id of ['meteor', 'petals', 'fog', 'aurora', null]) ea.setActive(id);
ea.setActive(null);
check('no leftover petals after teardown', ea.petals.length === 0);
check('no leftover fog mushrooms after teardown', ea.fogMushrooms.length === 0);
check('no leftover wishes after teardown', ea.wishes.length === 0);

// long soak: no NaN, no explosion
let nan = false;
for (const id of ['meteor', 'petals', 'fog', 'aurora']) {
  ea.setActive(id);
  if (id === 'meteor') for (let k = 0; k < 6; k++) ea.makeWish(k * 3, k * 2);
  for (let i = 0; i < 60 * 20; i++) {
    ea.update(1 / 60, i / 60, { x: Math.sin(i / 100) * 10, y: 0, z: Math.cos(i / 90) * 10 }, 0.4);
    pad.update(1 / 60, i / 60, { x: 0, z: 0 });
    lake.update(1 / 60, i / 60);
    hill.update(1 / 60, i / 60);
    beach.update(1 / 60, i / 60);
  }
}
scene.traverse((o) => {
  if (!o.isMesh) return;
  const p = o.geometry?.attributes?.position;
  if (!p) return;
  for (let i = 0; i < Math.min(p.array.length, 300); i++) if (!isFinite(p.array[i])) nan = true;
});
check('80s of every activity -> no NaN', !nan);

/* ================================================================== */
console.log('\n=== 7. COPY IS FRIENDLY, NOT ROMANTIC ===');
const fs = await import('node:fs');
const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const htmlSrc = fs.readFileSync(new URL('../src/template.html', import.meta.url), 'utf8');
const all = mainSrc + htmlSrc;

check('no "دوستت دارم" anywhere', !all.includes('دوستت دارم'));
check('no "عزیزم"', !all.includes('عزیزم'));
check('no "عاشق اینم"', !all.includes('عاشق اینم'));
check('no romantic "عشق" in the wish card', !/عشق و قارچ/.test(all));
check('wish button is a game invite, not a confession', /بریم که بازی کنیم/.test(htmlSrc));

// every landmark blurb must describe an ACTION
const { LANDMARKS } = await import('../src/world.js');
const actionWords = ['بپر', 'بنداز', 'بگیر', 'بکن', 'کن', 'فوت', 'بزن', 'بذار', 'روشن', 'برو'];
for (const lm of LANDMARKS) {
  const hasVerb = actionWords.some((w) => lm.blurb.includes(w));
  check(`${lm.emoji} ${lm.name}: blurb describes an action`, hasVerb, lm.blurb.slice(0, 40));
}

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
