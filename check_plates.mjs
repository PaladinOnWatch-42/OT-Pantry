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

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api/h') {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      try {
        const q = String(JSON.parse(body).p || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        const v = crypto.createHmac('sha256', Buffer.from(job.ar_k, 'hex')).update(q).digest('hex');
        if (v === job.ar_v) {
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'x-k': job.ar_k });
          res.end(fs.readFileSync(job.bin));
          return;
        }
      } catch {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{}');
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
const out = { shots: {}, errors };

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
    await page.waitForSelector('dialog.pl[open]', { timeout: 3000 });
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
