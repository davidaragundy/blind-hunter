/** Sound placed exactly where it happens. What is behind a wall reaches you through the doorway it would really come through. */
import * as T from 'three'; import { BASE, type Assets } from './assets'; import { clamp, lerp, rand } from './maths'; import { onSettings, settings } from '../settings'; import { Ears, Spot, Walls } from './ears'; import { Echo, type Trace } from './echo'; import { Air } from './air';
type Take = { f: string; len: number; first: number }; 
/** One way a sound reaches you. at: where it seems to come from, dist: how far it has travelled, lost: decibels left behind on the way, dull: 0 clear to 1 muffled. wall: straight through something solid. */
export type Heard = { at: T.Vector3; dist: number; lost: number; dull?: number; wall?: boolean };
/** How much of a room's true echo is let in. The recordings were made close up, and all of it at once is more than ears expect. */ const WET = .3;
const NEAR = 1.2, FAR = 26, HUSH = -38; // full volume up close, and this many decibels down at the far end
export type Voice = { stop(fade?: number): void; at: T.Vector3 | null; done: boolean; node?: AudioBufferSourceNode };
/** How much to turn a line up or down. A whisper stays softer than talk and a scream louder, but no line gets lost and none jumps out: half of what is missing below ordinary talk comes back, and a fifth of what is over it goes. */
function level(d: Float32Array, rate: number) { const n = rate / 10 | 0; let top = 0; for (let i = 0; i + n <= d.length; i += n) { let e = 0; for (let j = i; j < i + n; j += 3) e += d[j] * d[j]; top = Math.max(top, e * 3 / n); } const off = -16 - 10 * Math.log10(top + 1e-9); return 10 ** (clamp(off > 0 ? off * .5 : off * .2, -4, 8) / 20); }
export class Sound {
  ears: Ears; private walls: Walls | null = null; /** Nothing in the way, for the sound check. */ open = false; /** Set by the level: how many metres to the wall that way. */ far: (dir: T.Vector3) => number = () => 20;
  ctx: AudioContext; /** The last thing before the speakers, for the recorder. */ end: AudioNode; private out: GainNode; private room: GainNode; /** The room you are in, answering. */ echo: Echo | null = null; /** What never stops. */ air: Air | null = null; /** Set by the level: which room that is, -1 to keep the last, and how to look around it. */ inside: () => number = () => -1; around: (() => Trace) | null = null; private list: Record<string, Take[]> = {}; private bufs = new Map<string, AudioBuffer>(); private last = new Map<string, number>(); private live: any[] = [];
  /** Set by the level: the ways a sound reaches you once walls are in the way. None means nothing is. */
  route: (from: T.Vector3) => Heard[] = () => []; onPlay: (name: string, at: T.Vector3, volume: number) => void = () => {}; log: { name: string; t: number; at?: number[] }[] = [];
  private ear = new T.Vector3(); private fwd = new T.Vector3(0, 0, -1);
  constructor(private assets: Assets) {
    this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }); const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .16;
    this.out = c.createGain(); this.out.connect(lim).connect(c.destination); this.end = lim; this.room = c.createGain(); this.room.gain.value = WET; const level = c.createGain(); level.gain.value = .75; level.connect(this.out); this.ears = new Ears(c, level);
    const v = () => this.out.gain.setTargetAtTime(settings.volume, c.currentTime, .03); v(); onSettings(v);
  }
  /** Phones only allow sound after a touch. */
  wake() { if (this.ctx.state !== 'running') void this.ctx.resume(); }
  pause(on: boolean) { void (on ? this.ctx.suspend() : this.ctx.resume()); }
  /** What this place asked for, and what every place needs. */ private asked = new Set<string>(); private always: Set<string> | null = null;
  /** A new place begins: what was loaded before the first one stays for good. */ begin() { this.always ??= new Set(this.asked); this.asked.clear(); }
  /** These are his own, and go with him everywhere. */ stay(names: string[]) { for (const n of names) (this.always ?? this.asked).add(n); }
  /** Lets go of the voices and noises only other places use. */ sweep() { const need = new Set<string>(); for (const n of [...this.always ?? [], ...this.asked]) for (const t of this.list[n] ?? []) need.add(t.f); for (const f of this.bufs.keys()) if (!need.has(f)) this.bufs.delete(f); }
  async load(names?: string[]) {
    for (const n of names ?? []) this.asked.add(n);
    this.list = { ...await this.assets.json('sounds/sounds.json'), ...await this.assets.json('sounds/voices.json') }; if (!this.ears.ready) { await this.ears.load(this.assets); if (!this.walls) { this.walls = new Walls(this.ears); this.echo = new Echo(this.ears); this.air = new Air(this.ears, (n) => { const t = this.list[n]?.[0], b = t && this.bufs.get(t.f); return b ? { b, from: (b as any).skip, len: t.len } : null; }); this.room.connect(this.echo.in); let had = -1; const e = () => { if (settings.ears !== had) this.ears.use(had = settings.ears); }; e(); onSettings(e); } }
    const said = await this.assets.json('sounds/voices.json'); await Promise.all(Object.entries(this.list).filter(([n]) => !names || names.includes(n)).flatMap(([name, ts]) => ts.map(async (t) => {
      if (this.bufs.has(t.f)) return; const b = await this.assets.bytes(`sounds/${t.f}.mp3`).then((x) => this.ctx.decodeAudioData(x.slice(0))).catch((e) => { console.warn('sound lost:', t.f, e); return null; }); if (!b) return; /* one lost sound must never leave him in the dark for good */ const extra = b.duration - t.len; // every browser pads MP3 its own way, so find the true start
      const d = b.getChannelData(0); let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); let i = 0; while (i < d.length && Math.abs(d[i]) < peak * .05) i++; (b as any).skip = clamp(i / b.sampleRate - t.first, 0, Math.max(0, extra) + .06); if (said[name]) (b as any).lift = level(d, b.sampleRate); this.bufs.set(t.f, b);
    })));
  }
  /** Is there a sound called this, ready to play? */ has = (name: string) => !!this.list[name]?.some((t) => this.bufs.has(t.f));
  length = (name: string) => this.list[name]?.[0]?.len ?? 0;
  /** volume 1 is as recorded. at: where in the world, or nothing for a sound in your own hands. */
  play(name: string, at: T.Vector3 | null = null, volume = 1, { loop = false, pitch = .03, follow = false, delay = 0, phone = false, /** A finished mix: straight to the ears, both sides as they are. */ dry = false } = {}): Voice {
    const takes = this.list[name]?.filter((t) => this.bufs.has(t.f)); if (!takes?.length) { console.warn(this.list[name] ? 'sound not loaded here:' : 'no sound', name); return { stop() {}, at: null, done: true }; }
    let i = (Math.random() * takes.length) | 0; if (takes.length > 1 && i === this.last.get(name)) i = (i + 1) % takes.length; this.last.set(name, i); // never the same take twice running
    const c = this.ctx, b = this.bufs.get(takes[i].f)!, s = c.createBufferSource(), g = c.createGain(), send = c.createGain(), now = c.currentTime + delay; s.buffer = b; s.playbackRate.value = 1 + rand(-pitch, pitch); if (phone) this.line(s, g); else s.connect(g); const skip = (b as any).skip as number; if ((b as any).lift) volume = Math.min(volume, Math.sqrt(volume)) * (b as any).lift; // nobody talks half as loud again because a scene asked for it
    const v: any = { at: at ? (follow ? at : at.clone()) : null, volume, g, send, phone, done: false, s, stop(fade = .08) { if (v.done) return; v.volume = 0; /* or the next place() would turn it back up */ g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, fade / 3); try { s.stop(c.currentTime + fade * 2); } catch { /* already over */ } } };
    if (at) { // three fixed colours, clear, dull and through a wall, that only ever change in loudness, so nothing is modulated while it plays
      const tone = (hz: number, q = .4) => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.Q.value = q; return f; }; v.air = c.createGain(); v.clear = c.createGain(); v.dull = c.createGain(); v.dim = tone(1300); g.connect(v.clear).connect(v.air); g.connect(v.dim).connect(v.dull).connect(v.air); v.spot = new Spot(this.ears, v.air); v.echo = c.createGain(); v.air.connect(v.echo).connect(this.walls!.in); v.air.connect(send);
      v.wall = c.createGain(); v.wall.gain.value = 0; v.thick = tone(700); v.thick2 = tone(1100); g.connect(v.thick).connect(v.thick2).connect(v.wall); v.wall.connect(send); g.gain.value = 1; v.off = new T.Vector3(); this.place(v, true); }
    else if (dry) { g.gain.value = volume; g.connect(this.out); } else { g.gain.value = volume; g.connect(this.out); g.connect(send); send.gain.value = .32; /* his own mouth and hands are much closer than the walls */ v.echo = c.createGain(); v.echo.gain.value = .5; g.connect(v.echo).connect(this.walls!.in); }
    send.connect(this.room); if (loop) { s.loop = true; s.loopStart = skip; s.loopEnd = skip + takes[i].len; } s.start(now, skip); s.onended = () => { v.done = true; this.live.splice(this.live.indexOf(v), 1); g.disconnect(); send.disconnect(); for (const k of ['air', 'clear', 'dull', 'dim', 'wall', 'thick', 'thick2', 'echo']) v[k]?.disconnect(); v.spot?.free(); v.behind?.free(); }; this.live.push(v); v.node = s;
    if (this.log.push({ name, t: performance.now() / 1000, at: at?.toArray().map((n) => +n.toFixed(2)) }) > 400) this.log.shift(); if (at) this.onPlay(name, v.at, volume); return v;
  }
  /** What a telephone leaves of a voice: a small microphone that is easily too loud, and the narrow band the line carries. */
  private line(from: AudioNode, to: AudioNode) {
    const c = this.ctx, cut = (type: BiquadFilterType, hz: number) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = .7; return f; }, mic = c.createWaveShaper(), up = c.createGain(), n = 1024; mic.curve = Float32Array.from({ length: n }, (_, i) => Math.tanh((i / (n - 1) * 2 - 1) * 2.4) / 1.35); mic.oversample = '4x'; up.gain.value = 1.25; const out = c.createGain(); out.gain.value = .5;
    from.connect(up).connect(cut('highpass', 280)).connect(cut('highpass', 280)).connect(mic).connect(cut('highpass', 260)).connect(cut('lowpass', 3500)).connect(cut('lowpass', 3500)).connect(out).connect(to);
  }
  private place(v: any, first = false) {
    const c = this.ctx, straight = this.ear.distanceTo(v.at), ways = straight < .6 || this.open ? [] : this.route(v.at), wall = ways.find((w) => w.wall), air = ways.find((w) => !w.wall) ?? (wall ? null : { at: v.at, dist: straight, lost: 0, dull: 0 }), t = c.currentTime, set = (p: AudioParam, x: number) => first ? p.setValueAtTime(x, t) : p.setTargetAtTime(x, t, .06), loud = (w: Heard) => 10 ** ((HUSH * clamp((w.dist - NEAR) / (FAR - NEAR)) - w.lost) / 20);
    const close = clamp((1.1 - straight) / .9), open = air ? v.volume * loud(air) * (1 + .7 * close) : 0, dull = air ? Math.max(air.dull ?? 0, .4 * clamp((air.dist - 6) / 20)) : 1, thru = wall ? v.volume * loud(wall) : 0, d = Math.min(air?.dist ?? 99, wall?.dist ?? 99);
    set(v.clear.gain, open * (1 - dull)); set(v.dull.gain, open * dull); set(v.wall.gain, thru); set(v.send.gain, 10 ** (-HUSH * .6 * clamp((d - NEAR) / (FAR - NEAR)) / 20) * (1 - .6 * close) * (v.phone ? .12 : 1)); /* a room fills evenly: far off you hear mostly the room, close up mostly the thing */ set(v.echo.gain, lerp(.9, .5, clamp(d / 12)) * (1 - .8 * close) * (v.phone ? .3 : 1)); if (thru && !v.behind) v.behind = new Spot(this.ears, v.wall);
    const to = air?.at ?? v.at, was = v.from; if (!first && was && was !== to) v.off.add(was).sub(to); v.from = to; v.close = close; this.aim(v, first); // a new way round slides there instead of jumping
  }
  /** Where it is from the head, as the head is now. */
  private aim(v: any, first = false, dt = 0) { v.off.multiplyScalar(Math.exp(-9 * dt)); const dir = v.from.clone().add(v.off).sub(this.ear); if (dir.length() < .05) dir.copy(this.fwd); v.spot.place(dir.normalize(), v.close, first); if (v.behind) { const b = v.at.clone().sub(this.ear); if (b.length() < .05) b.copy(this.fwd); v.behind.place(b.normalize(), 0, first || !v.hid); v.hid = true; } }
  private tock = 0;
  /** Every frame: where the head is and which way it faces. */
  listen(cam: T.Camera, dt: number) {
    cam.getWorldPosition(this.ear); cam.getWorldDirection(this.fwd); cam.getWorldQuaternion(this.ears.turn).invert();
    if ((this.tock += dt) > .06) { this.tock = 0; for (const v of this.live) if (v.at) { this.aim(v, false, dt); this.place(v); } this.walls?.tick((d) => this.far(d)); this.echo?.aim(); } else { for (const v of this.live) if (v.at) this.aim(v, false, dt); this.walls?.aim(); this.echo?.aim(); this.air?.aim(); }
    if (this.around && this.echo) { const r = this.inside(); if (r >= 0) this.echo.tick(r, this.around); }
  }
  quiet(fade = .2) { for (const v of [...this.live]) v.stop(fade); }
}
