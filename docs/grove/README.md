# GROVE — an incremental tree

A game in The Modding Tree's genre: a tree you buy one node at a time, numbers
that compound, and a Harvest that trades the tree for seeds you keep. The rung
you must reach to Harvest climbs with every Harvest, and the seed upgrades are
repeatable rungs whose cost grows faster than their effect — so the ladder is a
climb, not a flat +40 every 20 seconds.

- `game.js` — all logic and all pacing constants, no DOM. `sim.mjs` plays it as a bot.
- `ui.js` — the page: the tree, the rain button, the seed shop, saving, and restart.
- `index.html` / `style.css` / `manifest.json` / `icon.svg` — the mobile page: a
  `dvh` layout that survives a retracting URL bar, safe-area insets, 44 px touch
  targets, no double-tap zoom, and a portrait home-screen manifest.

The board is portrait by default: 14 levels as rows, the node size fitted to the
box (14 slots on the long axis, the 4-wide level on the short one), and the board
grows and scrolls rather than draw a node under a finger.
A board wider than it is tall has no height to spend on 14 rows, so landscape
transposes the tree — a level is a column, the 4-wide level is the tall one. At
844x390 that is 51 px nodes and zero scroll, where rows were a 378 px board
inside a 235 px window (task #942).

On every phone board the seed shop is a drawer behind the `seeds` button, closed
on load, instead of a band under the tree: in the flow it cost the tree 38% of a
landscape screen and 254 px of a 390x844 portrait one, and the 390x339 box that
left was read as landscape, so a portrait phone opened on a transposed board of
25 px nodes with no way to close the shop (task #1090). `layout.test.mjs` fails
if a landscape board scrolls or its levels are rows again, if a portrait board is
not 14 rows, or if the drawer moves the board or will not close.

    node sim.mjs          # pacing table
    node sim.mjs --check  # exits 1 if the pacing claims fail

Measured with the bot (`node sim.mjs`): first purchase 1.3 s, first Harvest
26 s, 9 Harvests in 10 min, and a 20.5 s longest stall, 16.8 s of it inside the
first five minutes (the opening ramp). Trellis now yields the next purchase
after ten seconds without one, so the stall no longer runs while the game buys
for you. The rung the next Harvest needs climbs 10x+ across the ten minutes, so
the loop is a ladder you climb, not a flat +40 every 20 s.
Over 30 min the bot takes 17 Harvests, the rounds sit at ~115 s at the tail, one
stall reaches 34 s there (the ladder doing the waiting, not dead air), and the
haul per Harvest lands between +5 and +10. The bot also runs the greedy strategy (Harvest
the instant it is possible) for 30 min without a dead end, so the game cannot be
lost.

The rung tracks the *permanent* seed multiplier as well as income
(`RUNG_SEED_TRACK`, 0.4): without it, every seed rung multiplies the rate and so
shortens every later round; with it, later rounds cost more, not less, without
turning the wait into dead air. Moss (`9 sap, ×1.6, max 8, +0.5 sap/s`) is the
opening purchase between Roots and Trunk, so the first minute is choices. Its
`+0.5` is a **base** flat: `rate()` is `(1 + flat) * mul`, so one Moss is
`+0.8` with Roots owned. An owned repeat node shows its next price and that
real gain (`×1 · 14.4` / `+0.80/s`) instead of hiding the price behind `×1`.

The Harvest-or-Graft fork is priced while you hold, not only when it is ready:
`Harvest +11 seeds, tree resets · next +2 at its rung · Graft: gives up +11
seeds, next rung 40% shallower (×0.60→×0.36→×0.22)`. The first number is the
haul now, the second is what the *next* Harvest pays at its own rung (depth 1 —
the ladder's floor, which is why pushing deeper than the rung is where the seeds
are), and the Graft names its cost and its unlock in words before the
compounded cut per graft already taken. The Harvest button's title adds the same
haul at the depth you are standing at.

Every price carries a payback in seconds — the price divided by the gain one
more copy adds at the current tree — so a Bough and a Skyroot can be compared
against waiting, not against each other's zeros. The line under that list names
the branch the next purchase opens (`Branch ahead: Spiral → Bough or Skyroot`),
read from the board's own parent edges, so the tree reads as a fork and not as
the same flat rebuy list (minute 4, task #1277). **Grow all** buys the
affordable early tree (everything up to Trellis) in one tap, dearest first,
which is the order the measured-best policy buys in; it is a re-buy aid, not a
buying policy (a hand that buys only that prefix reads FUN 0.526 against 1.867).

Two controls are not the tree. **Rain** is one second of income per tap.
**Restart** (bottom right) is the only action behind a confirmation, because it
is the only one that keeps nothing: it erases the tree, the seeds and every seed
upgrade, and writes the fresh save over the old one. Harvest keeps your seeds — a
restart does not. Cancel, Escape and tapping the backdrop all leave the save
alone; the dialog is in-page (not `window.confirm`, which mobile browsers
suppress and which cannot be styled or focused from the keyboard).

Verified in headless Firefox at 320x568, 390x844, 640x360 and 768x1024: the
dialog opens with focus on *Keep playing*, both buttons are 44 px, cancel /
Escape / backdrop keep a seeded 42-seed save, and *Erase and restart* leaves
`sap=0 seeds=0 harvests=0 unlocks=0 counts={seed:1}` in the page and in
`localStorage` (2026-11-30, harness driving the shipped `ui.js`).

Genre lineage: The Prestige Tree (Jacorb90) and The Modding Tree
(github.com/Acamaeda/The-Modding-Tree, MIT), which made this shape of game
moddable and popular. No code, data or UI is taken from either: this tree,
its economy and its balance table are original, and the balance is measured
rather than guessed.

## How to play it well (measured, not guessed)

`node strategy.mjs` sweeps the decisions the game turns on — how deep to push
before a Harvest, how often you tap Rain, and what you buy first — and prints
rungs bought from the seed shop at 10 min / 1 h / 10 h. `node strategy.mjs
--check` exits 1 if the claims below stop holding **or if the table under it
drifts from this build** (it reads README.md, so a balance change cannot leave
a stale table behind).

| Harvest when the haul is | 10 min | 1 h | 10 h |
|---|---|---|---|
| +2 seeds (as soon as it is possible) | 6 | 14 | 18 |
| +5 | 8 | 16 | 19 |
| +8 | 6 | 17 | 23 |
| +15 | 3 | 9 | 28 |
| +25 | 3 | 6 | 30 |
| +40 (the deepest hold) | 4 | 6 | 25 |

The same run also prints **which shop line owns each rung** (task #830), and
the two cheapest lines' share of each row at 1 h against 10 h. At 10 h those
two hold about half of a shallow row and 37% of +25's 30 rungs, against 83% at
1 h: the opening's lines lead the early climb and are then paid off, while the
tail's climb names ten lines. Ownership is that share (the band is 1/3 to 1/2)
and the number of lines that climb, not a cap on a line's rungs. A cap is a
constant on a price ladder: capping Germinate + Thin Bark at 4 rungs read 34 ->
31 on the 2026-12-23 night's track-0.3 candidate while the pair's share of the
same row stayed 38%, because removing nominal rungs and freeing seeds does not
buy back the dearer next ones. (The candidate was refused on the round, not on
the cap -- see below.)

- **Harvest early, go deep at the tail.** In the first hour the rung is 20 s of
  your income, so a cheap Harvest costs you almost nothing and waiting is a
  tax: 14 rungs at +2 against 6 at +40 by 1 h. At the 10 h tail the ladder
  catches up — it grows 2.5x per Harvest and is no longer capped — so the same
  shallow run is stopped at 18 rungs, +40 reaches 25, and +15 reaches 28.
  Harvest as soon as it pays until the ladder starts to bind, then hold for
  +15: depth is an interior choice, not a rule.
- **The haul is denominated in seeds, and seeds are the run.** The 12-22
  audience panel asked for the Harvest payout to scale with the run built
  (minute 7: the tenth Harvest paid the same +5 seeds as the second). Measured
  2026-12-23, it cannot: a session-scaled haul multiplies the payment in the
  same currency that buys the rungs which build the next run. Because a policy
  Harvests at a fixed seed threshold, the scaled payment is reached at a
  shallower depth, so the loop becomes a frequency loop -- FUN 1.867 -> 1.704 at
  a 0.002-per-decade track, 0.550 at 0.01, 0.057 at 0.15, with the best policy
  moving to hold 15 at 74 Harvests and a 14.0 s median round (SPAM). The
  depth term is the only lever the payout may carry; a payout that grows with
  the run needs a currency that cannot buy the rung (the Graft's scion is that
  currency, and pass 31 measured its flat ring price as a ratchet).

- **Tap Rain whenever nothing is affordable.** Taps still compound the climb
  early: 0 taps reaches 3 rungs at 10 min, 4 taps/s reaches 6. At the 10 h tail
  4 taps/s reaches 18 rungs against 12 for 0 taps, but once the ladder binds,
  waiting buys the rungs, not tapping. Moss fills the first minute on its own,
  so the opening no longer *needs* Rain — it just gets much further with it.
  The bot taps at most once per 0.25 s step, so 4/s is the instrument's ceiling,
  not the game's.
- **Buy order is barely a decision.** Cheapest node, dearest affordable node,
  and Germinate-first seeds land on the same 6 / 13 / 18, except dearest costs
  one rung at 1 h (14 vs 13) — so buy the cheapest available node and spend
  seeds the moment you can (cheapest rung first) and stop thinking about it.
- **The ladder does not saturate.** +15 reaches 28 rungs at 10 h, more than
  three times its 7 at 1 h, and even the patient +40 row climbs 6 -> 19: the
  ladder and the income floor keep overtaking each other, so neither runs out
  of numbers (measured, `node strategy.mjs --check`).

Resolved balance question (2026-12-02, task #641): the depth trade-off was
one-sided past the 13th Harvest because `LADDER_CAP` pinned the exponential half
at 1e9 while income reached 1e104 sap/s. Removing that cap (a 1e300 float guard
is all that is left) prices frequency at the tail and makes +15 the 10 h best
without touching the first hour: `design/fun.mjs` over 1200 s is bit-identical
(FUN 1.311, best hold 4, 215 seeds, 7 s idle). The tail-node answer had already
been measured and rejected (2026-11-30); the cap itself was the lever
(design/log.md, task #641).
