import * as THREE from 'three';

export const PALETTE = {
  skyTop: 0x9ec9ff,
  skyMid: 0xffd9c4,
  skyBottom: 0xfff2e0,
  water: 0x86d8e8,
  waterDeep: 0x4aa8c4,
  grass: 0x9edb8a,
  grassDark: 0x7cc46f,
  grassLight: 0xc3eba6,
  sand: 0xf6e6bd,
  rock: 0xb8b2ab,
  trunk: 0x8c6a4f,
};

const COLOR = new THREE.Color();

/** Give a geometry a flat vertex colour and normalise attributes for merging. */
export function tint(geometry, hex) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  geo.deleteAttribute('uv');
  geo.deleteAttribute('uv1');
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  COLOR.set(hex);
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = COLOR.r;
    arr[i * 3 + 1] = COLOR.g;
    arr[i * 3 + 2] = COLOR.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function paint(geometry, hex) {
  return tint(geometry, hex);
}

export function tintN(geometry, hex, jitter = 0) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  geo.deleteAttribute('uv');
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  const base = new THREE.Color(hex);
  for (let i = 0; i < count; i++) {
    const j = 1 + (Math.random() - 0.5) * jitter;
    arr[i * 3] = THREE.MathUtils.clamp(base.r * j, 0, 1);
    arr[i * 3 + 1] = THREE.MathUtils.clamp(base.g * j, 0, 1);
    arr[i * 3 + 2] = THREE.MathUtils.clamp(base.b * j, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Shared standard material for vertex-coloured low-poly props. */
export const propMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.85,
  metalness: 0.0,
  flatShading: true,
});

export const propMaterialSmooth = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.8,
  metalness: 0.0,
  flatShading: false,
});

/** Soft round sprite used for glows, fireflies and particles. */
let _glowTexture = null;
export function glowTexture() {
  if (_glowTexture) return _glowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  _glowTexture = new THREE.CanvasTexture(canvas);
  _glowTexture.colorSpace = THREE.SRGBColorSpace;
  return _glowTexture;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeGlowSprite(color, scale = 3, opacity = 0.85) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(scale);
  return sprite;
}
