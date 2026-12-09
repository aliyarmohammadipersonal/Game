/* شبکه — کلاینت WebSocket */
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
  }

  on(event, fn) {
    (this.handlers[event] = this.handlers[event] || []).push(fn);
  }

  emit(event, data) {
    const list = this.handlers[event];
    if (list) for (const fn of list) fn(data);
  }

  connect(name) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      ws.send(JSON.stringify({ t: 'join', name }));
    };

    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }

      if (m.t === 'init') {
        this.id = m.id;
        this.emit('init', m);
      } else if (m.t === 'state') {
        const rec = { t: performance.now(), s: m };
        this.buf.push(rec);
        if (this.buf.length > 90) this.buf.splice(0, this.buf.length - 90);
        this.latest = m;
        this.emit('state', m);
      } else if (m.t === 'pong') {
        this.pingMs = Math.max(0, Date.now() - m.ts);
        this.emit('pong', this.pingMs);
      } else if (m.t === 'full') {
        this.emit('full', m);
      }
    };

    ws.onclose = () => {
      if (this.connected) this.emit('close');
      this.connected = false;
    };

    ws.onerror = () => { /* در onclose رسیدگی می‌شود */ };
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  sendInput(inp) {
    this.send({ t: 'input', u: inp.u, d: inp.d, l: inp.l, r: inp.r, a: inp.a, f: inp.f, rl: inp.rl });
  }

  ping() {
    this.send({ t: 'ping', ts: Date.now() });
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
