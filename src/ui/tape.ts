/** A long recording on a phone: hours of it as one thin line, flat, with a few places in it where something was said. He drags his thumb to them, in any order he likes; the last one opens when he has heard the others. */
import type { Input } from '../engine/input'; import { clamp } from '../engine/maths';
/** Where on the line it is, 0 to 1, and what is heard there. */ export type Peak = { at: number; play: () => Promise<unknown>; /** How loud it looks, up to 1. */ loud?: number };
const NS = 'http://www.w3.org/2000/svg', W = 1000, MID = 60, WIDE = 34;
const make = (kind: string, name: string) => { const e = document.createElementNS(NS, kind); e.setAttribute('class', name); return e; };
/** The same peak always looks the same. */ const shape = (i: number, loud: number) => { let d = ''; for (let k = -6; k <= 6; k++) { const r = Math.abs(Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453) % 1, y = Math.max(2, 46 * loud * (.35 + .65 * r) * Math.exp(-((k / 3.6) ** 2))); d += `M${(k * 2.7).toFixed(1)} ${(-y).toFixed(1)}V${y.toFixed(1)}`; } return d; };
export class Tape {
  el = document.createElement('div'); private svg = make('svg', 'line') as SVGSVGElement; private thumb = make('g', 'thumb'); private time = document.createElement('p'); private hint = document.createElement('p'); private marks: Element[] = [];
  private peaks: Peak[] = []; private heard = new Set<number>(); private done: (() => void) | null = null; private x = 0; private hours = 4; private rest = 0; private idle = 0; private now = -1; private moved = false; private drawn = '';
  /** Without a screen, or for somebody who only wants to see the place: it goes from one to the next by itself. */ skim = false;
  constructor(private input: Input, private touch: boolean) {
    this.el.className = 'tape'; this.time.className = 'time'; this.hint.className = 'how'; this.svg.setAttribute('viewBox', `0 0 ${W} ${MID * 2}`); this.svg.setAttribute('preserveAspectRatio', 'none'); this.el.setAttribute('role', 'slider'); this.el.setAttribute('aria-label', 'The recording'); this.el.append(this.hint, this.svg, this.time);
    const to = (e: PointerEvent) => { if (!this.open) return; const b = this.svg.getBoundingClientRect(); this.drag((e.clientX - b.left) / b.width - this.x); }; this.el.addEventListener('pointerdown', (e) => { try { this.el.setPointerCapture(e.pointerId); } catch { /* gone already */ } to(e); }); this.el.addEventListener('pointermove', (e) => { if (e.buttons) to(e); });
  }
  /** He can move his thumb: nothing is playing. */ private get open() { return !!this.done && this.now < 0; }
  private get last() { return this.peaks.length - 1; } private get free() { return this.heard.size >= this.last; }
  /** Comes back when the last one has been heard. */
  run(peaks: Peak[], hours = 4) {
    this.end(); this.peaks = [...peaks].sort((a, b) => a.at - b.at); this.hours = hours; this.heard.clear(); this.x = this.idle = this.rest = 0; this.now = -1; this.moved = false; this.drawn = ''; if (!peaks.length) return Promise.resolve();
    const flat = make('path', 'flat'); flat.setAttribute('d', `M0 ${MID}H${W}`); this.marks = this.peaks.map((p, i) => { const g = make('g', 'peak'), s = make('path', ''); s.setAttribute('d', shape(i, p.loud ?? .8)); g.setAttribute('transform', `translate(${p.at * W} ${MID})`); g.append(s); return g; }); this.thumb.replaceChildren(make('path', 'needle')); this.thumb.firstElementChild!.setAttribute('d', `M0 6V${MID * 2 - 6}`); this.svg.replaceChildren(flat, ...this.marks, this.thumb);
    this.hint.textContent = this.touch ? 'Drag your thumb to a peak' : 'Move to a peak'; this.el.classList.add('on'); this.draw(); return new Promise<void>((f) => { this.done = f; });
  }
  /** The story has moved on, or a new try has begun. */ end() { const f = this.done; this.done = null; this.now = -1; this.input.slide = null; this.el.classList.remove('on'); f?.(); }
  /** Along the line, in parts of it. */
  private drag(d: number) { if (!this.open || !d) return; this.moved = true; this.idle = this.rest = 0; this.x = clamp(this.x + d, 0, this.free ? 1 : this.peaks[this.last].at - .05); }
  private async play(i: number) {
    this.now = i; this.heard.add(i); this.input.slide = null; this.marks[i].classList.add('on'); this.x = this.peaks[i].at - .012; const f = this.done; await this.peaks[i].play(); if (this.done !== f || !f) return; this.marks[i].classList.replace('on', 'old'); this.now = -1; this.idle = this.rest = 0; if (i === this.last) this.end();
  }
  private draw() { const tx = (this.x * W).toFixed(1), s = Math.round(this.x * this.hours * 3600), gone = this.moved || this.now >= 0, key = `${tx}|${s}|${this.free}|${gone}`; if (key === this.drawn) return; this.drawn = key; this.thumb.setAttribute('transform', `translate(${tx} 0)`); const two = (n: number) => String(n).padStart(2, '0'); this.time.textContent = `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; this.time.style.left = `${this.x * 100}%`; this.marks[this.last]?.classList.toggle('shut', !this.free); this.hint.classList.toggle('gone', gone); }
  tick(dt: number) {
    if (!this.done) return; if (this.now >= 0) { const p = this.peaks[this.now]; this.x = Math.min(p.at + .014, this.x + dt * .0022); this.draw(); return; }
    this.input.slide = (d) => this.drag(d); const near = (gap: number) => this.peaks.findIndex((p, i) => !this.heard.has(i) && (i < this.last || this.free) && Math.abs(p.at - this.x) < gap), at = near(WIDE / W);
    this.idle += dt; /* he lets go of it on a peak: it pulls his thumb in and plays */ if (at >= 0 && (this.moved || this.skim)) { this.x += (this.peaks[at].at - this.x) * Math.min(1, dt * 12 * Math.min(1, this.idle * 6)); if ((this.rest += dt) > .32) void this.play(at); } else this.rest = 0;
    /* he never gets stuck here: after a while his thumb goes on by itself */ if (at < 0 && (this.skim || this.idle > 14)) { const next = this.peaks.findIndex((_, i) => !this.heard.has(i)); if (next >= 0) { this.moved = true; const d = this.peaks[next].at - this.x; this.x += Math.sign(d) * Math.min(Math.abs(d), dt * (this.skim ? 2 : .16)); } }
    this.draw();
  }
}
