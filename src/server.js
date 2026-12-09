/* سرور اصلی: HTTP (فایل‌های استاتیک + API جایگزین) + WebSocket (بازی) */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Game, MAX_PLAYERS } = require('./game.js');

const PORT = Number(process.env.PORT) || 4000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const FONT_DIR = path.join(__dirname, '..', 'node_modules', '@fontsource', 'vazirmatn', 'files');
const THREE_BUILD_DIR = path.join(__dirname, '..', 'node_modules', 'three', 'build');
const THREE_ADDONS_DIR = path.join(__dirname, '..', 'node_modules', 'three', 'examples', 'jsm');

function sendFromBase(res, basePath, relPath) {
  const resolved = path.normalize(path.join(basePath, relPath));
  if (!resolved.startsWith(basePath)) { res.writeHead(403); res.end(); return; }
  sendFile(res, resolved);
}
const TICK = 1000 / 30;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

/* ---------- ابزارهای HTTP API ---------- */

function json(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 8192) {
        reject(new Error('too big'));
        req.destroy();
      } else {
        chunks.push(c);
      }
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

/* ---------- وضعیت مشترک ---------- */

const game = new Game();
const sessions = new Map(); // token -> playerId
const snapRing = [];        // حلقه اسنپ‌شات‌ها برای مراجعه HTTP
const diags = [];           // گزارش‌های تشخیصی مرورگر بازیکنان (برای عیب‌یابی)
let snapSeq = 0;
const RING_MAX = 160;

function playerByToken(token) {
  if (typeof token !== 'string' || !token) return null;
  const id = sessions.get(token);
  if (!id) return null;
  return game.players.get(id) || null;
}

function touch(p) {
  if (p) p.lastSeen = Date.now();
}

/* ---------- سرور HTTP ---------- */

const server = http.createServer(async (req, res) => {
  let urlPath;
  let query = '';
  try {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    urlPath = u;
    const qi = (req.url || '').indexOf('?');
    if (qi >= 0) query = req.url.slice(qi + 1);
  } catch {
    res.writeHead(400); res.end(); return;
  }

  /* --- API جایگزین (حالت بدون WebSocket) --- */
  if (urlPath.startsWith('/api/')) {
    // پیش‌درخواست CORS (اگر صفحه از origin دیگری باشد)
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      });
      res.end();
      return;
    }
    try {
      if (req.method === 'POST' && urlPath === '/api/join') {
        const body = await readBody(req);
        const p = game.addPlayer({ transport: 'http' }, body.name);
        if (!p) {
          json(res, 403, { t: 'full', msg: 'میدان پر است — کمی بعد دوباره تلاش کن' });
          return;
        }
        const token = crypto.randomBytes(18).toString('hex');
        p.token = token;
        sessions.set(token, p.id);
        json(res, 200, {
          t: 'init',
          id: p.id,
          token,
          maxPlayers: MAX_PLAYERS,
          since: snapSeq,
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/input') {
        const body = await readBody(req);
        const p = playerByToken(body.token);
        if (!p) { json(res, 401, { t: 'gone' }); return; }
        touch(p);
        game.setInput(p.id, body, Date.now());
        json(res, 200, { ok: 1 });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/ping') {
        const body = await readBody(req);
        const p = playerByToken(body.token);
        if (p) touch(p);
        json(res, 200, { t: 'pong', ts: body.ts });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/snap') {
        const params = new URLSearchParams(query);
        const since = Number(params.get('since')) || 0;
        const p = playerByToken(params.get('token'));
        if (!p) { json(res, 401, { t: 'gone' }); return; }
        touch(p);

        // long-poll: تا رسیدن اسنپ‌شات جدید یا ۹۰۰ میلی‌ثانیه صبر می‌کند
        const deadline = Date.now() + 900;
        const check = () => {
          const after = snapRing.filter(s => s.seq > since);
          if (after.length || Date.now() >= deadline) {
            json(res, 200, { seq: snapSeq, snaps: after.map(s => s.snap) });
          } else {
            setTimeout(check, 40);
          }
        };
        check();
        return;
      }

      /* گزارش تشخیصی مرورگر — عیب‌یابی گرافیک 3D */
      if (req.method === 'POST' && urlPath === '/api/diag') {
        const body = await readBody(req);
        diags.push({ t: Date.now(), ua: String(req.headers['user-agent'] || '').slice(0, 200), d: body });
        if (diags.length > 50) diags.shift();
        json(res, 204, {});
        return;
      }
      if (req.method === 'GET' && urlPath === '/api/diag') {
        json(res, 200, { count: diags.length, diags });
        return;
      }

      json(res, 404, { t: 'notfound' });
      return;
    } catch (e) {
      json(res, 400, { t: 'error', msg: String(e.message || e) });
      return;
    }
  }

  /* --- کتابخانه Three.js --- */
  if (urlPath.startsWith('/vendor/addons/')) {
    return sendFromBase(res, THREE_ADDONS_DIR, urlPath.slice('/vendor/addons/'.length));
  }
  if (urlPath.startsWith('/vendor/')) {
    return sendFromBase(res, THREE_BUILD_DIR, urlPath.slice('/vendor/'.length));
  }

  /* --- فایل‌های استاتیک --- */
  if (urlPath.startsWith('/fonts/')) {
    const name = path.basename(urlPath);
    if (!/^[\w.-]+$/.test(name)) { res.writeHead(400); res.end(); return; }
    return sendFile(res, path.join(FONT_DIR, name));
  }

  if (urlPath === '/') urlPath = '/index.html';
  const resolved = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end(); return;
  }
  sendFile(res, resolved);
});

/* ---------- WebSocket ---------- */

const wss = new WebSocketServer({ server, maxPayload: 4096 });

wss.on('connection', (ws) => {
  let playerId = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;
    const now = Date.now();

    if (msg.t === 'join' && playerId === null) {
      const p = game.addPlayer({ transport: 'ws', ws }, msg.name);
      if (!p) {
        ws.send(JSON.stringify({ t: 'full', msg: 'میدان پر است — کمی بعد دوباره تلاش کن' }));
        ws.close();
        return;
      }
      p.lastSeen = now;
      playerId = p.id;
      ws.send(JSON.stringify({
        t: 'init',
        id: p.id,
        maxPlayers: MAX_PLAYERS,
      }));
      return;
    }

    if (playerId === null) return;
    const p = game.players.get(playerId);
    if (p) p.lastSeen = now;

    if (msg.t === 'input') {
      game.setInput(playerId, msg, now);
    } else if (msg.t === 'ping') {
      ws.send(JSON.stringify({ t: 'pong', ts: msg.ts }));
    }
  });

  ws.on('close', () => {
    if (playerId) game.removePlayer(playerId);
    playerId = null;
  });
  ws.on('error', () => { /* بی‌صدا */ });
});

/* ---------- حلقه 30 هرتز ---------- */

setInterval(() => {
  const now = Date.now();
  game.tick(now);

  const snap = game.snapshot(now);
  snapSeq++;
  snapRing.push({ seq: snapSeq, snap });
  if (snapRing.length > RING_MAX) snapRing.shift();

  const raw = JSON.stringify(snap);
  for (const p of game.players.values()) {
    if (p.transport === 'ws' && p.ws && p.ws.readyState === 1) {
      p.ws.send(raw);
    }
  }

  // پاک‌سازی بازیکن‌های بی‌فعالیت (حالت HTTP — اتصال دائمی ندارند)
  for (const p of [...game.players.values()]) {
    if (now - (p.lastSeen || 0) > 30000) {
      game.removePlayer(p.id);
      for (const [tok, id] of sessions) {
        if (id === p.id) sessions.delete(tok);
      }
    }
  }
  for (const [tok, id] of [...sessions]) {
    if (!game.players.has(id)) sessions.delete(tok);
  }
}, TICK);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`میدان نبرد روشنه → http://localhost:${PORT}`);
});
