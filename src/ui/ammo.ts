/** Shells: how many are in the gun, then how many more you carry. The ring round the crosshair shows them one by one. */
import type { Hunter } from '../game/hunter';
/** What he could have in his hands, in the order the wheel goes through it. */ export const weapons = (h: Hunter): ('hands' | 'gun' | 'wrench')[] => ['hands', ...(h.slung !== 'none' || (h.weapon !== 'none' && h.weapon !== 'wrench') ? ['gun' as const] : []), ...(h.iron ? ['wrench' as const] : [])];
export class Ammo {
  el = document.createElement('div'); private gun: HTMLElement; private rest: HTMLElement; private hint: HTMLElement; private had = -1; private left = -1; private word = ''; private with = ''; private lastPut = false; private lastDry = false; private lastLast = false; private lastAria = '';
  constructor(private touch: boolean) {
    this.el.className = 'ammo'; this.el.innerHTML = `<div class="arms" aria-hidden="true"></div><div class="hint" hidden></div><div class="count"><b></b><span></span></div>`; this.gun = this.el.querySelector('b')!; this.rest = this.el.querySelector('span')!; this.hint = this.el.querySelector('.hint')!;
  }
  /** A short jump for the number that changed. */ private bump(e: HTMLElement) { e.getAnimations().forEach((a) => a.cancel()); e.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  /** What he could have in his hands, for a moment, each time that changes: weapons are never in the bag. */ private held = ''; private hide = 0;
  private arms(h: Hunter) {
    const all = weapons(h), in1 = h.weapon === 'none' ? 'hands' : h.weapon === 'wrench' ? 'wrench' : 'gun', now = all.length > 1 ? all.join() + in1 : ''; if (now === this.held) return; this.held = now; const e = this.el.querySelector<HTMLElement>('.arms')!, gun = (h.weapon !== 'none' && h.weapon !== 'wrench' ? h.weapon : h.slung) === 'revolver' ? 'Revolver' : 'Shotgun';
    e.innerHTML = all.map((w) => `<span${w === in1 ? ' class="in"' : ''}>${this.touch ? '' : `<kbd>${w === 'hands' ? 1 : w === 'gun' ? 2 : 3}</kbd>`}${w === 'hands' ? 'Bare hands' : w === 'gun' ? gun : 'Wrench'}</span>`).join(''); e.classList.toggle('on', !!now); clearTimeout(this.hide); this.hide = window.setTimeout(() => e.classList.remove('on'), 3500);
  }
  tick(h: Hunter) {
    const gun = h.weapon !== 'none' && h.weapon !== 'wrench' ? h.weapon : h.slung, old = gun === 'revolver'; this.arms(h); const put = h.weapon === 'none' || h.weapon === 'wrench'; if (put !== this.lastPut) { this.lastPut = put; this.el.classList.toggle('put', put); } if (gun !== this.with) { this.with = gun; this.el.classList.toggle('none', gun === 'none'); this.el.classList.toggle('old', old); this.had = -1; } if (gun === 'none') return;
    if (old) { if (h.rounds !== this.had) { this.gun.textContent = String(h.rounds); if (this.had >= 0) this.bump(this.gun); this.had = h.rounds; this.hint.hidden = true; this.word = ''; const dry = !h.rounds; if (dry !== this.lastDry) { this.lastDry = dry; this.el.classList.toggle('dry', dry); } const aria = `${h.rounds} left`; if (aria !== this.lastAria) { this.lastAria = aria; this.el.setAttribute('aria-label', aria); } } return; }
    if (h.tube !== this.had) { this.gun.textContent = String(h.tube); if (this.had >= 0) this.bump(this.gun); this.had = h.tube; }
    if (h.reserve !== this.left) { this.rest.textContent = String(h.reserve); if (this.left >= 0 && h.reserve > this.left) this.bump(this.rest); this.left = h.reserve; }
    const last = !h.reserve; if (last !== this.lastLast) { this.lastLast = last; this.el.classList.toggle('last', last); } const word = h.health <= 0 || h.weapon !== 'shotgun' || h.state === 'reloading' || h.tube > 1 ? '' : h.reserve ? (h.tube ? '' : this.touch ? '' : 'Reload') : h.tube ? 'Last shell' : 'No shells left'; if (word !== this.word) { this.word = word; this.hint.hidden = !word; this.hint.innerHTML = word === 'Reload' ? `<kbd>R</kbd>${word}` : word; }
    const dry = !h.tube; if (dry !== this.lastDry) { this.lastDry = dry; this.el.classList.toggle('dry', dry); } const aria = `${h.tube} in the gun, ${h.reserve} more`; if (aria !== this.lastAria) { this.lastAria = aria; this.el.setAttribute('aria-label', aria); }
  }
}
