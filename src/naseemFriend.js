import * as THREE from 'three';
import { createNaseem } from './naseemModel.js';
import { terrainHeight } from './terrain.js';
import { damp, angleLerp } from './noise.js';

/**
 * Naseem — Elham's friend, living on the island as a chibi character.
 *
 * She hangs out near the birthday plaza, strolls a little, waves when you
 * come close, and periodically strikes a selfie pose (phone up, wink) and
 * goes "cheese!" with a little camera flash. Tap her to say hi.
 */
export class NaseemFriend {
  constructor(scene, spawn = { x: 7, z: 3 }) {
    const rig = createNaseem();
    this.rig = rig;
    this.group = rig.group;
    this.group.scale.setScalar(0.52);
    scene.add(this.group);

    this.home = new THREE.Vector3(spawn.x, 0, spawn.z);
    this.pos = this.home.clone();
    this.pos.y = terrainHeight(spawn.x, spawn.z);
    this.target = this.pos.clone();
    this.facing = Math.PI * 0.9;
    this.timer = 3;
    this.moveSpeed = 0.9;

    // animation state
    this.t = 0;
    this.phase = Math.random() * 6;
    this.walkCycle = 0;
    this.speedNow = 0;
    this.waveT = 0;          // 1.4s wave when you approach
    this.waveCooldown = 0;
    this.selfieT = 0;        // 3.2s selfie pose
    this.selfieCooldown = 4 + Math.random() * 5;
    this.blinkT = 2 + Math.random() * 3;
    this.blinkPhase = 0;
    this.happyT = 0;         // set by a tap / interaction
    this.flashT = 0;
    this.flashFired = false;

    // floating name tag above her head
    this.nameTag = makeNameTag('نسیم');
    this.nameTag.position.set(0, 3.35, 0);
    scene.add(this.nameTag);

    this.pickNewTarget();
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facing;
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.nameTag?.parent?.remove(this.nameTag);
    this.nameTag?.material?.map?.dispose();
    this.nameTag?.material?.dispose();
    this.nameTag?.geometry?.dispose();
  }

  /** World position of her head, for effects. */
  headWorld(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + 1.75, this.pos.z);
  }

  pickNewTarget() {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 4.5;
      const x = this.home.x + Math.cos(a) * r;
      const z = this.home.z + Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h > 0.3) {
        this.target.set(x, h, z);
        return;
      }
    }
    this.target.copy(this.pos);
  }

  /** She reacts when tapped: surprised little hop, hearts, big smile. */
  react() {
    this.happyT = 1.6;
    this.flashT = 1;
    this.selfieT = 0;
    this.waveT = 0;
  }

  update(dt, playerPos, camera = null) {
    if (camera) this.camera = camera;
    this.t += dt;
    this.waveCooldown = Math.max(0, this.waveCooldown - dt);
    this.selfieCooldown -= dt;
    this.happyT = Math.max(0, this.happyT - dt);
    this.flashT = Math.max(0, this.flashT - dt);

    const dPlayer = Math.hypot(playerPos.x - this.pos.x, playerPos.z - this.pos.z);

    // ---- decide what to do -------------------------------------------
    // greet passers-by
    if (dPlayer < 5.5 && this.waveCooldown <= 0 && this.selfieT <= 0 && this.happyT <= 0) {
      this.waveT = 1.5;
      this.waveCooldown = 7.5;
    }
    this.waveT = Math.max(0, this.waveT - dt);

    // periodic selfie pose
    if (this.selfieCooldown <= 0 && this.waveT <= 0 && this.happyT <= 0) {
      this.selfieT = 3.4;
      this.selfieCooldown = 10 + Math.random() * 10;
      this.flashFired = false;
    }
    if (this.selfieT > 0) this.selfieT = Math.max(0, this.selfieT - dt);

    // she stands still while waving / posing / hopping
    const posing = this.selfieT > 0 || this.waveT > 0 || this.happyT > 0;

    // ---- movement -----------------------------------------------------
    let moving = false;
    if (!posing) {
      this.timer -= dt;
      const dx = this.target.x - this.pos.x;
      const dz = this.target.z - this.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.5 || this.timer < 0) {
        this.timer = 2.5 + Math.random() * 5;
        this.pickNewTarget();
      } else {
        const nx = dx / dist;
        const nz = dz / dist;
        const spd = this.moveSpeed * (dPlayer < 3.2 ? 0.1 : 1);
        this.pos.x += nx * spd * dt;
        this.pos.z += nz * spd * dt;
        this.speedNow = damp(this.speedNow, 1, 6, dt);
        this.facing = angleLerp(this.facing, Math.atan2(nx, nz), Math.min(1, dt * 7));
        moving = true;
      }
    }
    if (!moving) this.speedNow = damp(this.speedNow, 0, 9, dt);

    // face the player when idle and close
    if (!moving && !posing && dPlayer < 4.5) {
      const toP = Math.atan2(playerPos.x - this.pos.x, playerPos.z - this.pos.z);
      this.facing = angleLerp(this.facing, toP, Math.min(1, dt * 4.5));
    }

    // ---- ground snap + apply -----------------------------------------
    const gy = terrainHeight(this.pos.x, this.pos.z);
    this.pos.y = damp(this.pos.y, gy, 12, dt);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facing;

    this.animate(dt, moving);

    // ---- floating name tag ------------------------------------------
    if (this.nameTag) {
      this.nameTag.position.set(this.pos.x, this.pos.y + 2.55 + Math.sin(this.t * 2) * 0.045, this.pos.z);
      if (this.camera) this.nameTag.quaternion.copy(this.camera.quaternion);
      const near = Math.min(1, Math.max(0, (12 - dPlayer) / 4));
      this.nameTag.material.opacity = 0.35 + near * 0.65;
    }
  }

  animate(dt, moving) {
    const rig = this.rig;
    const t = this.t;

    // walking: swing legs + arms, small bounce
    this.walkCycle += dt * (4 + this.speedNow * 7);
    const walking = Math.min(1, this.speedNow);
    const swing = Math.sin(this.walkCycle) * 0.52 * walking;
    rig.legPivots[0].rotation.x = swing;
    rig.legPivots[1].rotation.x = -swing;
    rig.armPivots[0].rotation.x = -swing * 0.75;
    rig.armPivots[1].rotation.x = swing * 0.75;
    rig.armPivots[0].rotation.z = 0.08 + walking * 0.06;
    rig.armPivots[1].rotation.z = -0.08 - walking * 0.06;

    // breathing / idle bob
    const breathe = Math.sin(t * 2.1 + this.phase) * 0.012;
    this.group.position.y = this.pos.y + Math.abs(Math.sin(this.walkCycle)) * 0.045 * walking + breathe;

    // gentle idle sway of the whole body
    this.group.rotation.z = Math.sin(t * 1.25 + this.phase) * 0.022 * (1 - walking);

    // ---- selfie pose: phone up, hip cocked, cheeky head tilt ----
    if (this.selfieT > 0) {
      const k = Math.sin(Math.min(1, (3.4 - this.selfieT) * 3) * Math.PI * 0.5); // ease in
      rig.armPivots[1].rotation.x = -2.15 * k;
      rig.armPivots[1].rotation.z = -0.42 * k;
      rig.armPivots[0].rotation.x = -0.5 * k;
      rig.armPivots[0].rotation.z = 0.62 * k;
      rig.headPivot.rotation.z = 0.16 * k + Math.sin(t * 3.1) * 0.03;
      rig.headPivot.rotation.x = -0.06 * k;
      // little flash mid-pose + shutter click
      const mid = Math.abs(this.selfieT - 2.4) < 0.08;
      if (mid && !this.flashFired) {
        this.flashFired = true;
        this.onSelfie?.();
      }
      rig.heartGlow.intensity = mid ? 2.2 : 0.5 + Math.sin(t * 5) * 0.15;
    } else if (this.waveT > 0) {
      // ---- wave ----
      const w = Math.sin(t * 13) * 0.45;
      rig.armPivots[0].rotation.x = -2.5;
      rig.armPivots[0].rotation.z = 0.35 + w;
      rig.armPivots[1].rotation.x = 0;
      rig.armPivots[1].rotation.z = -0.08;
      rig.headPivot.rotation.z = Math.sin(t * 6) * 0.07;
      rig.headPivot.rotation.x = 0.02;
      rig.heartGlow.intensity = 0.9 + Math.sin(t * 8) * 0.3;
    } else if (this.happyT > 0) {
      // ---- surprised happy hop ----
      const hop = Math.sin((1.6 - this.happyT) * 9) * 0.16;
      this.group.position.y += hop;
      rig.armPivots[0].rotation.x = -1.3;
      rig.armPivots[1].rotation.x = -1.3;
      rig.armPivots[0].rotation.z = 0.9;
      rig.armPivots[1].rotation.z = -0.9;
      rig.headPivot.rotation.z = Math.sin(t * 9) * 0.12;
      rig.heartGlow.intensity = 2.6;
    } else {
      // ---- idle: relaxed arms, occasional head glance ----
      rig.armPivots[0].rotation.x = damp(rig.armPivots[0].rotation.x, Math.sin(t * 1.1) * 0.06, 6, dt);
      rig.armPivots[1].rotation.x = damp(rig.armPivots[1].rotation.x, Math.sin(t * 1.1 + 1) * 0.06, 6, dt);
      rig.armPivots[0].rotation.z = damp(rig.armPivots[0].rotation.z, 0.08, 6, dt);
      rig.armPivots[1].rotation.z = damp(rig.armPivots[1].rotation.z, -0.08, 6, dt);
      rig.headPivot.rotation.z = damp(rig.headPivot.rotation.z, Math.sin(t * 0.7) * 0.05, 4, dt);
      rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, Math.sin(t * 0.9 + 2) * 0.04 - 0.02, 4, dt);
      rig.heartGlow.intensity = damp(rig.heartGlow.intensity, 0, 4, dt);
    }

    // ---- blinking ----
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blinkPhase = 0.13;
      this.blinkT = 2.2 + Math.random() * 4;
    }
    if (this.blinkPhase > 0) {
      this.blinkPhase -= dt;
      const k = this.blinkPhase > 0 ? 0.06 : 1;
      rig.eyeLidL.scale.y = k;
      rig.eyeLidR.scale.y = k;
    } else {
      rig.eyeLidL.scale.y = 1;
      rig.eyeLidR.scale.y = 1;
    }
  }
}


/** Small rounded label that always faces the camera. */
function makeNameTag(text) {
  const W = 512, H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (c) {
    const r = 56, pad = 12;
    c.fillStyle = 'rgba(255,255,255,0.94)';
    c.strokeStyle = '#ff8fb1';
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(r + pad, pad);
    c.lineTo(W - r - pad, pad);
    c.quadraticCurveTo(W - pad, pad, W - pad, r + pad);
    c.lineTo(W - pad, H - r - pad);
    c.quadraticCurveTo(W - pad, H - pad, W - r - pad, H - pad);
    c.lineTo(r + pad, H - pad);
    c.quadraticCurveTo(pad, H - pad, pad, H - r - pad);
    c.lineTo(pad, r + pad);
    c.quadraticCurveTo(pad, pad, r + pad, pad);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#b03a63';
    c.font = '900 104px "Vazirmatn", "Tahoma", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.direction = 'rtl';
    c.fillText(text, W / 2, H / 2 + 4);
    // little pointer triangle
    c.fillStyle = 'rgba(255,255,255,0.94)';
    c.beginPath();
    c.moveTo(W / 2 - 22, H - pad - 2);
    c.lineTo(W / 2 + 22, H - pad - 2);
    c.lineTo(W / 2, H - 4);
    c.closePath();
    c.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.5, 0.56, 1);
  return sprite;
}
