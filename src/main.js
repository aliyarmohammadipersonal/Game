import * as THREE from 'three';
import { buildWorld, LANDMARKS, makeTextTexture } from './world.js';
import { Player } from './player.js';
import { CameraRig } from './cameraRig.js';
import { Input } from './input.js';
import { initAudio, resumeAudio, SFX, setMusicEnabled } from './audio.js';
import { makeGlowSprite } from './materials.js';
import { clamp } from './noise.js';
import { terrainHeight } from './terrain.js';
import { PandaFriend } from './pandaFriend.js';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------ boot watchdog
// If anything throws (or WebGL is unavailable) the loading screen would sit
// there forever.  After 8 seconds we surface a friendly retry card instead.
let booted = false;
const bootWatchdog = setTimeout(() => {
  if (booted) return;
  const fail = document.getElementById('loadFail');
  const status = document.getElementById('loadingStatus');
  if (fail) fail.classList.remove('hidden');
  if (status) status.textContent = 'یه کم طولانی شد...';
}, 8000);

window.addEventListener('error', (e) => {
  if (booted) return;
  console.error('[boot] failed:', e.message);
  const fail = document.getElementById('loadFail');
  const status = document.getElementById('loadingStatus');
  if (fail) fail.classList.remove('hidden');
  if (status) status.textContent = 'خطا در شروع بازی';
}, { once: true });

// ---------------------------------------------------------------- renderer
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
// Mobile-first: cap DPR & shadows based on device power
const isMobile = /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent);
const LOW_POWER = isMobile || (navigator.hardwareConcurrency || 8) <= 4;
const DPR_CAP = Math.min(window.devicePixelRatio || 1, LOW_POWER ? 1.5 : 2);
renderer.setPixelRatio(DPR_CAP);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LOW_POWER ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffe7d6, 55, 190);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 900);

// ---------------------------------------------------------------- lights
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0xffd9be, 1.5);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2d5, 2.4);
sun.position.set(38, 52, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(LOW_POWER ? 1024 : 2048, LOW_POWER ? 1024 : 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 170;
const SHADOW_SPAN = LOW_POWER ? 42 : 70;
sun.shadow.camera.left = -SHADOW_SPAN;
sun.shadow.camera.right = SHADOW_SPAN;
sun.shadow.camera.top = SHADOW_SPAN;
sun.shadow.camera.bottom = -SHADOW_SPAN;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.03;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);
scene.add(sun.target);

const rim = new THREE.DirectionalLight(0xffc2d6, 0.65);
rim.position.set(-30, 18, -34);
scene.add(rim);

// sky particles (floating petals)
const petalCount = 110;
const petalGeo = new THREE.BufferGeometry();
const petalPos = new Float32Array(petalCount * 3);
const petalData = [];
for (let i = 0; i < petalCount; i++) {
  const a = Math.random() * Math.PI * 2;
  const r = Math.random() * 55;
  petalPos[i * 3] = Math.cos(a) * r;
  petalPos[i * 3 + 1] = 3 + Math.random() * 22;
  petalPos[i * 3 + 2] = Math.sin(a) * r;
  petalData.push({ speed: 0.2 + Math.random() * 0.5, phase: Math.random() * 10, x: petalPos[i * 3], z: petalPos[i * 3 + 2] });
}
petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
const petals = new THREE.Points(
  petalGeo,
  new THREE.PointsMaterial({ color: 0xffc6d8, size: 0.24, transparent: true, opacity: 0.85, depthWrite: false })
);
scene.add(petals);

// ---------------------------------------------------------------- world
setLoading(8, 'در حال ساختن جزیره...');
await nextFrame();
const world = buildWorld(scene);
setLoading(45, 'کاشتن قارچ‌ها و درخت‌ها... 🍄');
await nextFrame();

const friend = new PandaFriend(scene, { x: -12, z: 12 });

const player = new Player(scene);
player.pos.set(world.spawn.x, 0, world.spawn.z);
player.pos.y = 0.35;
setLoading(62, 'بیدار کردن پاندای گوگولی... 🐼');
await nextFrame();

const rig = new CameraRig(camera, player.pos);
rig.yaw = Math.PI;
setLoading(78, 'روشن کردن چراغ‌های تولد... ✨');
await nextFrame();

const input = new Input({
  joystickEl: $('joystick'),
  stickEl: $('stick'),
  canvas,
  buttons: {
    jump: $('jumpBtn'),
    interact: $('interactBtn'),
    camera: null,
  },
});
setLoading(92, 'تقریباً آماده... 🎂');
await nextFrame();

// particle burst pool -----------------------------------------------------
const bursts = [];
const burstGeoCache = new THREE.SphereGeometry(1, 6, 5);

function spawnBurst(origin, color = 0xffd93d, count = 26, spread = 3.2) {
  const group = new THREE.Group();
  const items = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const m = new THREE.Mesh(burstGeoCache, mat);
    m.position.copy(origin);
    const scale = 0.05 + Math.random() * 0.1;
    m.scale.setScalar(scale);
    const dir = new THREE.Vector3(
      (Math.random() - 0.5) * 2,
      Math.random() * 1.3 + 0.3,
      (Math.random() - 0.5) * 2
    )
      .normalize()
      .multiplyScalar(spread * (0.4 + Math.random() * 0.8));
    group.add(m);
    items.push({ mesh: m, vel: dir, life: 1, scale: scale * 12 });
  }
  scene.add(group);
  bursts.push({ group, items, age: 0, life: 1.1 });
}

function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.age += dt;
    const t = b.age / b.life;
    b.items.forEach((it) => {
      it.vel.y -= 6 * dt;
      it.mesh.position.addScaledVector(it.vel, dt);
      it.mesh.material.opacity = Math.max(0, 1 - t);
      it.mesh.scale.setScalar(it.scale * (0.06 + t * 0.16));
    });
    if (t >= 1) {
      b.items.forEach((it) => it.mesh.material.dispose());
      scene.remove(b.group);
      bursts.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- state
let started = false;
let time = 0;
let collectedCount = 0;
let totalCollectibles = world.collectibles.length;
let nearInteractable = null;
let musicOn = false;
let helpSeen = false;
let sitting = false;
let discoveredCount = 0;

function checkAllDiscovered() {
  const total = LANDMARKS.length;
  if (discoveredCount >= total) {
    setTimeout(() => {
      showToast('همه جای جزیره رو کشف کردی! 🗺️✨', 3200);
      SFX.fanfare();
    }, 700);
  }
}

// ---------------------------------------------------------------- UI wiring
function setLoading(p, msg) {
  const fill = $('loaderFill');
  if (fill) fill.style.width = p + '%';
  if (msg) $('loadingStatus').textContent = msg;
}

function nextFrame() {
  return new Promise((r) => requestAnimationFrame(() => r()));
}

function showToast(msg, duration = 2200) {
  const toast = $('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), duration);
}

function toggleOverlay(id, show) {
  $(id).classList.toggle('hidden', !show);
}

function openDialog(emoji, title, text) {
  $('dialogEmoji').textContent = emoji;
  $('dialogTitle').textContent = title;
  $('dialogText').textContent = text;
  toggleOverlay('dialog', true);
}
$('dialogClose').onclick = () => {
  toggleOverlay('dialog', false);
  resumeAudio();
};

$('startBtn').onclick = () => {
  initAudio();
  resumeAudio();
  toggleOverlay('intro', false);
  $('hud').classList.remove('hidden');
  started = true;

  // Park the camera behind the panda facing its travel direction, so
  // "up" on the joystick always means "into the screen" from the start.
  // camera sits at focus + (-sin(yaw), -cos(yaw)) * d, so yaw must equal facing.
  rig.yaw = player.facing;
  rig.pitch = 0.34;
  rig.desiredDistance = 8.5;
  rig.firstFrame = true;
  startMusic();
  showToast('خوش اومدی الهام! 🐼💖');
  spawnBurst(new THREE.Vector3(player.pos.x, player.pos.y + 1.6, player.pos.z), 0xff8fab, 40, 4);
  SFX.fanfare();
};

$('soundBtn').onclick = () => {
  musicOn = !musicOn;
  setMusicEnabled(musicOn);
  $('soundBtn').textContent = musicOn ? '🔊' : '🔇';
  showToast(musicOn ? 'موسیقی روشن شد 🎵' : 'موسیقی خاموش شد 🔇', 1400);
};

function startMusic() {
  if (musicOn) return;
  musicOn = true;
  setMusicEnabled(true);
  $('soundBtn').textContent = '🔊';
}

$('helpBtn').onclick = () => {
  helpSeen = true;
  openDialog(
    '🐼',
    'راهنمای دنیای الهام',
    'جوی‌استیک پایین سمت راست: حرکت • کشیدن انگشت روی صفحه: چرخش دوربین • ⚡: پرش • نزدیک جای خاص که شدی، دکمه 🤚 ظاهر می‌شه.\n\n۵ جای خاص رو پیدا کن و ستاره‌ها و قارچ‌های درخشان رو جمع کن!'
  );
};

$('menuBtn').onclick = () => toggleOverlay('menu', true);
$('menuClose').onclick = () => toggleOverlay('menu', false);
$('menuMusic').onclick = () => {
  musicOn = !musicOn;
  setMusicEnabled(musicOn);
  $('soundBtn').textContent = musicOn ? '🔊' : '🔇';
  showToast(musicOn ? 'موسیقی روشن شد 🎵' : 'موسیقی خاموش شد 🔇', 1400);
  toggleOverlay('menu', false);
};
$('menuReset').onclick = () => {
  toggleOverlay('menu', false);
  showToast('دوباره از میدان تولد شروع کن! 🎂');
  player.pos.set(world.spawn.x, 0.35, world.spawn.z);
  player.vel.set(0, 0, 0);
  player.facing = Math.PI;
  rig.yaw = player.facing;
  rig.pitch = 0.34;
  rig.desiredDistance = 8.5;
  rig.firstFrame = true;
};

// map
function buildMap() {
  const g = $('mapPlaces');
  g.innerHTML = '';
  LANDMARKS.forEach((lm) => {
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', lm.x);
    t.setAttribute('y', -lm.z);
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('class', 'map-emoji');
    t.textContent = lm.emoji;
    g.appendChild(t);
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', lm.x);
    label.setAttribute('y', -lm.z + 9);
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('class', 'map-label');
    label.textContent = lm.name;
    g.appendChild(label);
  });
}
buildMap();
$('menuMap').onclick = () => {
  toggleOverlay('menu', false);
  updateMapPlayer();
  toggleOverlay('mapModal', true);
};
$('mapClose').onclick = () => toggleOverlay('mapModal', false);

function updateMapPlayer() {
  const el = $('mapPlayer');
  if (!el) return;
  el.setAttribute('transform', `translate(${player.pos.x.toFixed(1)}, ${(-player.pos.z).toFixed(1)})`);
}

// sit
$('sitBtn').onclick = () => {
  sitting = !sitting;
  player.isSitting = sitting;
  if (sitting) showToast('پاندا نشست 🐼☕', 1400);
};

// wish modal
let wishPhase = 0;
function openWish() {
  if (wishPhase > 0) {
    if (wishPhase === 1) {
      $('wishDone').classList.remove('hidden');
      $('blowBtn').classList.add('hidden');
      wishPhase = 2;
      SFX.fanfare();
    }
    return;
  }
  wishPhase = 1;
  toggleOverlay('wishModal', true);
}
$('blowBtn').onclick = () => {
  document.querySelector('.cake-visual').classList.add('blow');
  SFX.candle();
  setTimeout(() => {
    $('wishDone').classList.remove('hidden');
    $('blowBtn').classList.add('hidden');
    wishPhase = 2;
    SFX.fanfare();
    spawnBurst(new THREE.Vector3(player.pos.x, player.pos.y + 2.4, player.pos.z), 0xffd93d, 60, 4.6);
  }, 480);
};
$('wishClose').onclick = () => {
  toggleOverlay('wishModal', false);
  // petals celebration
  spawnBurst(new THREE.Vector3(player.pos.x, player.pos.y + 2, player.pos.z), 0xff8fab, 50, 4.2);
  spawnBurst(new THREE.Vector3(player.pos.x, player.pos.y + 2, player.pos.z), 0xffd93d, 40, 3.6);
};

// interactions ------------------------------------------------------------
function interact() {
  if (!nearInteractable) return;
  const u = nearInteractable.userData;
  if (u.type === 'landmark') {
    const lm = u.landmark;
    openDialog(lm.emoji, lm.name, lm.blurb);
    SFX.chime();
    const baseY = nearInteractable.position.y || 2;
    spawnBurst(new THREE.Vector3(lm.x, baseY + 2.6, lm.z), lm.color, 30, 3.4);
    if (!lm.seen) {
      lm.seen = true;
      showToast(`کشف شد: ${lm.name} ${lm.emoji}`, 2000);
      discoveredCount++;
      checkAllDiscovered();
    }
  } else if (u.type === 'cake') {
    openWish();
  }
}
$('interactBtn').onclick = interact;

// ---------------------------------------------------------------- game loop
const clock = new THREE.Clock();
let frameCount = 0;

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW_POWER ? 1.5 : 2));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 250));

let fpsAccum = 0;
let fpsFrames = 0;
let qualitySteps = 0;

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  frameCount++;

  // Auto quality: if avg fps < 26 for ~3s, step quality down (max twice)
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum > 3) {
    const fps = fpsFrames / fpsAccum;
    if (fps < 26 && qualitySteps < 2 && started) {
      qualitySteps++;
      if (qualitySteps === 1) {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
        renderer.shadowMap.enabled = false;
        showToast('کیفیت گرافیک برای روانی کم شد ⚡', 1800);
      } else {
        renderer.setPixelRatio(0.85);
      }
      renderer.setSize(innerWidth, innerHeight);
    }
    fpsAccum = 0;
    fpsFrames = 0;
  }

  // controls
  if (started) {
    player.update(dt, input, rig.yaw);
    if (input.consumeInteract()) interact();
    const tap = input.consumeTap();
    if (tap) handleTap(tap);
  }

  // camera (slow cinematic orbit while the intro is up)
  if (!started) rig.yaw += dt * 0.1;
  rig.update(dt, input, player.vel);

  // world + panda friend
  world.update(time, dt);
  friend.update(dt, player.pos);
  updateBursts(dt);

  // petals drift
  {
    const arr = petalGeo.attributes.position.array;
    for (let i = 0; i < petalCount; i++) {
      const pd = petalData[i];
      arr[i * 3 + 1] -= dt * (0.55 + pd.speed * 0.5);
      arr[i * 3] += Math.sin(time * 0.6 + pd.phase) * dt * 0.5;
      arr[i * 3 + 2] += Math.cos(time * 0.5 + pd.phase) * dt * 0.4;
      if (arr[i * 3 + 1] < 0.5) {
        arr[i * 3 + 1] = 18 + Math.random() * 8;
        const a2 = Math.random() * Math.PI * 2;
        const r2 = Math.random() * 55;
        arr[i * 3] = Math.cos(a2) * r2;
        arr[i * 3 + 2] = Math.sin(a2) * r2;
      }
    }
    petalGeo.attributes.position.needsUpdate = true;
  }

  // sun follows player for crisp shadows
  sun.position.set(player.pos.x + 38, 52, player.pos.z + 22);
  sun.target.position.set(player.pos.x, 0, player.pos.z);
  sun.target.updateMatrixWorld();

  // collectibles
  if (started) {
    for (const c of world.collectibles) {
      if (c.userData.collected) continue;
      const dx = c.position.x - player.pos.x;
      const dz = c.position.z - player.pos.z;
      const dy = c.position.y - (player.pos.y + 0.8);
      if (dx * dx + dz * dz < 2.1 * 2.1 && Math.abs(dy) < 2.2) {
        world.removeCollectible(c);
        collectedCount++;
        SFX.collect();
        spawnBurst(
          new THREE.Vector3(c.position.x, c.position.y + 0.5, c.position.z),
          c.userData.glow.material.color.getHex(),
          22,
          2.6
        );
        updateScore();
      }
    }

    // interactables proximity
    let best = null;
    let bestD = Infinity;
    for (const obj of world.interactives) {
      const lm = obj.userData.landmark;
      const d = player.distanceTo(lm.x, lm.z);
      if (d < 7 && d < bestD) {
        best = obj;
        bestD = d;
      }
    }
    // cake is special (it lives in the plaza but has its own interaction)
    const cakeLm = LANDMARKS[0];
    const cakeD = player.distanceTo(cakeLm.x, cakeLm.z);
    if (cakeD < 6.5 && cakeD < bestD) {
      best = {
        userData: { type: 'cake' },
        position: new THREE.Vector3(cakeLm.x, terrainHeight(cakeLm.x, cakeLm.z) + 1, cakeLm.z),
      };
      bestD = cakeD;
    }
    nearInteractable = best;
    const hintEl = $('interactHint');
    const interBtn = $('interactBtn');
    if (best) {
      hintEl.classList.remove('hidden');
      interBtn.classList.remove('hidden');
      if (best.userData.type === 'cake') {
        $('interactEmoji').textContent = '🎂';
        $('interactLabel').textContent = 'کیک تولد';
      } else {
        $('interactEmoji').textContent = best.userData.landmark.emoji;
        $('interactLabel').textContent = best.userData.landmark.name;
      }
    } else {
      hintEl.classList.add('hidden');
      interBtn.classList.add('hidden');
    }

    updateCompass();
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

function updateScore() {
  const fa = (n) => n.toLocaleString('fa-IR');
  $('scoreText').textContent = `${fa(collectedCount)} / ${fa(totalCollectibles)}`;
  $('scoreFill').style.width = `${(collectedCount / totalCollectibles) * 100}%`;
  if (collectedCount === totalCollectibles) {
    setTimeout(() => {
      showToast('همه رو جمع کردی! تو قهرمان جزیره‌ای الهام! 🏆', 3500);
      SFX.fanfare();
      openDialog('🏆', 'آفرین الهام!', 'همه ستاره‌ها و قارچ‌های درخشان رو جمع کردی! تو رسماً ملکه‌ی این جزیره‌ای. 🐼👑🍄');
    }, 400);
  }
}

// compass to nearest uncollected or unseen landmark
function updateCompass() {
  let best = null;
  let bestD = Infinity;
  let icon = '🍄';
  let name = '';

  // nearest collectible first
  for (const c of world.collectibles) {
    if (c.userData.collected) continue;
    const d = Math.hypot(c.position.x - player.pos.x, c.position.z - player.pos.z);
    if (d < bestD) {
      bestD = d;
      best = c;
      icon = '⭐';
      name = 'ستاره درخشان';
    }
  }

  for (const lm of LANDMARKS) {
    if (lm.seen) continue;
    const d = player.distanceTo(lm.x, lm.z);
    if (d < bestD) {
      bestD = d;
      best = lm;
      icon = lm.emoji;
      name = lm.name;
    }
  }

  if (!best) {
    $('compass').classList.add('hidden');
    return;
  }
  $('compass').classList.remove('hidden');
  $('compassIcon').textContent = icon;
  $('compassName').textContent = name;
  const fa = (n) => n.toLocaleString('fa-IR', { maximumFractionDigits: 0 });
  $('compassDist').textContent = `${fa(bestD)} متر`;
}

// taps on 3D scene (raycast to panda)
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function handleTap(tap) {
  ndc.x = (tap.x / innerWidth) * 2 - 1;
  ndc.y = -(tap.y / innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(player.group, true);
  if (hits.length) {
    player.playTapReaction();
    SFX.pop();
    spawnBurst(new THREE.Vector3(player.pos.x, player.pos.y + 1.8, player.pos.z), 0xff8fab, 14, 2);
    const msgs = ['دوستت دارم الهام! 💖', 'تولدت مبارک! 🎂', 'وای چه باحال! ✨', '🍄 قارچ دوست داری؟'];
    showToast(msgs[Math.floor(Math.random() * msgs.length)], 1600);
    return;
  }
  // check world objects too
  const objs = [...world.collectibles, ...world.interactives];
  const worldHits = raycaster.intersectObjects(objs, true);
  if (worldHits.length) {
    SFX.pop();
  }
}

// kick off
booted = true;
clearTimeout(bootWatchdog);

$('loading').classList.add('fade');
setTimeout(() => $('loading').remove(), 700);
toggleOverlay('intro', true);
animate();

// show rotate hint on landscape phones
function checkOrientation() {
  const notice = $('rotateNotice');
  if (!notice) return;
  if (innerHeight < 480 && innerWidth > innerHeight) {
    notice.classList.add('hidden');
  } else if (innerHeight > 600 && innerWidth > innerHeight && innerWidth > 600) {
    notice.classList.add('hidden');
  } else {
    notice.classList.add('hidden');
  }
}
checkOrientation();
addEventListener('resize', checkOrientation);

window.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
