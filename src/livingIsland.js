import * as THREE from 'three';
import { terrainHeight, ISLAND_RADIUS } from './terrain.js';

/* ==================================================================
   LIVING ISLAND — the two things the island was missing
   Drifting leaves, spores, winged insects and clouds already exist in
   world.js, so this module deliberately adds only what is not there:

     birds   — a V of tiny dark shapes crossing high overhead
     fish    — something moving under the lake, with a ripple where one
               breaks the surface

   Both are pooled and cheap: fixed geometry, no per-frame allocation.
   ================================================================== */

function flatMat(color, opacity = 1, doubleSide = false) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: false,
  });
}

/* ---------------------------------------------------------------- birds */
class BirdFlock {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.birds = [];
    // a wing is a thin triangle hinged at the body
    const wingGeo = new THREE.ConeGeometry(0.2, 1.3, 3);
    wingGeo.rotateZ(Math.PI / 2);
    wingGeo.translate(0.65, 0, 0);

    for (let i = 0; i < 5; i++) {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 5, 4), flatMat(0x3a3340));
      body.scale.set(1, 0.75, 1.7);
      bird.add(body);

      const left = new THREE.Mesh(wingGeo, flatMat(0x4a4250, 1, true));
      const right = new THREE.Mesh(wingGeo, flatMat(0x4a4250, 1, true));
      right.scale.x = -1;
      bird.add(left, right);
      bird.userData = { left, right, phase: i * 1.1 };
      this.birds.push(bird);
      this.group.add(bird);
    }

    this.cooldown = 4;      // first flock shows up quickly, then rarely
    this.pos = new THREE.Vector3();
    this.dir = new THREE.Vector3(1, 0, 0);
    this.life = 0;
    this.maxLife = 0;
  }

  launch() {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.pos.set(-side * (ISLAND_RADIUS + 28), 26 + Math.random() * 16, (Math.random() - 0.5) * 60);
    this.dir.set(side, 0, (Math.random() - 0.5) * 0.22).normalize();
    this.speed = 7.5 + Math.random() * 3.5;
    this.life = 0;
    this.maxLife = 60;       // long enough to cross the whole island
    this.group.visible = true;
  }

  update(dt, t) {
    if (!this.group.visible) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) this.launch();
      return;
    }

    this.life += dt;
    this.pos.addScaledVector(this.dir, this.speed * dt);
    this.pos.y += Math.sin(t * 0.6) * 2.2 * dt;
    this.group.position.copy(this.pos);

    const yaw = Math.atan2(this.dir.x, this.dir.z);
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      const rank = Math.ceil(i / 2);
      const side = i % 2 === 0 ? 1 : -1;
      b.position.set(-side * rank * 1.8, Math.sin(t * 1.6 + i) * 0.16, -rank * 1.6);
      b.rotation.y = yaw + side * 0.05 * rank;
      b.rotation.z = side * 0.12;
      const flap = Math.sin(t * 8.5 + b.userData.phase) * 0.7;
      b.userData.left.rotation.z = flap;
      b.userData.right.rotation.z = -flap;
    }

    if (this.life > this.maxLife || Math.abs(this.pos.x) > ISLAND_RADIUS + 55) {
      this.group.visible = false;
      // a flock is a moment, not wallpaper: 20-40 s between visits
      this.cooldown = 20 + Math.random() * 20;
    }
  }
}

/* ---------------------------------------------------------------- fish */
/**
 * Fish swim a slow circle under the lake and now and then arc out of the
 * water. `onJump` is where the caller can add a ripple, so the lake looks
 * disturbed even from across the island.
 */
class Fish {
  constructor(scene, center, radius, count) {
    this.center = center;
    this.radius = radius;
    this.items = [];

    const bodyGeo = new THREE.SphereGeometry(0.2, 6, 4);
    bodyGeo.scale(1, 0.65, 1.9);
    const tailGeo = new THREE.ConeGeometry(0.15, 0.3, 3);
    tailGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const c = new THREE.Color().setHSL(0.045 + Math.random() * 0.04, 0.5, 0.66);
      const bodyMat = flatMat(c);
      g.add(new THREE.Mesh(bodyGeo, bodyMat));
      const tail = new THREE.Mesh(tailGeo, bodyMat);
      tail.position.z = -0.33;
      g.add(tail);
      g.visible = false;
      scene.add(g);

      this.items.push({
        mesh: g,
        tail,
        clock: Math.random() * 10,
        nextJump: 4 + Math.random() * 12,
        angle: Math.random() * Math.PI * 2,
        jump: -1,
        radiusFactor: 0.25 + Math.random() * 0.5,
      });
    }
    this.onJump = null;
  }

  update(dt) {
    for (const f of this.items) {
      f.clock += dt;

      if (f.jump < 0) {
        // circling below the surface
        f.angle += dt * 0.45;
        const r = this.radius * f.radiusFactor * (0.7 + 0.3 * Math.sin(f.clock * 0.35));
        f.mesh.position.set(
          this.center.x + Math.cos(f.angle) * r,
          this.center.y - 0.32,
          this.center.z + Math.sin(f.angle) * r
        );
        f.mesh.rotation.set(0, -f.angle, 0);
        f.tail.rotation.y = Math.sin(f.clock * 8) * 0.45;
        f.mesh.visible = true;

        if (f.clock > f.nextJump) {
          f.jump = 0;
          this.onJump?.(f.mesh.position.clone());
        }
      } else {
        // a short arc out of the water
        f.jump += dt;
        const k = f.jump / 0.6;
        if (k >= 1) {
          f.jump = -1;
          f.clock = 0;
          f.nextJump = 6 + Math.random() * 14;
          f.mesh.visible = false;
          f.mesh.rotation.x = 0;
        } else {
          const arc = Math.sin(k * Math.PI) * 1.05;
          f.mesh.position.y = this.center.y - 0.32 + arc;
          f.mesh.rotation.x = -Math.cos(k * Math.PI) * 0.8;
        }
      }
    }
  }
}

/* ================================================================== */
export class LivingIsland {
  constructor(scene, opts = {}) {
    const lake = opts.lake || { x: 32, z: -20, y: -0.9, radius: 6 };
    this.birds = new BirdFlock(scene);
    this.fish = new Fish(scene, new THREE.Vector3(lake.x, lake.y, lake.z), lake.radius, 4);
    this.time = 0;
    this.onFishJump = null;
    this.fish.onJump = (pos) => this.onFishJump?.(pos);
  }

  update(dt) {
    // a tab returning from the background hands us a huge dt; without this
    // every bird and fish would teleport across the island in one frame
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.birds.update(dt, this.time);
    this.fish.update(dt);
  }
}
