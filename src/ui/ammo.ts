/** Shells: the ones in the gun, one by one, then how many more you carry. */
import { shellsHeld, type Hunter } from '../game/hunter';
const shell = '<svg viewBox="0 0 12 30" aria-hidden="true"><path class="hull" d="M1.5 4A2.5 2.5 0 0 1 4 1.5h4A2.5 2.5 0 0 1 10.5 4v16h-9z"/><path class="base" d="M1.5 21.5h9v5h.3a1 1 0 0 1 1 1v.5a1 1 0 0 1-1 1H1.2a1 1 0 0 1-1-1v-.5a1 1 0 0 1 1-1h.3z"/></svg>';
export class Ammo {
  el = document.createElement('div'); private rounds: Element[]; private gun: HTMLElement; private rest: HTMLElement; private hint: HTMLElement; private had = -1; private left = -1; private word = ''; private with = '';
  constructor(private touch: boolean) {
    this.el.className = 'ammo'; this.el.innerHTML = `<div class="hint" hidden></div><div class="count"><div class="rounds">${shell.repeat(shellsHeld)}</div><b></b><span></span></div>`; this.rounds = [...this.el.querySelectorAll('svg')]; this.gun = this.el.querySelector('b')!; this.rest = this.el.querySelector('span')!; this.hint = this.el.querySelector('.hint')!;
  }
  /** A short jump for the number that changed. */ private bump(e: HTMLElement) { e.getAnimations().forEach((a) => a.cancel()); e.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  tick(h: Hunter) {
    const old = h.weapon === 'revolver'; if (h.weapon !== this.with) { this.with = h.weapon; this.el.classList.toggle('none', h.weapon === 'none'); this.el.classList.toggle('old', old); this.had = -1; } if (h.weapon === 'none') return; if (old) { if (h.rounds !== this.had) { this.gun.textContent = String(h.rounds); if (this.had >= 0) this.bump(this.gun); this.had = h.rounds; this.hint.hidden = true; this.word = ''; this.el.classList.toggle('dry', !h.rounds); this.el.setAttribute('aria-label', `${h.rounds} left`); } return; }
    if (h.tube !== this.had) { this.rounds.forEach((r, i) => r.classList.toggle('no', i >= h.tube)); this.gun.textContent = String(h.tube); if (this.had >= 0) this.bump(this.gun); this.had = h.tube; }
    if (h.reserve !== this.left) { this.rest.textContent = String(h.reserve); if (this.left >= 0 && h.reserve > this.left) this.bump(this.rest); this.left = h.reserve; }
    this.el.classList.toggle('last', !h.reserve); const word = h.health <= 0 || h.state === 'reloading' || h.tube > 1 ? '' : h.reserve ? (h.tube ? '' : this.touch ? '' : 'Reload') : h.tube ? 'Last shell' : 'No shells left'; if (word !== this.word) { this.word = word; this.hint.hidden = !word; this.hint.innerHTML = word === 'Reload' ? `<kbd>R</kbd>${word}` : word; }
    this.el.classList.toggle('dry', !h.tube); this.el.setAttribute('aria-label', `${h.tube} in the gun, ${h.reserve} more`);
  }
}
