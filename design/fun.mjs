// The objective metric. "Fun" is not a vibe here: it is the *value of a
// decision*, measured by sweeping policies and asking how much the best one
// beats the rest. A game whose best policy is a rule the player can be told
// ("wait for the cap") has decision_value ≈ 0 no matter how good its numbers
// look. A game whose policies are all equivalent has the same problem from the
// other side, so `false_choice` is reported next to it.
//
//   node design/fun.mjs            # 20 simulated minutes per policy
//   SECONDS=3600 node design/fun.mjs
import { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap, rung,
         harvest, seedGain, canHarvest, seedUpgradeCost, SEED_UPGRADES,
         prestigeAt, rate } from '../docs/grove/game.js';
import { gateWorse, medianRound, spamWorse, roundThirds } from './gate.mjs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SECONDS = Number(process.env.SECONDS || 1200);
const DT = 0.25;

// One policy family: "take the seeds as soon as the haul is at least `hold`".
// Buying follows the measured order (most expensive affordable), because the
// question here is the harvest decision, not the shopping order.
function play(hold) {
  const s = newGame();
  let seeds = 0, harvests = 0, idle = 0, maxIdle = 0, firstH = null, idleBuys = 0;
  const rounds = [];   // gaps between Harvests: the loop's shape, not a count in the window
  let lastH = null;
  let idleSample = 0, maxIdleSample = 0;   // the pre-2026-12-01 ruler, kept for comparison
  for (let t = 0; t < SECONDS; t += DT) {
    tick(s, DT);
    // "Nothing to do" means no node AND no seed upgrade: the seed shop is the
    // late game's real content, so a node-only test reported the endgame as dead
    // air when the player was in fact still choosing what to buy.
    const canBuy = NODES.some(n => available(s, n) && costOf(s, n) <= s.sap)
      || SEED_UPGRADES.some(u => (!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u));
    if (!canBuy) { tap(s); idle += DT; idleSample += DT; } else idle = idleSample = 0;
    maxIdleSample = Math.max(maxIdleSample, idleSample);
    let bought = 0;
    for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u) && buySeedUpgrade(s, u.id)) bought++;
    for (let guard = 0; guard < 50; guard++) {
      const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
        .sort((a, b) => costOf(s, b) - costOf(s, a));
      if (!opts.length || !buy(s, opts[0].id)) break;
      bought++;
    }
    // Dead air is a stretch where the player could buy nothing and bought
    // nothing. The bot spends every tick and routinely drains sap below the
    // next price, so *sampling* affordability counted 52.8 s of "nothing to
    // buy" during which it made 120 purchases (measured 2026-12-01). A tick
    // that ends with a purchase is not idle; a purchase also ends the stretch.
    if (bought) { idleBuys += idle > 0 ? 1 : 0; idle = 0; }
    maxIdle = Math.max(maxIdle, idle);
    if (canHarvest(s) && seedGain(s) >= hold) {
      const g = harvest(s);
      if (g) {
        seeds += g; harvests++;
        if (lastH !== null) rounds.push(t - lastH);
        lastH = t;
        if (firstH === null) firstH = t;
      }
    }
  }
  // The haul is what the policy *earned*, so the drip tally counts with it: a
  // policy's seeds are its Harvests plus every whole seed the drip paid it.
  return { hold, seeds: seeds + s.dripSeeds, harvests, rate: rate(s), maxIdle, maxIdleSample,
           rung: prestigeAt(s), firstH, idleBuys, rounds };
}

const HOLDS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 30, 34, 38, 40];
const rows = HOLDS.map(play);
const equiv = (a, b) => Math.abs(a - b) / Math.max(1, a) < 0.05;

console.log(`policy = "harvest once the haul is at least N seeds"   window ${SECONDS}s\n`);
console.log('hold  seeds   harvests  sap/s    rung      first harvest');
for (const r of rows) {
  console.log(`${String(r.hold).padStart(4)}  ${String(r.seeds).padStart(5)}   ${String(r.harvests).padStart(7)}   ${r.rate.toFixed(1).padStart(8)}  ${r.rung.toExponential(1).padStart(8)}  ${r.firstH === null ? 'never' : r.firstH.toFixed(0) + 's'}`);
}
const sorted = [...rows].sort((a, b) => b.seeds - a.seeds);
const best = sorted[0];
const median = [...rows].sort((a, b) => a.seeds - b.seeds)[Math.floor(rows.length / 2)];
// The best policy is not a false choice against itself: counting it made the
// term read 6.3% (1 of 16) on every build whose policies all differed, and it
// could never fall below 1/16. A false choice is another policy tying the best.
const falseChoice = rows.filter(r => r !== best && equiv(r.seeds, best.seeds)).length / rows.length;
const decisionValue = best.seeds / Math.max(1, median.seeds) - 1;
const interior = best.hold > Math.min(...HOLDS) && best.hold < Math.max(...HOLDS);

console.log(`\nbest policy: hold ${best.hold} (${best.seeds} seeds, ${best.harvests} harvests)` +
  `  [${interior ? 'INTERIOR' : 'at the edge — the best policy is still a rule'}]`);
console.log(`median policy: ${median.seeds} seeds -> decision_value ${(decisionValue * 100).toFixed(1)}%`);
// decision_value is a ratio, so it also rises when the *median* falls: a node
// that only punishes the middle of the policy family scores as if it improved
// the game (measured 2026-11-30 on task #568: best 215 -> 219 seeds, median
// 48 -> 40, decision_value 348% -> 448%, while the 1 h window lost 184 seeds
// off the best policy). The absolute hauls are therefore reported and checked
// alongside the ratio -- a trap is not a decision.
console.log(`absolute hauls: best ${best.seeds} seeds, median ${median.seeds} seeds`);
console.log(`false_choice: ${(falseChoice * 100).toFixed(0)}% of other policies within 5% of the best (lower is better)`);
// Both numbers are printed so the artifact cannot hide: `idle` is the counted
// stretch (no purchase possible *and* none made), `idleSamples` is how many
// ticks in that policy's run had nothing affordable and *then* a purchase, the
// buying cadence the old definition miscounted as dead air.
console.log(`idle: ${best.maxIdle.toFixed(0)}s longest stretch with nothing to buy ` +
  `(${best.idleBuys} tick(s) of "nothing affordable" ended in a purchase and are not counted)`);
console.log(`  the same unchanged run under the old sample-only ruler read ${best.maxIdleSample.toFixed(0)}s`);
// Dead air is a penalty, not a bonus. The first version of this formula had the
// sign of this term backwards and scored 967s of nothing to do as *good*.
const idleFactor = 1 / (1 + best.maxIdle / 90);
const fun = Math.log1p(decisionValue) * (1 - falseChoice) * idleFactor;
console.log(`\nFUN SCORE ${fun.toFixed(3)}   = log(1+decision_value) x (1-false_choice) x 1/(1+idle/90)`);
// Guard: a policy that Harvests dozens of times a minute is not making choices,
// it is holding a key down. The instrument therefore refuses a run whose best
// policy is spam -- that is what a stale, fixed ladder produces (2026-11-24).
// The ruler is the round, not a count in the window (2026-12-13): 60 Harvests
// in 1200 s and 148 in 3600 s are the same game, and a count called the second
// one spam. The rule and its calibration live in gate.mjs.
const spam = spamWorse(best.rounds).length > 0;
const meanRound = best.rounds.length ? best.rounds.reduce((a, b) => a + b, 0) / best.rounds.length : 0;
console.log(`round: median ${medianRound(best.rounds).toFixed(1)}s, mean ${meanRound.toFixed(1)}s ` +
  `over ${best.rounds.length} rounds (floor ${(0.75 * 20).toFixed(0)}s: 3/4 of the rung)`);
// The floor is a constant, so the shape is printed beside it: the ladder prices
// frequency, and a run whose last third is shorter than its middle bought
// rounds rather than seeds (design/gate.mjs shapeWorse, 2026-12-23).
const thirds = roundThirds(best.rounds).map(t => t.toFixed(1));
console.log(`round thirds: ${thirds.join(' / ')}s (the tail must not undercut the third before it)`);
console.log(`claim: FUN must beat the previous day's, the best policy must stay INTERIOR,` +
  ` and it must not be Harvest spam (median round ${medianRound(best.rounds).toFixed(1)}s` +
  `${spam ? ' -- SPAM' : ''}).`);
// The ratchet. The first run records the baseline; every later run must not
// make the game worse than the day before. The interior-rule flag is a *goal*
// that is reported every day, not a gate -- the point of the daily loop is to
// move it, and a gate would just teach us to special-case the metric.
const state = { fun: +fun.toFixed(4), decisionValue: +decisionValue.toFixed(4),
                falseChoice: +falseChoice.toFixed(3), interior,
                idleSeconds: Math.round(best.maxIdle), idleFactor: +idleFactor.toFixed(3), bestHold: best.hold,
                idleBuys: best.idleBuys,
                bestSeeds: best.seeds, medianSeeds: median.seeds,
                medianRound: +medianRound(best.rounds).toFixed(2) };
const basePath = new URL('./fun-baseline.json', import.meta.url);
// A baseline is a promise about a tree that was pushed. A sweep that edits
// docs/grove in place used to ratchet this file to a build nobody shipped
// (measured 2026-12-08: a germ=2.5 sweep recorded fun 1.533 / 235 seeds over
// the shipped 1.5329 / 231, and the file had to be reverted by hand). So the
// ratchet only moves when docs/grove is clean.
const shippedTree = () => {
  try {
    return execSync('git status --porcelain -- docs/grove', {
      cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }).trim() === '';
  } catch { return false; }
};
const raiseBaseline = () => {
  if (!shippedTree()) {
    console.log(`baseline NOT raised (${base.fun} -> ${state.fun}): docs/grove is dirty; ` +
      `a baseline records a shipped tree`);
    return;
  }
  fs.writeFileSync(basePath, JSON.stringify(state, null, 2) + '\n');
  console.log(`baseline raised ${base.fun} -> ${state.fun}`);
};
const fs = await import('node:fs');
let base = null;
try { base = JSON.parse(fs.readFileSync(basePath, 'utf8')); } catch { /* first run */ }
if (process.argv.includes('--check')) {
  if (!base) {
    fs.writeFileSync(basePath, JSON.stringify(state, null, 2) + '\n');
    console.log('\nno baseline yet: recorded ' + JSON.stringify(state));
    process.exit(0);
  }
  // A ruler change and a game change must never be compared: 2026-12-01 moved
  // `idle` from "nothing affordable was sampled mid-tick" to "nothing
  // affordable and nothing bought", which reads 7 s instead of 53 s on an
  // unchanged tree. A baseline written before that has no `idleBuys` field, so
  // it is refused instead of silently compared against a different definition.
  if (base && !('idleBuys' in base)) {
    console.log(`\nbaseline predates the 2026-12-01 idle ruler (no idleBuys field): re-record it`);
    process.exit(1);
  }
  // Same rule for the 2026-12-13 spam ruler: a baseline recorded under the
  // count gate was measured by a different instrument, so it is refused rather
  // than silently compared (the reading itself is unchanged on this tree).
  if (base && !('medianRound' in base)) {
    console.log(`\nbaseline predates the 2026-12-13 round-length spam ruler (no medianRound field): re-record it`);
    process.exit(1);
  }
  // The rule (and why the ratio may fall while both hauls rise) lives in
  // gate.mjs, where design/gate.test.mjs pins it. The floors it keeps: FUN,
  // the best haul, the median haul (90%), idle, spam, and the ratio itself
  // whenever an absolute haul fell.
  const worse = gateWorse(state, base, { rounds: best.rounds });
  for (const w of worse) console.log('FAIL  ' + w);
  if (worse.length) process.exit(1);
  console.log(`PASS  no worse than yesterday (fun ${base.fun} -> ${state.fun}; ` +
    `decision_value ${base.decisionValue} -> ${state.decisionValue}; ` +
    `interior: ${interior ? 'yes' : 'NO - the best policy is still a rule'})`);
  // A ratchet nobody raises is not a ratchet: shipping a better build without
  // recording it left the baseline 0.09 stale for two days (0.5971 recorded,
  // 0.7033 shipped), so a later regression to 0.70 would have passed. A green
  // check on a clean tree is the ship signal, so it raises the mark too
  // (measured 2026-12-08: the shipped tree read 1.5329 while the file said
  // 1.4785, and a regression to 1.5124 passed).
  if (state.fun > base.fun) raiseBaseline();
}
// A plain run on a clean tree raises the mark as well, so a sweep can be
// re-measured without committing; a dirty tree never writes.
else if (base && state.fun > base.fun) raiseBaseline();
