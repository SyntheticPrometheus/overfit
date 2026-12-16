// The deep end of the hold family, measured on its own: what a push past the
// rung (task #984: "the ladder past the rung has no new decision") actually
// pays, and whether the depth past the cap buys anything.
//
// `fun.mjs` compares policies by their total seeds, which hides *why* the deep
// ones lose: the haul is capped at 40, so a 20-minute round pays 40 once while
// the shallow cycle pays 6 sixty-two times. This probe prints each Harvest's
// haul and the depth it was taken at, so the plateau is visible as a number
// rather than argued about.
//
//   node design/deep.mjs            # table + verdict, exit 0
//   node design/deep.mjs --check    # exit 1 unless the deep end is a decision
//
// The falsifier #984 was filed with ("at hold 18-40 the deep policies must not
// all sit at the 40-seed cap") reads TRUE on the tree of its filing — holds
// 18-40 read 37/22/26/62/39/39/40 seeds and only the last one is at the cap —
// so it cannot discriminate (the same defect as #960's falsifier, log
// 2026-12-15). The clauses below are the same claim in a form that fails today:
// a deep policy that never makes five rounds, and a deepest push whose haul
// never exceeds the cap, are both "no decision past the rung".
import { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap,
         rung, harvest, seedGain, canHarvest, seedUpgradeCost, SEED_UPGRADES,
         prestigeAt } from '../docs/grove/game.js';

const SECONDS = Number(process.env.SECONDS || 1200);
const DT = 0.25;
// The whole family fun.mjs plays, so `best` and `interior` are the same answers
// here as there; only the deep half is printed.
const HOLDS = (process.env.HOLDS || '2,3,4,5,6,8,10,12,15,18,22,26,30,34,38,40').split(',').map(Number);
const HAUL_CAP = 40;   // seedGain's floor cap; a haul that reads it bought no depth

// The same policy fun.mjs plays (hold N = Harvest once the haul is at least N),
// recorded per Harvest instead of summed.
function play(hold) {
  const s = newGame();
  let seeds = 0, harvests = 0, lastH = null;
  const hauls = [], depths = [], rounds = [];
  for (let t = 0; t < SECONDS; t += DT) {
    tick(s, DT);
    const canBuy = NODES.some(n => available(s, n) && costOf(s, n) <= s.sap)
      || SEED_UPGRADES.some(u => (!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u));
    if (!canBuy) tap(s);
    for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u) && buySeedUpgrade(s, u.id)) {}
    for (let guard = 0; guard < 50; guard++) {
      const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
        .sort((a, b) => costOf(s, b) - costOf(s, a));
      if (!opts.length || !buy(s, opts[0].id)) break;
    }
    if (canHarvest(s) && seedGain(s) >= hold) {
      const depth = s.totalSap / prestigeAt(s);
      const g = harvest(s);
      if (g) {
        seeds += g; harvests++; hauls.push(g); depths.push(depth);
        if (lastH !== null) rounds.push(+(t - lastH).toFixed(1));
        lastH = t;
      }
    }
  }
  return { hold, seeds: seeds + s.dripSeeds, harvests, hauls, depths, rounds };
}

const rows = HOLDS.map(play);
const deep = rows.filter(r => r.hold >= 18 && r.hold <= 40);
const best = [...rows].sort((a, b) => b.seeds - a.seeds)[0];
const interior = best.hold > Math.min(...HOLDS) && best.hold < Math.max(...HOLDS);
const deepest = deep[deep.length - 1];

console.log(`deep end of the hold family, ${SECONDS}s window\n`);
console.log('hold  seeds  harvests  hauls (per Harvest, in order)              depths');
for (const r of deep) {
  console.log(`${String(r.hold).padStart(4)}  ${String(r.seeds).padStart(5)}  ${String(r.harvests).padStart(8)}  ` +
    `[${r.hauls.join(',')}]`.padEnd(40) + `[${r.depths.map(d => d.toFixed(0)).join(',')}]`);
}

// A decision at the deep end means: a deep policy can play the loop (not one
// 20-minute round), and pushing deeper than the cap pays more than the cap.
const roundsFloor = 5;
const loopingDeep = deep.filter(r => r.harvests >= roundsFloor);
const haulAboveCap = deepest.hauls.length ? Math.max(...deepest.hauls) : 0;
const fails = [];
if (!loopingDeep.length) {
  const most = [...deep].sort((a, b) => b.harvests - a.harvests)[0];
  fails.push(`no deep policy (hold 18-40) plays ${roundsFloor} Harvests: the deepest end of the ` +
    `family is one long round, not a loop (most: hold ${most.hold} at ${most.harvests} rounds)`);
}
if (haulAboveCap <= HAUL_CAP) {
  fails.push(`the deepest push (hold ${deepest.hold}) pays ${haulAboveCap} seeds, ` +
    `at the ${HAUL_CAP} cap: depth past the cap buys nothing`);
}
if (!interior) fails.push(`best policy (hold ${best.hold}, ${best.seeds} seeds) is at the edge: a rule, not a decision`);
if (best.seeds < 391) fails.push(`best haul ${best.seeds} < 391: the shallow ratchet regressed`);

console.log(`\nbest: hold ${best.hold} (${best.seeds} seeds, ${best.harvests} Harvests) ` +
  `[${interior ? 'INTERIOR' : 'EDGE'}]`);
console.log(`deepest: hold ${deepest.hold} pays ${haulAboveCap} seeds at a ${deepest.hauls.length}-Harvest loop`);
if (!fails.length) {
  console.log('VERDICT the deep end is a decision: a deep policy loops and depth past the cap pays');
  process.exit(0);
}
if (!process.argv.includes('--check')) {
  console.log('\nVERDICT no decision past the rung:');
  for (const f of fails) console.log('  - ' + f);
  process.exit(0);
}
console.log('\nFAIL');
for (const f of fails) console.log('  - ' + f);
process.exit(1);
