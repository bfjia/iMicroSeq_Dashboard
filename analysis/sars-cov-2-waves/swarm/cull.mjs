// Every finished method and the references, on data (tuning) and gate (not seen by the agents). Stopped agents' files are left out.
import { readdirSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
const D = new URL('./', import.meta.url), cwd = decodeURIComponent(D.pathname.slice(1)), STOPPED = new Set([8, 11, 20, 26, 39, 41, 42, 56, 57, 60, 61, 64, 72, 73].map((n) => `m${String(n).padStart(2, '0')}.mjs`));
const files = [...readdirSync(D).filter((f) => /^m\d+\.mjs$/.test(f) && !STOPPED.has(f)), 'refs/current.mjs', 'refs/logwin-168-0.03.mjs', 'refs/shared-2.5-0.1.mjs'];
const jobs = files.flatMap((f) => ['data', 'gate'].map((g) => [f, g])), out = {};
await Promise.all(Array.from({ length: 10 }, async () => { while (jobs.length) { const [f, g] = jobs.shift(); await new Promise((r) => execFile('node', ['score.mjs', f, g], { cwd, timeout: 120000 }, (e, so) => { (out[f] ||= {})[g] = e ? { error: String(e.message).slice(0, 200) } : JSON.parse(so); r(); })); } }));
writeFileSync(new URL('cull.json', D), JSON.stringify(out, null, 1));
for (const [f, v] of Object.entries(out).sort((a, b) => (a[1].gate.score ?? 99) - (b[1].gate.score ?? 99))) console.log(f.padEnd(26), 'data', v.data.score ?? v.data.error, 'P', v.data.P, '| gate', v.gate.score ?? v.gate.error, 'P', v.gate.P, 'deep', v.gate.deepOnly, 'sens', v.gate.sens, 'ppv', v.gate.ppv, 'lag', v.gate.lagKept);
