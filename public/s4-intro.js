/* global document, window */
/* An entrance, not a network loader: never wait for fonts, images or WebGL. */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('s4-intro-active')) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const inputEvents = ['pointerdown', 'wheel', 'touchstart', 'keydown'];
  let finished = false;
  let removalTimer;

  function remove() {
    root.classList.remove('s4-intro-active', 's4-intro-leaving');
    window.clearTimeout(window.s4IntroSafetyTimer);
    window.clearTimeout(removalTimer);
  }

  function finish(immediate = false) {
    if (finished && !immediate) return;
    finished = true;
    window.clearTimeout(visibleTimer);
    for (const type of inputEvents) window.removeEventListener(type, onInput);
    window.removeEventListener('hashchange', onInput);
    window.removeEventListener('pagehide', onInput);
    window.removeEventListener('pageshow', onPageShow);
    motion.removeEventListener('change', onMotionChange);
    if (immediate) remove();
    else {
      root.classList.add('s4-intro-leaving');
      removalTimer = window.setTimeout(remove, 440);
    }
  }

  function onInput() { finish(true); }
  function onPageShow(event) { if (event.persisted) finish(true); }
  function onMotionChange(event) { if (event.matches) finish(true); }

  const visibleTimer = window.setTimeout(() => finish(), 1300);
  for (const type of inputEvents) {
    window.addEventListener(type, onInput, { passive: true, once: true });
  }
  window.addEventListener('hashchange', onInput, { once: true });
  window.addEventListener('pagehide', onInput, { once: true });
  window.addEventListener('pageshow', onPageShow);
  motion.addEventListener('change', onMotionChange);
  if (motion.matches || window.location.hash || window.scrollY > 0) finish(true);
})();
