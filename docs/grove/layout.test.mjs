// The board is a percentage canvas: a node at y% used to sit half a node
// above the top edge at y=4. This pins the real geometry in a real browser —
// no node may leave #tree, and every link endpoint must land on its node.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { createServer as createNetServer, connect } from 'node:net';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.mjs': 'text/javascript' };
const SEED = JSON.stringify({ s: { seeds: 7, harvests: 1, counts: { seed: 1 },
  unlocks: { harvest: true } }, at: Date.now() });

const http = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://x').pathname;
    if (pathname === '/seed') {
      // seeded from a page with no game code, so beforeunload cannot overwrite it
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(`<script>localStorage.setItem('grove.v1', ${JSON.stringify(SEED)});` +
        `location.replace('/index.html')</script>`);
      return;
    }
    const file = join(DIR, decodeURIComponent(pathname));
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
const profile = await mkdtemp(join(tmpdir(), 'grove-layout-'));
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
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id; pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  return { ws, send, ready: new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }) };
}

const MEASURE = `new Promise(r => setTimeout(() => {
  const tree = document.getElementById('tree').getBoundingClientRect();
  const svg = document.getElementById('links').getBoundingClientRect();
  const nodes = new Map([...document.querySelectorAll('.node')].map(n => [n.dataset.id, n.getBoundingClientRect()]));
  const bad = [];
  for (const [id, b] of nodes) {
    if (b.top < tree.top - .25 || b.left < tree.left - .25 ||
        b.bottom > tree.bottom + .25 || b.right > tree.right + .25) bad.push(id);
  }
  const centre = id => { const b = nodes.get(id); return [b.left + b.width / 2, b.top + b.height / 2]; };
  let lineErr = 0;
  for (const l of document.querySelectorAll('#links line')) {
    const pt = (x, y) => [svg.left + x / 100 * svg.width, svg.top + y / 100 * svg.height];
    const [x1, y1] = pt(+l.getAttribute('x1'), +l.getAttribute('y1'));
    const [x2, y2] = pt(+l.getAttribute('x2'), +l.getAttribute('y2'));
    const [ax, ay] = centre(l.dataset.from), [bx, by] = centre(l.dataset.to);
    lineErr = Math.max(lineErr, Math.hypot(x1 - ax, y1 - ay), Math.hypot(x2 - bx, y2 - by));
  }
  r(JSON.stringify({ shop: !document.getElementById('seedshop').hidden,
    tree: { h: +tree.height.toFixed(1), top: +tree.top.toFixed(1) },
    bad, lineErr: +lineErr.toFixed(3) }));
}, 600))`;

let failed = false;
try {
  await waitPort(freePort);
  const c = client(`ws://127.0.0.1:${freePort}/session`);
  await c.ready;
  await c.send('session.new', { capabilities: {} });
  const { context } = await c.send('browsingContext.create', { type: 'tab' });
  await c.send('browsingContext.navigate', { context, url: `${base}/seed`, wait: 'complete' });

  for (const [width, height] of [[390, 844], [844, 390]]) {
    await c.send('browsingContext.setViewport', { context, viewport: { width, height } });
    await c.send('browsingContext.navigate', { context, url: `${base}/index.html`, wait: 'complete' });
    const out = await c.send('script.evaluate', { expression: MEASURE,
      target: { context }, awaitPromise: true, resultOwnership: 'none' });
    const m = JSON.parse(out.result.value);
    const ok = m.shop && m.tree.h > 0 && m.bad.length === 0 && m.lineErr < .5;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${width}x${height} shop=${m.shop} tree h=${m.tree.h} ` +
      `top=${m.tree.top} clipped=[${m.bad}] lineErr=${m.lineErr}px`);
    if (!ok) failed = true;
  }
  await c.send('session.end', {});
  c.ws.close();
} finally {
  browser.kill('SIGTERM');
  http.close();
  await rm(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
