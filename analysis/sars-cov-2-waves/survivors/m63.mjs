// Assignment 63: clustering of peaks from the site and its peers. Each site (own and peers) is smoothed alone
// (LOESS 168 on log scale, the reference settings) and its waves are found at fold 1.5. All peaks are pooled and
// chained into clusters (gap <= GAP days). A cluster is a wave when enough sites have a peak in it (>= FRAC of all
// sites). The site keeps its own peak date and own on50/off50 (so its lag is kept). A wave the site lacks is
// dated at the cluster median, moved to the nearest local maximum of the site's own smooth within SHIFT days.
// Own peaks with a strong fold (STRONG) are kept without peer agreement.
import { METHODS, waves } from '../../wave-characteristics/lib.mjs';

const WIN = 168;      // LOESS window, days
const KAPPA = 0.03;   // log(y + c), c = KAPPA x 95th percentile
const FOLD = 1.5;     // wave fold, as the reference
const GAP = 30;       // peaks closer than this (chained) form one cluster
const FRAC = 0.5;  // share of all sites that must have a peak in a cluster
const STRONG = 5;    // own peak with this fold is kept alone
const SHIFT = 28;     // dating window for a wave the site lacks

const median = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };

function siteFit(s) {
  if (s.x.length < 10) return null;
  const x0 = s.x[0], f = METHODS.logwin.fit(s.x, s.y, WIN, KAPPA);
  return { x0, f, peaks: waves(f, x0, FOLD), strong: new Set(waves(f, x0, STRONG).map((w) => w.peak)) };
}

export function detect(x, y, peers) {
  const own = siteFit({ x, y });
  if (!own) return [];
  // No peers: the site's own waves at the reference fold.
  if (!peers.length) return own.peaks.map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50 }));

  const sites = [{ x, y }, ...peers.map((p) => ({ x: p.x, y: p.y }))];
  const fits = sites.map((s, k) => (k === 0 ? own : siteFit(s)));
  const items = [];
  fits.forEach((F, k) => { if (F) for (const w of F.peaks) items.push({ k, w, strong: k === 0 && F.strong.has(w.peak) }); });
  items.sort((a, b) => a.w.peak - b.w.peak);

  // Chain into clusters: a new cluster starts when the gap to the previous peak exceeds GAP.
  const clusters = [];
  for (const it of items) {
    const c = clusters.at(-1);
    if (c && it.w.peak - c.at(-1).w.peak <= GAP) c.push(it);
    else clusters.push([it]);
  }

  const need = Math.max(2, Math.ceil(FRAC * sites.length));
  const out = [];
  for (const c of clusters) {
    const nSites = new Set(c.map((it) => it.k)).size;
    const ownItems = c.filter((it) => it.k === 0);
    const ownIt = ownItems.reduce((b, it) => (!b || it.w.height > b.w.height ? it : b), null);
    if (ownIt) {
      if (nSites >= need || ownIt.strong) out.push({ peak: ownIt.w.peak, on50: ownIt.w.on50, off50: ownIt.w.off50 });
      continue;
    }
    if (nSites < need) continue;
    // Wave the site lacks: date from the cluster median, placed on the site's own smooth.
    const peers = c.filter((it) => it.k !== 0);
    const med = median(peers.map((it) => it.w.peak));
    const offOn = median(peers.map((it) => it.w.on50 - it.w.peak));
    const offOff = median(peers.map((it) => it.w.off50 - it.w.peak));
    let best = null;
    for (let i = 1; i < own.f.length - 1; i++) {
      const d = own.x0 + i;
      if (own.f[i] > own.f[i - 1] && own.f[i] >= own.f[i + 1] && Math.abs(d - med) <= SHIFT && (best === null || Math.abs(d - med) < Math.abs(best - med))) best = d;
    }
    const peak = best ?? Math.round(med);
    out.push({ peak, on50: peak + offOn, off50: peak + offOff });
  }
  return out;
}
