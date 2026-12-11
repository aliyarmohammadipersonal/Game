import * as THREE from 'three';
import { terrainHeight } from './terrain.js';

/* ==================================================================
   SECRETS — small things hidden where nobody looks
   Each one is a tiny glowing object tucked behind a tree, under the
   stage, at the edge of the map. Finding one is worth nothing except
   the moment itself, which is the point.

   Deliberately NOT tied to quests or rewards: if a secret were
   required, it would stop being a secret.
   ================================================================== */

/**
 * `hint` is what the compass says when you are close but not looking at
 * it. The hint never gives the exact spot, only a direction to walk.
 */
export const SECRETS = [
  {
    id: 'behindStage',
    name: 'پیک گیتار',
    emoji: '🎸',
    x: 24, z: -37,
    hint: 'پشت صحنهٔ باغ متال یه چیزی افتاده...',
    finds: 'یه پیک گیتار قدیمی. روش با خط نازک نوشته: «برای کسی که راک رو جدی می‌گیره»',
  },
  {
    id: 'underPier',
    name: 'صدف موسیقی',
    emoji: '🐚',
    x: -33, z: 30,
    hint: 'زیر اسکله، جایی که موج نمی‌رسه...',
    finds: 'یه صدف که وقتی نزدیکش گوش می‌ذاری، صدای دریا توشه',
  },
  {
    id: 'mushroomRing',
    name: 'قارچ آبی',
    emoji: '🍄',
    x: -30, z: -33,
    hint: 'وسط حلقهٔ قارچ‌های فنری یه چیز دیگه هم هست...',
    finds: 'یه قارچ آبی کوچیک که وقتی بهش دست می‌زنی، رنگ عوض می‌کنه',
  },
  {
    id: 'hillTop',
    name: 'سنگ ستاره‌ای',
    emoji: '⭐',
    x: 28, z: 35,
    hint: 'بالای تپه، اون‌جا که هیچ‌وقت نمی‌رسی...',
    finds: 'یه سنگ که یه ستارهٔ کوچیک توش گیر کرده. هنوز گرمه',
  },
  {
    id: 'edgeOfWorld',
    name: 'بطری پیام',
    emoji: '🍾',
    x: 0, z: -50,
    hint: 'لبهٔ شمالی جزیره، جایی که نقشه تموم می‌شه...',
    finds: 'یه بطری با یه کاغذ توش. نوشته: «این جزیره رو دوست دارم. — الهام، سال ۱۴۰۴»',
  },
  {
    id: 'underTree',
    name: 'پاندای چوبی',
    emoji: '🐼',
    x: -14, z: 22,
    hint: 'زیر درخت‌های نزدیک میدون تولد...',
    finds: 'یه پاندای چوبی کوچیک که یکی با دست تراشیده. اندازهٔ کف دستته',
  },
  {
    id: 'lakeBottom',
    name: 'سنگ براق',
    emoji: '💎',
    x: 40, z: -14,
    hint: 'لب دریاچه، اون‌طرف آب...',
    finds: 'یه سنگ که اگه زیر نور بگیری، همهٔ رنگ‌ها رو نشون می‌ده',
  },
];

const FIND_RADIUS = 2.6;

export class Secrets {
  constructor(scene, opts = {}) {
    this.items = [];
    this.found = new Set();
    this.onFind = null;
    this.onNearby = null;      // (secret | null) for the compass hint
    this._nearId = null;

    SECRETS.forEach((def, i) => {
      const group = new THREE.Group();
      const y = terrainHeight(def.x, def.z);

      // a small emoji sprite hovering just above the ground
      const tex = opts.makeTexture?.(def.emoji, 96);
      const sprite = tex
        ? new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
        : new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffe9a8, transparent: true }));
      sprite.scale.setScalar(0.85);
      sprite.position.y = 0.75;
      group.add(sprite);

      // a soft glow so it catches the eye once you are close
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.16, depthWrite: false })
      );
      glow.position.y = 0.7;
      group.add(glow);

      group.position.set(def.x, y, def.z);
      group.visible = true;
      scene.add(group);

      this.items.push({ def, group, sprite, glow, phase: i * 0.9 });
    });
  }

  /** Has this player already found one? Used to keep the counter honest. */
  get foundCount() {
    return this.found.size;
  }

  get total() {
    return this.items.length;
  }

  update(dt, t, playerPos) {
    let nearest = null;
    let nearestD2 = Infinity;

    for (const it of this.items) {
      if (this.found.has(it.def.id)) {
        it.group.visible = false;
        continue;
      }
      // bob and turn slowly so the eye lands on it
      it.sprite.position.y = 0.75 + Math.sin(t * 1.6 + it.phase) * 0.1;
      it.sprite.material.rotation = Math.sin(t * 0.7 + it.phase) * 0.15;
      it.glow.scale.setScalar(1 + Math.sin(t * 2.2 + it.phase) * 0.16);

      const dx = it.def.x - playerPos.x;
      const dz = it.def.z - playerPos.z;
      const d2 = dx * dx + dz * dz;

      // pick it up
      if (d2 < FIND_RADIUS * FIND_RADIUS) {
        this.found.add(it.def.id);
        it.group.visible = false;
        this.onFind?.(it.def);
        continue;
      }

      // the hint only turns on when you are genuinely close
      if (d2 < 14 * 14 && d2 < nearestD2) {
        nearestD2 = d2;
        nearest = it.def;
      }
    }

    const id = nearest?.id ?? null;
    if (id !== this._nearId) {
      this._nearId = id;
      this.onNearby?.(nearest);
    }
  }

  /** For save/load later; returns the ids in a stable order. */
  serialize() {
    return SECRETS.map((s) => s.id).filter((id) => this.found.has(id));
  }

  restore(ids) {
    if (!Array.isArray(ids)) return;
    this.found.clear();
    for (const id of ids) if (SECRETS.some((s) => s.id === id)) this.found.add(id);
    for (const it of this.items) it.group.visible = !this.found.has(it.def.id);
    this._nearId = undefined;
  }
}
