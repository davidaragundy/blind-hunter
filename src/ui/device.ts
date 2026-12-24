/** What he plays with right now. A gamepad gets its own button names wherever a key is drawn, and moves through the menus. */
import { padOf, settings } from '../settings';
type Kind = 'keys' | 'xbox' | 'sony';
/** What each key is on a gamepad: the button's number, or words; nothing: it goes with the one before it. The layout is the usual one of survival horror: the bag on Y, healing on the shoulder, weapons and light on the D-pad. */ const NAMES: Record<string, number | string> = { W: 'Left stick', A: '', S: '', D: '', Mouse: 'Right stick', E: 0, Say2: 1, C: 1, R: 2, Say1: 2, Tab: 3, Space: 4, H: 5, 'Right click': 6, Click: 7, G: 8, Esc: 9, Shift: 10, X: 11, F: 12, Q: 13, 1: 14, 2: 15, 3: 15 };
/** The buttons themselves, by number. */ const BUTTONS: [string, string][] = [['A', '✕'], ['B', '○'], ['X', '□'], ['Y', '△'], ['LB', 'L1'], ['RB', 'R1'], ['LT', 'L2'], ['RT', 'R2'], ['View', 'Create'], ['Menu', 'Options'], ['LS', 'L3'], ['RS', 'R3'], ['D-pad ↑', 'D-pad ↑'], ['D-pad ↓', 'D-pad ↓'], ['D-pad ←', 'D-pad ←'], ['D-pad →', 'D-pad →']];
/** Which of them it is by itself. */ export const padFor = (k: string) => typeof NAMES[k] === 'number' ? NAMES[k] as number : -1;
/** The key itself, in the game's own terms. */ const CODE: Record<string, string> = { Click: 'Mouse0', 'Right click': 'Mouse2', Shift: 'ShiftLeft', Space: 'Space', Tab: 'Tab' }; export const codeOf = (k: string) => CODE[k] ?? (/^\d$/.test(k) ? 'Digit' + k : /^[A-Z]$/.test(k) ? 'Key' + k : '');
/** How a key is written. */ const cap = (code: string) => ({ Mouse0: 'Click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: '’', Comma: ',', Period: '.', Slash: '/', Backslash: '\\' } as Record<string, string>)[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
/** In the menus, buttons are these keys. */ const MENU: Record<number, string> = { 0: 'Enter', 1: 'Escape', 2: 'KeyR', 3: 'Tab', 8: 'Tab', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
export class Device {
  kind: Kind = 'keys'; private held = new Set<number | string>(); private again = 0;
  constructor(private root: HTMLElement) {
    const keys = () => this.now('keys'); addEventListener('keydown', (e) => { if (e.isTrusted) keys(); }); addEventListener('mousedown', keys); addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) keys(); });
    new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n instanceof HTMLElement) this.name(n); }).observe(root, { childList: true, subtree: true });
  }
  /** He took up something else to play with. */ onKind = () => {}; /** The next button he presses goes here instead. */ hear: ((b: number) => void) | null = null;
  get pad() { return this.kind !== 'keys'; }
  private now(k: Kind) { if (k === this.kind) return; this.kind = k; this.name(this.root); this.root.classList.toggle('padded', this.pad); this.onKind(); }
  private called(own: string) { const n = NAMES[own]; return typeof n === 'number' ? BUTTONS[padOf(n)][this.kind === 'sony' ? 1 : 0] : n ?? own; }
  name(e = this.root) { for (const k of [...e.querySelectorAll('kbd'), ...(e.tagName === 'KBD' ? [e] : [])] as HTMLElement[]) { const own = k.dataset.key ??= k.textContent!, say = this.pad ? this.called(own) : settings.keys[codeOf(own)] ? cap(settings.keys[codeOf(own)]) : own.replace('Say', ''); if (k.textContent !== say) k.textContent = say; k.hidden = !say; } }
  private get it() { return navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? null; }
  /** Every frame. In a menu it returns the key a button stands for, or nothing. */
  tick(dt: number, menu: boolean) {
    const g = this.it; if (!g) return ''; const on = new Set<number | string>(); g.buttons.forEach((b, i) => { if (b.value > .5) on.add(i); }); const [x, y] = g.axes; if (Math.hypot(x, y) > .6) on.add(Math.abs(x) > Math.abs(y) ? x > 0 ? 15 : 14 : y > 0 ? 13 : 12);
    if (on.size || Math.hypot(g.axes[2], g.axes[3]) > .5) this.now(/054c|dualsense|dualshock|playstation/i.test(g.id) ? 'sony' : 'xbox'); if (this.hear) { const b = g.buttons.findIndex((b, i) => i < 16 && b.value > .5 && !this.held.has(i)); this.held = on; if (b >= 0) this.hear(b); return ''; } let out = ''; this.again -= dt; for (const b of on) { const fresh = !this.held.has(b); if (fresh || (typeof b === 'number' && b > 11 && this.again < 0)) { this.again = fresh ? .42 : .13; out ||= MENU[b as number] ?? ''; } } this.held = on; return menu ? out : '';
  }
  /** Felt in the hands: strong and weak from 0 to 1. */
  buzz(strong: number, weak: number, ms: number) { if (this.pad) void (this.it as any)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch?.(() => {}); else if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(Math.round(ms * Math.max(strong, weak * .5) * .5)); }
}
