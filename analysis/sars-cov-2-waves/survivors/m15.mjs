// Assignment 15: ensemble of log-scale fits: LOESS 140, 168, 196 (kappa 0.03) and the shared-process spline (log10 tau -2.5, kappa 0.1).
// Components are averaged on the log scale, so the ensemble is a geometric mean of the four curves.
import { METHODS } from '../../wave-characteristics/lib.mjs';

const LOESS_WINDOWS = [140, 168, 196];
const LOESS_KAPPA = 0.03;
const SPLINE = { v: -2.5, kappa: 0.1 };

export function fit(x, y, peers) {
  const parts = LOESS_WINDOWS.map((w) => METHODS.logwin.fit(x, y, w, LOESS_KAPPA));
  parts.push(METHODS.shared.fit(x, y, SPLINE.v, SPLINE.kappa));
  const n = parts[0].length;
  const top = Math.max(...parts[0].map((v, i) => Math.max(...parts.map((p) => p[i]))), 1e-12);
  const eps = 1e-6 * top; // keeps the log finite where a component touches zero
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const p of parts) s += Math.log(p[i] + eps);
    out[i] = Math.max(0, Math.exp(s / parts.length) - eps);
  }
  return out;
}
