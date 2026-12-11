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
    this.legPivots = panda.legPivots || [];
    this.headPivot = panda.headPivot || null;
    this.eyeLidL = panda.eyeLidL || null;
    this.eyeLidR = panda.eyeLidR || null;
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

    // animation extras
    this.blinkTimer = 2 + Math.random() * 3;
    this.blinkT = 0;
    this.earTwitch = 0;
    this.spinTimer = 0;      // celebratory spin
    this.happyHop = 0;
    this.leanX = 0;
    this.leanZ = 0;
    this.prevSpeed = 0;
    this.squashVel = 0;
  }

  get position() {
    return this.pos;
  }

  /** Trigger a celebratory spin + hop (used on collect / birthday moments). */
  celebrate() {
    this.spinTimer = 1.05;
    this.happyHop = 1;
  }

  /** Little jump of excitement without leaving the ground much. */
  hop() {
    if (this.onGround) {
      this.vel.y = 5.4;
      this.onGround = false;
      SFX.jump();
      this.jumpCount = (this.jumpCount || 0) + 1;
    }
  }

  update(dt, input, cameraYaw, opts = {}) {
    const move = input.readMove();
    const sprint = !!input.sprint;
    const speed = (sprint ? SPRINT_SPEED : WALK_SPEED) * (this.isSitting ? 0.45 : 1);

    // --- input → world, in the camera's ground basis ---
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    let wx = move.y * sin - move.x * cos;
    let wz = move.y * cos + move.x * sin;
    const mag = Math.hypot(wx, wz);
    if (mag > 1) {
      wx /= mag;
      wz /= mag;
    }

    const accel = this.onGround ? 11 : 4.5;
    this.vel.x = damp(this.vel.x, wx * speed, accel, dt);
    this.vel.z = damp(this.vel.z, wz * speed, accel, dt);
    this.vel.y -= GRAVITY * dt;

    // --- jump (with coyote time so it feels forgiving) ---
    this.coyote = this.onGround ? 0.12 : Math.max(0, (this.coyote || 0) - dt);
    if (input.consumeJump() && this.coyote > 0) {
      this.vel.y = JUMP_V;
      this.onGround = false;
      this.coyote = 0;
      this.jumpTimer = 0.25;
      this.squashVel = -6;   // stretch on take-off
      SFX.jump();
      this.jumpCount = (this.jumpCount || 0) + 1;   // read by the event system
    }

    // --- horizontal collision with slope sliding ---
    const WATER_LIMIT = -0.55;
    const tryMove = (nx, nz) => isWalkable(nx, nz) && terrainHeight(nx, nz) > WATER_LIMIT;
    const nextX = this.pos.x + this.vel.x * dt;
    const nextZ = this.pos.z + this.vel.z * dt;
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

    // --- ground ---
    const groundY = Math.max(terrainHeight(this.pos.x, this.pos.z), -0.35);
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= groundY) {
      if (!this.onGround && this.vel.y < -2) {
        this.landSquash = clamp(-this.vel.y / 12, 0.25, 1);
        this.squashVel = this.landSquash * 8;
        if (this.vel.y < -7) SFX.land();
      }
      this.pos.y = groundY;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // --- facing: turn toward travel direction ---
    const speed2D = Math.hypot(this.vel.x, this.vel.z);
    if (speed2D > 0.35) {
      const targetFacing = Math.atan2(this.vel.x, this.vel.z);
      this.facing = angleLerp(this.facing, targetFacing, Math.min(1, dt * 11));
    }

    // --- walk cycle ---
    this.speedFactor = damp(this.speedFactor, Math.min(speed2D / WALK_SPEED, 1.4), 9, dt);
    this.walkPhase += dt * (3.4 + speed2D * 1.7);

    const swing = Math.sin(this.walkPhase);
    const swing2 = Math.sin(this.walkPhase + Math.PI);
    const amp = 0.85 * this.speedFactor;

    // arms counter-swing the legs
    if (this.armPivots[0]) this.armPivots[0].rotation.x = swing2 * amp * 0.7;
    if (this.armPivots[1]) this.armPivots[1].rotation.x = swing * amp * 0.7;
    // legs
    if (this.legPivots[0]) this.legPivots[0].rotation.x = swing * amp;
    if (this.legPivots[1]) this.legPivots[1].rotation.x = swing2 * amp;

    // in the air: tuck the legs, spread the arms
    if (!this.onGround) {
      const rise = clamp(this.vel.y / JUMP_V, -1, 1);
      const tuck = 0.55;
      if (this.legPivots[0]) this.legPivots[0].rotation.x = damp(this.legPivots[0].rotation.x, tuck, 9, dt);
      if (this.legPivots[1]) this.legPivots[1].rotation.x = damp(this.legPivots[1].rotation.x, tuck * 0.8, 9, dt);
      if (this.armPivots[0]) this.armPivots[0].rotation.z = damp(this.armPivots[0].rotation.z, -0.9, 8, dt);
      if (this.armPivots[1]) this.armPivots[1].rotation.z = damp(this.armPivots[1].rotation.z, 0.9, 8, dt);
      // slight forward lean on the way up, back on the way down
      this.leanX = damp(this.leanX, -rise * 0.2, 6, dt);
    } else {
      if (this.armPivots[0]) this.armPivots[0].rotation.z = damp(this.armPivots[0].rotation.z, 0, 8, dt);
      if (this.armPivots[1]) this.armPivots[1].rotation.z = damp(this.armPivots[1].rotation.z, 0, 8, dt);
      this.leanX = damp(this.leanX, 0, 6, dt);
    }

    // side lean when turning
    const turnRate = (speed2D - this.prevSpeed) / Math.max(dt, 0.001);
    this.prevSpeed = speed2D;
    this.leanZ = damp(this.leanZ, clamp(-turnRate * 0.02, -0.25, 0.25), 5, dt);

    // --- squash & stretch spring ---
    this.squashVel += (-this.landSquash * 90 - this.squashVel * 12) * dt;
    this.landSquash += this.squashVel * dt * 0.02;
    if (Math.abs(this.landSquash) < 0.002) this.landSquash = 0;

    const airStretch = this.onGround ? 0 : clamp(this.vel.y * 0.018, -0.14, 0.2);
    const sq = this.landSquash;
    const sx = 1 + sq * -0.22 - airStretch * 0.4;
    const sy = 1 + sq * 0.24 + airStretch;

    // --- celebrity spin ---
    let spinExtra = 0;
    if (this.spinTimer > 0) {
      this.spinTimer -= dt;
      const t = 1 - this.spinTimer / 1.05;          // 0 → 1
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      spinExtra = eased * Math.PI * 2;               // one full turn
    }

    // --- head look-at: slightly toward the camera when idle ---
    if (this.headPivot) {
      const idleLook = this.speedFactor < 0.15 ? Math.sin(performance.now() * 0.0006) * 0.18 : 0;
      this.headPivot.rotation.y = damp(this.headPivot.rotation.y, idleLook, 4, dt);
      this.headPivot.rotation.x = damp(this.headPivot.rotation.x, this.leanX * 0.5, 5, dt);
    }

    // --- blink ---
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkT = 0.14;
      this.blinkTimer = 2.4 + Math.random() * 4;
    }
    if (this.blinkT > 0) this.blinkT -= dt;
    const lidY = this.blinkT > 0 ? 0.06 : 1;
    if (this.eyeLidL) this.eyeLidL.scale.y = damp(this.eyeLidL.scale.y, lidY, 30, dt);
    if (this.eyeLidR) this.eyeLidR.scale.y = damp(this.eyeLidR.scale.y, lidY, 30, dt);

    // --- ear twitch ---
    this.earTwitch = Math.max(0, this.earTwitch - dt);
    if (Math.random() < dt * 0.25) this.earTwitch = 0.25;

    // --- vertical bob & idle breathing ---
    const walkBob = Math.abs(Math.sin(this.walkPhase)) * 0.055 * this.speedFactor;
    const idleBreath = Math.sin(performance.now() * 0.0022) * 0.014 * (1 - this.speedFactor);
    this.bob = walkBob + idleBreath;

    this.group.position.set(this.pos.x, this.pos.y + this.bob, this.pos.z);
    this.group.rotation.y = this.facing + spinExtra;
    this.group.rotation.x = this.leanX;
    this.group.rotation.z = this.leanZ;
    this.group.scale.set(0.62 * sx, 0.62 * sy, 0.62 * sx);

    // --- backpack buddy reacts to movement ---
    if (this.buddy) {
      this.buddy.position.y = 0.62 + Math.sin(this.walkPhase * 2 + 1) * 0.05 * this.speedFactor;
      this.buddy.rotation.z = Math.sin(this.walkPhase * 2) * 0.18 * this.speedFactor;
      this.buddy.rotation.x = -this.leanX * 0.8;
    }

    // --- footsteps ---
    if (this.onGround && speed2D > 1.2) {
      this.stepAccum += dt * speed2D;
      if (this.stepAccum > 1.6) {
        this.stepAccum = 0;
        SFX.step();
      }
    }

    // sit easing
    this.sitting = damp(this.sitting, this.isSitting ? 1 : 0, 6, dt);
  }

  distanceTo(x, z) {
    return Math.hypot(this.pos.x - x, this.pos.z - z);
  }

  playTapReaction() {
    this.landSquash = 0.6;
    this.squashVel = 6;
    this.celebrate();
  }
}
