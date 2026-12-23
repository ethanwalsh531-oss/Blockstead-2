'use strict';
// Everything here stays in memory on this page. Nothing is sent, stored or put in the URL.
(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('job-form'), service = $('service'), area = $('area'), notes = $('notes');
  const preview = $('job-preview'), line = $('preview-line'), text = $('preview-text'), areaNote = $('area-note');
  const required = [[service, $('service-error')], [area, $('area-error')]];

  function check(field, error) {
    const valid = field.value.trim().length > 0;
    if (valid) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
    error.hidden = valid;
    return valid;
  }
  const tidy = (value) => value.trim().replace(/\s+/g, ' ');
  const sentence = (value) => (/[.!?]$/.test(value) ? value : value + '.');
  function compose() {
    const issue = tidy(service.value).replace(/[.!?]+$/, '');
    const where = area.value === 'elsewhere' ? ' outside the listed neighborhoods' : ' in ' + area.value;
    const note = tidy(notes.value);
    return sentence(issue + where) + (note ? ' ' + sentence(note) : '');
  }
  function describeArea() {
    areaNote.textContent = !area.value ? '' : area.value === 'elsewhere' ? 'That’s outside the usual service area. You can still ask.' : 'Yes, ' + area.value + ' is in the service area.';
  }
  function hidePreview() { preview.hidden = true; form.hidden = false; }
  function goTo(field) {
    $('inquiry').scrollIntoView({ block: 'start', behavior: 'instant' });
    field.focus({ preventScroll: true });
  }

  // Picking a repair or a neighborhood fills in that one answer and leaves the others alone.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-issue],a[data-area]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    hidePreview();
    if (link.dataset.issue) { service.value = link.dataset.issue; check(...required[0]); }
    if (link.dataset.area) { area.value = link.dataset.area; check(...required[1]); describeArea(); }
    if (location.hash !== '#inquiry') history.pushState(null, '', '#inquiry');
    goTo(link.dataset.issue ? (area.value ? notes : area) : service.value ? notes : service);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const missing = required.filter(([field, error]) => !check(field, error));
    if (missing.length) { missing[0][0].focus(); return; }
    text.value = compose();
    line.textContent = text.value;
    form.hidden = true;
    preview.hidden = false;
    goTo(preview);
  });
  text.addEventListener('input', () => { line.textContent = text.value; });
  for (const [field, error] of required) {
    field.addEventListener('input', () => { if (field.hasAttribute('aria-invalid')) check(field, error); });
  }
  area.addEventListener('change', describeArea);

  $('change-answers').addEventListener('click', () => { hidePreview(); goTo(service); });
  $('clear-preview').addEventListener('click', () => {
    form.reset();
    for (const [field, error] of required) { field.removeAttribute('aria-invalid'); error.hidden = true; }
    line.textContent = '';
    text.value = '';
    describeArea();
    hidePreview();
    goTo(service);
  });

  // The call button explains itself. It never dials.
  const dialog = $('call-demo');
  document.querySelector('.call').addEventListener('click', (event) => {
    if (!dialog.showModal) return;
    event.preventDefault();
    dialog.showModal();
  });
  $('call-close').addEventListener('click', (event) => { if (dialog.open) { event.preventDefault(); dialog.close(); } });

  // The thumb bar steps aside while the main button or the form itself is on screen.
  if ('IntersectionObserver' in window) {
    const visible = new Set();
    const watcher = new IntersectionObserver((entries) => {
      for (const entry of entries) visible[entry.isIntersecting ? 'add' : 'delete'](entry.target);
      $('thumb-bar').classList.toggle('away', visible.size > 0);
    });
    watcher.observe(document.querySelector('.hero .actions'));
    watcher.observe($('job-form').parentElement);
  }
  form.reset();
  $('job-fields').disabled = false;
})();
