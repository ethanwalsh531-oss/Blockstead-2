// Builds the private preview into dist/. With --states it also adds the labeled test panel for the quote form, into dist-states/.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { checkOrigin, loadConfig, render } from './render.mjs';
const base = new URL('../', import.meta.url);
const states = process.argv.includes('--states');
const out = new URL(states ? 'dist-states/' : 'dist/', base);
await rm(out, {recursive:true, force:true});
await mkdir(out, {recursive:true});
await cp(new URL('src/',base),out,{recursive:true});
const config = await loadConfig(base);
await render(out, config, checkOrigin(process.env.SITE_ORIGIN || config.siteOrigin));
if (states) {
  await cp(new URL('scripts/test-mode/test-mode.js', base), new URL('test-mode.js', out));
  const home = new URL('index.html', out);
  const panel = '<div class="test-mode"><label for="test-outcome"><strong>Private test mode.</strong> Nothing is sent. Choose what happens when you press the button:</label><select id="test-outcome"><option value="accept">Our server accepts it</option><option value="delivery">Our mail service refuses it</option><option value="fields">Our server wants a fix</option><option value="rate">Too many requests</option><option value="timeout">No answer in time</option><option value="off">Form not connected (true today)</option></select></div>';
  const html = (await readFile(home, 'utf8')).replace('<fieldset id="quote-fields"', panel + '<fieldset id="quote-fields"').replace('<form id="quote-form"', '<form id="quote-form" data-timeout="3500"').replace('<script src="quote.js" defer>', '<script src="test-mode.js" defer></script><script src="quote.js" defer>');
  if (!html.includes('test-mode.js')) throw new Error('Test panel was not added.');
  await writeFile(home, html);
}
console.log(states ? 'Built dist-states/ with the labeled quote-form test panel. Never deploy this folder.' : 'Built static Blockstead site and two portfolio demos in dist/.');
