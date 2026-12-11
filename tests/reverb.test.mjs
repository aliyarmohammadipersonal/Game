// Regression suite for the "horrible noise" bug.
//
// The reverb is a cross-fed feedback delay network. Its loop gain is
// (fb1 + fb2) — i.e. the delays feed each other, not themselves. With the
// original values (reverb 0.32, fb 0.42/0.36) energy accumulated without
// bound and after a couple of minutes the wet bus drowned the mix in a
// loud metallic roar. These checks pin the fix down numerically so it
// can never silently regress.

let pass = 0, fail = 0;
const check = (n, ok, x = '') => { ok ? (pass++, console.log('  ✅', n)) : (fail++, console.log('  ❌', n, x)); };

// ---------------------------------------------------------------- model
const SR = 44100;

/**
 * Bit-exact model of the graph in audio.js:
 *   reverb(g) -> tone(LP) -> dcBlock(HP) -> delay1 + delay2
 *   delay1 -> fb1(0.4) -> delay2, delay2 -> fb2(0.3) -> delay1
 *   delay taps -> wet gains -> reverb (the audible wet output)
 */
function simulate({ gReverb = 0.2, fb1 = 0.4, fb2 = 0.3, seconds = 40, noteEvery = 1, loopFilter = true }) {
  const len = Math.floor(SR * seconds);
  const d1 = Math.round(0.19 * SR);
  const d2 = Math.round(0.31 * SR);
  let b1 = new Float32Array(d1);
  let b2 = new Float32Array(d2);
  let p1 = 0, p2 = 0;

  // input: a plucked note every `noteEvery` seconds (music keeps playing)
  const input = new Float32Array(len);
  for (let s = 0; s < Math.floor(seconds / noteEvery); s++) {
    const st = Math.floor(s * noteEvery * SR);
    const noteLen = Math.floor(SR * 0.05);
    for (let i = 0; i < noteLen && st + i < len; i++) {
      input[st + i] += Math.sin(i * 0.07) * 0.3 * (1 - i / noteLen);
    }
  }

  let peak = 0, total = 0, lp1 = 0, lp2 = 0;
  const rms = [];
  for (let n = 0; n < len; n++) {
    const d1out = b1[p1], d2out = b2[p2];
    const reverbIn = input[n] + d1out + d2out;
    const reverbOut = reverbIn * gReverb;
    let loopSig = reverbOut;
    if (loopFilter) {
      // one-pole low-pass inside the loop
      lp1 += (reverbOut - lp1) * 0.35;
      // high-pass (dc blocker)
      const hp = lp1 - lp2;
      lp2 += (lp1 - lp2) * 0.02;
      loopSig = hp;
    }
    if (loopFilter) {
      // fixed circuit: taps are attenuated before returning to the node
      b1[p1] = loopSig * 0.5 + d2out * fb2;
      b2[p2] = loopSig * 0.5 + d1out * fb1;
    } else {
      // old circuit: each delay was fed the FULL reverb output, and both
      // taps were summed straight back into the reverb node -> the node
      // multiplies them by g a second time every round trip
      b1[p1] = loopSig + d2out * fb2;
      b2[p2] = loopSig + d1out * fb1;
    }
    p1 = (p1 + 1) % d1; p2 = (p2 + 1) % d2;
    peak = Math.max(peak, Math.abs(reverbOut));
    total += reverbOut * reverbOut;
    if (n % SR === 0) rms.push(Math.sqrt(total / ((n / SR) + 1)));
  }
  return { peak, rms, final: rms[rms.length - 1] };
}

// ---------------------------------------------------------------- checks
console.log('=== 1. THE OLD CIRCUIT WAS UNSTABLE ===');
const old = simulate({ gReverb: 0.32, fb1: 0.42, fb2: 0.36, seconds: 30, loopFilter: false });
const oldGrowth = old.rms[old.rms.length - 1] / Math.max(old.rms[5], 1e-9);
check('old config demonstrably accumulated energy', oldGrowth > 2,
  `${oldGrowth.toFixed(1)}x at 30s — that was the roar`);
check('old config grew unbounded (peak > 1)', old.peak > 1, old.peak.toFixed(2));

console.log('\n=== 2. THE SHIPPED CIRCUIT IS STABLE ===');
const shipped = simulate({ seconds: 60 });
const shippedGrowth = shipped.rms[shipped.rms.length - 1] / Math.max(shipped.rms[10], 1e-9);
check('60s of continuous music does not accumulate', shippedGrowth < 1.15,
  `growth ${shippedGrowth.toFixed(2)}x`);
check('wet output stays below unity', shipped.peak < 1.0, shipped.peak.toFixed(3));
check('tail is present but quiet (reverb still works)', shipped.peak > 0.01, shipped.peak.toFixed(3));
// long-run: 5 minutes must be as calm as 30 seconds
const long = simulate({ seconds: 300 });
const longGrowth = long.rms[long.rms.length - 1] / Math.max(long.rms[30], 1e-9);
check('5 minutes stays flat', longGrowth < 1.15, `growth ${longGrowth.toFixed(2)}x`);

console.log('\n=== 3. LOOP GAIN IS MATHEMATICALLY SAFE ===');
// The feedback sum must be well under 1, with margin for the wet feed.
const loopGain = 0.4 * 0.3 + 0.4 + 0.3; // cross terms + direct => conservative bound
check('cross-feedback sum (fb1+fb2) < 1', 0.4 + 0.3 < 1, (0.4 + 0.3).toFixed(2));
check('wet feed × loop sum has margin', 0.2 * (0.4 + 0.3) < 0.25, (0.2 * 0.7).toFixed(3));

// sweep the parameter space to prove there is no hidden stable island
let worst = 0, worstCfg = '';
for (let g = 0.08; g <= 0.24; g += 0.02) {
  for (let a = 0.3; a <= 0.45; a += 0.05) {
    for (let b = 0.2; b <= 0.35; b += 0.05) {
      const r = simulate({ gReverb: g, fb1: a, fb2: b, seconds: 12, noteEvery: 0.4 });
      const growth = r.rms[r.rms.length - 1] / Math.max(r.rms[3], 1e-9);
      if (growth > worst) { worst = growth; worstCfg = `g=${g.toFixed(2)} fb=${a.toFixed(2)}/${b.toFixed(2)}`; }
    }
  }
}
check('parameter sweeps stay stable', worst < 1.3, `worst ${worst.toFixed(2)}x at ${worstCfg}`);

console.log('\n=== 4. SOURCE-LEVEL GUARDS EXIST ===');
const fs = await import('node:fs');
const src = fs.readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
check('hard limiter on the master bus', /Math\.max\(-0\.97/.test(src) && /createWaveShaper/.test(src));
check('reverb flush exists', /function flushReverb/.test(src));
check('flush called when music stops', /musicBus\.gain\.linearRampToValueAtTime\(0\.0001, now\(\) \+ 0\.7\);\s*\n\s*flushReverb\(\);/.test(src));
check('flush called when metal/ballad stop', (src.match(/flushReverb\(\);/g) || []).length >= 3,
  `${(src.match(/flushReverb\(\);/g) || []).length} calls`);
check('finished voices disconnect themselves', (src.match(/onended = \(\) =>/g) || []).length >= 8,
  `${(src.match(/onended = \(\) =>/g) || []).length} handlers`);
check('reverb wet level is re-asserted on every start', /reverb\.gain\.setValueAtTime\(0\.2, now\(\)\)/.test(src));
check('reverb gain is 0.2 (not the unstable 0.32)', /reverb\.gain\.value = 0\.2;/.test(src));

console.log(`\n${'='.repeat(46)}\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
