"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // public/js/shared.js
  var require_shared = __commonJS({
    "public/js/shared.js"(exports, module) {
      (function(root, factory) {
        const mod = factory();
        if (typeof module !== "undefined" && module.exports) module.exports = mod;
        root.SHARED = mod;
      })(typeof globalThis !== "undefined" ? globalThis : exports, function() {
        "use strict";
        const WORLD = { w: 2e3, h: 1400 };
        const TICK_MS = 1e3 / 30;
        const PLAYER = {
          r: 16,
          height: 30,
          speed: 240,
          hp: 100,
          respawnMs: 3e3,
          spawnGap: 160
        };
        const JUMP_VELOCITY = 430;
        const GRAVITY = 980;
        const BULLET_HEIGHT = 15;
        const WEAPONS = {
          pistol: {
            key: "pistol",
            name: "\u062A\u067E\u0627\u0646\u0686\u0647",
            dmg: 26,
            rate: 340,
            speed: 760,
            mag: 14,
            reload: 1100,
            spread: 0.035,
            pellets: 1,
            color: "#ffd166"
          },
          smg: {
            key: "smg",
            name: "\u0645\u0633\u0644\u0633\u0644",
            dmg: 12,
            rate: 95,
            speed: 800,
            mag: 32,
            reload: 1500,
            spread: 0.1,
            pellets: 1,
            color: "#06d6a0"
          },
          shotgun: {
            key: "shotgun",
            name: "\u0634\u0627\u062A\u200C\u06AF\u0627\u0646",
            dmg: 11,
            rate: 950,
            speed: 680,
            mag: 6,
            reload: 2100,
            spread: 0.3,
            pellets: 6,
            color: "#ef476f"
          },
          sniper: {
            key: "sniper",
            name: "\u062A\u06A9\u200C\u062A\u06CC\u0631\u0627\u0646\u062F\u0627\u0632",
            dmg: 75,
            rate: 1450,
            speed: 1300,
            mag: 5,
            reload: 2300,
            spread: 6e-3,
            pellets: 1,
            color: "#a78bfa"
          },
          rifle: {
            key: "rifle",
            name: "\u062A\u0641\u0646\u06AF \u062A\u0647\u0627\u062C\u0645\u06CC",
            dmg: 18,
            rate: 145,
            speed: 1040,
            mag: 30,
            reload: 1650,
            spread: 0.055,
            pellets: 1,
            color: "#38bdf8"
          },
          revolver: {
            key: "revolver",
            name: "\u0647\u0641\u062A\u200C\u062A\u06CC\u0631",
            dmg: 48,
            rate: 520,
            speed: 930,
            mag: 6,
            reload: 1450,
            spread: 0.024,
            pellets: 1,
            color: "#fbbf24"
          },
          crossbow: {
            key: "crossbow",
            name: "\u06A9\u0645\u0627\u0646 \u067E\u0648\u0644\u0627\u062F\u06CC",
            dmg: 58,
            rate: 850,
            speed: 1500,
            mag: 4,
            reload: 1850,
            spread: 0.012,
            pellets: 1,
            color: "#e2e8f0"
          }
        };
        const POWERUP_TYPES = ["health", "speed", "smg", "shotgun", "sniper", "rifle", "revolver", "crossbow"];
        const OBSTACLES = [
          { x: 910, y: 610, w: 180, h: 180, height: 44, parkour: true },
          { x: 840, y: 240, w: 320, h: 34, height: 24 },
          { x: 840, y: 1126, w: 320, h: 34, height: 24 },
          { x: 460, y: 520, w: 34, h: 360, height: 38 },
          { x: 1506, y: 520, w: 34, h: 360, height: 38 },
          { x: 220, y: 220, w: 200, h: 44, height: 28 },
          { x: 1580, y: 220, w: 200, h: 44, height: 28 },
          { x: 220, y: 1136, w: 200, h: 44, height: 28 },
          { x: 1580, y: 1136, w: 200, h: 44, height: 28 },
          { x: 660, y: 180, w: 44, h: 180, height: 46, parkour: true },
          { x: 1296, y: 180, w: 44, h: 180, height: 46, parkour: true },
          { x: 660, y: 1040, w: 44, h: 180, height: 46, parkour: true },
          { x: 1296, y: 1040, w: 44, h: 180, height: 46, parkour: true },
          { x: 180, y: 620, w: 160, h: 44, height: 30 },
          { x: 1660, y: 620, w: 160, h: 44, height: 30 },
          { x: 540, y: 385, w: 96, h: 54, height: 34, parkour: true },
          { x: 1364, y: 385, w: 96, h: 54, height: 34, parkour: true },
          { x: 540, y: 965, w: 96, h: 54, height: 34, parkour: true },
          { x: 1364, y: 965, w: 96, h: 54, height: 34, parkour: true },
          { x: 760, y: 430, w: 80, h: 42, height: 48, parkour: true },
          { x: 1160, y: 930, w: 80, h: 42, height: 48, parkour: true },
          { x: 760, y: 815, w: 80, h: 42, height: 48, parkour: true },
          { x: 1160, y: 543, w: 80, h: 42, height: 48, parkour: true },
          { x: 830, y: 510, w: 42, h: 80, height: 58, parkour: true },
          { x: 1128, y: 800, w: 42, h: 90, height: 58, parkour: true }
        ];
        function clamp(v, lo, hi) {
          return v < lo ? lo : v > hi ? hi : v;
        }
        function sanitizeName(name) {
          if (typeof name !== "string") return "\u0628\u0627\u0632\u06CC\u06A9\u0646";
          let clean = "";
          for (const ch of name) {
            const code = ch.codePointAt(0);
            if (code >= 32 && code !== 127 && ch !== "<" && ch !== ">") clean += ch;
          }
          clean = clean.trim().slice(0, 16);
          return clean || "\u0628\u0627\u0632\u06CC\u06A9\u0646";
        }
        function circleHitsRect(x, y, r, rect, pad) {
          const p = pad || 0;
          const cx = clamp(x, rect.x, rect.x + rect.w);
          const cy = clamp(y, rect.y, rect.y + rect.h);
          const dx = x - cx, dy = y - cy;
          return dx * dx + dy * dy < (r + p) * (r + p);
        }
        function pointHitsRect(x, y, rect, pad) {
          const p = pad || 0;
          return x > rect.x - p && x < rect.x + rect.w + p && y > rect.y - p && y < rect.y + rect.h + p;
        }
        function rectClearance(x, y, rect) {
          const cx = clamp(x, rect.x, rect.x + rect.w);
          const cy = clamp(y, rect.y, rect.y + rect.h);
          return Math.hypot(x - cx, y - cy);
        }
        function moveWithCollision(x, y, r, dx, dy, obstacles, world) {
          let nx = clamp(x + dx, r, world.w - r);
          for (let i = 0; i < obstacles.length; i++) {
            if (circleHitsRect(nx, y, r, obstacles[i])) {
              nx = x;
              break;
            }
          }
          let ny = clamp(y + dy, r, world.h - r);
          for (let i = 0; i < obstacles.length; i++) {
            if (circleHitsRect(nx, ny, r, obstacles[i])) {
              ny = y;
              break;
            }
          }
          return [nx, ny];
        }
        const MOVE_ACCEL = 9;
        function moveWithVel(x, y, vx, vy, tvx, tvy, dt, r, obstacles, world, accel, elevation) {
          const k = Math.min(1, (accel || MOVE_ACCEL) * dt);
          const z = Number.isFinite(elevation) ? elevation : 0;
          const blocksAtHeight = (o) => z < (Number.isFinite(o.height) ? o.height : 22) - 1e-3;
          vx += (tvx - vx) * k;
          vy += (tvy - vy) * k;
          let nx = clamp(x + vx * dt, r, world.w - r);
          let hitX = false;
          for (let i = 0; i < obstacles.length; i++) {
            const o = obstacles[i];
            if (blocksAtHeight(o) && circleHitsRect(nx, y, r, o)) {
              nx = x;
              hitX = true;
              break;
            }
          }
          let ny = clamp(y + vy * dt, r, world.h - r);
          let hitY = false;
          for (let i = 0; i < obstacles.length; i++) {
            const o = obstacles[i];
            if (blocksAtHeight(o) && circleHitsRect(nx, ny, r, o)) {
              ny = y;
              hitY = true;
              break;
            }
          }
          if (hitX) vx = 0;
          if (hitY) vy = 0;
          return { x: nx, y: ny, vx, vy };
        }
        function surfaceHeightAt(x, y, obstacles, radius) {
          const r = radius == null ? PLAYER.r * 0.8 : Math.max(0, radius);
          let height = 0;
          for (let i = 0; i < obstacles.length; i++) {
            const o = obstacles[i];
            const top = Number.isFinite(o.height) ? o.height : 22;
            if (top > height && rectClearance(x, y, o) <= r) height = top;
          }
          return height;
        }
        function stepVertical(z, vz, grounded, jumpPressed, support, dt) {
          let nextZ = Math.max(0, Number.isFinite(z) ? z : 0);
          let nextVz = Number.isFinite(vz) ? vz : 0;
          let onGround = !!grounded;
          const floor = Math.max(0, Number.isFinite(support) ? support : 0);
          const frame = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
          if (onGround && jumpPressed) {
            nextVz = JUMP_VELOCITY;
            onGround = false;
          }
          if (onGround) {
            if (floor >= nextZ - 0.05) return { z: floor, vz: 0, grounded: true };
            onGround = false;
            nextVz = 0;
          }
          nextZ = Math.max(0, nextZ + nextVz * frame - 0.5 * GRAVITY * frame * frame);
          nextVz -= GRAVITY * frame;
          if (nextVz < 0 && nextZ <= floor + 0.5) {
            return { z: floor, vz: 0, grounded: true };
          }
          return { z: nextZ, vz: nextVz, grounded: false };
        }
        function distToSeg(px, py, x1, y1, x2, y2) {
          const dx = x2 - x1, dy = y2 - y1;
          const len2 = dx * dx + dy * dy;
          let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
          t = clamp(t, 0, 1);
          return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
        }
        function segHitsCircle(x1, y1, x2, y2, cx, cy, cr) {
          return distToSeg(cx, cy, x1, y1, x2, y2) <= cr;
        }
        function findSpawn(obstacles, world, occupied, tries) {
          tries = tries || 80;
          const margin = PLAYER.r + 44;
          for (let t = 0; t < tries; t++) {
            const x = margin + Math.random() * (world.w - margin * 2);
            const y = margin + Math.random() * (world.h - margin * 2);
            let ok = true;
            for (let i = 0; i < obstacles.length; i++) {
              if (rectClearance(x, y, obstacles[i]) < PLAYER.r + 18) {
                ok = false;
                break;
              }
            }
            if (!ok) continue;
            for (let i = 0; i < occupied.length; i++) {
              const o = occupied[i];
              if (o.alive === false) continue;
              if (Math.hypot(x - o.x, y - o.y) < PLAYER.spawnGap) {
                ok = false;
                break;
              }
            }
            if (ok) return { x: Math.round(x), y: Math.round(y) };
          }
          for (let t = 0; t < 200; t++) {
            const x = margin + Math.random() * (world.w - margin * 2);
            const y = margin + Math.random() * (world.h - margin * 2);
            let ok = true;
            for (let i = 0; i < obstacles.length; i++) {
              if (rectClearance(x, y, obstacles[i]) < PLAYER.r + 18) {
                ok = false;
                break;
              }
            }
            if (ok) return { x: Math.round(x), y: Math.round(y) };
          }
          return { x: world.w / 2, y: world.h / 2 };
        }
        function r1(v) {
          return Math.round(v * 10) / 10;
        }
        return {
          WORLD,
          TICK_MS,
          PLAYER,
          WEAPONS,
          POWERUP_TYPES,
          OBSTACLES,
          MOVE_ACCEL,
          JUMP_VELOCITY,
          GRAVITY,
          BULLET_HEIGHT,
          clamp,
          sanitizeName,
          circleHitsRect,
          pointHitsRect,
          rectClearance,
          moveWithCollision,
          moveWithVel,
          surfaceHeightAt,
          stepVertical,
          distToSeg,
          segHitsCircle,
          findSpawn,
          r1
        };
      });
    }
  });

  // src/game.js
  var require_game = __commonJS({
    "src/game.js"(exports, module) {
      "use strict";
      var S = require_shared();
      var COLORS = ["#22d3ee", "#f472b6", "#facc15", "#4ade80", "#a78bfa", "#fb923c", "#38bdf8", "#f87171"];
      var MAX_PLAYERS = 16;
      var MAX_POWERUPS = 6;
      var POWERUP_INTERVAL = 6500;
      var Game2 = class {
        constructor() {
          this.players = /* @__PURE__ */ new Map();
          this.bullets = /* @__PURE__ */ new Map();
          this.powerups = /* @__PURE__ */ new Map();
          this.events = [];
          this.idSeq = 1;
          this.colorSeq = 0;
          this.lastTick = 0;
          this.lastPowerup = Date.now();
        }
        /* ---------- بازیکن ---------- */
        addPlayer(meta, name) {
          if (this.players.size >= MAX_PLAYERS) return null;
          const now = Date.now();
          const id = "p" + this.idSeq++;
          const spawn = S.findSpawn(S.OBSTACLES, S.WORLD, [...this.players.values()]);
          const p = {
            id,
            transport: meta && meta.transport || "ws",
            ws: meta && meta.ws || null,
            token: meta && meta.token || null,
            lastSeen: now,
            name: S.sanitizeName(name),
            x: spawn.x,
            y: spawn.y,
            a: 0,
            z: 0,
            vz: 0,
            grounded: true,
            hp: S.PLAYER.hp,
            alive: true,
            respawnAt: 0,
            weapon: "pistol",
            ammo: S.WEAPONS.pistol.mag,
            reloading: 0,
            nextShot: 0,
            speedUntil: 0,
            vx: 0,
            vy: 0,
            // سرعت فعلی (فیزیک نرم + لیز خوردن ضربه)
            input: { u: 0, d: 0, l: 0, r: 0, a: 0, f: 0, rl: 0, j: 0, jp: 0 },
            kills: 0,
            deaths: 0,
            color: COLORS[this.colorSeq++ % COLORS.length],
            msgCount: 0,
            windowStart: now
          };
          this.players.set(id, p);
          this.events.push({ k: "join", id, n: p.name, c: p.color });
          return p;
        }
        removePlayer(id) {
          const p = this.players.get(id);
          if (!p) return;
          this.players.delete(id);
          this.events.push({ k: "leave", id, n: p.name });
        }
        rateOk(p, now) {
          if (now - p.windowStart > 1e3) {
            p.windowStart = now;
            p.msgCount = 0;
          }
          return ++p.msgCount <= 130;
        }
        setInput(id, msg, now) {
          const p = this.players.get(id);
          if (!p || !p.alive) return;
          if (!this.rateOk(p, now)) return;
          const i = p.input;
          i.u = msg.u ? 1 : 0;
          i.d = msg.d ? 1 : 0;
          i.l = msg.l ? 1 : 0;
          i.r = msg.r ? 1 : 0;
          i.f = msg.f ? 1 : 0;
          i.rl = msg.rl ? 1 : 0;
          const jump = msg.j ? 1 : 0;
          if (jump && !i.j) i.jp = 1;
          i.j = jump;
          if (typeof msg.a === "number" && isFinite(msg.a)) i.a = msg.a;
        }
        /* ---------- حلقه بازی ---------- */
        tick(now) {
          if (!this.lastTick) this.lastTick = now;
          const dt = Math.min((now - this.lastTick) / 1e3, 0.1);
          this.lastTick = now;
          for (const p of this.players.values()) {
            if (!p.alive) {
              if (now >= p.respawnAt) this.respawn(p, now);
              continue;
            }
            this.stepPlayer(p, now, dt);
          }
          this.stepBullets(dt, now);
          this.stepPowerups(now);
        }
        stepPlayer(p, now, dt) {
          const W = S.WEAPONS[p.weapon];
          const i = p.input;
          if (p.reloading && now >= p.reloading) {
            p.ammo = W.mag;
            p.reloading = 0;
          }
          if (i.rl && !p.reloading && p.ammo < W.mag) {
            p.reloading = now + W.reload;
          }
          let tvx = 0, tvy = 0;
          let dx = (i.r ? 1 : 0) - (i.l ? 1 : 0);
          let dy = (i.d ? 1 : 0) - (i.u ? 1 : 0);
          if (dx || dy) {
            const len = Math.hypot(dx, dy);
            const speed = S.PLAYER.speed * (now < p.speedUntil ? 1.35 : 1);
            tvx = dx / len * speed;
            tvy = dy / len * speed;
          }
          const jumpRequested = !!i.jp;
          i.jp = 0;
          const wasGrounded = p.grounded;
          const jumpVelocity = wasGrounded && jumpRequested ? S.JUMP_VELOCITY : p.vz;
          const airborneForMove = !wasGrounded || wasGrounded && jumpRequested;
          const moveHeight = airborneForMove ? Math.max(p.z, p.z + jumpVelocity * dt - 0.5 * S.GRAVITY * dt * dt) : p.z;
          const mv = S.moveWithVel(
            p.x,
            p.y,
            p.vx,
            p.vy,
            tvx,
            tvy,
            dt,
            S.PLAYER.r,
            S.OBSTACLES,
            S.WORLD,
            S.MOVE_ACCEL,
            moveHeight
          );
          p.x = mv.x;
          p.y = mv.y;
          p.vx = mv.vx;
          p.vy = mv.vy;
          const support = S.surfaceHeightAt(p.x, p.y, S.OBSTACLES, S.PLAYER.r * 0.8);
          const vz = S.stepVertical(p.z, p.vz, wasGrounded, jumpRequested, support, dt);
          p.z = vz.z;
          p.vz = vz.vz;
          p.grounded = vz.grounded;
          if (typeof i.a === "number") p.a = i.a;
          if (p.ammo <= 0 && !p.reloading) {
            p.reloading = now + W.reload;
          }
          if (i.f && now >= p.nextShot && !p.reloading && p.ammo > 0) {
            this.fire(p, now);
          }
        }
        fire(p, now) {
          const W = S.WEAPONS[p.weapon];
          p.nextShot = now + W.rate;
          p.ammo--;
          const mx = p.x + Math.cos(p.a) * (S.PLAYER.r + 8);
          const my = p.y + Math.sin(p.a) * (S.PLAYER.r + 8);
          for (let k = 0; k < W.pellets; k++) {
            let ang = p.a + (Math.random() - 0.5) * 2 * W.spread;
            if (W.pellets > 1) {
              const fan = (k / (W.pellets - 1) - 0.5) * 2 * W.spread;
              ang = p.a + fan + (Math.random() - 0.5) * 0.06;
            }
            const id = "b" + this.idSeq++;
            this.bullets.set(id, {
              id,
              x: mx,
              y: my,
              z: p.z + S.BULLET_HEIGHT,
              vx: Math.cos(ang) * W.speed,
              vy: Math.sin(ang) * W.speed,
              o: p.id,
              w: p.weapon,
              dmg: W.dmg,
              born: now,
              life: 0
            });
          }
          this.events.push({ k: "shot", id: p.id, a: Math.round(p.a * 100) / 100, w: p.weapon });
        }
        stepBullets(dt, now) {
          const dead = [];
          for (const b of this.bullets.values()) {
            const travel = Math.hypot(b.vx, b.vy) * dt;
            const steps = Math.max(1, Math.ceil(travel / 12));
            const sdt = dt / steps;
            let remove = false;
            for (let s = 0; s < steps && !remove; s++) {
              const px = b.x, py = b.y;
              b.x += b.vx * sdt;
              b.y += b.vy * sdt;
              if (b.x < 0 || b.y < 0 || b.x > S.WORLD.w || b.y > S.WORLD.h) {
                remove = true;
                break;
              }
              for (let oi = 0; oi < S.OBSTACLES.length; oi++) {
                const wall = S.OBSTACLES[oi];
                const top = Number.isFinite(wall.height) ? wall.height : 22;
                if ((Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT) <= top && S.pointHitsRect(b.x, b.y, wall, 3)) {
                  remove = true;
                  this.events.push({ k: "wall", x: S.r1(b.x), y: S.r1(b.y) });
                  break;
                }
              }
              if (remove) break;
              for (const p of this.players.values()) {
                if (!p.alive || p.id === b.o) continue;
                const bulletZ = Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT;
                if (bulletZ < p.z - 3 || bulletZ > p.z + S.PLAYER.height + 3) continue;
                if (S.segHitsCircle(px, py, b.x, b.y, p.x, p.y, S.PLAYER.r + 3)) {
                  this.damage(p, b, now);
                  remove = true;
                  break;
                }
              }
            }
            b.life += dt;
            if (remove || b.life > 2.2) dead.push(b.id);
          }
          for (const id of dead) this.bullets.delete(id);
        }
        damage(p, b, now) {
          if (!p.alive) return;
          p.hp -= b.dmg;
          const bl = Math.hypot(b.vx, b.vy) || 1;
          const kb = b.w === "sniper" ? 300 : b.w === "shotgun" ? 200 : b.w === "smg" ? 90 : 130;
          p.vx = (p.vx || 0) + b.vx / bl * kb;
          p.vy = (p.vy || 0) + b.vy / bl * kb;
          this.events.push({ k: "hit", t: p.id, by: b.o, dmg: b.dmg, x: S.r1(p.x), y: S.r1(p.y) });
          if (p.hp <= 0) {
            p.hp = 0;
            p.alive = false;
            p.deaths++;
            p.respawnAt = now + S.PLAYER.respawnMs;
            const killer = this.players.get(b.o);
            if (killer && killer.id !== p.id) killer.kills++;
            this.events.push({
              k: "kill",
              by: b.o,
              d: p.id,
              wd: b.w,
              ra: p.respawnAt,
              x: S.r1(p.x),
              y: S.r1(p.y),
              c: p.color,
              n: p.name
            });
          }
        }
        respawn(p, now) {
          const spawn = S.findSpawn(S.OBSTACLES, S.WORLD, [...this.players.values()]);
          p.x = spawn.x;
          p.y = spawn.y;
          p.z = 0;
          p.vz = 0;
          p.grounded = true;
          p.hp = S.PLAYER.hp;
          p.alive = true;
          p.respawnAt = 0;
          p.weapon = "pistol";
          p.ammo = S.WEAPONS.pistol.mag;
          p.reloading = 0;
          p.speedUntil = 0;
          p.vx = 0;
          p.vy = 0;
          p.nextShot = now + 300;
          this.events.push({ k: "rsp", id: p.id, x: spawn.x, y: spawn.y });
        }
        /* ---------- آیتم‌ها ---------- */
        stepPowerups(now) {
          if (this.powerups.size < MAX_POWERUPS && now - this.lastPowerup > POWERUP_INTERVAL) {
            this.lastPowerup = now;
            const players = [...this.players.values()];
            const platforms = S.OBSTACLES.filter((o) => o.parkour && o.w >= 44 && o.h >= 44);
            let spot;
            if (platforms.length && Math.random() < 0.35) {
              const platform = platforms[Math.floor(Math.random() * platforms.length)];
              spot = {
                x: Math.round(platform.x + platform.w / 2),
                y: Math.round(platform.y + platform.h / 2),
                z: platform.height
              };
            } else {
              const ground = S.findSpawn(S.OBSTACLES, S.WORLD, [], 60);
              spot = { x: ground.x, y: ground.y, z: 0 };
            }
            const far = players.every((p) => !p.alive || Math.hypot(p.x - spot.x, p.y - spot.y) > 110);
            if (far) {
              const roll = Math.random();
              const type = roll < 0.2 ? "health" : roll < 0.34 ? "speed" : roll < 0.46 ? "smg" : roll < 0.57 ? "shotgun" : roll < 0.67 ? "sniper" : roll < 0.79 ? "rifle" : roll < 0.9 ? "revolver" : "crossbow";
              const id = "u" + this.idSeq++;
              this.powerups.set(id, { id, type, x: spot.x, y: spot.y, z: spot.z, born: now });
            }
          }
          const taken = [];
          for (const pu of this.powerups.values()) {
            for (const p of this.players.values()) {
              if (!p.alive) continue;
              if (Math.abs(p.z - (Number.isFinite(pu.z) ? pu.z : 0)) > 24) continue;
              if (Math.hypot(p.x - pu.x, p.y - pu.y) >= S.PLAYER.r + 15) continue;
              if (pu.type === "health" && p.hp >= S.PLAYER.hp) continue;
              if (pu.type === "health") {
                p.hp = Math.min(S.PLAYER.hp, p.hp + 45);
              } else if (pu.type === "speed") {
                p.speedUntil = now + 8e3;
              } else {
                p.weapon = pu.type;
                p.ammo = S.WEAPONS[pu.type].mag;
                p.reloading = 0;
                p.nextShot = Math.min(p.nextShot, now + 150);
              }
              this.events.push({ k: "pick", id: p.id, ty: pu.type, x: S.r1(pu.x), y: S.r1(pu.y) });
              taken.push(pu.id);
              break;
            }
          }
          for (const id of taken) this.powerups.delete(id);
        }
        /* ---------- خروجی ---------- */
        snapshot(now) {
          const players = [];
          for (const p of this.players.values()) {
            players.push({
              id: p.id,
              n: p.name,
              c: p.color,
              x: S.r1(p.x),
              y: S.r1(p.y),
              z: S.r1(p.z),
              vz: S.r1(p.vz),
              gr: p.grounded ? 1 : 0,
              a: Math.round(p.a * 100) / 100,
              hp: Math.max(0, Math.round(p.hp)),
              w: p.weapon,
              am: p.ammo,
              rl: p.reloading ? 1 : 0,
              al: p.alive ? 1 : 0,
              sp: now < p.speedUntil ? 1 : 0,
              k: p.kills,
              d: p.deaths
            });
          }
          const bullets = [];
          for (const b of this.bullets.values()) {
            bullets.push({
              id: b.id,
              x: S.r1(b.x),
              y: S.r1(b.y),
              z: S.r1(Number.isFinite(b.z) ? b.z : S.BULLET_HEIGHT),
              vx: Math.round(b.vx),
              vy: Math.round(b.vy),
              o: b.o,
              w: b.w
            });
          }
          const powerups = [];
          for (const pu of this.powerups.values()) {
            powerups.push({ id: pu.id, ty: pu.type, x: pu.x, y: pu.y, z: Number.isFinite(pu.z) ? pu.z : 0 });
          }
          return {
            t: "state",
            now,
            players,
            bullets,
            powerups,
            ev: this.events.length ? this.events.splice(0, 400) : []
          };
        }
      };
      module.exports = { Game: Game2, MAX_PLAYERS };
    }
  });

  // src/bots.js
  var require_bots = __commonJS({
    "src/bots.js"(exports, module) {
      "use strict";
      var S = require_shared();
      var BOT_DEFS2 = [
        { name: "\u0644\u0648\u0644\u0648", ghost: "looloo" },
        { name: "\u062F\u06CC\u0648 \u0633\u0631\u062E", ghost: "div" },
        { name: "\u067E\u0631\u06CC", ghost: "peri" },
        { name: "\u062D\u0627\u062C\u06CC \u0641\u06CC\u0631\u0648\u0632", ghost: "hajji" },
        { name: "\u062C\u0646 \u0633\u06CC\u0627\u0647", ghost: "jinn" },
        { name: "\u0639\u0641\u0631\u06CC\u062A", ghost: "ifrit" }
      ];
      var TAU = Math.PI * 2;
      function angDiff(a, b) {
        let d = (b - a) % TAU;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        return d;
      }
      var BotDriver2 = class {
        constructor(game, botIds) {
          this.game = game;
          this.ids = botIds;
          this.st = /* @__PURE__ */ new Map();
        }
        _state(id) {
          let s = this.st.get(id);
          if (!s) {
            s = {
              aim: Math.random() * TAU,
              retarget: 0,
              target: null,
              tLastX: 0,
              tLastY: 0,
              tLastT: 0,
              tVx: 0,
              tVy: 0,
              strafe: Math.random() < 0.5 ? 1 : -1,
              strafeAt: 0,
              wanderX: S.WORLD.w / 2,
              wanderY: S.WORLD.h / 2,
              wanderAt: 0,
              seed: Math.random() * 1e3,
              lastX: 0,
              lastY: 0,
              lastT: 0,
              jumpAt: 0
            };
            this.st.set(id, s);
          }
          return s;
        }
        tick(now, dt) {
          const g = this.game;
          for (const id of this.ids) {
            const p = g.players.get(id);
            if (!p) continue;
            if (!p.alive) {
              const s0 = this.st.get(id);
              if (s0) s0.target = null;
              continue;
            }
            const s = this._state(id);
            if (now >= s.retarget || !s.target || !g.players.get(s.target)) {
              s.retarget = now + 400;
              let best = null, bestD = Infinity;
              for (const q of g.players.values()) {
                if (q.id === id || !q.alive) continue;
                const d2 = Math.hypot(q.x - p.x, q.y - p.y);
                if (d2 < bestD) {
                  bestD = d2;
                  best = q;
                }
              }
              if (best && best.id !== s.target) {
                s.target = best.id;
                s.tLastX = best.x;
                s.tLastY = best.y;
                s.tLastT = now;
                s.tVx = 0;
                s.tVy = 0;
              } else if (!best) {
                s.target = null;
              }
            }
            const target = s.target ? g.players.get(s.target) : null;
            let aimX = p.x, aimY = p.y, dist = 9999;
            if (target && target.alive) {
              if (now > s.tLastT) {
                const el = (now - s.tLastT) / 1e3;
                if (el > 1e-3 && el < 1) {
                  s.tVx = s.tVx * 0.5 + (target.x - s.tLastX) / el * 0.5;
                  s.tVy = s.tVy * 0.5 + (target.y - s.tLastY) / el * 0.5;
                }
                s.tLastX = target.x;
                s.tLastY = target.y;
                s.tLastT = now;
              }
              dist = Math.hypot(target.x - p.x, target.y - p.y);
              const lead = Math.min(dist / 800, 0.5);
              aimX = target.x + s.tVx * lead;
              aimY = target.y + s.tVy * lead;
            } else {
              if (now >= s.wanderAt) {
                s.wanderAt = now + 3500 + Math.random() * 2500;
                let pu = null, puD = 550;
                for (const u2 of g.powerups.values()) {
                  const d2 = Math.hypot(u2.x - p.x, u2.y - p.y);
                  if (d2 < puD) {
                    puD = d2;
                    pu = u2;
                  }
                }
                if (pu && (pu.type !== "health" || p.hp < 80)) {
                  s.wanderX = pu.x;
                  s.wanderY = pu.y;
                } else {
                  s.wanderX = 120 + Math.random() * (S.WORLD.w - 240);
                  s.wanderY = 120 + Math.random() * (S.WORLD.h - 240);
                }
              }
              aimX = s.wanderX;
              aimY = s.wanderY;
              dist = Math.hypot(aimX - p.x, aimY - p.y);
            }
            let desiredAim = Math.atan2(aimY - p.y, aimX - p.x);
            let moveAng = desiredAim;
            if (target && target.alive) {
              if (dist < 190) moveAng += Math.PI;
              else if (dist > 460) moveAng = desiredAim;
              else {
                if (now >= s.strafeAt) {
                  s.strafeAt = now + 1200 + Math.random() * 1800;
                  if (Math.random() < 0.55) s.strafe *= -1;
                }
                moveAng = desiredAim + Math.PI / 2 * s.strafe;
              }
            }
            const probe = 46;
            const px = p.x + Math.cos(moveAng) * probe;
            const py = p.y + Math.sin(moveAng) * probe;
            let blocked = false;
            for (const o of S.OBSTACLES) {
              const top = Number.isFinite(o.height) ? o.height : 22;
              if (p.z < top && S.circleHitsRect(px, py, S.PLAYER.r + 4, o)) {
                blocked = true;
                break;
              }
            }
            const jump = blocked && p.grounded && now >= s.jumpAt;
            if (jump) s.jumpAt = now + 1100;
            if (blocked || px < 30 || py < 30 || px > S.WORLD.w - 30 || py > S.WORLD.h - 30) {
              moveAng += (s.seed % 2 < 1 ? 1 : -1) * (Math.PI / 2.3);
            }
            const wobble = Math.sin(now / 420 + s.seed) * 0.05;
            const noise = target ? 0.03 : 0.12;
            const err = (Math.random() - 0.5) * noise + wobble;
            const desired = desiredAim + err;
            const turn = 7 * dt;
            const diff = angDiff(s.aim, desired);
            s.aim += Math.max(-turn, Math.min(turn, diff));
            let u = false, d = false, l = false, r = false;
            const md = Math.cos(moveAng), my = Math.sin(moveAng);
            if (md > 0.35) r = true;
            if (md < -0.35) l = true;
            if (my > 0.35) d = true;
            if (my < -0.35) u = true;
            let fire = false;
            if (target && target.alive && dist < 760) {
              const align = Math.abs(angDiff(s.aim, Math.atan2(aimY - p.y, aimX - p.x)));
              fire = align < 0.13 && Math.random() < 0.85;
            }
            const W = S.WEAPONS[p.weapon];
            const rl = p.ammo < W.mag * 0.25 && Math.random() < 0.05;
            g.setInput(id, { u, d, l, r, a: s.aim, f: fire, rl, j: jump }, now);
          }
        }
      };
      module.exports = { BotDriver: BotDriver2, BOT_DEFS: BOT_DEFS2 };
    }
  });

  // src/offline.js
  var { Game } = require_game();
  var { BotDriver, BOT_DEFS } = require_bots();
  window.__createOfflineNet = function() {
    const NetBase = window.Net;
    if (!NetBase) throw new Error("Net \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A");
    class OfflineNet extends NetBase {
      constructor() {
        super();
        this.mode = "offline";
        this._timer = null;
        this._game = null;
        this._bots = null;
      }
      connect(name) {
        this.stage("offline");
        try {
          const g = new Game();
          this._game = g;
          const me = g.addPlayer({ transport: "local" }, name);
          this.id = me.id;
          const defs = BOT_DEFS.slice(0, 5);
          const botIds = [];
          const ghosts = /* @__PURE__ */ new Set();
          const skins = {};
          for (const d of defs) {
            const b = g.addPlayer({ transport: "local" }, d.name);
            if (!b) break;
            botIds.push(b.id);
            ghosts.add(b.id);
            skins[b.id] = d.ghost;
          }
          window.__ghosts = ghosts;
          window.__ghostSkins = skins;
          this._bots = new BotDriver(g, botIds);
          this.connected = true;
          this.emit("init", { id: me.id, offline: true, bots: botIds.length });
          let last = Date.now();
          this._timer = setInterval(() => {
            const now = Date.now();
            const dt = Math.min((now - last) / 1e3, 0.1);
            last = now;
            try {
              this._bots.tick(now, dt);
              g.tick(now);
              const snap = g.snapshot(now);
              this._pushState(snap);
            } catch (e) {
              if (window.__logConn3d) window.__logConn3d("\u062E\u0637\u0627\u06CC \u0645\u0648\u062A\u0648\u0631 \u0622\u0641\u0644\u0627\u06CC\u0646: " + (e && e.message));
            }
          }, 33);
        } catch (e) {
          this.emit("fail", { msg: "\u0633\u0627\u062E\u062A \u0645\u06CC\u062F\u0627\u0646 \u0622\u0641\u0644\u0627\u06CC\u0646 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F: " + (e && e.message) });
        }
      }
      sendInput(inp) {
        if (!this._game) return;
        this._game.setInput(this.id, {
          u: inp.u,
          d: inp.d,
          l: inp.l,
          r: inp.r,
          a: inp.a,
          f: inp.f,
          rl: inp.rl,
          j: inp.j
        }, Date.now());
      }
      ping() {
        this.pingMs = 0;
        this.emit("pong", 0);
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
})();
