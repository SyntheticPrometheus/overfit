// #834: the buyer's order is the lever, not another fill. Copies the shipped
// tree + the FUN ruler, then swaps fun.mjs's "most expensive affordable first"
// shopping policy for an alternative, so both the baseline and the compound
// build are measured on the same policy family.
//
//   ORDER=dear|cheap|roi  SAVE=s  SEEDORDER=table|cheap  PREFIX=cost  P=1 G=1
//   PREFIX=250000  model the one-tap early-tree button: buy only nodes at or
//                  under that price (docs/grove game.js EARLY_COST), nothing dearer
//   ORDER=dear  the shipped policy (most expensive affordable node)
//   ORDER=cheap cheapest affordable node (the game's own autoBuy order)
//   ORDER=roi   the node with the highest log(rate gain) per sap
//   SAVE=s      buy nothing when an unaffordable node is within s seconds
//   SEEDORDER=cheap buys the cheapest seed rung first (README's advice) rather
//               than the SEED_UPGRADES table order
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'buyorder-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));

let game = readFileSync(join(root, 'docs/grove/game.js'), 'utf8');
game = game.replace('export function prestigeAt(s) {', 'const PACE_P = Number(process.env.P || 0);\nexport function prestigeAt(s) {')
  .replace('  return Math.max(byHand, floor);\n}', '  const b = Math.max(byHand, floor);\n  return PACE_P ? b * Math.pow(seedGainMul(s), PACE_P) : b;\n}')
  .replace("  if (owned(s, 'fruit')) g *= 1.5;", "  if (process.env.G === '1') g *= seedGainMul(s);\n  if (owned(s, 'fruit')) g *= 1.5;");
writeFileSync(join(dir, 'game.js'), game);

const block = `    let bought = 0;
    const ORDER = process.env.ORDER || 'dear';
    const SAVE = Number(process.env.SAVE || 0);
    const seedOrder = process.env.SEEDORDER === 'cheap'
      ? [...SEED_UPGRADES].sort((a, b) => seedUpgradeCost(s, a) - seedUpgradeCost(s, b))
      : SEED_UPGRADES;
    for (const u of seedOrder) if (s.seeds >= seedUpgradeCost(s, u) && buySeedUpgrade(s, u.id)) bought++;
    for (let guard = 0; guard < 50; guard++) {
      const PREFIX = Number(process.env.PREFIX || 0);
      const aff = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap
        && (!PREFIX || costOf(s, n) <= PREFIX));
      if (!aff.length) break;
      const price = n => costOf(s, n);
      const r0 = rate(s);
      const gain = n => {
        const t = { ...s, counts: { ...s.counts } };
        t.counts[n.id] = (t.counts[n.id] || 0) + 1;
        return Math.log(Math.max(1e-12, rate(t) / r0));
      };
      const pick = arr => {
        if (ORDER === 'cheap') return [...arr].sort((a, b) => price(a) - price(b))[0];
        if (ORDER === 'roi') return [...arr].sort((a, b) => gain(b) / price(b) - gain(a) / price(a))[0];
        return [...arr].sort((a, b) => price(b) - price(a))[0];
      };
      if (SAVE > 0) {
        const soon = NODES.filter(n => available(s, n) && !aff.includes(n))
          .map(n => ({ t: (price(n) - s.sap) / Math.max(1e-12, rate(s)) }))
          .sort((a, b) => a.t - b.t)[0];
        if (soon && soon.t <= SAVE) break;
      }
      const best = pick(aff);
      if (!buy(s, best.id)) break;
      bought++;
    }`;
let fun = readFileSync(join(root, 'design/fun.mjs'), 'utf8');
const old = fun.match(/    let bought = 0;[\s\S]*?bought\+\+;\n    \}/)[0];
fun = fun.replace(old, block).replace("from '../docs/grove/game.js';", "from './game.js';");
writeFileSync(join(dir, 'fun.mjs'), fun);
// gate.mjs imports the game too, so the copy needs the same rewrite: without it
// the run died ERR_MODULE_NOT_FOUND /tmp/docs/grove/game.js the day gate.mjs
// gained that import (measured 2026-12-15).
writeFileSync(join(dir, 'gate.mjs'), readFileSync(join(root, 'design/gate.mjs'), 'utf8')
  .replace("from '../docs/grove/game.js';", "from './game.js';"));
await import(pathToFileURL(join(dir, 'fun.mjs')).href);
