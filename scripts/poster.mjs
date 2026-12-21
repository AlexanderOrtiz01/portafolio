// Draws the street once in a headless browser and saves it as the page's first view.
// Usage: npm run build && npx vite preview --port 4199 &  then  node scripts/poster.mjs [url]
// Needs puppeteer-core (PUPPETEER_DIR points at a folder whose node_modules holds it) and a
// Chromium browser (BROWSER, default /usr/bin/brave-browser).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(process.env.PUPPETEER_DIR ?? root, 'package.json'));
const puppeteer = require('puppeteer-core');

const base = process.argv[2] ?? 'http://localhost:4199/';
const shots = [
  { name: 'wide', width: 1600, height: 900 },
  { name: 'tall', width: 720, height: 1280 },
];

const browser = await puppeteer.launch({
  executablePath: process.env.BROWSER ?? '/usr/bin/brave-browser',
  headless: 'new',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const lang of ['es', 'en']) {
    for (const s of shots) {
      const page = await browser.newPage();
      await page.setViewport({ width: s.width, height: s.height, deviceScaleFactor: 1 });
      await page.goto(`${base}?3d&poster&lang=${lang}`, { waitUntil: 'networkidle0' });
      await page.waitForSelector('.sketch-canvas canvas', { timeout: 30000 });
      await new Promise((r) => setTimeout(r, 30000)); // textures (and the font-dependent sign) arrive from the worker
      const out = path.join(root, 'public', `poster-${lang}-${s.name}.webp`);
      await page.screenshot({ path: out, type: 'webp', quality: 72 });
      console.log('saved', path.relative(root, out));
      await page.close();
    }
  }
} finally {
  await browser.close();
}
