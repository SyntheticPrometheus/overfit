// The Graft is the Harvest's second axis (task #987): it must cost the haul,
// carry the seed bank and the scions, and shorten the next rung. These are the
// three claims the deep.mjs policy family depends on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, graft, harvest, prestigeAt, scionMul, seedGain } from '../docs/grove/game.js';

function ready() {
  const s = newGame();
  s.unlocks.harvest = true;
  s.totalSap = 3 * prestigeAt(s);   // depth 3: a real push, not a no-op
  s.seeds = 5;
  return s;
}

test('a graft needs a push past the rung, not a bare Harvest', () => {
  const s = newGame();
  s.unlocks.harvest = true;
  s.totalSap = prestigeAt(s);       // depth 1
  assert.equal(graft(s), 0);
  assert.equal(s.scions, 0);
});

test('a graft pays no seeds, keeps the bank, and adds a scion', () => {
  const s = ready();
  const before = s.seeds;
  assert.equal(graft(s), 1);
  assert.equal(s.seeds, before);
  assert.equal(s.scions, 1);
  assert.equal(s.harvests, 1);
  assert.equal(s.totalSap, 0);
});

test('a scion makes the next rung shallower, and a Harvest keeps it', () => {
  const s = ready();
  const rungBefore = prestigeAt(s);
  graft(s);
  assert.ok(prestigeAt(s) < rungBefore * 2.5, 'the ladder advanced but the scion cut the rung');
  assert.equal(scionMul(s), 0.6);
  // A Harvest resets the tree, so Bloom must be re-bought before the rung is
  // reachable again -- the shop does that in deep.mjs; here the test unlocks it.
  s.unlocks.harvest = true;
  s.totalSap = 3 * prestigeAt(s);
  const before = s.seeds;
  const g = harvest(s);
  assert.ok(g > 0);
  assert.equal(s.scions, 1, 'taking seeds does not uproot the scion');
  assert.equal(s.seeds, before + g);
  assert.ok(seedGain(s) === 0);
});
