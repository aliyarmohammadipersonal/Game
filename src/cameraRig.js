import * as THREE from 'three';
import { terrainHeight } from './terrain.js';
import { clamp, damp } from './noise.js';

/**
 * Third-person orbit camera:
 * - drag to orbit
 * - follows the player smoothly
 * - never dips below terrain
 */
export class CameraRig {
  constructor(camera, target) {
    this.camera = camera;
    this.target = target; // THREE.Vector3 (player pos)
    this.yaw = Math.PI;
    this.pitch = 0.34;
    this.distance = 8.5;
    this.desiredDistance = 8.5;
    this.minPitch = -0.15;
    this.maxPitch = 1.15;
    this.minDistance = 4;
    this.maxDistance = 16;
    this.lookAt = new THREE.Vector3();
    this.currentPos = new THREE.Vector3();
    this.firstFrame = true;
    this.orbitTimeout = 0;
    this.autoFollow = true;
  }

  update(dt, input, playerVelocity) {
    const look = input.consumeLook();
    if (Math.abs(look.x) + Math.abs(look.y) > 0) {
      this.yaw -= look.x * 0.0055;
      this.pitch = clamp(this.pitch + look.y * 0.004, this.minPitch, this.maxPitch);
      this.orbitTimeout = 2.5;
    }
    const zoom = input.consumeZoom();
    if (zoom) {
      this.desiredDistance = clamp(this.desiredDistance + zoom * 0.8, this.minDistance, this.maxDistance);
    }
    this.orbitTimeout = Math.max(0, this.orbitTimeout - dt);
    this.distance = damp(this.distance, this.desiredDistance, 6, dt);

    // keyboard orbit with Q/E
    if (input.keys.has('q')) this.yaw += dt * 1.6;
    if (input.keys.has('e')) this.yaw -= dt * 1.6;

    // shift camera behind movement when moving (gentle auto-align)
    if (this.autoFollow && this.orbitTimeout <= 0) {
      const vx = playerVelocity.x;
      const vz = playerVelocity.z;
      const sp = Math.hypot(vx, vz);
      if (sp > 1.5) {
        const moveYaw = Math.atan2(vx, vz);
        // camera yaw should match the movement heading (camera looks along +forward)
        let diff = ((moveYaw - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        this.yaw += diff * Math.min(1, dt * 0.9);
      }
    }

    const focusY = this.target.y + 1.35;
    const focus = new THREE.Vector3(this.target.x, focusY, this.target.z);

    const cp = Math.cos(this.pitch);
    // camera sits BEHIND the player: focus - forward * distance
    // forward = (sin(yaw), cos(yaw)) in the XZ plane
    const offset = new THREE.Vector3(
      -Math.sin(this.yaw) * cp * this.distance,
      Math.sin(this.pitch) * this.distance + 1.1,
      -Math.cos(this.yaw) * cp * this.distance
    );

    const desired = focus.clone().add(offset);

    // keep camera above terrain
    const groundAtCam = terrainHeight(desired.x, desired.z) + 0.9;
    if (desired.y < groundAtCam) desired.y = groundAtCam;

    if (this.firstFrame) {
      this.currentPos.copy(desired);
      this.lookAt.copy(focus);
      this.firstFrame = false;
    } else {
      this.currentPos.x = damp(this.currentPos.x, desired.x, 9, dt);
      this.currentPos.y = damp(this.currentPos.y, desired.y, 9, dt);
      this.currentPos.z = damp(this.currentPos.z, desired.z, 9, dt);
      this.lookAt.x = damp(this.lookAt.x, focus.x, 12, dt);
      this.lookAt.y = damp(this.lookAt.y, focus.y, 12, dt);
      this.lookAt.z = damp(this.lookAt.z, focus.z, 12, dt);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.lookAt);
  }
}
