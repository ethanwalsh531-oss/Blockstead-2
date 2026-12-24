'use strict';
// Choices and text stay in memory on this page. Nothing is sent, stored or put in the URL.
(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('project-form'), space = $('space'), priority = $('priority'), error = $('project-error');
  const result = $('result'), brief = $('brief'), text = $('brief-text');
  const studies = {
    courtyard: 'The closest study is the shaded courtyard, for its open joints that let rain soak in.',
    table: 'The closest study is the long table, for keeping all the planting on one side.',
    terraces: 'The closest study is the sloping yard, for its low walls that double as seating.',
    none: 'None of the three studies is quite right yet.',
  };
  const tidy = (value) => value.trim().replace(/\s+/g, ' ');
  const sentence = (value) => (/[.!?]$/.test(value) ? value : value + '.');

  function compose() {
    const wish = tidy(priority.value);
    const study = studies[form.elements.study.value] || studies.none;
    return 'We’d like help with ' + space.value + '. ' + study + (wish ? ' What matters most: ' + sentence(wish) : '');
  }
  function showForm() { result.hidden = true; form.hidden = false; }
  function goTo(target) {
    $('planner').scrollIntoView({ block: 'start', behavior: 'instant' });
    target.focus({ preventScroll: true });
  }
  function mark(valid) {
    error.hidden = valid;
    if (valid) space.removeAttribute('aria-invalid'); else space.setAttribute('aria-invalid', 'true');
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-study]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showForm();
    const radio = form.querySelector('input[value="' + link.dataset.study + '"]');
    radio.checked = true;
    if (location.hash !== '#planner') history.pushState(null, '', '#planner');
    goTo(radio);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    mark(Boolean(space.value));
    if (!space.value) { space.focus(); return; }
    text.value = compose();
    brief.textContent = text.value;
    form.hidden = true;
    result.hidden = false;
    goTo(result);
  });
  space.addEventListener('change', () => { if (space.value) mark(true); });
  text.addEventListener('input', () => { brief.textContent = text.value; });

  $('back').addEventListener('click', () => { showForm(); goTo(form.querySelector('input[name="study"]:checked')); });
  $('reset').addEventListener('click', () => {
    form.reset();
    brief.textContent = '';
    text.value = '';
    mark(true);
    showForm();
    goTo(form.querySelector('input[name="study"]:checked'));
  });

  form.reset();
  $('project-fields').disabled = false;
})();
