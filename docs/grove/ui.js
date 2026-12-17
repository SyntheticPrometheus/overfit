import { NODES, SEED_UPGRADES, newGame, rate, fmt, costOf, available, owned, buy,
         tap, tapValue, tick, canHarvest, seedGain, harvest, graft, graftDepth, scionMul, buySeedUpgrade, has,
         prestigeAt, rung, seedUpgradeCost, SEED_DRIP, SEED_DRIP_BUDGET,
         buyAll, payback, marginalRate, secondsTo, EARLY_COST,
         contribution, secondsToHarvest } from './game.js';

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
const WIDEST = Math.max(...ROWS.map(y => NODES.filter(n => n.y === y).length));
const GAP = 3, FLOOR = 24, MAX = 56;
let size = MAX, pctX = () => 0, pctY = () => 0;

function layout() {
  const view = tree.clientHeight;
  const W = tree.clientWidth;
  if (!view || !W) return;
  const rows = ROWS.length;
  const fitH = (view - (rows - 1) * GAP) / rows;
  const fitW = (W - (WIDEST - 1) * GAP) / WIDEST;
  size = Math.min(MAX, fitH, fitW);
  const scroll = size < FLOOR;
  if (scroll) size = FLOOR;
  const H = scroll ? rows * (size + GAP) : view;
  const pitch = (H - size) / Math.max(1, rows - 1);
  board.style.height = `${H}px`;
  document.documentElement.style.setProperty('--node', `${size}px`);
  pctX = x => ((size / 2 + (W - size) * x / 100) / W) * 100;
  pctY = y => ((size / 2 + RANK.get(y) * pitch) / H) * 100;
  for (const n of NODES) {
    const el = els.get(n.id);
    if (!el) continue;
    el.style.left = `${pctX(n.x)}%`;
    el.style.top = `${pctY(n.y)}%`;
  }
  for (const line of svg.children) {
    const a = NODES.find(n => n.id === line.dataset.from);
    const b = NODES.find(n => n.id === line.dataset.to);
    line.setAttribute('x1', pctX(a.x)); line.setAttribute('y1', pctY(a.y));
    line.setAttribute('x2', pctX(b.x)); line.setAttribute('y2', pctY(b.y));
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
  const g = seedGain(s);
  hb.hidden = !has(s, 'harvest');
  if (has(s, 'harvest')) {
    // The wait is priced in seconds as well as sap: the panel could compare two
    // purchases but not a purchase against waiting (task #684).
    hb.textContent = g
      ? `Harvest +${g}`
      : `Harvest at ${fmt(prestigeAt(s))} sap \u00b7 ${fmt(secondsToHarvest(s))}s`;
    hb.disabled = !g;
  }
  const gb = $('graft');
  const depth = graftDepth(s);
  gb.hidden = !has(s, 'harvest') || depth < 2;
  if (!gb.hidden) {
    gb.textContent = `Graft · rung \u00d7${scionMul(s).toFixed(2)}`;
    gb.disabled = depth < 2;
  }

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
    // panel asked for this at minute 6 on three separate passes.
    const pay = avail ? payback(s, n.id) : Infinity;
    const payTxt = Number.isFinite(pay) ? `⏱${fmt(pay)}s` : '';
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
      small.innerHTML = `${fmt(costOf(s, n))}<br>${payTxt}`;
      el.title = `${n.name} — ${fmt(costOf(s, n))} sap (${fmt(secondsTo(s, n))}s of income) ` +
        `· pays for itself in ${fmt(pay)}s — ${n.desc}`;
    }
    else small.textContent = '';
  }

  for (const line of svg.children) {
    line.classList.toggle('live', owned(s, line.dataset.to) && owned(s, line.dataset.from));
  }

  const shop = $('seedshop');
  shop.hidden = !(has(s, 'harvest') || s.seeds > 0 || s.harvests > 0);
  if (!shop.hidden) {
    const list = $('seedlist');
    list.innerHTML = '';
    for (const u of SEED_UPGRADES) {
      const L = rung(s, u.id);
      const maxed = u.max && L >= u.max;
      const c = seedUpgradeCost(s, u);
      const row = document.createElement('div');
      row.className = 'up' + (maxed ? ' done' : '');
      row.innerHTML = `<b>${maxed ? '✓' : fmt(c)}</b><span>${u.name}${L ? ` ×${L}` : ''} — ${u.desc}</span>`;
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
