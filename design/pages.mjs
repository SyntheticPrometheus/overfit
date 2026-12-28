#!/usr/bin/env node
// Verify the live GitHub Pages site serves the tree that was pushed.
//
// The daily loop used to accept an HTTP 200 as proof the push was live. On
// 2026-12-16 the site returned 200 from a build 19 hours old: #981 and the
// audience week were committed but never deployed, so the page the owner
// opened was not the page that shipped (task #985). A 200 is evidence that
// *a* build exists, never that *this* build does.
//
// This checks the two things a 200 cannot: the newest Pages build's commit is
// HEAD, and every served file's sha256 equals the blob at HEAD. The build may
// be queued when the check starts, so --wait (default 300 s) polls the builds
// endpoint with backoff before calling it stale — remote state is the one
// thing polling is for.
//
// A push is not a build: on 2026-12-28 the push of c56e997 was answered by a
// build stamped 66e2062 (the previous commit), and the three pushes before it
// were never built at all, so "wait 5 min then FAIL" cost a whole session on a
// remote that answers to a nudge. --rebuild (default on) POSTs a Pages build
// once when the newest build is not HEAD, and only then waits.
//
//   node design/pages.mjs                 # check, rebuild if stale, wait 5 min
//   node design/pages.mjs --wait 0        # one shot (CI, after the build)
//   node design/pages.mjs --no-rebuild    # report only, never nudge Pages
//   node design/pages.mjs --repo O/R --site https://...
//
// Exit: 0 live == HEAD, 1 stale or mismatched, 2 cannot measure.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const REPO = 'SyntheticPrometheus/overfit';
export const SITE = 'https://syntheticprometheus.github.io/overfit';
// Pages publishes docs/ at the site root; GROVE lives one level down.
// Every file under docs/grove is served, so every one of them is compared:
// the checks only read the six the page loads, but a stale sim.mjs or
// strategy.mjs is the same lie to a reader who fetches it (2026-12-28).
export const SERVED = [
  'grove/index.html', 'grove/style.css', 'grove/ui.js', 'grove/game.js', 'grove/manifest.json', 'grove/icon.svg',
  'grove/README.md', 'grove/sim.mjs', 'grove/strategy.mjs', 'grove/aids.test.mjs', 'grove/layout.test.mjs',
];

const short = s => String(s || '').slice(0, 7);
const age = (created, now) => {
  const s = Math.max(0, (now - Date.parse(created)) / 1000);
  return s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${(s / 60).toFixed(0)} min` : `${(s / 3600).toFixed(1)} h`;
};

export function judge({ head, originMain, build, local, live, now = Date.now() }) {
  const problems = [];
  if (!head) problems.push('no HEAD commit');
  if (originMain !== head) problems.push(`HEAD ${short(head)} is not origin/main ${short(originMain)} — pull or push first`);
  if (!build || !build.commit) {
    problems.push('no Pages build found for this repo');
  } else if (build.commit !== head) {
    const when = build.created_at ? `, built ${age(build.created_at, now)} ago` : '';
    problems.push(`newest Pages build is ${short(build.commit)}${when}, not HEAD ${short(head)}`);
  } else if (build.status !== 'built') {
    problems.push(`Pages build for ${short(head)} is ${build.status}, not built`);
  }
  for (const f of SERVED) {
    if (!local[f]) { problems.push(`${f}: no blob at HEAD`); continue; }
    if (!live || !live[f]) { problems.push(`${f}: not fetched from the live site`); continue; }
    if (live[f] !== local[f]) problems.push(`${f}: live ${live[f].slice(0, 8)} != HEAD ${local[f].slice(0, 8)}`);
  }
  return { ok: problems.length === 0, problems };
}

function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { maxBuffer: 16 << 20, ...opts });
}

export function localBlobs() {
  const out = {};
  for (const f of SERVED) {
    try {
      out[f] = createHash('sha256').update(sh('git', ['show', `HEAD:docs/${f}`])).digest('hex');
    } catch { /* file absent at HEAD: judge reports it */ }
  }
  return out;
}

async function get(url) {
  const res = await fetch(url, { cache: 'no-cache', headers: { 'user-agent': 'overfit-pages-check' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function liveBlobs(site) {
  const out = {};
  for (const f of SERVED) {
    try { out[f] = createHash('sha256').update(await get(`${site}/${f}`)).digest('hex'); }
    catch (e) { out[f] = null; }
  }
  return out;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main(argv) {
  let repo = REPO, site = SITE, wait = 300, rebuild = true;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--repo') repo = argv[++i];
    else if (argv[i] === '--site') site = argv[++i].replace(/\/$/, '');
    else if (argv[i] === '--no-rebuild') rebuild = false;
    else if (argv[i] === '--wait') wait = Number(argv[++i]);
    else if (argv[i] === '-h' || argv[i] === '--help') { console.log(fs.readFileSync(new URL(import.meta.url)).toString().split('\n').slice(0, 18).join('\n')); return 0; }
    else { console.error(`pages: unknown argument ${argv[i]}`); return 2; }
  }
  const head = sh('git', ['rev-parse', 'HEAD']).toString().trim();
  let originMain = '';
  try { originMain = sh('git', ['rev-parse', 'origin/main']).toString().trim(); } catch { /* judge reports */ }
  const local = localBlobs();

  const deadline = Date.now() + wait * 1000;
  let delay = 5000, build;
  for (;;) {
    try {
      const builds = JSON.parse(sh('gh', ['api', `repos/${repo}/pages/builds`], { timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] }).toString());
      build = Array.isArray(builds) ? builds[0] : null;
    } catch (e) {
      console.error(`pages: cannot read builds for ${repo}: ${String(e.stderr || e.message).trim()}`);
      return 2;
    }
    const done = build && build.commit === head && build.status === 'built';
    const broke = build && build.commit === head && build.status === 'errored';
    if (done || broke || Date.now() >= deadline) break;
    if (!done && !broke && rebuild && wait > 0) {
      const stale = build ? `${short(build.commit)} (${age(build.created_at, Date.now())} old)` : 'none';
      console.log(`pages: newest build is ${stale}, not HEAD ${short(head)}; asking Pages to rebuild`);
      try { sh('gh', ['api', '-X', 'POST', `repos/${repo}/pages/builds`], { timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] }); }
      catch (e) { console.log(`pages: rebuild request refused — ${String(e.stderr || e.message).trim()}`); }
      rebuild = false;
      delay = 5000;
    } else if (build?.commit !== head && build?.status === 'built' && wait > 0) {
      console.log(`pages: newest build is ${short(build.commit)} (${age(build.created_at, Date.now())} old); waiting for ${short(head)}`);
    }
    await sleep(Math.min(delay, Math.max(0, deadline - Date.now())));
    delay = Math.min(delay * 1.5, 20000);
  }

  let live = await liveBlobs(site);
  let v = judge({ head, originMain, build, local, live });
  // A green build can still be behind the CDN for a few seconds. Re-fetch once
  // per file only while the build itself is right, never to excuse a stale build.
  if (!v.ok && build?.commit === head && build.status === 'built' && v.problems.every(p => p.includes('live '))) {
    const until = Date.now() + 60000;
    while (!v.ok && Date.now() < until) {
      await sleep(5000);
      live = await liveBlobs(site);
      v = judge({ head, originMain, build, local, live });
    }
  }

  if (v.ok) {
    console.log(`pages: OK — build ${short(build.commit)} is live, ${SERVED.length} files match HEAD (${short(head)})`);
    return 0;
  }
  for (const p of v.problems) console.log(`pages: FAIL — ${p}`);
  console.log(`pages: live site ${site}/ (HEAD ${short(head)}${build?.commit ? `, built ${short(build.commit)}` : ''})`);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2)).then(rc => process.exit(rc)).catch(e => { console.error(`pages: ${e.message}`); process.exit(2); });
}
