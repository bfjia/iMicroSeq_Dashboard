// Check 87: error of a site's mean lag against the region after 1, 3, 5 and 8 waves.
// Uses data.json (C1 set: regional waves, per-site lag). Waves are the site's true peaks (no detector), so this isolates
// the averaging. Per wave: offset = site peak - median of the matched peer peaks (matched within 42 d, at least 3 peers).
// Target: the site's true lag minus the median true lag of its peers. Error = mean offset of the first k waves - target.
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { covered } = await import(A + 'lib.mjs');
const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8'));
const K = [1, 3, 5, 8], MINPEERS = 3, CUT = 42;
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((q) => (q - m) ** 2))); };
const med = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

const sites = [];
for (const W of worlds) for (const s of W) {
  if (s.set !== 'C1' || !s.peers.length) continue;
  const P = s.peers.map((k) => W[k]);
  const target = s.lag - med(P.map((p) => p.lag));
  const ok = covered(s.x);
  const offs = [];
  for (const w of s.truth) {
    if (!w.ok) continue;
    const refs = [];
    for (const p of P) {
      let best = null;
      for (const t of p.truth) { const d = Math.abs(t.peak - w.peak); if (d < CUT && (best === null || d < best)) best = d; }
      if (best !== null) refs.push(p.truth.find((t) => Math.abs(t.peak - w.peak) === best).peak);
    }
    if (refs.length >= MINPEERS) offs.push(w.peak - med(refs));
  }
  sites.push({ target, offs });
}

const pooledSd = Math.sqrt(mean(sites.filter((q) => q.offs.length > 1).map((q) => sd(q.offs) ** 2)));
const full = sites.filter((q) => q.offs.length >= 8);
const out = { sitesAll: sites.length, sitesWith8: full.length, wavesPerSite: +mean(sites.map((q) => q.offs.length)).toFixed(2), pooledPerWaveSd: +pooledSd.toFixed(2) };
for (const [label, set] of [['fixed8', full], ['all', sites]]) {
  out[label] = Object.fromEntries(K.map((k) => {
    const use = set.filter((q) => q.offs.length >= k);
    const err = use.map((q) => mean(q.offs.slice(0, k)) - q.target);
    return [`k${k}`, { n: use.length, bias: +mean(err).toFixed(2), sd: +sd(err).toFixed(2), rmse: +Math.sqrt(mean(err.map((e) => e * e))).toFixed(2), indep: +(pooledSd / Math.sqrt(k)).toFixed(2) }];
  }));
}
console.log(JSON.stringify(out, null, 1));
