// Verifies that joystick input maps to the correct screen-space direction.
const noop = () => {};
globalThis.document = { createElement:(t)=>{ if(t==='canvas'){const c={width:0,height:0};c.getContext=()=>new Proxy({},{get(){return()=>({addColorStop:noop})},set(){return true}});return c;} return {style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}}; } };
globalThis.window = globalThis;
globalThis.performance = { now: () => Date.now() };
try { Object.defineProperty(globalThis,'navigator',{value:{userAgent:'iPhone'},configurable:true}); } catch(e){}

import * as THREE from 'three';
const { Player } = await import('../src/player.js');
const { CameraRig } = await import('../src/cameraRig.js');

function makeInput(x, y) {
  return {
    move:{x,y}, sprint:false, keys:new Set(),
    readMove(){ return {x, y, mag: Math.hypot(x,y)}; },
    consumeJump(){ return false; }, consumeLook(){ return {x:0,y:0}; },
    consumeZoom(){ return 0; }, consumeInteract(){ return false; }, consumeTap(){ return null; },
  };
}

let pass = 0, fail = 0;
const check = (name, ok, extra='') => { ok ? (pass++, console.log('  ✅', name)) : (fail++, console.log('  ❌', name, extra)); };

const scene = new THREE.Scene();
const stillInput = { keys:new Set(), consumeLook:()=>({x:0,y:0}), consumeZoom:()=>0, consumeInteract:()=>false, consumeTap:()=>null, readMove:()=>({x:0,y:0,mag:0}), move:{x:0,y:0} };

for (const yaw of [0, Math.PI/2, Math.PI, -Math.PI/2, 0.9, 2.4]) {
  const yawDeg = (yaw * 180 / Math.PI).toFixed(0);
  console.log(`\n--- camera yaw = ${yawDeg}° ---`);

  const cam = new THREE.PerspectiveCamera(58, 0.5, 0.1, 900);
  const target = new THREE.Vector3(0, 0.5, 0);
  const rig = new CameraRig(cam, target);
  rig.yaw = yaw;
  rig.firstFrame = true;
  for (let i=0;i<30;i++) rig.update(1/60, stillInput, new THREE.Vector3());

  // camera basis
  cam.updateMatrixWorld();
  const fwd = new THREE.Vector3();
  cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0,1,0)).normalize();

  // ---- press UP ----
  const p1 = new Player(scene); p1.pos.set(0, 0.35, 0); p1.vel.set(0,0,0);
  const inUp = makeInput(0, 1);
  for (let i=0;i<90;i++) p1.update(1/60, inUp, yaw);
  const dUp = new THREE.Vector3().subVectors(p1.pos, new THREE.Vector3(0,0.35,0)); dUp.y = 0;
  const upF = dUp.dot(fwd), upR = dUp.dot(right);
  check(`push UP → moves INTO screen (fwd=${upF.toFixed(2)}, side=${upR.toFixed(2)})`, upF > 0.5 && Math.abs(upR) < 0.6);

  // ---- press DOWN ----
  const p2 = new Player(scene); p2.pos.set(0, 0.35, 0);
  const inDown = makeInput(0, -1);
  for (let i=0;i<90;i++) p2.update(1/60, inDown, yaw);
  const dDown = new THREE.Vector3().subVectors(p2.pos, new THREE.Vector3(0,0.35,0)); dDown.y = 0;
  const dF = dDown.dot(fwd), dR = dDown.dot(right);
  check(`push DOWN → moves OUT of screen (fwd=${dF.toFixed(2)}, side=${dR.toFixed(2)})`, dF < -0.5 && Math.abs(dR) < 0.6);

  // ---- press RIGHT ----
  const p3 = new Player(scene); p3.pos.set(0, 0.35, 0);
  const inRight = makeInput(1, 0);
  for (let i=0;i<90;i++) p3.update(1/60, inRight, yaw);
  const dRight = new THREE.Vector3().subVectors(p3.pos, new THREE.Vector3(0,0.35,0)); dRight.y = 0;
  const rF = dRight.dot(fwd), rR = dRight.dot(right);
  check(`push RIGHT → moves to screen-right (fwd=${rF.toFixed(2)}, side=${rR.toFixed(2)})`, rR > 0.5 && Math.abs(rF) < 0.6);

  // ---- press LEFT ----
  const p4 = new Player(scene); p4.pos.set(0, 0.35, 0);
  const inLeft = makeInput(-1, 0);
  for (let i=0;i<90;i++) p4.update(1/60, inLeft, yaw);
  const dLeft = new THREE.Vector3().subVectors(p4.pos, new THREE.Vector3(0,0.35,0)); dLeft.y = 0;
  const lF = dLeft.dot(fwd), lR = dLeft.dot(right);
  check(`push LEFT → moves to screen-left (fwd=${lF.toFixed(2)}, side=${lR.toFixed(2)})`, lR < -0.5 && Math.abs(lF) < 0.6);
}

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
