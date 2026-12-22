// m43: waves from the best single-site smooth (common-variance spline, refs/shared-2.5-0.1 settings);
// peak date = centre of the top 20% of each wave (days at or above base + 0.8 x (top - base), contiguous around the maximum).
import { METHODS, waves } from '../../wave-characteristics/lib.mjs';

const FOLD = 1.75;
const TOP = 0.05;

export function detect(x, y, peers) {
  const x0 = x[0];
  const f = METHODS.shared.fit(x, y, -2.5, 0.1);
  const n = f.length;
  const out = [];
  for (const w of waves(f, x0, FOLD)) {
    const p = w.peak - x0;
    // troughs: walk away from the peak while the curve falls (stops at a rise or the series end)
    let l = p, r = p;
    while (l > 0 && f[l - 1] <= f[l]) l--;
    while (r < n - 1 && f[r + 1] <= f[r]) r++;
    const base = Math.max(f[l], f[r]);
    const level = base + (1 - TOP) * (f[p] - base);
    // contiguous run of days around the maximum at or above the top-20% level
    let a = p, b = p;
    while (a > l && f[a - 1] >= level) a--;
    while (b < r && f[b + 1] >= level) b++;
    const peak = x0 + (a + b) / 2;
    out.push({ peak, on50: w.on50, off50: w.off50 });
  }
  return out;
}
