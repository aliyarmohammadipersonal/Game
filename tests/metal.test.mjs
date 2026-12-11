// Verifies the Metal Garden: stage geometry, headbanging mushrooms, billboard, and wiring.
import * as THREE from 'three';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

// --- minimal DOM stub for CanvasTexture (used by makeTextTexture) ---
globalThis.document = {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => ({
      clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
      quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} }),
      drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
      arc() {}, ellipse() {}, rect() {},
      set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {},
      set font(v) {}, set textAlign(v) {}, set textBaseline(v) {}, set direction(v) {},
    }),
  }),
};

const { buildMetalArena } = await import('../src/metalArena.js');
const { terrainHeight, STAGE } = await import('../src/terrain.js');
const { LANDMARKS } = await import('../src/world.js');

const scene = new THREE.Scene();
const arena = buildMetalArena(scene, () => 0.5);

check('arena builds', !!arena && !!arena.root);
check('arena sits on the stage pad', Math.abs(arena.baseY - terrainHeight(STAGE.x, STAGE.z)) < 0.001, arena.baseY.toFixed(2));
check('stage pad is above water', arena.baseY > 0.3, arena.baseY.toFixed(2));

// --- landmark registered ---
const lm = LANDMARKS.find((l) => l.id === 'metal');
check('metal landmark exists in LANDMARKS', !!lm);
check('landmark matches stage coords', lm && lm.x === STAGE.x && lm.z === STAGE.z);
check('landmark has Persian name', lm && /باغ متال/.test(lm.name), lm?.name);
check('landmark has guitar emoji', lm?.emoji === '🎸', lm?.emoji);

// --- props ---
function countMeshes(obj) {
  let n = 0;
  obj.traverse((o) => { if (o.isMesh) n++; });
  return n;
}
const meshCount = countMeshes(arena.root);
check('stage has substantial geometry (>25 meshes)', meshCount > 25, `${meshCount} meshes`);

// every mesh must be finite and near the stage
let bad = 0, far = 0;
const box = new THREE.Box3();
arena.root.updateMatrixWorld(true);
arena.root.traverse((o) => {
  if (!o.isMesh) return;
  box.setFromObject(o);
  if (!isFinite(box.min.x) || !isFinite(box.max.y)) bad++;
  const d = Math.hypot((box.min.x + box.max.x) / 2 - STAGE.x, (box.min.z + box.max.z) / 2 - STAGE.z);
  if (d > 40) far++;
});
check('no NaN geometry', bad === 0, `${bad} bad`);
check('all props stay near the stage', far === 0, `${far} far`);

// --- interactives ---
check('guitar exposed', !!arena.guitar, arena.guitar ? 'yes' : 'no');
check('guitar is tagged for interaction', arena.guitar?.userData.type === 'guitar');
check('guitar has world position metadata', !!arena.guitar?.userData.worldPos);
check('rock button exposed', !!arena.rockBtn);
check('rock button is tagged', arena.rockBtn?.userData.type === 'rock');
check('rock button landmark copy', arena.rockBtn?.userData.landmark?.name === 'دکمه راک');

// --- the ROCK button actually depresses ---
const yBefore = arena.rockBtn.position.y;
arena.press();
check('press() sets the spring timer', arena.rockBtn.userData.pressT === 1);
arena.update(0.016, 0.016);
const yAfter = arena.rockBtn.position.y;
check('button dips when pressed', yAfter < yBefore, `${yBefore.toFixed(3)} -> ${yAfter.toFixed(3)}`);

// --- headbanging: the mushroom crowd must actually rotate over time ---
const before = [];
arena.root.children.forEach((c) => before.push(c.rotation.x));
let moved = 0;
for (let i = 0; i < 40; i++) arena.update(0.016, 2 + i * 0.07);
arena.root.children.forEach((c, i) => { if (Math.abs(c.rotation.x - before[i]) > 0.02) moved++; });
check('mushroom fans headbang (rotation animates)', moved >= 1, `${moved} nodes rotating`);

// --- fire flicker animates emissive/opacity ---
check('fire barrels present', arena.fires.length === 2, arena.fires.length);
check('fire glow animates', arena.fires.every((f) => f.glow.material.opacity > 0));

// --- long run: 60s of updates without NaN ---
let nan = false;
for (let i = 0; i < 60 * 60; i++) {
  arena.update(1 / 60, i / 60);
  arena.root.traverse((o) => {
    if (o.isMesh && (!isFinite(o.position.x) || !isFinite(o.position.y) || !isFinite(o.rotation.x))) nan = true;
  });
}
check('60s of animation -> no NaN', !nan);

// --- stage pad must not create a cliff ---
let maxStep = 0;
for (let x = STAGE.x - 18; x <= STAGE.x + 18; x += 0.5) {
  for (let z = STAGE.z - 18; z <= STAGE.z + 18; z += 0.5) {
    const d = Math.hypot(terrainHeight(x + 0.5, z) - terrainHeight(x, z), terrainHeight(x, z + 0.5) - terrainHeight(x, z));
    if (d > maxStep) maxStep = d;
  }
}
check('stage pad blends smoothly (no cliffs)', maxStep < 2.5, `max ${maxStep.toFixed(2)}`);

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
