// Assignment 44: peak date as weighted average of dates from several windows.
// Single-site detector. Log-scale LOESS at several windows; waves by prominence fold per window. Candidate peaks
// from all windows are grouped (consecutive peaks within LINK days). A group is a wave when at least MIN_WINDOWS
// windows contain it. Peak date = average of the group's peak dates, weighted by the peak height in each window
// (higher peaks are fitted with more data and so dated more precisely). On and off 50% dates = medians over the group.
import { METHODS, waves } from '../../wave-characteristics/lib.mjs';

const WINDOWS = [112, 140, 168, 196, 224];
const FOLD = 1.5;   // fold threshold applied inside each window
const KAPPA = 0.03; // log offset, as the 168-day retune
const MIN_WINDOWS = 3; // windows (of 5) that must contain the wave
const LINK = 42;       // days within which peaks from different windows count as one wave

const med = (v) => {
  const s = [...v].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

export function detect(x, y, peers) {
  const cands = [];
  WINDOWS.forEach((win, wi) => {
    const f = METHODS.logwin.fit(x, y, win, KAPPA);
    for (const w of waves(f, x[0], FOLD)) {
      if (![w.peak, w.on50, w.off50].every(Number.isFinite)) continue;
      cands.push({ ...w, wi, h: Math.max(w.height, 1e-9) });
    }
  });
  cands.sort((a, b) => a.peak - b.peak);

  const groups = [];
  for (const c of cands) {
    const g = groups.at(-1);
    if (g && c.peak - g.at(-1).peak <= LINK) g.push(c);
    else groups.push([c]);
  }

  const out = [];
  for (const g of groups) {
    const nWin = new Set(g.map((c) => c.wi)).size;
    if (nWin < MIN_WINDOWS) continue;
    const sw = g.reduce((s, c) => s + c.h, 0);
    const peak = g.reduce((s, c) => s + c.h * c.peak, 0) / sw;
    if (!Number.isFinite(peak)) continue;
    out.push({
      peak,
      on50: med(g.map((c) => c.on50)),
      off50: med(g.map((c) => c.off50)),
    });
  }
  return out;
}
