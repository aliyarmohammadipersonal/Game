// DECISIVE test: when the player pushes UP, the panda must move AWAY from the camera
// (i.e. deeper into the screen). When pushing DOWN it must come closer.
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

// simulate at several camera yaws, INCLUDING the case where the camera was left
// orbiting in front of the panda during the intro
for (const yaw of [0, Math.PI/2, Math.PI, -Math.PI/2, 3.9]) {
  const deg = (yaw*180/Math.PI).toFixed(0);
  console.log(`\n--- camera yaw ${deg}° ---`);

  const cam = new THREE.PerspectiveCamera(58, 0.5, 0.1, 900);
  const target = new THREE.Vector3(0, 0.5, 0);
  const rig = new CameraRig(cam, target);
  rig.yaw = yaw; rig.firstFrame = true;
  for (let i=0;i<40;i++) rig.update(1/60, still, new THREE.Vector3());

  const camStart = cam.position.clone();

  // push UP
  const p1 = new Player(scene); p1.pos.set(0, 0.35, 0); p1.vel.set(0,0,0);
  const inUp = mkInput(0,1);
  for (let i=0;i<120;i++) p1.update(1/60, inUp, yaw);
  const distUp = camStart.distanceTo(p1.pos);

  // push DOWN
  const p2 = new Player(scene); p2.pos.set(0, 0.35, 0);
  const inDown = mkInput(0,-1);
  for (let i=0;i<120;i++) p2.update(1/60, inDown, yaw);
  const distDown = camStart.distanceTo(p2.pos);

  console.log(`   up   → distance from camera: ${distUp.toFixed(2)}`);
  console.log(`   down → distance from camera: ${distDown.toFixed(2)}`);
  check('UP moves AWAY from camera (forward)', distUp > distDown + 1);
}

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
