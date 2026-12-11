import * as THREE from 'three';
import { terrainHeight, createTerrain, scatter, ISLAND_RADIUS, GROVE } from './terrain.js';
import { createMushroom, createTree, createFlower, createGrassTuft, createRock } from './models.js';
import { buildMetalArena } from './metalArena.js';
import { mulberry32, makeGlowSprite, propMaterial, glowTexture } from './materials.js';
import { mergeGeometries } from './BufferGeometryUtils.js';

export const LANDMARKS = [
  {
    id: 'plaza',
    name: 'میدان تولد',
    emoji: '🎂',
    x: 0,
    z: 6,
    color: 0xff8fab,
    radius: 4.2,
    blurb: 'کیک تولد با شمع‌های روشن. برو و فوتشون کن!',
  },
  {
    id: 'grove',
    name: 'جنگل قارچ‌ها',
    emoji: '🍄',
    x: -30,
    z: -26,
    color: 0xff6b6b,
    radius: 5,
    blurb: 'حلقهٔ قارچ‌های فنری! برو وسطشون — خودش می‌فرستت بالا 🍄',
  },
  {
    id: 'lake',
    name: 'دریاچه آرزوها',
    emoji: '✨',
    x: 32,
    z: -10,
    color: 0x7fdbff,
    radius: 5,
    blurb: 'سنگ بنداز رو آب و پرش‌ها رو بشمار! ✨',
  },
  {
    id: 'hill',
    name: 'تپه ستاره‌ها',
    emoji: '⭐',
    x: 24,
    z: 30,
    color: 0xffd93d,
    radius: 4.5,
    blurb: 'ستاره‌های طلایی از آسمون می‌افتن. بدو بگیرشون! ⭐',
  },
  {
    id: 'beach',
    name: 'ساحل صدف‌ها',
    emoji: '🐚',
    x: -30,
    z: 24,
    color: 0xffd6a5,
    radius: 5,
    blurb: 'تپه‌های شن که می‌شه کندشون. صدف و گنج پیدا کن! 🐚',
  },
  {
    id: 'metal',
    name: 'باغ متال',
    emoji: '🎸',
    x: 24,
    z: -30,
    color: 0x8a2be2,
    radius: 7,
    blurb: 'بند روی صحنه! دکمهٔ قرمز راک یا طلایی آروم رو بزن، گیتار رو بزن، یا آهنگ خودت رو بذار 🎸',
  },
];

const SPAWN = { x: 0, z: 18 };

const rnd = mulberry32(987654);

export function buildWorld(scene) {
  const terrain = createTerrain(scene);
  const toon = propMaterial;

  const collectibles = [];
  const interactives = [];
  const fireflies = [];
  const updatables = [];

  // ============ DECOR: batched into a few big meshes (mobile friendly) ============
  function batchedScatter(geos, matrix, colorJitter = 0) {
    // geos: THREE.BufferGeometry[] already tinted -> push transformed copies
    for (const g of geos) {
      const c = g.clone();
      c.applyMatrix4(matrix);
      batchedParts.push(c);
    }
  }
  const batchedParts = [];

  function addProp(geos, x, y, z, ry, s, rz = 0) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
    for (const g of geos) {
      const c = g.clone();
      c.applyMatrix4(m);
      batchedParts.push(c);
    }
  }

  function propGeosFromGroup(group) {
    const out = [];
    group.traverse((o) => {
      if (o.isMesh) out.push(o.geometry.clone());
    });
    return out;
  }

  // trees
  scatter(34, { minR: 14, maxR: ISLAND_RADIUS - 4, seed: 11, minH: 2.2, inner: 12 }, (x, h, z) => {
    const t = createTree(rnd, rnd() > 0.45 ? 0 : 1);
    addProp(propGeosFromGroup(t), x, h - 0.1, z, rnd() * Math.PI * 2, 0.85 + rnd() * 0.5);
  });

  // mushrooms everywhere
  scatter(56, { minR: 10, maxR: ISLAND_RADIUS - 3, seed: 23, minH: 1.5, inner: 9 }, (x, h, z) => {
    const sc = 0.55 + rnd() * 0.8;
    const m = createMushroom(rnd, { scale: sc });
    addProp(propGeosFromGroup(m), x, h, z, rnd() * Math.PI * 2, sc, (rnd() - 0.5) * 0.14);
  });

  // flowers
  scatter(85, { minR: 6, maxR: ISLAND_RADIUS - 3, seed: 31, minH: 1.4, inner: 6 }, (x, h, z) => {
    const f = createFlower(rnd);
    addProp([f.geometry], x, h, z, rnd() * 6, 0.8 + rnd() * 0.6);
  });
  // grass
  scatter(120, { minR: 5, maxR: ISLAND_RADIUS - 2, seed: 47, minH: 1.2, inner: 5 }, (x, h, z) => {
    const gr = createGrassTuft(rnd);
    addProp([gr.geometry], x, h, z, rnd() * Math.PI, 1);
  });
  // rocks
  scatter(24, { minR: 12, maxR: ISLAND_RADIUS, seed: 59, minH: 0.2, inner: 10 }, (x, h, z) => {
    const r = createRock(rnd);
    addProp([r.geometry], x, h + 0.1, z, rnd() * 6, 0.7 + rnd() * 1.1, (rnd() - 0.5) * 0.3);
  });

  // shells (instanced-ish, few of them; keep individual for color variety)
  const shellGeos = mergeGeometries(
    [
      require_tint(new THREE.SphereGeometry(0.16, 7, 5).scale(1, 0.45, 1.2), 0xffd6e0),
      require_tint(new THREE.SphereGeometry(0.12, 6, 5).scale(1, 0.4, 1.15), 0xffe9c9),
    ],
    false
  );
  for (let i = 0; i < 20; i++) {
    const a = rnd() * Math.PI * 2;
    const r = ISLAND_RADIUS - 6 + rnd() * 5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (h < -0.2) continue;
    addProp([shellGeos], x, h + 0.03, z, rnd() * 6, 0.8 + rnd() * 0.6);
  }

  // merge everything into ONE draw call
  const decorMesh = new THREE.Mesh(mergeGeometries(batchedParts, false), toon);
  decorMesh.castShadow = true;
  decorMesh.receiveShadow = true;
  scene.add(decorMesh);

  // ============ GIANT MUSHROOMS in the grove ============
  const groveLandmark = LANDMARKS.find((l) => l.id === 'grove');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r = 6 + rnd() * 4;
    const x = groveLandmark.x + Math.cos(a) * r;
    const z = groveLandmark.z + Math.sin(a) * r;
    const h = terrainHeight(x, z);
    const m = createMushroom(rnd, { scale: 3.2 + rnd() * 2.2 });
    m.position.set(x, h, z);
    m.rotation.y = rnd() * 6;
    scene.add(m);
    // glow under the giant caps
    const glow = makeGlowSprite(m.userData.capColor, 5.5, 0.18);
    glow.position.set(x, h + 3.2, z);
    scene.add(glow);
    updatables.push({
      update: (dt, t) => {
        glow.material.opacity = 0.12 + Math.sin(t * 1.6 + i) * 0.06;
      },
    });
    // bouncing mini shroom children
    for (let j = 0; j < 2; j++) {
      const mm = createMushroom(rnd, { scale: 0.9 + rnd() * 0.4 });
      const ma = rnd() * Math.PI * 2;
      const mr = 1.5 + rnd() * 2;
      mm.position.set(x + Math.cos(ma) * mr, h, z + Math.sin(ma) * mr);
      scene.add(mm);
    }
  }

  // ============ PARTY PLAZA ============
  const plaza = new THREE.Group();
  plaza.position.set(LANDMARKS[0].x, terrainHeight(LANDMARKS[0].x, LANDMARKS[0].z), LANDMARKS[0].z);
  scene.add(plaza);

  // round stone platform with pastel tiles
  const tileGroup = new THREE.Group();
  const tileParts = [];
  const tiles = 12;
  for (let i = 0; i < tiles; i++) {
    const a = (i / tiles) * Math.PI * 2;
    const t = new THREE.CylinderGeometry(1.35, 1.35, 0.24, 6);
    t.rotateY(a);
    t.translate(Math.cos(a) * 3.1, 0.05, Math.sin(a) * 3.1);
    tileParts.push(require_tint(t, i % 2 === 0 ? 0xffe0ea : 0xffffff));
  }
  const centerTile = new THREE.CylinderGeometry(2.15, 2.2, 0.28, 12);
  centerTile.translate(0, 0.06, 0);
  tileParts.push(require_tint(centerTile, 0xfff5f7));
  const tileMesh = new THREE.Mesh(mergeGeometries(tileParts, false), toon);
  tileMesh.receiveShadow = true;
  tileGroup.add(tileMesh);
  plaza.add(tileGroup);

  // bunting strings on poles
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9c8468, roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4, 6), poleMat);
    pole.position.set(Math.cos(a) * 6.4, 2, Math.sin(a) * 6.4);
    pole.castShadow = true;
    plaza.add(pole);
    // flag
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.5),
      new THREE.MeshStandardMaterial({
        color: [0xff8fab, 0xffd93d, 0x7fd4e8, 0xc77dff, 0x74c69d, 0xff9f7d][i],
        side: THREE.DoubleSide,
        roughness: 0.7,
      })
    );
    flag.position.set(Math.cos(a) * 6.4 + 0.42, 3.6, Math.sin(a) * 6.4);
    flag.rotation.y = -a;
    plaza.add(flag);
  }
  // garland arcs + fairy bulbs
  const bulbColors = [0xff8fab, 0xffd93d, 0x9fe08a, 0x9fd8ff, 0xc77dff];
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const a1 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const p0 = new THREE.Vector3(Math.cos(a0) * 6.4, 3.9, Math.sin(a0) * 6.4);
    const p1 = new THREE.Vector3(Math.cos(a1) * 6.4, 3.9, Math.sin(a1) * 6.4);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    mid.y = 3.1;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 8, 0.02, 4, false),
      new THREE.MeshStandardMaterial({ color: 0x8a7a6a })
    );
    plaza.add(tube);
    for (let b = 1; b < 5; b++) {
      const pt = curve.getPoint(b / 5);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 6, 6),
        new THREE.MeshStandardMaterial({
          color: bulbColors[(i + b) % bulbColors.length],
          emissive: bulbColors[(i + b) % bulbColors.length],
          emissiveIntensity: 1.4,
        })
      );
      bulb.position.copy(pt);
      plaza.add(bulb);
      updatables.push({
        update: (dt, t) => {
          bulb.material.emissiveIntensity = 1.1 + Math.sin(t * 2 + i + b) * 0.5;
        },
      });
    }
  }

  // ============ GIANT CAKE (the birthday cake) ============
  const cake = new THREE.Group();
  cake.position.set(LANDMARKS[0].x, terrainHeight(LANDMARKS[0].x, LANDMARKS[0].z) + 0.35, LANDMARKS[0].z);
  scene.add(cake);

  {
    const parts = [];
    const bottom = new THREE.CylinderGeometry(2.6, 2.8, 1.5, 14);
    bottom.translate(0, 0.75, 0);
    parts.push(require_tint(bottom, 0xffb3c6));
    const dripOuter = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const d = new THREE.SphereGeometry(0.34, 8, 6);
      d.scale(1, 1.6, 1);
      d.translate(Math.cos(a) * 2.56, 1.5, Math.sin(a) * 2.56);
      dripOuter.push(require_tint(d, 0xfff5f7));
    }
    parts.push(...dripOuter);
    const mid = new THREE.CylinderGeometry(1.9, 2.1, 1.25, 14);
    mid.translate(0, 2.1, 0);
    parts.push(require_tint(mid, 0xfff0f4));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const d = new THREE.SphereGeometry(0.26, 8, 6);
      d.scale(1, 1.5, 1);
      d.translate(Math.cos(a) * 1.86, 2.72, Math.sin(a) * 1.86);
      parts.push(require_tint(d, 0xffd93d));
    }
    const top = new THREE.CylinderGeometry(1.35, 1.5, 1.0, 14);
    top.translate(0, 3.2, 0);
    parts.push(require_tint(top, 0xb7e4c7));
    const plate = new THREE.CylinderGeometry(2.95, 3.05, 0.18, 16);
    plate.translate(0, 0.05, 0);
    parts.push(require_tint(plate, 0xffffff));
    const mesh = new THREE.Mesh(mergeGeometries(parts, false), toon);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cake.add(mesh);

    // strawberries & mushroom decorations
    const decor = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const berry = new THREE.ConeGeometry(0.16, 0.3, 7);
      berry.rotateX(Math.PI);
      berry.translate(Math.cos(a) * 2.1, 2.9, Math.sin(a) * 2.1);
      decor.push(require_tint(berry, 0xff4d6d));
    }
    const decorMesh = new THREE.Mesh(mergeGeometries(decor, false), toon);
    cake.add(decorMesh);

    // five candles with real flames
    const flames = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const cx = Math.cos(a) * 0.85;
      const cz = Math.sin(a) * 0.85;
      const candle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.75, 8),
        new THREE.MeshStandardMaterial({ color: [0xff8fab, 0x74c69d, 0xc77dff, 0xffd93d, 0x4cc9f0][i], roughness: 0.5 })
      );
      candle.position.set(cx, 4.05, cz);
      candle.castShadow = true;
      cake.add(candle);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.32, 7),
        new THREE.MeshStandardMaterial({
          color: 0xffcf5c,
          emissive: 0xff9d2e,
          emissiveIntensity: 3,
          transparent: true,
          opacity: 0.95,
        })
      );
      flame.position.set(cx, 4.55, cz);
      cake.add(flame);
      const glow = makeGlowSprite(0xffb347, 1.5, 0.6);
      glow.position.set(cx, 4.55, cz);
      cake.add(glow);
      flames.push({ flame, glow, base: cz });

      // sign plaque in front
    }
    updatables.push({
      update: (dt, t) => {
        flames.forEach((f, i) => {
          // organic flame flicker: two frequencies + a little sway
          const flick = 1 + Math.sin(t * 11 + i * 2.3) * 0.12 + Math.sin(t * 23.7 + i) * 0.06;
          const sway = Math.sin(t * 3.4 + i * 1.7) * 0.09;
          f.flame.scale.set(1 - sway * 0.5, flick, 1 - sway * 0.5);
          f.flame.rotation.y = t * 2.4 + i;
          f.flame.rotation.z = sway;
          // flame tip leans and the halo breathes with it
          f.flame.position.x = Math.sin(t * 2.1 + i) * 0.012;
          f.flame.position.z = Math.cos(t * 1.8 + i) * 0.012;
          f.glow.material.opacity = 0.4 + Math.sin(t * 8.3 + i) * 0.2;
          f.glow.scale.setScalar(1.5 + Math.sin(t * 6 + i * 1.3) * 0.16);
        });
      },
    });

    // "الهام" sign board (canvas texture)
    const signTexture = makeTextTexture('تولدت مبارک الهام!', {
      width: 1024,
      height: 256,
      bg: '#fff8f0',
      color: '#e85d7a',
      border: '#ffb3c6',
      font: 'bold 90px Vazirmatn, sans-serif',
    });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.15),
      new THREE.MeshBasicMaterial({ map: signTexture, transparent: true, side: THREE.DoubleSide })
    );
    sign.position.set(0, 5.4, 0.6);
    sign.rotation.y = Math.PI * 0.06;
    cake.add(sign);
    const signBack = sign.clone();
    signBack.rotation.y = Math.PI + Math.PI * 0.06;
    signBack.position.z = -0.6;
    cake.add(signBack);
    updatables.push({
      update: (dt, t) => {
        sign.position.y = 5.4 + Math.sin(t * 1.2) * 0.08;
        signBack.position.y = 5.4 + Math.sin(t * 1.2) * 0.08;
      },
    });
  }

  // ============ BALLOONS around plaza ============
  const balloonColors = [0xff8fab, 0xffd93d, 0x7fd4e8, 0xc77dff, 0xff9f7d, 0x9fe08a];
  const balloons = [];
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = 4 + rnd() * 3.5;
    const balloon = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 12),
      new THREE.MeshStandardMaterial({
        color: balloonColors[i % balloonColors.length],
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    body.scale.set(1, 1.2, 1);
    body.castShadow = true;
    balloon.add(body);
    const knot = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    knot.position.y = -0.5;
    knot.rotation.x = Math.PI;
    balloon.add(knot);
    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 1.4, 3),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
    );
    string.position.y = -1.2;
    balloon.add(string);
    balloon.position.set(Math.cos(a) * rad, 2.6 + rnd() * 1.3, Math.sin(a) * rad);
    balloon.userData.phase = rnd() * Math.PI * 2;
    balloon.userData.baseY = balloon.position.y;
    plaza.add(balloon);
    balloons.push(balloon);
  }
  updatables.push({
    update: (dt, t) => {
      balloons.forEach((b, i) => {
        b.position.y = b.userData.baseY - 0.35 + Math.sin(t * 0.9 + b.userData.phase) * 0.35;
        b.rotation.z = Math.sin(t * 0.7 + i) * 0.08;
      });
    },
  });

  // ============ LAKE ============
  {
    const l = LANDMARKS.find((x) => x.id === 'lake');
    const lh = terrainHeight(l.x, l.z);
    const lakeCenterX = 32, lakeCenterZ = -20;
    const lakeWater = new THREE.Mesh(
      new THREE.CircleGeometry(9, 40),
      new THREE.MeshStandardMaterial({
        color: 0x7fe4f2,
        transparent: true,
        opacity: 0.85,
        roughness: 0.1,
        metalness: 0.3,
      })
    );
    lakeWater.rotation.x = -Math.PI / 2;
    const lakeLevel = -0.9;
    lakeWater.position.set(lakeCenterX, lakeLevel, lakeCenterZ);
    scene.add(lakeWater);
    updatables.push({
      update: (dt, t) => {
        lakeWater.position.y = lakeLevel + Math.sin(t * 1.3) * 0.04;
      },
    });
    // lily pads + glowing orbs
    for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 2 + rnd() * 6;
      const pad = new THREE.Mesh(
        new THREE.CircleGeometry(0.5 + rnd() * 0.4, 10),
        new THREE.MeshStandardMaterial({ color: 0x6bbf7a, roughness: 0.8, side: THREE.DoubleSide })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(lakeCenterX + Math.cos(a) * r, lakeLevel + 0.06, lakeCenterZ + Math.sin(a) * r);
      scene.add(pad);
    }
    for (let i = 0; i < 4; i++) {
      const orb = makeGlowSprite(0xfff0a3, 1.6, 0.7);
      const a = rnd() * Math.PI * 2;
      orb.position.set(lakeCenterX + Math.cos(a) * 4, lakeLevel + 1.1, lakeCenterZ + Math.sin(a) * 4);
      scene.add(orb);
      const oi = i;
      updatables.push({
        update: (dt, t) => {
          orb.position.y = lakeLevel + 1.1 + Math.sin(t * 1.7 + oi * 2) * 0.35;
          orb.material.opacity = 0.5 + Math.sin(t * 2 + oi) * 0.25;
        },
      });
    }
  }

  // ============ HILL: big star + swing ============
  {
    const hlm = LANDMARKS.find((x) => x.id === 'hill');
    const hh = terrainHeight(hlm.x, hlm.z);
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.6, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffe066,
        emissive: 0xffb703,
        emissiveIntensity: 0.9,
        roughness: 0.3,
        metalness: 0.2,
      })
    );
    star.position.set(hlm.x, hh + 3.2, hlm.z);
    scene.add(star);
    const starGlow = makeGlowSprite(0xffe066, 9, 0.3);
    starGlow.position.copy(star.position);
    scene.add(starGlow);
    updatables.push({
      update: (dt, t) => {
        star.rotation.y = t * 0.8;
        star.position.y = hh + 3.2 + Math.sin(t * 1.4) * 0.2;
        starGlow.position.y = star.position.y;
      },
    });
  }

  // ============ BEACH: umbrellas & lounge ============
  {
    const b = LANDMARKS.find((x) => x.id === 'beach');
    for (let i = 0; i < 3; i++) {
      const a = rnd() * Math.PI * 2;
      const x = b.x + Math.cos(a) * 3;
      const z = b.z + Math.sin(a) * 3;
      const uh = terrainHeight(x, z);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6),
        new THREE.MeshStandardMaterial({ color: 0xffffff })
      );
      pole.position.set(x, uh + 1.2, z);
      scene.add(pole);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.5, 0.7, 10),
        new THREE.MeshStandardMaterial({
          color: [0xff8fab, 0xffd93d, 0x7fd4e8][i],
          roughness: 0.6,
        })
      );
      canopy.position.set(x, uh + 2.5, z);
      canopy.castShadow = true;
      scene.add(canopy);
    }
  }

  // ============ METAL GARDEN ============
  const metalArena = buildMetalArena(scene, rnd);
  updatables.push({
    update: (dt, t) => metalArena.update(dt, t),
  });
  if (metalArena.guitar) interactives.push(metalArena.guitar);
  if (metalArena.rockBtn) interactives.push(metalArena.rockBtn);
  if (metalArena.balladBtn) interactives.push(metalArena.balladBtn);

  // ============ COLLECTIBLES: glowing mushrooms / stars ============
  const collectSpots = [];
  scatter(18, { minR: 10, maxR: ISLAND_RADIUS - 6, seed: 101, minH: 1.5, inner: 8 }, (x, h, z) => {
    collectSpots.push({ x, h, z });
  });
  collectSpots.forEach((spot, i) => {
    const isShroom = i % 2 === 0;
    const group = new THREE.Group();
    if (isShroom) {
      const m = createMushroom(rnd, { scale: 0.8, color: [0xff6b6b, 0xb07cff, 0x5ec8f0][i % 3] });
      group.add(m);
    } else {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffe066,
          emissive: 0xffb703,
          emissiveIntensity: 1.6,
        })
      );
      group.add(star);
    }
    const glow = makeGlowSprite(isShroom ? 0xffb3c6 : 0xffe066, 2.0, 0.6);
    glow.position.y = 0.6;
    group.add(glow);
    group.position.set(spot.x, spot.h, spot.z);
    group.userData = {
      type: 'collect',
      baseY: spot.h,
      phase: rnd() * 6,
      collected: false,
      idx: i,
      glow,
      // for the event quests
      kind: isShroom ? 'mushroom' : 'star',
      isStar: !isShroom,
      nearBeach: Math.hypot(spot.x - (-30), spot.z - 24) < 14,
      nearLake: Math.hypot(spot.x - 32, spot.z - (-10)) < 14,
    };
    scene.add(group);
    collectibles.push(group);
    updatables.push({
      update: (dt, t) => {
        if (group.userData.collected) return;
        group.rotation.y = t * 1.4 + group.userData.phase;
        group.position.y = group.userData.baseY + 0.55 + Math.sin(t * 2 + group.userData.phase) * 0.18;
      },
    });
  });

  // ============ FIREFLIES ============
  {
    const count = 70;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const seeds = [];
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 8 + rnd() * (ISLAND_RADIUS - 8);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = terrainHeight(x, z) + 1 + rnd() * 4;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      seeds.push({ phase: rnd() * 10, speed: 0.5 + rnd() * 1.2, x, y, z });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff3a0,
      size: 0.42,
      map: glowTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    fireflies.push(points);
    updatables.push({
      update: (dt, t) => {
        const arr = geo.attributes.position.array;
        for (let i = 0; i < count; i++) {
          const s = seeds[i];
          arr[i * 3] = s.x + Math.sin(t * s.speed + s.phase) * 0.9;
          arr[i * 3 + 1] = s.y + Math.sin(t * s.speed * 1.7 + s.phase * 2) * 0.55;
          arr[i * 3 + 2] = s.z + Math.cos(t * s.speed * 1.3 + s.phase) * 0.9;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = 0.65 + Math.sin(t * 1.7) * 0.25;
      },
    });
  }

  // ============ AMBIENT LIFE: butterflies, falling leaves, spores ============
  {
    // ---- butterflies: tiny animated quads that flutter around the flowers ----
    const wingGeo = new THREE.PlaneGeometry(0.28, 0.22);
    const wingColors = [0xffb3c6, 0xffe066, 0xc8a2ff, 0x9fe0ff, 0xffb08a];
    const butterflies = [];
    for (let i = 0; i < 16; i++) {
      const col = wingColors[i % wingColors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        side: THREE.DoubleSide,
        emissive: col,
        emissiveIntensity: 0.25,
        roughness: 0.6,
      });
      const left = new THREE.Mesh(wingGeo, mat);
      const right = new THREE.Mesh(wingGeo, mat);
      left.position.x = -0.14;
      right.position.x = 0.14;
      const g = new THREE.Group();
      g.add(left, right);
      const a = rnd() * Math.PI * 2;
      const r = 8 + rnd() * 30;
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;
      const by = terrainHeight(bx, bz) + 1 + rnd() * 1.6;
      g.position.set(bx, by, bz);
      scene.add(g);
      butterflies.push({
        g, left, right,
        cx: bx, cy: by, cz: bz,
        phase: rnd() * 10,
        speed: 0.5 + rnd() * 0.8,
        radius: 1.4 + rnd() * 2.6,
        flap: 8 + rnd() * 8,
      });
    }
    updatables.push({
      update: (dt, t) => {
        for (const b of butterflies) {
          const a = t * b.speed + b.phase;
          b.g.position.x = b.cx + Math.cos(a) * b.radius;
          b.g.position.z = b.cz + Math.sin(a * 0.9) * b.radius;
          b.g.position.y = b.cy + Math.sin(a * 1.7) * 0.5;
          b.g.rotation.y = -a + Math.PI / 2;
          const flap = Math.abs(Math.sin(t * b.flap + b.phase));
          b.left.rotation.y = flap * 1.25;
          b.right.rotation.y = -flap * 1.25;
        }
      },
    });

    // ---- falling leaves: slow rotating quads that respawn at the canopy ----
    const leafGeo = new THREE.PlaneGeometry(0.2, 0.3);
    const leafColors = [0x9fd97c, 0x7cc46f, 0xffd97a, 0xffb3c6];
    const leaves = [];
    for (let i = 0; i < 70; i++) {
      const col = leafColors[i % leafColors.length];
      const m = new THREE.Mesh(
        leafGeo,
        new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.9 })
      );
      const a = rnd() * Math.PI * 2;
      const r = 10 + rnd() * 38;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      m.position.set(x, 6 + rnd() * 14, z);
      m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      scene.add(m);
      leaves.push({ m, base: m.position.clone(), fall: 0.5 + rnd() * 0.9, phase: rnd() * 10, swirl: 0.6 + rnd() * 1.2 });
    }
    updatables.push({
      update: (dt, t) => {
        for (const l of leaves) {
          l.m.position.y -= dt * l.fall;
          l.m.position.x += Math.sin(t * l.swirl + l.phase) * dt * 0.6;
          l.m.position.z += Math.cos(t * l.swirl * 0.8 + l.phase) * dt * 0.45;
          l.m.rotation.x += dt * 1.1;
          l.m.rotation.z += dt * 0.8;
          if (l.m.position.y < terrainHeight(l.m.position.x, l.m.position.z) + 0.2) {
            l.m.position.copy(l.base);
            l.m.position.y = 6 + Math.random() * 14;
          }
        }
      },
    });

    // ---- glowing spores rising from the mushroom grove ----
    const spores = [];
    const sporeMat = makeGlowSprite(0xffd1e0, 0.5, 0.85);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 16;
      const x = GROVE.x + Math.cos(a) * r;
      const z = GROVE.z + Math.sin(a) * r;
      const sp = makeGlowSprite(0xffd1e0, 0.35 + rnd() * 0.5, 0.8);
      sp.position.set(x, terrainHeight(x, z) + rnd() * 2, z);
      scene.add(sp);
      spores.push({ sp, baseY: sp.position.y, phase: rnd() * 10, speed: 0.25 + rnd() * 0.5, life: rnd() });
    }
    updatables.push({
      update: (dt, t) => {
        for (const s2 of spores) {
          s2.life += dt * s2.speed;
          if (s2.life > 1) s2.life = 0;
          s2.sp.position.y = s2.baseY + s2.life * 4.5;
          s2.sp.position.x += Math.sin(t * 1.2 + s2.phase) * dt * 0.35;
          s2.sp.material.opacity = Math.sin(s2.life * Math.PI) * 0.8;
        }
      },
    });

    // ---- sparkling water sparkles on the lake ----
    const lakeSparkles = [];
    const ls = LANDMARKS.find((x) => x.id === 'lake');
    for (let i = 0; i < 18; i++) {
      const sp = makeGlowSprite(0xffffff, 0.3, 0.9);
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 7;
      sp.position.set(lakeCenterXForSparkle() + Math.cos(a) * r, -0.85, lakeCenterZForSparkle() + Math.sin(a) * r);
      scene.add(sp);
      lakeSparkles.push({ sp, phase: rnd() * 10 });
    }
    function lakeCenterXForSparkle() { return 32; }
    function lakeCenterZForSparkle() { return -20; }
    updatables.push({
      update: (dt, t) => {
        for (const s3 of lakeSparkles) {
          s3.sp.material.opacity = Math.max(0, Math.sin(t * 2.4 + s3.phase)) * 0.85;
          s3.sp.scale.setScalar(0.22 + Math.abs(Math.sin(t * 1.6 + s3.phase)) * 0.28);
        }
      },
    });
  }

  // ============ CLOUDS ============
  const clouds = [];
  {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      transparent: true,
      opacity: 0.92,
      flatShading: true,
    });
    for (let i = 0; i < 14; i++) {
      const parts = [];
      const n = 3 + Math.floor(rnd() * 3);
      for (let j = 0; j < n; j++) {
        const s = new THREE.SphereGeometry(1.6 + rnd() * 1.4, 7, 6);
        s.scale(1.2, 0.72, 1);
        s.translate((j - n / 2) * 1.5, rnd() * 0.6, (rnd() - 0.5) * 1.2);
        parts.push(s);
      }
      const geo = mergeGeometries(parts, false);
      geo.computeVertexNormals();
      const cloud = new THREE.Mesh(geo, cloudMat);
      const a = rnd() * Math.PI * 2;
      const r = 20 + rnd() * 60;
      cloud.position.set(Math.cos(a) * r, 22 + rnd() * 12, Math.sin(a) * r);
      cloud.scale.setScalar(1.4 + rnd() * 1.6);
      cloud.userData.speed = 0.4 + rnd() * 0.6;
      scene.add(cloud);
      clouds.push(cloud);
    }
    updatables.push({
      update: (dt, t) => {
        clouds.forEach((c) => {
          c.position.x += c.userData.speed * dt * 0.5;
          if (c.position.x > 90) c.position.x = -90;
        });
      },
    });
  }

  // ============ SKY DOME with gradient shader ============
  {
    const skyGeo = new THREE.SphereGeometry(400, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x86bdf5) },
        midColor: { value: new THREE.Color(0xffd9c4) },
        bottomColor: { value: new THREE.Color(0xfff4e6) },
        offset: { value: 20 },
        exponent: { value: 0.55 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main(){
          vec4 worldPosition = modelMatrix * vec4(position,1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor;
        uniform float offset; uniform float exponent;
        varying vec3 vWorldPosition;
        void main(){
          float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
          vec3 col = mix(bottomColor, midColor, smoothstep(-0.05, 0.25, h));
          col = mix(col, topColor, smoothstep(0.18, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);
    updatables.push({
      update: (dt, t) => {
        // slight sky breathing
        skyMat.uniforms.offset.value = 20 + Math.sin(t * 0.1) * 4;
      },
    });
  }

  // ============ INTERACTIVE LANDMARK FLAGS ============
  LANDMARKS.forEach((lm) => {
    if (lm.id === 'plaza') return;
    const h = terrainHeight(lm.x, lm.z);
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xf2e8d5, roughness: 0.9 })
    );
    pole.position.y = 1.6;
    g.add(pole);
    const ball = makeGlowSprite(lm.color, 2.2, 0.85);
    ball.position.y = 3.5;
    g.add(ball);
    g.position.set(lm.x, h, lm.z);
    g.userData = { type: 'landmark', landmark: lm };
    scene.add(g);
    interactives.push(g);
    updatables.push({
      update: (dt, t) => {
        ball.material.opacity = 0.65 + Math.sin(t * 2.4 + lm.x) * 0.25;
      },
    });
  });

  return {
    terrain,
    metalArena,
    collectibles,
    interactives,
    updatables,
    spawn: SPAWN,
    update(t, dt) {
      terrain.update(t);
      for (const u of updatables) u.update(dt, t);
    },
    removeCollectible(obj) {
      obj.userData.collected = true;
      obj.visible = false;
    },
  };
}

// helpers -------------------------------------------------------------
function require_tint(geo, hex) {
  const n = geo.index ? geo.toNonIndexed() : geo;
  n.deleteAttribute('uv');
  if (!n.attributes.normal) n.computeVertexNormals();
  const c = new THREE.Color(hex);
  const count = n.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  n.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return n;
}

/** Creates a canvas texture with Persian text (RTL support). */
export function makeTextTexture(text, opts = {}) {
  const {
    width = 1024,
    height = 256,
    bg = '#ffffff',
    color = '#222222',
    border = null,
    font = 'bold 80px Vazirmatn, sans-serif',
    radius = 40,
    padding = 24,
  } = opts;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  if (bg) {
    const r = radius;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(r + padding, padding);
    ctx.lineTo(width - r - padding, padding);
    ctx.quadraticCurveTo(width - padding, padding, width - padding, r + padding);
    ctx.lineTo(width - padding, height - r - padding);
    ctx.quadraticCurveTo(width - padding, height - padding, width - r - padding, height - padding);
    ctx.lineTo(r + padding, height - padding);
    ctx.quadraticCurveTo(padding, height - padding, padding, height - r - padding);
    ctx.lineTo(padding, r + padding);
    ctx.quadraticCurveTo(padding, padding, r + padding, padding);
    ctx.closePath();
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 12;
      ctx.stroke();
    }
  }
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText(text, width / 2, height / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export { SPAWN };
