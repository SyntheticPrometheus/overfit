//! Native measurement harness. Not shipped to the web.
//! `sim floors` -> is the floor table reachable with the capacity a player can
//! be expected to own by that round? `sim bot` -> does a plausible player
//! actually get through the rounds?
use overfit::engine::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    match a.get(1).map(|s| s.as_str()) {
        Some("floors") => floors(),
        Some("first") => first(),
        Some("ramp") => ramp(),

        Some("sens") => sens(),
        Some("cmp") => cmp(),
        Some("plan") => plan(),
        Some("policies") => policies(
            a.get(2).map(|s| s.as_str()) == Some("--check"),
            a.iter().any(|s| s == "--trace"),
        ),
        Some("trace") => trace(2, 8, 1, 2, 0.02),
        _ => bot(),
    }
}

fn ladder(round: u32) -> (usize, usize, u32) {
    // the shape a player plausibly owns by this round
    match round {
        1..=2 => (8, 1, 2),
        3..=4 => (16, 1, 2),
        5..=6 => (16, 2, 2),
        7..=9 => (32, 2, 2),
        10..=12 => (32, 3, 2),
        _ => (64, 3, 2),
    }
}

fn best(round: u32, w: usize, d: usize, opt: u32, batch: usize) -> (f64, f64) {
    let mut b = (f64::INFINITY, 0.0);
    for lr in [0.005f64, 0.01, 0.02, 0.03, 0.05, 0.08] {
        let l = measure(round, w, d, opt, lr, batch, DEADLINE);
        if l < b.0 {
            b = (l, lr);
        }
    }
    b
}

fn floors() {
    println!("round  ladder   best-loss  lr     floor     verdict");
    for round in 1..=20u32 {
        let (w, d, opt) = ladder(round);
        let (l, lr) = best(round, w, d, opt, 16);
        let f = floor_for(round);
        println!(
            "{round:5}  {w:2}x{d} o{opt}  {l:9.5}  {lr:.3}  {f:.5}  {}",
            if l < f { "WIN " } else { "LOSS" }
        );
    }
}

fn ramp() {
    println!("round |   8x1     16x1     16x2     32x2     32x3     64x3");
    for round in 1..=16u32 {
        print!("{round:5} |");
        for (w, d) in [(8, 1), (16, 1), (16, 2), (32, 2), (32, 3), (64, 3)] {
            let (l, _) = best(round, w, d, 2, 16);
            print!(" {l:8.4}");
        }
        println!();
    }
}

fn trace(round: u32, w: usize, d: usize, opt: u32, lr: f64) {
    let work = Workload::new(round);
    let truth = work.pixels();
    let mut rng = Rng::new(3);
    let mut arch = vec![2usize];
    for _ in 0..d { arch.push(w); }
    arch.push(3);
    let mut net = Net::new(arch, &mut rng);
    let ev = |net: &Net| {
        let mut buf = Vec::new();
        let mut l = 0.0;
        for j in 0..SIDE {
            for i in 0..SIDE {
                let (x, y) = pix_xy(i, j);
                let p = net.predict(&[x, y], &mut buf).to_vec();
                let o = (j * SIDE + i) * 3;
                for c in 0..3 {
                    let e = p[c] - truth[o + c];
                    l += e * e;
                }
            }
        }
        l / (N_PIX * 3) as f64
    };
    println!("round {round} {w}x{d} opt{opt} lr{lr} init {:.4}", ev(&net));
    for s in 0..DEADLINE {
        let mut bx = vec![];
        let mut by = vec![];
        for _ in 0..16 {
            let k = (rng.unit() * N_PIX as f64) as usize % N_PIX;
            let (x, y) = pix_xy(k % SIDE, k / SIDE);
            bx.push(x); bx.push(y);
            let o = k * 3;
            for c in 0..3 { by.push((truth[o + c] + NOISE * rng.gauss()).clamp(0.0, 1.0)); }
        }
        net.train_batch(&bx, &by, 2, 3, lr, opt);
        if s % 30 == 29 { println!("  step {:3}  eval {:.5}", s + 1, ev(&net)); }
    }
}

fn bot() {
    let plan: [&[usize]; 16] = [
        &[],
        &[U_RAM],
        &[U_OPT],
        &[U_OPT],
        &[U_VRAM],
        &[U_DEPTH],
        &[U_VRAM],
        &[U_DATA],
        &[U_DEPTH],
        &[U_VRAM],
        &[U_RAM],
        &[U_DATA],
        &[U_CORES],
        &[U_DATA],
        &[U_WARM],
        &[U_CORES],
    ];
    let mut g = Game::new();
    g.set_lr(0.03);
    println!("round  phase    loss    house   floor  compute  params  wins loss margin");
    for (i, buys) in plan.iter().enumerate() {
        for id in buys.iter() {
            g.buy(*id);
        }
        let start = g.round;
        while g.round == start && g.phase == PHASE_RACE {
            g.step_once();
        }
        let s = g.snapshot();
        println!(
            "{:5.0} {:5.0} {:8.5} {:8.5} {:7.5} {:8.1} {:7.0} {:5.0} {:4.0} {:6.1}%",
            s[0], s[1], s[3], s[4], s[5], s[6], s[9], s[10], s[11],
            100.0 * (s[4] - s[3]) / s[4]
        );
        let _ = i;
        g.next_round();
    }
    println!("diverged {} total flops earned {:.0}", g.diverged, g.earned_total);
}

/// Round 1 as the player first meets it: the claim has to be beatable, but not
/// by doing nothing -- otherwise the opening run teaches nothing. Prints what
/// the untouched starting model reaches across the slider, then what each
/// opening purchase buys at a fixed learning rate.
pub fn first() {
    println!("lr     loss     claim    verdict");
    for lr in [0.005f64, 0.01, 0.02, 0.03, 0.04, 0.05, 0.08] {
        let mut g = Game::new();
        g.set_lr(lr);
        while g.phase == PHASE_RACE {
            g.step_once();
        }
        let s = g.snapshot();
        println!(
            "{lr:.4} {:8.5} {:8.5}  {}",
            s[3],
            s[5],
            if s[3] < s[5] { "WIN " } else { "LOSS" }
        );
    }
    for lr in [0.02f64, 0.03] {
        println!("opening purchase at lr {lr:.2} (start {START_FLOPS:.0} FLOPs):");
        for id in [U_RAM, U_VRAM, U_DATA, U_OPT, U_CORES] {
            let mut g = Game::new();
            g.set_lr(lr);
            let bought = g.buy(id);
            while g.phase == PHASE_RACE {
                g.step_once();
            }
            let s = g.snapshot();
            println!("  buy {id} {bought}: loss {:.5} claim {:.5}", s[3], s[5]);
        }
    }
}

/// The purchase plan a plausible player follows, and what it reaches.
/// FLOOR is 1.30x what the plan reaches; recalibrate with `sim plan`.
pub fn plan() {
    let shapes = [(8usize, 1usize, 0u32), (8, 1, 1), (8, 1, 1), (8, 1, 2), (16, 1, 2), (16, 2, 2), (32, 2, 2), (32, 2, 2), (32, 3, 2), (64, 3, 2), (64, 3, 2), (64, 3, 2), (64, 3, 2), (64, 3, 2), (64, 3, 2), (64, 3, 2)];
    for (i, (w, d, opt)) in shapes.iter().enumerate() {
        let r = i as u32 + 1;
        let l = measure(r, *w, *d, *opt, 0.03, 16, DEADLINE);
        println!("{r:5}  {w:2}x{d} o{opt}  reach {l:.5}  floor {:.5}", floor_for(r));
    }
}

// ------------------------------------------------------------ the fun loop
//
// GROVE's loop scores *decisions* (design/fun.mjs). This is the same question
// for OVERFIT, measured on the real engine instead of a model of it: a policy
// is a buying order plus a learning rate, and a policy's value is what it
// earns in a fixed number of rounds. If every plausible player ends up at the
// same place, the choices are decoration; if the best policy is at the edge of
// its family, the game is a rule. Same three terms as fun.mjs:
//
//   decision_value = best / median - 1
//   false_choice   = share of policies within 5% of the best
//   dead           = median longest stretch (seconds) with nothing to buy
//   FUN            = ln(1+decision_value) x (1-false_choice) x 1/(1+dead/90)
//
// The dead term is the penalty fun.mjs uses, not the log10 bonus this file
// carried first: log10(dead+10)/2 *rose* with dead air, so a game where the shop
// ran out scored better than one that kept the player choosing (2026-12-14,
// task #937: 138 s of dead air scored 1.09x instead of 0.39x).
//
// Rounds defaults to the whole game (16). The instrument used to stop at 8 and
// compare that half against an 8-round baseline, which hid the fact that rounds
// 9-16 are where the shop runs dry.
// `sim policies --check` gates against design/overfit-baseline.json and fails if
// FUN falls, the best haul falls, or the median falls below 90% of baseline.

fn knob(name: &str, default: f64) -> f64 {
    std::env::var(name).ok().and_then(|s| s.parse().ok()).unwrap_or(default)
}

struct Pol {
    name: &'static str,
    lr: f64,
    order: &'static [usize],
    mode: u8, // 0 = priority order, 1 = cheapest, 2 = dearest, 3 = buy nothing
}

const BALANCED: &[usize] = &[U_OPT, U_RAM, U_VRAM, U_DEPTH, U_DATA, U_CORES, U_WARM];
const WIDTH: &[usize] = &[U_VRAM, U_OPT, U_RAM, U_DATA, U_DEPTH, U_CORES, U_WARM];
const DEPTH: &[usize] = &[U_DEPTH, U_VRAM, U_OPT, U_RAM, U_DATA, U_CORES, U_WARM];
const BATCH: &[usize] = &[U_RAM, U_OPT, U_VRAM, U_DATA, U_DEPTH, U_CORES, U_WARM];
const WARM: &[usize] = &[U_WARM, U_OPT, U_RAM, U_VRAM, U_DEPTH, U_DATA, U_CORES];
// The same five orders with the mixed-precision tier last: a priority order
// buys the first affordable entry, so a tail U_MIX is the thing a policy
// reaches for when nothing else is affordable -- the big-win dead stretch
// (task #1195). The shipped order has no U_MIX, and MIX_TAIL defaults off.
const BALANCED_M: &[usize] = &[U_OPT, U_RAM, U_VRAM, U_DEPTH, U_DATA, U_CORES, U_WARM, U_MIX];
const WIDTH_M: &[usize] = &[U_VRAM, U_OPT, U_RAM, U_DATA, U_DEPTH, U_CORES, U_WARM, U_MIX];
const DEPTH_M: &[usize] = &[U_DEPTH, U_VRAM, U_OPT, U_RAM, U_DATA, U_CORES, U_WARM, U_MIX];
const BATCH_M: &[usize] = &[U_RAM, U_OPT, U_VRAM, U_DATA, U_DEPTH, U_CORES, U_WARM, U_MIX];
const WARM_M: &[usize] = &[U_WARM, U_OPT, U_RAM, U_VRAM, U_DEPTH, U_DATA, U_CORES, U_MIX];
const NOBUY: &[usize] = &[];

fn pols() -> Vec<Pol> {
    // MIX_TAIL=1 appends the mixed-precision tier to every priority order. It
    // is a measurement knob, not a game change: the default keeps the shipped
    // orders, so the baseline instrument is untouched (task #1195).
    let tail = knob("MIX_TAIL", 0.0) > 0.0;
    let (balanced, width, depth, batch, warm) = if tail {
        (BALANCED_M, WIDTH_M, DEPTH_M, BATCH_M, WARM_M)
    } else {
        (BALANCED, WIDTH, DEPTH, BATCH, WARM)
    };
    let mut v = vec![
        Pol { name: "balanced", lr: 0.03, order: balanced, mode: 0 },
        Pol { name: "width", lr: 0.03, order: width, mode: 0 },
        Pol { name: "depth", lr: 0.03, order: depth, mode: 0 },
        Pol { name: "batch", lr: 0.03, order: batch, mode: 0 },
        Pol { name: "warm", lr: 0.03, order: warm, mode: 0 },
        Pol { name: "cheap", lr: 0.03, order: balanced, mode: 1 },
        Pol { name: "dear", lr: 0.03, order: balanced, mode: 2 },
        Pol { name: "idle", lr: 0.03, order: NOBUY, mode: 3 },
    ];
    for lr in [0.01f64, 0.02, 0.05, 0.08] {
        let name: &'static str = match lr {
            0.01 => "lr .01",
            0.02 => "lr .02",
            0.05 => "lr .05",
            _ => "lr .08",
        };
        v.push(Pol { name, lr, order: balanced, mode: 0 });
    }
    v
}

struct Out {
    wins: u32,
    removed: f64, // loss actually removed -- what the game pays for, not the per-step wage
    earned: f64,
    dead: f64, // longest stretch with nothing affordable, in seconds
    mix: u32,  // rungs of the mixed-precision tier bought by the end
    trace: Vec<Trace>,
}

/// One round as the policy actually played it: the loss it ended on, the claim
/// it had to beat, and whether the claim was reached.
struct Trace {
    round: u32,
    end: f64,
    floor: f64,
    won: bool,
}

fn play(p: &Pol, rounds: u32) -> Out {
    let mut g = Game::new();
    g.set_lr(p.lr);
    g.win_scale = knob("WIN_SCALE", 1.0);
    g.win_compound = knob("WIN_COMPOUND", 0.0);
    // Level-1 price of the mixed-precision tier. Default is the shipped
    // MIX_BASE; a lower price is the task-#1174 experiment.
    g.mix_base = knob("MIX_L1", MIX_BASE);
    let mut dead_steps = 0u32;
    let mut max_dead = 0u32;
    let mut removed = 0.0;
    let mut tr: Vec<Trace> = Vec::new();
    for _ in 0..rounds {
        let start_loss = g.loss;
        let this_round = g.round;
        let this_floor = g.house_loss(g.deadline);
        while g.phase == PHASE_RACE {
            let mut bought = false;
            match p.mode {
                3 => {}
                1 => {
                    let mut best: Option<(f64, usize)> = None;
                    for id in 0..U_MAX {
                        if !g.maxed(id) && g.compute >= g.cost(id) {
                            if best.map_or(true, |(c, _)| g.cost(id) < c) {
                                best = Some((g.cost(id), id));
                            }
                        }
                    }
                    if let Some((_, id)) = best {
                        bought = g.buy(id);
                    }
                }
                2 => {
                    let mut best: Option<(f64, usize)> = None;
                    for id in 0..U_MAX {
                        if !g.maxed(id) && g.compute >= g.cost(id) {
                            if best.map_or(true, |(c, _)| g.cost(id) > c) {
                                best = Some((g.cost(id), id));
                            }
                        }
                    }
                    if let Some((_, id)) = best {
                        bought = g.buy(id);
                    }
                }
                _ => {
                    for id in p.order {
                        if g.buy(*id) {
                            bought = true;
                            break;
                        }
                    }
                }
            }
            if bought {
                dead_steps = 0;
            } else {
                dead_steps += 1;
                max_dead = max_dead.max(dead_steps);
            }
            g.step_once();
        }
        removed += (start_loss - g.loss).max(0.0);
        tr.push(Trace { round: this_round, end: g.last_end, floor: this_floor, won: g.phase == PHASE_WIN });
        g.next_round();
    }
    Out { wins: g.wins, removed, earned: g.earned_total, dead: max_dead as f64 / STEPS_PER_SEC, mix: g.levels[U_MIX], trace: tr }
}

fn median(mut v: Vec<f64>) -> f64 {
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let n = v.len();
    if n % 2 == 1 { v[n / 2] } else { (v[n / 2 - 1] + v[n / 2]) / 2.0 }
}

/// The score's two judgement terms, extracted so a test can pin their signs.
/// The dead factor is the same 1/(1+dead/90) as design/fun.mjs.
fn fun_score(decision_value: f64, false_choice: f64, dead: f64) -> f64 {
    (1.0 + decision_value).ln() * (1.0 - false_choice) * (1.0 / (1.0 + dead / 90.0))
}

/// A contested round has both winners and losers: the claim separates the
/// policies. All-win is decoration, no-win is unreachable dead air.
fn is_contested(wins: usize, policies: usize) -> bool {
    wins > 0 && wins < policies
}

fn baseline(key: &str) -> Option<f64> {
    let s = std::fs::read_to_string("design/overfit-baseline.json").ok()?;
    let at = s.find(&format!("\"{key}\""))?;
    let rest = &s[at + key.len() + 2..];
    let start = rest.find(|c: char| c == '-' || c.is_ascii_digit())?;
    let tail = &rest[start..];
    let end = tail.find(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-' || c == 'e' || c == '+')).unwrap_or(tail.len());
    tail[..end].parse().ok()
}

pub fn policies(check: bool, show_trace: bool) {
    // The game is 16 rounds; the instrument measures all of it unless asked
    // otherwise. A baseline records the round count it was measured at, so a
    // half-run is refused rather than silently compared (task #937).
    let rounds = std::env::var("ROUNDS").ok().and_then(|s| s.parse().ok()).unwrap_or(16u32);
    let mut ps = pols();
    // A named subset, so a two-policy probe of one knob (does anything buy
    // this rung?) costs seconds instead of the whole 12-policy field.
    if let Ok(want) = std::env::var("POLS") {
        let keep: Vec<&str> = want.split(',').map(|s| s.trim()).collect();
        ps.retain(|p| keep.contains(&p.name));
    }
    let handles: Vec<_> = ps
        .iter()
        .map(|p| {
            let name = p.name;
            let lr = p.lr;
            let order = p.order;
            let mode = p.mode;
            std::thread::spawn(move || {
                let pol = Pol { name, lr, order, mode };
                (name, play(&pol, rounds))
            })
        })
        .collect();
    let mut outs: Vec<(&'static str, Out)> = handles.into_iter().map(|h| h.join().unwrap()).collect();
    // Score = the loss the player actually removed, which is what the game pays
    // for. Wins are reported and gated separately: they saturate, so scoring them
    // first would make every policy tie. The per-step wage (BASE_GAIN) is left out
    // on purpose -- it is nearly constant and would dilute the term being tested.
    let score = |o: &Out| o.removed;
    outs.sort_by(|a, b| score(&b.1).partial_cmp(&score(&a.1)).unwrap());
    println!("rounds {rounds}   policy       wins   removed   earned   dead   mix");
    for (name, o) in &outs {
        println!("  {name:<10} {:4} {:9.3} {:8.1} {:6.1}s   {}", o.wins, o.removed, o.earned, o.dead, o.mix);
    }
    let best = score(&outs[0].1);
    let med = median(outs.iter().map(|(_, o)| score(o)).collect());
    let near = outs.iter().filter(|(_, o)| score(o) >= 0.95 * best).count();
    let false_choice = near as f64 / outs.len() as f64;
    let dead = median(outs.iter().map(|(_, o)| o.dead).collect());
    let dv = best / med - 1.0;
    let fun = fun_score(dv, false_choice, dead);
    let best_wins = outs[0].1.wins as f64;
    let med_wins = median(outs.iter().map(|(_, o)| o.wins as f64).collect());
    // A contested round separates the policies: at least one reaches the claim
    // and at least one does not. A claim every buyer clears makes the shop
    // decorative, and a claim nobody reaches is dead air -- neither is a
    // decision, so neither counts. The old `w * 2 <= policies` rule counted the
    // unreachable round and missed one where 7 of 12 policies won (task #937).
    let contested = (0..rounds as usize)
        .filter(|r| {
            let w = outs.iter().filter(|(_, o)| o.trace.get(*r).map_or(false, |t| t.won)).count();
            is_contested(w, outs.len())
        })
        .count();
    println!("best {} {:.1}  median {:.1}  wins best {} median {}", outs[0].0, best, med, best_wins, med_wins);
    println!("decision_value {dv:.4}  false_choice {false_choice:.4}  dead {dead:.1}s  contested {contested}/{rounds}  FUN {fun:.7}");
    if show_trace {
        print_trace(&outs, rounds);
    }
    if !check {
        return;
    }
    match (baseline("fun"), baseline("best_wins"), baseline("median_wins"), baseline("contested")) {
        (Some(bf), Some(bw), Some(bm), Some(bc)) => {
            let mut fails = Vec::new();
            // A player run and a half-game run are different instruments; the
            // baseline says which one it measured (task #937).
            if baseline("rounds").map_or(true, |br| br != rounds as f64) {
                println!("FAIL rounds {rounds} != baseline rounds {}: re-record it",
                    baseline("rounds").map_or(-1.0, |r| r));
                std::process::exit(2);
            }
            if fun < bf - 5e-4 { fails.push(format!("FUN {fun:.7} < baseline {bf:.7}")); }
            if best_wins < bw { fails.push(format!("best wins {best_wins:.0} < baseline {bw:.0}")); }
            if med_wins < 0.9 * bm { fails.push(format!("median wins {med_wins:.0} < 90% of baseline {bm:.0}")); }
            if (contested as f64) < bc { fails.push(format!("contested rounds {contested} < baseline {bc:.0}")); }
            if fails.is_empty() {
                println!("PASS FUN {fun:.7} >= {bf:.7}, contested {contested} >= {bc:.0}");
            } else {
                for f in fails { println!("FAIL {f}"); }
                std::process::exit(1);
            }
        }
        _ => {
            println!("no baseline: record design/overfit-baseline.json with \"rounds\": {rounds}, \"fun\": {fun:.7}, \"best_wins\": {best_wins:.0}, \"median_wins\": {med_wins:.0}, \"contested\": {contested}");
            std::process::exit(2);
        }
    }
}

pub fn sens() {
    println!("round arch opt   lr     loss");
    for round in [1u32, 3, 5, 8, 11, 14] {
        for (w, d) in [(8usize, 1usize), (16, 2), (32, 2)] {
            for opt in 0..=2u32 {
                for lr in [0.01f64, 0.02, 0.03, 0.05] {
                    println!("{round:5} {w:2}x{d} {opt:3} {lr:5.2} {:9.5}", measure(round, w, d, opt, lr, 16, DEADLINE));
                }
            }
        }
    }
}

pub fn cmp() {
    let mut g = Game::new();
    g.set_lr(0.03);
    for id in [U_RAM, U_OPT, U_RAM, U_OPT] { g.buy(id); }
    // fast-forward to round 3 the same way the bot does
    while g.phase == PHASE_RACE { g.step_once(); }
    g.next_round();
    while g.phase == PHASE_RACE { g.step_once(); }
    g.next_round();
    println!("round {} arch {:?} lr {} batch {} opt {}", g.round, g.arch(), g.lr, g.batch(), g.opt());
    let mut s = 0;
    while g.phase == PHASE_RACE {
        g.step_once();
        s += 1;
        if s % 60 == 0 { println!("  game step {s} loss {:.5}", g.loss); }
    }
    println!("game end {:.5}", g.loss);
    for b in [8usize, 16, 32, 64] {
        println!("measure batch {b}: {:.5}", measure(3, 8, 1, 2, 0.03, b, DEADLINE));
    }
}

/// Per-round reach of every policy against the claim it actually faced. This is
/// the data FLOOR has to be set from: a claim that no two buying orders straddle
/// cannot separate them, however the round is paid (`design/log.md` 2026-12-02).
fn print_trace(outs: &[(&'static str, Out)], rounds: u32) {
    println!("\n== trace: end-of-round loss / claim faced (W|L), margin % = (claim-end)/claim");
    for (name, o) in outs {
        print!("  {name:<10}");
        for t in &o.trace {
            let m = 100.0 * (t.floor - t.end) / t.floor;
            print!(" {:.4}/{:.4}{} {:+5.1}% |", t.end, t.floor, if t.won { "W" } else { "L" }, m);
        }
        println!();
    }
    println!("\n== per round: best / median / worst end loss across policies, claim, wins");
    println!("round  best      median    worst     claim     wins  largest gap (low..high -> mid)");
    for r in 0..rounds as usize {
        let mut ends: Vec<(f64, &str, bool)> = outs
            .iter()
            .filter_map(|(n, o)| o.trace.get(r).map(|t| (t.end, *n, t.won)))
            .collect();
        ends.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
        if ends.is_empty() {
            continue;
        }
        let med = median(ends.iter().map(|e| e.0).collect());
        let claim = outs[0].1.trace[r].floor;
        let wins = ends.iter().filter(|e| e.2).count();
        // the widest ratio gap between adjacent reaches is where a claim can sit
        // and still separate one buying order from another in this round
        let mut gi = 0usize;
        let mut gap = 0.0;
        for i in 1..ends.len() {
            let ratio = if ends[i - 1].0 > 0.0 { ends[i].0 / ends[i - 1].0 } else { 0.0 };
            if ratio > gap {
                gap = ratio;
                gi = i;
            }
        }
        let mid = (ends[gi - 1].0 * ends[gi].0).sqrt();
        println!(
            "{:5}  {:.5}  {:.5}  {:.5}  {:.5}  {:2}/{:<2}  {:.5}..{:.5} ratio {:.2}x -> {:.5}  [{} | {}]",
            r + 1,
            ends[0].0,
            med,
            ends[ends.len() - 1].0,
            claim,
            wins,
            ends.len(),
            ends[gi - 1].0,
            ends[gi].0,
            gap,
            mid,
            ends[..gi].iter().map(|e| e.1).collect::<Vec<_>>().join(","),
            ends[gi..].iter().map(|e| e.1).collect::<Vec<_>>().join(","),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Dead air is a penalty. The log10 term this replaced rose with it.
    #[test]
    fn dead_air_costs_score() {
        assert!(fun_score(0.1, 0.1, 140.0) < fun_score(0.1, 0.1, 17.0));
    }

    /// The dead factor is fun.mjs's ruler: 90 s halves the score.
    #[test]
    fn dead_factor_matches_fun_mjs() {
        let f = fun_score(std::f64::consts::E - 1.0, 0.0, 90.0);
        assert!((f - 0.5).abs() < 1e-12, "dead 90 s must halve the score, got {f}");
    }

    /// A contested round needs both sides; the old half rule got both ends wrong.
    /// The `MIX_TAIL` arm differs from the shipped field by one element, so it
    /// cannot move the baseline instrument any other way (task #1195).
    #[test]
    fn mix_tail_only_appends_the_tier() {
        for (base, tail) in [
            (BALANCED, BALANCED_M), (WIDTH, WIDTH_M), (DEPTH, DEPTH_M),
            (BATCH, BATCH_M), (WARM, WARM_M),
        ] {
            assert!(!base.contains(&U_MIX), "a shipped order that buys the tier breaks the baseline");
            assert_eq!(&tail[..base.len()], base, "the tail arm must keep the shipped prefix");
            assert_eq!(tail[base.len()], U_MIX, "the tail element is the tier");
            assert_eq!(tail.len(), base.len() + 1);
        }
    }

    #[test]
    fn contested_needs_both_sides() {
        assert!(!is_contested(0, 12), "a claim nobody reaches is dead air");
        assert!(!is_contested(12, 12), "a claim everyone clears is decoration");
        assert!(is_contested(7, 12), "7 of 12 won: the old rule missed it");
        assert!(is_contested(6, 12));
    }
}
