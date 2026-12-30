/** The mark in the middle: every shot goes there. The ring is as wide as the pellets really spread, and its five pieces are the shells in the gun. */
import { shellsHeld, type Hunter } from '../game/hunter'; import { settings } from '../settings'; import { DEG, chase, clamp } from '../engine/maths';
const NS = 'http://www.w3.org/2000/svg', SIZE = 160, STEP = 2 * Math.PI / shellsHeld;
export class Sight {
  el = document.createElementNS(NS, 'svg'); private edge = this.add('path', 'edge'); private spent = this.add('path', 'spent'); private full = this.add('path', 'full'); private dot = this.add('circle', 'dot');
  private kick = 0; private ready = 1; private hit = 0; private shots = 0; private hits = 0; private r = 0; private drawn = ''; private bare = false; private wasOn = false; private wasHit = false;
  constructor() { this.el.setAttribute('class', 'sight'); this.el.setAttribute('viewBox', `${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`); this.el.setAttribute('aria-hidden', 'true'); this.dot.setAttribute('r', '1.75'); }
  private add(kind: string, name: string) { const e = document.createElementNS(NS, kind); e.setAttribute('class', name); this.el.append(e); return e; }
  /** How far from the middle the outermost pellet can land, in pixels of the page. */
  static reach(spread: number, fov: number) { return Math.tan(spread * DEG) / Math.tan(fov / 2 * DEG) * innerHeight / 2; }
  tick(dt: number, h: Hunter, fov: number, on: boolean, /** Only the dot: a revolver or a stone goes where he looks. */ bare = false) {
    this.bare = bare; const show = on && settings.sight !== 'off';
    if (show !== this.wasOn) { this.wasOn = show; this.el.classList.toggle('on', show); } if (h.shots < this.shots) this.shots = this.hits = 0; if (h.shots > this.shots) { this.shots = h.shots; this.kick = 1; } if (h.hits > this.hits) { this.hits = h.hits; this.hit = .22; } // a new try counts from nothing
    if (!show) { this.hit = Math.max(0, this.hit - dt); return; }
    this.kick *= Math.exp(-dt * 8); this.ready = chase(this.ready, h.state === 'pumping' ? .35 : 1, 12, dt); this.hit -= dt; this.r = Sight.reach(h.spread, fov) + 3 + this.kick * 12; const hit = this.hit > 0; if (hit !== this.wasHit) { this.wasHit = hit; this.el.classList.toggle('hit', hit); } this.draw(h.tube);
  }
  private draw(tube: number) {
    const ring = settings.sight === 'ring' && !this.bare, r = clamp(this.r, 6, SIZE / 2 - 4), now = `${ring} ${r.toFixed(1)} ${tube} ${this.ready.toFixed(2)}`; if (now === this.drawn) return; this.drawn = now; const gap = 3.6 / r;
    const arcs = (from: number, to: number) => { let d = ''; for (let i = from; ring && i < to; i++) { const a = -Math.PI / 2 + (i - .5) * STEP + gap, b = a + STEP - gap * 2, p = (t: number) => `${(Math.cos(t) * r).toFixed(2)} ${(Math.sin(t) * r).toFixed(2)}`; d += `M${p(a)}A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${p(b)}`; } return d; };
    this.edge.setAttribute('d', arcs(0, shellsHeld)); this.full.setAttribute('d', arcs(0, tube)); this.spent.setAttribute('d', arcs(tube, shellsHeld)); this.full.style.opacity = String(this.ready);
  }
}
