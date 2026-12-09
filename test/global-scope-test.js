/* تست scope سراسری — اسکریپت‌ها مثل صفحه واقعی در یک scope مشترک اجرا می‌شوند.
   این تست تعارض const/let بین فایل‌ها (مثل دوباره تعریف شدن S) را شکار می‌کند. */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const files = ['js/shared.js', 'js/audio.js', 'js/net.js', 'js/renderer.js', 'js/main.js'];

// ترکیب همه فایل‌ها مثل صفحه واقعی: یک محیط لکسیکال مشترک
const combined = files
  .map((f) => `// ===== ${f} =====\n` + fs.readFileSync(path.join(ROOT, f), 'utf8'))
  .join('\n;\n');

const dom = new JSDOM(html, {
  url: 'http://localhost:3000/',
  runScripts: 'outside-only',
});

// اسکریپت‌های inline هدر (آمادگی 3D و گزارش‌گر خطا) در outside-only اجرا نمی‌شوند — دستی اجرا می‌کنیم
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];

try {
  for (const m of inlineScripts) dom.window.eval(m[1]);
  dom.window.eval(combined);
} catch (e) {
  console.log('❌ تعارض scope سراسری: ' + e.message);
  console.log('   (یعنی در صفحه واقعی هم SyntaxError می‌دهد)');
  process.exit(1);
}

// باندل‌های خارجی (در صفحه واقعی با <script src> لود می‌شوند — اینجا دستی اجرا می‌کنیم)
for (const bf of ['js/renderer3d.bundle.js', 'js/offline.bundle.js']) {
  try {
    dom.window.eval(fs.readFileSync(path.join(ROOT, bf), 'utf8'));
  } catch (e) {
    console.log('❌ خرابی باندل ' + bf + ': ' + e.message);
    process.exit(1);
  }
}

const problems = [];
for (const name of ['Net', 'Renderer', 'GameAudio']) {
  if (typeof dom.window[name] !== 'function') problems.push(name + ' تعریف نشده');
}
if (!dom.window.SHARED) problems.push('SHARED تعریف نشده');
if (typeof dom.window.__fatal !== 'function') problems.push('گزارش‌گر خطای صفحه نیست');

// دکمه باید لیسنر کلیک داشته باشد (main.js کامل اجرا شده)
const btn = dom.window.document.getElementById('playBtn');
if (!btn) problems.push('دکمه playBtn نیست');
const log = dom.window.document.getElementById('connLog');
if (!log || log.hidden || !log.textContent.includes('نسخه ۶')) {
  problems.push('نشانگر نسخه صفحه در تاریخچه نیست — یعنی main تا انتها اجرا نشده');
}
if (!dom.window.document.getElementById('offlineBtn')) {
  problems.push('دکمه آفلاین (offlineBtn) نیست');
}
if (typeof dom.window.__createRenderer3D !== 'function') {
  problems.push('باندل 3D لود نشده (window.__createRenderer3D تعریف نیست)');
}
if (typeof dom.window.__createOfflineNet !== 'function') {
  problems.push('باندل آفلاین لود نشده (window.__createOfflineNet تعریف نیست)');
}
// ترتیب لود در HTML: shared.js حتماً قبل از باندل 3D (وگرنه SHARED هنگام eval باندل undefined است)
const iShared = html.indexOf('/js/shared.js');
const iBundle3d = html.indexOf('/js/renderer3d.bundle.js');
if (iShared < 0 || iBundle3d < 0 || iShared > iBundle3d) {
  problems.push('ترتیب اسکریپت‌ها اشتباست — shared.js باید قبل از باندل 3D لود شود');
}

if (problems.length) {
  console.log('❌ مشکلات:');
  for (const p of problems) console.log('  - ' + p);
  process.exit(1);
}

console.log('✅ اسکریپت‌ها در scope سراسری مشترک بدون تعارض لود شدند (نسخه ۶ فعال)');
process.exit(0);
