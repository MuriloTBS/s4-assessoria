/* global document, window */
const masthead = document.querySelector('.masthead');
const menuButton = masthead.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
const navChapters = [...navigation.querySelectorAll('a[href^="#"]')].map((link) => ({
  link,
  section: document.querySelector(link.hash),
}));
const hero = document.querySelector('.hero-stage');
const story = document.querySelector('.s4-story');
const circuit = document.querySelector('.service-circuit');
const result = document.querySelector('.case-impact');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobileNav = window.matchMedia('(max-width: 850px)');
document.documentElement.classList.add('has-nav');

const strip = document.querySelector('.proof-strip');
const stripTrack = strip.querySelector('.proof-track');
const indicators = stripTrack.querySelector('.proof-list');
const repeatedIndicators = indicators.cloneNode(true);
repeatedIndicators.setAttribute('aria-hidden', 'true');

function syncIndicatorMotion() {
  if (reducedMotion.matches) repeatedIndicators.remove();
  else stripTrack.append(repeatedIndicators);
  strip.classList.toggle('is-looping', !reducedMotion.matches);
  strip.tabIndex = reducedMotion.matches ? -1 : 0;
}
syncIndicatorMotion();
reducedMotion.addEventListener('change', syncIndicatorMotion);

function pauseWhileTouching(event) {
  if (event.pointerType === 'touch' && event.isPrimary) {
    strip.classList.toggle('touch-held', event.type === 'pointerdown');
  }
}
for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture']) {
  strip.addEventListener(type, pauseWhileTouching, { passive: true });
}

const visibility = new window.IntersectionObserver(([entry]) => {
  strip.classList.toggle('offscreen', !entry.isIntersecting);
});
visibility.observe(strip);

function setMenu(open) {
  masthead.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.firstElementChild.textContent = open ? 'Fechar' : 'Menu';
}

menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
mobileNav.addEventListener('change', () => setMenu(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && masthead.classList.contains('menu-open')) {
    setMenu(false);
    menuButton.focus();
  }
});
document.addEventListener('pointerdown', (event) => {
  if (!masthead.contains(event.target)) setMenu(false);
});
masthead.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !masthead.contains(event.relatedTarget)) setMenu(false);
});
navigation.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;
  if (mobileNav.matches && link.hash) {
    const destination = document.getElementById(link.hash.slice(1));
    destination?.setAttribute('tabindex', '-1');
    destination?.focus({ preventScroll: true });
  }
  setMenu(false);
});
masthead.querySelector('.brand').addEventListener('click', () => setMenu(false));

const methodTrack = document.querySelector('.method-track');
const methodSteps = [...methodTrack.querySelectorAll('.method-step')];
const methodVerbs = [...document.querySelectorAll('#method-title .method-verb')];
const sceneHeadings = [...document.querySelectorAll('.services-heading, .cases-heading, .contact-layout')];

function drawMethod() {
  const cursor = window.innerHeight * 0.55;
  const markers = methodSteps.map((step) => step.getBoundingClientRect().top + 30);
  const length = markers[markers.length - 1] - markers[0];
  const progress = clamp((cursor - markers[0]) / Math.max(1, length));
  methodTrack.style.setProperty('--method-length', length + 'px');
  methodTrack.style.setProperty('--method-progress', reducedMotion.matches ? '1' : progress.toFixed(4));
  methodSteps.forEach((step, index) => {
    step.classList.toggle('is-active', reducedMotion.matches || markers[index] <= cursor);
  });
  const current = Math.max(0, markers.filter((position) => position <= cursor).length - 1);
  methodVerbs.forEach((verb, index) => {
    verb.classList.toggle('is-current', index === current);
  });
}

const clamp = (value) => Math.max(0, Math.min(1, value));
let scheduled = false;
function draw() {
  scheduled = false;
  masthead.classList.toggle('is-scrolled', window.scrollY > 25);
  const readingLine = window.innerHeight * 0.35;
  for (const { link, section } of navChapters) {
    const rect = section.getBoundingClientRect();
    const current = rect.top <= readingLine && rect.bottom > readingLine;
    if (current && !link.hasAttribute('aria-current')) link.setAttribute('aria-current', 'location');
    else if (!current && link.hasAttribute('aria-current')) link.removeAttribute('aria-current');
  }
  const bounds = hero.getBoundingClientRect();
  if (bounds.bottom >= 0 || reducedMotion.matches) {
    const distance = Math.max(bounds.height - window.innerHeight, window.innerHeight * 0.48);
    hero.style.setProperty(
      '--hero-p',
      reducedMotion.matches ? '0' : clamp(-bounds.top / distance).toFixed(4),
    );
  }
  if (!reducedMotion.matches) {
    const vh = window.innerHeight;
    const storyRect = story.getBoundingClientRect();
    if (storyRect.bottom >= 0 && storyRect.top <= vh) {
      // Open the photograph as it enters, then finish the move during the sticky hold.
      const travel = Math.max(storyRect.height - vh, vh * 0.25);
      const linear = clamp((vh * 0.48 - storyRect.top) / (vh * 0.48 + travel));
      const opened = linear * linear * (3 - 2 * linear);
      story.style.setProperty('--story-open', opened.toFixed(4));
    }
    for (const heading of sceneHeadings) {
      const top = heading.getBoundingClientRect().top;
      const entry = clamp((vh - top) / (vh * 0.38));
      heading.style.setProperty('--entry', entry.toFixed(4));
    }
    if (circuit) {
      const board = circuit.getBoundingClientRect();
      const progress = clamp((vh - board.top) / (vh * 0.44 + board.height * 0.28));
      circuit.style.setProperty('--circuit-progress', progress.toFixed(4));
      circuit.classList.toggle('in-view', board.bottom > 0 && board.top < vh);
    }
    const rect = result.getBoundingClientRect();
    if (rect.bottom >= 0 && rect.top <= vh) {
      result.style.setProperty('--passage', clamp((vh - rect.top) / (rect.height + vh)).toFixed(4));
    }
  }
  drawMethod();
}
function scheduleDraw() {
  if (scheduled) return;
  scheduled = true;
  window.requestAnimationFrame(draw);
}
window.addEventListener('scroll', scheduleDraw, { passive: true });
window.addEventListener('resize', scheduleDraw);
window.addEventListener('pageshow', scheduleDraw);
document.addEventListener('toggle', scheduleDraw, true);
reducedMotion.addEventListener('change', scheduleDraw);
document.fonts.ready.then(scheduleDraw);
draw();

// Mantém a contagem de visitas usada no painel administrativo.
function recordVisit() {
  const key = 's4_vid';
  const cookie = document.cookie
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(key + '='));
  const id =
    cookie?.slice(key.length + 1) ||
    window.crypto.randomUUID?.() ||
    Math.random().toString(36).slice(2) + Date.now().toString(36);
  if (!cookie) document.cookie = key + '=' + id + ';max-age=31536000;path=/;SameSite=Lax';
  window.navigator.sendBeacon?.('/api/health?action=track&vid=' + encodeURIComponent(id));
}
function openLinkedService(hash) {
  const target = document.getElementById(hash.slice(1));
  if (target?.matches('.service-group summary')) target.parentElement.open = true;
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (link) openLinkedService(link.hash);
});
window.addEventListener('hashchange', () => openLinkedService(window.location.hash));
openLinkedService(window.location.hash);
recordVisit();
