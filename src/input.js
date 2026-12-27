// One-thumb floating joystick, tap / second finger / Space for the skill, WASD and arrows on PC.
const RADIUS = 52, DEAD = 6, FULL = RADIUS * 0.7, TAP_MS = 220, TAP_PX = 10;
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export function createInput(el, { onFirst } = {}) {
  const stick = { active: false, x: 0, y: 0, dx: 0, dy: 0 };
  const held = new Set();
  let ptr = null, fire = false, first = false, mx = 0, mz = 0;
  const touched = () => { if (!first) { first = true; onFirst?.(); } };
  const trigger = () => { fire = true; };
  const release = () => { ptr = null; stick.active = false; stick.dx = stick.dy = mx = mz = 0; };

  el.style.touchAction = 'none';
  el.style.userSelect = el.style.webkitUserSelect = el.style.webkitTouchCallout = 'none';
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const opening = !first; // the touch that leaves the title is never a skill tap
    touched();
    if (ptr) { trigger(); return; }
    ptr = { id: e.pointerId, t: e.timeStamp, x: e.clientX, y: e.clientY, moved: 0, opening };
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    Object.assign(stick, { active: true, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== ptr?.id) return;
    ptr.moved = Math.max(ptr.moved, Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y));
    let dx = e.clientX - stick.x, dy = e.clientY - stick.y;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) { // the origin follows, so reversing is always short
      dx *= RADIUS / len; dy *= RADIUS / len;
      stick.x = e.clientX - dx; stick.y = e.clientY - dy;
    }
    stick.dx = dx; stick.dy = dy;
    const l = Math.min(len, RADIUS), m = l > DEAD ? Math.min(1, (l - DEAD) / (FULL - DEAD)) : 0;
    mx = m ? (dx / l) * m : 0; mz = m ? (dy / l) * m : 0;
  });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== ptr?.id) return;
    if (!ptr.opening && e.timeStamp - ptr.t < TAP_MS && ptr.moved < TAP_PX) trigger();
    release();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) el.addEventListener(type, (e) => { if (e.pointerId === ptr?.id) release(); });
  for (const type of ['contextmenu', 'touchmove', 'gesturestart', 'dblclick']) el.addEventListener(type, (e) => e.preventDefault(), { passive: false });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const skill = e.code === 'Space' || e.code === 'Enter';
    if (skill && e.target.closest?.('button,input')) return; // let focused UI controls work
    if (!skill && !KEYS[e.code]) return;
    e.preventDefault();
    const opening = !first;
    touched();
    if (!skill) held.add(e.code); else if (!e.repeat && !opening) trigger();
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); release(); fire = false; });

  return {
    stick, trigger,
    read(G) {
      let x = 0, z = 0;
      for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; }
      const len = Math.hypot(x, z);
      G.input.mx = len ? x / len : mx; G.input.mz = len ? z / len : mz;
      if (fire) { G.input.skill = true; fire = false; }
    },
  };
}
