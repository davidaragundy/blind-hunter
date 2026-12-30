/** What makes a sound stand somewhere around your head on headphones. Sixty-two fixed directions each have their own measured filter that never changes; a sound slides between the four nearest, with its own small delay for each ear. Nothing is swapped while it plays, so turning is clean. */
import { Quaternion, Vector3 } from 'three'; import type { Assets } from './assets'; import { clamp, DEG, lerp } from './maths';
type Head = { name: string; from: string; peak: number; later: number[] }; type Info = { rate: number; taps: number; rings: [number, number][]; heads: Head[] };
type Ring = { el: number; step: number; first: number; n: number };
export class Ears {
  info!: Info; private raw!: Int16Array; private rings: Ring[] = []; private speakers: { in: GainNode; conv: ConvolverNode | null; users: number }[] = []; later: number[] = []; /** From the world to the head. */ turn = new Quaternion(); private loading: Promise<void> | null = null;
  constructor(public ctx: BaseAudioContext, private out: AudioNode) {}
  get ready() { return !!this.info; } get names() { return this.info?.heads.map((h) => h.name) ?? []; }
  load(assets: Pick<Assets, 'json' | 'bytes'>) {
    return this.loading ??= (async () => {
      const [i, b] = await Promise.all([assets.json('ears.json'), assets.bytes('ears.bin')]); let n = 0;
      this.rings = (i as Info).rings.map(([el, step]) => { const r = { el, step, first: n, n: 360 / step }; n += r.n; return r; });
      this.speakers = [...Array(n)].map(() => ({ in: this.ctx.createGain(), conv: null, users: 0 })); this.raw = new Int16Array(b); this.info = i; this.use(0);
    })().catch((e) => { this.loading = null; throw e; });
  }
  /** Heads differ, and so does which one sounds real to you. */
  use(head: number) {
    const { heads, taps, rate } = this.info, h = heads[clamp(head, 0, heads.length - 1)], n = this.speakers.length, base = heads.indexOf(h) * n * 2 * taps, k = h.peak / 32767; this.later = h.later.map((v) => v / 1e6);
    const toRate = this.ctx.sampleRate, outTaps = toRate === rate ? taps : Math.max(1, Math.round(taps * toRate / rate));
    const sinc = (x: number) => Math.abs(x) < 1e-6 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    this.speakers.forEach((s, i) => {
      const b = this.ctx.createBuffer(2, outTaps, toRate);
      for (const c of [0, 1]) {
        const d = b.getChannelData(c), o = base + (i * 2 + c) * taps;
        if (toRate === rate) { for (let t = 0; t < taps; t++) d[t] = this.raw[o + t] * k; }
        else { const ratio = rate / toRate; for (let t = 0; t < outTaps; t++) { const x = t * ratio, j0 = Math.floor(x) - 2, j1 = Math.floor(x) + 3; let sum = 0, wsum = 0; for (let j = j0; j <= j1; j++) { const dx = x - j, w = Math.abs(dx) < 3 ? sinc(dx) * sinc(dx / 3) : 0; if (w) { sum += (j >= 0 && j < taps ? this.raw[o + j] * k : 0) * w; wsum += w; } } d[t] = wsum ? sum / wsum : 0; } }
      }
      const v = this.ctx.createConvolver(); v.normalize = false; v.buffer = b; s.conv?.disconnect(); s.in.disconnect(); s.conv = v; if (s.users) s.in.connect(v); v.connect(this.out);
    });
  }
  hold(i: number) { const s = this.speakers[i]; if (!s.users++) s.in.connect(s.conv!); return s.in; } release(i: number) { const s = this.speakers[i]; if (!--s.users) s.in.disconnect(); }
  /** The four nearest directions and how much of each. */
  around(az: number, el: number) {
    const R = this.rings, o = new Map<number, number>(); let hi = R.findIndex((r) => r.el >= el); if (hi < 1) hi = 1; const a = R[hi - 1], b = R[hi], t = clamp((el - a.el) / (b.el - a.el)); az = (az + 360) % 360;
    for (const [r, w] of [[a, 1 - t], [b, t]] as const) { const p = az / r.step, i = Math.floor(p), f = r.n > 1 ? p - i : 0; for (const [j, v] of [[i, 1 - f], [i + 1, f]]) if (w * v > .002) { const k = r.first + j % r.n; o.set(k, (o.get(k) ?? 0) + w * v); } } return o;
  }
}
const BASE = .0006, v = new Vector3();
/** One thing that can be put anywhere around the head. */
export class Spot {
  private d: DelayNode[]; private g: GainNode[]; private hub: ChannelMergerNode; private sends = new Map<number, { g: GainNode; off: number }>(); private had = new Vector3(9, 9, 9); private was = -1;
  constructor(private ears: Ears, input: AudioNode) { const c = ears.ctx; this.hub = c.createChannelMerger(2); this.d = [0, 1].map(() => c.createDelay(.01)); this.g = [0, 1].map((i) => { const g = c.createGain(); input.connect(this.d[i]).connect(g); g.connect(this.hub, 0, i); return g; }); }
  /** dir: in the world, one long. near: 0 to 1, how close to touching: the ear beside it hears far more than the other. */
  place(dir: Vector3, near = 0, first = false) {
    const E = this.ears, t = E.ctx.currentTime;
    for (const [i, s] of this.sends) if (s.off > 0 && t > s.off) { this.hub.disconnect(s.g); s.g.disconnect(); E.release(i); this.sends.delete(i); }
    v.copy(dir).applyQuaternion(E.turn); if (!first && v.distanceToSquared(this.had) < 1e-5 && Math.abs(near - this.was) < .01) return; this.had.copy(v); this.was = near;
    const k = .018, want = E.around(Math.atan2(v.x, -v.z) / DEG, Math.asin(clamp(v.y, -1, 1)) / DEG), set = (p: AudioParam, x: number) => first ? p.setValueAtTime(x, t) : p.setTargetAtTime(x, t, k); let later = 0;
    for (const [i, w] of want) { later += w * E.later[i]; let s = this.sends.get(i); if (!s) { const g = E.ctx.createGain(); g.gain.value = 0; this.hub.connect(g).connect(E.hold(i)); this.sends.set(i, s = { g, off: 0 }); } s.off = 0; set(s.g.gain, w); }
    for (const [i, s] of this.sends) if (!want.has(i) && !s.off) { s.off = t + .25; s.g.gain.setTargetAtTime(0, t, k); }
    const wide = 1 + .25 * near; set(this.d[0].delayTime, BASE - later * wide / 2); set(this.d[1].delayTime, BASE + later * wide / 2); for (const i of [0, 1]) { const side = i ? v.x : -v.x; set(this.g[i].gain, 1 + near * (side > 0 ? .75 * side : .72 * side)); }
  }
  free() { this.hub.disconnect(); for (const [i, s] of this.sends) { s.g.disconnect(); this.ears.release(i); } this.sends.clear(); for (const n of [...this.d, ...this.g]) n.disconnect(); }
}
/** The walls answering: a short echo from each side, as late and as strong as the real distance makes it. Walk up to a wall and you hear it. */
export class Walls {
  in: GainNode; private taps: { d: DelayNode; g: GainNode; s: Spot; dir: Vector3 }[] = [];
  constructor(ears: Ears) { const c = ears.ctx; this.in = c.createGain(); for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [.7, 0, .7], [-.7, 0, .7], [.7, 0, -.7], [-.7, 0, -.7], [0, 1, 0], [0, -1, 0]]) { const d = c.createDelay(.2), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.value = 4200; f.Q.value = .3; g.gain.value = 0; d.delayTime.value = .02; this.in.connect(d).connect(f).connect(g); this.taps.push({ d, g, s: new Spot(ears, g), dir: new Vector3(x, y, z).normalize() }); } }
  /** far: how many metres to whatever is that way. */
  tick(far: (dir: Vector3) => number, first = false) { const t = this.in.context.currentTime; for (const k of this.taps) { const m = far(k.dir), s = 2 * m / 343; if (first) k.d.delayTime.setValueAtTime(s, t); else k.d.delayTime.setTargetAtTime(s, t, .12); k.g.gain.setTargetAtTime(m > 14 ? 0 : lerp(.3, .1, clamp(m / 8)) / (1 + m * .35), t, .08); k.s.place(k.dir, 0, first); } }
  aim() { for (const k of this.taps) k.s.place(k.dir); }
}
