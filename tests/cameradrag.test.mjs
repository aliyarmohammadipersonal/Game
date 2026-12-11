const noop = () => {};
globalThis.document = { createElement:(t)=>{ if(t==='canvas'){const c={width:0,height:0};c.getContext=()=>new Proxy({},{get(){return()=>({addColorStop:noop})},set(){return true}});return c;} return {style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}}; } };
globalThis.window = globalThis;
globalThis.performance = { now: () => Date.now() };
try { Object.defineProperty(globalThis,'navigator',{value:{userAgent:'iPhone'},configurable:true}); } catch(e){}

import * as THREE from 'three';
const { CameraRig } = await import('../src/cameraRig.js');

let pass=0, fail=0;
const check=(n,ok,x='')=>{ ok?(pass++,console.log('  ✅',n)):(fail++,console.log('  ❌',n,x)); };

const cam = new THREE.PerspectiveCamera(58, 0.5, 0.1, 900);
const target = new THREE.Vector3(0, 0.5, 0);
const rig = new CameraRig(cam, target);
rig.yaw = 0;
rig.firstFrame = true;

const noLook = { keys:new Set(), consumeLook:()=>({x:0,y:0}), consumeZoom:()=>0 };
for (let i=0;i<20;i++) rig.update(1/60, noLook, new THREE.Vector3());

function camPos() { return cam.position.clone(); }
function camForward() { const v = new THREE.Vector3(); cam.getWorldDirection(v); v.y=0; return v.normalize(); }

const before = camPos();
const fwdBefore = camForward();

// drag finger to the RIGHT (lookDelta.x > 0)
const dragRight = { keys:new Set(), consumeLook:()=>({x: 200, y: 0}), consumeZoom:()=>0 };
rig.update(1/60, dragRight, new THREE.Vector3());
const fwdAfter = camForward();

const yawDelta = rig.yaw; // started at 0
const turnedRight = fwdBefore.clone().cross(fwdAfter).y; // >0 means the view rotated counter-clockwise (left)

console.log('drag RIGHT 200px: yaw went', (yawDelta*180/Math.PI).toFixed(1)+'°');
console.log('  camera forward before:', fwdBefore.toArray().map(v=>v.toFixed(2)).join(','));
console.log('  camera forward after: ', fwdAfter.toArray().map(v=>v.toFixed(2)).join(','));
console.log('  cross.y (sign tells turn direction):', turnedRight.toFixed(3));

// Choosing a convention: dragging right should swing the camera to look further to the right
// (i.e. the world appears to slide left). Screen-right = (-cos, sin) of yaw.
// yaw increasing moves forward from (0,1) toward (sin+, cos) = +x, which is *left* on screen.
// So dragging right must DECREASE yaw.
check('drag right ⇒ yaw decreases (camera pans right)', yawDelta < 0, `yaw=${yawDelta.toFixed(3)}`);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
