// SARS-CoV-2, last step (rules: PLAN.md): the current method, the retuned LOESS and the methods that beat it on both tuning
// sets (cull.json), scored once on new simulated regions at the evaluation sites, and on the observed series of those sites.
// Then, planned after those results: do real neighbours share waves as closely as simulated ones, and what if they do not?
// Usage: node analysis/sars-cov-2-waves/confirm.mjs   (about 6 minutes)
// Output: public/analysis/sars-cov-2-waves/results.json and this analysis' entry in public/analysis/index.json.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { quantile, median, rng } from '../loess-span/lib.mjs';
import { pairs as clinicalPairs } from '../loess-span/peaks.mjs';
import { METHODS, waves, compare, covered, daily } from '../wave-characteristics/lib.mjs';
import { siteNoise, observe } from '../wave-characteristics/sim.mjs';
import { SETS, CUT, load, world, judge, peersOf } from './world.mjs';

const HERE = import.meta.dirname, PUB = join(HERE, '..', '..', 'public', 'analysis');
const SALT = 83e6, SEED = 20261222, REPS = 10, FLAT = 5, BOOT = 2000, OWN = [0.05, 0.1, 0.15, 0.2, 0.4, 0.6, 0.8, 1];
const ENTRY = {
  id: 'sars-cov-2-waves',
  title: 'Detection of SARS-CoV-2 waves: is a virus-specific method needed?',
  summary: 'SARS-CoV-2 waves were detected less reliably than those of other viruses. New smoothers, wave definitions and methods that use neighbouring sites were tested on simulated regions with known waves and checked on observed series. The method recommended here was later replaced (see the first analysis by 200 AI analysts).',
};
const EXAMPLE = 'Edmonton Goldbar', BEST = 'm59'; // site of the worked example of ../wave-characteristics; method drawn beside the current one
const cull = JSON.parse(readFileSync(join(HERE, 'cull.json'), 'utf8'));
const sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => sum(a) / a.length, r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

// Does a method keep a site's own dates? For each wave of the site's own (current) trend with a wave at two or more neighbours
// within 42 d: distance of the site's date from the neighbours' median, by its own trend (a) and by the method (b).
// -> sums for the slope of b on a: 1 = the difference from the neighbours is kept, 0 = replaced by theirs.
function keeps(own, found, others) {
  const s = [0, 0, 0, 0, 0];
  for (const p of own) {
    const n = others.map((w) => w.filter((v) => Math.abs(v - p) <= CUT).sort((a, b) => Math.abs(a - p) - Math.abs(b - p))[0]).filter((v) => v != null), f = found.filter((v) => Math.abs(v - p) <= CUT).sort((a, b) => Math.abs(a - p) - Math.abs(b - p))[0];
    if (n.length < 2 || f == null) continue;
    const m = median(n), a = p - m, b = f - m;
    s[0]++; s[1] += a; s[2] += b; s[3] += a * b; s[4] += a * a;
  }
  return s;
}

async function methods() {
  const M = [['current', 196, 0.003, 2], ['retuned', 168, 0.03, 1.5]].map(([id, v, k, P]) => ({ id, find: (x, y) => waves(METHODS.logwin.fit(x, y, v, k), x[0], P) }));
  for (const f of readdirSync(join(HERE, 'survivors')).sort()) {
    const c = await import(`./survivors/${f}`), P = cull[f].data.P; // the fold threshold chosen on data
    M.push({ id: f.replace('.mjs', ''), find: c.detect ? (x, y, p) => c.detect(x, y, p).sort((a, b) => a.peak - b.peak) : (x, y, p) => waves(c.fit(x, y, p), x[0], P) });
  }
  return M;
}
// Observed evaluation series, with peers chosen as in world().
function observed(D) {
  const S = D.sites.filter((s) => D.part.get(s.id) === 'test'), over = (a, b) => Math.min(a.x.at(-1), b.x.at(-1)) - Math.max(a.x[0], b.x[0]);
  return S.map((s) => ({ s, peers: S.filter((o) => o !== s && o.province === s.province && over(o, s) >= 180).sort((a, b) => over(b, s) - over(a, s)).slice(0, 8) }));
}
const half = (s, h) => { const k = s.x.map((_, i) => i).filter((i) => i % 2 === h); return { x: k.map((i) => s.x[i]), y: k.map((i) => s.y[i]) }; };
const TASKS = [...SETS.flatMap((set) => Array.from({ length: REPS }, (_, rep) => ({ set, rep }))), { obs: true }, ...Array.from({ length: FLAT }, (_, flat) => ({ flat })), ...OWN.flatMap((own) => ['C1', 'C3'].flatMap((set) => Array.from({ length: REPS }, (_, rep) => ({ shared: set, own, rep }))))];

// How often a wave of one site has a wave at a neighbour within 21 d, and the same for random dates. -> [found, expected by chance, waves]
// W: per site { x, peers: indexes, w: peak dates found by the current (single-site) method }.
function together(W) {
  const out = [0, 0, 0];
  for (const s of W) for (const k of s.peers) {
    const p = W[k], ok = covered(p.x), days = daily(p.x[0], p.x.at(-1)).filter((d) => ok(d) && d >= s.x[0] && d <= s.x.at(-1)), near = (d) => p.w.some((v) => Math.abs(v - d) <= 21);
    const mine = s.w.filter((d) => ok(d)), chance = days.filter(near).length / days.length;
    if (!days.length) continue;
    out[0] += mine.filter(near).length; out[1] += chance * mine.length; out[2] += mine.length;
  }
  return out;
}

function work(D, M, t) {
  const all = (f) => Object.fromEntries(M.map((m) => [m.id, f(m)]));
  if (t.set || t.shared) {
    const W = world(D, 'test', t.set || t.shared, t.rep, SALT, t.own || 0), cur = M[0], own = W.map((s) => ({ x: s.x, peers: s.peers, w: cur.find([...s.x], [...s.y]).filter((w) => covered(s.x)(w.peak)).map((w) => w.peak) })), near = together(own);
    return W.map((s, i) => ({ site: s.site, set: t.set || t.shared, lag: s.lag, near: i ? [0, 0, 0] : near, m: all((m) => {
      const F = m.find([...s.x], [...s.y], peersOf(W, s)), R = judge(s, F), Q = judge(s, F, true), e = R.pairs.map(([a, b]) => b.peak - a.peak);
      return { c: R.cost, n: R.n, miss: R.miss, extra: R.extra, dc: Q.cost, dn: Q.n, df: R.deepFound, dN: R.deepN, e, k: t.set ? keeps(own[i].w, F.map((w) => w.peak), s.peers.map((k) => own[k].w)) : null };
    }) }));
  }
  const O = observed(D);
  if (t.obs) return O.map(({ s, peers }) => { // two halves of the samples (every other one), with the peers halved alike
    const [a, b] = [0, 1].map((h) => half(s, h)), ca = covered(a.x), cb = covered(b.x);
    return { site: s.id, m: all((m) => {
      const [A, B] = [a, b].map((o, h) => m.find(o.x, o.y, peers.map((p) => half(p, h)))), R = compare(A, B, (d) => ca(d) && cb(d), CUT);
      return { c: R.cost, k: R.pairs.length + (R.miss + R.extra) / 2, w: m.find([...s.x], [...s.y], peers.map((p) => ({ x: p.x, y: p.y }))).map((w) => w.peak) };
    }) };
  });
  const r = rng(SALT + 5e6 + t.flat), flat = new Map(O.map(({ s }) => [s, observe(s.x, () => 1, siteNoise(s), r)])); // noise only
  return O.map(({ s, peers }) => ({ site: s.id, years: (s.x.at(-1) - s.x[0]) / 365.25, m: all((m) => m.find([...s.x], flat.get(s), peers.map((p) => ({ x: p.x, y: flat.get(p) }))).length) }));
}

// One observed site with both trends, for the page. All sites of the province may be neighbours here.
async function example(D) {
  const s = D.sites.find((v) => v.site === EXAMPLE), over = (o) => Math.min(o.x.at(-1), s.x.at(-1)) - Math.max(o.x[0], s.x[0]), iso = (d) => new Date(Math.round(d) * 864e5).toISOString().slice(0, 10), sig = (v) => Number(v.toPrecision(4));
  const peers = D.sites.filter((o) => o !== s && o.province === s.province && over(o) >= 180).sort((a, b) => over(b) - over(a)).slice(0, 8), c = await import(`./survivors/${BEST}.mjs`), ok = covered(s.x);
  const one = (f, P) => ({ trend: s.x.map((d) => sig(f[d - s.x[0]])), waves: waves(f, s.x[0], P).filter((w) => ok(w.peak)).map((w) => ({ peak: iso(w.peak), height: sig(w.height) })) });
  return { site: s.site, unit: s.unit, neighbours: peers.map((o) => o.site), dates: s.x.map(iso), y: s.y.map(sig), current: one(METHODS.logwin.fit(s.x, s.y, 196, 0.003), 2), aligned: one(c.fit(s.x, s.y, peers), cull[`${BEST}.mjs`].data.P) };
}

async function main() {
  const D = load(), ids = (await methods()).map((m) => m.id), res = new Array(TASKS.length), t0 = Date.now();
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(availableParallelism() - 4, 18)) }, () => new Promise((ok, bad) => {
    const w = new Worker(import.meta.filename, { workerData: { indexes: [] } }); // indexes: see ../wave-characteristics/run.mjs
    w.on('message', ({ i, r }) => { if (i >= 0) res[i] = r; w.postMessage(next < TASKS.length ? next++ : -1); });
    w.on('error', bad);
    w.on('exit', ok);
  })));
  const sim = res.filter((_, i) => TASKS[i].set).flat(), obs = res[TASKS.findIndex((t) => t.obs)], none = res.filter((_, i) => TASKS[i].flat != null).flat();
  // Shared waves: scores (mean of C1 and C3) by share of a site's waves that do not follow the region, and closeness to neighbours.
  const near = (rows) => { const [a, b, n] = [0, 1, 2].map((q) => sum(rows.map((o) => o.near[q]))); return { found: r2(a / n), chance: r2(b / n), excess: r2((a - b) / n), n }; };
  const shared = [0, ...OWN].map((own) => {
    const rows = own ? res.filter((_, i) => TASKS[i].own === own).flat() : sim.filter((o) => o.set !== 'C2');
    return { own, near: near(rows), score: Object.fromEntries(ids.map((id) => [id, r2(mean(['C1', 'C3'].map((set) => { const a = rows.filter((o) => o.set === set).map((o) => o.m[id]); return sum(a.map((o) => o.c)) / sum(a.map((o) => o.n)); })))])) };
  });
  const OB = observed(D), at = new Map(OB.map(({ s }, i) => [s, i])), cs = OB.map(({ s, peers }, i) => ({ x: s.x, peers: peers.map((p) => at.get(p)), w: obs[i].m.current.w.filter(covered(s.x)) }));
  const obsNear = near([{ near: together(cs) }]), c2Near = near(sim.filter((o) => o.set === 'C2'));
  // 95% interval of the observed closeness: bootstrap over provinces and sites, as below.
  const perSite = cs.map((s) => together([{ ...s, peers: s.peers.map((_, q) => q + 1) }, ...s.peers.map((k) => ({ ...cs[k], peers: [] }))]));
  const nearOf = (idx) => { const k = idx.map((j) => perSite[j]); return (sum(k.map((v) => v[0])) - sum(k.map((v) => v[1]))) / sum(k.map((v) => v[2])); };
  // Bootstrap over provinces, then over sites within each.
  const S = D.sites.filter((s) => D.part.get(s.id) === 'test'), sites = S.map((s) => s.id), prov = Object.values(Object.groupBy(sites.map((_, i) => i), (i) => S[i].province));
  const rb = rng(SEED + 23), pick = (a) => a[Math.floor(rb() * a.length)], boots = Array.from({ length: BOOT }, () => prov.flatMap(() => { const p = pick(prov); return p.map(() => pick(p)); })), id0 = sites.map((_, i) => i);
  const ci = (b) => { const v = b.filter(Number.isFinite); return [r2(quantile(v, 0.025)), r2(quantile(v, 0.975))]; };
  const bySite = Object.groupBy(sim, (o) => o.site), cell = (id, c, n) => sites.map((s) => SETS.map((set) => { const a = (bySite[s] || []).filter((o) => o.set === set).map((o) => o.m[id]); return [sum(a.map((o) => o[c])), sum(a.map((o) => o[n]))]; }));
  const score = (C, k) => mean(SETS.map((_, q) => sum(k.map((j) => C[j][q][0])) / sum(k.map((j) => C[j][q][1]))));
  // Share of a site's true lag that passes into its peak dates: 1 + slope of the mean peak error on the lag (as score.mjs).
  const lagCell = (id) => sites.map((s) => { const a = [0, 0, 0, 0, 0]; for (const o of bySite[s] || []) { const e = o.m[id].e, n = e.length; if (!n) continue; const m = mean(e); a[0] += n; a[1] += n * o.lag; a[2] += n * m; a[3] += n * o.lag * m; a[4] += n * o.lag * o.lag; } return a; });
  const lagOf = (C, k) => { const [w, x, y, xy, xx] = [0, 1, 2, 3, 4].map((q) => sum(k.map((j) => C[j][q]))); return 1 + (xy - (x * y) / w) / (xx - (x * x) / w); };
  const obsAt = new Map(obs.map((o) => [o.site, o])), halfCell = (id) => sites.map((s) => { const o = obsAt.get(s).m[id]; return [o.c, o.k]; }), halfOf = (C, k) => sum(k.map((j) => C[j][0])) / sum(k.map((j) => C[j][1]));
  // Clinical peaks with a wave within 42 d, against the same for 200 random dates per peak within the record.
  const ref = JSON.parse(readFileSync(join(HERE, '..', 'loess-span', 'reference', 'clinical-peaks.json'), 'utf8')), peaks = ref.peaks.map((r) => Object.fromEntries(ref.fields.map((f, i) => [f, r[i]]))).filter((p) => p.geo !== 'Canada');
  const rc = rng(SEED + 29), CP = clinicalPairs(S, peaks).map((p) => { const s = S[p.si]; return { site: p.si, t: p.clinical, random: Array.from({ length: 200 }, () => s.x[0] + 28 + rc() * (s.x.at(-1) - s.x[0] - 56)) }; });
  const clinCell = (id) => { const a = sites.map(() => [0, 0, 0]); for (const p of CP) { const W = obsAt.get(sites[p.site]).m[id].w, hit = (t) => (W.some((w) => Math.abs(w - t) <= CUT) ? 1 : 0); a[p.site][0] += hit(p.t); a[p.site][1] += mean(p.random.map(hit)); a[p.site][2]++; } return a; };
  const clinOf = (C, k) => { const n = sum(k.map((j) => C[j][2])); return [sum(k.map((j) => C[j][0])) / n, sum(k.map((j) => C[j][1])) / n]; };
  // Slope of keeps(), simulated (C1 and C3) and observed.
  const slope = (C, k) => { const [n, a, b, ab, aa] = [0, 1, 2, 3, 4].map((q) => sum(k.map((j) => C[j][q]))); return (ab - (a * b) / n) / (aa - (a * a) / n); };
  const keepSim = (id) => sites.map((s) => [0, 1, 2, 3, 4].map((q) => sum((bySite[s] || []).filter((o) => o.set !== 'C2').map((o) => o.m[id].k[q]))));
  const keepObs = (id) => OB.map(({ peers }, i) => keeps(cs[i].w, obs[i].m[id].w, peers.map((p) => cs[at.get(p)].w)));
  // The same for a site's mean over its waves (series with two or more such waves), which is what a comparison of sites uses.
  const meanCell = (k) => (k[0] >= 2 ? [k[0], k[1], k[2], (k[1] * k[2]) / k[0], (k[1] * k[1]) / k[0]] : [0, 0, 0, 0, 0]);
  const siteSim = (id) => sites.map((s) => { const v = (bySite[s] || []).filter((o) => o.set !== 'C2').map((o) => meanCell(o.m[id].k)); return [0, 1, 2, 3, 4].map((q) => sum(v.map((c) => c[q]))); });
  const falseCell = (id) => sites.map((s) => { const a = none.filter((o) => o.site === s); return [sum(a.map((o) => o.m[id])), sum(a.map((o) => o.years))]; });
  const make = (id) => ({ full: cell(id, 'c', 'n'), deep: cell(id, 'dc', 'dn'), lag: lagCell(id), half: halfCell(id), keepSim: keepSim(id), keepObs: keepObs(id), siteSim: siteSim(id), siteObs: keepObs(id).map(meanCell), clin: clinCell(id), none: falseCell(id) });
  const C = Object.fromEntries(ids.map((id) => [id, make(id)])), cur = C.current, tun = C.retuned;
  const ratio = (a, b, f) => ({ est: r2(f(a, id0) / f(b, id0)), ci: ci(boots.map((k) => f(a, k) / f(b, k))) });
  const excess = (c, k) => { const [h, q] = clinOf(c, k); return h - q; };
  const out = ids.map((id) => {
    const c = C[id], rows = sim.map((o) => o.m[id]), N = sum(rows.map((o) => o.n)), miss = sum(rows.map((o) => o.miss)), extra = sum(rows.map((o) => o.extra)), e = rows.flatMap((o) => o.e), m = mean(e), df = sum(rows.map((o) => o.df)), dN = sum(rows.map((o) => o.dN));
    const [hit, chance] = clinOf(c.clin, id0), vs = ratio(c.full, cur.full, score), deep = ratio(c.deep, cur.deep, score), half = ratio(c.half, cur.half, halfOf), falses = halfOf(c.none, id0) - halfOf(cur.none, id0), clinDiff = excess(c.clin, id0) - excess(cur.clin, id0), lag = lagOf(c.lag, id0);
    // PLAN.md, conditions 1 to 5, on unrounded values where a threshold is close.
    const f1 = score(c.full, id0) / score(cur.full, id0), f2 = score(c.deep, id0) / score(cur.deep, id0), f5 = halfOf(c.half, id0) / halfOf(cur.half, id0);
    const rule = [f1 <= 0.9 && vs.ci[1] < 1, f2 <= 1, lag >= 0.8, falses <= 0.25, f5 <= 1.1 && clinDiff >= -0.05];
    return {
      id, P: id === 'current' ? 2 : id === 'retuned' ? 1.5 : cull[`${id}.mjs`].data.P, neighbours: /^m(5[1-9]|6\d|7[0-5])$/.test(id),
      score: r2(score(c.full, id0)), sets: Object.fromEntries(SETS.map((s, q) => [s, r2(sum(c.full.map((v) => v[q][0])) / sum(c.full.map((v) => v[q][1])))])), vsCurrent: vs, vsRetuned: ratio(c.full, tun.full, score), deepScore: r2(score(c.deep, id0)), deep,
      n: N, sens: r2(1 - miss / N), sensDeep: r2(df / dN), sensShallow: r2((N - miss - df) / (N - dN)), ppv: r2((N - miss) / (N - miss + extra)), peakBias: r2(m), peakSd: r2(Math.sqrt(mean(e.map((v) => (v - m) ** 2)))),
      lag: r2(lag), lagCi: ci(boots.map((k) => lagOf(c.lag, k))), falsePerYear: r2(halfOf(c.none, id0)), falseMore: r2(falses),
      half: r2(halfOf(c.half, id0)), halfRatio: half, clinical: { n: CP.length, hit: r2(hit), chance: r2(chance), excess: r2(hit - chance), more: r2(clinDiff), ci: ci(boots.map((k) => excess(c.clin, k) - excess(cur.clin, k))) },
      keep: { simulated: r2(slope(c.keepSim, id0)), observed: r2(slope(c.keepObs, id0)), ci: ci(boots.map((k) => slope(c.keepObs, k))), n: sum(c.keepObs.map((v) => v[0])) },
      keepSite: { simulated: r2(slope(c.siteSim, id0)), observed: r2(slope(c.siteObs, id0)), ci: ci(boots.map((k) => slope(c.siteObs, k))), n: c.siteObs.filter((v) => v[0]).length },
      wavesPerYear: r2(sum(obs.map((o) => o.m[id].w.length)) / sum(S.map((s) => (s.x.at(-1) - s.x[0]) / 365.25))), rule, met: rule.every(Boolean),
    };
  });
  const tried = Object.fromEntries(Object.entries(cull).map(([f, v]) => [f.replace('.mjs', ''), [v.data.score, v.gate.score]]));
  const res0 = {
    title: ENTRY.title, ranAt: new Date().toISOString(), dataAsOf: D.snap.generatedAt, sites: sites.length, provinces: prov.length, simulations: sim.length, reps: REPS,
    noPeers: OB.filter((o) => !o.peers.length).length, medianPeers: median(OB.map((o) => o.peers.length)), tried, methods: out, shared, near: { observed: { ...obsNear, ci: ci(boots.map(nearOf)) }, C2: c2Near }, example: await example(D),
  };
  mkdirSync(join(PUB, ENTRY.id), { recursive: true });
  writeFileSync(join(PUB, ENTRY.id, 'results.json'), JSON.stringify(res0));
  const listPath = join(PUB, 'index.json'), list = JSON.parse(readFileSync(listPath, 'utf8')).filter((v) => v.id !== ENTRY.id);
  writeFileSync(listPath, `${JSON.stringify([{ ...ENTRY, dataAsOf: res0.dataAsOf, ranAt: res0.ranAt }, ...list], null, 2)}\n`);
  console.log('waves shared with a neighbour, observed', JSON.stringify(res0.near));
  for (const s of shared) console.log('own', s.own, JSON.stringify(s.near), ['current', 'retuned', ...out.filter((o) => o.met).map((o) => o.id)].map((id) => `${id} ${s.score[id]} (${r2(s.score[id] / s.score.current)})`).join(' '));
  console.log(`${Math.round((Date.now() - t0) / 1000)} s; ${sites.length} sites, ${prov.length} provinces, ${sim.length} simulated series, ${CP.length} clinical pairs`);
  for (const o of [...out].sort((a, b) => a.score - b.score)) console.log(o.id.padEnd(8), o.score, `x${o.vsCurrent.est} [${o.vsCurrent.ci}] deep x${o.deep.est} sens ${o.sens} ppv ${o.ppv} lag ${o.lag} [${o.lagCi}] false ${o.falsePerYear} (${o.falseMore}) half ${o.half} x${o.halfRatio.est} [${o.halfRatio.ci}] clin ${o.clinical.hit}-${o.clinical.chance} more ${o.clinical.more} [${o.clinical.ci}] keep sim ${o.keep.simulated} obs ${o.keep.observed} [${o.keep.ci}] n ${o.keep.n} site sim ${o.keepSite.simulated} obs ${o.keepSite.observed} [${o.keepSite.ci}] n ${o.keepSite.n} w/y ${o.wavesPerYear} vsRet ${o.vsRetuned.est} [${o.vsRetuned.ci}]`, o.rule.map((v) => (v ? 'Y' : 'n')).join(''), o.met ? 'MET' : '');
}

if (!isMainThread) {
  const D = load(), M = await methods();
  parentPort.on('message', (i) => { if (i < 0) process.exit(0); parentPort.postMessage({ i, r: work(D, M, TASKS[i]) }); });
  parentPort.postMessage({ i: -1 });
} else if (import.meta.filename === process.argv[1]) await main();
