/* global document, window */
const masthead = document.querySelector('.masthead');
const menuButton = masthead.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
const chapters = [masthead.querySelector('.brand'), ...navigation.querySelectorAll('a[href^="#"]')].map(link => ({
  link, section: document.querySelector(link.hash),
}));

function setMenu(open) {
  masthead.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  menuButton.firstElementChild.textContent = open ? 'Fechar' : 'Menu';
}

menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
window.matchMedia('(max-width: 850px)').addEventListener('change', () => setMenu(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && masthead.classList.contains('menu-open')) {
    setMenu(false);
    menuButton.focus();
  }
});
document.addEventListener('pointerdown', event => {
  if (masthead.classList.contains('menu-open') && !masthead.contains(event.target)) setMenu(false);
});
masthead.addEventListener('focusout', event => {
  if (event.relatedTarget && !masthead.contains(event.relatedTarget)) setMenu(false);
});
masthead.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || !masthead.classList.contains('menu-open')) return;
  setMenu(false);
  if (link.hash) {
    const destination = document.getElementById(link.hash.slice(1));
    destination?.setAttribute('tabindex', '-1');
    destination?.focus({ preventScroll: true });
  }
});
let activeLink;
let pending = false;
function updateNavigation() {
  pending = false;
  const line = window.innerHeight * .35;
  const current = chapters.findLast(({ section }) => section.getBoundingClientRect().top <= line)?.link;
  if (current === activeLink) return;
  activeLink?.removeAttribute('aria-current');
  current?.setAttribute('aria-current', 'location');
  activeLink = current;
}
function scheduleNavigation() {
  if (pending) return;
  pending = true;
  window.requestAnimationFrame(updateNavigation);
}
window.addEventListener('scroll', scheduleNavigation, { passive: true });
window.addEventListener('resize', scheduleNavigation);
window.addEventListener('pageshow', scheduleNavigation);
document.addEventListener('toggle', scheduleNavigation, true);
// Native smooth scrolling can target the fallback font's layout on a deep link.
// Keep the initial jump instant and let the browser anchor it while fonts load.
window.addEventListener('load', async () => {
  await document.fonts.ready;
  document.documentElement.classList.add('nav-ready');
  scheduleNavigation();
}, { once: true });

// Abra antes da navegação nativa, inclusive ao repetir a mesma âncora.
function openService(hash) {
  const target = document.getElementById(hash.slice(1));
  if (target?.matches('.service-group summary')) target.parentElement.open = true;
}
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    openService(link.hash);
  }
});
window.addEventListener('hashchange', () => openService(window.location.hash));
openService(window.location.hash);

function onApproach(element, callback, rootMargin = '0px') {
  if (!('IntersectionObserver' in window)) {
    callback(element);
    return;
  }
  const observer = new window.IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    callback(element);
  }, { rootMargin });
  observer.observe(element);
}

onApproach(document.querySelector('.method-reel'), reel => {
  for (const image of reel.querySelectorAll('image[data-src]')) {
    image.setAttribute('href', image.dataset.src);
  }
}, '1200px 0px');

for (const section of document.querySelectorAll('.service-circuit, .cost-comparison, .contact-layout, .story-layout, .services-heading')) {
  onApproach(section, element => element.classList.add('in-view'), '0px 0px -6%');
}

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

recordVisit();
