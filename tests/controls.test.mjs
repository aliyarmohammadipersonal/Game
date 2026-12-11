// FINAL control-scheme guarantee, across every camera angle:
//   UP    → panda travels deeper into the screen
//   DOWN  → panda travels toward the viewer
//   RIGHT → panda travels toward screen-right
//   LEFT  → panda travels toward screen-left
const noop = () => {};
globalThis.document = { createElement:(t)=>{ if(t==='canvas'){const c={width:0,height:0};c.getContext=()=>new Proxy({},{get(){return()=>({addColorStop:noop})},set(){return true}});return c;} return {style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}}; } };
globalThis.window = globalThis;
globalThis.performance = { now: () => Date.now() };
try { Object.defineProperty(globalThis,'navigator',{value:{userAgent:'iPhone'},configurable:true}); } catch(e){}

import * as THREE from 'three';
const { Player } = await import('../src/player.js');
const { CameraRig } = await import('../src/cameraRig.js');

let pass = 0, fail = 0;
const check = (n, ok, x='') => { ok ? (pass++, console.log('   ✅', n)) : (fail++, console.log('   ❌', n, x)); };

const still = { keys:new Set(), consumeLook:()=>({x:0,y:0}), consumeZoom:()=>0,
  consumeInteract:()=>false, consumeTap:()=>null, readMove:()=>({x:0,y:0,mag:0}), move:{x:0,y:0} };
const mk = (x,y) => ({ move:{x,y}, sprint:false, keys:new Set(),
  readMove(){return {x,y,mag:Math.hypot(x,y)}}, consumeJump(){return false},
  consumeLook(){return {x:0,y:0}}, consumeZoom(){return 0},
  consumeInteract(){return false}, consumeTap(){return null} });

const scene = new THREE.Scene();

for (const yawDeg of [0, 45, 90, 135, 180, 225, 270, 315]) {
  const yaw = yawDeg * Math.PI / 180;
  console.log(`\n--- camera yaw ${yawDeg}° ---`);

  const cam = new THREE.PerspectiveCamera(58, 0.5, 0.1, 900);
  const target = new THREE.Vector3(0, 0.5, 0);
  const rig = new CameraRig(cam, target);
  rig.yaw = yaw; rig.firstFrame = true;
  for (let i=0;i<40;i++) rig.update(1/60, still, new THREE.Vector3());
  cam.updateMatrixWorld();

  // Screen basis derived from the ACTUAL camera, exactly like the player sees it
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0); right.y = 0; right.normalize();
  const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();

  const run = (dx, dy) => {
    const p = new Player(scene); p.pos.set(0, 0.35, 0); p.vel.set(0,0,0);
    const inp = mk(dx, dy);
    for (let i=0;i<100;i++) p.update(1/60, inp, yaw);
    return new THREE.Vector3(p.pos.x, 0, p.pos.z);
  };

  const up = run(0, 1), down = run(0, -1);
  check('UP   → into screen', up.dot(fwd) > 1 && Math.abs(up.dot(right)) < 1.2, `fwd=${up.dot(fwd).toFixed(1)}`);
  check('DOWN → out of screen', down.dot(fwd) < -1 && Math.abs(down.dot(right)) < 1.2, `fwd=${down.dot(fwd).toFixed(1)}`);

  // RIGHT: the cross product of two straight-line moves cancels bias, so just
  // sum the lateral component of both diagonals as a stable single measurement.
  const rt = run(1, 0), lf = run(-1, 0);
  check('RIGHT→ screen-right', rt.dot(right) > 1 && Math.abs(rt.dot(fwd)) < 1.2, `right=${rt.dot(right).toFixed(1)}`);
  check('LEFT → screen-left',  lf.dot(right) < -1 && Math.abs(lf.dot(fwd)) < 1.2, `right=${lf.dot(right).toFixed(1)}`);
}

console.log(`\n${'='.repeat(50)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
