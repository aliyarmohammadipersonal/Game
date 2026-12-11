import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { tint, propMaterial, propMaterialSmooth } from './materials.js';
import { damp } from './noise.js';

/**
 * The band on stage — four stylised musician characters, built from
 * primitives so they read as their real-life counterparts:
 *
 *   • جیمز — frontman, short hair, goatee, black tee, angular Explorer guitar,
 *            sings into a microphone, wristbands
 *   • کرک  — lead guitar, long curly black hair, goatee, Flying-V guitar
 *   • لارس — drummer, short dark hair, goatee, white tee, behind the kit
 *   • راب  — bass, long brown dreads, tank top, wide "crab" stance
 *
 * Each has a full rig (head / arms / legs) and three performance modes:
 *   'idle'   – gentle sway, waiting for the crowd
 *   'thrash' – fast headbanging, fast strumming, jumping
 *   'ballad' – slow sway, clean soft strumming, eyes closed
 */

const SKIN = 0xd6a281;
const SKIN_SHADE = 0xc08d6f;
const DENIM = 0x2f3542;
const BLACK = 0x1a1720;
const BOOT = 0x241f26;

/* ------------------------------------------------------------------ */
/*  helpers                                                            */
/* ------------------------------------------------------------------ */

/** Flat 2-D silhouette extruded into a guitar body. */
function bodyFromShape(points, depth, color) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.center();
  return tint(geo, color);
}

/** Explorer body — angular, offset waist, the Hetfield signature. */
function explorerBody(color = 0x2b1b16) {
  return bodyFromShape(
    [
      [-0.42, 0.12], [-0.30, 0.30], [0.10, 0.34], [0.44, 0.22],
      [0.44, -0.10], [0.18, -0.30], [-0.16, -0.34], [-0.40, -0.20],
    ],
    0.13,
    color
  );
}

/** Flying-V body — the Kirk classic. */
function flyingVBody(color = 0x141018) {
  return bodyFromShape(
    [
      [-0.34, 0.30], [0.34, 0.30], [0.52, -0.34], [0.20, -0.26],
      [0.0, 0.04], [-0.20, -0.26], [-0.52, -0.34],
    ],
    0.11,
    color
  );
}

/** Rounded bass body. */
function bassBody(color = 0x2a1d16) {
  return bodyFromShape(
    [
      [-0.30, 0.26], [0.12, 0.34], [0.40, 0.16], [0.46, -0.14],
      [0.20, -0.34], [-0.16, -0.30], [-0.40, -0.08],
    ],
    0.14,
    color
  );
}

/** Common neck + headstock + strings on top of a body. */
function makeNeck(color = 0x3b2418, fretColor = 0x1d1620, strings = 6, len = 0.86) {
  const parts = [];
  const neck = new THREE.BoxGeometry(0.075, len, 0.055);
  neck.translate(0, len / 2, 0.02);
  parts.push(tint(neck, color));
  const board = new THREE.BoxGeometry(0.082, len * 0.98, 0.022);
  board.translate(0, len / 2, 0.055);
  parts.push(tint(board, fretColor));
  // frets
  for (let i = 1; i < 9; i++) {
    const fret = new THREE.BoxGeometry(0.086, 0.008, 0.024);
    fret.translate(0, (len / 9) * i, 0.057);
    parts.push(tint(fret, 0xcfc7d6));
  }
  // headstock
  const head = new THREE.BoxGeometry(0.11, 0.24, 0.04);
  head.translate(0, len + 0.1, 0.03);
  parts.push(tint(head, color));
  // tuners
  for (let i = 0; i < Math.min(strings, 4); i++) {
    for (const s of [-1, 1]) {
      const tuner = new THREE.CylinderGeometry(0.012, 0.012, 0.05, 5);
      tuner.rotateZ(Math.PI / 2);
      tuner.translate(s * 0.075, len + 0.04 + i * 0.05, 0.02);
      parts.push(tint(tuner, 0xd8d3e4));
    }
  }
  // strings
  for (let i = 0; i < strings; i++) {
    const sx = (i - (strings - 1) / 2) * 0.012;
    const str = new THREE.CylinderGeometry(0.0035, 0.0035, len + 0.08, 3);
    str.translate(sx, len / 2 + 0.02, 0.068);
    parts.push(tint(str, 0xd9d4e6));
  }
  // pickups
  for (const py of [0.1, 0.2]) {
    const pu = new THREE.BoxGeometry(0.19, 0.045, 0.03);
    pu.translate(0, py, 0.075);
    parts.push(tint(pu, 0x8a8296));
  }
  return parts;
}

/* ------------------------------------------------------------------ */
/*  body builder                                                       */
/* ------------------------------------------------------------------ */

function makeMusician({ height = 1.82, shirt = BLACK, shorts = DENIM, skinTone = SKIN }) {
  const g = new THREE.Group();
  const rig = { group: g, headPivot: null, armPivots: [], legPivots: [], hairPivot: null };

  const s = height / 1.82;

  // ---- legs (jeans + boots) ----
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, 0.86 * s, 0);
    const parts = [];
    const thigh = new THREE.CapsuleGeometry(0.115, 0.36, 5, 10);
    thigh.translate(0, -0.24, 0);
    parts.push(tint(thigh, shorts));
    const calf = new THREE.CapsuleGeometry(0.098, 0.34, 5, 9);
    calf.translate(0, -0.64, 0.005);
    parts.push(tint(calf, shorts));
    const boot = new THREE.BoxGeometry(0.2, 0.16, 0.34);
    boot.translate(0, -0.87, 0.06);
    parts.push(tint(boot, BOOT));
    const bootTop = new THREE.BoxGeometry(0.19, 0.1, 0.2);
    bootTop.translate(0, -0.79, 0.02);
    parts.push(tint(bootTop, 0x2e2831));

    const mesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterialSmooth);
    mesh.castShadow = mesh.receiveShadow = true;
    pivot.add(mesh);
    g.add(pivot);
    rig.legPivots.push(pivot);
  }

  // ---- torso ----
  const torsoParts = [];
  const chest = new THREE.CapsuleGeometry(0.23, 0.32, 5, 12);
  chest.scale(1.12, 1, 0.78);
  chest.translate(0, 1.22 * s, 0);
  torsoParts.push(tint(chest, shirt));
  const belly = new THREE.CapsuleGeometry(0.2, 0.16, 4, 10);
  belly.scale(1.1, 1, 0.8);
  belly.translate(0, 1.0 * s, 0);
  torsoParts.push(tint(belly, shirt));
  const shoulders = new THREE.SphereGeometry(0.27, 14, 10);
  shoulders.scale(1.35, 0.66, 0.9);
  shoulders.translate(0, 1.44 * s, 0);
  torsoParts.push(tint(shoulders, shirt));
  // neck
  const neck = new THREE.CylinderGeometry(0.075, 0.09, 0.14, 9);
  neck.translate(0, 1.55 * s, 0);
  torsoParts.push(tint(neck, SKIN_SHADE));
  // belt
  const belt = new THREE.BoxGeometry(0.42, 0.06, 0.32);
  belt.translate(0, 0.9 * s, 0);
  torsoParts.push(tint(belt, 0x16131a));

  const torso = new THREE.Mesh(mergeGeometries(torsoParts, false), propMaterialSmooth);
  torso.castShadow = torso.receiveShadow = true;
  g.add(torso);

  // ---- head ----
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.63 * s, 0);
  g.add(headPivot);
  rig.headPivot = headPivot;

  const headParts = [];
  const skull = new THREE.SphereGeometry(0.155, 16, 13);
  skull.scale(0.94, 1.08, 0.98);
  skull.translate(0, 0.14 * s, 0);
  headParts.push(tint(skull, skinTone));
  const jaw = new THREE.SphereGeometry(0.12, 12, 10);
  jaw.scale(0.95, 0.85, 0.9);
  jaw.translate(0, 0.055 * s, 0.02);
  headParts.push(tint(jaw, skinTone));
  // nose
  const nose = new THREE.SphereGeometry(0.028, 7, 6);
  nose.scale(1, 0.9, 1.3);
  nose.translate(0, 0.12 * s, 0.16);
  headParts.push(tint(nose, SKIN_SHADE));
  // ears
  for (const side of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.035, 8, 6);
    ear.scale(0.5, 1, 0.8);
    ear.translate(side * 0.15, 0.13 * s, 0);
    headParts.push(tint(ear, SKIN_SHADE));
  }
  // mouth
  const mouth = new THREE.BoxGeometry(0.07, 0.014, 0.02);
  mouth.translate(0, 0.045 * s, 0.145);
  headParts.push(tint(mouth, 0x8e5252));

  const headMesh = new THREE.Mesh(mergeGeometries(headParts, false), propMaterialSmooth);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // eyes
  for (const side of [-1, 1]) {
    const white = new THREE.Mesh(
      tint(new THREE.SphereGeometry(0.036, 10, 8), 0xfbf6f2),
      propMaterialSmooth
    );
    white.position.set(side * 0.062, 0.155 * s, 0.135);
    white.scale.set(1, 0.85, 0.6);
    headPivot.add(white);
    const pupil = new THREE.Mesh(
      tint(new THREE.SphereGeometry(0.019, 8, 6), 0x201820),
      propMaterialSmooth
    );
    pupil.position.set(side * 0.062, 0.155 * s, 0.155);
    headPivot.add(pupil);
    // brow
    const brow = new THREE.Mesh(
      tint(new THREE.BoxGeometry(0.06, 0.012, 0.016), 0x2b1f1a),
      propMaterialSmooth
    );
    brow.position.set(side * 0.062, 0.205 * s, 0.15);
    brow.rotation.z = side * 0.22;
    headPivot.add(brow);
  }

  // ---- arms (bare, with sleeves handled by a small shoulder cap) ----
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.29, 1.42 * s, 0);
    const parts = [];
    const sleeve = new THREE.SphereGeometry(0.115, 10, 8);
    sleeve.scale(1, 0.8, 0.9);
    sleeve.translate(side * 0.02, 0.02, 0);
    parts.push(tint(sleeve, shirt));
    const upper = new THREE.CapsuleGeometry(0.072, 0.26, 4, 9);
    upper.translate(0, -0.2, 0);
    parts.push(tint(upper, skinTone));
    const fore = new THREE.CapsuleGeometry(0.062, 0.26, 4, 8);
    fore.translate(0, -0.48, 0.01);
    parts.push(tint(fore, SKIN_SHADE));
    const hand = new THREE.SphereGeometry(0.072, 9, 7);
    hand.scale(0.95, 0.85, 0.8);
    hand.translate(0, -0.66, 0.02);
    parts.push(tint(hand, skinTone));

    const armMesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterialSmooth);
    armMesh.castShadow = true;
    pivot.add(armMesh);
    g.add(pivot);
    rig.armPivots.push(pivot);
  }

  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  return rig;
}

/* ------------------------------------------------------------------ */
/*  hair styles                                                        */
/* ------------------------------------------------------------------ */

function addHair(headPivot, style) {
  const parts = [];
  const s = 1;
  if (style === 'short') {
    const cap = new THREE.SphereGeometry(0.168, 14, 11, 0, Math.PI * 2, 0, Math.PI * 0.58);
    cap.scale(0.98, 1.0, 1.0);
    cap.translate(0, 0.16, -0.005);
    parts.push(tint(cap, 0x5a4030));
    // sideburns
    for (const side of [-1, 1]) {
      const sb = new THREE.BoxGeometry(0.03, 0.09, 0.05);
      sb.translate(side * 0.145, 0.1, 0.055);
      parts.push(tint(sb, 0x4a3325));
    }
  } else if (style === 'longCurly') {
    const cap = new THREE.SphereGeometry(0.185, 16, 13);
    cap.scale(1.05, 1.0, 1.05);
    cap.translate(0, 0.15, -0.02);
    parts.push(tint(cap, 0x171317));
    // long curls down the back and sides
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 0.15 + (i % 3) * 0.012;
      const curl = new THREE.SphereGeometry(0.075 + (i % 4) * 0.014, 8, 7);
      curl.scale(0.9, 1.5, 0.9);
      curl.translate(Math.cos(a) * r * 1.15, -0.02 - (i % 4) * 0.06, Math.sin(a) * r - 0.06);
      parts.push(tint(curl, i % 2 ? 0x1b161c : 0x241c24));
    }
    // big locks to the chest
    for (const side of [-1, 1]) {
      const lock = new THREE.CapsuleGeometry(0.07, 0.34, 4, 8);
      lock.scale(1, 1, 0.8);
      lock.rotateZ(side * 0.16);
      lock.translate(side * 0.17, -0.32, 0.02);
      parts.push(tint(lock, 0x1d171e));
    }
  } else if (style === 'dreads') {
    const cap = new THREE.SphereGeometry(0.178, 14, 11, 0, Math.PI * 2, 0, Math.PI * 0.62);
    cap.scale(1.02, 1.0, 1.02);
    cap.translate(0, 0.15, -0.01);
    parts.push(tint(cap, 0x3a2a1e));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 0.155;
      const len = 0.3 + (i % 4) * 0.1;
      const dr = new THREE.CapsuleGeometry(0.026, len, 3, 6);
      dr.rotateX(0.1);
      dr.translate(Math.cos(a) * r, 0.02 - len / 2, Math.sin(a) * r - 0.05);
      parts.push(tint(dr, i % 3 ? 0x4a3624 : 0x392a1c));
    }
  } else if (style === 'balding') {
    // short horseshoe, a little receding
    const cap = new THREE.SphereGeometry(0.168, 14, 11, 0, Math.PI * 2, 0, Math.PI * 0.42);
    cap.scale(0.98, 0.9, 1.0);
    cap.translate(0, 0.17, -0.01);
    parts.push(tint(cap, 0x3a2c22));
    for (const side of [-1, 1]) {
      const sb = new THREE.BoxGeometry(0.028, 0.1, 0.05);
      sb.translate(side * 0.14, 0.1, 0.05);
      parts.push(tint(sb, 0x32261d));
    }
  }

  const hairMesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterialSmooth);
  hairMesh.castShadow = true;
  headPivot.add(hairMesh);
  return hairMesh;
}

function addGoatee(headPivot, color = 0x2a1f1c) {
  const parts = [];
  const chin = new THREE.SphereGeometry(0.055, 9, 7);
  chin.scale(1.1, 0.9, 0.7);
  chin.translate(0, 0.005, 0.115);
  parts.push(tint(chin, color));
  const stache = new THREE.BoxGeometry(0.085, 0.022, 0.03);
  stache.translate(0, 0.075, 0.135);
  parts.push(tint(stache, color));
  const mesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterialSmooth);
  mesh.castShadow = true;
  headPivot.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  the band                                                           */
/* ------------------------------------------------------------------ */

export function buildBand(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const members = [];
  const updatables = [];

  /* ---------------- 1. frontman: short hair, Explorer, mic ---------------- */
  {
    const rig = makeMusician({ height: 1.86, shirt: 0x14121a });
    rig.group.position.set(-1.55, 0, 1.0);
    rig.group.rotation.y = 0.12;
    root.add(rig.group);

    addHair(rig.headPivot, 'short');
    addGoatee(rig.headPivot, 0x5a4030);

    // wristbands
    for (const side of [-1, 1]) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.076, 0.076, 0.05, 10),
        new THREE.MeshStandardMaterial({ color: 0x111014, roughness: 0.8 })
      );
      band.position.set(0, -0.56, 0.01);
      rig.armPivots[side < 0 ? 0 : 1].add(band);
    }

    // Explorer guitar hanging at his hip
    const guitar = new THREE.Group();
    const gp = [explorerBody(0x33221b)];
    gp.push(...makeNeck(0x2e2019, 0x191420, 6, 0.8));
    const gm = new THREE.Mesh(mergeGeometries(gp, false), propMaterialSmooth);
    gm.castShadow = true;
    guitar.add(gm);
    guitar.position.set(0.02, 1.02, 0.24);
    guitar.rotation.set(-0.32, 0.18, 0.62);
    rig.group.add(guitar);

    // microphone on a stand
    const micStand = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.026, 1.4, 7),
      new THREE.MeshStandardMaterial({ color: 0x2a2731, roughness: 0.6, metalness: 0.5 })
    );
    pole.position.y = 0.7;
    micStand.add(pole);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.04, 10),
      new THREE.MeshStandardMaterial({ color: 0x24212b, roughness: 0.7, metalness: 0.4 })
    );
    micStand.add(base);
    const mic = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x33303a, roughness: 0.35, metalness: 0.6 })
    );
    mic.scale.set(1, 1.3, 1);
    mic.position.set(0, 1.46, 0.02);
    micStand.add(mic);
    // mic grille
    const grille = new THREE.Mesh(
      new THREE.SphereGeometry(0.056, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x8f8a99, roughness: 0.5, metalness: 0.7 })
    );
    grille.position.set(0, 1.5, 0.02);
    micStand.add(grille);
    micStand.position.set(0.32, 0, 0.3);
    micStand.rotation.z = -0.12;
    rig.group.add(micStand);

    members.push({
      name: 'جیمز', role: 'خواننده و گیتار',
      rig, guitar, mode: 'idle', phase: 0, strum: 0, headbang: 0,
      hair: rig.headPivot.children.find((c) => c.isMesh && c.geometry?.attributes?.color && c.children === undefined),
    });
  }

  /* ---------------- 2. lead guitar: long curls, Flying V ---------------- */
  {
    const rig = makeMusician({ height: 1.79, shirt: 0x171420, shorts: 0x1e1a24 });
    rig.group.position.set(2.05, 0, 1.15);
    rig.group.rotation.y = -0.18;
    root.add(rig.group);

    addHair(rig.headPivot, 'longCurly');
    addGoatee(rig.headPivot, 0x1b1519);

    const guitar = new THREE.Group();
    const gp = [flyingVBody(0x151119)];
    gp.push(...makeNeck(0x2b1e17, 0x161220, 6, 0.82));
    const gm = new THREE.Mesh(mergeGeometries(gp, false), propMaterialSmooth);
    gm.castShadow = true;
    guitar.add(gm);
    guitar.position.set(-0.05, 1.0, 0.22);
    guitar.rotation.set(-0.3, -0.22, -0.58);
    rig.group.add(guitar);

    members.push({ name: 'کرک', role: 'گیتار لید', rig, guitar, mode: 'idle', phase: 1.9, strum: 0, headbang: 0 });
  }

  /* ---------------- 3. drums ---------------- */
  {
    const rig = makeMusician({ height: 1.76, shirt: 0xd9d3e2, shorts: 0x21202a });
    rig.group.position.set(0.2, 0, -3.05);
    rig.group.rotation.y = 0;            // faces the audience (+z)
    root.add(rig.group);

    addHair(rig.headPivot, 'balding');
    addGoatee(rig.headPivot, 0x241a18);

    // drumsticks in both hands
    const sticks = [];
    for (const side of [-1, 1]) {
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.02, 0.44, 6),
        new THREE.MeshStandardMaterial({ color: 0xe0c9a6, roughness: 0.7 })
      );
      stick.position.set(0, -0.72, 0.06);
      stick.rotation.x = 1.2;
      rig.armPivots[side < 0 ? 0 : 1].add(stick);
      sticks.push(stick);
    }

    members.push({ name: 'لارس', role: 'درامز', rig, guitar: null, sticks, mode: 'idle', phase: 3.1, strum: 0, headbang: 0 });
  }

  /* ---------------- 4. bass: dreads, wide stance ---------------- */
  {
    const rig = makeMusician({ height: 1.8, shirt: 0x181420, shorts: 0x2a2632, skinTone: 0xc08a63 });
    rig.group.position.set(-3.15, 0, 0.55);
    rig.group.rotation.y = 0.3;
    // the wide "crab" stance
    rig.legPivots[0].rotation.z = 0.22;
    rig.legPivots[1].rotation.z = -0.22;
    root.add(rig.group);

    addHair(rig.headPivot, 'dreads');

    const guitar = new THREE.Group();
    const gp = [bassBody(0x2a1d16)];
    gp.push(...makeNeck(0x3a2a1c, 0x1a1520, 4, 0.92));
    const gm = new THREE.Mesh(mergeGeometries(gp, false), propMaterialSmooth);
    gm.castShadow = true;
    guitar.add(gm);
    guitar.position.set(0.02, 1.0, 0.24);
    guitar.rotation.set(-0.28, 0.2, 0.66);
    rig.group.add(guitar);

    members.push({ name: 'راب', role: 'بیس', rig, guitar, mode: 'idle', phase: 4.4, strum: 0, headbang: 0 });
  }

  /* ---------------- animation ---------------- */
  let t = 0;
  // externally supplied 0..1 energy for 'live' mode (real song playing)
  let liveEnergy = 0;
  let liveBeat = 0;

  function update(dt, time) {
    t = time;
    for (const m of members) {
      const { rig, mode, phase } = m;
      const playing = mode !== 'idle';
      const live = mode === 'live';

      // ---- head bang / sway ----
      if (live) {
        // follow the actual song: energy drives amplitude, onsets drive timing
        const amp = 0.12 + liveEnergy * 0.5;
        const speed = 7.5 + liveEnergy * 5;
        const bang = Math.sin(time * speed + phase);
        rig.headPivot.rotation.x = bang * amp;
        rig.headPivot.rotation.z = Math.sin(time * 3.1 + phase) * 0.08;
        rig.group.rotation.x = bang * 0.03;
        rig.group.position.y = Math.abs(bang) * 0.03 * liveEnergy;
        m.strum = Math.sin(time * speed * 2.1 + phase);
      } else if (mode === 'thrash') {
        const speed = 9.5;
        const bang = Math.sin(time * speed + phase);
        rig.headPivot.rotation.x = bang * 0.52;
        rig.headPivot.rotation.z = Math.sin(time * 4.2 + phase) * 0.12;
        rig.group.rotation.x = bang * 0.05;
        rig.group.position.y = Math.abs(bang) * 0.045;
        m.strum = Math.sin(time * speed * 2.1 + phase);
      } else if (mode === 'ballad') {
        rig.headPivot.rotation.x = Math.sin(time * 1.15 + phase) * 0.13 - 0.06;
        rig.headPivot.rotation.z = Math.sin(time * 0.75 + phase) * 0.09;
        rig.group.rotation.x = Math.sin(time * 0.9 + phase) * 0.012;
        rig.group.position.y = 0;
        m.strum = Math.sin(time * 2.2 + phase);
      } else {
        rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, Math.sin(time * 1.1 + phase) * 0.06, 5, dt);
        rig.headPivot.rotation.z = damp(rig.headPivot.rotation.z, Math.sin(time * 0.8 + phase) * 0.05, 5, dt);
        rig.group.rotation.x = damp(rig.group.rotation.x, 0, 5, dt);
        rig.group.position.y = damp(rig.group.position.y, 0, 6, dt);
        m.strum = Math.sin(time * 1.4 + phase) * 0.4;
      }

      // ---- arms ----
      if (m.sticks) {
        // drummer: alternating stick hits
        const hit = live ? 6 + liveEnergy * 10
          : mode === 'thrash' ? 12 : mode === 'ballad' ? 3.2 : 1.6;
        const a = Math.sin(time * hit + phase);
        const b = Math.sin(time * hit + phase + Math.PI);
        rig.armPivots[0].rotation.x = -1.05 + Math.max(0, a) * 0.75;
        rig.armPivots[1].rotation.x = -1.05 + Math.max(0, b) * 0.75;
        rig.armPivots[0].rotation.z = 0.42;
        rig.armPivots[1].rotation.z = -0.42;
      } else if (m.guitar) {
        // fretting hand holds the neck, strumming hand moves
        const strumAmp = live ? 0.1 + liveEnergy * 0.45
          : mode === 'thrash' ? 0.5 : mode === 'ballad' ? 0.16 : 0.08;
        const strumSpeed = live ? 4 + liveEnergy * 12
          : mode === 'thrash' ? 11 : mode === 'ballad' ? 2.6 : 1.4;
        rig.armPivots[0].rotation.x = mode === 'thrash' ? -1.0 + Math.sin(time * 3 + phase) * 0.08 : -0.95;
        rig.armPivots[0].rotation.z = 0.55;
        rig.armPivots[1].rotation.x = -0.95 + Math.sin(time * strumSpeed + phase) * strumAmp;
        rig.armPivots[1].rotation.z = -0.62;
        // the guitar bobs with the strumming
        m.guitar.rotation.x = (mode === 'thrash' ? -0.32 : -0.3) + (playing ? Math.sin(time * strumSpeed + phase) * 0.02 : 0);
        // headbang moves the guitar body slightly
        if (mode === 'thrash') m.guitar.position.y = 1.02 + Math.abs(Math.sin(time * 9.5 + phase)) * 0.02;
      } else {
        rig.armPivots[0].rotation.x = damp(rig.armPivots[0].rotation.x, -0.15, 5, dt);
        rig.armPivots[1].rotation.x = damp(rig.armPivots[1].rotation.x, -0.15, 5, dt);
      }

      // ---- legs: small bounce while thrashing ----
      if (mode === 'thrash' || live) {
        const bounce = Math.abs(Math.sin(time * (live ? 4 + liveEnergy * 4 : 4.7) + phase)) * (live ? 0.05 + liveEnergy * 0.05 : 0.08);
        rig.legPivots[0].rotation.x = bounce;
        rig.legPivots[1].rotation.x = -bounce * 0.6;
      } else {
        rig.legPivots[0].rotation.x = damp(rig.legPivots[0].rotation.x, 0, 6, dt);
        rig.legPivots[1].rotation.x = damp(rig.legPivots[1].rotation.x, 0, 6, dt);
      }
    }
  }

  return {
    root,
    members,
    update,
    setMode(mode) {
      for (const m of members) m.mode = mode;
    },
    /** Feed the live song's energy (0..1) so the band performs to it. */
    setEnergy(e) {
      liveEnergy = Math.max(0, Math.min(1, e || 0));
    },
    getMode() {
      return members[0]?.mode ?? 'idle';
    },
  };
}
