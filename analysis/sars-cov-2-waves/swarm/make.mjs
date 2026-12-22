import { writeFileSync } from 'node:fs';
const A = '../../wave-characteristics/';
const { load, world, SETS, peersOf } = await import(A + '../sars-cov-2-waves/world.mjs');
const { METHODS, waves } = await import(A + 'lib.mjs');
const D = load();
for (const [part, salt] of [['data', 31e6], ['gate', 47e6]]) {
  const out = SETS.map((set) => [0, 1].flatMap((rep) => { const W = world(D, part, set, rep, salt); return [W]; }));
  writeFileSync(new URL(`./${part}.json`, import.meta.url), JSON.stringify(out.flat()));
  console.log(part, out.map((w) => w.map((v) => v.length).join('+')), 'true waves/site-yr', out.map((w) => { let n = 0, y = 0, d = 0; for (const s of w.flat()) { n += s.truth.length; d += s.truth.filter((t) => t.deep).length; y += (s.x.at(-1) - s.x[0]) / 365.25; } return `${(n / y).toFixed(2)} deep ${(d / y).toFixed(2)}`; }), 'peers', (out.flat(2).reduce((a, s) => a + s.peers.length, 0) / out.flat(2).length).toFixed(1));
}
// Calibration: waves per year found by the current trend at several folds, simulated against observed series.
const rate = (S) => [1.05, 1.2, 1.5, 2, 3].map((q) => { let n = 0, y = 0; for (const s of S) { n += waves(s.f ||= METHODS.logwin.fit(s.x, s.y, 196, 0.003), s.x[0], q, 0.02).length; y += (s.x.at(-1) - s.x[0]) / 365.25; } return (n / y).toFixed(2); }).join(' ');
const obs = D.sites.filter((s) => D.part.get(s.id) !== 'test');
console.log('observed     ', rate(obs));
for (const set of SETS) console.log(set, '          ', rate(world(D, 'data', set, 0, 31e6)));
