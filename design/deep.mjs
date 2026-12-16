// The deep end of the Harvest, measured on its own: what a push past the rung
// (task #984: "the ladder past the rung has no new decision") actually pays,
// and whether the depth past the old cap buys anything.
//
// `fun.mjs` compares the hold family by total seeds, which hides *why* the deep
// ones lose: a hold-18 round is a ~1000 s save for one 18-seed Harvest. This
// probe prints each Harvest's haul and the depth it was taken at, and it plays
// the second axis the Hold cannot see -- Graft, which trades a ready Harvest's
// haul for a permanent scion that makes the next rung 40% shallower.
//
//   node design/deep.mjs            # tables + verdict, exit 0
//   node design/deep.mjs --check    # exit 1 unless the deep end is a decision
//
// The falsifier #984 was filed with ("at hold 18-40 the deep policies must not
// all sit at the 40-seed cap") reads TRUE on the tree of its filing, so it
// cannot discriminate; the clauses below fail on that tree and pass only when
// the deep end loops *and* the graft is a trade rather than a free lift.
import { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap,
         rung, harvest, graft, graftDepth, seedGain, canHarvest,
         seedUpgradeCost, SEED_UPGRADES, prestigeAt } from '../docs/grove/game.js';

const SECONDS = Number(process.env.SECONDS || 1200);
const DT = 0.25;
const HOLDS = (process.env.HOLDS || '2,3,4,5,6,8,10,12,15,18,22,26,30,34,38,40').split(',').map(Number);
// The cap *before* pass 25 raised it (40 -> 50): a deepest push above this is
// the depth the raise bought. The raise itself is not the claim here.
const HAUL_CAP = 40;
// The Graft policy: while it has fewer than `scions` scions, graft once the
// push is at least `GRAFT_AT * 2^scions` deep (each scion costs a deeper push);
// after that, take the hold family's haul. Those three numbers are the axis.
const GRAFT_AT = 18;
const SCION_COST = 2;
const SCION_PLANS = [1, 2, 3];

function shop(s) {
  const canBuy = NODES.some(n => available(s, n) && costOf(s, n) <= s.sap)
    || SEED_UPGRADES.some(u => (!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u));
  if (!canBuy) tap(s);
  for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u) && buySeedUpgrade(s, u.id)) {}
  for (let guard = 0; guard < 50; guard++) {
    const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
      .sort((a, b) => costOf(s, b) - costOf(s, a));
    if (!opts.length || !buy(s, opts[0].id)) break;
  }
}

// The first family: hold N = Harvest once the haul is at least N.
function play(hold) {
  const s = newGame();
  let seeds = 0, harvests = 0, lastH = null;
  const hauls = [], depths = [], rounds = [];
  for (let t = 0; t < SECONDS; t += DT) {
    tick(s, DT); shop(s);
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

// The second family: graft up to `plan` scions at a depth that doubles per
// scion, then farm the same hold. `takes` counts seed Harvests; a graft is a
// round too, but it pays no haul, so it is reported apart.
function playGraft(hold, plan) {
  const s = newGame();
  let seeds = 0, takes = 0, grafts = 0, lastH = null;
  const rounds = [], hauls = [];
  for (let t = 0; t < SECONDS; t += DT) {
    tick(s, DT); shop(s);
    if (!canHarvest(s)) continue;
    const depth = graftDepth(s);
    if (s.scions < plan && depth >= GRAFT_AT * Math.pow(SCION_COST, s.scions)) {
      if (graft(s)) { grafts++; if (lastH !== null) rounds.push(+(t - lastH).toFixed(1)); lastH = t; }
    } else if (seedGain(s) >= hold) {
      const g = harvest(s);
      if (g) {
        seeds += g; takes++; hauls.push(g);
        if (lastH !== null) rounds.push(+(t - lastH).toFixed(1));
        lastH = t;
      }
    }
  }
  return { hold, plan, scions: s.scions, seeds: seeds + s.dripSeeds, takes, grafts, hauls, rounds };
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

const graftRows = [];
for (const h of HOLDS.filter(x => x >= 18)) {
  for (const plan of SCION_PLANS) graftRows.push(playGraft(h, plan));
}
const graftDeep = graftRows;
const bestGraft = [...graftDeep].sort((a, b) => b.takes - a.takes || b.seeds - a.seeds)[0];
console.log(`\ngraft family: graft at depth ${GRAFT_AT}x, each further scion needs ${SCION_COST}x the depth`);
console.log('hold  scions  seeds  takes  grafts  med round');
for (const r of graftDeep) {
  const med = r.rounds.length
    ? [...r.rounds].sort((a, b) => a - b)[Math.floor(r.rounds.length / 2)].toFixed(1) : '-';
  console.log(`${String(r.hold).padStart(4)}  ${String(r.plan).padStart(6)}  ${String(r.seeds).padStart(5)}  ` +
    `${String(r.takes).padStart(5)}  ${String(r.grafts).padStart(6)}  ${String(med).padStart(5)}`);
}

// A decision at the deep end means: a deep policy can play the loop (not one
// 20-minute round), the graft is a trade and not a free lift, and depth past
// the old cap pays more than the old cap.
const roundsFloor = 5;
const loopingDeep = graftDeep.filter(r => r.takes >= roundsFloor);
const haulAboveCap = deepest.hauls.length ? Math.max(...deepest.hauls) : 0;
const fails = [];
if (!loopingDeep.length) {
  const most = [...graftDeep].sort((a, b) => b.takes - a.takes)[0];
  fails.push(`no deep policy (hold 18-40) plays ${roundsFloor} Harvests: the deepest end is one long ` +
    `round, not a loop (most: hold ${most.hold} at ${most.takes} takes)`);
}
if (haulAboveCap <= HAUL_CAP) {
  fails.push(`the deepest hold push (hold ${deepest.hold}) pays ${haulAboveCap} seeds, ` +
    `at the old ${HAUL_CAP} cap: depth past it buys nothing`);
}
if (!interior) fails.push(`best hold policy (hold ${best.hold}, ${best.seeds} seeds) is at the edge: a rule, not a decision`);
if (best.seeds < 391) fails.push(`best hold haul ${best.seeds} < 391: the shallow ratchet regressed`);
// The second axis must cost something: if grafting more is simply better than
// the hold family's best, it is a lift wearing a choice's clothes.
if (bestGraft.seeds >= best.seeds) {
  fails.push(`the graft family's best (${bestGraft.seeds} seeds) beats the hold family's best ` +
    `(${best.seeds}): the second axis is a free lift, not a trade`);
}

console.log(`\nbest hold: hold ${best.hold} (${best.seeds} seeds, ${best.harvests} Harvests) ` +
  `[${interior ? 'INTERIOR' : 'EDGE'}]`);
console.log(`deepest hold push: hold ${deepest.hold} pays ${haulAboveCap} seeds at a ${deepest.hauls.length}-Harvest loop`);
console.log(`best graft: hold ${bestGraft.hold}, ${bestGraft.scions} scions, ${bestGraft.seeds} seeds, ` +
  `${bestGraft.takes} takes + ${bestGraft.grafts} grafts`);
if (!fails.length) {
  console.log('VERDICT the deep end is a decision: a deep policy loops, the graft pays rounds for seeds, ' +
    'and depth past the old cap pays');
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
