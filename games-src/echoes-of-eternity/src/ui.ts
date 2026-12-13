/** DOM user interface: panels, HUD, prompts, toasts, the command wheel and touch controls. */
import { input, isTouch, Action } from './input';
import { audio } from './audio';

type Child = Node | string | null | undefined | false;
export function h(tag: string, attrs: Record<string, any> = {}, ...children: (Child | Child[])[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

export interface ButtonSpec { label: string; onClick: () => void; primary?: boolean; danger?: boolean; disabled?: boolean; small?: boolean; hint?: string }
export function btn(b: ButtonSpec) {
  return h('button', {
    class: [b.primary && 'primary', b.danger && 'danger', b.small && 'small'].filter(Boolean).join(' '),
    disabled: b.disabled, title: b.hint,
    onclick: () => { audio.unlock(); audio.sfx('ui'); b.onClick(); },
  }, b.label);
}

const root = () => document.getElementById('ui')!;
interface Layer { el: HTMLElement; closable: boolean; onClose?: () => void }
const layers: Layer[] = [];

function refreshMenuState() {
  const open = layers.length > 0;
  root().hidden = !open;
  input.menuOpen = open;
  if (open) input.releaseAll();
  document.body.classList.toggle('menu-open', open);
}

export const ui = {
  onAnyOpen: null as null | ((open: boolean) => void),

  /** Show a panel; replaces nothing, stacks on top. Returns a close function. */
  open(content: HTMLElement, opts: { closable?: boolean; onClose?: () => void; wide?: boolean; className?: string } = {}) {
    const panel = h('div', { class: ['panel', opts.wide && 'wide', opts.className].filter(Boolean).join(' '), role: 'dialog' }, content);
    const layer: Layer = { el: panel, closable: !!opts.closable, onClose: opts.onClose };
    layers.forEach((l) => (l.el.hidden = true));
    layers.push(layer);
    root().appendChild(panel);
    refreshMenuState();
    this.onAnyOpen?.(true);
    setTimeout(() => {
      const first = panel.querySelector<HTMLElement>('button.primary:not([disabled])') || panel.querySelector<HTMLElement>('button:not([disabled])');
      if (!isTouch()) first?.focus({ preventScroll: true });
    }, 30);
    const close = () => {
      const i = layers.indexOf(layer);
      if (i < 0) return;
      layers.splice(i, 1);
      panel.remove();
      const top = layers[layers.length - 1];
      if (top) top.el.hidden = false;
      refreshMenuState();
      if (!layers.length) this.onAnyOpen?.(false);
      layer.onClose?.();
    };
    (panel as any)._close = close;
    return close;
  },

  closeTop() {
    const top = layers[layers.length - 1];
    if (top && top.closable) (top.el as any)._close();
  },
  closeAll() {
    while (layers.length) (layers[layers.length - 1].el as any)._close();
  },
  get isOpen() { return layers.length > 0; },

  toast(text: string, ms = 3200) {
    const t = document.getElementById('toast')!;
    const item = h('div', { class: 'toast-item' }, text);
    t.appendChild(item);
    setTimeout(() => item.classList.add('out'), ms);
    setTimeout(() => item.remove(), ms + 500);
    while (t.children.length > 3) t.firstChild?.remove();
  },

  banner(title: string, sub = '', ms = 2600) {
    const b = document.getElementById('banner')!;
    b.innerHTML = '';
    b.append(h('div', { class: 'banner-title' }, title), sub ? h('div', { class: 'banner-sub' }, sub) : '');
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout((b as any)._t);
    (b as any)._t = setTimeout(() => { b.classList.remove('show'); (b as any)._t = setTimeout(() => { b.innerHTML = ''; }, 900); }, ms);
  },

  prompt(text: string | null) {
    const p = document.getElementById('prompt')!;
    if (!text) { p.hidden = true; return; }
    p.hidden = false;
    p.textContent = text;
  },

  fade(on: boolean) {
    document.getElementById('fade')!.classList.toggle('on', on);
  },

  /** Line-by-line scene (camp scenes, endings, intro). */
  scene(title: string, lines: string[], onDone: () => void, kicker = '') {
    let i = 0;
    const body = h('div', { class: 'scene-lines' });
    const next = btn({ label: 'Continue', primary: true, onClick: () => step() });
    const content = h('div', {}, kicker ? h('p', { class: 'kicker' }, kicker) : '', h('h2', {}, title), body, h('div', { class: 'row' }, next));
    let close: () => void = () => {};
    const step = () => {
      if (i >= lines.length) { close(); onDone(); return; }
      body.appendChild(h('p', { class: 'prose line-in' }, lines[i]));
      i++;
      next.textContent = i >= lines.length ? 'Close' : 'Continue';
      body.scrollTop = body.scrollHeight;
    };
    close = this.open(content, { className: 'scene' });
    step();
  },

  // ---------- Command wheel ----------
  wheelEl: null as HTMLElement | null,
  wheelOptions: [] as { id: string; label: string; sub: string; enabled: boolean; color: string; key: string }[],
  wheelHighlight: -1,
  openWheel(options: { id: string; label: string; sub: string; enabled: boolean; color: string; key: string }[], onPick: (id: string | null) => void) {
    this.closeWheel();
    this.wheelOptions = options;
    this.wheelHighlight = -1;
    const n = options.length;
    const ring = h('div', { class: 'wheel-ring' });
    options.forEach((o, i) => {
      const a = (-90 + (360 / n) * i) * (Math.PI / 180);
      const el = h('button', {
        class: 'wheel-opt' + (o.enabled ? '' : ' off'), disabled: !o.enabled,
        style: { left: `calc(50% + ${Math.cos(a) * 118}px)`, top: `calc(50% + ${Math.sin(a) * 118}px)`, borderColor: o.color },
        onpointerup: (e: Event) => { e.stopPropagation(); if (o.enabled) { audio.sfx('confirm'); onPick(o.id); } },
      }, h('b', {}, o.label), h('small', {}, o.sub), h('i', { class: 'wk' }, o.key));
      ring.appendChild(el);
    });
    ring.appendChild(h('div', { class: 'wheel-center' }, h('div', {}, 'Time slows'), h('small', {}, isTouch() ? 'Tap a command' : 'Pick a command, or Tab to close')));
    const wrap = h('div', { class: 'wheel', onpointerup: (e: Event) => { if (e.target === wrap) onPick(null); } }, ring);
    document.body.appendChild(wrap);
    this.wheelEl = wrap;
  },
  highlightWheel(i: number) {
    if (!this.wheelEl) return;
    this.wheelHighlight = i;
    this.wheelEl.querySelectorAll('.wheel-opt').forEach((el, k) => el.classList.toggle('hl', k === i));
  },
  closeWheel() {
    this.wheelEl?.remove();
    this.wheelEl = null;
  },

  // ---------- HUD ----------
  hudVisible(on: boolean) {
    document.getElementById('hud')!.hidden = !on;
  },
  touchVisible(on: boolean) {
    document.getElementById('touch')!.hidden = !(on && isTouch());
  },
  setHud(d: {
    hp: number; maxHp: number; ward: number; focus: number; duo: number; duoReady: boolean; duoName: string; pulseCd: number; pulseMax: number; pulseOff: boolean;
    stance: string; stanceColor: string; room: string; fragments: number; companions: { name: string; hp: number; max: number; color: string; down: boolean }[];
    boss?: { name: string; hp: number; max: number; brk: number; brkMax: number } | null; inRun: boolean;
  }) {
    const $ = (id: string) => document.getElementById(id)!;
    $('hp-fill').style.width = `${Math.max(0, (d.hp / d.maxHp) * 100)}%`;
    $('hp-ward').style.width = `${Math.min(100, (d.ward / d.maxHp) * 100)}%`;
    $('hp-text').textContent = `${Math.ceil(Math.max(0, d.hp))} / ${d.maxHp}`;
    $('focus-fill').style.width = `${d.focus}%`;
    $('focus').classList.toggle('ready', d.focus >= 50);
    $('duo-fill').style.width = `${d.duo}%`;
    $('duo').classList.toggle('ready', d.duoReady);
    $('duo-label').textContent = d.duoName;
    $('duo').hidden = !d.duoName;
    const p = $('pulse');
    p.classList.toggle('cool', d.pulseCd > 0);
    p.classList.toggle('off', d.pulseOff);
    p.style.setProperty('--pct', `${d.pulseOff ? 0 : 100 - (d.pulseCd / d.pulseMax) * 100}%`);
    $('stance').textContent = d.stance;
    $('stance').style.borderColor = d.stanceColor;
    $('room').textContent = d.room;
    $('run-frag').textContent = d.inRun ? `${d.fragments} fragment${d.fragments === 1 ? '' : 's'}` : '';
    const comp = $('comps');
    comp.innerHTML = '';
    d.companions.forEach((c) => comp.appendChild(h('div', { class: 'comp' + (c.down ? ' down' : '') }, h('span', { style: { color: c.color } }, c.name), h('i', {}, h('b', { style: { width: `${(c.hp / c.max) * 100}%`, background: c.color } })))));
    const boss = $('boss');
    if (d.boss) {
      boss.hidden = false;
      $('boss-name').textContent = d.boss.name;
      $('boss-fill').style.width = `${Math.max(0, (d.boss.hp / d.boss.max) * 100)}%`;
      $('boss-brk').style.width = `${Math.min(100, (d.boss.brk / d.boss.brkMax) * 100)}%`;
    } else boss.hidden = true;
  },

  // ---------- Touch controls ----------
  buildTouch() {
    const t = document.getElementById('touch')!;
    const stick = h('div', { class: 'stick-zone' });
    const base = h('div', { class: 'stick-base' });
    const knob = h('div', { class: 'stick-knob' });
    base.appendChild(knob);
    stick.appendChild(base);
    let sid: number | null = null; let ox = 0; let oy = 0;
    stick.addEventListener('pointerdown', (e) => {
      audio.unlock();
      input.device = 'touch';
      sid = e.pointerId; ox = e.clientX; oy = e.clientY;
      base.style.left = `${ox}px`; base.style.top = `${oy}px`; base.classList.add('on');
      stick.setPointerCapture(e.pointerId);
      input.touchStick.active = true;
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const len = Math.hypot(dx, dy); const max = 56;
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      input.touchStick.x = dx / max; input.touchStick.y = dy / max;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== sid) return;
      sid = null; input.touchStick.active = false; input.touchStick.x = input.touchStick.y = 0;
      knob.style.transform = ''; base.classList.remove('on');
    };
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);
    t.appendChild(stick);

    const pad = h('div', { class: 'tbuttons' });
    const mk = (cls: string, label: string, action: Action) => {
      const b = h('button', { class: 'tb ' + cls, 'aria-label': label }, h('span', {}, label));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); input.device = 'touch'; input.press(action); input.hold(action, true); b.classList.add('down'); });
      const up = () => { input.hold(action, false); b.classList.remove('down'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
      pad.appendChild(b);
      return b;
    };
    mk('t-light', 'Strike', 'light');
    mk('t-heavy', 'Heavy', 'heavy');
    mk('t-dodge', 'Dodge', 'dodge');
    mk('t-pulse', 'Pulse', 'pulse');
    mk('t-focus', 'Focus', 'focus');
    mk('t-wheel', 'Wheel', 'wheel');
    t.appendChild(pad);
    const pause = h('button', { class: 'tb t-pause', 'aria-label': 'Pause' }, '❚❚');
    pause.addEventListener('pointerdown', (e) => { e.preventDefault(); input.press('pause'); });
    t.appendChild(pause);
  },
  setTouchMode(mode: 'hub' | 'run' | 'aim' | 'off') {
    const t = document.getElementById('touch')!;
    this.touchVisible(mode !== 'off');
    t.dataset.mode = mode;
    const light = t.querySelector('.t-light span');
    if (light) light.textContent = mode === 'hub' ? 'Use' : 'Strike';
  },
};

// Keyboard and gamepad navigation inside menus.
input.onMenuKey = (code, fromPad) => {
  if (code === 'Escape') { ui.closeTop(); return; }
  const top = document.querySelector<HTMLElement>('#ui .panel:not([hidden])');
  if (!top) return;
  const buttons = Array.from(top.querySelectorAll<HTMLElement>('button:not([disabled]), input, select'));
  if (!buttons.length) return;
  const i = buttons.indexOf(document.activeElement as HTMLElement);
  if (code === 'ArrowDown' || code === 'ArrowRight') { buttons[(i + 1) % buttons.length].focus(); return; }
  if (code === 'ArrowUp' || code === 'ArrowLeft') { buttons[(i - 1 + buttons.length) % buttons.length].focus(); return; }
  if (code === 'Enter' && fromPad) { (i >= 0 ? buttons[i] : buttons[0]).click(); return; }
  if (code === 'Enter' && i < 0) {
    const p = top.querySelector<HTMLElement>('button.primary:not([disabled])');
    p?.click();
  }
};
