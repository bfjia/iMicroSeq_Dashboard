// Evolution tournament: gathers what every agent handed in, its code, and a check of its commands against the rules.
// Usage: node analysis/evolution/collect.mjs <folder with the agents' .output or .jsonl transcripts>      (writes answers.json)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS } from './brief.mjs';
import { read } from './arena.mjs';

const dir = process.argv[2], found = new Map(), models = (m) => m.replace(/^claude-([a-z]+)-(\d+)-(\d+).*/, (_, a, b, c) => `Claude ${a[0].toUpperCase()}${a.slice(1)} ${b}.${c}`);
// A command is within the rules if, outside its here-strings, it reads no file or folder and calls no other program or agent's tool.
// Helper functions in PowerShell, filters on the tool's output, and the output of the agent's own background commands are allowed.
const OWN = /(['"]?)[^\s'"]*[\\/]tasks[\\/](\w+)\.output\1/g; // output file of a background command
const within = (c, id, mine) => { const files = new Set([...c.matchAll(OWN)].map((m) => m[2])), own = [...files].every((f) => mine.has(f)); let t = c.replace(/@(['"])\r?\n[\s\S]*?\r?\n\1@/g, ' '); if (!own) return false; if (files.size) t = t.replace(/(Get-Content|Select-String)\s+(-Encoding\s+\w+\s+|-Path\s+|-Raw\s+)*(['"]?\S*[\\/]tasks[\\/]\w+\.output['"]?|\$f\b)( -Pattern '[^']*')?/gi, ' '); return [...t.matchAll(/([\w-]+)\.mjs\s+(\S+)/g)].every((m) => /^(tool|brief)$/.test(m[1]) && (m[2].replace(/;$/, '') === id || m[2].startsWith('$'))) && !/entries[\\/]|evolution[\\/](arena|rounds)|README|PLAN\.md|\bgit\b|Get-Content|Get-ChildItem|(^|[;|\n]\s*)(cat|ls|gc|gci|dir)\s|node\s+-|Select-String[^|\n]*-Path|ReadAllText|Invoke-WebRequest|\bcurl\b/.test(t); };
for (const f of readdirSync(dir).filter((n) => /\.(output|jsonl)$/.test(n))) {
  const raw = readFileSync(join(dir, f), 'utf8'), id = /You are (T\d{3}) in a tournament of wave-finding programs/.exec(raw.slice(0, 20000))?.[1];
  if (!id) continue;
  const o = found.get(id) ?? { models: new Set(), commands: 0, odd: [], from: null, to: null, times: [] }, mine = new Set([...raw.matchAll(/(?:background[^\n]{0,80}?ID: |written to: [^\s"]*tasks[\\/]+)(\w+)/g)].map((m) => m[1]));
  for (const line of raw.split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (e.timestamp && e.type === 'assistant') { o.times.push(Date.parse(e.timestamp)); if (!o.from || e.timestamp < o.from) o.from = e.timestamp; if (!o.to || e.timestamp > o.to) o.to = e.timestamp; }
    const m = e.message;
    if (m?.role !== 'assistant' || !Array.isArray(m.content)) continue;
    if (m.model && !/synthetic/.test(m.model)) o.models.add(models(m.model));
    for (const c of m.content) if (c.type === 'tool_use') { const t = c.input?.command; o.commands++; const file = c.name === 'Read' && /[\\/]tasks[\\/](\w+)\.output$/.exec(c.input?.file_path ?? '')?.[1]; if (t != null ? !within(t, id, mine) : !/Handback|ToolSearch/i.test(c.name) && !mine.has(file) && !(c.name === 'TaskStop' && mine.has(c.input?.task_id))) o.odd.push(t != null ? t.slice(0, 400) : `${c.name} ${JSON.stringify(c.input).slice(0, 200)}`); }
  }
  found.set(id, o);
}
// Active periods: an agent that was stopped by a limit and resumed later does not count in between (gaps over 15 minutes).
const ev = [...found.values()].flatMap((o) => { const t = o.times.sort((a, b) => a - b), out = []; let from = t[0]; t.forEach((v, i) => { if (i === t.length - 1 || t[i + 1] - v > 9e5) { out.push([from, 1], [v, -1]); from = t[i + 1]; } }); return out; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
let now = 0, most = 0;
for (const [, d] of ev) most = Math.max(most, now += d);
const out = AGENTS.map((a) => { const o = found.get(a.id), e = read(`entries/${a.id}/final.json`); return { ...a, status: e ? 'submitted' : o ? 'nothing submitted' : 'not started', models: [...(o?.models ?? [])], commands: o?.commands ?? 0, from: o?.from, to: o?.to, most, odd: (o?.odd ?? []).map((c) => c.replace(/[A-Z]:\\+Users\\+[^\\]+/g, '~')), attempt: e?.attempt, attempts: e?.attempts, practice: e?.practice, answer: e?.answer, code: e?.code }; });
writeFileSync(join(import.meta.dirname, 'answers.json'), `${JSON.stringify(out, null, 1)}\n`);
const count = (f) => Object.entries(Object.groupBy(out, f)).map(([k, v]) => `${k}: ${v.length}`).join(', ');
console.log(count((o) => o.status), '|', count((o) => String(o.models)), '| most at once', most, '|', new Date(ev[0]?.[0]), new Date(ev.at(-1)?.[0]));
for (const o of out) if (o.odd.length || o.status === 'nothing submitted') console.log(o.id, o.status, o.odd.map((c) => c.slice(0, 200)));
