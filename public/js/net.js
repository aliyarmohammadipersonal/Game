/* شبکه — کلاینت WebSocket با حالت جایگزین HTTP long-polling */
(function () {
'use strict';

class Net {
  constructor() {
    this.ws = null;
    this.id = null;
    this.buf = [];          // بافر اسنپ‌شات‌ها برای درون‌بندی
    this.latest = null;
    this.pingMs = null;
    this.handlers = {};
    this.connected = false;

    this.mode = null;       // 'ws' | 'http'
    this.token = null;
    this.since = 0;
    this.name = '';
    this.gotInit = false;
    this._httpAlive = false;
    this._latestInput = null;
    this._inputTimer = null;
    this._wsTimeout = null;
  }

  on(event, fn) {
    (this.handlers[event] = this.handlers[event] || []).push(fn);
  }

  emit(event, data) {
    const list = this.handlers[event];
    if (list) for (const fn of list) fn(data);
  }

  stage(s) { this.emit('stage', s); }

  /* ---------- شروع ---------- */

  connect(name) {
    this.name = name;
    this.gotInit = false;
    this._httpAlive = false;
    this.mode = null;
    this.stage('ws');
    this._tryWs();
  }

  _tryWs() {
    let ws;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}`;
    try {
      ws = new WebSocket(url);
    } catch {
      this._tryHttp();
      return;
    }
    this.ws = ws;

    // اگر ظرف ۴ ثانیه init نیامد، قطع کن و به حالت جایگزین برو
    this._wsTimeout = setTimeout(() => {
      if (!this.gotInit) {
        try { ws.close(); } catch { /* بی‌صدا */ }
      }
    }, 4000);

    ws.onopen = () => {
      this.mode = 'ws';
      ws.send(JSON.stringify({ t: 'join', name: this.name }));
    };

    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }

      if (m.t === 'init') {
        this.gotInit = true;
        clearTimeout(this._wsTimeout);
        this.id = m.id;
        this.connected = true;
        this.emit('init', m);
      } else if (m.t === 'state') {
        this._pushState(m);
      } else if (m.t === 'pong') {
        this.pingMs = Math.max(0, Date.now() - m.ts);
        this.emit('pong', this.pingMs);
      } else if (m.t === 'full') {
        clearTimeout(this._wsTimeout);
        this.emit('full', m);
      }
    };

    ws.onclose = () => {
      clearTimeout(this._wsTimeout);
      if (this.gotInit) {
        if (this.connected) {
          this.connected = false;
          this.emit('close');
        }
      } else if (!this._httpAlive) {
        this._tryHttp();
      }
    };

    ws.onerror = () => { /* در onclose رسیدگی می‌شود */ };
  }

  async _tryHttp() {
    this._httpAlive = true;
    this.stage('fallback');
    try {
      const r = await fetch('/api/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: this.name }),
      });
      const m = await r.json();
      if (m.t === 'full') {
        this.emit('full', { msg: m.msg });
        return;
      }
      if (m.t !== 'init' || !m.token) throw new Error('join failed');

      this.mode = 'http';
      this.id = m.id;
      this.token = m.token;
      this.since = m.since || 0;
      this.connected = true;
      this.emit('init', m);

      this._httpLoop();
      if (this._inputTimer) clearInterval(this._inputTimer);
      this._inputTimer = setInterval(() => this._flushInput(), 34);
    } catch {
      this.emit('fail', { msg: 'اتصال برقرار نشد — دوباره تلاش کن' });
    }
  }

  async _httpLoop() {
    while (this.mode === 'http') {
      let m;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const r = await fetch(
          `/api/snap?since=${this.since}&token=${encodeURIComponent(this.token)}`,
          { signal: ctrl.signal },
        );
        clearTimeout(timer);
        m = await r.json();
      } catch {
        m = null;
      }

      if (this.mode !== 'http') return;
      if (!m || m.t === 'gone' || m.t === 'error') {
        this.mode = null;
        this.connected = false;
        if (this._inputTimer) { clearInterval(this._inputTimer); this._inputTimer = null; }
        this.emit('close');
        return;
      }

      this.since = m.seq;
      if (m.snaps) {
        for (const s of m.snaps) this._pushState(s);
      }
    }
  }

  _pushState(m) {
    const rec = { t: performance.now(), s: m };
    this.buf.push(rec);
    if (this.buf.length > 90) this.buf.splice(0, this.buf.length - 90);
    this.latest = m;
    this.emit('state', m);
  }

  /* ---------- ارسال ---------- */

  sendInput(inp) {
    const msg = { u: inp.u, d: inp.d, l: inp.l, r: inp.r, a: inp.a, f: inp.f, rl: inp.rl, j: inp.j };
    if (this.mode === 'http') {
      // پرش یک‌فریمی در HTTP long-polling بین دو flush گم نشود.
      if (this._latestInput && this._latestInput.j) msg.j = true;
      this._latestInput = msg; // با تایمر ۳۴ میلی‌ثانیه‌ای ارسال می‌شود
      return;
    }
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(Object.assign({ t: 'input' }, msg)));
    }
  }

  _flushInput() {
    if (this.mode !== 'http' || !this._latestInput) return;
    const body = Object.assign({ token: this.token }, this._latestInput);
    this._latestInput = null;
    fetch('/api/input', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => { /* در حلقه رسیدگی می‌شود */ });
  }

  ping() {
    if (this.mode === 'http') {
      const ts = Date.now();
      fetch('/api/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ts, token: this.token }),
      })
        .then(r => r.json())
        .then(m => {
          if (m && m.t === 'pong') {
            this.pingMs = Math.max(0, Date.now() - m.ts);
            this.emit('pong', this.pingMs);
          }
        })
        .catch(() => { /* بی‌صدا */ });
      return;
    }
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ t: 'ping', ts: Date.now() }));
    }
  }

  /* نمونه وضعیت در لحظه renderTime (درون‌بندی بین دو اسنپ‌شات) */
  sample(renderT) {
    const b = this.buf;
    if (!b.length) return null;
    if (renderT <= b[0].t) return { a: b[0].s, c: b[0].s, k: 1 };
    for (let i = b.length - 1; i > 0; i--) {
      if (b[i - 1].t <= renderT && renderT <= b[i].t) {
        const span = b[i].t - b[i - 1].t;
        const k = span > 0 ? (renderT - b[i - 1].t) / span : 1;
        return { a: b[i - 1].s, c: b[i].s, k };
      }
    }
    const last = b[b.length - 1];
    return { a: last.s, c: last.s, k: 1 };
  }
}

window.Net = Net;
})();
