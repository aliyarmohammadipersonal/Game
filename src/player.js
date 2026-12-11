import * as THREE from 'three';
import { createPanda } from './models.js';
import { terrainHeight, isWalkable } from './terrain.js';
import { clamp, damp, angleLerp } from './noise.js';
import { SFX } from './audio.js';

const WALK_SPEED = 4.2;
const SPRINT_SPEED = 7.4;
const GRAVITY = 22;
const JUMP_V = 8.2;

export class Player {
  constructor(scene) {
    const panda = createPanda();
    this.group = panda.group;
    this.armPivots = panda.armPivots;
    this.buddy = panda.buddy;
    this.pandaModel = panda;
    this.group.scale.setScalar(0.62);
    scene.add(this.group);

    this.pos = new THREE.Vector3(0, 0, 18);
    this.vel = new THREE.Vector3();
    this.facing = Math.PI;
    this.onGround = true;
    this.jumpTimer = 0;
    this.walkPhase = 0;
    this.stepAccum = 0;
    this.speedFactor = 0;
    this.bob = 0;
    this.landSquash = 0;
    this.isSitting = false;
    this.sitting = 0;
  }

  get position() {
    return this.pos;
  }

  update(dt, input, cameraYaw, opts = {}) {
    const move = input.readMove();
    const sprint = !!input.sprint;
    const speed = (sprint ? SPRINT_SPEED : WALK_SPEED) * (this.isSitting ? 0.45 : 1);

    // Convert joystick input to world direction, in the camera's ground basis.
    //   camera forward (look direction) = (sin yaw, 0, cos yaw)
    //   camera screen-right             = cross(forward, up) = (-cos yaw, 0, sin yaw)
    // Getting this sign wrong mirror-swaps left/right — hence the old bug.
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    let wx = move.y * sin - move.x * cos;
    let wz = move.y * cos + move.x * sin;
    const mag = Math.hypot(wx, wz);
    if (mag > 1) {
      wx /= mag;
      wz /= mag;
    }

    const airControl = this.onGround ? 1 : 0.75;
    const targetVx = wx * speed;
    const targetVz = wz * speed;
    this.vel.x = damp(this.vel.x, targetVx, this.onGround ? 12 : 4.5, dt);
    this.vel.z = damp(this.vel.z, targetVz, this.onGround ? 12 : 4.5, dt);
    this.vel.x *= airControl > 1 ? 1 : 1;
    this.vel.y -= GRAVITY * dt;

    // jump
    if (input.consumeJump() && this.onGround) {
      this.vel.y = JUMP_V;
      this.onGround = false;
      this.jumpTimer = 0.25;
      SFX.jump();
    }

    const nextX = this.pos.x + this.vel.x * dt;
    const nextZ = this.pos.z + this.vel.z * dt;

    // Try full move, then axis-separated sliding.
    // Water limit: panda can paddle a little but never dive under.
    const WATER_LIMIT = -0.55;
    const tryMove = (nx, nz) => isWalkable(nx, nz) && terrainHeight(nx, nz) > WATER_LIMIT;
    if (tryMove(nextX, nextZ)) {
      this.pos.x = nextX;
      this.pos.z = nextZ;
    } else if (tryMove(nextX, this.pos.z)) {
      this.pos.x = nextX;
      this.vel.z *= 0.5;
    } else if (tryMove(this.pos.x, nextZ)) {
      this.pos.z = nextZ;
      this.vel.x *= 0.5;
    } else {
      this.vel.x *= 0.3;
      this.vel.z *= 0.3;
    }

    // ground (never let the panda sink under the water line)
    const groundY = Math.max(terrainHeight(this.pos.x, this.pos.z), -0.35);
    this.pos.y += this.vel.y * dt;

    if (this.pos.y <= groundY) {
      if (!this.onGround && this.vel.y < -3) {
        this.landSquash = 1;
        if (this.vel.y < -7) SFX.land();
      }
      this.pos.y = groundY;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // facing
    const speed2D = Math.hypot(this.vel.x, this.vel.z);
    if (speed2D > 0.4) {
      const targetFacing = Math.atan2(this.vel.x, this.vel.z);
      this.facing = angleLerp(this.facing, targetFacing, Math.min(1, dt * 10));
    }

    // animation
    this.speedFactor = damp(this.speedFactor, Math.min(speed2D / WALK_SPEED, 1.4), 8, dt);
    this.walkPhase += dt * speed2D * 2.2;
    const swing = Math.sin(this.walkPhase) * 0.5 * this.speedFactor;
    this.armPivots[0].rotation.x = swing * (this.isSitting ? 0.2 : 1);
    this.armPivots[1].rotation.x = -swing * (this.isSitting ? 0.2 : 1);

    this.landSquash = Math.max(0, this.landSquash - dt * 4);
    const squash = this.landSquash * 0.18;
    const stretch = !this.onGround ? clamp(this.vel.y * 0.02, -0.12, 0.16) : 0;
    this.group.scale.set(
      0.62 * (1 + squash - stretch * 0.5),
      0.62 * (1 - squash + stretch),
      0.62 * (1 + squash - stretch * 0.5)
    );

    // body bob
    this.bob = Math.sin(this.walkPhase * 2) * 0.045 * this.speedFactor;
    const idleBob = Math.sin(performance.now() * 0.002) * 0.02;

    this.group.position.set(this.pos.x, this.pos.y + this.bob + idleBob, this.pos.z);
    this.group.rotation.y = this.facing;

    // little buddy bounce
    if (this.buddy) {
      this.buddy.position.y = 0.62 + Math.sin(this.walkPhase * 2 + 1) * 0.04;
      this.buddy.rotation.z = Math.sin(this.walkPhase * 2) * 0.12;
    }

    // footsteps
    if (this.onGround && speed2D > 1.2) {
      this.stepAccum += dt * speed2D;
      if (this.stepAccum > 1.8) {
        this.stepAccum = 0;
        SFX.step();
      }
    }

    // sit pose blend
    const targetSit = this.isSitting ? 1 : 0;
    this.sitting = damp(this.sitting, targetSit, 6, dt);
  }

  distanceTo(x, z) {
    return Math.hypot(this.pos.x - x, this.pos.z - z);
  }

  /** Sneezes/waves when the player taps the panda. */
  playTapReaction() {
    this.landSquash = 0.6;
  }
}
