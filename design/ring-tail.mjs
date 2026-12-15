// Reproducible proof for task #950: is the Ring-tail granularity worth 4-8
// fewer Harvests? Pass 19 measured it with a throw-away harness; this script
// rebuilds both arms from docs/grove/game.js at run time, one edit (the Ring
// entry -> n sub-rungs on the same 2.2x-per-doubling curve), and runs fun.mjs's
// own policy loop over each. n=0 must reproduce design/fun-baseline.json
// exactly or the harness is not measuring the shipped game.
//
//   node design/ring-tail.mjs                 # n = 0,2,8 table
//   node design/ring-tail.mjs --emit /tmp/x   # write the two variant game.js
//
// The sub-rung price: original buys cost R*g^k over one doubling (g=2.2). n
// rungs must sum to the same R, so price_i = R*(g-1)/1.2 * g^i with
// g = 2.2^(1/n) and each mul = 2^(1/n); max 400n.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { medianRound, spamWorse } from './gate.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'docs', 'grove', 'game.js');
const R = 2e12, G0 = 2.2, MAX = 400;
const SECONDS = Number(process.env.SECONDS || 1200), DT = 0.25;
const HOLDS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 30, 34, 38, 40];
const RMODE = process.env.RING_MODE || 'perdouble';
const emitAt = process.argv.indexOf('--emit');
const emit = emitAt >= 0 ? process.argv[emitAt + 1] : null;

function variantSource(n) {
  const src = fs.readFileSync(SRC, 'utf8');
  if (!n) return src;
  const g = Math.pow(G0, 1 / n), mul = Math.pow(2, 1 / n), p0 = R * (g - 1) / 1.2;
  const baseGrow = RMODE === 'perdouble' ? G0 : g;
  const base = i => RMODE === 'constant' ? p0 : p0 * Math.pow(g, i);
  const cap = RMODE === 'wide' ? MAX * n : MAX;
  const lines = Array.from({ length: n }, (_, i) =>
    `  { id: 'ring${i + 1}', name: 'Ring ${i + 1}/${n}', cost: ${base(i)}, growth: ${baseGrow}, ` +
    `max: ${cap}, repeat: true, parents: [${i ? `'ring${i}'` : `'sky'`}], x: 88, y: 4, ` +
    `desc: 'x${mul.toFixed(4)} sap/s each', fx: { mul: ${mul} } },`).join('\n');
  return src.replace(/^  \{ id: 'ring'.*$/m, lines);
}

async function load(n) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grove-ring-'));
  const file = path.join(dir, 'game.js');
  const code = variantSource(n);
  fs.writeFileSync(file, code);
  if (emit && n) fs.writeFileSync(path.join(emit, `game-ring${n}.js`), code);
  return { dir, g: await import(new URL(file, 'file://').href + '?v=' + Date.now()) };
}

function play(G, hold) {
  const { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap, rung, harvest,
    seedGain, canHarvest, seedUpgradeCost, SEED_UPGRADES, rate, prestigeAt } = G;
  const s = newGame();
  let seeds = 0, harvests = 0, idle = 0, maxIdle = 0, lastH = null;
  const rounds = [];
  for (let t = 0; t < SECONDS; t += DT) {
    tick(s, DT);
    const canBuy = NODES.some(n => available(s, n) && costOf(s, n) <= s.sap)
      || SEED_UPGRADES.some(u => (!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u));
    if (!canBuy) { tap(s); idle += DT; } else idle = 0;
    let bought = 0;
    for (const u of SEED_UPGRADES) if (s.seeds >= seedUpgradeCost(s, u) && buySeedUpgrade(s, u.id)) bought++;
    for (let guard = 0; guard < 50; guard++) {
      const opts = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
        .sort((a, b) => costOf(s, b) - costOf(s, a));
      if (!opts.length || !buy(s, opts[0].id)) break;
      bought++;
    }
    if (bought) idle = 0;
    maxIdle = Math.max(maxIdle, idle);
    if (canHarvest(s) && seedGain(s) >= hold) {
      const g = harvest(s);
      if (g) {
        seeds += g; harvests++;
        if (lastH !== null) rounds.push(t - lastH);
        lastH = t;
      }
    }
  }
  return { hold, seeds: seeds + s.dripSeeds, harvests, maxIdle, rounds, rate: rate(s), rung: prestigeAt(s) };
}

function score(rows) {
  const best = [...rows].sort((a, b) => b.seeds - a.seeds)[0];
  const median = [...rows].sort((a, b) => a.seeds - b.seeds)[Math.floor(rows.length / 2)];
  const equiv = (a, b) => Math.abs(a - b) / Math.max(1, a) < 0.05;
  const falseChoice = rows.filter(r => r !== best && equiv(r.seeds, best.seeds)).length / rows.length;
  const dv = best.seeds / Math.max(1, median.seeds) - 1;
  const fun = Math.log1p(dv) * (1 - falseChoice) * 1 / (1 + best.maxIdle / 90);
  return { best, median, dv, falseChoice, fun, medianRound: medianRound(best.rounds), spam: spamWorse(best.rounds).length > 0 };
}

if (emit) fs.mkdirSync(emit, { recursive: true });
const arms = [];
for (const n of (process.env.ARMS || '0,2,8').split(',').map(Number)) {
  const { dir, g } = await load(n);
  const rows = HOLDS.map(h => play(g, h));
  arms.push({ n, ...score(rows), dir });
}
const base = JSON.parse(fs.readFileSync(path.join(HERE, 'fun-baseline.json'), 'utf8'));
const a0 = arms[0];
const ok = a0.fun.toFixed(4) === base.fun.toFixed(4) && a0.best.seeds === base.bestSeeds
  && a0.median.seeds === base.medianSeeds && a0.best.harvests === 62 && Math.round(a0.best.maxIdle) === base.idleSeconds;
console.log(`self-check n=0: FUN ${a0.fun.toFixed(4)} (baseline ${base.fun}), best ${a0.best.seeds}/${a0.best.harvests} ` +
  `(baseline ${base.bestSeeds}/62), median ${a0.median.seeds} (${base.medianSeeds}), idle ${a0.best.maxIdle}s (${base.idleSeconds}) ` +
  `-> ${ok ? 'MATCH' : 'MISMATCH'}`);
console.log('\n n   FUN    best/harv  median  dHarvest  idle  medRound  verdict');
for (const a of arms) {
  console.log(` ${String(a.n).padStart(2)}  ${a.fun.toFixed(4)}  ${String(a.best.seeds).padStart(3)}/${String(a.best.harvests).padStart(3)}` +
    `     ${String(a.median.seeds).padStart(3)}    ${a.n ? (a.best.harvests - a0.best.harvests).toString().padStart(3) : '  0'}    ` +
    ` ${a.best.maxIdle.toFixed(1)}s   ${a.medianRound.toFixed(1)}s   ${a.spam ? 'SPAM' : 'ok'}`);
}
console.log(`\ncost of granularity: ${arms.slice(1).map(a => `n=${a.n} ${a0.best.harvests - a.best.harvests} Harvests, idle ${a.best.maxIdle}s`).join('; ')}`);
if (!ok) process.exit(1);
