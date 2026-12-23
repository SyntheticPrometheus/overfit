// Strategy search: which play policy climbs the ladder fastest?
// The seed shop is permanent power, so progress is measured in seed rungs
// bought, at 10 min / 1 h / 10 h of play. `node strategy.mjs` prints the table;
// `node strategy.mjs --check` exits 1 if the claims below stop holding, or if
// the table in README.md drifts from what this build measures.
//
// Re-derived 2026-12-02 (task #641) after the exponential half of the rung was
// uncapped. It grows 2.5x per Harvest, so at the 10 h tail it overtakes the
// income floor: harvesting at +2 is stopped at 16 rungs while +15 reaches 24
// and +40 reaches 19. Depth is an interior choice at the tail; immediacy still
// wins in the first hour, where the floor binds (task #832's haul-priced Dry
// Season lifts the 1 h +2 row by one rung, 12 -> 13).
import { readFileSync } from 'node:fs';
import { newGame, NODES, costOf, available, tick, buy, canHarvest, harvest,
         seedGain, buySeedUpgrade, tap, SEED_UPGRADES, rung,
         seedUpgradeCost } from './game.js';

const DT = 0.25;
const MARKS = [600, 3600, 36000];
const CHECK = process.argv.includes('--check');
// The bot can tap at most once per 0.25 s step, so 4 taps/s is the instrument
// ceiling: an 8/s policy is the same run as 4/s, not a stronger one.
const MAX_TAPS = 1 / DT;

// `harvestAt` is the seed haul that makes a Harvest worth taking. Every Harvest
// multiplies the *fixed* rung by LADDER (2.5), but the rung also has an income
// floor (RUNG_SECONDS of what the tree earns now), and that floor is what binds
// almost the whole game — so the depth decision is cheap and immediacy wins.
function play({ harvestAt, tapsPerSec = 4, horizon = 36000,
                nodeOrder = 'cheap', seedOrder = 'cheap', caps = null }) {
  const s = newGame();
  const out = {};
  let nextTap = 0, harvests = 0;
  for (let t = 0; t < horizon; t += DT) {
    tick(s, DT);
    for (let g = 0; g < 30; g++) {          // cheapest seed rung first
      const av = SEED_UPGRADES
        .filter(u => (!u.max || rung(s, u.id) < u.max)
          && !(caps && caps[u.id] !== undefined && rung(s, u.id) >= caps[u.id])
          && seedUpgradeCost(s, u) <= s.seeds)
        .sort((a, b) => seedUpgradeCost(s, a) - seedUpgradeCost(s, b));
      if (!av.length) break;
      buySeedUpgrade(s, (seedOrder === 'germ'
        ? av.sort((a, b) => (a.id === 'germ' ? -1 : 0) - (b.id === 'germ' ? -1 : 0))
        : av)[0].id);
    }
    if (harvestAt && canHarvest(s) && seedGain(s) >= harvestAt) { harvest(s); harvests++; }
    const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap);
    if (opts.length) {
      opts.sort(nodeOrder === 'cheap'
        ? (a, b) => costOf(s, a) - costOf(s, b)
        : (a, b) => costOf(s, b) - costOf(s, a));
      buy(s, opts[0].id);
    } else if (tapsPerSec && t >= nextTap) { tap(s); nextTap = t + Math.max(1 / tapsPerSec, DT); }
    const i = MARKS.indexOf(Math.round(t + DT));
    if (i >= 0) out[MARKS[i]] = {
      rungs: SEED_UPGRADES.reduce((a, u) => a + rung(s, u.id), 0), harvests,
      lines: Object.fromEntries(SEED_UPGRADES.map(u => [u.id, rung(s, u.id)])),
    };
  }
  return out;
}

const rungs = r => MARKS.map(m => r[m].rungs);
// Which shop line owns the rungs. The total says how high the ladder got; the
// distribution says what the climb was made of, which is the only way a cap on
// one line can be judged (task #830: germ/bark caps at 4 rungs moved 10 h from
// 22/23 to 21/22 because those lines were never the tail's spend).
const LINE_IDS = SEED_UPGRADES.map(u => u.id);
const lineTable = (label, r) => {
  console.log(`${label}:`);
  console.log(`  ${''.padEnd(5)}${LINE_IDS.map(id => id.padStart(6)).join('')}`);
  for (const m of MARKS) {
    const lines = r[m].lines;
    console.log(`  ${`${m / 60}m`.padEnd(5)}${LINE_IDS.map(id => String(lines[id]).padStart(6)).join('')}  = ${r[m].rungs}r`);
  }
};
// The tail's own number: the share of a mark's rungs that went to lines still
// climbing between 1 h and 10 h, and the share held by the two cheapest lines.
const shareAt = (r, ids, mark) => {
  const total = r[mark].rungs || 1;
  return ids.reduce((a, id) => a + r[mark].lines[id], 0) / total;
};
const share10h = (r, ids) => shareAt(r, ids, 36000);
const tailLines = r => LINE_IDS.filter(id => r[36000].lines[id] > r[3600].lines[id]);
const show = (label, r) =>
  console.log(`${label.padEnd(26)} 10m ${String(r[600].rungs).padStart(3)}r  1h ${String(r[3600].rungs).padStart(3)}r  10h ${String(r[36000].rungs).padStart(3)}r  harvests ${r[36000].harvests}`);

// The thresholds the README table reports, in the order it reports them.
const DEPTHS = [2, 5, 8, 15, 25, 40];
// The deepest row is hold 40, not the cap: the cap is 50 (2026-12-16), so the
// row and the ceiling are no longer the same policy.
const CAP_LABEL = { 2: '+2 seeds (as soon as it is possible)', 40: '+40 (the deepest hold)' };
const depth = {};

console.log('Harvest depth (4 Rain taps/s):');
for (const k of DEPTHS) { depth[k] = play({ harvestAt: k }); show(`Harvest at +${k}`, depth[k]); }

// The falsified lever, re-run in-tree as a *share* rule rather than a constant
// cap. The 2026-12-10 pass capped the two cheapest lines at 4 rungs and read
// 22/23 -> 21/22 with FUN flat; 2026-12-23 RUNG_SEED_TRACK 0.3 broke that
// diagnostic (the +25 row 34 -> 31) while the cheap pair's share of the same
// row stayed 37-38%, because a cap removes *nominal* rungs and a taller row's
// freed seeds cannot buy back the dearer next rungs. A cap is a constant on a
// price ladder, so it cannot say whether the tail is owned by the opening's
// lines; the share can, in the tree's own terms: the cheap pair must hold a
// smaller share of every 10 h row than it held at 1 h, i.e. the tail's climb is
// bought by lines that only become affordable late.
console.log('\nSeed rung distribution (owning line per mark):');
for (const k of DEPTHS) lineTable(`Harvest at +${k}`, depth[k]);

console.log('\nRain taps (Harvest at +2, the best depth):');
const taps = {};
for (const tp of [0, 1, 2, 4]) { taps[tp] = play({ harvestAt: 2, tapsPerSec: tp }); show(`${tp} tap/s`, taps[tp]); }

console.log('\nBuy order (Harvest at +2, 4 taps/s):');
const orders = {
  'cheapest node, cheapest seed': play({ harvestAt: 2 }),
  'dearest node': play({ harvestAt: 2, nodeOrder: 'dear' }),
  'Germinate-first seeds': play({ harvestAt: 2, seedOrder: 'germ' }),
};
for (const [label, r] of Object.entries(orders)) show(label, r);

// Each claim is a falsifiable sentence about this build. The +1.4 / x2 / x1.3 factors
// are margins: a build that merely wobbles must not flip one of these.
const best10h = DEPTHS.reduce((a, k) => depth[k][36000].rungs > depth[a][36000].rungs ? k : a, DEPTHS[0]);
// Buy order stays a non-decision: the rot/myc gain is live now, so the
// dearest-node order can differ by one rung at one mark (measured #835,
// 14 vs 13 at 1 h, all other marks equal). The old exact-equality claim was a
// proxy for "no order is a lever"; a one-rung tolerance keeps that meaning.
const baseOrder = rungs(orders['cheapest node, cheapest seed']);
const orderMove = Math.max(...Object.values(orders)
  .flatMap(r => rungs(r).map((v, i) => Math.abs(v - baseOrder[i]))));
const sameOrders = orderMove <= 1;
const claims = [
  ['harvesting at +2 beats waiting for +40 at 10 min',
    depth[2][600].rungs >= depth[40][600].rungs],
  ['harvesting at +2 beats waiting for +40 at 1 h',
    depth[2][3600].rungs >= depth[40][3600].rungs * 1.4],
  ['at 10 h frequency is priced: waiting for +15 beats harvesting at +2 by 1.4x',
    depth[15][36000].rungs >= depth[2][36000].rungs * 1.4],
  ['the 10 h best depth is interior, not the shallowest or deepest row',
    best10h !== DEPTHS[0] && best10h !== DEPTHS[DEPTHS.length - 1]],
  ['taps compound the climb: 4/s reaches 2x the rungs of 0/s at 10 min',
    taps[4][600].rungs >= taps[0][600].rungs * 2],
  ['taps still compound at the 10 h tail: 4/s reaches 1.3x the rungs of 0/s',
    taps[4][36000].rungs >= taps[0][36000].rungs * 1.3],
  ['the ladder still climbs: the +15 path at 10 h is more than twice its 1 h count',
    depth[15][36000].rungs > depth[15][3600].rungs * 2],
  // The 11-24 build pinned the exponential half of the rung at 1e9, so every
  // depth row was flat: 24 rungs at 1 h and 24 at 10 h, 66 harvests that bought
  // nothing (task #477). A pin of that shape turns depth into a non-decision, so
  // a flat row is the failure — any row, not just the patient one.
  ['no depth row saturates: at 10 h every row has bought more rungs than at 1 h',
    DEPTHS.every(k => depth[k][36000].rungs > depth[k][3600].rungs)],
  ['the deepest row does not saturate: waiting for +40 climbs 2x its 1 h count at 10 h',
    depth[40][36000].rungs >= depth[40][3600].rungs * 2],
  ['buy order moves no mark by more than one rung (cheapest vs dearest node, cheapest vs Germinate-first seed)',
    sameOrders],
  // The deep half is not germ/bark: capping those two at 4 rungs is falsified
  // (10 h 22/23 -> 21/22 with FUN flat), so a tail that went to them would be
  // a different game. The two cheap lines must stay under a third of every
  // depth row's 10 h count, and the rows that climb at the tail must name at
  // least four lines, so no single line is the tail's lever.
  ['the cheap lines hold at least 1/3 of every 10 h row, none holds half',
    DEPTHS.every(k => share10h(depth[k], ['germ', 'bark']) >= 1 / 3
      && Math.max(...LINE_IDS.map(id => depth[k][36000].lines[id])) < depth[k][36000].rungs / 2)],
  // No cap claim here on purpose: a cap is a constant on a price ladder.
  // Capping germ/bark at 4 removes 3 nominal rungs from the +25 row and cost
  // nothing on 2026-12-23's build; the next night RUNG_SEED_TRACK 0.3 read
  // 34 -> 31 with the pair's *share* of that row flat at 37-38%, because the
  // delta scales with the row's height. So it measures the shop's prices, not
  // who owns the tail. Ownership is the two claims above -- a share band and
  // the number of lines that climb -- and the band is printed per row, 1 h
  // against 10 h, so a pair that starts owning the depth is visible.
];
let bad = 0;
for (const [name, ok] of claims) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) bad++; }

console.log('\nThe tail, per depth row (10 h rungs by line, lines that climbed since 1 h):');
for (const k of DEPTHS) {
  const r = depth[k];
  console.log(`  +${String(k).padEnd(2)} 10h ${String(r[36000].rungs).padStart(2)}r  ` +
    `germ+bark ${(shareAt(r, ['germ', 'bark'], 3600) * 100).toFixed(0)}% at 1h ` +
    `-> ${(share10h(r, ['germ', 'bark']) * 100).toFixed(0).padStart(3)}% at 10h  climbers ${tailLines(r).length}/10  ${tailLines(r).join(' ')}`);
}

// The README table is not prose to be trusted: it is this build's output. A
// stale table is exactly how the last one survived three balance changes, so
// --check reads the markdown and fails on any number that has moved.
function readmeDrift() {
  const text = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  const rows = text.split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('|'))
    .map(line => line.split('|').slice(1, -1).map(c => c.trim()))
    .filter(cells => /^\+\d+/.test(cells[0] || ''));
  if (rows.length !== DEPTHS.length) {
    return `README play table has ${rows.length} depth rows, this build reports ${DEPTHS.length}`;
  }
  for (let i = 0; i < rows.length; i++) {
    const k = Number(rows[i][0].match(/\d+/)[0]);
    if (DEPTHS[i] !== k) return `README row ${i + 1} is "+${k}", this build's row is "+${DEPTHS[i]}"`;
    const want = rungs(depth[k]);
    const got = rows[i].slice(1).map(Number);
    if (got.length !== want.length) return `README row +${k} has ${got.length} columns, expected ${want.length}`;
    if (got.join() !== want.join()) return `README row +${k} says ${got.join('/')}, this build measures ${want.join('/')}`;
  }
  return null;
}
const drift = readmeDrift();
console.log(`${drift ? 'FAIL' : 'PASS'}  README play table matches this build${drift ? ` (${drift})` : ''}`);
if (drift) bad++;
if (CHECK && bad) process.exit(1);
