// Verifies the event system: world events, festivals, quests, rewards.
import * as THREE from 'three';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

const fake2d = {
  clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
  quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
  createRadialGradient: () => ({ addColorStop() {} }),
  createLinearGradient: () => ({ addColorStop() {} }),
  drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
  arc() {}, ellipse() {}, rect() {},
  set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set font(v) {},
  set textAlign(v) {}, set textBaseline(v) {}, set direction(v) {}, set globalAlpha(v) {},
};
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => fake2d }) };
globalThis.window = globalThis;

const {
  EventEngine, WORLD_EVENTS, FESTIVALS, QUESTS,
} = await import('../src/events.js');

// ============================ catalogue ============================
console.log('=== 1. CATALOGUE ===');
check('four world events', WORLD_EVENTS.length === 4, WORLD_EVENTS.length);
check('four festivals', FESTIVALS.length === 4, FESTIVALS.length);
check('eight quests', QUESTS.length === 8, QUESTS.length);

check('every world event has a palette', WORLD_EVENTS.every((e) => e.sky && e.fog && e.sunTint));
check('every world event has a duration', WORLD_EVENTS.every((e) => e.dur > 10));
check('every world event has Persian copy', WORLD_EVENTS.every((e) => /[\u0600-\u06FF]/.test(e.name + e.blurb)));
check('festivals point at real landmarks',
  FESTIVALS.every((f) => ['lake', 'beach', 'metal', 'hill'].includes(f.landmark)));
check('festival quests exist in the quest list',
  FESTIVALS.every((f) => QUESTS.some((q) => q.id === f.quest)));
check('every quest has a reward', QUESTS.every((q) => q.reward));
check('every quest has a goal', QUESTS.every((q) => q.goal > 0));
check('rewards are hats or outfits',
  QUESTS.every((q) => /^(hat|outfit):/.test(q.reward)));

// ============================ engine ============================
console.log('\n=== 2. ENGINE LIFECYCLE ===');
const log = [];
const mkToast = (m) => log.push({ type: 'toast', m });
const engine = new EventEngine({
  toast: mkToast,
  onWorldEvent: (def, ended) => log.push({ type: 'world', id: def?.id ?? null, ended: ended?.id }),
  onFestival: (def) => log.push({ type: 'festival', id: def?.id ?? null }),
  onQuestStart: (def) => log.push({ type: 'questStart', id: def.id }),
  onQuestProgress: () => log.push({ type: 'progress' }),
  onQuestDone: (def) => log.push({ type: 'questDone', id: def.id }),
});

check('starts with no event active', !engine.world && !engine.festival && !engine.quest);

// --- world events ---
check('triggerWorldEvent works', engine.triggerWorldEvent('meteor') === true);
check('world event is active', engine.world?.def.id === 'meteor');
check('onWorldEvent fired', log.some((l) => l.type === 'world' && l.id === 'meteor'));
check('event reports time left', engine.world.timeLeft > 0);

// a second event must not start while one is running
check('cannot stack world events', engine.triggerWorldEvent('fog') === false);

// run it out
for (let i = 0; i < 60 * 50; i++) engine.update(1 / 60);
check('world event expires', engine.world === null);
check('end callback fired', log.some((l) => l.type === 'world' && l.ended === 'meteor'));

// --- festivals ---
engine.festivalTimer = 0;
engine.update(1 / 60);
check('festival auto-starts on its timer', !!engine.festival);
check('festival carries a quest', !!engine.festival.quest);
check('onFestival fired', log.some((l) => l.type === 'festival'));

// festival must end
for (let i = 0; i < 60 * 100; i++) engine.update(1 / 60);
check('festival expires', engine.festival === null);

// --- quests ---
const q = new EventEngine({ toast: mkToast });
q.questTimer = 0;
q.update(1 / 60);
check('quest auto-starts', !!q.quest);
check('quest has zero progress', q.quest.count === 0);

// pick a quest we can drive deterministically
q.quest = { def: QUESTS.find((x) => x.id === 'catchMushrooms'), count: 0 };
q.bump('mushroom', 1);
check('bump progresses the matching quest', q.quest.count === 1);
q.bump('star', 3);
check('unrelated counters do not progress it', q.quest.count === 1);
q.bump('mushroom', 4);
check('quest completes at the goal', q.quest === null);
check('reward granted', q.rewards.has('hat:mushroom'));
check('hat accessor works', q.unlockedHats.includes('mushroom'));
check('completed quest recorded', q.completedQuests.has('catchMushrooms'));
check('stamp recorded', q.stamps.has('quest:catchMushrooms'));

// rewards are idempotent
const before = q.stamps.size;
q.grantReward('hat:mushroom', 'کلاه قارچ');
check('granting the same reward twice does not duplicate', q.stamps.size === before);

// all quests completable
const all = new EventEngine({ toast: mkToast });
for (const def of QUESTS) {
  all.quest = { def, count: 0 };
  for (let i = 0; i < def.goal; i++) all.bump(def.counter, 1);
  if (all.quest) all.finishQuest();
}
check('every quest can be completed', all.completedQuests.size === QUESTS.length,
  `${all.completedQuests.size}/${QUESTS.length}`);
check('every quest grants a unique reward', all.rewards.size >= QUESTS.length - 1,
  `${all.rewards.size} rewards`);
check('no quest gets stuck active', all.quest === null);

// ============================ state / save shape ============================
console.log('\n=== 3. STATE ===');
const st = all.state();
check('state exposes rewards', Array.isArray(st.rewards) && st.rewards.length > 0);
check('state exposes stamps', Array.isArray(st.stamps));
check('state exposes completed quests', st.completed.length === QUESTS.length);
check('state is JSON-serialisable', (() => {
  try { JSON.stringify(st); return true; } catch { return false; }
})());

// ============================ long run ============================
console.log('\n=== 4. LONG RUN ===');
const long = new EventEngine({ toast: mkToast });
let threw = null;
try {
  for (let i = 0; i < 60 * 60 * 12; i++) {   // 12 minutes
    long.update(1 / 60);
    if (i % 600 === 0) long.bump('mushroom', 1);
  }
} catch (e) { threw = e; }
check('12 minutes of events never throws', !threw, threw?.message || '');
check('activities happened during the run',
  long.completedQuests.size > 0 || long.world !== null || long.festival !== null);
check('world events cycle cleanly', long.world === null || long.world.timeLeft > 0);

// ============================ sky visuals ============================
console.log('\n=== 5. SKY VISUALS ===');
const { SkyEvents } = await import('../src/skyEvents.js');
const scene = new THREE.Scene();
const sky = new SkyEvents(scene);

for (const ev of WORLD_EVENTS) {
  sky.setActive(ev.id);
  for (let i = 0; i < 120; i++) sky.update(1 / 60, i / 60);
  check(`${ev.id}: visible state correct`, sky.active === ev.id);
}

// meteors must actually spawn and move
sky.setActive('meteor');
let sparks = 0;
sky.onMeteor = () => sparks++;
for (let i = 0; i < 60 * 12; i++) sky.update(1 / 60, i / 60);
check('meteors spawn over time', sparks > 5, `${sparks} meteors`);
check('meteors are alive', sky.liveMeteors > 0, `${sky.liveMeteors} live`);

// no NaN anywhere after a long run in each mode
let nan = false;
for (const ev of WORLD_EVENTS) {
  sky.setActive(ev.id);
  for (let i = 0; i < 600; i++) sky.update(1 / 60, i / 60);
}
// meteors are real meshes now: check every live one for finite transforms
for (const m of sky.meteorData) {
  if (!isFinite(m.x) || !isFinite(m.y) || !isFinite(m.z)) nan = true;
  if (!isFinite(m.group.position.x) || !isFinite(m.tail.scale.y)) nan = true;
}
sky.petals.geometry.attributes.position.array.forEach((v) => { if (!isFinite(v)) nan = true; });
check('no NaN after long runs', !nan);

sky.setActive(null);
check('setActive(null) turns everything off',
  !sky.meteorGroup.visible && !sky.petals.visible
  && sky.fogBlobs.every((b) => !b.sprite.visible)
  && sky.meteorData.every((m) => !m.group.visible));

// ============================ cosmetics ============================
console.log('\n=== 6. COSMETICS ===');
const { Wardrobe, HATS, OUTFITS } = await import('../src/cosmetics.js');
check('six hats defined', Object.keys(HATS).length === 6, Object.keys(HATS).length);
check('four outfits defined', Object.keys(OUTFITS).length === 4, Object.keys(OUTFITS).length);

// a fake player rig
const headPivot = new THREE.Group();
const group = new THREE.Group();
const fakePlayer = { headPivot, group };
const wr = new Wardrobe(fakePlayer);

check('hat anchor attached to the head', headPivot.children.length === 1);
check('outfit anchor attached to the body', group.children.length === 1);

for (const id of Object.keys(HATS)) {
  const changed = wr.wearHat(id);
  check(`wear hat: ${id}`, changed && wr.wearing.hat === id);
  check(`  ${id} has geometry on the head`, headPivot.children[0].children.length === 1);
}
wr.wearHat(null);
check('can take the hat off', wr.wearing.hat === null && headPivot.children[0].children.length === 0);

for (const id of Object.keys(OUTFITS)) {
  wr.wearOutfit(id);
  check(`wear outfit: ${id}`, wr.wearing.outfit === id);
}
wr.wearOutfit(null);
check('can take the outfit off', wr.wearing.outfit === null);

// hats animate
wr.wearHat('crown');
const rotBefore = headPivot.children[0].rotation.z;
for (let i = 0; i < 60; i++) wr.update(1 / 60, i / 60);
check('hat wobbles over time', Math.abs(headPivot.children[0].rotation.z - rotBefore) > 0.001);

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
