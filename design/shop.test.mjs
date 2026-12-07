// node --test design/shop.test.mjs
// Pins the shop table to the code that reads it. The five seed functions used
// to restate the table's numbers as literals, so editing a row was a no-op
// (measured 2026-12-07: bark 0.15 -> 0.35 left FUN at 1.533 and both hauls at
// 231 / 48). Each test below derives its expectation from the row, so a row
// that the code ignores fails here instead of in a balance sweep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, SEED_UPGRADES, buySeedUpgrade,
         seedRateMul, seedGainMul, seedDiscount, seedKeep, seedClick } from '../docs/grove/game.js';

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
