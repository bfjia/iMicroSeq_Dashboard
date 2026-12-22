// Assignment 19: penalized regression on asymmetric wave templates, non-negative least squares by coordinate descent.
// log(y + c) = a + slow base + sum_k b_k phi_k(t), b_k >= 0. phi_k: asymmetric Gaussian bump (rise SD r, decay SD d)
// centred every STEP days, over 6 rise/decay shapes. Ridge penalty LAM on the bump amplitudes, student-t weights.
import { offset } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.003;
const STEP = 14;                 // template centres every 14 days
const RISE = [25, 60, 120];      // rise SD in days
const DECAY = [60, 150, 300];         // decay SD in days
const BASE_STEP = 90, BASE_SD = 180; // slow base: free-sign Gaussians, unpenalised apart from LAM_BASE
const LAM = 0.6;                  // ridge penalty per wave amplitude (log units squared, scaled by weights)
const LAM_BASE = 10;
const SWEEPS = 50, ROUNDS = 2;

const phi = (t, c, r, d) => Math.exp(-0.5 * ((t - c) / (t < c ? r : d)) ** 2);

function median(a) {
  const s = Float64Array.from(a).sort();
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function fit(x, y) {
  const x0 = x[0], x1 = x[x.length - 1], n = x.length, m = x1 - x0 + 1;
  const c = offset(y, KAPPA);
  const z = Float64Array.from(y, (v) => Math.log(v + c));

  // Column definitions: intercept (c=0, r=d=Infinity gives phi = 1), slow base, asymmetric waves.
  const defs = [{ c: 0, r: Infinity, d: Infinity, free: true, lam: 0 }];
  for (let k = x0 - 30; k <= x1 + 30; k += BASE_STEP) defs.push({ c: k, r: BASE_SD, d: BASE_SD, free: true, lam: LAM_BASE });
  for (let k = x0 - 30; k <= x1 + 30; k += STEP) for (const r of RISE) for (const d of DECAY) defs.push({ c: k, r, d, free: false, lam: LAM });
  const K = defs.length;
  const V = defs.map((q) => {
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) v[i] = phi(x[i], q.c, q.r, q.d);
    return v;
  });

  const beta = new Float64Array(K);
  let w = new Float64Array(n).fill(1), r = Float64Array.from(z);
  const nk = new Float64Array(K);
  for (let round = 0; round < ROUNDS; round++) {
    for (let k = 0; k < K; k++) { let s = 0; for (let i = 0; i < n; i++) s += w[i] * V[k][i] * V[k][i]; nk[k] = s; }
    // Residual from the current coefficients.
    r = Float64Array.from(z);
    for (let k = 0; k < K; k++) if (beta[k] !== 0) for (let i = 0; i < n; i++) r[i] -= V[k][i] * beta[k];
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      for (let k = 0; k < K; k++) {
        if (!(nk[k] > 1e-9)) continue;
        const v = V[k], bk = beta[k];
        let g = 0;
        for (let i = 0; i < n; i++) g += w[i] * v[i] * r[i];
        let nb = (g + nk[k] * bk) / (nk[k] + defs[k].lam);
        if (!defs[k].free && nb < 0) nb = 0;
        const dl = nb - bk;
        if (dl !== 0) { for (let i = 0; i < n; i++) r[i] -= v[i] * dl; beta[k] = nb; }
      }
    }
    // Student-t weights (4 df) on standardised residuals, for the next round.
    const s = Math.max(median(r.map(Math.abs)) / 0.6745, 1e-6);
    w = Float64Array.from(r, (e) => 5 / (4 + (e / s) ** 2));
  }

  // Active columns only (non-zero coefficients), evaluated on the daily grid.
  const act = [];
  for (let k = 0; k < K; k++) if (beta[k] !== 0) act.push(k);
  const out = new Array(m);
  for (let j = 0; j < m; j++) {
    const t = x0 + j;
    let eta = 0;
    for (const k of act) eta += beta[k] * phi(t, defs[k].c, defs[k].r, defs[k].d);
    out[j] = Math.max(0, Math.exp(Math.min(eta, 700)) - c);
  }
  return out;
}
