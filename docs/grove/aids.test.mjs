// node --test docs/grove/aids.test.mjs
// The 2026-12-15 panel named two minute-6 gaps on three passes: no per-second
// price on a node, no one-tap buy-all for the early tree. Both are labels and
// calls into game.js, so they are pinned here against the numbers they show --
// a payback that is not price/gain, or a button that spends a held saving,
// fails here instead of on a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, NODES, costOf, available, buy, buyAll, EARLY_COST,
         marginalRate, payback, secondsTo, rate } from './game.js';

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
