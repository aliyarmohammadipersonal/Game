/* ربات تست — اتصال دو بازیکن مصنوعی و بررسی سلامت سرور */
'use strict';

const WebSocket = require('ws');

const URL = process.argv[2] || 'ws://127.0.0.1:3000';
const DURATION = Number(process.argv[3]) || 6000;

const stats = {
  inits: 0,
  states: 0,
  bulletsSeen: 0,
  events: new Set(),
  playersSeen: new Set(),
  errors: [],
};

function makeBot(name) {
  const ws = new WebSocket(URL);
  let joined = false;
  let id = null;
  const keys = { u: false, d: false, l: false, r: false };

  ws.on('open', () => {
    ws.send(JSON.stringify({ t: 'join', name }));
  });

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }

    if (m.t === 'init') {
      joined = true;
      id = m.id;
      stats.inits++;
    } else if (m.t === 'state') {
      stats.states++;
      for (const p of m.players) stats.playersSeen.add(p.id);
      stats.bulletsSeen += m.bullets.length;
      for (const ev of m.ev || []) stats.events.add(ev.k);
    } else if (m.t === 'full') {
      stats.errors.push('server full');
    }
  });

  ws.on('error', (err) => stats.errors.push(String(err.message)));

  // حرکت تصادفی + شلیک با نرخ 30 هرتز
  const mover = setInterval(() => {
    if (!joined) return;
    if (Math.random() < 0.1) {
      keys.u = Math.random() < 0.5;
      keys.d = !keys.u;
      keys.l = Math.random() < 0.5;
      keys.r = !keys.l;
    }
    ws.send(JSON.stringify({
      t: 'input',
      u: keys.u, d: keys.d, l: keys.l, r: keys.r,
      a: Math.random() * Math.PI * 2,
      f: Math.random() < 0.7, // بیشتر اوقات شلیک
      rl: Math.random() < 0.05,
    }));
  }, 33);

  const pinger = setInterval(() => {
    if (joined) ws.send(JSON.stringify({ t: 'ping', ts: Date.now() }));
  }, 1000);

  return {
    close() {
      clearInterval(mover);
      clearInterval(pinger);
      ws.close();
    },
    id: () => id,
  };
}

console.log(`اتصال به ${URL} …`);
const bots = [makeBot('ربات الف'), makeBot('ربات ب')];

setTimeout(() => {
  for (const b of bots) b.close();

  const ok =
    stats.inits === 2 &&
    stats.states > 50 &&
    stats.playersSeen.size >= 2 &&
    stats.bulletsSeen > 0 &&
    stats.events.has('shot') &&
    stats.errors.length === 0;

  console.log('—— نتیجه تست ——');
  console.log('init ها:      ', stats.inits);
  console.log('اسنپ‌شات‌ها:  ', stats.states);
  console.log('بازیکنان دیده‌شده:', stats.playersSeen.size);
  console.log('گلوله‌ها:     ', stats.bulletsSeen);
  console.log('رویدادها:     ', [...stats.events].join(', ') || '—');
  console.log('خطاها:        ', stats.errors.join(' | ') || 'ندارد');

  if (ok) {
    console.log('✅ تست پاس شد');
    process.exit(0);
  } else {
    console.log('❌ تست رد شد');
    process.exit(1);
  }
}, DURATION);
