// Regenerates the homepage screenshots and share image from the built demos. Development only.
// npm run build && QA_MODULE_DIR=/path/with/playwright CHROME_PATH=/path/to/chromium node scripts/capture.mjs
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { serveStatic } from './serve-static.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', process.env.QA_MODULE_DIR ? { paths: [process.env.QA_MODULE_DIR] } : undefined));
const img = new URL('../src/img/', import.meta.url);
const app = await serveStatic();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const encoder = await browser.newPage();
async function saveWebp(name, png, quality, width = 0) {
  const data = await encoder.evaluate(async ([src, q, w]) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode();
    const c = document.createElement('canvas'); c.width = w || i.naturalWidth; c.height = Math.round(c.width * i.naturalHeight / i.naturalWidth);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return { size: [c.width, c.height], url: c.toDataURL('image/webp', q) };
  }, [png.toString('base64'), quality, width]);
  const bytes = Buffer.from(data.url.split(',')[1], 'base64');
  await writeFile(new URL(name, img), bytes);
  console.log(name, data.size.join('x'), Math.round(bytes.length / 1024) + ' KB');
}
const at = (width, height, scale, phone = false) => ({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce', isMobile: phone, hasTouch: phone });
const phone = at(390, 844, 3, true), desktop = at(1180, 900, 2);
// Each shot starts at the top edge of `from` (or `above` px higher), so the crop follows the layout if it moves.
const shots = [
  { name: 'fl-courtyard.webp', small: ['fl-courtyard-1280.webp', 1280], demo: 'fieldline', view: desktop, from: '#courtyard', above: 40, height: 610 },
  { name: 'fl-courtyard-phone.webp', demo: 'fieldline', view: phone, from: '#courtyard', height: 514 },
  { name: 'pp-first.webp', demo: 'porch-and-pipe', view: phone, from: '.header', height: 474 },
  { name: 'pp-list.webp', demo: 'porch-and-pipe', view: phone, from: '#services', above: -4, height: 474 },
];
for (const { name, small, demo, view, from, height, above = 0 } of shots) {
  const context = await browser.newContext(view);
  const page = await context.newPage();
  await page.goto(app.url + '/demos/' + demo + '/index.html');
  await page.evaluate(async () => {
    document.activeElement?.blur();
    for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => {}); }
    await document.fonts.ready;
    document.querySelector('.thumb-bar')?.remove(); // it belongs to a scroll position, not to a crop
    if (scrollY) document.querySelector('.header')?.style.setProperty('position', 'static');
    scrollTo(0, 0);
  });
  const y = await page.locator(from).first().evaluate(e => e.getBoundingClientRect().top + scrollY);
  const png = await page.screenshot({ fullPage: true, clip: { x: 0, y: y - above, width: view.viewport.width, height } });
  await saveWebp(name, png, .8);
  if (small) await saveWebp(small[0], png, .8, small[1]);
  await context.close();
}
const still = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await still.goto(new URL('og.html', import.meta.url).href);
await still.evaluate(() => document.fonts.ready);
await still.screenshot({ path: new URL('og-image.png', img).pathname });
await still.setViewportSize({ width: 180, height: 180 });
await still.goto(new URL('../src/favicon.svg', import.meta.url).href);
await still.evaluate(() => { document.documentElement.querySelector('rect').setAttribute('rx', '0'); });
await still.screenshot({ path: new URL('touch-icon.png', img).pathname });
console.log('og-image.png and touch-icon.png');
await browser.close();
await app.close();
