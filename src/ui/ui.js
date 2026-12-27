// Interface: DOM over the canvas. Reads G, never changes the simulation (except its own G.flags.ui).
import { LAND, ownedCount, on } from '../sim/core.js';
import { loadSave } from './save.js';

const svg = (d, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${d}</svg>`;
const ICON = {
  ember: svg('<path d="M12 2c1 5 7 7 7 13a7 7 0 01-14 0c0-3 2-5 3-7 0 2 1 3 2 3 2-2 1-6 2-9z"/>', 'ember'),
  ore: svg('<path d="M12 2l8 7-8 13L4 9z"/>', 'ore'),
  sound: svg('<path d="M4 9h4l6-5v16l-6-5H4z"/><path d="M17 8c2 2 2 6 0 8" fill="none" stroke="currentColor" stroke-width="2"/>'),
  mute: svg('<path d="M4 9h4l6-5v16l-6-5H4z"/><path d="M16 9l6 6m0-6l-6 6" stroke="currentColor" stroke-width="2"/>'),
  pause: svg('<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>'),
  arrow: svg('<path d="M22 12L6 3l4 9-4 9z"/>'),
  rift: svg('<path d="M14 2L5 14h5l-1 8 10-13h-6z"/>'),
  kin: svg('<path d="M9 2h6l1 5-4 2-4-2zM6 10l6 2 6-2 2 7-4 1v4h-3v-4h-2v4H8v-4l-4-1z"/>'),
  moon: svg('<path d="M15 2a10 10 0 100 20a13 13 0 010-20z"/>'),
};
const SKILL = { rift: 'Riftstep', kin: 'Stone Kin', moon: 'Harvest Moon' };
const PEDESTAL = { rift: 'dash through them', kin: 'a decoy. Tap again to blow it up', moon: 'fight to charge it, then unleash' };
const INFUSED = {
  rift: { shiny: 'Kills give time back, your path burns', void: 'The far end pulls them in' },
  kin: { shiny: 'Throws shots back, heals you close by', void: 'Drags them in, leaves an echo' },
  moon: { shiny: 'Blades fly on when it ends', void: 'Ends the weak, kills prolong it' },
};

function el(parent, cls, html = '', tag = 'div') {
  const e = document.createElement(tag);
  e.className = cls; e.innerHTML = html;
  parent.append(e); return e;
}
// Every DOM write goes through these, so nothing is touched while unchanged.
const changed = (e, k, v) => ((e.c ||= {})[k] === v ? false : ((e.c[k] = v), true));
const show = (e, b) => { if (changed(e, 'h', !b)) e.hidden = !b; };
const text = (e, v) => { if (changed(e, 't', v)) e.textContent = v; };
const cls = (e, name, b) => { if (changed(e, '.' + name, !!b)) e.classList.toggle(name, !!b); };
const style = (e, k, v) => { if (changed(e, k, v)) e.style.setProperty(k, v); };
const move = (e, x, y, extra = '') => style(e, 'transform', `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)${extra}`);

export function createUI({ root, G, view, input, audio, actions }) {
  const flags = (G.flags.ui ||= {});
  let W = innerWidth, H = innerHeight;
  addEventListener('resize', () => { W = innerWidth; H = innerHeight; });

  function button(parent, c, label, html, click) {
    const b = el(parent, c, html, 'button');
    b.type = 'button'; if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', (e) => { if (e.detail) b.blur(); click(b); }); // blur so Space goes back to the skill
    return b;
  }
  // "New game" needs a second tap within 3 s.
  function newGame(parent, c) {
    let armed = 0;
    return button(parent, c, '', 'New game', (b) => {
      if (armed) return actions.restart();
      b.textContent = 'Sure?';
      armed = setTimeout(() => { armed = 0; b.textContent = 'New game'; }, 3000);
    });
  }

  // ---- static elements, bottom to top
  const vignette = el(root, 'vignette');
  const pool = el(root, 'world');
  const hpBox = el(pool, 'float', '<div class="hp"><i></i></div>'), hpBar = hpBox.firstChild;
  const stick = el(pool, 'float', '<div class="stick"></div>'), knob = el(pool, 'float', '<div class="knob"></div>');
  const fade = el(root, 'fade', '<div>The fire remembers you</div><small></small>'), lost = fade.lastChild;
  const res = el(root, 'res');
  const counters = ['ember', 'ore'].map((k) => {
    const s = el(res, '', ICON[k] + '<b></b>', 'span'); s.setAttribute('aria-label', k);
    return { k, s, b: s.lastChild, v: -1 };
  });
  const boss = el(root, 'boss', '<div></div><div class="bar"><i></i></div>');
  const bossName = boss.firstChild, bossFill = boss.lastChild.firstChild;
  const waves = el(root, 'waves');
  const banner = el(root, 'banner', '<h2></h2><p></p>');
  banner.setAttribute('role', 'status');
  const skillBtn = el(root, 'skill', '<span class="fill"></span><span class="sweep"></span><span class="icon"></span><span class="pips"></span>', 'button');
  skillBtn.type = 'button';
  const [skillFill, skillSweep, skillIcon, pips] = skillBtn.children;
  skillBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input.trigger(); });
  skillBtn.addEventListener('click', (e) => { if (!e.detail) input.trigger(); }); // keyboard activation
  const skillHint = el(root, 'skillhint', 'Tap anywhere to use it');

  const hasSave = !!loadSave();
  const title = el(root, 'title', `<h1>Nobody's Kingdom</h1><div class="drag"><div class="thumb"><i></i></div>${!hasSave ? 'Drag to move' : G.phase === 'won' ? 'Drag to stay a while' : 'Drag to continue'}</div><div class="keys">WASD or drag. Space for your skill</div>`);
  if (hasSave) newGame(title, '');

  const tools = el(root, 'tools');
  if (flags.muted) audio.setMuted(true);
  const soundButtons = [];
  function toggleSound() {
    audio.setMuted(!audio.muted); flags.muted = !!audio.muted;
    syncSound();
  }
  function syncSound() {
    for (const [b, word] of soundButtons) {
      b.innerHTML = word ? (audio.muted ? 'Sound: off' : 'Sound: on') : audio.muted ? ICON.mute : ICON.sound;
      b.setAttribute('aria-label', audio.muted ? 'Turn sound on' : 'Turn sound off');
    }
  }
  soundButtons.push([button(tools, '', 'Sound', '', toggleSound), false]);
  button(tools, '', 'Pause', ICON.pause, () => setPause(true));

  let pause = null, end = null, endIn = -1;
  function overlay(label) {
    const o = el(root, 'overlay');
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', label);
    return o;
  }
  function setPause(p) {
    if (!actions.started || p === !!pause || (p && end)) return;
    actions.setPaused(p);
    if (!p) { soundButtons.length = 1; pause.remove(); pause = null; return; }
    pause = overlay('Paused');
    el(pause, '', 'Paused', 'h2');
    const resume = button(pause, '', '', 'Resume', () => setPause(false));
    soundButtons.push([button(pause, '', '', '', toggleSound), true]);
    newGame(pause, '');
    syncSound(); resume.focus({ preventScroll: true });
  }
  syncSound();
  addEventListener('keydown', (e) => { if (!e.repeat && (e.key === 'Escape' || e.key.toLowerCase() === 'p')) setPause(!pause); });

  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });

  function showEnd() {
    const s = Math.floor(G.t);
    end = overlay('The end');
    el(end, '', 'The throne is still empty. Good.', 'h2');
    el(end, '', [
      ['Time', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`], ['Kills', G.stats.kills], ['Falls', G.stats.deaths],
      ['Lands', ownedCount(G)], ['Discoveries', `${Object.keys(G.flags.combos || {}).length} / 5`],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join(''), 'dl');
    if (!flags.secret) el(end, '', 'Something out there is still waiting.', 'p');
    button(end, '', '', 'Stay a while', () => { end.remove(); end = null; }).focus({ preventScroll: true });
    button(end, '', '', 'Begin again', () => actions.restart());
  }

  // ---- banner queue: one at a time, stale ones are dropped
  let clock = 0, current = null, bannerBox = null;
  const queue = [];
  function say(head, sub = '', keep = 7, still = () => true) {
    if (current?.head === head || queue.some((q) => q.head === head)) return;
    queue.push({ head, sub, still, until: clock + keep });
  }
  function updateBanner() {
    if (current && !current.still()) current.end = Math.min(current.end, clock);
    if (current && clock >= current.end) { cls(banner, 'on', false); if (clock >= current.end + 0.35) current = null; }
    while (!current && queue.length) {
      const q = queue.shift();
      if (q.until < clock || !q.still()) continue;
      current = q; q.end = clock + 2.6;
      text(banner.firstChild, typeof q.head === 'function' ? q.head() : q.head); text(banner.lastChild, q.sub);
      cls(banner, 'on', true);
      bannerBox = { x0: 0, x1: W, y0: banner.offsetTop, y1: banner.offsetTop + banner.offsetHeight };
    }
  }
  const hit = {}; // land id -> UI time of the last beacon hit
  const bossTitle = () => G.boss?.name || 'It has come';
  on(G, 'landClaimed', (e) => say(LAND[e.id].name, LAND[e.id].blurb, 20));
  on(G, 'combo', (e) => { if (e.first) say('Discovered: ' + e.name, '', 30); });
  on(G, 'raidStart', () => say('They are coming for your lights'));
  on(G, 'beaconOut', (e) => say(LAND[e.id].name + ' has gone dark', 'Stand by its lantern'));
  on(G, 'beaconHit', (e) => (hit[e.id] = clock));
  on(G, 'waveStart', (e) => say(`Wave ${e.n} of ${e.of}`));
  on(G, 'bossSpawn', () => say(bossTitle));
  on(G, 'bossIntro', () => say(bossTitle));
  on(G, 'skillUnlock', () => say('Choose a power at the fire', '', 20, () => !G.skill.id));
  on(G, 'skillUse', () => (flags.used = true));
  on(G, 'infuse', (e) => say(`${e.kind === 'void' ? 'Void' : 'Shiny'} ${SKILL[e.id]}`, INFUSED[e.id]?.[e.kind], 20));
  on(G, 'secretFound', () => { flags.secret = true; say('Nobody remembers you.', '', 30); });
  on(G, 'won', () => (endIn = 1.5));

  // ---- pooled world labels and edge arrows
  const tags = new Map();
  function tag(key) {
    let t = tags.get(key);
    if (!t) {
      t = el(pool, 'float', '<div class="tag"><div class="hint">Stand here to claim</div><div class="name"></div><div class="blurb"></div><div class="price"></div></div>');
      [t.hint, t.name, t.blurb, t.price] = t.firstChild.children;
      tags.set(key, t);
    }
    return t;
  }
  const arrows = [];
  let nArrows = 0;
  const onScreen = (p, m = 0) => p.visible && p.x > m && p.x < W - m && p.y > m && p.y < H - m;
  function arrow(o, gold) {
    if (onScreen(view.project(o.x, 0.5, o.z), 8) || nArrows >= 8) return;
    // direction from the hero in world space: the camera looks along -z, tilted
    const dx = o.x - G.hero.x, dy = (o.z - G.hero.z) * 0.75;
    const k = Math.min((W / 2 - 24) / (Math.abs(dx) || 1e-6), (H / 2 - (dy < 0 ? 112 : 120)) / (Math.abs(dy) || 1e-6));
    const a = (arrows[nArrows] ||= el(pool, 'float', `<div class="arrow">${ICON.arrow}</div>`));
    nArrows++; show(a, true);
    cls(a.firstChild, 'gold', gold);
    move(a, W / 2 + dx * k, H / 2 + dy * k, ` rotate(${Math.atan2(dy, dx).toFixed(2)}rad)`);
  }
  // Above the anchor if free, else above or below whatever is in the way; no room = not shown.
  // The size is read only when the content changes.
  function place(t, at, key, taken) {
    show(t, true);
    if (changed(t, 'size', key + W)) { t.w = t.firstChild.offsetWidth; t.h = t.firstChild.offsetHeight; }
    const x = Math.max(t.w / 2 + 6, Math.min(W - t.w / 2 - 6, at.x)), y = at.y - 8;
    const hits = (bottom) => taken.some((r) => x + t.w / 2 > r.x0 && x - t.w / 2 < r.x1 && bottom > r.y0 && bottom - t.h < r.y1);
    const spots = [y, ...taken.flatMap((r) => [r.y0 - 4, r.y1 + t.h + 4])]
      .filter((v) => Math.abs(v - y) < 170 && v <= H && !hits(v)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
    if (!spots.length) return;
    t.used = true;
    taken.push({ x0: x - t.w / 2, x1: x + t.w / 2, y0: spots[0] - t.h, y1: spots[0] });
    move(t, x, spots[0]);
  }
  const near = (o, r) => (o.x - G.hero.x) ** 2 + (o.z - G.hero.z) ** 2 < r * r;

  let hpHold = 0, lastEmber = G.res.ember, emberAtDeath = 0;

  function update(dt) {
    const h = G.hero, sk = G.skill, playing = actions.started;
    if (!pause) clock += dt;
    cls(title, 'gone', playing);
    show(tools, playing);

    for (const c of counters) {
      const v = G.res[c.k], seen = v > 0 || G.stats[c.k === 'ember' ? 'embers' : 'ore'] > 0;
      show(c.s, seen);
      if (c.v === v) continue;
      if (c.v >= 0 && seen) c.s.animate?.([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 220);
      c.v = v; text(c.b, String(Math.floor(v)));
    }

    // hero health
    const ratio = Math.max(0, h.hp / h.maxHp), low = !h.dead && ratio < 0.3;
    if (ratio < 1 || G.enemies.some((e) => !e.dead && near(e, 4))) hpHold = 2; else hpHold -= dt;
    const hpAt = view.project(h.x, 2.2, h.z);
    show(hpBox, playing && !h.dead && hpHold > 0 && hpAt.visible);
    if (!hpBox.hidden) { move(hpBox, hpAt.x, hpAt.y); style(hpBar.firstChild, 'transform', `scaleX(${ratio.toFixed(2)})`); cls(hpBar, 'low', low); }
    cls(vignette, 'on', low);

    if (h.dead) {
      if (!fade.c['.on']) emberAtDeath = lastEmber;
      const n = Math.max(0, Math.floor(emberAtDeath - G.res.ember));
      if (changed(lost, 'n', n)) lost.innerHTML = n ? `-${n} ${ICON.ember}` : '';
    } else lastEmber = G.res.ember;
    cls(fade, 'on', h.dead);

    const s = input.stick;
    show(stick, s.active); show(knob, s.active);
    if (s.active) {
      const k = Math.min(1, 44 / (Math.hypot(s.dx, s.dy) || 1));
      move(stick, s.x, s.y); move(knob, s.x + s.dx * k, s.y + s.dy * k);
    }

    // land pads and pedestals
    for (const t of tags.values()) t.used = false;
    nArrows = 0;
    // boxes no label may overprint: the resource row, the hero, then each placed label
    const taken = [{ x0: 0, x1: W, y0: 0, y1: 48 }];
    if (bannerBox && banner.c['.on']) taken.push(bannerBox);
    if (playing) { const feet = view.project(h.x, 0, h.z); taken.push({ x0: hpAt.x - 24, x1: hpAt.x + 24, y0: hpAt.y - 4, y1: feet.y + 6 }); }
    const d2 = (o) => (o.x - h.x) ** 2 + (o.z - h.z) ** 2;

    let pedestal = null, offPedestal = null;
    for (const p of playing ? G.pedestals : []) {
      if (!onScreen(view.project(p.x, 1.4, p.z))) offPedestal ||= p;
      else if (near(p, 3.5) && (!pedestal || d2(p) < d2(pedestal))) pedestal = p;
    }
    if (pedestal) {
      const t = tag('ped:' + pedestal.id);
      show(t.hint, false); show(t.price, false);
      text(t.name, SKILL[pedestal.id]); text(t.blurb, PEDESTAL[pedestal.id]);
      place(t, view.project(pedestal.x, 1.4, pedestal.z), '', taken);
    }
    if (sk.unlocked && !sk.id && offPedestal) arrow(offPedestal, true);

    let target = null, visiblePad = false, named = false;
    for (const p of playing ? [...G.pads].sort((a, b) => d2(a) - d2(b)) : []) {
      const at = view.project(p.x, 0.3, p.z);
      if (!onScreen(at)) { if (p.canAfford) target ||= p; continue; }
      if (p.canAfford) visiblePad = true;
      const t = tag('pad:' + p.id), L = LAND[p.id], full = !named && !pedestal && near(p, 4);
      named ||= full;
      const hint = !pedestal && p.canAfford && ownedCount(G) === 0;
      show(t.hint, hint); show(t.name, full); show(t.blurb, full); show(t.price, true);
      text(t.name, L.name); text(t.blurb, L.blurb);
      const left = [0, 1].map((i) => Math.max(0, Math.ceil(p.cost[i] - p.paid[i])));
      if (changed(t.price, 'v', left.join())) t.price.innerHTML = ['ember', 'ore'].map((k, i) => (left[i] ? `<span>${ICON[k]} ${left[i]}</span>` : '')).join('');
      cls(t.price, 'poor', !p.canAfford);
      place(t, at, `${hint}${full}${left}`, taken);
    }
    if (target && !visiblePad) arrow(target, true);
    for (const t of tags.values()) show(t, t.used);

    if (playing) {
      if (G.boss && !G.boss.dead) arrow(G.boss, false);
      for (const id in hit) if (clock - hit[id] < 2) arrow(G.lands[id], false);
      for (const e of G.enemies) if (e.kind === 'raider' && !e.dead) arrow(e, false);
    }
    for (let i = nArrows; i < arrows.length; i++) show(arrows[i], false);

    // skill button
    show(skillBtn, playing && !!sk.id);
    show(skillHint, playing && !!sk.id && !flags.used);
    if (sk.id) {
      if (changed(skillIcon, 'id', sk.id)) { skillIcon.innerHTML = ICON[sk.id]; skillBtn.setAttribute('aria-label', 'Use ' + SKILL[sk.id]); }
      if (changed(skillBtn, 'inf', sk.infusion[sk.id] || '')) skillBtn.dataset.inf = sk.infusion[sk.id] || '';
      const sweep = sk.cd > 0 && sk.cdMax > 0 ? Math.round((sk.cd / sk.cdMax) * 90) * 4 : 0;
      style(skillSweep, 'background', sweep ? `conic-gradient(transparent ${360 - sweep}deg, rgba(3,6,18,.72) 0)` : 'none');
      const fill = sk.id === 'moon' && sk.chargeMax ? Math.round(Math.min(1, sk.charge / sk.chargeMax) * 50) * 2 : 0;
      style(skillFill, 'clip-path', `inset(${100 - fill}% 0 0 0)`);
      const max = sk.id === 'rift' ? sk.chargeMax : 0;
      if (changed(pips, 'n', max)) pips.innerHTML = '<i></i>'.repeat(max);
      [...pips.children].forEach((p, i) => { cls(p, 'on', i < Math.floor(sk.charge)); });
      cls(skillBtn, 'ready', sk.ready); cls(skillBtn, 'off', !sk.ready);
    }

    // boss and siege
    const b = G.boss && !G.boss.dead ? G.boss : null;
    show(boss, playing && !!b);
    if (b) { text(bossName, bossTitle()); style(bossFill, 'transform', `scaleX(${Math.max(0, b.hp / b.maxHp).toFixed(3)})`); cls(boss, 'p2', b.phase === 2); }
    const siege = playing && G.phase === 'siege' && G.siege;
    show(waves, !!siege);
    if (siege && changed(waves, 'w', `${siege.wave}/${siege.waves}`))
      waves.innerHTML = 'wave ' + Array.from({ length: siege.waves }, (_, i) => `<i class="${i < siege.wave ? 'on' : ''}"></i>`).join('');

    updateBanner();
    if (endIn > 0 && !pause && (endIn -= dt) <= 0) { setPause(false); showEnd(); }
  }
  return { update };
}
