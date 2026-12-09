/* سرور اصلی: HTTP (فایل‌های استاتیک) + WebSocket (بازی) */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { Game, MAX_PLAYERS } = require('./game.js');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const FONT_DIR = path.join(__dirname, '..', 'node_modules', '@fontsource', 'vazirmatn', 'files');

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

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    res.writeHead(400); res.end(); return;
  }

  // فونت‌ها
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

/* ---------- بازی ---------- */

const game = new Game();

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
      const p = game.addPlayer(ws, msg.name);
      if (!p) {
        ws.send(JSON.stringify({ t: 'full', msg: 'میدان پر است — کمی بعد دوباره تلاش کن' }));
        ws.close();
        return;
      }
      playerId = p.id;
      ws.send(JSON.stringify({
        t: 'init',
        id: p.id,
        world: { w: 0, h: 0 }, // در کلاینت از SHARED خوانده می‌شود
        players: [p.id],
        maxPlayers: MAX_PLAYERS,
      }));
      return;
    }

    if (playerId === null) return;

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

/* حلقه 30 هرتز */
setInterval(() => {
  const now = Date.now();
  game.tick(now);
  const snap = game.snapshot(now);
  const raw = JSON.stringify(snap);
  for (const p of game.players.values()) {
    if (p.ws.readyState === 1) p.ws.send(raw);
  }
}, 1000 / 30);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`میدان نبرد روشنه → http://localhost:${PORT}`);
});
