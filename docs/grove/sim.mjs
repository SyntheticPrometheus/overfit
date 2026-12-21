// Bot harness: plays GROVE with a greedy policy and measures whether the
// pacing claims hold. `node sim.mjs` prints a table; `node sim.mjs --check`
// exits 1 when a claim fails.
import { newGame, NODES, node, costOf, available, owned, rate, tick, buy,
         canHarvest, harvest, seedGain, has, buySeedUpgrade, tap, SEED_UPGRADES,
         PRESTIGE_AT, prestigeAt, rung, seedUpgradeCost, fmt } from './game.js';

const CHECK = process.argv.includes('--check');
const SECONDS = Number(process.env.SIM_SECONDS || 600);
const DT = 0.25;

// Policy: seed upgrades first (cheapest), then cheapest affordable node,
// harvest the moment it pays at least one seed, tap Rain when idle.
function play(seconds, trace = false) {
  const s = newGame();
  const marks = [];            // {t, what}
  let firstBuy = null, firstHarvest = null, harvests = [];
  let idle = 0, maxIdle = 0, maxIdleEarly = 0, lastBuy = 0;
  // The pre-2026-12-01 ruler sampled affordability and never noticed that the
  // same tick ended in a purchase; both readings are kept so the change in the
  // definition is visible on an unchanged run (design/log.md, 2026-12-01).
  let idleSample = 0, maxIdleSample = 0, idleBuys = 0;
  for (let t = 0; t < seconds; t += DT) {
    tick(s, DT);
    // tap once a second if nothing affordable
    const canBuy = NODES.some(n => available(s, n) && costOf(s, n) <= s.sap);
    if (!canBuy) { tap(s); idle += DT; idleSample += DT; } else { idle = 0; idleSample = 0; }
    maxIdleSample = Math.max(maxIdleSample, idleSample);
    let bought = 0;

    for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u)) buySeedUpgrade(s, u.id);

    if (canBuy) {
      // prefer unlocks, then the biggest multiplier, else cheapest
      const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap);
      opts.sort((a, b) => {
        const ua = a.fx.unlock ? 1 : 0, ub = b.fx.unlock ? 1 : 0;
        if (ua !== ub) return ub - ua;
        return costOf(s, b) - costOf(s, a);      // buy the most expensive we can
      });
      if (buy(s, opts[0].id)) {
        bought++;
        if (firstBuy === null) firstBuy = t;
        lastBuy = t;
        marks.push({ t, what: opts[0].id });
      }
    }
    // A tick that ends with a purchase is buying cadence, not dead air: the
    // bot drains sap to the next price and taps once, so sampling affordability
    // mid-tick counted 52.8 s of "nothing to buy" during 120 purchases.
    if (bought) { if (idle > 0) idleBuys++; idle = 0; }
    maxIdle = Math.max(maxIdle, idle);
    if (t < 300) maxIdleEarly = Math.max(maxIdleEarly, idle);
    if (canHarvest(s)) {
      const g = seedGain(s);
      // Harvest when it at least doubles what you hold, or when the run stalls.
      const stalled = t - lastBuy > 60 && t - (harvests.at(-1)?.t ?? -99) > 20;
      // A patient player: harvests for a real jump, or when the run has stalled.
      if (g >= Math.max(5, Math.ceil(s.seeds * 0.6)) || (stalled && g >= 2)) {
        harvests.push({ t, g, rung: prestigeAt(s), seeds: s.seeds, rungs: SEED_UPGRADES.reduce((a, u) => a + rung(s, u.id), 0) });
        harvest(s);
        if (firstHarvest === null) firstHarvest = t;
      }
    }
  }
  return { s, firstBuy, firstHarvest, harvests, maxIdle, maxIdleEarly, maxIdleSample, idleBuys, rate: rate(s), marks };
}

const r = play(SECONDS);
console.log(`sap/s at ${SECONDS}s: ${fmt(r.rate)}   nodes: ${Object.values(r.s.counts).reduce((a, b) => a + b, 0)}   seeds: ${r.s.seeds}`);
console.log(`first purchase: ${r.firstBuy === null ? 'never' : r.firstBuy.toFixed(1) + 's'}`);
console.log(`first harvest:  ${r.firstHarvest === null ? 'never' : r.firstHarvest.toFixed(1) + 's'}`);
console.log(`harvests:       ${r.harvests.map(h => `${h.t.toFixed(0)}s(+${h.g})`).join(' ') || 'none'}`);
console.log(`longest idle:   ${r.maxIdle.toFixed(1)}s total, ${r.maxIdleEarly.toFixed(1)}s in the first 5min (no affordable node, tapping Rain)`);
console.log(`                ${r.idleBuys} tick(s) of "nothing affordable" ended in a purchase and are not counted;` +
  ` the old sample-only ruler read ${r.maxIdleSample.toFixed(1)}s total`);
console.log(`seed rungs:     ${SEED_UPGRADES.map(u => `${u.id}×${rung(r.s, u.id)}`).join(' ') || 'none'}`);
if (process.argv.includes('--trace')) for (const m of r.marks) console.log(`  ${m.t.toFixed(1)}s ${m.what}`);

// Tension claims: the ladder must climb and later rounds must not become
// trivial. Rounds are the gaps between Harvests.
const firstRung = r.harvests[0]?.rung ?? 0;
const lastRung = r.harvests.at(-1)?.rung ?? 0;
const rounds = r.harvests.slice(1).map((h, i) => h.t - r.harvests[i].t);

// The stabilizing estimator is the median of each third of the run, not the
// last gap against the first. The single-sample version was a coin landing
// right: on the 2026-11-26 build the rounds' medians were 23 s vs 22 s while
// the claim passed only because the *last* gap happened to be 63 s (design/
// log.md, 2026-11-26 third pass). Bar: later rounds may not shrink by more
// than a tenth (the filing build measured 0.96x, today's 2.9x), and no median
// round may fall under 8 s, which is the collapse the claim exists to stop.
// `--selftest` pins the estimator's behaviour on three synthetic runs, so a
// revert to endpoints or a dropped floor fails here instead of passing a bot.
export function pacing(rounds) {
  const med = a => {
    const b = [...a].sort((x, y) => x - y), m = b.length;
    return m % 2 ? b[(m - 1) / 2] : (b[m / 2 - 1] + b[m / 2]) / 2;
  };
  const third = Math.max(1, Math.floor(rounds.length / 3));
  const medianFirst = rounds.length ? med(rounds.slice(0, third)) : 0;
  const medianLast = rounds.length ? med(rounds.slice(-third)) : 0;
  const roundRatio = medianFirst > 0 ? medianLast / medianFirst : 0;
  return { medianFirst, medianLast, roundRatio, third,
           notTrivial: medianFirst > 0 && roundRatio >= 0.9 && medianLast >= 8 };
}
const { medianFirst, medianLast, roundRatio, third } = pacing(rounds);
console.log(`round medians: first third ${medianFirst.toFixed(1)}s, last third ${medianLast.toFixed(1)}s (${roundRatio.toFixed(2)}x, ${third} rounds each)`);
const claims = [
  ['first purchase under 10s', r.firstBuy !== null && r.firstBuy < 10],
  // A 5-min bound measured the growth curve, not the 10K milestone: with
  // PRESTIGE_AT=1e9 the first Harvest moved only 26.3 -> 45.0 s and still
  // passed (task #1023). 35 s is 1.3x today's 26.3 s and fails that mutant.
  ['Harvest unlocked and taken in the opening (under 35s)', r.firstHarvest !== null && r.firstHarvest < 35],
  ['at least 2 harvests in 10min', r.harvests.length >= 2],
  ['no dead stretch over 45s before 5min', r.maxIdleEarly < 45],
  ['the rung climbs (last >= 10x first)', lastRung >= firstRung * 10],
  // Guard for the class that cost the game its late game: a fixed ladder goes
  // stale once income outruns it and every Harvest becomes one keypress. The
  // rung must stay tied to what the tree earns now, however far the numbers ran.
  ['the rung is still a real push (>= 10s of income)', prestigeAt(r.s) >= 10 * rate(r.s)],
  ['later rounds are not trivial (median last third >= 0.9x first third, and >= 8s)',
    medianFirst > 0 && roundRatio >= 0.9 && medianLast >= 8],
];
let bad = 0;
for (const [name, ok] of claims) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) bad++; }
if (process.argv.includes('--selftest')) {
  // 2026-11-26: one lucky last round made the endpoints claim pass while the
  // medians were 23 s vs 22 s. Endpoints here give 2.52x; medians give 0.96x.
  const lucky = [25, 23, 22, 23, 21, 26, 21, 20, 21, 22, 20, 21, 29, 18, 22, 30, 70, 13, 13, 19, 63];
  const spam = [1, 1, 1, 1, 1, 1, 1, 1, 1];
  const shrink = [30, 31, 30, 30, 30, 10, 10, 10, 10, 10, 10];
  const p = pacing(lucky);
  const cases = [
    ['medians, not endpoints (2026-11-26 shape: 0.96x, not 2.52x)',
      Math.abs(p.roundRatio - 22 / 23) < 0.01],
    ['a one-second Harvest spam run is trivial', pacing(spam).notTrivial === false],
    ['rounds collapsing 30s -> 10s are trivial', pacing(shrink).notTrivial === false],
    ['today-scale grower is not trivial', pacing([24, 24, 23, 24, 23, 73, 72, 24, 22, 71, 71, 23, 72]).notTrivial === true],
  ];
  let bad2 = 0;
  for (const [name, ok] of cases) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) bad2++; }
  process.exit(bad2 ? 1 : 0);
}
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ medianFirst, medianLast, roundRatio, rounds, pass: bad === 0 }));
}
if (CHECK && bad) process.exit(1);
