// m07: local linear trend state space on the log scale, Student-t observation noise, Kalman filter and RTS smoother.
// State per day: (level, slope). Level(t) = level(t-1) + slope(t-1) + level noise; slope(t) = slope(t-1) + slope noise.
// Shared variances for the whole series: observation SD S from diffSd (floor 0.15), slope noise variance tau^2,
// level noise variance LQ per day. Student-t (4 df) observation noise by iterative reweighting.
// With LQ = 0 the smoother is the Whittaker spline of lib.mjs (same tau), so LQ and the t-weights are the only extra parts.
import { offset, diffSd } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.1; // offset: share of the 95th percentile added before the log
const V = -2.5;// log10 of tau, the slope-noise SD (log units per day)
const LQ = 1e-6; // level-noise variance per day (log units squared)
const NU = 4; // Student-t degrees of freedom
const ROUNDS = 3; // reweighting rounds

// 2x2 matrices as row-major arrays [a, b, c, d]
const mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]];
const tr = (A) => [A[0], A[2], A[1], A[3]];
const inv = (A) => { const d = A[0] * A[3] - A[1] * A[2]; return [A[3] / d, -A[1] / d, -A[2] / d, A[0] / d]; };
const add = (A, B) => A.map((v, i) => v + B[i]);
const sub = (A, B) => A.map((v, i) => v - B[i]);

// Kalman filter and RTS smoother on the daily grid 0..M-1. byDay[t] = indexes of samples on day t.
function kalmanSmooth(byDay, z, w, S2, q, M) {
  const T = [1, 1, 0, 1];
  const Q = [LQ, 0, 0, q];
  const aP = new Array(M), PP = new Array(M), aF = new Array(M), PF = new Array(M);
  let a = [0, 0];
  let P = [1e4 * S2, 0, 0, 1e4 * S2]; // diffuse prior
  for (let t = 0; t < M; t++) {
    if (t > 0) {
      a = [a[0] + a[1], a[1]];
      P = add(mul(mul(T, P), tr(T)), Q);
    }
    aP[t] = a;
    PP[t] = P;
    for (const i of byDay[t] || []) { // sequential updates if several samples share a day
      const S = P[0] + S2 / w[i];
      const v = z[i] - a[0];
      const k0 = P[0] / S, k1 = P[2] / S;
      a = [a[0] + k0 * v, a[1] + k1 * v];
      P = [P[0] - k0 * P[0], P[1] - k0 * P[1], P[2] - k1 * P[0], P[3] - k1 * P[1]];
    }
    aF[t] = a;
    PF[t] = P;
  }
  const aS = new Array(M), PS = new Array(M);
  aS[M - 1] = aF[M - 1];
  PS[M - 1] = PF[M - 1];
  for (let t = M - 2; t >= 0; t--) {
    const iP = inv(PP[t + 1]);
    const C = mul(mul(PF[t], tr(T)), iP);
    const dA = [aS[t + 1][0] - aP[t + 1][0], aS[t + 1][1] - aP[t + 1][1]];
    aS[t] = [aF[t][0] + C[0] * dA[0] + C[1] * dA[1], aF[t][1] + C[2] * dA[0] + C[3] * dA[1]];
    PS[t] = add(PF[t], mul(mul(C, sub(PS[t + 1], PP[t + 1])), tr(C)));
  }
  return aS.map((s) => s[0]); // smoothed level on the log scale
}

export function fit(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const x0 = x[0], M = x[x.length - 1] - x0 + 1;
  const s = diffSd(x, z, (i) => y[i] > c) ?? 0.5;
  const S = Math.max(0.15, s), S2 = S * S, q = 10 ** (2 * V);
  const byDay = Array.from({ length: M }, () => []);
  x.forEach((t, i) => byDay[t - x0].push(i));
  let w = z.map(() => 1), lev = null;
  for (let r = 0; r < ROUNDS; r++) {
    lev = kalmanSmooth(byDay, z, w, S2, q, M);
    w = x.map((t, i) => { const e = z[i] - lev[t - x0]; return (NU + 1) / (NU + (e * e) / S2); });
  }
  return Float64Array.from(lev, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}
