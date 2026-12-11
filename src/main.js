import * as THREE from 'three';
import { buildWorld, LANDMARKS, makeTextTexture } from './world.js';
import { Player } from './player.js';
import { CameraRig } from './cameraRig.js';
import { Input } from './input.js';
import {
  initAudio, resumeAudio, SFX, setMusicEnabled, startAmbience,
  startMetal, stopMetal, isMetalOn, startBallad, stopBallad, isBalladOn,
  setVolume, getVolume, setMuted, isMuted,
} from './audio.js';
import * as Track from './customTrack.js';
import { EventEngine, QUESTS, WORLD_EVENTS } from './events.js';
import { SkyEvents } from './skyEvents.js';
import { Wardrobe, HATS, OUTFITS } from './cosmetics.js';
import { BouncePad, SkipStones, StarCatch, DigSite } from './landmarkActivities.js';
import { EventActivities } from './eventActivities.js';
import { LivingIsland } from './livingIsland.js';
import { Secrets } from './secrets.js';
import { DayCycle } from './dayCycle.js';
import { getAudioGraph } from './audio.js';
import { makeGlowSprite } from './materials.js';
import { clamp } from './noise.js';
import { terrainHeight } from './terrain.js';
import { PandaFriend } from './pandaFriend.js';
import { NaseemFriend } from './naseemFriend.js';
import { ParticleSystem, RisingSprites, ConfettiRain, makeEmojiTexture } from './effects.js';

const $ = (id) => document.getElementById(id);
// Persian digits. Declared up here deliberately: systems below call it
// while their modules initialise, and a `const` read before its own
// declaration throws a ReferenceError (temporal dead zone) that kills the
// whole module. That is exactly how the game once died on its loading
// screen, with every unit test still green.
const fa = (n) => (n ?? 0).toLocaleString('fa-IR');

wireRetryButtons();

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

// iOS Safari serves a reload from its cache, so a plain location.reload()
// after a failed boot can land straight back in the same broken state.
// The "hard" button busts the cache with a unique query string.
function wireRetryButtons() {
  const plain = document.getElementById('retryBtn');
  const hard = document.getElementById('retryHardBtn');
  if (plain) {
    plain.addEventListener('click', () => {
      // try the cheap thing first
      location.reload();
    });
  }
  if (hard) {
    hard.addEventListener('click', () => {
      const url = new URL(location.href);
      url.searchParams.set('fresh', String(Date.now()));
      location.replace(url.toString());
    });
  }
}

// ---------------------------------------------------------------- renderer
//
// Constructing the renderer is the single most likely thing to fail on a
// real phone, and it fails by THROWING. Uncaught, that kills the module and
// the player is left on the loading screen with a retry button that reloads
// into the same crash. So it is guarded, and the failure path is explicit.
//
// iOS also reclaims WebGL contexts when the page is backgrounded or memory
// gets tight. Without a listener the canvas goes white and never comes back.
const canvas = $('scene');

function showBootFailure(message) {
  try {
    const fail = document.getElementById('loadFail');
    const status = document.getElementById('loadingStatus');
    if (status) status.textContent = message;
    if (fail) fail.classList.remove('hidden');
  } catch (_) { /* nothing sensible left to do */ }
}

function createRenderer() {
  // Safari on older devices rejects 'high-performance' and some antialias
  // combinations, so each attempt is progressively more conservative.
  const attempts = [
    { antialias: true, powerPreference: 'high-performance', alpha: false, failIfMajorPerformanceCaveat: false },
    { antialias: true, alpha: false },
    { antialias: false, alpha: false, preserveDrawingBuffer: false },
    { antialias: false, alpha: true, powerPreference: 'default' },
  ];
  let lastErr = null;
  for (const opts of attempts) {
    try {
      return new THREE.WebGLRenderer({ canvas, ...opts });
    } catch (err) {
      lastErr = err;
      console.warn('[boot] renderer attempt failed:', err && err.message);
    }
  }
  throw lastErr || new Error('WebGL unavailable');
}

let renderer;
try {
  renderer = createRenderer();
} catch (err) {
  // No WebGL at all. Say so in Persian instead of showing a blank page.
  console.error('[boot] no renderer:', err);
  showBootFailure('مرورگرت WebGL رو پشتیبانی نمی‌کنه یا خیلی قدیمیه');
  throw err;
}

// iOS drops contexts under memory pressure. Losing one is normal; ignoring
// it is not. Keep the player informed and let them reload into a fresh one.
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  console.warn('[gl] context lost');
  showBootFailure('حافظهٔ گوشی پر شد — صفحه رو دوباره باز کن');
}, false);

canvas.addEventListener('webglcontextrestored', () => {
  console.info('[gl] context restored');
  const fail = document.getElementById('loadFail');
  if (fail) fail.classList.add('hidden');
}, false);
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
// The renderer is opaque (alpha:false), so the scene MUST own a background.
// Leaving it null meant scene.background.lerp() threw on the very first
// animation frame — the requestAnimationFrame chain died and the player was
// left staring at the CSS body colour (the "blue page").
scene.background = new THREE.Color(0xa8d8f0);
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

// a real night sky: only visible once the day cycle darkens
const STAR_COUNT = 420;
const starGeo = new THREE.BufferGeometry();
const starPos = new Float32Array(STAR_COUNT * 3);
for (let i = 0; i < STAR_COUNT; i++) {
  // a dome above the island, biased away from the horizon haze
  const a = Math.random() * Math.PI * 2;
  const up = 0.18 + Math.random() * 0.82;
  const r = 300;
  const flat = Math.sqrt(1 - up * up);
  starPos[i * 3] = Math.cos(a) * flat * r;
  starPos[i * 3 + 1] = up * r;
  starPos[i * 3 + 2] = Math.sin(a) * flat * r;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const skyStars = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: false })
);
skyStars.visible = false;
skyStars.frustumCulled = false;
scene.add(skyStars);

// ---------------------------------------------------------------- world
setLoading(8, 'در حال ساختن جزیره...');
await nextFrame();
const world = buildWorld(scene);
setLoading(45, 'کاشتن قارچ‌ها و درخت‌ها... 🍄');
await nextFrame();

// "drop your own song" player shares the game's audio graph
{
  const g = getAudioGraph();
  if (g) Track.initTrackPlayer(g.ctx, g.master);
}

const friend = new PandaFriend(scene, { x: -12, z: 12 });
// Elham's friend Naseem lives near the birthday plaza
const naseem = new NaseemFriend(scene, { x: 4, z: 11 });
naseem.onSelfie = () => {
  SFX.shutter();
  const np = naseem.headWorld();
  spawnBurst(np, 0xffffff, 12, 1.8);
  sprites.spawn(np, 'sparkle', 2);
};

// ---- fancy fx systems ----
const particles = new ParticleSystem(scene, LOW_POWER ? 500 : 900);
const sprites = new RisingSprites(scene, 40);
const confetti = new ConfettiRain();

const player = new Player(scene);
const wardrobe = new Wardrobe(player);
const skyEvents = new SkyEvents(scene);

/* ---- landmark activities: each landmark is something you can DO ---- */
const GROVE_POS = { x: -30, z: -26 };
const LAKE_POS = { x: 32, z: -10 };
const HILL_POS = { x: 24, z: 30 };
const BEACH_POS = { x: -30, z: 24 };
const bouncePad = new BouncePad(scene, GROVE_POS.x, GROVE_POS.z);
const skipStones = new SkipStones(scene, LAKE_POS.x, LAKE_POS.z);
const starCatch = new StarCatch(scene, HILL_POS.x, HILL_POS.z);
const digSite = new DigSite(scene, BEACH_POS.x, BEACH_POS.z);

const eventActivities = new EventActivities(scene, {
  isMoving: () => (player.speedFactor || 0) > 0.15,
});

/* birds over the island, fish in the lake — the world moves even when
   the player stands still */
const rippleRings = [];
const livingIsland = new LivingIsland(scene, {
  lake: { x: 32, z: -20, y: -0.9, radius: 6.5 },
});
livingIsland.onFishJump = (pos) => {
  // a ripple ring where one broke the surface, so the lake is readable
  // from a distance even if you never see the fish itself
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.34, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(pos.x, -0.82, pos.z);
  scene.add(ring);
  const born = performance.now();
  rippleRings.push({ ring, born });
  if (rippleRings.length > 8) {
    const old = rippleRings.shift();
    scene.remove(old.ring);
    old.ring.geometry.dispose();
    old.ring.material.dispose();
  }
};

/* ---- day cycle: the island has its own weather clock ---- */
const dayCycle = new DayCycle({ start: 0.45 });
dayCycle.onPhaseChange = (name) => {
  // only announce the pretty ones; nobody needs a toast at 2 a.m.
  if (name === 'طلوع') showToast('🌅 آفتاب داره بالا می‌آد', 2200);
  else if (name === 'غروب') showToast('🌇 داره تاریک می‌شه...', 2200);
};

/* ---- hidden secrets: small things where nobody looks ---- */
const secrets = new Secrets(scene, { makeTexture: makeEmojiTexture });
secrets.onFind = (def) => {
  SFX.chime();
  showToast(`✨ ${def.emoji} ${def.name} پیدا شد!`, 2400);
  // a proper little moment: burst, stars, and the story of what it is
  spawnBurst(new THREE.Vector3(def.x, terrainHeight(def.x, def.z) + 1, def.z), 0xfff2c8, 40, 3.6);
  sprites.spawn(new THREE.Vector3(def.x, terrainHeight(def.x, def.z) + 1, def.z), 'sparkle', 8);
  setTimeout(() => {
    openDialog(def.emoji, def.name, def.finds);
  }, 700);
  refreshSecrets();
};
function refreshSecrets() {
  const el = $('secretCount');
  if (el) el.textContent = `${fa(secrets.foundCount)}/${fa(secrets.total)}`;
}
refreshSecrets();   // paint ۰/۷ before anything is found
secrets.onNearby = (def) => {
  // only a whisper, and only once per approach
  if (def) showToast(`🤫 ${def.hint}`, 2600);
};


/* ==================================================================
   EVENT SYSTEM — world events, festivals, quests, rewards
   ================================================================== */
const BASE_SKY = 0xa8d8f0;
const BASE_FOG = { color: 0xffe7d6, near: 55, far: 190 };
let skyLerp = 1;                 // 0 = fully in event palette
let targetSky = new THREE.Color(BASE_SKY);
let targetFog = new THREE.Color(BASE_FOG.color);
let targetNear = BASE_FOG.near;
let targetFar = BASE_FOG.far;
let targetSunTint = new THREE.Color(0xfff2d5);

let lastJumpCount = 0;
const events = new EventEngine({
  toast: (m, ms) => showToast(m, ms),
  onWorldEvent: (def, ended) => {
    if (def) {
      skyEvents.setActive(def.id);
      // meteors are the interactive one — tell the player exactly what to do
      if (def.id === 'meteor') {
        setTimeout(() => showToast('🌠 روی آسمون بزن تا شهاب بیاد پایین!', 2600), 900);
      }
      skyLerp = 0;
      targetSky.set(def.sky);
      targetFog.set(def.fog);
      targetSunTint.set(def.sunTint);
      targetNear = def.id === 'fog' ? 12 : 55;
      targetFar = def.id === 'fog' ? 90 : 190;
      showEventBanner(def);
    } else {
      skyEvents.setActive(null);
      targetSky.set(BASE_SKY);
      targetFog.set(BASE_FOG.color);
      targetSunTint.set(0xfff2d5);
      targetNear = BASE_FOG.near;
      targetFar = BASE_FOG.far;
      hideEventBanner();
    }
  },
  onFestival: (def, quest, ended) => {
    if (def) {
      showEventBanner(def, quest);
      // a festival lights its own landmark
      const lm = LANDMARKS.find((l) => l.id === def.landmark);
      if (lm) {
        spawnBurst(new THREE.Vector3(lm.x, terrainHeight(lm.x, lm.z) + 2.5, lm.z), def.tint, 60, 5);
        sprites.spawn(new THREE.Vector3(lm.x, terrainHeight(lm.x, lm.z) + 2, lm.z), 'star', 6);
      }
    } else {
      hideEventBanner();
    }
  },
  onQuestStart: (def) => {
    showQuestCard(def);
    showToast(`${def.icon} مأموریت جدید: ${def.hint}`, 2800);
  },
  onQuestProgress: (q) => updateQuestCard(q),
  onQuestDone: (def) => {
    const card = $('questCard');
    if (card) {
      card.classList.add('done');
      setTimeout(() => card.classList.remove('done'), 700);
    }
    SFX.fanfare();
    spawnBurst(new THREE.Vector3(player.pos.x, player.pos.y + 2.2, player.pos.z), 0xffd93d, 46, 4);
    sprites.spawn(new THREE.Vector3(player.pos.x, player.pos.y + 2, player.pos.z), 'star', 6);
    confetti.rain(80);
    player.celebrate();
    setTimeout(() => {
      if (!events.quest) hideQuestCard();
    }, 2600);
  },
  onStateChange: () => refreshAlbum(),
});

// meteors feed the 'wish on a shooting star' quest
skyEvents.onMeteor = () => {
  events.counters.meteor += 1;
  if (events.quest && events.quest.def.counter === 'meteor') {
    events.quest.count += 1;
    events.opts.onQuestProgress?.(events.quest);
    if (events.quest.count >= events.quest.def.goal) events.finishQuest();
  }
  // No sound on spawn. A meteor appears ~3x/second during a shower, so any
  // per-meteor cue is a permanent drone; the streak is visible enough on
  // its own. The reward sound for actually catching one is played below.
};

/* ---- banner ---- */
let bannerTimer = null;
function showEventBanner(def, quest = null) {
  const el = $('eventBanner');
  $('eventEmoji').textContent = def.emoji;
  $('eventTitle').textContent = def.name;
  $('eventDesc').textContent = def.blurb || '';
  $('eventTimer').textContent = fa(Math.ceil(def.dur || 75));
  el.classList.remove('hidden');
  requestAnimationFrame(() => el.classList.add('show'));
}
function hideEventBanner() {
  const el = $('eventBanner');
  if (el) {
    el.classList.remove('show');
    setTimeout(() => el.classList.add('hidden'), 400);
  }
}

/* ---- quest card ---- */
function showQuestCard(def) {
  const card = $('questCard');
  $('questIcon').textContent = def.icon;
  $('questTitle').textContent = def.name;
  $('questHint').textContent = def.hint;
  $('questCount').textContent = `${fa(0)}/${fa(def.goal)}`;
  $('questFill').style.width = '0%';
  card.classList.remove('hidden');
  requestAnimationFrame(() => card.classList.add('show'));
}
function updateQuestCard(q) {
  const def = q.def || q;
  const count = q.count ?? 0;
  $('questCount').textContent = `${fa(count)}/${fa(def.goal)}`;
  $('questFill').style.width = `${Math.min(100, (count / def.goal) * 100)}%`;
}
function hideQuestCard() {
  const card = $('questCard');
  if (!card) return;
  card.classList.remove('show');
  setTimeout(() => card.classList.add('hidden'), 400);
}

/* ---- album ---- */
const STAMP_LABELS = {
  'reward:hat:crown': '👑 تاج',
  'reward:hat:mushroom': '🍄 قارچ',
  'reward:hat:star': '⭐ ستاره',
  'reward:hat:metal': '🤘 متال',
  'reward:hat:bolt': '⚡ آذرخش',
  'reward:hat:flower': '🌸 گل',
  'reward:outfit:party': '🎉 جشن',
  'reward:outfit:beach': '🏖 ساحل',
  'reward:outfit:aurora': '🌌 شفق',
  'reward:outfit:birthday': '🎂 تولد',
};

function refreshAlbum() {
  if ($('albumModal')?.classList.contains('hidden')) return;
  const owned = new Set(events.rewards);

  // hats
  const hatsEl = $('albumHats');
  hatsEl.innerHTML = '';
  for (const [id, def] of Object.entries(HATS)) {
    const has = owned.has(`hat:${id}`);
    const on = wardrobe.wearing.hat === id;
    const el = document.createElement('button');
    el.className = `album-item${has ? '' : ' locked'}${on ? ' on' : ''}`;
    el.innerHTML = `<span>${def.emoji}</span><small>${def.name}</small>`;
    if (has) {
      el.onclick = () => {
        wardrobe.wearHat(on ? null : id);
        refreshAlbum();
        SFX.ui();
      };
    }
    hatsEl.appendChild(el);
  }

  // outfits
  const outfitsEl = $('albumOutfits');
  outfitsEl.innerHTML = '';
  for (const [id, def] of Object.entries(OUTFITS)) {
    const has = owned.has(`outfit:${id}`);
    const on = wardrobe.wearing.outfit === id;
    const el = document.createElement('button');
    el.className = `album-item${has ? '' : ' locked'}${on ? ' on' : ''}`;
    el.innerHTML = `<span>${def.emoji}</span><small>${def.name}</small>`;
    if (has) {
      el.onclick = () => {
        wardrobe.wearOutfit(on ? null : id);
        refreshAlbum();
        SFX.ui();
      };
    }
    outfitsEl.appendChild(el);
  }

  // stamps
  const stampsEl = $('albumStamps');
  stampsEl.innerHTML = '';
  const stamps = [...events.stamps];
  for (const s of stamps) {
    const label = STAMP_LABELS[s] || (s.startsWith('festival:') ? '🎪 جشنواره' : s.startsWith('quest:') ? '📜 مأموریت' : '🏅');
    const el = document.createElement('span');
    el.className = 'stamp';
    el.textContent = label;
    stampsEl.appendChild(el);
  }
  $('albumEmpty').classList.toggle('hidden', stamps.length > 0 || events.rewards.size > 0);
  $('albumSub').textContent = `${fa(events.completedQuests.size)} مأموریت • ${fa(events.rewards.size)} جایزه`;
}

function openAlbum() {
  toggleOverlay('menu', false);
  toggleOverlay('albumModal', true);
  refreshAlbum();
}

$('menuAlbum').onclick = openAlbum;
$('albumBtn').onclick = openAlbum;
$('albumClose').onclick = () => toggleOverlay('albumModal', false);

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

function spawnBurst(origin, color = 0xffd93d, count = 26, spread = 3.2) {
  particles.burst(origin, {
    count,
    color,
    speed: spread * 0.85,
    size: 0.11,
    life: 1.0,
    spread: 0.9,
    up: 0.75,
  });
}

function updateBursts(dt) {
  // particles are advanced by the main loop via particles.update(dt)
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
  showToast('خوش اومدی الهام! 🐼 نسیم هم اومده!');
  const origin = new THREE.Vector3(player.pos.x, player.pos.y + 1.6, player.pos.z);
  spawnBurst(origin, 0xff8fab, 60, 5.4);
  sprites.spawn(origin, 'heart', 8);
  sprites.spawn(origin, 'sparkle', 6);
  player.celebrate();
  confetti.rain(70);
  SFX.fanfare();
};

$('soundBtn').onclick = () => {
  musicOn = !musicOn;
  if (musicOn && isMuted()) setMuted(false);   // turning music on lifts a hard mute
  if (metalMode) {
    if (musicOn) startMetal();
    else stopMetal();
  } else if (balladMode) {
    if (musicOn) startBallad();
    else stopBallad();
  } else {
    setMusicEnabled(musicOn);
  }
  syncSoundBtn();
  showToast(musicOn ? 'موسیقی روشن شد 🎵' : 'موسیقی خاموش شد 🔇', 1400);
};

function startMusic() {
  if (musicOn) return;
  musicOn = true;
  setMusicEnabled(true);
  startAmbience();
  syncSoundBtn();
}

/** The little speaker in the HUD: off means the player silenced everything. */
function syncSoundBtn() {
  const btn = $('soundBtn');
  if (btn) btn.textContent = isMuted() ? '🔇' : musicOn ? '🔊' : '🔈';
}

$('helpBtn').onclick = () => {
  helpSeen = true;
  openDialog(
    '🐼',
    'راهنمای دنیای الهام',
    'جوی‌استیک: حرکت • کشیدن انگشت: چرخش دوربین • ⚡: پرش • نزدیک جای خاص که شدی دکمه 🤚 ظاهر می‌شه.\n\n🗺️ هر شش جا یه کار واقعی داره:\n🍄 جنگل قارچ‌ها — بپر روی قارچ‌های فنری\n✨ دریاچه — سنگ بنداز رو آب\n⭐ تپه — ستاره‌های افتاده رو بگیر\n🐚 ساحل — شن‌ها رو بکن و گنج پیدا کن\n🎸 باغ متال — بند، دکمهٔ راک، گیتار، آهنگ خودت\n🎂 میدان تولد — شمع‌ها رو فوت کن\n\n🌠 موقع بارش شهاب، روی آسمون بزن و شهاب‌ها رو بگیر!\n🔍 هفت تا چیز کوچیک توی جزیره قایم شده — شمارنده‌ش بالای صفحه‌ست. هرکدوم یه داستان کوچیک داره.\n👋 نسیم هم نزدیک میدان تولده — برو سلامش کن.\n\n🔊 اگه صدا اذیتت کرد: منو → تنظیم صدای بازی. اونجا می‌تونی موسیقی و افکت‌ها رو جدا کم کنی یا کلاً قطع کنی.\n🌇 جزیره خودش شب و روز داره — یه بار غروبش رو ببین.'
  );
};

$('menuBtn').onclick = () => toggleOverlay('menu', true);

// ---------------------------------------------------------- custom track
function openTrackModal() {
  toggleOverlay('menu', false);
  toggleOverlay('trackModal', true);
  refreshTrackUI();
}

function refreshTrackUI() {
  const loaded = Track.hasTrack();
  $('trackPick').classList.toggle('hidden', loaded);
  $('trackLoaded').classList.toggle('hidden', !loaded);
  if (!loaded) return;
  const info = Track.trackInfo();
  $('trackName').textContent = info.name;
  $('trackInfo').textContent = `${faTime(info.duration)} • ${info.bpm ? '~' + info.bpm + ' BPM' : 'ریتم نامشخص'}`;
  $('trackPlay').textContent = info.playing ? '▶ در حال پخش' : '▶ پخش';
  $('trackPlay').disabled = info.playing;
}

function faTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

$('menuTrack').onclick = openTrackModal;
$('trackClose').onclick = () => {
  toggleOverlay('trackModal', false);
  if (Track.isTrackPlaying()) toggleOverlay('menu', false);
};

// the file picker
$('trackFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  await handleTrackFile(file);
  e.target.value = '';
});

async function handleTrackFile(file) {
  const status = $('trackStatus');
  const bar = $('trackBar');
  const txt = $('trackStatusText');
  status.classList.remove('hidden');
  $('trackPick').classList.add('hidden');
  try {
    const info = await Track.loadTrackFile(file, (p, msg) => {
      bar.style.width = `${Math.round(p * 100)}%`;
      txt.textContent = msg;
    });
    status.classList.add('hidden');
    refreshTrackUI();
    showToast(`🎵 «${info.name}» آماده شد! دکمهٔ پخش رو بزن`, 2600);
    if (balladMode) toggleBallad();          // make room for the real song
    if (metalMode) toggleMetal();
  } catch (err) {
    status.classList.add('hidden');
    $('trackPick').classList.remove('hidden');
    showToast(`⚠️ ${err.message || 'فایل باز نشد'}`, 3200);
  }
}

// drag & drop the file onto the picker
{
  const drop = $('trackPick');
  ['dragenter', 'dragover'].forEach((ev) =>
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add('dragover');
    })
  );
  ['dragleave', 'drop'].forEach((ev) =>
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.remove('dragover');
    })
  );
  drop.addEventListener('drop', (e) => {
    const f = e.dataTransfer?.files?.[0];
    if (f) handleTrackFile(f);
  });
}

$('trackPlay').onclick = () => {
  if (!Track.hasTrack()) return;
  if (musicOn) {
    musicOn = false;
    setMusicEnabled(false);
  }
  stopMetal();
  stopBallad();
  world.metalArena.band.setMode('live');
  Track.playTrack(0);
  refreshTrackUI();
  showToast('🎸 بند با آهنگ خودت می‌رقصه!', 2200);
};

$('trackStop').onclick = () => {
  Track.stopTrack(0.3);
  world.metalArena.band.setMode('idle');
  refreshTrackUI();
};

$('trackClear').onclick = () => {
  Track.clearTrack();
  world.metalArena.band.setMode('idle');
  refreshTrackUI();
  showToast('آهنگ حذف شد', 1600);
};

$('menuClose').onclick = () => toggleOverlay('menu', false);
$('menuMusic').onclick = () => {
  musicOn = !musicOn;
  if (musicOn && isMuted()) setMuted(false);
  if (metalMode) {
    if (musicOn) startMetal();
    else stopMetal();
  } else if (balladMode) {
    if (musicOn) startBallad();
    else stopBallad();
  } else {
    setMusicEnabled(musicOn);
  }
  syncSoundBtn();
  showToast(musicOn ? 'موسیقی روشن شد 🎵' : 'موسیقی خاموش شد 🔇', 1400);
  toggleOverlay('menu', false);
};
/* ==================================================================
   SOUND SETTINGS
   Three sliders + a hard mute, saved so a player who hates a sound
   only has to turn it down once.
   ================================================================== */
const SOUND_KEY = 'elham-sound-v1';

const faPct = (v) => `${Math.round(v * 100).toLocaleString('fa-IR')}٪`;

function loadSoundPrefs() {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p && typeof p === 'object' ? p : null;
  } catch (_) {
    return null;
  }
}

function saveSoundPrefs() {
  try {
    localStorage.setItem(
      SOUND_KEY,
      JSON.stringify({
        music: getVolume('music'),
        sfx: getVolume('sfx'),
        ambience: getVolume('ambience'),
        muted: isMuted(),
      })
    );
  } catch (_) { /* private mode */ }
}

/** Paint a slider's filled track and its Persian percentage label. */
function paintVol(suffix, key) {
  const input = $(`vol${suffix}`);
  const label = $(`vol${suffix}Val`);
  const v = getVolume(key);
  if (input) {
    input.value = String(Math.round(v * 100));
    input.style.setProperty('--fill', `${Math.round(v * 100)}%`);
  }
  if (label) label.textContent = faPct(v);
}

function paintMuteBtn() {
  const b = $('muteToggle');
  if (!b) return;
  const m = isMuted();
  b.textContent = m ? '🔊 صدا رو برگردون' : '🔇 قطع کامل صدا';
  b.classList.toggle('off', m);
}

function refreshSoundUI() {
  paintVol('Music', 'music');
  paintVol('Sfx', 'sfx');
  paintVol('Amb', 'ambience');
  paintMuteBtn();
}

function wireSoundUI() {
  // restore before anything plays
  const prefs = loadSoundPrefs();
  if (prefs) {
    if (typeof prefs.music === 'number') setVolume('music', prefs.music);
    if (typeof prefs.sfx === 'number') setVolume('sfx', prefs.sfx);
    if (typeof prefs.ambience === 'number') setVolume('ambience', prefs.ambience);
    if (prefs.muted) setMuted(true);
  }
  refreshSoundUI();

  const bind = (id, key) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('input', () => {
      const v = Number(el.value) / 100;
      setVolume(key, v);
      el.style.setProperty('--fill', `${el.value}%`);
      const label = $(`${id}Val`);
      if (label) label.textContent = faPct(v);
      saveSoundPrefs();
    });
    // a small confirmation tick when the finger lifts, not on every pixel
    el.addEventListener('change', () => SFX.ui());
  };

  bind('volMusic', 'music');
  bind('volSfx', 'sfx');
  bind('volAmb', 'ambience');

  const mute = $('muteToggle');
  if (mute) {
    mute.onclick = () => {
      setMuted(!isMuted());
      paintMuteBtn();
      saveSoundPrefs();
      if (!isMuted()) SFX.ui();
    };
  }
}

$('menuSound').onclick = () => {
  toggleOverlay('menu', false);
  refreshSoundUI();
  toggleOverlay('soundModal', true);
};
$('soundClose').onclick = () => toggleOverlay('soundModal', false);

wireSoundUI();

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
  const wp = new THREE.Vector3(player.pos.x, player.pos.y + 2, player.pos.z);
  spawnBurst(wp, 0xff8fab, 70, 5);
  spawnBurst(wp, 0xffd93d, 60, 4.4);
  spawnBurst(wp, 0x74c69d, 40, 3.6);
  sprites.spawn(wp, 'heart', 10);
  sprites.spawn(wp, 'star', 8);
  sprites.spawn(wp, 'mushroom', 6);
  sprites.spawn(wp, 'panda', 3);
  player.celebrate();
  confetti.rain(140);
  SFX.fanfare();
};

// metal mode ---------------------------------------------------------------
let metalMode = false;
function toggleMetal() {
  metalMode = !metalMode;
  balladMode = false;
  if (metalMode) {
    stopBallad();
    metalMode = true;
    startMetal();
    stopMusicSoft();
    world.metalArena.band.setMode('thrash');
    world.metalArena.press();
    const c = world.metalArena.center;
    spawnBurst(new THREE.Vector3(c.x, c.y + 1.6, c.z), 0x8a2be2, 60, 5.2);
    spawnBurst(new THREE.Vector3(c.x, c.y + 3.2, c.z), 0xffd93d, 30, 3.6);
    sprites.spawn(new THREE.Vector3(c.x, c.y + 2, c.z), 'star', 8);
    player.celebrate();
    showToast('🤘 آهنگ متال! پاندای هدبنگر!', 2200);
  } else {
    stopMetal();
    world.metalArena.band.setMode('idle');
    if (musicOn) setMusicEnabled(true);
    showToast('🎵 برگشتیم به آهنگ جزیره', 1600);
  }
}

/* ---------------- ballad mode: the slow song ---------------- */
let balladMode = false;
function toggleBallad() {
  balladMode = !balladMode;
  metalMode = false;
  if (balladMode) {
    stopMetal();
    startBallad();
    stopMusicSoft();
    world.metalArena.band.setMode('ballad');
    world.metalArena.press();
    const c = world.metalArena.center;
    spawnBurst(new THREE.Vector3(c.x, c.y + 1.8, c.z), 0xffd9a0, 44, 3.6);
    spawnBurst(new THREE.Vector3(c.x, c.y + 3.0, c.z), 0xfff2d4, 22, 2.6);
    sprites.spawn(new THREE.Vector3(c.x, c.y + 2.2, c.z), 'sparkle', 8);
    player.celebrate();
    showToast('🕯 آهنگ آروم بند... گوش کن 🎸', 2400);
  } else {
    stopBallad();
    world.metalArena.band.setMode('idle');
    if (musicOn) setMusicEnabled(true);
    showToast('🎵 برگشتیم به آهنگ جزیره', 1600);
  }
}
function stopMusicSoft() {
  // keep the island tune running quietly under the metal
  setMusicEnabled(false);
}

// interactions ------------------------------------------------------------
function interact() {
  if (!nearInteractable) return;
  const u = nearInteractable.userData;
  if (u.type === 'rock') {
    toggleMetal();
    return;
  }
  if (u.type === 'ballad') {
    toggleBallad();
    return;
  }
  if (u.type === 'naseem') {
    naseem.react();
    events.bump('naseem');
    SFX.chime();
    SFX.sparkle();
    const np = naseem.headWorld();
    spawnBurst(np, 0xffb3c6, 30, 3.0);
    spawnBurst(np, 0xffe08a, 14, 2.2);
    sprites.spawn(np, 'heart', 7);
    sprites.spawn(np, 'star', 3);
    player.celebrate();
    showToast(pickNaseemLine(), 2600);
    return;
  }
  if (u.type === 'guitar') {
    // strum it! power chord + sparks
    SFX.powerChord();
    player.celebrate();
    const gp = (nearInteractable.userData.worldPos || nearInteractable.position).clone();
    spawnBurst(gp, 0x8a2be2, 30, 3.2);
    spawnBurst(gp, 0xffd93d, 16, 2.4);
    sprites.spawn(gp, 'star', 5);
    showToast('🎸 بوم! پاندای راک‌استار!', 1800);
    return;
  }
  if (u.type === 'landmark') {
    const lm = u.landmark;

    /* ---------- each landmark is a real activity ---------- */
    if (lm.id === 'grove') {
      // the bounce pad does the launching; here we just tell you how
      if (bouncePad.isOn(player.pos.x, player.pos.z)) {
        showToast('🍄 روی قارچ‌های فنری بپر! خودش می‌فرستت بالا', 2400);
      } else {
        showToast('🍄 برو وسط حلقهٔ قارچ‌ها و بپر!', 2400);
      }
      SFX.pop();
      return;
    }

    if (lm.id === 'lake') {
      const dir = player.facing;
      const skips = skipStones.throwStone(Math.sin(dir), Math.cos(dir));
      if (skips) {
        SFX.ui();
        showToast(`✨ سنگ پرید — ${fa(skips)} پرش!`, 2000);
        spawnBurst(new THREE.Vector3(lm.x, terrainHeight(lm.x, lm.z) + 1.2, lm.z), 0x7fdbff, 18, 2.2);
      } else {
        showToast('یه لحظه صبر کن...', 1200);
      }
      return;
    }

    if (lm.id === 'hill') {
      // start a round of star catching
      starCatch.spawnTimer = 0.1;
      showToast('⭐ ستاره‌ها دارن می‌افتن! بدو بگیرشون', 2600);
      SFX.chime();
      openDialog(lm.emoji, lm.name, 'ستاره‌های طلایی از آسمون می‌افتن. بدو و لمسشون کن! هر چی بیشتر بگیری، بهتر.');
      return;
    }

    if (lm.id === 'beach') {
      const spot = digSite.nearestSpot(player.pos.x, player.pos.z);
      const found = digSite.dig(spot);
      if (found) {
        SFX.pop();
        SFX.collect();
        spawnBurst(found.world, found.color, 30, 3);
        spawnBurst(found.world, 0xffe9b0, 14, 1.8);
        sprites.spawn(found.world, 'sparkle', 3);
        events.bump('beachTreasure');
        showToast(`${found.emoji} ${found.name} پیدا کردی!`, 2400);
        player.celebrate();
      } else {
        showToast('🐚 یه جای خالی پیدا کن و روش بایست', 2000);
      }
      return;
    }

    openDialog(lm.emoji, lm.name, lm.blurb);
    if (lm.id === 'metal') {
      SFX.powerChord();
      spawnBurst(new THREE.Vector3(lm.x, 2.5, lm.z), 0x8a2be2, 40, 4.2);
      player.celebrate();
      showToast('🤘 به باغ متال خوش اومدی الهام!', 2400);
    } else {
      SFX.chime();
    }
    const baseY = nearInteractable.position.y || 2;
    spawnBurst(new THREE.Vector3(lm.x, baseY + 2.6, lm.z), lm.color, 30, 3.4);
    if (!lm.seen) {
      lm.seen = true;
      events.bump('landmark');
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

function animateFrame() {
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

  // world + panda friend + fx
  world.update(time, dt);
  // ---- event engine tick ----
  if ((player.jumpCount || 0) > (lastJumpCount || 0)) {
    events.bump('jump', (player.jumpCount || 0) - (lastJumpCount || 0));
    lastJumpCount = player.jumpCount || 0;
  }
  events.update(dt, player.pos);

  // metalTime quest counter grows while metal mode plays
  if (metalMode) events.counters.metalTime += dt;
  // festival countdowns shown in the banner
  if (events.festival) {
    const el = $('eventTimer');
    if (el) el.textContent = fa(Math.ceil(events.festival.timeLeft));
  } else if (events.world) {
    const el = $('eventTimer');
    if (el) el.textContent = fa(Math.ceil(events.world.timeLeft));
  }

  // ---- palette: world events win, otherwise the day cycle drives it ----
  //
  // Two systems want the sky: a running world event paints its own
  // palette for ~45 s, and the day cycle wants to keep the light moving.
  // Letting them both write turns the sky into mud, so an active event
  // always wins and the day cycle is simply paused for its duration.
  skyLerp = Math.min(1, skyLerp + dt * 0.5);
  dayCycle.update(events.world || events.festival ? 0 : dt);
  const evtActive = !!events.world;
  const k = Math.min(1, dt * 0.9);
  try {
    const wantSky = evtActive ? targetSky : dayCycle.sky;
    const wantFog = evtActive ? targetFog : dayCycle.fog;
    const wantNear = evtActive ? targetNear : dayCycle.fogNear;
    const wantFar = evtActive ? targetFar : dayCycle.fogFar;
    const wantSun = evtActive ? targetSunTint : dayCycle.sun;

    if (scene.background && scene.background.isColor) {
      scene.background.lerp(wantSky, k);
    } else if (!scene.background) {
      scene.background = wantSky.clone();
    }
    if (scene.fog) {
      scene.fog.color.lerp(wantFog, k);
      scene.fog.near += (wantNear - scene.fog.near) * k;
      scene.fog.far += (wantFar - scene.fog.far) * k;
    }
    if (sun && sun.color) sun.color.lerp(wantSun, k);

    if (!evtActive) {
      // the lights themselves only follow the clock when nothing is
      // overriding the mood
      sun.intensity += (dayCycle.sunI - sun.intensity) * k;
      hemi.intensity += (dayCycle.hemiI - hemi.intensity) * k;
      hemi.color.lerp(dayCycle.hemiSky, k);
      hemi.groundColor.lerp(dayCycle.hemiGround, k);
      rim.color.lerp(dayCycle.rim, k);
      rim.intensity = 0.65 * (0.5 + dayCycle.stars * 0.9);
      skyStars.visible = dayCycle.stars > 0.3;
      skyStars.material.opacity = 0.35 + dayCycle.stars * 0.6;
    }
    skyEvents.update(dt, time, camera.position);
  } catch (err) {
    // cosmetic subsystem must never kill the render loop
    console.warn('palette blend skipped:', err);
  }

  // wardrobe idle animation
  wardrobe.update(dt, time);

  // ---- landmark activities ----
  bouncePad.update(dt, time, player.pos);
  skipStones.update(dt, time);
  starCatch.update(dt, time);
  digSite.update(dt, time);

  // the bounce pad launches you when you land on it
  if (started && player.onGround && bouncePad.isOn(player.pos.x, player.pos.z)) {
    const launch = bouncePad.tryBounce();
    if (launch) {
      player.vel.y = launch;
      player.onGround = false;
      player.squashVel = -9;
      SFX.jump();
      const bp = new THREE.Vector3(player.pos.x, player.pos.y + 0.6, player.pos.z);
      spawnBurst(bp, 0xa8ffc8, 34, 3.4);
      spawnBurst(bp, 0xff6b6b, 12, 2.2);
      sprites.spawn(bp, 'mushroom', 4);
      showToast('🍄 بویینگ!', 1100);
    }
  }

  // catch falling stars on the hill
  if (started) {
    const caughtStar = starCatch.tryCatch(player.pos.x, player.pos.y, player.pos.z);
    if (caughtStar) {
      SFX.collect();
      spawnBurst(caughtStar, 0xffe066, 30, 3);
      sprites.spawn(caughtStar, 'star', 4);
      events.bump('hillStar');
      showToast(`⭐ ستاره گرفتی! (${fa(starCatch.caught)})`, 1400);
      player.celebrate();
    }
  }

  // ---- event mini-activities (pickups) ----
  if (events.world) {
    const picked = eventActivities.update(dt, time, player.pos, player.pos.y);
    for (const p of picked) {
      // Every pickup used to play the same sparkle, which made the shower
      // sound like a machine gun of arpeggios. Each kind gets its own cue.
      if (p.type === 'wish') {
        SFX.collect();
        spawnBurst(p.at, 0xfff2c8, 34, 3.2);
        sprites.spawn(p.at, 'star', 4);
        events.bump('wish');
        showToast('🌠 شهاب جمع شد!', 1600);
      } else if (p.type === 'petal') {
        SFX.softTick();
        spawnBurst(p.at, 0xffb3c6, 12, 1.6);
        events.bump('petal');
      } else if (p.type === 'fogMushroom') {
        SFX.chime();
        spawnBurst(p.at, 0x7dffd0, 26, 2.6);
        sprites.spawn(p.at, 'mushroom', 3);
        events.bump('fogFind');
        showToast('🍄 قارچ درخشان پیدا کردی!', 1600);
      } else if (p.type === 'aurora') {
        SFX.sparkle();
        spawnBurst(p.at, 0x7dffd0, 40, 3.4);
        spawnBurst(p.at, 0xb07cff, 20, 2.4);
        sprites.spawn(p.at, 'sparkle', 6);
        events.bump('auroraCharge');
        showToast('🌌 انرژی شفق!', 1600);
      } else {
        SFX.collect();
      }
    }
  }

  // ---- custom track: drive the band + stage lights from the real music ----
  if (Track.isTrackPlaying()) {
    const energy = Math.max(Track.currentEnergy(), Track.liveLoudness() * 1.4);
    world.metalArena.band.setEnergy(energy);
    world.metalArena.setEnergy?.(energy);
    // progress bar
    const pos = Track.trackPosition();
    const dur = Track.trackInfo().duration || 1;
    const fill = $('trackProgressFill');
    if (fill) fill.style.width = `${Math.min(100, (pos / dur) * 100)}%`;
  } else if (world.metalArena.band.getMode() === 'live') {
    world.metalArena.band.setEnergy(0);
  }

  // ---- living island: birds, fish, and their ripples ----
  livingIsland.update(dt);
  secrets.update(dt, time, player.pos);
  for (let i = rippleRings.length - 1; i >= 0; i--) {
    const r = rippleRings[i];
    const age = (performance.now() - r.born) / 1000;
    if (age > 1.4) {
      scene.remove(r.ring);
      r.ring.geometry.dispose();
      r.ring.material.dispose();
      rippleRings.splice(i, 1);
      continue;
    }
    const grow = 1 + age * 3.4;
    r.ring.scale.setScalar(grow);
    r.ring.material.opacity = 0.5 * (1 - age / 1.4);
  }

  friend.update(dt, player.pos);
  naseem.update(dt, player.pos, camera);
  particles.update(dt);
  sprites.update(dt);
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
        // event counters
        const kind = c.userData.kind || (c.userData.isStar ? 'star' : 'mushroom');
        events.bump(kind === 'star' ? 'star' : 'mushroom');
        if (c.userData.nearBeach) events.bump('beach');
        SFX.collect();
        const cp = new THREE.Vector3(c.position.x, c.position.y + 0.5, c.position.z);
        const col = c.userData.glow.material.color.getHex();
        spawnBurst(cp, col, 34, 3.2);
        spawnBurst(cp, 0xffffff, 10, 1.8);
        sprites.spawn(cp, 'star', 3);
        sprites.spawn(cp, 'sparkle', 2);
        player.celebrate();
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
    // Naseem is also greetable
    const naseemD = player.distanceTo(naseem.pos.x, naseem.pos.z);
    if (naseemD < 3.4 && naseemD < bestD) {
      best = { userData: { type: 'naseem' }, position: naseem.headWorld() };
      bestD = naseemD;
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
      } else if (best.userData.type === 'rock') {
        $('interactEmoji').textContent = '🤘';
        $('interactLabel').textContent = isMetalOn() ? 'خاموش کردن راک' : 'روشن کردن راک';
      } else if (best.userData.type === 'ballad') {
        $('interactEmoji').textContent = '🎵';
        $('interactLabel').textContent = isBalladOn() ? 'خاموش کردن آهنگ آروم' : 'آهنگ آروم بند';
      } else if (best.userData.type === 'guitar') {
        $('interactEmoji').textContent = '🎸';
        $('interactLabel').textContent = 'گیتار برقی';
      } else if (best.userData.type === 'naseem') {
        $('interactEmoji').textContent = '👋';
        $('interactLabel').textContent = 'سلام به نسیم';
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

/* ------------------------------------------------------------------
   One uncaught error inside a single frame used to stop the whole game:
   the rAF chain is only re-armed at the end of animateFrame(), so any
   throw left the player staring at a blank canvas. This wrapper keeps
   the loop alive no matter what, and only logs the first few failures.
   ------------------------------------------------------------------ */
let frameErrors = 0;
function animate() {
  try {
    animateFrame();
  } catch (err) {
    frameErrors++;
    if (frameErrors <= 3) console.error('frame error:', err);
    requestAnimationFrame(animate);
  }
}

function updateScore() {
  const fa = (n) => n.toLocaleString('fa-IR');
  $('scoreText').textContent = `${fa(collectedCount)} / ${fa(totalCollectibles)}`;
  $('scoreFill').style.width = `${(collectedCount / totalCollectibles) * 100}%`;

  // springy pop on the HUD card
  const card = document.querySelector('.hud-card');
  if (card) {
    card.classList.remove('pop');
    void card.offsetWidth;      // force reflow so the animation replays
    card.classList.add('pop');
  }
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
    SFX.sparkle();
    const hp = new THREE.Vector3(player.pos.x, player.pos.y + 1.9, player.pos.z);
    spawnBurst(hp, 0xff8fab, 22, 2.4);
    sprites.spawn(hp, 'sparkle', 4);
    sprites.spawn(hp, 'mushroom', 2);
    const msgs = [
      'سلام الهام! 👋',
      'تولدت مبارک! 🎂',
      'وای چه باحال! ✨',
      '🍄 قارچ دوست داری؟',
      'بیا بریم ماجراجویی! 🗺️',
      'این جزیره مال خودته! 🏝️',
    ];
    showToast(msgs[Math.floor(Math.random() * msgs.length)], 1600);
    return;
  }
  // did we tap Naseem? she loves the attention
  if (raycaster.intersectObject(naseem.group, true).length) {
    naseem.react();
    SFX.sparkle();
    SFX.pop();
    const np = naseem.headWorld();
    spawnBurst(np, 0xffb3c6, 26, 2.6);
    sprites.spawn(np, 'heart', 6);
    sprites.spawn(np, 'sparkle', 3);
    showToast(pickNaseemLine(), 2400);
    return;
  }

  // check world objects too
  const objs = [...world.collectibles, ...world.interactives];
  const worldHits = raycaster.intersectObjects(objs, true);
  if (worldHits.length) {
    SFX.pop();
    return;
  }

  // tapping the empty sky during a meteor shower = make a wish 🌠
  if (events.world?.def.id === 'meteor') {
    // project the tap onto the ground plane so the wish lands near you
    const ndcX = ndc.x;
    const ndcY = ndc.y;
    raycaster.setFromCamera(ndc, camera);
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -player.pos.y);
    const hitPoint = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(ground, hitPoint)) {
      const wish = eventActivities.makeWish(hitPoint.x, hitPoint.z);
      if (wish) {
        SFX.sparkle();
        showToast('🌠 یه آرزو فرستادم! صبر کن بیاد پایین', 1900);
        spawnBurst(new THREE.Vector3(hitPoint.x, 12, hitPoint.z), 0xfff2c8, 20, 4);
        return;
      }
    }
  }

  // in a petal shower, a tap gives a little swirl
  if (events.world?.def.id === 'petals') {
    SFX.sparkle();
    spawnBurst(new THREE.Vector3(player.pos.x, player.pos.y + 2, player.pos.z), 0xffb3c6, 16, 2.4);
  }
}

// Naseem's little lines — playful best-friend energy
const NASEEM_LINES = [
  'نسیم: الهام! بیا سلفی بگیریم 📸',
  'نسیم: این جزیره از عکس‌های من قشنگ‌تره! 😍',
  'نسیم: موهامو درست کردم؟ 💁‍♀️',
  'نسیم: تولدت مبارک الهام! 🎂',
  'نسیم: دیدی گفتم این هدیه فوق‌العادست؟ ✨',
  'نسیم: قارچ‌ها رو دیدی؟ خیلی بامزه‌ن! 🍄',
  'نسیم: بیا بریم استیج متال، اون‌جا خیلی باحاله 🤘',
];
function pickNaseemLine() {
  return NASEEM_LINES[Math.floor(Math.random() * NASEEM_LINES.length)];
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
