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
    // Auto-follow used to rotate the camera behind the panda while walking.
    // Walking backwards made it whip 180°, which felt like inverted controls.
    // The camera now stays exactly where the player leaves it.
    this.autoFollow = false;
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

    // No auto-rotation at all. The camera stays exactly where the player
    // leaves it — that is the only way "up" always means "forward" and
    // "down" always means "back toward the screen", from any angle.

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
