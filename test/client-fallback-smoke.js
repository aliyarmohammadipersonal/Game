/* تست دودی حالت جایگزین — وقتی WebSocket شکست می‌خورد باید HTTP بازی را شروع کند */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..', 'public');
const errors = [];
const fetchLog = [];
const inputBodies = [];

const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push('jsdomError: ' + (e.stack || e.message)));
vc.on('error', (...args) => errors.push('console.error: ' + args.join(' ')));

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const dom = new JSDOM(html, {
  url: 'http://localhost:3000/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  virtualConsole: vc,
});

const { window } = dom;

// در تست‌ها گرافیک 2D اجرا می‌شود (jsdom وب‌گل ندارد)
window.__FORCE_2D = true;

window.addEventListener('error', (e) => errors.push('window.error: ' + (e.error && e.error.stack || e.message)));

/* Canvas ساختگی */
function makeCtx(canvas) {
  const grad = { addColorStop() {} };
  const store = {};
  return new Proxy(store, {
    get(t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 20 });
      if (k === 'canvas') return canvas;
      if (k in t) return t[k];
      const fn = function () {};
      if (typeof k === 'string') t[k] = fn;
      return fn;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
window.HTMLCanvasElement.prototype.getContext = function () { return makeCtx(this); };

/* WebSocket که همیشه شکست می‌خورد */
window.WebSocket = class FailingWS {
  constructor() {
    this.readyState = 0;
    setTimeout(() => {
      this.readyState = 3;
      this.onclose && this.onclose();
    }, 10);
  }
  send() {}
  close() {}
};

/* fetch ساختگی — فقط مسیرهای /api */
let snapCounter = 0;
function makeSnap() {
  snapCounter++;
  return {
    t: 'state',
    now: Date.now(),
    players: [
      { id: 'p1', n: 'تست‌باز', c: '#22d3ee', x: 400, y: 400, a: 0.5, hp: 80, w: 'smg', am: 20, rl: 0, al: 1, sp: 0, k: 2, d: 1 },
      { id: 'p2', n: 'حریف', c: '#f472b6', x: 500, y: 420, a: 2, hp: 40, w: 'pistol', am: 8, rl: 1, al: 1, sp: 1, k: 1, d: 2 },
    ],
    bullets: [{ id: 'b1', x: 450, y: 410, vx: 700, vy: 0, o: 'p2', w: 'pistol' }],
    powerups: [{ id: 'u1', ty: 'health', x: 600, y: 500 }],
    ev: snapCounter === 3
      ? [{ k: 'hit', t: 'p1', by: 'p2', dmg: 20, x: 400, y: 400 },
         { k: 'pick', id: 'p1', ty: 'health', x: 600, y: 500 },
         { k: 'join', id: 'p9', n: 'جدید', c: '#facc15' }]
      : [],
  };
}

window.fetch = function (url, opts) {
  const u = String(url);
  fetchLog.push({ url: u, method: (opts && opts.method) || 'GET' });
  const ok = (obj) => Promise.resolve({ json: () => Promise.resolve(obj) });

  if (u.includes('/api/join')) {
    return ok({ t: 'init', id: 'p1', token: 'tok_test_123', maxPlayers: 16, since: 0 });
  }
  if (u.includes('/api/snap')) {
    return new Promise((resolve) => {
      setTimeout(() => resolve({ json: () => Promise.resolve({ seq: snapCounter + 1, snaps: [makeSnap()] }) }), 25);
    });
  }
  if (u.includes('/api/input')) {
    try { inputBodies.push(JSON.parse(opts.body)); } catch { /* تست پایین خطا می‌دهد */ }
    return ok({ ok: 1 });
  }
  if (u.includes('/api/ping')) {
    const body = opts && opts.body ? JSON.parse(opts.body) : {};
    return ok({ t: 'pong', ts: body.ts });
  }
  return Promise.reject(new Error('مسیر ناشناخته: ' + u));
};

/* اجرای اسکریپت‌های بازی */
const scripts = ['js/shared.js', 'js/audio.js', 'js/net.js', 'js/renderer.js', 'js/main.js'];
for (const rel of scripts) {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  try {
    window.eval(code);
  } catch (e) {
    errors.push(`خطا در اجرای ${rel}: ${e.stack}`);
  }
}

const { document } = window;

// ردیابی مراحل اتصال (stage) — پیام UI کوتاه است و با نمونه‌گیری دیده نمی‌شود
const stages = [];
const origStage = window.Net.prototype.stage;
window.Net.prototype.stage = function (s) {
  stages.push(s);
  return origStage.call(this, s);
};

document.getElementById('nameInput').value = 'تست‌جایگزین';
document.getElementById('playBtn').click();
setTimeout(() => window.dispatchEvent(new window.KeyboardEvent('keydown', {
  key: ' ', code: 'Space', bubbles: true, cancelable: true,
})), 120);
setTimeout(() => window.dispatchEvent(new window.KeyboardEvent('keyup', {
  key: ' ', code: 'Space', bubbles: true, cancelable: true,
})), 150);

setTimeout(() => {
  try {
    if (!stages.includes('fallback')) {
      errors.push('مرحله fallback ثبت نشد: ' + JSON.stringify(stages));
    }

    const lobby = document.getElementById('lobby');
    const hud = document.getElementById('hud');
    if (!lobby.classList.contains('hidden')) errors.push('لابی با حالت جایگزین پنهان نشد');
    if (hud.hidden) errors.push('HUD با حالت جایگزین نمایش داده نشد');

    if (!fetchLog.some(f => f.url.includes('/api/join'))) errors.push('join ارسال نشد');
    if (!fetchLog.some(f => f.url.includes('/api/snap'))) errors.push('snap واکشی نشد');
    if (!fetchLog.some(f => f.url.includes('/api/input'))) errors.push('input ارسال نشد');
    if (!inputBodies.some(body => Object.prototype.hasOwnProperty.call(body, 'j'))) errors.push('ورودی Space در حالت HTTP ارسال نشد');
    if (!inputBodies.some(body => body.j === true)) errors.push('فشردن Space در HTTP به پرش نرسید');

    const hp = document.getElementById('hpText').textContent;
    if (!hp) errors.push('HP خالی است');

    const feed = document.getElementById('killfeed');
    if (!feed.children.length) errors.push('کیل‌فید رویدادی نگرفت');

    dom.window.close();

    if (errors.length) {
      console.log('❌ مشکلات حالت جایگزین:');
      for (const e of errors) console.log('  - ' + e);
      process.exit(1);
    }
    console.log('✅ تست حالت جایگزین (HTTP) پاس شد');
    console.log('   درخواست‌ها: ' + [...new Set(fetchLog.map(f => f.url.split('?')[0]))].join(', '));
    process.exit(0);
  } catch (e) {
    console.log('❌ خرابی تست: ' + e.stack);
    process.exit(1);
  }
}, 900);
