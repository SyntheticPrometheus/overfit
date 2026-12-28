// design/pages.mjs decides whether a push is actually live. These pin the
// verdicts that make the difference between "a page answered" and "this tree
// answered" — the defect behind task #985.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, SERVED } from './pages.mjs';

const HEAD = 'b3f33724d9aaa1b7ee5469f32f8ec5848a9ba029';
const OLD = '34aba3a1949b3179ab32cd1d343e50c8139f74c1';
const now = Date.parse('2026-12-16T12:30:00Z');
const H = n => n.repeat(64).slice(0, 64);

const local = Object.fromEntries(SERVED.map((f, i) => [f, H(String(i + 1))]));
const live = { ...local };
const built = { commit: HEAD, status: 'built', created_at: '2026-12-16T12:21:00Z' };

test('a fresh build whose files match HEAD passes', () => {
  const v = judge({ head: HEAD, originMain: HEAD, build: built, local, live, now });
  assert.equal(v.ok, true, v.problems.join('; '));
});

test('a build from an older commit fails even though the site answers 200', () => {
  const v = judge({ head: HEAD, originMain: HEAD, build: { ...built, commit: OLD, created_at: '2026-12-15T12:23:27Z' }, local, live, now });
  assert.equal(v.ok, false);
  assert.match(v.problems.join('\n'), /newest Pages build is 34aba3a, built 24\.1 h ago, not HEAD b3f3372/);
});

test('an errored build for HEAD fails instead of waiting', () => {
  const v = judge({ head: HEAD, originMain: HEAD, build: { ...built, status: 'errored' }, local, live, now });
  assert.equal(v.ok, false);
  assert.match(v.problems.join('\n'), /is errored, not built/);
});

test('a HEAD that was never pushed fails', () => {
  const v = judge({ head: HEAD, originMain: OLD, build: built, local, live, now });
  assert.equal(v.ok, false);
  assert.match(v.problems.join('\n'), /not origin\/main/);
});

test('a live file that differs from HEAD fails and names the file', () => {
  const v = judge({ head: HEAD, originMain: HEAD, build: built, local, live: { ...live, 'grove/game.js': H('f') }, now });
  assert.equal(v.ok, false);
  assert.match(v.problems.join('\n'), /grove\/game\.js: live ffffffff != HEAD 44444444/);
});

test('a file missing from the live site fails rather than being skipped', () => {
  const v = judge({ head: HEAD, originMain: HEAD, build: built, local, live: { ...live, 'grove/ui.js': null }, now });
  assert.equal(v.ok, false);
  assert.match(v.problems.join('\n'), /grove\/ui\.js: not fetched/);
});

test('every file served under docs/grove is compared, not just the six the page loads', async () => {
  const fs = await import('node:fs');
  const onDisk = fs.readdirSync(new URL('../docs/grove/', import.meta.url)).sort();
  const compared = SERVED.filter(f => f.startsWith('grove/')).map(f => f.slice(6)).sort();
  assert.deepEqual(compared, onDisk, 'a file in docs/grove is served but never compared with HEAD');
});
