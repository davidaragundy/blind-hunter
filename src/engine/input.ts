/** Keyboard and mouse, a gamepad, or fingers: the game only ever sees this. */
import { settings } from '../settings';
export class Input {
  move = { x: 0, y: 0 }; /** Degrees to turn since last asked. */ turn = { x: 0, y: 0 }; /** A stick held over, -1 to 1. */ stick = { x: 0, y: 0 }; run = false; aim = false; fire = false; reload = false; use = false; locked = false; enabled = false;
  /** Set by the on-screen controls. */ pad = { x: 0, y: 0, run: false, aim: false, use: false }; /** The action key, the action button or the trigger, for as long as it is held. */ get down() { return this.enabled && (this.keys.has('KeyE') || this.keys.has('Space') || this.pad.use || this.pressed || !!this.held[0]); } private pressed = false; onLock: (on: boolean) => void = () => {}; onPause = () => {}; /** The inventory. */ onBag = () => {}; /** Treat the wound with what fits. */ onHeal = () => {}; private keys = new Set<string>(); private held: boolean[] = []; private mouseAim = false;
  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => { if (!this.enabled) return; if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause(); return; } if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); if (e.repeat) return; if (e.code === 'Tab' || e.code === 'KeyI') { this.onBag(); return; } if (e.code === 'KeyH') this.onHeal(); this.keys.add(e.code); if (e.code === 'KeyR') this.reload = true; if (e.code === 'Space' || e.code === 'KeyE') this.use = true; }); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.let());
    addEventListener('mousedown', (e) => { if (!this.enabled || !this.locked) return; if (e.button === 0) this.fire = this.pressed = true; if (e.button === 2) this.mouseAim = true; }); addEventListener('mouseup', (e) => { if (e.button === 2) this.mouseAim = false; if (e.button === 0) this.pressed = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (!this.enabled || !this.locked || Math.abs(e.movementX) + Math.abs(e.movementY) > 600) return; this.turn.x += e.movementX * .072 * settings.look; this.turn.y += e.movementY * .072 * settings.look * (settings.invert ? -1 : 1); });
    void (async () => { if (document.fullscreenEnabled && (navigator as any).keyboard?.lock) try { this.canFill = (await navigator.permissions.query({ name: 'keyboard-lock' as any })).state === 'granted'; } catch { /* asks no permission, or has none: leave it */ } })();
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked) this.let(); this.onLock(this.locked); });
  }
  private raw = true;
  /** True where a page may have Escape to itself in full screen. There Escape can pause without the browser's notice coming back. */ canFill = false;
  /** Call after lock(), while the click still counts. */
  async fill() { if (!this.canFill || !settings.full || document.fullscreenElement) return; try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await (navigator as any).keyboard.lock(['Escape']); } catch { /* then it stays in the window */ } }
  /** Hides the pointer and takes the mouse; says whether that worked. The browser shows its own notice each time, unless the page itself let go last, so ask rarely and never twice. For about a second after Escape it refuses, so keep asking while the click still counts. */
  async lock() {
    for (const end = performance.now() + 1800; ;) {
      if (document.pointerLockElement === this.el) return true; try { await this.ask(); return true; } catch (e) { if (this.raw && (e as Error)?.name === 'NotSupportedError') { this.raw = false; continue; } if (performance.now() > end || !navigator.userActivation?.isActive) return false; await new Promise((r) => setTimeout(r, 120)); }
    }
  }
  /** Older browsers answer with an event instead of a promise. */
  private ask() { return new Promise<void>((yes, no) => { const done = (f: () => void) => { document.removeEventListener('pointerlockchange', on); document.removeEventListener('pointerlockerror', off); clearTimeout(t); f(); }, on = () => done(yes), off = () => done(() => no(new Error('refused'))), t = setTimeout(off, 1000); const p = this.el.requestPointerLock(this.raw ? { unadjustedMovement: true } : undefined) as Promise<void> | undefined; if (p?.then) p.then(on, (e) => done(() => no(e))); else { document.addEventListener('pointerlockchange', on); document.addEventListener('pointerlockerror', off); } }); }
  let() { this.keys.clear(); this.mouseAim = this.pressed = false; this.pad = { x: 0, y: 0, run: false, aim: false, use: false }; this.fire = this.reload = this.use = false; }
  read() {
    const k = (...c: string[]) => c.some((n) => this.keys.has(n)) ? 1 : 0; let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.pad.x, y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.pad.y; this.run = !!k('ShiftLeft', 'ShiftRight') || this.pad.run; this.aim = this.mouseAim || this.pad.aim; this.stick.x = this.stick.y = 0;
    const g = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard'); if (g) { const dead = (a: number, b: number) => { const n = Math.hypot(a, b); return n < .14 ? [0, 0] : [a / n * Math.min(1, (n - .14) / .82), b / n * Math.min(1, (n - .14) / .82)]; }, [a, b] = dead(g.axes[0], g.axes[1]), [c, d] = dead(g.axes[2], g.axes[3]), on = (i: number) => g.buttons[i]?.value > .4, hit = (i: number) => { const h = on(i) && !this.held[i]; this.held[i] = on(i); return h; }; x += a; y -= b; this.stick = { x: c, y: d * (settings.invert ? -1 : 1) }; this.aim ||= on(6); this.run ||= on(10); if (this.enabled) { if (hit(7)) this.fire = true; if (hit(2)) this.reload = true; if (hit(0)) this.use = true; if (hit(9)) this.onPause(); if (hit(8)) this.onBag(); if (hit(12)) this.onHeal(); } }
    const n = Math.hypot(x, y); this.move = this.enabled ? { x: x / Math.max(1, n), y: y / Math.max(1, n) } : { x: 0, y: 0 };
  }
}
