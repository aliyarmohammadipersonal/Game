import * as THREE from 'three';
import { createPanda } from './models.js';
import { terrainHeight } from './terrain.js';
import { damp, angleLerp } from './noise.js';

/**
 * A wandering panda friend that strolls around the island and
 * waves when the player gets close. Purely ambient flavour.
 */
export class PandaFriend {
  constructor(scene, spawn = { x: -12, z: 12 }) {
    const { group } = createPanda();
    this.group = group;
    this.group.scale.setScalar(0.5);
    // tint it differently: swap the bow colour via a slight hue overlay
    scene.add(this.group);

    this.home = new THREE.Vector3(spawn.x, 0, spawn.z);
    this.pos = this.home.clone();
    this.pos.y = terrainHeight(spawn.x, spawn.z);
    this.target = this.pos.clone();
    this.facing = 0;
    this.timer = 0;
    this.moveSpeed = 1.1;
    this.wavePhase = 0;
    this.waveCooldown = 0;
    this.excited = false;
    this.pickNewTarget();
    this.group.position.copy(this.pos);
  }

  pickNewTarget() {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 10;
      const x = this.home.x + Math.cos(a) * r;
      const z = this.home.z + Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h > 0.5) {
        this.target.set(x, h, z);
        return;
      }
    }
    this.target.copy(this.pos);
  }

  update(dt, playerPos) {
    this.timer -= dt;
    this.waveCooldown = Math.max(0, this.waveCooldown - dt);

    const toPlayer = Math.hypot(playerPos.x - this.pos.x, playerPos.z - this.pos.z);

    // wave when the player is near
    if (toPlayer < 6 && this.waveCooldown <= 0) {
      this.wavePhase = 1.6;
      this.waveCooldown = 5;
    }
    this.wavePhase = Math.max(0, this.wavePhase - dt);

    // walk toward target slowly, pause often
    const dx = this.target.x - this.pos.x;
    const dz = this.target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.6 || this.timer < 0) {
      this.timer = 2 + Math.random() * 5;
      this.pickNewTarget();
    } else if (this.timer > 0 && dist > 0.6) {
      const nx = dx / dist;
      const nz = dz / dist;
      const speed = this.moveSpeed * (toPlayer < 4 ? 0.2 : 1);
      this.pos.x += nx * speed * dt;
      this.pos.z += nz * speed * dt;
      this.facing = angleLerp(this.facing, Math.atan2(nx, nz), Math.min(1, dt * 6));
    }

    const groundY = terrainHeight(this.pos.x, this.pos.z);
    this.pos.y = damp(this.pos.y, groundY, 12, dt);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facing;

    // bobbing / waving animation
    const t = performance.now() * 0.001;
    const bob = Math.sin(t * 4) * 0.03;
    this.group.position.y += bob;
    if (this.wavePhase > 0) {
      this.group.rotation.z = Math.sin(t * 18) * 0.18;
      this.group.scale.setScalar(0.5 * (1 + Math.sin(t * 20) * 0.03));
    } else {
      this.group.rotation.z = damp(this.group.rotation.z, 0, 8, dt);
      this.group.scale.setScalar(damp(this.group.scale.x, 0.5, 8, dt));
    }
  }
}
