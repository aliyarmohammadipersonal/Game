/* تست دودی کلاینت با jsdom — بدون مرورگر واقعی */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..', 'public');
const errors = [];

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

const { window} = dom;

// در تست‌ها گرافیک 2D اجرا می‌شود (jsdom وب‌گل ندارد)
window.__FORCE_2D = true;

// حالت NO_STORAGE: شبیه‌سازی iframe مسدود — باید با وجود خطای storage هم بازی شروع شود
if (process.env.NO_STORAGE) {
  window.localStorage.getItem = function () {
    throw new Error('SecurityError: storage is blocked in this frame');
  };
  window.localStorage.setItem = function () {
    throw new Error('SecurityError: storage is blocked in this frame');
  };
}

window.addEventListener('error', (e) => errors.push('window.error: ' + (e.error && e.error.stack || e.message)));

/* Canvas context ساختگی */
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

const canvasProto = window.HTMLCanvasElement.prototype;
canvasProto.getContext = function () { return makeCtx(this); };

/* WebSocket ساختگی */
const sent = [];
let mockWs = null;
window.WebSocket = class MockWS {
  constructor(url) {
    this.url = url;
    this.readyState = 1;
    mockWs = this;
    setTimeout(() => this.onopen && this.onopen(), 0);
  }
  send(data) { sent.push(JSON.parse(data)); }
  close() { this.readyState = 3; this.onclose && this.onclose(); }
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

/* شروع بازی */
const { document } = window;
const nameInput = document.getElementById('nameInput');
const playBtn = document.getElementById('playBtn');
nameInput.value = 'تست‌باز';
playBtn.click();

function send(obj) {
  mockWs.onmessage({ data: JSON.stringify(obj) });
}

setTimeout(() => {
  try {
    // عضویت؟
    const join = sent.find(m => m.t === 'join');
    if (!join) errors.push('پیام join ارسال نشد');
    if (join && join.name !== 'تست‌باز') errors.push('نام ارسال‌شده غلط است');

    const myId = 'p1';
    send({ t: 'init', id: myId, world: { w: 0, h: 0 }, players: [myId], maxPlayers: 16 });
    window.dispatchEvent(new window.KeyboardEvent('keydown', {
      key: ' ', code: 'Space', bubbles: true, cancelable: true,
    }));
    setTimeout(() => window.dispatchEvent(new window.KeyboardEvent('keyup', {
      key: ' ', code: 'Space', bubbles: true, cancelable: true,
    })), 120);

    let t = Date.now();
    let killSent = false;
    let stateCount = 0;

    const timer = setInterval(() => {
      t += 33;
      stateCount++;
      const players = [
        { id: 'p1', n: 'تست‌باز', c: '#22d3ee', x: 400, y: 400, a: 0.5, hp: 100, w: 'pistol', am: 10, rl: 0, al: 1, sp: 0, k: 0, d: 0 },
        { id: 'p2', n: 'حریف', c: '#f472b6', x: 470, y: 400, a: 3, hp: killSent ? 0 : 60, w: 'smg', am: 20, rl: 1, al: killSent ? 0 : 1, sp: 1, k: 1, d: 0 },
      ];
      const ev = [];
      ev.push({ k: 'hit', t: 'p1', by: 'p2', dmg: 26, x: 400, y: 400 });
      ev.push({ k: 'shot', id: 'p2', a: 3, w: 'smg' });
      ev.push({ k: 'wall', x: 500, y: 410 });
      ev.push({ k: 'pick', id: 'p1', ty: 'health', x: 420, y: 400 });
      ev.push({ k: 'join', id: 'p3', n: 'جدید', c: '#facc15' });
      if (!killSent) {
        killSent = true;
        ev.push({ k: 'kill', by: 'p2', d: 'p1', wd: 'smg', ra: t + 3000, x: 400, y: 400, c: '#22d3ee', n: 'تست‌باز' });
      } else if (stateCount > 40) {
        // تولد دوباره فقط بعد از نمایش پنل مرگ (برای تست)
        ev.push({ k: 'rsp', id: 'p1', x: 300, y: 300 });
      }

      send({
        t: 'state', now: t,
        players,
        bullets: [{ id: 'b1', x: 430, y: 405, vx: 800, vy: 0, o: 'p2', w: 'smg' }],
        powerups: [{ id: 'u1', ty: 'speed', x: 600, y: 500 }],
        ev,
      });

      // ارسال ورودی توسط کلاینت (حلقه بازی باید فعال باشد)
      const inputs = sent.filter(m => m.t === 'input');
      if (inputs.length > 0 && !global.__inputSeen) {
        global.__inputSeen = true;
        // ورودی‌ها باید ساختار درست داشته باشند
        const last = inputs[inputs.length - 1];
        for (const key of ['u', 'd', 'l', 'r', 'a', 'f', 'rl', 'j']) {
          if (!(key in last)) errors.push('کلید ورودی گمشده: ' + key);
        }
      }
    }, 33);

    setTimeout(() => {
      clearInterval(timer);

      // بررسی‌ها
      const lobby = document.getElementById('lobby');
      const hud = document.getElementById('hud');
      if (!lobby.classList.contains('hidden')) errors.push('لابی پنهان نشد');
      if (hud.hidden) errors.push('HUD نمایش داده نشد');
      if (!global.__inputSeen) errors.push('پیام input ارسال نشد');
      if (!sent.some(m => m.t === 'input' && m.j === true)) errors.push('فشردن Space به ورودی پرش نرسید');
      if (!sent.some(m => m.t === 'ping')) errors.push('ping ارسال نشد');

      const hpText = document.getElementById('hpText').textContent;
      if (!hpText || hpText === '۱۰۰' && hpText.length === 0) errors.push('متن HP خالی است');

      const feed = document.getElementById('killfeed');
      if (!feed.children.length) errors.push('کیل‌فید رویدادی نگرفت');

      const death = document.getElementById('death');
      if (death.hidden) errors.push('پنل مرگ بعد از kill نمایش داده نشد');

      const toastEl = document.getElementById('toasts');
      if (!toastEl.children.length) errors.push('پیام toast نمایش داده نشد');

      dom.window.close();

      if (errors.length) {
        console.log('❌ مشکلات کلاینت:');
        for (const e of errors) console.log('  - ' + e);
        process.exit(1);
      }
      console.log('✅ تست دودی کلاینت پاس شد');
      console.log(`   پیام‌های ارسالی: ${sent.map(m => m.t).slice(0, 8).join(', ')} …`);
      process.exit(0);
    }, 900);
  } catch (e) {
    console.log('❌ خرابی تست: ' + e.stack);
    process.exit(1);
  }
}, 100);
