import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { tint, propMaterialSmooth } from './materials.js';

/**
 * Hats and outfits for the panda. Everything is a small merged mesh that
 * hangs off a named anchor on the rig, so wearing a hat costs ~1 draw call.
 *
 * Anchors (from models.js createPanda):
 *   headPivot  — add to y≈0.55, z≈0
 *   body       — the torso centre
 */

const HAT_DEFS = {
  crown: { name: 'تاج طلایی', emoji: '👑' },
  mushroom: { name: 'کلاه قارچ', emoji: '🍄' },
  star: { name: 'کلاه ستاره', emoji: '⭐' },
  metal: { name: 'کلاه متال', emoji: '🤘' },
  bolt: { name: 'کلاه آذرخش', emoji: '⚡' },
  flower: { name: 'تاج گل', emoji: '🌸' },
};

const OUTFIT_DEFS = {
  party: { name: 'لباس جشن', emoji: '🎉' },
  beach: { name: 'لباس ساحلی', emoji: '🏖' },
  aurora: { name: 'لباس شفق', emoji: '🌌' },
  birthday: { name: 'لباس تولد', emoji: '🎂' },
};

export const HATS = HAT_DEFS;
export const OUTFITS = OUTFIT_DEFS;

/* ------------------------------------------------------------------ */
/*  hat geometry                                                       */
/* ------------------------------------------------------------------ */

function buildHat(id) {
  const parts = [];
  switch (id) {
    case 'crown': {
      const band = new THREE.CylinderGeometry(0.46, 0.5, 0.16, 14, 1, true);
      band.translate(0, 0.06, 0);
      parts.push(tint(band, 0xffd93d));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spike = new THREE.ConeGeometry(0.075, 0.22, 5);
        spike.translate(Math.cos(a) * 0.45, 0.22, Math.sin(a) * 0.45);
        parts.push(tint(spike, 0xffd93d));
      }
      // jewels
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        const gem = new THREE.SphereGeometry(0.055, 8, 6);
        gem.translate(Math.cos(a) * 0.47, 0.07, Math.sin(a) * 0.47);
        parts.push(tint(gem, i % 2 ? 0xff5c8a : 0x7fdbff));
      }
      break;
    }
    case 'mushroom': {
      const cap = new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
      cap.scale(1, 0.72, 1);
      cap.translate(0, 0.2, 0);
      parts.push(tint(cap, 0xff5c8a));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const dot = new THREE.SphereGeometry(0.07, 8, 6);
        dot.scale(1, 0.45, 1);
        dot.translate(Math.cos(a) * 0.34, 0.42, Math.sin(a) * 0.34);
        parts.push(tint(dot, 0xfff4e6));
      }
      const stem = new THREE.CylinderGeometry(0.16, 0.2, 0.16, 10);
      stem.translate(0, 0.02, 0);
      parts.push(tint(stem, 0xfff3e0));
      break;
    }
    case 'star': {
      const band = new THREE.CylinderGeometry(0.45, 0.48, 0.12, 14, 1, true);
      band.translate(0, 0.04, 0);
      parts.push(tint(band, 0x7fdbff));
      // a 5-point star built from two cones
      for (const [y, r] of [[0.3, 0.3], [0.3, 0.22]]) {
        const s = new THREE.ConeGeometry(r, 0.34, 5);
        s.rotateX(Math.PI);
        s.translate(0, y + 0.1, 0);
        parts.push(tint(s, 0xffd93d));
      }
      const tip = new THREE.SphereGeometry(0.08, 8, 6);
      tip.translate(0, 0.56, 0);
      parts.push(tint(tip, 0xfff2a8));
      break;
    }
    case 'metal': {
      // tiny amp-cabinet hat with a speaker cone
      const box = new THREE.BoxGeometry(0.7, 0.46, 0.4);
      box.translate(0, 0.26, 0);
      parts.push(tint(box, 0x1a1720));
      const cone = new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12);
      cone.rotateX(Math.PI / 2);
      cone.translate(0, 0.26, 0.22);
      parts.push(tint(cone, 0x3a3444));
      const cap = new THREE.SphereGeometry(0.055, 8, 6);
      cap.translate(0, 0.26, 0.25);
      parts.push(tint(cap, 0xd8d3e4));
      // horns 🤘
      for (const s of [-1, 1]) {
        const horn = new THREE.ConeGeometry(0.055, 0.28, 5);
        horn.rotateZ(s * 0.5);
        horn.translate(s * 0.34, 0.5, 0);
        parts.push(tint(horn, 0xb07cff));
      }
      break;
    }
    case 'bolt': {
      const band = new THREE.CylinderGeometry(0.45, 0.48, 0.12, 14, 1, true);
      band.translate(0, 0.04, 0);
      parts.push(tint(band, 0x6b5cff));
      const bolt = new THREE.Shape();
      bolt.moveTo(-0.08, 0.42);
      bolt.lineTo(0.1, 0.42);
      bolt.lineTo(0.0, 0.24);
      bolt.lineTo(0.16, 0.24);
      bolt.lineTo(-0.1, -0.02);
      bolt.lineTo(-0.01, 0.2);
      bolt.lineTo(-0.14, 0.2);
      bolt.closePath();
      const boltGeo = new THREE.ExtrudeGeometry(bolt, { depth: 0.08, bevelEnabled: false });
      boltGeo.translate(0, 0.1, -0.04);
      parts.push(tint(boltGeo, 0xffd93d));
      break;
    }
    case 'flower': {
      const ring = new THREE.TorusGeometry(0.42, 0.05, 6, 18);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, 0.06, 0);
      parts.push(tint(ring, 0x8fdc8f));
      const colors = [0xff8fab, 0xffd93d, 0xb07cff, 0xfff3e0, 0x7fdbff];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const petal = new THREE.SphereGeometry(0.1, 8, 6);
        petal.scale(1, 0.7, 1);
        petal.translate(Math.cos(a) * 0.42, 0.13, Math.sin(a) * 0.42);
        parts.push(tint(petal, colors[i % colors.length]));
      }
      break;
    }
    default:
      return null;
  }
  const geo = mergeGeometries(parts, false);
  const mesh = new THREE.Mesh(geo, propMaterialSmooth);
  mesh.castShadow = true;
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  outfit geometry  (a coloured sash / cape around the torso)         */
/* ------------------------------------------------------------------ */

function buildOutfit(id) {
  const parts = [];
  const colors = {
    party: [0xff5c8a, 0xffd93d, 0x7fdbff],
    beach: [0xffd6a5, 0x7fdbff, 0xfff3e0],
    aurora: [0x7dffd0, 0xb07cff, 0x7fdbff],
    birthday: [0xff8fab, 0xffd93d, 0xffffff],
  }[id] || [0xffb3c6];

  // sash across the chest
  const sash = new THREE.TorusGeometry(0.72, 0.09, 7, 20, Math.PI * 0.9);
  sash.rotateX(Math.PI / 2.2);
  sash.rotateZ(0.35);
  sash.translate(0, 0.9, 0);
  parts.push(tint(sash, colors[0]));

  // a little cape off the back
  const cape = new THREE.CylinderGeometry(0.62, 0.82, 0.9, 14, 1, true, Math.PI * 0.35, Math.PI * 1.3);
  cape.translate(0, 0.74, -0.16);
  parts.push(tint(cape, colors[1]));

  // confetti dots on the cape
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * 0.4 + (i / 7) * Math.PI * 1.2;
    const dot = new THREE.SphereGeometry(0.05, 6, 5);
    dot.translate(Math.cos(a) * 0.7, 0.5 + (i % 3) * 0.18, -0.3 + Math.sin(a) * 0.2);
    parts.push(tint(dot, colors[2]));
  }

  const geo = mergeGeometries(parts, false);
  const mesh = new THREE.Mesh(geo, propMaterialSmooth);
  mesh.castShadow = true;
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  wardrobe: attach / swap cosmetics on the player                    */
/* ------------------------------------------------------------------ */

export class Wardrobe {
  constructor(player) {
    this.player = player;
    this.hats = new Map();       // id -> mesh (built lazily)
    this.outfits = new Map();
    this.wearing = { hat: null, outfit: null };
    this.hatAnchor = new THREE.Group();
    this.outfitAnchor = new THREE.Group();
    // sit just above the panda's skull
    this.hatAnchor.position.set(0, 0.62, 0);
    this.outfitAnchor.position.set(0, 0, 0);
    if (player.headPivot) player.headPivot.add(this.hatAnchor);
    if (player.group) player.group.add(this.outfitAnchor);
  }

  /** @returns {boolean} true if the hat changed */
  wearHat(id) {
    if (this.wearing.hat === id) return false;
    this.hatAnchor.clear();
    this.wearing.hat = id;
    if (!id) return true;
    let mesh = this.hats.get(id);
    if (!mesh) {
      mesh = buildHat(id);
      if (!mesh) { this.wearing.hat = null; return false; }
      this.hats.set(id, mesh);
    }
    this.hatAnchor.add(mesh);
    return true;
  }

  wearOutfit(id) {
    if (this.wearing.outfit === id) return false;
    this.outfitAnchor.clear();
    this.wearing.outfit = id;
    if (!id) return true;
    let mesh = this.outfits.get(id);
    if (!mesh) {
      mesh = buildOutfit(id);
      this.outfits.set(id, mesh);
    }
    this.outfitAnchor.add(mesh);
    return true;
  }

  /** Idle animation: hats wobble a touch. */
  update(dt, time) {
    if (this.wearing.hat) {
      this.hatAnchor.rotation.z = Math.sin(time * 2.6) * 0.045;
      this.hatAnchor.rotation.x = Math.sin(time * 1.9 + 1) * 0.03;
    }
  }

  get state() {
    return { ...this.wearing };
  }
}
