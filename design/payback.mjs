// #1050: is "pays back in X s" a number a player can weigh, and against what?
//
// The pass 32 panel named one line on three of four sheets -- "Bough 765B at 79 s
// vs Skyroot 8.50T at 0.66 s" -- and could not weigh it. Both numbers are
// paybacks (price / the marginal sap/s one more copy adds); neither is the wait
// to afford the node, and at minute 6 the player's actual question is the wait.
// This replays the transcript's live policy (`design/transcript.mjs`, cheapest
// first, hold HOLD seeds at a human look cadence) and prints, per minute, for
// every node the page shows: price, wait (price / the tree's rate), the marginal
// gain, payback (price / gain), and payback / wait -- the factor by which the
// two seconds-numbers disagree.
//
//   node design/payback.mjs --minutes 10 [--hold 5] [--json true]
//
// `--json true` prints one row object per line, last, for a caller.
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
const { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap,
        canHarvest, seedGain, harvest, rate, fmt, marginalRate, payback,
        secondsTo, seedUpgradeCost, SEED_UPGRADES, rung } =
  await import('../docs/grove/game.js');

const MINUTES = Number(args.minutes || 10);
const HOLD = Number(args.hold || 5);
const DT = 0.25;

let sd = Number(args.seed || 12345);
const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
const lookGap = () => Math.min(4, Math.max(0.4, Math.exp(Math.log(1.5) + 0.35 * (rnd() * 2 - 1))));

const s = newGame();
let t = 0, nextLook = 0, minute = 1;
const rows = [];

// What the page shows as "next in the tree": available nodes you do not own yet,
// cheapest first, four of them.
function visible() {
  const own = new Set(NODES.filter(n => s.counts[n.id]).map(n => n.id));
  return NODES.filter(n => available(s, n) && !own.has(n.id))
    .sort((a, b) => costOf(s, a) - costOf(s, b)).slice(0, 4);
}

function sample() {
  return visible().map(n => {
    const wait = secondsTo(s, n);
    const pay = payback(s, n.id);
    return { minute, id: n.id, name: n.name, price: costOf(s, n),
             wait, gain: marginalRate(s, n.id), payback: pay,
             ratio: Number.isFinite(pay) && wait > 0 ? pay / wait : Infinity };
  });
}

while (t < MINUTES * 60) {
  tick(s, DT);
  t += DT;
  const atMinute = Math.floor((t - 1e-9) / 60) + 1;
  if (atMinute >= minute) {
    const r = sample();
    if (r.length) {
      rows.push(...r);
      const line = r.map(x => `${x.name} ${fmt(x.price)} wait ${fmt(x.wait)}s pay ${fmt(x.payback)}s`);
      console.log(`Minute ${minute}  rate ${fmt(rate(s))}/s  |  ${line.join('  ·  ')}`);
    }
    minute = atMinute + 1;
  }
  if (t < nextLook) continue;
  nextLook = t + lookGap();
  for (let g = 0; g < 20; g++) {
    const o = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
      .sort((a, b) => costOf(s, a) - costOf(s, b));
    if (!o.length || !buy(s, o[0].id)) break;
  }
  for (const u of SEED_UPGRADES) {
    if ((!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u)) buySeedUpgrade(s, u.id);
  }
  if (!NODES.some(n => available(s, n) && costOf(s, n) <= s.sap)) tap(s);
  if (canHarvest(s) && seedGain(s) >= HOLD) harvest(s);
}

// Does payback rank the shop differently from the wait? If it does on any
// minute, the two numbers are not interchangeable and the page must name which
// one it prints -- the panel read a payback as a wait for exactly that reason.
let disagree = 0, compared = 0;
const byMinute = new Map();
for (const r of rows) {
  if (!Number.isFinite(r.payback) || !(r.wait > 0)) continue;
  if (!byMinute.has(r.minute)) byMinute.set(r.minute, []);
  byMinute.get(r.minute).push(r);
}
for (const [, list] of byMinute) {
  if (list.length < 2) continue;
  compared++;
  const cheapByWait = [...list].sort((a, b) => a.wait - b.wait)[0].id;
  const cheapByPayback = [...list].sort((a, b) => a.payback - b.payback)[0].id;
  if (cheapByWait !== cheapByPayback) disagree++;
}
const ratios = rows.filter(r => Number.isFinite(r.ratio)).map(r => r.ratio).sort((a, b) => a - b);
const median = ratios.length ? ratios[Math.floor(ratios.length / 2)] : NaN;
console.log(`\n${rows.length} node-minutes, ${compared} minutes with >= 2 weighable rows; ` +
  `cheapest-by-wait != cheapest-by-payback on ${disagree}/${compared}; ` +
  `payback/wait median ${Number.isFinite(median) ? median.toFixed(1) : 'n/a'}x ` +
  `(range ${ratios.length ? ratios[0].toFixed(1) : '-'}..${ratios.length ? ratios[ratios.length - 1].toFixed(1) : '-'})`);
if (args.json === 'true') for (const r of rows) console.log(JSON.stringify(r));
