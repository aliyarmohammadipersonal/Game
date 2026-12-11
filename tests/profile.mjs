const ctxStub = new Proxy({}, { get(){ return () => ({ addColorStop(){} }); }, set(){ return true; } });
globalThis.document = { createElement(tag){ if (tag === 'canvas') return { width:0, height:0, getContext(){ return ctxStub; } }; return {}; } };
globalThis.window = globalThis;
globalThis.performance = { now: () => Date.now() };
import * as THREE from 'three';
const { buildWorld } = await import('/home/user/Game/src/world.js');
const scene = new THREE.Scene();
buildWorld(scene);
const counts = new Map();
scene.traverse(o => {
  if (o.geometry && o.geometry.attributes.position) {
    const key = o.geometry.type + '|' + (o.material?.type||'') + '|' + (o.geometry.attributes.position.count > 5000 ? 'big' : 'small');
    counts.set(key, (counts.get(key)||0) + o.geometry.attributes.position.count);
  }
});
const arr=[...counts.entries()].sort((a,b)=>b[1]-a[1]);
for (const [k,v] of arr.slice(0,15)) console.log(String(v).padStart(8), k);
console.log('TOTAL', [...counts.values()].reduce((a,b)=>a+b,0));
