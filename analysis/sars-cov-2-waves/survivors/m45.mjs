// m45: majority vote of four smooths. LOESS 140 and LOESS 168 (log scale), and two penalized splines.
// Each smooth gives its waves (fold FOLD). A wave is kept when at least VOTES of the four smooths
// have a wave within NEAR days of its peak. Output dates are the medians of the agreeing waves.
import { METHODS, waves } from '../../wave-characteristics/lib.mjs';

const FOLD = 1.5, NEAR = 28, VOTES = 3;
const median = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

const smooths = [
  (x, y) => METHODS.logwin.fit(x, y, 140, 0.03),
  (x, y) => METHODS.logwin.fit(x, y, 168, 0.03),
  (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1),
  (x, y) => METHODS.reml.fit(x, y, 4, 0.03),
];

export function detect(x, y, peers) {
  const x0 = x[0];
  const per = smooths.map((s) => waves(s(x, y), x0, FOLD).map((w) => ({ ...w })));
  // Candidate centres: every wave from every smooth. Count, per candidate, the smooths with a wave within NEAR days.
  const cands = per.flat().sort((a, b) => a.peak - b.peak);
  const agreeing = (c) => per.map((ws) => {
    let best = null;
    for (const w of ws) if (Math.abs(w.peak - c.peak) <= NEAR && (!best || Math.abs(w.peak - c.peak) < Math.abs(best.peak - c.peak))) best = w;
    return best;
  }).filter(Boolean);
  const scored = cands.map((c) => ({ c, members: agreeing(c) })).filter((s) => s.members.length >= VOTES);
  // Most-supported first; then accept in order, skipping any centre within NEAR days of one already accepted.
  scored.sort((a, b) => b.members.length - a.members.length || a.c.peak - b.c.peak);
  const out = [];
  for (const { members } of scored) {
    const peak = median(members.map((m) => m.peak));
    if (out.some((w) => Math.abs(w.peak - peak) < NEAR)) continue;
    out.push({ peak, on50: median(members.map((m) => m.on50)), off50: median(members.map((m) => m.off50)) });
  }
  return out.sort((a, b) => a.peak - b.peak);
}
