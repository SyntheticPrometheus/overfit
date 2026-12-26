// The daily ratchet's decision, kept out of fun.mjs so the rule can be tested
// without simulating a game (design/gate.test.mjs).
import { RUNG_SECONDS } from '../docs/grove/game.js';
//
// `decision_value` is `best/median - 1`, a ratio. It falls when the median
// rises toward the best even though both hauls rise, and a bare "the ratio may
// never fall" floor then forbids improving the middle of the policy family
// (2026-12-02, task #647: the rate-only rung fix moves 215/48 -> 349/96 seeds,
// 348% -> 264%). So the ratio may fall only when neither absolute haul fell.
// FUN keeps its own floor, so a compression that costs more than the idle and
// false-choice terms gain is still refused on the score itself -- the exemption
// is for a measured trade, not for a worse game.
// The idle gate is a dead-air floor, not a ratchet on one tree's longest spell.
// The game itself defines a stall as TRELLIS_WAIT (10 s) without a purchase and
// hands the player the next purchase at that point, so a spell shorter than the
// pause the game treats as needing help is not dead air. The FUN idle factor
// still prices a spell continuously (1/(1+idle/90)); this only stops a 2 s
// wobble between trees deciding a ship. Above the floor the never-regress
// ratchet is unchanged. Measured #834: the compound build's longest spell is
// 4 s (below the floor) while it gains +52% best haul and +2% FUN.
export const IDLE_FLOOR = 10;   // === TRELLIS_WAIT; pinned by gate.test.mjs

// The spam gate measures the *round* -- the gap between Harvests -- not a count
// in the window. A count is the window's number, not the game's: this tree
// reads 60 Harvests over 1200 s and 148 over 3600 s (measured 2026-12-13), and
// the old `> 60` rule called the second SPAM although it is the same game
// played three times as long. Round length is intrinsic, so the window can
// change without the gate changing its mind.
//
// The floor is three quarters of the rung the game demands: a round that closes
// in less than that is not the push the ladder is built on. Measured 2026-12-13
// (1200 s, `node design/fun.mjs`), the floor sits inside a clean gap between
// the two populations: admitted builds read a median round of 18.0 s (shipped
// 365/60) and 17.8 s (the 377/62 seed-drip candidate), while the shapes the old
// gate refused read 13.5 s (seed multiplier at full strength, 78 Harvests) and
// 5.0 s (Ring growth 2.2 -> 2.0, 161 Harvests); a 1 s keypress run reads 1 s.
// A median cannot see a *bimodal* run -- a patient half plus a burst of
// keypresses -- so more than a quarter of the rounds under half the floor is a
// burst and fails too (the 1 s and Ring shapes are ~100% short, the admitted
// builds 0-2%).
export const SPAM_ROUND_FLOOR = 0.75 * RUNG_SECONDS;
export const SPAM_BURST_SHARE = 0.25;
// A floor is a constant, and a constant cannot tell *why* a round is short. The
// shape can: the ladder prices frequency (#641), so as the run grows each
// Harvest must not take less time than the third before it. A track that ties
// the rung to the permanent multiplier too loosely buys rounds instead of seeds
// -- measured 2026-12-23, RUNG_SEED_TRACK 0.3 reads FUN 1.951 / 463 seeds but
// its thirds are 15.1/18.5/15.5 s and the haul per Harvest is 6.3 seeds, the
// same as the shipped 0.4's 6.3 over 12 more rounds: the gain is frequency, so
// the floor admitted it while the loop had stopped pricing it. Three thirds is
// the smallest split that sees a tail leave its middle, and a run needs nine
// rounds before a third is more than a single round.
export const SPAM_THIRDS_MIN = 9;
// The tail rule has a blind end: a discount on the round's *opening* is
// invisible to it, because a cheap head lets the middle swell and the tail then
// sits above a middle that is itself inflated. Measured 2026-12-25 (task
// #1162): the complement of form C -- full purchase credit paid only while the
// Harvest is at least K seconds away -- reads FUN 1.99-2.13 and opens every
// round in 8.0-8.6 s against a 17.8 s middle, at every K; the tail test's
// verdict flips on 0.2 s (K 34 fails 17.3 < 18.8, K 36 passes 19.5 > 18.8), so
// the "passing" points were the gate's blind end, not a lever. The shipped
// build opens in 16.9-17.1 s against a 17.8-18.0 s middle and every refused
// shape reads 0.45-0.49 of its middle, so the floor is 0.6: a round opens at the
// pace the rung sets, not at a discount.
export const SPAM_HEAD_SHARE = 0.6;
// Decision 2026-12-25 (task #1152): the tail threshold is a share, and it is
// 1.0 because 1.0 is the only value the population supports. The candidate that
// asked for a re-calibration is the full purchase credit (task #1018 pass 3):
// at share 1.0 the round's last third reads 14.5 s against a 17.5 s middle
// (ratio 0.83) at FUN 2.11, and every share from 0.07 up fails the same way --
// 0.07 reads 18.0/22.9 = 0.79, 0.5 reads 15.8/19.8 = 0.80, form A 0.25 reads
// 15.6/20.4 = 0.76, RUNG_SEED_TRACK 0.3 reads 15.5/18.5 = 0.84. The shipped
// build reads 21.3/17.8 = 1.20. So the refused band is 0.76-0.84 and the only
// clean gap is 0.84 -> 1.20: full credit sits *inside* the refused population,
// and a threshold that admits it splits a 0.07-wide band -- the same 0.2 s
// knife-edge #1162 refused on the head. The credit really does buy rounds at a
// flat haul: 0.5 keeps 6.0-6.2 seeds per Harvest and harvests 24/25/25 against
// the shipped 21/21/21, which is the frequency purchase #641 prices. Keeping the
// share at 0.06 and making minutes 6-8 content/copy is decision (b);
// `gate.test.mjs` pins the refused full-credit shape so a later session cannot
// re-calibrate the tail to admit it without deleting a measured fixture.
export const SPAM_TAIL_SHARE = 1.0;   // inside the measured gap 0.84 -> 1.20
export function roundThirds(rounds) {
  const n = rounds.length;
  return [0, 1, 2].map(i => medianRound(rounds.slice(Math.floor(i * n / 3), Math.floor((i + 1) * n / 3))));
}
export function shapeWorse(rounds) {
  if (!rounds || rounds.length < SPAM_THIRDS_MIN) return [];
  const thirds = roundThirds(rounds);
  for (let i = 1; i < thirds.length; i++) {
    if (thirds[i] + 1e-9 < SPAM_TAIL_SHARE * thirds[i - 1]) {
      return [`the loop accelerates (median round ${thirds[i].toFixed(1)}s in third ${i + 1} ` +
        `< ${thirds[i - 1].toFixed(1)}s in third ${i}: the tail buys frequency)`];
    }
  }
  if (thirds[0] < SPAM_HEAD_SHARE * thirds[1]) {
    return [`the loop front-loads (median round ${thirds[0].toFixed(1)}s in third 1 ` +
      `< ${SPAM_HEAD_SHARE} of ${thirds[1].toFixed(1)}s in third 2: the opening is discounted)`];
  }
  return [];
}
export function medianRound(rounds) {
  if (!rounds || !rounds.length) return 0;
  const b = [...rounds].sort((x, y) => x - y), m = b.length;
  return m % 2 ? b[(m - 1) / 2] : (b[m / 2 - 1] + b[m / 2]) / 2;
}
export function spamWorse(rounds) {
  if (!rounds || rounds.length < 4) return [];   // too few rounds to shape a loop
  const med = medianRound(rounds);
  const short = rounds.filter(r => r < SPAM_ROUND_FLOOR / 2).length / rounds.length;
  if (med < SPAM_ROUND_FLOOR)
    return [`best policy is Harvest spam (median round ${med.toFixed(1)}s < ${SPAM_ROUND_FLOOR}s)`];
  if (short > SPAM_BURST_SHARE)
    return [`best policy is Harvest spam (${Math.round(short * 100)}% of rounds under ` +
      `${SPAM_ROUND_FLOOR / 2}s: a patient half and a keypress burst)`];
  return shapeWorse(rounds);
}

export function gateWorse(state, base, { rounds = null } = {}) {
  const worse = [...spamWorse(rounds)];
  const n = v => (typeof v === 'number' ? v : 0);
  if (state.fun < base.fun - 1e-6) worse.push(`fun ${state.fun} < baseline ${base.fun}`);
  // The 2026-11-30 trap stays caught: that row *raised* the ratio by lowering
  // the median (48 -> 40 seeds), which is not an exemption at all.
  const haulsHeld = state.bestSeeds >= n(base.bestSeeds) && state.medianSeeds >= n(base.medianSeeds);
  if (state.decisionValue < base.decisionValue - 1e-6 && !haulsHeld)
    worse.push(`decision_value ${state.decisionValue} < baseline ${base.decisionValue} while an absolute haul fell`);
  if (base.bestSeeds && state.bestSeeds < base.bestSeeds)
    worse.push(`best-policy haul ${state.bestSeeds} seeds < baseline ${base.bestSeeds}`);
  if (base.medianSeeds && state.medianSeeds < Math.floor(base.medianSeeds * 0.9))
    worse.push(`median haul ${state.medianSeeds} seeds < 90% of baseline ${base.medianSeeds}`);
  if (state.idleSeconds > Math.max(base.idleSeconds, IDLE_FLOOR))
    worse.push(`idle ${state.idleSeconds}s > ${Math.max(base.idleSeconds, IDLE_FLOOR)}s`);
  return worse;
}
