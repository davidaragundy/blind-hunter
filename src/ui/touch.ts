/** On-screen controls. Drag anywhere free to look; every button can be moved and resized in settings. */
import type { Input } from '../engine/input'; import { LAYOUT, save, settings } from '../settings';
const svg = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON: Record<string, string> = { fire: svg('<circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'), aim: svg('<circle cx="12" cy="12" r="8"/><path d="M12 9v6M9 12h6"/>'), reload: svg('<path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5"/>'), run: svg('<path d="m6 17 5-5-5-5M13 17l5-5-5-5"/>'), move: '<i></i>', use: '<b></b>' };
export class Pads {
  el = document.createElement('div'); private pads: Record<string, HTMLElement> = {}; private use = new Map<number, { id: string; x: number; y: number }>(); editing = false; picked = 'fire'; onPick = () => {};
  constructor(private input: Input) {
    this.el.className = 'pads'; for (const id of Object.keys(LAYOUT)) { const p = document.createElement('div'); p.className = 'pad ' + id; p.dataset.id = id; p.innerHTML = ICON[id]; this.el.append(p); this.pads[id] = p; } this.lay(); this.offer('');
    this.el.addEventListener('pointerdown', (e) => this.down(e)); this.el.addEventListener('pointermove', (e) => this.shift(e)); for (const k of ['pointerup', 'pointercancel'] as const) this.el.addEventListener(k, (e) => this.up(e)); addEventListener('blur', () => this.free()); addEventListener('resize', () => this.lay());
  }
  lay() { for (const [id, p] of Object.entries(this.pads)) { const l = settings.layout[id]; p.style.left = l.x * 100 + '%'; p.style.top = l.y * 100 + '%'; p.style.setProperty('--s', String(l.s)); p.classList.toggle('picked', this.editing && id === this.picked); } }
  private at(e: PointerEvent) { let best = '', d = 1; for (const [id, p] of Object.entries(this.pads)) { const r = p.getBoundingClientRect(), k = Math.hypot(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2) / (r.width / 2 * (id === 'move' ? 1.35 : 1.18)); if (k < d) { d = k; best = id; } } return best; }
  private down(e: PointerEvent) {
    e.preventDefault(); const id = this.at(e) || 'look'; try { this.el.setPointerCapture(e.pointerId); } catch { /* a made-up touch */ } this.use.set(e.pointerId, { id, x: e.clientX, y: e.clientY }); if (this.editing) { if (id !== 'look') { this.picked = id; this.lay(); this.onPick(); } return; }
    this.pads[id]?.classList.add('on'); if (id === 'fire') { this.input.fire = true; navigator.vibrate?.(18); } if (id === 'reload') this.input.reload = true; if (id === 'use') this.input.use = true; if (id === 'aim') { this.input.pad.aim = settings.aimHold ? true : !this.input.pad.aim; this.pads.aim.classList.toggle('on', this.input.pad.aim); } if (id === 'run') { this.input.pad.run = !this.input.pad.run; this.pads.run.classList.toggle('on', this.input.pad.run); } if (id === 'move') this.stick(e);
  }
  private shift(e: PointerEvent) {
    const u = this.use.get(e.pointerId); if (!u) return; const dx = e.clientX - u.x, dy = e.clientY - u.y; u.x = e.clientX; u.y = e.clientY; if (this.editing) { const l = settings.layout[u.id]; if (l) { l.x = Math.min(.97, Math.max(.03, l.x + dx / innerWidth)); l.y = Math.min(.95, Math.max(.05, l.y + dy / innerHeight)); this.lay(); } return; }
    if (u.id === 'move') this.stick(e); else if (u.id !== 'run' && u.id !== 'reload') { const k = 150 / Math.min(innerWidth, innerHeight) * settings.touchLook, fast = 1 + Math.min(.8, Math.hypot(dx, dy) / 40); this.input.turn.x += dx * k * fast; this.input.turn.y += dy * k * .8 * fast * (settings.invert ? -1 : 1); } // you can turn with the finger that fires
  }
  private stick(e: PointerEvent) { const r = this.pads.move.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.x - R) / R, y = (e.clientY - r.y - R) / R; const n = Math.hypot(x, y), far = n > 1.5; if (n > 1) { x /= n; y /= n; } const k = n < .12 ? 0 : 1; this.input.pad.x = x * k; this.input.pad.y = -y * k; (this.pads.move.firstChild as HTMLElement).style.translate = `${x * R * .62}px ${y * R * .62}px`; if (far && y < -.6 && !this.input.pad.run) { this.input.pad.run = true; this.pads.run.classList.add('on'); } }
  private up(e: PointerEvent) { const u = this.use.get(e.pointerId); this.use.delete(e.pointerId); if (!u) return; if (this.editing) { save(); return; } if (u.id === 'move') { this.input.pad.x = this.input.pad.y = 0; this.input.pad.run = false; this.pads.run.classList.remove('on'); (this.pads.move.firstChild as HTMLElement).style.translate = ''; } if (u.id === 'aim' && settings.aimHold) this.input.pad.aim = false; if (u.id !== 'run' && !(u.id === 'aim' && this.input.pad.aim)) this.pads[u.id]?.classList.remove('on'); }
  free() { this.use.clear(); this.input.let(); for (const p of Object.values(this.pads)) p.classList.remove('on'); (this.pads.move.firstChild as HTMLElement).style.translate = ''; }
  /** The button for whatever is in reach; nothing in reach, no button. */
  offer(label: string) { const p = this.pads.use; p.hidden = !label && !this.editing; p.firstElementChild!.textContent = label || 'Use'; }
  edit(on: boolean) { this.editing = on; this.free(); this.el.classList.toggle('edit', on); this.offer(''); this.lay(); }
}
