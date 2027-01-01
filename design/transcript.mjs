// What a player actually sees, minute by minute, for the audience panel.
//
// The panel must not read the source, the metric, or the design log: it reads a
// screen. So this prints only what the page shows -- sap, income, the nodes you
// can afford and what they cost, the seeds you hold, and whether a Harvest is
// available and for how much -- plus one line per minute for what "you" did.
// Actions are taken at human cadence (a look every ~1.5 s, lognormal), because
// a transcript generated at bot cadence answers a question nobody asked.
//
// Three variants, identical except for what they take away:
//   --variant live   you choose when to Harvest (hold HOLD seeds)
//   --variant dead   the game Harvests for you the instant it is legal, so the
//                    only decision a player has is which node to buy
//   --variant choice the live schedule with the plan/away copy removed: every
//                    Harvest decision is still yours, but the screen no longer
//                    says "Choice: ..." or what the away time pays, so a panel
//                    prices the words and not the decision (task #1172)
// `--variant dead` is the panel's negative control. A judge that cannot tell it
// from the live build is not measuring entertainment.
//
//   node design/transcript.mjs --variant live --minutes 8
//   node design/transcript.mjs --variant dead --minutes 8 --seed 7
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
// `--game PATH` reads a throw-away variant built by design/ring-tail.mjs. The
// default is the shipped tree, so every existing call is unchanged.
const { newGame, NODES, available, costOf, buy, buySeedUpgrade, tick, tap,
        canHarvest, seedGain, harvest, prestigeAt, rate, fmt, node,
        seedUpgradeCost, SEED_UPGRADES, rung, payback, paybackLabel, secondsToHarvest,
        graftDepth, scionMul, SCION_RUNG, GRAFT_MIN_DEPTH, has, forkPriced,
        branchAhead } =
  await import(args.game ? new URL(args.game, import.meta.url).href : '../docs/grove/game.js');
const VARIANT = args.variant || 'live';
// The screen lines that argue for a decision, as distinct from the decision.
const COPY = VARIANT !== 'choice';
// `--narrative off` prints the screen only. It is the cue-blind arm: the panel
// must still separate the builds without the "the game Harvested for you" line,
// or the first panel was reading a sentence and not a game.
const NARRATIVE = args.narrative !== 'off';
const MINUTES = Number(args.minutes || 10);
const HOLD = Number(args.hold || 5);
// `--order dearest` is the FUN policy's buying order, needed to reach the Ring
// tail inside a transcript window; the default cheapest-first is the human reading order.
const ORDER = args.order === 'dearest' ? -1 : 1;
const DT = 0.25;

let sd = Number(args.seed || 12345);
const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
const lookGap = () => Math.min(4, Math.max(0.4, Math.exp(Math.log(1.5) + 0.35 * (rnd() * 2 - 1))));

const s = newGame();
let t = 0, nextLook = 0, minute = 1;
const events = [];           // actions since the last printed minute
let harvestChoices = 0;      // minutes where waiting was a real option
let stats = { buys: 0, taps: 0, seedBuys: 0, harvests: 0, harvestGains: [] };

function screen() {
  const owned = NODES.filter(n => s.counts[n.id]).map(n => `${n.name}${n.repeat ? ' x' + s.counts[n.id] : ''}`);
  const next = NODES.filter(n => available(s, n) && !owned.includes(n.name))
    .sort((a, b) => costOf(s, a) - costOf(s, b)).slice(0, 4)
    // Name the seconds (#1050): ⏱ marked both a payback and the wait for a
    // Harvest, and the panel read the payback as a wait -- Bough's 79 s is
    // recoup time, its wait for the sap is a tenth of that.
    .map(n => { const lab = paybackLabel(s, n);
      return `${n.name} ${fmt(costOf(s, n))} (${lab.text})${costOf(s, n) <= s.sap ? ' *' : ''}`; });
  const shop = SEED_UPGRADES.filter(u => !u.max || rung(s, u.id) < u.max)
    .map(u => ({ u, c: seedUpgradeCost(s, u), r: rung(s, u.id) }))
    .sort((a, b) => a.c - b.c).slice(0, 4)
    .map(x => `${x.u.name} ${x.c}${x.r ? ' (x' + x.r + ')' : ''}${s.seeds >= x.c ? ' *' : ''}`);
  // The Harvest is a choice the page names while you are still holding: seeds
  // and a fresh tree, or a Graft and a shallower rung (and no seeds). Showing
  // only a countdown left minutes 6-8 with nothing to weigh between purchases.
  // The panel must read the copy the page prints, not a second copy of it:
  // until task #1242 this file re-typed the fork line, so a priced fork could
  // ship and score as the unpriced one. `forkPriced` is now the single source.
  const plan = !COPY ? null : !has(s, 'harvest') ? null : forkPriced(s).text;
  const away = !COPY ? null : has(s, 'offline')
    ? `Away: the tree keeps growing at ${fmt(rate(s) * (rung(s, 'deep') ? 1 : 0.5))}/s while you are gone`
    : null;
  // The tree branches, but a flat list of next nodes read as the same rebuy
  // list (minute 4, task #1277). Name the children of the next purchases, from
  // the board's own parent/child edges, so the fork is visible before it is bought.
  const branch = !COPY ? [] : branchAhead(s).map(b => {
    const kids = b.children.map(c => c.name);
    return `${b.node.name} \u2192 ${kids.join(' or ')}`;
  });
  return [
    `Sap ${fmt(s.sap)} (${fmt(rate(s))}/s)  ·  Seeds ${s.seeds}  ·  ` +
      (canHarvest(s) ? `HARVEST ready for +${seedGain(s)} seeds`
                     : `next Harvest at ${fmt(prestigeAt(s))} total sap (⏱${fmt(secondsToHarvest(s))}s of income away)`),
    `Tree owned: ${owned.join(', ') || 'just the Seed'}`,
    ...(plan ? [`${canHarvest(s) ? 'Choice' : 'Decision ahead'}: ${plan} · holding keeps the tree intact`] : []),
    ...(away ? [away] : []),
    `Next in the tree: ${next.join(' · ') || 'nothing new visible'}`,
    ...(branch.length ? [`Branch ahead: ${branch.join(' · ')}`] : []),
    `Seed shop (kept across runs): ${shop.join(' · ')}`,
  ];
}

const firstMinute = [];
while (t < MINUTES * 60) {
  tick(s, DT);
  t += DT;
  const atMinute = Math.floor((t - 1e-9) / 60) + 1;
  if (atMinute >= minute) {
    firstMinute.push({ minute, screen: screen(), events: events.splice(0) });
    minute = atMinute + 1;
  }
  if (t < nextLook) continue;
  nextLook = t + lookGap();

  // shopping: cheapest-first, the order a human reads a shop in
  for (let g = 0; g < 20; g++) {
    const o = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
      .sort((a, b) => ORDER * (costOf(s, a) - costOf(s, b)));
    if (!o.length || !buy(s, o[0].id)) break;
    events.push(`bought ${o[0].name}`);
    stats.buys++;
  }
  for (const u of SEED_UPGRADES) {
    if ((!u.max || rung(s, u.id) < u.max) && s.seeds >= seedUpgradeCost(s, u)) {
      buySeedUpgrade(s, u.id);
      events.push(`spent seeds on ${u.name}`);
      stats.seedBuys++;
    }
  }
  const nothing = !NODES.some(n => available(s, n) && costOf(s, n) <= s.sap);
  if (nothing) { const v = tap(s); events.push(`tapped Rain (+${fmt(v)} sap)`); stats.taps++; }

  if (canHarvest(s)) {
    if (VARIANT === 'dead') {
      const g = harvest(s);
      if (g) { events.push(`the game Harvested for you (+${g} seeds)`); stats.harvests++; stats.harvestGains.push(g); }
    } else if (seedGain(s) >= HOLD) {
      harvestChoices++;
      const g = harvest(s);
      if (g) { events.push(`you Harvested (+${g} seeds)`); stats.harvests++; stats.harvestGains.push(g); }
    } else {
      harvestChoices++;   // waiting was live: the choice existed on screen
    }
  }
}

if (!firstMinute.length || firstMinute[firstMinute.length - 1].minute !== minute - 1) {
  firstMinute.push({ minute: minute - 1, screen: screen(), events: events.splice(0) });
}

function compress(list) {
  const counts = new Map(), order = [];
  for (const e of list) {
    const k = e.replace(/\(.*\)$/, '').trim();   // drop the amount, keep the act
    if (!counts.has(k)) { counts.set(k, { n: 0, first: e }); order.push(k); }
    counts.get(k).n++;
  }
  return order.map(k => { const c = counts.get(k); return c.n > 1 ? `${c.first.replace(/\(.*\)$/, '').trim()} x${c.n}` : c.first; });
}

const out = [];
out.push(`GROVE -- what the screen showed you, one block per minute (~${MINUTES} min).`);
out.push(`Each block is the page at that minute, then what you did before the next one.`);
out.push('');
for (const m of firstMinute) {
  out.push(`Minute ${m.minute}`);
  for (const line of m.screen) out.push('  ' + line);
  if (NARRATIVE && m.events.length) out.push('  You: ' + compress(m.events).join('; '));
}
out.push('');
out.push(`(end of transcript)`);
console.log(out.join('\n'));

// Structural facts the scorer reads; the panel never sees them.
if (args.json === 'true') {
  console.log(JSON.stringify({ variant: VARIANT, minutes: MINUTES, harvestChoices,
    buys: stats.buys, taps: stats.taps, harvests: stats.harvests,
    harvestGains: stats.harvestGains }));
}
