/* رندر Canvas — دوربین، درون‌بندی، پارتیکل، نور و افکت‌ها */
(function () {
'use strict';

const S = window.SHARED;
const INTERP_DELAY = 100; // میلی‌ثانیه عقب‌تر از لحظه فعلی

class Renderer {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.cam = { x: S.WORLD.w / 2, y: S.WORLD.h / 2 };
    this.shake = 0;
    this.mouse = { x: 0, y: 0 };
    this.particles = [];
    this.texts = [];
    this.tracers = [];
    this.muzzles = [];   // فلاش لوله برای بازیکن‌های دیگر
    this.rings = [];     // حلقه‌های آیتم
    this.bulletsLive = new Map(); // id -> {x,y,vx,vy,w,o}
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.c.width = Math.floor(this.w * this.dpr);
    this.c.height = Math.floor(this.h * this.dpr);
    this.c.style.width = this.w + 'px';
    this.c.style.height = this.h + 'px';
  }

  /* ---------- پارتیکل‌ها و افکت‌ها ---------- */

  spark(x, y, color, n, power) {
    n = n || 8;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = (40 + Math.random() * 140) * (power || 1);
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0.35 + Math.random() * 0.3,
        max: 0.65,
        r: 1.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  deathBurst(x, y, color) {
    this.spark(x, y, color, 26, 1.8);
    this.spark(x, y, '#ffffff', 10, 1.2);
    this.rings.push({ x, y, r: 8, max: 70, life: 0.5, color });
  }

  floatText(x, y, str, color) {
    this.texts.push({ x, y, str, color: color || '#fff', life: 0.8, max: 0.8 });
  }

  muzzle(x, y, ang, color) {
    this.muzzles.push({ x, y, ang, color, life: 0.06, max: 0.06 });
  }

  addTracer(b) {
    this.tracers.push({ x: b.x, y: b.y, z: b.z || S.BULLET_HEIGHT, vx: b.vx, vy: b.vy, life: 0.14, max: 0.14, w: b.w, o: b.o });
  }

  addShake(amount) {
    this.shake = Math.min(14, this.shake + amount);
  }

  /* همگام‌سازی گلوله‌ها با اسنپ‌شات سرور */
  syncBullets(snap) {
    const seen = new Set();
    for (const b of snap.bullets) {
      seen.add(b.id);
      if (!this.bulletsLive.has(b.id)) {
        this.bulletsLive.set(b.id, { x: b.x, y: b.y, z: Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT, vx: b.vx, vy: b.vy, w: b.w, o: b.o });
      } else {
        const live = this.bulletsLive.get(b.id);
        live.vx = b.vx; live.vy = b.vy;
        live.z = Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT;
      }
    }
    for (const id of [...this.bulletsLive.keys()]) {
      if (!seen.has(id)) this.bulletsLive.delete(id);
    }
  }

  /* ---------- حلقه رسم ---------- */

  draw(now, dt, ctxInfo) {
    const ctx = this.ctx;
    const { pred, myId, snap, dead, myPos } = ctxInfo;

    // موقعیت دوربین
    let targetX, targetY;
    const srvMe = snap ? snap.players.find(p => p.id === myId) : null;
    if (srvMe && srvMe.al === 0) {
      targetX = srvMe.x; targetY = srvMe.y; // هنگام مرگ روی جای مرگ بمون
    } else {
      targetX = pred.x; targetY = pred.y;
    }
    const camLerp = Math.min(1, dt * 10);
    this.cam.x += (targetX - this.cam.x) * camLerp;
    this.cam.y += (targetY - this.cam.y) * camLerp;

    // کلیپ دوربین به مرزهای جهان
    const halfW = this.w / 2, halfH = this.h / 2;
    this.cam.x = S.WORLD.w >= this.w ? S.clamp(this.cam.x, halfW, S.WORLD.w - halfW) : S.WORLD.w / 2;
    this.cam.y = S.WORLD.h >= this.h ? S.clamp(this.cam.y, halfH, S.WORLD.h - halfH) : S.WORLD.h / 2;

    // لرزش
    let ox = 0, oy = 0;
    if (this.shake > 0.2) {
      ox = (Math.random() - 0.5) * this.shake;
      oy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.001, dt); // کاهش سریع
    } else this.shake = 0;

    const camX = this.cam.x - halfW + ox;
    const camY = this.cam.y - halfH + oy;
    const sx = (x) => x - camX;
    const sy = (y) => y - camY;

    // پس‌زمینه
    ctx.fillStyle = '#0b0f1a';
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.save();
    ctx.translate(-camX, -camY);

    this.drawGrid(ctx, camX, camY);
    this.drawObstacles(ctx);
    if (snap) this.drawPowerups(ctx, snap, now);

    // گلوله‌ها
    this.stepAndDrawBullets(ctx, dt);

    // تریسرهای شلیک خودم
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) { this.tracers.splice(i, 1); continue; }
      const a = tr.life / tr.max;
      const zOffset = (tr.z || S.BULLET_HEIGHT) * 0.6;
      const nx = tr.x + tr.vx * dt * 6, ny = tr.y + tr.vy * dt * 6 - zOffset;
      ctx.strokeStyle = `rgba(255, 240, 180, ${a})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tr.x, tr.y - zOffset);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      tr.x = nx; tr.y = ny;
    }

    if (snap) this.drawPlayers(ctx, snap, now, myId, pred);

    // فلاش لوله دیگران
    for (let i = this.muzzles.length - 1; i >= 0; i--) {
      const m = this.muzzles[i];
      m.life -= dt;
      if (m.life <= 0) { this.muzzles.splice(i, 1); continue; }
      const a = m.life / m.max;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.ang);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(22, -7);
      ctx.lineTo(18, 0);
      ctx.lineTo(22, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // حلقه‌ها
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) { this.rings.splice(i, 1); continue; }
      const k = 1 - r.life / r.max;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r + (r.max - r.r) * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // پارتیکل‌ها
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.05, dt);
      p.vy *= Math.pow(0.05, dt);
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // متن‌های شناور
    ctx.textAlign = 'center';
    ctx.font = '800 15px Vazirmatn, Tahoma, sans-serif';
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { this.texts.splice(i, 1); continue; }
      t.y -= 34 * dt;
      ctx.globalAlpha = Math.max(0, t.life / t.max);
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // نشانگر سفارشی
    this.drawCrosshair(ctx, dead);
  }

  drawGrid(ctx, camX, camY) {
    const step = 80;
    const x0 = Math.floor(camX / step) * step;
    const y0 = Math.floor(camY / step) * step;
    ctx.strokeStyle = 'rgba(56, 89, 140, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = x0; x < camX + this.w + step; x += step) {
      ctx.moveTo(x, camY);
      ctx.lineTo(x, camY + this.h);
    }
    for (let y = y0; y < camY + this.h + step; y += step) {
      ctx.moveTo(camX, y);
      ctx.lineTo(camX + this.w, y);
    }
    ctx.stroke();

    // خطوط اصلی
    ctx.strokeStyle = 'rgba(56, 89, 140, 0.3)';
    ctx.beginPath();
    const major = 400;
    const mx0 = Math.floor(camX / major) * major;
    const my0 = Math.floor(camY / major) * major;
    for (let x = mx0; x < camX + this.w + major; x += major) {
      ctx.moveTo(x, camY);
      ctx.lineTo(x, camY + this.h);
    }
    for (let y = my0; y < camY + this.h + major; y += major) {
      ctx.moveTo(camX, y);
      ctx.lineTo(camX + this.w, y);
    }
    ctx.stroke();

    // مرز جهان
    ctx.strokeStyle = 'rgba(239, 71, 111, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, S.WORLD.w, S.WORLD.h);
  }

  drawObstacles(ctx) {
    for (const o of S.OBSTACLES) {
      // سایه
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      this.roundRect(ctx, o.x + 5, o.y + 7, o.w, o.h, 8);
      ctx.fill();
      // بدنه
      const grad = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.h);
      grad.addColorStop(0, '#1c2c4d');
      grad.addColorStop(1, '#131e38');
      ctx.fillStyle = grad;
      this.roundRect(ctx, o.x, o.y, o.w, o.h, 8);
      ctx.fill();
      ctx.strokeStyle = o.parkour ? '#38bdf8' : '#33507f';
      ctx.lineWidth = o.parkour ? 2.5 : 2;
      ctx.stroke();
      // لبهٔ فیروزه‌ای سکوهای قابل‌پرش
      ctx.fillStyle = o.parkour ? 'rgba(56, 189, 248, 0.2)' : 'rgba(120, 160, 220, 0.12)';
      this.roundRect(ctx, o.x + 4, o.y + 4, o.w - 8, Math.min(10, o.h / 3), 5);
      ctx.fill();
    }
  }

  drawPowerups(ctx, snap, now) {
    for (const pu of snap.powerups) {
      const bob = Math.sin(now / 300 + pu.x) * 3;
      const y = pu.y - (Number.isFinite(pu.z) ? pu.z * 0.6 : 0) + bob;
      const info = POWERUP_VIS[pu.ty] || { color: '#fff', label: '?' };

      // هاله
      const glow = ctx.createRadialGradient(pu.x, y, 2, pu.x, y, 30);
      glow.addColorStop(0, info.color + '66');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pu.x, y, 30, 0, Math.PI * 2);
      ctx.fill();

      // جعبه
      ctx.save();
      ctx.translate(pu.x, y);
      ctx.rotate(Math.sin(now / 700 + pu.y) * 0.15);
      ctx.fillStyle = '#0d1730';
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, -14, -14, 28, 28, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = info.color;
      ctx.font = '900 15px Vazirmatn, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(info.label, 0, 1);
      ctx.restore();
    }
  }

  stepAndDrawBullets(ctx, dt) {
    for (const b of this.bulletsLive.values()) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // حذف برخوردی با موانع/مرز (سرور هم حذف می‌کند)
      if (b.x < 0 || b.y < 0 || b.x > S.WORLD.w || b.y > S.WORLD.h) { b.dead = true; continue; }
      for (const o of S.OBSTACLES) {
        const top = Number.isFinite(o.height) ? o.height : 22;
        if ((Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT) <= top && S.pointHitsRect(b.x, b.y, o, 3)) {
          b.dead = true; break;
        }
      }
    }
    for (const [id, b] of [...this.bulletsLive]) {
      if (b.dead) this.bulletsLive.delete(id);
    }

    for (const b of this.bulletsLive.values()) {
      const color = (S.WEAPONS[b.w] || S.WEAPONS.pistol).color;
      const len = Math.hypot(b.vx, b.vy) || 1;
      const by = b.y - (Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT) * 0.6;
      const tx = b.x - (b.vx / len) * 14;
      const ty = by - (b.vy / len) * 14;
      const grad = ctx.createLinearGradient(b.x, by, tx, ty);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'transparent');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(b.x, by, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPlayers(ctx, snap, now, myId, pred) {
    // نمونه‌گیری درون‌بندی شده برای بقیه
    const sample = window.__net ? window.__net.sample(now - INTERP_DELAY) : null;

    for (const p of snap.players) {
      if (p.al === 0) { this.spawnAt && this.spawnAt.delete(p.id); continue; } // مرده‌ها رندر نمی‌شوند

      if (!this.spawnAt) this.spawnAt = new Map();
      if (!this.spawnAt.has(p.id)) this.spawnAt.set(p.id, now);

      // فیزیک نرم: تولد پرشی + شناوری روح‌ها
      let pop = 1;
      const age = now - this.spawnAt.get(p.id);
      if (age < 400) {
        const t = Math.max(0, age / 400);
        const c1 = 1.70158, c3 = c1 + 1;
        const eob = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        pop = 0.4 + 0.6 * eob;
      }
      const ghost = !!(window.__ghosts && window.__ghosts.has(p.id));

      let x, y, z;
      if (p.id === myId) {
        x = pred.x; y = pred.y; z = Number.isFinite(pred.z) ? pred.z : (p.z || 0);
      } else if (sample) {
        const pa = sample.a.players.find(q => q.id === p.id);
        const pc = sample.c.players.find(q => q.id === p.id);
        if (pa && pc) {
          x = pa.x + (pc.x - pa.x) * sample.k;
          y = pa.y + (pc.y - pa.y) * sample.k;
          const za = Number.isFinite(pa.z) ? pa.z : (p.z || 0);
          const zc = Number.isFinite(pc.z) ? pc.z : (p.z || 0);
          z = za + (zc - za) * sample.k;
        } else { x = p.x; y = p.y; z = p.z || 0; }
      } else { x = p.x; y = p.y; z = p.z || 0; }

      let r = S.PLAYER.r * pop;
      if (ghost) {
        const ph = p.id.charCodeAt(p.id.length - 1) + p.id.length * 7;
        r *= 1 + Math.sin(now / 430 + ph) * 0.07;
      }
      const isMe = p.id === myId;

      // سایه روی زمین می‌ماند؛ مدل با ارتفاع پرش از آن جدا می‌شود.
      const jumpHeight = Math.max(0, Number.isFinite(z) ? z : 0);
      ctx.fillStyle = `rgba(0,0,0,${0.4 * Math.max(0.2, 1 - jumpHeight / 150)})`;
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.7, r * Math.max(0.45, 0.9 - jumpHeight / 220), r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      y -= jumpHeight * 0.65;

      // افکت سرعت
      if (p.sp) {
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, r + 5 + Math.sin(now / 80) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // اسلحه (زیر بدنه)
      ctx.strokeStyle = '#0a0f1c';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(p.a) * 4, y + Math.sin(p.a) * 4);
      ctx.lineTo(x + Math.cos(p.a) * (r + 10), y + Math.sin(p.a) * (r + 10));
      ctx.stroke();
      ctx.strokeStyle = (S.WEAPONS[p.w] || S.WEAPONS.pistol).color;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // بدنه (روح‌ها رنگ استخوانی کم‌رنگ دارند)
      const cBase = ghost ? lighten(p.c, 110) : p.c;
      const bodyGrad = ctx.createRadialGradient(x - 4, y - 5, 3, x, y, r);
      bodyGrad.addColorStop(0, ghost ? lighten(cBase, 30) : lighten(p.c, 40));
      bodyGrad.addColorStop(1, cBase);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isMe ? '#ffffff' : 'rgba(0,0,0,0.55)';
      ctx.lineWidth = isMe ? 2.5 : 2;
      ctx.stroke();

      // نوار سلامتی
      const barW = 34, barH = 5;
      const bx = x - barW / 2, by = y - r - 14;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      this.roundRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 3);
      ctx.fill();
      const hpFrac = S.clamp(p.hp / 100, 0, 1);
      ctx.fillStyle = hpFrac > 0.5 ? '#4ade80' : hpFrac > 0.25 ? '#facc15' : '#ef476f';
      this.roundRect(ctx, bx, by, barW * hpFrac, barH, 3);
      ctx.fill();

      // نام
      ctx.font = '700 12px Vazirmatn, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 3;
      ctx.strokeText(p.n, x, by - 5);
      ctx.fillStyle = isMe ? '#a5f3fc' : '#e6edf7';
      ctx.fillText(p.n, x, by - 5);
    }
  }

  drawCrosshair(ctx, dead) {
    if (dead) return;
    const { x, y } = this.mouse;
    const gap = 6, len = 9;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - gap - len, y); ctx.lineTo(x - gap, y);
    ctx.moveTo(x + gap, y); ctx.lineTo(x + gap + len, y);
    ctx.moveTo(x, y - gap - len); ctx.lineTo(x, y - gap);
    ctx.moveTo(x, y + gap); ctx.lineTo(x, y + gap + len);
    ctx.stroke();
    ctx.fillStyle = 'rgba(34, 211, 238, 0.95)';
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

const POWERUP_VIS = {
  health: { color: '#ef476f', label: '+' },
  speed: { color: '#4ade80', label: '⚡' },
  smg: { color: '#06d6a0', label: 'M' },
  shotgun: { color: '#f97316', label: 'S' },
  sniper: { color: '#a78bfa', label: 'A' },
  rifle: { color: '#38bdf8', label: 'R' },
  revolver: { color: '#fbbf24', label: 'H' },
  crossbow: { color: '#e2e8f0', label: 'C' },
};

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt);
  const g = Math.min(255, ((n >> 8) & 0xff) + amt);
  const b = Math.min(255, (n & 0xff) + amt);
  return `rgb(${r},${g},${b})`;
}

window.Renderer = Renderer;
})();
