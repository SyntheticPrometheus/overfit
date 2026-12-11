// #831: measure a tree that is not shipped, without editing the shipped one.
// Copies docs/grove/game.js + design/fun.mjs, applies the knobs, runs fun.mjs
// from the copy so the FUN ruler is byte-identical to the daily one.
//
//   P=0.5 G=1 GAP=vein node design/gapfill.mjs
//   P   rung exponent: prestigeAt *= seedGainMul(s)^P   (pass 4's pacing lever)
//   G=1 the #829 gain placement: seedGain *= seedGainMul before the 40 cap
//   GAP a node inserted between Sapwood and Heartwood (see GAPS)
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'gapfill-'));
let game = readFileSync(join(root, 'docs/grove/game.js'), 'utf8');
game = game.replace('export function prestigeAt(s) {', 'const PACE_P = Number(process.env.P || 0);\nexport function prestigeAt(s) {')
  .replace('  return Math.max(byHand, floor);\n}', '  const b = Math.max(byHand, floor);\n  return PACE_P ? b * Math.pow(seedGainMul(s), PACE_P) : b;\n}')
  .replace('  if (owned(s, \'fruit\')) g *= 1.5;', '  if (process.env.G === \'1\') g *= seedGainMul(s);\n  if (owned(s, \'fruit\')) g *= 1.5;');
// The node goes in before BY_ID is built, so children can name it.
game = game.replace('const BY_ID = new Map(', `const GAPS = {
  vein:     { id: 'vein', name: 'Vein', cost: 6000, growth: 1.6, max: 6, repeat: true, parents: ['sapwood'], x: 50, y: 51, desc: 'x1.15 sap/s each', fx: { mul: 1.15 } },
  bark2:    { id: 'bark2', name: 'Inner Bark', cost: 6500, parents: ['sapwood'], x: 50, y: 51, desc: 'x1.6 sap/s', fx: { mul: 1.6 } },
  sapflow:  { id: 'sapflow', name: 'Sap Flow', cost: 5000, growth: 1.45, max: 5, repeat: true, parents: ['sapwood'], x: 50, y: 51, desc: '+40 sap/s each', fx: { flat: 40 } },
  channel:  { id: 'channel', name: 'Sap Channel', cost: 5200, parents: ['sapwood'], x: 50, y: 51, desc: 'Heartwood costs 30% less', fx: {} },
  deepfill: { id: 'deepfill', name: 'Deep Grain', cost: 1.2e11, growth: 1.5, max: 8, repeat: true, parents: ['spir'], x: 30, y: 12, desc: 'x1.15 sap/s each', fx: { mul: 1.15 } },
};
const GAP = process.env.GAP || 'none';
if (GAP !== 'none') NODES.splice(NODES.findIndex(x => x.id === 'crown'), 0, GAPS[GAP]);
const BY_ID = new Map(`)
  .replace('  if (owned(s, \'channel\'))', '  if (owned(s, \'channel\'))');
// The Heartwood discount lives in costOf.
game = game.replace('  let c = n.cost * Math.pow(n.growth || 1, s.counts[n.id] || 0);', '  let c = n.cost * Math.pow(n.growth || 1, s.counts[n.id] || 0);\n  if (n.id === \'heart\' && owned(s, \'channel\')) c *= 0.7;');
writeFileSync(join(dir, 'game.js'), game);
writeFileSync(join(dir, 'fun.mjs'), readFileSync(join(root, 'design/fun.mjs'), 'utf8').replace("from '../docs/grove/game.js';", "from './game.js';"));
copyFileSync(join(root, 'design/gate.mjs'), join(dir, 'gate.mjs'));
await import(pathToFileURL(join(dir, 'fun.mjs')).href);
