# 07:00 — the daily GROVE improvement

Follow `design/PLAN.md` §"The daily loop", in order, and stop at the budget:

1. `cd ~/Projects/overfit && node design/fun.mjs --check && node docs/grove/sim.mjs --check && HOLD=15 node design/playtest.mjs --check`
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
6. Commit, push to `SyntheticPrometheus/overfit` (main), verify the live file hash
   with curl, then send the owner one text: what changed, the before/after
   number, the URL.

If the change is not ready, ship nothing and say so with the measurement — a
weakened claim is worse than a quiet day.
