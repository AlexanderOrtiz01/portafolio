// Draws the street in headless browsers and saves it as the page's first view.
// Usage: npm run build && npx vite preview --port 4199 &  then  node scripts/poster.mjs [url]
// Needs puppeteer-core (PUPPETEER_DIR points at a folder whose node_modules holds it) and a
// Chromium browser (BROWSER, default /usr/bin/brave-browser).
// POSTER_OUT   output directory (default public/)
// POSTER_ONLY  comma list of posters to render: es-wide, es-tall, en-wide, en-tall (default all)
// Two posters render at a time, each in its own browser. A poster is saved once every texture has
// come back from the worker and three screenshots in a row match; if that takes too long the script
// fails and leaves the old file alone.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(process.env.PUPPETEER_DIR ?? root, 'package.json'));
const puppeteer = require('puppeteer-core');

const CONCURRENCY = 2; // software WebGL is heavy on the CPU
const MIN_WAIT = 6000;
const INTERVAL = 2000;
const MAX_WAIT = 40000;
const SAME_SHOTS = 3;

const base = process.argv[2] ?? 'http://localhost:4199/';
const outDir = path.resolve(process.env.POSTER_OUT || path.join(root, 'public'));
const sizes = { wide: { width: 1600, height: 900 }, tall: { width: 720, height: 1280 } };
const all = ['es', 'en'].flatMap((lang) =>
  Object.entries(sizes).map(([name, size]) => ({ id: `${lang}-${name}`, lang, size })),
);
const only = (process.env.POSTER_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const unknown = only.filter((id) => !all.some((j) => j.id === id));
if (unknown.length) throw new Error(`unknown POSTER_ONLY: ${unknown.join(', ')}`);
const jobs = only.length ? all.filter((j) => only.includes(j.id)) : all;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page before its scripts: counts the drawings asked of the texture worker and still due. */
function trackDrawings() {
  const stats = (window.__posterDraws = { asked: 0, due: 0 });
  const Native = window.Worker;
  window.Worker = class extends Native {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', (e) => {
        if (e.data?.id !== undefined) stats.due--;
      });
    }
    postMessage(msg, ...rest) {
      if (msg?.type === 'draw') {
        stats.asked++;
        stats.due++;
      }
      super.postMessage(msg, ...rest);
    }
  };
}

/** The finished drawing, or an error if it does not settle in time. */
async function settledShot(page, id) {
  const start = Date.now();
  await sleep(MIN_WAIT);
  let last = null;
  let same = 0;
  while (Date.now() - start < MAX_WAIT) {
    const drawn = await page.evaluate(() => window.__posterDraws.asked > 0 && window.__posterDraws.due === 0);
    if (drawn) {
      const shot = Buffer.from(await page.screenshot({ type: 'webp', quality: 72 }));
      same = last && shot.equals(last) ? same + 1 : 1;
      last = shot;
      if (same >= SAME_SHOTS) return shot;
    } else {
      last = null;
      same = 0;
    }
    await sleep(INTERVAL);
  }
  const stats = await page.evaluate(() => window.__posterDraws);
  throw new Error(`${id}: not settled after ${MAX_WAIT / 1000} s (${stats.due} of ${stats.asked} textures still due)`);
}

async function render({ id, lang, size }) {
  const browser = await puppeteer.launch({
    executablePath: process.env.BROWSER ?? '/usr/bin/brave-browser',
    headless: 'new',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(trackDrawings);
    await page.setViewport({ ...size, deviceScaleFactor: 1 });
    await page.goto(`${base}?3d&poster&lang=${lang}`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.sketch-canvas canvas', { timeout: 30000 });
    const shot = await settledShot(page, id);
    const out = path.join(outDir, `poster-${id}.webp`);
    await writeFile(out, shot);
    console.log('saved', path.relative(process.cwd(), out));
  } finally {
    await browser.close();
  }
}

await mkdir(outDir, { recursive: true });
const queue = [...jobs];
await Promise.all(
  Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        await render(job);
      } catch (err) {
        console.error(`failed ${job.id}:`, err);
        process.exitCode = 1;
      }
    }
  }),
);
