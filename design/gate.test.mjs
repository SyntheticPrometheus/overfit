// node --test design/gate.test.mjs
// Pins the ratchet rule changed for task #647: decision_value is a ratio, so it
// may fall while both absolute hauls rise, but never as cover for a haul falling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gateWorse, IDLE_FLOOR } from './gate.mjs';
import { TRELLIS_WAIT } from '../docs/grove/game.js';

const base = { fun: 1.311, decisionValue: 3.4792, bestSeeds: 215, medianSeeds: 48, idleSeconds: 7 };
const ok = (over = {}) => ({ ...base, ...over });

test('an unchanged run passes', () => {
  assert.deepEqual(gateWorse(ok(), base), []);
});

test('#647: the ratio may fall when both hauls rise (compression, not harm)', () => {
  const rateOnly = ok({ fun: 1.35, decisionValue: 2.635, bestSeeds: 349, medianSeeds: 96 });
  assert.deepEqual(gateWorse(rateOnly, base), []);
});

test('a ratio that falls because the median fell is still a failure', () => {
  const medDrop = ok({ fun: 1.4, decisionValue: 3.0, bestSeeds: 220, medianSeeds: 45 });
  const worse = gateWorse(medDrop, base);
  assert.equal(worse.length, 1);
  assert.match(worse[0], /decision_value .* absolute haul fell/);
});

test('a ratio that falls because the best haul fell is still a failure', () => {
  const bestDrop = ok({ fun: 1.4, decisionValue: 3.0, bestSeeds: 200, medianSeeds: 60 });
  const worse = gateWorse(bestDrop, base);
  assert.ok(worse.some(w => /best-policy haul 200/.test(w)));
  assert.ok(worse.some(w => /decision_value .* absolute haul fell/.test(w)));
});

test('the 2026-11-30 trap (ratio up, median down) is caught by the median floor', () => {
  const trap = ok({ fun: 1.5, decisionValue: 4.48, bestSeeds: 219, medianSeeds: 40 });
  assert.ok(gateWorse(trap, base).some(w => /median haul 40 seeds < 90% of baseline 48/.test(w)));
});

test('FUN, spam and idle keep their own floors', () => {
  assert.ok(gateWorse(ok({ fun: 1.2 }), base).some(w => /^fun 1.2 < baseline 1.311/.test(w)));
  assert.ok(gateWorse(ok(), base, { harvests: 62, seconds: 1200 }).some(w => /Harvest spam/.test(w)));
  assert.ok(gateWorse(ok({ idleSeconds: 11 }), base).some(w => /idle 11s > 10s/.test(w)));
});

test('#834: the idle floor is the game\'s own stall threshold, not a 2 s ratchet', () => {
  // A spell shorter than the pause at which Trellis steps in is not dead air.
  assert.equal(IDLE_FLOOR, TRELLIS_WAIT);
  assert.deepEqual(gateWorse(ok({ idleSeconds: 9 }), base), []);
  assert.deepEqual(gateWorse(ok({ idleSeconds: 10 }), base), []);
  // Above the floor the never-regress ratchet still bites.
  const slow = { ...base, idleSeconds: 12 };
  assert.ok(gateWorse(ok({ idleSeconds: 13 }), slow).some(w => /idle 13s > 12s/.test(w)));
  assert.deepEqual(gateWorse(ok({ idleSeconds: 12 }), slow), []);
});
