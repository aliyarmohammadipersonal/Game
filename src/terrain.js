import * as THREE from 'three';
import { makeNoise2D, fbm, smoothstep, clamp } from './noise.js';
import { tintN, propMaterial } from './materials.js';

const noise = makeNoise2D(2024);

export const ISLAND_RADIUS = 54;
export const LAKE = { x: 32, z: -20, r: 8 };
export const HILL = { x: 24, z: 30, r: 16 };
export const GROVE = { x: -30, z: -26, r: 14 };
export const STAGE = { x: 24, z: -30, r: 10 };   // metal concert stage

/** Terrain height at world x,z. Used by gameplay + props. */
export function terrainHeight(x, z) {
  const dist = Math.hypot(x, z);
  // bowl + hills: gentle meadow with a few rolling hills
  const base = fbm(noise, x * 0.028, z * 0.028, 4) * 3.2;
  const hills = Math.max(0, fbm(noise, x * 0.012 + 31.7, z * 0.012 - 12.3, 3)) * 7.0;
  // mushroom grove: bumpy elevated ground
  const groveHill = smoothstep(GROVE.r, 0, Math.hypot(x - GROVE.x, z - GROVE.z)) * 4.2;
  // tall starry hill
  const starryHill = smoothstep(HILL.r, 0, Math.hypot(x - HILL.x, z - HILL.z)) * 5.6;
  // flatten a pad for the concert stage
  const stagePad = smoothstep(STAGE.r + 3, STAGE.r - 4, Math.hypot(x - STAGE.x, z - STAGE.z));
  // flatten the starting clearing / party plaza
  const plaza = smoothstep(16, 0, Math.hypot(x, z));
  let h = base + hills + groveHill + starryHill;

  // carve a small lake basin (rim stays dry so you can stand at the shore)
  const lakeD = Math.hypot(x - LAKE.x, z - LAKE.z);
  const lakeMask = smoothstep(LAKE.r, LAKE.r - 5.5, lakeD);
  h = h * (1 - lakeMask) + lakeMask * (-2.1);

  h = h * (1 - plaza * 0.94) + plaza * 0.35;
  // level the stage pad at a comfortable height
  h = h * (1 - stagePad) + stagePad * 1.6;

  // coastline: sink below the water outside the island
  const shore = smoothstep(ISLAND_RADIUS + 4, ISLAND_RADIUS - 16, dist);
  h = h * shore - (1 - shore) * 7.5;
  return h;
}

export function isWalkable(x, z) {
  return terrainHeight(x, z) > -0.45;
}

/**
 * Builds the island: terrain mesh + water + shoreline foam ring.
 */
export function createTerrain(scene) {
  const size = 170;
  const seg = 110;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xf7e6b8);
  const sandWet = new THREE.Color(0xe2cf9c);
  const grass = new THREE.Color(0x93d883);
  const grassDeep = new THREE.Color(0x6ebd6b);
  const grassLight = new THREE.Color(0xc0e9a2);
  const rock = new THREE.Color(0xa9a49d);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);

    const slopeNoise = fbm(noise, x * 0.09 + 7, z * 0.09 - 3, 2);
    if (h < -0.4) {
      c.copy(sandWet).lerp(new THREE.Color(0x9fb8a8), clamp(-h / 6, 0, 1));
    } else if (h < 1.1) {
      c.copy(sand).lerp(sandWet, clamp((h + 0.4) / 1.5, 0, 1));
    } else if (h < 2.2) {
      c.copy(sand).lerp(grass, smoothstep(1.1, 2.2, h));
    } else {
      const t = clamp((h - 2.2) / 9, 0, 1);
      c.copy(grass).lerp(grassDeep, t * 0.75);
      c.lerp(grassLight, clamp(slopeNoise * 0.5 + 0.35, 0, 1) * 0.5);
      if (h > 8.5) c.lerp(rock, smoothstep(8.5, 12.5, h) * 0.6);
    }
    const j = 1 + slopeNoise * 0.06;
    colors[i * 3] = c.r * j;
    colors[i * 3 + 1] = c.g * j;
    colors[i * 3 + 2] = c.b * j;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
  });
  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  terrain.castShadow = false;
  scene.add(terrain);

  // ---- water ----
  const waterGeo = new THREE.PlaneGeometry(520, 520, 44, 44);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7fd4e8,
    transparent: true,
    opacity: 0.82,
    roughness: 0.15,
    metalness: 0.35,
    flatShading: true,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -0.35;
  water.receiveShadow = false;
  scene.add(water);
  const waterBase = waterGeo.attributes.position.array.slice();

  // ---- sea floor glow ring (fake depth fade) ----
  const floorGeo = new THREE.CircleGeometry(260, 48);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshBasicMaterial({ color: 0x2f8ea8 })
  );
  floor.position.y = -7.6;
  scene.add(floor);

  function update(t) {
    const arr = waterGeo.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = waterBase[i];
      const z = waterBase[i + 2];
      arr[i + 1] =
        Math.sin(x * 0.18 + t * 1.1) * 0.16 +
        Math.cos(z * 0.24 + t * 0.8) * 0.14 +
        Math.sin((x + z) * 0.07 + t * 0.5) * 0.22;
    }
    waterGeo.attributes.position.needsUpdate = true;
    waterBase;
  }

  return { terrain, water, update };
}

/** Scatter helper that keeps props on land and avoids the plaza. */
export function scatter(count, opts, fn) {
  const { minR = 8, maxR = ISLAND_RADIUS - 2, seed = 1, minH = 0.6, inner = 7 } = opts || {};
  const rnd = (function (s) {
    let a = s >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })(seed);

  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 80) {
    guard++;
    const ang = rnd() * Math.PI * 2;
    const r = minR + Math.sqrt(rnd()) * (maxR - minR);
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    if (Math.hypot(x, z) < inner) continue;
    const h = terrainHeight(x, z);
    if (h < minH) continue;
    fn(x, h, z, rnd);
    placed++;
  }
}

export { noise };
