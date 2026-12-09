/* موتور بازی آفلاین — اجرای کامل بازی درون مرورگر با روح‌های ایرانی */
'use strict';

const { Game } = require('./game.js');
const { BotDriver, BOT_DEFS } = require('./bots.js');

window.__createOfflineNet = function () {
  const NetBase = window.Net;
  if (!NetBase) throw new Error('Net در دسترس نیست');

  class OfflineNet extends NetBase {
    constructor() {
      super();
      this.mode = 'offline';
      this._timer = null;
      this._game = null;
      this._bots = null;
    }

    connect(name) {
      this.stage('offline');
      try {
        const g = new Game();
        this._game = g;

        const me = g.addPlayer({ transport: 'local' }, name);
        this.id = me.id;

        const defs = BOT_DEFS.slice(0, 5);
        const botIds = [];
        const ghosts = new Set();
        const skins = {};
        for (const d of defs) {
          const b = g.addPlayer({ transport: 'local' }, d.name);
          if (!b) break;
          botIds.push(b.id);
          ghosts.add(b.id);
          skins[b.id] = d.ghost;
        }
        window.__ghosts = ghosts;
        window.__ghostSkins = skins;

        this._bots = new BotDriver(g, botIds);
        this.connected = true;
        this.emit('init', { id: me.id, offline: true, bots: botIds.length });

        let last = Date.now();
        this._timer = setInterval(() => {
          const now = Date.now();
          const dt = Math.min((now - last) / 1000, 0.1);
          last = now;
          try {
            this._bots.tick(now, dt);
            g.tick(now);
            const snap = g.snapshot(now);
            this._pushState(snap);
          } catch (e) {
            // جلوگیری از مرگ حلقه
            if (window.__logConn3d) window.__logConn3d('خطای موتور آفلاین: ' + (e && e.message));
          }
        }, 33);
      } catch (e) {
        this.emit('fail', { msg: 'ساخت میدان آفلاین ناموفق بود: ' + (e && e.message) });
      }
    }

    sendInput(inp) {
      if (!this._game) return;
      this._game.setInput(this.id, {
        u: inp.u, d: inp.d, l: inp.l, r: inp.r,
        a: inp.a, f: inp.f, rl: inp.rl, j: inp.j,
      }, Date.now());
    }

    ping() {
      this.pingMs = 0;
      this.emit('pong', 0);
    }

    destroy() {
      if (this._timer) clearInterval(this._timer);
      this._timer = null;
      this._game = null;
      this.connected = false;
      window.__ghosts = null;
      window.__ghostSkins = null;
    }
  }

  return new OfflineNet();
};
