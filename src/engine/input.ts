/** Keyboard and mouse, a gamepad, or fingers: the game only ever sees this. */
import { settings } from '../settings';
export class Input {
  move = { x: 0, y: 0 }; /** Degrees to turn since last asked. */ turn = { x: 0, y: 0 }; /** A stick held over, -1 to 1. */ stick = { x: 0, y: 0 }; run = false; aim = false; fire = false; reload = false; use = false; locked = false; enabled = false;
  /** Set by the on-screen controls. */ pad = { x: 0, y: 0, run: false, aim: false }; onLock: (on: boolean) => void = () => {}; onPause = () => {}; private keys = new Set<string>(); private held: boolean[] = []; private mouseAim = false;
  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => { if (!this.enabled) return; if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause(); return; } if (e.repeat) return; this.keys.add(e.code); if (e.code === 'KeyR') this.reload = true; if (e.code === 'KeyE') this.use = true; if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.let());
    addEventListener('mousedown', (e) => { if (!this.enabled || !this.locked) return; if (e.button === 0) this.fire = true; if (e.button === 2) this.mouseAim = true; }); addEventListener('mouseup', (e) => { if (e.button === 2) this.mouseAim = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (!this.enabled || !this.locked || Math.abs(e.movementX) + Math.abs(e.movementY) > 600) return; this.turn.x += e.movementX * .072 * settings.look; this.turn.y += e.movementY * .072 * settings.look * (settings.invert ? -1 : 1); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked) this.let(); this.onLock(this.locked); });
  }
  async lock() { try { await (this.el as any).requestPointerLock({ unadjustedMovement: true }); } catch { try { await this.el.requestPointerLock(); } catch { /* the browser said not yet: the next click asks again */ } } }
  let() { this.keys.clear(); this.mouseAim = false; this.pad = { x: 0, y: 0, run: false, aim: false }; this.fire = this.reload = this.use = false; }
  read() {
    const k = (...c: string[]) => c.some((n) => this.keys.has(n)) ? 1 : 0; let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.pad.x, y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.pad.y; this.run = !!k('ShiftLeft', 'ShiftRight') || this.pad.run; this.aim = this.mouseAim || this.pad.aim; this.stick.x = this.stick.y = 0;
    const g = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard'); if (g) { const dead = (a: number, b: number) => { const n = Math.hypot(a, b); return n < .14 ? [0, 0] : [a / n * Math.min(1, (n - .14) / .82), b / n * Math.min(1, (n - .14) / .82)]; }, [a, b] = dead(g.axes[0], g.axes[1]), [c, d] = dead(g.axes[2], g.axes[3]), on = (i: number) => g.buttons[i]?.value > .4, hit = (i: number) => { const h = on(i) && !this.held[i]; this.held[i] = on(i); return h; }; x += a; y -= b; this.stick = { x: c, y: d * (settings.invert ? -1 : 1) }; this.aim ||= on(6); this.run ||= on(10); if (this.enabled) { if (hit(7)) this.fire = true; if (hit(2)) this.reload = true; if (hit(0)) this.use = true; if (hit(9)) this.onPause(); } }
    const n = Math.hypot(x, y); this.move = this.enabled ? { x: x / Math.max(1, n), y: y / Math.max(1, n) } : { x: 0, y: 0 };
  }
}
