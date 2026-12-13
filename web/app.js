/* Tiny Us — web (PWA). A cozy pixel-ish world for two. Fully offline; data stays on device. */
(() => {
  "use strict";

  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d");
  const toastEl = document.getElementById("toast");

  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  /* ---------- storage ---------- */
  const store = {
    get memories() {
      try { return JSON.parse(localStorage.getItem("tinyus.memories") || "[]"); }
      catch { return []; }
    },
    set memories(v) { localStorage.setItem("tinyus.memories", JSON.stringify(v)); },
    get birthdays() {
      try { return JSON.parse(localStorage.getItem("tinyus.birthdays") || "{}"); }
      catch { return {}; }
    },
    set birthdays(v) { localStorage.setItem("tinyus.birthdays", JSON.stringify(v)); }
  };

  /* ---------- time & season ---------- */
  const MONTH = ["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
  function nowParts() {
    const d = new Date();
    const h = d.getHours() + d.getMinutes() / 60;
    const month = d.getMonth(); // 0..11
    const season = Math.floor(((month + 1) % 12) / 3); // 0 spr,1 sum,2 aut,3 win
    const md = String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    return { h, month, season, md, d };
  }

  // sky palettes [top, bottom] by hour keyframes
  const STOPS = [
    [0,  ["#14122b", "#241b3f"]],
    [5,  ["#3a2c52", "#b9748f"]],
    [8,  ["#8ec9e8", "#d6eef6"]],
    [12, ["#79c4ea", "#cdeffb"]],
    [17, ["#f6a96b", "#ffd9a0"]],
    [19, ["#e6728f", "#ffb27a"]],
    [21, ["#3a2150", "#7a3f6e"]],
    [24, ["#14122b", "#241b3f"]]
  ];
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hex(c) {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(c1, c2, t) {
    const a = hex(c1), b = hex(c2);
    return `rgb(${Math.round(lerp(a[0],b[0],t))},${Math.round(lerp(a[1],b[1],t))},${Math.round(lerp(a[2],b[2],t))})`;
  }
  function sky() {
    const h = nowParts().h;
    let i = 0;
    while (i < STOPS.length - 1 && h > STOPS[i + 1][0]) i++;
    const [h0, c0] = STOPS[i], [h1, c1] = STOPS[i + 1] || STOPS[i];
    const t = h1 === h0 ? 0 : (h - h0) / (h1 - h0);
    return [mix(c0[0], c1[0], t), mix(c0[1], c1[1], t)];
  }
  function isNight() { const h = nowParts().h; return h < 5.5 || h >= 20; }

  /* ---------- cats ---------- */
  const cats = [
    { name: "علی", color: "#2b2b35", belly: "#3c3c4a", accent: "#7aa2ff", bow: false, x: 0.40, facing: 1, bob: 0, blink: 0, nextBlink: 2 },
    { name: "هانیه", color: "#fbfbfd", belly: "#ffe9f1", accent: "#ff9ec4", bow: true, x: 0.60, facing: -1, bob: 0, blink: 0, nextBlink: 3 }
  ];
  let catScreen = []; // css px centers for hit-testing

  function drawCat(c, cx, cy, s, t) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(c.facing, 1);
    const breathe = 1 + Math.sin(t * 1.6 + c.x * 9) * 0.02;
    ctx.scale(s * breathe, s * breathe);

    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.ellipse(0, 26, 34, 9, 0, 0, Math.PI * 2); ctx.fill();

    // tail
    ctx.strokeStyle = c.color; ctx.lineWidth = 9; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-26, 18);
    ctx.quadraticCurveTo(-50, 10 + Math.sin(t * 2 + c.x * 5) * 6, -44, -10 + Math.sin(t * 2 + c.x * 5) * 6);
    ctx.stroke();

    // body
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.ellipse(0, 8, 26, 28, 0, 0, Math.PI * 2); ctx.fill();
    // belly
    ctx.fillStyle = c.belly;
    ctx.beginPath(); ctx.ellipse(0, 14, 15, 18, 0, 0, Math.PI * 2); ctx.fill();

    // head
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(0, -22, 20, 0, Math.PI * 2); ctx.fill();
    // ears
    ctx.beginPath();
    ctx.moveTo(-18, -30); ctx.lineTo(-8, -44); ctx.lineTo(-2, -32); ctx.closePath();
    ctx.moveTo(18, -30); ctx.lineTo(8, -44); ctx.lineTo(2, -32); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.moveTo(-14, -32); ctx.lineTo(-9, -39); ctx.lineTo(-6, -33); ctx.closePath();
    ctx.moveTo(14, -32); ctx.lineTo(9, -39); ctx.lineTo(6, -33); ctx.closePath();
    ctx.fill();

    // bow (Haniyeh)
    if (c.bow) {
      ctx.fillStyle = "#ff5e8a";
      ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(-9, -40); ctx.lineTo(-9, -28); ctx.closePath();
      ctx.moveTo(0, -34); ctx.lineTo(9, -40); ctx.lineTo(9, -28); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -34, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    // eyes (blink)
    const eyeY = -24;
    ctx.fillStyle = "#1c1c22";
    if (c.blink > 0) {
      ctx.lineWidth = 2; ctx.strokeStyle = "#1c1c22";
      ctx.beginPath(); ctx.moveTo(-9, eyeY); ctx.lineTo(-4, eyeY); ctx.moveTo(9, eyeY); ctx.lineTo(4, eyeY); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(-6.5, eyeY, 2.6, 0, Math.PI * 2); ctx.arc(6.5, eyeY, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(-5.8, eyeY - 0.8, 0.9, 0, Math.PI * 2); ctx.arc(7.2, eyeY - 0.8, 0.9, 0, Math.PI * 2); ctx.fill();
    }
    // nose
    ctx.fillStyle = "#ff9bbf";
    ctx.beginPath(); ctx.arc(0, -19, 1.8, 0, Math.PI * 2); ctx.fill();
    // whiskers
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(2, -19); ctx.lineTo(16, -21); ctx.moveTo(2, -17); ctx.lineTo(16, -15);
    ctx.moveTo(-2, -19); ctx.lineTo(-16, -21); ctx.moveTo(-2, -17); ctx.lineTo(-16, -15);
    ctx.stroke();

    ctx.restore();
  }

  /* ---------- particles ---------- */
  const parts = [];
  function spawnHearts(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      parts.push({
        kind: "heart", x, y,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -1.2 - Math.random() * 1.4,
        life: 1, decay: 0.008 + Math.random() * 0.01,
        size: 8 + Math.random() * 10,
        color: color || "#ff7aa2", rot: Math.random() * Math.PI
      });
    }
  }
  function spawnStars() {
    // persistent twinkling stars at night
  }

  function drawHeart(x, y, s, color, rot) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s / 16, s / 16);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(0, 1, -3, -3, -7, -3);
    ctx.bezierCurveTo(-13, -3, -13, 6, -7, 11);
    ctx.bezierCurveTo(-3, 14, 0, 16, 0, 19);
    ctx.bezierCurveTo(0, 16, 3, 14, 7, 11);
    ctx.bezierCurveTo(13, 6, 13, -3, 7, -3);
    ctx.bezierCurveTo(3, -3, 0, 1, 0, 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ---------- scene ---------- */
  function drawScene(t) {
    const [top, bot] = sky();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    const night = isNight();

    // stars
    if (night) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < 60; i++) {
        const sx = (i * 9301 % W);
        const sy = ((i * 49297) % Math.floor(H * 0.6));
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i));
        ctx.globalAlpha = tw;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
      // moon
      ctx.fillStyle = "#fdf6d8";
      ctx.beginPath(); ctx.arc(W * 0.8, H * 0.18, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = top;
      ctx.beginPath(); ctx.arc(W * 0.8 + 10, H * 0.18 - 6, 24, 0, Math.PI * 2); ctx.fill();
    } else {
      // sun
      const sunY = H * (0.12 + 0.08 * Math.sin((nowParts().h / 24) * Math.PI * 2));
      const sx = W * (0.15 + 0.7 * (nowParts().h / 24));
      ctx.fillStyle = "rgba(255,236,170,0.9)";
      ctx.beginPath(); ctx.arc(sx, sunY, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,236,170,0.25)";
      ctx.beginPath(); ctx.arc(sx, sunY, 38, 0, Math.PI * 2); ctx.fill();
    }

    // ground (cozy meadow)
    const groundY = H * 0.72;
    const gg = ctx.createLinearGradient(0, groundY, 0, H);
    if (night) { gg.addColorStop(0, "#2c3a2e"); gg.addColorStop(1, "#1c2a22"); }
    else { gg.addColorStop(0, "#7bbf6a"); gg.addColorStop(1, "#4f8f4a"); }
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 30);
    ctx.quadraticCurveTo(W * 0.5, groundY - 20, W, groundY + 30);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    // cottage / nook hint: a soft rug under the cats
    ctx.fillStyle = night ? "rgba(255,180,120,0.18)" : "rgba(255,220,160,0.5)";
    ctx.beginPath(); ctx.ellipse(W * 0.5, groundY + 54, W * 0.32, 34, 0, 0, Math.PI * 2); ctx.fill();

    // string lights at night
    if (night) {
      ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) {
        const y = 40 + Math.sin(x * 0.03) * 10;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      for (let x = 12; x < W; x += 24) {
        const y = 40 + Math.sin(x * 0.03) * 10;
        ctx.fillStyle = ["#ff7aa2", "#ffd479", "#7aa2ff", "#9bffb0"][(x / 24) % 4 | 0];
        ctx.beginPath(); ctx.arc(x, y + 3, 3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // cats
    catScreen = [];
    const catScale = Math.max(0.9, Math.min(1.6, W / 420));
    const baseY = groundY + 40;
    cats.forEach((c) => {
      const cx = W * c.x + Math.sin(t * 1.6 + c.x * 9) * 3;
      const cy = baseY - c.bob;
      catScreen.push({ x: cx, y: cy - 22 * catScale, cat: c });
      drawCat(c, cx, cy, catScale, t);
      // name tag
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.font = `${12}px Tahoma, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(c.name, cx, cy + 44 * catScale);
    });

    // seasonal accents
    drawSeason(t, groundY);

    // particles
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.012; p.life -= p.decay;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life);
      if (p.kind === "heart") drawHeart(p.x, p.y, p.size, p.color, p.rot);
      ctx.globalAlpha = 1;
    }
  }

  function drawSeason(t, groundY) {
    const { season } = nowParts();
    const colors = [ ["#ffc0e0","#ffd6ea"], ["#fff2a8","#ffe27a"], ["#ffae5e","#e8893f"], ["#ffffff","#dff0ff"] ];
    const cols = colors[season];
    for (let i = 0; i < 14; i++) {
      const x = ((i * 137.5 + t * (season === 3 ? 8 : 18)) % (W + 40)) - 20;
      const y = (groundY - 10) - ((i * 53 + t * 30 * (season === 3 ? 1 : -1)) % (H * 0.6));
      if (y < 0) continue;
      ctx.fillStyle = cols[i % 2];
      if (season === 3) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.fillRect(x, y, 5, 5); }
    }
  }

  /* ---------- loop ---------- */
  let last = 0;
  function frame(ts) {
    const t = ts / 1000;
    drawScene(t);
    // blink timing
    cats.forEach((c) => {
      c.nextBlink -= 0.016;
      if (c.blink > 0) c.blink -= 0.05;
      if (c.nextBlink <= 0) { c.blink = 0.12; c.nextBlink = 2 + Math.random() * 4; }
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- interaction ---------- */
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove("show"), 1800);
  }

  const SWEET = [
    "یه روزِ خوب براتون آرزو می‌کنم 💞",
    "امروز هم کنار همیم، این کافیه 🌿",
    "دلتنگی‌تون کجاست؟ اینجا نشستیم منتظرتون 🐾",
    "یه قدم کوچیک، یه لبخند بزرگ 🌸",
    "عشق توی همین لحظه‌های ساده‌ست 🍵",
    "هانیه و علی، یه دنیای کوچیکِ آروم 🌙"
  ];
  function tapCat(c, x, y) {
    c.bob = 26;
    setTimeout(() => (c.bob = 0), 320);
    spawnHearts(x, y - 30, 7, c.accent);
    toast(SWEET[Math.floor(Math.random() * SWEET.length)]);
  }

  canvas.addEventListener("pointerdown", (e) => {
    const x = e.clientX, y = e.clientY;
    let hit = null, best = 1e9;
    for (const cs of catScreen) {
      const d = Math.hypot(cs.x - x, cs.y - y);
      if (d < 90 && d < best) { best = d; hit = cs; }
    }
    if (hit) tapCat(hit.cat, hit.x, hit.y);
    else spawnHearts(x, y, 3, "#ffd479"); // tap empty space → tiny sparkle
  });

  /* ---------- UI / modals ---------- */
  const modal = document.getElementById("modal");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  function openModal(title, html) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modal.classList.remove("hidden");
    bindModal();
  }
  function closeModal() { modal.classList.add("hidden"); }
  document.getElementById("modalClose").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  const esc = (s) => String(s).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
  const fmt = (ts) => {
    const d = new Date(ts);
    return `${d.getDate()} ${MONTH[d.getMonth()]} ${d.getFullYear()}`;
  };

  function noteView() {
    const list = store.memories;
    const items = list.length
      ? list.map((m, i) => `<div class="list-item"><span class="del" data-del="${i}">حذف</span><div class="when">${fmt(m.ts)}</div>${esc(m.text)}</div>`).join("")
      : `<p class="muted">هنوز یادداشتی نیست. اولین خاطره‌ی کوچیکتون رو بنویسید 💌</p>`;
    openModal("یادداشت‌های ما", `
      <textarea id="noteText" rows="3" placeholder="یه چیز کوچیک و قشنگ..."></textarea>
      <button class="primary" id="noteSave">ثبت یادداشت</button>
      <div style="margin-top:16px">${items}</div>
    `);
  }
  function storyView() {
    const list = store.memories;
    openModal("داستان ما", list.length
      ? `<p class="muted">${list.length} لحظه‌ی کوچیک ثبت شده:</p>` + list.map((m) => `<div class="list-item"><div class="when">${fmt(m.ts)}</div>${esc(m.text)}</div>`).join("")
      : `<p class="muted">داستانتون با اولین یادداشت شروع می‌شه. دکمه‌ی یادداشت رو بزنید 📖</p>`);
  }
  function birthdayView() {
    const b = store.birthdays;
    openModal("تولدهایمان 🎂", `
      <p class="muted">تاریخ تولد رو بزنید (روی تقویم میلادی) تا روزش یه سورپرایز کوچیک داشته باشید.</p>
      <div class="kv"><span>تولد علی</span><input id="bAli" type="date" value="${b.ali || ""}"></div>
      <div class="kv"><span>تولد هانیه</span><input id="bHan" type="date" value="${b.haniyeh || ""}"></div>
      <button class="primary" id="bSave">ذخیره</button>
      <div id="bCheck" style="margin-top:12px"></div>
    `);
  }
  function aboutView() {
    openModal("درباره‌ی Tiny Us", `
      <p>یه دنیای کوچیک پیکسلی برای دوتا — علی و هانیه.</p>
      <p class="muted">کاملاً آفلاین و خصوصی: هیچ داده‌ای از دستگاه شما خارج نمی‌شه. همه‌ی یادداشت‌ها فقط روی همین گوشی (حافظه‌ی مرورگر) می‌مونن.</p>
      <p class="muted">برای حسِ اپ: دکمه‌ی اشتراک‌گذاری ⇡ یا منوی مرورگر ← «افزودن به صفحه‌ی اصلی» رو بزنید.</p>
    `);
  }

  function bindModal() {
    const save = document.getElementById("noteSave");
    if (save) save.onclick = () => {
      const v = document.getElementById("noteText").value.trim();
      if (!v) return;
      const m = store.memories; m.unshift({ text: v, ts: Date.now() }); store.memories = m;
      toast("ذخیره شد 💌"); noteView();
    };
    modalBody.querySelectorAll(".del").forEach((el) => el.onclick = () => {
      const i = +el.dataset.del; const m = store.memories; m.splice(i, 1); store.memories = m; noteView();
    });
    const bSave = document.getElementById("bSave");
    if (bSave) bSave.onclick = () => {
      const b = store.birthdays;
      b.ali = document.getElementById("bAli").value;
      b.haniyeh = document.getElementById("bHan").value;
      store.birthdays = b;
      checkBirthday(true);
    };
  }

  /* ---------- birthday surprise ---------- */
  function checkBirthday(announce) {
    const b = store.birthdays; const { md } = nowParts();
    let who = null;
    if (b.ali && b.ali.slice(5) === md) who = "علی";
    if (b.haniyeh && b.haniyeh.slice(5) === md) who = "هانیه";
    if (who) {
      if (announce) {
        openModal("تولدت مبارک! 🎂", `
          <p style="text-align:center;font-size:18px">تولد ${who} مبارک! 🎉<br>یه دنیای کوچیک پر از محبت 💖</p>
          <div id="cake" style="text-align:center;font-size:46px">🎂</div>
        `);
        let n = 0;
        const iv = setInterval(() => {
          spawnHearts(W * (0.2 + Math.random() * 0.6), H * 0.5, 4, "#ffd479");
          if (++n > 30) clearInterval(iv);
        }, 120);
      }
      return true;
    }
    return false;
  }

  /* ---------- toolbar ---------- */
  document.querySelectorAll(".tool").forEach((btn) => {
    btn.addEventListener("click", () => {
      const a = btn.dataset.act;
      if (a === "note") noteView();
      else if (a === "story") storyView();
      else if (a === "birthday") birthdayView();
      else if (a === "about") aboutView();
    });
  });

  /* ---------- rotating "today's moment" ---------- */
  const MOMENTS = [
    "یه لحظه‌ی کوچیک برای دوتا 🌿",
    "امروز هم کنار هم ☀️",
    "یه قدم در باغچه، دست‌به‌دست 🌸",
    "وقت چای و آرامش ☕",
    "ستاره‌ها رو با هم می‌شماریم 🌙",
    "دلتنگی رو با یه نگاه کم می‌کنیم 💞",
    "یه روزِ آفتابیِ دلنشین 🍃",
    "عشق توی ساده‌ترین لحظه‌هاست 🐾"
  ];
  function refreshMoment() {
    const day = Math.floor(Date.now() / 86400000);
    document.getElementById("moment").textContent = MOMENTS[day % MOMENTS.length];
  }
  refreshMoment();
  setInterval(refreshMoment, 60000);

  // auto birthday check on load
  checkBirthday(false);

  /* ---------- PWA ---------- */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }
})();
