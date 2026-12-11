// #833: reproduce one fun.mjs policy and print its idle stretches with the
// state that caused them, so a "fill" is aimed at the node the bot was saving
// for instead of a guessed gap. Read-only: imports the shipped game.
//
//   HOLD=6 node design/wall.mjs        # compound-tree hold-6 trace
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// Same two knobs as gapfill, applied to a copy so the shipped tree stays clean.
const root = fileURLToPath(new URL('..', import.meta.url));
let src = readFileSync(join(root, 'docs/grove/game.js'), 'utf8');
src = src.replace('export function prestigeAt(s) {', 'const PACE_P = Number(process.env.P || 0);\nexport function prestigeAt(s) {')
  .replace('  return Math.max(byHand, floor);\n}', '  const b = Math.max(byHand, floor);\n  return PACE_P ? b * Math.pow(seedGainMul(s), PACE_P) : b;\n}')
  .replace("  if (owned(s, 'fruit')) g *= 1.5;", "  if (process.env.G === '1') g *= seedGainMul(s);\n  if (owned(s, 'fruit')) g *= 1.5;");
const dir = mkdtempSync(join(tmpdir(), 'wall-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
writeFileSync(join(dir, 'game.js'), src);
const { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap,
         rung, harvest, seedGain, canHarvest, seedUpgradeCost, SEED_UPGRADES,
         rate, prestigeAt } = await import(pathToFileURL(join(dir, 'game.js')).href);

const HOLD = Number(process.env.HOLD || 6);
const SECONDS = Number(process.env.SECONDS || 1200);
const DT = 0.25;
const s = newGame();
let seeds = 0, harvests = 0, idle = 0, since = null, sap0 = 0, rate0 = 0;
const spells = [];
for (let t = 0; t < SECONDS; t += DT) {
  tick(s, DT);
  const canBuy = NODES.some(n => available(s, n) && costOf(s, n) <= s.sap)
    || SEED_UPGRADES.some(u => (!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u));
  if (!canBuy) {
    if (idle === 0) { since = t; sap0 = s.sap; rate0 = rate(s); }
    tap(s); idle += DT;
  } else idle = 0;
  let bought = 0;
  for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u) && buySeedUpgrade(s, u.id)) bought++;
  for (let guard = 0; guard < 50; guard++) {
    const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
      .sort((a, b) => costOf(s, b) - costOf(s, a));
    if (!opts.length || !buy(s, opts[0].id)) break;
    bought++;
  }
  if (bought && idle > 0) { spells.push({ t: since, d: idle, sap: sap0, rate: rate0, bought: true }); idle = 0; }
  if (canHarvest(s) && seedGain(s) >= HOLD) { const g = harvest(s); if (g) { seeds += g; harvests++; } }
}
console.log(`hold ${HOLD}: ${seeds} seeds, ${harvests} harvests, rate ${rate(s).toExponential(2)}`);
// The next node the bot could not afford, priced at the spell's start.
for (const sp of spells) console.log(
  `  t=${sp.t.toFixed(1)} ${sp.d.toFixed(1)}s  sap ${sp.sap.toExponential(2)} rate ${sp.rate.toExponential(2)}` +
  ` -> ${sp.bought ? 'ended in a purchase' : 'next: ' + NODES.filter(n => n.cost > sp.sap)
    .sort((a, b) => a.cost - b.cost).slice(0, 2).map(n => `${n.id}@${n.cost.toExponential(1)}`).join(', ')}`);
