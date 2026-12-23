'use strict';
// PRIVATE TEST MODE. Only `npm run build:states` includes this file. It answers the quote form inside the page, so nothing is ever sent.
(() => {
  const pick = document.getElementById('test-outcome');
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const outcomes = {
    accept: (id) => reply(202, { status: 'accepted', reference: id.slice(0, 8).toUpperCase() }),
    fields: () => reply(422, { status: 'error', code: 'fields', fields: { email: 'Enter an email like name@example.com.' } }),
    delivery: () => reply(502, { status: 'error', code: 'delivery' }),
    rate: () => reply(429, { status: 'error', code: 'rate' }),
    off: () => reply(503, { status: 'error', code: 'not_connected' }),
  };
  window.fetch = (address, options) => new Promise((resolve, reject) => {
    if (address !== '/api/quote') { reject(new TypeError('Test mode sends nothing.')); return; }
    options.signal.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')));
    if (pick.value === 'timeout') return;
    setTimeout(() => resolve(outcomes[pick.value](JSON.parse(options.body).requestId)), 1400);
  });
})();
