import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { tint, propMaterial } from './materials.js';

/** ---------- PANDA (the player character) ---------- */
// Fully articulated: head pivot (look/blink), 2 arm pivots, 2 leg pivots.
export function createPanda() {
  const g = new THREE.Group();
  const white = 0xffffff;
  const black = 0x2b2730;
  const pink = 0xffb3c6;

  // ---------- BODY (static core) ----------
  const bodyParts = [];

  const body = new THREE.SphereGeometry(0.7, 18, 14);
  body.scale(1, 1.05, 0.86);
  body.translate(0, 0.72, 0);
  bodyParts.push(tint(body, white));

  // black shoulder mantle
  const shawl = new THREE.SphereGeometry(0.72, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
  shawl.scale(1, 0.52, 0.87);
  shawl.translate(0, 0.78, 0);
  bodyParts.push(tint(shawl, black));

  // belly patch (lighter)
  const belly = new THREE.SphereGeometry(0.42, 14, 12);
  belly.scale(1, 1.1, 0.45);
  belly.translate(0, 0.62, 0.56);
  bodyParts.push(tint(belly, 0xfffaf5));

  // tail
  const tail = new THREE.SphereGeometry(0.13, 10, 8);
  tail.translate(0, 0.66, -0.63);
  bodyParts.push(tint(tail, white));

  const bodyMesh = new THREE.Mesh(mergeGeometries(bodyParts, false), propMaterial);
  bodyMesh.castShadow = bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  // ---------- HEAD (pivot so it can look around & nod) ----------
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.16, 0);
  g.add(headPivot);

  const headParts = [];
  const H = (geo) => headParts.push(geo);

  // skull
  const skull = new THREE.SphereGeometry(0.63, 18, 16);
  skull.scale(1, 0.97, 0.93);
  skull.translate(0, 0.14, 0);
  H(tint(skull, white));

  // ears
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.265, 14, 12);
    ear.translate(s * 0.47, 0.63, -0.02);
    H(tint(ear, black));
    const innerEar = new THREE.SphereGeometry(0.125, 12, 10);
    innerEar.scale(1, 1, 0.55);
    innerEar.translate(s * 0.49, 0.69, 0.09);
    H(tint(innerEar, pink));
  }

  // eye patches (classic panda teardrops)
  for (const s of [-1, 1]) {
    const patch = new THREE.SphereGeometry(0.205, 14, 12);
    patch.scale(1, 1.28, 0.6);
    patch.rotateZ(s * 0.22);
    patch.translate(s * 0.245, 0.16, 0.51);
    H(tint(patch, black));
  }

  // muzzle
  const muzzle = new THREE.SphereGeometry(0.23, 14, 12);
  muzzle.scale(1, 0.82, 0.72);
  muzzle.translate(0, -0.06, 0.52);
  H(tint(muzzle, 0xfffaf5));

  // nose
  const nose = new THREE.SphereGeometry(0.078, 12, 10);
  nose.scale(1.25, 0.85, 1.05);
  nose.translate(0, -0.02, 0.68);
  H(tint(nose, black));

  // smile
  for (const s of [-1, 1]) {
    const smile = new THREE.TorusGeometry(0.1, 0.018, 6, 12, Math.PI * 1.1);
    smile.rotateZ(Math.PI * (s > 0 ? 0.05 : 0.95));
    smile.rotateY(0.12 * s);
    smile.translate(s * 0.075, -0.12, 0.63);
    H(tint(smile, 0x9a8f96));
  }

  // blush
  for (const s of [-1, 1]) {
    const blush = new THREE.SphereGeometry(0.105, 12, 10);
    blush.scale(1, 0.62, 0.35);
    blush.translate(s * 0.45, -0.1, 0.42);
    H(tint(blush, pink));
  }

  // bow
  for (const s of [-1, 1]) {
    const loop = new THREE.SphereGeometry(0.135, 12, 10);
    loop.scale(1.3, 1, 0.62);
    loop.translate(s * 0.145, 0.72, 0.18);
    H(tint(loop, 0xff7fa5));
  }
  const knot = new THREE.SphereGeometry(0.075, 10, 8);
  knot.translate(0, 0.72, 0.22);
  H(tint(knot, 0xffd23f));

  const headMesh = new THREE.Mesh(mergeGeometries(headParts, false), propMaterial);
  headMesh.castShadow = headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // eyes (separate so they can blink)
  const eyeLids = [];
  for (const s of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(s * 0.25, 0.19, 0.62);
    const whiteE = new THREE.SphereGeometry(0.088, 12, 10);
    const eyeMesh = new THREE.Mesh(tint(whiteE, 0xffffff), propMaterial);
    eyeGroup.add(eyeMesh);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 10, 8),
      propMaterial.clone()
    );
    pupil.geometry = tint(new THREE.SphereGeometry(0.058, 10, 8), 0x1a1620);
    pupil.position.set(0, -0.006, 0.045);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    glint.position.set(0.022 * s, 0.03, 0.075);
    eyeGroup.add(glint);
    // dark lid that squashes on blink
    const lid = new THREE.Group();
    const lidMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.092, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ color: black })
    );
    lid.add(lidMesh);
    lid.position.set(0, 0.02, 0);
    lid.scale.y = 1;
    eyeGroup.add(lid);
    eyeLids.push(lid);
    headPivot.add(eyeGroup);
  }

  // ---------- ARMS ----------
  const armPivots = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.6, 0.9, 0);

    const armParts = [];
    const upper = new THREE.CapsuleGeometry(0.135, 0.3, 6, 10);
    upper.rotateZ(s * 0.42);
    upper.translate(s * 0.14, -0.2, 0);
    armParts.push(tint(upper, black));
    const paw = new THREE.SphereGeometry(0.155, 12, 10);
    paw.scale(1, 0.8, 1.1);
    paw.translate(s * 0.27, -0.42, 0.02);
    armParts.push(tint(paw, black));
    // pink paw pad
    const pad = new THREE.SphereGeometry(0.07, 8, 6);
    pad.scale(1, 0.4, 1);
    pad.translate(s * 0.3, -0.5, 0.12);
    armParts.push(tint(pad, pink));

    const armMesh = new THREE.Mesh(mergeGeometries(armParts, false), propMaterial);
    armMesh.castShadow = armMesh.receiveShadow = true;
    pivot.add(armMesh);
    g.add(pivot);
    armPivots.push(pivot);
  }

  // ---------- LEGS ----------
  const legPivots = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.29, 0.42, 0);

    const legParts = [];
    const thigh = new THREE.CapsuleGeometry(0.16, 0.2, 6, 10);
    thigh.translate(0, -0.16, 0);
    legParts.push(tint(thigh, black));
    const foot = new THREE.SphereGeometry(0.195, 12, 10);
    foot.scale(1, 0.55, 1.3);
    foot.translate(0, -0.34, 0.06);
    legParts.push(tint(foot, black));
    // toe pads
    for (let i = -1; i <= 1; i++) {
      const toe = new THREE.SphereGeometry(0.045, 6, 5);
      toe.scale(1, 0.4, 1);
      toe.translate(i * 0.075, -0.36, 0.21);
      legParts.push(tint(toe, pink));
    }

    const legMesh = new THREE.Mesh(mergeGeometries(legParts, false), propMaterial);
    legMesh.castShadow = legMesh.receiveShadow = true;
    pivot.add(legMesh);
    g.add(pivot);
    legPivots.push(pivot);
  }

  // ---------- SHROOM BUDDY BACKPACK ----------
  const buddy = new THREE.Group();
  const stem = new THREE.CylinderGeometry(0.085, 0.105, 0.27, 10);
  stem.translate(0, 0.135, 0);
  const cap = new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  cap.scale(1, 0.78, 1);
  cap.translate(0, 0.29, 0);
  const bm = new THREE.Mesh(
    mergeGeometries([tint(stem, 0xfff3e0), tint(cap, 0xff6b6b)], false),
    propMaterial
  );
  bm.castShadow = true;
  buddy.add(bm);
  const dots = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const rr = i % 2 ? 0.1 : 0.16;
    const d = new THREE.SphereGeometry(0.048, 6, 6);
    d.scale(1, 0.5, 1);
    d.translate(Math.cos(a) * rr, 0.35 + (i % 2 ? 0.035 : 0), Math.sin(a) * rr);
    dots.push(tint(d, 0xffffff));
  }
  buddy.add(new THREE.Mesh(mergeGeometries(dots, false), propMaterial));
  buddy.position.set(0, 0.62, -0.66);
  buddy.rotation.x = -0.12;
  buddy.scale.setScalar(0.92);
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
    legPivots,
    headPivot,
    eyeLidL: eyeLids[0],
    eyeLidR: eyeLids[1],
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
