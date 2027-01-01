// GROVE — pure game logic. No DOM. Imported by the page and by sim.mjs.
// Every number that decides pacing lives in this file so a bot can measure it.

export const PRESTIGE_AT = 10000;   // total sap that makes the first Harvest possible
// The first Harvest pays at least Germinate (3 seeds) + Thin Bark (8): the
// rebuild after it is the first-cycle save (Bough #1 -> #2, 3.5 s with nothing
// to buy), and 11 seeds turns that wait into the two permanent rungs the
// restart needed. Measured 2026-12-06: first-cycle idle 3.5 -> 1.8 s, the
// overall longest stretch 3.5 -> 2.3 s, FUN 1.4785 -> 1.5329, both hauls 223/48
// unchanged-to-better. 8 (Germinate only) moved the same 3.5 -> 1.8 but 1.4828;
// 12 paid the same two rungs and measured 1.5166, so 11 is the interior pick.
export const FIRST_HARVEST_SEEDS = 11;
export const LADDER = 2.5;        // every Harvest makes the next rung 2.5x deeper
// The rung is not a constant: it climbs with each Harvest, so the loop is a
// ladder you keep climbing rather than a flat +40 every 20 seconds. The bot in
// sim.mjs measures the climb; the seed haul is sqrt(depth past the rung), so a
// patient push pays more without letting one harvest explode the economy.
// The rung the next Harvest needs: the deeper of (a) the exponential ladder and
// (b) `RUNG_SECONDS` seconds of what the tree earns *now*, scaled by a slow
// track of the permanent seed multiplier. (b) is the floor that stops the
// ladder being outrun while the tree is small; (a) is the ladder you climb,
// 2.5x deeper per Harvest.
// The ladder is deliberately uncapped (the ceiling below is a float guard): at
// the tail it overtakes the income floor, so the next Harvest needs a deeper
// tree than the last and Harvest *frequency* has a price. The old 1e9 cap was
// reached at the 13th Harvest while income reached 1e104 sap/s, so (a) never
// bound again and a shallow Harvest was free -- 1607 shallow Harvests won 29
// rungs to 18 at 10 h (task #641). The early game is unchanged because (b)
// binds there; the ladder only starts to bind once the tree is large.
export const LADDER_CAP = 1e300;
// The measured-best policy on 2026-11-27 was hold 12; at a 15 s rung the first
// Harvest still sat ~3.5 min into a cheapest-first human opening because every
// purchase raised the rung while the player was holding for it. 17.5 s keeps the
// later cycles a real push while the first rung is the fixed milestone below.
// Measured 2026-12-03: 17 and 17.5 s both score FUN 1.4325 (dv 364.6%), 16 s
// 1.257 and 18 s 1.3984 — the old 12/15/18/24/30 grid never sampled the peak.
// 2026-12-12 (#835): with the rot/myc gain live (26% of the row's multiplier per
// Harvest) the 10 h depth spread needs the longer rung: 20 s is the measured
// point that holds FUN 1.725 at 60 Harvests and +15/+2 at 1.56x.
export const RUNG_SECONDS = 20;
export const RUNG_PURCHASE_CREDIT = 0.06;
// The haul pays a rebuild bonus over the first stretch past the rung, zero at the
// rung and at 1 + HAUL_REBUILD_SPAN rungs. Without it a shallow push paid 5 seeds
// and the best policy sat at hold 5 (306 seeds, exactly 60 harvests -- the spam
// gate); with it a 6-seed push wins at the same 60 (365, FUN 1.7247 -> 1.8214,
// median 51 held, #885). The 0.85 value was a plateau on the 365-seed tree; on
// the 391-seed tree (2026-12-23) 0.9 reads 393/62 and FUN 1.8718 against 0.85's
// 391/62 and 1.8671, while 0.95 falls back to 391. 6 spans stay flat (5-7 all
// read 391).
export const HAUL_REBUILD_BONUS = 0.9;
export const HAUL_REBUILD_SPAN = 6;
// Seeds also drip in at SEED_DRIP per second for every Harvest this session, so
// the *frequent* harvester is paid in a currency `rate(s)` cannot spend: the
// harvest threshold reads the haul, never the count, so no gain lever can pay
// 6.28 seeds a haul (measured 2026-12-13, #900). k = 0.00035 is the measured
// point -- k <= 0.00034 reads 365/60 (no change), k >= 0.00035 reads 378/62 at
// a 17.8 s median round, dv 6.157 -> 6.392, FUN 1.8214 -> 1.851 (#903).
export const SEED_DRIP = 0.00035;
// The drip pays for a *session* harvest count, which only grows, so an unbounded
// drip hands frequency the tail: at 10 h the +2 harvester reached 29 rungs
// against +15's 33 and "frequency is priced" (>= 1.4x) failed (measured
// 2026-12-13, #903). A budget keeps it an opening accelerant instead: the drip
// stops after paying SEED_DRIP_BUDGET whole seeds, which is what k paid over the
// 20-minute window (13) plus its rounding -- one Harvest's haul, not a second
// economy. At 10 h the budget is spent early and the ladder prices frequency
// again, while the 1200 s reading is unchanged.
export const SEED_DRIP_BUDGET = 14;
// The rung also tracks the *permanent* multiplier: a seed rung raises the rate,
// so a rung tied only to `rate(now)` lets every seed rung shorten later rounds
// (the seed ladder compounds, the round does not). The exponent is fractional
// because tracking it exactly (1.0) multiplies the end-of-round wait by the same
// factor the seeds multiplied income by and the idle term swallows the game
// (measured 2026-11-29: idle 55 -> 80 s, FUN 0.703 -> 0.215). 0.4 is the
// measured compromise: later rounds climb (median last third 2.9x the first)
// while FUN rises, not falls.
export const RUNG_SEED_TRACK = 0.4;
// Trellis yields the next purchase to you after this many seconds without a
// purchase by hand. Without it the auto-buy owns the whole post-Trellis stall:
// sim.mjs's longest dead stretch fell 60.5 -> 19.0 s with the pause, and FUN
// (1.311) and both hauls (215 / 48) were unchanged.
export const TRELLIS_WAIT = 10;
// A Graft is the Harvest's second axis: the deep push can be traded for a
// permanent scion instead of seeds. The scion multiplies the *next rung* by
// 0.6, so it is paid for by the ladder (a graft still advances it 2.5x) and
// shortens rounds without paying the haul. It is a choice, not a constant:
// the hold family never grafts and is bit-identical (deep.mjs measures the
// split; a hold-18 policy that grafts at depth 18 and 36 plays 5 Harvests for
// 91 seeds where the plain hold-18 policy plays 2 for 37). The 0.05 floor stops
// a graft loop from making the rung free.
export const SCION_RUNG = 0.6;
export const SCION_FLOOR = 0.05;
export const GRAFT_MIN_DEPTH = 2;   // below this a graft keeps nothing worth a Harvest
export function scionMul(s) {
  return Math.max(SCION_FLOOR, Math.pow(SCION_RUNG, s.scions || 0));
}

// The fork, priced (task #1242). The 2026-12-29 panel agreed 4/4 that the
// Harvest-or-Graft choice is legible and the numbers behind it are not: no seeds
// per Harvest, no compounded scion cut, nothing saying what the *next* Harvest
// pays. The three numbers are computed here, beside the constants that produce
// them, so the page only prints them and a test can hold them to the arithmetic.
export function haulAtRung(s) {
  // What a Harvest pays the instant the rung is reached: depth exactly 1.
  if (!has(s, 'harvest')) return 0;
  return seedGain({ ...s, totalSap: prestigeAt(s) });
}

// The same haul if you push the depth you are standing at again: the rung
// doubles as the unit, so "as deep as last time" is a number, not a promise.
export function nextHarvestAtDepth(s) {
  if (!canHarvest(s)) return 0;
  const depth = s.totalSap / Math.max(1e-12, prestigeAt(s));
  const copy = { ...s, counts: { ...s.counts }, unlocks: { ...s.unlocks }, seedUp: { ...s.seedUp } };
  if (!harvest(copy)) return 0;
  copy.unlocks.harvest = true;
  copy.totalSap = prestigeAt(copy) * depth;
  return seedGain(copy);
}

export function nextHarvestSeeds(s) {
  // The Harvest *after* this one, at its own rung: take it on a copy, since the
  // ladder deepens and a save that keeps its seed upgrades (Dry Season keeps
  // nodes too) prices the second haul differently from the first.
  if (!canHarvest(s)) return 0;
  // The copy carries what a Harvest keeps and re-learns Bloom: without the
  // unlock `prestigeAt` still prices the next rung but no Harvest is legal on it,
  // and a floor of 0 would read as "the next Harvest pays nothing".
  const copy = { ...s, counts: { ...s.counts }, unlocks: { ...s.unlocks }, seedUp: { ...s.seedUp } };
  if (!harvest(copy)) return 0;
  copy.unlocks.harvest = true;
  return haulAtRung(copy);
}

// SCION_RUNG compounded: every graft multiplies the *next* rung by 0.6 again, so
// a second cuts it to 0.36 and a third to 0.22. That is the number the panel's
// optimizer asked for and the page did not carry.
export function scionLadder(s, n = 3) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    out.push(Math.max(SCION_FLOOR, Math.pow(SCION_RUNG, (s.scions || 0) + i)));
  }
  return out;
}

// The panel's answer to a priced fork (task #1244, copy arm +0.72 < 0.75): the
// three raters who named a number still wanted the number to say something, and
// the casual rater said it flatly -- "tell me out loud whether to Harvest now or
// wait". So the fork ends in a recommendation, and the recommendation is the
// arithmetic's, not a mood: pushing one more rung of sap before Harvesting pays
// `extra` more seeds for `seconds` of waiting, and the wait is only worth taking
// when it buys a real share of the haul (>= 20%, at least 2 seeds) inside a
// minute. A label on numbers already on the page: fun.mjs is bit-identical.
const clock = v => v >= 120 ? `${Math.round(v / 60)} min` : `${fmt(v)}s`;
export function harvestAdvice(s) {
  if (!has(s, 'harvest')) return { kind: 'none', seconds: 0, extra: 0, text: '' };
  const now = seedGain(s);
  if (!now) {
    const secs = secondsToHarvest(s);
    return { kind: 'wait', seconds: secs, extra: 0,
      text: `Wait ${clock(secs)}: Harvest +${fmt(haulAtRung(s))} seeds at the rung` };
  }
  const rungSap = prestigeAt(s);
  const deeper = seedGain({ ...s, totalSap: s.totalSap + rungSap });
  const extra = deeper - now;
  const secs = rungSap / Math.max(1e-12, rate(s));
  const worth = extra >= 2 && extra >= 0.2 * now && secs <= 60;
  return { kind: worth ? 'wait' : 'now', seconds: secs, extra,
    text: worth ? `Wait ~${clock(secs)} for +${fmt(extra)} more` : 'Harvest now' };
}

// One line for the whole round, so neither half of the fork is a word without a
// price. Suffixes (rung push, best tree, away rate) stay in ui.js: they describe
// the tree, not the fork.
export function forkPriced(s) {
  const now = seedGain(s);
  const next = nextHarvestSeeds(s);
  const deep = nextHarvestAtDepth(s);
  const rung = haulAtRung(s);
  const ladder = scionLadder(s);
  const advice = harvestAdvice(s);
  const cut = ladder.map(m => `\u00d7${m.toFixed(2)}`).join('\u2192');
  // Minute 6 (task #1277): the panel wanted what a Graft costs *now*, not a
  // ladder of multipliers. So the haul it gives up and the shallower rung it
  // buys are words first; the compounded numbers stay as the arithmetic tail.
  const gives = now || rung;
  const shallower = Math.round((1 - SCION_RUNG) * 100);
  const tail = `Graft: gives up +${fmt(gives)} seeds, next rung ${shallower}% shallower (${cut})`;
  const priced = `next +${fmt(next)} at its rung \u00b7 ${tail}`;
  const text = !has(s, 'harvest') ? ''
    : !now
      ? `${advice.text} \u00b7 ${tail}`
      : advice.kind === 'wait'
        ? `${advice.text} \u00b7 Harvest +${fmt(now)} seeds, tree resets \u00b7 ${priced}`
        : `${advice.text} \u00b7 +${fmt(now)} seeds, tree resets \u00b7 ${priced}`;
  return { now, next, deep, rung, ladder, advice, text };
}
// The rate floor before this round's purchase credit (see RUNG_PURCHASE_CREDIT).
export function rungFloor(s) {
  if (s.harvests < 1) return 0;
  return RUNG_SECONDS * rate(s) * Math.pow(seedRateMul(s), RUNG_SEED_TRACK) * scionMul(s);
}
export function prestigeAt(s) {
  const byHand = PRESTIGE_AT * Math.min(Math.pow(LADDER, s.harvests), LADDER_CAP) * scionMul(s);
  // The rate floor starts *after* the first Harvest. Before it, the rung is the
  // fixed 10K milestone: a player's own first-minute purchases must not move the
  // goalpost while they are still learning what a Harvest is (D5, 2026-11-24).
  return Math.max(byHand, Math.max(0, rungFloor(s) - (s.rungCredit || 0)));
}

// A node is a spot on the tree. `fx.mul` multiplies sap/s, `fx.flat` adds,
// `unlock` names a mechanic, `repeat` makes it a buyable (count scaling).
export const NODES = [
  { id: 'seed',    name: 'Seed',       cost: 0,      parents: [],        x: 50, y: 90, desc: 'One tree, one number that goes up.', fx: {} },

  // The opening's dead air was one purchase then a wait: nothing sat between
  // Roots (6) and Trunk (24). Moss is that purchase -- a cheap repeatable that
  // is worth buying eight times, so the first minute is choices (D3, 2026-11-29).
  { id: 'moss',    name: 'Moss',       cost: 9, growth: 1.6, max: 8, repeat: true, parents: ['seed'], x: 12, y: 82, desc: '+0.5 base sap/s each, before multipliers, max 8', fx: { flat: 0.5 } },

  { id: 'roots1',  name: 'Roots',      cost: 6,      parents: ['seed'],  x: 33, y: 77, desc: '×1.6 sap/s', fx: { mul: 1.6 } },
  { id: 'trunk1',  name: 'Trunk',      cost: 24,     parents: ['seed'],  x: 67, y: 77, desc: '×2 sap/s', fx: { mul: 2 } },

  { id: 'roots2',  name: 'Deep Roots', cost: 90,     parents: ['roots1'], x: 20, y: 64, desc: '×2 sap/s', fx: { mul: 2 } },
  { id: 'cambium', name: 'Cambium',    cost: 260,    parents: ['roots1','trunk1'], x: 50, y: 65, desc: 'Rain gives ×3', fx: { click: 3 } },
  { id: 'trunk2',  name: 'Thick Trunk',cost: 700,    parents: ['trunk1'], x: 80, y: 64, desc: '×2.5 sap/s', fx: { mul: 2.5 } },

  { id: 'lateral', name: 'Lateral Root', cost: 40, growth: 1.55, max: 10, repeat: true, parents: ['roots2'], x: 9, y: 51, desc: '×1.2 sap/s each, max 10', fx: { mul: 1.2 } },
  { id: 'sapwood', name: 'Sapwood',    cost: 3200,   parents: ['roots2','cambium'], x: 30, y: 51, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'heart',   name: 'Heartwood',  cost: 12000,  parents: ['cambium','trunk2'], x: 70, y: 51, desc: '×3.5 sap/s', fx: { mul: 3.5 } },
  { id: 'crown',   name: 'Crown',      cost: 30000,  parents: ['trunk2'], x: 90, y: 51, desc: 'Grows while you are away', fx: { unlock: 'offline' } },

  { id: 'bloom',   name: 'Bloom',      cost: 60000,  parents: ['sapwood','heart'], x: 50, y: 38, desc: 'Unlocks Harvest — trade the tree for seeds', fx: { unlock: 'harvest' } },
  { id: 'shoot',   name: 'Shoot',      cost: 2000, growth: 1.5, max: 10, repeat: true, parents: ['bloom'], x: 25, y: 38, desc: '×1.15 sap/s each, max 10', fx: { mul: 1.15 } },
  // The gap between Shoot (2K) and Canopy (400K) is 200x of pure waiting: the
  // instrument counted 40-85 s spells with nothing to buy there. A repeatable
  // rung in the gap turns the wait into purchases (design/PLAN.md D2).
  { id: 'resin',   name: 'Resin',      cost: 40000,  growth: 1.55, max: 8, repeat: true, parents: ['bloom'], x: 12, y: 38, desc: '×1.2 sap/s each, max 8', fx: { mul: 1.2 } },
  { id: 'canopy',  name: 'Canopy',     cost: 400000, parents: ['bloom'], x: 75, y: 38, desc: '×5 sap/s', fx: { mul: 5 } },

  { id: 'trellis', name: 'Trellis',    cost: 250000, parents: ['canopy'], x: 88, y: 25, desc: 'Tends the tree: buys for you, but after 10 s without a purchase it waits for you', fx: { unlock: 'auto' } },
  { id: 'fruit',   name: 'Fruit',      cost: 2500000,parents: ['canopy'], x: 66, y: 22, desc: 'Harvests give +50% seeds', fx: { seeds: 1.5 } },
  { id: 'second',  name: 'Second Ring',cost: 20000000, parents: ['canopy'], x: 40, y: 20, desc: '×10 sap/s', fx: { mul: 10 } },
  { id: 'heart2',  name: 'Heartwood II', cost: 250000000, parents: ['second'], x: 50, y: 13, desc: '×20 sap/s', fx: { mul: 20 } },
  { id: 'spir',    name: 'Spiral',       cost: 1e10,  parents: ['heart2'], x: 27, y: 11, desc: '×50 sap/s', fx: { mul: 50 } },
  // The rebuild's *second* price, not its first (task #749): a Harvest resets
  // sap, so the bot re-buys the tree from Roots up, and the last wait of that
  // rebuild is the 1000x gap Spiral (1e10) -> Skyroot (1e13) -- 7 s of nothing
  // to buy, the game's longest stretch. Bough fills it the way Resin filled
  // Shoot -> Canopy: ten small rungs at 4e11 x 1.5, +15% rate each, so the
  // rebuild keeps buying instead of saving for one node. Measured 2026-12-05:
  // idle 7 -> 4 s, FUN 1.4325 -> 1.478, hauls and harvests identical.
  { id: 'bough',   name: 'Bough',      cost: 4e11,  growth: 1.5, max: 10, repeat: true, parents: ['spir'], x: 38, y: 8, desc: '×1.15 sap/s each, max 10', fx: { mul: 1.15 } },
  { id: 'sky',     name: 'Skyroot',      cost: 1e13,  parents: ['spir'],   x: 50, y: 4, desc: '×200 sap/s', fx: { mul: 200 } },
  { id: 'star',    name: 'Starfall',     cost: 1e16,  parents: ['sky'],    x: 73, y: 11, desc: '×1000 sap/s', fx: { mul: 1000 } },
  // The endless edge of the tree: always a next ring, so the late game never
  // runs out of the thing an incremental game is made of — the next purchase.
  // The base cost sets how many doublings fit in a session: at 1e11 the deep
  // hold policies reached 3.9e75 sap/s by 20 min (D3, task #695); 2e12 puts the
  // same policies at 1.8e66, and FUN and both hauls are unchanged because the
  // policies that set the max are the deep holders, whose haul is at the 40 cap.
  // No filler node in this band: measured 2027-01-01 (task #1252), a repeatable
  // priced inside the 2e12 gap either loses a seed off the best haul (x1.1, max
  // 8: 398 vs 399) or makes Rain shorten the hold under 15 s (14.3 s). The 7.25 s
  // wait at t=290 s is what the x2.2 step costs, not dead air.
  { id: 'ring',    name: 'Ring',         cost: 2e12, growth: 2.2, max: 400, repeat: true, parents: ['sky'], x: 88, y: 4, desc: '×2 sap/s each', fx: { mul: 2 } },

  // Session-progress content, not a gate on old content (task #1272, the #1230
  // lesson): nine new ×3 one-offs join the field one Harvest at a time, so the
  // novelty ruler sees a late arrival without any shipped multiplier being
  // withheld. Priced above the parent band on purpose -- measured 2026-12-31,
  // a node the hold-6 bot buys every round raises the next rung while only
  // part of that round earned the new rate, which shaved the best haul to 396
  // and 308 at the two ends of the cost sweep. At these prices they arrive at
  // ~260 s and the gate passes at 399 seeds / dv 6.6731 (FUN 1.8858 -> 1.9254,
  // idle 7 -> 5 s); `needs` is the same field available() reads.
  { id: 'copper',   name: 'Copper Vein',  cost: 3e14, parents: ['spir'], needs: 12, x: 20, y: 9, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'tin',      name: 'Tin Seam',     cost: 1e15, parents: ['spir'], needs: 16, x: 28, y: 7, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'bronze',   name: 'Bronze Wire',  cost: 3e15, parents: ['spir'], needs: 20, x: 36, y: 9, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'silver',   name: 'Silver Leaf',  cost: 3e17, parents: ['sky'],  needs: 25, x: 44, y: 2, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'gold',     name: 'Gold Grain',   cost: 1e18, parents: ['sky'],  needs: 28, x: 52, y: 2, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'mithril',  name: 'Mithril Bark', cost: 3e18, parents: ['sky'],  needs: 32, x: 60, y: 3, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'obsidian', name: 'Obsidian Bud', cost: 3e20, parents: ['star'], needs: 33, x: 78, y: 7, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'abyss',    name: 'Abyss Root',   cost: 1e21, parents: ['star'], needs: 36, x: 84, y: 10, desc: '×3 sap/s', fx: { mul: 3 } },
  { id: 'void',     name: 'Void Bloom',   cost: 3e21, parents: ['star'], needs: 39, x: 80, y: 14, desc: '×3 sap/s', fx: { mul: 3 } },
];

// Permanent upgrades bought with seeds. Survive Harvest. Each is a rung you
// can buy again: the next rung costs more and gives more, so the ladder never
// ends and the next rung is always a real climb. Cost grows ~2.4x per rung
// while the effect grows linearly, so the ladder tightens as you climb.
export const SEED_UPGRADES = [
  { id: 'germ',  name: 'Germinate',    cost: 3,   growth: 2.4, desc: 'Every run starts faster', fx: { start: 3 } },
  { id: 'bark',  name: 'Thin Bark',    cost: 8,   growth: 2.4, desc: 'Node costs −15% per rung', fx: { discount: 0.15 } },
  { id: 'rot',   name: 'Sweet Rot',    cost: 16,  growth: 2.4, desc: 'Harvests give +26% seeds per rung', fx: { seeds: 1 } },
  { id: 'tap',   name: 'Rainmaker',    cost: 30,  growth: 2.4, desc: 'Rain taps ×3 stronger per rung', fx: { click: 3 } },
  // Dry Season sat third-from-last at 40 seeds, so the drawer's price ladder
  // rose 30 -> 55 -> 90 -> 40 -> 220 and the one rung a player could afford was
  // drawn under two they could not (measured 2026-12-28: one inversion).
  // Its `keep` step is unchanged; only its row moved.
  { id: 'dry',   name: 'Dry Season',   cost: 40, growth: 2.4, desc: 'Harvest keeps a share of the tree, paid by its haul', fx: { keep: 0.1 } },
  { id: 'store', name: 'Seed Bank',    cost: 55,  growth: 2.4, desc: '×2 sap/s per rung', fx: { mul: 2 } },
  { id: 'deep',  name: 'Deep Memory',  cost: 90,  growth: 2.4, max: 1, desc: 'Offline growth at full rate', fx: { offline: 1 } },
  { id: 'eld',   name: 'Elder Grove',  cost: 220, growth: 2.4, desc: '×4 sap/s per rung', fx: { mul: 4 } },
  { id: 'myc',   name: 'Mycorrhiza',   cost: 320, growth: 2.4, desc: 'Harvests give +26% seeds per rung', fx: { seeds: 1 } },
  { id: 'world', name: 'World Tree',   cost: 450, growth: 2.4, desc: '×9 sap/s per rung', fx: { mul: 9 } },
];

// The seed tree's effects, each a linear function of its rung count. Cost is
// exponential (see seedUpgradeCost), so the ladder tightens as you climb.
export const rung = (s, id) => s.seedUp[id] || 0;
// Ceil: 3 x 2.4 = 7.1999..., and a fractional price leaves the seed counter
// showing 6.80 seeds (measured by design/playtest.mjs on 2026-11-24). Seeds are
// counted, so their price is a whole seed.
export function seedUpgradeCost(s, u) { return Math.ceil(u.cost * Math.pow(u.growth || 2.4, rung(s, u.id))); }
// The shop's numbers are the table's numbers. These five functions used to
// restate them as literals, so editing a row changed nothing (measured
// 2026-12-07: bark's discount 0.15 -> 0.35 left FUN and every haul identical at
// 1.533 / 231 / 48). The fallback is the literal the pre-table code held.
const seedFx = (id, key, dflt) => {
  const u = SEED_UPGRADES.find(x => x.id === id);
  return u && u.fx && key in u.fx ? u.fx[key] : dflt;
};
export function seedRateMul(s) {
  // Germinate's step is its `start` field: each rung raises the rate a new run
  // begins with, which is what "every run starts faster" means in the sim.
  return (1 + seedFx('germ', 'start', 3) * rung(s, 'germ'))
       * (1 + seedFx('store', 'mul', 2) * rung(s, 'store'))
       * (1 + seedFx('eld', 'mul', 4) * rung(s, 'eld'))
       * (1 + seedFx('world', 'mul', 9) * rung(s, 'world'));
}
export function seedGainMul(s) {
  return (1 + seedFx('rot', 'seeds', 1) * rung(s, 'rot'))
       * (1 + seedFx('myc', 'seeds', 1) * rung(s, 'myc'));
}
export function seedDiscount(s) { return Math.max(0.5, 1 - seedFx('bark', 'discount', 0.15) * rung(s, 'bark')); }
export function seedKeep(s) { return Math.min(0.75, 0.15 + seedFx('dry', 'keep', 0.1) * rung(s, 'dry')); }
// A Harvest's kept share is paid for by the haul that earned it: the Dry rung's
// base share is scaled by this Harvest's seed gain against a 75-seed reference,
// so a +2 harvester keeps almost nothing and a deep haul keeps a real share.
// Capped at 75% so the ladder can never hand back the whole tree for free.
export function seedKeepFor(s, haul) { return Math.min(0.75, seedKeep(s) * haul / 75); }
export function seedClick(s) { return 1 + seedFx('tap', 'click', 3) * rung(s, 'tap'); }

// What one more rung of a seed row buys, and what it pays back. The shop
// printed a price and a sentence and the ladder's real fact -- a rung costs
// 2.4x the last for the same step -- was nowhere, so a 40-seed rung and a
// 220-seed one could not be compared (pass 32 panel, 2026-12-20: three of four
// raters named the shop's cost line and none could say what a rung bought).
// The number comes from the table and the live tree, never a restated literal:
// the 2026-12-07 bug was five of these written as constants.
export const SEED_GAIN_STEP = 0.26;
export function seedRungGain(s, u) {
  const fx = u.fx || {};
  const pct = v => Math.round(v * 100);
  if (fx.mul) return { text: `\u00d7${fx.mul} sap/s now \u2192 ${fmt(rate(s) * (fx.mul - 1))}/s more` };
  if (fx.start) return { text: `+${fx.start} sap/s from the first second` };
  if (fx.discount) return { text: `\u2212${pct(fx.discount)}% on every node price` };
  if (fx.seeds) {
    const next = { ...s, seedUp: { ...s.seedUp, [u.id]: rung(s, u.id) + 1 } };
    const more = seedGain(next) - seedGain(s);
    return { text: `+${pct(SEED_GAIN_STEP)}% haul` + (more > 0 ? ` \u2014 ${more} more seeds at this tree` : ''),
             payback: more > 0 ? seedUpgradeCost(s, u) / more : Infinity };
  }
  if (fx.click) return { text: `rain \u00d7${fx.click}` };
  if (fx.keep) return { text: `keeps ${pct(fx.keep)}% more of the tree` };
  if (fx.offline) return { text: 'full rate while away' };
  return { text: '' };
}

const BY_ID = new Map(NODES.map(n => [n.id, n]));
export const node = id => BY_ID.get(id);

export function newGame() {
  return {
    sap: 0, totalSap: 0, seeds: 0, harvests: 0, scions: 0,
    drip: 0,        // fraction of the next drip seed, carried across Harvests
    rungCredit: 0, dripSeeds: 0,   // whole seeds the drip has paid this session (a tally, never spent)
    counts: { seed: 1 },   // id -> bought count; the Seed is the tree you start with
    unlocks: {},           // mechanic name -> true
    seedUp: {},            // permanent upgrade id -> true
    t: 0, lastManual: 0,
    bestNodes: 0, bestRate: 0,   // the largest tree ever grown, kept through every Harvest
  };
}

// The panel's "permanent record of what I had grown" (gardener, minute 6, three
// passes): a Harvest traded the whole buy-list for seeds and the page then showed
// the same opening list again, with nothing saying the tree had ever been larger.
// Two flat numbers, not an object, so a shallow copy of the state (`rungAway`)
// cannot write the record through a shared reference.
export function grown(s) {
  let nodes = 0;
  for (const k of Object.values(s.counts)) nodes += k;
  const r = rate(s);
  if (nodes > (s.bestNodes || 0)) s.bestNodes = nodes;
  if (r > (s.bestRate || 0)) s.bestRate = r;
  return { nodes: s.bestNodes || 0, rate: s.bestRate || 0 };
}
export function owned(s, id) { return (s.counts[id] || 0) > 0; }

export function has(s, mech) { return !!s.unlocks[mech]; }

export function costOf(s, n) {
  let c = n.cost * Math.pow(n.growth || 1, s.counts[n.id] || 0);
  // A rate-scaled node never drifts out of reach: it costs `rateScaled` seconds
  // of what you earn now, whichever is dearer. It is the answer to "the numbers
  // grew past the cost ladder and there was nothing left to buy".
  // (a rate-scaled price cannot be saved for here: a Harvest resets sap, so a
  // node costing 60 s of income is unreachable mid-harvest -- measured, reverted)
  return c * seedDiscount(s);
}

export function available(s, n) {
  if (!n.parents.every(p => owned(s, p))) return false;
  // Session progress, not a price: a node with `needs` joins the shop only
  // after that many Harvests, so new content arrives one rung at a time.
  if (n.needs && s.harvests < n.needs) return false;
  if (!n.repeat) return !owned(s, n.id);
  return (s.counts[n.id] || 0) < (n.max || 1);
}
// Minute 4 (task #1277): the panel called "Next in the tree" the same rebuy
// list every run. The nodes are a tree, so the line that follows the shopping
// list names the branch the next purchase opens -- its children, from the same
// parent/child data the board draws, with a `needs` child left out until it is
// on offer. Pure structure: no second tree, no novel label.
export function branchAhead(s, max = 2) {
  return NODES.filter(n => available(s, n) && !owned(s, n.id))
    .sort((a, b) => costOf(s, a) - costOf(s, b)).slice(0, max)
    .map(n => ({
      node: n,
      children: NODES.filter(k => (k.parents || []).includes(n.id)
        && (!k.needs || s.harvests >= k.needs)),
    }))
    .filter(b => b.children.length > 0);
}


// sap/s
export function rate(s) {
  let mul = seedRateMul(s);
  let flat = 0;
  // Held seeds help a little; the seed tree is where the power is, so a bot
  // that harvests constantly cannot inflate the rate (measured in sim.mjs).
  mul *= 1 + 0.6 * Math.log10(1 + s.seeds);
  for (const n of NODES) {
    const k = s.counts[n.id] || 0;
    if (!k) continue;
    if (n.fx.mul) mul *= Math.pow(n.fx.mul, n.repeat ? k : 1);
    if (n.fx.flat) flat += n.fx.flat * k;
  }
  return (1 + flat) * mul;
}

// One tap of Rain: one second of income times the click multiplier.
export function tapValue(s) {
  let c = 1;
  for (const n of NODES) if (owned(s, n.id) && n.fx.click) c *= n.fx.click;
  c *= seedClick(s);
  return rate(s) * c;
}

export function tap(s) { const v = tapValue(s); s.sap += v; s.totalSap += v; return v; }

export function buy(s, id, auto = false) {
  const n = BY_ID.get(id);
  if (!n || !available(s, n)) return false;
  const c = costOf(s, n);
  if (s.sap < c) return false;
  const floorBefore = rungFloor(s);
  s.sap -= c;
  s.counts[id] = (s.counts[id] || 0) + 1;
  if (!auto) s.lastManual = s.t;
  if (n.fx.unlock) s.unlocks[n.fx.unlock] = true;
  // The floor rise this buy causes, and how much of it exceeds the price paid:
  // the floor may rise by at most the cost, so a purchase can never put the
  // Harvest further away than the sap spent on it (#1018). The credit is a
  // fixed amount of sap paid back once, not a frozen rate, so the next round's
  // income growth walks past it; a Harvest resets it.
  //
  // Measured (design/log.md 2026-12-24): the full credit reads FUN 2.11 but the
  // last third falls to 14.5 s against a 17.5 s middle -- the tail buys
  // frequency -- and the round-shape gate is right that the floor's rise is
  // what prices late shopping. The share is the largest point that keeps the
  // gate: 0.06 passes, 0.07 fails the shape and drops the best haul 393 -> 390.
  if (s.harvests >= 1) {
    const rise = rungFloor(s) - floorBefore;
    s.rungCredit = (s.rungCredit || 0) + Math.max(0, rise - c) * RUNG_PURCHASE_CREDIT;
  }
  grown(s);
  return true;
}

export function canHarvest(s) { return has(s, 'harvest') && s.totalSap >= prestigeAt(s); }

// ---- pricing a node against waiting (panel, 2026-12-15, third pass) --------
// The early tree is the stretch a player re-buys after every Harvest without a
// decision in it: everything up to and including Trellis. `buyAll` is the
// one-tap version of that stretch, dearest-affordable-first: that is the order
// the measured-best policy buys in (design/fun.mjs), and cheap-first inside it
// costs 46 seeds and 0.08 FUN (design/buyorder.mjs ORDER=cheap, 2026-12-15:
// 1.790 vs 1.867). It buys only within `maxCost`, so it can never reach for a
// rung the player would rather spend the same sap on -- and it must stay a
// re-buy aid: a hand that *only* buys this prefix reads FUN 0.526.
export const EARLY_COST = 250000;

// What one more copy adds to the rate right now. Every flat is multiplied by
// the muls and every mul multiplies what came before, so the marginal gain is
// a function of the whole tree -- the label can no longer claim the base +0.5
// of a Moss that is worth +0.8 with Roots.
export function marginalRate(s, id) {
  const counts = { ...s.counts, [id]: (s.counts[id] || 0) + 1 };
  return rate({ ...s, counts }) - rate(s);
}

// Payback in seconds: price / gain. This is the comparison the panel could not
// make by hand (Bough 765B vs Skyroot 8.50T): at a ×1.15 step the dear node is
// a shorter wait than the cheap one, and a number in seconds says so.
export function payback(s, id) {
  const g = marginalRate(s, id);
  return g > 0 ? costOf(s, node(id)) / g : Infinity;
}

// Two seconds-numbers, one glyph, and the panel could not tell them apart: the
// wait to afford a node (price / the tree's rate) and its payback (price / the
// gain one copy adds). At minute 6 of a live run they differ by up to 200x
// (Skyroot 0.66 s payback, 131 s of income; design/payback.mjs), so the shop
// names each one instead of printing a bare ⏱ (task #1050).
export function paybackLabel(s, n) {
  const wait = costOf(s, n) / Math.max(1e-12, rate(s));
  const pay = payback(s, n.id);
  return { wait, payback: pay,
           text: Number.isFinite(pay)
             ? `pays back in ${fmt(pay)}s \u00b7 ${fmt(wait)}s of income`
             : `${fmt(wait)}s of income, pays back never` };
}

// A price is not the decision: an unowned row printed the cost and the payback
// but never the gain those seconds divide by, which is the optimizer's
// minute-9 ask (task #1277). Unlocks add no rate, so they say nothing rather
// than "+0/s".
export function nodeGainText(s, n) {
  const gain = marginalRate(s, n.id);
  return gain > 0 ? `+${fmt(gain)}/s` : '';
}

// What a node you already hold is worth *now*: the rate you would lose if it
// were gone. `marginalRate` prices the next copy, which is correct for a repeat
// and a phantom for a one-off (a second Heartwood cannot be bought), so the page
// read "\u2713 +90/s" for a single Heartwood worth +20/s \u2014 the number the
// optimizer asked for at minute 8 (task #684, 2026-12-16).
export function contribution(s, id) {
  const counts = { ...s.counts };
  delete counts[id];
  return rate(s) - rate({ ...s, counts });
}

// Seconds of current income until the next Harvest is legal, so a purchase's
// payback and the wait for a Harvest are one comparison (0 when it is ready).
export function secondsToHarvest(s) {
  if (canHarvest(s)) return 0;
  return Math.max(0, (prestigeAt(s) - s.totalSap) / Math.max(1e-12, rate(s)));
}

export function secondsTo(s, n) { return costOf(s, n) / Math.max(1e-12, rate(s)); }

// A purchase raises the rung by RUNG_SECONDS x the rate it adds, so a buy just
// before a Harvest moves the goalpost by what it earns. That is the panel's
// away-line want (#1018, 2026-12-22): the countdown never said a purchase pushes
// the Harvest back. Recompute the rung on a copy carrying the extra count --
// the price is not paid, so this is the move, not the afford check.
export function rungAway(s, id) {
  const n = BY_ID.get(id);
  if (!n) return 0;
  const before = prestigeAt(s);
  // Through `buy`, not a bare count: the credit a purchase earns is part of
  // what the goalpost actually does, so the label must include it (#1018).
  const copy = { ...s, counts: { ...s.counts }, unlocks: { ...s.unlocks } };
  copy.sap = Math.max(copy.sap, costOf(s, n));
  if (!buy(copy, id)) return 0;
  const after = prestigeAt(copy);
  return Math.max(0, (after - before) / Math.max(1e-12, rate(copy)));
}

export function buyAll(s, maxCost = EARLY_COST) {
  let bought = 0;
  for (let guard = 0; guard < 64; guard++) {
    const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap && costOf(s, n) <= maxCost)
      .sort((a, b) => costOf(s, b) - costOf(s, a));
    if (!opts.length || !buy(s, opts[0].id)) break;
    bought++;
  }
  return bought;
}

export function seedGain(s) {
  if (!canHarvest(s)) return 0;
  const need = prestigeAt(s);
  // Pay for depth past the rung, not for the rung itself: sqrt keeps the haul
  // sub-linear, so pushing deeper is worth more but never runs away. The seed
  // upgrades multiply *rate* (linear in rung count), never the haul itself --
  // a multiplicative haul is the feedback loop that inflates the economy.
  const depth = s.totalSap / need;
  const rebuild = HAUL_REBUILD_BONUS * Math.max(0, depth - 1)
    * Math.max(0, 1 - (depth - 1) / HAUL_REBUILD_SPAN);
  let g = 2 * Math.sqrt(depth) + rebuild;
  if (owned(s, 'fruit')) g *= 1.5;
  // Sweet Rot and Mycorrhiza were dead rows until #829: their advertised
  // "+1x seeds per rung" was never applied to the haul. A fractional step
  // keeps the row alive without the frequency loop a full multiplier creates
  // (full strength is 86 Harvests in 20 min, spam at 1.802 FUN).
  g *= 1 + SEED_GAIN_STEP * (seedGainMul(s) - 1);
  // The haul is capped so no single Harvest can inflate the economy, but the
  // cap is a ceiling on *depth*, and 40 was measured wrong for the deep end:
  // design/deep.mjs reads hold 40 at depth 541 paying exactly 40 -- at the cap,
  // so a push past it bought nothing. 40 was called inert on 2026-12-16 by
  // sweeping cap 50/60 on the *best* policy, which never gets near it; the
  // deepest push does. 50 is the measured point that pays depth (hold 40 reads
  // 46 seeds) while fun.mjs (1.8671, hold 6, 391 seeds), sim.mjs and
  // strategy.mjs --check are all bit-identical, so nothing shallow moved.
  g = Math.min(50, Math.floor(g));
  if (s.harvests === 0) g = Math.max(g, FIRST_HARVEST_SEEDS);
  return g;
}

export function harvest(s) {
  const g = seedGain(s);
  if (!g) return 0;
  grown(s);   // the tree being traded is the largest one yet, by definition
  const kept = { seeds: s.seeds + g, seedUp: s.seedUp, harvests: s.harvests + 1,
                 drip: s.drip, dripSeeds: s.dripSeeds, scions: s.scions || 0,
                 bestNodes: s.bestNodes, bestRate: s.bestRate };
  const keptNodes = {};
  if (rung(s, 'dry')) for (const [id, k] of Object.entries(s.counts)) keptNodes[id] = k;
  const fresh = newGame();
  Object.assign(s, fresh, kept);
  if (rung(s, 'dry')) {
    // Dry Season keeps a share of each count, rounded down. There is no "one of
    // each" floor: that floor was the whole effect (a fixed fraction on counts
    // of 1 always keeps the same tree), so scaling the share with the haul
    // moved nothing until a small haul could keep nothing (measured #832).
    const frac = seedKeepFor(s, g);
    for (const [id, k] of Object.entries(keptNodes)) {
      const keep = Math.floor(k * frac);
      if (keep > 0) s.counts[id] = keep;
    }
    for (const n of NODES) if (n.fx.unlock && s.counts[n.id]) s.unlocks[n.fx.unlock] = true;
  }
  return g;
}

// Graft: spend the ready Harvest on a permanent scion instead of seeds. It
// carries the seed bank and the scions, resets the tree and advances the
// ladder exactly as a Harvest does -- the payment is the haul it did not take.
export function graftDepth(s) {
  return canHarvest(s) ? s.totalSap / prestigeAt(s) : 0;
}
export function graft(s) {
  const depth = graftDepth(s);
  if (depth < GRAFT_MIN_DEPTH) return 0;
  const kept = { seeds: s.seeds, seedUp: s.seedUp, harvests: s.harvests + 1,
                 drip: s.drip, dripSeeds: s.dripSeeds, scions: (s.scions || 0) + 1 };
  grown(s);
  kept.bestNodes = s.bestNodes; kept.bestRate = s.bestRate;
  const fresh = newGame();
  Object.assign(s, fresh, kept);
  return 1;
}

export function buySeedUpgrade(s, id) {
  const u = SEED_UPGRADES.find(x => x.id === id);
  if (!u || (u.max && rung(s, id) >= u.max)) return false;
  const c = seedUpgradeCost(s, u);
  if (s.seeds < c) return false;
  s.seeds -= c;
  s.seedUp[id] = rung(s, id) + 1;
  s.lastManual = s.t;
  return true;
}

// Auto-buy (Trellis): spend on anything affordable, cheapest first.
export function autoBuy(s) {
  if (!has(s, 'auto')) return 0;
  let bought = 0;
  // Tend, do not take over: after TRELLIS_WAIT without a purchase by hand,
  // Trellis stops and leaves the next branch for the player. Without the pause
  // it buys through the stall and the player has nothing to do.
  for (let guard = 0; guard < 50 && s.t - s.lastManual <= TRELLIS_WAIT; guard++) {
    const options = NODES
      .filter(n => available(s, n) && costOf(s, n) <= s.sap)
      .sort((a, b) => costOf(s, a) - costOf(s, b));
    if (!options.length) break;
    if (!buy(s, options[0].id, true)) break;
    bought++;
  }
  return bought;
}

// Advance the simulation `dt` seconds. Returns sap earned.
export function tick(s, dt) {
  if (!(dt > 0)) return 0;
  // Cap dt per step so a long offline stretch stays linear, never a jump.
  let earned = 0;
  let left = dt;
  while (left > 0) {
    const step = Math.min(left, 1);
    const r = rate(s) * step;
    s.sap += r; s.totalSap += r; earned += r;
    // The drip pays whole seeds as they accrue: seeds are counted, so the
    // counter and the shop's prices stay integers and the fraction carries.
    if (s.harvests > 0) {
      const left = SEED_DRIP_BUDGET - s.dripSeeds - s.drip;
      if (left > 0) {
        s.drip += Math.min(SEED_DRIP * s.harvests * step, left);
        const whole = Math.floor(s.drip);
        if (whole > 0) { s.seeds += whole; s.dripSeeds += whole; s.drip -= whole; }
      }
    }
    s.t += step;
    left -= step;
    if (has(s, 'auto')) autoBuy(s);
  }
  return earned;
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export function fmt(v) {
  if (!isFinite(v)) return '∞';
  if (v < 1000) return Number.isInteger(v) ? String(v) : v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v).toString();
  const raw = v;
  let i = 0;
  while (v >= 1000 && i < SUFFIX.length - 1) { v /= 1000; i++; }
  // Past Dc the loop has no suffix left to spend, and toFixed(0) on the
  // clamped mantissa printed a 24-digit number glued to "Dc".
  if (v >= 1000) return raw.toExponential(2).replace(/\.?0+e/, 'e').replace('e+', 'e');
  return v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0) + SUFFIX[i];
}
