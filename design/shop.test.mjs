// node --test design/shop.test.mjs
// Pins the shop table to the code that reads it. The five seed functions used
// to restate the table's numbers as literals, so editing a row was a no-op
// (measured 2026-12-07: bark 0.15 -> 0.35 left FUN at 1.533 and both hauls at
// 231 / 48). Each test below derives its expectation from the row, so a row
// that the code ignores fails here instead of in a balance sweep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, SEED_UPGRADES, buySeedUpgrade, prestigeAt, harvest, seedGain,
         seedRateMul, seedGainMul, seedDiscount, seedKeep, seedKeepFor,
         seedClick } from '../docs/grove/game.js';

const fx = id => SEED_UPGRADES.find(u => u.id === id).fx;
const withRungs = (...ids) => {
  const s = newGame();
  s.seeds = 1e9;
  for (const id of ids) assert.ok(buySeedUpgrade(s, id), id);
  return s;
};

test('a rate row moves the rate by its own advertised step', () => {
  assert.equal(seedRateMul(withRungs('germ')), 1 + fx('germ').start);
  assert.equal(seedRateMul(withRungs('store')), 1 + fx('store').mul);
  assert.equal(seedRateMul(withRungs('eld')), 1 + fx('eld').mul);
  assert.equal(seedRateMul(withRungs('world')), 1 + fx('world').mul);
});

test('a haul row moves the haul by its own advertised step', () => {
  assert.equal(seedGainMul(withRungs('rot')), 1 + fx('rot').seeds);
  assert.equal(seedGainMul(withRungs('myc')), 1 + fx('myc').seeds);
});

test('discount, keep and click read their rows', () => {
  assert.equal(seedDiscount(withRungs('bark')), 1 - fx('bark').discount);
  assert.equal(seedKeep(withRungs('dry')), 0.15 + fx('dry').keep);
  assert.equal(seedClick(withRungs('tap')), 1 + fx('tap').click);
});

test('the kept share is paid for by the Harvest haul (task #832)', () => {
  assert.equal(seedKeepFor(withRungs('dry'), 75), seedKeep(withRungs('dry')));
  assert.equal(seedKeepFor(withRungs('dry'), 300), 0.75);
  const s = withRungs('dry');
  s.unlocks = { harvest: true };
  s.harvests = 1;                      // past the first-harvest seed floor
  s.counts = { seed: 1, moss: 9, tap: 2 };
  s.totalSap = prestigeAt(s);          // a +2 haul
  assert.equal(seedGain(s), 2);
  assert.equal(harvest(s), 2);
  assert.deepEqual(s.counts, { seed: 1 }, 'a +2 haul keeps no bought count');

  const d = withRungs('dry');
  d.unlocks = { harvest: true };
  d.harvests = 1;
  d.counts = { seed: 1, moss: 9, tap: 2 };
  // The cap is 50, not 40 (2026-12-16): 40 read exactly at the cap on the
  // deepest push of design/deep.mjs, so depth past it bought nothing there.
  d.totalSap = 1e12;                   // a capped +50 haul
  assert.equal(seedGain(d), 50);
  assert.equal(harvest(d), 50);
  assert.deepEqual(d.counts, { seed: 1, moss: 1 }, 'a deep haul keeps a share of the big count');
});

test('the drawer is drawn in price order, so the rung you can afford is not under two you cannot', () => {
  // ui.js renders SEED_UPGRADES in table order; Dry Season sat at 40 behind
  // 55 and 90 (measured 2026-12-28: one inversion in the ladder).
  const costs = SEED_UPGRADES.map(u => u.cost);
  for (let i = 1; i < costs.length; i++) {
    assert.ok(costs[i] > costs[i - 1],
      `${SEED_UPGRADES[i].id} at ${costs[i]} is drawn after ${SEED_UPGRADES[i - 1].id} at ${costs[i - 1]}`);
  }
});

test('every fx key in the shop table is one the code reads', () => {
  // `offline` is a marker read in ui.js (deep owned -> full rate, else half),
  // not a number a function multiplies by; the value 1 is documentation.
  const read = new Set(['start', 'mul', 'seeds', 'discount', 'keep', 'click', 'offline']);
  for (const u of SEED_UPGRADES) {
    for (const k of Object.keys(u.fx || {})) {
      assert.ok(read.has(k), `${u.id}.fx.${k} is not consumed by any seed function`);
    }
  }
});
