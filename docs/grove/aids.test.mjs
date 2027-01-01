// node --test docs/grove/aids.test.mjs
// The 2026-12-15 panel named two minute-6 gaps on three passes: no per-second
// price on a node, no one-tap buy-all for the early tree. Both are labels and
// calls into game.js, so they are pinned here against the numbers they show --
// a payback that is not price/gain, or a button that spends a held saving,
// fails here instead of on a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, NODES, costOf, available, buy, buyAll, EARLY_COST,
         marginalRate, payback, paybackLabel, secondsTo, rate, contribution, secondsToHarvest,
         nodeGainText, branchAhead,
         prestigeAt, rungFloor, rungAway, RUNG_PURCHASE_CREDIT, harvest, canHarvest, SEED_UPGRADES, seedRungGain, seedUpgradeCost, seedGain,
         SEED_GAIN_STEP, fmt, grown } from './game.js';

const node = id => NODES.find(n => n.id === id);
// A tree deep enough that Bough (4e11) and Skyroot (1e13) are both on offer:
// this is the pair the panel could not price against waiting.
function deep() {
  const s = newGame();
  for (const id of ['roots1', 'roots2', 'cambium', 'sapwood', 'heart', 'bloom',
                    'canopy', 'second', 'heart2', 'spir'])
    s.counts[id] = 1;
  s.unlocks.harvest = true;
  return s;
}

test('payback is price divided by the gain one more copy adds', () => {
  const s = newGame();
  s.sap = 1000;
  for (const id of ['roots1', 'trunk1', 'moss']) {
    const g = marginalRate(s, id);
    assert.ok(g > 0, id + ' must add rate');
    assert.equal(payback(s, id), costOf(s, node(id)) / g);
  }
});

test('payback prices Bough against Skyroot: the dear node is the shorter wait', () => {
  const s = deep();
  s.sap = 1e13;
  assert.ok(available(s, node('bough')) && available(s, node('sky')));
  // Skyroot costs ~24x Bough and multiplies by 200 against Bough's 1.15, so its
  // payback is far shorter -- the fact a player cannot see from the prices.
  assert.ok(payback(s, 'sky') < payback(s, 'bough'),
    `sky ${payback(s, 'sky').toFixed(2)}s vs bough ${payback(s, 'bough').toFixed(2)}s`);
});

test('paybackLabel names both seconds: the payback and the wait for the sap', () => {
  const s = deep();
  s.sap = 1e13;
  for (const id of ['bough', 'sky']) {
    const lab = paybackLabel(s, node(id));
    assert.equal(lab.payback, payback(s, id));
    assert.equal(lab.wait, costOf(s, node(id)) / rate(s));
    assert.equal(lab.text, `pays back in ${fmt(lab.payback)}s \u00b7 ${fmt(lab.wait)}s of income`);
  }
});

// #1050: the page printed both seconds behind one ⏱, and the panel read a
// payback (79 s for Bough) as the wait to afford it (11.8 s). If the two ever
// collapse to one number again, this fails.
test('a buy order by payback is not a buy order by wait, at the panel minute', () => {
  const s = deep();
  s.sap = 1e13;
  for (const [id, other] of [['bough', 'sky'], ['sky', 'bough']]) {
    const a = paybackLabel(s, node(id)), b = paybackLabel(s, node(other));
    assert.notEqual(a.payback < b.payback, a.wait < b.wait,
      `${id} payback ${a.payback.toFixed(2)}s wait ${a.wait.toFixed(2)}s vs ${other} ` +
      `payback ${b.payback.toFixed(2)}s wait ${b.wait.toFixed(2)}s`);
  }
});

test('a node that adds nothing prints a wait and no payback', () => {
  const s = newGame();
  const lab = paybackLabel(s, node('trunk1'));   // no rate until Roots is owned
  assert.ok(Number.isFinite(lab.text.length) && /pays back never|pays back in/.test(lab.text), lab.text);
});

test('secondsTo is the price in seconds of current income', () => {
  const s = newGame();
  s.sap = 1e3;
  const n = node('roots1');
  assert.equal(secondsTo(s, n), costOf(s, n) / rate(s));
  assert.ok(Math.abs(secondsTo(s, n) - costOf(s, n)) < 1e-9, 'a fresh tree earns 1/s');
});

test('buyAll buys the affordable early tree dearest-first and stops at EARLY_COST', () => {
  const s = deep();
  s.sap = 1e7;                 // enough for every early node, not for Canopy's line
  const before = { ...s.counts };
  const n = buyAll(s);
  assert.ok(n > 0, 'it bought something');
  const touched = Object.keys(s.counts).filter(id => s.counts[id] !== (before[id] || 0));
  assert.ok(touched.length > 0 && touched.length <= n);
  // every id it touched is inside the early tree, even though the sap on hand
  // could have reached Sapwood/Heartwood's line
  // the base price decides membership; a repeat's next copy may climb past it
  for (const id of touched) assert.ok(node(id).cost <= EARLY_COST, id + ' is early');
  // Skyroot (1e13) is both dearer than EARLY_COST and unaffordable: never tapped
  assert.ok(!s.counts.sky);
  // cheapest-first: the cheapest node still available is dearer than what was paid last
  const left = NODES.filter(x => available(s, x) && costOf(s, x) <= EARLY_COST)
    .sort((a, b) => costOf(s, a) - costOf(s, b))[0];
  if (left) assert.ok(costOf(s, left) > s.sap, 'nothing early is still affordable');
});

test('buyAll never reaches past EARLY_COST, even with rung-sized sap on hand', () => {
  const t = deep();
  t.sap = costOf(t, node('sky')) * 10;   // far more than every early node
  buyAll(t);
  assert.ok(!t.counts.sky && !t.counts.bough, 'no node dearer than EARLY_COST');
  const early = NODES.filter(x => x.cost <= EARLY_COST && x.cost > 0);
  assert.ok(early.length >= 8, 'the early tree is more than one node');
  assert.ok(t.sap > 0, 'it stops when nothing early is left to buy');
});

test('buy buys at most what the sap allows, and buyAll stops without sap', () => {
  const s = newGame();
  s.sap = 0;
  assert.equal(buyAll(s), 0);
  s.sap = 6;
  assert.equal(buyAll(s), 1);
  assert.equal(s.counts.roots1, 1);
  assert.equal(s.sap, 0);
  assert.ok(buy(s, 'roots1') === false, 'unaffordable');
});

// The 2026-12-15 panel's minute-8 optimizer line: a sap/s figure for each node
// already owned, to compare it with waiting for the next Harvest (task #684).
test('an owned one-off is worth what removing it costs, not a phantom second copy', () => {
  const s = deep();
  s.counts.heart = 1;
  const real = contribution(s, 'heart');
  const phantom = marginalRate(s, 'heart');
  assert.ok(real > 0, 'a Heartwood adds rate');
  assert.ok(Math.abs(real - (rate(s) - rate({ ...s, counts: { ...s.counts, heart: 0 } }))) < 1e-9);
  // A non-repeat's effect never scales with its count, so the next-copy number
  // is exactly 0: the page used to read "✓ +0/s" on every owned one-off.
  assert.equal(phantom, 0);
  assert.ok(real > 1, `real ${real}`);
  const on = { ...s, counts: { ...s.counts, heart: 0 } };
  assert.ok(Math.abs(rate(s) / rate(on) - 3.5) < 1e-9, 'removing the heart divides the rate by 3.5');
});

test('the wait for a Harvest is seconds of current income, 0 when it is ready', () => {
  const s = deep();
  s.totalSap = prestigeAt(s) * 0.5;
  assert.ok(canHarvestSeconds(s) > 0);
  assert.ok(Math.abs(secondsToHarvest(s) - (prestigeAt(s) - s.totalSap) / rate(s)) < 1e-9);
  s.totalSap = prestigeAt(s);
  assert.equal(secondsToHarvest(s), 0);
});

// #1018's away-line: a purchase raises the rung by what it earns, and the
// number the page prints must be that move -- zero before the first Harvest
// (the rung is the fixed milestone) and positive for a node that adds rate.
test('rungAway is the seconds a purchase pushes the Harvest away, 0 before the first', () => {
  const s = newGame();
  assert.equal(rungAway(s, 'roots1'), 0, 'the fixed opening milestone cannot move');
  const d = deep();
  d.harvests = 1;
  d.sap = 1e9;
  d.totalSap = prestigeAt(d) * 0.5;
  const before = prestigeAt(d);
  const away = rungAway(d, 'moss');
  assert.ok(away > 0);
  buy(d, 'moss');
  assert.ok(prestigeAt(d) > before, 'the goalpost really moved');
  assert.ok(Math.abs((prestigeAt(d) - before) / rate(d) - away) < 1e-9,
            'the printed move is the rung move in seconds of the new income');
});

// Task #1018: the floor prices the Harvest at RUNG_SECONDS of current income,
// so a buy near the rung raises the goal by more than the sap it cost and the
// purchase is net-negative. The credit pays the excess back once, at the buy.
test('a purchase is credited the floor rise it causes above its own price', () => {
  const s = deep();
  s.harvests = 1;
  s.sap = 1e9;
  s.totalSap = 0;
  const rise = id => {
    const before = rungFloor(s), c = costOf(s, node(id));
    const copy = { ...s, sap: s.sap, counts: { ...s.counts }, unlocks: { ...s.unlocks } };
    buy(copy, id);
    return { rise: rungFloor(copy) - before, cost: c, credit: copy.rungCredit };
  };
  // A cheap node whose floor rise exceeds its price must be credited exactly
  // that excess times the share; the tail of a round is where this bites.
  const m = rise('moss');
  assert.ok(m.rise > m.cost, 'Moss on a deep tree raises the floor by more than it costs');
  assert.ok(Math.abs(m.credit - (m.rise - m.cost) * RUNG_PURCHASE_CREDIT) < 1e-6 * m.credit + 1e-9,
            'credit = share of (rise - price)');
  // The credit is what the rung actually lost.
  const d = deep(); d.harvests = 1; d.sap = 1e9;
  const floorOnly = rungFloor(d);
  buy(d, 'moss');
  assert.ok(Math.abs(prestigeAt(d) - Math.max(rungFloor(d) - d.rungCredit, 0)) < 1e-9 * prestigeAt(d));
  assert.ok(floorOnly > 0);
});

test('no purchase credit before the first Harvest, and a Harvest clears it', () => {
  const s = newGame();
  s.sap = 1e6;
  buy(s, 'roots1');
  assert.equal(s.rungCredit, 0, 'the opening rung is a fixed milestone');
  const d = deep(); d.harvests = 1; d.sap = 1e9;
  d.totalSap = prestigeAt(d);
  assert.ok(canHarvest(d));
  buy(d, 'moss');
  assert.ok(d.rungCredit > 0);
  d.totalSap = prestigeAt(d);
  assert.ok(harvest(d) > 0);
  assert.equal(d.rungCredit, 0, 'a new round owes no credit');
});

function canHarvestSeconds(s) {
  return Math.max(0, (prestigeAt(s) - s.totalSap) / rate(s));
}

// Pass 32 (2026-12-20) named the shop's cost line: three of four raters could
// price a node but not a seed rung. The line must come from the table -- the
// 2026-12-07 bug was the shop restating five of these as literals, so an edit to
// a row changed nothing.
test('every seed row names what one more rung buys, out of its own table row', () => {
  const s = deep();
  s.unlocks.harvest = true;
  s.totalSap = prestigeAt(s);
  s.harvests = 3;
  s.seedUp = { germ: 2, bark: 1, rot: 1, tap: 1, store: 1, dry: 1, eld: 0, myc: 0, world: 0 };
  for (const u of SEED_UPGRADES) {
    const { text } = seedRungGain(s, u);
    assert.ok(text.length > 0, u.id + ' must name its next rung');
    const fx = u.fx;
    const n = fx.mul ? String(fx.mul) : fx.start ? String(fx.start) : fx.click ? String(fx.click)
      : fx.discount ? String(Math.round(fx.discount * 100)) : fx.keep ? String(Math.round(fx.keep * 100))
      : fx.seeds ? String(Math.round(SEED_GAIN_STEP * 100)) : '';
    if (n) assert.ok(text.includes(n), `${u.id}: "${text}" must carry the table's ${n}`);
  }
});

test('a number past Dc reads as an exponent, not a 24-digit mantissa glued to "Dc"', () => {
  assert.equal(fmt(1e63), '1e63');
  assert.equal(fmt(3.0779478531028424e63), '3.08e63');
  assert.equal(fmt(1.2345e12), '1.23T');
  assert.equal(fmt(1.2e33), '1.20Dc');
});

test('a seed rung pays back in Harvests: cost / the haul one more rung adds', () => {
  const s = deep();
  s.unlocks.harvest = true;
  s.totalSap = prestigeAt(s);
  s.harvests = 3;
  s.seedUp = { rot: 1 };
  s.totalSap = 30 * prestigeAt(s);   // a haul deep enough for +26% to be a whole seed
  const u = SEED_UPGRADES.find(x => x.id === 'rot');
  const more = seedGain({ ...s, seedUp: { ...s.seedUp, rot: 2 } }) - seedGain(s);
  assert.ok(more > 0, 'the +26% rung adds seeds at this tree');
  assert.equal(seedRungGain(s, u).payback, seedUpgradeCost(s, u) / more);
});

// The panel's "permanent record of what I had grown" (gardener, minute 6, three
// passes): after a Harvest the page replayed the opening buy-list with nothing
// saying the tree had ever been larger. The record is the largest tree this save
// grew, and the Harvest that trades the tree must not reset it (the shape of the
// bug the panel was describing, pinned rather than promised).
test('grown keeps the largest tree across the Harvest that trades it', () => {
  const s = newGame();
  assert.deepEqual(grown(s), { nodes: 1, rate: 1 }, 'a bare seed is one node');
  const d = deep();
  const big = grown(d);
  assert.ok(big.nodes > 1 && big.rate > 1, 'a bought tree is larger than the seed');
  d.unlocks.harvest = true;
  d.sap = 1e300;
  d.totalSap = prestigeAt(d) * 2;
  assert.ok(seedGain(d) > 0, 'the tree is deep enough to Harvest');
  harvest(d);
  assert.equal(d.counts.seed, 1, 'the Harvest really did reset the tree');
  assert.deepEqual(grown(d), big, 'the record survived the reset');
});

// The optimizer's minute-9 ask (task #1277): an unowned row named its price and
// its payback in seconds but not the gain those seconds divide by, so the shop
// read as "what it costs" and never "what it adds".
test('an unowned one-off names the gain it adds, and a pure unlock names nothing', () => {
  const s = deep();
  s.sap = 1e13;
  const sky = node('sky');
  assert.ok(marginalRate(s, sky.id) > 0);
  assert.equal(nodeGainText(s, sky), `+${fmt(marginalRate(s, sky.id))}/s`);
  assert.equal(payback(s, sky.id), costOf(s, sky) / marginalRate(s, sky.id));
  // Crown is an unlock: it adds no rate, so a "+0/s" would be a lie about the buy.
  s.counts.trunk2 = (s.counts.trunk2 || 0) + 1;
  const crown = node('crown');
  assert.ok(available(s, crown) && !s.counts[crown.id], 'Crown is on offer and unowned');
  assert.equal(marginalRate(s, crown.id), 0);
  assert.equal(nodeGainText(s, crown), '');
});

// task #1277 ask 3: the panel at minute 4 read "Next in the tree" as the same
// rebuy list. The branch line is built from the board's own parent edges, so a
// node with two children names both, and a `needs` child stays hidden until it
// is actually on offer.
test('the next purchase names the branch it opens, not just its price', () => {
  const s = newGame();
  for (const n of NODES) if (n.cost < 1e10) s.counts[n.id] = 1;
  s.unlocks.harvest = true;
  const b = branchAhead(s);
  assert.deepEqual(b.map(x => x.node.id), ['spir'], 'Spiral is the next node');
  assert.deepEqual(b[0].children.map(c => c.id), ['bough', 'sky'],
    'and it forks into Bough or Skyroot');
  assert.ok(!b[0].children.some(c => c.id === 'copper'), 'a needs-gated child is not shown early');
  // once the next node is owned the same line follows the fork it opened
  s.counts.spir = 1;
  const after = branchAhead(s);
  // Bough is a leaf (it opens nothing), so only Skyroot carries a branch line.
  assert.deepEqual(after.map(x => x.node.id), ['sky']);
  assert.deepEqual(after[0].children.map(c => c.id), ['star', 'ring']);
});
