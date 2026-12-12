/* global document, window */
(() => {
  const method = document.querySelector('.s4-method');
  if (!method) return;

  const reel = method.querySelector('.method-reel');
  const stage = reel.querySelector('.method-layout');
  const steps = [...stage.querySelectorAll('.method-step')];
  const headings = steps.map(step => step.querySelector('h3'));
  const verbs = [...stage.querySelectorAll('.method-verb')];
  const film = window.matchMedia(
    'screen and (min-width: 320px) and (min-height: 550px) and (prefers-reduced-motion: no-preference), ' +
    'screen and (min-width: 650px) and (min-height: 375px) and (prefers-reduced-motion: no-preference)'
  );
  const clamp = value => Math.min(1, Math.max(0, value));
  const smooth = value => value * value * (3 - 2 * value);
  const controls = verbs.map((verb, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = verb.textContent;
    button.addEventListener('click', () => seek(index, 'smooth'));
    return button;
  });
  let frame = 0;
  let previousPosition;
  let activeIndex = -1;

  function seek(index, behavior) {
    const bounds = reel.getBoundingClientRect();
    const travel = bounds.height - stage.offsetHeight;
    // Land after assembly, while there is still room to read the explanation.
    const offset = (index + .72) / steps.length;
    window.scrollTo({ top: window.scrollY + bounds.top + travel * offset, behavior });
  }

  function draw() {
    frame = 0;
    if (!film.matches) return;
    const bounds = reel.getBoundingClientRect();
    const distance = Math.max(1, bounds.height - stage.offsetHeight);
    const position = clamp(-bounds.top / distance) * steps.length;
    if (position === previousPosition) return;
    previousPosition = position;

    const current = Math.min(steps.length - 1, Math.floor(position));
    if (current !== activeIndex) {
      controls[activeIndex]?.removeAttribute('aria-current');
      controls[current].setAttribute('aria-current', 'step');
      activeIndex = current;
    }
    stage.style.setProperty('--travel', (position / steps.length).toFixed(4));
    steps.forEach((step, index) => {
      const local = position - index;
      // Let the next assembly start before the cut. Every pose is reversible.
      const enter = index === 0 ? 1 : smooth(clamp((local + .08) / .16));
      const leave = index === steps.length - 1 ? 0 : smooth(clamp((local - .92) / .16));
      const beat = clamp((index === 0 ? .28 : .17) + local * 1.1);

      step.style.setProperty('--enter', enter.toFixed(4));
      step.style.setProperty('--leave', leave.toFixed(4));
      step.style.setProperty('--beat', beat.toFixed(4));
      step.style.setProperty('--phase', clamp(local).toFixed(4));
      step.classList.toggle('is-current', index === current);
      verbs[index].classList.toggle('is-current', index === current);
      verbs[index].style.setProperty('--progress', clamp(local).toFixed(4));
    });
  }

  function scheduleDraw() {
    if (film.matches && !frame) frame = window.requestAnimationFrame(draw);
  }

  // Changing motion preference or rotating the device changes the reel height.
  // Keep the reader on the same step without moving visitors in other sections.
  function readingIndex() {
    const center = window.innerHeight / 2;
    const bounds = reel.getBoundingClientRect();
    const focused = headings.indexOf(document.activeElement);
    if (focused >= 0) {
      const title = headings[focused].getBoundingClientRect();
      if (title.top >= 0 && title.bottom <= window.innerHeight) return focused;
    }
    if (bounds.top > center || bounds.bottom < center) return -1;
    if (activeIndex >= 0) return activeIndex;
    return steps.findIndex(step => step.getBoundingClientRect().bottom > center);
  }

  function syncMode(change) {
    const reading = change ? readingIndex() : -1;
    const restoreFocus = reading >= 0 && (controls.includes(document.activeElement) || headings.includes(document.activeElement));
    previousPosition = undefined;
    method.classList.toggle('method-film-on', film.matches);
    if (film.matches) {
      verbs.forEach((verb, index) => verb.replaceChildren(controls[index]));
      if (reading >= 0) seek(reading, 'instant');
      if (restoreFocus) controls[reading].focus({ preventScroll: true });
      draw();
      return;
    }
    activeIndex = -1;
    stage.style.removeProperty('--travel');
    steps.forEach((step, index) => {
      step.classList.remove('is-current');
      for (const property of ['--enter', '--leave', '--beat', '--phase']) step.style.removeProperty(property);
      controls[index].removeAttribute('aria-current');
      verbs[index].textContent = controls[index].textContent;
      verbs[index].classList.remove('is-current');
      verbs[index].style.removeProperty('--progress');
    });
    if (reading >= 0) steps[reading].scrollIntoView({ block: 'start', behavior: 'instant' });
    if (restoreFocus) {
      headings[reading].tabIndex = -1;
      headings[reading].focus({ preventScroll: true });
    }
  }

  window.addEventListener('scroll', scheduleDraw, { passive: true });
  window.addEventListener('resize', scheduleDraw);
  window.addEventListener('pageshow', scheduleDraw);
  film.addEventListener('change', syncMode);
  syncMode();
})();
