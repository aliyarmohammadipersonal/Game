import * as THREE from 'three';
import { makeGlowSprite } from './materials.js';

/**
 * Event mini-activities — the part of every event you can actually PLAY.
 *
 *   meteor  🌠  tap the sky to make a wish -> a star streaks down and
 *               lands; walk over it to collect a wish
 *   petals  🌸  petals fall; run through them to catch them
 *   fog     🌫️  glowing mushrooms appear in the fog; find and touch them
 *   aurora  🌌  stand still under the aurora to charge a sparkle trail
 *
 * Nothing here is a full game loop: these are pickups and reactions that
 * reuse the existing particle/effects systems.
 */

const MAX_PETAL_PICKUPS = 20;
const MAX_FOG_MUSHROOMS = 8;

export class EventActivities {
  constructor(scene, deps) {
    this.scene = scene;
    // { particles, sprites, sfx } are injected so this module stays dumb
    this.deps = deps || {};
    this.active = null;       // event id
    this.petals = [];
    this.fogMushrooms = [];
    this.wishes = [];
    this.charge = 0;          // aurora charge 0..1
    this.caught = { petal: 0, wish: 0, mushroom: 0 };

    // ---- wish stars (from meteors) ----
    this.wishGroup = new THREE.Group();
    scene.add(this.wishGroup);
  }

  setActive(id) {
    this.active = id;
    // tear down leftovers
    this._clearPetals();
    this._clearFog();
    this._clearWishes();
    this.charge = 0;
    if (id === 'petals') this._spawnPetals();
    if (id === 'fog') this._spawnFog();
  }

  /* ---------------------------------------------------------------- */
  /*  METEOR: tap the sky -> a wish star falls                        */
  /* ---------------------------------------------------------------- */

  /** Call when the player taps empty sky during a meteor shower. */
  makeWish(x = 0, z = 0) {
    if (this.active !== 'meteor') return null;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfff2c8, emissive: 0xffd766, emissiveIntensity: 2.2, roughness: 0.3,
      })
    );
    star.position.set(x, 26, z);
    const glow = makeGlowSprite(0xfff2c8, 2.6, 0.8);
    glow.position.copy(star.position);
    this.wishGroup.add(star, glow);
    this.wishes.push({ star, glow, vy: -6.5, landed: false, life: 14 });

    // a bright streak behind it
    const trail = makeGlowSprite(0xffe9a8, 6.5, 0.55);
    trail.position.copy(star.position);
    trail.scale.set(1.6, 9, 1);
    this.wishGroup.add(trail);
    this.wishes[this.wishes.length - 1].trail = trail;
    return this.wishes[this.wishes.length - 1];
  }

  /* ---------------------------------------------------------------- */
  /*  PETALS: run through them                                        */
  /* ---------------------------------------------------------------- */

  _spawnPetals() {
    for (let i = 0; i < MAX_PETAL_PICKUPS; i++) {
      const sprite = makeGlowSprite(0xffc0d4, 1.1, 0.9);
      sprite.position.set((Math.random() - 0.5) * 44, 2 + Math.random() * 9, (Math.random() - 0.5) * 44);
      this.wishGroup.add(sprite);
      this.petals.push({ sprite, vy: -1.5 - Math.random() * 1.2, phase: Math.random() * 9 });
    }
  }
  _clearPetals() {
    for (const p of this.petals) { this.wishGroup.remove(p.sprite); p.sprite.material.dispose(); }
    this.petals.length = 0;
  }

  /* ---------------------------------------------------------------- */
  /*  FOG: glowing mushrooms to find                                  */
  /* ---------------------------------------------------------------- */

  _spawnFog() {
    const colors = [0x7dffd0, 0xffd93d, 0xff8fab];
    for (let i = 0; i < MAX_FOG_MUSHROOMS; i++) {
      const g = new THREE.Group();
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({
          color: colors[i % 3], emissive: colors[i % 3], emissiveIntensity: 1.4, roughness: 0.5,
        })
      );
      cap.castShadow = true;
      g.add(cap);
      const glow = makeGlowSprite(colors[i % 3], 2.4, 0.7);
      g.add(glow);
      const a = (i / MAX_FOG_MUSHROOMS) * Math.PI * 2 + 0.7;
      const r = 12 + Math.random() * 18;
      g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      this.wishGroup.add(g);
      this.fogMushrooms.push({ group: g, glow, taken: false, phase: i * 1.2 });
    }
  }
  _clearFog() {
    for (const m of this.fogMushrooms) { this.wishGroup.remove(m.group); }
    this.fogMushrooms.length = 0;
  }

  _clearWishes() {
    for (const w of this.wishes) {
      this.wishGroup.remove(w.star, w.glow);
      if (w.trail) this.wishGroup.remove(w.trail);
      w.star.geometry.dispose(); w.star.material.dispose();
      w.glow.material.dispose();
      if (w.trail) w.trail.material.dispose();
    }
    this.wishes.length = 0;
  }

  /* ---------------------------------------------------------------- */
  /*  update                                                          */
  /* ---------------------------------------------------------------- */

  /**
   * @param {number} dt
   * @param {number} t
   * @param {{x:number,y:number,z:number}} playerPos
   * @param {number} groundY  terrain height at the player
   * @returns {Array<{type:string, at:THREE.Vector3}>} things that were picked up
   */
  update(dt, t, playerPos, groundY = 0) {
    const picked = [];

    // ---- wish stars fall, land, then wait to be collected ----
    for (let i = this.wishes.length - 1; i >= 0; i--) {
      const w = this.wishes[i];
      if (!w.landed) {
        w.star.position.y += w.vy * dt;
        w.star.rotation.y += dt * 3;
        w.star.rotation.x += dt * 2;
        w.glow.position.copy(w.star.position);
        if (w.trail) {
          w.trail.position.set(w.star.position.x, w.star.position.y + 2.4, w.star.position.z);
          w.trail.material.opacity = 0.4 + Math.sin(t * 8) * 0.15;
        }
        if (w.star.position.y <= groundY + 0.6) {
          w.landed = true;
          w.star.position.y = groundY + 0.6;
          if (w.trail) { this.wishGroup.remove(w.trail); w.trail = null; }
        }
      } else {
        w.life -= dt;
        w.star.position.y = groundY + 0.6 + Math.sin(t * 2.4 + i) * 0.18;
        w.star.rotation.y += dt * 1.6;
        w.glow.position.copy(w.star.position);
        w.glow.material.opacity = 0.5 + Math.abs(Math.sin(t * 3)) * 0.3;

        // collect
        if (Math.hypot(w.star.position.x - playerPos.x, w.star.position.z - playerPos.z) < 1.7) {
          picked.push({ type: 'wish', at: w.star.position.clone() });
          this.caught.wish++;
          this.wishGroup.remove(w.star, w.glow);
          w.star.geometry.dispose(); w.star.material.dispose();
          w.glow.material.dispose();
          this.wishes.splice(i, 1);
          continue;
        }
        if (w.life <= 0) {
          this.wishGroup.remove(w.star, w.glow);
          w.star.geometry.dispose(); w.star.material.dispose();
          w.glow.material.dispose();
          this.wishes.splice(i, 1);
        }
      }
    }

    // ---- petals drift and can be caught ----
    if (this.active === 'petals') {
      for (const p of this.petals) {
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.x += Math.sin(t * 0.9 + p.phase) * dt * 1.4;
        p.sprite.position.z += Math.cos(t * 0.7 + p.phase) * dt * 1.1;
        if (p.sprite.position.y < 0.4) {
          p.sprite.position.set((Math.random() - 0.5) * 44, 11 + Math.random() * 4, (Math.random() - 0.5) * 44);
        }
        // catch radius is generous — you run through them
        if (Math.hypot(p.sprite.position.x - playerPos.x, p.sprite.position.z - playerPos.z) < 2.2
          && Math.abs(p.sprite.position.y - (playerPos.y + 1)) < 2.6) {
          picked.push({ type: 'petal', at: p.sprite.position.clone() });
          this.caught.petal++;
          p.sprite.position.set((Math.random() - 0.5) * 44, 11 + Math.random() * 4, (Math.random() - 0.5) * 44);
        }
      }
    }

    // ---- fog mushrooms glow and can be found ----
    if (this.active === 'fog') {
      for (const m of this.fogMushrooms) {
        m.group.rotation.y += dt * 0.5;
        m.group.position.y = 0.4 + Math.sin(t * 1.4 + m.phase) * 0.12;
        m.glow.material.opacity = 0.4 + Math.abs(Math.sin(t * 2 + m.phase)) * 0.4;
        if (!m.taken && Math.hypot(m.group.position.x - playerPos.x, m.group.position.z - playerPos.z) < 2.0) {
          m.taken = true;
          picked.push({ type: 'fogMushroom', at: m.group.position.clone() });
          this.caught.mushroom++;
          m.group.visible = false;
        }
      }
    }

    // ---- aurora: standing still charges a trail ----
    if (this.active === 'aurora') {
      const moving = this.deps.isMoving?.() ?? false;
      if (!moving) {
        this.charge = Math.min(1, this.charge + dt * 0.3);
        if (this.charge >= 1) {
          picked.push({ type: 'aurora', at: new THREE.Vector3(playerPos.x, playerPos.y + 1.5, playerPos.z) });
          this.charge = 0;
        }
      } else {
        this.charge = Math.max(0, this.charge - dt * 0.5);
      }
    }

    return picked;
  }
}
