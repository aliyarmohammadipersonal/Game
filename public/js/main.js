/* اجرای اصلی بازی — لابی، ورودی، پیش‌بینی حرکت و HUD */
(function () {
'use strict';

const S = window.SHARED;
const $ = (id) => document.getElementById(id);

const canvas = $('game');
const lobby = $('lobby');
const hud = $('hud');
const statusEl = $('status');
const nameInput = $('nameInput');
const playBtn = $('playBtn');
const offlineBtn = $('offlineBtn');

const audio = new GameAudio();
/* نمونه شبکه در هر بار شروع بازی ساخته می‌شود (آنلاین یا آفلاین) */
let net = null;
/* رندرر هنگام ورود به بازی ساخته می‌شود (3D با fallback به 2D) */
let rend = null;

function enableButtons() {
  playBtn.disabled = false;
  if (offlineBtn) offlineBtn.disabled = false;
}

function disableButtons() {
  playBtn.disabled = true;
  if (offlineBtn) offlineBtn.disabled = true;
}

/* گزارش تشخیصی به سرور — می‌فهمیم چرا در مرورگر بازیکن 3D نشده */
function sendDiag(reason) {
  try {
    const log = $('connLog');
    if (!window.__webgl2Probe) {
      window.__webgl2Probe = (() => {
        try {
          const c = document.createElement('canvas');
          return !!c.getContext('webgl2');
        } catch { return false; }
      })();
    }
    fetch('/api/diag', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason,
        v: 7,
        href: location.href,
        create3d: typeof window.__createRenderer3D,
        threeReady: !!window.__threeReady,
        force2d: !!window.__FORCE_2D,
        webgl2: window.__webgl2Probe,
        fatal: (window.__fatalLog || []).slice(0, 8),
        log: log ? log.textContent.slice(0, 700) : '',
      }),
    }).catch(() => {});
  } catch { /* بی‌صدا */ }
}

function ensureRenderer() {
  if (rend) return rend;
  if (!window.__FORCE_2D && typeof window.__createRenderer3D === 'function') {
    try {
      rend = window.__createRenderer3D(canvas);
      logConn('گرافیک سه‌بعدی فعال شد ✓');
      sendDiag('render3d-ok');
      return rend;
    } catch (e) {
      logConn('3D در دسترس نیست (' + (e && e.message ? e.message : e) + ') — حالت 2D');
      sendDiag('render3d-throw');
    }
  } else if (!window.__FORCE_2D) {
    logConn('کتابخانه 3D لود نشد — حالت 2D');
    sendDiag('no-create3d');
  }
  rend = new Renderer(canvas);
  return rend;
}

/* ---------- وضعیت ---------- */

const game = {
  started: false,
  dead: false,
  respawnAt: 0,
  lastSnap: null,
  pred: { x: S.WORLD.w / 2, y: S.WORLD.h / 2, z: 0 },
  predV: { x: 0, y: 0, z: 0 }, // سرعت پیش‌بینی (افقی و عمودی)
  predGrounded: true,
  predJumping: false,
  predJumpAt: 0,
  jumpWasDown: false,
  jumpBuffered: false,
  keys: {},
  mouse: { x: 0, y: 0, down: false },
  inputAcc: 0,
  lastFireWasLocal: false,
  myLastShotAt: 0,
  pingTimer: null,
};

/* خواندن امن نام — storage ممکن است در iframe مسدود باشد (SecurityError) */
try {
  nameInput.value = localStorage.getItem('meydan_name') || '';
} catch {
  nameInput.value = '';
}

/* ---------- لابی ---------- */

function logConn(text) {
  try {
    const log = $('connLog');
    if (!log || !text) return;
    log.hidden = false;
    log.textContent += (log.textContent ? '\n' : '') + text;
  } catch { /* بی‌صدا */ }
}

function setStatus(text, isErr) {
  statusEl.textContent = text || '';
  statusEl.className = isErr ? 'status err' : 'status';
  if (text) logConn(text);
}

playBtn.addEventListener('click', () => start('online'));
if (offlineBtn) offlineBtn.addEventListener('click', () => start('offline'));
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') start('online'); });

function start(mode) {
  const name = nameInput.value.trim() || 'بازیکن';
  try { localStorage.setItem('meydan_name', name); } catch { /* بی‌صدا */ }
  disableButtons();
  setStatus(mode === 'offline' ? 'ساخت میدان آفلاین…' : 'در حال اتصال…');
  try {
    audio.init();
    audio.click();
  } catch { /* صدا اختیاری است */ }
  try {
    if (net && typeof net.destroy === 'function') net.destroy();
    if (mode === 'offline' && typeof window.__createOfflineNet === 'function') {
      net = window.__createOfflineNet();
    } else {
      net = new Net();
    }
    window.__net = net;
    wireNet(net);
    net.connect(name);
  } catch (e) {
    setStatus('خطا در شروع بازی: ' + (e && e.message ? e.message : e), true);
    enableButtons();
  }
}

function quitToLobby() {
  if (!game.started) return;
  try {
    if (net) {
      net._bye = true;
      if (typeof net.destroy === 'function') net.destroy();
      else if (net.ws) net.ws.close();
    }
  } catch { /* بی‌صدا */ }
  game.started = false;
  game.dead = false;
  if (game.pingTimer) { clearInterval(game.pingTimer); game.pingTimer = null; }
  hud.hidden = true;
  $('death').hidden = true;
  $('scoreboard').hidden = true;
  const cross = $('cross3d');
  if (cross) cross.hidden = true;
  lobby.classList.remove('hidden');
  setStatus('به لابی برگشتی — دوباره بازی کن!');
  enableButtons();
}

/* اتصال رویدادها به هر نمونه شبکه (آنلاین یا آفلاین) */
function wireNet(n) {
  n.on('stage', (s) => {
    if (s === 'ws') {
      setStatus('در حال اتصال…');
    } else if (s === 'fallback') {
      setStatus('اتصال مستقیم در دسترس نیست — در حال استفاده از حالت جایگزین…');
    } else if (s === 'offline') {
      setStatus('ساخت میدان آفلاین — روح‌ها در راه‌اند…');
    }
  });

  n.on('fail', (m) => {
    setStatus(m && m.msg ? m.msg : 'اتصال برقرار نشد — دوباره تلاش کن', true);
    enableButtons();
  });

  n.on('init', async () => {
    setStatus('');
    enableButtons();
    lobby.classList.add('hidden');
    hud.hidden = false;
    game.started = true;
    game.dead = false;
    const me = net.latest ? net.latest.players.find(p => p.id === net.id) : null;
    if (me) {
      game.pred.x = me.x; game.pred.y = me.y;
      game.pred.z = Number.isFinite(me.z) ? me.z : 0;
    }
    game.predV.x = 0; game.predV.y = 0;
    game.predV.z = me && Number.isFinite(me.vz) ? me.vz : 0;
    game.predGrounded = !me || me.gr == null || me.gr === 1;
    game.predJumping = false; game.predJumpAt = 0;
    game.jumpWasDown = false; game.jumpBuffered = false;

    // صبر کوتاه برای آماده شدن کتابخانه 3D
    if (!window.__FORCE_2D && typeof window.__createRenderer3D !== 'function' && window.__threeReady) {
      setStatus('آماده‌سازی گرافیک سه‌بعدی…');
      await Promise.race([
        window.__threeReady,
        new Promise(r => setTimeout(r, 2500)),
      ]);
    }
    ensureRenderer();
    if (rend) {
      rend.mouse.x = game.mouse.x;
      rend.mouse.y = game.mouse.y;
      rend.cam.x = game.pred.x;
      rend.cam.y = game.pred.y;
      // جبران اسنپ‌شات‌هایی که هنگام انتظار آمدند
      if (game.lastSnap) {
        rend.syncBullets(game.lastSnap);
        updateHud(game.lastSnap);
      }
    }
    setStatus('');

    audio.spawn();
    requestAnimationFrame(loop);
    if (game.pingTimer) clearInterval(game.pingTimer);
    game.pingTimer = setInterval(() => { if (net) net.ping(); }, 2000);
    net.ping();
  });

  n.on('full', (m) => {
    setStatus(m.msg || 'میدان پر است', true);
    enableButtons();
  });

  n.on('close', () => {
    const cross = $('cross3d');
    if (cross) cross.hidden = true;
    if (game.pingTimer) { clearInterval(game.pingTimer); game.pingTimer = null; }
    if (net && net._bye) return; // خروج داوطلبانه
    if (!game.started) {
      setStatus('اتصال قطع شد — دوباره تلاش کن', true);
      enableButtons();
      return;
    }
    game.started = false;
    hud.hidden = true;
    lobby.classList.remove('hidden');
    setStatus('اتصال بازی قطع شد!', true);
    enableButtons();
  });

  n.on('pong', (ms) => { $('ping').textContent = `پینگ: ${ms}ms`; });

  n.on('state', (snap) => {
    game.lastSnap = snap;
    if (!rend) return; // تا ساخت رندرر، فقط بافر می‌شود
    rend.syncBullets(snap);
    handleEvents(snap);
    updateHud(snap);
    if (!$('scoreboard').hidden) updateScoreboard();
  });
}

/* ---------- رویدادهای سرور ---------- */

function playerName(id, snap) {
  const p = snap.players.find(q => q.id === id);
  return p ? p.n : 'ناشناس';
}

function handleEvents(snap) {
  for (const ev of snap.ev) {
    switch (ev.k) {
      case 'hit': {
        if (ev.t === net.id) {
          // خوردن گلوله
          $('vignette').classList.add('flash');
          setTimeout(() => $('vignette').classList.remove('flash'), 120);
          rend.addShake(4);
          audio.hurt();
        } else {
          rend.spark(ev.x, ev.y, '#ffdd77', 6, 0.8);
          rend.floatText(ev.x, ev.y - 10, `-${ev.dmg}`, '#ffd166');
          const dx = ev.x - rend.cam.x, dy = ev.y - rend.cam.y;
          if (Math.hypot(dx, dy) < 700) audio.hit();
        }
        break;
      }
      case 'kill': {
        const killerName = ev.by === net.id ? 'تو' : playerName(ev.by, snap);
        addFeed(
          `<span class="killer">${esc(killerName)}</span> 🎯 <span class="victim">${esc(ev.n)}</span>`,
        );
        rend.deathBurst(ev.x, ev.y, ev.c || '#fff');
        rend.addShake(6);
        const dist = Math.hypot(ev.x - rend.cam.x, ev.y - rend.cam.y);
        if (ev.d === net.id) {
          game.dead = true;
          game.respawnAt = ev.ra;
          $('death').hidden = false;
          $('deathMsg').textContent = ev.by === net.id ? 'خودکشی!' : `${killerName} کشتت!`;
          audio.death();
          rend.addShake(12);
        } else {
          if (ev.by === net.id) {
            audio.kill();
            toast('کشته ثبت شد! 🎯');
          }
          if (dist < 900) audio.kill();
        }
        break;
      }
      case 'rsp': {
        if (ev.id === net.id) {
          game.dead = false;
          game.pred.x = ev.x;
          game.pred.y = ev.y;
          game.pred.z = 0;
          game.predV.x = 0;
          game.predV.y = 0;
          game.predV.z = 0;
          game.predGrounded = true;
          game.predJumping = false;
          game.jumpWasDown = false;
          game.jumpBuffered = false;
          $('death').hidden = true;
          audio.spawn();
          toast('دوباره متولد شدی');
        }
        break;
      }
      case 'pick': {
        const labels = {
          health: '💊 +۴۵ سلامتی',
          speed: '⚡ سرعت +۳۵٪',
          smg: '🔫 مسلسل!',
          shotgun: '💥 شات‌گان!',
          sniper: '🎯 تک‌تیرانداز!',
          rifle: '🔫 تفنگ تهاجمی!',
          revolver: '🔫 هفت‌تیر!',
          crossbow: '🏹 کمان پولادی!',
        };
        rend.rings.push({ x: ev.x, y: ev.y, r: 6, max: 46, life: 0.45, color: '#22d3ee' });
        if (ev.id === net.id) {
          audio.pickup();
          toast(labels[ev.ty] || 'آیتم!');
        }
        break;
      }
      case 'shot': {
        if (ev.id !== net.id) {
          const p = snap.players.find(q => q.id === ev.id);
          if (p) {
            const mx = p.x + Math.cos(ev.a) * (S.PLAYER.r + 8);
            const my = p.y + Math.sin(ev.a) * (S.PLAYER.r + 8);
            rend.muzzle(mx, my, ev.a, p.c);
            const dist = Math.hypot(p.x - rend.cam.x, p.y - rend.cam.y);
            audio.shoot(ev.w, dist / 900);
          }
        }
        break;
      }
      case 'wall': {
        rend.spark(ev.x, ev.y, '#8aa0c2', 3, 0.4);
        break;
      }
      case 'join': {
        if (ev.id !== net.id) addFeed(`<span class="killer">${esc(ev.n)}</span> وارد میدان شد`);
        break;
      }
      case 'leave': {
        addFeed(`<span class="victim">${esc(ev.n)}</span> خارج شد`);
        break;
      }
    }
  }
}

/* ---------- HUD ---------- */

const faDigits = (n) => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

function updateHud(snap) {
  const me = snap.players.find(p => p.id === net.id);
  if (!me) return;

  const frac = S.clamp(me.hp / 100, 0, 1);
  $('hpFill').style.width = (frac * 100) + '%';
  $('hpFill').classList.toggle('low', frac <= 0.35);
  $('hpText').textContent = faDigits(me.hp);

  const W = S.WEAPONS[me.w];
  $('weaponName').textContent = W.name;
  $('ammoText').textContent = faDigits(me.am) + ' / ' + faDigits(W.mag);
  $('reloadHint').hidden = !me.rl;

  const alive = snap.players.filter(p => p.al === 1).length;
  $('onlineCount').textContent = `${faDigits(alive)} بازیکن`;
}

function addFeed(html) {
  const feed = $('killfeed');
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.innerHTML = html;
  feed.prepend(item);
  while (feed.children.length > 6) feed.lastChild.remove();
  setTimeout(() => { item.style.opacity = '0'; }, 5000);
  setTimeout(() => item.remove(), 5600);
}

function toast(text) {
  const box = $('toasts');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.4s'; }, 1600);
  setTimeout(() => t.remove(), 2100);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/* ---------- جدول امتیازات ---------- */

function updateScoreboard() {
  const snap = game.lastSnap;
  if (!snap) return;
  const rows = [...snap.players].sort((a, b) => b.k - a.k || a.d - b.d);
  $('scoreBody').innerHTML = rows.map(p => `
    <tr class="${p.id === net.id ? 'me' : ''}">
      <td>${esc(p.n)}</td>
      <td>${faDigits(p.k)}</td>
      <td>${faDigits(p.d)}</td>
    </tr>`).join('');
}

/* ---------- ورودی ---------- */

/* آیا کلیدی نگه داشته شده؟ هم حرف (w) هم موقعیت فیزیکی (keyw)
   → با چیدمان فارسی/عربی هم WASD کار می‌کند */
function held(...names) {
  for (const n of names) if (game.keys[n]) return true;
  return false;
}

window.addEventListener('keydown', (e) => {
  if (!game.started) return;
  const k = e.key.toLowerCase();
  const c = (e.code || '').toLowerCase(); // موقعیت فیزیکی — مستقل از چیدمان
  game.keys[k] = true;
  if (c) game.keys[c] = true;
  if (c === 'space') {
    e.preventDefault(); // از اسکرول صفحه جلوگیری کن
    if (!e.repeat) game.jumpBuffered = true;
  }
  if (k === 'tab' || c === 'tab') {
    e.preventDefault();
    $('scoreboard').hidden = false;
    updateScoreboard();
  }
  if (k === 'r' || c === 'keyr') audio.reload();
  if (k === 'escape' || c === 'escape') quitToLobby();
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  const c = (e.code || '').toLowerCase();
  game.keys[k] = false;
  if (c) game.keys[c] = false;
  if (k === 'tab' || c === 'tab') $('scoreboard').hidden = true;
});

window.addEventListener('blur', () => {
  game.keys = {};
  game.mouse.down = false;
  game.jumpBuffered = false;
  game.jumpWasDown = false;
});

canvas.addEventListener('mousemove', (e) => {
  game.mouse.x = e.clientX;
  game.mouse.y = e.clientY;
  if (rend) {
    rend.mouse.x = e.clientX;
    rend.mouse.y = e.clientY;
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) game.mouse.down = true;
  audio.init();
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) game.mouse.down = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------- پیش‌بینی حرکت و حلقه اصلی ---------- */

function aimAngle() {
  if (!rend) return 0;
  // حالت 3D: پرتو از موس به صفحه زمین
  if (typeof rend.groundAngle === 'function') {
    return rend.groundAngle(game.mouse.x, game.mouse.y);
  }
  // حالت 2D
  const wx = rend.cam.x - rend.w / 2 + game.mouse.x;
  const wy = rend.cam.y - rend.h / 2 + game.mouse.y;
  return Math.atan2(wy - game.pred.y, wx - game.pred.x);
}

function predict(dt) {
  const snap = game.lastSnap;
  const me = snap ? snap.players.find(p => p.id === net.id) : null;
  if (me && me.al === 0) return; // مرده‌ایم — جابه‌جا نمی‌شویم

  let dx = (held('d', 'arrowright', 'keyd') ? 1 : 0) - (held('a', 'arrowleft', 'keya') ? 1 : 0);
  let dy = (held('s', 'arrowdown', 'keys') ? 1 : 0) - (held('w', 'arrowup', 'keyw') ? 1 : 0);

  // ارتفاع سرور را وقتی پرش پیش‌بینی‌شده‌ای نداریم، به‌روز نگه‌دار.
  if (me && !game.predJumping) {
    game.pred.z = Number.isFinite(me.z) ? me.z : 0;
    game.predV.z = Number.isFinite(me.vz) ? me.vz : 0;
    game.predGrounded = me.gr == null || me.gr === 1;
  }
  const jumpDown = held('space');
  const jumpPressed = (jumpDown && !game.jumpWasDown) || game.jumpBuffered;
  game.jumpWasDown = jumpDown;
  const jumpStart = jumpPressed && game.predGrounded && !game.predJumping;
  if (jumpStart) {
    game.predJumping = true;
    game.predJumpAt = performance.now();
    audio.jump();
  }

  // هدف سرعت (فیزیک نرم — شتاب‌دهی/کاهش تدریجی، هماهنگ با سرور)
  let tvx = 0, tvy = 0;
  if (dx || dy) {
    const len = Math.hypot(dx, dy);
    const speed = S.PLAYER.speed * (me && me.sp ? 1.35 : 1);
    tvx = (dx / len) * speed;
    tvy = (dy / len) * speed;
  }

  const z0 = game.pred.z;
  const vz0 = game.predV.z;
  const grounded0 = game.predGrounded;
  const jumpVelocity = grounded0 && jumpStart ? S.JUMP_VELOCITY : vz0;
  const airborneForMove = !grounded0 || jumpStart;
  const moveHeight = airborneForMove
    ? Math.max(z0, z0 + jumpVelocity * dt - 0.5 * S.GRAVITY * dt * dt)
    : z0;
  const mv = S.moveWithVel(
    game.pred.x, game.pred.y, game.predV.x, game.predV.y,
    tvx, tvy, dt, S.PLAYER.r, S.OBSTACLES, S.WORLD, S.MOVE_ACCEL, moveHeight,
  );
  game.pred.x = mv.x;
  game.pred.y = mv.y;
  game.predV.x = mv.vx;
  game.predV.y = mv.vy;

  const support = S.surfaceHeightAt(game.pred.x, game.pred.y, S.OBSTACLES, S.PLAYER.r * 0.8);
  const vertical = S.stepVertical(z0, vz0, grounded0, jumpStart, support, dt);
  game.pred.z = vertical.z;
  game.predV.z = vertical.vz;
  game.predGrounded = vertical.grounded;

  // پایان پیش‌بینی وقتی سرور فرود واقعی را هم تأیید کرد.
  if (game.predJumping && game.predGrounded && me && me.gr === 1 &&
      performance.now() - game.predJumpAt > 140 && Math.abs((me.z || 0) - game.pred.z) < 14) {
    game.predJumping = false;
    game.pred.z = Number.isFinite(me.z) ? me.z : game.pred.z;
    game.predV.z = Number.isFinite(me.vz) ? me.vz : 0;
  }

  // اصلاح نرم به سمت موقعیت سرور
  if (me) {
    const ex = me.x - game.pred.x;
    const ey = me.y - game.pred.y;
    const err = Math.hypot(ex, ey);
    if (err > 150) {
      game.pred.x = me.x;
      game.pred.y = me.y;
      game.predV.x = 0;
      game.predV.y = 0;
      if (!game.predJumping) {
        game.pred.z = Number.isFinite(me.z) ? me.z : 0;
        game.predV.z = Number.isFinite(me.vz) ? me.vz : 0;
        game.predGrounded = me.gr == null || me.gr === 1;
      }
    } else if (err > 20) {
      const k = Math.min(1, dt * 5);
      game.pred.x += ex * k;
      game.pred.y += ey * k;
    }
  }
}

function sendInput() {
  if (!net.connected) return;
  net.sendInput({
    u: held('w', 'arrowup', 'keyw'),
    d: held('s', 'arrowdown', 'keys'),
    l: held('a', 'arrowleft', 'keya'),
    r: held('d', 'arrowright', 'keyd'),
    a: aimAngle(),
    f: game.mouse.down,
    rl: held('r', 'keyr'),
    j: held('space') || game.jumpBuffered,
  });
  game.jumpBuffered = false;
}

/* نسخه صفحه — تا مطمئن شویم فایل جدید لود شده (در باکس تاریخچه دیده می‌شود) */
logConn('نسخه ۷ — پرش، پارکور و ۷ سلاح ✓');
window.__logConn3d = logConn;

/* گزارش وضعیت ماژول 3D پس از لود کامل صفحه */
window.addEventListener('load', () => {
  setTimeout(() => {
    logConn(window.__createRenderer3D ? 'ماژول 3D آماده ✓' : '⚠️ ماژول 3D لود نشد — حالت 2D فعال می‌شود');
    sendDiag('load');
  }, 250);
});

let lastTs = 0;

function loop(ts) {
  if (!game.started) return;
  const dt = Math.min((ts - lastTs) / 1000 || 0.016, 0.05);
  lastTs = ts;

  predict(dt);

  // ارسال ورودی با نرخ 30 هرتز
  game.inputAcc += dt;
  if (game.inputAcc >= 1 / 30) {
    game.inputAcc = 0;
    sendInput();
  }

  // شمارش معکوس بازگشت
  if (game.dead) {
    const left = Math.max(0, game.respawnAt - Date.now());
    $('respawnCount').textContent = `بازگشت در ${faDigits(Math.ceil(left / 1000))}…`;
  }

  // شلیک خودم: فیدبک فوری صدا + تریسر + لرزش
  const now = performance.now();
  if (game.mouse.down && !game.dead) {
    const me = game.lastSnap ? game.lastSnap.players.find(p => p.id === net.id) : null;
    const weapon = me ? S.WEAPONS[me.w] : S.WEAPONS.pistol;
    const reloading = me && me.rl;
    const noAmmo = me && me.am <= 0;
    if (!reloading && !noAmmo && now - game.myLastShotAt >= weapon.rate) {
      game.myLastShotAt = now;
      const a = aimAngle();
      const mx = game.pred.x + Math.cos(a) * (S.PLAYER.r + 8);
      const my = game.pred.y + Math.sin(a) * (S.PLAYER.r + 8);
      rend.muzzle(mx, my, a, '#fff', game.pred.z + S.BULLET_HEIGHT);
      const spread = weapon.spread;
      for (let i = 0; i < weapon.pellets; i++) {
        let ang = a + (Math.random() - 0.5) * 2 * spread;
        if (weapon.pellets > 1) {
          ang = a + (i / (weapon.pellets - 1) - 0.5) * 2 * spread;
        }
        rend.addTracer({
          x: mx, y: my, z: game.pred.z + S.BULLET_HEIGHT,
          vx: Math.cos(ang) * weapon.speed,
          vy: Math.sin(ang) * weapon.speed,
          w: me.w, o: net.id,
        });
      }
      rend.addShake(weapon.key === 'sniper' ? 5 : weapon.key === 'shotgun' ? 5 : 2);
      audio.shoot(me ? me.w : 'pistol', 0);
    }
  }

  rend.draw(now, dt, {
    pred: game.pred,
    myId: net.id,
    snap: game.lastSnap,
    dead: game.dead,
  });

  requestAnimationFrame(loop);
}
})();
