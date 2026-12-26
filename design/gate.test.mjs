// node --test design/gate.test.mjs
// Pins the ratchet rule changed for task #647: decision_value is a ratio, so it
// may fall while both absolute hauls rise, but never as cover for a haul falling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gateWorse, IDLE_FLOOR, SPAM_HEAD_SHARE, SPAM_ROUND_FLOOR, SPAM_TAIL_SHARE, spamWorse, medianRound, roundThirds, shapeWorse } from './gate.mjs';
import { TRELLIS_WAIT, RUNG_SECONDS } from '../docs/grove/game.js';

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

test('FUN and idle keep their own floors', () => {
  assert.ok(gateWorse(ok({ fun: 1.2 }), base).some(w => /^fun 1.2 < baseline 1.311/.test(w)));
  assert.ok(gateWorse(ok({ idleSeconds: 11 }), base).some(w => /idle 11s > 10s/.test(w)));
});

// The spam gate is the round, not a count in the window (2026-12-13). Fixtures
// are the measured distributions, so a silent re-tune of the floor fails here.
const shipped = Array.from({ length: 59 }, (_, i) => [17, 18, 19, 18.5, 17.5][i % 5]);      // median 18.0
const drip62 = Array.from({ length: 61 }, (_, i) => [17.5, 17.75, 18][i % 3]);              // median 17.8
const seedMult = Array.from({ length: 77 }, (_, i) => [13, 13.5, 14, 13.25][i % 4]);         // median 13.3
const ring20 = Array.from({ length: 160 }, (_, i) => [5, 5.5, 4.5][i % 3]);                  // median 5.0
const keypress = Array(1200).fill(1);                                                       // 1 s spam

test('the round-length spam gate keeps the measured populations apart', () => {
  assert.deepEqual(spamWorse(shipped), []);
  assert.deepEqual(spamWorse(drip62), []);
  assert.match(spamWorse(seedMult)[0], /median round 13\.3s < 15s/);
  assert.match(spamWorse(ring20)[0], /median round 5\.0s < 15s/);
  assert.match(spamWorse(keypress)[0], /median round 1\.0s < 15s/);
  assert.equal(SPAM_ROUND_FLOOR, 0.75 * RUNG_SECONDS);
  assert.deepEqual(gateWorse(ok(), base, { rounds: seedMult }).filter(w => /spam/.test(w)),
    ['best policy is Harvest spam (median round 13.3s < 15s)']);
});

test('a count in the window is not a spam verdict: 148 rounds over 1 h pass', () => {
  // The same tree reads 60 Harvests at 1200 s and 148 at 3600 s; only the
  // window changed, so the gate must not change its mind (measured 2026-12-13).
  const hour = Array.from({ length: 147 }, (_, i) => [17, 18, 19, 18.5][i % 4]);
  assert.deepEqual(spamWorse(hour), []);
  assert.equal(medianRound(hour), 18);
});

test('a bimodal run -- patient half plus keypress burst -- is refused by the share', () => {
  const bimodal = [...Array(40).fill(22), ...Array(20).fill(1)];
  assert.equal(medianRound(bimodal), 22);                 // the median alone would pass
  assert.match(spamWorse(bimodal)[0], /33% of rounds under 7\.5s/);
});

// The floor is a constant, so it cannot say why a round is short. These two
// fixtures are the 2026-12-23 seed-track measurement: the shipped 0.4 build's
// rounds rise third over third (17.1/17.8/18.5 s), and the refused 0.3 reads
// 15.1/18.5/15.5 -- above the 15 s floor, haul per Harvest flat at 6.3 seeds,
// and the tail shorter than its middle. That is the frequency purchase the
// ladder exists to price, so the shape has to refuse it.
const track04 = [...Array(21).fill(17.1), ...Array(21).fill(17.8), ...Array(21).fill(18.5)];
const track03 = [...Array(24).fill(15.1), ...Array(25).fill(18.5), ...Array(24).fill(15.5)];

test('the loop may not accelerate: the tail\'s round may not undercut the third before it', () => {
  assert.ok(medianRound(track03) >= SPAM_ROUND_FLOOR);          // the floor alone admits it
  assert.equal(spamWorse(track03).length, 1);
  assert.match(spamWorse(track03)[0], /the loop accelerates \(median round 15\.5s in third 3 < 18\.5s in third 2/);
  assert.deepEqual(spamWorse(track04), []);
  assert.deepEqual(roundThirds(track04), [17.1, 17.8, 18.5]);
  // Too few rounds for a third to be more than one round: no verdict, only the ground.
  assert.deepEqual(shapeWorse([20, 20, 5, 5]), []);
});

// The other blind end, measured 2026-12-25 (task #1162): a discount on the
// round's opening. The complement of form C (full credit only while the Harvest
// is >= K s away) reads FUN 1.99-2.13 and opens in 8.0-8.6 s against a 17.8 s
// middle at every K; the tail test passes some of those points and fails their
// neighbours on 0.2 s, because the cheap head inflates the middle it is measured
// against. The shipped shape opens at 17.1 s against 17.8 s and must stay green.
const earlyCredit = [...Array(21).fill(8.5), ...Array(21).fill(17.8), ...Array(21).fill(19.0)];
const shippedShape = [...Array(21).fill(17.1), ...Array(21).fill(17.8), ...Array(21).fill(21.3)];

test('the loop may not front-load: the opening may not be discounted below its middle', () => {
  assert.deepEqual(shapeWorse(shippedShape), []);
  assert.equal(SPAM_HEAD_SHARE, 0.6);
  const w = spamWorse(earlyCredit);
  assert.equal(w.length, 1, 'the tail ends above the middle: only the head rule can see this shape');
  assert.match(w[0], /the loop front-loads \(median round 8\.5s in third 1 < 0\.6 of 17\.8s in third 2/);
  // A run whose tail also falls is refused on the tail first: one reason, not two.
  const both = [...Array(21).fill(8.0), ...Array(21).fill(17.8), ...Array(21).fill(17.3)];
  assert.match(spamWorse(both)[0], /the loop accelerates/);
});

// The tail threshold has one reading behind it (task #1152, 2026-12-25): full
// purchase credit at share 1.0 reads a 14.5 s tail against a 17.5 s middle and
// is FUN 2.11, and every share from 0.07 up fails the same way. Those ratios sit
// at 0.76-0.84 while the shipped build reads 1.20, so the threshold belongs in
// the gap -- and is 1.0. Moving it down to admit full credit would split a
// 0.07-wide band of shapes the log already refused for buying rounds at a flat
// haul, so this fixture is the guard against the next "re-calibration".
const fullCredit = [...Array(21).fill(16.8), ...Array(21).fill(17.5), ...Array(21).fill(14.5)];
const credit07 = [...Array(21).fill(16.9), ...Array(21).fill(22.9), ...Array(21).fill(18.0)];
const credit05 = [...Array(24).fill(15.0), ...Array(25).fill(19.8), ...Array(25).fill(15.8)];

test('#1152: full purchase credit is refused on its tail, and the tail floor is in the gap', () => {
  assert.equal(SPAM_TAIL_SHARE, 1.0);
  assert.deepEqual(shapeWorse(shippedShape), []);
  const tail = shapeWorse(fullCredit);
  assert.equal(tail.length, 1);
  assert.match(tail[0], /the loop accelerates \(median round 14\.5s in third 3 < 17\.5s in third 2/);
  assert.equal(shapeWorse(credit07).length, 1);
  assert.equal(shapeWorse(credit05).length, 1);
  // Every refused shape's tail/middle ratio lies inside one narrow band; the
  // shipped build's 1.20 is the only value above it. A threshold that admits
  // full credit (0.83) lands inside that band, not in the gap.
  const ratio = (t, m) => t / m;
  for (const r of [ratio(14.5, 17.5), ratio(18.0, 22.9), ratio(15.8, 19.8), ratio(15.5, 18.5), ratio(15.6, 20.4)]) {
    assert.ok(r > 0.75 && r < 0.85, `refused tail ratio ${r.toFixed(2)} belongs to the 0.76-0.84 band`);
  }
  assert.ok(SPAM_TAIL_SHARE > ratio(15.5, 18.5), 'the floor sits above every refused shape, not on the population');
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
