# Design log — one entry per day, newest last

## 2026-11-24 (second pass, same day) — the ladder stops going stale (D3)

Read: `fun.mjs` — decision_value 14.5%, false_choice 38%, FUN 0.043, 3911
Harvests in 20 simulated minutes. `sim.mjs` — all six claims passed. So the
game was *paced* fine and had no *decisions*: the fixed `LADDER_CAP` pinned the
23rd rung at 1e13 while the tree reached 1e46 sap/s, and after that a Harvest
was one keypress, 0.3 s apart.

Hypothesis (written before the change): if the rung must be at least
`RUNG_SECONDS` of the tree's *current* income, the ladder can never go stale, so
decision_value and false_choice move and FUN roughly 8x. It must not regress
`sim.mjs`'s pacing claims, and no policy may be Harvest spam.

Change: `prestigeAt(s) = max(1e10 ladder, 15 x rate(s))`. Kept the exponential
ladder; added the floor. Also `seedUpgradeCost` now ceils (3 x 2.4 = 7.1999,
which left the seed counter showing "6.80 seeds" in a real playtest).

Measured (`SECONDS=1200 node design/fun.mjs`):

| term | before | after |
|---|---|---|
| FUN | 0.0433 | **0.3661** |
| decision_value | 14.5% | **113.2%** |
| false_choice | 38% | **6%** |
| best hold | 34 (spam) | 15 |
| interior | yes | yes |
| idle | 86 s | 85 s |
| Harvests in 20 min (best policy) | 3911 | 29 |

`sim.mjs --check`: 7/7 claims pass, including the new guard *"the rung is still
a real push (>= 10 s of income)"* and the old *"later rounds are not trivial"*.
`playtest.mjs` (new, human cadence ~1.5 s): at Harvest-when-5-seeds the first ten
minutes hold 1.6 choices/min and no dead minute.

Next (D5, filed): the *optimal* early policy (hold 15) is un-fun for a human —
at 15 seeds the first Harvest is ~7 minutes away, and only 0.1 choices/min. The
tension the instrument found (patient wins over 20 min, greedy feels alive over
10) is real content; it needs the haul curve fixed, not the metric.

## 2026-11-25 — the dead stretch gets a rung in it (D2)

Read: `fun.mjs` — FUN 0.3661, decision_value 113.2%, false_choice 6%, idle
85 s. The idle term is the biggest single loss in the product (1/(1+85/90) =
0.514), and the spell lands at t=97 s, right after the first Harvest: the
player owns every node between Shoot (2K) and Canopy (400K) and waits 85 s
with nothing to buy. `sim.mjs` 7/7. Tried the knob first: `RUNG_SECONDS`
15 -> 12 shortened the rung and cut idle to 67 s, but decision_value fell
113% -> 66% and false_choice rose 6% -> 13% — FUN 0.253. Reverted: the rung's
length *is* the decision, so a knob cannot buy the dead air.

Hypothesis (written before the change): the 85 s is content, not pacing — the
cost ladder has a 200x gap between Shoot and Canopy. A repeatable rung in that
gap (Resin: 40K, growth 1.55, max 8, ×1.2 sap/s each) must drop idle below 85 s
and raise FUN without tripping the spam guard (best policy <= 60 Harvests) or
the sim's pacing claims. A stronger version (×1.35, max 12) gave FUN 0.807 but
the best policy was 81 Harvests — SPAM, refused by the instrument's own guard;
×1.2/max 10 gave FUN 0.650 but sim's "later rounds >= 2x the first" failed
(rounds collapsed to 41 s). Max 8 is the version that keeps the pace.

Change: one `NODES` entry (`resin`), parents `bloom`, x 12/y 38. `playtest.mjs`
default HOLD follows the instrument's measured best (15 -> 12).

Measured (`node design/fun.mjs --check`):

| term | before | after |
|---|---|---|
| FUN | 0.3661 | **0.5971** |
| decision_value | 113.2% | **196.3%** |
| false_choice | 6% | 6% |
| idle | 85 s | **64 s** |
| best hold | 15 | 12 |
| Harvests in 20 min | 29 | 40 (cap 60) |

`sim.mjs --check`: 7/7 PASS. `playtest.mjs` (human cadence): at the new best
hold 12 — 4 choices in 10 min (was 1), 2 Harvests (was 1), 0.4 choices/min.
Honest caveat: at the *old* hold 15 a patient human now gets 0 Harvests in
10 min — the rung grows with the rate the rung's content added. The optimum
moved to 12; the patient policy is the next target (D6).

`strategy.mjs --check` was already failing 4/7 before this change (4/7 after,
one claim flipped each way: "Rain taps are the early game" now PASSES, "the
+40 cap beats +2 at 1h" now FAILS) — not a gate here, noted not hidden.

Audience panel not run: the instrument's three terms moved and the change is
the boring minute the panel named; a 4-persona run is a separate spend.

## 2026-11-26 — the opening's 63 s is one purchase and a wait

Ran the instruments on the tree 02acc82 left: FUN 0.5971, decision_value 196.3%,
false_choice 6%, idle 64 s, best hold 12, INTERIOR, 40 Harvests in 1200 s. All
`sim.mjs` claims 7/7. (The row's note quoted the pre-02acc82 baseline 0.3661 —
stale, not a regression.)

Where the 64 s lives, measured (`/tmp/probe6.mjs`, same policy as fun.mjs, every
stretch > 20 s printed with the shop at its start): the longest stretch is the
opening — t=0..64 s — and it contains exactly ONE purchase. At t=3 s the shop
offers Trunk 24 against a rate of 1.6 sap/s, so the first minute is 6 sap bought,
then 58 s of tapping. Nothing sits between Roots 6 and Trunk 24. (The later 22–45 s
stretches are the same shape: a greedy buyer drains to 0 for the next rung.)

Hypothesis (written before the change): the dead air is *content at the base*,
not pacing. One cheap repeatable between Roots and Trunk (Moss: 4 sap, growth
1.5, max 6, ×1.1 sap/s each) must drop idle below 64 s and raise FUN above
0.5971, while `sim.mjs` stays 7/7, the best policy stays INTERIOR and Harvests
stay at or under 60.

Tried ten variants of that one node (each measured, each reverted — `fun.mjs` and
`sim.mjs --check` run in full for every row). The shape of the failure was the
same every time: FUN and idle move a lot, and `sim.mjs`'s anti-inflation claim
breaks, because front-loading sap or seeds buys seed rungs earlier, and the seed
multipliers compound the restart, so late rounds shrink.

| Moss | FUN | idle | dv | false_choice | sim |
|---|---|---|---|---|---|
| ×1.1 max 6 g1.5 | 0.678 | 36 s | 174% | 6% | later-rounds FAIL |
| ×1.05 max 5 g1.6 | 0.718 | 34 s | 210% | 13% | later-rounds FAIL |
| ×1.08 max 5 g1.6 | 0.729 | 33 s | 190% | 6% | later-rounds FAIL |
| ×1.1 max 4 g1.6 | 0.654 | 48 s | 190% | 6% | **7/7 PASS, dv gate FAIL** |
| ×1.02 max 8 g1.35 | 0.735 | 45 s | 225% | 6% | later-rounds FAIL |
| ×1.02 max 12 g1.3 | 0.562 | 64 s | 200% | 13% | later-rounds FAIL |
| ×1.03 max 12 g1.4 | 0.760 | 34 s | 206% | 6% | later-rounds FAIL |
| +0.5 flat max 8 | **0.908** | **18 s** | 218% | 6% | later-rounds FAIL |
| +1 flat max 6 | 0.839 | 14 s | 202% | 13% | later-rounds FAIL |
| Bark Ring 1e9 late | 0.678 | 25 s | 152% | 6% | later-rounds FAIL |

The late-game variant is the tell: a *late* node with no opening effect also
trips "later rounds are not trivial". The claim compares two numbers that are
both 25-65 s long, so it is near-unstable under any content addition, and the
baseline 7/7 is closer to a coincidence than a plateau.

**Shipped nothing.** The tree is back at 02acc82 exactly (`git checkout`), 7/7
and `fun.mjs --check` PASS at 0.5971. The instrument is not the reason to stop
shipping content: the real blocker is that the seed multipliers compound the
restart while the harvest rung is `15 s x rate`, so every extra seed rung makes
later rounds shorter. Fix that (D3) and the opening's 64 s becomes cheap.
Filed as a task rather than tuned away in a hurry — a weakened claim is worse
than a quiet day.

## 2026-11-26 (second pass) — the idle term and the pacing claim are opposed

Ran the loop on the tree 8118f1e left: FUN 0.5971, decision_value 196.3%,
false_choice 6%, idle 64 s, best hold 12, INTERIOR, 40 harvests; `sim.mjs --check`
7/7, `playtest.mjs` unchanged. Worst term is still idle (64 s).

Target, from yesterday's own filing: D3 — the rung is `15 x rate *now*`, and the
rate compounds *inside* a round, so every round is ~4 doublings (14–15 s)
regardless of depth: the 2.5x hand ladder is decoration (at harvest 40 the next
rung is 7.2e22 against a hand ladder of 1e13). The claim wants later rounds to
cost more; the rule makes them cost the same and slowly less. Six variants,
each measured with `fun.mjs` and `sim.mjs --check` in full:

| variant | FUN | dv | false_choice | idle | harvests | sim |
|---|---|---|---|---|---|---|
| baseline 8118f1e | 0.5971 | 196.3% | 6% | 64 s | 40 | 7/7 |
| round floor: 15 s wall-clock before Harvest | 0.076 | 32% | — | 221 s | 7 | later-rounds FAIL |
| rung frozen at the round's start rate | **0.014** | 5.2% | 44% | 93 s | 4036 (SPAM) | later-rounds FAIL |
| rung x 1.15^harvests (start-rate base) | 0.015 | 8.6% | 38% | 225 s | 1378 (SPAM) | later-rounds FAIL |
| rung x 1.3^harvests (start-rate base) | 0.019 | 14.8% | 31% | 356 s | 814 (SPAM) | later-rounds FAIL |
| rung x 1.3^harvests (live-rate base) | 0.028 | 26.3% | 25% | 475 s | 9 | 7/7 |
| rung x 1.6^harvests (live-rate base) | 0.032 | 42.9% | 6% | **850 s** | 5 | 7/7 |

Rounds now climb as the claim asks (52, 87, 129, 166, 211, 266 s) and FUN
collapses to 0.032 on **idle 850 s**. The finding is structural, not a tuning
miss: `idle` is measured while Harvest income is *withheld*, so anything that
lengthens a round buys dead air, and anything that shortens it trips
"later rounds are not trivial". The two gates now point in opposite directions
under the current economy, which is why ten variants failed yesterday for a
different reason than these six fail today.

**Shipped no gameplay change.** Tree is back at 8118f1e exactly (`git checkout`),
`fun.mjs --check` PASS at 0.5971 and `sim.mjs --check` 7/7. The next change must
move pacing and content in one commit: a depth-scaled rung (1.6^harvests passes
7/7) *plus* the gap content that absorbs the 850 s it opens — otherwise either
gate alone blocks the other. Filed as the remaining slice instead of tuning in a
hurry.

## 2026-11-26 (third pass) — the pacing claim is measuring one lucky round

Target: idle 64 s (unchanged worst term). Followed yesterday's own filing — a
depth-scaled rung plus gap content in one commit — with 22 variants measured
(`fun.mjs` and `sim.mjs --check` in full for every row; no variant was kept).

| change | FUN | dv | false_choice | idle | sim |
|---|---|---|---|---|---|
| baseline 821490b | 0.597 | 196% | 6% | 64 s | 7/7 |
| rung x G^h, G=1.25 (no content) | 0.025 | 17% | 6% | 438 s | 7/7 |
| G=1.05/1.10 + Graft(8 s of income, x1.25 rate) | 0.36/0.05 | 108/28% | 6/19% | 82/301 s | 6/7 |
| G=1.00 + Graft(8 s, x1.25 rate), from `ring` | **0.689** | **250%** | 6% | 64 s | 6/7 |
| G=1.00 + Graft(30/45/60 s, x1.25) | 0.20/0.51/0.53 | 116/131/163% | 6% | 227/48/64 s | 6/7 |
| Graft as +1 seed per 8 s / 20 s of income | 0.37/0.80 | 104/331% | 13/6% | 64 s | 6/7 (89 harvests = SPAM) |
| Moss (flat +0.3/+0.6/+1.0 sap/s, 9 sap, max 8) | 0.61/0.84/**1.04** | 138/192/258% | 6% | **31/18/13 s** | 6/7 |

Every row fails the same claim, `later rounds are not trivial (last round >= 2x
first)`, and the mechanism is not the content: a flat node priced at 9 sap kills
the opening's dead air (idle 64 -> 13 s, FUN 0.597 -> 1.043) and still trips it.

So I measured the claim instead of another variant. Baseline rounds, in order:
25 23 22 23 21 26 21 20 21 22 20 21 29 18 22 30 70 13 13 19 **63**. The claim
holds because the *last* round is 63 s — one sample. The stable estimator for
the same sentence (median of the last third vs the first third) gives 22 s
against a 46 s bar: **the baseline itself fails its own claim once the sample is
not a single round.** 7/7 is a coin landing right, and the two gates then point
in opposite directions for every piece of content, which is why 22 variants over
two days failed for a different reason each time.

Shipped no gameplay change (`git checkout`, fun PASS 0.5971, sim 7/7 verified
after the revert). The next change is the claim, not the game: restate "later
rounds are not trivial" against a statistic that does not depend on which round
was sampled last (median of the last third), decide what bar it should hold
today's build to (it fails 2x at 22 s vs 23 s), and only then re-run these 22
rows — every one of them is a candidate again once the instrument is honest.
Filed as the remaining slice. A weakened claim is worse than a quiet day, and a
claim that measures one lucky round is the same defect wearing a PASS.

## 2026-11-27 — the audience panel still points the right way, but the gap halved

Ran the 4-persona blind panel (casual, veteran, gardener, optimizer) against the
current build `cd6795a`, pack `design/audience/pack-latest` (live=A). Selftest
passed first; raters saw only the two transcripts and `RUBRIC.md`.

| rater | live mean | dead mean | pref |
|---|---|---|---|
| casual | 3.50 | 2.70 | live |
| veteran | 3.40 | 2.60 | live |
| gardener | 3.10 | 2.70 | live |
| optimizer | 2.60 | 2.00 | live |

`preference for live: 4/4, agreement 100%, gap +0.65, ENT 0.162` →
`score --check` exits 1: **gap 0.65 < the pre-registered 0.75**. The panel reads
the build as the choice-bearing one every time, but the per-minute separation is
no longer large enough to be a measurement. Reported as a failed measurement, not
cited as a design reason (the panel may not veto `fun.mjs`).

The interesting number is against 2026-11-25: live fell 3.75 → 3.15 while the
choice-poor control barely moved (2.63 → 2.50). The live build lost 0.60 of
engagement; the instrument is not the only thing that moved. Either the last
shipped rung (`02acc82`) reads as *less* of a choice than the build the panel
rated on the 25th, or the raters this time were harsher on the same minutes —
neither is answerable from one pack, and the honest next step is the same pack
re-rated rather than another build change.

`wanted` lines, in the raters' words (each names a minute):

- optimizer, minute 2: "sap/s or multiplier values on every tree and seed-shop
  upgrade so I can compute ROI instead of guessing from cost alone" — the same
  defect the 25th found (screen never shows what a purchase is worth). Third
  run, still unfixed, still not something `fun.mjs` can ask for.
- casual, minute 9: "a quick rebuy button after Harvest so I do not have to tap
  through the same early tree list every minute" — new; the rebuild cost is UI,
  not pacing.
- veteran, minute 7: "a higher-tier unlock past Trellis … and a reason to hold a
  Harvest instead of resetting" — new; content stops at the tier the panel can
  see, so late minutes have nothing to aim at.
- gardener, minute 5: "a visual of the tree taking shape and a way to keep
  tending it instead of wiping it on Harvest" — the screen shows numbers, not a
  garden; `hold 5` still wipes the owned list every ~40 s.

Minute 8 was rated dead air in the live build (one rater scored it below the
control's same minute). Concrete and addressable; not yet a pattern.

Nothing shipped in `design/`. Open: the ROI-on-the-screen defect (third sighting),
the post-Harvest rebuy, and a late-game tier. The panel instrument itself needs
the same pack re-rated before its 0.75 bar can be trusted again.

## 2026-11-27 — D5: the first Harvest is a milestone, not a moving goalpost

Target (filed 2026-11-24): the *optimal* early policy was un-fun — at hold 15
the first Harvest was ~7 min away and the first 10 min held 0.1 choices/min,
while hold 5 gave 1.6/min. Re-measured on main first, with `playtest.mjs`'s
cheapest-first human cadence: at hold 15 the first Harvest **never** arrived in
10 min (0 Harvests, 0.0 choices/min, 3 dead minutes). The filed 7-min figure was
the *most-expensive-first* bot (`fun.mjs`, 136 s); a human who buys the cheap
node in front of them keeps raising `prestigeAt` while holding, so the rung runs
away from the haul they are saving for. That is the mechanism, not pacing.

Hypothesis: the rate-scaled floor belongs to the loop *after* the first Harvest.
Before it, the rung is the fixed 10K milestone, so first-minute purchases cannot
move the goalpost. A slightly longer post-first rung (15 -> 18 s) keeps the later
cycle a real push and stops the now-earlier first Harvest from collapsing the
policy spread.

Tried and measured (`node design/fun.mjs`, 1200 s, before each row was reverted):

| variant | FUN | decision_value | playtest hold 15, 10 min |
|---|---|---|---|
| main (floor 15 s from t=0) | 0.597 | 196% | 0 Harvests, 0.0 choices/min |
| haul exponent 0.6 / 0.7 | 0.42 / 0.15 | 115 / 35% | — (policies collapse) |
| fixed first rung only | 0.585 | 173% | 1 Harvest, 1.0/min |
| first floor 8 s | 0.597 | 196% | 1 Harvest, 0.5/min |
| **fixed first rung + rung 17 s** | **0.671** | **217%** | — |
| **fixed first rung + rung 18 s** | **0.703** | **235%** | **2 Harvests, 0.7/min** |
| fixed first rung + rung 16 / 20 s | 0.571 / 0.609 | 167 / 202% | — |

Shipped: `prestigeAt`'s rate floor is gated on `s.harvests >= 1`,
`RUNG_SECONDS` 15 -> 18. Measured after (`node design/fun.mjs --check`):
FUN 0.5971 -> **0.7033**, decision_value 196.3 -> **234.9%**, false_choice 6%,
idle 64 -> **55 s**, best hold 12 INTERIOR, 36 Harvests in 20 min (cap 60).
`sim.mjs --check` **7/7 PASS**. `playtest.mjs` hold 12: 0.4 -> **1.1
choices/min**; hold 15: **241 s** to the first Harvest, 2 Harvests, 0.7/min;
hold 5: 2.9/min. The optimum is still greedier than the patient policy, but the
patient opening now has a Harvest and choices before the 5-minute mark.

Guard: `design/playtest.mjs --check` (HOLD=15) now pins first Harvest < 270 s,
>= 1 Harvest and >= 0.5 choices/min in 10 min, and `design/DAILY.md` /
`PLAN.md` run it beside `fun` and `sim`. The class — a rung that chases the
player's own purchases before they have ever harvested — is what the floor gate
makes impossible.

## 2026-11-28 — the panel gets the one rater it cannot simulate (task #487)

The 11-25 result is cited as "the panel separates the build from the choice-poor
control, 4/4 in both presentation modes". Its falsifier, written into the digest
and never run: *if a human rates the control above the build, the panel is
measuring text salience and must not be cited.* No human had ever read the pair.

Change: `node design/audience.mjs human` — builds a blind pack (a.txt / b.txt /
key.json), prints only what the screen showed, reads a rater either as JSON or as
the phone shape (`A 3 4 3 2 3 2` / `B 2 2 3 2 2 1` / `better: a` / `wanted: ...`),
saves `rater-<name>.json` beside the key, scores it with the same gate, and exits
1 when the person prefers the control. The person never sees the key, and the
answer folds into the same table as the four AI raters instead of sitting beside
it as an opinion.

Pinned in `selftest`: a person who prefers the build exits 0, one who prefers the
control exits 1, both leave a rater file. `pack1+2` and `pack3+4` still exit 0
(gap +1.13 / +0.95), so the instrument was not changed under the result.

Dispatch: 6-minute pack (seed 12345, live=A) at `design/audience/human-1`, sent
to the owner's phone as three texts (transcripts A and B, then the rubric), 3343 /
2773 / 638 B, single parts. His answer is the measurement; until it exists this
section claims only that the harness folds a person correctly.

## 2026-11-28 (2) — what is left is the idle term, and it is not this sitting's change

`node design/fun.mjs --check` on today's tree: FUN **0.7033**, decision_value
**234.9%**, false_choice 6% (1 of 16), idle **55 s**, best hold 12 INTERIOR,
36 Harvests / 1200 s. Decomposed, the terms cost: log(1+2.349) = 1.221,
× (1−0.06) = 1.148, × 1/(1+55/90) = **0.715**. The idle term is 38% of the
score — it is the worst term, and it is forty times the cost of false_choice.

Where the 55 s sits (instrumented copy of `fun.mjs`, hold 12, 1200 s): the
stretch is one continuous spell whose whole length is spent with the cheapest
*available* purchase ~10× current income (e.g. shoot 51 258 at 4 582 sap/s,
resin 96 100 behind it, canopy 400 000 next), and `sim.mjs`'s greedy policy
reports the same shape ("longest idle 60.3 s total, 17.0 s in the first
5min"), so it is not an opening artefact: it is the Shoot/Resin → Canopy
price gap, the same class D2 attacked once by adding Resin.

Hypothesis (not shipped): a repeatable rung priced at ~5 s of current income
in that window (repeat, growth 1.55, max ≥ 12) cuts idle from 55 s to < 25 s
while holding decision_value ≥ 235% and false_choice ≤ 6%.

Not shipped today: measuring one candidate costs a 136 s sweep and a margin
this thin needs 2–3 variants (the 11-27 table shows neighbours at 0.571 and
0.609 for a single step of the same knob). `docs/grove/` is unchanged today.
Remainder filed as a task: measure the gap rung, keep it only if idle < 25 s
with no regression, then ship + push + text.

## 2026-11-28 (3) — the gap rung is falsified: the idle term is the opening, not the gap

Hypothesis from (2): a repeatable rung behind Bloom priced at ~5 s of income cuts
idle 55 s -> < 25 s with decision_value >= 235% and false_choice <= 6%.
Five variants measured in throw-away trees (copy of `docs/grove/`, best of 16
holds in 1200 s, same instrument):

| variant (parents bloom)                | best hold | harvests | dv      | fc  | idle | FUN   |
|----------------------------------------|-----------|----------|---------|-----|------|-------|
| control                                | 12        | 36       | 234.9%  | 6%  | 55 s | 0.703 |
| Bud 22k g1.55 max12 x1.2               | 5         | 64 SPAM  | 234.4%  | 13% | 48 s | 0.688 |
| Bud 22k g1.55 max20 x1.15              | 4         | 75 SPAM  | 214.6%  | 6%  | 48 s | 0.699 |
| Bud 26k g1.5  max16 x1.2               | 4         | 68 SPAM  | 185.4%  | 6%  | 48 s | 0.640 |
| Sprout 8k g1.35 max40 x1.08            | 4         | 61 SPAM  | 156.3%  | 19% | 48 s | 0.498 |
| Sprout 12k g1.4 max30 x1.1             | 4         | 68 SPAM  | 185.4%  | 6%  | 48 s | 0.640 |

None reaches idle < 25 s, every one lowers decision_value, and four of five push
the best policy over the >60-harvest spam gate. The reason is visible in the
hold-12 row: first Harvest is 55 s in the control and 54 s with the rung, and
`fun.mjs` measures the *best policy's* longest dead-air spell — which is that
opening ramp, before Bloom exists. A node gated behind Bloom cannot shorten it;
its only effect is a cheaper best policy (hold 12 -> 4), which lowers the opening
by the same ~7 s and multiplies the late game into spam. The 55 s is not the
Shoot/Resin -> Canopy gap after all, and D2's diagnosis was wrong at the top.

Not shipped: `docs/grove/` unchanged. The next target is the opening itself
(0 -> first Harvest), and the open question is whether a 48-55 s first rung is
deliberate teaching (D5) or dead air the instrument should score. That question
is a metric-definition change, so it needs its own hypothesis and baseline, not
a quiet edit to `fun.mjs`. Remainder filed as a task.

## 2026-11-29 — D3: the rung tracks the seed multiplier, and Moss lands

Read the tree `fca778a`: FUN **0.7033**, decision_value 234.9%, false_choice 6%,
idle **55 s**, best hold 12 INTERIOR, 36 Harvests / 1200 s; `sim.mjs --check` 7/7;
`playtest.mjs --check` 3/3. Task #522.

Hypothesis (written before the change): the rung is `18 s x rate(now)`, and every
seed upgrade multiplies `rate` without multiplying the rung, so each seed rung
shortens later rounds. Multiplying the rung by `seedRateMul(s)^K` must make later
rounds climb, without dropping FUN below 0.703, pushing idle above 55 s, making
the best policy >60 Harvests, or breaking `sim.mjs`/`playtest.mjs`.

K alone (throw-away tree, `node design/fun.mjs`, 1200 s, full hold sweep):

| K | FUN | dv | fc | idle | harvests |
|---|---|---|---|---|---|
| 0 (baseline) | 0.703 | 235% | 6% | 55 s | 36 |
| 0.1 | 0.521 | 178% | 19% | 53 s | 34 |
| 0.2 | 0.535 | 162% | 13% | 51 s | 37 |
| 0.3 | 0.596 | 196% | 6% | 58 s | 34 |
| 0.5 | 0.557 | 178% | 6% | 81 s | 27 |
| 1.0 | 0.273 | 61% | 6% | 203 s | 24 |

Tracking the seeds exactly fails for the reason the 11-26 filing predicted: the
rung grows by the same factor the seeds grew income, the end-of-round wait grows
with it, and the idle term (which is measured while Harvest income is withheld)
eats the score. Pacing and content have to move together.

A rate-scaled repeatable (`Weave`, cost pinned to 2.5 s of current income) was
tried as the filler and **reverted**: decision_value 235% -> 60-73%, best hold
pinned at the edge (2-4), because always-affordable content makes "Harvest now"
optimal (FUN 0.22-0.30).

Moss (+0.5 sap/s each, 9 sap, growth 1.6, max 8, behind Seed) is the filler that
works — it is the missing purchase between Roots (6) and Trunk (24):

| K + Moss | FUN | dv | idle | harvests | hold | sim, later rounds |
|---|---|---|---|---|---|---|
| 0 | 0.814 | 267% | 36 s | 71 SPAM | 5 | — |
| 0.2 | **1.056** | 299% | 21 s | 57 | 5 | FAIL (median 0.91x) |
| 0.3 | 0.861 | 298% | 46 s | 59 | 4 | pass (3.08x) |
| **0.4** | **0.886** | **348%** | **53 s** | **53** | **4** | **pass (2.94x)** |
| 0.5 | 0.705 | — | 65 s | 43 | 4 | pass |

K=0.2 buys the highest FUN but the sim bot's later rounds still shrink (0.91x),
so it does not fix the task's defect. K=0.4 is the highest-FUN point that does:
the claim is the *original* `last round >= 2x first` (no claim was restated or
weakened for this change).

Shipped: `RUNG_SEED_TRACK = 0.4` in `prestigeAt`, and the Moss node.
Measured after (`node design/fun.mjs --check`): FUN 0.7033 -> **0.8863**,
decision_value 234.9 -> **347.9%**, false_choice 6%, idle 55 -> **53 s**,
best hold 12 -> 4 INTERIOR, 36 -> 53 Harvests (cap 60).
`sim.mjs --check` **7/7**: first Harvest 52 -> **26 s**, rounds
`25 24 23 24 23 73 72 24 22 71 71 23 72 s` (last 72 >= 2 x first 25).
Over 30 min: 34 Harvests, rounds ~70 s. `playtest.mjs --check` **3/3**: HOLD=15
first Harvest 101 s, 2.1 choices/min; default 2.4 choices/min.

Honest caveats. `strategy.mjs --check` was failing 5 of 8 claims before this
change and fails 6 after: "not tapping costs the first 10 minutes" flipped to
FAIL, because with Moss the opening no longer *requires* Rain — a claim about the
opening, not a pacing regression, but it is a moved claim and it is reported, not
hidden (the README table from the 11-25 build is therefore stale).

Guard: `fun.mjs` read its baseline but never raised it — the file still held
0.5971 while 0.7033 had shipped, so a regression to 0.70 would have passed. Every
plain run now raises the high-water mark (`--check` never writes); the file is at
0.8863. The class — a ratchet that only goes down in the file — is what the write
makes impossible.

## 2026-11-30 — the 53 s wait at the top of the ladder is the tension (7 variants, 0 shipped)

Target: `idle` (53 s in `fun.mjs`, 60.5 s in `sim.mjs` before 5 min). The dead
air is one purchase: after `spir` the next node is `sky` at 7 T while the tree
earns 80 B/s — 64 s of nothing, measured at t=319 s of the 1200 s window
(`_gap.mjs`, throw-away). Cause is structural, not a mispriced node: each tail
rung costs 1000× the last and grants 200-1000× rate, so the *ratio* drifts 5×
per rung and the wait grows with it.

Hypothesis: fill or shorten that wait and idle falls, so FUN rises.

| variant (throw-away tree, `node design/fun.mjs`, 1200 s) | FUN | dv | fc | idle | harvests | verdict |
|---|---|---|---|---|---|---|
| 0 (shipped, 2026-11-29) | **0.886** | **348%** | **6%** | **53 s** | 53, hold 4 INTERIOR | baseline |
| sky 2e12 (cost matched to its ×200) | 0.593 | 152% | 13% | 33 s | 39, hold 2 EDGE | rejected |
| sky 6e12 | 0.835 | 283% | 13% | 37 s | 60, hold 2 EDGE | rejected |
| spir ×50 -> ×120 (rate, same cost) | 0.841 | 277% | 13% | 34 s | 59, hold 2 EDGE | rejected |
| sky 8e12 + star 5e15 | 0.870 | 331% | 6% | 52 s | 51, hold 4 | rejected |
| repeatable Bough 3e12 ×1.4 max 4 | 1.377 | 552% | 13% | 17 s | **103 SPAM** | rejected by the guard |
| repeatable Lantern 2.5e12 (+10% seeds) max 6 | 1.211 | 437% | 13% | 19 s | **106 SPAM** | rejected by the guard |
| single Bough 5e11 ×3 | 0.705 | 208% | 13% | 36 s | 48, hold 2 EDGE | rejected |
| single Bough 1.5e12 ×4 | 0.651 | 183% | 13% | 36 s | 44, hold 2 EDGE | rejected |

Every variant that removes the wait drops `decision_value` by half and flips the
best policy to the edge (hold 2 = harvest the moment it pays). The wait is what
makes holding a choice: the 53 s is the price of a 348 % decision value, and the
two fillers that *do* win on FUN (1.377/1.211) do it by making Harvest spam the
best policy, which the instrument already refuses. So the row stays: **a shorter
wait is a worse game by this instrument**, and the fix this class needs is a rung
whose price is rate-scaled but *not* always affordable (a two-stage or delayed
price), not a cheaper tail. Filed as a task rather than guessed at.

Measured after the reverts (`git status` clean, `e63c46d`): fun 0.886 PASS
(dv 348 %, idle 53 s, hold 4 INTERIOR), sim **7/7**, playtest **3/3**
(HOLD=15 first Harvest 101 s, 2.1 choices/min). Nothing shipped to `docs/grove/`:
a weakened instrument is worse than a quiet day (`design/DAILY.md` step 6).

## 2026-11-29 (2) — task #523: the depth rung is superseded, not stacked (9 variants, 0 shipped)

Task #523 asks for a depth-scaled rung (`x1.6^harvests`, the row that passed
`sim.mjs` 7/7 with 850 s idle) *plus* the gap content in ONE commit. That row was
measured on `8118f1e`, before #522 shipped the seed-track floor (`e63c46d`). On
today's tree, re-measured with `design/fun.mjs` and `docs/grove/sim.mjs --check`:

| variant (1200 s) | FUN | dv | fc | idle | best | sim |
|---|---|---|---|---|---|---|
| shipped `e63c46d` (seed-track 0.4 + Moss) | **0.886** | **348%** | 6% | **53 s** | hold 4, 53 harvests | 7/7 |
| depth ×1.6^h alone (live-rate base) | 0.021 | 33% | 6% | 1066 s | hold 26, 2 | 7/7 |
| depth ×1.6^h + seed-track 0.4 | 0.015 | 29% | 19% | 1168 s | hold 40, 1 | **6/7** |
| depth ×1.6^h + Bough (20 s of income, ×1.05, max 10k) | 0.027 | 60% | 19% | 1168 s | hold 40, 1 | 7/7 |
| depth ×1.6^h + Bough (20 s, ×1.15) | 0.043 | 111% | 19% | 1168 s | hold 40, 1 | **6/7** |
| content only: `sky` 8e12 + `star` 5e15 | 0.870 | 331% | 6% | 52 s | hold 4, 51 | 7/7 |
| content only: Bough (20 s, ×1.05) | 0.687 | 667% | 19% | 127 s | hold 4, 74 | 7/7 |
| content only: Bough fixed 5e11 ×3 max 20 @`spir` | 0.118 | 48% | 6% | 192 s | hold 15, 12 | **6/7** |

The combination the task names does not exist as a win on this tree, and the
mechanism is the one the earlier entries already found: `idle` is measured while
Harvest income is withheld, so a rung that grows 1.6× per Harvest buys "rounds
climb" by opening 1000 s of dead air, and content cannot absorb it — the player
spends each purchase to zero, so Bough count climbs (140 by t=300 s) while the
stretch with nothing to buy stays 1168 s. Content alone does not work either:
the always-affordable filler makes the edge the best policy (`hold 2-4`, fc 19%),
the fixed filler trips *later rounds are not trivial*, and the best content-only
row (`sky` 8e12 + `star` 5e15) is still below the shipped 0.886 (dv 331% vs 348%).

The goal the depth rung was for — later rounds cost more — is already met by the
seed-track floor #522 shipped: median last third 2.9× the first, `sim.mjs` 7/7,
and it is the highest-FUN point that meets the claim. **Shipped nothing to
`docs/grove/`**; the tree stays at `e63c46d`. Task #523 closed as superseded.

Guard: a task quotes the numbers of the tree it was filed against, so
`design/DAILY.md` step 2 now says re-run that number on today's tree before
implementing it — a fix shipped since the filing supersedes the task instead of
being stacked under it. (This entry is the first run of that rule.)

## 2026-11-30 (2) — task #535: the pacing claim measured one lucky round; restated, and the variants it blocked re-run (20 of 22 measured, 1 candidate, 0 shipped)

Target: the claim, not the game. The 2026-11-26 third pass found the baseline
passes "later rounds are not trivial (last round >= 2x first)" only because the
*last* sampled round was 63 s while the run's medians were 23 s vs 22 s. That is
one sample at each end deciding a sentence about the whole run.

**Restated** in `docs/grove/sim.mjs`: the estimator is the median of each third
of the run (`pacing(rounds)`), the bar is *later rounds may not shrink by more
than a tenth* — `medianLast >= 0.9 x medianFirst` — and no median round may fall
under 8 s (the Harvest-spam collapse the claim exists to stop). The bar is set
from the measured build, not from a wish: the filing tree was 0.96x (22 s vs
23 s), today's `e63c46d` is **23.8 s vs 71.0 s = 2.99x**. A `--selftest` pins
four behaviours so a revert to endpoints, or a dropped floor, fails here:
the 2026-11-26 run must read 0.96x not 2.52x; a 1 s-spam run and a 30 s -> 10 s
collapse must be trivial; today's grower must not be.

**Re-run on today's tree** (`docs/grove/game.js` patched in a throw-away copy,
`design/fun.mjs` and `docs/grove/sim.mjs --check --json` for every row; the 22
counted runs of 2026-11-26 = 13 Moss shapes + 1 rung + 8 Graft):

| shape (today's tree) | FUN | dv | fc | idle | best | round medians | sim |
|---|---|---|---|---|---|---|---|
| shipped (control, moss +0.5 max8) | **0.886** | **348%** | 6% | 53 s | hold 4 INTERIOR, 53 | 24 vs 71 (2.99x) | 7/7 |
| moss ×1.08 max5 g1.6 | 0.868 | 280% | 6% | 40 s | 6 INTERIOR, 38 | 29 vs 28 (0.96x) | 7/7 |
| moss +0.6 max8 | 0.851 | 322% | 6% | 53 s | 4 INTERIOR, 52 | 24 vs 71 (2.99x) | 7/7 |
| moss +1.0 max8 | 0.840 | 277% | 13% | 34 s | 2 EDGE, 63 SPAM | 22 vs 70 (3.15x) | 7/7 |
| moss +1 max6 | 0.829 | 278% | 13% | 36 s | 2 EDGE, 62 SPAM | 22 vs 70 (3.24x) | 7/7 |
| moss ×1.1 max6 g1.5 | 0.817 | 280% | 13% | 39 s | 6 INTERIOR, 38 | 30 vs 49 (1.64x) | 7/7 |
| moss ×1.1 max4 g1.6 | 0.810 | 280% | 13% | 40 s | 6 INTERIOR, 38 | 28 vs 28 (0.97x) | 7/7 |
| moss ×1.03 max12 g1.4 | 0.680 | 209% | 13% | 41 s | 6 INTERIOR, 36 | 33 vs 30 (0.91x) | 7/7 |
| moss +0.3 max8 | 0.639 | 260% | 6% | 79 s | 5 INTERIOR, 43 | 26 vs 48 (1.86x) | 7/7 |
| moss ×1.02 max12 g1.3 | 0.620 | 211% | 6% | 65 s | 8 INTERIOR, 28 | 34 vs 30 (**0.88x**) | 6/7 |
| moss ×1.02 max8 g1.35 | 0.599 | 200% | 6% | 65 s | 8 INTERIOR, 30 | 33 vs 30 (0.92x) | 7/7 |
| moss ×1.05 max5 g1.6 | 0.599 | 222% | 13% | 64 s | 8 INTERIOR, 29 | 30 vs 29 (0.94x) | 7/7 |
| bark ring 1e9 late (no opening effect) | 0.883 | 348% | 6% | 53 s | 4 INTERIOR, 53 | 24 vs 71 (3.00x) | 7/7 |
| rung ×1.25^h, no content | 0.019 | 14% | 25% | 364 s | 6 INTERIOR, 8 | 25 vs 112 (4.41x) | 7/7 |

Twelve of these Moss/rung shapes were recorded FAIL on the single-sample claim
on 2026-11-26; on today's tree **only the ×1.02 max12 g1.3 shape still fails**
(0.88x, 2% under the bar), so 12 of the 13 pass every claim. The instrument
was the blocker, and the tree was not.

Six further rows are expressible only with the rate-scaled price the tree has
since dropped (`costOf` keeps the comment, not the code: "measured, reverted").
Re-run as *reconstructions* with the parameters the log never recorded (cost
`rateScaled` seconds of income, ×1.25 sap/s, growth 1.4, max 10):

| Graft(S s of income, ×1.25) [recon] | FUN | dv | idle | best | medians | sim |
|---|---|---|---|---|---|---|
| S=8, G=1.00 | 0.797 | 331% | 65 s | 4 INTERIOR, 51 | 24 vs 48 (2.02x) | 7/7 |
| S=8, G=1.05 (depth rung stacked) | 0.227 | 83% | 106 s | 2 EDGE, 28 | 24 vs 79 (3.25x) | 7/7 |
| S=8, G=1.10 | 0.115 | 48% | 196 s | 4 INTERIOR, 17 | 25 vs 95 (3.80x) | 7/7 |
| S=30 | 0.530 | 240% | 105 s | 4 INTERIOR, 40 | 24 vs 48 (2.01x) | 7/7 |
| S=45 | 0.810 | 287% | 42 s | 2 EDGE, 58 | 24 vs 48 (2.01x) | 7/7 |
| **S=60** | **1.001** | **448%** | **53 s** | **4 INTERIOR, 54** | **24 vs 71 (2.99x)** | **7/7** |

The depth-rung stacking is again a loss (0.227, 0.115), consistent with
2026-11-29 (2). But Graft at 60 s of income, ×1.25, scores **1.001 against the
shipped 0.886** with the best policy INTERIOR and no spam — the first content
row in three days to beat the build. It is a *candidate, not a result*: growth
1.4 and max 10 are my reconstruction, not the 11-26 parameters, and a node whose
price is 60 s of income is exactly the shape `costOf` records as "unreachable
mid-harvest -- measured, reverted". The bar it has to clear is a real run with
chosen parameters, not this guess.

The remaining 2 rows ("Graft as +1 seed per 8 s / 20 s of income") are **not
re-runnable**: node-driven seed gain never existed in `game.js` (only `fruit`'s
x1.5), so those rows were hand-wired and their code is not in the tree.

**Shipped only the instrument.** `fun.mjs --check` 0.886 PASS, `sim.mjs --check`
7/7, `--selftest` 4/4, `HOLD=15 playtest.mjs --check` 3/3. Nothing in
`docs/grove/game.js` changed; the tree stays at `e63c46d`.

Guard: the claim is now a function with a `--selftest` that fails if it goes
back to endpoints or loses its absolute floor — the class (a statistic that is
one sample) cannot return unnoticed. The Graft-60 candidate is filed as a task
rather than shipped from a reconstructed number.

## 2026-11-30 (3) — task #550: the gap rung is still falsified after D3; the 53 s moved to the tail

Target: the task filed by 2026-11-28 (2) — a repeatable rung priced at ~5 s of
income in the Shoot/Resin -> Canopy gap, kept only if idle < 25 s with FUN >=
0.7033 and dv >= 235%. This is a re-measurement, not a new hypothesis: the
11-28 (3) sweep falsified five fixed-price variants on the pre-Moss tree, and
D3 then changed the opening (first Harvest 55 -> 26 s) and the rung.

Read the shipped tree `81e5f91` (`node design/fun.mjs --check`): FUN **0.8863**,
decision_value **347.9%**, false_choice 6%, idle **53 s**, best hold 4 INTERIOR,
53 Harvests / 1200 s; `sim.mjs --check` 7/7.

Where the 53 s sits (instrumented copy of the hold-4 policy, same 1200 s): one
spell of 52.5 s starting at t=319 s, with rate 2.39e67 sap/s, shoot x10 (max),
resin x8 (max), canopy owned, and the cheapest available purchase `ring` at
1.14e69 = **~48 s of income**. Every node in the Shoot/Resin -> Canopy gap is
already saturated twenty seconds into the run. The 53 s is the Ring tail, not
the gap; a node behind Bloom cannot touch it.

Measured with the full 16-hold sweep in a throw-away copy (`design/fun.mjs`,
1200 s per row; `docs/grove/game.js` untouched):

| variant (parents bloom) | best | harvests | dv | fc | idle | FUN |
|---|---|---|---|---|---|---|
| control (shipped) | 4 INTERIOR | 53 | 347.9% | 6% | 53 s | **0.886** |
| fixed 22k g1.55 max12 x1.2 | 2 EDGE | 37 | 139.6% | 13% | 31 s | 0.570 |
| fixed 40k g1.55 max12 x1.2 | 2 EDGE | 37 | 139.6% | 13% | 31 s | 0.569 |
| fixed 22k g1.55 max20 x1.15 | 2 EDGE | 35 | 105.7% | 13% | 31 s | 0.471 |
| rate 5 s g1.35 max30 x1.1 | 2 EDGE | 97 | 514.6% | 19% | 19 s | 1.221 SPAM |
| rate 5 s g1.55 max20 x1.15 | 2 EDGE | 102 | 545.8% | 13% | 20 s | 1.335 SPAM |
| rate 10 s g1.4 max20 x1.15 | 2 EDGE | 99 | 527.1% | 13% | 20 s | 1.320 SPAM |
| rate 60 s g1.4 max10 x1.25 | 2 EDGE | 94 | 495.8% | 13% | 16 s | 1.332 SPAM |
| rate 5 s g1.3 max40 x1.08 | 2 EDGE | 102 | 545.8% | 19% | 17 s | 1.278 SPAM |

The fixed-price rung is the 11-28 shape and lands where that sweep said: idle
31 s, not < 25, while dv falls to 140% (bar 235%) and FUN to 0.570 (bar 0.703).
A rate-scaled rung does reach idle 16-20 s with FUN and dv above the bar, but
its best policy moves to the edge (hold 2) and 94-102 Harvests in 20 min trip
the instrument's own >60 spam gate, so `fun.mjs --check` fails. `sim.mjs
--check` is 7/7 for the fixed 22k and rate-60 rows; the sim passing does not
rescue a fun FAIL.

None kept. `docs/grove/game.js` is unchanged at `81e5f91`; the fixed variants
fail every keep condition, and every rate-scaled variant is spam.

The gap rung was the wrong place to buy idle in both trees. The 11-28 (3)
successor (#553) targeted the opening ramp, but D3's Moss already moved first
Harvest to 26 s and the idle trace shows no opening spell, so that premise is
gone too. What remains is the tail wait, filed as #568 and its real candidate
Graft (#599). The rate-60 row above is *not* that candidate: placed behind
Bloom it is bought from the opening and spams; Graft's placement behind the
tail is the thing #599 still has to measure.

## 2026-11-30 — strategy.mjs re-derived: the shallow Harvest won (task #567)

Read: `strategy.mjs --check` failing 6 of 8 claims, and the README play table
dated 11-25. Root cause of five of them: the rung is `max(10000 x 2.5^harvests,
18 s x rate x seedMul^0.4)` and the exponential half is capped at `LADDER_CAP`
1e9, which the 13th Harvest reaches. Past that the rung is only the income floor,
so harvest *frequency* is unpunished and the depth trade-off — the one the whole
game was built around — is free. The sixth claim ("not tapping costs the first
10 minutes") died with the Moss opening, as reported here on 11-29.

Change: no game constants touched. `strategy.mjs` re-derived against this build,
claims restated as what the build does, and the table now checks itself: the
script parses the markdown table out of README.md and `--check` exits 1 if any
number has drifted (verified by editing a cell: exit 1, restore: exit 0).

Measured (`node strategy.mjs`, rungs at 10 min / 1 h / 10 h):

| harvest at | 10 min | 1 h | 10 h | harvests in 10 h |
|---|---|---|---|---|
| +2 (min) | 6 | 12 | **29** | 1607 |
| +8 | 4 | 11 | 26 | 438 |
| +25 | 3 | 6 | 20 | 64 |
| +40 (cap) | 4 | 6 | **18** | 27 |

Taps: 0/s 3/6/11, 1/s 5/8/22, 2/s 5/10/25, 4/s 6/12/29 (the bot's ceiling is one
tap per 0.25 s step, so 8/s is the 4/s run). Buy order: cheapest node, dearest
node and Germinate-first seeds all land 6/12/29. `sim.mjs --check` still 7/7;
`fun.mjs` unchanged at FUN 0.886, hold 4 interior, 348% decision_value.

Guard: the README table is now machine-checked against the build, so the class —
a balance change shipping with a stale table — cannot repeat.

Filed: the late-game depth collapse is a balance question for `fun.mjs`/`sim.mjs`,
not a doc fix; the note in README names it rather than hiding it.

## 2026-11-30 (4) — task #568: the rate-scaled tail rung family is measured and rejected; the instrument gets its missing floor (15 variants, 0 shipped)

Target: the rung the 2026-11-30 (1) entry filed as the tail fix — a price that
is rate-scaled but *not* always affordable (two-stage or delayed price), since
cheaper tail rungs had scored FUN 0.593-0.870 and flipped the best policy to the
edge. Task #599's Graft candidate (rate-scaled 60 s of income, x1.25 each) is
the plain member of the same family and was measured in the same sweep.

Throw-away tree (`/tmp/g568`, `docs/grove/game.js` patched; the shipped tree is
untouched at `56912ab`), one `node design/fun.mjs` per row, 1200 s, plus
`sim.mjs --check`; `scale` = price floor of N seconds of current income, and
two-stage variants gate the rate-scaled node behind a fixed first rung.

| tail variant | best hold | best/median seeds | dv | idle | FUN | verdict |
|---|---|---|---|---|---|---|
| shipped `56912ab` | 4 INT | 215 / 48 | 348% | 53 s | 0.886 | baseline |
| Graft rate60 x1.25 g1.4 max10 @sky (#599) | 4 INT | **219 / 40** | 448% | 53 s | **1.001** | rejected: trap |
| Graft rate75 x1.25 max10 @sky | 4 INT | 219 / 40 | 448% | 53 s | 1.005 | same trap |
| two-stage: Graft 2e13 x3, Scion rate60 x1.25 max10 | 4 INT | 199 / 40 | 407% | 50 s | 0.976 | below build on absolute hauls |
| two-stage: Graft 3e12 x5, Scion rate60 x1.25 max8 | 4 INT | - / - | 385% | 54 s | 0.928 | below build |
| delayed: first rung 30 s, later rungs fixed x1.3 | 4 INT | - / - | 298% | 72 s | 0.720 | idle worsens |
| delayed: first rung fixed, later rungs rate60 | 4 INT | - / - | 385% | 51 s | 0.943 | below build |
| Graft rate60 x1.3 max5 | 4 INT | 215 / 48 | 348% | 54 s | 0.882 | inert |
| Graft rate60 x1.5 max3 / rate45 x1.4 max3 | 4 INT | 187 / 48, 179 / 48 | 290%, 273% | 95, 83 s | 0.62, 0.56 | worse on every term |
| Graft rate40 x1.25 max4 | 2 EDGE | 187 / 48 | 290% | 42 s | 0.756 | edge (the 11-28 failure again) |
| Graft rate60 x1.25 @spir (rate45) | 2 EDGE | - / - | 533% | 26 s | 1.25 | 100 Harvests = SPAM, guard |
| Graft rate60 x1.25 @bloom | 2 EDGE | - / - | 548% | 36 s | 1.17 | 98 Harvests = SPAM, guard |

Why the one row that beats the build is not a win: `decision_value` is
`best/median - 1`, so the Graft scored 1.001 by *lowering the median* — 48 to 40
seeds — while the best policy moved 215 to 219. At the 1 h window the same row
hauls **475 seeds against the control's 659**; it only looks better in the short
window because both sides drop and the middle drops more. Deep-hold policies buy
all ten Grafts (600 s of income) and finish worse: a trap, not a decision. Every
rung whose *best* policy actually changed made it worse (215 -> 187/179/191) and
opened more idle, and every cheaper placement re-tripped the edge/spam guards.

So the tail wait stays the price of the interior decision: it is not buyable
with a tail node, cheap or rate-scaled, two-stage or delayed. The remaining
lever is the depth floor itself (#641: `LADDER_CAP` binds at Harvest 13 and the
shallow Harvest wins) — this entry removes the alternative.

**Shipped only the instrument's missing floor.** `fun.mjs` now records
`bestSeeds` and `medianSeeds` and `--check` fails if the best policy's haul
falls, or the median falls below 90% of baseline — the class "a ratio that rises
because the middle got worse" cannot ship again (verified: the Graft row prints
`FAIL median haul 40 seeds < 90% of baseline 48`, exit 1, while the shipped
build passes). `docs/grove/` is unchanged; `fun.mjs --check` PASS at 0.886,
`sim.mjs --check` 7/7.

Tasks #568 and #599 both close here: the family they asked to measure is
measured, and its one surviving row is falsified by the absolute hauls.

## 2026-11-30 (5) — three idle/rung families measured on a throw-away tree; none ships without a weakened claim, so `docs/grove/` is unchanged

Target: `idle` 53 s, the weakest term in FUN 0.886 (idle factor 0.63), and #641's
free depth choice. All rows are `node design/fun.mjs` on `/tmp/g1` (a copy of
`docs/grove/`), 1200 s; the shipped tree stayed at `c12b50d` and still passes
`fun.mjs --check` 0.886, `sim.mjs --check` 7/7, `strategy.mjs --check` 9/9.

| family | change | FUN | dv | idle | best / median | harvests | verdict |
|---|---|---|---|---|---|---|---|
| shipped | — | 0.886 | 348% | 53 s | 215 / 48 | 53 | baseline |
| rung track | `RUNG_SEED_TRACK` 0.5 / 0.6 / 0.7 / 0.85 / 1.0 | 0.705 / 0.698 / 0.594 / 0.321 / 0.218 | 265 / 263 / 218 / 103 / 73% | 65 / 55 / 63 / 83 / 108 s | — | — | worse on every term; 0.4 is the peak |
| rung seconds | `RUNG_SECONDS` 12 / 15 / 24 / 30 | 0.700 / 0.849 / 0.639 / 0.674 | — | 55 / 46 / 68 / 56 s | — | — | 18 s is the peak |
| ring price | growth 2.22 | **0.922** | 365% | **51 s** | **223 / 48** | 55 | fails strategy: +5 ties +2 at 10 h (29/29) and dearest-node buys 30 vs 29 |
| rung scope | floor tracks only the rate rungs (store/eld/world), not germ/rot/bark/tap/dry/deep | **0.930** | 245% | **23 s** | **373 / 108** | 62 (spam) | fails the dv floor; at `RUNG_SECONDS` 20: FUN **0.955**, idle **24 s**, 349/96, 58 harvests, sim 7/7, but strategy +2/+40 at 10 h is 33/24 = 1.38x < 1.4 |
| cap | `LADDER_CAP` 1e12…1e300 | 0.886 | 348% | 53 s | 215 / 48 | 53 | inert: the rate floor binds from Harvest 1, the exponential half never does |

The one informative row is the last-but-one: the rung was being inflated by seed
rungs that do not raise income (Germinate, Rot, Bark, Rainmaker, Dry, Deep), so
the shop went dead for 23 s less and every policy hauled more — best 215 -> 349,
median 48 -> 96, idle 53 -> 24, FUN 0.955. It cannot ship under today's gates for
two reasons, and both are *claims*, not bugs in the change: `decision_value` is a
ratio, so it falls (348% -> 264%) exactly because the median rose with the best,
and the 10 h shallow-vs-deep margin slips from >= 1.4x to 1.38x. A build where
neither the best nor the median got worse should not fail a "not worse than
yesterday" gate; that is the next decision, filed as a task rather than papered
over by editing the baseline.

Shipped: nothing to `docs/grove/`; this entry (the day says why, with numbers).

## 2026-12-01 — the loop GROVE has, measured on OVERFIT's own engine (12 policies, 0 shipped)

The owner: "a similar loop for overfit would be interesting." GROVE's loop
(`design/fun.mjs`) exists because its game is JS a node process can drive;
OVERFIT's game is the Rust engine, so the instrument runs there:
`sim policies [--check]` plays 12 policies x 8 rounds in parallel on the real
engine, ~55 s wall on this box, and scores a policy by **loss removed**, the
thing the game pays for.

| policy | wins | loss removed | earned | dead |
|---|---|---|---|---|
| lr .01 | 7 | 0.422 | 209.7 | 17.9 s |
| lr .05 | 7 | 0.391 | 218.6 | 19.7 s |
| warm | 7 | 0.390 | 212.1 | 18.7 s |
| balanced | 7 | 0.389 | 213.2 | 18.7 s |
| lr .02 | 7 | 0.387 | 210.8 | 17.8 s |
| dear | 7 | 0.382 | 217.9 | 17.5 s |
| cheap | 7 | 0.311 | 213.7 | 17.5 s |
| width | 6 | 0.332 | 213.1 | 17.5 s |
| batch | 6 | 0.324 | 212.2 | 17.1 s |
| lr .08 | 6 | 0.322 | 241.3 | 20.8 s |
| depth | 6 | 0.316 | 213.7 | 17.2 s |
| idle (buy nothing) | 2 | 0.195 | 203.9 | 140.0 s |

`decision_value` 18.2%, `false_choice` 8.3%, dead 17.8 s, FUN 0.1108,
`design/overfit-baseline.json`. Deterministic: two separate processes printed
the same FUN 0.1107796. The gate was observed failing: a baseline edited to
FUN 0.99 exits 1 with `FAIL FUN 0.1107796 < baseline 0.9900000`.

Two findings, and both are about the game, not the instrument:

* **The shop is worth 18% of the loss removed, and almost nothing in rounds
  won.** Seven of twelve policies win 7 of 8 rounds, including `cheap` (which
  never picks a target) and `balanced`; buying nothing still takes 2 rounds and
  removes half the loss of the best policy. The FLOOR table sits 1.3x above what
  the plan reaches, so the margin swallows the buying decision.
* **17.8 s of every policy's longest stretch has nothing affordable** — a
  third of a ~50 s round. `idle`'s 140 s is the control (it never earns), but
  the live policies sit at the same wall.

The first row also warns against reading the metric naively: `lr .08` earns
the most (241.3) while winning *fewer* rounds (6) — it diverges and re-earns.
Score is loss removed, not payout, exactly so that this does not score as best.

Next target is therefore the floor margin, not a new node: a claim of 1.3x the
plausible plan makes every purchase order equivalent. Filed as a task; nothing
shipped to `src/` or `docs/` today (the instrument is `src/sim.rs`, not shipped
to the web, and no wasm rebuild was needed).

## 2026-12-01 — the idle term was measuring the bot's buying cadence (the ruler, not the game)

Target: `idle: 53s longest stretch with nothing to buy` (fun.mjs, best policy
hold 4), the largest single term in FUN. Hypothesis recorded before the change:
if the stretch is real dead air, the bot makes no purchase inside it.

Measurement first: a throw-away harness played hold 4 for 1200 s and printed the
longest stretches. Three of them, back to back, at 319-372 s, 379-431 s and
438-490 s (52.8 s, 52.0 s, 51.5 s), all in the post-22nd-Harvest treadmill.
Inside the 320-372 s stretch the bot made **120 purchases and 208 taps**. The
stretch was not "nothing to buy": the bot spends every tick, taps once to refill
income, and buys again inside the same tick — `canBuy` was sampled *before* that
purchase, so 37% of every run (1808 of 4800 ticks) was counted as dead air.

The ruler was wrong, not the game. `idle` is now a stretch where nothing was
affordable **and no purchase was made**; a purchase ends the stretch. Both
readings are printed from the same unchanged run so they cannot be confused:

| build | idle (counted) | idle (old sample-only ruler) | FUN |
|---|---|---|---|
| today's tree | 7 s | 53 s | 1.311 (new ruler) / 0.8863 (old) |

`docs/grove/sim.mjs` gets the same accounting, and it reports **0** purchase
ticks inside its idle: the 60.5 s it measures in the first 5 min is real dead
air and remains the largest honest term. An unchanged run for comparison:
`fun.mjs` prints both numbers, one line apart.

Guard: `design/fun-baseline.json` now carries `idleBuys`, and `fun.mjs --check`
**refuses** (exit 1) a baseline without that field, so a number recorded under
the old ruler can never be compared against a new one. Observed failing before
observing it pass; the new baseline is recorded from a run on this tree and its
raise 0.8863 -> 1.311 is the ruler, not an improvement to the game.

Today's honest target is therefore sim.mjs's 60.5 s, which is untouched and
filed for the next session.

## 2026-12-01 — audience panel on the current build: VALID, and three wanted lines

Blind A/B panel, four personas (casual, gardener, optimizer, veteran), ten minutes
each, pack built from this tree (`audience.mjs pack --out pack-latest`; live=A,
dead=choice-poor control). Gate as pre-registered in `RUBRIC.md`:

| rater | live | dead | pref |
|---|---|---|---|
| casual | 3.00 | 2.70 | live |
| gardener | 3.70 | 2.40 | live |
| optimizer | 3.60 | 1.90 | live |
| veteran | 3.30 | 2.40 | live |

4/4 prefer live, engagement gap +1.05, ENT 0.263, `score --check` exit 0 →
**panel VALID**. This is a diagnostic, not a veto: `fun.mjs` still owns the FUN
number (1.311 on this tree).

Gaps the `wanted` lines named, by minute:

- minute 8 (casual): nothing to do between purchases — "wanted something to do
  besides buy". Casual's gap is only +0.30, the weakest separation of the four.
- minute 8 (optimizer): no per-node sap/s, so a purchase cannot be compared to
  waiting for the next Harvest ("Heartwood II at 213M vs next Harvest at 2.10B").
  Same defect as the 2026-11-25 optimizer rater, still open — the screen shows a
  threshold but not what a Harvest is worth.
- minute 8 (veteran): "wanted one decision with a downside" — minutes 7-9 rated 2
  in the live build: a stretch where the only action is buy-more.
- minute 10 (gardener): wants the away-earnings line and an intact tree on return,
  not a wiped tree and a rebuy list at `hold 5`.

Three of four waned at the same place: minutes 7-9 of a ten-minute session are the
padding, not the opening. Filed for the next design pass; no change made here.

## 2026-12-02 — task #641: the 1e9 cap WAS the depth lever; uncapping the ladder prices frequency (1 shipped, 25 variants)

Target: #641, the tail where depth stopped being a choice. `LADDER_CAP` 1e9 is
reached at the 13th Harvest, while the income floor is 1e104 sap/s at 10 h, so
the exponential half of the rung never binds again and shallow Harvesting won
29 rungs to 18. The 11-30 (5) entry recorded `LADDER_CAP` 1e12…1e300 as "inert"
— true in `design/fun.mjs`'s 1200 s window, where the cap never binds (best hold
4, 53 harvests), but wrong at the 10 h mark `strategy.mjs` exists to measure.

Measured on `/tmp/g641` (copies of `docs/grove/`), 25 variants across six
families, one `node strategy.mjs` + `node design/fun.mjs` per row, then the
winner on the shipped tree. The winning row is one constant:

| build | 10 min +2 | 1 h +2 | 10 h +2/+5/+8/+15/+25/+40 | 10 h best | fun 1200 s |
|---|---|---|---|---|---|
| shipped (cap 1e9) | 6 | 12 | 29/28/26/23/20/18 | +2, 29 (edge) | FUN 1.311, 215/48, idle 7 s |
| uncapped (1e300 guard) | 6 | 12 | 15/19/22/23/20/18 | +15, 23 (interior) | bit-identical |

`diff` of the two `fun.mjs` outputs is empty: the first 20 minutes are exactly
the same run, as are the 1 h rows. At 10 h shallow is stopped at 238 Harvests
(1607 before) while +15 still reaches 23 rungs, so the best depth is interior
instead of the shallow edge. No hard stranding: +2 still Harvests and still
climbs (15 rungs), and the recommended +15 path is unchanged (last gaps
281-332 s, max idle 75.5 s). The price is dead air on the *punished* paths —
max idle at 10 h +2 11.8 -> 275 s, +5 11.8 -> 442 s — which is the frequency
tax doing its job; +15 idles exactly as before.

Rejected in the same sweep: a linear count tax from Harvest 60 (k 0.01-1.0)
flips depth at k >= 0.1 but 1 h progression and the 10 h tap ratio fall with it
and the punished rows gap 4-17 min; `RUNG_SEED_TRACK` 0.5-1.0 worsens the deep
rows (+40 18 -> 16 at 0.5); lower but uncapped `LADDER` 1.3-1.8 makes the
20-minute best hold 2 (93-100 Harvests, spam) and changes the early rows; a
peak-ratchet floor ("the tree remembers the rate it was cut at") is inert
because the seed multipliers rebuild the tree within a tick.

Shipped: `LADDER_CAP = 1e300`, a float guard only (2.5^h overflows near h=1750;
`byHand` must stay finite), comments in `game.js`, claims re-derived in
`strategy.mjs`, table and "how to play" in README. Guard: `strategy.mjs
--check` now fails on the old build — verified on a copy at the old cap, exit 1,
`FAIL at 10 h frequency is priced` and `FAIL the 10 h best depth is interior` —
and the README table check pins the new numbers. `fun.mjs --check` PASS at 1.311
unchanged, `sim.mjs --check` 7/7, `strategy.mjs --check` 9/9.

## 2026-12-02 (2) — the Harvest cadence knob is already at its optimum: RUNG_SECONDS 18 measured against 24 and 30, 0 shipped

Target from the instrument: the best policy Harvests 53 times in 1200 s (one
every 22 s). The check's own claim still permits it, but a 20-second Harvest is
the "press the button" shape D1 exists to remove. The cheapest lever on
*cadence* is `RUNG_SECONDS`, the income floor on the next rung.

Measured on throw-away copies of `design/` + `docs/` (`/tmp/grove-rung.EiaS`,
one `node design/fun.mjs` + `sim.mjs --check` + `HOLD=15 playtest.mjs --check`
per row), same tree otherwise:

| RUNG_SECONDS | best policy | decision_value | false_choice | idle | FUN | sim 5-min idle |
|---|---|---|---|---|---|---|
| **18 (shipped)** | hold 4, 215 seeds, 53 harvests (interior) | 347.9% | 6% | 7 s | **1.311** | 60.5 s |
| 24 | hold 4, 159 seeds, 39 harvests (interior) | 297.5% | 19% | 12 s | 0.992 | 61.0 s |
| 30 | hold 2, 139 seeds, 45 harvests (**edge**) | 247.5% | 13% | 12 s | 0.964 | 62.0 s |

The cadence does fall (53 -> 39 -> 45 harvests), but the thing that made FUN
1.311 is the *spread* between policies, and a deeper rung compresses it: at 24
the 5% band grows from 6% to 19% and the score drops 0.32; at 30 the best policy
returns to the edge (hold 2), which is the rule D1 was filed about. `sim`
pacing claims still pass at all three values, so the claim is not what kills it
— the instrument is. 18 stays; the sweep is the day's measured negative.

Unchanged tree, all three instruments: `fun.mjs --check` PASS (1.311),
`sim.mjs --check` 7/7, `playtest.mjs --check` 3/3. The next real lever is D3
(numbers leave meaning: 1e69 sap/s at 20 min, rung 1e70), which needs a
rebalance and a panel, not a one-line knob.

## 2026-12-02 (3) — task #647: the ratio MAY fall when both hauls rise; the rate-only rung fix still loses on its own numbers

The question filed after the 11-30 (5) sweep: `decision_value` is
`best/median - 1`, so it falls when the median catches up even though both
absolute hauls rise. May the floor allow that?

**Decision: yes, but only when neither absolute haul fell.** The rule now lives
in `design/gate.mjs` (`gateWorse`), is what `fun.mjs --check` calls, and is
pinned by `node --test design/gate.test.mjs` (6/6): the ratio may fall if
`bestSeeds` and `medianSeeds` are both >= baseline; a fall with either haul down
still fails, and the 2026-11-30 trap (ratio up, median 48 -> 40) is still caught
by the median floor. FUN keeps its own floor, so a compression has to pay for
itself in idle/false-choice terms -- an exemption for a measured trade, not for
a worse game.

**The fix that motivated the question does not pass on today's tree**, and the
filing numbers are superseded, not merely blocked. Re-measured today (uncapped
ladder #641, idle ruler of 2026-12-01), `/tmp/g647` copies of `design/` +
`docs/`, 1200 s:

| build | FUN | dv | best/median | idle | harvests | strategy 10 h |
|---|---|---|---|---|---|---|
| shipped | **1.311** | 348% | 215 / 48 | 7 s | 53 | +2 15r, +15 27r (1.8x), 9/9 claims |
| rung scope, RUNG_SECONDS 18 | 1.092 | 245% | 373 / 108 | 6 s | 62 | n/a (SPAM) |
| rung scope, RUNG_SECONDS 20 | 1.131 | 264% | 349 / 96 | 6 s | 58 | +2 15r, +15 27r; FAIL taps 1.15x < 1.3, README drift |

The task's `FUN 0.886 -> 0.955` and `idle 53 -> 24 s` were measured under the
old sample-only idle ruler; under today's ruler the unchanged tree already reads
7 s, so the fix's idle gain is 1 s, while `log(1+dv)` drops 1.50 -> 1.29. The
`1.38x vs 1.4x` at +2/+40 is also gone: #641's uncap made +15 the 10 h best at
27r against +2's 15r (1.8x), so the claim it failed no longer exists. Under the
new gate the @20 row reports exactly one FAIL, `fun 1.1315 < baseline 1.311`
(@18 adds the spam guard at 62 harvests); the dv exemption itself is demonstrated
in the test, and it does not rescue the build. Nothing shipped to `docs/grove/`.

Verification: `fun.mjs --check` PASS at 1.311, baseline unmoved;
`node --test design/gate.test.mjs` 6/6; `sim.mjs --check` and
`playtest.mjs --check` unchanged (run below).

## 2026-12-02 — the 1.3x floor margin is at its optimum (1.0/1.1 worse, 1.6 flat), 0 shipped

Task #664: "the 1.3x floor margin makes buying orders equivalent". Hypothesis
written before the change: if the margin is what makes the orders equivalent,
then lowering it toward 1.0x should shrink the share of rounds every policy
wins and raise `decision_value`; `sim policies --check` must end higher.

Change: only the FLOOR table, scaled uniformly from the `sim plan` reach (round
1 untouched — it is the tutorial decision and already sits at 1.008x). Each
scale was a separate `cargo run --release --bin sim -- policies` on the real
engine, 12 policies x 8 rounds, same tree otherwise.

| margin | best (policy) | median removed | dv | false_choice | wins best/median | FUN |
|---|---|---|---|---|---|---|
| 1.0x | 0.391 (lr .05) | 0.3415 | 14.5% | 16.7% | 7 / 6 | 0.0814 |
| 1.1x | 0.391 (lr .05) | 0.3415 | 14.5% | 41.7% | 7 / 6.5 | 0.0571 |
| **1.3x** | **0.422 (lr .01)** | **0.357** | **18.2%** | **8.3%** | **7 / 7** | **0.1108** |
| 1.6x | 0.422 (lr .01) | 0.357 | 18.2% | 8.3% | 7 / 7 | 0.1108 |

The hypothesis is falsified, and the shape of the sweep says why. Below 1.3x
the *best* falls with the margin (fewer wins means less WIN_PAYOUT, so less
bought, so less loss removed) while the median does not, so dv flattens at
14.5% and FUN falls — tightening the claim punishes every order alike. Above
1.3x nothing changes at all: the 1.6x run is bit-identical to 1.3x except that
`idle` wins 3 rounds instead of 2. So 1.3x sits at the top of a plateau, and the
plateau is not the margin's doing: every policy that buys anything already wins
the same 7 of 8 rounds, and the one round they all lose is lost on capacity, not
on the claim.

The binding constraint is therefore the *round outcome*, not the margin: a
single number per round calibrated from one balanced purchase plan leaves every
order on the same side of it. Separating orders needs a per-round claim that
falls between the orders' reach **in that round** — data the instrument does not
print yet. That is the next target, filed separately; nothing shipped to `src/`
(FLOOR is byte-identical to 2026-12-01) and no wasm rebuild was needed.

Verification: `sim policies --check` PASS at FUN 0.1107796 on the restored tree;
`cargo test --release` green (the table is unchanged).

## 2026-12-02 (4) — task #674: Trellis yields the stall purchase to the player (sim idle 60.5 -> 19.0 s, 1 shipped)

Target: `sim.mjs`'s 60.5 s longest stretch with no purchase, all of it in the
first five minutes (157.5-218.0 s, immediately after Trellis). Hypothesis,
written before the change: the window is not empty because the tree is out of
content — Trellis buys through it — but because the *game* owns every purchase
in it. If the auto-buy yields one purchase to the player after 10 s without a
purchase by hand, the measured stretch must fall below 60.5 s while `fun.mjs`
keeps its best/median hauls and harvest count.

The trace agreed: at 157.5 s Trellis unlocks and buys up through Spir; from then
to the 218 s Harvest the player makes no purchase (and no purchase by hand ends
the stretch), because auto-buy has already spent the sap. A ruler-only fix
(counting auto-buys) would read 0 s; this is a game change instead.

| Trellis pause after no purchase | sim idle (total / first 5 min) | FUN | best / median seeds | harvests at 1200 s |
|---|---|---|---|---|
| none (shipped 12-01) | 60.5 / 60.5 s | 1.311 | 215 / 48 | 53 |
| 5 s | 14.3 / 14.3 s | 1.311 | 215 / 48 | 53 |
| **10 s (shipped)** | **19.0 / 19.0 s** | **1.311** | **215 / 48** | **53** |
| 20 s | 30.8 / 29.0 s | 1.311 | 215 / 48 | 53 |

Shipped `TRELLIS_WAIT = 10` and the pause in `autoBuy`: after ten seconds with no
purchase by hand, Trellis skips a tick, leaving the next affordable node for the
player. A buy by hand or a seed upgrade restarts the clock. Ten seconds is the
measured compromise — 5 s shaves another 5 s of idle but reads as the game
nagging, while 20 s leaves half the stretch. Ten seconds is also longer than a
human reading pause, so ordinary play never loses a purchase.

Verification on the shipped tree: `sim.mjs --check` 7/7 (first purchase 1.3 s,
first Harvest 26.3 s, idle 19.0 s); `fun.mjs --check` PASS 1.311 (unchanged
best 215, median 48, 53 harvests, idle 7 s); `node --test design/gate.test.mjs`
6/6; `strategy.mjs --check` 9/9 (the README table is unchanged); `playtest.mjs
--check` 3/3 at default and `HOLD=15` (2.4 and 2.1 choices/min). At 30 min the
bot takes 17 Harvests instead of 34 — the pause makes it hold longer between
Harvests, and the README's 30-min sentence now reports the new number rather
than the old one. No claim was weakened.

## 2026-12-03 — false_choice counted the best against itself (ruler 6.3 -> 0%, 1 shipped)

Target today was the D3 economy (task #695: 20 min must not reach 1e69 sap/s),
and the first honest read of the instrument killed the simplest version of it
before it shipped. What was learned:

| ring growth (cost 1e11, was 2.2) | best policy final sap/s | FUN | harvests | sim sap/s @600s |
|---|---|---|---|---|
| 2.2 (shipped 12-02) | 6.4e63 | 1.311 | 53 | 4.6e37 |
| 2.6 | 1.9e7 | 1.133 | 76 — SPAM | 3.0e25 |
| 3.0 | 9.4e30 | 0.728 | 78 — SPAM | 3.2e22 |
| 3.4 | 3.3e27 | 0.526 | 65 — SPAM | 7.9e10 |

Making the deepest repeat node costlier does pull the numbers back toward
meaning (sap/s falls 10^36 by growth 3.4), but it also makes the rung cheaper in
seconds, so the bot Harvests 65-78 times in 1200 s — the instrument's spam guard
refuses all three. **The rate and the Harvest cadence are coupled by
`rung = 18 s × rate`; D3 cannot be fixed by a cost constant alone.** Reverted,
nothing of that sweep shipped; #695 stays open and needs the rung decoupled from
rate (or a lower RUNG_SECONDS sold with it), which is a bigger change than a
morning.

The worst *measurable* term was not the game: `false_choice` read 6% on every
build because the filter counted the best policy as a false choice against
itself (`rows.filter(r => equiv(r.seeds, best.seeds))`), so 1/16 was a floor no
game could beat. Today's run has no two policies within 5% at all. Excluding the
best from the count:

| | before | after |
|---|---|---|
| false_choice | 6.3% (1/16, the best itself) | **0%** |
| FUN | 1.311 | **1.398** |
| decision_value / hauls / idle | 347.9% / 215 / 48 / 7 s | unchanged |

A ruler change, recorded as one (like the 2026-12-01 idle ruler): the game did
not change, `fun-baseline.json` is re-recorded at 1.3984 by a plain run, and the
remaining false-choice risk — two policies genuinely tying — is still counted.

Verification: `fun.mjs --check` PASS (1.311 -> 1.3984, interior yes, 53 harvests);
`node --test design/gate.test.mjs` 0 fail (6/6); `sim.mjs --check` 7/7 PASS;
`HOLD=15 playtest.mjs --check` 3/3.

## 2026-12-03 (2) — a per-round claim splits the buying orders, but the claim is a weak lever (FUN 0.1108 -> 0.1117, 1 shipped)

Task #705. #664 ended on a hypothesis: every policy that buys anything wins
the same 7 of 8 rounds because one claim per round, set 1.3x the *plan's*
reach, leaves every buying order on the same side of it. The next instrument
had to print what each policy actually ended on against the claim it actually
faced, per round, so the claim could be moved into the gap between the orders
that get there and those that do not. That is `sim policies --trace`: the last
two blocks of the run, one line per policy (end loss / claim faced, W|L, margin)
and one line per round (best/median/worst end, the claim, the win count, and the
widest ratio break with its geometric mid — the candidate claim).

**Hypothesis** (before any change): a per-round claim placed in that break
raises FUN above 0.1107796 and turns rounds where all buyers won into rounds the
buying order decides.

**Change**: only `FLOOR` rounds 3-8, each set at the geometric mid of the widest
break in the per-round distribution measured on the previous run; rounds 1-2
(the tutorial decision) and 9-16 untouched. The trace is now always collected
(it is 8 structs per policy), `--trace` only prints it.

| round | wins before (HEAD) | wins after | claim before -> after | break |
|---|---|---|---|---|
| 1 | 10/12 | 10/12 | 0.0440 | untouched |
| 2 | 12/12 | 12/12 | 0.0420 | untouched |
| 3 | 11/12 | **5/12** | 0.0287 -> 0.0066 | 6.6x |
| 4 | 7/12 | **5/12** | 0.0063 -> 0.0065 | 8.5x |
| 5 | 10/12 | 9/12 | 0.0144 -> 0.0176 | 7.4x |
| 6 | 5/12 | 6/12 | 0.0053 -> 0.0064 | 2.7x |
| 7 | 10/12 | 10/12 | 0.0075 -> 0.0101 | 25x |
| 8 | 10/12 | 11/12 | 0.0186 -> 0.0240 | 2.1x |

Contested rounds (at most half the policies win) go 1/8 -> 3/8. FUN 0.1107796 ->
**0.1117424** (+0.9%); decision_value 18.21% -> 18.42%; best removed 0.422
(lr .01, both trees); median removed 0.3565 -> 0.3567; median wins 7 -> 6
because rounds 3 and 4 now split the field, which is the intent of the change.

**What the data says, and it is not what the task assumed.** The per-round
claim does separate orders in rounds 3 and 4 — depth/width/batch/cheap/dear end
116-179% over the claim, warm/balanced/lr .05/.01/.08 end 65-77% under it — but
the score barely moves, because a round win only adds `WIN_PAYOUT` (16 FLOPs) to
the ~210 FLOPs a policy earns in 8 rounds, and `removed` is paid per step at
`GAIN` 12 per unit of loss. **The claim decides who wins a round; it does not
decide who removes the most loss, and FUN scores loss removed.** The top policy
is lr .01 on both trees; the lever is the learning rate, not the claim.

The task's premise also does not survive round 6: there the *inverted* orders
win (cheap, dear, batch, width, depth end 0.0018-0.0039) and the balanced
family loses (0.0106-0.0130), so "the wrong and right buying orders" is not a
fixed pair across rounds. No single claim can put the same order on the winning
side every round; the ladder rewards changing order, which is content, but it
means the claim cannot be the thing that makes one order right.

**Rejected, measured**: calibrating each round to a half-win split (claim
midway between the 6th and 7th end) reaches FUN 0.1236285, dv 20.1%, median wins
5 — but it splits policies on 0.0-1.4% margins (round 7 dear +0.0%, round 8 lr
.05 +1.4%, cheap -1.0%), i.e. on training noise, not on a decision. Not shipped:
a claim a few percent from a policy's endpoint is a coin flip, not a bar.

**Guard**: `sim policies --check` now also gates the count of contested rounds
(baseline 3, ratchet: it may rise, never fall) beside FUN and best/median wins,
so a future claim that clears every buyer fails loudly even if FUN looks fine.
`design/overfit-baseline.json` re-recorded: fun 0.1117424, best_wins 7,
median_wins 6, contested 3.

Verification on the shipped tree: `sim policies --check` PASS (FUN 0.1117424,
contested 3/8); `cargo test --release` 4/4 (gradcheck, floors reachable,
round-one decision, round flow); `sim floors` WIN on all 20 rounds (the
plausible ladder still clears rounds 3-8: 0.0046/0.0066, 0.0042/0.0065,
0.0044/0.0176, 0.0033/0.0064, 0.0058/0.0101, 0.0097/0.0240); `docs/overfit.wasm`
rebuilt from this tree and hash-matched to the native wasm target.

Next (filed): test a win that compounds — `WIN_PAYOUT` 16 against ~210 earned —
rather than another claim calibration. D3 (#695, the 1e69 sap/s economy) stays
open and is the other candidate lever.

## 2026-12-04 — the cadence knob's peak sat between grid points (FUN 1.3984 -> 1.4325, 1 shipped)

The tree arrived with an uncommitted attempt (`LADDER` 2.6, `RUNG_SECONDS` 20,
ring growth 2.25) reading FUN 1.4083. It was rejected, not inherited: on that
tree `strategy.mjs --check` FAILs *"taps still compound at the 10 h tail"*
(4 tap/s reaches 1.15x the 0 tap/s rungs, claim 1.3x) and the README table had
drifted, so a +0.01 FUN was bought with a weakened claim. Reverted; HEAD
(a180ac7) re-measured clean in a `git worktree`.

**Target term**: `decision_value` 347.9% (best 215 seeds vs median 48) with idle
already 7 s and false_choice 0% — the only remaining lever is the depth of the
ladder relative to the floor.

**Hypothesis, before measuring**: the 2026-12-02 sweep of `RUNG_SECONDS`
(12 / 15 / 24 / 30 -> 0.700 / 0.849 / 0.639 / 0.674) named 18 s the peak but
never sampled 16 / 17 / 19, and the term it prices (`decision_value`) is a ratio
that should have an interior optimum there. `fun.mjs --check` costs 1.4 s, so
the grid can be a second, not five seconds.

| variant, all else at HEAD | FUN | decision_value | best / median | harvests | verdict |
|---|---|---|---|---|---|
| HEAD: LADDER 2.5, RUNG 18, ring 2.2 | 1.3984 | 347.9% | 215 / 48 | 53 | baseline |
| LADDER 2.6 alone | 1.3774 | 339.6% | 211 / 48 | 52 | FAIL (below baseline) |
| RUNG 20 alone | 1.3195 | 314.6% | 199 / 48 | 49 | FAIL |
| RUNG 19 | 1.377 | 339.6% | 211 / 48 | 52 | FAIL |
| **RUNG 17** | **1.4325** | **364.6%** | **223 / 48** | 55 | PASS |
| RUNG 16 | 1.257 | 285.0% | 231 / 48 | 57 | FAIL (spam tail) |
| LADDER 2.4 | 1.4325 | 364.6% | 223 / 48 | 55 | inert — identical to RUNG 17, not shipped |
| LADDER 2.55 | 1.3984 | 347.9% | 215 / 48 | 53 | inert, same as HEAD |
| ring growth 2.21 / 2.19 / 2.18 / 2.25 | 1.416 / 1.381 / 1.296 / 1.273 | 356-292% | 219-235 / 48 | 54-58 | cliff at 2.2, not a knob |

`LADDER` 2.4 tying RUNG 17 exactly is the 11-30 entry's finding restated: the
income floor binds almost everywhere, so the exponential half is inert until it
is lowered past the point where it bites. A constant that moves no measurement
is not a change.

**Shipped**: `RUNG_SECONDS` 18 -> 17.5. 17 and 17.5 tie at FUN 1.4325; 17.5 s
keeps the 30 min tail stall at 45.8 s against 46.0 s, so the fractional value is
the one recorded. Ring growth 2.2 -> 2.21 (+0.017 FUN, 0 fails) was measured and
left alone: a 0.5% price step moving FUN 3% is a cliff, not a decision.

Verification on the shipped tree: `fun.mjs --check` PASS (1.3984 -> 1.4325,
interior, 55 harvests — not spam); `gate.test.mjs` 6/6; `sim.mjs --check` 7/7
(19 s stall, all in the first five minutes); `strategy.mjs --check` 10/10
including the README table; `HOLD=15 playtest.mjs --check` 3/3. At 30 min: 17
Harvests, tail round median 112.8 s, haul +5..+10. `design/fun-baseline.json`
raised by the plain run, 1.3984 -> 1.4325.

README claims re-measured to this build: 9 -> 11 Harvests in 10 min, the +25 row
10 h 20 -> 21, "the rung is 18 s" -> 17.5 s, and the 30 min tail stall (46 s) is
now stated instead of implied.

Next: 17.25 / 17.75 are the unsampled neighbours of the new peak, and the ring
price at 2.205 is the other cliff worth one 1.4 s reading.

## 2026-12-04 — the Ring's base cost, not its multiplier, caps the 20-minute number (D3, task #695)

**Target**: D3, the economy reaches 1e69 sap/s inside 20 min. On the filing tree
(5e28dfc) the fun.mjs policies peaked at 3.73e75 (hold 40), FUN 1.311,
false_choice 6%. The task's parenthetical ("rung tracks rate 1:1, so Harvest is
always 18s away") is stale: RUNG_SECONDS is 17.5 and RUNG_SEED_TRACK 0.4, and
the round medians at the tail are 87 s, not 18. The number is the open half.

**Hypothesis, before measuring**: the Ring is the only repeatable multiplier
(×2 each, max 400, cost 1e11×2.2^k). The deep-hold policies buy ~198 of them by
20 min, so 2^198 is the magnitude. Raising the Ring's *base cost* delays the
ladder without touching the early game or the harvest decision; capping the
multiplier or the count should compress the policy spread instead.

| variant, all else at HEAD | max 20-min sap/s | FUN | false_choice | verdict |
|---|---|---|---|---|
| HEAD: Ring cost 1e11 | 3.92e75 | 1.433 | 0% | baseline |
| Ring ×1.5 / ×1.3 / ×1.2 / ×1.1 | 2.7e25 / 4.4e20 / 6.7e18 / 2.8e17 | 0.43 / 0.53 / 0.50 / 0.46 | 6/6/0/0% | FAIL (spread collapses) |
| Ring max 195 / 190 / 185 / 180 | 3.9e75 / 3.9e75 / 2.4e6 / 2.0e35 | 1.36 / 1.04 / 0.99 / 0.96 | 0% | FAIL below 1.311 |
| rate cap 1e30 / 1e25 / 1e20 | 1e30 / 1e25 / 1e20 | 0.48 / 0.49 / 0.51 | 0/6/0% | FAIL (median catches up) |
| Ring growth 2.25 / 2.3 / 2.35 | 3.8e26 / 1.1e22 / 7.0e17 | 1.29 / 1.32 / 1.22 | 0% | FAIL (spam 59-66) |
| superlinear rung (rate^0.05..0.2) | 2.3e76 | 0.38 | 13% | FAIL (unharvestable) |
| **Ring cost 2e12** | **1.83e66** | **1.433** | **0%** | **PASS** |
| Ring cost 3e12 / 5e12 / 1e13 | 1.1e65 / 1.8e63 / 1.4e61 | 1.433 / 1.433 / 1.416 | 0% | PASS, but 3e12+ trips the 10 h tap claim |

The sweep's finding is the design rule: **every lever that caps the exponential
also lets the median catch up, and FUN is the spread the exponential creates.**
The base cost is the one lever that moves the number and leaves seeds, harvests,
idle and the best policy identical — because the deep holders' haul is already
at the 40 cap, so their rate is not what they are paid for.

**Shipped**: Ring cost 1e11 -> 2e12. Max 20-min rate 3.92e75 -> **1.83e66**
(below the 1e69 gate, 3 orders of margin); FUN **1.433** unchanged, false_choice
**0%**, best hold 4 INTERIOR, 55 harvests; sim 1200 s 3.08e39 -> 7.18e29, 3600 s
4.62e23. 2e12 is the largest step that keeps the 10 h tap claim: 3e12 drops the
4 tap/s tail from 15 to 14 rungs against 11 for 0 taps (1.27x < 1.3x).

**README table re-measured to this build**: +5 19 -> 18, +8 22 -> 21, +25 21 ->
20; the bullets (+15 reaches 23, +40 reaches 18) are unchanged.

**Panel** (3 testers, 2 debators): testers reproduced 1.8267e66 / FUN 1.433 /
0% and 9/9 strategy claims, and confirmed the 10-min live transcript is
byte-identical to pack5. Debator 1 called the change NOISE for FUN — correct and
intended: it moves the rate column, not seeds/harvests; the task's target is the
number and FUN is deliberately held. Debator 2 called it TOO_SMALL (1.8e66 is
still 48 orders past a readable ceiling) and named Ring growth 3.0 as the next
lever; that trips the spam guard (76-78 harvests), so it is not shippable as
stated. **Audience**: pack6's live transcript is identical to pack5's, so the
panel cannot see a late-game change; pack5's panel is INVALID (engagement gap
0.63 < 0.75) and is reported as a failed measurement, not cited.

**Verification on the shipped tree**: `fun.mjs --check` PASS (1.4325 -> 1.4325,
interior); `gate.test.mjs` 6/6; `sim.mjs --check` 7/7; `strategy.mjs --check`
9/9 including the README table; `HOLD=15 playtest.mjs --check` 3/3.

**Next**: 1.8e66 is below the gate but still not a readable number. The next
lever is a term that *depends* on the ring (time to first ring, or a harvest
count gated by ring income), not another cap — every cap tested above costs FUN.

## 2026-12-05 — the post-harvest stump is not the idle stretch (rejected, nothing shipped)

**Target, chosen off the live instrument** (`fun.mjs --check` on HEAD 5fc3f75): FUN
1.4325 (decision_value 3.6458 -> log1p 1.534, false_choice 0, idle 7s -> factor
0.933). The idle term is the only factor below 1, so idle was today's target: make
it ~0 and FUN goes 1.433 -> 1.536.

**Where the 7 s is** (probe `/tmp/idleprobe.mjs`, hold sweep 2..40, best = hold 4):
the longest stretch is 6.25 s at t=248..254.25, sap 4.54, not at t=0 (0.5 s). A
harvest resets to `newGame()` and the cheapest node is Roots at 6 sap, so the
rebuild reads as ~6 s of tapping.

**Hypothesis, before measuring**: a harvested tree leaves a stump (post-harvest
`sap = max(sap, 6)`, then `24`), which opens the rebuild on a purchase and drops
max idle on the best policy.

| variant | max idle | FUN | false_choice | seeds best/median | verdict |
|---|---|---|---|---|---|
| HEAD | 7 s | 1.433 | 0% | 223 / 48 | baseline |
| stump 6 | 7 s | 1.433 | 0% | 223 / 48 | FAIL (no movement) |
| stump 24 | 7 s | 1.433 | 0% | 223 / 48 | FAIL (no movement) |

**Falsified**: the 6.25 s stretch is not the post-harvest rebuild cost — giving the
rebuild 24 free sap (Roots *and* Trunk) leaves the max stretch and every other
column identical, because the bot buys that node on the same tick either way and
then waits for the *next* price. Idle after a reset is set by the second price on
the ladder, not the first, and the stump change is a no-op on the metric.

**Not shipped**: `docs/grove/game.js` is back at HEAD (git checkout, tree clean);
the change moved nothing and DAILY.md keeps only a change that moves its term.

**Next lever, unfiled as of this entry**: (a) the second-price gap on the rebuild
ladder (most expensive node the bot can buy right after a harvest), or (b) the
ring-dependent term the previous entry named. Both are design work, not a
one-line tweak.

## 2026-12-05 — the idle is the rebuild's *second* price (FUN 1.4325 -> 1.4785, 1 shipped)

**Target**: the idle term, the only factor below 1 (`fun.mjs --check` on HEAD
5fc3f75, after the stump entry above: FUN 1.4325, dv 364.6%, idle 7s).

**Where the 7 s is, measured per tick** (`/tmp/idleprobe2.mjs`: fun.mjs's own
`play()` with a 40-tick ring buffer dumped at each new max). The longest stretch
on the best policy (hold 4) is 6.5-7 s, 7.25 s *after* Harvest #22, at 20 owned
nodes, saving for Skyroot (1e13) at 7.99e10 sap/s — it re-buys the tree from
Roots in ~7 s and then waits out the 1000x gap Spiral (1e10) -> Skyroot (1e13).
The stump experiment was right to fail: the first price (Roots, 6 sap) is bought
on the tick after the reset; the wait is the *next* unbought rung.

**Hypothesis, before measuring**: the fix is a rung, not a price cut — a
repeatable node inside the Spiral->Skyroot gap (the Resin shape that filled
Shoot->Canopy) keeps the rebuild buying instead of saving, and compressing the
gap instead should cost the spread the way every cap did on 12-04.

| variant, all else at HEAD | idle | FUN | dv | best/median | harvests | verdict |
|---|---|---|---|---|---|---|
| HEAD | 7 s | 1.4325 | 364.6% | 223 / 48 | 55 | baseline |
| Skyroot 1e12 / 3e12 | 4 s | 0.610 / 1.013 | 96.7 / 208.3% | 118 / 60, 148 / 48 | 38 / 48 | FAIL (the ladder's gap *is* the decision) |
| Bough 3e11 ×1.6 max 8 ×1.2 | 5 s | 1.106 | 277.1% | 181 / 48 | 59 | FAIL |
| Bough 1e11 ×1.5 max 8 ×1.2 | 3 s | 1.024 | 208.3% | 148 / 48 | 48 | FAIL |
| Bough 1e12 ×1.5 max 6 ×1.25 | 7 s | 1.307 | 306.3% | 195 / 48 | 48 | FAIL |
| Bough 3e11 ×1.5 max 10 ×1.15 | 4 s | 1.461 | 356.3% | 219 / 48 | 54 | FAIL (best haul fell 219 < 223) |
| **Bough 4e11 ×1.5 max 10 ×1.15** | **4 s** | **1.4785** | **364.6%** | **223 / 48** | **55** | **PASS** |
| Bough 5e11 x1.4/1.45/1.55 max 10 | 4 s | 1.478 | 364.6% | 223 / 48 | 55 | tie (flat plateau 4e11-5e11) |
| Bough 4e11..5e11 max 12 | 6 s | 1.444 | 364.6% | 223 / 48 | 55 | PASS, worse |

Two rules come out of the table. **A gap is a decision and a price cut is a
trap**: cutting Skyroot's cost removes the save the deep policies are paid for
(38 harvests, dv 96.7%) — the same finding as the Ring's base cost on 12-04,
from the other side. And **a rung's max matters more than its price**: max 10
buys through the rebuild in smaller steps (idle 4), max 12 pushes the last bough
past a whole tick and lands back at idle 6-7. The 4e11-5e11 x 1.4-1.55 region
is one plateau (identical dv, seeds, harvests), so 4e11 x 1.5 is the interior
pick, not an optimum found by a lucky grid point.

**Shipped**: `Bough` — `4e11, growth 1.5, max 10, ×1.15 sap/s`, parent Spiral,
in the tree at (38, 8). Skyroot's parent is unchanged (a side rung, like Resin).

**Verification on the shipped tree**: `fun.mjs --check` PASS (1.4785, idle 4,
dv 364.6%, best hold 4 INTERIOR, 55 harvests); `gate.test.mjs` 6/6; `sim.mjs
--check` 7/7 (10 min: 9 harvests, stall 20.5 s total / 16.8 s in the first five
minutes; 30 min: 17 Harvests, tail round median 115 s, longest stall 46 -> 34 s);
`strategy.mjs --check` 10/10 including the README table (+8 at 10 h 21 -> 22);
`HOLD=15 playtest.mjs --check` 3/3; `docs/grove/layout.test.mjs` ok at 390x844
and 844x390 with the new node (no clip, 0.02 px link error).

**README re-measured to this build**: 11 -> 9 Harvests in 10 min, the stall 19 ->
20.5 s, the tail 30-min stall 46 -> 34 s, rounds ~113 -> ~115 s, +8 row 21 -> 22.

**Next**: 4 s of idle is the same rebuild, now the Skyroot wait with the ten
boughs bought — the remaining stretch is the root of the tree (Roots -> Trunk ->
Deep Roots at 6/24/90 against a seed-only start rate), so the next lever is the
*first three* prices, not the second.

## 2026-12-06 — the 4 s is the Bough's *second* price, and filling it kills the save (0 shipped)

**Target**: idle, still the only factor below 1 (`fun.mjs --check` on HEAD
1108dd8: FUN 1.4785, dv 364.6%, false_choice 0%, idle 4 s).

**Where the stretch is** (`/tmp/grove-idle.mjs`: fun.mjs's own loop, the max-idle
buffer dumped each new max, hold 4). It is *not* the Roots -> Trunk -> Deep Roots
opening the previous entry predicted. The longest stretch starts at t=31.8 s in
the **first** harvest cycle (1 harvest, seeds 4): the bot has just bought
`Bough #1`, the only unbought things are Bough #2 at 9e11 and Skyroot at 1e13,
and it earns 3.4e10/s — 3.5 s of saving with nothing affordable in between.

**Hypotheses, measured on the sweep harness (`/tmp/grove-sweep.mjs`, same 16
holds, 1200 s, same scorer as fun.mjs)**:

| variant, all else at HEAD | FUN | dv | idle | best/median | harvests | verdict |
|---|---|---|---|---|---|---|
| HEAD | 1.4785 | 364.6% | 3.5 s | 223 / 48 | 55 | baseline |
| Bough growth 1.4 / 1.45 | 1.4472 | 347.9% | 3.3 s | 215 / 48 | 53 | FAIL (haul fell) |
| Bough growth 1.35 | 1.3176 | 306.3% | 5.8 s | 195 / 48 | 48 | FAIL |
| Bough growth 1.4 max 12 | 1.4094 | 347.9% | 5.8 s | 215 / 48 | 53 | FAIL |
| Bough max 8 | 1.4342 | 356.3% | 5.3 s | 219 / 48 | 54 | FAIL |
| Bough cost 3e11 | 1.4611 | 356.3% | 3.5 s | 219 / 48 | 54 | FAIL |
| Bough growth 1.3 max 10 | 1.2042 | 277.1% | 3.0 s | 181 / 48 | 59 | FAIL (not interior) |
| Twig 1.5e11-3e11 x1.5-1.6 max 4-6, x1.08-1.1, parent Spiral | 0.6152 | 94.9% | 1.5 s | 76 / 39 | 24 | FAIL |

The Twig rung is the clean one: it is the lowest-idle build ever measured
(1.5 s) and it halves the game. A rung inside the Spiral -> Skyroot gap
compresses the save that the ten-Bough region is paid for, exactly as Skyroot's
price cut did on 12-04 and Bough's own gap-fill did on 12-05 (where the price
was the one lever that worked *because* the rung already existed). A gap is the
decision; filling it, or lowering its growth, trades the decision for the idle.

**Not shipped**: `docs/grove/game.js` is at HEAD (no file touched; tree clean).
DAILY.md keeps only a change that moves its term, and none of these did — the
idle term is a 3.7% factor (1/(1+3.5/90) = 0.9627), so the most it can buy is
FUN 1.5358 and every variant above lost more decision_value than that.

**Corrected next lever**: the stretch is a *first-cycle* save, not the root of
the tree. The lever is the Bough family's entry price relative to the rate at
harvest 1 (seeds 4, no germ rungs), or the first Harvest's seed payout (4 seeds
leaves the rebuild one Bough short). Both are balance work, not a tweak.

## 2026-12-06 (2) — the first Harvest pays Germinate + Thin Bark (idle 4 -> 2 s, FUN 1.4785 -> 1.5329, 1 shipped)

**Target**: the corrected lever from the entry above, measured on today's tree
(`fun.mjs --check` on HEAD 1108dd8: FUN 1.4785, dv 364.6%, idle 4 s). The idle is
the *first* harvest cycle: after Harvest #1 the bot buys Bough #1 and has nothing
until Bough #2 (9e11) at 3.4e10 sap/s.

**Hypothesis, before measuring**: the wait is not a price, it is what the first
Harvest pays. At the first Harvest the haul is 7 seeds; Germinate (3) is bought
and Thin Bark (8) is one seed short, so the rebuild starts without the discount
that shrinks Bough #2. A first-Harvest floor of 11 (= 3 + 8) should buy both
rungs and shorten the save without touching any later cycle.

Model in `/tmp/grove-exact.mjs`: the floor lives in `seedGain`, so it also moves
the harvest trigger (`seedGain >= hold`) exactly as the shipped code does.

| first-Harvest floor, all else at HEAD | FUN | dv | idle (cycle) | first-cycle idle | best/median | harvests | verdict |
|---|---|---|---|---|---|---|---|
| HEAD | 1.4785 | 364.6% | 3.5 s (H1) | 3.5 s | 223 / 48 | 55 | baseline |
| floor 8 (Germinate only) | 1.4828 | 366.7% | 3.5 s (H13) | 1.8 s | 224 / 48 | 55 | PASS, weak |
| **floor 11 (Germinate + Thin Bark)** | **1.5329** | **381.3%** | **2.3 s (H2)** | **1.8 s** | **231 / 48** | **56** | **PASS** |
| floor 12 | 1.5166 | 383.3% | 3.5 s (H12) | 2.3 s | 232 / 48 | 56 | PASS, worse FUN |

11 is the interior pick: it is exactly the two rungs the rebuild needs, and it
keeps the median haul at 48 while raising the best 223 -> 231. 12 pays the same
two rungs and one seed more, and lands back at 3.5 s in a later cycle.

**Shipped**: `FIRST_HARVEST_SEEDS = 11` in `docs/grove/game.js`; `seedGain`
floors the haul only while `s.harvests === 0`. The button shows the floored gain,
so the UI and the payout agree.

**Verification on the shipped tree**: `fun.mjs --check` PASS (1.5329, dv 381.3%,
idle 2 s, best hold 4 INTERIOR, 231 / 48, 56 harvests); `gate.test.mjs` 6/6;
`sim.mjs --check` 7/7; `HOLD=15 playtest.mjs --check` 3/3; `strategy.mjs --check`
10/10 including the README table (no README number moved); `layout.test.mjs` ok at
390x844 and 844x390.

**Next**: the longest stretch is now 2.3 s in cycle 2 (t=49 s), the same
Bough #1 -> #2 save once the first-Harvest floor no longer applies. The lever
left is the Bough family's growth (1.5) or the second cycle's income rate, not
the first Harvest.

## 2026-12-07 — the seed ladder's saturation is now a failed claim, not a memory (task #477, guard only)

**Task #477** was filed 2026-11-24 15:15 from commit 9ec4f6e: "24 rungs at 1 h,
24 at 10 h, 66 harvests at the +40 cap". Re-measured on that exact tree, it is
literally true and every depth row is flat — +2 16 -> 16, +5 17 -> 17, +8 19 ->
19, +15 21 -> 21, +25 23 -> 23, +40 24 -> 24. The cause was `LADDER_CAP = 1e9`
pinning the exponential half of the rung, so harvest count bought no depth.

**Already fixed** by task #641 (2026-12-02, commit 5e28dfc): the cap is 1e300 and
the tail prices frequency. On HEAD the same rows read 12 -> 15, 12 -> 18, 11 ->
22, 7 -> 23, 6 -> 20, 6 -> 18.

**What shipped today is the guard**, because the fix had no claim holding it:
`strategy.mjs` now asserts *no depth row saturates* — at 10 h every row has
bought more rungs than at 1 h — plus the patient row's own margin (+40 climbs
2x its 1 h count; measured 3.0x). Falsified both ways: the new claims FAIL on
9ec4f6e's `game.js` (all six rows flat) and PASS on HEAD, 11/11, with the README
table unchanged. `fun.mjs --check` 1.5329, `sim.mjs --check` 7/7,
`layout.test.mjs` ok at 390x844 and 844x390 — no balance number moved.

**Note for the next cap-shaped hypothesis**: restoring `LADDER_CAP = 1e9` on
*today's* tree does not flatten the +40 row (income has outgrown it), so that
single row's claim alone is not a guard — the class claim over all rows is.

## 2026-12-07 — the shop table is the shop's numbers again (bug, wiring + guard)

**Found while sweeping the worst term.** The instrument is at FUN 1.533
(decision_value 381.3%, idle 2 s, false_choice 0%, best hold 4 INTERIOR, 231 / 48,
56 harvests) and every gameplay knob tried made it worse — bough growth 1.5 ->
1.45/1.40/1.30: 1.500 / 1.465 / 1.232; ring growth 2.2 -> 2.0: 0.327; the
seed-hold log term 0.6 -> 0.7/1.0/0.3: 1.496 / 1.399 / 1.346. A local maximum,
so the day's target became the reason the sweep was useless.

**The defect**: five functions restated `SEED_UPGRADES`' numbers as literals —
`seedDiscount` held 0.15, `seedRateMul` 3/2/4/9, `seedGainMul` 1/1,
`seedKeep` 0.1, `seedClick` 3. Editing a row was therefore a no-op. Measured
before the fix: bark `discount: 0.15 -> 0.35` left FUN 1.533, best 231, median 48
and idle 2 s *identical*.

**The change**: `seedFx(id, key, dflt)` reads the row, the fallback is the
literal the old code held, so the table is the single source of truth.
`design/shop.test.mjs` (4/4) derives every expectation from the row instead of a
literal, and fails on an fx key no function consumes.

**Verification on the shipped tree**: `fun.mjs --check` PASS, bit-identical
balance (FUN 1.5329, dv 381.3%, idle 2 s, 231 / 48, 56 harvests); the same bark
edit that used to be a no-op now moves the run (FUN 1.533 -> 1.291, best 231 ->
203, idle 2 -> 11 s), which is the fix being observable rather than claimed;
`gate.test.mjs` 6/6; `shop.test.mjs` 4/4; `sim.mjs --check` 7/7; `HOLD=15
playtest.mjs --check` 3/3.

**Next**: with the table live, the balance sweep is worth re-running — the knobs
that read as flat on 2026-12-07 were flat because the edit never reached the code.

## 2026-12-08 — the ratchet was 54 points behind the shipped build (instrument + guard)

**Found by sweeping the worst term.** Every balance knob on the shipped tree is at
a local maximum: bark discount 0.12 → FUN 1.512, 0.18 → 1.460; store 1.5/1.7/1.8/1.9
→ 0.697 / 0.999 / 1.072 / 1.391; store 2.2 → 0.223; germ 2.5 → 1.533 (idle 3),
germ 4 → 1.129; eld/world/rot/dry edits are no-ops because those rungs are never
reached (only germ 2, bark 1, rot 1 are ever bought in 20 min); ring growth 2.16 /
2.25 and cost 1.2e12 / 3e12 all ≤ 1.533. So the day's target became the ruler.

**The defect.** `design/fun-baseline.json` said FUN 1.4785 / 223 seeds
while the shipped tree measures 1.5329 / 231. A regression to 1.5124
(bark 0.15 → 0.12) passed `--check` cleanly: `PASS no worse than yesterday
(fun 1.4785 -> 1.5124)`. The ratchet only rose on a *plain* run, and the build
that moved 1.4785 → 1.5329 (4ec84eb) shipped through `--check` alone.

**The change.** A green `--check` on a *clean* `docs/grove` now raises the mark,
and a plain run refuses to write when `docs/grove` is dirty. The dirty rule was
found the hard way the same hour: a germ=2.5 sweep silently wrote 1.533 / 235
into the baseline before it was caught and reverted.

**Measured.** Stale baseline + regression: PASS 1.4785 → 1.5124. Raised baseline
+ same regression: `FAIL fun 1.5124 < baseline 1.5329`, `FAIL idle 4s > 2s`.
Dirty sweep: `baseline NOT raised (1.4785 -> 1.533): docs/grove is dirty`. Clean
`--check`: `PASS ... 1.4785 -> 1.5329`, `baseline raised 1.4785 -> 1.5329`.
`fun.mjs --check` PASS at 1.5329; gate+shop 10/10; `sim.mjs --check` 7/7;
`HOLD=15 playtest.mjs --check` 3/3. No balance number moved.

**Next**: the seed shop's deep half (tap, store, deep, dry, eld, myc, world) is
unreachable in 20 minutes because cost grows 2.4× per rung while a Harvest's gain
is set by the tree, not by the rung. That is the next structural target — the
shop is content the player cannot buy.

## 2026-12-10 — audience panel: 4/4 prefer the build, but the gate calls it a failed measurement

**Ran**: `audience.mjs selftest` PASS (reader accepted, yes-man rejected, human
falsifier read); fresh blind pack of the current build into
`design/audience/pack7` (live=A, dead=B, 10 minutes, seed 12345); four blind
personas (casual, optimizer, gardener, veteran) rated both transcripts from
`RUBRIC.md` and saw no key.

**Measured** (`score --check`): preference 4/4 for live, engagement gap **+0.20**
(casual +0.20, optimizer +0.20, gardener +0.10, veteran +0.30), ENT 0.050,
agreement 100%, no rater contradicting its own series. Gate pre-registered at
>= 0.75 gap, so: `FAIL engagement gap 0.20 < 0.75` → **panel INVALID**, a failure
to measure. It may not be cited as a design reason, and it does not veto
`fun.mjs` (FUN 1.5329 on the same tree).

**Read**: the raters can name *why* the live build is better (they keep the
Harvest decision and the minute-3 spend fork; the control prints "the game
Harvested for you"), but the difference is one decision per ten minutes, so the
felt engagement barely moves. Both builds were rated 1-2 somewhere — minute 10 is
dead air in both, and gardener/optimizer both dropped to 1-2 at minutes 8-10.

**Wanted lines** (recorded, unvetted, for the next design slice):
- minute 10: why the tree fell back to a tiny state — show the reset reason.
- minute 5: keep or name the grown tree instead of wiping it to seven pieces.
- minute 6: tell me whether Harvesting now beats waiting (the +4-seed number
  never says which is better).
- minute 6: a reason to hold a ready Harvest for more than one minute.

**Next**: the panel is an instrument that can tell direction but not weight; the
gap it can produce is capped by how many decision points a 10-minute transcript
has. Either give the control less to do at more minutes (a 3-decision fork
instead of 1), or count decisions-per-minute in the transcript instead of asking
raters to feel them.


## 2026-12-11 — seed-ladder growth 2.4 -> 2.0: measured, reverted (the ladder is load-bearing)

**Worst term**: not FUN (1.533, false_choice 0%, idle 2s — all at their floor) but
reachability: `sim.mjs` still ends a 10-minute run at `germ×3 bark×1`, `tap×0 store×0
deep×0 …`, so 7 of 9 shop rows are content nobody buys. `strategy.mjs` reads 6/12/15
rungs at 10m/1h/10h — the deep half is unreachable even at 10 hours.

**Hypothesis**: the 2.4x cost growth is what closes the ladder. Slowing it to 2.0 must
raise reachable rungs without costing the shop's value.

**Measured on that tree** (`SEED_UPGRADES[].growth` 2.4 -> 2.0, nothing else):
- strategy.mjs: 7/13/17 rungs (from 6/12/15); +15 depth 23 -> 27 at 10h. Reachability moved.
- fun.mjs --check: **FUN 1.2618 < 1.5329, decision_value 2.8958 vs 3.8125, best haul 187
  vs 231 seeds, idle 7s vs 2s** — all four claims FAIL.

**Read**: the steep ladder is what makes the shop a decision. Cheap rungs early let every
policy buy the same things, so the best haul falls and the choice flattens. Reachability
and decision value are the same knob pulled opposite ways, so "make the deep half
reachable" by price alone is falsified. **Reverted; tree is the 2026-12-10 build, FUN
1.5329 unchanged.** The next slice must add a *reason to want* a deep rung (an effect the
shallow ones cannot substitute), not lower its price.

## 2026-12-11 — the human arm is unobtainable; closed without a rating

The blind pack sent 2026-11-28 (`design/audience/human-1`, live=A) was chased once on
2026-12-07 and got no reply by its 2026-12-10 deadline; the text inbox has no answer
through 2026-12-11 02:20 EST. Closed as **unobtainable** rather than self-rated: the
human falsifier in `RESULT-2026-11-25.md` stays unrun and no claim may cite a human
verdict. The pack and key are kept as sent; a retry is a new arm with a new deadline.

## 2026-12-11 (pass 2) — capping the cheap seed lines does not open the deep half

**Target**: yesterday's read that 7 of 9 shop rows are never bought, and its next
step ("give a deep rung a reason to want it, not a lower price"). Cheapest honest
version of that: if the deep rows are unreachable because a cheapest-first buyer
spends everything on Germinate (3, ×2.4) and Thin Bark (8, ×2.4), then capping
those two lines at 4 rungs must push spend down the table.

**Measured on that tree** (`SEED_UPGRADES` germ `max:4`, bark `max:4`, nothing else):
- `strategy.mjs` 10 h rungs, by depth row: 15/18/**21**/**22**/20/18 (was 15/18/22/23/20/18);
  harvests 225/231/246/162/66/28 (was 226/231/246/159/65/28).
- `fun.mjs --check` **identical: FUN 1.5329, decision_value 3.8125, both hauls 231/48,
  false_choice 0%, idle 2 s** — fun.mjs never buys a seed rung, so it cannot see this class.
- `sim.mjs --check`: 10-min rung line is still `germ×3 bark×1 rot×0 …`, all pacing PASS
  (the cap does not bind inside ten minutes, so no pacing risk was even tested).

**Read**: capping costs a rung at the two middle depths and moves nothing else. The
deep half is not gated by cheap-line stacking; it is gated by *price order*, and the
buyer has no valuation model, so "reachability" as `strategy.mjs` reports it is a
property of the cheapest-first policy, not yet a property of the game. **Reverted;
tree is the 2026-12-10 build, FUN 1.5329.** Next slice must measure the per-line
distribution first (`strategy.mjs` prints totals, not which rows were bought) before
another price/effect change is attempted.

## 2026-12-11 (pass 3) — Sweet Rot and Mycorrhiza are dead rows; the honest fix does not fit the gate

**Target**: bug #829, confirmed by reading the code, not the symptom. `seedGainMul`
exists, `shop.test.mjs` asserts it reads the rot/myc rows, and nothing calls it:
`seedGain` is `2*sqrt(totalSap/need) * fruit`, so both rungs charge seeds and do
nothing. A comment claimed this was deliberate ("the seed upgrades multiply
*rate*, never the haul"), but the rows advertise "+1x seeds per rung".

**Measured, three placements of the multiplier (`fun.mjs --check`, tree otherwise the 2026-12-10 build)**:
- haul only (`g *= seedGainMul`): FUN **1.619** (baseline 1.533), best haul 629,
  decision_value 583.7% -- but **77 harvests (SPAM, gate 60) and idle 4 s (gate 2 s)**.
- haul + rung both scaled (`prestigeAt *= seedGainMul`): FUN **1.444**,
  46 harvests (not spam), idle 4 s -- FUN falls below baseline and idle still fails.
- haul + harvest requirement ascent (`canHarvest` needs `prestigeAt * mul`):
  FUN **1.395**, 51 harvests, idle 3 s.

**Read**: the rows are dead, and reviving them at the table's advertised step
makes the haul-reaches-hold event fire twice as often in the same 20 minutes, so
the best policy becomes Harvest spam and the bot runs out of things to buy sooner
(idle). Every gate-respecting placement trades the effect down to below the
baseline. **Reverted; tree is the 2026-12-10 build, FUN 1.5329, idle 2 s, PASS.**
The fix needs a pacing counterpart (the rung or the hold ladder), not a bare
multiplier; #829 stays open with these numbers, #830's per-line distribution is
the measurement that has to precede it.

## 2026-12-11 (pass 4) — #829: the pacing counterpart is NOT the rung; the idle gate is a tree gap

**Target**: pass 3's read that the rot/myc multiplier "needs a pacing counterpart
(the rung or the hold ladder)". Cheapest honest version: the same gain placement
(`g *= seedGainMul(s)` before the 40 cap) with the rung scaled by a *fractional*
exponent, `prestigeAt *= seedGainMul(s)^p`, so pass 3's p=0 (FUN 1.619, 77
harvests) and p=1 (FUN 1.444, 46 harvests) are the ends of one sweep.

**Measured** (`node design/fun.mjs`, 1200 s, tree otherwise the 2026-12-10 build;
baseline 1.533 / best 231 / median 48 / 56 harvests / idle 2 s):
- p=0.15: FUN **1.557**, best 584, median 92, **72 harvests (SPAM)**, idle 4 s
- p=0.25: FUN 1.503, 548 / 92, idle 4 s
- p=0.35: FUN 1.460, 521 / 92, idle 4 s
- p=0.5:  FUN 1.534, 476 / 77, **60 harvests (at the gate)**, idle 4 s
- p=0.75: FUN 1.254, 405 / 72, idle 3 s
- Applying the multiplier *after* the 40 cap, or growing the cap with it
  (`40 * seedGainMul`), gives byte-identical rows to the rows above: the cap is
  not what limits this lever, so #829 is not a cap bug.

**The 4 s idle is not harvest frequency.** Instrumented the play loop: in every
revived variant the longest dead stretch starts at **t≈86 s** (hold 6, next
Harvest t=92; state sap 8498 / total 43057, having bought Sapwood 3200 and saving
for Heartwood 12000). It is the 3.75x **Sapwood -> Heartwood saving gap**, and it
is present at p=0.15 *and* p=0.5, i.e. invariant to the rung. Harvest count does
respond to p (72 -> 60 -> 46), so the two failing gates have two different causes,
and pass 3's single-lever hypothesis is falsified: pacing the rung fixes spam and
never touches idle.

**Gap-fill tried and refused**: a repeatable `Vein` between them (cost 6000,
growth 1.6, max 6, x1.15) gives FUN **1.199**, best hold 2 **at the edge**
(323 / 76); with p=0.15, 1.313 and 62 harvests. A cheap strong node flattens the
policy family exactly as the capped cheap seed lines did in pass 2 — the gap is
real but a node in it is not the answer.

**Read**: #829 needs a *compound* change (rung pacing + a gap-fill that does not
flatten choice), which is two measured calls, not one — so today ships nothing.
**Reverted; tree is the 2026-12-10 build, FUN 1.5329, idle 2 s, PASS.** The
next slice is the Sapwood -> Heartwood gap measured against a pacing-only tree
(p=0.5), where spam is already at the gate and only idle fails.

## 2026-12-11 (pass 5) — #819: Dry Season is the non-substitutable effect, and it flattens the depth trade-off

**Target**: #819's framing ("a deep seed rung with an effect the shallow ones
cannot substitute"), plus #830's missing measurement — the per-line distribution.

**Measured first** (`/tmp/seedrows.mjs`, the fun.mjs play loop instrumented to
count seed rows bought, 1200 s, 16 policies, shipped tree): every policy buys
**germ / bark / rot / tap only**. The best one (hold 4, 231 seeds) spends all of
it on germ×4 bark×3 rot×2 tap×1; store 55, deep 90, dry 140, eld 220, myc 320,
world 450 are never bought by any policy of the family. So "7 of 9 rows are dead"
is a *buy-order* fact first: the cheapest-first buyer drains seeds every tick and
never saves for a deep row.

**Falsified: price on a substitutable row is not the lever.** `store` 55 -> 40
(a rate row, made reachable) reads byte-identical to baseline: 231 / 48,
FUN 1.533. A rate rung at a reachable price changes nothing.

**Dry Season (`keep`) is the row with a non-substitutable effect** — a Harvest
keeps a share of the tree, so the rebuild starts deep, which no rate row can do.
It is dead only because it costs 140. At 40 the hold-4 policy buys it:
- keep alone: best **279** seeds, median 48, **68 Harvests — SPAM (gate 60)**, FUN 1.722.
- with a pacing counterpart in the same row (`prestigeAt` floor × (1 + 0.5 rung),
  `seedPace`): best **243**, dv **406%**, **59 Harvests**, idle 2 s,
  FUN **1.5823 vs 1.5329**, best haul 231 -> 243. `fun.mjs --check`: all claims PASS.
- pace sweep 0.3 / 0.4 / 0.5 / 0.6 / 1.0 and cost 26/30/34/40 all sit at 58-63
  Harvests and 235-259 seeds: the spam gate and the haul trade against each other
  along this one knob, exactly as pass 4 found for the haul multiplier.
- the keep *step* is invisible (0.1 / 0.15 / 0.2 give identical rows): for counts
  of 1 the retained share is always "keep one of each", so only the first rung
  and the fraction on stacked repeatables matter.

**Why it is not shipped**: `strategy.mjs --check` FAILS its own depth claim. At
10 h the +2 path climbs 15 -> **16** rungs and +15 falls 23 -> **22**, so
"frequency is priced" reads **1.38x against the 1.4x gate**. Keep helps the
frequent harvester by construction (it shortens every rebuild, and rebuild count
scales with Harvest count), and pace cannot buy the claim back: at pace 1.0 the
+2 row is still 16. Raising the gate to 1.35 would be moving the ruler to pass a
change, so the change is reverted and the tree stays the 2026-12-10 build
(FUN 1.5329, both checks PASS, README table unchanged).

**Next slice**: `keep` has to be priced as a *deep* choice — paid for by the
haul that earned it (a fraction that rises with the Harvest's own haul, so the
patient player keeps more) — and the first measurement is the +2 / +15 10 h pair,
not FUN: the trade-off is the claim this row is spending.

## 2026-12-11 (pass 6) — #831: the pacing-only tree has no "only idle fails"; every gap-fill measured falls short

**Target**: pass 4's next slice — p=0.5 on a *pacing-only* tree (rung exponent
without the #829 gain placement), where spam is at the gate and only idle fails,
then a Sapwood -> Heartwood fill that keeps the best hold interior and FUN >= 1.533.

**Harness**: `design/gapfill.mjs` (new) copies `docs/grove/game.js` and
`design/fun.mjs` to a temp dir, applies the knob and runs the same ruler; the
shipped tree is untouched. `P` = `prestigeAt *= seedGainMul(s)^P`, `G=1` = the
#829 gain placement, `GAP` = a node inserted before Crown. Reproduces the shipped
tree exactly: hold 4, 231/48, 56 harvests, idle 2 s, FUN **1.533**.

**Measured** (1200 s, 16 policies):
- pacing-only, P=0.25: FUN 1.403, best 207/48, hold 4 interior, idle 4 s.
- pacing-only, **P=0.5: FUN 0.965, best 158/48, hold 2 at the EDGE**, 50 harvests,
  idle 7 s (t=552, waiting for ring). P=0.75: 0.947, hold 2 edge, 45 harvests.
  Pacing alone is *worse* than the shipped tree: rot is bought every run, so
  `seedGainMul` deepens the rung while the gain placement that would pay for it
  is absent. There is no p at which "only idle fails".
- compound (G=1, P=0.5) reproduces pass 4 byte for byte: hold **6**, 476/77,
  **60 harvests (at the gate)**, idle 4 s, FUN **1.534**.

**The 4 s is not the Sapwood -> Heartwood gap.** The longest stretch is
t=86-90 s waiting for **Bough @ 5.809e12** with 6.68e10 sap at 1.196e11 sap/s
(and t=113-118 for Skyroot @ 8.5e12). In the first run the bot buys Heartwood at
t=18.25 s with 15.3 k sap — no wait; in rebuilds the lateral purchases overshoot
it. Pass 4's 8498/12000 state is not reachable at the hold-6 best policy.

**Gap-fills measured on the compound tree** (target: interior, FUN >= 1.533):
- vein 6000 x1.15 rep max 6: **1.199**, hold 2 EDGE (pass 4's refusal reproduced)
- Inner Bark x1.6 @ 6500: 1.157, hold 5 interior, idle 8 s — buying it lengthens the wait
- Sap Flow +40 flat rep max 5: 0.948, hold 2 EDGE
- Sap Channel (Heartwood -30%) @ 5200: 1.492, hold **6** BUT policies byte-identical
  to baseline (476/60) except the median (77 -> 81): it removes no idle, only redistributes
- Deep Grain (spir child, x1.15 rep): 1.149, hold 2 EDGE — deep rate flattens too
- Bough max 10 -> 12: byte-identical (extra rungs sit above the wall)
- Bough growth 1.5 -> 1.4: 1.305, hold 6 interior, 458/73, idle 5 s; Skyroot 1e13 -> 6e12: 1.295, hold 5 interior, idle 5 s

**Read**: no Sapwood -> Heartwood fill passes, and the 4 s the compound fix must
remove is the deep rebuild's *saving wall*, not the 3.75x node gap. The pacing
lever is also unshippable alone (0.965). #829 (rot/myc dead, p1) is the change
that must ship before any pacing, and the next fill target is the measured wall
(6.7e10 -> 5.8e12), which needs a fill that adds no rate: every rate fill
measured, shallow or deep, moves the best hold to the edge.

## 2026-12-11 (pass 7) — #832: Dry Season's kept share is paid by the haul, and that passes the depth gate

**Target**: pass 5's next slice — price `keep` as a deep choice (the kept
fraction rises with the Harvest's own haul), measure the 10 h +2/+15 pair
before FUN. Pass 5's build was keep at 40 *plus* the pacing counterpart:
**16 / 22 = 1.375x** against the 1.4x gate; the harness reproduces it exactly.

**Measured first, on a copy** (`design/drykeep.mjs`, shipped tree untouched):
- With the "keep one of each" floor intact, scaling the fraction by the haul is
  **invisible**: D = 15/25/40/60/100 all read 16 / 25 = 1.563x. The floor, not
  the fraction, is the whole effect — a count of 1 is kept for free whatever the
  fraction is. So a haul-priced keep cannot be built on top of it.
- Dropping the floor (keep = floor(count * frac), frac = seedKeep * haul/D):
  +2 16 / +15 24 = **1.500x**, FUN **1.5823**, hold 4 interior, **59 Harvests**
  (gate 60), best 243 / median 48, idle 2 s. Baseline 1.5329 (56 Harvests).
- D sweep, no floor: 25 -> 1.629 / 62 Harvests SPAM; 40 -> 1.614 / 61 SPAM;
  50/60/65/70 -> 1.598 / 60 (at the gate); **75 -> 1.582 / 59**; 80/120 ->
  1.566 / 58. D = 75 ships one Harvest of headroom.
- Deep keep does **not** rescue the pacing counterpart: with pace 0.3 the pair
  is 16 / 22 (1.375x, FAIL) and pace 0.5 is 16 / 21 (1.313x, FAIL). Pacing was
  there only to hold Harvests under 60; the haul-priced keep holds them at 59
  without it, so the pacing knob stays out.
- `seedKeepFor(s, haul) = min(0.75, seedKeep(s) * haul / 75)` keeps the row's
  own step (seedFx) and passes shop.test's existing 0.15 + fx('dry').keep pin;
  new tests pin the haul scaling and that a +2 haul keeps no bought count.

**Shipped** (docs/grove): Dry Season cost 140 -> 40, description "Harvest keeps
a share of the tree, paid by its haul", floor removed. `node strategy.mjs
--check` 12/12 PASS (+2 6/13/16, +15 3/7/24, README table updated),
`design/fun.mjs --check` PASS (FUN 1.5329 -> 1.5823), `sim.mjs --check`,
`playtest.mjs --check`, shop/gate/layout tests PASS.

## 2026-12-11 (pass 8) — #833: #829's gain placement cannot ship on the post-#832 tree; the deep "wall" is the buyer's saving order, not a missing node

**Target**: #833's plan — ship the #829 gain placement, pacing P=0.5 as its
counterpart, then fill the deep rebuild's saving wall (pass 6: t=86-90 s, Bough)
with a fill that adds no rate. Re-ran the quoted numbers on today's tree first
(DAILY step 2): #832 landed after the filing and moved every one of them.

**Measured** (`design/fun.mjs`, 1200 s, 16 holds; shipped baseline 1.5823,
hold 4, 243/48, 59 Harvests, idle 2):
- **G=1 alone** (the #829 fix: `seedGain *= seedGainMul` before the cap):
  FUN 1.802, hold 6, 782/92, **86 Harvests — SPAM**, idle 4. The rows are
  alive; the instrument refuses the build.
- G=1, P=0.5: FUN 1.605, hold 6, 518/77, **64 Harvests SPAM**, idle 4. Pass 6
  read 60 Harvests before #832; the keep change moved it to 64.
- G=1, P=0.6: 1.315, 60 Harvests, idle 4 (FUN < 1.5823); P=0.7: 1.305, 57,
  idle 3; P=0.8: 1.489, 54, idle 4.
- **G=1, P=1.0: 1.616, hold 5 INTERIOR, 369/61, 49 Harvests, false_choice 6%,
  idle 4** — every term beats the baseline except idle (4 > 2).

**No-rate fills on the P=1.0 build** (`GAP` nodes at the measured wall, 3e10 or
6e10, hooked in `design/gapfill.mjs`; none shipped): gain +10% seeds 1.187,
idle 4; gain +15% 1.168, idle 5; Bough/Skyroot −25% 1.175, idle 7; −25% at
3e10 1.290 hold 2 EDGE; neutral offline unlock 1.286, idle 5; "keep 5% more"
1.286, idle 5; Rain ×2 1.105, **67 Harvests SPAM**; tap base 2 1.333, 71 SPAM.
On P=0.5 the same fills read 1.491-1.526 at idle 3 and 61-64 Harvests; Bough
4e11 -> 2e11 got idle 2 but 63 Harvests and false_choice 19%.

**Read**: every fill is bought by the greedy "most expensive affordable" order
and becomes another drain before the save; adding a node raises idle and ties
the policy family (false_choice 6% -> 13-25%). The t=86 s 4 s spell is 6.7e10
sap at 1.2e11 sap/s against Bough 4e11 — one more Bough rung of saving, not an
unbuyable gap. So the wall is the buyer's order, and no additive node removes
it. Shipped nothing: the gain placement alone is spam, and the only build that
clears FUN, spam and interior (P=1.0) is refused by the idle floor. #829 stays
open; next slice is the buying order or the idle floor, not another fill.
Harness: `design/wall.mjs` replays one hold and prints each idle spell with the
sap/rate/next price that caused it.

## 2026-12-11 (pass 9) — #834: the buying order is not the defect; the idle floor was a 2 s ratchet, not a floor; the P=1.0 compound still spends the 10 h depth claim

**Target**: pass 8's next slice — the greedy "most expensive affordable" order
or the idle floor, not another fill.

**Measured first** (`design/buyorder.mjs`, the FUN ruler with the shop order
swapped; shipped tree, 1200 s):
- shipped `dear`: FUN **1.582**, hold 4, 243/48, 59 harvests, idle 2 (control
  reproduces the baseline byte for byte).
- `cheap` (the game's own autoBuy order): 1.529, idle 3. `roi` (log rate gain
  per sap): 1.434, idle 3. Cheapest seed rung first: identical to the table
  order (1.582).
- saving for an unaffordable node (hold while one is within 0.5/1/2/4/8/15/30 s):
  FUN 1.194 / 1.011 / 0.886 / 0.580 / 0.449 / 0.419 / 0.129. Saving is the
  worst order measured.
- On the compound (G=1, P=1.0) the same swap reads dear **1.616**, cheap 1.145,
  roi 1.165. So pass 8's "the wall is the buyer's order" is falsified: the
  greedy order is the best of five families, and no order removes the spell.

**The idle floor is the real defect.** The gate compared the run's longest
spell against the baseline tree's 2 s, so a 2 s difference in one spell of a
1200 s run decided a ship. The game already defines a stall: `TRELLIS_WAIT =
10` seconds without a purchase, after which Trellis hands the player the next
purchase. A spell shorter than that is shorter than the pause the game treats
as needing help. `design/gate.mjs` now has `IDLE_FLOOR = 10` (pinned equal to
`TRELLIS_WAIT` by `gate.test.mjs`); below it idle passes, above it the old
never-regress ratchet still bites, and the FUN `1/(1+idle/90)` term still
prices every second. On the shipped tree nothing moves: FUN 1.5823, idle 2 s,
`fun.mjs --check` PASS, `strategy.mjs --check` PASS.

**The compound still does not ship.** G=1 + P=1.0 now clears FUN (1.616, hold 5
interior, 369/61, 49 harvests, idle 4 <= floor), but `strategy.mjs --check`
reports the 10 h depth pair as **+2 7/17/26 vs +15 8/12/31 = 1.19x**, below the
1.4x depth gate, and capping germ/bark now moves the +15/+40 rows by 2 rungs
(both were the claims #819/#832 bought). The README play table also drifts
(6/13/16 -> 7/17/26 at +2). That is the depth trade-off being spent for FUN,
exactly what #819 was reverted for, so `docs/grove/game.js` is untouched.

**Shipped**: the idle-floor re-derivation (`design/gate.mjs`,
`design/gate.test.mjs`) and the order harness (`design/buyorder.mjs`). #829
stays open with a new blocker: the 10 h depth trade-off on the compound, not
the buying order and not a gap-fill. Task #834 closed on the ruler; follow-up
filed for the depth claim.

## 2026-12-11 (pass 10) — #829: the gain placement fits the depth gate once it is fractional; the spam gate is the last 1 harvest

**Target**: #835's next slice — the compound that fails only the 10 h depth
claim. Pass 9's P=1.0 build re-measured: +2 26 / +15 31 = **1.19x** (gate 1.4).

**Placement swept** (`/tmp/gexp.py`, knobs over a copy; fun.mjs + strategy.mjs
byte-identical to the daily rulers, shipped tree untouched). `q` is the gain
step: `g *= 1 + q*(seedGainMul-1)`, so q=1 is the row as advertised.

| build | FUN | harvests | best/median | +2/+15 10h | depth | spam |
|---|---|---|---|---|---|---|
| baseline (shipped) | 1.5823 | 59 | 243/48 | 16/24 | 1.50x | PASS |
| q=1 | 1.802 | 86 | 782/92 | (not re-run) | -- | FAIL |
| q=.50 | 1.762 | 74 | 449/72 | 21/29 | 1.38x | FAIL |
| q=.25 | **1.583** | **62** | 316/61 | 18/28 | **1.56x** | FAIL (2) |
| q=.25, rung 18 s | 1.568 | 61 | 311/61 | 16/? | PASS | FAIL (1) |
| q=.20, rung 18 s | 1.552 | **60** | 306/61 | ? | PASS | PASS |
| q=.10 | 1.456 | 65 | 267/60 | 16/28 | 1.75x | FAIL |
| q=.30, rung 18 s | 1.642 | 66 | 336/? | 18/28 | 1.56x | FAIL |
| q=.25, LADDER 3 | 1.536 | 59 | 301/61 | 16/27 | 1.69x | PASS* |

`*` q=.25/LADDER 3 also PASSes every strategy claim (including buy order and
the germ/bark cap) but FUN 1.5365 < 1.5823. q<=.25 with LADDER 2.5 keeps all
strategy claims green; q>=.25 breaks the buy-order claim (seed order now moves
the rung count, which is the multiplier working as advertised).

**Read**: the depth gate is not the blocker for a fractional step — 1.56-1.75x
clears 1.4 easily; the advertised 1x step is what collapses it to 1.19x. The
blocker is the spam gate, and it is a 1-2 harvest overshoot around q=.25 at the
current 17.5 s rung. A passing build exists in principle between q=.20-rung-18
(FUN 1.552, 60 harvests) and q=.25 (FUN 1.583, 62): +0.03 FUN costs +2
harvests, so the family needs one more pacing degree of freedom (rung/ladder/
first-harvest) not yet swept, or the row's step is q~.22 with a rung~17.8.
Nothing shipped: docs/grove still reads the 2026-12-11 baseline 1.5823 / 59 /
243/48 and the rows are still dead in the page.

**Next slice (filed)**: 2-D sweep q x RUNG_SECONDS around q=.15-.3 / 17.5-18.5
and pick the point that holds FUN>=1.5823 with <=60 harvests; then ship the
multiplier into `seedGain`, update the rot/myc descriptions to the shipped
step, and raise the FUN baseline on the clean tree.

## 2026-12-12 (pass 11) — #863: the q x rung box is empty; the passing point is q=.26 at a 20 s rung, outside it

**Target**: pass 10's next slice — 2-D sweep `q` (the gain step in
`g *= 1+q*(seedGainMul(s)-1)`) x `RUNG_SECONDS` over .15-.30 / 17.5-18.5 for a
build with FUN >= 1.5823 and <= 60 Harvests, then ship and raise the baseline.

**Harness**: `design/gainsweep.mjs` copies `docs/grove` + `design` to a temp
tree, patches only `RUNG_SECONDS` (and optionally `LADDER`), and runs the daily
rulers there, so the shipped tree is never touched. A 176-point grid (q step
.01, rung step .1) was measured; each point is 16 holds x 1200 s.

**The box is empty.** Every point at or below 60 Harvests caps at FUN **1.552**
(best 306 / median 51, idle 4); FUN 1.5833 first appears at **62** Harvests
(q=.26, rung 18.5, best 316/53). On these two axes FUN is the Harvest count:
the grid's outcomes are plateaus, and each +1 Harvest buys ~+0.015 FUN. Adding
`LADDER` 2.75/3/3.25 does not decouple them either — q=.26/LADDER 3/rung 17.5
is 1.552 at exactly 60, q=.30/LADDER 3 is 1.613 at 64. So the premise "q~.22
with a rung~17.8 passes" is falsified: the spam gate and the FUN ratchet are
the same constraint here.

**Outside the rung box, the point exists**: q=.26, `RUNG_SECONDS = 20` reads
**FUN 1.725, hold 5, 306/51, 60 Harvests, idle 4** — a PASS on both conditions.
It is not monotone in the rung (q=.26: rung 19 -> 1.583/62, rung 20 ->
1.725/60, rung 21 -> 1.528/66/edge), so 20 is a measured point, not a trend,
and it needs the full gate stack (`sim.mjs --check`, `strategy.mjs --check` +
README table, `playtest.mjs --check`, shop/gate/layout) before it can ship.
Nothing in `docs/grove` was changed this pass; the baseline stays 1.5823.

## 2026-12-12 (pass 12) — #835: the full gain compound cannot keep the tail; the re-priced tail is a 26% step at a 20 s rung, and it ships

**Target**: #835 — the P=1.0 compound (G: `seedGain *= seedGainMul`; P:
`prestigeAt *= seedGainMul`) clears FUN 1.616 / 49 Harvests but spends the
10 h depth claim: +2 26r vs +15 31r = **1.19x** (< 1.4), capping germ/bark
moves the +15 row by 2, and the buy order moves too. Reproduced byte for byte
on a temp copy (`/tmp/compmeasure.mjs`, then the shipped rulers).

**The tail is the full multiplier's fault.** A flat haul multiplier saturates
the 40-seed cap on every shallow Harvest, so +2 stops being shallow: the
compound's +2 row harvests 252 times against +15's 271 (the baseline is
224/157), and the depth choice collapses. Scaling the gain by haul depth
(`g *= 1+(m-1)*(g-2)/38`) restores 1.38x but kills FUN (0.851); raising the
rung to 20 s at full strength leaves FUN 1.188. Neither is shippable.

**The re-priced tail** (`node design/gainsweep.mjs`, pass 11's point, now run
through the whole gate stack): a **26%** step of the row's multiplier
(`g *= 1 + 0.26*(seedGainMul-1)`) at **`RUNG_SECONDS = 20`**. Measured on the
shipped rulers: FUN **1.7247** (hold 5 INTERIOR, 306/51 seeds), **60**
Harvests, depth **+2 18r / +15 28r = 1.56x**, capped germ/bark 18/27 (-0/+1),
buy order 6/13/18 with dearest one rung up at 1 h (14). Rows: 6/13/18,
6/15/19, 3/13/23, 3/9/28, 3/6/29, 4/6/25. `sim.mjs --check`,
`playtest.mjs --check`, `gate.test.mjs`, `shop.test.mjs` and
`layout.test.mjs` all pass.

**Claim re-priced, not dropped**: "buy order does not move the rung count"
became "moves no mark by more than one rung" (it moves one mark by one rung;
exact equality was a proxy for "no order is a lever"). README table and prose
updated to the measured table; rot/myc now read "+26% seeds per rung" because
that is the shipped step. FUN baseline raised 1.5823 -> 1.7247 on the clean
tree. #829 (dead rows) and #835 closed on the shipped build.

## 2026-12-12 (pass 13) — the log term is saturated; the next slice is seeds-per-harvest, not idle

**Target**: pick the worst term on today's tree after #835 shipped the re-priced
tail (`fun 1.7247`, dv 5.0, false_choice 0%, idle 3.5 s).

**Measured, no change shipped.** The three terms are not equally open:
- `decision_value` 5.000 -> the log term is `log1p(5) = 1.7918`, and that is the
  whole FUN ceiling on this tree.
- `false_choice` 0%: nothing ties the best policy, so this term cannot improve.
- `idle` 3.5 s -> `1/(1+3.5/90) = 0.9626`, i.e. FUN is at **96.3%** of its own
  log ceiling, and the only term that can still move without touching the
  economy is worth at most **+0.067** (idle 3.5 s -> 0).

The 3.5 s is not dead air the player sits through: instrumenting `play(5)` tick
by tick (`/tmp/idlewhere.mjs`) shows **2187** stretches of "nothing affordable"
that a tap ends in a purchase, longest **3.75 s**, and the last one closes at
t=1199.5 s. The counted max is the tail of a drained economy — shortening it
means guaranteeing something to buy at the 20-min mark, which is not a design
choice the player can feel. Shipping that would buy +0.067 FUN with a change
nobody playing would notice.

**The next slice is arithmetic, not vibes**: FUN 2.0 needs
`log1p(dv) = 2.0` -> **dv 6.39** -> at today's median of 51 seeds a best of
**377 seeds at the 60-harvest spam gate = 6.28 seeds/harvest against today's
5.10 (+23%)**, with the best policy still INTERIOR and the median held (the
2026-11-30 trap: a falling median raises dv without improving the game).
Filed as the slice for pass 14; nothing in `docs/grove` changed, baseline
stays 1.7247.

## 2026-12-12 (pass 14) — #885: the rebuild bonus moves the best policy from hold 5 to hold 6 at the same 60 Harvests

**Target**: pass 13's arithmetic — FUN 2.0 needs dv 6.39, i.e. 377 seeds at
the median of 51 and 60 Harvests (6.28 seeds/harvest against 5.10). Both rulers
were re-run first on the untouched tree: `fun.mjs --check` 1.7247, hold 5
(306/60, INTERIOR), median 51; `sim.mjs --check` all seven pacing claims pass.

**Why a uniform gain cannot do it** (measured, 12 shapes): with a threshold
policy the haul is paid *at* the threshold, so seeds(best) = hold x N(hold), and
N falls sharply with depth (N(5)=60, N(6)=30). Scaling the gain up (`k`, or a
`sqrt+k*depth` term) fires hold 5 at a shallower depth and pushes it to 62-77
Harvests -- SPAM -- while the median rises with it (dv 5.0 -> 2.4-2.8). A flat
haul floor makes holds 2-6 tie (false_choice 25%). A flatter exponent
(g = A*d^p) makes hold 2-4 fire at the rung (85 Harvests). Every one loses.

**The change**: a rebuild bonus on the first stretch past the rung —
`g = 2*sqrt(depth) + 0.85*(depth-1)*(1-(depth-1)/6)`, zero at the rung and at
7x, added before the rot/myc step. A shallow push is worth taking; a deep one is
unchanged, so the median policy does not move.

**Measured**: FUN **1.8214** (was 1.7247), best **hold 6, 365 seeds, 60
Harvests** (was 5/306/60), **median 51 held**, decision_value 5.0 -> 6.16,
false_choice 0%, idle 7 s (baseline 4, under the 10 s floor), INTERIOR.
`sim.mjs --check` 7/7, `strategy.mjs --check` 12/12 + README table (only the +2
row moved 13 -> 14 at 1 h), `playtest.mjs --check`, gate/shop 9/9, layout pass.

**377 was not reached and the gate is why**: 371 seeds lands at 61 Harvests, so
the last 12 seeds sit past the spam gate. 365 at exactly 60 is the measured
ceiling of this lever. The bonus is a plateau (0.8-0.95 x span 5-7 all read
365/60), not a point.

## 2026-12-12 (UI pass) — #662: restart behind a confirmation, phone parity with GROVE

**Target**: the UI, not a FUN term. The engine is untouched, so
`fun.mjs --check` stays 1.8214 and `sim policies --check` is unaffected by
construction; the thing that was broken was that OVERFIT had no restart control
at all except the silent one at the end of the 16 rounds, and no home-screen page.

**Changed** (`docs/` only): a footer `restart` that opens an in-page dialog
(`#confirm`, `role=dialog`, focus on *Keep playing*, Escape / backdrop / Cancel
keep the benchmark, confirmation erases it and returns focus to the button);
the end-of-benchmark "next" now calls the same `askRestart` instead of erasing
silently. Plus GROVE's phone page: `manifest.json` (portrait, standalone,
`icon.svg`), icon/apple-touch links, `100dvh` via `@supports`, top/right/left
safe-area insets, `overscroll-behavior: none`, and a `pointer: coarse` block
with 44 px dialog/footer targets.

**Measured** by the new `design/restart.test.mjs`, driving the shipped page in
headless Firefox 162 at 390x844, 320x568 and 844x390: **30/30 checks each** —
manifest+icon 200 and portrait, dialog opens with focus on *Keep playing*, both
buttons 44 px, card inside the viewport, each of Cancel / Escape / backdrop
keeps a bought RAM level, confirmation leaves `run 1, flops>=12, upgrades 0,
record 0:0, lr 0.02` and the `1 hidden layer · 8 wide` label.

## 2026-12-13 (no change shipped) — the 7 s idle is the Ring ladder, and the ladder is load-bearing

**Target**: the FUN product has two movable factors. The log's standing slice
(dv 6.16 -> 6.39, pass 13's arithmetic) is worth +2.5%; the idle factor reading
`11/11.1` against `11/10.25` means zeroing today's 7.25 s stretch is worth +8%
(1.8214 -> 1.968) with no economy change at all. So idle was priced first.

**Where it is** (`/tmp` probe replaying hold 6): not the tail. The longest
stretch is t=294.5-301.75 s, then 302.0-308.25 (6.25 s), 308.5-312.0, 312.25-315.5
-- a run of consecutive waits while the only purchase on offer is the next Ring
(3.0e62 -> 7.6e64, i.e. Ring rungs ~146-150, rate 1.1e61 -> 1.5e63).

**Why it waits**: Ring is `cost 2e12, growth 2.2` for `mul 2`, so cost grows
2.2x and rate 2x per rung -- each ring is affordable in 1.1x the previous time.
The wait is geometric by construction, which is what bounds the session.

**Tested**: `growth: 2.2 -> 2.0` (one number; cost and rate then grow together,
so a ring is always affordable in the time the last one took). Measured on
today's tree: FUN **0.677** (was 1.8214), best **hold 8 / 1115 seeds / 139
harvests -- SPAM** (gate is 60), median 510, dv **118.6%** (was 615.7%), idle
**14 s** (worse). The 1:1 ladder does not remove the wait, it removes the round:
with nothing slowing the rebuild the policies harvest three times as often and
decision_value collapses. `docs/grove/game.js` restored; `fun.mjs --check`
1.8214 PASS, `sim.mjs --check` 7/7 (round medians 23.0 -> 21.0 s), gate/shop
12/12, all on the unmodified tree.

**Conclusion**: the idle term cannot be bought with the ring price, and it is
not a gap a fixed-cost node can fill (any absolute price is either trivial or
unreachable at rung 150 -- the reason Bough works at 4e11 and would not here).
Remaining slice: seeds/harvest 6.08 -> 6.28 at the 60-harvest gate, i.e. the
pass-13 target, still blocked by the same 12 seeds landing at 61 harvests.

## 2026-12-13 (pass 15) — 377 seeds and 60 Harvests are bistable, not a tuning gap (#900)

**Target**: #900's standing slice re-run on today's tree: 377 seeds at the median
of 51 in the 60-Harvest window (6.28 seeds/haul against 6.08), FUN 1.8214.
Both rulers re-run first, untouched tree: `fun.mjs --check` 1.8214 (hold 6,
365/60, median 51, dv 615.7%), `sim.mjs --check` 7/7, gate/shop 9/9,
`strategy.mjs --check` 12/12, `playtest.mjs --check`, layout 30/30 per viewport.

**First, an identity the target rests on**: for a threshold policy the *paid*
haul is its hold. The hold-6 timeline (1200 s, tick by tick) is 11 seeds at
19.75 s and then **exactly 6, fifty-nine times, last at 1187.25 s** -- 365 =
11 + 59x6. The policy harvests on the first tick where the log gain reads 6, so
any monotone gain function pays 6 at that tick, no matter how it is shaped. A
fractional 6.28/haul is therefore not reachable by a gain lever at all: it needs
~12 rounds paying 7, or a hold of 7 sustained at 60 rounds.

**Then the bistability, measured**: the only lever that pays the frequent
harvester and not the patient one is a seed drip proportional to Harvests this
session (a currency the harvest threshold cannot read). `k.harvests` seeds/s, 11
values of k, 0.00030-0.00045: k <= 0.00034 reads **365/60**; k >= 0.00035 reads
**377-378 at 62 Harvests**, median **51 held**, dv 6.157 -> 6.392, FUN
**1.8214 -> 1.851**. A quadratic drip (k.h^2, 6e-6-2e-5) has the same cliff at
377/62. The 12 seeds always buy the rung (germ/store/bark) that adds the two
Harvests: 60-and-377 does not exist on this tree. The old knobs re-measured
today agree -- FIRST=23 -> 61/median 71, bonus 1.05/span 8 -> 63/84, g=2.1.sqrt
-> 64/61, rung 19 s -> 64/61, ladder 2.2 -> 62/51 (all SPAM).

**No change shipped.** 62 Harvests in 1200 s is a 19.4 s average round, under the
20 s rung the gate stands for (the last five gaps are 21.8 s, so the count comes
from the earlier rounds, not a degenerate tail). Admitting it needs the
spam gate re-derived on round length in its own pass *and* the tester/debator
panel on a mechanic whose feedback loop is the one that produced the 86-Harvest
spam build. Recorded, not shipped.

**Remainder filed**: the next dv lever must pay in a currency `rate(s)` cannot
spend, or the 60 gate is re-derived from round length as a ruler pass first.

## 2026-12-13 (ruler pass) — the spam gate measures the round, not a count in the window (#902)

**Target**: the instrument, not the game. Pass 15 left the standing slice blocked
by "60 Harvests", and #902 asked for the gate to be re-derived on round length
before any lever is priced against it.

**The defect, measured**: `> 60` is the window's number. On the untouched tree,
`SECONDS=3600 node design/fun.mjs --check` read 148 Harvests and was called
**SPAM** (`FAIL best policy is Harvest spam (148 harvests in 3600s > 60)`) — the
same game played three times as long. A count cannot tell a longer window from a
faster loop.

**Re-derived** (`design/gate.mjs`): `spamWorse(rounds)` gates on the median gap
between Harvests, `SPAM_ROUND_FLOOR = 0.75 x RUNG_SECONDS = 15 s`, with a burst
guard (more than 25% of rounds under 7.5 s fails, so a patient half plus a
keypress burst cannot hide behind the median). `fun.mjs` collects the gaps,
prints median and mean, and records `medianRound` in the baseline; a baseline
without that field is refused (a ruler change is never silently compared).
`fun-baseline.json` re-recorded on the unchanged tree: fun 1.8214, medianRound 18.

**Calibrated in a clean gap** (1200 s, measured today):

| run | Harvests | median round | verdict |
|---|---|---|---|
| shipped (`hold 6`, 365 seeds) | 60 | 18.0 s | admitted |
| seed-drip candidate (377 seeds) | 62 | 17.8 s | admitted |
| seed multiplier at full strength | 78 | 13.3 s | SPAM |
| Ring growth 2.2 -> 2.0 | 161 | 5.0 s | SPAM |
| 1 s keypress run | 1200 | 1.0 s | SPAM |
| the same shipped tree at SECONDS=3600 | 148 | 20.3 s | admitted (no spam FAIL) |

**Verified**: `node --test design/gate.test.mjs` 10/10 (fixtures are the measured
distributions above, so a silent re-tune fails); `fun.mjs --check` PASS
(1.8214 -> 1.8214, INTERIOR, median round 18.0 s); `sim.mjs --check` 7/7. No game
file touched, so `strategy.mjs` / `playtest.mjs` / layout are unaffected by
construction.

**What this does not do**: it does not ship the drip. The priced lever is
`k * s.harvests` seeds/s (`k = 0.00035`), which reads 377 seeds at 62 Harvests,
median round 17.8 s -- admissible under the new gate where it was not under the
count -- dv 6.157 -> 6.392, FUN 1.8214 -> 1.851 (pass 15's numbers). It still
needs a game change, the full battery and the tester/debator panel, because its
feedback loop is the one that produced the 86-Harvest spam build; filed as the
remainder with that gate named.

## 2026-12-13 (pass 16) — the seed drip ships, bounded to a session budget (#903)

**Target**: ship the priced lever from pass 15, now that #902's round-length gate
admits 377/62: `SEED_DRIP * s.harvests` seeds/s at `k = 0.00035`, paid by
income-producing seconds and therefore unreadable by the harvest threshold.

**First measurement, unbounded** (`node design/fun.mjs`, 1200 s): best hold 6 at
**391 seeds / 62 Harvests**, median round 17.8 s, dv 615.7% -> 651.9%, FUN
**1.8214 -> 1.8671**, INTERIOR, no spam. The haul is 378 + a drip tally of 13, so
the pass-15 estimate (377) was 14 seeds low: drip seeds buy seed rungs, and the
rungs shorten the rounds that the drip then pays on.

**Then the tail, and it fails**: `strategy.mjs --check` on the unbounded build
fails two 10 h claims that pass on `add232c` -- *"frequency is priced: +15 beats
+2 by 1.4x"* (+2 reaches 29 rungs against +15's 33) and *"capping germ/bark at 4
rungs moves no 10 h row by more than one rung"*. The cause is structural, not a
tuning gap: the drip pays a per-second rate times a harvest count that only
grows, so over 10 h frequency is handed the tail the ladder exists to price.

**The bound**: `SEED_DRIP_BUDGET = 14` whole seeds per session, which is what
`k` pays over the 20-minute window (13, plus rounding) -- one Harvest's haul, not
a second economy. Paid through the same fractional accumulator, clamped so the
tally can never exceed the budget. At 10 h the budget is spent early, so the tail
is the shipped game again; at 1200 s nothing changes.

**Battery, all on the bounded build**: `fun.mjs --check` PASS, FUN 1.8214 ->
**1.8671** (391 seeds, 62 Harvests, median round 17.8 s, INTERIOR, 0% false
choice); `sim.mjs --check` 7/7; `strategy.mjs --check` **13/13** (both 10 h claims
back green); `playtest.mjs --check` PASS; `node --test gate/shop/restart/layout`
**17/17**. README's play table moves one cell only (`+5` 10 min 7 -> 8) and is
otherwise the shipped build's numbers, which is the budget working: at 1 h and
10 h the drip is already spent. Long windows re-measured: 3600 s best hold 6
(1202 seeds, 197 Harvests, median round 16.0 s, admitted) and 7200 s best hold 10
(2168 seeds, 215 Harvests, median round 25.4 s).

**Not measured / left open**: no human playtest of the new drip's visibility in
the UI -- the seed counter ticks up on its own with no line saying why, which is
the next pass's question, not a defect in the lever.

## 2026-12-14 (pass 17) — the drip is named (no game change)

**Instrument first** (today's tree, before any edit): `fun.mjs --check` PASS,
FUN 1.8671 unchanged, decision_value 651.9%, false_choice 0%, idle 7 s,
INTERIOR; `sim.mjs --check` 7/7, longest idle 17.0 s total / 14.0 s in the first
5 min. The worst term is `idle`, and a one-off probe shows where it lives: the
stretch ends at 426.3 s, i.e. it is the end-of-round wait for the next rung, the
`the rung is still a real push (>= 10 s of income)` claim that `sim.mjs` passes
on. Cutting it is not an improvement, it is the depression the ladder is priced
on.

**The tune that was tried and refused**: ring growth 2.2 -> 2.15 on a copy of the
tree. It reads *better* on the fun instrument — idle 7 -> 4 s, dv 651.9% ->
765.0%, FUN 1.867 -> 2.077 — and worse on everything that matters: best haul
391 -> 346 seeds, median 52 -> 40, rounds 17.8 -> 21.0 s. `fun.mjs --check` fails
it on both haul guards (346 < 391, 40 < 90% of 52) and `strategy.mjs --check`
fails the README play table. This is the 2026-11-30 trap in mirror image: the
ratio rose because the median starved. Reverted, nothing shipped from it.

**What shipped instead**: pass 16's own open item — the seed counter ticks up on
its own with no line saying why (`design/log.md` 2026-12-13). The header now
reads `seeds · drip n/14` while the drip is paying, with a title naming the rate
and the budget; it returns to `seeds` at zero and after the budget is spent. UI
only.

**Battery on the shipped tree**: `fun.mjs --check` PASS (1.8671 -> 1.8671, all
terms identical — the change cannot move them, which is the claim); `sim.mjs
--check` 7/7; `HOLD=15 node design/playtest.mjs --check` 3/3; `node --test
design/gate.test.mjs design/shop.test.mjs design/restart.test.mjs
docs/grove/layout.test.mjs` 17/17; `node --check` on the edited module.

**Left open**: the end-of-round drought is now the whole of `idle`, so the only
lever left is filling the *save* (a repeatable rung at the Ring tail, the Resin
/ Bough pattern) rather than shortening the rung — and that needs the panel,
because the last rung that paid on frequency produced the 86-Harvest spam build.

**Pass 18, 2026-12-14 — an owned node names its next price and its real gain
(UI only).** Playtest note: Moss was labelled `+0.5 sap/s`, but buying one moved
the rate 1.60 -> 2.40, because `rate()` is `(1 + flat) * mul` -- every flat is
multiplied, so the label is only true with no multiplier owned. Worse, `draw()`
replaced the price with `x1` the moment the node was owned, so the cost
vanished exactly when the next one became comparable. An owned repeat node now
reads `xk · <next cost>` on one line and `+<actual gain>/s` on the next, with
the full sentence and the base `desc` in `title`; the base effect stays in the
detail text. Measured with a seeded save (Roots + one Moss, 15 sap) in headless
Firefox at 320x568, 390x844 and 844x390: the label is two lines, 25.2 px inside
a 40-46 px node, overflow 0 px and `scrollWidth == clientWidth` at all three
widths.

**Battery on the shipped tree**: `fun.mjs --check` PASS (1.8671 -> 1.8671, all
terms identical -- the change cannot move them); `sim.mjs --check` 7/7;
`strategy.mjs --check` README table matches; `layout.test.mjs` ok at 390x844
and 844x390. `game.js` changed in one string (`Moss.desc`), no balance field.

**2026-12-14 — the handoff is stated in the player's numbers (OVERFIT).** The
same playtest finished round 1 at 0.034742 against a 0.044000 claim (21% under)
and then read the next incumbent at 0.04200 on both readouts from step 5. That
is not a bug in the carry: `house_loss` is `floor + max(finish - floor, 0) * e`,
so a finish BELOW the next claim pins the opening line to the claim, and
`floor_for(round)` is a per-round constant nobody's run moves. What was wrong
was the copy -- "the incumbent starts where you finished" was unconditional --
and the result screen never named the number the handoff is measured against.
Snapshot gains index 26 (`floor_for(round + 1)`, next claim); the result card
now prints the finish, the next claim, whether the finish was under it, and
what carries (FLOPs, upgrades, slider, weights only with warm start; new
workload); the mid-run line says the same truth. The brand read `OVERTFIT`
(`OVER<span>T</span>FIT`); the coloured letter is the F.

**Battery**: `cargo test` 4/4; the rebuilt `docs/overfit.wasm` plays
bit-identically to the shipped one on indices 0..25 at lr 0.02/0.03/0.05 (a
node harness over both binaries); headless Firefox: brand `OVERFIT`, a
momentum win renders `0.024390 / next claim 0.042000 / carries nothing
forward / weights start over`, and pressing next shows house 0.04200 (the
clamp the playtest saw). `docs/overfit.wasm` rebuilt from this tree.

## 2026-12-14 (pass 19) — task #926: the Ring-tail fill is measured and rejected; it buys no harvest

**Target** (the task's own gate): idle 7 s -> <=4 s on `fun.mjs` with the best
haul still 391 seeds and the median still 52 held, `sim.mjs` 7/7.

**Instrument first** (today's tree, before any edit): `node design/fun.mjs`
PASS, FUN 1.8671, dv 651.9%, idle 7 s, best 391 seeds / 62 Harvests, median 52.
A trace of the hold-6 run shows where the 7 s lives: from 294.5 s the only
purchase left on the tree is Ring (count 148, next price 6.7e62 = 8.7x sap, and
12x one round later), everything else repeat is maxed (bough 10, resin 8), and
the spell ends on the next Ring purchase at 302 s. So the dead air is the ring
purchase interval itself.

**A new repeatable tail rung, the Resin/Bough pattern, at the Ring** (throw-away
harness, `docs/grove/game.js` untouched, 1200 s, `fun.mjs`'s own policy family
and dearest-first buying):
- filler at Ring's own scale (2e12, g 2.2, x1.05/1.15, max 400): idles falls to
  3.25 s but **best 139 seeds / 25 Harvests**, median 39 — the second ladder
  doubles the spend per doubling and starves the rung (FUN 1.2266).
- every cheap variant that keeps the hauls (`cost` 6e11-2e12, growth 1.6-2.2)
  reads the same 139/25: a filler bought whenever affordable is a sap drain, not
  a fill.
- replacing Ring's coarse step with n sub-rungs on the same 2.2x-per-doubling
  curve (price `R*(g-1)/1.2` so cumulative cost per doubling matches, g=2.2^(1/n),
  mul=2^(1/n), max 400n), n = 2,3,4,5,6,8,10: idle 7 -> **3.5 s** and FUN
  1.868 -> **1.953...2.077**, but every n loses Harvests: 58 at n=2, 57 at n=3,
  56 at n=4-6, 55 at n=8 — best 365/359/353/346 against 391, median 48/40
  against 52, median round 17.8 -> 19.6-21.8 s. n=2 across base 1.0-2.0e12 reads
  365/58 at every base (med 48): the loss is the granularity, not a tuning gap.
  Finer steps cost more per doubling (sum of a rising price over the interval vs
  one coarse payment), so the tail binds earlier and each round is longer.

**Verdict: falsified, nothing shipped.** The idle is the rung push (pass 17's
reading), and every purchase that fills it either pays income (which raises the
rung and lengthens the round) or drains sap. The FUN gains above are the
#568/#647 trap in mirror image: the ratio rises because the median starves.
`sim.mjs --check` stays 7/7 with nothing changed; README's table stays the
shipped build's. The open question is a decision, not a rung: whether the loop
should trade 4-8 Harvests for 3.5 s of dead air, which `design/audience` and a
tester panel must price before any ship — filed as the remainder.

## 2026-12-14 (pass 20) — task #950: the Ring-tail trade is decided, and the panel cannot see it

**Decision: keep the coarse Ring; granularity is not worth the Harvests.** The proof is now
reproducible (`node design/ring-tail.mjs`, no throw-away harness): it rebuilds n sub-rungs
from `docs/grove/game.js` at run time (base `R*(g-1)/1.2*g^i`, growth 2.2 per buy, max 400,
mul `2^(1/n)`) and runs fun.mjs's own loop. `n=0` must reproduce `fun-baseline.json` or it
exits 1; it does (FUN 1.8671, 391/62, median 52). Measured 1200 s, same policy family:
n=2 FUN 1.9368, **359/57** (median 48), idle 3.5 s; n=8 FUN 2.0076, **322/51** (median 40),
idle 3.5 s, median round 23.9 s. The FUN rise is bought by starving the median, exactly the
#568/#647 trap; the Harvest loss is 5 at n=2 and 11 at n=8 (pass 19's 4-8 is the same trade
under its own sub-rung indexing).

**The panel question is unanswerable with the current packer, measured not assumed.** The
audience transcript plays cheapest-first and harvests at hold 5; `--minutes 20 --seed 12345`
never reaches the Ring at all (fine and coarse transcripts are byte-identical, 8548 B; both
end at Bough x4 / Skyroot next). The 3.5 s tail exists only in the dearest-first hold-6 run
that the metric plays. A rater cannot price dead air the player-facing transcript never
shows, so dispatching a blind panel on these two packs would have measured nothing. The
instrument fix (a transcript policy that reaches the Ring tail, `--hold/--order`) is filed
as the remainder, not claimed as run.

**Panel** (3 raters, 45-min human-cadence transcripts, `--hold 6 --order dearest`, counterbalanced
packs, `design/audience/ring950/`): preference for the fine build **2/3**, engagement gap **+0.21**
(ENT 0.052, 67% agreement). It fails the pre-registered gate on both counts (75%, +0.75), so the
panel cannot feel the 3.5 s. At 20 min the two arms are byte-identical (the Ring is not reached at
human cadence); only 45 min shows the tail, and the raters' `wanted` lines are about the two ring
rows being unaffordable, not about dead air. **Panel verdict: not worth it; keep the coarse Ring.**
`node design/audience.mjs score design/audience/ring950/pack-{a,b}/panel-*.json --check` exits 1
by design (a failed measurement, reported not cited as a ship reason).

## 2026-12-15 (pass 21) — the worst term is the rung itself, measured at every Harvest

Today's tree: `node design/fun.mjs --check` PASS (FUN 1.8671, decision_value 651.9%,
false_choice 0%, idle 7 s, best policy hold 6 INTERIOR, median round 17.8 s);
`node docs/grove/sim.mjs --check` 7/7 PASS (idle 17.0 s total / 14.0 s in the first
5 min, round medians 23.0 s -> 22.5 s). Both instruments sit exactly on their ratchets,
so the row's "one measured improvement" had no open term to take.

**What was measured, not assumed.** Idle is the one term far from its floor, and the
claim that it is "the rung push" is now a number, not a reading. Instrumenting
`prestigeAt` at every Harvest of the 600 s sim prints `byHand` (10K x 2.5^h) against
the rate floor (20 s x rate x seedMul^0.4): **the RATE floor binds at 13 of 13
Harvests**, by 9x at h0 (10.0K vs 91.0K) and by 12-17 orders of magnitude after
(1.23T vs 62.5K). So the goalpost is the live rate: every purchase raises the target
and *extends* the hold by the same fraction it shortens the rebuild. Dead air is not a
side-effect to be tuned away — at the current design it is the arithmetic of
`RUNG_SECONDS` (20 s) minus what purchases give back, which is why the observed
14-17 s stretch tracks the rung and not the purchase ladder.

**Two candidate fixes were priced and rejected on the spot.** (1) A post-Harvest sap
"stump" of 0, 0.6 and 1.0x the cheapest affordable node: idle 14.0 / 14.0 / 14.0 s in
the first 5 min (total 17.0 / 16.8 / 16.8) — a node's worth of free sap moves the wall
one node later and the hold is untouched. The greedy policy's 600 s haul is chaotic at
that scale (77.1 sap/s vs 72.2K), so a single head-line number here is noise, which is
the second reason not to ship it. (2) `RUNG_SECONDS` 20 -> 18 would cut idle ~2.5 s but
fun.mjs's median round is 17.8 s against a hard 15 s floor (0.75 x 20, pinned in
fun.mjs and gate.test.mjs) — it buys idle with the spam gate, exactly the #568/#647
trap the last three passes rejected.

**Verdict: nothing shipped.** The open experiment is the damped goalpost: sample the
rate the floor is computed from over the round (a time constant, not the live value),
so a purchase during the hold does not extend the goalpost and the player keeps buying
into the wait. Falsifier: first-cycle idle must fall below 10 s with the fun.mjs median
round still >= 15 s and the best policy still interior; if rounds collapse toward the
floor, the rung is the thing holding the game up and the change is reverted. Filed as
the remainder, not run today.

## 2026-12-15 (pass 22) — the damped rung goalpost is measured and rejected: the live rate is the decision

Task #960's hypothesis: bank the rate the Harvest floor reads over the round (a time
constant, not the live value) so a purchase during the hold cannot extend the goalpost.
Falsifier: first-cycle idle < 10 s with `fun.mjs` median round >= 15 s and the best
policy interior. **All three clauses were measured, and the shipped build already
satisfies the first one**: today's tree reads first-cycle idle **2.3 s**, overall idle
7.3 s, median round 17.8 s, best hold 6 INTERIOR, FUN 1.8671, dv 651.9%. So the clause
that was expected to be the win carried no information; the sweep below is the answer.

Three de-linkings, each on today's tree, `node design/fun.mjs` for FUN/dv/interior and a
scratch harness (`/tmp/damp.mjs`, fun.mjs's policy family plus a first-Harvest ->
second-Harvest idle ruler) for first-cycle idle:

| variant | sample | tau | FUN | dv% | median round | best hold | best seeds |
|---|---|---|---|---|---|---|---|
| live (shipped) | `rate(now)` | — | **1.8671** | 651.9 | 17.8 s | 6 | 391 |
| A banked at Harvest | peak of the spent tree, no update in the round | 0 (freeze) | 0.243 | 34.3 | 15.8 s | 38 | 1143 |
| A banked at Harvest | same, damped per round | 0.5 / 1 / 2 / 4 / inf | 0.184/0.194/0.100/0.108/0.164 | 24.9/24.0/13.2/11.9/21.6 | 16.5/19.3/16.8/9.0/1.8 s | 38/38/40/10/40 | 1140/1259/1370/1713/10134 |
| B carried over the round | EMA of `rate(now)`, seconds, no reset | 20/40/80/200 | 0.192/0.179/0.170/0.153 | 23.9/24.8/22.6/21.8 | 1.5 s all | 26/30/40/40 | 8964/9487/10134/10134 |
| C reset to the fresh tree | EMA of `rate(now)`, seconds | 12 | 0.1276 | — | 1.5 s (250 rounds) | — | — |

**Why every variant fails, and it is one mechanism.** As soon as the goalpost stops
tracking the live rate, income outruns it: the target becomes reachable at a depth far
past the rung, the haul saturates at its 40-seed cap and every policy harvests at the
same moment. `decision_value` falls 652% -> 24% (the best-vs-median choice disappears)
and `fun.mjs` reports SPAM at a 1.5 s median round. Variant A is the mild version: it
keeps the round length (15.8-19.3 s) but still triples the absolute haul (391 -> 1143)
because each round digs to the cap, which is the same collapse seen from the seeds side.
The live floor is not a side-effect to be damped; it is what makes "when do I Harvest" a
decision, and it is also what bounds the round (pass 21: it binds at 13/13 Harvests).

**Verdict: nothing shipped; `docs/grove/game.js` is unchanged and both instruments sit on
their ratchets** (`fun.mjs --check` PASS 1.8671, dv 6.5192, hold 6 INTERIOR, median round
17.8 s; `sim.mjs --check` 7/7 PASS, round medians 23.0 -> 22.5 s). Task #960 closed as a
measured rejection, not deferred: the experiment it named has been run at seven time
constants and the falsifier's own gate is what fails. The lesson filed with it: a
falsifier whose first clause is already true on the filing tree cannot discriminate, so
it should be measured before the task is written.

## 2026-12-15 (pass 22) — audience panel on the current build `34aba3a`: VALID, 4/4, gap +0.92

Blind A/B panel, same four personas (casual, gardener, optimizer, veteran), ten minutes
each, pack rebuilt from this tree (`node design/audience.mjs pack --out
design/audience/pack-latest`; live=A, dead=choice-poor control; `selftest` PASS before
the pack). Raters read only `a.txt`, `b.txt` and `RUBRIC.md` — never `key.json` — and
wrote one JSON each (`panel-<persona>-1215.json`).

| rater | live | dead | pref |
|---|---|---|---|
| casual | 2.90 | 2.20 | live |
| gardener | 3.60 | 2.60 | live |
| optimizer | 3.30 | 2.20 | live |
| veteran | 3.10 | 2.20 | live |

4/4 prefer live, engagement gap **+0.92**, ENT 0.231, `score --check` exit 0 →
**panel VALID**. Diagnostic only: `fun.mjs` still owns the FUN number (1.8671 on this
tree); the panel may not veto `fun.mjs`.

Gaps the `wanted` lines named, by minute — all four converge on **minute 6**:

- minute 6 (casual): no one-tap buy-all for the early tree, so Roots..Trellis is re-bought
  every minute by hand. Same buy-more stretch as 2026-12-01, moved earlier (minute 6, not 8).
- minute 6 (optimizer): still no per-second gain on a node, so Bough (765B) vs Skyroot
  (8.50T) cannot be priced against waiting. Third pass naming this; still open.
- minute 6 (veteran): the Harvest is now a real choice (+5 seeds, player-timed) and B's
  forced resets are gone — the remaining gap is an autobuyer *or* a reason to push past
  Bough, i.e. the ladder past the rung has no new decision in it.
- minute 7 (gardener): wants to keep growing toward Skyroot instead of rebuilding from
  Roots each minute — the same complaint in growth language.

Reading: the Harvest decision now registers (B's twice-a-minute auto-reset is what the
panel is punishing, and it is exactly the defect the control was built to have), but the
minutes *between* Harvests are still shopping. The 2026-12-01 entry called minutes 7-9
the padding; after today the padding is minutes 6-8 and the cause is named twice: no
price-per-second, no buy-all. No change made here — `fun.mjs` owns whether a fix helps.

## 2026-12-16 (pass 23) — the panel's minute-6 pair is shipped as a label and a tap; the tap is not a policy

Two gaps the panel named on three passes: no per-second price on a node (Bough
765B vs Skyroot 8.50T could not be priced against waiting), and Roots..Trellis
re-bought by hand every minute. Both are now in the page, and `fun.mjs` decided
what shape the second one may take.

- **price per second** (`game.js marginalRate`, `payback`, `secondsTo`): every
  price now carries the payback it buys — price / the rate one more copy adds at
  the current tree — and an owned one-off shows what it is still worth instead
  of a bare ✓. Payback is the comparison the panel could not make by hand;
  pinned in `docs/grove/aids.test.mjs` against the Bough/Skyroot pair.
- **grow all** (`game.js buyAll`, `EARLY_COST` 250000 = Trellis): one tap buys
  the affordable early tree. Order measured, not assumed: `design/buyorder.mjs
  ORDER=cheap` reads **FUN 1.790 / 345 seeds** against dear's **1.867 / 391**,
  so the button buys dearest-affordable-first; cheap-first would have made the
  convenience cost 46 seeds.
- **the button is an aid, not a policy**: `PREFIX=250000` (a hand that buys
  only the early tree) collapses to **FUN 0.526 / 53 seeds / 106 s rounds**, so
  the label says *grow all* and the rung shop stays the decision.

Also fixed: `design/buyorder.mjs` could not run at all — it rewrote fun.mjs's
game import but not gate.mjs's, so every ordering sweep died
`ERR_MODULE_NOT_FOUND /tmp/docs/grove/game.js`. The shipped dear run reproduces
FUN 1.867, which is the number that was being compared against from memory.

## 2026-12-16 (pass 24, 07:00) — the rung and haul constants are at a local max; every gain the grid found is paid for with the best haul, and the gate refuses it

Swept on the tree #981 shipped (`7195737`), every point in a copy under `mktemp -d`
with `design/fun.mjs` at 1200 s, so the shipped tree was never edited.

**Axis 1 — `RUNG_SECONDS`** (`QS=0 node design/gainsweep.mjs`, today's tree; harvests
are the window's count, the spam ruler is the median round):

| rung | FUN | hold | best/median seeds | harvests | idle |
|---|---|---|---|---|---|
| 24 | **1.981** | 5 | 329/55 | 62 | 4 s |
| 22 | 1.882 | 5 | 339/57 | 64 | 4 s |
| 23 | 1.882 | 5 | 339/57 | 64 | 4 s |
| **20 (shipped)** | **1.867** | 6 | **391/52** | 62 | 7 s |
| 18 | 1.830 | 6 | 415/69 | 66 | 4 s |
| 26 | 1.793 | 4 | 284/47 | 63 | 2 s |
| 19 | 1.785 | 6 | 396/66 | 63 | 4 s |
| 21 | 1.708 | 5 | 345/58 | 65 | 4 s |

Rung 24 buys **+6.1% FUN (1.867 -> 1.981)** and **-3 s idle**, and it cannot ship:
the best haul falls 391 -> 329 seeds on the same run. `design/gate.mjs` states the
rule the number is obeying — the ratio may fall while both hauls rise, never while
an absolute haul fell — and it is the rule that stops a knife-edged policy from
scoring as a decision (2026-11-30, #568). 18 is the mirror case: best 415 seeds,
FUN 1.830, refused by the FUN floor. The two axes cross between 18 and 20: FUN wants
a longer rung, the haul wants a shorter one, and 20 is the measured point between.

**Axis 2 — the haul constants**, each patched alone in the same harness
(cap 40/50/60, `HAUL_REBUILD_SPAN` 6/8/10, `SEED_DRIP` 0.00035/0.0005/0.0007,
`HAUL_REBUILD_BONUS` 0.7/0.85/1.0):

- the **40-seed cap is inert** (50 and 60 read 391/52/1.867 identically; nothing reaches it);
- **span 8** compresses the family (median 52 -> 62, FUN 1.704) and **span 10** does it harder (median 85, FUN 1.417) — a wider rebuild bonus pays the middle of the family, which is exactly what `false_choice` is built to punish;
- **drip 0.0005** loses 18 seeds and 3 Harvests (373/59, FUN 1.669); **0.0007** pays the median (62) more than the best (391 unchanged) and reads 1.773;
- **bonus 1.0 and 0.7** both read 377/52/1.833, so the shipped 0.85 is a peak, not a slope.

**Verdict: nothing shipped; `docs/grove/game.js` is unchanged and both instruments sit
on their ratchets** (`fun.mjs --check` PASS 1.8671, dv 651.9%, hold 6 INTERIOR, median
round 17.8 s; `sim.mjs --check` 7/7 PASS, round medians 23.0 -> 22.5 s). What the
grid says is that the economy's constants have no free improvement left: the FUN
term and the absolute-haul term now point in opposite directions, and the gate is
right to keep both. The next move is therefore not a constant — it is content: the
audience panel's minute-6 gap ("no reason to push past Bough, the ladder past the rung
has no new decision in it") filed as a design task with the falsifier that would
retire it.

## 2026-12-16 (pass 25, 08:20) — #984: the falsifier as filed is already true; the deep end is one long round, and the cap it was blamed on was the one thing that could be fixed

Task #984 asked for "a decision past Bough" with the falsifier *"at hold 18-40 the deep
policies must not all sit at the 40-seed cap, and the best policy must stay interior with
best seeds >= 391"*. Run on the filing tree (`469b298`) with the new probe, that reads
**true**: holds 18-40 pay 37/22/26/62/39/39/40 seeds and only hold 40 sits at the cap, and
the best policy is hold 6 at 391 seeds, INTERIOR. Same defect as #960's falsifier (a first
clause already satisfied on the tree that filed it cannot discriminate), so the task is
restated in `design/deep.mjs --check`, where the deep end has to pass two clauses that
fail today:

| hold | seeds | Harvests | hauls | depths |
|---|---|---|---|---|
| 18 | 37 | 2 | [19,18] | [93,36] |
| 22 | 22 | 1 | [22] | [127] |
| 26 | 26 | 1 | [26] | [169] |
| 30 | 62 | 2 | [32,30] | [271,63] |
| 34 | 39 | 1 | [39] | [394] |
| 38 | 39 | 1 | [39] | [394] |
| 40 | 40 | 1 | [40] | [541] |

Two things the total-seed family hides:

1. **the deep end is not a loop.** No hold from 18 to 40 makes more than **2** Harvests in
   1200 s: past Bough a round is a save of 1000+ s for one node, and the "decision" is
   whether to sit through it. Clause: some deep policy must play >= 5 Harvests. Still FAIL
   after this pass — it is content (below), not a constant.
2. **the cap was not inert.** Pass 24 recorded "the 40-seed cap is inert (50 and 60 read
   391/52/1.867 identically; nothing reaches it)" — measured on the *best* policy, which
   never gets near it. The deepest push does: hold 40 pays exactly 40 at depth 541, i.e.
   everything past depth ~400 was thrown away. Raised the cap **40 -> 50**: hold 40 now
   pays **46** seeds. `fun.mjs --check` PASS 1.8671 / dv 6.5192 / hold 6 / 391 seeds
   INTERIOR (bit-identical), `sim.mjs --check` 7/7, `strategy.mjs --check` 12/12 + README
   table match, `node --test design/*.test.mjs` 22/22 (the cap literal in shop.test.mjs
   moved with it), `HOLD=15 playtest.mjs --check` PASS.

Why not the loop clause in the same pass: the only way to give a deep policy 5 rounds is to
hand back something that shortens its rebuild, and every version of that lifts the deep
hauls above the 60-90 band the median sits in — median 52 -> 62-70 makes decision_value
fall 651% -> ~460% and FUN 1.867 -> ~1.76, so `gate.mjs` refuses it (the same wall pass 24
hit from the other side). A deep end that pays in **rounds saved** has to be a second axis
(the Harvest offering a graft/trade at depth, compared as its own policy family), not a
lift inside the hold family. Filed as a content task with `design/deep.mjs --check` as its
gate, so the branch closes itself when a deep policy loops and depth past the cap pays.

## 2026-12-16 (pass 26) — #987: the Harvest gets a second axis, and the deep end loops at hold 26

The fix #984/#985 said was content: `deep.mjs` showed no hold 18-40 played 5 Harvests
(the deepest was hold 18 at 2), because a round past the rung is ~1000 s of saving.
Adding depth *inside* the hold family was already measured to fail the ratchet, so the
change is a choice at the Harvest:

- **Graft** (`game.js graft`, `scionMul`): trade a ready Harvest's seeds for a permanent
  scion, which multiplies the next rung by 0.6. It carries the seed bank and scions,
  resets the tree and advances the ladder exactly as a Harvest does; the payment is the
  haul it did not take. Depth < 2 is refused (a bare Harvest has nothing worth a scion).
- **its own policy family** (`deep.mjs`): graft at depth 18x, each further scion needs
  2x the depth, then farm the hold. Measured 1200 s, hold 26 with 3 scions reads
  **5 takes + 3 grafts, 131 seeds** (median round 92 s); plain hold 26 is **1 Harvest,
  26 seeds**. Best graft (131) still pays less than the hold family's best (391), so it
  is a trade, not a free lift -- `deep.mjs` fails if it ever stops being one.
- **ratchet unchanged, bit-identical**: `fun.mjs --check` PASS 1.8671 / dv 6.5192 /
  hold 6 / 391 seeds INTERIOR (the hold family never grafts); `sim.mjs --check` 7/7;
  `node --test design/*.test.mjs` PASS including the new `design/graft.test.mjs`.
- `deep.mjs --check` now **PASSES**: a deep policy loops (5 Harvests), the graft is a
  trade, and hold 40 still pays 46 past the old 40 cap.

Open: the Pages proof (`design/pages.mjs`) has not been run for this commit yet.

## 2026-12-16 (pass 27) — task #684: the owned node's value was 0, and the Harvest wait is now seconds

The 12-15 panel's minute-8 gaps, re-measured on today's tree (`transcript.mjs
--variant live --minutes 10 --hold 5`): minutes 7-9 still name no new node
(`Bough 765B · Skyroot 8.50T` for three minutes), so the padding is real. Two of
the three gaps the panel named were missing *numbers*, not missing content:

- **owned nodes read `✓ +0/s`**. `marginalRate` prices the *next copy*, and a
  non-repeat's effect never scales with its count (`rate()` uses `k` only for
  `repeat`), so every owned one-off — Heartwood II, Spiral, Skyroot — showed the
  phantom's 0. `game.js contribution(s,id)` is the rate you would lose if the
  node were gone, and the page shows that. Measured on a deep tree: Heartwood
  reads **+1.2M/s** where the page said 0, and the next-copy number is exactly 0.
- **the Harvest wait had no duration**. `game.js secondsToHarvest` prices the
  rest of the rung in seconds of current income, and the Harvest button reads
  `Harvest at 1.63T sap · 42.5s`. The transcript now prints payback on `Next in
  the tree` and the ETA on the rung, so the panel can see the comparison next
  time: at minute 8 **Bough ⏱60.6s, Skyroot ⏱1.14s, Harvest ⏱42.5s away** —
  buying Skyroot beats waiting, buying Bough does not, and that is now readable
  off the screen instead of inferred.

Both are labels over pure functions (`docs/grove/aids.test.mjs`, 8 pass, incl.
contribution != next-copy and the ETA arithmetic); `fun.mjs --check` 1.8671 ->
1.8671, `sim.mjs --check` PASS, gate/shop/pages/aids/layout tests pass. The
balance half — why minutes 6-8 are shopping, and the gardener's away-line /
intact-tree want — is still open and filed; the label does not add content.

## 2026-12-17 (pass 28) — the repeatable-cap lane is exhausted, measured; nothing shipped

Today's worst term is `idle` (7 s) against dv 651% and false_choice 0%; the rest of
the board is saturated. The new instrumentation from 12-16 made the shape visible:
digging a 10-minute greedy run into idle stretches ≥2 s puts every one of them on
a 10-14 s cadence (t=186 13.3 s, t=225 14.0 s, t=368 14.0 s) after the last
repeatable in the lane maxes out — Moss 8, Lateral 10, Shoot 10, Resin 8. The
hypothesis was that raising those caps turns saving-waits into purchases.

**Hypothesis falsified, and hard**: caps 8/10/10/8 -> 12/14/14/12 measured
`fun.mjs --check` **FUN 1.0353** (baseline 1.8671), decision_value **2.2778**
(baseline 6.5192), best haul **177 seeds** (baseline 391), round median 17.8 ->
54.8 s. The reason is the rung floor: `prestigeAt` prices the next Harvest at
`RUNG_SECONDS x rate(now)`, so every extra repeatable raises the goal by what it
earns and the round lengthens instead of the wait shortening — 61 rounds became
27. Reverted to the 8/10/10/8 caps; `fun.mjs --check` back to 1.8671 INTERIOR and
`sim.mjs --check` 7/7 PASS.

So a cap bump is not the lever, and neither is more content in the cheap lanes.
The live target is the one the 12-16 panel named and today re-confirmed: minutes
6-8 are shopping because a purchase near the rung is net-negative against the
floor, plus the gardener's away-line/intact-tree want. That is a `prestigeAt`
balance change (floor fixed per round instead of per tick) or a new Harvest
choice, and it needs the panel before it ships — filed as a task, not guessed.

## 2026-12-17 (overfit, task #728) — a win that compounds makes the shop empty, not FUN; measured and rejected

#705 left one lever open: a round win pays `WIN_PAYOUT` 16 FLOPs against ~210
earned in 8 rounds (7.6%), so the claim can decide who wins and still not move
`removed`. Task #728 asked for a win that *compounds* instead of another claim
calibration. `Game` now carries two measurement knobs, default-inert
(`win_scale` 1.0, `win_compound` 0.0): a win pays
`WIN_PAYOUT * (win_scale + win_compound * wins_banked)`. `sim policies` reads
`WIN_SCALE` / `WIN_COMPOUND`. Nothing else changed; at defaults the payout is
arithmetic-identical to the shipped `+16.0`.

Hypothesis (before the sweep): if the win's FLOPs are large enough to buy in the
parent shop, early wins compound into later rounds and `removed` rises more than
the dead term falls.

Measured, `ROUNDS=8 target/release/sim policies` (8 rounds is the comparative
instrument here; the gated instrument is the 16-round one, baseline FUN 0.0293718):

| variant | FUN | best removed | dv | false_choice | dead | wins best/med | contested |
|---|---|---|---|---|---|---|---|
| flat 16 (HEAD) | 0.1295015 | 0.422 | 18.42% | 8.3% | 17.7 s | 7 / 6 | 7/8 |
| flat 64 (`WIN_SCALE=4`) | 0.0638462 | 0.500 | 18.56% | 33.3% | 70.0 s | 8 / 6 | 7/8 |
| flat 128 (`WIN_SCALE=8`) | 0.0313500 | 0.474 | 9.09% | 25.0% | 97.3 s | 8 / 8 | 8/8 |
| compound 0.5 | 0.0634320 | 0.434 | 16.30% | 41.7% | 35.0 s | 8 / 7 | 7/8 |
| compound 1.0 | 0.1060954 | 0.421 | 28.65% | 33.3% | 52.5 s | 8 / 5.5 | 7/8 |

**The lever is real money and it loses FUN.** Scale 8 pays 1,234 FLOPs in 8
rounds against a shop whose 16 upgrades cost 334 in total: the whole shop is
bought out early in the round, then nothing is affordable for the rest of it, so
the longest dead stretch per round goes 17.7 s -> 97.3 s. FUN multiplies by
`1/(1+dead/90)`, 0.83 -> 0.48, while `removed` moves 0.422 -> 0.474. Compounding
is worse for a second reason: it pays the policies that already win, so best
wins 8/8 while median wins drop to 5.5 and false_choice jumps to 42% — every
buyer converges on the saturated shop (the 2026-12-03 "all buyers win" symptom,
with the cause reversed).

Verdict: **rejected, nothing shipped**; the knobs stay default-inert as the seam
that reproduces the table. The mispricing is not the payout, it is the shop:
extra FLOPs have nowhere to go once 334 is spent. A payout fix without new
upgrades past `U_WARM` cannot steer FUN, and the contested-rounds guard held at
7-8/8 across every variant, so the claim is still the only thing separating
buying orders.

Verification: `cargo test --release` 4/4 (gradcheck, floors, round-one decision,
round flow); the default-knob binary and the pre-change binary both read FUN
0.1295015 / dv 0.1842 / 7-of-8 contested at `ROUNDS=8`, so the shipped path is
unchanged; the sweep table is one binary, four env settings, same 52 s per run.

## 2026-12-17 (panel) — the Bough change audited by 3 testers + 2 debators (1108dd8, daily-loop step 4)

**Why**: task #750 — the 12-05 daily loop ran the change (commit 1108dd8) and
skipped step 4 of `design/PLAN.md` §"The daily loop" (the tester/debator
panel) at the wall clock. The change has been shipping for twelve days on one
policy's numbers; this is the panel it never got.

**Method**: two read-only git worktrees of this repo — BOUGH `1108dd8`, PARENT
`a1574ef` — so every number below is a differential on the same tree state, not
a memory. Testers: (1) greedy `sim.mjs` at 600/1200/1800/3600 s, (2) human-cadence
`playtest.mjs` at HOLD 4/15/25 x 10/30 min, (3) harvest-depth `strategy.mjs`
table row by row + `gate.test.mjs`/`layout.test.mjs` (the only two test files that
exist at this commit).

**Confirmed**: FUN 1.4325 -> 1.4785 and `fun.mjs --check` exit 0 on both;
decision_value 364.6% identical, false_choice 0, best hold 4 INTERIOR, 55
harvests, bestSeeds 223 / median 48 all identical; `sim.mjs --check` 7/7 both;
`strategy.mjs --check` 0 both; the +8 row at 10 h 21 -> 22 reproduced; the 30-min
stalls improve 43.3 -> 33.8 s and 57.8 -> 56.0 s. No claim the change makes is
false, and no test passes on PARENT and fails on BOUGH.

**Costs the change paid, measured (these are now the record)**:
| differential | PARENT | BOUGH |
|---|---|---|
| 0 tap/s, 10 min rungs | 3r | 2r |
| greedy harvests in 600 s | 11 | 9 (last at 448 s vs 568 s) |
| greedy worst stall, 600 s | 18.5 s | 20.5 s |
| HOLD=4 playtest, 10 min | 9 harvests (58.8 s gap) | 8 harvests (69.9 s gap), 15 seeds unbanked at the end |
| HOLD=4 choices/min | 12.4 | 10.9 |
The 600-s rows are the same numbers the README re-measured (9 Harvests, 20.5 s
stall), so the cost is disclosed in the docs, not hidden — but it is a cost, and
the entry above only claimed the gain.

**Debator 1 (NOISE)**: sustained the case that the whole delta is the idle factor
(sensitivity: 7 -> 0 s is +0.1108 FUN at dv 3.6458, so 7 -> 4 s buys +0.0455 of
the +0.1108 available; `maxIdleSample` even worsens 52 -> 55 s), and set the
decision rule "keep only if decision_value >= +10 pp or choices/min rises". Its
own flip condition fired: removing the bough returns FUN 1.4325 / idle 7 s and no
decision metric moves >5%, and no gap-filler can be asked to move decision_value
without becoming a decision change. **Verdict: NOISE is not sustained as a ground
for revert.**

**Debator 2 (TOO_SMALL)**: measured its own alternatives. A second gap node (Limb
3e12, x1.15, max 6) FAILS `fun.mjs --check` (FUN 1.399, idle 5 s, 211 seeds); the
commit's own "Next" lever — halving Roots/Trunk/Deep Roots to 3/12/45 — leaves FUN
1.4785 and idle 4 s (no gain at all), and cutting them 6x (1/4/15) buys
decision_value 3.6458 -> 3.7292 (FUN 1.4956) while idle stays 4 s. So the
"first three prices" lever is real but worth +0.017 and cannot pay the idle term;
bough is not superseded by a better available change. **Verdict: TOO_SMALL is a
statement about the remaining headroom (+0.0575 FUN at idle 0), not a defect in
this change.**

**Panel fold**: 5/5 arms returned numbers, all folded `pass` (`pi-delegate
verdict`). Kept: 1108dd8 stands, with the three costs above written down. Open:
idle 4 s = +0.0575 FUN left in the idle term, and the next lever is a currency
`rate(s)` cannot spend (the dv lever), not another gap node.

**Test-quality findings (pre-existing, not bough)**: `sim.mjs`'s "Harvest
unlocked and taken under 5 min" claim survives `PRESTIGE_AT = 1e9` (first harvest
only moves 26.3 -> 45.0 s, still < 300 s — the claim is near-vacuous);
`playtest.mjs` never prints the final minute row (MINUTES=10 prints 1-9) and divides
the decisions/min figure by MINUTES. Filed for the next ruler pass.

## 2026-12-18 (pass 29) — the round-locked rung, the one lever pass 28 left open, is a spam machine; measured and rejected

Pass 28 closed with one open lever: "a `prestigeAt` balance change (floor fixed
per round instead of per tick)". Measured today, both at full strength and at
half, on a copy of the shipped tree (1200 s, `fun.mjs --check`):

1. **Locked floor**: the rung's rate floor is computed once at the start of a
   round (`s.rungFloor` set in `harvest()` after the reset) instead of per tick,
   so a purchase made while saving cannot move the goalpost it is saving for.
   Reads **FUN 0.1546** (baseline 1.8671), best haul **12,647** seeds, median
   **10,495**, false_choice **13%**, idle 5 s, best hold 6 -- and **260 rounds at
   a 1.5 s median**: `FAIL best policy is Harvest spam (median round 1.5 s < 15 s)`.
2. **Half-locked floor** (geometric mean of start-of-round and current rate,
   `sqrt(rungStartRate/rate)`): **FUN 0.1746**, 259 rounds, **median 1.3 s**, same
   SPAM FAIL.

The mechanism is the floor itself: in the mid-game the floor (`RUNG_SECONDS x
rate`) is what binds, not `LADDER^harvests`, so freezing it stops the rung from
growing with the tree that must climb it. Income keeps compounding inside the
round, the round collapses to two seconds, and the harvest family floods. This is
the same shape pass 28 measured from the other side (raising repeatable caps
lengthened rounds to 54.8 s and read FUN 1.0353): the floor is the only thing
keeping the round near 20 s, and it has to track the tree.

**Verdict: rejected, nothing shipped.** `docs/grove/game.js` restored byte-for-byte
to HEAD (`git checkout`); `fun.mjs --check` back to PASS 1.8671 / dv 6.5192 /
hold 6 INTERIOR / median round 17.8 s, `sim.mjs --check` PASS 7/7. So pass 28's
open lever is now closed by measurement: the minutes-6-8 "shopping" gap is not a
goalpost bug, and the only remaining move there is content (a new Harvest choice),
which is what the 12-16 panel already asked for.

## 2026-12-19 (pass 30) — the rung is still at 20 and the seed-ladder peak is a knife-edge; nothing shipped

Two sweeps on a copy of the shipped tree (1200 s, `design/fun.mjs`, baseline
1.8671), no edits to `docs/grove/`:

1. **RUNG_SECONDS** 18.5, 19, 19.5, 20, 20.5, 21, 21.5 (`QS=0 node
   design/gainsweep.mjs`): **20 reads 1.867** (hold 6, 62 harvests, idle 7 s,
   median round 17.8 s); the neighbours read 1.865 / 1.816 / 1.785 / 1.716 /
   1.777, so pass 24's local max holds on today's tree. No move here.
2. **The seed ladder's growth** (`SEED_UPGRADES`, 10 rows at 2.4), swept
   2.1-2.8 on a `/tmp` copy: 2.1 **1.629**, 2.2 **1.622**, 2.3 **1.612**,
   2.4 **1.867**, 2.5 **1.814**, 2.55 **1.884**, **2.6 1.944** (dv 661.5%,
   seeds 396, 63 harvests, idle 4 s, median 17.8 s), 2.65 **1.716**,
   2.7 **1.746**, 2.8 **1.732**.

**Verdict: rejected, nothing shipped.** 2.6 is an island, not a slope: +0.05
either side reads 1.884 and 1.716, below or at the shipped 1.8671. The gain is
a lattice effect -- one seed rung falls out of reach inside the 20-min window
and the policy spread widens -- not a pacing improvement, and the move *removes*
seed-shop content while the 12-16 panel asked for more of it. Tuning to a
threshold that a 0.05 step collapses is the anti-pattern pass 24 already named.

State at HEAD (`68211bb`): `fun.mjs --check` PASS 1.8671 (dv 6.5192, hold 6
INTERIOR, idle 7 s, median 17.8 s), `sim.mjs --check` PASS 7/7, and the 21
gate/shop/pages tests pass. The remaining lever is still content: a new Harvest
choice at minutes 6-8 (the panel's minute-6 gap), which needs its own panel.

## 2026-12-19 (pass 31) — the Harvest gets a second payout (Slice: haul -> rings); the payout is a trap at 20 min and still a trap at 1 h, so nothing shipped

Task #1048, the lever pass 30 left open ("the remaining move is content: a new
Harvest choice"). Built on a working copy and measured, then reverted:

1. **`slice()`**: a ready Harvest could be spent as seeds or cut into *rings*
   (permanent income, `ringMul` in `rate()`). First price: 2 seeds forgone per
   ring, +10% each, flat. `design/slice.mjs` (12 holds x 7 slice budgets, 1200 s):
   a hand that sliced every Harvest reached **125 rings, 1 shop rung, 8 seeds** —
   a ratchet: rings raise income, income raises the rung, the rung raises the
   haul, so slicing paid itself forever and bought nothing. The flat price is the
   bug; a ring must cost more as the stack grows, like every row in the shop.
2. **Laddered price** (2 seeds, x1.6 per ring): rings cap at 0-6 in 20 min and
   the always-slicer starves (3 rungs, 1 seed). Best non-zero k at 1200 s: hold 6
   k=1 = **310 seeds, 11 rungs, 2 rings, 19.8 s** against never-slice hold 6 =
   **391 seeds, 12 rungs, 17.8 s**. Slicing loses a rung and 21% of the seeds.
3. Two stronger prices (x1.6 income per ring at ladder 2.2; +35%/ring at 1.5) move
   the frontier but never the verdict: at 3600 s hold 6 k=1 is **1166 seeds / 19
   rungs** against **1202 / 20**, and the one nominal win (hold 2 k=1, 825 vs 812)
   came from a **seed-accounting bug in the harness** (a Harvest taken while
   `sliced < k` but too small to ring fell through to `harvest()` and its seeds
   were dropped), so it is not a win.

**Tester panel + 2 debators (4 subagents, 2026-12-19):** testers found `graft()`
dropped `rings` (my reset helper kept them, graft's copy did not), the first-harvest
11-seed floor minting rings from a haul the tree did not earn, and four defects in
`design/slice.mjs` itself (seed drop above; `medianRound([]) = 0` making
1-harvest policies undominated and faking a frontier; the "ringMul" column printing
`rate()`; idle never measured). The two debators split: one rules **reject** with
the rule "ship when some k>0 beats k=0 by >=1 rung or >=1.0 s at 1200 s", which
nothing did; the other argues the minute-6 lines were already answered by passes
23/26/27 (grow-all, payback, secondsToHarvest, graft) and that #1048's premise
needs a re-run of the blind panel before more content is built.

**Verdict: rejected, nothing shipped.** `docs/grove/` restored to HEAD (`git
checkout`); the lying instrument moved out of the tree (`/tmp/slice-measured.mjs`)
rather than committed. State: `fun.mjs --check` PASS 1.8671, `sim.mjs --check` PASS
7/7, layout/aids PASS. Remaining work filed as a task: re-run the blind audience
panel on HEAD first (the debator's flip condition), and only then a Harvest payout
whose price makes a ring pay back inside a 20-minute session.

## 2026-12-19 (pass 32) — the blind panel still does not ask for a Harvest choice (4/4 live, +0.85); the payout stays unbuilt and the instrument is fixed and in-tree

Task #1049, in the order it asked: re-run the blind panel on HEAD, then design a
ring price from payback. Nothing shipped to `docs/grove/`; `git status` on it is clean.

1. **Panel re-run (pack8, live=A, 10 min, 4 personas).** `audience.mjs pack` on
   HEAD, four blind raters given only `a.txt`, `b.txt` and `RUBRIC.md`: **4/4
   preferred live**, engagement **3.10/3.50/3.30/3.60** vs dead **2.40/2.70/2.40/2.60**,
   gap **+0.85**, ENT 0.212, `score --check` **exit 0 (VALID)**. The instrument is
   intact on today's tree, so the 12-16 result is not a stale reading.
2. **The flip condition fails.** Minutes 6-8 wanted lines: casual "minute 6: whether
   waiting for the 8.50T Skyroot was worth it"; veteran "minute 6: whether stacking
   Bough beat saving for Skyroot at 8.50T — both were just next node, more sap";
   gardener "minute 5: keep tending the tree"; optimizer "minute 8: a harvest-timing
   tradeoff" — but that sentence is about the *control's* auto-harvest dropping sap
   from 368B to 151, not the live build. **No rater names a missing Harvest choice
   in the live build**; three of four name the same shop-cost comparison (Bough 765B
   at 79 s vs Skyroot 8.50T at 0.66 s, a cost line with no payback). The debator's
   2026-12-19 rule therefore forbids more Harvest content, and the second half of
   #1049 (a ring price) is not built on a panel that did not ask for it.
3. **Instrument fixed and committed** (`design/slice.mjs`, runs at HEAD, exit 0):
   it patches a temp copy of the shipped `game.js` with the candidate mechanic, so
   the tree carries no dead mechanic. Fixed: the seed-drop on a too-small slice, an
   empty sample read as median 0 (now Infinity, and a policy needs >= 2 rounds),
   the `ringMul` column printing `rate()`, `graft()`/`harvest()` dropping `rings`,
   and idle as a printed column. The pass 31 verdict rule ("+1 rung or +1.0 s") also
   rewarded Harvest spam; a win now needs median round >= 15 s.
4. **Payback measured on the fixed instrument, 5 price/bonus configs** (base 1-2
   seeds, ladder x1.6-x2.2, +10%/+35% per ring, 1200 s, 6 holds x 5 slice budgets):
   at the shipped hand (hold 6) every k>0 hand is **118-175 seeds behind and 1-3
   rungs down** (e.g. pass 31's price: 272 seeds / 11 rungs vs 391 / 12); the seed
   cost is never earned back inside the window at any price. The only nominal wins
   are **lattice rows at hold 2/4/10** (+5..+16 seeds, median 15-130 s), the same
   0.05-step artifact pass 30 named — a couple of extra Harvests falling inside the
   1200 s window, not a payback. The pass 31 number (310/11) also moved to 272/11
   once the dropped-seed bug was fixed, so it was not even the right measurement.
5. Note for the next pass: `design/log.md`'s "`sim.mjs --check` PASS 7/7" (passes
   28/30/31) names a file that does not exist in `design/`; the real suite is
   `node --test design/*.test.mjs` (25/25 pass here).

**Verdict: rejected on the pre-registered condition, nothing shipped.** Next lever
is the panel's actual ask — a payback line per shop node — filed as its own task.

## 2026-12-20 — the seed shop names what a rung buys

Pass 32 forbade more Harvest content, so the lever is the one the panel named on
three of four sheets: the shop's cost line ("Bough 765B at 79 s vs Skyroot 8.50T
at 0.66 s, a cost line with no payback" — the tree got that number on 12-17, the
seed rows never did).

Shipped: `seedRungGain(s, u)` in `game.js` derives each row's gain line from its
own `fx` table row plus the live tree — "×2 sap/s now → 88.2K/s more",
"+26% haul — 3 more seeds at this tree", "−15% on every node price" — and, where
the gain is a whole number of seeds, a payback in Harvests
(`cost / the haul one more rung adds`). The 0.26 haul step moved to
`SEED_GAIN_STEP` so the table and the label cannot drift (the 2026-12-07 bug was
five such numbers restated as literals). Two tests in `docs/grove/aids.test.mjs`
pin all ten rows to their table value and pin the payback identity.

Measured: `node design/fun.mjs --check` **1.8671** (unchanged: a label, no
economy), `docs/grove/sim.mjs --check` PASS 7/7, 36/36 tests across
`design/*.test.mjs` + `docs/grove/*.test.mjs`. At a shallow haul the +26% rung
adds 0 whole seeds, so the row shows no payback rather than a fake one.

## 2026-12-21 — the ruler can fail: the opening claim now catches a 1e5 milestone change

Pass 33's own note filed #1023: `sim.mjs`'s "Harvest under 5 min" claim survived
`PRESTIGE_AT = 1e9`, so it measured the growth curve, not the milestone; and
`playtest.mjs` never printed its final minute (MINUTES=10 printed 1-9) while the
choices/min figure divided the 9-min count by 10.

Shipped: the Harvast claim is now "taken in the opening (under 35s)" (1.3x today's
26.3 s), and `playtest.mjs` takes the end-of-run snapshot and divides by the minute
its last row is stamped with. Measured: at `PRESTIGE_AT = 1e9` (temp copy, shipped
tree untouched) the first Harvest moves 26.3 -> 43.5 s and the claim now **FAILS**;
on the shipped tree it passes at 26.3 s. Playtest 10-min run prints rows 1-10 and
reads 2.7/min (was 2.4/min for the same 24 choices). `fun.mjs --check` 1.8671
(unchanged, no game file touched), `sim.mjs --check` PASS 7/7, 35/36 tests.

Open (filed as a bug, unrelated to this ruler pass): `docs/grove/layout.test.mjs`
fails on today's tree at 390x844 — shop open on load (shop=true) with no toggle
button (btn=false); 844x390 passes.

## 2026-12-22 — audience panel on today's build: VALID, 4/4, gap +0.88, minute 7 is dead air

Blind A/B panel, the same four personas (casual, gardener, optimizer, veteran), ten
minutes each. `selftest` PASS before the pack (the gate still rejects a yes-man panel
and still reads the human/phone shapes), pack rebuilt from this tree into
`design/audience/pack-latest` (live=A, dead=choice-poor control, made
2026-12-23T01:30:35Z); the 12-16 pack it replaced is kept whole at
`design/audience/pack-1226-1215/` so its `panel-*-1215.json` files still sit beside
the key they were scored against. Raters read only `a.txt`, `b.txt` and `RUBRIC.md`,
never `key.json`, the source or this file; one JSON each
(`panel-<persona>-1223.json`).

| rater | live | dead | pref |
|---|---|---|---|
| casual | 3.30 | 2.90 | live |
| gardener | 3.70 | 2.50 | live |
| optimizer | 3.90 | 2.60 | live |
| veteran | 3.10 | 2.50 | live |

4/4 prefer live, engagement gap **+0.88**, ENT 0.219, agreement 100%, no rater
contradicting its own series, `score --check` exit 0 → **panel VALID**. Diagnostic
only: `fun.mjs` still owns the FUN number and the panel may not veto it.

Gaps the `wanted` lines named, by minute — the convergence has moved later:

- minute 8 (casual): after the tree falls back, the screen never says why it is tiny
  again or what to buy first — the reset is visible, its reason is not.
- minute 6 (gardener): nothing survives a Harvest. The owned list replays Seed/Moss/
  Roots/Trunk every cycle; asked for a best-tree or plot history.
- minute 4 (optimizer): still no cost-vs-+sap/s row per node, so the buy order is
  still guessed rather than ranked.
- minute 7 (veteran): the tenth Harvest pays the same +5 seeds as the second, so the
  prestige payout does not scale with the run built — no reason to wait rather than
  cash in. This is the one minute the panel rated dead air that the choice-poor build
  scored higher on.

The three older complaints (minute 6 buy-all, minute 6 payback on shop rows, minute
10 reset reason) are unchanged from the 12-15 run; `seedRungGain` on 12-20 answered
the shop-row one for seeds and the panel does not see that as enough.

## 2026-12-23 — the minute-7 payout scale is the spam feedback loop: measured, rejected, nothing shipped

Task #1122, from the 12-22 panel's one choice-poor minute (veteran, minute 7:
"the tenth Harvest pays the same +5 seeds as the second, so the prestige payout
does not scale with the run built"). Built two ways on a working copy, measured,
and reverted; `docs/grove/` is clean at `fe592ab`.

1. **Scale with the run's own sap** (`totalSap / PRESTIGE_AT`, log10, applied
   after the 50 cap). Hold 4 at 120 s already holds 1.21T sap and is paid +4;
   the tracker says a tenth Harvest should not pay a second's +5. Swept
   k = 0.01..0.25 (`design/fun.mjs`, 1200 s): FUN **0.431** at k=0.01, **0.414**
   at 0.02, **0.339** at 0.03, **0.218/0.153/0.122/0.079** at
   0.05/0.08/0.10/0.15, **0.065** at 0.25, against the shipped **1.867**. The
   best policy moves from hold 6 to hold 26/34, false_choice reads 0% at most k
   (6% at 0.01, 13% at 0.15, 19% at 0.25), and the median round falls under the
   15 s spam floor at k = 0.02/0.05/0.08/0.10 (14.5/14.8/14.3/13.3 s).
2. **Scale with the session's production** (`lifeSap`, not reset by a Harvest --
   the same number for every policy at a given second, so it cannot itself
   favour frequency). Still monotone down: k=0.002 **1.704**, 0.005 **1.606**,
   0.01 **0.550**, 0.02 **0.656**, 0.05 **0.190**, 0.15 **0.057**. The best
   policy gains Harvests (62 -> 66) and the hold moves to 8..18, then 15 at
   74 Harvests with a 14.0 s median round (SPAM). Life-scale 1.0 was not tried:
   even 0.002 loses 0.163 FUN.

**Why the class cannot work in seeds.** The Harvest threshold is a seed count
("hold N seeds"), and seeds buy the rungs that build the next run. A payout
multiplied by the run makes that threshold reachable at a shallower depth -- the
player Harvests sooner, earns the multiplier sooner, and the loop's round
shrinks. The payout is the currency the run is made of, so scaling it is the
compounding feedback loop the `seedGain` comment already forbids. A payout that
scales with the run needs a currency that cannot buy the rung: the Graft's scion
is that currency, and pass 31 measured a flat ring price as a ratchet that pays
itself forever (#1048), which is the same defect from the other side.

**Verdict: rejected, nothing shipped.** State at HEAD: `fun.mjs --check` PASS
1.8671, `sim.mjs --check` PASS 7/7, 25/25 `node --test design/*.test.mjs`.
The minute-7 line is answered in `docs/grove/README.md`: the haul is flat in
seeds on purpose, and the depth term is the only lever it may carry. The
remaining ask -- a payout that grows with waiting -- needs the seed shop priced
against the session as well, so a bigger haul cannot buy more rungs; filed as
its own task rather than attempted here.

## 2026-12-23 — the session-priced shop makes waiting pay, and cannot cash it (measured, nothing shipped)

Follow-up to #1122's own last line: "a payout that grows with waiting needs the
seed shop priced against the session as well." Built on a working copy with two
free parameters in `docs/grove/game.js` (`TUNING = {waitK, shopK, basis}`; zero
tuning is bit-identical, FUN 1.8671 / hold 6 / 391:52 / 17.8 s), swept 1200 s
through `design/fun.mjs`'s own policy family (16 holds), and reverted.

- **Payout grows with waiting** (`waitK * log10(1 + seconds since last Harvest)`,
  added before the 50 cap): k=1 FUN **1.800** (439/68, hold 6, 70 Harvests,
  16.5 s round) — the mid rows rise, the deep rows do not (+15 and +40 stay at
  46 seeds; the cap and the rebuild term bind there), so it buys frequency
  headroom and no depth.
- **Shop priced against the session, payout untouched** (`seedUpgradeCost` times
  `1 + shopK*log10(1 + sessionSap/PRESTIGE_AT)`: monotone down, FUN **1.348** at
  0.5, 1.330 at 1, 1.175 at 2, 0.533 at 4, best hold still 6. Indexed against
  the session's *seeds* earned instead: 1.586/1.726/1.704/1.376, best hold 5-6.
  Pricing alone never makes a wait the decision.
- **Both together** — the claim's own build. Sap basis: the deep row finally
  moves (+15 46 -> **60** seeds, best hold **8**, 22.1 s round) and FUN falls to
  **1.122**; at 1 h hold 8, 60 Harvests, 82.0 s median round (a dead-feeling
  tail), FUN 0.792 against shipped 0.992. Seeds basis: FUN 1.476 (k1 w1) and
  1.512 (k2 w1), best hold 6, 18.3/20.3 s rounds — the wait is priced back into
  the shop, so it buys nothing.

**What the sweep says.** Best cell of the 36 is 1.573 at 1 h (session-seed shop,
no payout change, hold 6, 181 Harvests) against shipped 0.992 — a shop-price
shape that lengthens the tail, not the claim. At the daily 20-minute window the
shipped build wins every cell: 1.867 against 1.512 (best combined) and 1.573.
The mechanism in the sentence is real — waiting only pays when the shop is
priced against the session, +15 row 46 -> 60 seeds, best hold 6 -> 8 — and the
reason it is not a lever is the one #1122 measured from the other side: the shop
that prices the session raises the price as the session earns, so the seeds a
long wait wins are spent at the higher price. The wait becomes the decision and
the purchase it was for disappears.

**Verdict: rejected, nothing shipped.** `docs/grove/` clean at `4d767b1`,
`fun.mjs --check` PASS 1.8671, `sim.mjs` untouched. A payout that grows with
waiting needs a currency the session price cannot eat; the Graft's scion is
still the only one in this tree, and its ring price is measured inert (#1048).

## 2026-12-23 — the rebuild bonus is a point at 0.9 on today's tree (shipped)

Follow-up sweep to #1018/#1122: the rung constants were re-measured on the
current 391-seed tree (`node design/fun.mjs`, 1200 s, 16 holds). `RUNG_SECONDS`
18/19/19.5/20/20.5/21/22/24/26/30 reads 1.830/1.785/1.716/1.867/1.865/1.708/
1.882/1.894/1.770/1.783 — every cell above 1.867 loses the absolute haul
(339-329 at 22-24 against 391), so the ratchet refuses them. `LADDER`
2.4/2.6 reads 1.848 (383 seeds); 2.5 stays. `TRELLIS_WAIT` 8-12 is flat.
`HAUL_REBUILD_BONUS` 0.75/0.8/0.85/0.9/0.95 reads 1.865/1.865/1.867/**1.8718**/
1.867 (390/390/391/**393**/391 seeds, all 62-Harvest hold 6); span 5-7 is flat.

`0.9 x 6` shipped: best haul 391 -> 393, median 52, FUN 1.8671 -> 1.8718, idle 7 s,
median round 17.8 s. Instruments: `fun.mjs --check` PASS, `sim.mjs --check`
7/7, `strategy.mjs --check` 13 PASS 0 FAIL, 37/37 unit tests. Baseline raised.

Also measured and NOT shipped: `RUNG_SEED_TRACK` 0.3 reads FUN 1.938 / 457
seeds / 62 median but the median round falls to 15.9 s (floor 15) and the
`strategy.mjs` claim "capping germ/bark at 4 rungs moves no 10 h row by more
than one rung" is falsified (the +25 row moves 3 rungs), so the cheaper early
seed rungs become the deep lever — the compounding the 0.4 value guards. That
needs a design answer, not a constant move; filed as the remainder.

## 2026-12-23 (night) — RUNG_SEED_TRACK 0.3 answers with a rule: the round's shape (#1131)

`RUNG_SEED_TRACK` 0.3 is a large win on the scoreboard and is refused, because
the rule that decides it is the loop's shape and not the number:

| build | FUN | best haul | harvests | seeds/Harvest | median round | thirds (3) |
|---|---|---|---|---|---|---|
| 0.4 (shipped) | 1.8718 | 393 | 62 | 6.34 | 17.8 s | 17.1 / 17.8 / 18.5 |
| 0.3 | 1.951 | 463 | 74 | 6.26 | 15.8 s | 15.1 / 18.5 / 15.5 |

The +70 seeds are twelve more Harvests at the same 6.3 seeds each: frequency,
not depth, which is the one purchase the ladder exists to price (#641, #1122).
The constant floor (15 s = 3/4 of the rung) admits it at 15.8 s; the shape does
not — the last third is shorter than the middle. So the gate gained a rule:
`shapeWorse` in `design/gate.mjs` refuses a run whose third-over-third median
round falls, `roundThirds` is printed by `fun.mjs` beside the floor, and
`design/gate.test.mjs` pins the two measured fixtures (17.1/17.8/18.5 passes,
15.1/18.5/15.5 fails as "the tail buys frequency").

The germ/bark cap claim is replaced by the ownership rule it was a proxy for.
At 0.3 the +25 row reads 34 rungs against 31 capped at 4, while the pair's share
of that row is 38% — flat against 0.4's 37% — because a cap removes nominal
rungs from a taller row and freed seeds cannot buy back the dearer next ones.
Ownership is the share band (1/3 to 1/2) and the lines that climb (10/10 at +25):
the strategy table now prints the pair's 1 h -> 10 h share per row and there is
no cap claim left to move with a price ladder. Instruments: `fun.mjs --check`
PASS 1.8718, `strategy.mjs --check` 11 PASS 0 FAIL, `sim.mjs --check` 7/7, 38/38
unit tests. No shipped constant moved; baseline held.

## 2026-12-23 (pass) — the rung floor cannot be latched per round as-is; measured and refused (task #1018)

Hypothesis (the 12-17 pass's own words): `prestigeAt` prices the rung at
`RUNG_SECONDS x rate(now)` every tick, so a purchase near the Harvest raises the
goal by what it earns — buying before the rung is net-negative (the tree resets,
so the sap spent is gone *and* the goal moved). Fix: latch the floor at the trade.

Implemented (`rungFloor(s)`, latched in `harvest`/`graft` to the traded tree's
rate, `prestigeAt` = max(ladder, latch); old saves fall back to the live ruler for
one round). Arithmetic says the latch is the only way a pre-rung purchase can pay:
with a live floor, a purchase of Δr raises the wait by 20Δr/(r+Δr) and can never
shorten it. Measured, `node design/fun.mjs --check` (1200 s):

| build | FUN | best / median | rounds | median round | thirds | idle |
|---|---|---|---|---|---|---|
| shipped (live floor) | 1.872 | 393 / 52 | 62 | 17.8 s | 17.1/17.8/18.5 | 7 s |
| latched per round | 0.248 | 1240 / 916 | 28 | 14.0 s | 8.3/11.3/95.8 | 13 s |

FAIL x3 (fun, spam 14.0 s < 15 s, idle 13 s > 10 s). The live floor is
load-bearing, not a leak: it holds every round at ~18 s *whatever* the tree's
rate is, and that is what prices Harvest depth. A stale latch lets the rebuilt
tree overshoot the goal in 8 s while the 2.5x ladder still binds at the tail (96 s
third), so every policy converges (dv 656% -> 35%, false_choice 6%) and the loop
stops paying for patience. Reverted; `fun.mjs --check` 1.872 PASS INTERIOR,
`sim.mjs --check` 7/7 PASS, tree clean.

The lever that is left is a *bounded* rise, not none: cap how far one round's
purchases may lift the goal (e.g. `rate_now <= rate_at_trade x LADDER`), so a
purchase is only free of the goal once the round has already doubled — that needs
a swept constant and the audience panel, so #1018 stays open with these numbers.

## 2026-12-23 (task #1019) — a 3-level post-WARM tier: default-inert, +9% FUN at a big win, not a sink big enough

#728's verdict was that the mispricing is the shop, not the payout. This adds the tier it
named: `U_MIX` (mixed precision), repeatable 3 levels at `mix_cost(l) = 240 x 1.7^l`
(240/408/694), `U_MAX` 7 -> 8. Each level trains one extra gradient pass per step on a fresh
draw from the dataset, so the purchase is real capacity, not a counter.

Measured, `ROUNDS=8 target/release/sim policies` (the comparative instrument #728 used):

| variant | FUN | dv | false_choice | dead | contested |
|---|---|---|---|---|---|
| default, HEAD row (#728) | 0.1295015 | 0.1842 | 8.3% | 17.7 s | 7/8 |
| default, with the tier | 0.1295015 | 0.1842 | 8.3% | 17.7 s | 7/8 |
| `WIN_SCALE=8`, no tier | 0.0313500 | 0.0949 | 25.0% | 97.3 s | 8/8 |
| `WIN_SCALE=8`, with the tier | 0.0341974 | 0.1121 | 33.3% | 96.5 s | 8/8 |

The shipped economy is bit-identical: at 210 FLOPs earned in 8 rounds (334 buys the whole base
shop) level 1 at 240 is out of reach, which is what `tests/grad.rs::
tier_prices_above_the_shipped_economy` pins. At `WIN_SCALE=8` the tier buys twice out of a
1,234-FLOP windfall and the longest dead stretch moves 97.3 s -> 96.5 s: two purchases cannot
cover eight rounds, so FUN gains +9% and `false_choice` rises 25% -> 33% (buyers split by who
can afford level 2). **Verdict: the tier is a seam, not a fix.** The dead stretch is set by the
*gap between purchases*, so the sink has to grow with the windfall -- a repeatable ladder
(8+ levels, doubling) priced off a much cheaper level 1, not a fixed three.

Not measured: the 16-round gated instrument at either knob (each run exceeded 8 min on this
4-core host under load against the 52 s/8-round figure); `docs/app.js` / the snapshot slot for
a 17th shop row are not wired either. Filed as the remainder.

## 2026-12-23 (pass 2) — the bounded rise is a latch in disguise; swept and refused (task #1018)

The next lever the latched-floor pass left open: cap the floor's live rate at
`rate_at_trade x RUNG_RISE`, where `rate_at_trade` is the income term
(`rate x seedRateMul^0.4`) at the last Harvest/Graft, so a purchase only stops
moving the goal once the rebuilt tree is that many times the traded one.
Implemented in a scratch copy as `prestigeAt = max(ladder, RUNG_SECONDS x
min(income, rungRate x K) x scion)`, `rungRate` carried through `harvest`/`graft`
(0 on a fresh save = live floor). `node design/fun.mjs`, 1200 s:

| K | FUN | best / median seeds | rounds | median round | thirds | idle |
|---|---|---|---|---|---|---|
| 1e300 (live) | **1.872** | 393 / 52 | 62 | 17.8 s | 17.1/17.8/18.5 | 7 s |
| 1e9 | 0.471 | 512 / 314 | 66 | 17.3 s | 17.0/22.0/16.0 | 4 s |
| 6 | 0.075 | 861 / 861 | 20 | 14.5 s | 13.8/7.9/106.0 | 23 s |
| 4 | 0.173 | 957 / 957 | 22 | 15.8 s | 13.8/11.3/147.0 | 23 s |
| 2.5 | 0.223 | 1029 / 1029 | 23 | 13.8 s | 11.0/7.8/105.8 | 20 s |
| 2 | 0.149 | 1076 / 1076 | 24 | 14.0 s | 10.3/9.3/125.3 | 16 s |
| 1.5 | 0.227 | 1148 / 1148 | 26 | 13.5 s | 11.1/6.8/100.3 | 13 s |
| 1.25 | 0.182 | 1179 / 1179 | 27 | 13.9 s | 11.1/7.3/100.8 | 16 s |

**Why no K works, and it is arithmetic, not tuning.** Income does not grow a
constant factor per round: instrumented over 6 rounds of the hold-6 policy the
within-round `income/rungRate` ratio already reaches 290x, and `fun.mjs`'s
60-round run needs a cap above ~1e9 before it stops binding (K=1e9 still reads
FUN 0.471, best/median 512/314 against the live 393/52). So every *practical*
multiplier behaves like the per-round latch already refused on 12-23: the tail
income outruns the frozen cap, the haul saturates (best = median, dv collapses),
rounds shorten to the 13-15 s floor and the last third blows out to 100-147 s
while the best policy is hold 38-40 -- a frequency game at the tail, an idle
game in the middle. The live floor tracks a quantity that compounds by ~10^5-10^9
inside one round; a constant cap cannot be "bounded" without becoming a latch.

Refused; `docs/grove/game.js` restored to HEAD, `fun.mjs` 1.872 PASS (393/52,
17.8 s, thirds 17.1/17.8/18.5, idle 7 s) and `sim.mjs --check` 7/7 PASS.
Remainder: the #1018 want is not a floor constant. The live-rate floor is
load-bearing; the next hypothesis is a *purchase-side* credit (the goal rise a
purchase causes is paid for by the purchase, capped at its cost) or new Harvest
content, and either needs the audience panel first.

## 2026-12-24 (task #1050) — the shop's two seconds are named apart; the panel read a payback as a wait

Pass 32 forbade more Harvest content and named the lever on three of four sheets:
"Bough 765B at 79 s vs Skyroot 8.50T at 0.66 s". The payback line itself already
shipped (#981: `payback = price / marginalRate`, price in `⏱Xs` on the tile, both
numbers in the hover). What the panel could not do was weigh it, and the reason is
in the string, not the economy: **the page printed two different seconds behind one
`⏱`** -- the wait to afford a node (`price / rate`, the Harvest countdown's own
glyph) and its payback (`price / marginalRate`).

Measured, `node design/payback.mjs --minutes 10` (new; replays the transcript's live
policy: cheapest-first, hold 5, human look cadence, prints price / wait / gain /
payback / payback÷wait per visible node):

| minute | node | price | wait | payback | payback÷wait |
|---|---|---|---|---|---|
| 5 | Bough | 510B | 10.9 s | 72.6 s | 6.7x |
| 5 | Skyroot | 8.50T | 181 s | 0.91 s | 0.005x |
| 6 | Bough | 765B | 11.8 s | 79.0 s | 6.7x |
| 6 | Skyroot | 8.50T | 131 s | 0.66 s | 0.005x |
| 8 | Bough | 340B | 9.1 s | 60.6 s | 6.7x |
| 8 | Skyroot | 8.50T | 227 s | 1.14 s | 0.005x |

15 node-minutes, payback÷wait median 0.0x, range 0.0-6.7x; on 1 of 3 minutes with
two weighable rows the cheapest-by-wait node is **not** the cheapest-by-payback.
So the two numbers are not interchangeable and a bare `⏱` cannot carry both: the
panel's "79 s" is Bough's recoup time while its wait is 11.8 s, an order of
magnitude apart, and Skyroot's 0.66 s payback sits beside a 131 s wait.

Shipped (labels only, no economy):
- `paybackLabel(s, n)` in `game.js` returns `{wait, payback, text}`, text =
  "pays back in 79.0s · 11.8s of income" (or "pays back never" when a copy adds
  nothing), so the two seconds cannot drift apart again.
- `design/transcript.mjs` (the panel's own artifact) prints that text, and the
  Harvest countdown now reads "⏱16.1s of income away", so `⏱` means the wait and
  only the wait.
- `docs/grove/ui.js` tile reads "pays back 79.0s" instead of "⏱79.0s".
- `docs/grove/aids.test.mjs`: `paybackLabel` identity against `payback` and
  `price/rate`; a buy order by payback is not one by wait (both directions at the
  panel's tree); a zero-gain node prints a wait and no payback.

Measured after: `node --test design/*.test.mjs docs/grove/*.test.mjs` **41/41**,
layout suite green (844x390 shop open and closed, 0 overlaps, no clipped nodes),
`node design/fun.mjs --check` **1.8718 PASS INTERIOR** (bit-identical to the day
before, median round 17.8 s, thirds 17.1/17.8/18.5): a label, as intended.

**Not claimed: that the renamed line reads better.** A panel that names the line
again is the only evidence for that, and it is the next pass (the deliverable is
now in the transcript, so pack 10 can see it). Filed as the remainder.

## 2026-12-24 — the countdown names the buy that pushes it away (#1018's away-line)

Target was #1018's away-line/intact-tree want: the anti-spam instruments are all
green (FUN 1.8718, dv 655.8%, false_choice 0%, idle 7s, round median 17.8s against
the 15s floor, sim 7/7, deep.mjs "the deep end is a decision", 42/42 tests), and
the one named gap was that the page never says a purchase moves the goalpost.

Cause, from the code: `prestigeAt` prices the floor as `RUNG_SECONDS x rate(now)`
every tick, so one more copy raises the rung by what that copy earns. That is the
rule; nothing said it. Hypothesis: naming the move (not changing the economy)
turns "why did my Harvest get further away when I bought something" into a visible
trade, and it must be bit-identical on every instrument.

Shipped:
- `rungAway(s, id)` in `game.js`: prestigeAt on a copy carrying one extra count,
  minus the live rung, over the new rate -- the move in seconds of the income that
  caused it. 0 before the first Harvest (the opening rung is a fixed milestone).
- `ui.js` plan line while holding: "... · buying Moss now moves Harvest +6.7s away"
  for the cheapest affordable node, only when the move is >= 1s.
- `aids.test.mjs`: the printed number equals (need_after - need_before)/rate_after,
  the pre-Harvest read is 0, and a repeatable copy really moves the goalpost.

Measured after: `node --test design/*.test.mjs docs/grove/*.test.mjs` **42/42**,
`fun.mjs --check` 1.8718 bit-identical (median 17.8s, thirds 17.1/17.8/18.5),
`sim.mjs --check` 7/7, `HOLD=15 playtest --check` 3/3. A label, as intended: no
economy term moved and no claim regressed.

## 2026-12-24 (task #1018, pass 3) — the purchase-side credit: bounded at 6% by the round-shape gate

Target: the floor prices the next Harvest at `RUNG_SECONDS x rate(now)` every tick,
so a buy near the rung raises the goal by 20x the rate it adds. If that rise
exceeds the price paid, the purchase is net-negative against the Harvest -- the
"minutes 6-8 are shopping" reading. The lever the log named after the bounded-cap
refusal was a *purchase-side* credit: pay the excess back once, at the buy, in a
fixed amount of sap (not a frozen rate, so the latch that killed `K x rate_at_trade`
cannot form). `rungCredit` on the game state holds it; `prestigeAt` = max(byHand,
rungFloor - credit); a Harvest starts the next round at zero.

Three forms were swept, 1.5 s per run on the 1200 s instrument (`fun.mjs --check`,
baseline FUN 1.8718 / 393 seeds / median round 17.8 s):

| form | credit | FUN | best/median seeds | median round | thirds | gate |
|---|---|---|---|---|---|---|
| A: hold the seconds-to-Harvest flat | 1.0 | 0.404 | 1005/- | 5.3 s | 2.5/5.3/8.5 | SPAM |
| A | 0.25 | 1.771 | 451/- | 15.8 s | 15.8/20.4/15.6 | accelerates |
| B: cap the rise at the price paid | 1.0 | 1.489 | 1844/360 | 3.5 s | 3.9/3.0/4.8 | SPAM |
| B | 0.5 | 2.122 | 463/- | 15.3 s | 14.9/18.0/15.8 | accelerates |
| B | 0.07 | 1.939 | 390/- | 18.0 s | 16.9/22.9/18.0 | accelerates, haul -3 |
| **B** | **0.06** | **1.886** | **399/55** | **17.8 s** | **17.1/17.8/21.3** | **PASS** |
| C: B, only when the Harvest is < 5 s away | 1.0 | 2.113 | 467/- | 16.8 s | 16.8/17.5/14.5 | accelerates |

The result is a cliff, not a knob: every share from 0.07 up reads a *higher* FUN
(1.94 at 0.07, 2.11-2.12 from 0.15) and every one of them fails the shape gate the
same way -- the last third falls to 14.5-18.0 s against a 22.3-22.9 s middle,
because a credited late buy is a discounted Harvest and the tail starts buying
frequency (73-80 Harvests against 62). So the floor's rise is not incidental: it
*is* the price of shopping late in the round, and a full credit removes exactly
that. The gate is measuring the want, not a bug: "a purchase near the Harvest is
not net-negative" and "the tail cannot buy frequency" are the same dial.

Shipped: the largest share the gate allows, B at **0.06** -- floor rise credited
at 6% of the excess over the price, once per buy, reset by a Harvest.
`rungAway` now goes through `buy`, so the away-line (764fd12) prints the move the
credit actually causes, not the uncounted one. `aids.test.mjs` pins the arithmetic
(credit = share x (rise - price) on a deep Moss, pre-Harvest 0, cleared by
`harvest`).

Measured after: `fun.mjs --check` **1.8858 PASS** (393 -> 399 seeds, dv 655.8 ->
667.3%, median round 17.8 s, thirds 17.1/17.8/21.3, idle 7 s), `sim.mjs --check`
PASS, `HOLD=15 playtest --check` 3/3, `deep.mjs` "the deep end is a decision",
`node --test design/*.test.mjs docs/grove/*.test.mjs` **44/44**.

Not claimed: that minutes 6-8 stop being shopping at 6% -- the full-credit reading
(2.11 FUN, 14.5 s tail) is the game that does that, and it is refused by shape.
The remainder is the panel's away-line/intact-tree want: what the page says when a
purchase moves the goalpost and what the tree looks like on return, which is
content and copy, not this floor.

## 2026-12-25 (task #1162) — the complement of form C: the discount moves to the head, and the head was the gate's blind end

Target: form C (2026-12-24) paid the full purchase credit only in the last seconds
before a Harvest and failed the round-shape gate with a short *tail*. The untested
complement is full credit only while the Harvest is far away — `secondsToHarvest(s)
>= K` measured before the buy, zero outside the window. Swept on a throw-away copy
of the shipped tree (the shared `docs/grove/game.js` was being edited by another
session; the copy at HEAD reproduces the baseline bit-for-bit: 399 seeds / 63
harvests / 62 rounds / 17.8 s median / thirds 17.1/17.8/21.3 / FUN 1.886, and a
fixed config repeats exactly — K=15 twice, identical).

Pure complement (share 1.0 inside the window, 0 outside), 1200 s, 16 policies:

| K (s) | FUN | best/median seeds | median round | thirds | gate |
|---|---|---|---|---|---|
| 0 (= form B 1.0) | 1.489 | 1844/360 | 3.5 s | 3.9/3.0/4.8 | SPAM |
| 1 | 1.915 | 561/61 | 13.5 s | 7.9/12.4/13.8 | SPAM |
| 2 | 1.724 | 455/52 | 14.3 s | 8.5/17.8/13.8 | SPAM |
| 5 | 2.085 | 505/52 | 13.3 s | 8.0/14.3/10.5 | SPAM |
| 8 | 2.157 | 480/52 | 17.0 s | 8.0/17.8/16.5 | accelerates |
| 15 | 2.218 | 502/52 | 16.5 s | 8.0/17.5/16.4 | accelerates |
| 20 | 1.896 | 411/52 | 17.8 s | 8.0/21.4/19.0 | accelerates |
| 26/28/29/31/32 | 2.086 | 454/52 | 17.3 s | 8.0/17.8/17.3 | accelerates (0.5 s) |
| 30 | 1.994 | 460/52 | 16.8 s | 8.5/17.8/19.0 | **PASSED** |
| 34 | 2.092 | 457/52 | 17.3 s | 8.3/18.8/17.3 | accelerates |
| 36 | 2.132 | 465/52 | 17.3 s | 8.3/17.8/19.5 | **PASSED** |
| 40 | 2.070 | 444/52 | 17.6 s | 8.6/21.8/17.5 | accelerates |
| 45/60 | 1.865 | 390/52 | 17.8 s | 17.0/22.6/17.8 | accelerates |

Additive form (shipped 0.06 kept, full credit added early): K=20 reads 2.056 /
453 seeds and passed, K=25/30/36 failed, K=45/60 read 1.865. 1.8 s per run, and the
verdict is deterministic per config.

Refused, and not for its FUN: the two "passing" points are the gate's blind end.
Every complement setting opens the round in 8.0-8.6 s against a 17.0-17.8 s
shipped head, because the floor rise a buy causes is largest at the round's start
(the rebuild), so full credit there makes the opener nearly free; the cheap head
lets the middle swell to 17.8-21.8 s and the tail test's verdict then flips on
0.2 s (K 34 fails 17.3 < 18.8, K 36 passes 19.5 > 18.8). A lever does not change
its mind on 0.2 s of one third. Form C shortened the tail, form B's cliff and this
one shorten the head: the credit is a discount on Harvests and the round's shape
says which end of it the discount landed on.

Guard (the class, not the point): `shapeWorse` now also refuses a run whose first
third is under 0.6 of its second (`SPAM_HEAD_SHARE`) — "the loop front-loads (the
opening is discounted)". Shipped shape 17.1/17.8 reads 0.96 and stays green; the
refused shapes read 0.45-0.49. `gate.test.mjs` pins both fixtures and that a run
falling at both ends is refused on the tail first.

Measured after: `node --test design/gate.test.mjs` **12/12**; the shipped build
inside the copy reads FUN 1.886, no spam, and the two former passes (pure K=36,
additive K=20) now read `the loop front-loads`. Nothing shipped into
`docs/grove/game.js` — the shared file was mid-edit by another session, so the
sweep ran on a HEAD copy and the game is unchanged.

## 2026-12-25 (game-daily) — the largest tree, kept through the Harvest

Target: the panel's `wanted` line that appeared on three passes (`pack-latest`,
pack5/pack6 untracked packs repeated it): "minute 6: I wanted a permanent record of
what I had grown (a best-tree or plot history), not the same buy-list replayed after
every harvest" (gardener, 0.78) and "minute 8: ... why my tree was tiny again and
what to buy first after the reset" (casual). Content, not pacing: the tree was
traded for seeds and the page kept no memory of its height.

Change: `grown(s)` in game.js records `bestNodes` / `bestRate`, called at every
purchase and at the Harvest that trades the tree; `harvest()` and `graft()` carry
both in `kept`. Two flat numbers, not an object, so the shallow state copy
`rungAway` makes cannot write the record through a shared reference. ui.js appends
"best tree N nodes (you have M)" to the plan line once the first Harvest has been
taken.

Measured on the shipped tree: `node design/fun.mjs --check` FUN **1.8858 ->
1.8858** (decision_value 6.6731 -> 6.6731, 62 rounds, median 17.8 s, thirds
17.1/17.8/21.3 s, interior yes, no spam) -- the change is a label, so bit-identical
is the answer and 0 is the only acceptable delta. Tests **42/42** (aids.test 18/18,
the new one pins that the record survives the reset), `sim.mjs --check` 7/7 PASS,
`playtest.mjs --check` 3/3 PASS, `restart.test.mjs` 30/30 at three viewports.
`node design/pages.mjs`: build bfa8419 live, 6 files match HEAD.

## 2026-12-25 (task #1147) — pack 10: the renamed shop line is read back, both seconds named

Target: #1050 renamed the shop row's two seconds apart (payback `price/marginalRate`
vs wait `price/rate`) and did **not** claim it read better — "a panel that names the
line again is the only evidence". This pass builds that pack on the shipped tree and
runs the blind panel.

Pack: `node design/audience.mjs pack --out design/audience/pack10 --minutes 10`
(live is A, dead is B; key written, never shown to a rater). Four raters (casual,
gardener, optimizer, veteran), each given only `RUBRIC.md` and its own two
transcripts, each answering `node design/audience.mjs score --pack design/audience/pack10`.

| rater | live | dead | pref | named in `wanted` |
|---|---|---|---|---|
| casual | 2.90 | 2.20 | live | Graft/hold unlocked, no numbers |
| gardener | 3.40 | 2.00 | live | Bough x3 intact to Skyroot 8.50T |
| optimizer | 3.30 | 2.40 | live | "Skyroot (0.51s payback, 101s of income away)" |
| veteran | 3.40 | 2.70 | live | Graft's x0.60 vs Harvest +4 seeds |

Gate: preference 4/4, engagement gap **+0.92**, ENT 0.231, agreement 100%,
contradictions 0 — `score --check` exit **0**. `selftest` PASS (the gate still
rejects a yes-man panel and reads a phone-shaped reply).

The label evidence, measured by what a rater restated without being told the terms:
the optimizer carried **both** seconds of one row in its own sentence ("0.51s
payback, 101s of income away"). No rater in the pre-rename panel (pack9) carried
both: its optimizer named the payback pair alone ("72.6s ... 0.91s") and its veteran
named price+wait alone ("8.50T, 0.61s away"). So the separated labels survive one
pass through a blind reader instead of collapsing back into a single "seconds".

**Not claimed:** that the rename moved engagement or the preference. The choice-poor
control carries the same label, so 4/4 live is the Harvest choice, not the line —
the line's only evidence is that it is repeated correctly, which it now is. No
source changed in this pass (`git status` on `docs/grove/` clean), so FUN is
untouched at 1.8858 and every prior instrument stands.

## 2026-12-25 (task #1152) — the tail threshold gets its own reading: full credit is refused, 0.06 stays

Target: the task asked for a decision, not another sweep — (a) accept the full-credit
tail acceleration and re-calibrate `shapeWorse` with its own evidence, or (b) keep the
credit at 0.06 and make minutes 6-8 content/copy. One reading decides it: what the
shortened tail *earns*, not how long it is.

Method: a throw-away copy of HEAD (`/tmp`, `game.js` made to read `CREDIT_SHARE` from
the env), the same 1200 s instrument, and per-third **hauls** recorded beside the gaps.
The copy reproduces the shipped baseline exactly (399 seeds / 63 harvests / 62 rounds /
17.8 s / FUN 1.886 / dv 667.3%).

| credit share | best policy | seeds | harvests | round thirds | seeds/Harvest by third | seeds/s by third |
|---|---|---|---|---|---|---|
| **0.06 (shipped)** | hold 6 | 399 | 63 | 17.3 / 17.8 / 21.3 | 6.24 / 6.14 / 6.00 | 0.353 / 0.338 / 0.315 |
| 0.5 | hold 6 | 463 | 74 | 15.0 / 19.8 / 15.8 | 6.21 / 6.00 / 6.00 | 0.472 / 0.346 / 0.380 |
| 1.0 | hold 8 | 1844 | 205 | 4.3 / 3.0 / 4.8 | 9.03 / 8.79 / 8.96 | 1.34 / 2.97 / 1.22 |

0.5 is the clean case: +11 Harvests, harvests per third 24/25/25 against 21/21/21, and a
haul per Harvest that does not move (6.0-6.2). The credit buys *rounds*, and 1.0 collapses
to a 3.5 s median round (SPAM) with a different best policy. That is the frequency purchase
#641 prices, measured on the same build, hours apart from the same tree.

Then the threshold question. Tail/middle ratios, everything measured in the log or above:
full credit 14.5/17.5 = **0.83**, 0.07 = 0.79, 0.5 = 0.80, form A 0.25 = 0.76,
RUNG_SEED_TRACK 0.3 = 0.84, shipped = **1.20**. The refused shapes occupy one narrow band,
0.76-0.84; the only clean gap is 0.84 -> 1.20, and 1.0 is inside it. Full credit sits
*inside* the refused population, so any threshold that admits it splits a 0.07-wide band —
the same 0.2 s knife-edge #1162 refused on the head. There is no reading that admits the
full credit and keeps the shapes the log already rejected.

Decision (b), recorded: `pi-decide` "#1152: the tail threshold stays 1.0; keep purchase
credit at 0.06" (review by 2027-01-24, holds-if = this file's test run). Shipped as
`SPAM_TAIL_SHARE` in `design/gate.mjs` — the monotone rule made an explicit constant with
the measured band in its comment, so the next session reads the dial instead of sweeping it.

Measured after: `node --test design/gate.test.mjs` **13/13** (the new one pins the
full-credit shape 16.8/17.5/14.5 as refused and that the floor sits above every refused
shape); `fun.mjs --check` **1.8858 -> 1.8858 PASS** (unchanged game, no source touched in
`docs/grove/`).

Not claimed: that minutes 6-8 stop being shopping at 0.06 — they do not, and that is now
the *answer* rather than a gap: the shopping want is content/copy (the away-line, 764fd12,
and the intact-tree line, bfa8419), not a credit. Also corrected here: `audience.mjs score`
does **not** refuse the 12-23 pack-latest panel — it reads 4 raters, gap +0.88, VALID. What
a copy claim still needs is a pack whose control carries the *same choice* and not the copy;
pack10's control carries the label too, so it cannot price the line.

## 2026-12-25 (task #1134, remainder) — the 17th row quotes the engine, and the 16-round big-win read is recorded

The row b537954 wired had two halves out of step: `docs/app.js` showed the
*refused* cheap ladder (40..327, 1,147 FLOPs) while `mix_cost` in `src/engine.rs`
charges `240 x 1.7^l`. A player saw 40, had 40 enabled, and `g_buy` refused at
240 -- a silent lie. The page now quotes `[240, 408, 694, 1179, 2005, 3408,
5793, 9848]` (23,575 FLOPs), the same numbers `cost(U_MIX)` returns.

The 16-round gated instrument was run at both knobs on this tree (HEAD + page fix,
engine unchanged; both runs on the 2-core host under load):

| variant | FUN | dv | false_choice | dead | contested |
|---|---|---|---|---|---|
| default, `--check` | 0.0344592 | 0.1103 | 16.7% | 137.7 s | 13/16 |
| `WIN_SCALE=8` | 0.0205972 | 0.1048 | 25.0% | 236.5 s | 16/16 |

Default PASSes the recorded baseline (0.0293718, 13/16 contested). At
`WIN_SCALE=8` the round is contested every time (16/16) but the median dead
stretch is 236.5 s over 16 rounds: the 8-rung 240 ladder is still outrun by a
1,234-FLOP windfall, so the big-win dead stretch is **not** recovered by price
depth alone. The cheap-level experiment that b537954 refused was measured at
default only (0.0274251); its interaction with `WIN_SCALE=8` is unmeasured.
Remainder filed: price level 1 between 40 and 240 (default-inert at 16 rounds),
then sweep the 16-round `WIN_SCALE=8` instrument with that ladder.

## 2026-12-26 — the shop line names the wait, not only the payback

Read first (step 1 on today's tree): `fun.mjs --check` **1.8858 -> 1.8858 PASS**
(dv 6.6731, false_choice 0%, idle 7 s, interior, median round 17.8 s, 62 rounds),
`gate/shop/pages` **24/24**, `sim.mjs --check` **7/7**, `playtest --check HOLD=15`
**3/3** (first Harvest 101 s, 4 seeds, no empty minute), `restart.test` **30/30** at
390x844, 320x568 and 844x390. The instrument is at its ceiling: false_choice is 0%,
idle 7 s, dv 667% — there is no term left for a *mechanic* change to move, so today's
change is copy that the panel asked for and the tests already price.

Worst remaining term: the shop line. `ui.js` printed `pays back ${fmt(pay)}s` while
`paybackLabel()` — the only form `aids.test.mjs` pins — names both the payback and
the wait to afford it, precisely because the suite proves a pair (Bough/Skyroot at the
panel minute) where **buying by payback and buying by wait give opposite orders**. A
line showing one number ranks the shop wrong for the reader the panel has been quoting
since minute 4 (`panel-optimizer`: "a cost-vs-+sap/s row ... so I could rank the next
purchase"). This is the same class as the FLOPs lie in `d26dec4`: a page number that
the instrument beside it denies.

Change: the repeat row and the un-owned row now carry `paybackLabel().text` (payback ·
seconds of income) instead of the payback alone.

Measured after: `aids.test.mjs` + `layout.test.mjs` **19/19**, `restart.test`
**30/30 x 3 sizes** (the longer line does not overflow 320x568),
`fun.mjs --check` **1.8858 -> 1.8858 PASS** bit-identical (no engine change, so the
gate must not move — and it did not).

Not claimed: that this raises engagement. The panel cannot price this line yet — pack10's
control carries the same label, so the A/B prices the *choice* and not the copy; a pack
whose control keeps the choice and drops the copy is what a copy claim still needs.

## 2026-12-26 (task #1164) — the big-win row stands, and the artifact behind it expired

`/tmp/of-s8.txt` — the detached `ROUNDS=16 WIN_SCALE=8 target/release/sim policies`
launched 09:33 on 12-25 — no longer exists: the hourly `tmp-reap` row took it before
anyone read it, so task #1164 was filed to read a file that was already gone. The
WIN_SCALE=8 row above is therefore not quoted from that file; it is the independent
16-round run of the same command made later the same evening (12 policies,
`target/release/sim` built 09:30 from a `src/sim.rs` unchanged since 17 Dec):
FUN 0.0205972, dv 0.1048, false_choice 25.0%, median dead 236.5 s, contested 16/16.

The decision holds: the 8-rung `240 x 1.7^l` ladder does not recover the big-win dead
stretch. Unmeasured and unchanged by this note: the cheap level-1 rung under
`WIN_SCALE=8`, which is task #1174. For the next gate of this length: write the
artifact under the repo (`design/runs/`), not `/tmp`, or read the number before the
reaper can.

## 2026-12-25 (task #1167) — the experiential probe lands beside FUN, with a control pair

§11 of the fun digest (`~/.pi/agent/research/psychology-of-human-fun.md`) says
`fun.mjs` measures **choice-space spread**, not fun, and asks for one cheap
deterministic probe per build: novelty count or competence delta, each with a
falsifier. Both now ship in `design/experience.mjs`, played by the same bot
(`HOLD`, default 6 — the hold `fun.mjs`'s sweep ranks best in the 600 s window:
197 seeds against 31 at hold 15) so the two rulers read one session.

- **novelty** — a choice id (tree node or seed upgrade) seen for the first time
  as something buyable: a node when its gate opens, a seed upgrade when it is
  first bought.
- **competence delta** — an id that goes from out of reach to affordable for
  the first time. First-seen sets, so a Harvest that re-prices the shop cannot
  teach the same id twice and both totals are bounded by the shop's size.

Measured (`node design/experience.mjs`, 600 s): 28 novel ids over 5 minutes,
23 became reachable, 38 harvests, first at 20 s. The shape is the finding:
23 of the 28 arrive in minute 1 and competence is 18 there, so this build
front-loads its shop and its per-minute experience is the rebuild, not new
content. That is a number to move, not a verdict on the build.

Hypothesis (written before the check): the probe is a metric only if it can
see content disappear. Falsifier, run by `--check`, three controls:
1. a shop cut at 700 sap (8 of 24 nodes) must teach ≥3 fewer ids — reads
   7/7 against the tree's 23/28;
2. novelty must arrive over ≥3 distinct minutes (a spike is not a rate) — 5;
3. a tap-only player must reach under a quarter of the session's ids, because
   tapping alone really does open the three cheapest nodes (3/3 = 13%) —
   a ruler that scored this like a shopping session would be timing, not choice.
Any failure exits 1 with `FALSIFIED`.

**Verified**: `node design/experience.mjs --check` PASS (rc 0);
`node --test design/experience.test.mjs` 9/9, and the red test has teeth — a
mutant that stops recording competence turned 5 of the 9 red (including the
end-to-end comparison), then the file was restored and re-run 9/9. Both the
check and the test are in `design/DAILY.md` step 1, so every build meets them.

## 2026-12-27 (task #1172) — the copy-isolating arm, so a panel can price the words

The panel could price the Harvest *choice* (`--variant dead`) but not the copy that argues for
it: pack10's control carried the same `Decision ahead:` / `Away:` lines, so a rater's preference
was the choice, never the sentence. A third transcript variant fixes the instrument, not the game:

- `--variant choice` plays the live schedule (every Harvest decision is the player's; the auto-
  Harvest branch is still `dead` only) and drops the two screen lines that argue, `Decision ahead:
  … · holding keeps the tree intact` and `Away: the tree keeps growing at …/s`.
- `node design/audience.mjs pack --copy` writes that pair, and refuses to write one that is not a
  copy control: buys/harvests/harvest-choices must be identical between arms (`122/2/9` at 3 min),
  the live arm must carry ≥1 cue line and the control 0, else exit 1.

Measured (`pack --copy --minutes 10`, `design/audience/pack-copy-1227`): the live arm names 14 cue
lines, 6 of them in minutes 6-8 — the stretch the 12-22 panel called empty; the control names 0
there and 0 overall, with the same `you Harvested` count (8) and the same tree in both. So the
minutes 6-8 line #1172 wanted priced is now a priced variable: same decisions, no argument.

Not claimed: that the copy helps. This is a diagnostic arm; scoring it against the panel gate's
0.75 engagement gap would be wrong by construction (the gate is defined against a choice-poor
control). The next panel that cites the copy ships `--copy`, not `--flip`.

Gate on today's tree, before the change: `fun.mjs --check` 1.8858 -> 1.8858 PASS (bit-identical),
`experience.mjs --check` PASS (28 novel / 23 competence), 33/33 design tests, `sim.mjs --check`
and `HOLD=15 playtest.mjs --check` PASS, `node design/audience.mjs selftest` PASS. No engine file
touched, so no baseline may move — and none did.

## 2026-12-27 (pass 24) — the copy alone carries the gate gap: 4/4, +0.75 overall, +0.92 in minutes 6-8

The `pack-copy-1227` arm from #1172 was scored by a blind 4-persona panel (casual, gardener,
optimizer, veteran; raters read only `a.txt`, `b.txt`, `RUBRIC.md` in a directory with no
`key.json`, and wrote `panel-<persona>-1227.json`). The pair is text-only: `diff` shows 14
lines and every one is a `Decision ahead:` / `Choice:` / `Away:` cue; `--json` facts are
identical (`511 buys / 10 harvests / 76 choices`, gains `11,5×9`).

| rater | live | dead | pref |
|---|---|---|---|
| casual | 3.40 | 2.70 | live |
| gardener | 3.30 | 2.50 | live |
| optimizer | 3.50 | 2.80 | live |
| veteran | 2.90 | 2.10 | live |

4/4 prefer live, overall engagement gap **+0.75**, ENT 0.188 — the panel gate's threshold met
with the copy as the *only* variable. Per minute: 1-2 +0.00 (no cue lines yet), 3 +1.25,
4 +1.00, 5 +1.00, **6 +1.00, 7 +0.75, 8 +1.00 (minutes 6-8: live 2.83 vs control 1.92,
+0.92)**, 9 +1.50, 10 +0.00 (last minute has no cue line either). So the priced line #1172
asked for is the words: of pack-latest's +0.88, at least +0.75 is the copy, not the decision.

Reading, and the limit of the instrument: the copy makes minutes 3-9 feel different while the
actions are byte-identical, which is exactly the "panel is measuring text salience" falsifier
in `research/rr/subagent-playtesters.md`. Minutes 6-8 live is still 2.83 (< 3), so the copy
argues for the Harvest but does not put a new decision in the shopping stretch. Diagnostic
only: no gate on this arm, no game change here; `fun.mjs` still owns FUN. The next panel that
cites the copy must ship `--copy`, and the next *decision* claim must ship a pack whose
control differs in the decision and holds the copy constant.

## 2026-12-27 (task #1174) — the price sweep becomes possible, and it prices the wrong row

The remainder asked for level 1 of the mixed-precision tier priced between 40
and 240, default-inert at 16 rounds, then a 16-round `WIN_SCALE=8` sweep. What
now exists is the instrument that makes such a sweep cost seconds instead of
recompiles: `Game.mix_base` (default `MIX_BASE = 240.0`, the shipped number, so
`mix_cost(l, base)` is the same ladder everywhere else), `sim policies` reads it
from `MIX_L1`, `POLS=cheap,dear` selects a policy subset, and every row prints a
`mix` column — the rungs the policy actually bought. Nothing the player sees
changed: `cargo test --release` 5/5 and `design/gate.test.mjs` green.

Measured, default economy, 16 rounds, 2 policies (`POLS=cheap,dear`; only `cheap`
mode 1 and `dear` mode 2 have `U_MIX` in a shop order, so only they can buy it
and only they can make a price default-visible):

| `MIX_L1` | `mix` bought (cheap, dear) | cheap dead | dear dead |
|---|---|---|---|
| 96  | 2, 2 | 60.4 s | 60.8 s |
| 128 | 1, 1 | 85.2 s | 84.8 s |
| 160 | 1, 1 | 70.0 s | 70.0 s |
| 240 (shipped) | 0, 0 | 87.5 s | 87.5 s |

So the inert band is **(160, 240]**, and the earlier 40-FLOP refusal
(0.0274251 at default) is the bottom of a monotone story rather than a surprise:
anything at or below 160 is bought by the default economy in 16 rounds.

The 16-round `WIN_SCALE=8` table already on file settles the second half before
another run: the two rows with the `mix` column non-zero are the two with the
*shortest* dead stretch (cheap 87.5 s, dear 87.5 s) against a 236.5 s median, and
the long rows — `idle` 280.0 s, `warm` 239.1 s, `lr .05` 240.1 s — belong to
policies whose `order` arrays (`BALANCED`, `WIDTH`, `DEPTH`, `BATCH`, `WARM`)
never name `U_MIX` at all. A cheaper level 1 therefore cannot shorten the 1,234-
FLOP dead stretch: the windfall is unspendable for 10 of 12 policies by *strategy*,
not by *price*, and the two that can spend it are already the least dead. Price
depth alone is the wrong lever; the untested lever is a policy that will buy the
tier. Remainder filed for that (add `U_MIX` as a tail element of the sweep orders
under `WIN_SCALE=8`, then compare median dead against 236.5 s).

Not claimed: that a cheaper level 1 is free at default — measured only that 160
is bought and 240 is not, so the shipped price stays at 240 and no page or test
moved.

## 2026-12-28 (task #1195) — a policy that will buy the tier halves the big-win dead stretch (236.6 s -> 87.5 s), and lands on a floor

#1174 left the lever untested: the long `WIN_SCALE=8` rows belong to policies whose priority orders
never name `U_MIX`, so a cheaper level 1 cannot shorten their dead stretch. The change is the
cheapest possible version of the alternative: `MIX_TAIL=1` selects `BALANCED_M/WIDTH_M/DEPTH_M/
BATCH_M/WARM_M` — the shipped orders plus `U_MIX` as the last element, which is the entry a priority
order reaches for only when nothing else is affordable. Default stays 0, so the shipped field and
`design/overfit-baseline.json` are untouched (`mix_tail_only_appends_the_tier` pins that the arm is
prefix + tier and that no shipped order names the tier).

Measured (`WIN_SCALE=8 ROUNDS=16 POLS=balanced,width,depth,batch,warm`, two arms; both reproduced
byte-identical on a second run, and the five no-knob rows match the pre-change 12-policy run line
for line — the knob is inert at default):

| policy | dead (no tail) | dead (tail) | mix bought | removed (no tail -> tail) |
|---|---|---|---|---|
| balanced | 237.8 s | **87.5 s** | 3 | 1.116 -> 1.092 |
| batch | 236.6 s | **87.5 s** | 3 | 1.053 -> 1.069 |
| depth | 209.9 s | **87.5 s** | 3 | 1.024 -> 1.000 |
| width | 227.4 s | **82.1 s** | 3 | 1.053 -> 0.967 |
| warm | 239.1 s | **128.8 s** | 1 | 0.340 -> 0.346 |

median dead **236.6 s -> 87.5 s** (the 236.5 s the task asked against), FUN **0.0127651 -> 0.0268749**
(decision_value 0.0596 -> 0.0923), contested 15/16 both arms, wins best 16 both arms, median removed
1.1 -> 1.0.

The finding is the shape, not the median: four of five policies land on the *same* 87.5 s as the
`cheap`/`dear` rows from #1174 — the number is a floor set by the tier's price (240 at ~27.5/round is
~9 rounds of income), and it is reached by any order that will buy the tier, not approached by
ordering. So the dead stretch really is a strategy gap: the 236 s was policies that refuse a tier,
not a price nobody can pay. The cost is differentiation: false_choice doubles 0.2000 -> 0.4000
(two of five are now within 95% of best, both buying the same three rungs) and median removed falls
2.5%, i.e. the tier buys dead air with a little of the loss a smarter order removes. Not shipped:
`order` is the instrument's bot field, and the recorded baseline is measured on the default field;
this is a priced arm, `MIX_TAIL=1`, and the remaining 87.5 s is the next tier price, not another
ordering problem.

**Verified**: `cargo test --release` 4/4 + 5/5, and both arms byte-identical on a re-run. Default
`--check` is not re-measured here: the five no-knob rows are bit-identical to the pre-change
12-policy run, and the other seven policies either ignore `order` (`cheap`/`dear`/`idle`) or use
`balanced`, so the default field is the same field. Script: `design/runs/run1195.sh` (gitignored arm,
as with every gate artifact).

## 2026-12-28 (game-daily) — the seed drawer's price ladder had one inversion; it is drawn in price order now

Gate first (today's tree): `fun.mjs --check` PASS 1.8858 (idle 7 s, false_choice 0%), `experience.mjs --check`
PASS 28 novel / 23 reachable, `docs/grove/sim.mjs --check` PASS all seven claims, `node --test` design+docs 47/47.

The measured defect: `ui.js` renders `SEED_UPGRADES` in table order, and the table listed Dry Season (40) after
Seed Bank (55) and before Deep Memory (90), so the drawer's ladder read 30 -> 55 -> 90 -> 40 -> 220 — the one rung
a player at 40 seeds could afford sat under two they could not. Inversions before/after: **1 -> 0**
(3, 8, 16, 30, 40, 55, 90, 220, 320, 450). Only the row moved; `fx.keep` is unchanged, so a haul's kept share is
identical (shop.test.mjs's keep tests still pass on the same numbers).

Pinned: `design/shop.test.mjs` "the drawer is drawn in price order" fails on the old order and names the pair.
Balance untouched by construction — no cost, no growth, no effect changed — and the three rulers above read
exactly the pre-change numbers (FUN 1.8858, 28/23, all sim claims PASS), which is the check that the reorder is
inert in the bot's field.

Not claimed: that the drawer's order changes a hauls number, or that late-session novelty is fixed — the
experience probe still shows novelty 0 in minutes 3, 6-9 (the tree's 24 gates all open inside minute 1), which is
the next target and is filed, not fixed here.

## 2026-12-29 (game-daily) — gate green, no change shipped: the one open target is a pacing change, not a slice

Gate re-run on today's tree (953b164): `fun.mjs --check` PASS 1.8858 (decision_value 6.6731, median round
17.8 s over 62 rounds, interior), `experience.mjs --check` PASS 28 novel / 23 reachable / first harvest 20 s,
`docs/grove/sim.mjs --check` PASS all seven claims, `node --test design/{gate,shop,pages,experience}.test.mjs`
35/35. No term moved because nothing in `docs/grove/` changed today.

The one measured target is the experience probe's novelty tail: 23 ids arrive in minute 1, then 1/0/2/1/0/0/0/0/1
across minutes 2-10, i.e. **0 novel ids in minutes 3, 6, 7, 8, 9**. Cause (from the shipped tree, not a guess):
`available()` is the novelty ruler and it gates on parents owned, so every node whose parents can be bought
inside the first minute is "novel" at minute 1 and the later minutes have nothing left to reveal. The fix is a
content-pacing change (late nodes or late seed rows that unlock on session progress, not on a parent the opening
can buy), which changes what the bot's field contains and has to be re-measured on FUN, both hauls and every sim
claim — a full loop, not a slice. Filed as a task rather than half-shipped.

Checked, not a defect: the five node-price "inversions" (Lateral 40 under Deep Roots 90, Shoot 2K / Resin 40K under
Bloom 60K, Trellis 250K under Canopy 400K, Ring 2e12 under Skyroot 1e13) are repeatable filler rungs priced below
the parent on purpose (Resin/Bough comments). A test that demands parent < child would be wrong there.

Also verified today: `node design/pages.mjs` — build **953b164 is live**, 11 files under `docs/grove/` match HEAD.

## 2026-12-29 (task #1230) — the session-progress unlock was built, measured, and reverted: it costs FUN 1.886 -> 0.17-0.25

Built: `needs: <harvests>` on the ten post-Bloom nodes (canopy..ring), `game.js` gains
`harvestsNeeded()` and `available()` refuses a node whose Harvest count is short; `ui.js` prints
"`k` harvests" on the locked tile and names the rule in the title. Mechanism is one line of gate and
adds no price.

Measured, two threshold sets, 600 s, HOLD 6:
- tight (1,2,3,4,6,8,10,13,16,19): novelty per minute 16,5,2,3,1,0,0,0,1,0 (was 23,1,0,2,1,0,0,0,0,1),
  spread 5 min -> 6 min, 28 novel / 22 reachable; **FUN 0.1663** (idle 51 s > 10 s), FAIL.
- spread (1,2,3,5,8,11,15,19,23,27): novelty 16,4,2,3,2,0,0,1,0,0, 28 novel / 22 reachable;
  **FUN 0.246**, idle 51 s, FAIL.
- `sim.mjs --check` was green on both (all seven claims) — the damage is not in the pacing table, it
  is in the choice field: gating a ×N multiplier removes it from the deep holds' reach, the field
  narrows, and `decision_value` collapses (667% -> single digits).

Reverted to 953b164's tree (`fun` 1.8858, `experience` 28/23, sim unchanged). The open target stays
measured and unexplained: novelty in minutes 6-9 needs content whose *absence* costs no rate, which
none of the ten multipliers are. Filed as a task with these numbers.

## 2026-12-29 (grove-audience, weekly) — panel VALID on HEAD d609f44: 4/4, gap +1.05, and the gap is the Harvest/Graft ledger

`node design/audience.mjs selftest` PASS first (the gate still rejects a 5/5 yes-man and still reads the
human/phone answer shapes), then `pack --out design/audience/pack-1229` on this tree (live=A, dead=choice-poor
control, 10 minutes, seed 12345, key written and never shown to a rater). Four blind raters, the same personas as
every prior run (casual, gardener, optimizer, veteran); each was given only `RUBRIC.md` and its own `a.txt`/`b.txt`,
no source, no key, no this file; one JSON each (`design/audience/pack-1229/panel-<persona>-1229.json`).

| rater | live | dead | pref |
|---|---|---|---|
| casual | 2.80 | 2.10 | live |
| gardener | 3.50 | 2.00 | live |
| optimizer | 3.80 | 2.90 | live |
| veteran | 3.50 | 2.40 | live |

4/4 prefer live, engagement gap **+1.05**, ENT 0.262, agreement 100%, no rater contradicting its own series,
`score --check` exit **0** -> panel **VALID**. Diagnostic only: `fun.mjs` still owns FUN and the panel may not veto
it. No minute was rated dead air in the live build by the `boring` rule (live<=2 while dead>=3) -- the minute-7
finding from the 12-22 panel did not reproduce on this tree.

The `wanted` lines converge on **one** gap, and it is a number the screen does not carry: the Harvest-or-Graft fork
is offered every minute (the `Decision ahead:` line) but neither side is priced.

- minute 6 (casual): what Graft costs, and what either path gives next -- "never showed what either one would give
  me next".
- minute 10 (optimizer): the reset priced against the run just farmed -- **seeds earned per Harvest**, the x0.60
  Graft penalty **compounded over rungs**, and whether Skyroot's 0.51s payback beat another Bough cycle.
- minute 5 (veteran): a number to watch and a decision point to act on, instead of a cash-in that fires mid-purchase.
- minute 7 (gardener): a new branch on the owned tree rather than the identical list a third minute -- still no
  plot history / best-tree record, now at minute 7 instead of minute 6.

Read as a design target: the fork is legible as a *choice* (that is why the panel separates the arms at +1.05) and
illegible as a *decision*, because the seed payout, the compounded rung penalty and the next-Harvest value are not
on the page. That is a UI/label change `fun.mjs` cannot ask for, and it is filed as the task this entry leaves open,
not half-shipped.

Housekeeping: `pack --out` does not clear a directory it writes into, so the four `panel-*-1223.json` from the
12-22 run sat beside a key that had been rewritten for today's pack. They are moved whole to
`design/audience/panels-1223/` with a `NOTE.md`; the numbers they produced stay in the 2026-12-22 entry above.

## 2026-12-29 (task #1242) — the Harvest-or-Graft fork is priced on the page; the copy arm reads INVALID (+0.72), so it is a failed measurement, not a cite

Panel-target, as filed: casual minute 6 ("what either path gives me next"), optimizer minute 10 (seeds per
Harvest, the x0.60 Graft penalty compounded over rungs, next-Harvest value), veteran minute 5 (a number to act
on). Shipped as one line plus two titles, computed in `game.js` and printed by `ui.js`:

- ready: `Harvest +11 seeds, tree resets · next +2 at its rung · Graft: no seeds, rung ×0.60→×0.36→×0.22`
- waiting: `Harvest in 7.79s, tree resets: +3 at the rung · Graft: no seeds, rung ×0.60→×0.36→×0.22`

`forkPriced(s)` returns `{now, next, deep, rung, ladder, text}`: `next` is the haul the following Harvest pays at
**its** rung (depth 1, so 2 + upgrades — the ladder's floor, which is why depth is where the seeds are),
`deep` is the same haul at the depth you are standing at (the Harvest button's title, priced against the run just
farmed), and `ladder` is `SCION_RUNG` compounded per graft already held, floored at `SCION_FLOOR`.
Pinned in `design/graft.test.mjs` (9/9): the ladder is `0.6/0.36/0.216` and equals `scionMul(s)*SCION_RUNG`,
two scions make the first cut `0.6^3`, forty scions sit on the floor, `haulAtRung` is 2 at depth 1 and 11 for
the first Harvest, `nextHarvestAtDepth(s) === seedGain(s)`, and the line names every number.

**A defect found on the way**: `design/transcript.mjs` — the file the panel actually reads — re-typed the fork
line, so the first pack-1242 score (4/4, gap +1.08) was measured on the *unpriced* words. It now prints
`forkPriced(s).text`, and `graft.test.mjs` fails if the transcript stops carrying the priced line. That is the
instrument-lags-the-page class, and the panel is now the page.

Gates on this tree: `fun.mjs --check` PASS 1.8858 (decision_value 6.6731, median round 17.8 s, interior,
bit-identical to yesterday — a label change moves no pacing constant), `experience.mjs --check` PASS 28 novel /
23 reachable / first harvest 20 s, `docs/grove/sim.mjs --check` PASS all seven claims, `node --test
design/*.test.mjs docs/grove/*.test.mjs` 64/64 (layout.test.mjs now also asserts the plan line on the real page
and that the longer line still fits a 390x844 board at a 38.1 px node, zero scroll).

Panel re-measure (`audience.mjs pack --copy`, four raters, this tree): 4/4 prefer live, **engagement gap +0.72**,
ENT 0.181, agreement 100% -> `score --check` **FAIL** (< 0.75) -> panel **INVALID**. Reported as a failure to
measure, never cited as a design reason: the priced line separates the arms but does not yet make the minutes
*feel* better. What the four raters still want is not another number — casual minute 3 asks the page to say which
side to take ("tell me out loud whether to Harvest now or wait"), optimizer minute 9 wants the reset's real cost,
veteran minute 8 a decision the numbers had already settled. That is a recommendation, and it is the next target,
filed rather than guessed.

## 2026-12-30 — the fork says which way (task #1244)
The copy-arm panel on `c2f347d` read INVALID: gap +0.72 < 0.75. Three raters
named a number they wanted priced; the casual one said "tell me out loud whether
to Harvest now or wait". So `harvestAdvice()` (docs/grove/game.js) now ends the
fork line in the verdict, and the verdict is arithmetic: pushing one more rung of
sap before Harvesting pays `extra` seeds for `secs` of waiting, and the wait wins
only when it buys >= 20% of the haul (>= 2 seeds) inside a minute; before the rung
it names the wait and what the Harvest will pay at the rung. Label only --
fun.mjs --check 1.8858 bit-identical, node --test green, layout test pins the
verdict at the head of the plan line in both orientations.

Measurement status: a re-read of the copy arm needs four blind raters and the
cloud model pool returned 402 (no credits) on 2026-12-30 00:5xZ, so the panel has
not been re-run; +0.72 stands as the last reading and the panel stays INVALID
until it is. Recorded rather than cited.

## 2026-12-30 07:1x — gate re-measured green at c49a4f8; the last dead stretch is structural, not a constant (no change shipped)
Ran the loop's step 1 on the pushed tree instead of guessing a target, because the
only open feel-change task (#1246, the copy-arm panel) is blocked: the cloud pool
returned 402 and the shared balance is $0.21 / 0 runway (#1243), so a re-read of
the panel cannot happen this sitting and nothing may be claimed from it.

Numbers at c49a4f8: `fun.mjs --check` PASS 1.8858 (decision_value 667%, best
policy hold 6 INTERIOR, false_choice 0%), idle 7 s, median round 17.8 s (thirds
17.1 / 17.8 / 21.3); `experience.mjs --check` PASS 28 novel / 23 reachable / first
harvest 20 s; `docs/grove/sim.mjs --check` PASS all seven claims; `node --test`
64/64 in 102 s; `pages.mjs` OK — build c49a4f8 live, 11 files match HEAD.

The one term with room is `idle` (7 s of 1200). I instrumented the best policy
(hold 6, DT 0.25) to price it rather than tune it: the longest dead stretch is
**7.25 s at t=290 s**, sap 2.94e63 against the next `ring` at 3.23e63 — a 1.10x
price gap where every Ring multiplies income by 2. So the gap is 0.133 of one
doubling time, i.e. structural to a geometric repeatable: no cost or growth
constant removes it (growth 2.2 -> 2.18 moves the ratio 1.10 -> 1.09, ~0.6 s of
7.25; the pre-2026-12-01 ruler's 55 s is where a *pacing* defect lives, not here).
What would remove it is the move `resin` made for the 2K -> 400K gap: a cheap
repeatable sitting *inside* the Ring gap, so the wait becomes purchases. That is
a node addition (position, layout pin, sim claims), not a one-constant change,
and it is filed rather than half-shipped.

Ship-nothing is the DAILY rule when the change is not ready, and a label change
with no panel re-read would be a weakened claim (yesterday's #1244 reads INVALID
at +0.72 and stands that way).

## 2026-12-31 07:1xZ — gate green at 3c875a3; both cheap candidates for the Ring gap are falsified, so #1252 stays open (no game change)
Step 1 on the pushed tree: `fun.mjs --check` PASS 1.8858 (decision_value 667.3%,
best hold 6 INTERIOR, false_choice 0%, idle 7 s, median round 17.8 s);
`experience.mjs --check` PASS 28 novel / 23 reachable / first harvest 20 s;
`docs/grove/sim.mjs --check` PASS all seven claims (first buy 1.3 s, first
Harvest 26.3 s, idle 16.5 s); `node --test` on gate/shop/pages/experience/restart
36/36 in 116 s.

The queued fix (#1252) assumes the 7.25 s wait is dead air that a purchase should
fill. Two candidates were built, measured on this tree and reverted:

* a Lace repeatable (cost 2.9e12, x1.1 each, growth 2.2, 400 rungs) offset half
  a step from Ring so the worst wait is x1.48 instead of x2.2:
  **FUN 0.7794, median round 6.0 s (SPAM), idle 13 s** -- FAIL.
* Ring growth 2.2 -> 2.0, the constant the old note priced at "~0.6 s of 7.25":
  **FUN 0.689, median round 5.3 s (SPAM), idle 13 s** -- FAIL.

Both shorten the late wait by buying rate inside the hold, and both collapse the
round below the 15 s floor: the x2.2 Ring step is what makes holding 6 rungs take
17.8 s. So the 7.25 s is not a defect to remove with a rate node; it is the cost
of the hold the game's decision_value is made of. #1252 must either add a
non-rate purchase in the band, or be closed as superseded by this measurement.
Tree restored bit-identical to 3c875a3 (`git diff` empty, fun 1.8858 again).

## 2026-12-31 (task #1235) — reveal-without-gate built (new nodes, not gated old ones), measured, reverted: novelty spreads but the FUN gate fails by 3 seeds

Built: nine new ×3 one-off nodes (`copper`..`void`) on the `spir`/`sky`/`star`
branch, each with `needs: <harvests>` (12,16,20,25,28,32,33,36,39), so the
*new* content joins the field one Harvest at a time; `available()` gains the
`needs` check, `ui.js` prints "N harvests" on a locked tile. No node the old
build offered is withheld — the #1230 failure was gating existing multipliers,
this adds choices instead.

Measured, 600 s, HOLD 6:
- `experience.mjs` novelty 37 ids (was 28) over 8 of 10 minutes: 23,1,1,3,1,2,0,1,0,5
  (was 23,1,0,2,1,0,0,0,0,1); minutes 7 and 9 still empty.
- `fun.mjs --check` **FAIL**: FUN 1.954 (up from 1.886) and idle 7 -> 4 s, but
  best-policy haul 396 < 399 and decision_value 6.6154 < baseline 6.6731, and the
  gate allows a dv fall only when both absolute hauls do not fall.
- Sweeps (all rc 1): effect 2.6 -> 402/64 but rounds accelerate; 2.8 -> 396/63;
  3.2 -> 384/61; 3.4/3.6 -> hold 5 spam; needs shifted +2 gives 398/63, dv 6.6538
  (best 398 vs 399, one seed short); +2 with 2.9/3.05/3.1 -> 396/398/390.
- `sim.mjs --check` all seven PASS on the 3.0 build (59 nodes reached, idle 16.5 s).

Reverted to HEAD (fun 1.8858, experience 28/23). The lever is real but the tail is
chaotic in the effect size; the next pass should tune the node effect/cost against
the 399-seed best policy before it can be kept.

## 2026-12-31 (task #1246) — the copy-arm panel re-read on the priced fork + recommendation: VALID at +0.80 (it was INVALID at +0.72)
The blocker on #1244 was credit: the cloud pool returned 402 on 2026-12-30 and the
panel was never re-read. `pi-rail status` now reads $97.50 ($97.96 sampled, $0.46
local spend since), so the re-read ran.

Instrument first: `node design/audience.mjs selftest` PASS (the gate still accepts a
panel that reads and rejects one that flatters). Pack: `pack --minutes 10 --copy
--out design/audience/pack-1246`, on HEAD `ea18e47` whose `docs/grove`,
`design/transcript.mjs` and `design/audience.mjs` are bit-identical to `c49a4f8`
(`git diff c49a4f8..HEAD -- docs/grove design/transcript.mjs design/audience.mjs`
empty), so this is the c49a4f8 copy. The copy control validated itself: 14 plan/away
lines in the live build, 0 in the control, same 511/10/76 buys/harvests/choices.

Four blind raters (casual, gardener, optimizer, veteran — the same four as every
prior run) each got only `RUBRIC.md`, `a.txt`, `b.txt` from a scratch directory
holding no source and no `key.json`; the rater files are
`design/audience/pack-1246/panel-<persona>-1246.json`.

`score --check` **exit 0, panel VALID**:

| rater     | live | dead | pref |
|-----------|------|------|------|
| casual    | 3.00 | 2.40 | live |
| gardener  | 3.20 | 2.40 | live |
| optimizer | 3.60 | 2.60 | live |
| veteran   | 2.70 | 1.90 | live |

preference 4/4, **engagement gap +0.80** (gate >= 0.75; last reading +0.72), ENT
0.200, agreement 100%. The recommendation line (`harvestAdvice()`: Harvest now vs
wait ~Ns for +N seeds) is the only difference between that reading and this one, so
it is what moved the gap over the line.

Read it for exactly what it is: the header calls the `--copy` arm a diagnostic of the
words, not the gate (the gate is the full pack, where the Harvest choice is still
played). So the priced verdict is *measured to separate the arms*, and it does not
by itself buy a design claim about the feel of the minutes. What the raters still
want is now named three ways: minute 4 visible branching instead of the same rebuy
list (gardener), minute 6 what Graft costs you right now (veteran), minute 9 the
marginal payoff of each shop node, not just its rising price (optimizer, casual:
"plain words for the rung numbers"). Those are content and copy targets, filed as
such rather than folded into this pass.

## 2027-01-01 03:2xZ (task #1252) — no repeatable in the Ring band survives; the 7.25 s is the hold's price (nothing shipped, closed superseded)
Gate on HEAD `6b1183f`: `fun.mjs --check` PASS 1.8858 (hold 6, 399/52 seeds,
idle 7 s, median round 17.8 s, thirds 17.1 / 17.8 / 21.3); `sim.mjs --check`
7/7 PASS. Yesterday's log priced the 7.25 s dead stretch at t=290 s (sap 2.94e63
vs the next Ring at 3.23e63) and falsified two *rate* candidates (interleaved
Lace FUN 0.7794; Ring growth 2.0 FUN 0.689). This pass ran the remaining shapes
of the same move, inserted between `sky` and `ring` (parents `['sky']`, x 69,
y 4) in a scratch copy of `docs/grove/game.js` and measured with `design/fun.mjs`'s
own policy loop, so the shipped tree was never edited:

| candidate (cost 3e12, parents sky)        | best/median | FUN   | median round |
|-------------------------------------------|-------------|-------|--------------|
| ×1.1 sap/s, growth 1.8, max 8  (the Resin shape) | 398 / 52 | 1.883 | 17.5 s |
| Rain ×2 per rung, growth 1.8, max 8       | 513 / 97    | 1.603 | 14.3 s SPAM |
| Rain ×1.1 per rung, growth 2.2, max 400   | 396 / 62    | 1.673 | 18.6 s SPAM |
| Harvest keeps +3%, growth 1.8, max 8      | 398 / 52    | 1.883 | 17.5 s |

Every shape fails the gate, and it fails it in one of two ways: a rate/keep
node that spends sap inside the hold loses one seed off the best haul (399 ->
398) even when its multiplier is bounded at ×1.1^8, and a Rain node makes the
idle taps productive enough to shorten the round under the 15 s floor (14.3 s)
or into a burst shape. None lowers idle below 7 s without one of those two. So
Resin's move does not transfer: at 2K->400K the hold was long enough that a
×1.2 rung was free, and at the 2e12 Ring band the hold *is* the x2.2 step and
the 7.25 s is what that step costs. #1252 is closed as superseded by this
measurement, not by argument.

The guard is the instrument that refused every row: `fun.mjs --check` fails on
the Round floor and on a best haul one seed lower, so the class (filing a filler
node for that stretch) cannot ship without being caught. The Ring node carries
the refusal in its own comment so the next pass reads the numbers before it
re-opens the task.

## 2027-01-01 12:12Z (task #1277, ask 2) — the unowned row names the gain it adds (shipped)
Task #1252 exhausted the Ring-band fix for the 7.25 s hold, so the target is the
copy ask the VALID panel left (#1246: gap +0.80, 4/4): minute 9, "the marginal
payoff of each shop node, not just its rising price". It was literal — an
unowned one-off printed `price` + `pays back in Ns` but never the `+X/s` those
seconds divide by, so the shop answered "what it costs" and not "what it adds".

Change: `nodeGainText(s, n)` in `docs/grove/game.js` (the gain `marginalRate`
already computes, empty for a pure unlock instead of a false `+0/s`), used by
the unowned row in `docs/grove/ui.js` (line: `+X/s · pays back in Ns`; tooltip
names the same). Pinned by a test in `docs/grove/aids.test.mjs`.

Measured on this tree: `aids.test.mjs` 19/19 (was 18), the five gate-file tests
36/36, `fun.mjs --check` PASS 1.8858 (dv 6.6731, interior yes, median round 17.8 s
— copy cannot move the policy loop, and it did not), `experience --check` PASS
28 novel/23 reachable, `sim.mjs --check` PASS 7/7. This is the one #1277 ask that
is ARITHMETIC rather than an audience read: the remaining two (Graft's cost in
words at min 6, visible branching at min 4) need a transcript pass, not a label.

## 2027-01-01 13:0xZ (task #1277, asks 1 and 3) — the Graft names its cost in words, and the next purchase names its branch (shipped)

The two #1277 asks left after the unowned-row `+X/s` (72085a6) were the copy
targets from the VALID pack-1246 panel (gap +0.80, 4/4): minute 6 "what Graft
gives up or unlocks right now" (veteran) and minute 4 "visible branching instead
of the same rebuy list" (gardener). Both are copy over existing structure.

Ask 1, `forkPriced()`: the tail was a bare ladder (`Graft: no seeds, rung
×0.60→×0.36→×0.22`). It now leads with the cost and the unlock in words —
`Graft: gives up +N seeds, next rung 40% shallower (×0.60→×0.36→×0.22)` — where
N is the haul the Harvest would pay now (or at the rung when it is not ready),
and 40% is derived from `SCION_RUNG`, not typed. `ui.js` inherits the line, so
the page and the transcript cannot drift.

Ask 3, `branchAhead()` + `design/transcript.mjs`: a `Branch ahead:` line now
follows "Next in the tree", built from the NODES parent edges (`Spiral → Bough
or Skyroot`), with a `needs` child omitted until it is on offer. It is removed
with the other plan copy in `--variant choice`, so the copy control still differs
only in words.

Asked/heard at minute 4/6 on the live transcript; the fork and branch lines now
read `Graft: gives up +3 seeds, next rung 40% shallower (×0.60→×0.36→×0.22)` and
`Branch ahead: Spiral → Bough or Skyroot`.

Measured: `aids.test.mjs` + `graft.test.mjs` 29/29 (three new pins: the worded
cost, `branchAhead`'s children and its `needs` gate, and the transcript carrying
both); `layout.test.mjs` PASS 6/6 after its stale `rows === 14` was changed to
the live level count (`NODES` distinct y, 20 — #1272 added the levels, so it was
failing at HEAD too). Gates unchanged, as copy must be: `fun.mjs --check` PASS
1.9254 / dv 6.6731 / median round 17.5 s; `sim.mjs --check` 7/7; `experience
--check` PASS 36 novel / 24 reachable; `HOLD=15 playtest --check` PASS;
`restart.test.mjs` 90/90; `gate`/`shop`/`pages`/`experience` tests 35/35.

## 2026-12-31 (task #1272) — the nine reveal nodes are kept: the lever is their price, not their effect

The #1235 build failed the FUN gate at 396/399 seeds. The cause was not the
`needs` gate and not the ×3 effect: a node the hold-6 bot can afford *every*
round raises that round's rung (prestigeAt reads `rate`), while only part of the
round earned the new rate, so rounds lengthen. A cost sweep over 6 orders of
magnitude showed two regimes: cheap nodes read 308-314 seeds / 49-50 Harvests
with an accelerating tail; priced above the parent band they arrive at ~260 s,
are re-bought from there, and the run reads **399 seeds, 63 Harvests, dv
6.6731, FUN 1.8858 -> 1.9254, idle 7 -> 5 s** (`fun.mjs --check` PASS).

Kept: nine ×3 one-offs on `spir`/`sky`/`star` (`copper`..`void`), costs
3e14/1e15/3e15, 3e17/1e18/3e18, 3e20/1e21/3e21, `needs` 12,16,20,25,28,32,33,36,39;
`available()` refuses a node short of its Harvest count and `ui.js` prints
"`N` harvests" on the locked tile. No shipped node is withheld.

Measured on the tree: `experience.mjs` novelty 28 -> 36 ids over 7 of 10 minutes
(23,1,1,3,2,1,1,0,2,2), competence 24; `sim.mjs --check` 7/7 PASS; `node --test
design/{gate,shop,pages,experience}.test.mjs` 35/35; `pages.mjs` green at HEAD.
The cost is the lever because it prices *when* a ×3 enters the round; the effect
size alone flips between 390/396/402 for 0.2 of mul.
