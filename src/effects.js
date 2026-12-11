import * as THREE from 'three';
import { glowTexture } from './materials.js';

/**
 * Particle system: a single big Points cloud recycled for every burst.
 * Cheaper than creating geometry per explosion on mobile.
 */
export class ParticleSystem {
  constructor(scene, capacity = 900) {
    this.scene = scene;
    this.capacity = capacity;
    this.count = 0;

    const positions = new Float32Array(capacity * 3);
    const colors = new Float32Array(capacity * 3);
    const sizes = new Float32Array(capacity);

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: glowTexture() },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main(){
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * uPixelRatio * (260.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        void main(){
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.02) discard;
          gl_FragColor = vec4(vColor, tex.a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    });

    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);

    // particle state arrays (structure of arrays for speed)
    this.px = new Float32Array(capacity);
    this.py = new Float32Array(capacity);
    this.pz = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size0 = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.colorAttr = this.geo.attributes.color;
    this.posAttr = this.geo.attributes.position;
    this.sizeAttr = this.geo.attributes.size;
    this.freeList = [];
    for (let i = capacity - 1; i >= 0; i--) this.freeList.push(i);
  }

  /**
   * Emit a burst.
   * @param {THREE.Vector3} origin
   * @param {object} opts {count, color, colors, speed, spread, size, gravity, life, up}
   */
  burst(origin, opts = {}) {
    const {
      count = 24,
      color = 0xffd93d,
      colors = null,
      speed = 3.4,
      spread = 1.0,
      size = 0.13,
      gravity = 5.5,
      life = 1.1,
      up = 0.5,
      drag = 1.4,
    } = opts;

    const c = new THREE.Color();
    const palette = colors ? colors.map((h) => new THREE.Color(h)) : null;

    for (let n = 0; n < count; n++) {
      const i = this.freeList.pop();
      if (i === undefined) break;

      this.px[i] = origin.x + (Math.random() - 0.5) * 0.3;
      this.py[i] = origin.y + (Math.random() - 0.5) * 0.3;
      this.pz[i] = origin.z + (Math.random() - 0.5) * 0.3;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(1 - Math.random() * (1 + spread));
      const sp = speed * (0.35 + Math.random() * 0.85);
      this.vx[i] = Math.sin(phi) * Math.cos(theta) * sp;
      this.vz[i] = Math.sin(phi) * Math.sin(theta) * sp;
      this.vy[i] = Math.cos(phi) * sp * up + speed * 0.35;

      this.maxLife[i] = life * (0.65 + Math.random() * 0.6);
      this.life[i] = this.maxLife[i];
      this.size0[i] = size * (0.6 + Math.random() * 0.8);
      this.grav[i] = gravity;
      this.drag[i] = drag;

      if (palette) c.copy(palette[(Math.random() * palette.length) | 0]);
      else {
        c.set(color);
        // subtle per-particle hue jitter
        const hsl = { h: 0, s: 0, l: 0 };
        c.getHSL(hsl);
        c.setHSL(hsl.h + (Math.random() - 0.5) * 0.04, Math.min(1, hsl.s * 1.05), Math.min(1, hsl.l * (0.85 + Math.random() * 0.3)));
      }
      this.colorAttr.array[i * 3] = c.r;
      this.colorAttr.array[i * 3 + 1] = c.g;
      this.colorAttr.array[i * 3 + 2] = c.b;
    }
    this.count = this.capacity - this.freeList.length;
    this.posAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
  }

  /** A steady rising stream (used by the campfire, fountains…). */
  stream(origin, opts = {}) {
    const { rate = 1, dt = 1 / 60, color = 0xffb347, size = 0.08, life = 1.4, speed = 1.4 } = opts;
    this._acc = (this._acc || 0) + rate * dt;
    while (this._acc >= 1) {
      this._acc -= 1;
      const i = this.freeList.pop();
      if (i === undefined) break;
      this.px[i] = origin.x + (Math.random() - 0.5) * 0.35;
      this.py[i] = origin.y;
      this.pz[i] = origin.z + (Math.random() - 0.5) * 0.35;
      this.vx[i] = (Math.random() - 0.5) * 0.35;
      this.vz[i] = (Math.random() - 0.5) * 0.35;
      this.vy[i] = speed * (0.6 + Math.random() * 0.8);
      this.maxLife[i] = life * (0.7 + Math.random() * 0.6);
      this.life[i] = this.maxLife[i];
      this.size0[i] = size * (0.6 + Math.random() * 0.8);
      this.grav[i] = -0.4;
      this.drag[i] = 0.6;
      const c = new THREE.Color(color);
      this.colorAttr.array[i * 3] = c.r;
      this.colorAttr.array[i * 3 + 1] = c.g;
      this.colorAttr.array[i * 3 + 2] = c.b;
    }
    this.count = this.capacity - this.freeList.length;
  }

  update(dt) {
    const px = this.px, py = this.py, pz = this.pz;
    const vx = this.vx, vy = this.vy, vz = this.vz;
    const life = this.life, maxLife = this.maxLife;
    const pos = this.posAttr.array;
    const sizes = this.sizeAttr.array;

    for (let i = 0; i < this.capacity; i++) {
      if (life[i] <= 0) {
        sizes[i] = 0;
        continue;
      }
      life[i] -= dt;
      if (life[i] <= 0) {
        life[i] = 0;
        sizes[i] = 0;
        this.freeList.push(i);
        continue;
      }
      const dragF = Math.max(0, 1 - this.drag[i] * dt);
      vx[i] *= dragF;
      vz[i] *= dragF;
      vy[i] = vy[i] * dragF - this.grav[i] * dt;

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;

      pos[i * 3] = px[i];
      pos[i * 3 + 1] = py[i];
      pos[i * 3 + 2] = pz[i];

      const t = life[i] / maxLife[i];     // 1 → 0
      sizes[i] = this.size0[i] * (0.35 + t * 0.9);
    }
    this.posAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
  }
}

/** Floating hearts / stars that drift up and fade — DOM-free 3D sprites. */
export class RisingSprites {
  constructor(scene, capacity = 40) {
    this.scene = scene;
    this.items = [];
    this.capacity = capacity;
    this.texture = makeEmojiTexture('💖');

    this.textures = {
      heart: makeEmojiTexture('💖'),
      star: makeEmojiTexture('⭐'),
      mushroom: makeEmojiTexture('🍄'),
      sparkle: makeEmojiTexture('✨'),
      panda: makeEmojiTexture('🐼'),
    };
  }

  spawn(origin, kind = 'heart', count = 6) {
    const tex = this.textures[kind] || this.textures.heart;
    for (let i = 0; i < count; i++) {
      if (this.items.length >= this.capacity) {
        const dead = this.items.shift();
        this.scene.remove(dead.sprite);
        dead.sprite.material.dispose();
      }
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        opacity: 1,
      });
      const sprite = new THREE.Sprite(mat);
      const start = origin.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 1.4, Math.random() * 0.5, (Math.random() - 0.5) * 1.4)
      );
      sprite.position.copy(start);
      const s = 0.34 + Math.random() * 0.26;
      sprite.scale.setScalar(s);
      this.scene.add(sprite);
      this.items.push({
        sprite,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.5 + Math.random() * 1.1, (Math.random() - 0.5) * 0.8),
        life: 1.4 + Math.random() * 0.8,
        maxLife: 2.2,
        spin: (Math.random() - 0.5) * 2,
        baseScale: s,
      });
    }
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      if (it.life <= 0) {
        this.scene.remove(it.sprite);
        it.sprite.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      it.vel.y -= dt * 0.75;
      it.vel.x *= 1 - dt * 1.2;
      it.sprite.position.addScaledVector(it.vel, dt);
      it.sprite.material.rotation += it.spin * dt;
      const t = it.life / it.maxLife;
      it.sprite.material.opacity = Math.min(1, t * 1.6);
      const pop = t > 0.85 ? 1 + (1 - t) * 2 : 1;
      it.sprite.scale.setScalar(it.baseScale * pop * (0.75 + t * 0.45));
    }
  }
}

/** Emoji drawn to a canvas texture, for 3D sprites. */
export function makeEmojiTexture(char, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.font = `${size * 0.78}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, size / 2, size / 2 + size * 0.06);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Screen-space confetti that rains down on celebrations (canvas, zero cost). */
export class ConfettiRain {
  constructor() {
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '70',
    });
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.pieces = [];
    this.running = false;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = innerWidth * dpr;
    this.canvas.height = innerHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  rain(count = 90, colors = ['#ff8fab', '#ffd93d', '#74c69d', '#c77dff', '#4cc9f0']) {
    for (let i = 0; i < count; i++) {
      this.pieces.push({
        x: Math.random() * innerWidth,
        y: -20 - Math.random() * innerHeight * 0.5,
        vx: (Math.random() - 0.5) * 90,
        vy: 90 + Math.random() * 150,
        w: 6 + Math.random() * 8,
        h: 8 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 9,
        color: colors[(Math.random() * colors.length) | 0],
        shape: Math.random() > 0.75 ? 'circle' : 'rect',
        sway: Math.random() * 6,
      });
    }
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(this.tick);
    }
  }

  tick = (t) => {
    const dt = Math.min((t - this.last) / 1000, 0.05);
    this.last = t;
    const { ctx } = this;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (this.pieces.length === 0) {
      this.running = false;
      return;
    }
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.vy += 30 * dt;
      p.x += p.vx * dt + Math.sin(t * 0.001 + p.sway) * 22 * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.y > innerHeight + 30) {
        this.pieces.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    requestAnimationFrame(this.tick);
  };
}
