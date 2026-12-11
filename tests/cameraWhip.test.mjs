// Reproduces the reported bug: "forward/back is inverted".
// Walks the panda and checks the camera never flips 180° behind the player's back.
const noop = () => {};
globalThis.document = { createElement:(t)=>{ if(t==='canvas'){const c={width:0,height:0};c.getContext=()=>new Proxy({},{get(){return()=>({addColorStop:noop})},set(){return true}});return c;} return {style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}}; } };
globalThis.window = globalThis;
globalThis.performance = { now: () => Date.now() };
try { Object.defineProperty(globalThis,'navigator',{value:{userAgent:'iPhone'},configurable:true}); } catch(e){}

import * as THREE from 'three';
const { Player } = await import('../src/player.js');
const { CameraRig } = await import('../src/cameraRig.js');

let pass=0, fail=0;
const check=(n,ok,x='')=>{ ok?(pass++,console.log('  ✅',n)):(fail++,console.log('  ❌',n,x)); };

function mkInput(x,y){ return { move:{x,y}, sprint:false, keys:new Set(),
  readMove(){return {x,y,mag:Math.hypot(x,y)}},
  consumeJump(){return false}, consumeLook(){return {x:0,y:0}},
  consumeZoom(){return 0}, consumeInteract(){return false}, consumeTap(){return null} }; }
const still = { keys:new Set(), consumeLook:()=>({x:0,y:0}), consumeZoom:()=>0,
  consumeInteract:()=>false, consumeTap:()=>null, readMove:()=>({x:0,y:0,mag:0}), move:{x:0,y:0} };

const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(58, 0.5, 0.1, 900);
const player = new Player(scene);
player.pos.set(0, 0.35, 0);
const rig = new CameraRig(cam, player.pos);
rig.yaw = Math.PI;           // camera behind, looking toward -Z
rig.firstFrame = true;

let maxYawSwing = 0;
let prevYaw = rig.yaw;

// Simulate 20s where the player pushes DOWN (toward camera) the whole time.
// Before the fix, the camera would whip 180° and controls felt inverted.
const inDown = mkInput(0, -1);
for (let i = 0; i < 1200; i++) {
  player.update(1/60, inDown, rig.yaw);
  rig.update(1/60, still, player.vel);
  const swing = Math.abs(((rig.yaw - prevYaw + Math.PI*3) % (Math.PI*2)) - Math.PI);
  maxYawSwing = Math.max(maxYawSwing, swing);
  prevYaw = rig.yaw;
}
console.log('  max per-frame camera yaw change:', (maxYawSwing*180/Math.PI).toFixed(2) + '°');
check('camera never whips around while walking backward', maxYawSwing < 0.05);
check('camera yaw stayed put', Math.abs(rig.yaw - Math.PI) < 0.01, rig.yaw.toFixed(3));

// now push UP for 20s
prevYaw = rig.yaw;
maxYawSwing = 0;
const inUp = mkInput(0, 1);
for (let i = 0; i < 1200; i++) {
  player.update(1/60, inUp, rig.yaw);
  rig.update(1/60, still, player.vel);
  const swing = Math.abs(((rig.yaw - prevYaw + Math.PI*3) % (Math.PI*2)) - Math.PI);
  maxYawSwing = Math.max(maxYawSwing, swing);
  prevYaw = rig.yaw;
}
check('camera still stable while walking forward', maxYawSwing < 0.05);

// verify the movement axis itself: up ⇒ -Z when yaw = PI
const p2 = new Player(scene); p2.pos.set(0,0.35,0);
for (let i=0;i<120;i++) p2.update(1/60, mkInput(0,1), Math.PI);
check('up ⇒ into the screen (-Z)', p2.pos.z < -1, p2.pos.z.toFixed(2));

const p3 = new Player(scene); p3.pos.set(0,0.35,0);
for (let i=0;i<120;i++) p3.update(1/60, mkInput(1,0), Math.PI);
// With the camera behind at +Z looking toward -Z, world +X projects to screen-right.
check('right ⇒ screen-right (+X when facing -Z)', p3.pos.x > 1, p3.pos.x.toFixed(2));

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
