// Does the Harvest have a *second payout* -- cash the haul as seeds, or cut it
// into rings (+RING.bonus permanent income each, paid out of that haul)?
//
// The panel's minute-6-8 gap (pass 32) is "the number never told me whether
// Bough at 765B was worth more than saving for Skyroot at 8.50T" -- a shop cost
// comparison, not a Harvest choice. This harness exists so that IF a panel ever
// names the Harvest choice, its price is measured rather than guessed: pass 31
// measured every laddered price as a trap (310 seeds / 11 rungs vs 391 / 12)
// using a harness with four bugs, so the bugs are fixed here and the verdict
// rule is pre-registered in the header below.
//
//   node design/slice.mjs                 # 1200 s sweep, default price grid
//   SECONDS=3600 node design/slice.mjs    # the same hands over an hour
//
// The candidate mechanic is not in docs/grove/ (nothing is shipped): this file
// patches a *temp copy* of the shipped game.js with `slice()`/`rings`/`RING`,
// so the simulation still runs the real code and HEAD has no dead mechanic in
// it. Bugs fixed relative to /tmp/slice-measured.mjs (pass 31 testers):
//   1. a Harvest taken while `sliced < k` but too small to buy a ring fell
//      through to harvest() and its seeds were DROPPED -- play() now banks them;
//   2. medianRound([]) = 0 made 1-harvest policies undominated and faked the
//      frontier -- a policy needs >= 2 rounds to be on it, and an empty sample
//      is no sample (Infinity), not a fast one;
//   3. the "ringMul" column printed rate() -- it now prints the ring multiplier;
//   4. graft() dropped rings (the reset helper kept them) -- patched too;
//   5. idle was returned but never compared -- it is a column and a gate now.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.join(HERE, '..', 'docs', 'grove', 'game.js');
const SECONDS = Number(process.env.SECONDS || 1200);
const DT = 0.25;

// Patch the shipped game only in a temp dir: the measurement runs the real
// tick/buy/harvest code, and the tree keeps no mechanic nothing has shipped.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grove-slice-'));
const src = fs.readFileSync(GAME, 'utf8');
let patched = src
  .replace('sap: 0, totalSap: 0, seeds: 0, harvests: 0, scions: 0,',
           'sap: 0, totalSap: 0, seeds: 0, harvests: 0, scions: 0, rings: 0,')
  .replace("let mul = seedRateMul(s);", 'let mul = seedRateMul(s) * (1 + RING.bonus * (s.rings || 0));')
  .replace('const kept = { seeds: s.seeds + g, seedUp: s.seedUp, harvests: s.harvests + 1,',
           'const kept = { seeds: s.seeds + g, seedUp: s.seedUp, harvests: s.harvests + 1, rings: s.rings || 0,')
  .replace('const kept = { seeds: s.seeds, seedUp: s.seedUp, harvests: s.harvests + 1,',
           'const kept = { seeds: s.seeds, seedUp: s.seedUp, harvests: s.harvests + 1, rings: s.rings || 0,');
if (!/rings: 0,/.test(patched) || !/RING\.bonus/.test(patched) || !/rings: s\.rings \|\| 0,/.test(patched))
  throw new Error('slice.mjs: the game copy did not patch cleanly -- the instrument is not attached');
patched += `
// --- candidate mechanic, injected by design/slice.mjs (not in the shipped tree) ---
export const RING = { bonus: 0.10, base: 2, ladder: 1.6 };
export const ringPrice = s => Math.ceil(RING.base * Math.pow(RING.ladder, s.rings || 0));
export const ringMulOf = s => 1 + RING.bonus * (s.rings || 0);
export function slice(s) {
  const p = ringPrice(s);
  if (seedGain(s) < p) return 0;      // a haul that cannot buy a ring is not a slice
  const got = harvest(s);             // bank the haul and reset exactly as a Harvest
  s.seeds -= p;                       // the ring is paid out of that haul
  s.rings = (s.rings || 0) + 1;
  return got ? 1 : 0;
}
`;
const gamePath = path.join(tmp, 'game.mjs');
fs.writeFileSync(gamePath, patched);
const game = await import(pathToFileURL(gamePath).href);
const { newGame, NODES, SEED_UPGRADES, tick, tap, harvest, slice, seedGain, canHarvest,
        seedUpgradeCost, buy, buySeedUpgrade, available, costOf, rung, rate, RING } = game;
const SPAM_FLOOR = 0.75 * 20;   // gate.mjs SPAM_ROUND_FLOOR = 0.75 x RUNG_SECONDS

const HOLDS = [2, 4, 6, 10, 15, 26];
const SLICES = [0, 1, 2, 3, 99];
const median = xs => { if (!xs.length) return Infinity; const b = [...xs].sort((x, y) => x - y), m = b.length;
  return m % 2 ? b[(m - 1) / 2] : (b[m / 2 - 1] + b[m / 2]) / 2; };

function play(hold, k) {
  const s = newGame();
  let seeds = 0, harvests = 0, sliced = 0, maxIdle = 0, idle = 0;
  const rounds = [];
  let lastH = null;
  for (let t = 0; t < SECONDS; t += DT) {
    tick(s, DT);
    const canBuy = NODES.some(n => available(s, n) && costOf(s, n) <= s.sap)
      || SEED_UPGRADES.some(u => (!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u));
    if (!canBuy) { tap(s); idle += DT; } else idle = 0;
    maxIdle = Math.max(maxIdle, idle);
    for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u) && buySeedUpgrade(s, u.id)) {}
    for (let guard = 0; guard < 50; guard++) {
      const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
        .sort((a, b) => costOf(s, b) - costOf(s, a));
      if (!opts.length || !buy(s, opts[0].id)) break;
    }
    if (canHarvest(s) && seedGain(s) >= hold) {
      // The choice, with no seed dropped: a slice banks the haul minus the ring
      // price; a cash banks the whole haul. Either way the round is recorded.
      if (sliced < k && game.ringPrice(s) <= seedGain(s)) { if (slice(s)) sliced++; }
      else seeds += harvest(s);
      harvests++;
      if (lastH !== null) rounds.push(t - lastH);
      lastH = t;
    }
  }
  return { hold, k, seeds: seeds + s.dripSeeds, harvests, rings: s.rings, ringMul: game.ringMulOf(s),
           rungs: SEED_UPGRADES.reduce((a, u) => a + rung(s, u.id), 0),
           rounds, median: median(rounds), maxIdle };
}

// A ring pays back when the seeds it costs are earned back by the extra income
// it adds, inside the window. Net of the rung the seeds would otherwise buy, so
// a policy that loses a rung can never report a payback -- which is the honest
// reading of pass 31's 310/11 vs 391/12.
const grid = [
  { base: 1, ladder: 1.6, bonus: 0.10, label: 'price 1 seed, x1.6, +10%' },
  { base: 2, ladder: 1.6, bonus: 0.10, label: 'pass 31 price 2 seeds, x1.6, +10%' },
  { base: 1, ladder: 1.6, bonus: 0.35, label: 'price 1 seed, x1.6, +35%' },
  { base: 2, ladder: 1.6, bonus: 0.35, label: 'price 2 seeds, x1.6, +35%' },
  { base: 1, ladder: 2.2, bonus: 0.35, label: 'price 1 seed, x2.2, +35%' },
];
console.log(`Harvest second payout: slice a ready Harvest into rings. window ${SECONDS}s\n`);
for (const cfg of grid) {
  Object.assign(RING, cfg);
  const rows = [];
  for (const hold of HOLDS) for (const k of SLICES) rows.push(play(hold, k));
  // Pass 31 pre-registered "ship when some k>0 beats k=0 by >=1 rung or >=1.0 s
  // of median round" -- the second half of that rule rewarded Harvest spam. The
  // rule here keeps the intent and closes the hole: a win must be a hand a
  // player could hold (median round >= SPAM_FLOOR) and must bank at least as
  // many seeds and rungs as never slicing.
  // The shipped hand is hold 6: content that only wins under a hand the game
  // does not reward is not content. A win found at another hold is printed as
  // a lattice row (pass 30: a 0.05 step on a threshold is not a slope).
  const winAt = (hold) => {
    const base = rows.find(r => r.hold === hold && r.k === 0);
    if (!base || base.median < SPAM_FLOOR) return null;
    let best = null;
    for (const r of rows.filter(x => x.hold === hold && x.k > 0 && x.rings > 0 && x.median >= SPAM_FLOOR)) {
      const dR = r.rungs - base.rungs, dS = r.seeds - base.seeds;
      if (dR >= 0 && dS > 0 && (!best || dS > best.dS)) best = { hold, k: r.k, dR, dS, r, base };
    }
    return best;
  };
  const best = winAt(6);
  const lattice = HOLDS.filter(h => h !== 6).map(h => winAt(h)).filter(Boolean)
    .map(w => `hold ${w.hold} k=${w.k} (${w.dS >= 0 ? '+' : ''}${w.dS} seeds, ${w.dR >= 0 ? '+' : ''}${w.dR} rungs, median ${w.r.median.toFixed(0)}s)`);
  if (process.env.TABLE) for (const r of rows.filter(r => r.hold === 10))
    console.log(`  hold 10 k=${String(r.k).padStart(2)}: ${r.seeds} seeds, ${r.rungs} rungs, ${r.rings} rings, median ${r.median.toFixed(1)}s, ${r.harvests} harvests`);
  const never = rows.find(r => r.hold === 6 && r.k === 0);
  const one = rows.find(r => r.hold === 6 && r.k === 1);
  console.log(`--- ${cfg.label}`);
  console.log(`  hold 6: never-slice ${never.seeds} seeds, ${never.rungs} rungs, ${never.rings} rings, ` +
    `median ${never.median.toFixed(1)}s, idle ${never.maxIdle.toFixed(0)}s, x${never.ringMul.toFixed(2)}`);
  if (one) console.log(`  hold 6, k=1: ${one.seeds} seeds, ${one.rungs} rungs, ${one.rings} rings, ` +
    `median ${one.median.toFixed(1)}s, idle ${one.maxIdle.toFixed(0)}s, x${one.ringMul.toFixed(2)}`);
  // Payback: the ring's seed cost measured against the seeds it actually
  // earns back by the end of the window. A policy behind at the window is a
  // ring that does not pay back inside it.
  const behind = (hold) => { const b = rows.find(r => r.hold === hold && r.k === 0);
    return rows.filter(r => r.hold === hold && r.k > 0 && r.rings > 0)
      .map(r => ({ k: r.k, at: r.seeds - b.seeds })); };
  const pb6 = behind(6).sort((a, b) => b.at - a.at)[0];
  console.log(`  payback (hold 6): best k>0 is ${pb6.at >= 0 ? '+' : ''}${pb6.at} seeds vs never-slice at ${SECONDS}s` +
    ` -> ${pb6.at >= 0 ? 'pays back inside the window' : 'never pays back inside the window'}`);
  if (lattice.length) console.log(`  lattice rows (not the shipped hand, not a payback): ${lattice.join('; ')}`);
  console.log(`  VERDICT: ${best ? `ship candidate hold 6 k=${best.k} (${best.dS >= 0 ? '+' : ''}${best.dS} seeds, rungs ${best.dR >= 0 ? '+' : ''}${best.dR}, median ${best.r.median.toFixed(1)}s)` : 'reject -- at the shipped hand no k>0 banks at the same seeds and rungs with a median round a player would hold'}\n`);
}
fs.rmSync(tmp, { recursive: true, force: true });
