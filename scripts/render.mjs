import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { renderStudies } from './case-studies.mjs';

const stripeLink = /^https:\/\/(buy|billing)\.stripe\.com\/[A-Za-z0-9_/-]+$/;
const escape = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/** Read the one-place launch config from src/site.config.json. */
export async function loadConfig(base) {
  return JSON.parse(await readFile(new URL('src/site.config.json', base), 'utf8'));
}

/** Validate an origin used for canonical, Open Graph and sitemap URLs, and for the one address the quote form may contact. */
export function checkOrigin(origin) {
  const u = new URL(origin);
  if (u.protocol !== 'https:' || u.pathname !== '/' || u.search || u.hash || u.username || u.password || !/^[a-z0-9.-]+$/i.test(u.hostname) || u.port) throw new Error('Site origin must be an HTTPS origin with no path.');
  return u.origin;
}

/** The public inbox, or '' while none is confirmed. Personal and off-domain addresses stop the build. */
export function publicInbox({ email = '', verified = false } = {}) {
  if (!verified) return '';
  if (!/^[a-z][a-z0-9.-]*@blockstead\.net$/.test(email)) throw new Error('contact.email must be a lowercase address at blockstead.net.');
  if (/ethan|walsh/.test(email)) throw new Error('contact.email must be a role address, not a person’s.');
  return email;
}

/**
 * Add the approved case studies, fill every built page from the config, then drop the config file from the output. Returns the case study paths.
 * {{price:key}} plain text, {{figure:key}} for large type  {{link:key|Label|class}}  {{email}}  {{#flag}}shown when on{{/flag}}  {{^flag}}shown when off{{/flag}}
 */
export async function render(out, config, origin = config.siteOrigin) {
  const inbox = publicInbox(config.contact);
  const isLive = l => Boolean(l.url && !l.placeholder);
  const links = Object.entries(config.paymentLinks).filter(([k]) => !k.startsWith('_'));
  const flags = { pricing: config.showPricing !== false, inbox: Boolean(inbox), payments: links.some(([, l]) => isLive(l)) };
  const studies = await renderStudies(out);
  const pages = (await readdir(out, { recursive: true })).filter(f => f.endsWith('.html'));
  for (const page of pages) {
    const file = new URL(page, out);
    let html = await readFile(file, 'utf8');
    const section = /\{\{([#^])([a-z]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g;
    while (html.search(section) !== -1) html = html.replace(section, (_, mode, flag, inner) => { // sections can sit inside sections
      if (!Object.hasOwn(flags, flag)) throw new Error('Unknown section ' + flag + ' in ' + page);
      return flags[flag] === (mode === '#') ? inner : '';
    });
    html = html.replace(/\{\{email\}\}/g, () => escape(inbox));
    html = html.replace(/\{\{(price|figure):([a-z]+)\}\}/g, (_, form, key) => {
      const p = config.prices[key];
      if (!p) throw new Error('Unknown price token ' + key + ' in ' + page);
      if (!p.placeholder && !/^\$\d{1,3}(,\d{3})*$/.test(p.amount)) throw new Error('Price ' + key + ' should look like $1,999.');
      return p.placeholder ? '[price to confirm]' : form === 'figure' ? escape(p.amount).replaceAll(',', '<span class="sep">,</span>') : escape(p.amount);
    });
    html = html.replace(/\{\{link:([A-Za-z]+)\|([^|}]+)\|([^}]*)\}\}/g, (_, key, label, cls) => {
      const l = config.paymentLinks[key];
      if (!l) throw new Error('Unknown link token ' + key + ' in ' + page);
      // Not a link and not a button: there is nowhere for it to go yet.
      if (!isLive(l)) return '<p class="not-open" data-placeholder="stripe-link">' + escape(label) + '<span>Not open yet</span></p>';
      if (!stripeLink.test(l.url)) throw new Error('Payment link ' + key + ' must be a buy.stripe.com or billing.stripe.com URL.');
      return '<a class="' + escape(cls) + '" href="' + escape(l.url) + '" rel="noopener">' + escape(label) + '</a>';
    });
    if (/\{\{/.test(html)) throw new Error('Unreplaced token left in ' + page);
    await writeFile(file, html);
  }
  const headers = new URL('_headers', out);
  await writeFile(headers, (await readFile(headers, 'utf8')).replace('{{quote-route}}', checkOrigin(origin) + '/api/quote'));
  await rm(new URL('site.config.json', out), { force: true });
  return studies;
}
