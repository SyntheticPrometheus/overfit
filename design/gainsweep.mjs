// 2-D sweep: where the gain stays alive but not spammy (task #863, #829 pass 10).
//
// The #829 fix multiplies a Harvest's haul by the rot/myc multiplier instead of
// adding a flat number. At full strength (q=1) that turns the seed rows into a
// feedback loop: FUN 1.802 but 86 Harvests in 20 min, refused by the spam gate.
// A fractional step `g *= 1 + q*(seedGainMul(s)-1)` keeps the rows alive without
// the loop, and the second axis is the rung's length: RUNG_SECONDS buys Harvest
// frequency back. Pass 10 found FUN ~1.58 at q=.25/62 Harvests and FUN 1.552 at
// q=.20/rung 18/60 -- one point apart on both axes -- so this prints the grid
// instead of guessing the point between them.
//
//   node design/gainsweep.mjs                  # coarse grid
//   QS=0.20,0.21,0.22 RUNGS=17.7,17.8,17.9 node design/gainsweep.mjs
//   node design/gainsweep.mjs --depth          # + 10 h +2/+15 for passing rows
//
// The shipped tree is never touched: each point is measured in a copy, with the
// same fun.mjs/strategy.mjs the daily rulers use, so a number here is comparable
// with design/fun-baseline.json.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const QS = (process.env.QS || '0.15,0.18,0.20,0.22,0.24,0.25,0.26,0.28,0.30').split(',').map(Number);
const RUNGS = (process.env.RUNGS || '17.5,17.75,18.0,18.25,18.5').split(',').map(Number);
const LADDERS = (process.env.LADDERS || '2.5').split(',').map(Number);
const DEPTH = process.argv.includes('--depth');
const BASELINE = 1.5823;
const SPAM = 60;

const pristine = readFileSync(join(ROOT, 'docs/grove/game.js'), 'utf8');
const RUNG_LINE = /export const RUNG_SECONDS = [\d.]+;/;
const LADDER_LINE = /export const LADDER = [\d.]+;/;
const ANCHOR = "  if (owned(s, 'fruit')) g *= 1.5;";
if (!RUNG_LINE.test(pristine) || !pristine.includes(ANCHOR)) {
  console.error('game.js no longer has the lines this sweep patches: re-read it before sweeping');
  process.exit(2);
}

// The replacement is built whose text is asserted, so a template edit fails
// loudly instead of silently measuring q=0.
function source(q, rungSec, ladder = 2.5) {
  const src = pristine
    .replace(RUNG_LINE, `export const RUNG_SECONDS = ${rungSec};`)
    .replace(LADDER_LINE, `export const LADDER = ${ladder};`)
    .replace(ANCHOR, `${ANCHOR}\n  g *= 1 + ${q} * (seedGainMul(s) - 1);`);
  if (src === pristine || !src.includes(`g *= 1 + ${q} * (seedGainMul(s) - 1);`)) {
    throw new Error('patch did not apply — game.js moved');
  }
  return src;
}

const dir = mkdtempSync(join(tmpdir(), 'gainsweep-'));
try {
  cpSync(join(ROOT, 'docs/grove'), join(dir, 'docs/grove'), { recursive: true });
  cpSync(join(ROOT, 'design'), join(dir, 'design'), { recursive: true });
  const game = join(dir, 'docs/grove/game.js');
  const play = (q, rungSec, ladder) => {
    writeFileSync(game, source(q, rungSec, ladder));
    const out = execFileSync(process.execPath, ['design/fun.mjs'], {
      cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, SECONDS: '1200' },
    });
    const fun = Number(out.match(/FUN SCORE ([\d.]+)/)[1]);
    const [, hold, seeds, harvests] = out.match(/best policy: hold (\d+) \((\d+) seeds, (\d+) harvests\)/);
    const idle = Number(out.match(/idle: (\d+)s longest/)[1]);
    return { q, rungSec, ladder, fun, hold: +hold, seeds: +seeds, harvests: +harvests, idle };
  };
  const rows = [];
  for (const ladder of LADDERS) for (const q of QS) for (const rungSec of RUNGS) {
    rows.push(play(q, rungSec, ladder));
  }
  rows.sort((a, b) => b.fun - a.fun);
  console.log(`q x RUNG_SECONDS — FUN must be >= ${BASELINE}, Harvests <= ${SPAM}\n`);
  console.log('    q  rung  ladder   FUN  hold  best/median  harvests  idle');
  for (const r of rows) {
    const ok = r.fun >= BASELINE && r.harvests <= SPAM;
    console.log(`${String(r.q).padStart(5)}  ${String(r.rungSec).padStart(4)}  ${String(r.ladder).padStart(6)}  ${r.fun.toFixed(3)}` +
      `  ${String(r.hold).padStart(4)}  ${String(r.seeds + '/' + Math.round(r.seeds / 6)).padStart(11)}` +
      `  ${String(r.harvests).padStart(8)}  ${String(r.idle).padStart(4)}${ok ? '  PASS' : ''}`);
  }
  if (DEPTH) {
    console.log('\n10 h depth on passing rows (strategy.mjs: +2 / +15 rungs, gate 1.4x):');
    for (const r of rows.filter(r => r.fun >= BASELINE && r.harvests <= SPAM).slice(0, 6)) {
      writeFileSync(game, source(r.q, r.rungSec, r.ladder));
      const out = execFileSync(process.execPath, ['docs/grove/strategy.mjs'], {
        cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      const a = Number(out.match(/\n\+2 +10h +(\d+)r/)[1]);
      const b = Number(out.match(/\n\+15 +10h +(\d+)r/)[1]);
      console.log(`  q=${r.q} rung=${r.rungSec} ladder=${r.ladder}: +2 ${a} / +15 ${b} = ${(b / a).toFixed(2)}x  ${(b / a) >= 1.4 ? 'PASS' : 'FAIL'}`);
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
