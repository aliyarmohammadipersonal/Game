import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { tint, propMaterial, propMaterialSmooth } from './materials.js';

/**
 * Naseem — Elham's friend, recreated as a cute chibi character.
 *
 * Details taken from her photos:
 *  • long dark-brown wavy hair with a centre part and face-framing strands
 *  • oval dark sunglasses pushed low on the nose
 *  • soft pink lips, warm tan skin, rosy cheeks
 *  • light-blue sleeveless top
 *  • always holding a phone — she is a selfie girl
 *
 * Fully articulated: head pivot (nod / tilt), two arm pivots (wave, selfie),
 * two leg pivots (walk). Scale is 1 unit ≈ the panda's 1 unit.
 */
export function createNaseem() {
  const g = new THREE.Group();

  const skin = 0xe8b48c;
  const skinShade = 0xd79c74;
  const hairDark = 0x2c1b14;
  const hairMid = 0x40261b;
  const hairLight = 0x5b3626;
  const topBlue = 0xa8d8ee;
  const topBlueShade = 0x8cc4de;
  const denim = 0x6f8fbf;
  const lipPink = 0xd9647f;
  const blushPink = 0xf2a0a8;

  // ================= TORSO =================
  const torsoParts = [];
  // waist → chest, a slim tapered silhouette
  const chest = new THREE.CapsuleGeometry(0.42, 0.34, 5, 12);
  chest.scale(1, 1.02, 0.78);
  chest.translate(0, 1.32, 0);
  torsoParts.push(tint(chest, topBlue));
  // shoulders
  const shoulders = new THREE.SphereGeometry(0.43, 14, 10);
  shoulders.scale(1.12, 0.62, 0.82);
  shoulders.translate(0, 1.72, 0);
  torsoParts.push(tint(shoulders, topBlue));
  // V-neck scoop (slightly darker inset)
  const scoop = new THREE.SphereGeometry(0.2, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.6);
  scoop.scale(1, 0.72, 0.45);
  scoop.translate(0, 1.63, 0.3);
  torsoParts.push(tint(scoop, topBlueShade));
  // hem
  const hem = new THREE.CylinderGeometry(0.39, 0.41, 0.1, 14);
  hem.translate(0, 1.03, 0);
  torsoParts.push(tint(hem, topBlueShade));
  // slim shorts
  const shorts = new THREE.CylinderGeometry(0.38, 0.35, 0.24, 12);
  shorts.translate(0, 0.92, 0);
  torsoParts.push(tint(shorts, denim));
  // bare shoulders: little skin caps on top
  for (const s of [-1, 1]) {
    const cap = new THREE.SphereGeometry(0.15, 10, 8);
    cap.scale(1, 0.7, 0.9);
    cap.translate(s * 0.44, 1.76, 0);
    torsoParts.push(tint(cap, skin));
  }
  // neck
  const neck = new THREE.CylinderGeometry(0.13, 0.16, 0.26, 10);
  neck.translate(0, 1.86, 0);
  torsoParts.push(tint(neck, skinShade));

  const torso = new THREE.Mesh(mergeGeometries(torsoParts, false), propMaterialSmooth);
  torso.castShadow = torso.receiveShadow = true;
  g.add(torso);

  // ================= HEAD =================
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.0, 0);
  g.add(headPivot);

  const headParts = [];
  // face: slightly oval
  const skull = new THREE.SphereGeometry(0.62, 20, 16);
  skull.scale(0.96, 1.06, 0.95);
  skull.translate(0, 0.42, 0);
  headParts.push(tint(skull, skin));
  // jaw taper
  const jaw = new THREE.SphereGeometry(0.44, 16, 12);
  jaw.scale(0.95, 0.78, 0.9);
  jaw.translate(0, 0.2, 0.06);
  headParts.push(tint(jaw, skin));
  // nose
  const nose = new THREE.SphereGeometry(0.075, 8, 6);
  nose.scale(1, 0.8, 1.2);
  nose.translate(0, 0.3, 0.6);
  headParts.push(tint(nose, skinShade));
  // ears
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.11, 10, 8);
    ear.scale(0.55, 1, 0.75);
    ear.translate(s * 0.6, 0.36, 0);
    headParts.push(tint(ear, skinShade));
  }
  // blush
  for (const s of [-1, 1]) {
    const bl = new THREE.SphereGeometry(0.11, 10, 8);
    bl.scale(1, 0.55, 0.42);
    bl.translate(s * 0.34, 0.2, 0.5);
    headParts.push(tint(bl, blushPink, 0.06));
  }
  // lips — two soft pink cushions
  for (const [ly, lr, lw] of [[0.1, 0.085, 1.5], [0.03, 0.07, 1.3]]) {
    const lip = new THREE.SphereGeometry(lr, 10, 8);
    lip.scale(lw, 0.55, 0.7);
    lip.translate(0, ly, 0.575);
    headParts.push(tint(lip, lipPink));
  }
  // eyebrows — arched, dark
  for (const s of [-1, 1]) {
    const brow = new THREE.TorusGeometry(0.11, 0.024, 5, 10, Math.PI * 0.85);
    brow.rotateZ(s > 0 ? -0.2 : Math.PI + 0.2);
    brow.scale(1, 0.65, 1);
    brow.translate(s * 0.23, 0.6, 0.53);
    headParts.push(tint(brow, hairDark));
  }

  const headMesh = new THREE.Mesh(mergeGeometries(headParts, false), propMaterialSmooth);
  headMesh.castShadow = headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // ---------- eyes (blinkable) ----------
  const eyeLids = [];
  for (const s of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(s * 0.23, 0.44, 0.52);
    // white
    const white = new THREE.SphereGeometry(0.1, 12, 10);
    white.scale(1, 0.82, 0.7);
    const eyeMesh = new THREE.Mesh(tint(white, 0xfffaf6), propMaterialSmooth);
    eyeGroup.add(eyeMesh);
    // warm brown iris
    const iris = new THREE.Mesh(tint(new THREE.SphereGeometry(0.066, 10, 8), 0x6b4326), propMaterialSmooth);
    iris.position.set(0, -0.004, 0.055);
    eyeGroup.add(iris);
    // pupil
    const pupil = new THREE.Mesh(tint(new THREE.SphereGeometry(0.036, 8, 6), 0x1a1116), propMaterialSmooth);
    pupil.position.set(0, -0.006, 0.085);
    eyeGroup.add(pupil);
    // glints
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    glint.position.set(0.026 * s, 0.03, 0.1);
    eyeGroup.add(glint);
    const glint2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    glint2.position.set(-0.02 * s, -0.025, 0.105);
    eyeGroup.add(glint2);
    // eyeliner + lashes: dark arc on top
    const liner = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      propMaterialSmooth.clone()
    );
    liner.geometry = tint(new THREE.SphereGeometry(0.105, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), 0x241820);
    liner.scale.set(1, 0.9, 0.72);
    eyeGroup.add(liner);
    // lid for blinking
    const lid = new THREE.Group();
    const lidMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ color: skin })
    );
    lidMesh.scale.set(1, 0.86, 0.74);
    lid.add(lidMesh);
    lid.position.set(0, 0.01, 0);
    lid.scale.y = 1;
    eyeGroup.add(lid);
    eyeLids.push(lid);
    headPivot.add(eyeGroup);
  }

  // ---------- oval sunglasses pushed low ----------
  const glasses = new THREE.Group();
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x241a1e, roughness: 0.25, metalness: 0.35, transparent: true, opacity: 0.88,
  });
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), lensMat);
    lens.scale.set(1.42, 0.94, 0.34);
    lens.position.set(s * 0.205, 0.31, 0.55);
    lens.castShadow = true;
    glasses.add(lens);
    // slim dark rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.152, 0.016, 5, 18),
      new THREE.MeshStandardMaterial({ color: 0x1a1316, roughness: 0.4, metalness: 0.6 })
    );
    rim.scale.set(1.4, 0.95, 1);
    rim.position.set(s * 0.205, 0.31, 0.585);
    glasses.add(rim);
    // temple arm going toward the ear
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.5, 5),
      new THREE.MeshStandardMaterial({ color: 0x1a1316, roughness: 0.4, metalness: 0.6 })
    );
    arm.rotation.x = Math.PI / 2;
    arm.rotation.z = s * 0.22;
    arm.position.set(s * 0.5, 0.36, 0.32);
    glasses.add(arm);
  }
  // bridge
  const bridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.14, 5),
    new THREE.MeshStandardMaterial({ color: 0x1a1316, roughness: 0.4, metalness: 0.6 })
  );
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.35, 0.58);
  glasses.add(bridge);
  headPivot.add(glasses);

  // ---------- long wavy dark-brown hair ----------
  const hairParts = [];
  // main crown
  const crown = new THREE.SphereGeometry(0.66, 20, 16);
  crown.scale(1.02, 0.98, 1.02);
  crown.translate(0, 0.46, -0.03);
  hairParts.push(tint(crown, hairMid));
  // volume on the sides / behind
  const backMass = new THREE.SphereGeometry(0.6, 16, 14);
  backMass.scale(1.0, 1.05, 0.8);
  backMass.translate(0, 0.28, -0.26);
  hairParts.push(tint(backMass, hairDark));

  // face-framing strands (long, down past the shoulders)
  for (const s of [-1, 1]) {
    const strand = new THREE.CapsuleGeometry(0.115, 1.15, 5, 10);
    strand.scale(1, 1, 0.72);
    strand.rotateZ(s * 0.09);
    strand.rotateX(-0.12);
    strand.translate(s * 0.52, -0.22, 0.16);
    hairParts.push(tint(strand, hairMid));

    // thinner outer wisp
    const wisp = new THREE.CapsuleGeometry(0.07, 1.35, 4, 8);
    wisp.scale(1, 1, 0.6);
    wisp.rotateZ(s * 0.16);
    wisp.rotateX(-0.06);
    wisp.translate(s * 0.6, -0.5, -0.02);
    hairParts.push(tint(wisp, hairLight));
  }

  // the big fall of hair behind the back — several tapered locks
  const lockDefs = [
    [-0.34, -0.72, -0.3, 0.19, 1.5, 0.14],
    [0.34, -0.72, -0.3, 0.19, 1.5, -0.14],
    [0.0, -0.95, -0.34, 0.26, 1.7, 0],
    [-0.56, -0.4, -0.16, 0.13, 1.1, 0.2],
    [0.56, -0.4, -0.16, 0.13, 1.1, -0.2],
  ];
  for (const [x, y, z, r, len, tilt] of lockDefs) {
    const lock = new THREE.CapsuleGeometry(r, len, 4, 9);
    lock.scale(1, 1, 0.55);
    lock.rotateZ(tilt);
    lock.translate(x, y, z);
    hairParts.push(tint(lock, x < 0 ? hairMid : hairLight));
    // a chunky curl at the tip
    const curl = new THREE.SphereGeometry(r * 1.18, 10, 8);
    curl.scale(1, 0.85, 0.6);
    curl.translate(x + tilt * -1.1, y - len / 2 - 0.06, z - 0.02);
    hairParts.push(tint(curl, hairMid));
  }

  // centre parting
  const part = new THREE.BoxGeometry(0.055, 0.02, 0.6);
  part.translate(0, 1.02, 0.28);
  hairParts.push(tint(part, 0x1e130f));

  // fringe wisps over the forehead
  for (const [fx, fz, frot] of [[-0.16, 0.44, 0.35], [0.2, 0.4, -0.28], [-0.34, 0.32, 0.55]]) {
    const wisp = new THREE.CapsuleGeometry(0.045, 0.42, 3, 6);
    wisp.rotateZ(frot);
    wisp.rotateX(0.4);
    wisp.translate(fx, 0.78, fz);
    hairParts.push(tint(wisp, hairLight));
  }

  const hairMesh = new THREE.Mesh(mergeGeometries(hairParts, false), propMaterialSmooth);
  hairMesh.castShadow = hairMesh.receiveShadow = true;
  headPivot.add(hairMesh);

  // ---------- tiny gold hoops + phone = her signature look ----------
  for (const s of [-1, 1]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.012, 5, 12),
      new THREE.MeshStandardMaterial({ color: 0xe8c05a, roughness: 0.3, metalness: 0.85 })
    );
    hoop.position.set(s * 0.6, 0.24, 0.02);
    hoop.rotation.y = Math.PI / 2;
    headPivot.add(hoop);
  }

  // ================= ARMS =================
  const armPivots = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.52, 1.66, 0);

    const armParts = [];
    // bare upper arm
    const upper = new THREE.CapsuleGeometry(0.105, 0.34, 5, 10);
    upper.translate(0, -0.22, 0);
    armParts.push(tint(upper, skin));
    // forearm
    const fore = new THREE.CapsuleGeometry(0.09, 0.3, 5, 9);
    fore.translate(0, -0.52, 0.02);
    armParts.push(tint(fore, skinShade));
    // hand
    const hand = new THREE.SphereGeometry(0.105, 10, 8);
    hand.scale(0.95, 0.9, 0.85);
    hand.translate(0, -0.74, 0.03);
    armParts.push(tint(hand, skin));

    const armMesh = new THREE.Mesh(mergeGeometries(armParts, false), propMaterialSmooth);
    armMesh.castShadow = armMesh.receiveShadow = true;
    pivot.add(armMesh);
    g.add(pivot);
    armPivots.push(pivot);
  }

  // ---- phone in her right hand (the selfie pose) ----
  const phone = new THREE.Group();
  {
    const bodyP = [];
    const body = new THREE.BoxGeometry(0.2, 0.36, 0.028);
    bodyP.push(tint(body, 0x22202a));
    const screen = new THREE.BoxGeometry(0.175, 0.32, 0.012);
    screen.translate(0, 0, 0.017);
    bodyP.push(tint(screen, 0x9fd7ea));
    // camera bump
    const cam = new THREE.CylinderGeometry(0.028, 0.028, 0.02, 8);
    cam.rotateX(Math.PI / 2);
    cam.translate(-0.05, 0.13, -0.022);
    bodyP.push(tint(cam, 0x3a3640));
    const pm = new THREE.Mesh(mergeGeometries(bodyP, false), propMaterial);
    pm.castShadow = true;
    phone.add(pm);

    // a little heart sticker on the back
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff7a9c })
    );
    heart.scale.set(1.3, 1.1, 0.35);
    heart.position.set(0, -0.1, -0.022);
    phone.add(heart);
  }
  phone.position.set(0.05, -0.79, 0.2);
  phone.rotation.set(-0.34, 0, 0.1);
  armPivots[1].add(phone);   // her right arm (s = +1)

  // ================= LEGS =================
  const legPivots = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.2, 0.9, 0);

    const legParts = [];
    const thigh = new THREE.CapsuleGeometry(0.115, 0.36, 5, 10);
    thigh.translate(0, -0.25, 0);
    legParts.push(tint(thigh, skin));
    const calf = new THREE.CapsuleGeometry(0.095, 0.3, 5, 9);
    calf.translate(0, -0.62, 0.01);
    legParts.push(tint(calf, skinShade));
    // little white sneaker
    const shoe = new THREE.SphereGeometry(0.14, 12, 9);
    shoe.scale(0.92, 0.62, 1.45);
    shoe.translate(0, -0.86, 0.08);
    legParts.push(tint(shoe, 0xfaf6f2));
    const sole = new THREE.BoxGeometry(0.24, 0.05, 0.4);
    sole.translate(0, -0.92, 0.08);
    legParts.push(tint(sole, 0xe8e2dc));
    // ankle sock peeking out
    const sock = new THREE.CylinderGeometry(0.1, 0.1, 0.1, 9);
    sock.translate(0, -0.78, 0.01);
    legParts.push(tint(sock, 0xfffdfa));

    const legMesh = new THREE.Mesh(mergeGeometries(legParts, false), propMaterialSmooth);
    legMesh.castShadow = legMesh.receiveShadow = true;
    pivot.add(legMesh);
    g.add(pivot);
    legPivots.push(pivot);
  }

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // subtle selfie-girl glow so she reads as a "special" character
  const heartGlow = new THREE.PointLight(0xffd6e4, 0.0, 6, 2);
  heartGlow.position.set(0, 2.2, 0.5);
  g.add(heartGlow);

  return {
    group: g,
    armPivots,
    legPivots,
    headPivot,
    eyeLidL: eyeLids[0],
    eyeLidR: eyeLids[1],
    glasses,
    phone,
    heartGlow,
  };
}
