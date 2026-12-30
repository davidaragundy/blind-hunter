/** Reading a paper with him: he holds it up, and its words stand beside it, plain. They light up at the pace he reads, but nobody has to wait for him. */
import { means } from '../settings'; import { ITEMS } from '../game/bag'; import { PAPERS, pages } from '../game/papers'; import type { Game } from '../game/game';
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
export class Reader {
  el: HTMLElement; /** His hands have it up: then the sheet itself is in the picture. */ held = false; private side = 0; private stop = 0; private n = 1;
  constructor(private game: Game, private id: string, touch: boolean, private done: () => void) {
    document.exitPointerLock?.();
    const P = PAPERS[id], H = game.hands; this.n = P.pages.length; this.held = !!H.openPaper; const words = P.text.split(/\s+/);
    this.el = h(`<div class="reading${this.held ? ' held' : ''}" role="dialog" aria-label="${ITEMS[id].name}"><div class="leaf"></div><div class="aloud"><p class="hush">${P.text}</p><p aria-hidden="true">${words.map((w) => `<i>${w}</i>`).join(' ')}</p><div class="turns"><button class="go" id="fold">${touch ? '' : '<kbd>E</kbd>'}Put it back</button>${this.n > 1 ? `<button id="turn">${touch ? '' : '<kbd>R</kbd>'}Turn it over</button>` : ''}</div></div></div>`);
    this.el.querySelector<HTMLElement>('#fold')!.onclick = () => this.shut(); const t = this.el.querySelector<HTMLElement>('#turn'); if (t) t.onclick = () => this.turn();
    if (!this.held) void pages(id).then(() => this.sheet());
    /* a longer word, a full stop: he slows down */ const all = [...this.el.querySelectorAll<HTMLElement>('i')], S = game.sound, long = S.length('read-' + id), cost = words.map((w) => .16 + w.length * .028 + (/[.?!]$/.test(w) ? .42 : /[,:]$/.test(w) ? .16 : 0)), sum = cost.reduce((a, b) => a + b, 0), rate = long ? long / sum : 1; if (long) this.voice = S.play('read-' + id, null, 1, { pitch: 0 }); let i = 0; const next = () => { if (i >= all.length) return; all[i].className = 'on'; this.stop = window.setTimeout(next, cost[i++] * rate * 1000); }; this.stop = window.setTimeout(next, long ? 0 : 650);
  }
  private voice: { stop(fade?: number): void } | null = null;
  private sheet() { void pages(this.id).then((all) => { const c = all[this.side]; c.className = c.width > c.height ? 'wide' : 'tall'; this.el.querySelector('.leaf')!.replaceChildren(c); }); }
  private turn() { if (this.n < 2) return; this.side = (this.side + 1) % this.n; if (this.held) void this.game.hands.turnPaper?.(); else this.sheet(); }
  private over = false; shut() { if (this.over) return; this.over = true; clearTimeout(this.stop); this.voice?.stop(.15); this.done(); }
  key(e: KeyboardEvent) { const c = means(e.code); if (/^(Escape|Tab|Enter|KeyI|KeyE)$/.test(c)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.shut(); } else if (/^(Arrow(Left|Right)|KeyR|KeyA|KeyD)$/.test(c)) { e.stopPropagation(); if (!e.repeat) this.turn(); } }
}
