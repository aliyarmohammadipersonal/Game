// Minimal DOM stubs so world.js can run in Node
const ctxStub = {
  clearRect(){}, fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){},
  quadraticCurveTo(){}, closePath(){}, fill(){}, stroke(){},
  fillText(){}, createRadialGradient(){ return { addColorStop(){} }; },
  set fillStyle(v){}, set strokeStyle(v){}, set lineWidth(v){}, set font(v){},
  set textAlign(v){}, set textBaseline(v){}, set direction(v){},
};
globalThis.document = {
  createElement(tag){
    if (tag === 'canvas') return { width:0, height:0, getContext(){ return ctxStub; } };
    return {};
  },
};
globalThis.window = globalThis;
try { globalThis.navigator = { userAgent: 'node' }; } catch(e) {}
globalThis.performance = { now: () => Date.now() };

import * as THREE from 'three';
const { buildWorld, LANDMARKS } = await import('/home/user/Game/src/world.js');
const { terrainHeight, isWalkable } = await import('/home/user/Game/src/terrain.js');

const scene = new THREE.Scene();
const t0 = Date.now();
const world = buildWorld(scene);
console.log('world built in', Date.now()-t0, 'ms');
console.log('collectibles:', world.collectibles.length);
console.log('interactives:', world.interactives.length);
console.log('updatables:', world.updatables.length);
console.log('scene children:', scene.children.length);
console.log('spawn:', world.spawn);
console.log('height at spawn:', terrainHeight(0, 18).toFixed(2), 'walkable:', isWalkable(0,18));

// simulate a few frames
const t = 0;
world.update(0.016, 1.0);
console.log('world.update ok');
world.update(0.016, 5.0);
console.log('second update ok');

// verify landmarks are on solid ground
for (const lm of LANDMARKS) {
  const h = terrainHeight(lm.x, lm.z);
  console.log(lm.id, 'height', h.toFixed(2), h > 0.2 ? 'OK' : '!!! BELOW GROUND');
}

// count total vertices
let verts = 0;
scene.traverse(o => { if (o.geometry && o.geometry.attributes.position) verts += o.geometry.attributes.position.count; });
console.log('TOTAL VERTICES:', verts);

// check that all collectibles are reachable
let unreachable = 0;
for (const c of world.collectibles) {
  if (!isWalkable(c.position.x, c.position.z)) unreachable++;
}
console.log('unreachable collectibles:', unreachable);
