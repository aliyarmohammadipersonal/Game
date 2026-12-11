// The island must not be still: birds cross the sky, fish move under the
// lake and leave a ripple. Also checks it stays cheap and cannot explode
// after a long tab switch.
import * as THREE from 'three';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };
const section = (t) => console.log(`\n— ${t}`);

globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.window = globalThis;

const { LivingIsland } = await import('../src/livingIsland.js');

const scene = new THREE.Scene();
const island = new LivingIsland(scene, { lake: { x: 32, z: -20, y: -0.9, radius: 6.5 } });

/* ------------------------------------------------------------------ */
section('structure');
check('a flock exists', !!island.birds);
check('fish exist', !!island.fish);
check('birds start hidden, not scattered over the sky', island.birds.group.visible === false);
check('there are 5 birds in a flock', island.birds.birds.length === 5, String(island.birds.birds.length));
check('there are 4 fish', island.fish.items.length === 4, String(island.fish.items.length));

// every bird must have two wings that can actually move
const bird = island.birds.birds[0];
check('birds have flapping wings', !!bird.userData.left && !!bird.userData.right);
check('wings are meshes', bird.userData.left.isMesh === true);

/* ------------------------------------------------------------------ */
section('birds actually fly');
let launched = false;
for (let i = 0; i < 60 * 8 && !launched; i++) {
  island.update(1 / 60);
  if (island.birds.group.visible) launched = true;
}
check('a flock appears within 8 seconds', launched);

const startX = island.birds.pos.x;
for (let i = 0; i < 60 * 3; i++) island.update(1 / 60);
check('the flock moves across the sky', Math.abs(island.birds.pos.x - startX) > 5,
  `${startX.toFixed(1)} -> ${island.birds.pos.x.toFixed(1)}`);
check('it flies high above the island', island.birds.pos.y > 18, String(island.birds.pos.y));

// wings must change orientation over time
const left = bird.userData.left;
const wingA = left.rotation.z;
for (let i = 0; i < 8; i++) island.update(1 / 60);
check('wings flap', Math.abs(left.rotation.z - wingA) > 0.01, `${wingA.toFixed(2)} -> ${left.rotation.z.toFixed(2)}`);

// the flock must retire, not fly forever
island.birds.life = 999;
island.update(1 / 60);
check('the flock leaves after its run', island.birds.group.visible === false);
check('and a cooldown is set', island.birds.cooldown > 0);

/* ------------------------------------------------------------------ */
section('fish');
const f = island.fish.items[0];
for (let i = 0; i < 120; i++) island.update(1 / 60);
check('fish become visible', f.mesh.visible === true);
check('fish stay at lake height while swimming', Math.abs(f.mesh.position.y - (island.fish.center.y - 0.32)) < 0.01,
  String(f.mesh.position.y));

// force a jump
let jumped = null;
island.onFishJump = (p) => { jumped = p; };
f.clock = 0;
f.nextJump = 0.01;
island.update(1 / 60);
check('a fish can break the surface', jumped !== null);
if (jumped) {
  check('the jump is reported at lake level', Math.abs(jumped.y - island.fish.center.y) < 1, String(jumped.y));
  // and it returns to the water: track THIS fish, since the pool recycles
  const jumpedFish = island.fish.items.find((it) => it.jump >= 0);
  check('the jumping fish is the one we forced', !!jumpedFish);
  for (let i = 0; i < 90; i++) island.update(1 / 60);
  check('the fish lands and goes back under before diving again',
    !jumpedFish || jumpedFish.jump < 0 || jumpedFish.mesh.visible === false,
    jumpedFish ? `jump=${jumpedFish.jump.toFixed(2)} visible=${jumpedFish.mesh.visible}` : 'gone');
}

/* ------------------------------------------------------------------ */
section('staying cheap and stable');
// a long tab switch hands us one huge dt
island.birds.group.visible = true;
island.birds.pos.set(0, 30, 0);
island.birds.life = 0;
const beforeX = island.birds.pos.x;
island.update(5.0);
const moved = Math.abs(island.birds.pos.x - beforeX);
check('a huge dt is clamped, no teleport', moved < 5, `moved ${moved.toFixed(1)} on a 5 s frame`);

for (const v of [island.birds.pos, island.fish.items[0].mesh.position]) {
  check('no NaN in positions', Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), JSON.stringify(v));
}

// 60 s soak
for (let i = 0; i < 60 * 60; i++) island.update(1 / 60);
check('60 s soak leaves no NaN', Number.isFinite(island.birds.pos.x) && Number.isFinite(island.fish.items[0].mesh.position.y));

/* ------------------------------------------------------------------ */
section('wiring in main.js');
const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
check('main.js imports LivingIsland', /import \{ LivingIsland \}/.test(main));
check('main.js constructs it', /new LivingIsland\(/.test(main));
check('main.js updates it every frame', /livingIsland\.update\(dt\)/.test(main));
check('main.js makes a ripple on a fish jump', /onFishJump/.test(main) && /RingGeometry/.test(main));
check('ripples are cleaned up', /rippleRings\.splice|rippleRings\.shift/.test(main));
check('ripples are capped', /rippleRings\.length > 8/.test(main));

// the ripple array must be declared before the closure that uses it
const declIdx = main.indexOf('const rippleRings = []');
const useIdx = main.indexOf('onFishJump = (pos)');
check('rippleRings is declared before use (no TDZ crash)', declIdx > 0 && declIdx < useIdx,
  `decl ${declIdx}, use ${useIdx}`);

/* ------------------------------------------------------------------ */
section('does not duplicate what world.js already has');
const world = fs.readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
const living = fs.readFileSync(new URL('../src/livingIsland.js', import.meta.url), 'utf8');
check('world.js already has butterflies', /butterfl/i.test(world));
check('livingIsland does not add a second butterfly swarm', !/butterfl/i.test(living));
check('world.js already has clouds', /clouds/.test(world));
check('livingIsland does not add a second cloud layer', !/class Clouds/.test(living));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
