'use strict';
// The menu is a native <details>, so it opens without this file. This adds the expected ways to close it.
(() => {
  // Copy address. It says "Copied" only after the browser confirms the copy.
  for (const button of document.querySelectorAll('[data-copy]')) {
    const status = button.nextElementSibling;
    button.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(button.dataset.copy); status.textContent = 'Copied'; }
      catch { status.textContent = 'Copying is blocked here. Select the address instead.'; }
    });
  }
  const menu = document.querySelector('.menu');
  if (!menu) return;
  const summary = menu.querySelector('summary');
  const close = () => { menu.open = false; };
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    close();
    summary.focus();
  });
  document.addEventListener('click', (event) => { if (menu.open && !menu.contains(event.target)) close(); });
  menu.addEventListener('focusout', (event) => { if (event.relatedTarget && !menu.contains(event.relatedTarget)) close(); });
  menu.querySelector('nav').addEventListener('click', (event) => { if (event.target.closest('a')) close(); });
})();
