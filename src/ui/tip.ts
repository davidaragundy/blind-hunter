/** The one line that teaches a trick of the hands, only until he has done it once, and the pins of a lock: small on purpose, his hands and the clicks tell the rest. */
import type { Game } from '../game/game';
export class Tip {
  el = document.createElement('div'); private pins = document.createElement('div'); private word = document.createElement('p'); private was = ''; private opened = false; private thrown = false; private of = 0; private pin = 0; private stones = 0;
  constructor(private touch: boolean) { this.el.className = 'tip'; this.pins.className = 'pins'; this.word.setAttribute('role', 'status'); this.el.append(this.pins, this.word); }
  tick(g: Game, on: boolean) {
    const p = on ? g.hands.picking ?? null : null, stone = on && !!g.hands.holding, key = (k: string) => this.touch ? '' : `<kbd>${k}</kbd>`;
    // Gone from the last pin means open; gone from an earlier one means he walked away.
    if (p) { this.of = p.of; this.pin = p.pin; } else if (this.of) { this.opened ||= this.pin >= this.of - 1; this.of = 0; } const n = g.hunter.bag.count('stone'); if (stone) this.stones = n; else if (this.stones > n) { this.thrown = true; this.stones = 0; }
    const words = p && !this.opened ? key('Space') + 'Hold to lift the pin. Let go when it gives.' : stone && !this.thrown ? key('Click') + 'Throw it' : '', now = p ? `${p.pin} ${p.of} ${p.gives} ${words}` : words; if (now === this.was) return; this.was = now; this.el.classList.toggle('on', !!now); if (!now) return;
    this.word.innerHTML = words; this.word.hidden = !words; this.pins.hidden = !p; if (p) this.pins.replaceChildren(...Array.from({ length: p.of }, (_, i) => { const e = document.createElement('i'); e.className = i < p.pin ? 'set' : i > p.pin ? '' : p.gives ? 'at gives' : 'at'; return e; }));
  }
}
