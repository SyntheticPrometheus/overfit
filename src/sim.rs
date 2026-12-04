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
//   FUN            = ln(1+decision_value) x (1-false_choice) x log10(dead+10)/2
//
// `sim policies --check` gates against design/overfit-baseline.json and fails if
// FUN falls, the best haul falls, or the median falls below 90% of baseline.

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
const NOBUY: &[usize] = &[];

fn pols() -> Vec<Pol> {
    let mut v = vec![
        Pol { name: "balanced", lr: 0.03, order: BALANCED, mode: 0 },
        Pol { name: "width", lr: 0.03, order: WIDTH, mode: 0 },
        Pol { name: "depth", lr: 0.03, order: DEPTH, mode: 0 },
        Pol { name: "batch", lr: 0.03, order: BATCH, mode: 0 },
        Pol { name: "warm", lr: 0.03, order: WARM, mode: 0 },
        Pol { name: "cheap", lr: 0.03, order: BALANCED, mode: 1 },
        Pol { name: "dear", lr: 0.03, order: BALANCED, mode: 2 },
        Pol { name: "idle", lr: 0.03, order: NOBUY, mode: 3 },
    ];
    for lr in [0.01f64, 0.02, 0.05, 0.08] {
        let name: &'static str = match lr {
            0.01 => "lr .01",
            0.02 => "lr .02",
            0.05 => "lr .05",
            _ => "lr .08",
        };
        v.push(Pol { name, lr, order: BALANCED, mode: 0 });
    }
    v
}

struct Out {
    wins: u32,
    removed: f64, // loss actually removed -- what the game pays for, not the per-step wage
    earned: f64,
    dead: f64, // longest stretch with nothing affordable, in seconds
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
    Out { wins: g.wins, removed, earned: g.earned_total, dead: max_dead as f64 / STEPS_PER_SEC, trace: tr }
}

fn median(mut v: Vec<f64>) -> f64 {
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let n = v.len();
    if n % 2 == 1 { v[n / 2] } else { (v[n / 2 - 1] + v[n / 2]) / 2.0 }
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
    let rounds = std::env::var("ROUNDS").ok().and_then(|s| s.parse().ok()).unwrap_or(8u32);
    let ps = pols();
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
    println!("rounds {rounds}   policy       wins   removed   earned   dead");
    for (name, o) in &outs {
        println!("  {name:<10} {:4} {:9.3} {:8.1} {:6.1}s", o.wins, o.removed, o.earned, o.dead);
    }
    let best = score(&outs[0].1);
    let med = median(outs.iter().map(|(_, o)| score(o)).collect());
    let near = outs.iter().filter(|(_, o)| score(o) >= 0.95 * best).count();
    let false_choice = near as f64 / outs.len() as f64;
    let dead = median(outs.iter().map(|(_, o)| o.dead).collect());
    let dv = best / med - 1.0;
    let fun = (1.0 + dv).ln() * (1.0 - false_choice) * (dead + 10.0).log10() / 2.0;
    let best_wins = outs[0].1.wins as f64;
    let med_wins = median(outs.iter().map(|(_, o)| o.wins as f64).collect());
    // A contested round is one at most half the policies win: the claim falls
    // between the orders that get there and the ones that do not. A claim every
    // buyer clears makes the shop decorative however good the score looks.
    let contested = (0..rounds as usize)
        .filter(|r| {
            let w = outs.iter().filter(|(_, o)| o.trace.get(*r).map_or(false, |t| t.won)).count();
            w * 2 <= outs.len()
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
            println!("no baseline: record design/overfit-baseline.json with \"fun\": {fun:.7}, \"best_wins\": {best_wins:.0}, \"median_wins\": {med_wins:.0}, \"contested\": {contested}");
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
