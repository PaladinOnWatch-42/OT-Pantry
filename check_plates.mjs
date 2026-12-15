// Browser check for make_plates.py --check. Reads a job as JSON on stdin, serves the 404-only
// site with the real Content-Security-Policy, taps every target, and prints JSON on stdout.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = await import('playwright')); }

const job = JSON.parse(fs.readFileSync(0, 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.png': 'image/png', '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2', '.css': 'text/css' };

// The real Pages Functions run here against a stub KV, so the check exercises the shipped code.
const { pathToFileURL } = await import('node:url');
const fnH = await import(pathToFileURL(path.join(job.here, 'arcana_function.js')).href);
const fnP = await import(pathToFileURL(path.join(job.here, 'arcana_plate.js')).href);
const env = {
  AR_K: job.ar_k, AR_V: job.ar_v,
  REWARD: { async get(k, t) {
    if (k === 'b') { const b = fs.readFileSync(job.bin); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
    if (k === 'p') return JSON.parse(fs.readFileSync(job.table, 'utf8'));
    return null;
  } },
};
const calls = { p: [] };

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && (req.url === '/api/h' || req.url === '/api/p')) {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', async () => {
      const f = req.url === '/api/h' ? fnH : fnP;
      const r = await f.onRequestPost({ request: new Request('http://x' + req.url, { method: 'POST', body: Buffer.concat(chunks) }), env });
      const h = {};
      r.headers.forEach((v, k) => { h[k] = v; });
      const body = Buffer.from(await r.arrayBuffer());
      if (req.url === '/api/p') calls.p.push(body.length);
      res.writeHead(r.status, h);
      res.end(body);
    });
    return;
  }
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(job.site, p);
  const headers = { 'Content-Security-Policy': job.csp };
  if (file.startsWith(job.site) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    res.writeHead(200, { ...headers, 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } else {
    res.writeHead(404, { ...headers, 'Content-Type': TYPES['.html'] });
    fs.createReadStream(path.join(job.site, '404.html')).pipe(res);
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const errors = [];
const out = { shots: {}, errors, behaviour: {} };

async function newPage(viewport, sceneIndex) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  if (sceneIndex !== undefined) {
    await ctx.addInitScript(i => {
      const r = Math.random; let n = 0;
      Math.random = () => (n++ === 0 ? (i + 0.5) / 16 : r());
    }, sceneIndex);
  }
  const page = await ctx.newPage();
  page.on('console', m => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400 && !r.request().isNavigationRequest()) errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  page.on('requestfailed', r => errors.push(`failed ${new URL(r.url()).pathname}`));
  page.on('pageerror', e => errors.push(String(e)));
  return { ctx, page };
}

async function shoot(page) {
  try {
    await page.waitForSelector('dialog.pl[open]', { timeout: 5000 });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    return (await page.locator('dialog.pl .pl-c').screenshot()).toString('base64');
  } catch { return null; }
}

// Phone scenes: one load per scene, tap the centre of its plate.
for (let i = 0; i < job.scenes.length; i++) {
  const key = job.scenes[i];
  const { ctx, page } = await newPage({ width: 390, height: 844 }, job.pickOrder.indexOf(key));
  await page.goto(`${base}/no-such-page-${i}/`);
  await page.waitForLoadState('networkidle');
  const b = job.sceneBoxes[key];
  const pt = await page.evaluate(([key, b]) => {
    const g = document.querySelector(`.nf-scene[data-scene="${key}"] img`);
    const r = g.getBoundingClientRect(); let w = r.width, h = r.height;
    const a = g.naturalWidth / g.naturalHeight; if (w / h > a) w = h * a; else h = w / a;
    const x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2;
    return [x + (b[0] + b[2] / 2) / 100 * w, y + (b[1] + b[3] / 2) / 100 * h];
  }, [key, b]);
  await page.mouse.click(pt[0], pt[1]);
  out.shots['s:' + key] = await shoot(page);
  if (i === 13) out.scene_png = (await page.screenshot()).toString('base64');
  await ctx.close();
}

// Banner: one wide load, click each flashlight in turn.
{
  const { ctx, page } = await newPage({ width: 1600, height: 900 });
  await page.goto(`${base}/no-such-page/`);
  await page.waitForLoadState('networkidle');
  for (const [name, b] of job.lights) {
    const pt = await page.evaluate(b => {
      const r = document.querySelector('.nf-stage').getBoundingClientRect();
      return [r.left + (b[0] + b[2] / 2) / 100 * r.width, r.top + (b[1] + b[3] / 2) / 100 * r.height];
    }, b);
    await page.mouse.click(pt[0], pt[1]);
    out.shots['b:' + name] = await shoot(page);
    if (name === 'unit') out.banner_png = (await page.screenshot()).toString('base64');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
  await ctx.close();
}

// Behaviour: misses show nothing, a quick double tap leaves the plate up, Esc and the button close it,
// and a reopened plate needs no new request.
{
  calls.p.length = 0;
  const key = job.scenes[3];
  const { ctx, page } = await newPage({ width: 390, height: 844 }, job.pickOrder.indexOf(key));
  await page.goto(`${base}/no-such-page-b/`);
  await page.waitForLoadState('networkidle');
  const at = (b, fx, fy) => page.evaluate(([key, b, fx, fy]) => {
    const g = document.querySelector(`.nf-scene[data-scene="${key}"] img`);
    const r = g.getBoundingClientRect(); let w = r.width, h = r.height;
    const a = g.naturalWidth / g.naturalHeight; if (w / h > a) w = h * a; else h = w / a;
    const x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2;
    return [x + (b[0] + b[2] * fx) / 100 * w, y + (b[1] + b[3] * fy) / 100 * h];
  }, [key, b, fx, fy]);
  const b = job.sceneBoxes[key];
  const open = () => page.evaluate(() => !!document.querySelector('dialog.pl[open]'));
  const miss = await at([2, 2, 0, 0], 0, 0);
  await page.mouse.click(miss[0], miss[1]);
  await page.waitForTimeout(600);
  out.behaviour['a tap off every plate shows nothing'] = !(await open());
  const near = await at([b[0] - 6, b[1], 0, 0], 0, 0);
  await page.mouse.click(near[0], near[1]);
  await page.waitForTimeout(600);
  out.behaviour['a tap just outside a plate shows nothing'] = !(await open());
  const pt = await at(b, 0.5, 0.5);
  await page.mouse.click(pt[0], pt[1]);
  await page.mouse.click(pt[0], pt[1]);
  await page.mouse.click(pt[0], pt[1]);
  await page.waitForSelector('dialog.pl[open]', { timeout: 5000 });
  await page.mouse.click(5, 5);
  await page.waitForTimeout(100);
  out.behaviour['a backdrop tap straight after opening does not close it'] = await open();
  out.behaviour['three quick taps open one plate and leave it up'] = (await page.locator('dialog.pl').count()) === 1;
  await page.waitForTimeout(700);
  await page.mouse.click(5, 5);
  await page.waitForTimeout(200);
  out.behaviour['a later backdrop tap closes it'] = !(await open());
  const before = calls.p.length;
  await page.mouse.click(pt[0], pt[1]);
  await page.waitForTimeout(400);
  out.behaviour['a found plate reopens without a request'] = (await open()) && calls.p.length === before;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  out.behaviour['Esc closes it'] = !(await open());
  await page.mouse.click(pt[0], pt[1]);
  await page.waitForTimeout(700);
  await page.locator('.pl-x').click();
  await page.waitForTimeout(150);
  out.behaviour['the close button closes it'] = !(await open());
  const sizes = new Set(calls.p.slice(0, 2));
  out.behaviour['a miss and an off-target tap get the same 2-byte answer'] = sizes.size === 1 && [...sizes][0] === 2;
  await ctx.close();
}

// Reward: the answer unlocks it; a near miss stays an ordinary 404.
{
  const { ctx, page } = await newPage({ width: 1400, height: 900 });
  await page.goto(`${base}/${job.answer}/`);
  try {
    await page.waitForSelector('.rw', { timeout: 60000 });
    await page.waitForFunction(() => [...document.querySelectorAll('img[data-f]')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
  } catch {}
  out.reward = await page.evaluate(() => ({
    text: document.body.innerText,
    images: [...document.querySelectorAll('img[data-f]')].filter(i => i.src.startsWith('data:') && i.naturalWidth > 0).length,
    links: document.querySelectorAll('a[data-f][href^="blob:"][download]').length,
  }));
  out.reward_png = (await page.screenshot({ fullPage: true })).toString('base64');
  await page.goto(`${base}/${job.miss}/`);
  await page.waitForTimeout(5000);
  out.miss = await page.evaluate(() => !!document.querySelector('.rw'));
  await ctx.close();
}

await browser.close();
server.close();
process.stdout.write(JSON.stringify(out));
