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
async function saveWebp(name, png, quality) {
  const data = await encoder.evaluate(async ([src, q]) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode();
    const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
    c.getContext('2d').drawImage(i, 0, 0);
    return { size: [c.width, c.height], url: c.toDataURL('image/webp', q) };
  }, [png.toString('base64'), quality]);
  const bytes = Buffer.from(data.url.split(',')[1], 'base64');
  await writeFile(new URL(name, img), bytes);
  console.log(name, data.size.join('x'), Math.round(bytes.length / 1024) + ' KB');
}
const at = (width, height, scale, phone = false) => ({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce', isMobile: phone, hasTouch: phone });
const phone = at(390, 844, 2, true), desktop = at(1280, 900, 1.25);
const request = async page => {
  await page.getByRole('link', { name: 'Kitchen sink leaking' }).click();
  await page.locator('#area').selectOption('Roxborough');
  await page.locator('#notes').fill('Water appears under the cabinet when the faucet runs.');
  await page.getByRole('button', { name: 'See my request' }).click();
};
// Each shot starts at the top edge of `from` (or `above` px higher), so the crop follows the layout if it moves.
const shots = [
  { name: 'fl-spread.webp', demo: 'fieldline', view: at(1000, 900, 1.6), from: '.masthead', height: 700 },
  { name: 'fl-spread-phone.webp', demo: 'fieldline', view: phone, from: '.masthead', height: 818 },
  { name: 'pp-spread.webp', demo: 'porch-and-pipe', view: at(560, 900, 1.6, true), from: '.header', height: 720 },
  { name: 'pp-spread-phone.webp', demo: 'porch-and-pipe', view: phone, from: '.header', height: 818 },
  { name: 'pp-case.webp', demo: 'porch-and-pipe', view: desktop, from: '#services', height: 544 },
  { name: 'pp-case-phone.webp', demo: 'porch-and-pipe', view: phone, from: '.panel', height: 420, prepare: request },
  { name: 'fl-case.webp', demo: 'fieldline', view: desktop, from: '#courtyard', above: 28, height: 676 },
  { name: 'fl-case-phone.webp', demo: 'fieldline', view: phone, from: '#courtyard', height: 420 },
];
for (const { name, demo, view, from, height, above = 0, prepare } of shots) {
  const context = await browser.newContext(view);
  const page = await context.newPage();
  await page.goto(app.url + '/demos/' + demo + '/index.html');
  if (prepare) await prepare(page);
  await page.evaluate(async () => {
    document.activeElement?.blur();
    for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => {}); }
    await document.fonts.ready;
    document.querySelector('.thumb-bar')?.remove(); // it belongs to a scroll position, not to a crop
    if (scrollY) document.querySelector('.header')?.style.setProperty('position', 'static');
    scrollTo(0, 0);
  });
  const y = await page.locator(from).first().evaluate(e => e.getBoundingClientRect().top + scrollY);
  await saveWebp(name, await page.screenshot({ fullPage: true, clip: { x: 0, y: y - above, width: view.viewport.width, height } }), .78);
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
