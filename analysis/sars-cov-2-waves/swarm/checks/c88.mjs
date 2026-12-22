// Check 88: power to detect a 7-day later peak in half of 60 sites (4 waves each), by method.
// Simulated region, seeded. Site i has lag = 7 d (sites 0-29) or 0 d (sites 30-59), plus 5 d SD. Each site's
// per-site mean peak error vs truth is compared between the two halves by Welch t-test (|t| > 2.00, df ~ 58).
// Usage: node c88.mjs [reps]
import { METHODS, waves, match } from '../../../wave-characteristics/lib.mjs';
import { rng, gauss } from '../../../loess-span/lib.mjs';

const REPS = +(process.argv[2] || 3), SITES = 60, HALF = 30, SHIFT = 7, T_CRIT = 2.0, CUT = 42, WAVES = 4;
const M = {
  CURRENT: { fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), fold: 2 },
  RETUNED: { fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03), fold: 1.5 },
  SPLINE: { fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1), fold: 1.75 },
};

// Asymmetric wave, peak h at t = c (same form as world.mjs local()).
const shape = (t, c, h, up, down) => (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c))));

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const vari = (v) => { const m = mean(v); return v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1); };

function simSite(r, base, centres, lag) {
  const x = [];
  for (let t = 0; t <= 900; t += 1 + Math.floor(6 * r())) x.push(t);
  const y = x.map((t) => {
    const f = centres.reduce((s, w) => s + shape(t, w.c + lag, w.h, w.up, w.down), base);
    const out = r() < 0.03 ? Math.exp(2 * gauss(r)) : 1;
    return f * Math.exp(0.6 * gauss(r)) * out;
  });
  return { x, y };
}

const ms = (v) => Math.round(v);
const results = Object.fromEntries(Object.keys(M).map((k) => [k, { sig: 0, diffs: [], matched: [], missed: 0, sdErr: [] }]));
const t0 = Date.now();
for (let rep = 0; rep < REPS; rep++) {
  const r = rng(880000 + rep);
  const base = 0.03 + 0.17 * r();
  const centres = [];
  let c = 100 + 100 * r();
  for (let k = 0; k < WAVES; k++) {
    if (k) c += 60 + 140 * r();
    centres.push({ c, h: 1, up: Math.LN2 / (7 + 21 * r()), down: Math.LN2 / (10 + 35 * r()) });
  }
  // Truth per site: centre + site lag. Sites 0-29 carry the 7 d shift.
  const sites = [];
  for (let i = 0; i < SITES; i++) {
    const lag = (i < HALF ? SHIFT : 0) + 5 * gauss(r);
    const { x, y } = simSite(r, base, centres, lag);
    sites.push({ x, y, truth: centres.map((w) => w.c + lag), shifted: i < HALF });
  }
  // Test statistic: the group difference in found peak dates, after removing each wave's mean date over all sites
  // (so the common wave timing cancels and only the site-group difference remains). Without a shift, the expected
  // difference is 0; with the 7 d shift, it is 7 d.
  for (const [name, m] of Object.entries(M)) {
    const matches = sites.map((s) => {
      const found = waves(m.fit(s.x, s.y), s.x[0], m.fold);
      const P = match(s.truth, found.map((w) => w.peak), CUT);
      results[name].matched.push(P.length);
      results[name].missed += WAVES - P.length;
      return P.map(([i, j]) => ({ k: i, peak: found[j].peak }));
    });
    const sum = Array(WAVES).fill(0), cnt = Array(WAVES).fill(0);
    for (const L of matches) for (const { k, peak } of L) { sum[k] += peak; cnt[k]++; }
    const waveMean = sum.map((v, k) => (cnt[k] ? v / cnt[k] : NaN));
    const resid = matches.map((L) => {
      const v = L.map(({ k, peak }) => peak - waveMean[k]);
      return v.length ? mean(v) : NaN;
    });
    results[name].sdErr.push(...resid.filter(Number.isFinite));
    const a = resid.slice(0, HALF).filter(Number.isFinite), b = resid.slice(HALF).filter(Number.isFinite);
    const t = (mean(a) - mean(b)) / Math.sqrt(vari(a) / a.length + vari(b) / b.length);
    results[name].diffs.push(mean(a) - mean(b));
    if (Math.abs(t) > T_CRIT) results[name].sig++;
  }
}
const out = {};
for (const [name, R] of Object.entries(results)) {
  const d = R.diffs, dm = mean(d);
  out[name] = {
    n_reps: REPS, sites_per_rep: SITES, waves_per_site: WAVES,
    power: Number((R.sig / REPS).toFixed(3)),
    mean_diff_d: Number(dm.toFixed(2)), sd_diff_d: Number(Math.sqrt(vari(d)).toFixed(2)),
    matched_per_site: Number(mean(R.matched).toFixed(2)), missed_share: Number((R.missed / (REPS * SITES * WAVES)).toFixed(3)),
    site_residual_sd_d: Number(Math.sqrt(vari(R.sdErr)).toFixed(2)),
  };
}
console.log(JSON.stringify({ check: 88, seconds: Number(((Date.now() - t0) / 1000).toFixed(1)), out }, null, 1));

