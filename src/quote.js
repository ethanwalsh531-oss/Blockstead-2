'use strict';
// The quote form. It shows success only when our server answers that it accepted the request.
(() => {
  const form = document.getElementById('quote-form');
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const controls = $('quote-fields'), button = $('quote-send'), label = button.querySelector('.send-label');
  const live = $('quote-live'), problem = $('quote-problem'), done = $('quote-done'), topic = $('q-topic');
  const names = ['name', 'email', 'project', 'business', 'website', 'topic'].filter((n) => $('q-' + n));
  const field = (name) => $('q-' + name);
  const timeout = Number(form.dataset.timeout) || 15000;
  let state = 'ready', request = null, lastDraft = '', attempt = 0;

  const rules = {
    name: (v) => (v ? '' : 'Enter your name.'),
    email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Enter an email like name@example.com.'),
    project: (v) => (v.length >= 10 ? '' : v ? 'Tell us a little more, at least 10 characters.' : 'Tell us what you need, in a sentence or two.'),
    website: (v) => (!v || /^(https?:\/\/)?[^\s/@]+\.[^\s@]{2,}$/i.test(v) ? '' : 'Enter a web address like example.com, or leave this blank.'),
  };
  function show(name, message) {
    const input = field(name), error = $('q-' + name + '-error');
    if (!error) return;
    error.querySelector('span').textContent = message;
    error.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }
  const check = (name) => { const message = rules[name] ? rules[name](field(name).value.trim()) : ''; show(name, message); return !message; };
  for (const name of names) {
    const input = field(name);
    input.addEventListener('blur', () => { if (input.value.trim()) check(name); });
    input.addEventListener('input', () => { if (input.hasAttribute('aria-invalid')) show(name, ''); });
  }

  function set(next, text, announcement) {
    state = next;
    button.dataset.state = next;
    label.textContent = text;
    if (next === 'sending' || next === 'sent') button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
    for (const name of names) field(name).readOnly = next === 'sending';
    if (topic) topic.classList.toggle('locked', next === 'sending');
    if (announcement !== undefined) live.textContent = announcement;
  }
  function fail(title, detail, again = 'Try again') {
    problem.querySelector('strong').textContent = title;
    problem.querySelector('span').textContent = detail;
    problem.hidden = false;
    set('ready', again, '');
    problem.focus({ preventScroll: true });
    problem.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  const saved = 'Your request is still here.';
  const failures = {
    not_connected: ['This form isn’t connected yet.', 'Nothing was sent. ' + saved],
    rate: ['That’s a few requests in a row.', 'Nothing was sent this time. Wait a minute, then try again. ' + saved],
    origin: ['The request was blocked.', 'Nothing was sent. Refresh the page and try again. Copy your text first, because a refresh clears it.'],
    size: ['That’s too long to send.', 'Nothing was sent. Shorten the project description and try again.'],
    delivery: ['We couldn’t send your request.', 'Our mail service turned it away. ' + saved],
    offline: ['You’re offline.', 'Nothing was sent. Reconnect and try again. ' + saved],
    unconfirmed: ['We can’t tell if that arrived.', 'The connection dropped or took too long. ' + saved + ' If you send it again unchanged, it keeps the same reference, so we’ll know it’s one request.'],
    other: ['We couldn’t send your request.', 'Something went wrong on our side. ' + saved],
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state !== 'ready') return;
    problem.hidden = true;
    const invalid = names.filter((name) => !check(name));
    if (invalid.length) {
      live.textContent = invalid.length === 1 ? 'One answer needs a change.' : invalid.length + ' answers need a change.';
      field(invalid[0]).focus();
      return;
    }
    if (navigator.onLine === false) { fail(...failures.offline); return; }
    const answers = Object.fromEntries(names.map((name) => [name, field(name).value.trim()]));
    answers.company_fax = $('q-fax').value;
    const draft = JSON.stringify(answers);
    if (!request || draft !== lastDraft) request = crypto.randomUUID ? crypto.randomUUID() : null;
    lastDraft = draft;
    if (!request) { fail(...failures.other); return; }

    const mine = ++attempt, abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeout);
    set('sending', 'Sending…', 'Sending your request.');
    let status = 0, body = null;
    try {
      const response = await fetch('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...answers, requestId: request }), signal: abort.signal, credentials: 'same-origin', redirect: 'error', cache: 'no-store' });
      status = response.status;
      body = await response.json().catch(() => null);
    } catch { status = 0; }
    clearTimeout(timer);
    if (mine !== attempt) return;

    if (status === 202 && body?.status === 'accepted') {
      const ref = /^[0-9A-F]{8}$/.test(body.reference || '') ? body.reference : '';
      $('quote-ref').textContent = ref ? 'Your reference is ' + ref + '.' : '';
      controls.disabled = true;
      done.hidden = false;
      set('sent', 'Request received', 'Request received.' + (ref ? ' Your reference is ' + ref.split('').join(' ') + '.' : ''));
      request = null;
      return;
    }
    if (status === 422 && body?.fields) {
      const wrong = names.filter((name) => typeof body.fields[name] === 'string');
      for (const name of wrong) show(name, body.fields[name]);
      set('ready', 'Send request', wrong.length + (wrong.length === 1 ? ' answer needs' : ' answers need') + ' a change.');
      if (wrong.length) { field(wrong[0]).focus(); return; }
    }
    const code = [404, 405, 501].includes(status) ? 'not_connected' : status === 0 ? 'unconfirmed' : Object.hasOwn(failures, body?.code) ? body.code : 'other';
    fail(...failures[code]);
  });

  $('quote-again').addEventListener('click', () => {
    attempt += 1;
    controls.disabled = false;
    done.hidden = true;
    request = null;
    form.reset();
    letter();
    for (const name of names) show(name, '');
    set('ready', 'Send request', 'The form is ready for a new request.');
    field('name').focus();
  });

  // "Ask about Base" and the others open this form with that choice filled in. Other answers are left alone.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-topic]');
    if (!link || !topic || state !== 'ready') return;
    topic.value = link.dataset.topic;
  });
  // Following a link to the form puts the keyboard there too.
  addEventListener('hashchange', () => { if (location.hash === '#quote') $('quote-title').focus({ preventScroll: true }); });

  // The business name also goes on the empty shop's sign. It never leaves the page this way.
  const signs = [...document.querySelectorAll('[data-sign]')];
  const letter = () => {
    const name = field('business').value.trim().replace(/\s+/g, ' ');
    for (const sign of signs) {
      sign.textContent = name || 'Your name here';
      sign.style.removeProperty('font-size');
      const room = sign.parentElement.clientWidth * .9, size = parseFloat(getComputedStyle(sign).fontSize);
      if (room && sign.offsetWidth > room) sign.style.fontSize = Math.max(size * .42, size * room / sign.offsetWidth) + 'px';
    }
  };
  field('business').addEventListener('input', letter);
  addEventListener('resize', letter);
  document.fonts?.ready.then(letter);

  form.reset();
  controls.disabled = false;
  letter();
})();
