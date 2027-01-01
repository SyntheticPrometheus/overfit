import { NODES, SEED_UPGRADES, newGame, rate, fmt, costOf, available, owned, buy,
         tap, tapValue, tick, canHarvest, seedGain, harvest, graft, graftDepth, scionMul, SCION_RUNG, buySeedUpgrade, has,
         prestigeAt, rung, seedUpgradeCost, seedRungGain, SEED_DRIP, SEED_DRIP_BUDGET,
         buyAll, payback, marginalRate, secondsTo, EARLY_COST,
         contribution, secondsToHarvest, rungAway, grown, paybackLabel, forkPriced,
         nodeGainText } from './game.js';

const $ = id => document.getElementById(id);
const SAVE = 'grove.v1';

let s = load();
const els = new Map();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE));
    if (!raw) return newGame();
    const g = Object.assign(newGame(), raw.s);
    g.counts = raw.s.counts || { seed: 1 };
    g.unlocks = raw.s.unlocks || {};
    g.seedUp = raw.s.seedUp || {};
    // Offline growth: only with the Crown node, at half rate, capped at 8h.
    const away = Math.min(8 * 3600, Math.max(0, (Date.now() - (raw.at || Date.now())) / 1000));
    if (has(g, 'offline') && away > 60) {
      const mul = rung(g, 'deep') ? 1 : 0.5;
      const gain = rate(g) * away * mul;
      g.sap += gain; g.totalSap += gain;
      setTimeout(() => hint(`while you were away: +${fmt(gain)} sap (${Math.round(away / 60)} min)`), 400);
    }
    return g;
  } catch { return newGame(); }
}

let saveAt = 0;
function save() {
  try { localStorage.setItem(SAVE, JSON.stringify({ s, at: Date.now() })); } catch {}
}

function hint(t) { $('hint').textContent = t; }

// ---- build the tree once -------------------------------------------------
const svg = $('links');
const tree = $('tree');
const board = document.createElement('div');
board.id = 'board';
board.appendChild(svg);
tree.appendChild(board);

// ---- geometry ------------------------------------------------------------
// 14 levels of 40px circles need 616px of height, which no phone board has, so
// the raw y% used to squash rows on top of each other (y=4 and y=13 centres
// 2.8px apart at 844x390). Rows are now slots spaced by the node size: the size
// is fitted to the board, and only when the fit drops below FLOOR does the
// board grow and scroll, so no two nodes can ever touch.
const ROWS = [...new Set(NODES.map(n => n.y))].sort((a, b) => a - b);
const RANK = new Map(ROWS.map((y, i) => [y, i]));
// One level, ordered left to right, is one slot of the transposed landscape
// board: the node that sat left of its sibling in a row sits above it in a
// column, so the tree keeps its reading order when it turns on its side.
const LEVELS = ROWS.map(y => NODES.filter(n => n.y === y).sort((a, b) => a.x - b.x));
const WIDEST = Math.max(...LEVELS.map(l => l.length));
const GAP = 3, FLOOR = 24, MAX = 56;
let size = MAX, at = new Map(), pctX = () => 0, pctY = () => 0;

function layout() {
  const view = tree.clientHeight;
  const W = tree.clientWidth;
  if (!view || !W) return;
  // A board wider than it is tall has no height to spend on 14 rows: at 844x390
  // the rows fitted to 24px (FLOOR) and the board grew to 378px inside an 87px
  // window, so Skyroot was ~4 screens of scroll (task #942). Landscape
  // transposes the tree — the 14 levels spend the long axis and the widest level
  // (4 nodes) the short one — and the fit, FLOOR and the growth stay as they are.
  // The shop is a drawer on every phone board (style.css), so this box is the
  // whole screen there: with the shop inline a 390x844 phone had a 390x339 tree,
  // which read as landscape and transposed the portrait board (task #1090).
  const land = W > view * 1.1;
  // The 14 levels spend the long axis in both orientations (columns when the
  // board is landscape, rows when it is portrait) and the widest level (WIDEST
  // nodes) the short one, so the long axis is fitted to 14 slots and the short
  // one to WIDEST. Portrait used to fit its SHORT axis to the level count, which
  // asked 14 rows to share the 390px width and drew 25px nodes on a 390x844
  // phone (task #1090).
  const across = ROWS.length;                   // slots along the long axis
  const fitLong = ((land ? W : view) - (across - 1) * GAP) / across;
  const fitShort = ((land ? view : W) - (WIDEST - 1) * GAP) / WIDEST;
  size = Math.min(MAX, fitLong, fitShort);
  // Portrait grows the board and scrolls rather than draw a node under a finger.
  // Landscape cannot scroll sideways, so there the long axis caps the size
  // outright and only the WIDEST-slot short axis is allowed to overflow.
  const scroll = !land && size < FLOOR;
  if (scroll) size = FLOOR;
  // the height holds WIDEST slots when the board is landscape and all 14 rows
  // when it is portrait
  const tall = land ? WIDEST : across;
  const H = land || scroll ? Math.max(view, tall * size + (tall - 1) * GAP) : view;
  board.style.height = `${H}px`;
  document.documentElement.style.setProperty('--node', `${size}px`);
  const app = $('app'), foot = document.querySelector('footer');
  if (app && foot) app.style.setProperty('--foot', `${foot.offsetHeight}px`);
  at = new Map();
  if (land) {
    const pitch = (W - size) / Math.max(1, across - 1);
    // Turn the portrait board clockwise, not anticlockwise: the Seed leaves the
    // bottom edge for the left one, so the tree grows rightwards and the node you
    // tap is the one you read first.
    LEVELS.forEach((list, c) => {
      const tall = list.length * size + (list.length - 1) * GAP;
      const first = (H - tall) / 2 + size / 2;
      list.forEach((n, i) => at.set(n.id, [
        (size / 2 + (across - 1 - c) * pitch) / W * 100,
        (first + i * (size + GAP)) / H * 100,
      ]));
    });
  } else {
    const pitch = (H - size) / Math.max(1, across - 1);
    for (const n of NODES) at.set(n.id, [
      (size / 2 + (W - size) * n.x / 100) / W * 100,
      (size / 2 + RANK.get(n.y) * pitch) / H * 100,
    ]);
  }
  pctX = id => at.get(id)[0];
  pctY = id => at.get(id)[1];
  for (const n of NODES) {
    const el = els.get(n.id);
    if (!el) continue;
    el.style.left = `${pctX(n.id)}%`;
    el.style.top = `${pctY(n.id)}%`;
  }
  for (const line of svg.children) {
    line.setAttribute('x1', pctX(line.dataset.from)); line.setAttribute('y1', pctY(line.dataset.from));
    line.setAttribute('x2', pctX(line.dataset.to)); line.setAttribute('y2', pctY(line.dataset.to));
  }
}

for (const n of NODES) {
  for (const p of n.parents) {
    const pn = NODES.find(x => x.id === p);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', pn.x); line.setAttribute('y1', pn.y);
    line.setAttribute('x2', n.x); line.setAttribute('y2', n.y);
    line.dataset.to = n.id; line.dataset.from = p;
    svg.appendChild(line);
  }
  const b = document.createElement('button');
  b.className = 'node locked';
  b.dataset.id = n.id;
  b.innerHTML = `<span>${n.name}</span><small></small>`;
  b.addEventListener('click', () => click(n));
  board.appendChild(b);
  els.set(n.id, b);
}

function click(n) {
  if (owned(s, n.id) && !n.repeat) return;
  if (!available(s, n)) return;
  const c = costOf(s, n);
  if (s.sap < c) { hint(`${n.name}: needs ${fmt(c)} sap — ${n.desc}`); return; }
  buy(s, n.id);
  const el = els.get(n.id);
  el.classList.remove('bought'); void el.offsetWidth; el.classList.add('bought');
  hint(`${n.name} — ${n.desc}`);
  save(); draw();
}

// One tap re-buys the early tree (Roots..Trellis), which a hand otherwise
// re-taps every minute after a Harvest. It is the measured-best cheap-first
// order and it never spends past EARLY_COST, so a held saving is untouched.
$('growall').addEventListener('click', () => {
  const n = buyAll(s);
  hint(n ? `grew ${n} node${n === 1 ? '' : 's'} — the early tree is back` : 'nothing in reach to grow yet');
  save(); draw();
});

// A short landscape board opens the shop over the tree instead of under it
// (task #942): in the flow it left 87px of height for 14 levels, so the shop is
// a drawer there and this button is the way in and out of it.
const shopbtn = $('shopbtn');
shopbtn.addEventListener('click', () => {
  const open = $('app').classList.toggle('shopopen');
  shopbtn.setAttribute('aria-expanded', String(open));
});

$('rain').addEventListener('click', () => {
  const v = tap(s);
  hint(`rain: +${fmt(v)} sap`);
  save(); draw();
});

$('harvest').addEventListener('click', doHarvest);
$('graft').addEventListener('click', doGraft);

function doGraft() {
  if (!graft(s)) return;
  hint(`grafted — the next rung is ${Math.round(scionMul(s) * 100)}% of what it was. The tree starts again, and this Harvest paid no seeds.`);
  save(); draw(true);
}

function doHarvest() {
  const g = seedGain(s);
  if (!g) return;
  harvest(s);
  hint(`harvested — +${fmt(g)} seeds. The tree starts again, stronger.`);
  save(); draw(true);
}

// ---- restart (the one action Harvest does not do) ------------------------
// A Harvest keeps your seeds; a restart keeps nothing. So it is the only control
// behind a confirmation, and the dialog is in-page (window.confirm is suppressed
// by some mobile browsers and cannot be styled or focused from the keyboard).
const overlay = $('confirm');
let restoreFocus = null;

function askRestart() {
  if (!overlay.hidden) return;
  restoreFocus = document.activeElement;
  overlay.hidden = false;
  $('ccancel').focus();
}

function closeRestart() {
  if (overlay.hidden) return;
  overlay.hidden = true;
  if (restoreFocus && restoreFocus.focus) restoreFocus.focus();
}

function doRestart() {
  try { localStorage.removeItem(SAVE); } catch {}
  for (const k of Object.keys(s)) delete s[k];
  Object.assign(s, newGame());
  last = performance.now();
  saveAt = 0;
  closeRestart();
  save();
  hint('a bare seed — tap it to begin again');
  draw();
}

$('restart').addEventListener('click', askRestart);
$('ccancel').addEventListener('click', closeRestart);
$('cyes').addEventListener('click', doRestart);
overlay.addEventListener('click', e => { if (e.target === overlay) closeRestart(); });
document.addEventListener('keydown', e => {
  if (overlay.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); closeRestart(); }
});

// ---- draw ----------------------------------------------------------------
function draw() {
  const cur = rate(s);
  $('sap').textContent = fmt(s.sap);
  $('rate').textContent = fmt(cur);
  $('seeds').textContent = fmt(s.seeds);
  // Pass 16 shipped the drip with no line saying why the counter creeps: a
  // number that rises on its own reads as a bug or as a gift, not as the
  // Harvest you just took paying out. Name it, and name when it stops.
  const sw = $('seedword');
  sw.textContent = s.dripSeeds > 0 ? `seeds · drip ${s.dripSeeds}/${SEED_DRIP_BUDGET}` : 'seeds';
  sw.title = s.harvests > 0
    ? `Each Harvest pays ${SEED_DRIP} seeds/s for the rest of this session, up to ${SEED_DRIP_BUDGET}. ${s.dripSeeds} paid so far.`
    : '';

  const ga = $('growall');
  const reach = NODES.filter(n => available(s, n) && costOf(s, n) <= EARLY_COST);
  const afford = reach.filter(n => costOf(s, n) <= s.sap).length;
  ga.hidden = reach.length === 0;
  ga.disabled = afford === 0;
  ga.textContent = afford ? `grow all ·${afford}` : 'grow all';

  const hb = $('harvest');
  // One computed fork feeds both buttons and the plan line, so the number the
  // page prints is the number the label was built from (task #1242).
  const fork = forkPriced(s);
  const g = fork.now;
  hb.hidden = !has(s, 'harvest');
  if (has(s, 'harvest')) {
    // The wait is priced in seconds as well as sap: the panel could compare two
    // purchases but not a purchase against waiting (task #684).
    hb.textContent = g
      ? `Harvest +${g}`
      : `Harvest at ${fmt(prestigeAt(s))} sap \u00b7 ${fmt(secondsToHarvest(s))}s`;
    hb.disabled = !g;
    hb.title = g
      ? `Harvest pays ${g} seeds now; the next pays ${fork.next} at its rung, `
        + `${fork.deep} if you push as deep again`
      : `Harvest needs ${fmt(prestigeAt(s))} sap; at the rung it pays ${fork.rung} seeds`;
  }
  // The Graft is the Harvest's other half, so the page names it for the whole
  // round instead of hiding it until a Harvest is ready (task #1011): the wait
  // is where the choice is weighed, and a button that appears at the decision
  // point reads as a reward, not as a tradeoff.
  const gb = $('graft');
  const depth = graftDepth(s);
  gb.hidden = !has(s, 'harvest');
  if (!gb.hidden) {
    const price = fork.ladder[0] || scionMul(s) * SCION_RUNG;
    const ladder = fork.ladder.map(m => `\u00d7${m.toFixed(2)}`).join(' then ');
    gb.textContent = `Graft \u00d7${price.toFixed(2)}`;
    gb.disabled = depth < 2;
    gb.title = `Trade this Harvest's seeds for a permanent scion: the next rung is ` +
      `${Math.round((1 - price) * 100)}% shallower, and this Harvest pays no seeds. ` +
      `Each graft compounds (${ladder})` +
      (depth < 2 ? ` (needs depth 2\u00d7)` : '');
  }

  // One line naming the decision that is coming and the tree it costs, so the
  // stretch between Harvests is not only shopping (task #1011). The away line is
  // the same number the return-from-away toast pays, visible before you leave.
  const plan = $('plan');
  plan.textContent = fork.text;
  // The countdown names the buy that moves it: a purchase just before a
  // Harvest raises the rung by what it earns, and the page said nothing.
  if (plan.textContent && !g) {
    const near = NODES.filter(n => available(s, n) && costOf(s, n) <= s.sap)
      .sort((a, b) => costOf(s, a) - costOf(s, b))[0];
    const push = near ? rungAway(s, near.id) : 0;
    if (near && push >= 1) plan.textContent += ` \u00b7 buying ${near.name} now moves Harvest +${fmt(push)}s away`;
  }
  // The record of the largest tree this save ever grew, so the rebuild after a
  // Harvest is a climb back to a named height instead of the same opening list
  // with no history (panel gardener, minute 6, three passes).
  if (plan.textContent && s.harvests > 0) {
    const now = NODES.reduce((k, x) => k + (s.counts[x.id] || 0), 0);
    const rec = grown(s);
    plan.textContent += ` \u00b7 best tree ${rec.nodes} nodes${now < rec.nodes ? ` (you have ${now})` : ''}`;
  }
  if (plan.textContent && has(s, 'offline')) plan.textContent += ` \u00b7 away: +${fmt(rate(s) * (rung(s, 'deep') ? 1 : 0.5))}/s`;

  for (const n of NODES) {
    const el = els.get(n.id);
    const own = owned(s, n.id);
    const avail = available(s, n);
    const afford = avail && costOf(s, n) <= s.sap;
    el.className = 'node' + (own && !n.repeat ? ' owned' : afford ? ' ready afford' : avail ? ' ready' : ' locked');
    if (own && n.repeat) el.className += ' owned';
    const small = el.querySelector('small');
    // Every price now carries its payback in seconds (price / the gain one more
    // copy adds at the current tree), so two nodes of different size can be
    // compared against waiting instead of against each other's zeros: the
    // panel asked for this at minute 6 on three separate passes. It names the
    // number, because ⏱ was doing double duty for the Harvest wait (#1050).
    const pay = avail ? payback(s, n.id) : Infinity;
    // The label must name the wait as well as the payback: `aids.test.mjs` pins a
    // pair where buying by payback and buying by wait give opposite orders, so a
    // line showing one number ranks the shop wrong (panel optimizer, minute 4).
    const payTxt = avail && Number.isFinite(pay) ? paybackLabel(s, n).text.replace(' in ', ' ') : '';
    if (own && n.repeat) {
      const k = s.counts[n.id] || 0;
      if (k >= (n.max || 1)) { small.textContent = `×${k} · max`; el.title = `${n.name} — ${n.desc}`; }
      else {
        const c = costOf(s, n);
        const gain = marginalRate(s, n.id);
        small.innerHTML = `×${k} · ${fmt(c)}<br>+${fmt(gain)}/s · ${payTxt}`;
        el.title = `${n.name} ×${k} · next ${fmt(c)} sap · +${fmt(gain)}/s ` +
          `· pays for itself in ${fmt(pay)}s — ${n.desc}`;
      }
    }
    else if (own) {
      // An owned one-off keeps earning, so it shows what it is worth now rather
      // than a tick with no number behind it.
      small.textContent = `✓ +${fmt(contribution(s, n.id))}/s`;
      el.title = `${n.name} — ${n.desc}`;
    }
    else if (avail) {
      // The price and its payback in seconds, and the gain those seconds divide
      // by: an unowned row named the wait but not the payoff (task #1277).
      const gainTxt = nodeGainText(s, n);
      small.innerHTML = `${fmt(costOf(s, n))}<br>${gainTxt ? `${gainTxt} \u00b7 ` : ''}${payTxt}`;
      el.title = `${n.name} — ${fmt(costOf(s, n))} sap (${fmt(secondsTo(s, n))}s of income) ` +
        `${gainTxt ? `\u00b7 ${gainTxt} ` : ''}· pays for itself in ${fmt(pay)}s — ${n.desc}`;
    }
    else if (n.needs && n.parents.every(p => owned(s, p))) small.textContent = `${n.needs} harvests`;
    else small.textContent = '';
  }

  for (const line of svg.children) {
    line.classList.toggle('live', owned(s, line.dataset.to) && owned(s, line.dataset.from));
  }

  const shop = $('seedshop');
  shop.hidden = !(has(s, 'harvest') || s.seeds > 0 || s.harvests > 0);
  if (shop.hidden) { $('app').classList.remove('shopopen'); shopbtn.setAttribute('aria-expanded', 'false'); }
  const canBuy = SEED_UPGRADES.filter(u => !(u.max && rung(s, u.id) >= u.max) &&
    s.seeds >= seedUpgradeCost(s, u)).length;
  shopbtn.hidden = shop.hidden;
  shopbtn.textContent = canBuy ? `seeds ·${canBuy}` : 'seeds';
  shopbtn.classList.toggle('afford', canBuy > 0);
  if (!shop.hidden) {
    const list = $('seedlist');
    list.innerHTML = '';
    for (const u of SEED_UPGRADES) {
      const L = rung(s, u.id);
      const maxed = u.max && L >= u.max;
      const c = seedUpgradeCost(s, u);
      const row = document.createElement('div');
      row.className = 'up' + (maxed ? ' done' : '');
      const gain = maxed ? { text: '' } : seedRungGain(s, u);
      const pay = Number.isFinite(gain.payback) ? ` · pays back in ${Math.ceil(gain.payback)} Harvest(s)` : '';
      row.innerHTML = `<b>${maxed ? '✓' : fmt(c)}</b><span>${u.name}${L ? ` ×${L}` : ''} — ${u.desc}` +
        (gain.text ? `<em>next ${gain.text}${pay}</em>` : '') + '</span>';
      if (!maxed) {
        const b = document.createElement('button');
        b.textContent = 'buy';
        b.disabled = s.seeds < c;
        b.onclick = () => { if (buySeedUpgrade(s, u.id)) { hint(`${u.name} — ${u.desc}`); save(); draw(); } };
        row.appendChild(b);
      }
      list.appendChild(row);
    }
  }
}

// ---- loop ----------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(1, (now - last) / 1000);
  last = now;
  tick(s, dt);
  if (now - saveAt > 1000) { save(); saveAt = now; }
  draw();
  requestAnimationFrame(frame);
}
draw();
layout();
new ResizeObserver(layout).observe(tree);
requestAnimationFrame(frame);
window.addEventListener('beforeunload', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
