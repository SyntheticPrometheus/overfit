// OVERFIT's restart is the only control that keeps nothing, so it is the only
// one behind a confirmation. This drives the shipped page in headless Firefox
// and pins the three escapes that must keep the benchmark (cancel, Escape,
// backdrop), the confirm that must erase it, the 44 px dialog targets, and the
// phone parity GROVE already ships: a portrait manifest, a touch-action of
// manipulation, and a footer restart that is a thumb's size.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer as createNetServer, connect } from 'node:net';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.mjs': 'text/javascript' };

const http = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://x').pathname;
    const file = join(DIR, decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => http.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${http.address().port}`;

const freePort = await new Promise(r => {
  const s = createNetServer();
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); });
});
const profile = await mkdtemp(join(tmpdir(), 'overfit-restart-'));
const browser = spawn('firefox', ['--headless', '--no-remote', '--profile', profile,
  '--remote-debugging-port', String(freePort), 'about:blank'], { stdio: 'ignore' });

async function waitPort(port) {
  for (let i = 0; i < 200; i++) {
    if (await new Promise(r => {
      const s = connect(port, '127.0.0.1');
      s.once('connect', () => { s.destroy(); r(true); });
      s.once('error', () => r(false));
    })) return;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error(`firefox never listened on ${port}`);
}

function client(url) {
  const ws = new WebSocket(url);
  let id = 0; const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.reject(new Error(p.method + ': ' + JSON.stringify(m.error))) : p.resolve(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id; pending.set(i, { resolve, reject, method });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  return { ws, send, ready: new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }) };
}

// every step is one expression evaluated in the page; it returns a JSON string
const READY = `new Promise((r, j) => {
  let n = 0;
  const tick = () => {
    const ok = typeof W !== 'undefined' && document.querySelectorAll('#upgrades .buy').length === 7
      && document.getElementById('params').textContent !== '0 params';
    if (ok) return r(true);
    if (++n > 300) return j(new Error('page never booted: ' + document.getElementById('msg').textContent));
    setTimeout(tick, 100);
  };
  tick();
})`;

const STEP = `(async () => {
  const $ = id => document.getElementById(id);
  const snapOf = () => Array.from(snap());
  const out = { ok: [], bad: [] };
  const check = (name, cond, detail) => (cond ? out.ok : out.bad).push(name + (detail === undefined ? '' : '=' + detail));

  // phone parity: the manifest and icon the head links to actually exist
  const man = await fetch('manifest.json');
  const mj = await man.json();
  const icon = await fetch('icon.svg');
  const html = document.documentElement;
  check('manifest-200', man.status === 200, man.status);
  check('manifest-portrait', mj.orientation === 'portrait');
  check('manifest-standalone', mj.display === 'standalone');
  check('manifest-icon', (mj.icons || []).some(i => i.src === 'icon.svg'));
  check('icon-200', icon.status === 200, icon.status);
  check('head-manifest-link', !!document.querySelector('link[rel=manifest][href="manifest.json"]'));
  check('head-touch-icon', !!document.querySelector('link[rel=apple-touch-icon][href="icon.svg"]'));
  check('no-double-tap-zoom',
    getComputedStyle($('restart')).touchAction.includes('manipulation'),
    getComputedStyle($('restart')).touchAction);
  check('dvh-min-height', html.scrollHeight >= innerHeight - 1, html.scrollHeight + '/' + innerHeight);

  // the footer control is there and the dialog starts shut
  const restart = $('restart');
  const rb = restart.getBoundingClientRect();
  check('restart-visible', rb.width > 0 && rb.height >= 40, Math.round(rb.width) + 'x' + Math.round(rb.height));
  check('dialog-shut', $('confirm').hidden === true);

  // a state to lose: buy RAM (level 0 -> 1). Upgrades never decay, so this
  // marker stays put while the clock runs.
  W.g_buy(0);
  const marker = snapOf()[19];
  check('bought-marker', marker === 1, marker);

  // open: modal visible, focus on Keep playing, both targets 44 px, card in view
  restart.click();
  await new Promise(r => setTimeout(r, 60));
  const card = $('confirm').querySelector('.card').getBoundingClientRect();
  const bh = $('ccancel').getBoundingClientRect().height;
  const dh = $('cyes').getBoundingClientRect().height;
  check('opens', $('confirm').hidden === false);
  check('focus-keep-playing', document.activeElement && document.activeElement.id === 'ccancel', document.activeElement && document.activeElement.id);
  check('buttons-44', bh >= 44 && dh >= 44, Math.round(bh) + '/' + Math.round(dh));
  check('card-in-view', card.top >= 0 && card.left >= 0 && card.bottom <= innerHeight + .5 && card.right <= innerWidth + .5,
    Math.round(card.width) + 'x' + Math.round(card.height));

  // Escape keeps the benchmark
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await new Promise(r => setTimeout(r, 60));
  check('escape-shuts', $('confirm').hidden === true);
  check('escape-keeps', snapOf()[19] === 1, snapOf()[19]);

  // backdrop keeps the benchmark
  restart.click();
  await new Promise(r => setTimeout(r, 60));
  $('confirm').click();
  await new Promise(r => setTimeout(r, 60));
  check('backdrop-shuts', $('confirm').hidden === true);
  check('backdrop-keeps', snapOf()[19] === 1, snapOf()[19]);

  // Cancel keeps the benchmark, and returns focus to the control that opened it
  restart.focus();
  restart.click();
  await new Promise(r => setTimeout(r, 60));
  $('ccancel').click();
  await new Promise(r => setTimeout(r, 60));
  check('cancel-shuts', $('confirm').hidden === true);
  check('cancel-keeps', snapOf()[19] === 1, snapOf()[19]);
  check('focus-restored', document.activeElement && document.activeElement.id === 'restart', document.activeElement && document.activeElement.id);

  // Confirm erases: run 1, the opening 12 FLOPs, no upgrades, no record, slider home
  restart.click();
  await new Promise(r => setTimeout(r, 60));
  $('cyes').click();
  await new Promise(r => setTimeout(r, 120));
  const s = snapOf();
  check('confirm-shuts', $('confirm').hidden === true);
  check('fresh-round', s[0] === 1, s[0]);
  // the clock starts again at once, so 12 is the floor, not an exact value
  check('fresh-flops', s[6] >= 12 && s[6] < 14, s[6].toFixed(2));
  check('fresh-upgrades', s[19] === 0 && s[20] === 0 && s[21] === 0 && s[22] === 0, [s[19], s[20], s[21], s[22]].join(','));
  check('fresh-record', s[10] === 0 && s[11] === 0, s[10] + ':' + s[11]);
  check('fresh-lr', Math.abs(s[8] - 0.02) < 0.0015, s[8]);
  check('fresh-labels', $('run').textContent === '1' && $('archline').textContent === '1 hidden layer · 8 wide',
    $('run').textContent + '|' + $('archline').textContent);

  return JSON.stringify(out);
})()`;

let failed = false;
try {
  await waitPort(freePort);
  const c = client(`ws://127.0.0.1:${freePort}/session`);
  await c.ready;
  await c.send('session.new', { capabilities: {} });
  const { context } = await c.send('browsingContext.create', { type: 'tab' });

  for (const [width, height] of [[390, 844], [320, 568], [844, 390]]) {
    await c.send('browsingContext.setViewport', { context, viewport: { width, height } });
    await c.send('browsingContext.navigate', { context, url: `${base}/index.html`, wait: 'complete' });
    await c.send('script.evaluate', { expression: READY, target: { context }, awaitPromise: true, resultOwnership: 'none' });
    const out = await c.send('script.evaluate', { expression: STEP,
      target: { context }, awaitPromise: true, resultOwnership: 'none' });
    const m = JSON.parse(out.result.value);
    const ok = m.bad.length === 0 && m.ok.length >= 25;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${width}x${height} ${m.ok.length} checks pass` +
      (m.bad.length ? ` failed=[${m.bad.join('; ')}]` : ''));
    if (!ok) failed = true;

    if (width === 390) {
      // one frame of the dialog open, to look at
      await c.send('script.evaluate', { expression: `document.getElementById('restart').click()`,
        target: { context }, awaitPromise: false, resultOwnership: 'none' });
      await new Promise(r => setTimeout(r, 250));
      // Firefox's CDP serves screenshots under browsingContext, not Page
      const shot = await c.send('browsingContext.captureScreenshot', { context });
      await writeFile('/tmp/overfit-restart-phone.png', Buffer.from(shot.data, 'base64'));
    }
  }
  await c.send('session.end', {});
  c.ws.close();
} finally {
  browser.kill('SIGTERM');
  http.close();
  await rm(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
