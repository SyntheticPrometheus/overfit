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

    node sim.mjs          # pacing table
    node sim.mjs --check  # exits 1 if the pacing claims fail

Measured with the bot (`node sim.mjs`): first purchase 1.3 s, first Harvest
26 s, 14 Harvests in 10 min, longest stall 60 s (and all of it in the first five
minutes — the opening ramp). The rung the next Harvest needs climbs 10x+ across
the ten minutes, so the loop is a ladder you climb, not a flat +40 every 20 s.
Over 30 min the bot takes 34 Harvests, the rounds sit at ~70 s, and the haul per
Harvest settles around +5 to +8. The bot also runs the greedy strategy (Harvest
the instant it is possible) for 30 min without a dead end, so the game cannot be
lost.

The rung tracks the *permanent* seed multiplier as well as income
(`RUNG_SEED_TRACK`, 0.4): without it, every seed rung multiplies the rate and so
shortens every later round; with it, later rounds cost more, not less, without
turning the wait into dead air. Moss (`9 sap, ×1.6, max 8, +0.5 sap/s`) is the
opening purchase between Roots and Trunk, so the first minute is choices.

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
| +2 seeds (as soon as it is possible) | 6 | 12 | 29 |
| +5 | 6 | 12 | 28 |
| +8 | 4 | 11 | 26 |
| +15 | 3 | 7 | 23 |
| +25 | 3 | 6 | 20 |
| +40 (the cap) | 4 | 6 | 18 |

- **Harvest the instant it pays.** This is the reverse of the 11-25 build's
  advice, and it is what the rung now does: the rung is the deeper of a fixed
  ladder and 18 s of your own income, and the fixed half is capped at 1e9 sap —
  reached at the 13th Harvest. Past that every Harvest is the same ~18 s push,
  so a cheap Harvest costs you nothing, and 1607 shallow harvests end at 29
  rungs where 27 deep ones end at 18. Waiting is no longer free; it is a tax.
- **Tap Rain whenever nothing is affordable.** Taps are the whole climb, not
  just the opening: 0 taps reaches 3 rungs at 10 min and 11 at 10 h, 4 taps/s
  reaches 6 and 29. Moss fills the first minute on its own, so the opening no
  longer *needs* Rain — it just gets much further with it. The bot taps at most
  once per 0.25 s step, so 4/s is the instrument's ceiling, not the game's.
- **Buy order is not a decision.** Cheapest node, dearest affordable node, and
  Germinate-first seeds all land on the same 6 / 12 / 29 — so buy the cheapest
  available node and spend seeds the moment you can (cheapest rung first) and
  stop thinking about it.
- **The ladder does not saturate any more.** 12 rungs at 1 h and 29 at 10 h:
  the climb keeps going, because every Harvest is a fixed push against a rung
  that tracks your income rather than a rung that runs out of numbers.

Open balance question (filed, not a claim): in this instrument the depth
trade-off is one-sided — shallow wins at every mark, and past the 13th Harvest
the rung's income floor makes the depth choice free. `design/fun.mjs` over its
1200 s window still sees an interior best (hold 4, decision_value 348%), so the
*early* game has a decision and the long game does not. The tail-node answer has
been measured and rejected (2026-11-30): rate-scaled, two-stage and delayed
prices all lose on absolute hauls or trip the edge/spam guards; the remaining
lever is the depth floor itself, not another node (design/log.md, task #641).
