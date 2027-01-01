// The Graft is the Harvest's second axis (task #987): it must cost the haul,
// carry the seed bank and the scions, and shorten the next rung. These are the
// three claims the deep.mjs policy family depends on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { newGame, graft, harvest, prestigeAt, scionMul, seedGain, harvestAdvice } from '../docs/grove/game.js';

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

// The fork priced (task #1242): the 2026-12-29 panel's four raters named the
// same gap -- the choice was on the page every minute, its numbers were not.
// The numbers are arithmetic, so they are pinned against the constants that
// produce them rather than against a string someone typed.
import { scionLadder, SCION_RUNG, SCION_FLOOR, haulAtRung,
         nextHarvestSeeds, nextHarvestAtDepth, forkPriced, fmt } from '../docs/grove/game.js';

test('the scion ladder compounds: 0.60, 0.36, 0.22 over three rungs', () => {
  const s = newGame();
  const l = scionLadder(s);
  assert.equal(l.length, 3);
  assert.ok(Math.abs(l[0] - SCION_RUNG) < 1e-12);
  assert.ok(Math.abs(l[1] - SCION_RUNG ** 2) < 1e-12);
  assert.ok(Math.abs(l[2] - SCION_RUNG ** 3) < 1e-12);
  // the button's price and the ladder's first rung are the same number
  assert.ok(Math.abs(l[0] - scionMul(s) * SCION_RUNG) < 1e-12);
  // ... and it is compounded, not repeated: two grafts already hold a scion
  const twice = { ...s, scions: 2 };
  const l2 = scionLadder(twice);
  assert.ok(Math.abs(l2[0] - SCION_RUNG ** 3) < 1e-12);
  assert.ok(Math.abs(l2[0] - scionMul(twice) * SCION_RUNG) < 1e-12);
  assert.ok(l2[0] < l[0], 'a scion already taken makes the next cut deeper');
});

test('the ladder never prices a graft below the floor', () => {
  const s = { ...newGame(), scions: 40 };
  for (const m of scionLadder(s, 5)) assert.equal(m, SCION_FLOOR);
});

// A save past its first Harvest: the 11-seed Germinate floor is a different
// number on the same line, so it is asserted separately below.
function mid() { const s = ready(); s.harvests = 2; s.totalSap = 3 * prestigeAt(s); return s; }

test('a Harvest at the rung pays the rung, not the push', () => {
  const s = mid();                         // depth 3
  assert.equal(seedGain(s) > 2, true, 'the push pays more than the rung');
  assert.equal(haulAtRung(s), 2, 'depth 1 is 2 * sqrt(1)');
  // and the first Harvest keeps its Germinate + Thin Bark floor
  const first = newGame(); first.unlocks.harvest = true;
  assert.equal(haulAtRung(first), 11);
});

test('the next Harvest pays the rung, and pays the push only if you push again', () => {
  const s = mid();                         // depth 3
  assert.equal(nextHarvestSeeds(s), 2, 'the next rung at depth 1 pays the floor');
  assert.ok(nextHarvestSeeds(s) < seedGain(s), 'a reset at the bare rung pays less than this push');
  assert.equal(nextHarvestAtDepth(s), seedGain(s), 'pushing as deep again pays this haul');
});

test('the fork line carries all three numbers and the compounded cut', () => {
  const s = mid();
  const f = forkPriced(s);
  assert.equal(f.now, seedGain(s));
  assert.equal(f.rung, 2);
  assert.ok(f.text.includes(`+${fmt(f.now)} seeds, tree resets`));
  // task #1244: the numbers end in a recommendation, and it is the line's first
  // words -- a rater who wanted "whether to Harvest now or wait" must not have
  // to infer it from the prices.
  assert.ok(f.advice.kind === 'now' || f.advice.kind === 'wait');
  assert.ok(f.text.startsWith(f.advice.text), `the decision leads the line: ${f.text}`);
  assert.ok(f.text.includes(`next +${fmt(f.next)} at its rung`));
  // task #1277 ask 1: the cost is words before the compounded numbers -- what
  // this Harvest gives up, and how much shallower the next rung is.
  assert.ok(f.text.includes(`Graft: gives up +${fmt(f.now)} seeds, next rung 40% shallower`),
    'the cost is named in words: ' + f.text);
  assert.ok(f.text.includes('\u00d70.60\u2192\u00d70.36\u2192\u00d70.22'),
    'the compounded cut is on the line: ' + f.text);
  // before the rung the same line prices the wait and the haul it buys
  const w = { ...newGame(), unlocks: { harvest: true }, totalSap: 100 };
  const g = forkPriced(w);
  assert.equal(g.now, 0);
  assert.ok(g.text.startsWith('Wait '), g.text);
  assert.ok(g.text.includes('at the rung'));
  // The recommendation is arithmetic, not mood: it reads the same on the same
  // state, and it says "Harvest now" only when pushing a rung pays too little
  // or costs past a minute.
  assert.deepEqual(harvestAdvice(w), harvestAdvice(w));
  const rich = { ...newGame(), unlocks: { harvest: true }, totalSap: 12 * prestigeAt(newGame()) };
  rich.totalSap = 12 * prestigeAt(rich);
  assert.equal(harvestAdvice(rich).kind, 'now', 'a 6817 s wait to gain a seed is not a wait');
  // no Harvest unlock, no line: the fork must not appear before Bloom
  assert.equal(forkPriced(newGame()).text, '');
});

// The panel reads `design/transcript.mjs`, not the page, and that file used to
// re-type the fork line -- so a priced fork could ship and still be scored as
// the unpriced one. This is the class, not the instance: the transcript must
// carry the same copy `forkPriced` prints.
test('the transcript the panel reads carries the priced fork', () => {
  const out = execFileSync(process.execPath,
    ['design/transcript.mjs', '--variant', 'live', '--minutes', '4'],
    { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.ok(out.includes('at the rung'), 'the transcript prices the Harvest: ' + out.slice(0, 400));
  assert.ok(out.includes('next rung 40% shallower'),
    'and what the Graft costs and buys, in words');
  assert.ok(out.includes('Branch ahead: Spiral \u2192 Bough or Skyroot'),
    'and the branch the next purchase opens is visible, not just its price');
  assert.ok(out.includes('\u00d70.60\u2192\u00d70.36\u2192\u00d70.22'),
    'and the compounded scion cut');
});
