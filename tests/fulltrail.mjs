const noop=()=>{};
globalThis.document={createElement:(t)=>{if(t==='canvas'){const c={width:0,height:0};c.getContext=()=>new Proxy({},{get(){return()=>({addColorStop:noop})},set(){return true}});return c;}return{style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}}}};
globalThis.window=globalThis; globalThis.performance={now:()=>Date.now()};
try{Object.defineProperty(globalThis,'navigator',{value:{userAgent:'iPhone'},configurable:true});}catch(e){}
import * as THREE from 'three';
const { Player } = await import('/home/user/Game/src/player.js');
const { CameraRig } = await import('/home/user/Game/src/cameraRig.js');

console.log('SIMULATING THE REAL FLOW:');
console.log('1. Game starts, camera parks behind panda at yaw = facing');
console.log('2. Player pushes joystick UP\n');

const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(58, 390/844, 0.1, 900);
const player = new Player(scene);
player.pos.set(0, 0.35, 18);
player.facing = Math.PI;  // facing -Z

const rig = new CameraRig(cam, player.pos);
rig.yaw = player.facing;  // camera behind ⇒ yaw = facing
rig.firstFrame = true;

console.log('   player.facing =', (player.facing*180/Math.PI).toFixed(0)+'°  (looking toward -Z)');
console.log('   rig.yaw       =', (rig.yaw*180/Math.PI).toFixed(0)+'°');

const still = { keys:new Set(), consumeLook:()=>({x:0,y:0}), consumeZoom:()=>0,
  consumeInteract:()=>false, consumeTap:()=>null, readMove:()=>({x:0,y:0,mag:0}), move:{x:0,y:0} };
for (let i=0;i<30;i++) rig.update(1/60, still, player.vel);

console.log('\n   camera position:', cam.position.toArray().map(v=>v.toFixed(1)).join(', '));
console.log('   player position:', player.pos.toArray().map(v=>v.toFixed(1)).join(', '));
const relZ = cam.position.z - player.pos.z;
console.log('   camera is at z offset:', relZ.toFixed(1), relZ > 0 ? '(behind if facing -Z ✅)' : '(in front ❌)');

// now push UP
const up = { move:{x:0,y:1}, sprint:false, keys:new Set(),
  readMove(){return {x:0,y:1,mag:1}}, consumeJump(){return false},
  consumeLook(){return {x:0,y:0}}, consumeZoom(){return 0},
  consumeInteract(){return false}, consumeTap(){return null} };

const zBefore = player.pos.z;
const camDistBefore = cam.position.distanceTo(player.pos);
for (let i=0;i<120;i++) { player.update(1/60, up, rig.yaw); rig.update(1/60, still, player.vel); }
const zAfter = player.pos.z;
const camDistAfter = cam.position.distanceTo(player.pos);

console.log('\n   push UP for 2s:');
console.log('   player z:', zBefore.toFixed(1), '→', zAfter.toFixed(1), zAfter < zBefore ? '(moved -Z = forward ✅)' : '(moved +Z = BACKWARD ❌)');
console.log('   dist from camera:', camDistBefore.toFixed(1), '→', camDistAfter.toFixed(1));
console.log('   => panda', camDistAfter > camDistBefore ? 'moved AWAY from camera (into screen ✅)' : 'came CLOSER (wrong ❌)');

// push DOWN
const down = { ...up, move:{x:0,y:-1}, readMove(){return {x:0,y:-1,mag:1}} };
const zB2 = player.pos.z;
const cdB2 = cam.position.distanceTo(player.pos);
for (let i=0;i<120;i++) { player.update(1/60, down, rig.yaw); rig.update(1/60, still, player.vel); }
console.log('\n   push DOWN for 2s:');
console.log('   player z:', zB2.toFixed(1), '→', player.pos.z.toFixed(1));
console.log('   dist from camera:', cdB2.toFixed(1), '→', cam.position.distanceTo(player.pos).toFixed(1));
console.log('   => panda', cam.position.distanceTo(player.pos) < cdB2 ? 'came CLOSER (out of screen ✅)' : 'went away (wrong ❌)');
