/** What is said, in words: everybody who is talking, each on a line of his own with his name before it, for as long as he talks. */
import { settings } from '../settings';
/** Who a recording belongs to, from its first letter, and what he is called before the father knows his name. Eric's own thoughts that nobody says aloud have no name. */
const CAST: Record<string, [string, string?]> = { D: ['Eric'], N: ['Kayla'], A: ['Arlie', 'Old man'], R: ['Randy', 'Man'], J: ['Lindsey', 'Woman'], C: ['Cody', 'Man'], B: ['Deputy'], O: ['911'] };
/** The line in which he hears the name: it is used from the next one on. Arlie's stands on the sign over the barber's mirror. */ const TOLD: Record<string, string> = { A72: 'A', R8: 'R', A3: 'R', D26: 'J', D135: 'J', J9: 'J', C4: 'C' };
/** Voices he takes for somebody else, or can't place: no name, or not yet his own knowledge of it. */ const UNSURE: Record<string, string> = { J1: '', J27: '', C2: '', J21: 'Woman' };
/** Starting in the middle, for a test: from which stage on he knows whom. */ const BY = [['steel', 'R'], ['drawer', 'J'], ['torn', 'A'], ['fire', 'C']];
type Row = { by: string; id: string; text: string; left: number; el: HTMLElement; parts?: [number, string][]; t: number };
const KEY = 'blind-hunter-names';
/** Long speeches come in parts of two lines at most, cut where a sentence or a breath ends, each for as long as it takes to say. */ const PART = 76;
export function cut(text: string, seconds: number): [number, string][] | undefined {
  if (text.length <= PART) return; const bits = text.match(/[^.!?]*[.!?…]+["”’]?\s*|.+$/g) ?? [text], fine = bits.flatMap((b) => b.length <= PART ? [b] : b.match(/[^,;:]+[,;:]?\s*/g) ?? [b]), all: string[] = []; for (const b of fine) { const last = all.at(-1); if (last !== undefined && (last + b).trim().length <= PART) all[all.length - 1] += b; else all.push(b); }
  /* a word or two never stand alone at the end */ if (all.length > 1 && all.at(-1)!.trim().length < 14) all.splice(-2, 2, all.at(-2)! + all.at(-1)!);
  let at = 0; return all.map((b) => { const t = at / text.length * seconds; at += b.length; return [t, b.trim()]; });
}
export class Words {
  el = document.createElement('div'); private rows: Row[] = []; private met = new Set<string>(); private told = '';
  constructor(/** The recordings that can be heard now. */ private heard: () => string[], /** How long one is, or 0. */ private length: (id: string) => number, /** Its phrases and when each begins, if that is known. */ private phrases: (id: string) => [number, string][] | undefined) { this.el.className = 'say'; this.el.setAttribute('role', 'status'); this.el.hidden = true; try { this.met = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch { /* a private window */ } }
  /** The father has learned what somebody is called. */ meet(letter: string) { if (this.met.has(letter)) return; this.met.add(letter); this.keep(); } /** He starts at this stage. all: every one of them, in order. */ from(stop: string, all: string[]) { this.met = new Set(BY.filter(([at]) => all.indexOf(stop) >= all.indexOf(at)).map(([, c]) => c)); this.keep(); } /** A new game: he knows nobody. */ forget() { this.met.clear(); this.keep(); } private keep() { try { localStorage.setItem(KEY, JSON.stringify([...this.met])); } catch { /* same */ } }
  private name(id: string) { const c = /^[A-Z]\d/.test(id) ? CAST[id[0]] : null; return id in UNSURE ? UNSURE[id] : !c ? '' : c[1] && !this.met.has(id[0]) ? c[1] : c[0]; }
  /** Said now. Whoever has finished makes room; whoever is still talking stays. No text: silence. id: the recording. */
  say(text: string, seconds: number, id = '') {
    if (!text) { this.clear(); return; } if (this.told) { this.meet(this.told); this.told = ''; } const by = this.by(id), on = this.heard();
    for (const r of [...this.rows]) if (r.by !== by && (!r.id || !on.includes(r.id))) this.drop(r); this.row(by, id, text, seconds, (this.length(id) ? this.phrases(id) : undefined) ?? cut(text, this.length(id) || seconds)); if (TOLD[id]) this.told = TOLD[id];
  }
  /** Everybody who talks at this moment of a finished track. */
  now(all: { id: string; text: string }[]) { const by = all.map((a) => this.by(a.id)); for (const r of [...this.rows]) if (!by.includes(r.by)) this.drop(r); for (const a of all) this.row(this.by(a.id), a.id, a.text, 1); }
  private by(id: string) { return this.name(id) ? id[0] : ''; }
  private row(by: string, id: string, text: string, left: number, parts?: [number, string][]) { let r = this.rows.find((x) => x.by === by); if (!r) { r = { by, id, text: '', left, el: document.createElement('p'), t: 0 }; this.rows.push(r); this.el.append(r.el); } r.id = id; r.left = left; r.parts = parts; r.t = 0; this.write(r, parts?.[0][1] ?? text); this.show(); }
  private write(r: Row, text: string) { const n = this.name(r.id); if (r.text === n + text) return; r.text = n + text; r.el.replaceChildren(); if (n) { const b = document.createElement('b'); b.textContent = n + ': '; r.el.append(b); } r.el.append(text); }
  private drop(r: Row) { this.rows.splice(this.rows.indexOf(r), 1); r.el.remove(); this.show(); }
  /** On screen, if there is anything and he wants it. */ show() { const on = this.rows.length > 0 && settings.words !== 'off'; if (this.el.hidden === on) this.el.hidden = !on; this.el.classList.toggle('large', settings.words === 'large'); }
  clear() { for (const r of [...this.rows]) this.drop(r); }
  tick(dt: number) { for (const r of [...this.rows]) { r.t += dt; if (r.parts) this.write(r, r.parts.filter(([a], i) => !i || a <= r.t).at(-1)![1]); if ((r.left -= dt) < 0) this.drop(r); } }
}
