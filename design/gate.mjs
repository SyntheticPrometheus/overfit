// The daily ratchet's decision, kept out of fun.mjs so the rule can be tested
// without simulating a game (design/gate.test.mjs).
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
export function gateWorse(state, base, { harvests = 0, seconds } = {}) {
  const worse = [];
  const n = v => (typeof v === 'number' ? v : 0);
  if (harvests > 60) worse.push(`best policy is Harvest spam (${harvests} harvests in ${seconds}s > 60)`);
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
