/** A telephone call on screen: a line that moves with the voices themselves. In the middle of a black screen it is the whole picture; while there is something to see, it is a small one over the words. */
import type { Game } from '../game/game';
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
/** Samples a second, and how many bars stand on each side of the middle one. */ const RATE = 50, SIDE = 38;
/** Who is on the other end, from the first letter of the line. */ const WHO: Record<string, string> = { N: 'Kayla', A: 'Kayla', O: '911' };
/** A finished call comes with its own curves: both sides, 0 to 100. */ type Curve = { her: number[]; him: number[]; per_second: number; says?: [number, number, string, string?][]; events?: { answered?: number; lost?: number; dials?: number; voicemail?: number; beep?: number; hangs_up?: number } };
export class Wave {
  /** Somebody is on the line. */ live = false;
  el = h('<div class="call" aria-hidden="true" hidden><p class="who"></p><p class="state"></p><canvas></canvas></div>'); private c = this.el.querySelector('canvas')!; private pen = this.c.getContext('2d')!; /** Newest first: her side, his side. */ private past: [number, number][] = Array.from({ length: SIDE + 2 }, () => [0, 0]); private due = 0; private quiet = 9; private spoke = 0; private lost = false; private who = ''; private big = false; private curves = new Map<string, Curve | null>(); private note = ''; private up = false;
  constructor(private game: Game, /** Where the small one goes, just over the words. */ private small: HTMLElement, /** And the big one. */ private whole: HTMLElement, private said: (all: { id: string; text: string }[]) => void) {}
  /** The curve that came with a track, if one did. */ private curve(name: string) { if (!this.curves.has(name)) { this.curves.set(name, null); void this.game.sound.beside(name).then((j) => { if (j) this.curves.set(name, j as Curve); }); } return this.curves.get(name); }
  tick(dt: number, on: boolean) {
    const g = this.game; let at = 0, her = 0, him = 0, there = false, tone = false, answered = false;
    let ended = false; if (on) for (const v of g.sound.heard()) {
      const k = v.dry ? this.curve(v.name) : null;
      if (k) { const i = v.t * k.per_second | 0; her = Math.max(her, (k.her[i] ?? 0) / 100); him = Math.max(him, (k.him[i] ?? 0) / 100); this.who = 'Kayla'; const e = k.events ?? {}, past = (t?: number) => t !== undefined && v.t >= t; /* he has put it down: what comes after is no call */ if (past((e.hangs_up ?? 1e9) + .65)) ended = true; else there = true; answered = past(e.answered ?? 0); if (answered) at = Math.min(v.t, e.lost ?? 1e9) - (e.answered ?? 0); this.lost = past(e.lost); this.note = past(e.hangs_up) ? 'Call ended' : past(e.voicemail) ? 'Voicemail' : past(e.dials) ? 'Calling' : '';
        /* everybody who talks at this moment, and nobody's last word gone before it can be read */ const last = new Map<string, { a: number; b: number; id: string; text: string }>(); for (const [a, b, text, id = ''] of k.says ?? []) if (v.t >= a) last.set(id[0] ?? '', { a, b, id, text }); this.said([...last.values()].filter((x) => v.t < Math.max(x.b + .3, x.a + 1.1))); continue; }
      /* a recording and a radio sound like a telephone and are none */ if (v.wired && g.calling) { there = true; if (v.name === 'callLost') this.lost = true; else if (v.tone) tone = true; else { if (v.name === 'pickUp' || /^[A-Z]\d/.test(v.name)) this.up = true; if (WHO[v.name[0]] && /^[A-Z]\d/.test(v.name)) this.who = WHO[v.name[0]]; } her = Math.max(her, v.level() * (v.loop ? .3 : v.tone ? .4 : 1)); } else if (/^D\d/.test(v.name)) him = Math.max(him, v.level());
    }
    // His own voice alone is not a call, but it still belongs to one that has just gone dead.
    this.quiet = ended ? 9 : there || (him > .02 && g.calling && this.quiet < 2.5) ? 0 : this.quiet + dt; if (on && this.quiet > 20) g.calling = false; const live = this.live = on && this.quiet < 1.4; if (this.el.hidden === live) { this.el.hidden = !live; if (live) { this.spoke = 0; this.lost = this.up = false; this.note = ''; this.who ||= 'Kayla'; for (const p of this.past) p[0] = p[1] = 0; this.fit(true); } else this.who = ''; } if (!live) return;
    if (at) this.spoke = at; else if ((answered || this.up) && !this.lost) this.spoke += dt; const s = this.spoke | 0, state = this.note ? this.note : this.lost ? 'Call lost' : this.spoke ? `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}` : tone || there ? 'Calling' : ''; this.put('.who', this.who); this.put('.state', state); this.fit();
    for (this.due += dt; this.due >= 1 / RATE; this.due -= 1 / RATE) { const [a, b] = this.past[0], ease = (was: number, now: number) => now > was ? was + (now - was) * .85 : was + (now - was) * .42; this.past.unshift([ease(a, her), ease(b, him)]); this.past.length = SIDE + 2; }
    this.draw(this.due * RATE);
  }
  private put(q: string, t: string) { const e = this.el.querySelector(q)!; if (e.textContent !== t) e.textContent = t; }
  /** Big on black, small over anything else. */ private fit(force = false) { const f = this.game.view.feel.fade, big = this.big ? f > .5 : f > .95; if (big === this.big && !force) return; this.big = big; this.el.classList.toggle('big', big); (big ? this.whole : this.small).prepend(this.el); }
  /** What is said now is in the middle and runs out to both sides. Hers is white; his own is grey. */
  private draw(part: number) {
    const c = this.c, p = this.pen, k = Math.min(3, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight; if (!W) return; if (c.width !== Math.round(W * k) || c.height !== Math.round(H * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); } p.setTransform(k, 0, 0, k, 0, 0); p.clearRect(0, 0, W, H); p.lineCap = 'round';
    const gap = W / (SIDE * 2 + 1), wide = Math.max(1.5, gap * .42); p.lineWidth = wide; for (let i = -SIDE; i <= SIDE; i++) { const n = Math.abs(i), a = this.past[n], b = this.past[n + 1], her = b[0] + (a[0] - b[0]) * part, him = b[1] + (a[1] - b[1]) * part, edge = Math.cos(n / (SIDE + 1) * Math.PI / 2) ** .8, v = Math.max(her, him) * edge, y = Math.max(.01, v * (H - wide) / 2), x = W / 2 + i * gap; p.strokeStyle = him > her ? '#8e8a83' : '#ffffff'; p.globalAlpha = v < .02 ? .35 : 1; p.beginPath(); p.moveTo(x, H / 2 - y); p.lineTo(x, H / 2 + y); p.stroke(); }
  }
}
