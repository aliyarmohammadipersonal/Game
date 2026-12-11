import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { tint, propMaterial } from './materials.js';

/** ---------- PANDA (the player character) ---------- */
export function createPanda() {
  const g = new THREE.Group();
  const white = 0xffffff;
  const black = 0x2f2b33;
  const pink = 0xffb3c6;

  const parts = [];

  // head
  const head = new THREE.SphereGeometry(0.62, 16, 14);
  head.scale(1, 0.95, 0.92);
  head.translate(0, 1.28, 0);
  parts.push(tint(head, white));

  // ears
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.26, 12, 10);
    ear.translate(s * 0.46, 1.78, 0);
    parts.push(tint(ear, black));
    const inner = new THREE.SphereGeometry(0.12, 10, 8);
    inner.translate(s * 0.48, 1.84, 0.1);
    parts.push(tint(inner, pink));
  }

  // eye patches
  for (const s of [-1, 1]) {
    const patch = new THREE.SphereGeometry(0.2, 12, 10);
    patch.scale(1, 1.25, 0.55);
    patch.translate(s * 0.24, 1.32, 0.5);
    parts.push(tint(patch, black));
    const eye = new THREE.SphereGeometry(0.085, 10, 8);
    eye.translate(s * 0.25, 1.34, 0.63);
    parts.push(tint(eye, 0xffffff));
    const pupil = new THREE.SphereGeometry(0.055, 8, 8);
    pupil.translate(s * 0.25, 1.335, 0.67);
    parts.push(tint(pupil, 0x1a1a20));
    // blush
    const blush = new THREE.SphereGeometry(0.1, 10, 8);
    blush.scale(1, 0.6, 0.4);
    blush.translate(s * 0.44, 1.12, 0.42);
    parts.push(tint(blush, pink));
  }

  // muzzle
  const muzzle = new THREE.SphereGeometry(0.22, 12, 10);
  muzzle.scale(1, 0.8, 0.7);
  muzzle.translate(0, 1.13, 0.5);
  parts.push(tint(muzzle, white));
  const nose = new THREE.SphereGeometry(0.075, 10, 8);
  nose.scale(1.2, 0.85, 1);
  nose.translate(0, 1.17, 0.66);
  parts.push(tint(nose, black));

  // body
  const body = new THREE.SphereGeometry(0.7, 16, 14);
  body.scale(1, 1.05, 0.85);
  body.translate(0, 0.72, 0);
  parts.push(tint(body, white));
  // black shawl over shoulders
  const shawl = new THREE.SphereGeometry(0.72, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  shawl.scale(1, 0.5, 0.86);
  shawl.translate(0, 0.78, 0);
  parts.push(tint(shawl, black));

  // legs
  for (const s of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.17, 0.2, 0.36, 10);
    leg.translate(s * 0.3, 0.2, 0.02);
    parts.push(tint(leg, black));
    const foot = new THREE.SphereGeometry(0.2, 10, 8);
    foot.scale(1, 0.55, 1.25);
    foot.translate(s * 0.3, 0.06, 0.08);
    parts.push(tint(foot, black));
  }

  // arms
  const armPivots = [];
  for (const s of [-1, 1]) {
    const armGroup = new THREE.Group();
    armGroup.position.set(s * 0.62, 0.92, 0);
    const arm = new THREE.CylinderGeometry(0.13, 0.15, 0.42, 10);
    arm.rotateZ(s * 0.5);
    arm.translate(s * 0.16, -0.16, 0);
    const armMesh = new THREE.Mesh(tint(arm, black), propMaterial);
    armMesh.castShadow = true;
    armGroup.add(armMesh);
    g.add(armGroup);
    armPivots.push(armGroup);
  }

  // tail
  const tail = new THREE.SphereGeometry(0.13, 8, 8);
  tail.translate(0, 0.66, -0.62);
  parts.push(tint(tail, white));

  // ribbon bow on head
  for (const s of [-1, 1]) {
    const loop = new THREE.SphereGeometry(0.13, 10, 8);
    loop.scale(1.25, 1, 0.6);
    loop.translate(s * 0.14, 1.86, 0.16);
    parts.push(tint(loop, 0xff7fa5));
  }
  const knot = new THREE.SphereGeometry(0.07, 8, 8);
  knot.translate(0, 1.86, 0.2);
  parts.push(tint(knot, 0xffd23f));

  const merged = mergeGeometries(parts, false);
  const mesh = new THREE.Mesh(merged, propMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // little backpack shroom buddy
  const buddy = new THREE.Group();
  const stem = new THREE.CylinderGeometry(0.08, 0.1, 0.26, 8);
  stem.translate(0, 0.13, 0);
  const cap = new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  cap.scale(1, 0.75, 1);
  cap.translate(0, 0.28, 0);
  const bm = new THREE.Mesh(
    mergeGeometries([tint(stem, 0xfff3e0), tint(cap, 0xff6b6b)], false),
    propMaterial
  );
  bm.castShadow = true;
  buddy.add(bm);
  const dots = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const d = new THREE.SphereGeometry(0.045, 6, 6);
    d.translate(Math.cos(a) * 0.13, 0.34, Math.sin(a) * 0.13);
    dots.push(tint(d, 0xffffff));
  }
  buddy.add(new THREE.Mesh(mergeGeometries(dots, false), propMaterial));
  buddy.position.set(0, 0.62, -0.66);
  buddy.scale.setScalar(0.9);
  g.add(buddy);

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return {
    group: g,
    armPivots,
    buddy,
  };
}

/** ---------- MUSHROOM ---------- */
const CAP_COLORS = [0xff6b6b, 0xff8f6b, 0xff5c8a, 0xb07cff, 0x5ec8f0, 0xffc94d];

export function createMushroom(rnd = Math.random, opts = {}) {
  const scale = opts.scale ?? 1;
  const capColor = opts.color ?? CAP_COLORS[Math.floor(rnd() * CAP_COLORS.length)];
  const parts = [];
  const stemH = 0.9 + rnd() * 0.5;
  const stem = new THREE.CylinderGeometry(0.16, 0.24, stemH, 8);
  stem.translate(0, stemH / 2, 0);
  parts.push(tint(stem, 0xfff3e0));

  const capR = 0.52 + rnd() * 0.35;
  const cap = new THREE.SphereGeometry(capR, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52);
  cap.scale(1, 0.72 + rnd() * 0.2, 1);
  cap.translate(0, stemH + 0.02, 0);
  parts.push(tint(cap, capColor));

  // gills under the cap
  const gills = new THREE.CylinderGeometry(capR * 0.9, capR * 0.55, 0.1, 9);
  gills.translate(0, stemH - 0.02, 0);
  parts.push(tint(gills, 0xffe3c4));

  // spots
  const spotCount = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < spotCount; i++) {
    const s = new THREE.SphereGeometry(0.08 + rnd() * 0.06, 6, 5);
    const a = rnd() * Math.PI * 2;
    const y = 0.35 + rnd() * 0.55;
    const r = capR * Math.sqrt(Math.max(0, 1 - y * y)) * 1.02;
    s.scale(1, 0.5, 1);
    s.translate(Math.cos(a) * r, stemH + 0.02 + y * capR * 0.72, Math.sin(a) * r);
    parts.push(tint(s, 0xffffff));
  }

  const geo = mergeGeometries(parts, false);
  const mesh = new THREE.Mesh(geo, propMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  group.scale.setScalar(scale);
  group.userData.capColor = capColor;
  group.userData.baseY = 0;
  group.userData.phase = rnd() * Math.PI * 2;
  return group;
}

/** ---------- TREE ---------- */
export function createTree(rnd = Math.random, variant = 0) {
  const parts = [];
  const h = 2.2 + rnd() * 1.6;
  const trunk = new THREE.CylinderGeometry(0.18, 0.3, h, 6);
  trunk.translate(0, h / 2, 0);
  parts.push(tint(trunk, 0x8c6a4f));

  if (variant === 1) {
    // pine tree
    const levels = 3;
    for (let i = 0; i < levels; i++) {
      const r = 1.5 - i * 0.38;
      const cone = new THREE.ConeGeometry(r, 1.5, 7);
      cone.translate(0, h * 0.7 + i * 0.95, 0);
      parts.push(tint(cone, i === levels - 1 ? 0x5fb85f : 0x4ea957));
    }
  } else {
    // round blob tree
    const blobs = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < blobs; i++) {
      const r = 0.9 + rnd() * 0.7;
      const s = new THREE.SphereGeometry(r, 8, 6);
      s.scale(1, 0.85, 1);
      s.translate((rnd() - 0.5) * 1.4, h + 0.2 + (rnd() - 0.4) * 0.9, (rnd() - 0.5) * 1.4);
      const c = [0x7cc46f, 0x6bb862, 0x8fd47c, 0x9fe08a][Math.floor(rnd() * 4)];
      parts.push(tint(s, c));
    }
  }

  const mesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  group.userData.phase = rnd() * Math.PI * 2;
  return group;
}

/** ---------- FLOWER / GRASS TUFT ---------- */
export function createFlower(rnd = Math.random) {
  const colors = [0xff8fab, 0xffd93d, 0xc77dff, 0xffffff, 0xff9f7d];
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.025, 0.03, 0.42, 5);
  stem.translate(0, 0.21, 0);
  parts.push(tint(stem, 0x6bb862));
  const petals = 5;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const p = new THREE.SphereGeometry(0.09, 5, 4);
    p.scale(1, 0.45, 1);
    p.translate(Math.cos(a) * 0.11, 0.44, Math.sin(a) * 0.11);
    parts.push(tint(p, colors[Math.floor(rnd() * colors.length)]));
  }
  const center = new THREE.SphereGeometry(0.07, 6, 5);
  center.translate(0, 0.45, 0);
  parts.push(tint(center, 0xffd93d));
  const mesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterial);
  mesh.castShadow = true;
  return mesh;
}

export function createGrassTuft(rnd = Math.random) {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.ConeGeometry(0.06, 0.5 + rnd() * 0.35, 4, 1);
    blade.translate((rnd() - 0.5) * 0.3, 0.28, (rnd() - 0.5) * 0.3);
    blade.rotateZ((rnd() - 0.5) * 0.5);
    parts.push(tint(blade, rnd() > 0.5 ? 0x8fd47c : 0x76c46b));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterial);
  return mesh;
}

/** ---------- ROCK ---------- */
export function createRock(rnd = Math.random) {
  const geo = new THREE.IcosahedronGeometry(0.5 + rnd() * 0.6, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) * (0.8 + rnd() * 0.5),
      pos.getY(i) * (0.6 + rnd() * 0.4),
      pos.getZ(i) * (0.8 + rnd() * 0.5)
    );
  }
  const geo2 = tint(geo, 0xa9a49d);
  geo2.computeVertexNormals();
  const mesh = new THREE.Mesh(geo2, propMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
