/* رندر سه‌بعدی — Three.js
   کاراکتر: RobotExpressive از ریپازتوری three.js (ساخته Tomás Laulhé / Quaternius — CC0)
   تکسچرها: از examples/textures ریپازتوری three.js (MIT)
   هندسه مپ: دقیقاً از OBSTACLES مشترک سرور ساخته می‌شود تا برخوردها صددرصد هماهنگ بمانند */
import * as THREE from 'three';
import { GLTFLoader } from '../../node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from '../../node_modules/three/examples/jsm/utils/SkeletonUtils.js';

const S = window.SHARED;

/* اگر کاراکتر برعکس به نظر رسید، این عدد را عوض کنید (π یا -π/2) */
const YAW_OFFSET = 0;

const WALL_H = 22;          // ارتفاع موانع
const CHAR_H = 30;          // ارتفاع استاندارد کاراکتر
const BULLET_Y = 15;        // ارتفاع گلوله
const CAM_OFFSET = new THREE.Vector3(0, 300, 300);

const PU_COLORS = {
  health: 0xef476f, speed: 0x4ade80, smg: 0x06d6a0,
  shotgun: 0xf97316, sniper: 0xa78bfa,
  rifle: 0x38bdf8, revolver: 0xfbbf24, crossbow: 0xe2e8f0,
};
const PU_GLYPH = {
  health: '+', speed: '⚡', smg: 'M', shotgun: 'S', sniper: 'A',
  rifle: 'R', revolver: 'H', crossbow: 'C',
};

const WEAPON_COLORS = {};
/* رنگ سلاح‌ها — دیر پر می‌شود تا باندل بدون وابستگی به ترتیب لود shared.js اجرا شود */
function buildWeaponColors() {
  if (Object.keys(WEAPON_COLORS).length) return;
  const SH = window.SHARED;
  if (!SH || !SH.WEAPONS) return;
  for (const k in SH.WEAPONS) WEAPON_COLORS[k] = new THREE.Color(SH.WEAPONS[k].color);
}

function hexNum(hex) { return parseInt(String(hex).replace('#', ''), 16); }

/* برچسب متنی روی Sprite (نام‌ها و اعداد شناور) */
function makeTextSprite(text, color, fontSize, scaleW, scaleH) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.font = `900 ${fontSize}px Vazirmatn, Tahoma, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(text, 256, 64);
  ctx.fillStyle = color || '#ffffff';
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleW, scaleH, 1);
  sp.renderOrder = 50;
  return sp;
}

/* ربات ساخت دستی — وقتی مدل GLTF هنوز لود نشده */
function buildProceduralBot(colorHex) {
  const g = new THREE.Group();
  const main = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a2233, roughness: 0.7 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x0b1220, emissive: 0x22d3ee, emissiveIntensity: 1.4 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(14, 13, 9), main);
  torso.position.y = 17;
  const head = new THREE.Mesh(new THREE.BoxGeometry(8, 7.5, 8), dark);
  head.position.y = 27.5;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.4, 1.5), glow);
  visor.position.set(0, 28, 4.2);

  function limb(w, h, d, mat, x, y) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = -h / 2;
    pivot.add(m);
    pivot.position.set(x, y, 0);
    g.add(pivot);
    return pivot;
  }
  const legL = limb(5, 11, 5.5, dark, -4, 11);
  const legR = limb(5, 11, 5.5, dark, 4, 11);
  const armL = limb(3.6, 11, 4, main, -8.6, 22.5);
  const armR = limb(3.6, 11, 4, main, 8.6, 22.5);

  g.add(torso, head, visor);
  g.userData.limbs = { legL, legR, armL, armR };
  g.userData.procedural = true;
  return g;
}

/* روح‌های ایرانی — مدل‌های ساخت دستی برای ربات‌های آفلاین */
function buildGhost(type) {
  const g = new THREE.Group();
  const spectral = (hex, opacity) => new THREE.MeshStandardMaterial({
    color: hex, emissive: hex, emissiveIntensity: 0.5,
    transparent: true, opacity: opacity == null ? 0.92 : opacity, roughness: 0.45,
  });
  const glowMat = (hex) => new THREE.MeshBasicMaterial({ color: hex });
  const add = (mesh) => { g.add(mesh); return mesh; };

  if (type === 'div') {
    // دیو سرخ شاهنامه — شاخ‌دار
    add(new THREE.Mesh(new THREE.BoxGeometry(13, 14, 9), spectral(0xc1121f))).position.y = 15;
    const head = add(new THREE.Mesh(new THREE.BoxGeometry(8, 7, 8), spectral(0x8a0f1a)));
    head.position.y = 25.5;
    for (const s of [-1, 1]) {
      const horn = add(new THREE.Mesh(new THREE.ConeGeometry(1.5, 6, 8), spectral(0xf4d35e, 1)));
      horn.position.set(s * 3, 31, 0);
      horn.rotation.z = -s * 0.35;
      const eye = add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), glowMat(0xffe066)));
      eye.position.set(s * 1.8, 26, 4.1);
      const arm = add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 10, 3.8), spectral(0x8a0f1a)));
      arm.position.set(s * 8.5, 16, 0);
    }
  } else if (type === 'peri') {
    // پری — بال‌های طلایی
    const body = add(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 15, 10), spectral(0xf6c177, 0.95)));
    body.position.y = 14;
    const head = add(new THREE.Mesh(new THREE.SphereGeometry(3.6, 12, 12), spectral(0xffe8c4, 0.95)));
    head.position.y = 24.5;
    const wings = [];
    for (const s of [-1, 1]) {
      const w = add(new THREE.Mesh(new THREE.CircleGeometry(6.5, 20), new THREE.MeshStandardMaterial({
        color: 0xffd166, emissive: 0xffb703, emissiveIntensity: 0.6,
        transparent: true, opacity: 0.65, side: THREE.DoubleSide,
      })));
      w.position.set(s * 4.5, 19, -1.5);
      w.rotation.y = s * 0.55;
      wings.push(w);
    }
    g.userData.wings = wings;
  } else if (type === 'hajji') {
    // حاجی فیروز — سرخ با صورت سیاه و دایره طلایی
    const body = add(new THREE.Mesh(new THREE.CylinderGeometry(1.8, 4.6, 16, 10), spectral(0xd62828)));
    body.position.y = 12;
    const head = add(new THREE.Mesh(new THREE.SphereGeometry(3.9, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 })));
    head.position.y = 23.5;
    const disc = add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.5, 16), spectral(0xffd166, 1)));
    disc.position.set(7, 15, 2);
    disc.rotation.x = Math.PI / 2.4;
    for (const s of [-1, 1]) {
      const eye = add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), glowMat(0xffffff)));
      eye.position.set(s * 1.5, 24.2, 3.4);
    }
  } else if (type === 'jinn' || type === 'ifrit') {
    // جن سیاه / عفریت — بدون پا، دُم دودی
    const c = type === 'jinn' ? 0x1b4965 : 0x6a040f;
    const ec = type === 'jinn' ? 0x22d3ee : 0xef476f;
    const tail = add(new THREE.Mesh(new THREE.CylinderGeometry(3.6, 0.5, 14, 10), spectral(c, 0.85)));
    tail.position.y = 8;
    const body = add(new THREE.Mesh(new THREE.SphereGeometry(4.4, 12, 12), spectral(c, 0.9)));
    body.position.y = 17;
    const head = add(new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 12), spectral(c, 0.92)));
    head.position.y = 24;
    for (const s of [-1, 1]) {
      const eye = add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), glowMat(ec)));
      eye.position.set(s * 1.4, 24.6, 3);
    }
    if (type === 'ifrit') {
      for (const s of [-1, 1]) {
        const horn = add(new THREE.Mesh(new THREE.ConeGeometry(1, 4, 7), spectral(0x141414, 1)));
        horn.position.set(s * 2, 28, 0);
        horn.rotation.z = -s * 0.3;
      }
    }
  } else {
    // لولو — عبای تیره با نقاب آبی
    const shroud = add(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.4, 18, 10), spectral(0x22223b, 0.95)));
    shroud.position.y = 11;
    const face = add(new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 12), spectral(0x2563eb, 0.95)));
    face.position.y = 22.5;
    for (const s of [-1, 1]) {
      const eye = add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), glowMat(0xffffff)));
      eye.position.set(s * 1.4, 23.2, 3);
    }
    const grin = add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.7), glowMat(0xffffff)));
    grin.position.set(0, 21, 3.2);
  }
  g.userData.ghost = true;
  return g;
}

class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.mouse = { x: 0, y: 0 };
    this.cam = { x: S.WORLD.w / 2, y: S.WORLD.h / 2 };
    this.shake = 0;
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.bulletsLive = new Map();
    this.entities = new Map();
    this.powerupMeshes = new Map();
    this.particles = [];
    this.texts = [];
    this.tracers = [];
    this.flashes = [];
    this.rings = [];
    this.bulletMeshes = new Map(); // id -> mesh
    this.template = null;
    this._texCache = new Map();
    this._matCache = new Map();

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e1) {
      /* تلاش مجدد ساده‌تر اگر context اول ساخته نشد */
      try {
        this.renderer = new THREE.WebGLRenderer({
          canvas, antialias: false, powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      } catch (e2) {
        throw new Error('WebGL2 در دسترس نیست: ' + (e2 && e2.message ? e2.message : e2));
      }
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.w, this.h, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 520, 1500);

    this.camera = new THREE.PerspectiveCamera(60, this.w / this.h, 1, 2500);
    this.camPos = new THREE.Vector3(S.WORLD.w / 2, 0, S.WORLD.h / 2).add(CAM_OFFSET);
    this.camera.position.copy(this.camPos);

    this.scene.add(new THREE.HemisphereLight(0x9ec5ff, 0x0a0f1a, 1.0));
    const dir = new THREE.DirectionalLight(0xffffff, 1.5);
    dir.position.set(260, 620, 180);
    this.scene.add(dir);
    const rim = new THREE.DirectionalLight(0x6d28d9, 0.5);
    rim.position.set(-300, 200, -400);
    this.scene.add(rim);

    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._ndc = new THREE.Vector2();
    this._v3 = new THREE.Vector3();

    buildWeaponColors();
    this._buildWorld();
    this._loadCharacter();

    this.blobTex = makeBlobTexture();
    this._ringGeo = new THREE.RingGeometry(17, 21, 40);
    this._ringGeo.rotateX(-Math.PI / 2);
    this._hpFillGeo = new THREE.PlaneGeometry(1, 1);
    this._hpFillGeo.rotateX(-Math.PI / 2); // افقی — بعد scale می‌شود
    this._hpBgGeo = new THREE.PlaneGeometry(1, 1);

    this.cross = document.getElementById('cross3d');
    if (this.cross) this.cross.hidden = false;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  /* ---------- دنیا ---------- */

  _tex(url, repeat) {
    if (this._texCache.has(url)) return this._texCache.get(url);
    const t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (repeat) t.repeat.set(repeat[0], repeat[1]);
    this._texCache.set(url, t);
    return t;
  }

  _buildWorld() {
    const { w, h } = S.WORLD;

    // کف
    const floorMat = new THREE.MeshStandardMaterial({
      map: this._tex('/assets/floor.jpg', [w / 64, h / 64]),
      color: 0x3d4c6b,
      roughness: 0.95,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, h), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(w / 2, 0, h / 2);
    this.scene.add(floor);

    // شبکه خطی (مثل حالت 2D)
    const pts = [];
    for (let x = 0; x <= w; x += 80) pts.push(x, 0.3, 0, x, 0.3, h);
    for (let y = 0; y <= h; y += 80) pts.push(0, 0.3, y, w, 0.3, y);
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0x2b4a7a, transparent: true, opacity: 0.55 }));
    this.scene.add(grid);

    // مرز جهان
    const bpts = [
      0, 0.6, 0, w, 0.6, 0, w, 0.6, 0, w, 0.6, h,
      w, 0.6, h, 0, 0.6, h, 0, 0.6, h, 0, 0.6, 0,
    ];
    const borderGeo = new THREE.BufferGeometry();
    borderGeo.setAttribute('position', new THREE.Float32BufferAttribute(bpts, 3));
    this.scene.add(new THREE.LineSegments(borderGeo, new THREE.LineBasicMaterial({ color: 0xef476f })));

    // موانع و سکوهای پارکور — ارتفاعشان با فیزیک سرور یکی است.
    const brick = this._tex('/assets/brick.jpg');
    for (const o of S.OBSTACLES) {
      const height = Number.isFinite(o.height) ? o.height : WALL_H;
      const mat = new THREE.MeshStandardMaterial({
        map: brick,
        color: o.parkour ? 0x365a86 : 0x2a4270,
        roughness: 0.9,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(o.w, height, o.h), mat);
      box.position.set(o.x + o.w / 2, height / 2, o.y + o.h / 2);
      this.scene.add(box);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(box.geometry),
        new THREE.LineBasicMaterial({ color: o.parkour ? 0x38bdf8 : 0x3b82f6 }),
      );
      edges.position.copy(box.position);
      this.scene.add(edges);
    }

    // جعبه‌های روی سکوها اکنون واقعاً قابل‌دسترسی‌اند؛ جای جعبه با ارتفاع همان سکو تنظیم می‌شود.
    const crateMat = new THREE.MeshStandardMaterial({ map: this._tex('/assets/crate.gif'), roughness: 0.85 });
    const crates = [
      [965, 700], [1045, 655],       // سکوی مرکزی
      [885, 257], [1115, 257],       // نوار بالا
      [885, 1143], [1115, 1143],     // نوار پایین
      [478, 560], [1522, 880],       // ستون‌ها
      [588, 412], [1412, 412], [588, 992], [1412, 992],
      [800, 451], [1200, 951], [800, 836], [1200, 564],
    ];
    for (const [cx, cz] of crates) {
      const s = 15;
      const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
      const top = S.surfaceHeightAt(cx, cz, S.OBSTACLES, 1) || WALL_H;
      c.position.set(cx, top + s / 2, cz);
      c.rotation.y = ((cx + cz) % 7) * 0.15;
      this.scene.add(c);
    }
  }

  async _loadCharacter() {
    try {
      const gltf = await new GLTFLoader().loadAsync('/assets/robot.glb');
      const root = gltf.scene;
      const bbox = new THREE.Box3().setFromObject(root);
      const size = bbox.getSize(new THREE.Vector3());
      const scale = CHAR_H / (size.y || 1);
      root.scale.setScalar(scale);
      const bbox2 = new THREE.Box3().setFromObject(root);
      root.position.y -= bbox2.min.y; // پاها روی زمین
      root.traverse((n) => {
        if (n.isMesh) {
          n.castShadow = false;
          n.receiveShadow = false;
        }
      });
      this.template = { scene: root, clips: gltf.animations || [] };
      // تعویض مدل موجودیت‌ها
      for (const e of this.entities.values()) this._swapModel(e);
      if (window.__logConn3d) window.__logConn3d('مدل کاراکتر سه‌بعدی لود شد ✓');
    } catch {
      this.template = { procedural: true };
      if (window.__logConn3d) window.__logConn3d('مدل کاراکتر لود نشد — ربات ساخت دستی');
    }
  }

  _makeModel(colorHex, ghostType) {
    if (ghostType) {
      return { object: buildGhost(ghostType), mixer: null, actions: null, current: null, ghost: true };
    }
    if (this.template && this.template.scene) {
      const obj = skeletonClone(this.template.scene);
      const ent = { object: obj, mixer: null, actions: null, current: null };
      if (this.template.clips && this.template.clips.length) {
        ent.mixer = new THREE.AnimationMixer(obj);
        ent.actions = {};
        for (const clip of this.template.clips) ent.actions[clip.name] = ent.mixer.clipAction(clip);
      }
      return ent;
    }
    const obj = buildProceduralBot(colorHex);
    return { object: obj, mixer: null, actions: null, current: null, procedural: true };
  }

  _swapModel(entity) {
    if (entity.wrap) {
      entity.group.remove(entity.wrap);
      if (entity.model && entity.model.mixer) entity.model.mixer.stopAllAction();
    }
    entity.model = this._makeModel(entity.colorNum, entity.ghostType);
    entity.wrap = new THREE.Group();
    entity.wrap.add(entity.model.object);
    entity.group.add(entity.wrap);
    entity.clipState = null;
  }

  /* ---------- موجودیت بازیکن ---------- */

  _ensureEntity(p) {
    let e = this.entities.get(p.id);
    if (e) return e;

    const group = new THREE.Group();
    group.position.set(p.x, Number.isFinite(p.z) ? p.z : 0, p.y);

    const colorNum = hexNum(p.c || '#22d3ee');

    // حلقه رنگی زیر پا
    const ring = new THREE.Mesh(
      this._ringGeo,
      new THREE.MeshBasicMaterial({ color: colorNum, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    ring.position.y = 0.5;
    group.add(ring);

    // سایه توده‌ای
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(15, 24),
      new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.4;
    group.add(blob);

    // نوار سلامتی
    const hpBg = new THREE.Mesh(this._hpBgGeo, new THREE.MeshBasicMaterial({ color: 0x101a30, depthTest: false }));
    hpBg.scale.set(34, 5, 1);
    hpBg.position.y = CHAR_H + 9;
    hpBg.renderOrder = 40;
    const hpFill = new THREE.Mesh(this._hpFillGeo, new THREE.MeshBasicMaterial({ color: 0x4ade80, depthTest: false }));
    hpFill.scale.set(32, 3.4, 1);
    hpFill.position.set(0, CHAR_H + 9, 0.1);
    hpFill.renderOrder = 41;
    group.add(hpBg, hpFill);

    // نام
    const label = makeTextSprite(p.n || 'بازیکن', '#e6edf7', 52, 34, 8.5);
    label.position.y = CHAR_H + 17;
    group.add(label);

    // اسلحه (همیشه جهت نشانه را نشان می‌دهد)
    const gun = new THREE.Mesh(
      new THREE.BoxGeometry(3, 3, 16),
      new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.4, metalness: 0.6 }),
    );
    gun.position.set(9, 17, 10);
    group.add(gun);
    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 3.4, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, emissive: 0xffd166, emissiveIntensity: 1.2 }),
    );
    tip.position.set(9, 17, 18.5);
    group.add(tip);

    this.scene.add(group);

    e = {
      group, ring, blob, label, hpBg, hpFill, gun, tip, hpLast: -1, wLast: null,
      pid: p.id,
      ghostType: (window.__ghostSkins && window.__ghostSkins[p.id]) || null,
      colorNum,
      model: null, wrap: null,
      speed: 0,
      lastX: p.x, lastY: p.y,
      walkPhase: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      spawnAt: performance.now(),
      wasAlive: true,
      dieAt: 0,
      pulse: 0,
      name: p.n,
    };
    this._swapModel(e);
    this.entities.set(p.id, e);
    return e;
  }

  _removeEntity(id) {
    const e = this.entities.get(id);
    if (!e) return;
    this.scene.remove(e.group);
    if (e.model && e.model.mixer) e.model.mixer.stopAllAction();
    this.entities.delete(id);
  }

  /* ---------- API مشابه رندرر 2D ---------- */

  groundAngle(sx, sy) {
    this._ndc.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this._v3);
    if (hit) return Math.atan2(hit.z - this.cam.y, hit.x - this.cam.x);
    return 0;
  }

  syncBullets(snap) {
    const seen = new Set();
    for (const b of snap.bullets) {
      seen.add(b.id);
      if (!this.bulletsLive.has(b.id)) {
        this.bulletsLive.set(b.id, { x: b.x, y: b.y, z: Number.isFinite(b.z) ? b.z : BULLET_Y, vx: b.vx, vy: b.vy, w: b.w, o: b.o });
        this._spawnBulletMesh(b);
      } else {
        const live = this.bulletsLive.get(b.id);
        live.vx = b.vx; live.vy = b.vy;
        live.z = Number.isFinite(b.z) ? b.z : BULLET_Y;
      }
    }
    for (const id of [...this.bulletsLive.keys()]) {
      if (!seen.has(id)) {
        this.bulletsLive.delete(id);
        this._killBulletMesh(id);
      }
    }
  }

  _spawnBulletMesh(b) {
    const color = WEAPON_COLORS[b.w] || WEAPON_COLORS.pistol;
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 16), mat);
    mesh.position.set(b.x, Number.isFinite(b.z) ? b.z : BULLET_Y, b.y);
    this.scene.add(mesh);
    this.bulletMeshes.set(b.id, mesh);
  }

  _killBulletMesh(id) {
    const m = this.bulletMeshes.get(id);
    if (m) {
      this.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
      this.bulletMeshes.delete(id);
    }
  }

  spark(x, y, color, n, power) {
    n = n || 8;
    power = power || 1;
    const col = new THREE.Color(color || '#ffdd77');
    for (let i = 0; i < n; i++) {
      const s = 1.2 + Math.random() * 2.2;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(s, s, s),
        new THREE.MeshBasicMaterial({ color: col, transparent: true }),
      );
      mesh.position.set(x, 8 + Math.random() * 14, y);
      const ang = Math.random() * Math.PI * 2;
      const sp = (40 + Math.random() * 160) * power;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * sp,
        vy: 60 + Math.random() * 140 * power,
        vz: Math.sin(ang) * sp,
        life: 0.4 + Math.random() * 0.3,
        max: 0.7,
      });
    }
  }

  deathBurst(x, y, color) {
    this.spark(x, y, color, 26, 1.8);
    this.spark(x, y, '#ffffff', 10, 1.2);
    this.rings.push({ x, y, r: 6, max: 80, life: 0.5, color: color || '#ffffff', _spawned: false });
  }

  floatText(x, y, str, color) {
    const sp = makeTextSprite(String(str), color || '#ffffff', 56, 26, 6.5);
    sp.position.set(x, 34, y);
    this.scene.add(sp);
    this.texts.push({ sprite: sp, life: 0.85, max: 0.85 });
  }

  muzzle(x, y, ang, color, z) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this._flashTex(),
      color: new THREE.Color(color || '#ffe9a8'),
      transparent: true,
      depthWrite: false,
    }));
    sp.position.set(x + Math.cos(ang) * 20, Number.isFinite(z) ? z : BULLET_Y, y + Math.sin(ang) * 20);
    sp.scale.set(14, 14, 1);
    this.scene.add(sp);
    this.flashes.push({ sprite: sp, life: 0.07, max: 0.07 });
  }

  _flashTex() {
    if (this._flash) return this._flash;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,230,150,0.85)');
    g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this._flash = new THREE.CanvasTexture(cv);
    return this._flash;
  }

  addTracer(t) {
    const color = WEAPON_COLORS[t.w] || WEAPON_COLORS.pistol;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.8, 22),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }),
    );
    mesh.position.set(t.x, Number.isFinite(t.z) ? t.z : BULLET_Y, t.y);
    const a = Math.atan2(t.vy, t.vx);
    mesh.rotation.y = Math.PI / 2 - a;
    this.scene.add(mesh);
    this.tracers.push({ mesh, vx: t.vx, vy: t.vy, life: 0.15, max: 0.15 });
  }

  addShake(amount) {
    this.shake = Math.min(16, this.shake + amount);
  }

  resize() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.w, this.h, false);
  }

  /* ---------- حلقه رسم ---------- */

  draw(now, dt, info) {
    const { pred, myId, snap, dead } = info;

    // موقعیت دوربین
    let tx = pred.x, ty = pred.y;
    if (snap) {
      const me = snap.players.find(p => p.id === myId);
      if (me && me.al === 0) { tx = me.x; ty = me.y; }
    }
    this.cam.x = tx;
    this.cam.y = ty;

    const targetPos = this._v3.set(tx, 0, ty).add(CAM_OFFSET);
    const dist = this.camPos.distanceTo(targetPos);
    if (dist > 400) this.camPos.copy(targetPos);
    else this.camPos.lerp(targetPos, Math.min(1, dt * 7));

    let sx = 0, sy = 0, sz = 0;
    if (this.shake > 0.3) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake * 0.6;
      sz = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.001, dt);
    } else this.shake = 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z + sz);
    this.camera.lookAt(tx, 12, ty);

    if (snap) {
      this._syncPlayers(snap, now, dt, myId, pred);
      this._syncPowerups(snap, now);
    }

    this._stepBullets(dt);
    this._stepEffects(dt);

    // نشانگر
    if (this.cross) {
      this.cross.hidden = !!dead;
      this.cross.style.left = this.mouse.x + 'px';
      this.cross.style.top = this.mouse.y + 'px';
    }

    this.renderer.render(this.scene, this.camera);
  }

  _syncPowerups(snap, now) {
    const seen = new Set();
    for (const pu of snap.powerups || []) {
      seen.add(pu.id);
      let item = this.powerupMeshes.get(pu.id);
      if (!item) {
        const color = PU_COLORS[pu.ty] || 0xffffff;
        const group = new THREE.Group();
        const boxGeo = new THREE.BoxGeometry(16, 16, 16);
        const boxMat = new THREE.MeshStandardMaterial({
          color: 0x0d1730, emissive: color, emissiveIntensity: 0.28,
          roughness: 0.4, metalness: 0.25,
        });
        const box = new THREE.Mesh(boxGeo, boxMat);
        box.position.y = 10;
        const edgeGeo = new THREE.EdgesGeometry(boxGeo);
        const edgeMat = new THREE.LineBasicMaterial({ color });
        const edge = new THREE.LineSegments(edgeGeo, edgeMat);
        edge.position.copy(box.position);
        const ringGeo = new THREE.TorusGeometry(17, 1.5, 8, 28);
        const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 1.5;
        const label = makeTextSprite(PU_GLYPH[pu.ty] || '?', '#ffffff', 44, 16, 5);
        label.position.y = 23;
        group.add(box, edge, ring, label);
        this.scene.add(group);
        item = {
          group, box, ring, label,
          geometries: [boxGeo, edgeGeo, ringGeo],
          materials: [boxMat, edgeMat, ringMat, label.material],
        };
        this.powerupMeshes.set(pu.id, item);
      }
      const z = Number.isFinite(pu.z) ? pu.z : 0;
      const bob = Math.sin(now / 300 + pu.x) * 3;
      item.group.position.set(pu.x, z + bob, pu.y);
      item.box.rotation.y = now / 900 + pu.y;
      item.ring.material.opacity = 0.5 + (Math.sin(now / 220 + pu.y) + 1) * 0.12;
    }
    for (const [id, item] of this.powerupMeshes) {
      if (seen.has(id)) continue;
      this.scene.remove(item.group);
      for (const geo of item.geometries) geo.dispose();
      for (const mat of item.materials) {
        if (mat.map) mat.map.dispose();
        mat.dispose();
      }
      this.powerupMeshes.delete(id);
    }
  }

  _syncPlayers(snap, now, dt, myId, pred) {
    const sample = window.__net ? window.__net.sample(now - 100) : null;
    const alive = new Set();

    for (const p of snap.players) {
      alive.add(p.id);
      const e = this._ensureEntity(p);

      let x, y, z;
      if (p.id === myId) {
        x = pred.x; y = pred.y; z = Number.isFinite(pred.z) ? pred.z : (p.z || 0);
      } else if (sample) {
        const pa = sample.a.players.find(q => q.id === p.id);
        const pc = sample.c.players.find(q => q.id === p.id);
        if (pa && pc) {
          x = pa.x + (pc.x - pa.x) * sample.k;
          y = pa.y + (pc.y - pa.y) * sample.k;
          const za = Number.isFinite(pa.z) ? pa.z : (p.z || 0);
          const zc = Number.isFinite(pc.z) ? pc.z : (p.z || 0);
          z = za + (zc - za) * sample.k;
        } else { x = p.x; y = p.y; z = p.z || 0; }
      } else { x = p.x; y = p.y; z = p.z || 0; }

      e.group.position.set(x, z, y);
      // سایه روی سطح زیرین می‌ماند (زمین یا بالای سکو) و با ارتفاع پرش کوچک‌تر می‌شود.
      const shadowBase = S.surfaceHeightAt(x, y, S.OBSTACLES, S.PLAYER.r * 0.8);
      const aboveSurface = Math.max(0, z - shadowBase);
      e.ring.position.y = 0.5 + shadowBase - z;
      e.blob.position.y = 0.4 + shadowBase - z;
      const shadowScale = Math.max(0.42, 1 - aboveSurface / 220);
      e.blob.scale.set(shadowScale, shadowScale, shadowScale);
      e.blob.material.opacity = 0.55 * Math.max(0.18, 1 - aboveSurface / 150);

      // گذار مرگ/تولد
      if (p.al === 1 && !e.wasAlive) {
        e.spawnAt = now;
        e.hpLast = -1;
        e.wLast = null;
        if (e.wrap) e.wrap.rotation.set(0, 0, 0);
      }
      if (p.al === 0 && e.wasAlive) e.dieAt = now;
      e.wasAlive = p.al === 1;

      if (p.al !== 1) {
        // جسد: سقوط نرم تا ۷۰۰ میلی‌ثانیه
        const dieAge = e.dieAt ? now - e.dieAt : 9999;
        if (dieAge < 700) {
          e.group.visible = true;
          const ft = Math.min(1, dieAge / 450);
          if (e.wrap) e.wrap.rotation.x = -ft * Math.PI * 0.48;
          e.gun.visible = false;
          e.hpBg.visible = false;
          e.hpFill.visible = false;
        } else {
          e.group.visible = false;
        }
        continue;
      }
      e.group.visible = true;
      e.gun.visible = true;
      e.hpBg.visible = true;
      e.hpFill.visible = true;
      if (e.wrap && Math.abs(e.wrap.rotation.x) > 0.001) e.wrap.rotation.x = 0;

      // جهت نشانه
      e.group.rotation.y = Math.PI / 2 - p.a + YAW_OFFSET;

      // نوار سلامتی + پالس ضربه/آیتم
      if (p.hp !== e.hpLast) {
        if (e.hpLast >= 0 && p.hp < e.hpLast) e.pulse = now;
        e.hpLast = p.hp;
        const frac = Math.max(0, Math.min(1, p.hp / 100));
        e.hpFill.scale.x = 32 * frac;
        e.hpFill.position.x = -16 * (1 - frac);
        e.hpFill.material.color.setHex(frac > 0.5 ? 0x4ade80 : frac > 0.25 ? 0xfacc15 : 0xef476f);
      }
      if (p.w !== e.wLast) {
        if (e.wLast !== null) e.pulse = now;
        e.wLast = p.w;
        const weapon = S.WEAPONS[p.w] || S.WEAPONS.pistol;
        const lengths = { pistol: 0.75, smg: 1.05, shotgun: 1.45, sniper: 1.85, rifle: 1.35, revolver: 0.82, crossbow: 1.5 };
        const length = lengths[p.w] || 1;
        e.gun.scale.set(1, 1, length);
        e.tip.position.z = 10 + 8.5 * length;
        e.gun.material.color.setHex(hexNum(weapon.color));
        e.tip.material.emissive.setHex(hexNum(weapon.color));
      }

      // سرعت (برای انیمیشن)
      const dx = x - e.lastX, dy = y - e.lastY;
      const inst = dt > 0 ? Math.hypot(dx, dy) / dt : 0;
      e.speed += (inst - e.speed) * Math.min(1, dt * 8);
      e.lastX = x; e.lastY = y;

      this._animate(e, p, dt, now);

      // آبجکت: تولد پرشی + فشردگی سرعت + پالس ضربه (فیزیک نرم)
      if (e.wrap) {
        const age = now - e.spawnAt;
        let pop = 1;
        if (age < 420) {
          const t = Math.max(0, age / 420);
          const c1 = 1.70158, c3 = c1 + 1;
          const eob = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
          pop = 0.35 + 0.65 * eob;
        }
        const sq = Math.min(e.speed / 550, 1) * 0.07;
        let ps = 1;
        if (now - e.pulse < 230) ps = 1 + Math.sin(((now - e.pulse) / 230) * Math.PI) * 0.13;
        e.wrap.scale.set(pop * (1 + sq) * ps, pop * (1 - sq * 0.7) * ps, pop * (1 + sq) * ps);
      }
    }

    for (const id of [...this.entities.keys()]) {
      if (!alive.has(id)) this._removeEntity(id);
    }
  }

  _animate(e, p, dt, now) {
    const model = e.model;
    if (!model) return;

    if (model.ghost) {
      // شناوری روح‌ها — حرکت نرم و ترسناک
      const ud = model.object.userData;
      model.object.position.y = 5 + Math.sin(now / 430 + e.phase) * 1.7;
      model.object.rotation.z = Math.sin(now / 660 + e.phase) * 0.07;
      if (ud.wings) {
        const f = Math.sin(now / 150 + e.phase) * 0.38;
        ud.wings[0].rotation.z = 0.45 + f;
        ud.wings[1].rotation.z = -0.45 - f;
      }
      return;
    }

    if (model.mixer) {
      // انتخاب کلیپ: دویدن / راه رفتن / ایستادن
      let want = 'idle';
      if (e.speed > 120) want = 'run';
      else if (e.speed > 8) want = 'walk';
      const acts = model.actions;
      let clip = null;
      if (want === 'run') clip = acts['Running'] || acts['Run'] || acts['running'] || null;
      if (want === 'walk' && !clip) clip = acts['Walking'] || acts['Walk'] || acts['walking'] || null;
      if (want === 'idle' && !clip) clip = acts['Idle'] || acts['idle'] || null;
      if (!clip) {
        const names = Object.keys(acts);
        clip = acts[names.find(n => /walk/i.test(n))]
          || acts[names.find(n => /idle/i.test(n))]
          || acts[names[0]];
      }
      if (clip && model.current !== clip.name) {
        const prev = model.current ? acts[model.current] : null;
        clip.reset().fadeIn(0.18).play();
        if (prev) prev.fadeOut(0.18);
        model.current = clip.name;
      }
      model.mixer.update(dt);
    } else if (model.procedural && model.object.userData.limbs) {
      // تاب دست و پا
      const L = model.object.userData.limbs;
      const amp = Math.min(1, e.speed / 240) * 0.85;
      e.walkPhase += dt * (4 + e.speed / 30);
      const s = Math.sin(e.walkPhase) * amp;
      const jump = Math.min(1, Math.max(0, (p.z || 0) / 48));
      L.legL.rotation.x = s * (1 - jump) - 0.45 * jump;
      L.legR.rotation.x = -s * (1 - jump) - 0.45 * jump;
      L.armL.rotation.x = -s * 0.8 * (1 - jump) - 0.35 * jump;
      L.armR.rotation.x = s * 0.8 * (1 - jump) - 0.35 * jump;
    }
    void p;
  }

  _stepBullets(dt) {
    for (const [id, b] of this.bulletsLive) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let dead = false;
      if (b.x < 0 || b.y < 0 || b.x > S.WORLD.w || b.y > S.WORLD.h) dead = true;
      else {
        for (const o of S.OBSTACLES) {
          const top = Number.isFinite(o.height) ? o.height : WALL_H;
          if ((Number.isFinite(b.z) ? b.z : BULLET_Y) <= top && S.pointHitsRect(b.x, b.y, o, 3)) {
            dead = true; break;
          }
        }
      }
      const mesh = this.bulletMeshes.get(id);
      if (dead) {
        this.bulletsLive.delete(id);
        this._killBulletMesh(id);
        continue;
      }
      if (mesh) {
        mesh.position.set(b.x, Number.isFinite(b.z) ? b.z : BULLET_Y, b.y);
        mesh.rotation.y = Math.PI / 2 - Math.atan2(b.vy, b.vx);
      }
    }
  }

  _stepEffects(dt) {
    // پارتیکل‌ها
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 320 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 1) { p.mesh.position.y = 1; p.vy = Math.abs(p.vy) * 0.4; }
      p.mesh.material.opacity = Math.max(0, p.life / p.max);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
    }

    // متن‌های شناور
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.sprite);
        t.sprite.material.map.dispose();
        t.sprite.material.dispose();
        this.texts.splice(i, 1);
        continue;
      }
      t.sprite.position.y += 40 * dt;
      t.sprite.material.opacity = Math.max(0, t.life / t.max);
    }

    // تریسرها
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        t.mesh.material.dispose();
        this.tracers.splice(i, 1);
        continue;
      }
      t.mesh.position.x += t.vx * dt * 6;
      t.mesh.position.z += t.vy * dt * 6;
      t.mesh.material.opacity = Math.max(0, t.life / t.max);
    }

    // فلاش‌ها
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.sprite);
        f.sprite.material.dispose();
        this.flashes.splice(i, 1);
        continue;
      }
      f.sprite.material.opacity = Math.max(0, f.life / f.max);
    }

    // حلقه‌های آیتم (main.push می‌کند)
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (!r._spawned) {
        r._spawned = true;
        const geo = new THREE.RingGeometry(0.8, 1, 40);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: new THREE.Color(r.color || '#22d3ee'),
          transparent: true, side: THREE.DoubleSide,
        }));
        mesh.position.set(r.x, 1.5, r.y);
        this.scene.add(mesh);
        r.mesh = mesh;
      }
      r.life -= dt;
      if (r.life <= 0 || !r.mesh) {
        if (r.mesh) {
          this.scene.remove(r.mesh);
          r.mesh.geometry.dispose();
          r.mesh.material.dispose();
        }
        this.rings.splice(i, 1);
        continue;
      }
      const k = 1 - Math.max(0, r.life) / r.max;
      const scale = r.r + (r.max - r.r) * k;
      r.mesh.scale.set(scale, scale, scale);
      r.mesh.material.opacity = Math.max(0, r.life / r.max);
    }
  }
}

function makeBlobTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.65)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

window.__createRenderer3D = (canvas) => new Renderer3D(canvas);
if (typeof window.__threeResolve === 'function') window.__threeResolve();
