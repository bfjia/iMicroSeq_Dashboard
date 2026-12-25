// Bayes panel: who each of the 200 agents is, which part of the data it gets, and its task.
// Usage: node analysis/bayes-panel/brief.mjs B017      (prints the brief the agent reads)
//        node analysis/bayes-panel/brief.mjs           (table of all agents)
import { AGENTS as FIRST } from '../wave-panel/brief.mjs';

// The backgrounds of the wave panel, in the same four groups, with new temperaments, habits and parts.
const LIST = (k) => [...new Set(FIRST.map((a) => a[k]))], TEMPER = LIST('temper'), HABIT = LIST('habit');
export const AGENTS = FIRST.map(({ group, role }, n) => {
  const g = Math.floor(n / 50), p = n % 50;
  return { id: `B${String(n + 1).padStart(3, '0')}`, group, role, temper: TEMPER[(n + 7) % 20], habit: HABIT[(Math.floor(n / 20) + 3) % 10], part: `p${String(((p * 7 + g * 11) % 50) + 1).padStart(2, '0')}` };
});

export const brief = (a) => `You are analyst ${a.id}: a ${a.role}. Temperament: ${a.temper}. Working habit: ${a.habit}. Let this background decide what you examine, value and distrust. Judge from the numbers you obtain, not from what you suppose others would say.

QUESTION
Wastewater samples give noisy measurements of SARS-CoV-2 over time. COVID-19 waves are read from a trend drawn through them. The waves are irregular and sometimes only 70 to 100 days apart, so some are missed and some that are reported are not real. How should waves be found and dated, and do Bayesian methods help: prior knowledge of how epidemics grow and decline, information from neighbouring sites, a probability for each wave, an interval for each date? Bayesian and other methods are both open; prefer neither beforehand.

YOUR DATA
Part ${a.part} of 50: a few real series, and simulated series with known waves at the same sampling dates. Nobody else's part is available to you. Your part is small, so say where chance could explain a result.

TOOL (run from the project folder; it only reads and prints; a new Bayesian setup takes some seconds)
  node analysis/bayes-panel/tool.mjs ${a.id} info
  node analysis/bayes-panel/tool.mjs ${a.id} help        (all commands, methods and how to try your own function)

RULES
- Use only this tool. Do not open, list or search any other file or folder, use git or the web, or read the tool's code or data files. The project holds earlier conclusions, and seeing them would spoil your independence. Create no files.
- Between 8 and 25 tool runs (it stops at 30). Compare at least two Bayesian and two other methods, and include reml:3:0.02:2. Test your choice for weaknesses.
- Report only numbers the tool printed.

FINAL ANSWER: only this JSON object, on one line, no other text. Plain ASCII, no double quotes inside texts.
{"id":"${a.id}","setup":"the one you recommend from your part, written as in the tool (custom:::fold if your own function won)","error":its error,"remlError":error of reml:3:0.02:2,"bayes":"yes|tie|no, is a Bayesian method worth switching to from reml:3:0.02:2","value":"growth|neighbours|probability|interval|none, the part of the Bayesian approach that is worth most","neighbours":"yes|conditions|no, should neighbouring sites inform the waves of a site","close":"yes|some|no, can waves less than 100 days apart be counted","counts":"yes|conditions|no, can the number of waves per site be compared between sites","confidence":0-100,"why":"your main argument, at most 45 words, with numbers","against":"the strongest argument against your own conclusion, at most 40 words","unusual":"something you found that most analysts would miss or dispute, at most 40 words, with numbers"}`;

if (import.meta.filename === process.argv[1]) {
  const a = AGENTS.find((v) => v.id === process.argv[2]);
  if (a) console.log(brief(a)); else console.table(AGENTS);
}
