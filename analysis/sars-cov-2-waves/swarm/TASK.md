# Task: SARS-CoV-2 waves in wastewater
Problem: SARS-CoV-2 concentration at one sewage site. x = sorted day numbers with uneven gaps (1-7 days, some gaps of weeks), y = values >= 0, lognormal noise (SD ~0.6 natural log, partly autocorrelated over ~14 days), 3% outliers. Series: 60-700 samples, 1-6 years.
Waves come every 2-7 months and the level does NOT fall to zero in between: troughs are often shallow (the level may only fall by a third). Sites of one region share the same waves, but each site has its own small lag (about +-5 to 10 days) and that lag must be preserved.
Goal: find every wave whose level rises and falls at least 1.5-fold: peak date, onset and end (50% of rise).
Interface: read score.mjs in this folder. Export fit(x, y, peers) or detect(x, y, peers). peers = up to 8 other sites of the region, each { x, y }, in their own units and dates.
Run from this folder: node score.mjs mNN.mjs     Lower score is better (days of error per wave; missed or false wave = 21).
References on the same data: detect nothing 21 | current method (196-day LOESS on log scale, 2-fold rule) 17.97 | same LOESS retuned for this virus (168 days, 1.5-fold) 17.40 | best single-site spline 16.90. lagKept must stay >= 0.8 (1 = site lags preserved).
See refs/*.mjs for how the references call analysis\wave-characteristics\lib.mjs (whittaker, remlFit, METHODS, waves, match: read it, reuse it).
## Method agents
- Write ONE plain JavaScript ES module (no npm packages, Node 26) named mNN.mjs in this folder and tune it. Create and edit ONLY that file. The project folder the project is READ-ONLY. No git. No web searches.
- gate.json is reserved for judging: do not run or read it. Reading truth, grey, lag or deep from data.json, or giving each data set or site its own setting, is cheating. The same settings must work for all sites. Do not depend on data between calls.
- At most 14 scoring runs, each under 60 seconds, one process at a time. Seed any random numbers.
- Stop early and say so if the method clearly cannot get below 17.4 after honest tuning. A clear failure is a useful result; never overstate.
Final answer, under 100 words: the best score line printed by score.mjs (copy it exactly), final settings, main weakness, keep or kill.
## Check agents
- Scripts only as checks/cNN.mjs. You may import world.mjs (analysis/sars-cov-2-waves/world.mjs), sim.mjs, lib.mjs and copy score.mjs logic. Use data.json or your own seeded simulations, never gate.json, never the part 'test'. Each run under 90 seconds, at most 10 runs.
- Compare CURRENT = METHODS.logwin.fit(x,y,196,0.003) with waves(f,x[0],2), RETUNED = METHODS.logwin.fit(x,y,168,0.03) with fold 1.5, SPLINE = METHODS.shared.fit(x,y,-2.5,0.1) with fold 1.75.
Final answer, under 120 words: the question, the numbers with n, one-line conclusion, main caveat. Numbers, not opinions. If inconclusive, say so.
