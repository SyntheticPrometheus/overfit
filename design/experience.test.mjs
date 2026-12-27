// node --test design/experience.test.mjs
// Pins the experiential probe's definitions (first-seen only, minute buckets,
// novelty and competence independent) and its falsifier -- including the red
// test: the shipped tree must separate a shop that stops teaching, or the
// number is decorative and this file goes red.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMeter, observe, rowsOf, totals, falsifier, play,
         CUT_COST, DEAD_SHARE, DISCRIMINATION_MIN } from './experience.mjs';
import { NODES } from '../docs/grove/game.js';

test('an id is counted once, even when a Harvest re-prices the shop', () => {
  const m = makeMeter();
  const item = { id: 'node:roots1', novel: true, affordable: true };
  for (const t of [0.25, 1, 240, 600]) observe(m, t, [item]);
  assert.deepEqual(totals(m), { novel: 1, competence: 1 });
  assert.equal(m.competent.get('node:roots1'), 1);   // the minute it was first seen
});

test('first-seen is per id, not per tick: two ids at different times stay apart', () => {
  const m = makeMeter();
  observe(m, 10, [{ id: 'a', novel: true, affordable: false }]);
  observe(m, 130, [{ id: 'a', novel: true, affordable: true }, { id: 'b', novel: true, affordable: true }]);
  const rows = rowsOf(m, 3);
  assert.deepEqual(rows.map(r => [r.novel, r.competence]), [[1, 0], [0, 0], [1, 2]]);
});

test('novelty and competence are separate events', () => {
  const m = makeMeter();
  observe(m, 0, [{ id: 'x', novel: false, affordable: true }]);    // reachable, not yet joined the shop
  observe(m, 61, [{ id: 'x', novel: true, affordable: true }]);
  assert.deepEqual(totals(m), { novel: 1, competence: 1 });
  assert.equal(m.novel.get('x'), 2);
  assert.equal(m.competent.get('x'), 1);
});

test('a row is the minute the event happened, at the boundary', () => {
  const m = makeMeter();
  observe(m, 59.75, [{ id: 'early', novel: true, affordable: true }]);
  observe(m, 60, [{ id: 'late', novel: true, affordable: true }]);
  const [first, second] = rowsOf(m, 2);
  assert.equal(first.competence, 1);
  assert.equal(second.competence, 1);
});

// Fixtures for the rule, built from the falsifier's own vocabulary: `rows` and
// the three totals it reads.
const fixture = (over = {}) => ({
  rows: [{ min: 1, novel: 4, competence: 4 }, { min: 2, novel: 2, competence: 2 },
         { min: 3, novel: 1, competence: 1 }, { min: 4, novel: 0, competence: 0 }],
  novel: 7, competence: 7,
  meter: { novel: new Map([['a', 1], ['b', 1], ['c', 2], ['d', 2], ['e', 3]]) },
  ...over,
});
const deadOk = { novel: 1, competence: 1 };

test('the falsifier passes a tree that teaches more than the cut shop', () => {
  assert.deepEqual(falsifier(fixture(), fixture({ novel: 3, competence: 3 }), deadOk), []);
});

test('identical readings are falsified: a ruler that cannot see content', () => {
  const fails = falsifier(fixture(), fixture(), deadOk);
  assert.equal(fails.length, 2);
  assert.match(fails[0], /competence cannot see content/);
  assert.match(fails[1], /novelty cannot see content/);
});

test('novelty concentrated in one minute is a spike, not a rate', () => {
  const spike = fixture({ meter: { novel: new Map([['a', 1], ['b', 1], ['c', 1]]) } });
  assert.deepEqual(falsifier(spike, fixture({ novel: 0, competence: 0 }), deadOk),
    ['novelty arrives in 1 minute(s): the tree shows its content all at once, ' +
     'so "new per minute" is a spike and not a rate']);
});

test('a player who never buys cannot score like one who does', () => {
  const dead = { novel: 7, competence: 7 };
  assert.ok(falsifier(fixture(), fixture({ novel: 3, competence: 3 }), dead)
    .some(f => /measuring time, not choice/.test(f)));
  assert.equal(DEAD_SHARE, 0.25);
  assert.equal(DISCRIMINATION_MIN, 3);
});

// The red test: the shipped tree, played the same way, must teach more ids than
// a copy whose shop stops at CUT_COST. If the probe ever stops separating them,
// this fails before the number is quoted in a log entry.
test('end to end: the shipped tree separates a shop that stops teaching', () => {
  const shipped = play({ seconds: 300 });
  const cut = play({ nodes: NODES.filter(n => n.cost <= CUT_COST), seconds: 300 });
  assert.ok(shipped.novel > cut.novel, `${shipped.novel} novel vs ${cut.novel} on the cut shop`);
  assert.ok(shipped.competence > cut.competence,
    `${shipped.competence} reachable vs ${cut.competence} on the cut shop`);
  const spread = new Set([...shipped.meter.novel.values()]).size;
  assert.ok(spread >= 3, `novelty arrives over ${spread} minute(s)`);
});
