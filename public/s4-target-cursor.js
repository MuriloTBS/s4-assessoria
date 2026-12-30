/* global cancelAnimationFrame, document, getComputedStyle, matchMedia, performance, requestAnimationFrame, window */
// TargetCursor, adapted from React Bits for the standalone landing page.
// License: ./react-bits-license.txt
/* global document, window, matchMedia, getComputedStyle, cancelAnimationFrame, requestAnimationFrame, performance */
const cursor = document.querySelector('.target-cursor');
const corners = [...cursor.querySelectorAll('.target-cursor__corner')];
const dot = cursor.querySelector('.target-cursor__dot');
const enabled = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
const targets = 'a[href], button:enabled, summary';
const quarterTurn = Math.PI / 2;
const settleTime = 550;
const point = { x: 0, y: 0 };
let target = null;
let targetRadius = 2;
let tilt = 0;
let pressed = false;
let request = 0;
let lastTime = 0;
let settleUntil = 0;

function spring(value) {
  return { value, velocity: 0 };
}
const centerX = spring(0);
const centerY = spring(0);
const halfWidth = spring(15);
const halfHeight = spring(15);
const turn = spring(0);
const radius = spring(2);
const squeeze = spring(0);

function advance(state, goal, frequency, damping, dt) {
  const step = dt / 2;
  for (let i = 0; i < 2; i++) {
    state.velocity += (frequency * frequency * (goal - state.value) - damping * state.velocity) * step;
    state.value += state.velocity * step;
  }
}

function updateTarget(element) {
  const next = element?.closest(targets) ?? null;
  if (next === target) return;
  target = next;
  if (target) {
    targetRadius = Math.min(12, 6 + (parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0));
  }
}

function hide() {
  cursor.hidden = true;
  document.documentElement.classList.remove('target-cursor-active');
  cancelAnimationFrame(request);
  request = lastTime = 0;
  tilt = 0;
  Object.assign(turn, spring(0));
  target = null;
  pressed = false;
}

function draw(now) {
  const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.032) : 1 / 60;
  lastTime = now;
  if (target && !target.isConnected) updateTarget(document.elementFromPoint(point.x, point.y));
  const rect = target?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : point.x;
  const y = rect ? rect.top + rect.height / 2 : point.y;
  advance(centerX, x + (point.x - x) * 0.04, rect ? 28 : 42, rect ? 54 : 82, dt);
  advance(centerY, y + (point.y - y) * 0.04, rect ? 28 : 42, rect ? 54 : 82, dt);
  advance(halfWidth, rect ? rect.width / 2 + 5 : 15, 28, 54, dt);
  advance(halfHeight, rect ? rect.height / 2 + 5 : 15, 28, 54, dt);
  advance(radius, rect ? targetRadius : 2, 23, 46, dt);
  advance(squeeze, pressed ? 1 : 0, 30, 58, dt);
  tilt *= Math.exp(-dt * 12);
  advance(turn, rect ? 0 : tilt, 24, 46, dt);

  const scale = 1 - squeeze.value * 0.08;
  const w = Math.max(0, halfWidth.value) * scale;
  const h = Math.max(0, halfHeight.value) * scale;
  const cos = Math.cos(turn.value);
  const sin = Math.sin(turn.value);
  corners.forEach((corner, i) => {
    const dx = i === 1 || i === 2 ? w : -w;
    const dy = i >= 2 ? h : -h;
    const px = centerX.value + dx * cos - dy * sin;
    const py = centerY.value + dx * sin + dy * cos;
    corner.style.transform = `translate3d(${px}px,${py}px,0) rotate(${turn.value + i * quarterTurn}rad)`;
  });
  cursor.style.setProperty('--target-radius', Math.max(0, radius.value).toFixed(2) + 'px');
  dot.style.transform = `translate3d(${point.x}px,${point.y}px,0) translate(-50%,-50%) scale(${1 - squeeze.value * 0.2})`;
  if (now < settleUntil) {
    request = requestAnimationFrame(draw);
  } else {
    request = lastTime = 0;
  }
}

function wake() {
  settleUntil = performance.now() + settleTime;
  if (!request) request = requestAnimationFrame(draw);
}

function track(event) {
  if (!enabled.matches || event.pointerType !== 'mouse' || event.clientX >= document.documentElement.clientWidth) {
    if (!cursor.hidden) hide();
    return;
  }
  if (!cursor.hidden) tilt = Math.max(-0.12, Math.min(0.12, (event.clientX - point.x) * 0.012));
  point.x = event.clientX;
  point.y = event.clientY;
  updateTarget(event.target);
  if (cursor.hidden) {
    Object.assign(centerX, spring(point.x));
    Object.assign(centerY, spring(point.y));
    Object.assign(halfWidth, spring(15));
    Object.assign(halfHeight, spring(15));
    Object.assign(squeeze, spring(0));
    cursor.hidden = false;
    settleUntil = performance.now() + settleTime;
    draw(performance.now());
    document.documentElement.classList.add('target-cursor-active');
    return;
  }
  wake();
}

function refreshTarget() {
  if (cursor.hidden) return;
  updateTarget(document.elementFromPoint(point.x, point.y));
  wake();
}

window.addEventListener('pointermove', track, { passive: true });
window.addEventListener('pointerdown', event => {
  track(event);
  pressed = !cursor.hidden && event.button === 0;
}, { passive: true });
window.addEventListener('pointerup', () => {
  if (!pressed) return;
  pressed = false;
  wake();
}, { passive: true });
window.addEventListener('scroll', refreshTarget, { passive: true, capture: true });
window.addEventListener('resize', refreshTarget, { passive: true });
document.documentElement.addEventListener('pointerleave', hide);
window.addEventListener('pointercancel', hide);
window.addEventListener('blur', hide);
window.addEventListener('pagehide', hide);
window.addEventListener('keydown', event => { if (event.key === 'Tab') hide(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
enabled.addEventListener('change', hide);
