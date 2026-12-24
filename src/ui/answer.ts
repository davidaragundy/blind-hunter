/** Somebody has asked him something. What he could say stands under the question, in his own words, and nothing tells which is right. Saying nothing is an answer too: then the words fade. */
import type { Input } from '../engine/input';
export class Answer {
  el = document.createElement('div'); private left = 0; private done: ((n: number) => void) | null = null;
  constructor(private input: Input, private touch: boolean) { this.el.className = 'answer'; this.el.setAttribute('role', 'group'); this.el.setAttribute('aria-label', 'Answer'); input.onChoose = (n) => this.say(n); }
  /** Which one he said, from 0, or -1 for none in time. */
  ask(lines: string[], seconds: number) { this.end(-1); this.left = seconds; this.el.replaceChildren(...lines.map((t, i) => { const b = document.createElement('button'), w = document.createElement('span'); w.textContent = t; if (!this.touch) { const k = document.createElement('kbd'); k.textContent = String(i + 1); k.dataset.key = 'Say' + (i + 1); b.append(k); } b.append(w); b.onpointerdown = () => this.say(i); b.onclick = () => this.say(i); return b; })); this.el.style.opacity = ''; this.el.classList.add('on'); this.input.choosing = lines.length; return new Promise<number>((done) => { this.done = done; }); }
  private say(n: number) { if (!this.done || !this.el.children[n]) return; for (const [i, b] of [...this.el.children].entries()) b.classList.toggle('unsaid', i !== n); this.el.style.opacity = ''; this.end(n); }
  /** The story has moved on, or a new try has begun. */ end(n = -1) { const f = this.done; this.done = null; this.input.choosing = 0; this.el.classList.remove('on'); f?.(n); }
  tick(dt: number) { if (!this.done) return; this.left -= dt; if (this.left < 2.5) this.el.style.opacity = String(Math.max(0, this.left / 2.5)); if (this.left <= 0) this.end(-1); }
}
