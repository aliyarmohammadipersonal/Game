// Full logic coverage test (no rendering)
const noop = () => {};
globalThis.document = { createElement:(t)=>{ if(t==='canvas'){const c={width:0,height:0};c.getContext=()=>new Proxy({},{get(){return()=>({addColorStop:noop})},set(){return true}});return c;} return {style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}}; } };
globalThis.window = globalThis;
globalThis.performance = { now: () => Date.now() };
try { Object.defineProperty(globalThis,'navigator',{value:{userAgent:'iPhone'},configurable:true}); } catch(e){}

import * as THREE from 'three';
const { buildWorld, LANDMARKS, makeTextTexture } = await import('../src/world.js');
const { Player } = await import('../src/player.js');
const { CameraRig } = await import('../src/cameraRig.js');
const { terrainHeight, isWalkable } = await import('../src/terrain.js');
const { SFX } = await import('../src/audio.js');

let pass = 0, fail = 0;
const check = (name, cond, extra='') => {
  if (cond) { pass++; console.log('  ✅', name); }
  else { fail++; console.log('  ❌', name, extra); }
};

console.log('\n=== 1. WORLD BUILD ===');
const scene = new THREE.Scene();
const t0 = Date.now();
const world = buildWorld(scene);
check('builds in < 2s', Date.now()-t0 < 2000, `${Date.now()-t0}ms`);
check('18 collectibles', world.collectibles.length === 18, world.collectibles.length);
check('6 landmarks', LANDMARKS.length === 6, LANDMARKS.length);
check('has spawn', !!world.spawn);
check('has update fn', typeof world.update === 'function');

console.log('\n=== 2. LANDMARK GROUND SAFETY ===');
for (const lm of LANDMARKS) {
  const h = terrainHeight(lm.x, lm.z);
  check(`${lm.name} above water (h=${h.toFixed(2)})`, h > 0.2);
}

console.log('\n=== 3. TERRAIN CONTINUITY (no cliffs) ===');
let maxJump = 0, jumpAt = null;
for (let x = -50; x <= 50; x += 1.5) {
  for (let z = -50; z <= 50; z += 1.5) {
    const h1 = terrainHeight(x, z);
    const h2 = terrainHeight(x+0.5, z);
    const d = Math.abs(h2-h1);
    if (d > maxJump) { maxJump = d; jumpAt = [x,z]; }
  }
}
check(`max slope per 0.5m = ${maxJump.toFixed(2)} (should be < 2.5)`, maxJump < 2.5, `at ${jumpAt}`);

console.log('\n=== 4. PLAYER PHYSICS ===');
const player = new Player(scene);
player.pos.set(0, 2, 18);
const input = {
  move:{x:0,y:0}, sprint:false, keys:new Set(),
  readMove(){return {x:this.move.x,y:this.move.y,mag:Math.hypot(this.move.x,this.move.y)}},
  consumeJump(){return this._j||false}, consumeLook(){return{x:0,y:0}},
  consumeZoom(){return 0}, consumeInteract(){return false}, consumeTap(){return null},
};
// gravity test
let landed = false;
for (let i=0;i<180;i++) { player.update(1/60, input, Math.PI); if (player.onGround && player.pos.y < 1) landed = true; }
check('gravity lands panda on ground', landed);
check('panda y ≈ terrain', Math.abs(player.pos.y - terrainHeight(player.pos.x, player.pos.z)) < 0.1);

// jump test
input._j = true;
const yBefore = player.pos.y;
player.update(1/60, input, Math.PI);
input._j = false;
let maxY = yBefore;
for (let i=0;i<60;i++) { player.update(1/60, input, Math.PI); maxY = Math.max(maxY, player.pos.y); }
check('jump rises > 1 unit', maxY - yBefore > 1, (maxY-yBefore).toFixed(2));

console.log('\n=== 5. WATER COLLISION ===');
const p2 = new Player(scene);
p2.pos.set(0, 2, 45); // near shore
const in2 = { ...input, move:{x:0,y:-1}, readMove(){return {x:0,y:-1,mag:1}} };
for (let i=0;i<900;i++) p2.update(1/60, in2, Math.PI);
check('cannot walk into the sea', p2.pos.y > -1.5, p2.pos.y.toFixed(2));
check('stopped before island edge', Math.hypot(p2.pos.x, p2.pos.z) < 60, Math.hypot(p2.pos.x, p2.pos.z).toFixed(1));

console.log('\n=== 6. CAMERA ===');
const cam = new THREE.PerspectiveCamera(58, 0.5, 0.1, 900);
const rig = new CameraRig(cam, player.pos);
const camIn = {keys:new Set(), consumeLook:()=>({x:0,y:0}), consumeZoom:()=>0};
for (let i=0;i<60;i++) rig.update(1/60, camIn, player.vel);
check('camera above ground', cam.position.y > terrainHeight(cam.position.x, cam.position.z));
check('camera not too far', cam.position.distanceTo(player.pos) < 18);
check('camera not inside player', cam.position.distanceTo(player.pos) > 3);

// camera orbit test
let y = rig.yaw;
const orbitIn = {keys:new Set(), consumeLook:()=>({x:100,y:0}), consumeZoom:()=>0};
rig.update(1/60, orbitIn, player.vel);
check('drag orbits yaw', Math.abs(rig.yaw - y) > 0.1);

console.log('\n=== 7. COLLECTIBLE REACHABILITY ===');
let unreachable = 0;
for (const c of world.collectibles) {
  if (!isWalkable(c.position.x, c.position.z)) unreachable++;
}
check('all collectibles on land', unreachable === 0, `${unreachable} bad`);

console.log('\n=== 8. LONG-RUN STABILITY ===');
const p3 = new Player(scene);
p3.pos.set(0, 2, 18);
const rndIn = () => ({ ...input, move:{x:Math.random()*2-1, y:Math.random()*2-1}, readMove(){return{x:this.move.x,y:this.move.y,mag:Math.min(1,Math.hypot(this.move.x,this.move.y))}} });
let err = null;
try {
  for (let i=0;i<3600;i++) { // 1 minute at 60fps
    p3.update(1/60, rndIn(), Math.random()*6);
    world.update(i/60, 1/60);
  }
} catch(e) { err = e; }
check('1-minute random walk without crash', !err, err?.message);
check('player stayed in bounds', Math.hypot(p3.pos.x,p3.pos.z) < 62, Math.hypot(p3.pos.x,p3.pos.z).toFixed(1));
check('player y finite', Number.isFinite(p3.pos.y), p3.pos.y);

console.log('\n=== 9. TEXT TEXTURE ===');
try {
  const tex = makeTextTexture('الهام', {});
  check('canvas texture created', !!tex);
} catch(e) { check('canvas texture created', false, e.message); }

console.log('\n=== 10. AUDIO (mocked) ===');
try {
  SFX.step(); SFX.jump(); SFX.collect(); SFX.pop();
  check('SFX functions safe when no AudioContext', true);
} catch(e) { check('SFX functions safe when no AudioContext', false, e.message); }

console.log(`\n${'='.repeat(40)}`);
console.log(`RESULT: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
