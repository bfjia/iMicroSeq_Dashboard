// m53: site log curve = regional curve R + smooth site deviation D (two-level penalised spline, backfitted).
// Every series (site and peers) is centred on its own log mean and weighted by 1 / its noise SD^2 (standardised).
// R is fitted to all series minus their deviations; each D is fitted to its series minus R. Both are Whittaker
// smoothers from the project lib; the robust (Student-t) weights follow the site's residuals.
import { whittaker, offset, diffSd } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.1; // offset for log(y + c), as the shared spline
const TAU = 10 ** -2.5; // regional smoothness: penalty = noise^2 / tau^2 with standardised data (1 / tau^2)
const KD = 0.5; // deviation penalty = regional penalty x 10^KD
const ITER = 6; // backfitting rounds

export function fit(x, y, peers = []) {
  const all = [{ x, y }, ...peers];
  const x0 = Math.min(...all.map((s) => s.x[0]));
  const x1 = Math.max(...all.map((s) => s.x[s.x.length - 1]));
  const m = x1 - x0 + 1;
  const S = all.map((s) => {
    const c = offset(s.y, KAPPA);
    const z0 = s.y.map((v) => Math.log(v + c));
    const mu = z0.reduce((a, b) => a + b, 0) / z0.length;
    const z = z0.map((v) => v - mu);
    const sig = Math.max(0.15, diffSd(s.x, z) ?? 0.5);
    return { x: s.x, z, c, mu, sig, idx: s.x.map((t) => t - x0), D: new Float64Array(m), rw: z.map(() => 1) };
  });
  const lamR = 1 / TAU ** 2, lamD = lamR * 10 ** KD;
  let R = new Float64Array(m);
  for (let it = 0; it < ITER; it++) {
    // Regional curve: all series, minus each series' own deviation.
    const xs = [], zs = [], ws = [];
    for (const s of S) {
      s.idx.forEach((k, i) => {
        xs.push(s.x[i]);
        zs.push(s.z[i] - s.D[k]);
        ws.push(s.rw[i] / (s.sig * s.sig));
      });
    }
    R = whittaker(xs, zs, ws, x0, m, lamR).f;
    // Site deviations: each series minus the regional curve, then robust weights from the residuals.
    for (const s of S) {
      const zr = s.z.map((v, i) => v - R[s.idx[i]]);
      s.D = whittaker(s.x, zr, s.rw.map((w, i) => w / (s.sig * s.sig)), x0, m, lamD).f;
      s.rw = s.z.map((v, i) => 5 / (4 + ((v - R[s.idx[i]] - s.D[s.idx[i]]) / s.sig) ** 2));
    }
  }
  // Site curve on the daily grid from its first to its last day, back to the y scale.
  const s0 = S[0], out = [];
  for (let t = x[0]; t <= x[x.length - 1]; t++) {
    const k = t - x0;
    out.push(Math.max(0, Math.exp(Math.min(R[k] + s0.D[k] + s0.mu, 700)) - s0.c));
  }
  return out;
}
