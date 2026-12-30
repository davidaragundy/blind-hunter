/** How he is: his health, always in sight, with the one thing that would help him now; where a blow came from; and a line for each thing he takes. */
import { ITEMS } from '../game/bag'; import type { Game } from '../game/game'; import { picture } from './bag'; import { chase, clamp, DEG } from '../engine/maths';
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
/** Seconds the lost part stays behind, and seconds the mark of a blow lasts. */ const LINGER = .55, BLOW = 1.4;
export class Body {
  el = h('<div class="body"><div class="vital" role="meter" aria-label="Health" aria-valuemin="0" aria-valuemax="100"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 2.5h5v5h5v5h-5v5h-5v-5h-5v-5h5z"/></svg><div class="life"><i class="next"></i><i class="lost"></i><i class="now"></i></div></div></div>'); finds = h('<div class="finds" role="status"></div>'); /** Points at whatever hurt you. */ blow = h('<div class="blow" aria-hidden="true"><svg viewBox="-150 -150 300 300"><path d="M-46-112A121 121 0 0 1 46-112L41-100A108 108 0 0 0-41-100Z"/></svg></div>');
  private vital = this.el.querySelector<HTMLElement>('.vital')!; private bars = ['now', 'lost', 'next'].map((c) => this.el.querySelector<HTMLElement>('.' + c)!); private was = ''; private now = 100; private lost = 100; private wait = 0; private health = 100; private wounds = 0; private since = 9; private drawn = ''; private blowOp = ''; private blowTr = '';
  /** slot: where the thing that heals is shown, a button on a phone. */
  constructor(private game: Game, private touch: boolean, private slot: HTMLElement) { if (!touch) { slot.className = 'slot'; this.el.append(slot); } }
  /** Something new in his pockets. Shells found with no gun yet are only another thing he carries. */
  found(id: string, by: number) { if (by <= 0) return; const e = document.createElement('div'), t = document.createElement('span'); t.textContent = ITEMS[id].name; e.append(picture(id), t); if (by > 1) { const n = document.createElement('b'); n.textContent = '×' + by; e.append(n); } this.finds.append(e); while (this.finds.children.length > 3) this.finds.firstElementChild!.remove(); setTimeout(() => { const a = e.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-8px)' }], { duration: 220 }); a.onfinish = () => e.remove(); }, 2600); }
  tick(dt: number) {
    const g = this.game, y = g.hunter; this.el.classList.toggle('off', y.health <= 0 || y.held);
    // What a blow took stays in red for a moment, so you see how bad it was; what an item will give shows while he puts it on.
    if (y.health < this.health - 1) this.wait = LINGER; else if (y.health > this.lost) this.lost = y.health; this.health = y.health; this.now = y.health < this.now ? y.health : chase(this.now, y.health, 9, dt); if ((this.wait -= dt) <= 0) this.lost = Math.max(this.now, this.lost - dt * 90);
    const next = g.treating ? Math.min(100, y.health + ITEMS[g.treating].heals!) : 0, all = [this.now, this.lost, next], d = all.map((n) => n.toFixed(1)).join(); if (d !== this.drawn) { this.drawn = d; this.bars.forEach((b, i) => { b.style.transform = `translateX(${(all[i] - 100).toFixed(1)}%)`; }); this.vital.setAttribute('aria-valuenow', y.health.toFixed(0)); this.vital.classList.toggle('low', y.health <= 30); }
    this.since += dt; if (y.wounds < this.wounds) this.wounds = y.wounds; if (y.wounds > this.wounds) { this.wounds = y.wounds; this.since = 0; this.vital.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 200 }); }
    const k = clamp(1.6 * (1 - this.since / BLOW)), op = k.toFixed(2); if (op !== this.blowOp) { this.blowOp = op; this.blow.style.opacity = op; } if (k > 0) { const tr = `rotate(${(Math.atan2(y.from.z - y.pos.z, y.from.x - y.pos.x) / DEG - y.yaw).toFixed(1)}deg)`; if (tr !== this.blowTr) { this.blowTr = tr; this.blow.style.transform = tr; } }
    this.help();
  }
  /** The thing that fits this wound, how many, and how far along he is. */
  private help() {
    const g = this.game, y = g.hunter, hurt = y.health < 99, id = g.treating || (y.health > 0 && !y.held ? y.bag.remedy(Math.max(1, 100 - y.health)) : ''), n = y.bag.count(id), now = [id, g.treating, n, hurt, y.health <= 30].join(); if (now === this.was) return; this.was = now; const s = this.slot; s.hidden = !id; if (!id) return;
    s.classList.toggle('idle', !hurt); s.classList.toggle('need', !g.treating && y.health <= 30); s.classList.toggle('doing', !!g.treating); s.style.setProperty('--t', ITEMS[id].seconds + 's'); s.setAttribute('aria-label', `${ITEMS[id].name}, ${n}`); s.replaceChildren(...(this.touch ? [] : [h('<kbd>H</kbd>')]), picture(id), h(`<b>${n}</b>`), h('<svg class="turn" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.5" pathLength="1"/></svg>'));
  }
}
