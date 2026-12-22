// m55: site's own detector (LOESS 168 on log scale, kappa 0.03), fold threshold lowered to 1.25
// where a peer has a wave within 28 days; otherwise the usual 2-fold rule applies.
import { METHODS, waves } from '../../wave-characteristics/lib.mjs';

const WIN = 168, KAPPA = 0.03;
const LOW = 1.25, HIGH = 2, PEER_FOLD = 2, NEAR = 21, MATCH = 3;
const LEVELS = [1.25, 1.5, 1.75, 2, 2.5, 3];

const smooth = (x, y) => METHODS.logwin.fit(x, y, WIN, KAPPA);

export function detect(x, y, peers) {
  const x0 = x[0];
  const f = smooth(x, y);
  const byLevel = LEVELS.map((L) => waves(f, x0, L));

  // Peak dates of peer waves (each peer on its own 2-fold rule, same smoother).
  const peerPeaks = [];
  for (const p of peers || []) {
    if (!p || !p.x || p.x.length < 10) continue;
    const fp = smooth(p.x, p.y);
    for (const w of waves(fp, p.x[0], PEER_FOLD)) peerPeaks.push(w.peak);
  }

  const out = [];
  for (const c of byLevel[0]) {
    // Largest fold at which this peak still survives.
    let maxFold = 0;
    LEVELS.forEach((L, k) => {
      if (byLevel[k].some((w) => Math.abs(w.peak - c.peak) <= MATCH)) maxFold = Math.max(maxFold, L);
    });
    const near = peerPeaks.some((d) => Math.abs(d - c.peak) <= NEAR);
    if (maxFold >= HIGH || (maxFold >= LOW && near)) out.push({ peak: c.peak, on50: c.on50, off50: c.off50 });
  }
  return out;
}
