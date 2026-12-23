// Handles POST /api/quote. Everything else falls through to the static site.
// Delivery stays off until QUOTE_DELIVERY is "on" and both addresses are set, so an unfinished setup can never look like success.
// Request contents are never logged or stored here.

export const LIMITS = { bytes: 16384, name: 100, email: 254, project: 3000, business: 120, website: 300 };
export const TOPICS = { '': 'Not chosen', base: 'Base website', growth: 'Growth website', care: 'Care, monthly', other: 'Something else' };
const SEND_TIMEOUT = 10000;
const EMAIL = /^[^\s@<>(),;:"\\[\]]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ROLE_INBOX = /^[a-z][a-z0-9.-]*@blockstead\.net$/;

const reply = (status, body, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', ...extra,
  },
});

/** One line of plain text: control characters become spaces, so nothing can add an email header or a fake line. */
const line = (value) => value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/ +/g, ' ').trim();
const block = (value) => value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();

/** Check types and lengths. Returns { data } or { fields } naming what to fix. */
export function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { malformed: true };
  const allowed = ['name', 'email', 'project', 'business', 'website', 'topic', 'requestId', 'company_fax'];
  if (Object.keys(input).some((key) => !allowed.includes(key))) return { malformed: true };
  const raw = {};
  for (const key of allowed) {
    const value = input[key] ?? '';
    if (typeof value !== 'string') return { malformed: true };
    raw[key] = value;
  }
  if (!REQUEST_ID.test(raw.requestId) || raw.company_fax) return { malformed: true };
  const data = { requestId: raw.requestId, name: line(raw.name), email: line(raw.email), business: line(raw.business), website: line(raw.website), project: block(raw.project), topic: raw.topic };
  const fields = {};
  if (!data.name) fields.name = 'Enter your name.';
  else if (data.name.length > LIMITS.name) fields.name = 'Use ' + LIMITS.name + ' characters or fewer.';
  if (!EMAIL.test(data.email) || data.email.length > LIMITS.email) fields.email = 'Enter an email like name@example.com.';
  if (data.project.length < 10) fields.project = 'Tell us a little more, at least 10 characters.';
  else if (data.project.length > LIMITS.project) fields.project = 'Use ' + LIMITS.project + ' characters or fewer.';
  if (data.business.length > LIMITS.business) fields.business = 'Use ' + LIMITS.business + ' characters or fewer.';
  if (data.website) {
    let url = null;
    try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(data.website) ? data.website : 'https://' + data.website); } catch { /* reported below */ }
    if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.') || url.username || data.website.length > LIMITS.website) fields.website = 'Enter a web address like example.com, or leave this blank.';
  }
  if (!Object.hasOwn(TOPICS, data.topic)) fields.topic = 'Choose an option from the list.';
  return Object.keys(fields).length ? { fields } : { data };
}

async function readLimited(request) {
  if (Number(request.headers.get('content-length') || 0) > LIMITS.bytes || !request.body) return null;
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > LIMITS.bytes) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export const reference = (id) => id.slice(0, 8).toUpperCase();

export function compose(data) {
  const rows = [['Name', data.name], ['Email', data.email], ['Business', data.business || 'Not given'], ['Current site', data.website || 'Not given'], ['Asking about', TOPICS[data.topic]], ['Reference', reference(data.requestId)]];
  return { subject: 'Quote request ' + reference(data.requestId) + ' from ' + data.name, text: rows.map(([k, v]) => k + ': ' + v).join('\n') + '\n\nProject\n' + data.project + '\n\nSent from the quote form. If this reference appears twice, it is one request sent again.\n' };
}

export async function handleQuote(request, env) {
  const url = new URL(request.url);
  if (request.method !== 'POST') return reply(405, { status: 'error', code: 'method' }, { Allow: 'POST' });
  if (request.headers.get('origin') !== url.origin || !['same-origin', null].includes(request.headers.get('sec-fetch-site'))) return reply(403, { status: 'error', code: 'origin' });
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return reply(415, { status: 'error', code: 'type' });
  if (env.QUOTE_LIMIT) {
    const { success } = await env.QUOTE_LIMIT.limit({ key: 'quote:' + (request.headers.get('cf-connecting-ip') || 'unknown') });
    if (!success) return reply(429, { status: 'error', code: 'rate' }, { 'Retry-After': '60' });
  }
  let input;
  try {
    const body = await readLimited(request);
    if (body === null) return reply(413, { status: 'error', code: 'size' });
    input = JSON.parse(body);
  } catch { return reply(400, { status: 'error', code: 'malformed' }); }
  const { data, fields, malformed } = validate(input);
  if (malformed) return reply(400, { status: 'error', code: 'malformed' });
  if (fields) return reply(422, { status: 'error', code: 'fields', fields });

  const ready = env.QUOTE_DELIVERY === 'on' && env.QUOTE_EMAIL && env.QUOTE_LIMIT && ROLE_INBOX.test(env.QUOTE_TO || '') && ROLE_INBOX.test(env.QUOTE_FROM || '');
  if (!ready) return reply(503, { status: 'error', code: 'not_connected' });

  const { subject, text } = compose(data);
  let timer;
  try {
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('late'), { late: true })), Number(env.QUOTE_TIMEOUT_MS) || SEND_TIMEOUT); });
    await Promise.race([env.QUOTE_EMAIL.send({ to: env.QUOTE_TO, from: { email: env.QUOTE_FROM, name: 'Blockstead website' }, replyTo: data.email, subject, text }), late]);
  } catch (error) {
    // Only the error code is recorded, never the request.
    console.error('quote_delivery_failed', error?.late ? 'timeout' : String(error?.code || 'unknown'));
    return error?.late ? reply(504, { status: 'error', code: 'unconfirmed' }) : reply(502, { status: 'error', code: 'delivery' });
  } finally { clearTimeout(timer); }
  return reply(202, { status: 'accepted', reference: reference(data.requestId) });
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/quote') return handleQuote(request, env);
    return env.ASSETS.fetch(request);
  },
};
