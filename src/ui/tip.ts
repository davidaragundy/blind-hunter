/** The one line that teaches him something, and stays until he has done it once, and the pins of a lock: small on purpose, his hands and the clicks tell the rest. */
import type { Game } from '../game/game';
const KEY = 'blind-hunter-knows';
export class Tip {
  el = document.createElement('div'); private pins = document.createElement('div'); private word = document.createElement('p'); private was = ''; private known = new Set<string>(); private from: { x: number; z: number } | null = null; private away = false; private of = 0; private pin = 0; private seen = 0; private stones = 0;
  constructor(private touch: boolean) { this.el.className = 'tip'; this.pins.className = 'pins'; this.word.setAttribute('role', 'status'); this.el.append(this.pins, this.word); try { this.known = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch { /* a private window */ } }
  /** He has done it, so it is never said again: not after closing the page either. */ learn(what: string) { if (this.known.has(what)) return; this.known.add(what); this.keep(); } /** Somebody new is playing. */ forget() { this.known.clear(); this.from = null; this.keep(); } private keep() { try { localStorage.setItem(KEY, JSON.stringify([...this.known])); } catch { /* same */ } }
  /** Somebody stands in front of him. */ faced = false; private fought = 0;
  /** What he could do now and has never done. */
  private lesson(g: Game) {
    const y = g.hunter, no = (w: string) => !this.known.has(w); if (y.held || !g.input.enabled || g.hands.busy) return ''; if (no('hit') && this.faced && (y.weapon === 'none' || y.weapon === 'wrench')) { if ((this.fought += 1 / 60) > 7) this.learn('hit'); else return this.touch ? '' : '<kbd>Click</kbd>Hit<kbd>Right click</kbd>Push'; }
    if (no('walk') && !this.touch) { this.from ??= { x: y.pos.x, z: y.pos.z }; if (Math.hypot(y.pos.x - this.from.x, y.pos.z - this.from.z) > 1.2) this.learn('walk'); else return '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>Walk'; }
    if (no('bag') && y.bag.has('backpack')) return this.touch ? 'Open the backpack: the button at the top right' : '<kbd>Tab</kbd>Open the backpack';
    if (no('draw')) { if (y.slung !== 'none') { this.away = true; return this.touch ? '' : '<kbd>2</kbd>Take the gun out'; } if (this.away && y.weapon !== 'none') this.learn('draw'); }
    if (!this.touch && no('goal') && g.goal && (this.seen += 1 / 60) > 9) { if (this.seen < 21) return '<kbd>G</kbd>What am I doing?'; this.learn('goal'); }
    return '';
  }
  tick(g: Game, on: boolean) {
    const p = on ? g.hands.picking ?? null : null, stone = on && !!g.hands.holding, key = (k: string) => this.touch ? '' : `<kbd>${k}</kbd>`;
    // Gone from the last pin means open; gone from an earlier one means he walked away.
    if (p) { this.of = p.of; this.pin = p.pin; } else if (this.of) { if (this.pin >= this.of - 1) this.learn('pick'); this.of = 0; } const n = g.hunter.bag.count('stone'); if (stone) this.stones = n; else if (this.stones > n) { this.learn('throw'); this.stones = 0; }
    const words = p ? this.known.has('pick') ? '' : key('E') + 'Hold to lift the pin. Let go when it gives.' : stone ? this.known.has('throw') ? '' : key('Click') + 'Throw it' : on ? this.lesson(g) : '', now = p ? `${p.pin} ${p.of} ${p.gives} ${words}` : words; if (now === this.was) return; this.was = now; this.el.classList.toggle('on', !!now); if (!now) return;
    this.word.innerHTML = words; this.word.hidden = !words; this.pins.hidden = !p; if (p) this.pins.replaceChildren(...Array.from({ length: p.of }, (_, i) => { const e = document.createElement('i'); e.className = i < p.pin ? 'set' : i > p.pin ? '' : p.gives ? 'at gives' : 'at'; return e; }));
  }
}
