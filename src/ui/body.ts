/** How he is, only while he is hurt, with the one thing that would help; and a line for each thing he takes. */
import { ITEMS } from '../game/bag'; import type { Game } from '../game/game'; import { picture } from './bag'; import { chase } from '../engine/maths';
export class Body {
  el = document.createElement('div'); finds = document.createElement('div'); private life: HTMLElement; private fix: HTMLButtonElement; private was = ''; private shown = 100; private last = 0; private full = 9;
  constructor(private game: Game, private touch: boolean) {
    this.el.className = 'body'; this.el.innerHTML = '<button hidden></button><div class="life"><i></i></div>'; this.life = this.el.querySelector('.life')!; this.fix = this.el.querySelector('button')!; this.fix.tabIndex = -1; this.fix.onclick = () => void game.treat(); this.finds.className = 'finds'; this.finds.setAttribute('role', 'status');
  }
  /** Something new in his pockets. Shells found with no gun yet are only another thing he carries. */
  found(id: string, by: number) { if (by <= 0) return; const e = document.createElement('div'), t = document.createElement('span'); t.textContent = ITEMS[id].name; e.append(picture(id), t); if (by > 1) { const n = document.createElement('b'); n.textContent = String(by); e.append(n); } this.finds.append(e); while (this.finds.children.length > 3) this.finds.firstElementChild!.remove(); setTimeout(() => { const a = e.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-8px)' }], { duration: 220 }); a.onfinish = () => e.remove(); }, 2600); }
  tick(dt: number) {
    const g = this.game, h = g.hunter; this.shown = chase(this.shown, h.health, 9, dt); this.full = h.health > 99 ? this.full + dt : 0; this.el.classList.toggle('on', h.health > 0 && this.full < 1.2); if (Math.abs(this.shown - this.last) > .2) { this.last = this.shown; (this.life.firstElementChild as HTMLElement).style.width = this.shown.toFixed(1) + '%'; this.life.classList.toggle('low', h.health <= 25); }
    const id = g.treating || (h.health < 70 && h.health > 0 && !h.held ? h.bag.remedy(100 - h.health) : ''), now = id + g.treating + h.bag.count(id); if (now === this.was) return; this.was = now; this.fix.hidden = !id; if (!id) return; this.fix.classList.toggle('doing', !!g.treating); this.fix.style.setProperty('--s', ITEMS[id].seconds + 's'); this.fix.innerHTML = g.treating ? `<span>${ITEMS[id].name}</span>` : `${this.touch ? '' : '<kbd>H</kbd>'}<span>${ITEMS[id].name}</span>`; if (this.touch && !g.treating) this.fix.prepend(picture(id));
  }
}
