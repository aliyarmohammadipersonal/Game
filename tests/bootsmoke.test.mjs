// Boot smoke test: actually EXECUTE src/main.js under a fake DOM and
// fake WebGL, and fail on any exception during module evaluation.
//
// This exists because of a real outage. A `const fa` was declared below a
// top-level call that used it, which is a ReferenceError (temporal dead
// zone) that kills the whole module. Every unit test still passed, the
// build still succeeded, and the only symptom was the loading screen
// sitting there forever with «بازی لود نشد».
//
// Nothing here checks gameplay. It checks one thing: when the browser
// runs this file, does it get past the top level?

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };
const section = (t) => console.log(`\n— ${t}`);

const root = new URL('..', import.meta.url).pathname;

/* ------------------------------------------------------------------ */
section('static: no const/let is used before it is declared');
//
// Walk src/main.js and, for every top-level call into a function, look at
// the identifiers that function touches. If one of them is a `const`/`let`
// declared LOWER in the file than the call site, that is a TDZ crash.
{
  const lines = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8').split('\n');

  const decl = new Map();
  lines.forEach((l, i) => {
    const m = l.match(/^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=/);
    if (m && !decl.has(m[1])) decl.set(m[1], i + 1);
  });

  // bodies of top-level function declarations
  const bodies = new Map();
  lines.forEach((l, i) => {
    const m = l.match(/^(?:function|const)\s+([A-Za-z_$][\w$]*)\s*(?:=)?\s*(?:function)?\s*\(/);
    if (!m) return;
    const name = m[1];
    let depth = 0;
    const used = new Set();
    for (let j = i; j < lines.length; j++) {
      depth += (lines[j].match(/\{/g) || []).length - (lines[j].match(/\}/g) || []).length;
      for (const id of lines[j].matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) used.add(id[1]);
      if (depth <= 0 && j > i) break;
    }
    bodies.set(name, { line: i + 1, used });
  });

  // top-level statements only: a line whose first character is not whitespace
  const problems = [];
  lines.forEach((l, i) => {
    if (!l || /^\s/.test(l)) return;
    if (/^(import|export|const|let|var|function|class|\/\/|\*|\/\*)/.test(l)) return;
    const line = i + 1;
    for (const m of l.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) {
      const called = m[1];
      const b = bodies.get(called);
      if (!b) continue;
      for (const used of b.used) {
        const d = decl.get(used);
        // `used` is declared further down the file than this call
        if (d && d > line) problems.push(`${called}() at line ${line} uses ${used} (declared ${d})`);
      }
    }
  });

  check('no temporal-dead-zone calls at module top level', problems.length === 0,
    problems.slice(0, 4).join(' | '));

  // and specifically the bug that broke the game
  const faLine = lines.findIndex((l) => /^const fa\s*=/.test(l)) + 1;
  const faCalls = [];
  lines.forEach((l, i) => {
    if (!/^\s/.test(l) && /\bfa\s*\(/.test(l) && faLine > i + 1) faCalls.push(i + 1);
  });
  check('fa() is declared above every top-level call to it', faCalls.length === 0,
    faCalls.join(','));
  check('fa is declared early in the file', faLine > 0 && faLine < 60, `line ${faLine}`);
}

/* ------------------------------------------------------------------ */
section('runtime: the module actually evaluates');
//
// A child process with a fake DOM, fake canvas and fake WebGL context.
// No WebGL is really available here, so THREE's renderer construction is
// expected to throw INSIDE the try/catch the game already has; what must
// not happen is an uncaught error at import time.
{
  const script = `
    const noop = () => {};
    const fake2d = () => new Proxy({}, {
      get: (t, k) => {
        if (k === 'createRadialGradient' || k === 'createLinearGradient')
          return () => ({ addColorStop: noop });
        if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        return noop;
      },
      set: () => true,
    });

    class El {
      constructor(tag = 'div') {
        this.tagName = tag.toUpperCase();
        this.style = new Proxy({}, { get: () => '', set: () => true });
        this.dataset = {};
        this.children = [];
        this.classList = { add: noop, remove: noop, toggle: noop, contains: () => false };
        this.width = 800; this.height = 600;
      }
      getContext(kind) {
        if (kind === '2d') return fake2d();
        return null;
      }
      appendChild(c) { this.children.push(c); return c; }
      removeChild() {}
      addEventListener() {}
      removeEventListener() {}
      setAttribute() {}
      getAttribute() { return null; }
      querySelector() { return null; }
      querySelectorAll() { return []; }
      getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
      focus() {}
      blur() {}
      reset() {}
    }

    const els = new Map();
    globalThis.document = {
      createElement: (t) => new El(t),
      createElementNS: (ns, t) => new El(t),
      getElementById: (id) => { if (!els.has(id)) els.set(id, new El()); return els.get(id); },
      querySelector: () => new El(),
      querySelectorAll: () => [],
      addEventListener: noop,
      removeEventListener: noop,
      body: new El('body'),
      documentElement: new El('html'),
      visibilityState: 'visible',
      hidden: false,
      head: new El('head'),
    };
    globalThis.window = globalThis;
    globalThis.addEventListener = noop;
    globalThis.removeEventListener = noop;
    globalThis.dispatchEvent = noop;
    globalThis.setTimeout = setTimeout;
    globalThis.clearTimeout = clearTimeout;
    globalThis.setInterval = () => 0;
    globalThis.clearInterval = noop;
    if (!globalThis.navigator) {
      Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: 'node', maxTouchPoints: 0 }, configurable: true, writable: true,
      });
    }
    globalThis.innerWidth = 800;
    globalThis.innerHeight = 600;
    globalThis.devicePixelRatio = 1;
    globalThis.requestAnimationFrame = (cb) => { return 1; };   // never ticks
    globalThis.cancelAnimationFrame = noop;
    globalThis.performance = globalThis.performance || { now: () => Date.now() };
    globalThis.localStorage = {
      _d: {},
      getItem(k) { return this._d[k] ?? null; },
      setItem(k, v) { this._d[k] = String(v); },
      removeItem(k) { delete this._d[k]; },
    };
    globalThis.matchMedia = () => ({ matches: false, addEventListener: noop, removeEventListener: noop });
    globalThis.AudioContext = class {
      constructor() { this.currentTime = 0; this.state = 'suspended'; this.sampleRate = 44100;
        const n = () => ({ gain: { value: 1, setValueAtTime: noop, linearRampToValueAtTime: noop,
          exponentialRampToValueAtTime: noop, setTargetAtTime: noop, cancelScheduledValues: noop },
          frequency: { value: 0, setValueAtTime: noop, exponentialRampToValueAtTime: noop },
          detune: { value: 0 }, Q: { value: 1 }, pan: { value: 0 }, delayTime: { value: 0 },
          threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 },
          release: { value: 0 }, type: '', connect: () => n(), disconnect: noop,
          start: noop, stop: noop });
        this.destination = n();
      }
      resume() { this.state = 'running'; return Promise.resolve(); }
    };

    // fake WebGL so the renderer constructor can get further
    const glStub = new Proxy({}, {
      get: (t, k) => {
        if (k === 'getParameter') return () => 4096;
        if (k === 'getExtension') return () => null;
        if (k === 'getContextAttributes') return () => ({});
        if (k === 'getShaderPrecisionFormat') return () => ({ precision: 23, rangeMin: 127, rangeMax: 127 });
        if (k === 'getSupportedExtensions') return () => [];
        if (k === 'getProgramParameter') return () => true;
        if (k === 'getShaderParameter') return () => true;
        if (k === 'createTexture' || k === 'createBuffer') return () => ({});
        if (typeof k === 'string' && /^[A-Z0-9_]+$/.test(k)) return 1;
        return () => ({});
      },
    });
    const origCreateElement = document.createElement;
    document.createElement = (tag) => {
      const el = origCreateElement(tag);
      if (tag === 'canvas') el.getContext = (kind) => (kind === '2d' ? fake2d() : glStub);
      return el;
    };

    globalThis.__bootErrors = [];
    process.on('uncaughtException', (e) => { globalThis.__bootErrors.push(String(e && e.stack || e)); });
    process.on('unhandledRejection', (e) => { globalThis.__bootErrors.push(String(e && e.stack || e)); });

    await import('${path.join(root, 'src/main.js').replace(/\\/g, '/')}');
    await new Promise((r) => setTimeout(r, 250));

    const errs = globalThis.__bootErrors;
    if (errs.length) {
      console.log('BOOT_ERRORS=' + JSON.stringify(errs.slice(0, 3)));
      process.exit(3);
    }
    console.log('BOOT_OK');
  `;

  const file = path.join(root, '.bootsmoke.mjs');
  fs.writeFileSync(file, script);
  let out = '';
  let code = 0;
  try {
    out = execFileSync(process.execPath, [file], { encoding: 'utf8', timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    code = e.status ?? 1;
    out = String(e.stdout || '') + String(e.stderr || '');
  } finally {
    try { fs.unlinkSync(file); } catch (_) {}
  }

  const booted = out.includes('BOOT_OK');
  check('main.js evaluates without throwing', booted || code === 0,
    booted ? '' : out.split('\n').filter((l) => l.trim()).slice(-6).join(' | '));

  // the specific failure mode from the outage
  check('no ReferenceError during boot', !/ReferenceError/.test(out),
    (out.match(/ReferenceError[^\n]*/) || [''])[0]);
  check('no "before initialization" error', !/before initialization/.test(out),
    (out.match(/Cannot access[^\n]*/) || [''])[0]);
  check('no SyntaxError', !/SyntaxError/.test(out), (out.match(/SyntaxError[^\n]*/) || [''])[0]);
}

/* ------------------------------------------------------------------ */
section('iOS robustness (the renderer must not kill the module)');
const mainSrc = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');

check('renderer construction is guarded',
  /try\s*\{[\s\S]{0,80}renderer\s*=\s*createRenderer\(\)/.test(mainSrc));
check('there is a fallback ladder, not one attempt',
  /const attempts = \[/.test(mainSrc) && (mainSrc.match(/\{ antialias:/g) || []).length >= 3,
  `${(mainSrc.match(/\{ antialias:/g) || []).length} attempts`);
check('a WebGL failure says so in Persian',
  /WebGL رو پشتیبانی نمی‌کنه|WebGL/.test(mainSrc) && /مرورگرت/.test(mainSrc));
check('context loss is handled', /webglcontextlost/.test(mainSrc));
check('context loss is prevented from going fatal',
  /addEventListener\('webglcontextlost'[\s\S]{0,120}e\.preventDefault\(\)/.test(mainSrc));
check('context restore is handled', /webglcontextrestored/.test(mainSrc));

const tmpl = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8');
check('there is a hard-reload button for iOS cache',
  /retryHardBtn/.test(tmpl) && /بازخوانی کامل/.test(tmpl));
check('the hard reload busts the cache with a query string',
  /searchParams\.set\('fresh'/.test(mainSrc));
check('retry buttons are wired without inline onclick',
  /wireRetryButtons/.test(mainSrc) && !/onclick="location\.reload/.test(tmpl));

/* ------------------------------------------------------------------ */
section('the shipped bundle has the same fix');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const unmin = html.replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
// in the minified bundle the secret counter must still be reachable
check('the hidden counter ships', unmin.includes('چیزهای پنهان'));
check('the sound menu ships', unmin.includes('تنظیم صدای بازی'));
check('the loading screen offers a retry', /دوباره امتحان/.test(unmin));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
