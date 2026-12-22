/** Sound placed exactly where it happens. What is behind a wall reaches you through the doorway it would really come through. */
import * as T from 'three'; import { BASE, type Assets } from './assets'; import { clamp, lerp, rand } from './maths'; import { onSettings, settings } from '../settings'; import { Ears, Spot, Walls } from './ears';
type Take = { f: string; len: number; first: number }; type Heard = { at: T.Vector3; dist: number; through: number };
const NEAR = 1.2, FAR = 26, HUSH = -38; // full volume up close, and this many decibels down at the far end
export type Voice = { stop(fade?: number): void; at: T.Vector3 | null; done: boolean; node?: AudioBufferSourceNode };
export class Sound {
  ears: Ears; private walls: Walls | null = null; /** Nothing in the way, for the sound check. */ open = false; /** Set by the level: how many metres to the wall that way. */ far: (dir: T.Vector3) => number = () => 20;
  ctx: AudioContext; private out: GainNode; private room: ConvolverNode; private wet: GainNode; private list: Record<string, Take[]> = {}; private bufs = new Map<string, AudioBuffer>(); private last = new Map<string, number>(); private live: any[] = [];
  /** Set by the level: where a sound seems to come from once walls are in the way. */
  route: (from: T.Vector3) => Heard | null = () => null; onPlay: (name: string, at: T.Vector3, volume: number) => void = () => {}; log: { name: string; t: number; at?: number[] }[] = [];
  private ear = new T.Vector3(); private fwd = new T.Vector3(0, 0, -1);
  constructor(private assets: Assets) {
    this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }); const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .16;
    this.out = c.createGain(); this.out.connect(lim).connect(c.destination); this.room = c.createConvolver(); this.wet = c.createGain(); this.wet.gain.value = .32; this.room.connect(this.wet).connect(this.out); this.space(.55); const level = c.createGain(); level.gain.value = .75; level.connect(this.out); this.ears = new Ears(c, level);
    const v = () => this.out.gain.setTargetAtTime(settings.volume, c.currentTime, .03); v(); onSettings(v);
  }
  /** The size of the place, in seconds of tail: a few early bounces, then a short dark decay. */
  space(seconds: number) {
    const r = this.ctx.sampleRate, n = (r * seconds * 1.4) | 0, b = this.ctx.createBuffer(2, n, r);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / r, k = clamp(1 - t / (seconds * 1.4)); lp = lerp(lp, Math.random() * 2 - 1, lerp(.55, .12, clamp(t / seconds))); d[i] = t < .008 ? 0 : lp * Math.exp(-6.9 * t / seconds) * k * .5; } for (let e = 0; e < 7; e++) { const i = (r * rand(.006, .045)) | 0; d[i] += (e % 2 ? -1 : 1) * rand(.25, .5) * (1 - i / r / .06); } }
    this.room.buffer = b;
  }
  /** Phones only allow sound after a touch. */
  wake() { if (this.ctx.state !== 'running') void this.ctx.resume(); }
  pause(on: boolean) { void (on ? this.ctx.suspend() : this.ctx.resume()); }
  async load(names?: string[]) {
    this.list = await this.assets.json('sounds/sounds.json'); if (!this.ears.ready) { await this.ears.load(this.assets); if (!this.walls) { this.walls = new Walls(this.ears); let had = -1; const e = () => { if (settings.ears !== had) this.ears.use(had = settings.ears); }; e(); onSettings(e); } }
    await Promise.all(Object.entries(this.list).filter(([n]) => !names || names.includes(n)).flatMap(([, ts]) => ts.map(async (t) => {
      if (this.bufs.has(t.f)) return; const b = await this.ctx.decodeAudioData((await this.assets.bytes(`sounds/${t.f}.mp3`)).slice(0)), extra = b.duration - t.len; // every browser pads MP3 its own way, so find the true start
      const d = b.getChannelData(0); let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); let i = 0; while (i < d.length && Math.abs(d[i]) < peak * .05) i++; (b as any).skip = clamp(i / b.sampleRate - t.first, 0, Math.max(0, extra) + .06); this.bufs.set(t.f, b);
    })));
  }
  length = (name: string) => this.list[name]?.[0]?.len ?? 0;
  /** volume 1 is as recorded. at: where in the world, or nothing for a sound in your own hands. */
  play(name: string, at: T.Vector3 | null = null, volume = 1, { loop = false, pitch = .03, follow = false, delay = 0 } = {}): Voice {
    const takes = this.list[name]?.filter((t) => this.bufs.has(t.f)); if (!takes?.length) { if (!this.list[name]) console.warn('no sound', name); return { stop() {}, at: null, done: true }; }
    let i = (Math.random() * takes.length) | 0; if (takes.length > 1 && i === this.last.get(name)) i = (i + 1) % takes.length; this.last.set(name, i); // never the same take twice running
    const c = this.ctx, b = this.bufs.get(takes[i].f)!, s = c.createBufferSource(), g = c.createGain(), send = c.createGain(), now = c.currentTime + delay; s.buffer = b; s.playbackRate.value = 1 + rand(-pitch, pitch); s.connect(g); const skip = (b as any).skip as number;
    const v: any = { at: at ? (follow ? at : at.clone()) : null, volume, g, send, done: false, s, stop(fade = .08) { if (v.done) return; v.volume = 0; /* or the next place() would turn it back up */ g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, fade / 3); try { s.stop(c.currentTime + fade * 2); } catch { /* already over */ } } };
    if (at) { v.lp = c.createBiquadFilter(); v.lp.type = 'lowpass'; v.lp.Q.value = .4; g.connect(v.lp); v.spot = new Spot(this.ears, v.lp); v.echo = c.createGain(); v.lp.connect(v.echo).connect(this.walls!.in); v.lp.connect(send); this.place(v, true); }
    else { g.gain.value = volume; g.connect(this.out); g.connect(send); send.gain.value = .5; v.echo = c.createGain(); v.echo.gain.value = .8; g.connect(v.echo).connect(this.walls!.in); }
    send.connect(this.room); if (loop) { s.loop = true; s.loopStart = skip; s.loopEnd = skip + takes[i].len; } s.start(now, skip); s.onended = () => { v.done = true; this.live.splice(this.live.indexOf(v), 1); g.disconnect(); send.disconnect(); v.lp?.disconnect(); v.echo?.disconnect(); v.spot?.free(); }; this.live.push(v); v.node = s;
    if (this.log.push({ name, t: performance.now() / 1000, at: at?.toArray().map((n) => +n.toFixed(2)) }) > 400) this.log.shift(); if (at) this.onPlay(name, v.at, volume); return v;
  }
  private place(v: any, first = false) {
    const c = this.ctx, straight = this.ear.distanceTo(v.at), h = straight < .6 || this.open ? null : this.route(v.at), from = h?.at ?? v.at, d = h?.dist ?? straight, thru = h?.through ?? 0, t = c.currentTime;
    const close = clamp((1.1 - straight) / .9), gain = v.volume * 10 ** (HUSH * clamp((d - NEAR) / (FAR - NEAR)) / 20) * lerp(1, .6, thru) * (1 + .7 * close), cut = lerp(lerp(20000, 9000, clamp((d - 6) / 20)), 1500, thru), k = first ? 0 : .06;
    const set = (p: AudioParam, x: number) => k ? p.setTargetAtTime(x, t, k) : p.setValueAtTime(x, t); set(v.g.gain, gain); set(v.lp.frequency, cut); set(v.send.gain, lerp(.35, 1.1, clamp(d / 12)) * (1 - .85 * close)); set(v.echo.gain, lerp(.9, .5, clamp(d / 12)) * (1 - .8 * close));
    v.from = from; v.close = close; this.aim(v, first);
  }
  /** Where it is from the head, as the head is now. */
  private aim(v: any, first = false) { const dir = v.from === v.at || !v.from ? v.at.clone().sub(this.ear) : v.from.clone().sub(this.ear); if (dir.length() < .05) dir.copy(this.fwd); v.spot.place(dir.normalize(), v.close, first); }
  private tock = 0;
  /** Every frame: where the head is and which way it faces. */
  listen(cam: T.Camera, dt: number) {
    cam.getWorldPosition(this.ear); cam.getWorldDirection(this.fwd); cam.getWorldQuaternion(this.ears.turn).invert();
    if ((this.tock += dt) > .06) { this.tock = 0; for (const v of this.live) if (v.at) this.place(v); this.walls?.tick((d) => this.far(d)); } else { for (const v of this.live) if (v.at) this.aim(v); this.walls?.aim(); }
  }
  quiet(fade = .2) { for (const v of [...this.live]) v.stop(fade); }
}
