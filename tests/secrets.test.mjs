// Hidden secrets: they must exist, be reachable, be findable, and never
// leak into the quest/reward economy (a required secret is not a secret).
import * as THREE from 'three';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };
const section = (t) => console.log(`\n— ${t}`);

globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.window = globalThis;

const { Secrets, SECRETS } = await import('../src/secrets.js');
const { terrainHeight, ISLAND_RADIUS } = await import('../src/terrain.js');

/* ------------------------------------------------------------------ */
section('definitions');
check('there are 7 secrets', SECRETS.length === 7, String(SECRETS.length));
check('every secret has an id', SECRETS.every((s) => typeof s.id === 'string' && s.id));
check('ids are unique', new Set(SECRETS.map((s) => s.id)).size === SECRETS.length);
check('every secret has a name', SECRETS.every((s) => s.name && s.name.length > 1));
check('every secret has an emoji', SECRETS.every((s) => s.emoji));
check('every secret has a hint', SECRETS.every((s) => s.hint && s.hint.length > 6));
check('every secret has a payoff line', SECRETS.every((s) => s.finds && s.finds.length > 12));

// a secret on top of a landmark would be found by accident
check('no secret sits on the spawn point', SECRETS.every((s) => Math.hypot(s.x, s.z - 18) > 6),
  SECRETS.filter((s) => Math.hypot(s.x, s.z - 18) <= 6).map((s) => s.id).join(','));

// they must be inside the island, or you can never walk to them
check('all secrets are inside the island', SECRETS.every((s) => Math.hypot(s.x, s.z) < ISLAND_RADIUS),
  SECRETS.filter((s) => Math.hypot(s.x, s.z) >= ISLAND_RADIUS).map((s) => s.id).join(','));

// and they should be spread around, not clustered in one corner
const quadrants = new Set(SECRETS.map((s) => `${s.x > 0 ? 'E' : 'W'}${s.z > 0 ? 'S' : 'N'}`));
check('secrets are spread over the map', quadrants.size >= 3, [...quadrants].join(','));

/* ------------------------------------------------------------------ */
section('scene objects');
const scene = new THREE.Scene();
const secrets = new Secrets(scene, {});
check('one group per secret in the scene', scene.children.length === SECRETS.length,
  String(scene.children.length));
check('they start unfound', secrets.foundCount === 0);
check('total matches the definitions', secrets.total === SECRETS.length);
check('every secret is visible at the start', secrets.items.every((i) => i.group.visible));
check('each sits on the ground, not floating', secrets.items.every((it) => {
  const expected = terrainHeight(it.def.x, it.def.z);
  return Math.abs(it.group.position.y - expected) < 0.001;
}));

/* ------------------------------------------------------------------ */
section('finding them');
const found = [];
secrets.onFind = (d) => found.push(d.id);

// walk to the first secret
const first = SECRETS[0];
const p = new THREE.Vector3(first.x, terrainHeight(first.x, first.z), first.z);
secrets.update(1 / 60, 0, p);
check('walking onto a secret finds it', found.length === 1 && found[0] === first.id, found.join(','));
check('the counter goes up', secrets.foundCount === 1);
check('the found one is hidden', secrets.items.find((i) => i.def.id === first.id).group.visible === false);

// standing on it again must not fire twice
secrets.update(1 / 60, 0.1, p);
check('it cannot be found twice', found.length === 1);

// far away finds nothing
found.length = 0;
secrets.update(1 / 60, 0.2, new THREE.Vector3(0, 0, 0));
check('being elsewhere finds nothing', found.length === 0);

/* ------------------------------------------------------------------ */
section('the compass whisper');
let nearbyCalls = [];
secrets.onNearby = (d) => nearbyCalls.push(d ? d.id : null);
const s2 = SECRETS[1];
// just outside the find radius but inside the hint radius
const near = new THREE.Vector3(s2.x + 6, terrainHeight(s2.x + 6, s2.z), s2.z);
secrets.update(1 / 60, 1, near);
check('walking near turns on a hint', nearbyCalls.includes(s2.id), nearbyCalls.join(','));
// and it must not repeat every frame
const callsBefore = nearbyCalls.length;
for (let i = 0; i < 30; i++) secrets.update(1 / 60, 1 + i / 60, near);
check('the hint does not spam every frame', nearbyCalls.length === callsBefore,
  `${callsBefore} -> ${nearbyCalls.length}`);
// walking away clears it
secrets.update(1 / 60, 2, new THREE.Vector3(0, 0, 0));
check('walking away clears the hint', nearbyCalls[nearbyCalls.length - 1] === null);

/* ------------------------------------------------------------------ */
section('booking');
const all = SECRETS.map((s) => s.id);
secrets.restore(all);
check('restoring all marks them all found', secrets.foundCount === SECRETS.length);
check('restored ones are hidden', secrets.items.every((i) => i.group.visible === false));
secrets.restore([]);
check('restoring an empty list clears them', secrets.foundCount === 0);
check('and they are visible again', secrets.items.every((i) => i.group.visible === true));
check('serialize returns found ids only', Array.isArray(secrets.serialize()) && secrets.serialize().length === 0);
secrets.restore(['behindStage', 'nope', 42]);
check('restore ignores ids that do not exist', secrets.foundCount === 1, String(secrets.foundCount));

/* ------------------------------------------------------------------ */
section('they stay secrets');
const events = fs.readFileSync(new URL('../src/events.js', import.meta.url), 'utf8');
check('no quest requires a secret', !/secret/i.test(events));
const world = fs.readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
check('secrets are not collectibles in world.js', !/SECRETS/i.test(world));

const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
check('main.js wires finds to a dialog', /secrets\.onFind/.test(main) && /openDialog\(def\.emoji/.test(main));
check('main.js shows a counter', /refreshSecrets/.test(main) && /secretCount/.test(main));
check('the counter is painted before the first find', /refreshSecrets\(\);\s*\/\//.test(main));
check('secrets update every frame', /secrets\.update\(dt, time, player\.pos\)/.test(main));

// every find needs a distinct payoff, not the same string
check('payoffs are all different', new Set(SECRETS.map((s) => s.finds)).size === SECRETS.length);
check('hints are all different', new Set(SECRETS.map((s) => s.hint)).size === SECRETS.length);

/* ------------------------------------------------------------------ */
section('no romantic copy slipped in');
const forbidden = ['دوستت دارم', 'عزیزم', 'عاشق', 'آرزوت قبول', 'قلبم'];
for (const w of forbidden) {
  check(`no «${w}» in secrets`, !SECRETS.some((s) => (s.name + s.hint + s.finds).includes(w)));
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
