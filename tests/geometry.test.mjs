// Validate all geometry data integrity (NaN, NaN bounds, etc.)
const noop=()=>{};
globalThis.document={createElement:(t)=>{if(t==='canvas'){const c={width:0,height:0};c.getContext=()=>new Proxy({},{get(){return()=>({addColorStop:noop})},set(){return true}});return c}return{style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}}}};
globalThis.window=globalThis; globalThis.performance={now:()=>Date.now()};
try{Object.defineProperty(globalThis,'navigator',{value:{userAgent:'iPhone'},configurable:true});}catch(e){}

import * as THREE from 'three';
const { buildWorld } = await import('../src/world.js');
const scene = new THREE.Scene();
buildWorld(scene);

let bad = 0, checked = 0;
const nanIssues = [];
const issues = [];
scene.traverse((o) => {
  if (!o.geometry) return;
  const g = o.geometry;
  const pos = g.attributes.position;
  if (!pos) return;
  checked++;
  const arr = pos.array;
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) { bad++; nanIssues.push({obj: o.type, geo: g.type, idx: i}); break; }
  }
  // color attribute must be within 0..1
  if (g.attributes.color) {
    const c = g.attributes.color.array;
    for (let i = 0; i < c.length; i++) {
      if (c[i] < -0.01 || c[i] > 1.01 || !Number.isFinite(c[i])) {
        issues.push(`${o.type}/${g.type}: color out of range at ${i} = ${c[i]}`);
        break;
      }
    }
  }
  // normal attribute
  if (g.attributes.normal) {
    const n = g.attributes.normal.array;
    for (let i = 0; i < n.length; i++) {
      if (!Number.isFinite(n[i])) { issues.push(`${o.type}/${g.type}: NaN normal`); break; }
    }
  }
});

console.log('Meshes checked:', checked);
console.log('Geometry with NaN positions:', bad);
console.log('Other issues:', issues.length);
if (issues.length) console.log(issues.slice(0,10).join('\n'));

// bounding box sanity
const box = new THREE.Box3().setFromObject(scene);
console.log('\nScene bounds:');
console.log('  min:', box.min.toArray().map(v=>v.toFixed(1)).join(', '));
console.log('  max:', box.max.toArray().map(v=>v.toFixed(1)).join(', '));
const size = box.getSize(new THREE.Vector3());
console.log('  size:', size.toArray().map(v=>v.toFixed(1)).join(' × '));
console.log(bad === 0 && issues.length === 0 ? '\n✅ ALL GEOMETRY VALID' : '\n❌ PROBLEMS FOUND');
