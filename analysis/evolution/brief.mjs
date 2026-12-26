// Evolution tournament: who each of the 200 agents is, and its task. Rules: PLAN.md.
// Usage: node analysis/evolution/brief.mjs T017      (prints the brief the agent reads)
//        node analysis/evolution/brief.mjs           (table of all agents)
import { AGENTS as FIRST } from '../wave-panel/brief.mjs';
import { read } from './arena.mjs';

// Ten families of eight starting ideas for round 1, each from another field.
export const IDEAS = {
  timing: 'seismology: ratio of a short-term to a long-term average that triggers on arrivals|heartbeat detection: slope, squaring, moving integration, adaptive threshold and refractory period|speech pitch tracking: many candidate peaks per window, then the cheapest path through them|neuroscience: spike sorting by template and refractory period|music beat tracking: onset strength plus dynamic programming with a flexible tempo|radar: constant false alarm rate detection against the local background|chromatography: peak deconvolution of overlapping asymmetric peaks|astronomy: matched filter bank of wave shapes with different widths',
  shape: 'greedy matching pursuit: subtract the best-fitting asymmetric wave, repeat, stop by an information criterion|non-negative sparse deconvolution with a growth-and-decline kernel|sum of skewed waves over a floating baseline, number chosen by cross-validation|topological persistence of peaks computed on a noisy curve, with the noise level setting the cut|contour tree or watershed: flood the inverted curve and merge shallow basins|mathematical morphology: opening and closing with elements of several lengths|unimodal regression on segments, with the segments chosen by dynamic programming|fitting parabolas or cusps to the log curve around every candidate and testing curvature',
  growth: 'work on the growth rate instead of the level: peaks are downward zero crossings of a smoothed derivative|renewal equation: estimate a reproduction number and find where it crosses 1|Kalman filter with level and growth rate and a smoother pass|hidden Markov model with the states rising, falling and flat|two-state switching model with minimum stay in each state, solved by Viterbi|cumulative sum charts for upward and then downward change|piecewise linear log curve with change points chosen by a penalized exact search|ecological predator and prey dynamics or susceptible depletion as the engine of waves',
  market: 'finance: zigzag turning points with a reversal threshold scaled to the noise|business cycle dating: the Bry-Boschan rules for turning points with minimum phase and cycle lengths|technical analysis: crossing of a fast and a slow average|directional change events in intrinsic time instead of calendar time|drawdown and run-up statistics with a significance test for each reversal|auction: candidate peaks bid with evidence and close rivals pay a penalty|portfolio of simple finders weighted by how little their errors agree|options view: price the chance that the level will halve or double from here',
  scale: 'wavelet ridges: peaks that survive across many scales|scale space: blur the curve step by step and track where each peak is born and dies|SiZer map: at which scales is the slope significantly positive or negative|empirical mode decomposition into oscillations|multitaper or local spectrum for the spacing of waves, then phase to date the peaks|bilateral or non-local means filter that averages similar stretches of the record|multi-resolution vote: many smoothers of different strength each vote for dates|total variation or L1 trend filtering on the log scale',
  chance: 'bootstrap the samples many times and keep the peaks that return|surrogate data: compare each peak with peaks in shuffled noise|leave-one-block-out stability of each peak|likelihood ratio of one wave against two waves in every window|reversible jump or simulated annealing over the number and dates of waves|minimum description length: a wave must pay for its own parameters|Gaussian process with a kernel mixture and peak probabilities|false discovery rate control over all candidate peaks',
  neighbours: 'echoes: use clear waves at neighbouring sites as templates to search for faint ones, allowing a delay|dynamic time warping of neighbours onto the site before averaging|consensus sequence, as in genome alignment, of the wave dates of all sites|tensor or low-rank factorization of the region into shared waves and site weights|gossip: sites exchange beliefs about each wave for several rounds|jury: neighbours vote on doubtful peaks only and never on clear ones|triangulation: date a wave by the front that passes through several sites|borrow only the growth rate, never the date, from neighbours',
  noise: 'model the errors first: correlated errors, outliers and detection limit, then use the simplest smoother|median of medians and other rank statistics that ignore outliers|quantile regression: follow the lower and upper envelope and look for waves between them|variance as signal: differences between nearby samples show where the curve bends|adaptive bandwidth: narrow where samples are dense and waves steep, wide elsewhere|two-pass method: a coarse fit sets the wave lengths, a fine fit dates the peaks|weights from sampling density and local noise, with a penalty chosen by one-step prediction|denoise by learning a small set of typical local patches from the record itself',
  games: 'cellular automaton: sample cells take the state of their neighbours until waves form|ant colony or random walkers that climb the curve and leave trails|physical simulation: a ball or a chain with mass and friction rolls over the inverted curve|water: rain on the inverted curve, and count the lakes that hold enough|tug of war between a rising and a falling team at every date|sandpile: grains pile up and topple, and lasting piles are waves|game of twenty questions: bisect the record and ask in which half the next peak lies|origami: fold the record at each candidate date and measure how well the two sides match',
  decision: 'start from the score: report exactly the set of dates that minimizes the expected error under uncertainty|rhythm prior: the time since the last wave changes the evidence needed for the next one|small decision tree on features of each candidate: prominence, width, samples, slope on both sides|logistic score of each candidate from a few features, with coefficients set by hand and tuned|two opposing finders, one eager and one strict, and a rule that settles their disputes|correction of systematic bias in peak dates caused by skewed waves and smoothing|split and merge: start with too many waves and merge pairs that are not separated by a real trough|treat the end of one wave and the start of the next as the target, and derive peaks from them',
};
const FAMILY = Object.keys(IDEAS), list = FAMILY.flatMap((family) => IDEAS[family].split('|').map((idea) => ({ family, idea })));
export const ROUNDS = [{ n: 80, keep: 14, other: 6 }, { n: 40, keep: 9, other: 3 }, { n: 24, keep: 6, other: 2 }, { n: 16 }]; // 160 finders; then 40 forgers
export const MODES = ['Cross: build one finder that joins the best part of parent A with the best part of parent B.', 'Mutate: keep parent A, but replace one central part of it with something bold and different.', 'Simplify: find what in parent A does the work, remove the rest, and spend what you gain on its worst weakness.', 'Repair: use the command worst to learn where parent A fails, and fix that kind of failure. Take from parent B what helps.'];
const TEMPER = [...new Set(FIRST.map((a) => a.temper))], HABIT = [...new Set(FIRST.map((a) => a.habit))];
export const AGENTS = Array.from({ length: 200 }, (_, n) => {
  const { group, role } = FIRST[(n * 37 + 11) % 200], at = ROUNDS.reduce((a, r) => (a.round ? a : a.left < r.n ? { ...a, round: a.k + 1, at: a.left } : { k: a.k + 1, left: a.left - r.n }), { k: 0, left: n });
  const who = { id: `T${String(n + 1).padStart(3, '0')}`, group, role, temper: TEMPER[(n * 7 + 3) % 20], habit: HABIT[(Math.floor(n / 20) + 6) % 10] };
  if (!at.round) return { ...who, task: 'forger', target: at.left % 2 ? 'champion' : 'spline' };
  return { ...who, task: 'finder', round: at.round, at: at.at, ...(at.round === 1 ? list[at.at] : {}) };
});
// Parents of an agent of rounds 2 to 4, set by rounds.mjs when the round before is over.
export const parentsOf = (a) => read(`rounds/r${a.round - 1}.json`)?.next.find((p) => p.id === a.id);

const RULES = (a) => `RULES
- Use only this tool, from the project folder, in PowerShell. Do not open, list or search any other file or folder, use git or the web, or read the tool's code or data files. The project holds earlier conclusions, and seeing them would spoil the test. The tool stores your attempts itself; create no files.
- At most 25 attempts (the tool stops there). Aim for 10 to 20 good ones. Report only numbers the tool printed.
- Finish with the submit command. An attempt that is not submitted does not count.`;
const PROBLEM = `Wastewater samples give noisy measurements of SARS-CoV-2 over time. COVID-19 waves are read from them. The waves are irregular, sometimes only 70 to 100 days apart, and the level does not fall to zero between them, so some are missed and some that are reported are not real.`;
export function brief(a) {
  const me = `You are ${a.id}, ${/^[aeiou]/i.test(a.role) ? 'an' : 'a'} ${a.role}. Temperament: ${a.temper}. Working habit: ${a.habit}. Let this background decide what you try, value and distrust.`, tool = `node analysis/evolution/tool.mjs ${a.id}`;
  if (a.task === 'forger') return `${me}

THE CONTEST
${PROBLEM} A program ("the target") finds the waves automatically. You are a forger. Write a generator of realistic but treacherous wastewater records in which the target reports waves that are not real, or misses waves that are. Your records become part of the exam for wave-finding programs, so they must be fair: something that could happen in a real sewer, and that a perfect observer could solve.
Your target: ${a.target === 'spline' ? 'a smooth spline curve drawn through the samples; every 2-fold peak of the curve is reported as a wave' : 'the winner of a tournament among 160 wave finders; the command target prints its code'}.

TOOL
  ${tool} help        (how to write a generator, the realism checks, and all commands)

${RULES(a)}
Your last message: only the line that submit printed.`;
  const p = a.round > 1 ? parentsOf(a) : null;
  return `${me}

THE CONTEST
${PROBLEM} This is a tournament with four rounds. Every agent writes its own wave finder: a function that gets the samples of one site and returns the dates of its waves. After each round the finders are scored on series that nobody has seen, the weakest are dropped, and the best are handed on to be combined and altered. The final winner is examined on new kinds of waves, so a finder that is tuned to details of the practice series will fail.
You are in round ${a.round} of 4. ${a.round === 1 ? `Your starting idea comes from another field. ${a.idea[0].toUpperCase()}${a.idea.slice(1)}. Take it seriously and make it work; you may change it as far as the results demand, but do not fall back on a plain smooth curve with a peak rule, because that is the method to beat.` : `You inherit two finders that survived, ${p?.a} (parent A) and ${p?.b} (parent B); the command parents prints their code and results. ${MODES[p?.mode ?? 0]} You must submit something that differs from both parents. Beware of small gains on the practice series: they are often luck.`}

TOOL
  ${tool} help        (the interface, the score and all commands)

${RULES(a)}
Your last message: only the line that submit printed.`;
}

if (import.meta.filename === process.argv[1]) {
  const a = AGENTS.find((v) => v.id === process.argv[2]);
  if (a) console.log(brief(a)); else console.table(AGENTS);
}
