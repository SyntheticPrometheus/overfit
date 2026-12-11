// #832: price Dry Season's keep as a deep choice -- the kept fraction scales
// with the Harvest's own haul, so a patient +15 keeps more of the tree than a
// +2 harvester. Measured on a copy of the shipped tree; nothing in docs/grove is
// touched. First measurement is the 10 h +2/+15 rung pair (strategy.mjs), not FUN.
//
//   DRY=40 g=0.1 D=50 node design/drykeep.mjs
//   DRY   Dry Season's seed cost (40 makes it reachable; 140 is shipped)
//   g     base kept fraction per Dry rung (default 0.1, the shipped step)
//   D     haul divisor: fraction = min(0.75, (0.15 + g*rung) * haul / D)
//   FLOOR=0  drop the "keep one of each" floor (the fraction applies to all)
//   PACE=0.5 pass 5's pacing counterpart, prestigeAt x (1 + 0.5*rung)
//   FULL=1   print the whole strategy.mjs run (all depth rows and claims)
//   PAIR_ONLY=1  run only the depth rows in DEPTHS (default "2,15")
//   FUN=1        also run the FUN ruler
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'drykeep-'));
const DRY = Number(process.env.DRY || 40);
const G = Number(process.env.g || 0.1);
const D = Number(process.env.D || 50);
let game = readFileSync(join(root, 'docs/grove/game.js'), 'utf8');
game = game.replace("{ id: 'dry',   name: 'Dry Season',   cost: 140,",
                    `{ id: 'dry',   name: 'Dry Season',   cost: ${DRY},`);
// The kept fraction is a function of the haul this Harvest just earned, not of
// a flat rung step alone: deep hauls keep a larger share of the tree.
game = game.replace('    const frac = seedKeep(s);',
  `    const frac = Math.min(0.75, (0.15 + ${G} * rung(s, 'dry')) * g / ${D});`);
// FLOOR=0: no "one of each" floor -- the fraction applies to every count, so a
// small haul keeps almost nothing and a deep one keeps a real share.
if (process.env.FLOOR === '0') game = game.replace(
  '      const keep = k > 1 ? Math.max(1, Math.floor(k * frac)) : 1;',
  '      const keep = Math.floor(k * frac);');
// PACE: pass 5's pacing counterpart (prestigeAt x (1 + PACE*rung)), so the
// failing keep-at-40+pacing build can be re-measured with the deep-priced keep.
if (process.env.PACE) game = game.replace('  return Math.max(byHand, floor);',
  `  const b = Math.max(byHand, floor);\n  return b * (1 + ${Number(process.env.PACE)} * rung(s, 'dry'));`);
writeFileSync(join(dir, 'game.js'), game);

const strat = readFileSync(join(root, 'docs/grove/strategy.mjs'), 'utf8')
  .replace("const DEPTHS = [2, 5, 8, 15, 25, 40];",
           `const DEPTHS = (process.env.DEPTHS || '${process.env.FULL ? '2,5,8,15,25,40' : '2,15'}').split(',').map(Number);`)
  .replace("for (const k of DEPTHS) { depth[k] = play({ harvestAt: k }); show(`Harvest at +${k}`, depth[k]); }",
           "for (const k of DEPTHS) { depth[k] = play({ harvestAt: k }); show(`Harvest at +${k}`, depth[k]); }\nif (process.env.PAIR_ONLY) process.exit(0);");
writeFileSync(join(dir, 'strategy.mjs'), strat);
copyFileSync(join(root, 'docs/grove/README.md'), join(dir, 'README.md'));

const out = execFileSync('node', ['strategy.mjs'], {
  cwd: dir, encoding: 'utf8', env: { ...process.env, PAIR_ONLY: process.env.FULL ? '' : '1' },
});
if (process.env.FULL) console.log(out);
const rows = {};
for (const line of out.split('\n')) {
  const m = line.match(/^Harvest at \+(\d+)\s+10m\s+\d+r\s+1h\s+\d+r\s+10h\s+(\d+)r/);
  if (m) rows[m[1]] = Number(m[2]);
}
const ratio = rows[15] && rows[2] ? rows[15] / rows[2] : NaN;
console.log(`DRY=${DRY} g=${G} D=${D}  10h +2=${rows[2]}r +15=${rows[15]}r  depth ratio ${ratio.toFixed(3)}x  ${ratio >= 1.4 ? 'PASS (1.4 gate)' : 'FAIL (1.4 gate)'}`);

if (process.env.FUN === '1') {
  writeFileSync(join(dir, 'fun.mjs'), readFileSync(join(root, 'design/fun.mjs'), 'utf8')
    .replace("from '../docs/grove/game.js';", "from './game.js';"));
  copyFileSync(join(root, 'design/gate.mjs'), join(dir, 'gate.mjs'));
  copyFileSync(join(root, 'design/fun-baseline.json'), join(dir, 'fun-baseline.json'));
  const fun = execFileSync('node', ['fun.mjs'], { cwd: dir, encoding: 'utf8', env: { ...process.env, SECONDS: process.env.SECONDS || '1200' } });
  for (const line of fun.split('\n')) if (/^(best policy|median policy|FUN SCORE|claim:|idle:)/.test(line)) console.log(line);
}
rmSync(dir, { recursive: true, force: true });
