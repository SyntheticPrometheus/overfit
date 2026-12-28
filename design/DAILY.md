# 07:00 — the daily game improvement

Two legs. GROVE first (it is the one with the mature instrument); OVERFIT after
it, or instead of it if the day is short — one measured change to one game
beats two guesses across both.


Follow `design/PLAN.md` §"The daily loop", in order, and stop at the budget:

1. `cd ~/Projects/overfit && node design/fun.mjs --check && node design/experience.mjs --check && node --test design/gate.test.mjs design/shop.test.mjs design/pages.test.mjs design/experience.test.mjs && node docs/grove/sim.mjs --check && HOLD=15 node design/playtest.mjs --check && node design/restart.test.mjs`
2. Pick the worst term; write the hypothesis + the number it must move here in
   `design/log.md` (append a dated entry; one entry per day, newest last). A task
   that quotes a number was measured on the tree of its filing: re-run that
   number on today's tree first (`node design/fun.mjs --check`,
   `node docs/grove/sim.mjs --check`). If a later fix already moved it, the task
   is superseded by that fix, not stacked on top of it (task #523, 2026-11-29).
3. Research the failure class (cheap sources first: the repo's own measurements,
   then one web/api lookup; engines are bot-walled on this host).
4. Delegate a tester panel (three different strategies) + two debators. Require
   numbers. Fold with `pi-delegate verdict`.
4b. A change about feel also runs the audience panel (`design/audience/RUBRIC.md`,
   `node design/audience.mjs pack|score`). It is a diagnostic: report its gap and
   its `wanted` line, never let it veto a measured improvement. The panel's raters
   are AI; `node design/audience.mjs human` is the one person who is not, and
   a person who prefers the choice-poor control voids the panel's citation
   (`design/audience/RESULT-2026-11-25.md`, task #487).
5. Ship ONE change to `docs/grove/` (or `src/` for OVERFIT), re-run both checks,
   keep it only if the targeted term moved and no claim regressed. `fun.mjs`
   raises `fun-baseline.json` on a plain run that beats it, so the ratchet cannot
   go stale (it stood at 0.5971 while 0.7033 had shipped).
6. Commit, push to `SyntheticPrometheus/overfit` (main), then prove the push is
   what the site serves: `node design/pages.mjs` (asks Pages to rebuild once if
   the newest build is not HEAD, waits up to 5 min, then compares every file
   under `docs/grove/` with the blob at HEAD). A push is not a build: on
   2026-12-28 c56e997 was answered by a build stamped 66e2062 and three earlier
   pushes were never built at all, so the check now POSTs the build instead of
   spending a session on a FAIL. An HTTP 200 is still not the check — on
   2026-12-16 the site answered 200 from a build 19 h old and #981 was never
   live (task #985). If it fails,
   the change is not live: do not send a "shipped" text. Report the stale commit
   and its age, and file the bug with both. Only when it passes, send the owner
   one text: what changed, the before/after number, the URL.

If the change is not ready, ship nothing and say so with the measurement — a
weakened claim is worse than a quiet day.

## OVERFIT (the second leg)

Same rules, different instrument: `cd ~/Projects/overfit &&
cargo run --release --bin sim -- policies --check` (about a minute, 12 policies
x 8 rounds on the real engine). The worst term — `decision_value`,
`false_choice`, `dead`, or the wins floor — is the target. Ship to `src/` or
`docs/`, rebuild the wasm when the engine changed, re-run `sim policies --check`
and `cargo test --release`, then push. A baseline move is recorded only by a
plain (non-check) run on a shipped tree.
