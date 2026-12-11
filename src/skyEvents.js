import * as THREE from 'three';
import { makeGlowSprite } from './materials.js';

/**
 * Visual side of the world events. These are cheap GPU-friendly effects:
 * particles in a single Points cloud, a couple of coloured sprites.
 *
 * Everything is created once and toggled with .setActive() so an event
 * never allocates mid-game.
 */

const MAX_METEORS = 26;
const MAX_PETALS = 220;
const MAX_FOG = 70;
const MAX_AURORA = 5;

export class SkyEvents {
  constructor(scene) {
    this.scene = scene;
    this.active = null;      // event id
    this.t = 0;

    /* ---------------- meteors ----------------
       Real shooting stars: a bright head sprite plus a long tapered tail
       quad, both additive. They are pooled and hidden (not just parked)
       when dead, and the shower spawns them on a steady beat so the sky
       is never empty — you always SEE the shower instead of waiting for
       a hidden timer. */
    this.meteorGroup = new THREE.Group();
    this.meteorGroup.visible = false;
    scene.add(this.meteorGroup);

    this.meteorData = [];
    for (let i = 0; i < MAX_METEORS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      // bright head
      const head = makeGlowSprite(0xfffbe8, 3.4, 1);
      group.add(head);

      // the tail: a long thin glowing quad stretched along -Y
      const tailGeo = new THREE.PlaneGeometry(0.55, 1);
      tailGeo.translate(0, -0.5, 0);           // pivot at the head
      const tailMat = new THREE.MeshBasicMaterial({
        color: 0xffe9a8,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const tail = new THREE.Mesh(tailGeo, tailMat);
      group.add(tail);

      // a soft outer halo so it reads at a distance
      const halo = makeGlowSprite(0xffd98a, 7.5, 0.35);
      group.add(halo);

      this.meteorGroup.add(group);
      this.meteorData.push({
        group, head, tail, halo,
        x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0, len: 6,
      });
    }

    // a steady spawn beat, so streaks keep coming during the shower
    this.meteorTimer = 0;
    this.meteorInterval = 0.28;
    this._dir = new THREE.Vector3();

    /* ---------------- petals ---------------- */
    this.petalGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(MAX_PETALS * 3);
    this.petalData = [];
    for (let i = 0; i < MAX_PETALS; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 90;
      pPos[i * 3 + 1] = Math.random() * 22;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.petalData.push({ phase: Math.random() * 9, speed: 0.7 + Math.random() * 1.1 });
    }
    this.petalGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.petalMat = new THREE.PointsMaterial({
      color: 0xffb3c6,
      size: 0.42,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.petals = new THREE.Points(this.petalGeo, this.petalMat);
    this.petals.frustumCulled = false;
    this.petals.visible = false;
    scene.add(this.petals);

    /* ---------------- ground fog ---------------- */
    this.fogBlobs = [];
    for (let i = 0; i < MAX_FOG; i++) {
      const sprite = makeGlowSprite(0xe6eefc, 6 + Math.random() * 6, 0.18);
      sprite.position.set((Math.random() - 0.5) * 80, 0.9 + Math.random() * 1.6, (Math.random() - 0.5) * 80);
      sprite.visible = false;
      this.fogBlobs.push({ sprite, phase: Math.random() * 9, drift: (Math.random() - 0.5) * 0.5 });
      scene.add(sprite);
    }

    /* ---------------- aurora ribbons ---------------- */
    this.auroras = [];
    for (let i = 0; i < MAX_AURORA; i++) {
      const geo = new THREE.PlaneGeometry(90, 16, 24, 2);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x7dffd0 : 0xb07cff,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 24 + i * 4, -20 + i * 6);
      mesh.rotation.x = -0.35;
      mesh.visible = false;
      this.auroras.push({ mesh, phase: i * 1.4 });
      scene.add(mesh);
    }

    /* ---------------- fireflies boost (festival nights) ---------------- */
    this.glowRing = makeGlowSprite(0xfff2c8, 26, 0.0);
    this.glowRing.position.set(0, 10, 0);
    scene.add(this.glowRing);
  }

  /** @param {string|null} id  event id ('meteor'|'fog'|'petals'|'aurora') */
  setActive(id) {
    this.active = id;
    this.t = 0;
    this.meteorGroup.visible = id === 'meteor';
    this.petals.visible = id === 'petals';
    for (const b of this.fogBlobs) b.sprite.visible = id === 'fog';
    for (const a of this.auroras) a.mesh.visible = id === 'aurora';

    if (id === 'meteor') {
      this.meteorTimer = 0;        // first streak appears immediately
    }
    // always retire every streak when switching events (or switching off)
    for (const m of this.meteorData) {
      m.life = 0;
      m.maxLife = 0;
      m.group.visible = false;
      m.y = -999;
    }
  }

  /** How many meteors are currently alive (used by the 'meteor' quest). */
  get liveMeteors() {
    return this.meteorData.filter((m) => m.life > 0).length;
  }

  update(dt, time, camPos = null) {
    this.t += dt;

    if (this.active === 'meteor') {
      // spawn on a beat (never more than the pool)
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = this.meteorInterval * (0.6 + Math.random() * 0.8);
        const free = this.meteorData.find((m) => m.life <= 0);
        if (free) {
          // start high above and off to one side so the streak crosses the view
          const side = Math.random() < 0.5 ? -1 : 1;
          free.x = side * (18 + Math.random() * 34);
          free.y = 30 + Math.random() * 16;
          free.z = (Math.random() - 0.5) * 60;
          // travel down and across, toward the island centre
          const speed = 26 + Math.random() * 16;
          const dirX = -side * (0.35 + Math.random() * 0.35);
          const dirZ = (Math.random() - 0.5) * 0.5;
          const norm = Math.hypot(dirX, -1, dirZ);
          free.vx = (dirX / norm) * speed;
          free.vy = (-1 / norm) * speed;
          free.vz = (dirZ / norm) * speed;
          free.maxLife = 1.1 + Math.random() * 0.9;
          free.life = free.maxLife;
          free.len = 5 + Math.random() * 9;      // tail length in world units
          free.group.visible = true;
          const scale = 0.75 + Math.random() * 0.7;
          free.head.scale.setScalar(2.6 * scale);
          free.halo.scale.setScalar(6.0 * scale);
          this.spawned = (this.spawned || 0) + 1;
          this.onMeteor?.(free);
        }
      }

      // move every live star, and hide the dead ones properly
      for (const m of this.meteorData) {
        if (m.life <= 0) {
          if (m.group.visible) m.group.visible = false;
          continue;
        }
        m.life -= dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.z += m.vz * dt;
        m.group.position.set(m.x, m.y, m.z);

        // orient the tail along the direction of travel
        this._dir.set(m.vx, m.vy, m.vz).normalize();
        // point the quad's -Y at the travel direction
        m.group.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, -1, 0),
          this._dir.clone().negate()
        );
        // stretch the tail: longer + thinner as it burns
        const burn = 1 - m.life / m.maxLife;        // 0 -> 1
        m.tail.scale.set(1 - burn * 0.45, m.len * (0.7 + burn * 0.6), 1);
        m.tail.material.opacity = 0.85 * (1 - burn * 0.5);

        // fade out at the very end of its life, or once it hits the horizon
        const fade = Math.min(1, m.life * 3);
        m.head.material.opacity = 0.95 * fade;
        m.halo.material.opacity = 0.34 * fade;
        if (m.y < 6) m.life = 0;
        if (m.life <= 0) {
          m.group.visible = false;
          // park dead streaks so their coordinates can never drift away
          m.x = 0; m.y = -999; m.z = 0;
          m.vx = 0; m.vy = 0; m.vz = 0;
        }
      }
    }

    if (this.active === 'petals') {
      const pos = this.petalGeo.attributes.position.array;
      for (let i = 0; i < MAX_PETALS; i++) {
        const pd = this.petalData[i];
        pos[i * 3 + 1] -= dt * pd.speed * 1.6;
        pos[i * 3] += Math.sin(time * 0.8 + pd.phase) * dt * 0.9;
        pos[i * 3 + 2] += Math.cos(time * 0.6 + pd.phase) * dt * 0.7;
        if (pos[i * 3 + 1] < 0.6) {
          pos[i * 3 + 1] = 20 + Math.random() * 8;
          pos[i * 3] = (Math.random() - 0.5) * 90;
          pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
        }
      }
      this.petalGeo.attributes.position.needsUpdate = true;
    }

    if (this.active === 'fog') {
      for (const b of this.fogBlobs) {
        b.sprite.position.x += b.drift * dt;
        if (b.sprite.position.x > 44) b.sprite.position.x = -44;
        if (b.sprite.position.x < -44) b.sprite.position.x = 44;
        b.sprite.material.opacity = 0.14 + Math.sin(time * 0.7 + b.phase) * 0.06;
      }
    }

    if (this.active === 'aurora') {
      for (const a of this.auroras) {
        const u = a.mesh.geometry.attributes.position;
        for (let i = 0; i < u.count; i++) {
          const x = u.getX(i);
          // gentle wave: only adjust y so the ribbon undulates
          if (i % 26 === 0 || true) {
            const y = u.getY(i);
            u.setY(i, y * 0.001 + Math.sin(x * 0.08 + time * 0.9 + a.phase) * 0.0);
          }
        }
        a.mesh.material.opacity = 0.1 + Math.abs(Math.sin(time * 0.45 + a.phase)) * 0.14;
        a.mesh.rotation.z = Math.sin(time * 0.22 + a.phase) * 0.16;
        a.mesh.position.x = Math.sin(time * 0.13 + a.phase) * 10;
      }
    }
  }

  dispose() {
    this.scene.remove(this.meteorGroup, this.petals, this.glowRing);
    for (const b of this.fogBlobs) this.scene.remove(b.sprite);
    for (const a of this.auroras) this.scene.remove(a.mesh);
  }
}
