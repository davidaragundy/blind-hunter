/** Sound placed exactly where it happens. What is behind a wall reaches you through the doorway it would really come through. */
import * as T from 'three'; import { BASE, type Assets } from './assets'; import { clamp, lerp, rand } from './maths'; import { onSettings, settings } from '../settings'; import { Ears, Spot, Walls } from './ears';
type Take = { f: string; len: number; first: number }; 
/** One way a sound reaches you. at: where it seems to come from, dist: how far it has travelled, lost: decibels left behind on the way, dull: 0 clear to 1 muffled. wall: straight through something solid. */
export type Heard = { at: T.Vector3; dist: number; lost: number; dull?: number; wall?: boolean };
const NEAR = 1.2, FAR = 26, HUSH = -38; // full volume up close, and this many decibels down at the far end
export type Voice = { stop(fade?: number): void; at: T.Vector3 | null; done: boolean; node?: AudioBufferSourceNode };
export class Sound {
  ears: Ears; private walls: Walls | null = null; /** Nothing in the way, for the sound check. */ open = false; /** Set by the level: how many metres to the wall that way. */ far: (dir: T.Vector3) => number = () => 20;
  ctx: AudioContext; private out: GainNode; private room: GainNode; private wet: GainNode; private tail: { v: ConvolverNode; g: GainNode } | null = null; private tailed = 0; /** Set by the level: seconds of tail where you stand, or 0 to leave it. */ size: () => number = () => 0; private list: Record<string, Take[]> = {}; private bufs = new Map<string, AudioBuffer>(); private last = new Map<string, number>(); private live: any[] = [];
  /** Set by the level: the ways a sound reaches you once walls are in the way. None means nothing is. */
  route: (from: T.Vector3) => Heard[] = () => []; onPlay: (name: string, at: T.Vector3, volume: number) => void = () => {}; log: { name: string; t: number; at?: number[] }[] = [];
  private ear = new T.Vector3(); private fwd = new T.Vector3(0, 0, -1);
  constructor(private assets: Assets) {
    this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }); const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .16;
    this.out = c.createGain(); this.out.connect(lim).connect(c.destination); this.room = c.createGain(); this.wet = c.createGain(); this.wet.gain.value = .32; this.wet.connect(this.out); this.space(.55); const level = c.createGain(); level.gain.value = .75; level.connect(this.out); this.ears = new Ears(c, level);
    const v = () => this.out.gain.setTargetAtTime(settings.volume, c.currentTime, .03); v(); onSettings(v);
  }
  /** The size of the place, in seconds of tail: a few early bounces, then a short dark decay. */
  space(seconds: number) {
    if (Math.abs(seconds - this.tailed) < .03) return; this.tailed = seconds;
    const r = this.ctx.sampleRate, n = (r * seconds * 1.4) | 0, b = this.ctx.createBuffer(2, n, r);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / r, k = clamp(1 - t / (seconds * 1.4)); lp = lerp(lp, Math.random() * 2 - 1, lerp(.55, .12, clamp(t / seconds))); d[i] = t < .008 ? 0 : lp * Math.exp(-6.9 * t / seconds) * k * .5; } for (let e = 0; e < 7; e++) { const i = (r * rand(.006, .045)) | 0; d[i] += (e % 2 ? -1 : 1) * rand(.25, .5) * (1 - i / r / .06); } }
    const c = this.ctx, t = c.currentTime, v = c.createConvolver(), g = c.createGain(), old = this.tail; v.buffer = b; this.room.connect(v).connect(g).connect(this.wet); this.tail = { v, g }; if (!old) return; // the next room fades in over the last one
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .35); old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, .12); setTimeout(() => { this.room.disconnect(old.v); old.v.disconnect(); old.g.disconnect(); }, 1500);
  }
  /** Phones only allow sound after a touch. */
  wake() { if (this.ctx.state !== 'running') void this.ctx.resume(); }
  pause(on: boolean) { void (on ? this.ctx.suspend() : this.ctx.resume()); }
  async load(names?: string[]) {
    this.list = { ...await this.assets.json('sounds/sounds.json'), ...await this.assets.json('sounds/voices.json') }; if (!this.ears.ready) { await this.ears.load(this.assets); if (!this.walls) { this.walls = new Walls(this.ears); let had = -1; const e = () => { if (settings.ears !== had) this.ears.use(had = settings.ears); }; e(); onSettings(e); } }
    await Promise.all(Object.entries(this.list).filter(([n]) => !names || names.includes(n)).flatMap(([, ts]) => ts.map(async (t) => {
      if (this.bufs.has(t.f)) return; const b = await this.ctx.decodeAudioData((await this.assets.bytes(`sounds/${t.f}.mp3`)).slice(0)), extra = b.duration - t.len; // every browser pads MP3 its own way, so find the true start
      const d = b.getChannelData(0); let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); let i = 0; while (i < d.length && Math.abs(d[i]) < peak * .05) i++; (b as any).skip = clamp(i / b.sampleRate - t.first, 0, Math.max(0, extra) + .06); this.bufs.set(t.f, b);
    })));
  }
  /** Is there a sound called this, ready to play? */ has = (name: string) => !!this.list[name]?.some((t) => this.bufs.has(t.f));
  length = (name: string) => this.list[name]?.[0]?.len ?? 0;
  /** volume 1 is as recorded. at: where in the world, or nothing for a sound in your own hands. */
  play(name: string, at: T.Vector3 | null = null, volume = 1, { loop = false, pitch = .03, follow = false, delay = 0 } = {}): Voice {
    const takes = this.list[name]?.filter((t) => this.bufs.has(t.f)); if (!takes?.length) { console.warn(this.list[name] ? 'sound not loaded here:' : 'no sound', name); return { stop() {}, at: null, done: true }; }
    let i = (Math.random() * takes.length) | 0; if (takes.length > 1 && i === this.last.get(name)) i = (i + 1) % takes.length; this.last.set(name, i); // never the same take twice running
    const c = this.ctx, b = this.bufs.get(takes[i].f)!, s = c.createBufferSource(), g = c.createGain(), send = c.createGain(), now = c.currentTime + delay; s.buffer = b; s.playbackRate.value = 1 + rand(-pitch, pitch); s.connect(g); const skip = (b as any).skip as number;
    const v: any = { at: at ? (follow ? at : at.clone()) : null, volume, g, send, done: false, s, stop(fade = .08) { if (v.done) return; v.volume = 0; /* or the next place() would turn it back up */ g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, fade / 3); try { s.stop(c.currentTime + fade * 2); } catch { /* already over */ } } };
    if (at) { // three fixed colours, clear, dull and through a wall, that only ever change in loudness, so nothing is modulated while it plays
      const tone = (hz: number, q = .4) => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.Q.value = q; return f; }; v.air = c.createGain(); v.clear = c.createGain(); v.dull = c.createGain(); v.dim = tone(1300); g.connect(v.clear).connect(v.air); g.connect(v.dim).connect(v.dull).connect(v.air); v.spot = new Spot(this.ears, v.air); v.echo = c.createGain(); v.air.connect(v.echo).connect(this.walls!.in); v.air.connect(send);
      v.wall = c.createGain(); v.wall.gain.value = 0; v.thick = tone(700); v.thick2 = tone(1100); g.connect(v.thick).connect(v.thick2).connect(v.wall); v.wall.connect(send); g.gain.value = 1; v.off = new T.Vector3(); this.place(v, true); }
    else { g.gain.value = volume; g.connect(this.out); g.connect(send); send.gain.value = .5; v.echo = c.createGain(); v.echo.gain.value = .8; g.connect(v.echo).connect(this.walls!.in); }
    send.connect(this.room); if (loop) { s.loop = true; s.loopStart = skip; s.loopEnd = skip + takes[i].len; } s.start(now, skip); s.onended = () => { v.done = true; this.live.splice(this.live.indexOf(v), 1); g.disconnect(); send.disconnect(); for (const k of ['air', 'clear', 'dull', 'dim', 'wall', 'thick', 'thick2', 'echo']) v[k]?.disconnect(); v.spot?.free(); v.behind?.free(); }; this.live.push(v); v.node = s;
    if (this.log.push({ name, t: performance.now() / 1000, at: at?.toArray().map((n) => +n.toFixed(2)) }) > 400) this.log.shift(); if (at) this.onPlay(name, v.at, volume); return v;
  }
  private place(v: any, first = false) {
    const c = this.ctx, straight = this.ear.distanceTo(v.at), ways = straight < .6 || this.open ? [] : this.route(v.at), wall = ways.find((w) => w.wall), air = ways.find((w) => !w.wall) ?? (wall ? null : { at: v.at, dist: straight, lost: 0, dull: 0 }), t = c.currentTime, set = (p: AudioParam, x: number) => first ? p.setValueAtTime(x, t) : p.setTargetAtTime(x, t, .06), loud = (w: Heard) => 10 ** ((HUSH * clamp((w.dist - NEAR) / (FAR - NEAR)) - w.lost) / 20);
    const close = clamp((1.1 - straight) / .9), open = air ? v.volume * loud(air) * (1 + .7 * close) : 0, dull = air ? Math.max(air.dull ?? 0, .4 * clamp((air.dist - 6) / 20)) : 1, thru = wall ? v.volume * loud(wall) : 0, d = Math.min(air?.dist ?? 99, wall?.dist ?? 99);
    set(v.clear.gain, open * (1 - dull)); set(v.dull.gain, open * dull); set(v.wall.gain, thru); set(v.send.gain, lerp(.35, 1.1, clamp(d / 12)) * (1 - .85 * close)); set(v.echo.gain, lerp(.9, .5, clamp(d / 12)) * (1 - .8 * close)); if (thru && !v.behind) v.behind = new Spot(this.ears, v.wall);
    const to = air?.at ?? v.at, was = v.from; if (!first && was && was !== to) v.off.add(was).sub(to); v.from = to; v.close = close; this.aim(v, first); // a new way round slides there instead of jumping
  }
  /** Where it is from the head, as the head is now. */
  private aim(v: any, first = false, dt = 0) { v.off.multiplyScalar(Math.exp(-9 * dt)); const dir = v.from.clone().add(v.off).sub(this.ear); if (dir.length() < .05) dir.copy(this.fwd); v.spot.place(dir.normalize(), v.close, first); if (v.behind) { const b = v.at.clone().sub(this.ear); if (b.length() < .05) b.copy(this.fwd); v.behind.place(b.normalize(), 0, first || !v.hid); v.hid = true; } }
  private tock = 0;
  /** Every frame: where the head is and which way it faces. */
  listen(cam: T.Camera, dt: number) {
    cam.getWorldPosition(this.ear); cam.getWorldDirection(this.fwd); cam.getWorldQuaternion(this.ears.turn).invert();
    if ((this.tock += dt) > .06) { this.tock = 0; for (const v of this.live) if (v.at) { this.aim(v, false, dt); this.place(v); } this.walls?.tick((d) => this.far(d)); const s = this.size(); if (s) this.space(s); } else { for (const v of this.live) if (v.at) this.aim(v, false, dt); this.walls?.aim(); }
  }
  quiet(fade = .2) { for (const v of [...this.live]) v.stop(fade); }
}
