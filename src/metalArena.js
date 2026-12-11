import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { tint, propMaterial, makeGlowSprite } from './materials.js';
import { terrainHeight, STAGE } from './terrain.js';
import { makeTextTexture } from './world.js';
import { buildBand } from './metalBand.js';

/**
 * The Metal Garden — a tiny concert stage on the island where
 * Elham's favourite band gets a shrine. Built entirely from primitives.
 */
export function buildMetalArena(scene, rnd = Math.random) {
  let liveEnergy = 0;
  const root = new THREE.Group();
  const baseY = terrainHeight(STAGE.x, STAGE.z);
  root.position.set(STAGE.x, baseY, STAGE.z);
  scene.add(root);

  const updatables = [];
  const interactives = [];
  let guitarObj = null;

  // ---------------- stage platform ----------------
  {
    const parts = [];
    const deck = new THREE.BoxGeometry(11, 0.5, 7.5);
    deck.translate(0, 0.25, 0);
    parts.push(tint(deck, 0x2a2530));
    // metal edge trim
    for (const z of [-3.75, 3.75]) {
      const trim = new THREE.BoxGeometry(11.2, 0.14, 0.18);
      trim.translate(0, 0.52, z);
      parts.push(tint(trim, 0xb9b2c8));
    }
    // stage front lip
    const lip = new THREE.BoxGeometry(11.2, 0.6, 0.22);
    lip.translate(0, 0.3, 3.85);
    parts.push(tint(lip, 0x1b1720));
    // stair steps at the front
    for (let i = 0; i < 2; i++) {
      const step = new THREE.BoxGeometry(2.4, 0.26, 0.6);
      step.translate(0, 0.13 + i * 0.26, 4.4 + (1 - i) * 0.62);
      parts.push(tint(step, 0x35303c));
    }
    const stageMesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterial);
    stageMesh.receiveShadow = true;
    stageMesh.castShadow = true;
    root.add(stageMesh);
  }

  // ---------------- the band on stage ----------------
  const band = buildBand(root);
  // sit the band on the deck, not the ground
  band.root.position.y = 0.5;
  updatables.push({ update: (dt, t) => band.update(dt, t) });

  // ---------------- backline: amps + drums ----------------
  const ampParts = [];
  const handleParts = [];

  function addAmp(x, z, w = 1.5, h = 1.35, ry = 0) {
    const cabinet = new THREE.BoxGeometry(w, h, 0.75);
    cabinet.translate(x, 0.5 + h / 2, z);
    ampParts.push(tint(cabinet, 0x18141c));
    // speaker cones (two circles per cabinet)
    const cols = w > 1.2 ? 2 : 1;
    for (let i = 0; i < cols; i++) {
      for (let r = 0; r < 2; r++) {
        const cx = x + (cols === 2 ? (i - 0.5) * w * 0.42 : 0);
        const cone = new THREE.CylinderGeometry(w * 0.16, w * 0.16, 0.08, 12);
        cone.rotateX(Math.PI / 2);
        cone.translate(cx, 0.5 + h * 0.34 + r * h * 0.32, z + 0.39);
        ampParts.push(tint(cone, 0x3a3444));
        const cap = new THREE.CylinderGeometry(w * 0.045, w * 0.045, 0.1, 8);
        cap.rotateX(Math.PI / 2);
        cap.translate(cx, 0.5 + h * 0.34 + r * h * 0.32, z + 0.43);
        ampParts.push(tint(cap, 0x8d84a0));
      }
    }
    // silver grille bar + control panel
    const bar = new THREE.BoxGeometry(w * 0.96, 0.08, 0.06);
    bar.translate(x, 0.5 + h - 0.14, z + 0.4);
    ampParts.push(tint(bar, 0xd8d3e4));
    // tiny knobs
    for (let k = 0; k < 5; k++) {
      const knob = new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6);
      knob.rotateX(Math.PI / 2);
      knob.translate(x - w * 0.3 + k * (w * 0.15), 0.5 + h - 0.3, z + 0.41);
      ampParts.push(tint(knob, 0xff6b6b));
    }
  }

  // stack of two on the left
  addAmp(-4.1, -2.5, 1.6, 1.4);
  addAmp(-4.1, -2.5, 1.6, 1.1);
  // and a tall 4x12 on the right
  addAmp(4.2, -2.4, 1.7, 1.55);
  addAmp(4.2, -2.4, 1.7, 1.15);

  {
    const amps = new THREE.Mesh(mergeGeometries(ampParts, false), propMaterial);
    amps.castShadow = true;
    amps.receiveShadow = true;
    root.add(amps);
  }

  // ---------------- drum kit ----------------
  {
    const drums = [];
    // kick drum
    const kick = new THREE.CylinderGeometry(0.72, 0.72, 0.85, 16);
    kick.rotateX(Math.PI / 2);
    kick.translate(0.2, 1.42, -2.1);
    drums.push(tint(kick, 0xd8d3e4));
    const kickHead = new THREE.CylinderGeometry(0.6, 0.6, 0.06, 16);
    kickHead.rotateX(Math.PI / 2);
    kickHead.translate(0.2, 1.42, -1.66);
    drums.push(tint(kickHead, 0xfff4e6));

    // snare + toms
    const snare = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
    snare.translate(-0.75, 1.35, -1.5);
    drums.push(tint(snare, 0xc9c2d6));
    for (const [tx, ty, tz, rr] of [[0.9, 1.55, -1.9, 0.3], [0.5, 1.62, -1.55, 0.26]]) {
      const tom = new THREE.CylinderGeometry(rr, rr, 0.32, 12);
      tom.rotateX(Math.PI / 2.3);
      tom.translate(tx, ty, tz);
      drums.push(tint(tom, 0x9a92ad));
    }
    // hi-hat + cymbals
    for (const [cx, cy, cz, cs] of [[-1.35, 1.65, -1.35, 0.42], [1.5, 1.9, -1.7, 0.5], [-0.2, 2.05, -2.2, 0.56]]) {
      const cym = new THREE.CylinderGeometry(cs, cs, 0.035, 18);
      cym.rotateX(0.16);
      cym.rotateZ(0.1);
      cym.translate(cx, cy, cz);
      drums.push(tint(cym, 0xe8c65a));
    }
    const drumMesh = new THREE.Mesh(mergeGeometries(drums, false), propMaterial);
    drumMesh.castShadow = true;
    drumMesh.receiveShadow = true;
    root.add(drumMesh);
  }

  // ---------------- electric guitar on a stand (hero prop) ----------------
  {
    const guitar = new THREE.Group();
    guitar.position.set(2.8, 0.55, 1.9);
    guitar.rotation.y = -0.55;
    guitar.rotation.z = 0.22;

    const gp = [];
    // body (double cutaway shape approximated with two overlapping discs)
    const bodyA = new THREE.SphereGeometry(0.42, 14, 12);
    bodyA.scale(1, 1.12, 0.19);
    bodyA.translate(0, 0, 0);
    gp.push(tint(bodyA, 0x1c1820));
    const bodyB = new THREE.SphereGeometry(0.33, 14, 12);
    bodyB.scale(1, 1.0, 0.19);
    bodyB.translate(0.1, 0.36, 0);
    gp.push(tint(bodyB, 0x1c1820));
    // pickguard
    const pick = new THREE.SphereGeometry(0.2, 10, 8);
    pick.scale(1, 1.4, 0.1);
    pick.translate(0.06, 0.16, 0.19);
    gp.push(tint(pick, 0xf2ecdd));
    // pickups
    for (const py of [0.02, 0.2]) {
      const pu = new THREE.BoxGeometry(0.26, 0.07, 0.06);
      pu.translate(0.04, py, 0.2);
      gp.push(tint(pu, 0x6b6478));
    }
    // neck
    const neck = new THREE.BoxGeometry(0.13, 0.95, 0.07);
    neck.translate(0.15, 0.86, 0.02);
    gp.push(tint(neck, 0x6b4a32));
    // fretboard
    const fret = new THREE.BoxGeometry(0.11, 0.94, 0.02);
    fret.translate(0.15, 0.86, 0.06);
    gp.push(tint(fret, 0x241d26));
    // headstock
    const head = new THREE.BoxGeometry(0.19, 0.24, 0.05);
    head.translate(0.15, 1.42, 0.02);
    gp.push(tint(head, 0x1c1820));
    // tuners
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const tm = new THREE.CylinderGeometry(0.022, 0.022, 0.06, 6);
        tm.rotateZ(Math.PI / 2);
        tm.translate(0.15 + s * 0.1, 1.36 + i * 0.11, 0.01);
        gp.push(tint(tm, 0xd8d3e4));
      }
    }
    // strings (thin cylinders)
    for (let i = 0; i < 4; i++) {
      const str = new THREE.CylinderGeometry(0.006, 0.006, 1.5, 4);
      str.translate(0.15 - 0.045 + i * 0.03, 0.86, 0.085);
      gp.push(tint(str, 0xe8e3f0));
    }
    // whammy bar
    const whammy = new THREE.CylinderGeometry(0.012, 0.012, 0.35, 5);
    whammy.rotateZ(0.5);
    whammy.translate(0.3, -0.05, 0.12);
    gp.push(tint(whammy, 0xc9c2d6));

    const guitarMesh = new THREE.Mesh(mergeGeometries(gp, false), propMaterial);
    guitarMesh.castShadow = true;
    guitar.add(guitarMesh);

    // guitar stand legs
    const standParts = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(0.022, 0.022, 0.95, 5);
      leg.rotateZ(s * 0.28);
      leg.translate(s * 0.16, -0.48, 0);
      standParts.push(tint(leg, 0x35303c));
    }
    const cradle = new THREE.TorusGeometry(0.16, 0.022, 6, 12, Math.PI);
    cradle.translate(0, -0.02, 0.05);
    standParts.push(tint(cradle, 0x35303c));
    guitar.add(new THREE.Mesh(mergeGeometries(standParts, false), propMaterial));

    guitar.userData.type = 'guitar';
    guitar.userData.landmark = {
      x: STAGE.x + 2.8, z: STAGE.z + 1.9, emoji: '🎸', name: 'گیتار برقی',
    };
    guitar.userData.worldPos = new THREE.Vector3(STAGE.x + 2.8, baseY + 1.3, STAGE.z + 1.9);
    guitar.children.forEach((c) => (c.userData.type = 'guitar'));
    root.add(guitar);
    guitarObj = guitar;

    // guitar gently bobs
    updatables.push({
      update: (dt, t) => {
        guitar.position.y = 0.55 + Math.sin(t * 1.1) * 0.02;
        guitar.rotation.z = 0.22 + Math.sin(t * 0.9) * 0.012;
      },
    });
  }

  // ---------------- PA towers with speaker stacks ----------------
  const paParts = [];
  for (const side of [-1, 1]) {
    const px = side * 6.2;
    const pz = 2.4;
    // tower pole
    const pole = new THREE.CylinderGeometry(0.07, 0.09, 4.2, 6);
    pole.translate(px, 2.1, pz);
    paParts.push(tint(pole, 0x4a4454));
    // speaker boxes
    for (let i = 0; i < 3; i++) {
      const box = new THREE.BoxGeometry(0.85, 0.55, 0.5);
      box.translate(px, 2.7 + i * 0.6, pz);
      paParts.push(tint(box, 0x18141c));
      for (const sy of [-0.13, 0.13]) {
        const sp = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10);
        sp.rotateX(Math.PI / 2);
        sp.translate(px, 2.7 + i * 0.6 + sy, pz + 0.27);
        paParts.push(tint(sp, 0x33303c));
      }
    }
  }
  {
    const pa = new THREE.Mesh(mergeGeometries(paParts, false), propMaterial);
    pa.castShadow = true;
    root.add(pa);
  }

  // ---------------- truss lights that pulse ----------------
  const lights = [];
  {
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x44404e, roughness: 0.7, metalness: 0.5 });
    // two vertical trusses + one horizontal beam
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 5.2, 6), trussMat);
      post.position.set(side * 5.4, 2.6, -3.2);
      post.castShadow = true;
      root.add(post);
    }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 11, 6), trussMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, 5.1, -3.2);
    root.add(beam);

    const lightColors = [0xff3b5c, 0xffd93d, 0x7c5cff, 0x3bd7ff, 0xff7ae0];
    for (let i = 0; i < 7; i++) {
      const x = -4.6 + i * 1.53;
      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.22, 0.3, 8),
        new THREE.MeshStandardMaterial({ color: 0x2a2530, roughness: 0.6 })
      );
      housing.position.set(x, 4.9, -3.2);
      housing.rotation.x = 0.28;
      root.add(housing);

      const col = lightColors[i % lightColors.length];
      const bulbMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.6,
        roughness: 0.3,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bulbMat);
      bulb.position.set(x, 4.74, -3.06);
      root.add(bulb);

      const halo = makeGlowSprite(col, 1.5, 0.55);
      halo.position.set(x, 4.74, -3.02);
      root.add(halo);

      // light shaft sprite pointing down toward the stage
      const shaft = makeGlowSprite(col, 2.6, 0.16);
      shaft.position.set(x, 4.1, -2.9);
      shaft.scale.set(2.0, 5.2, 1);
      root.add(shaft);

      lights.push({ bulb, bulbMat, halo, shaft, phase: i * 0.85 });
    }
    updatables.push({
      update: (dt, t) => {
        for (const l of lights) {
          // liveEnergy (from the user's own song) makes the rigs dance harder
          const base = 0.55 + Math.abs(Math.sin(t * 2.2 + l.phase)) * 0.75;
          const pulse = base + liveEnergy * 1.1 * (0.6 + Math.abs(Math.sin(t * 9 + l.phase)) * 0.8);
          l.bulbMat.emissiveIntensity = pulse * 2.2;
          l.halo.material.opacity = 0.3 + pulse * 0.4;
          l.halo.scale.setScalar(1.3 + pulse * 0.55);
          l.shaft.material.opacity = 0.08 + pulse * 0.14;
        }
      },
    });
  }

  // ---------------- hand-painted banner: METALLICA ♥ ----------------
  {
    const tex = makeTextTexture('METALLICA', {
      width: 1024,
      height: 320,
      bg: '#121016',
      color: '#e9e5f2',
      border: '#8a2be2',
      font: '900 130px "Fredoka", "Vazirmatn", sans-serif',
      radius: 22,
    });
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 2.0),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
    );
    banner.position.set(0, 3.5, -3.05);
    root.add(banner);

    // the lightning-bolt style accent under the name (handmade polygon)
    const boltShape = new THREE.Shape();
    boltShape.moveTo(-0.5, 0.35);
    boltShape.lineTo(0.15, 0.35);
    boltShape.lineTo(-0.05, 0.02);
    boltShape.lineTo(0.55, 0.02);
    boltShape.lineTo(-0.25, -0.42);
    boltShape.lineTo(-0.02, -0.02);
    boltShape.lineTo(-0.5, -0.02);
    boltShape.closePath();
    const boltGeo = new THREE.ShapeGeometry(boltShape);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0x8a2be2, side: THREE.DoubleSide });
    const boltL = new THREE.Mesh(boltGeo, boltMat);
    boltL.position.set(-1.55, 2.35, -3.04);
    boltL.scale.setScalar(0.55);
    root.add(boltL);
    const boltR = boltL.clone();
    boltR.position.x = 1.55;
    boltR.scale.x = -0.55;
    root.add(boltR);
  }

  // ---------------- the big red ROCK button ----------------
  let rockBtn = null;
  let balladBtn = null;
  {
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.44, 0.9, 12),
      new THREE.MeshStandardMaterial({ color: 0x2a2530, roughness: 0.8, metalness: 0.35 })
    );
    pedestal.position.set(-2.6, 0.45, 5.0);
    pedestal.castShadow = true;
    root.add(pedestal);

    const ringMat = new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0x8a0f24, emissiveIntensity: 0.8, roughness: 0.45 });
    rockBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 16), ringMat);
    rockBtn.position.set(-2.6, 0.99, 5.0);
    rockBtn.castShadow = true;
    root.add(rockBtn);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xff5470, emissive: 0xff2b50, emissiveIntensity: 1.1, roughness: 0.3 })
    );
    cap.position.set(-2.6, 1.08, 5.0);
    root.add(cap);
    rockBtn.userData.cap = cap;

    const btnGlow = makeGlowSprite(0xff3b5c, 1.8, 0.6);
    btnGlow.position.set(-2.6, 1.3, 5.0);
    root.add(btnGlow);

    // floating "ROCK" label
    const rockTex = makeTextTexture('🤘 ROCK', {
      width: 512, height: 200, bg: '#ffffff', color: '#ff2b50',
      border: '#ff2b50', font: '900 96px "Fredoka", sans-serif', radius: 26, transparent: true,
    });
    const rockSprite = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.58),
      new THREE.MeshBasicMaterial({ map: rockTex, transparent: true, depthWrite: false })
    );
    rockSprite.position.set(-2.6, 2.35, 5.0);
    root.add(rockSprite);

    // ---- the gold BALLAD button, right beside it ----
    const pedestal2 = pedestal.clone();
    pedestal2.position.set(2.5, 0.45, 5.0);
    root.add(pedestal2);

    const balladMat = new THREE.MeshStandardMaterial({ color: 0xffc94d, emissive: 0x7a5200, emissiveIntensity: 0.85, roughness: 0.4 });
    balladBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 16), balladMat);
    balladBtn.position.set(2.5, 0.99, 5.0);
    balladBtn.castShadow = true;
    root.add(balladBtn);
    const balladCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb020, emissiveIntensity: 1.0, roughness: 0.28 })
    );
    balladCap.position.set(2.5, 1.08, 5.0);
    root.add(balladCap);
    balladBtn.userData.cap = balladCap;
    balladBtn.userData.pressT = 0;

    const balladGlow = makeGlowSprite(0xffc94d, 1.8, 0.6);
    balladGlow.position.set(2.5, 1.3, 5.0);
    root.add(balladGlow);

    const balladTex = makeTextTexture('🎵 آروم', {
      width: 512, height: 200, bg: '#ffffff', color: '#b07a00',
      border: '#ffc94d', font: '900 88px "Fredoka", "Vazirmatn", sans-serif', radius: 26, transparent: true,
    });
    const balladSprite = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.58),
      new THREE.MeshBasicMaterial({ map: balladTex, transparent: true, depthWrite: false })
    );
    balladSprite.position.set(2.5, 2.35, 5.0);
    root.add(balladSprite);

    balladBtn.userData.type = 'ballad';
    balladBtn.userData.label = 'دکمه آهنگ آروم';
    balladBtn.userData.landmark = { x: STAGE.x + 2.5, z: STAGE.z + 5.0, emoji: '🎵', name: 'دکمه آهنگ آروم' };
    balladBtn.userData.worldPos = new THREE.Vector3(STAGE.x + 2.5, baseY + 1.15, STAGE.z + 5.0);

    updatables.push({
      update: (dt, t) => {
        let press = 0;
        if (balladBtn.userData.pressT > 0) {
          balladBtn.userData.pressT = Math.max(0, balladBtn.userData.pressT - dt * 2.6);
          const p = 1 - balladBtn.userData.pressT;
          press = Math.sin(p * Math.PI) * 0.11;
          balladMat.emissiveIntensity = 0.85 + Math.sin(p * Math.PI) * 2.6;
        }
        const bob = Math.sin(t * 2.4 + 1.9) * 0.035;
        balladBtn.position.y = 0.99 + bob - press;
        balladCap.position.y = 1.08 + bob - press;
        balladGlow.material.opacity = 0.32 + Math.abs(Math.sin(t * 2.4 + 1.9)) * 0.3;
        balladGlow.scale.setScalar(1 + Math.sin(t * 2.9 + 1.2) * 0.1);
        balladSprite.position.y = 2.35 + Math.sin(t * 1.6 + 2.2) * 0.08;
      },
    });

    rockBtn.userData.type = 'rock';
    rockBtn.userData.label = 'دکمه راک';
    rockBtn.userData.landmark = { x: STAGE.x - 2.6, z: STAGE.z + 5.0, emoji: '🤘', name: 'دکمه راک' };
    rockBtn.userData.worldPos = new THREE.Vector3(STAGE.x - 2.6, baseY + 1.15, STAGE.z + 5.0);
    rockBtn.userData.baseY = 0.99;
    rockBtn.userData.pressT = 0;

    updatables.push({
      update: (dt, t) => {
        // button press spring
        let press = 0;
        if (rockBtn.userData.pressT > 0) {
          rockBtn.userData.pressT = Math.max(0, rockBtn.userData.pressT - dt * 2.6);
          const p = 1 - rockBtn.userData.pressT;
          press = Math.sin(p * Math.PI) * 0.11;   // dip then release
          ringMat.emissiveIntensity = 0.8 + Math.sin(p * Math.PI) * 2.6;
        }
        const bob = Math.sin(t * 2.4) * 0.035;
        rockBtn.position.y = 0.99 + bob - press;
        cap.position.y = 1.08 + bob - press;
        btnGlow.material.opacity = 0.34 + Math.abs(Math.sin(t * 2.4)) * 0.3;
        btnGlow.scale.setScalar(1 + Math.sin(t * 3.1) * 0.1);
        rockSprite.position.y = 2.35 + Math.sin(t * 1.7) * 0.08;
      },
    });
  }

  // ---------------- fire barrels on the flanks ----------------
  const fires = [];
  for (const side of [-1, 1]) {
    const bx = side * 4.6;
    const bz = 4.9;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.32, 0.92, 12),
      new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.95, metalness: 0.25 })
    );
    barrel.position.set(bx, 0.46, bz);
    barrel.castShadow = true;
    root.add(barrel);
    // rings
    for (const ry of [0.2, 0.7]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.37, 0.035, 6, 14),
        new THREE.MeshStandardMaterial({ color: 0x2a2226, roughness: 0.8, metalness: 0.4 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bx, ry + 0.1, bz);
      root.add(ring);
    }
    const fireGlow = makeGlowSprite(0xff8a2e, 1.7, 0.75);
    fireGlow.position.set(bx, 1.15, bz);
    root.add(fireGlow);
    fires.push({ glow: fireGlow, x: bx, y: 1.0, z: bz, phase: side > 0 ? 0.8 : 0 });
  }

  // ---------------- headbanging mushroom fans ----------------
  const fans = [];
  const fanColors = [0x2b2b34, 0x3a2f45, 0x241f2c];
  const positions = [
    [-3.2, 5.6], [-1.6, 6.2], [0.2, 6.4], [1.8, 6.1], [3.4, 5.5],
    [-2.4, 7.4], [0.6, 7.6], [2.6, 7.2],
  ];
  positions.forEach(([fx, fz], i) => {
    const g = new THREE.Group();
    const parts = [];
    const stemH = 0.7 + (i % 3) * 0.12;
    const stem = new THREE.CylinderGeometry(0.13, 0.18, stemH, 8);
    stem.translate(0, stemH / 2, 0);
    parts.push(tint(stem, 0xf0e6d2));
    const capR = 0.4 + (i % 2) * 0.08;
    const cap = new THREE.SphereGeometry(capR, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    cap.scale(1, 0.8, 1);
    cap.translate(0, stemH, 0);
    parts.push(tint(cap, fanColors[i % fanColors.length]));
    // white skull-ish dots
    for (let d = 0; d < 4; d++) {
      const a = (d / 4) * Math.PI * 2 + 0.5;
      const dot = new THREE.SphereGeometry(0.06, 6, 5);
      dot.scale(1, 0.5, 1);
      dot.translate(Math.cos(a) * capR * 0.5, stemH + capR * 0.42, Math.sin(a) * capR * 0.5);
      parts.push(tint(dot, 0xd8d3e4));
    }
    // little stage light on the cap
    const dotGlow = makeGlowSprite(fanColors[i % fanColors.length] === 0x2b2b34 ? 0xff3b5c : 0x8a2be2, 0.6, 0.5);
    dotGlow.position.set(0, stemH + 0.35, 0);
    g.add(dotGlow);

    const mesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterial);
    mesh.castShadow = true;
    g.add(mesh);

    const gy = terrainHeight(STAGE.x + fx, STAGE.z + fz);
    g.position.set(fx, gy - baseY, fz);
    g.userData.baseY = gy - baseY;
    root.add(g);
    fans.push({ g, phase: i * 0.7, speed: 5.6 + (i % 3) * 0.7, amp: 0.22 });
  });

  // ---------------- updaters ----------------
  updatables.push({
    update: (dt, t) => {
      // fire flicker
      for (const f of fires) {
        const fl = 0.62 + Math.sin(t * 9 + f.phase) * 0.14 + Math.sin(t * 17.3) * 0.08;
        f.glow.material.opacity = fl;
        f.glow.scale.set(1.3 + Math.sin(t * 7) * 0.16, 1.7 + Math.sin(t * 11) * 0.24, 1);
      }
      // crowd headbanging
      for (const fan of fans) {
        fan.g.rotation.x = Math.sin(t * fan.speed + fan.phase) * fan.amp;
        fan.g.position.y = fan.g.userData.baseY + Math.abs(Math.sin(t * fan.speed * 0.5 + fan.phase)) * 0.1;
      }
    },
  });

  return {
    root,
    updatables,
    baseY,
    guitar: guitarObj,
    rockBtn,
    balladBtn,
    band,
    interactives,
    press() {
      if (!rockBtn) return;
      rockBtn.userData.pressT = 1;
    },
    setEnergy(e) {
      liveEnergy = Math.max(0, Math.min(1.4, e || 0));
    },
    pressBallad() {
      if (!balladBtn) return;
      balladBtn.userData.pressT = 1;
    },
    center: new THREE.Vector3(STAGE.x, baseY, STAGE.z),
    fires,
    update(dt, t) {
      for (const u of updatables) u.update(dt, t);
    },
  };
}
