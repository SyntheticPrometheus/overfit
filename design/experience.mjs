// The experiential probe beside fun.mjs: what the *player* meets, not how wide
// the choice space is. `fun.mjs` measures choice-space spread (best policy over
// median) and costs 0 tokens, but it cannot tell a build that doles out choices
// over ten minutes from one that shows the whole shop at t=0 with the same
// spread. research/psychology-of-human-fun.md §11 asks for exactly one cheap
// probe per build, deterministic, no LLM: (a) novelty count, (b) competence
// delta. This file is (b) with (a) printed beside it.
//
//   node design/experience.mjs              # 10 simulated minutes, one row/min
//   node design/experience.mjs --check      # the falsifier: does the ruler see content?
//   SECONDS=600 HOLD=15 node design/experience.mjs
//
// Definitions, fixed so a later session cannot quietly move them:
//   novelty      = a choice id (tree node or seed upgrade) seen for the *first*
//                  time on the screen as something you could buy: a node the
//                  moment its gate opens, a seed upgrade the moment it is first
//                  bought (it is visible from the start, so seeing it is not news).
//   competence   = a choice id that was out of reach (cost above what you have)
//                  and becomes affordable for the *first* time.
// Both are first-seen sets, so a Harvest that resets prices cannot re-teach the
// same id and the per-minute columns sum to a total bounded by the shop size.
// That is what makes the number comparable across builds and windows.
import { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap,
         harvest, seedGain, canHarvest, seedUpgradeCost, SEED_UPGRADES, rung } from '../docs/grove/game.js';

const SECONDS = Number(process.env.SECONDS || 600);
// The policy fun.mjs's own sweep ranks best in this window: hold 6 hauls 197
// seeds in 600 s against 31 at hold 15 (measured with the probe's first run,
// 2026-12-25). It is an env var because the best hold moves with the window --
// at 1200 s the sweep picks 15 -- so the two rulers must be pointed at the same
// policy explicitly rather than each assuming its own.
const HOLD = Number(process.env.HOLD || 6);
const DT = 0.25;
export const MINUTE = 60;

// Pure accounting, so design/experience.test.mjs can pin it without a game.
export function makeMeter() {
  return { novel: new Map(), competent: new Map() };
}

// items: [{ id, novel: bool, affordable: bool }] for every choice in the shop.
export function observe(meter, t, items) {
  const min = Math.floor(t / MINUTE) + 1;
  for (const it of items) {
    if (it.novel && !meter.novel.has(it.id)) meter.novel.set(it.id, min);
    if (it.affordable && !meter.competent.has(it.id)) meter.competent.set(it.id, min);
  }
}

export function rowsOf(meter, minutes) {
  const rows = [];
  for (let m = 1; m <= minutes; m++) {
    let n = 0, c = 0;
    for (const v of meter.novel.values()) if (v === m) n++;
    for (const v of meter.competent.values()) if (v === m) c++;
    rows.push({ min: m, novel: n, competence: c });
  }
  return rows;
}

export const totals = meter => ({ novel: meter.novel.size, competence: meter.competent.size });

// The same bot fun.mjs plays, so the two rulers read the same session: buy the
// dearest affordable node, Harvest at a HOLD-seed haul, tap when nothing is
// affordable. `nodes` is a parameter only so the falsifier can hand it a shop
// that stops teaching (the cut control).
export function play({ nodes = NODES, hold = HOLD, seconds = SECONDS } = {}) {
  const s = newGame();
  const meter = makeMeter();
  let harvests = 0, firstH = null;
  for (let t = 0; t < seconds; t += DT) {
    tick(s, DT);
    // Sample *before* buying: the bot spends every tick and drains sap below the
    // next price, so a sample taken after the shopping loop never sees the
    // affordability that made the purchase happen (first run: competence read 0
    // for a session that bought 23 ids). Reading the screen before acting is
    // also what the player does.
    observe(meter, t, [
      ...nodes.map(n => ({ id: 'node:' + n.id,
                           novel: available(s, n),
                           affordable: available(s, n) && costOf(s, n) <= s.sap })),
      ...SEED_UPGRADES.map(u => ({ id: 'seed:' + u.id,
                                   novel: rung(s, u.id) > 0,
                                   affordable: s.seeds >= seedUpgradeCost(s, u) })),
    ]);
    for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u)) buySeedUpgrade(s, u.id);
    for (let guard = 0; guard < 50; guard++) {
      const opts = nodes.filter(n => available(s, n) && costOf(s, n) <= s.sap)
        .sort((a, b) => costOf(s, b) - costOf(s, a));
      if (!opts.length || !buy(s, opts[0].id)) break;
    }
    if (!nodes.some(n => available(s, n) && costOf(s, n) <= s.sap)
        && !SEED_UPGRADES.some(u => s.seeds >= seedUpgradeCost(s, u))) tap(s);
    if (canHarvest(s) && seedGain(s) >= hold) {
      if (harvest(s)) { harvests++; if (firstH === null) firstH = t; }
    }
  }
  return { meter, harvests, firstH, rows: rowsOf(meter, Math.round(seconds / MINUTE)), ...totals(meter) };
}

// ---- the falsifier -------------------------------------------------------
// A ruler that cannot separate a build from a copy of it that stops teaching is
// decorative. Two controls, both deterministic, both run in --check:
//
//   cut   the shop ends at Cambium (cost <= 700): same opening, no mid-session
//         content. A real competence delta must fall when the content does, so
//         the shipped tree's competence and novelty totals must each beat the
//         cut control by DISCRIMINATION_MIN ids.
//   tap   a player who never buys (tap only): tapping alone earns sap, so the
//         three cheapest nodes are reachable by hand and a zero expectation
//         would be a lie about the game. The question is whether the count
//         tracks *choice* or merely time, so the test is a share: the tapper
//         must reach less than DEAD_SHARE of what the shipped session reached
//         (measured 3 against 23, 13%).
//
// The thresholds are set from the *shape* of the shop, not from a run: the cut
// removes 16 of 24 nodes, so a ruler that sees ids must lose at least a third of
// them (3 is a floor under noise, not a tuned number). Red test:
// design/experience.test.mjs runs the same comparison end to end.
export const CUT_COST = 700;
export const DISCRIMINATION_MIN = 3;
export const DEAD_SHARE = 0.25;

export function falsifier(shipped, cut, dead) {
  const fails = [];
  if (shipped.competence - cut.competence < DISCRIMINATION_MIN) {
    fails.push(`competence cannot see content: ${shipped.competence} ids became reachable on the ` +
      `tree and ${cut.competence} on a shop that stops at ${CUT_COST} sap (needs +${DISCRIMINATION_MIN})`);
  }
  if (shipped.novel - cut.novel < DISCRIMINATION_MIN) {
    fails.push(`novelty cannot see content: ${shipped.novel} ids against ${cut.novel} on the cut ` +
      `shop (needs +${DISCRIMINATION_MIN})`);
  }
  const spread = new Set([...shipped.meter.novel.values()]).size;
  if (spread < DISCRIMINATION_MIN) {
    fails.push(`novelty arrives in ${spread} minute(s): the tree shows its content all at once, ` +
      `so "new per minute" is a spike and not a rate`);
  }
  for (const [name, d, ship] of [['competence', dead.competence, shipped.competence],
                                 ['novelty', dead.novel, shipped.novel]]) {
    if (d >= Math.max(1, ship * DEAD_SHARE)) {
      fails.push(`a player who never buys still scores ${d} ${name} against ${ship} ` +
        `(${(100 * d / Math.max(1, ship)).toFixed(0)}%): the count is measuring time, not choice`);
    }
  }
  return fails;
}

const tapOnly = seconds => {
  const s = newGame();
  const meter = makeMeter();
  for (let t = 0; t < seconds; t += DT) {
    tick(s, DT);
    observe(meter, t, NODES.map(n => ({ id: 'node:' + n.id, novel: available(s, n),
                                        affordable: available(s, n) && costOf(s, n) <= s.sap })));
  }
  return { meter, rows: rowsOf(meter, Math.round(seconds / MINUTE)), ...totals(meter) };
};

const main = () => {
  const shipped = play();
  console.log(`policy = harvest at a ${HOLD}-seed haul, buy dearest affordable` +
    `   window ${SECONDS}s   FUN's ruler is choice-space spread; this one is the session\n`);
  console.log('min  novel  competence  (ids seen for the first time that minute)');
  for (const r of shipped.rows) {
    console.log(`${String(r.min).padStart(3)}  ${String(r.novel).padStart(5)}  ${String(r.competence).padStart(10)}`);
  }
  console.log(`\n${shipped.novel} novel ids, ${shipped.competence} ids became reachable, ` +
    `${shipped.harvests} harvests, first at ${shipped.firstH === null ? 'never' : shipped.firstH.toFixed(0) + 's'}`);

  if (!process.argv.includes('--check')) return;
  const cut = play({ nodes: NODES.filter(n => n.cost <= CUT_COST) });
  const dead = tapOnly(SECONDS);
  const fails = falsifier(shipped, cut, dead);
  for (const f of fails) console.log('FAIL  ' + f);
  if (fails.length) {
    console.log('\nFALSIFIED: this probe is not a metric yet. Do not quote it as one.');
    process.exit(1);
  }
  console.log(`\nPASS  the ruler sees content: competence ${shipped.competence} vs ${cut.competence} ` +
    `on a shop cut at ${CUT_COST} sap, novelty ${shipped.novel} vs ${cut.novel} over ` +
    `${new Set([...shipped.meter.novel.values()]).size} minutes, a tap-only player reads ` +
    `${dead.novel}/${dead.competence}`);
};

if (import.meta.url === `file://${process.argv[1]}`) main();
