/** The inventory: a picture of each thing he carries, what it is, and what he can do with it. The game waits while it is open. */
import { ITEMS } from '../game/bag'; import { PAPERS, pages } from '../game/papers'; import type { Game } from '../game/game';
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
/** The picture of a thing: a photograph, or the paper itself. */
export function picture(id: string) { const f = h(`<span class="pic" aria-hidden="true"></span>`); if (id in PAPERS) void pages(id).then(([c]) => { const s = document.createElement('canvas'), w = 420; s.width = w; s.height = Math.round(w * c.height / c.width); s.getContext('2d')!.drawImage(c, 0, 0, s.width, s.height); s.className = 'sheetlet'; f.append(s); }); else { const i = new Image(); i.src = `/assets/items/${id}.webp`; i.alt = ''; i.draggable = false; i.onerror = () => i.remove(); f.append(i); } return f; }
export const mood = (health: number) => health > 85 ? 'Fine' : health > 55 ? 'Hurt' : health > 25 ? 'Badly hurt' : 'Barely standing';
export class BagPage {
  el = h('<div class="screen over bag"><div class="own"><header><h2>Inventory</h2><div class="health"><span></span><div class="life"><i></i></div></div></header><div class="grid" role="listbox" aria-label="What you carry"></div></div><div class="one"></div></div>'); private at = 0; private ids: string[] = []; private reading: HTMLElement | null = null; private onKey = (e: KeyboardEvent) => this.key(e); private off = new AbortController();
  constructor(private game: Game, private touch: boolean, private shut: (then?: () => void) => void, start = '') {
    this.fill(start); addEventListener('keydown', this.onKey); const x = h(`<button class="shut" aria-label="Close">${touch ? '' : '<kbd>Tab</kbd>'}<span>Close</span></button>`); x.onclick = () => this.close(); this.el.append(x); if (document.pointerLockElement) this.point();
  }
  /** The mouse stays with the game, or the browser would announce itself each time this closes. So the pointer here is our own. If Escape takes the mouse away, the real one is back and this one goes. */
  private point() {
    const c = h('<i class="cursor"><svg viewBox="0 0 24 24"><path d="M5 3.2v15.6c0 .9 1 1.3 1.6.7l3.6-3.6 2.4 5.1c.2.5.8.7 1.3.5l1.2-.6c.5-.2.7-.8.5-1.3l-2.4-5h4.9c.9 0 1.3-1.1.7-1.7L6.700 2.500C6.100 1.900 5 2.300 5 3.200z"/></svg></i>'), signal = this.off.signal; let x = innerWidth / 2, y = innerHeight / 2, on: Element | null = null; document.body.append(c);
    const put = () => { c.style.transform = `translate(${x}px, ${y}px)`; const b = document.elementFromPoint(x, y)?.closest('button') ?? null; if (b !== on) { on?.classList.remove('over'); b?.classList.add('over'); on = b; } }; put(); signal.addEventListener('abort', () => { on?.classList.remove('over'); c.remove(); });
    addEventListener('mousemove', (e) => { x = Math.min(innerWidth - 2, Math.max(0, x + e.movementX)); y = Math.min(innerHeight - 2, Math.max(0, y + e.movementY)); put(); }, { signal }); addEventListener('mousedown', (e) => { if (e.button) return; e.preventDefault(); (document.elementFromPoint(x, y)?.closest('button') as HTMLElement | null)?.click(); if (!signal.aborted) requestAnimationFrame(put); }, { signal }); addEventListener('dblclick', () => { const b = document.elementFromPoint(x, y)?.closest('.grid button'); if (b) this.act(); }, { signal });
    addEventListener('wheel', (e) => { const s = document.elementFromPoint(x, y)?.closest('.grid, .leaf'); s?.scrollBy(0, e.deltaY); }, { signal }); document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) this.off.abort(); }, { signal });
  }
  private get grid() { return this.el.querySelector<HTMLElement>('.grid')!; }
  close(then?: () => void) { this.off.abort(); removeEventListener('keydown', this.onKey); this.shut(then); }
  private fill(id = '') {
    const g = this.game.hunter, all = g.bag.all().filter(([i]) => i !== 'shells' || g.weapon !== 'none' || g.reserve); if (g.weapon === 'shotgun' && !g.reserve) all.unshift(['shells', 0]); this.ids = all.map(([i]) => i); this.el.querySelector('.health span')!.textContent = mood(g.health); const l = this.el.querySelector<HTMLElement>('.life')!; l.classList.toggle('low', g.health <= 25); (l.firstElementChild as HTMLElement).style.width = g.health + '%';
    this.grid.replaceChildren(...all.map(([i, n], k) => { const b = h(`<button role="option" data-id="${i}" aria-label="${ITEMS[i].name}${n > 1 ? ', ' + n : ''}">${ITEMS[i].most > 1 ? `<b>${n}</b>` : ''}</button>`); b.prepend(picture(i)); b.onclick = () => this.pick(k); b.ondblclick = () => { this.pick(k); this.act(); }; return b; })); for (let k = all.length; k < 8 || k % 4; k++) this.grid.append(h('<i></i>')); this.pick(Math.max(0, this.ids.indexOf(id)));
  }
  private pick(k: number) {
    this.at = k; const id = this.ids[k], one = this.el.querySelector<HTMLElement>('.one')!; this.grid.querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-selected', String(i === k)); if (i === k) b.scrollIntoView({ block: 'nearest' }); }); if (!id) { one.replaceChildren(h('<p>Your pockets are empty.</p>')); return; }
    const I = ITEMS[id], g = this.game.hunter, well = I.heals && g.health > 99, about = id === 'shells' && g.weapon === 'shotgun' ? `${g.tube} in the gun, ${g.reserve} more.` : id === 'revolver' ? `${g.rounds} ${g.rounds === 1 ? 'round' : 'rounds'} left. ${I.about}` : I.about, verb = I.use === 'read' ? 'Read' : I.verb ?? 'Use';
    const e = h(`<div class="about"><h3>${I.name}</h3><p>${about}</p>${I.heals ? `<p class="gain">${well ? 'You are not hurt.' : `Brings back ${I.heals < 20 ? 'a little' : I.heals < 50 ? 'some' : 'most'} of your health.`}</p>` : ''}${I.use ? `<button class="go"${well ? ' disabled' : ''}>${this.touch ? '' : '<kbd>Space</kbd>'}${verb}</button>` : ''}</div>`), p = picture(id); one.replaceChildren(p, e); p.classList.add('big'); const go = e.querySelector<HTMLElement>('.go'); if (go) go.onclick = () => this.act();
  }
  private act() { const id = this.ids[this.at], I = ITEMS[id]; if (!I?.use || (I.heals && this.game.hunter.health > 99)) return; if (I.use === 'read') { this.read(id); return; } this.close(() => { if (I.heals) void this.game.treat(id); else this.game.hunter.bag.onUse(id); }); }
  private read(id: string) {
    this.reading?.remove(); const r = this.reading = h(`<div class="reading" role="dialog" aria-label="${ITEMS[id].name}"><p class="hush">${PAPERS[id].text}</p><div class="leaf"></div><div class="turns"></div></div>`); this.el.append(r); let k = 0;
    void pages(id).then((all) => { const show = () => { const c = all[k]; c.className = c.width > c.height ? 'wide' : 'tall'; r.querySelector('.leaf')!.replaceChildren(c); }, bar = r.querySelector('.turns')!, turn = h('<button>Turn over</button>'), done = h('<button class="go">Done</button>'); turn.onclick = () => { k = (k + 1) % all.length; show(); }; done.onclick = () => this.fold(); if (all.length > 1) bar.append(turn); bar.append(done); show(); });
  }
  private fold() { this.reading?.remove(); this.reading = null; }
  private key(e: KeyboardEvent) {
    const c = e.code; if (this.reading) { if (/^(Escape|Tab|Space|Enter|KeyI|KeyE)$/.test(c)) { e.preventDefault(); this.fold(); } else if (/^Arrow|^Key[AD]$/.test(c)) this.reading.querySelector<HTMLElement>('.turns button:not(.go)')?.click(); return; }
    if (e.repeat && !c.startsWith('Arrow')) return; const cols = getComputedStyle(this.grid).gridTemplateColumns.split(' ').length, to = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -cols, KeyW: -cols, ArrowDown: cols, KeyS: cols }[c]; if (to) { e.preventDefault(); const n = this.at + to; if (n >= 0 && n < this.ids.length) this.pick(n); }
    else if (c === 'Tab' || c === 'Escape' || c === 'KeyI') { e.preventDefault(); this.close(); } else if (c === 'Space' || c === 'Enter' || c === 'KeyE') { e.preventDefault(); this.act(); }
  }
}
