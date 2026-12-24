// Checks the quote endpoint and both pricing modes with a stand-in mail service. Nothing leaves this machine.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import worker, { LIMITS, validate } from '../worker/quote.mjs';
import { loadConfig, publicInbox, render } from './render.mjs';

const origin = 'https://example.test', id = '3f9a21c4-1111-4222-8333-444455556666';
const good = { name: 'Dana Reed', email: 'dana@example.com', project: 'A new site for a two-person bakery.', requestId: id };
const sent = [], logs = [];
console.error = (...parts) => logs.push(parts.join(' '));
const env = (extra = {}) => ({ QUOTE_DELIVERY: 'on', QUOTE_TO: 'quotes@blockstead.net', QUOTE_FROM: 'website@blockstead.net', QUOTE_EMAIL: { send: async m => { sent.push(m); return { messageId: 'x' }; } }, QUOTE_LIMIT: { limit: async () => ({ success: true }) }, ASSETS: { fetch: async () => new Response('static') }, ...extra });
const post = (body, { headers = {}, method = 'POST', e = env() } = {}) => worker.fetch(new Request(origin + '/api/quote', { method, headers: { origin, 'content-type': 'application/json', ...headers }, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }), e);
const expect = async (response, status, code) => { assert.equal(response.status, status, code); const body = await response.json(); if (code) assert.equal(body.code, code); return body; };

// Accepted: one message, to the server's own address, with the visitor only as reply-to.
const ok = await expect(await post(good), 202);
assert.deepEqual(ok, { status: 'accepted', reference: '3F9A21C4' });
assert.equal(sent.length, 1);
assert.equal(sent[0].to, 'quotes@blockstead.net'); assert.equal(sent[0].replyTo, 'dana@example.com'); assert.equal(sent[0].html, undefined);

// Header tricks become ordinary spaces, and markup stays text.
await expect(await post({ ...good, name: 'Dana\r\nBcc: all@example.com', project: '<script>alert(1)</script> hello there' }), 202);
assert.doesNotMatch(sent[1].subject, /[\r\n]/); assert.match(sent[1].text, /<script>alert\(1\)<\/script>/);

// The visitor cannot choose the recipient, add fields, change types or fall for the hidden field.
const before = sent.length;
await expect(await post({ ...good, to: 'x@example.com' }), 400, 'malformed');
await expect(await post({ ...good, name: ['a'] }), 400, 'malformed');
await expect(await post({ ...good, company_fax: '555' }), 400, 'malformed');
await expect(await post({ ...good, requestId: 'nope' }), 400, 'malformed');
await expect(await post('{'), 400, 'malformed'); await expect(await post('[]'), 400, 'malformed'); await expect(await post('null'), 400, 'malformed');
await expect(await post('{"name":"' + 'a'.repeat(LIMITS.bytes) + '"}'), 413, 'size');
await expect(await post(good, { headers: { origin: 'https://evil.test' } }), 403, 'origin');
await expect(await post(good, { headers: { origin: '' } }), 403, 'origin');
await expect(await post(good, { headers: { 'sec-fetch-site': 'cross-site' } }), 403, 'origin');
await expect(await post(good, { headers: { 'content-type': 'text/plain' } }), 415, 'type');
await expect(await post(null, { method: 'GET' }), 405, 'method');
await expect(await post(good, { e: env({ QUOTE_LIMIT: { limit: async () => ({ success: false }) } }) }), 429, 'rate');
const fix = await expect(await post({ ...good, name: ' ', email: 'dana@', project: 'hi', website: 'javascript:alert(1)', topic: 'constructor' }), 422, 'fields');
assert.deepEqual(Object.keys(fix.fields).sort(), ['email', 'name', 'project', 'topic', 'website']);
for (const website of ['example.com', 'https://example.com/a?b=1', '']) assert.ok(validate({ ...good, website }).data, website);
assert.equal(sent.length, before, 'Nothing refused was sent');

// Delivery stays off until every part is set, and only to a role address at blockstead.net.
for (const extra of [{ QUOTE_DELIVERY: 'off' }, { QUOTE_DELIVERY: undefined }, { QUOTE_TO: '' }, { QUOTE_TO: 'someone@example.com' }, { QUOTE_FROM: '' }, { QUOTE_EMAIL: undefined }, { QUOTE_LIMIT: undefined }]) await expect(await post(good, { e: env(extra) }), 503, 'not_connected');
assert.equal(sent.length, before);

// Refusal and silence from the mail service are never reported as success, and logs hold no visitor details.
await expect(await post(good, { e: env({ QUOTE_EMAIL: { send: async () => { throw Object.assign(new Error('dana@example.com refused'), { code: 'E_RECIPIENT_NOT_ALLOWED' }); } } }) }), 502, 'delivery');
await expect(await post(good, { e: env({ QUOTE_TIMEOUT_MS: 30, QUOTE_EMAIL: { send: () => new Promise(() => {}) } }) }), 504, 'unconfirmed');
assert.deepEqual(logs, ['quote_delivery_failed E_RECIPIENT_NOT_ALLOWED', 'quote_delivery_failed timeout']);
const headers = (await post(good)).headers;
assert.equal(headers.get('cache-control'), 'no-store'); assert.equal(headers.get('access-control-allow-origin'), null);
assert.equal(await (await worker.fetch(new Request(origin + '/'), env())).text(), 'static');

// Build modes, rendered into a temporary folder.
const base = new URL('../', import.meta.url), config = await loadConfig(base);
async function built(changes) {
  const folder = await mkdtemp(join(tmpdir(), 'blockstead-')), out = pathToFileURL(folder + '/');
  try {
    await cp(new URL('src/', base), out, { recursive: true });
    await render(out, { ...config, ...changes });
    const pages = {};
    for (const f of await readdir(folder, { recursive: true })) if (f.endsWith('.html')) pages[f] = await readFile(new URL(f, out), 'utf8');
    return pages;
  } finally { await rm(folder, { recursive: true, force: true }); }
}
const shown = await built({ showPricing: true });
for (const text of ['href="#pricing"', 'id="pricing"', '$999', '$49', 'Ask about Base', 'Ask about Growth', 'Ask about Care', 'id="q-topic"']) assert.ok(shown['index.html'].includes(text), text);
const hidden = await built({ showPricing: false });
for (const [page, html] of Object.entries(hidden)) {
  assert.doesNotMatch(html, /\$\d|#pricing|id="pricing"|\bGrowth website|Ask about|q-topic"|>Pricing</, page + ' mentions no pricing when it is hidden');
  for (const [, anchor] of html.matchAll(/href="(?:index\.html)?#([\w-]+)"/g)) if (!page.startsWith('demos/')) assert.ok((page === 'index.html' ? html : hidden['index.html']).includes('id="' + anchor + '"') || html.includes('id="' + anchor + '"'), page + ' #' + anchor);
}
assert.ok(hidden['index.html'].includes('href="#quote"') && hidden['index.html'].includes('id="quote-form"'));
const withInbox = await built({ contact: { email: 'quotes@blockstead.net', verified: true } });
assert.match(withInbox['index.html'], /href="mailto:quotes@blockstead\.net[^"]*"/); assert.match(withInbox['index.html'], /data-copy="quotes@blockstead\.net"/);
for (const html of Object.values(withInbox)) assert.doesNotMatch(html, /data-placeholder="inbox"/);
assert.throws(() => publicInbox({ email: 'ethan@blockstead.net', verified: true })); assert.throws(() => publicInbox({ email: 'quotes@example.com', verified: true }));
assert.equal(publicInbox({ email: 'quotes@blockstead.net', verified: false }), '');
console.log('Quote endpoint, delivery safeguards, and visible, hidden and inbox build modes passed.');
