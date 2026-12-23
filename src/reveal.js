'use strict';
// Plays the logo reveal once per visit, on a fresh arrival at the top of the homepage.
// It runs before first paint so nothing flashes. If anything here is unavailable, the finished logo simply shows.
(() => {
  try {
    const root = document.documentElement, seen = sessionStorage.getItem('blockstead-seen');
    sessionStorage.setItem('blockstead-seen', '1');
    const arrival = performance.getEntriesByType('navigation')[0]?.type;
    if (seen || !root.hasAttribute('data-home') || location.hash || arrival !== 'navigate' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.classList.add('reveal');
  } catch { /* storage blocked: show the finished logo */ }
})();
