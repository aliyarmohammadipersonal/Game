import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { tint, propMaterialSmooth, makeGlowSprite } from './materials.js';
import { terrainHeight } from './terrain.js';

/**
 * Landmark activities — each landmark is something you can actually DO,
 * with its own animation, particles and feedback.
 *
 *   grove  🍄  BOUNCE PAD   — stand on it and you launch, mushrooms pop
 *   lake   ✨  SKIP STONES  — tap to skip a stone, ripples spread
 *   hill   ⭐  STAR CATCH   — falling stars you run to grab
 *   beach  🐚  DIG         — tap to dig, shells pop out of the sand
 *   metal  🎸  (stage/band already interactive)
 *   plaza  🎂  (cake already interactive)
 */

/* ================================================================== */
/*  1. GROVE — bounce pad                                              */
/* ================================================================== */

export class BouncePad {
  constructor(scene, x, z) {
    this.x = x;
    this.z = z;
    this.baseY = terrainHeight(x, z);
    this.radius = 2.6;
    this.cooldown = 0;
    this.squash = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, this.baseY + 0.04, z);
    scene.add(this.group);

    // a woven ring of giant mushroom caps, sunk into the moss
    const parts = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = 2.35;
      const cap = new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
      cap.scale(1, 0.58, 1);
      cap.translate(Math.cos(a) * r, 0.14, Math.sin(a) * r);
      parts.push(tint(cap, [0xff6b6b, 0xff8f6b, 0xb07cff][i % 3]));
    }
    // the trampoline surface: a translucent glowing disc
    const disc = new THREE.CylinderGeometry(2.1, 2.1, 0.09, 26);
    parts.push(tint(disc, 0x7ddc9a));
    const ring = new THREE.TorusGeometry(2.15, 0.085, 7, 30);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, 0.06, 0);
    parts.push(tint(ring, 0xa8f0c0));

    this.mesh = new THREE.Mesh(mergeGeometries(parts, false), propMaterialSmooth);
    this.mesh.translateY(0);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);

    // floating spores above the pad
    this.glows = [];
    for (let i = 0; i < 6; i++) {
      const g = makeGlowSprite(0xa8ffc8, 0.9 + (i % 3) * 0.3, 0.42);
      const a = (i / 6) * Math.PI * 2;
      g.position.set(Math.cos(a) * 1.7, 0.7, Math.sin(a) * 1.7);
      this.group.add(g);
      this.glows.push({ sprite: g, phase: i * 0.9, a });
    }
  }

  /** @returns {number} launch velocity, or 0 if not ready */
  tryBounce() {
    if (this.cooldown > 0) return 0;
    this.cooldown = 1.1;
    this.squash = 1;
    return 15.5;
  }

  isOn(x, z) {
    return Math.hypot(x - this.x, z - this.z) < this.radius;
  }

  update(dt, t, playerPos) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.squash = Math.max(0, this.squash - dt * 2.6);

    // the pad breathes
    const pulse = 1 + Math.sin(t * 2.2) * 0.015;
    // and squashes hard right after a launch
    const sq = this.squash > 0 ? 1 - Math.sin(this.squash * Math.PI) * 0.22 : 1;
    this.mesh.scale.set(pulse / Math.max(0.5, sq), sq * pulse, pulse / Math.max(0.5, sq));
    this.mesh.position.y = this.squash > 0 ? -0.12 * Math.sin(this.squash * Math.PI) : 0;

    // spores orbit and bob
    for (const g of this.glows) {
      const a = g.a + t * 0.45;
      g.sprite.position.set(Math.cos(a) * 1.7, 0.75 + Math.sin(t * 1.6 + g.phase) * 0.22, Math.sin(a) * 1.7);
      g.sprite.material.opacity = 0.28 + Math.abs(Math.sin(t * 2 + g.phase)) * 0.34;
    }
  }
}

/* ================================================================== */
/*  2. LAKE — skip stones                                             */
/* ================================================================== */

export class SkipStones {
  constructor(scene, x, z) {
    this.x = x;
    this.z = z;
    this.baseY = terrainHeight(x, z);
    this.radius = 5;
    this.stones = [];
    this.ripples = [];
    this.score = 0;
    this.best = 0;
    this.cooldown = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, this.baseY, z);
    scene.add(this.group);

    // a little stone pile on the shore
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const st = new THREE.DodecahedronGeometry(0.14 + (i % 3) * 0.05, 0);
      st.scale(1, 0.55, 1);
      st.translate(Math.cos(a) * 0.42, 0.06 + (i % 2) * 0.1, Math.sin(a) * 0.42);
      parts.push(tint(st, 0x8a8a99));
    }
    this.pile = new THREE.Mesh(mergeGeometries(parts, false), propMaterialSmooth);
    this.pile.castShadow = true;
    this.group.add(this.pile);

    // ripple ring pool
    for (let i = 0; i < 8; i++) {
      const geo = new THREE.RingGeometry(0.25, 0.34, 22);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd8f4ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.y = 0.06;
      ring.visible = false;
      this.group.add(ring);
      this.ripples.push({ mesh: ring, life: 0 });
    }
  }

  /** Throw a stone. Returns the number of skips it will make. */
  throwStone(dirX = 0, dirZ = 1) {
    if (this.cooldown > 0) return null;
    this.cooldown = 0.7;
    const skips = 2 + Math.floor(Math.random() * 5);

    const geo = new THREE.DodecahedronGeometry(0.13, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x9a9aa8, roughness: 0.8 }));
    mesh.castShadow = true;
    this.group.add(mesh);

    this.stones.push({
      mesh,
      tx: dirX,
      tz: dirZ,
      t: 0,
      skips,
      done: 0,
      nextHop: 0,
      lastY: 0,
      hopHeights: Array.from({ length: skips }, () => 0.5 + Math.random() * 0.7),
    });
    return skips;
  }

  isNear(x, z) {
    return Math.hypot(x - this.x, z - this.z) < this.radius;
  }

  update(dt, t) {
    this.cooldown = Math.max(0, this.cooldown - dt);

    // stones skip across the water
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const s = this.stones[i];
      s.t += dt;
      const speed = 5.2;
      const dist = s.t * speed;
      // each skip covers 1.6 units; between hops the stone dips
      const hop = dist / 1.6;
      s.mesh.position.set(s.tx * dist, 0, s.tz * dist);
      const frac = hop % 1;
      const height = Math.sin(frac * Math.PI) * (s.hopHeights[Math.min(s.hopHeights.length - 1, Math.floor(hop))] || 0.5);
      s.mesh.position.y = 0.08 + Math.max(0, height);
      s.mesh.rotation.x += dt * 7;
      s.mesh.rotation.z += dt * 5;

      // splash + ripple on each touch-down
      if (Math.floor(hop) > s.done) {
        s.done++;
        this._rippleAt(s.mesh.position.x, s.mesh.position.z);
        if (s.done >= s.skips) {
          this.group.remove(s.mesh);
          s.mesh.geometry.dispose();
          s.mesh.material.dispose();
          this.stones.splice(i, 1);
        }
      }
      if (s.t > 7) {
        this.group.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.stones.splice(i, 1);
      }
    }

    // ripples expand
    for (const r of this.ripples) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const k = 1 - r.life / 0.9;
      r.mesh.scale.setScalar(0.6 + k * 3.4);
      r.mesh.material.opacity = Math.max(0, (1 - k) * 0.55);
      if (r.life <= 0) r.mesh.visible = false;
    }
  }

  _rippleAt(x, z) {
    const r = this.ripples.find((v) => v.life <= 0);
    if (!r) return;
    r.mesh.position.set(x, 0.06, z);
    r.mesh.scale.setScalar(0.6);
    r.mesh.material.opacity = 0.55;
    r.mesh.visible = true;
    r.life = 0.9;
  }
}

/* ================================================================== */
/*  3. HILL — falling stars to catch                                  */
/* ================================================================== */

export class StarCatch {
  constructor(scene, x, z) {
    this.x = x;
    this.z = z;
    this.baseY = terrainHeight(x, z);
    this.radius = 9;
    this.stars = [];
    this.spawnTimer = 0.6;
    this.caught = 0;
    this.missed = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    scene.add(this.group);

    // a stone ring to mark the arena
    const parts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 8.2;
      const st = new THREE.DodecahedronGeometry(0.3 + (i % 3) * 0.09, 0);
      st.scale(1, 0.7, 1);
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      st.translate(px, terrainHeight(x + px, z + pz) - this.baseY + 0.1, pz);
      parts.push(tint(st, 0xffe9a8));
    }
    this.ring = new THREE.Mesh(mergeGeometries(parts, false), propMaterialSmooth);
    this.ring.receiveShadow = true;
    this.group.add(this.ring);
  }

  isNear(x, z) {
    return Math.hypot(x - this.x, z - this.z) < this.radius;
  }

  update(dt, t) {
    // spawn
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.stars.length < 6) {
      this.spawnTimer = 1.1 + Math.random() * 0.9;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 7;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      const groundY = terrainHeight(this.x + px, this.z + pz) - this.baseY;

      const geo = new THREE.IcosahedronGeometry(0.34, 0);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: 0xffe066, emissive: 0xffb703, emissiveIntensity: 1.8, roughness: 0.35,
      }));
      mesh.position.set(px, 11, pz);
      this.group.add(mesh);
      const glow = makeGlowSprite(0xffe066, 1.9, 0.75);
      this.group.add(glow);

      this.stars.push({ mesh, glow, x: px, z: pz, groundY, vy: -3.2 - Math.random() * 1.6, rot: 0 });
    }

    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.mesh.position.y += s.vy * dt;
      s.rot += dt * 3.4;
      s.mesh.rotation.set(s.rot, s.rot * 0.7, 0);
      s.glow.position.set(s.mesh.position.x, s.mesh.position.y + 0.35, s.mesh.position.z);
      s.glow.material.opacity = 0.55 + Math.sin(t * 6 + i) * 0.2;

      if (s.mesh.position.y < s.groundY + 0.4) {
        // gone: missed
        this.missed++;
        this._remove(i);
      }
    }
  }

  /** Called by the game each frame with the player's world position. */
  tryCatch(px, py, pz) {
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      const wx = this.x + s.mesh.position.x;
      const wz = this.z + s.mesh.position.z;
      const wy = s.mesh.position.y + this.baseY;
      if (Math.hypot(wx - px, wz - pz) < 1.6 && Math.abs(wy - (py + 0.9)) < 1.9) {
        this.caught++;
        const at = new THREE.Vector3(wx, wy, wz);
        this._remove(i);
        return at;    // caller does the effects
      }
    }
    return null;
  }

  _remove(i) {
    const s = this.stars[i];
    this.group.remove(s.mesh);
    this.group.remove(s.glow);
    s.mesh.geometry.dispose();
    s.mesh.material.dispose();
    s.glow.material.dispose();
    this.stars.splice(i, 1);
  }

  get active() {
    return this.stars.length;
  }
}

/* ================================================================== */
/*  4. BEACH — dig for shells                                         */
/* ================================================================== */

const BEACH_TREASURES = [
  { emoji: '🐚', color: 0xffd6a5, name: 'صدف صورتی' },
  { emoji: '⭐', color: 0xffe066, name: 'ستارهٔ دریایی' },
  { emoji: '🦀', color: 0xff6b6b, name: 'خرچنگ کوچک' },
  { emoji: '💎', color: 0x7fdbff, name: 'کریستال آبی' },
];

export class DigSite {
  constructor(scene, x, z) {
    this.x = x;
    this.z = z;
    this.baseY = terrainHeight(x, z);
    this.radius = 6;
    this.spots = [];
    this.dug = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    scene.add(this.group);

    // 5 diggable mounds
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const r = 2.4 + (i % 2) * 1.8;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      const gy = terrainHeight(x + px, z + pz) - this.baseY;

      const mound = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xf5e3c8, roughness: 0.95 })
      );
      mound.scale.set(1, 0.55, 1);
      mound.position.set(px, gy + 0.03, pz);
      mound.castShadow = true;
      mound.receiveShadow = true;
      this.group.add(mound);

      const glow = makeGlowSprite(0xffe9b0, 1.2, 0.0);
      glow.position.set(px, gy + 0.3, pz);
      this.group.add(glow);

      this.spots.push({ mesh: mound, glow, x: px, z: pz, gy, dug: false, respawn: 0, index: i });
    }
  }

  isNear(x, z) {
    return Math.hypot(x - this.x, z - this.z) < this.radius;
  }

  /** Nearest un-dug mound to a world position, or null. */
  nearestSpot(wx, wz) {
    let best = null;
    let bestD = 2.4;
    for (const s of this.spots) {
      if (s.dug) continue;
      const d = Math.hypot(this.x + s.x - wx, this.z + s.z - wz);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  /** Dig a mound. Returns a treasure descriptor or null. */
  dig(spot) {
    if (!spot || spot.dug) return null;
    spot.dug = true;
    spot.respawn = 9;
    this.dug++;
    spot.mesh.visible = false;
    spot.glow.material.opacity = 0;
    const treasure = BEACH_TREASURES[Math.floor(Math.random() * BEACH_TREASURES.length)];
    return { ...treasure, world: new THREE.Vector3(this.x + spot.x, this.baseY + spot.gy + 0.3, this.z + spot.z) };
  }

  update(dt, t) {
    for (const s of this.spots) {
      if (s.dug) {
        s.respawn -= dt;
        if (s.respawn <= 0) {
          s.dug = false;
          s.mesh.visible = true;
          s.mesh.scale.set(1, 0.55, 1);
        }
      } else {
        // mounds shimmer so you know they are diggable
        s.mesh.scale.y = 0.55 + Math.sin(t * 2.4 + s.index) * 0.035;
        s.glow.material.opacity = 0.16 + Math.abs(Math.sin(t * 1.8 + s.index)) * 0.2;
      }
    }
  }
}
