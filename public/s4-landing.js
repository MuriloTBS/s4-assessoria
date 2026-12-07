/* global document, window */
const masthead = document.querySelector('.masthead');
const menuButton = masthead.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
const navChapters = [masthead.querySelector('.brand'), ...navigation.querySelectorAll('a[href^="#"]')].map((link) => ({
  link,
  section: document.querySelector(link.hash),
}));
const circuit = document.querySelector('.service-circuit');
const result = document.querySelector('.case-impact');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobileNav = window.matchMedia('(max-width: 850px)');
document.documentElement.classList.add('has-nav');

if ('ResizeObserver' in window) {
  const sheets = document.querySelectorAll('.slide-stage > section');
  const sizeObserver = new window.ResizeObserver((entries) => {
    for (const { target } of entries) target.style.setProperty('--sheet-height', target.offsetHeight + 'px');
    scheduleDraw();
  });
  for (const sheet of sheets) sizeObserver.observe(sheet);
  document.documentElement.classList.add('has-slides');
}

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
  menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  updateMenuLabel();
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

const methodReel = document.querySelector('.method-reel');
const methodStage = methodReel.querySelector('.method-layout');
const methodSteps = [...methodStage.querySelectorAll('.method-step')];
const methodVerbs = [...methodStage.querySelectorAll('.method-verb')];
const filmViewport = window.matchMedia('screen and (min-width: 320px) and (min-height: 550px) and (prefers-reduced-motion: no-preference)');
let lastFilmPosition;
const sceneHeadings = [...document.querySelectorAll('.services-heading, .cases-heading, .contact-layout')];

function syncMethodMode() {
  lastFilmPosition = undefined;
  document.documentElement.classList.toggle('method-film-on', filmViewport.matches);
  if (!filmViewport.matches) {
    methodSteps.forEach(step => step.removeAttribute('aria-hidden'));
    methodVerbs.forEach(verb => verb.classList.remove('is-current'));
  }
  scheduleDraw();
}

function easeWindow(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function drawMethod() {
  if (!filmViewport.matches) return;

  const reel = methodReel.getBoundingClientRect();
  const frame = methodStage.offsetHeight;
  const lead = Math.min(180, frame * .24);
  const progress = clamp((lead - reel.top) / Math.max(1, reel.height - frame + lead));
  const position = progress * methodSteps.length;
  if (position === lastFilmPosition) return;
  lastFilmPosition = position;
  const current = Math.min(methodSteps.length - 1, Math.floor(position + .08));

  methodSteps.forEach((step, index) => {
    const local = position - index;
    const entrance = index === 0 ? 1 : easeWindow((local + .18) / .18);
    const exit = index === methodSteps.length - 1 ? 0 : easeWindow((local - .82) / .18);
    const titleIn = index === 0 ? 1 : easeWindow((local + .08) / .08);
    const titleOut = index === methodSteps.length - 1 ? 0 : easeWindow((local - .82) / .10);
    // The next assembly starts during the cut. Hold its final pose before leaving.
    const beat = index === 0 ? clamp(.14 + local) : clamp((local + .16) / 1.02);
    step.style.setProperty('--enter', entrance.toFixed(4));
    step.style.setProperty('--leave', exit.toFixed(4));
    step.style.setProperty('--beat', beat.toFixed(4));
    step.style.setProperty('--copy', (titleIn * (1 - titleOut)).toFixed(4));
    step.classList.toggle('on-stage', entrance > 0 && exit < 1);
    step.setAttribute('aria-hidden', String(index !== current));
    methodVerbs[index].classList.toggle('is-current', index === current);
  });
}

const clamp = (value) => Math.max(0, Math.min(1, value));
let scheduled = false;
let activeLink;
function updateMenuLabel() {
  const name = activeLink && activeLink.hash !== '#inicio' ? activeLink.textContent.trim() : 'Menu';
  menuButton.firstElementChild.textContent = menuButton.getAttribute('aria-expanded') === 'true' ? 'Fechar' : name;
}
function draw() {
  scheduled = false;
  const readingLine = window.innerHeight * 0.35;
  const chapter = navChapters.findLast(({ section }) => section.getBoundingClientRect().top <= readingLine);
  if (chapter?.link !== activeLink) {
    activeLink?.removeAttribute('aria-current');
    activeLink = chapter?.link;
    activeLink?.setAttribute('aria-current', 'location');
    updateMenuLabel();
  }
  if (!reducedMotion.matches) {
    const vh = window.innerHeight;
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
filmViewport.addEventListener('change', syncMethodMode);
syncMethodMode();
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
  if (!target?.matches('.service-group summary')) return;
  target.parentElement.open = true;
  return target;
}

function showSheetTarget(target, behavior = 'instant') {
  const sheet = target.closest('.slide-stage > section');
  if (!sheet) return;
  const start = sheet.parentElement.getBoundingClientRect().top + window.scrollY;
  const within = target.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
  const clearance = parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const lastViewport = Math.max(0, sheet.offsetHeight - window.innerHeight);
  window.scrollTo({ top: start + Math.min(lastViewport, Math.max(0, within - clearance)), behavior });
}

function restoreServiceAnchor() {
  const target = openLinkedService(window.location.hash);
  if (target && !reducedMotion.matches) showSheetTarget(target);
}
document.addEventListener('click', (event) => {
  const summary = event.target.closest('details[open] > summary');
  const sheet = summary?.closest('.slide-stage > section');
  if (sheet && !reducedMotion.matches && document.documentElement.classList.contains('has-slides')) {
    // Recolher o painel encurta o capítulo e pode trazer o próximo por cima do controle.
    window.requestAnimationFrame(() => {
      if (summary.parentElement.open) return;
      const start = sheet.parentElement.getBoundingClientRect().top + window.scrollY;
      const lastScroll = start + Math.max(0, sheet.offsetHeight - window.innerHeight);
      if (window.scrollY > lastScroll) window.scrollTo({ top: lastScroll, behavior: 'instant' });
    });
  }
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const target = openLinkedService(link.hash);
  if (!target || reducedMotion.matches) return;
  event.preventDefault();
  if (window.location.hash !== link.hash) window.history.pushState(null, '', link.hash);
  target.focus({ preventScroll: true });
  showSheetTarget(target, 'smooth');
});
window.addEventListener('hashchange', restoreServiceAnchor);
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) restoreServiceAnchor();
});
restoreServiceAnchor();
recordVisit();
