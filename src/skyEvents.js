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

    /* ---------------- meteors ---------------- */
    this.meteorGeo = new THREE.BufferGeometry();
    const mPos = new Float32Array(MAX_METEORS * 3);
    const mAlpha = new Float32Array(MAX_METEORS);
    this.meteorGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    this.meteorGeo.setAttribute('alpha', new THREE.BufferAttribute(mAlpha, 1));
    this.meteorData = [];
    for (let i = 0; i < MAX_METEORS; i++) {
      this.meteorData.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0 });
    }
    const meteorMat = new THREE.PointsMaterial({
      color: 0xfff2c8,
      size: 0.55,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.meteors = new THREE.Points(this.meteorGeo, meteorMat);
    this.meteors.frustumCulled = false;
    this.meteors.visible = false;
    scene.add(this.meteors);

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
    this.meteors.visible = id === 'meteor';
    this.petals.visible = id === 'petals';
    for (const b of this.fogBlobs) b.sprite.visible = id === 'fog';
    for (const a of this.auroras) a.mesh.visible = id === 'aurora';

    if (id === 'meteor') {
      for (const m of this.meteorData) { m.life = 0; m.maxLife = 0; }
    }
  }

  /** How many meteors are currently alive (used by the 'meteor' quest). */
  get liveMeteors() {
    return this.meteorData.filter((m) => m.life > 0).length;
  }

  update(dt, time, camPos = null) {
    this.t += dt;

    if (this.active === 'meteor') {
      // spawn a few meteors, streak them across the sky
      for (let i = 0; i < this.meteorData.length; i++) {
        const m = this.meteorData[i];
        if (m.life <= 0 && Math.random() < dt * 1.4) {
          m.x = (Math.random() - 0.5) * 90;
          m.y = 26 + Math.random() * 14;
          m.z = (Math.random() - 0.5) * 90;
          const speed = 14 + Math.random() * 10;
          const dir = Math.random() * Math.PI * 2;
          m.vx = Math.cos(dir) * speed * 0.5;
          m.vy = -speed;
          m.vz = Math.sin(dir) * speed * 0.5;
          m.maxLife = 0.9 + Math.random() * 0.9;
          m.life = m.maxLife;
          this.spawned = (this.spawned || 0) + 1;
          this.onMeteor?.(m);
        }
        if (m.life > 0) {
          m.life -= dt;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          m.z += m.vz * dt;
        }
      }
      const pos = this.meteorGeo.attributes.position.array;
      for (let i = 0; i < MAX_METEORS; i++) {
        const m = this.meteorData[i];
        pos[i * 3] = m.x;
        pos[i * 3 + 1] = m.y;
        pos[i * 3 + 2] = m.z;
      }
      this.meteorGeo.attributes.position.needsUpdate = true;
      // fade the cloud as a whole so dead meteors don't linger
      this.meteors.material.opacity = 0.95;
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
    this.scene.remove(this.meteors, this.petals, this.glowRing);
    for (const b of this.fogBlobs) this.scene.remove(b.sprite);
    for (const a of this.auroras) this.scene.remove(a.mesh);
  }
}
