/**
 * One place for keyboard, mouse, touch and gamepad. The scene reads `move`, `held` and
 * consumes one-shot presses with `take(action)`.
 */
export type Action = 'light' | 'heavy' | 'dodge' | 'pulse' | 'focus' | 'wheel' | 'interact' | 'pause' | 'stance1' | 'stance2' | 'stance3' | 'duo' | 'confirm' | 'back';
export type Device = 'kb' | 'mouse' | 'touch' | 'pad';

const KEYMAP: Record<string, Action> = {
  Space: 'light', KeyJ: 'light',
  KeyE: 'heavy', KeyK: 'heavy',
  ShiftLeft: 'dodge', ShiftRight: 'dodge', KeyL: 'dodge',
  KeyQ: 'pulse',
  KeyF: 'focus',
  Tab: 'wheel', KeyC: 'wheel',
  KeyR: 'interact', Enter: 'confirm', NumpadEnter: 'confirm',
  Escape: 'pause', KeyP: 'pause',
  Digit1: 'stance1', Digit2: 'stance2', Digit3: 'stance3',
  KeyV: 'duo',
};

export class Input {
  move = { x: 0, y: 0 }; // screen-space intent, length <= 1
  held = new Set<Action>();
  private presses = new Set<Action>();
  private keys = new Set<string>();
  device: Device = 'kb';
  touchStick = { x: 0, y: 0, active: false };
  padIndex: number | null = null;
  private padPrev: boolean[] = [];
  padAim = { x: 0, y: 0 };
  /** When true (a menu is open) keys are not turned into game actions, except pause/back. */
  menuOpen = false;
  onMenuKey: ((code: string, fromPad: boolean) => void) | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.device = 'kb';
      const a = KEYMAP[e.code];
      if (this.menuOpen) {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        this.onMenuKey?.(e.code, false);
        return;
      }
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat && a) { this.presses.add(a); }
      if (a) this.held.add(a);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (a) this.held.delete(a);
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
    window.addEventListener('gamepadconnected', (e) => { this.padIndex = (e as GamepadEvent).gamepad.index; });
  }

  press(a: Action) { this.presses.add(a); }
  hold(a: Action, on: boolean) { if (on) this.held.add(a); else this.held.delete(a); }
  take(a: Action) { const had = this.presses.has(a); this.presses.delete(a); return had; }
  clearPresses() { this.presses.clear(); }
  releaseAll() { this.held.clear(); this.keys.clear(); this.presses.clear(); this.touchStick.active = false; this.touchStick.x = this.touchStick.y = 0; }

  /** Poll keys and the gamepad; call once per frame. */
  update() {
    let x = 0, y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (this.touchStick.active) { x = this.touchStick.x; y = this.touchStick.y; }
    this.pollPad((px, py) => { if (Math.hypot(px, py) > 0.2) { x = px; y = py; } });
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    this.move.x = x; this.move.y = y;
  }

  private pollPad(onStick: (x: number, y: number) => void) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad: Gamepad | null = null;
    if (this.padIndex !== null) pad = pads[this.padIndex] || null;
    if (!pad) for (const p of pads) if (p) { pad = p; this.padIndex = p.index; break; }
    if (!pad) return;
    const b = pad.buttons.map((btn) => btn.pressed);
    const edge = (i: number) => b[i] && !this.padPrev[i];
    const any = b.some(Boolean) || Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > 0.3;
    if (any) this.device = 'pad';
    onStick(pad.axes[0] || 0, pad.axes[1] || 0);
    this.padAim.x = pad.axes[2] || 0; this.padAim.y = pad.axes[3] || 0;
    if (this.menuOpen) {
      if (edge(0)) this.onMenuKey?.('Enter', true);
      if (edge(1)) this.onMenuKey?.('Escape', true);
      if (edge(9)) this.onMenuKey?.('Escape', true);
      if (edge(12)) this.onMenuKey?.('ArrowUp', true);
      if (edge(13)) this.onMenuKey?.('ArrowDown', true);
      if (edge(14)) this.onMenuKey?.('ArrowLeft', true);
      if (edge(15)) this.onMenuKey?.('ArrowRight', true);
    } else {
      const map: [number, Action][] = [[0, 'light'], [2, 'heavy'], [1, 'dodge'], [3, 'pulse'], [5, 'focus'], [7, 'duo'], [9, 'pause'], [14, 'stance1'], [12, 'stance2'], [15, 'stance3'], [13, 'interact']];
      for (const [i, a] of map) if (edge(i)) this.presses.add(a);
      if (b[4]) this.held.add('wheel'); else if (this.padPrev[4]) this.held.delete('wheel');
      if (edge(4)) this.presses.add('wheel');
      if (b[0]) this.held.add('light'); else if (this.padPrev[0]) this.held.delete('light');
    }
    this.padPrev = b;
  }
}

export const input = new Input();
let touchOverride: boolean | null = null;
/** The platform's device info, when it gives one, decides touch controls. */
export const setTouchOverride = (v: boolean | null) => { touchOverride = v; };
export const isTouch = () => touchOverride ?? (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
