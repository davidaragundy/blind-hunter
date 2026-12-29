/** Sound placed exactly where it happens. What is behind a wall reaches you through the doorway it would really come through. */
import * as T from 'three'; import { BASE, type Assets } from './assets'; import { clamp, lerp, rand } from './maths'; import { onSettings, settings } from '../settings'; import { Ears, Spot, Walls } from './ears'; import { Echo, type Trace } from './echo'; import { Air } from './air'; import { beatsOf } from '../game/beats';
type Take = { f: string; len: number; first: number }; 
/** One way a sound reaches you. at: where it seems to come from, dist: how far it has travelled, lost: decibels left behind on the way, dull: 0 clear to 1 muffled. wall: straight through something solid. */
export type Heard = { at: T.Vector3; dist: number; lost: number; dull?: number; wall?: boolean };
/** How much of a room's true echo is let in. The recordings were made close up, and all of it at once is more than ears expect. */ const WET = .3;
/** How loud the telephone is at his ear. */ const LINE = .75;
const NEAR = 1.2, FAR = 26, HUSH = -38; // full volume up close, and this many decibels down at the far end
/** What shuts the ears for a moment, and how much. His own he is ready for. */ const BLASTS: Record<string, number> = { shotDouble: 1, hisGun: 1, fire: .6, revolverFire: .5 };
export type Voice = { stop(fade?: number): void; at: T.Vector3 | null; done: boolean; /** Follow something with it: set it while it plays, and it glides there. */ volume: number; node?: AudioBufferSourceNode };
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
    this.out = c.createGain(); this.ear2(this.out, lim); lim.connect(c.destination); this.end = lim; this.room = c.createGain(); this.room.gain.value = WET; const level = c.createGain(); level.gain.value = .75; level.connect(this.out); this.ears = new Ears(c, level);
    const v = () => this.out.gain.setTargetAtTime(settings.volume, c.currentTime, .03); v(); onSettings(v);
  }
  private deaf: { clear: GainNode; dull: GainNode; ring: GainNode }[] = [];
  /** The very last stretch, one lane for each ear, so that one of them can go deaf. Both ways through are always there and only change in loudness. */
  private ear2(from: GainNode, to: AudioNode) {
    const c = this.ctx, m = c.createChannelMerger(2), s = c.createChannelSplitter(2), g = (v: number) => { const n = c.createGain(); n.gain.value = v; return n; }; from.channelCount = 2; from.channelCountMode = 'explicit'; from.connect(s); m.connect(to);
    for (const i of [0, 1]) { const clear = g(1), dull = g(0), ring = g(0), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = -3; s.connect(clear, i); clear.connect(m, 0, i); s.connect(f, i); f.connect(dull).connect(m, 0, i); ring.connect(m, 0, i); this.deaf.push({ clear, dull, ring }); }
  }
  private whine: OscillatorNode | null = null;
  /** A shot right beside his head. That ear hears next to nothing but its own ringing, as through a wall of water, and comes back over the seconds given; the other is dazed for a moment. */
  deafen(side: 'left' | 'right', seconds = 90) {
    this.undeafen(0); const c = this.ctx, t = c.currentTime, w = this.whine = c.createOscillator(); w.frequency.value = 5850; w.start(); w.stop(t + seconds * 1.6);
    this.deaf.forEach((e, i) => { const hit = i === (side === 'right' ? 1 : 0), hold = t + (hit ? seconds * .3 : 1.2), back = hit ? seconds * .22 : 2.5; w.connect(e.ring); for (const [p, low, end] of [[e.clear.gain, hit ? .03 : .22, 1], [e.dull.gain, hit ? .35 : .5, 0]] as const) { p.setValueAtTime(p.value, t); p.setTargetAtTime(low, t + .05, .03); p.setTargetAtTime(end, hold, back); } e.ring.gain.setValueAtTime(0, t); e.ring.gain.setTargetAtTime(hit ? .011 : .0025, t + .08, .1); e.ring.gain.setTargetAtTime(0, t + (hit ? seconds * .15 : 2), hit ? seconds * .25 : 4); });
  }
  /** Both ears as they were, for a new start. */ undeafen(fade = .3) { const t = this.ctx.currentTime; this.whine?.stop(t + fade); this.whine = null; for (const e of this.deaf) for (const [p, v] of [[e.clear.gain, 1], [e.dull.gain, 0], [e.ring.gain, 0]] as const) { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, Math.max(.01, fade / 3)); } }
  /** A gun goes off near him, indoors: for a moment both ears shut themselves, and the room comes back out of the ringing. k: 1 right in front of him. After the one beside his ear, that is bad enough as it is. */
  private stun(k: number) {
    const c = this.ctx, t = c.currentTime; if (this.whine || k < .1) return; const w = c.createOscillator(); w.frequency.value = 4700; w.start(); w.stop(t + 5); w.onended = () => w.disconnect();
    for (const e of this.deaf) { w.connect(e.ring); for (const [p, low, end] of [[e.clear.gain, 1 - .82 * k, 1], [e.dull.gain, .45 * k, 0]] as const) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); /* the shot itself is heard whole */ p.setTargetAtTime(low, t + .16, .05); p.setTargetAtTime(end, t + .75, .55); } e.ring.gain.cancelScheduledValues(t); e.ring.gain.setValueAtTime(e.ring.gain.value, t); e.ring.gain.setTargetAtTime(.0035 * k, t + .16, .05); e.ring.gain.setTargetAtTime(0, t + .7, .7); }
  }
  /** For a place that is only known by its numbers. */ point = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  /** Phones only allow sound after a touch. */
  wake() { if (this.ctx.state !== 'running') void this.ctx.resume(); }
  pause(on: boolean) { void (on ? this.ctx.suspend() : this.ctx.resume()); }
  /** What this place asked for, and what every place needs. */ private asked = new Set<string>(); private always: Set<string> | null = null;
  /** A new place begins: what was loaded before the first one stays for good. */ begin() { this.always ??= new Set(this.asked); this.asked.clear(); }
  /** These are his own, and go with him everywhere. */ stay(names: string[]) { for (const n of names) (this.always ?? this.asked).add(n); }
  /** Lets go of the voices and noises only other places use. */ sweep() { const need = new Set<string>(); for (const n of [...this.always ?? [], ...this.asked]) for (const t of this.list[n] ?? []) need.add(t.f); for (const f of this.bufs.keys()) if (!need.has(f)) this.bufs.delete(f); }
  /** Lets go of one long track as soon as nothing plays it any more: decoded, four minutes take a hundred megabytes. */
  drop(name: string) { this.asked.delete(name); this.always?.delete(name); const free = () => { if (this.live.some((v) => v.name === name)) { setTimeout(free, 500); return; } if (!this.asked.has(name)) for (const t of this.list[name] ?? []) this.bufs.delete(t.f); }; free(); }
  async load(names?: string[]) {
    names &&= [...names, ...beatsOf(names)]; for (const n of names ?? []) this.asked.add(n);
    this.list = { ...await this.assets.json('sounds/sounds.json'), ...await this.assets.json('sounds/voices.json') }; if (!this.ears.ready) { await this.ears.load(this.assets); if (!this.walls) { this.walls = new Walls(this.ears); this.echo = new Echo(this.ears); this.air = new Air(this.ears, (n) => { const t = this.list[n]?.[0], b = t && this.bufs.get(t.f); return b ? { b, from: (b as any).skip, len: t.len } : null; }); this.room.connect(this.echo.in); let had = -1; const e = () => { if (settings.ears !== had) this.ears.use(had = settings.ears); }; e(); onSettings(e); } }
    const said = await this.assets.json('sounds/voices.json'); await Promise.all(Object.entries(this.list).filter(([n]) => !names || names.includes(n)).flatMap(([name, ts]) => ts.map(async (t) => {
      if (this.bufs.has(t.f)) return; const b = await this.assets.bytes(`sounds/${t.f}.mp3`).then((x) => this.ctx.decodeAudioData(x.slice(0))).catch((e) => { console.warn('sound lost:', t.f, e); return null; }); if (!b) return; /* one lost sound must never leave him in the dark for good */ const extra = b.duration - t.len; // every browser pads MP3 its own way, so find the true start
      const d = b.getChannelData(0); let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); let i = 0; while (i < d.length && Math.abs(d[i]) < peak * .05) i++; (b as any).skip = clamp(i / b.sampleRate - t.first, 0, Math.max(0, extra) + .06); if (said[name]) (b as any).lift = level(d, b.sampleRate); this.bufs.set(t.f, b); this.assets.forget(`sounds/${t.f}.mp3`);
    })));
  }
  /** Is there a sound called this, ready to play? */ has = (name: string) => !!this.list[name]?.some((t) => this.bufs.has(t.f));
  /** Its phrases, [second it begins, words], when voices.json has them under `says`. */ phrases = (name: string): [number, string][] | undefined => (this.list[name]?.[0] as { says?: [number, string][] })?.says;
  length = (name: string) => this.list[name]?.[0]?.len ?? 0;
  /** volume 1 is as recorded. at: where in the world, or nothing for a sound in your own hands. */
  play(name: string, at: T.Vector3 | null = null, volume = 1, { loop = false, pitch = .03, follow = false, delay = 0, phone = false as boolean | 'tone' | /** Behind a door or a floor from where that phone lies. */ 'far', /** A finished mix: straight to the ears, both sides as they are. */ dry = false } = {}): Voice {
    const takes = this.list[name]?.filter((t) => this.bufs.has(t.f)); if (!takes?.length) { console.warn(this.list[name] ? 'sound not loaded here:' : 'no sound', name); return { stop() {}, at: null, done: true, volume: 0 }; }
    if (BLASTS[name] && !delay && this.air?.now !== 'open') this.stun(BLASTS[name] * (at ? clamp(1.1 - this.ear.distanceTo(at) / 9) : 1));
    let i = (Math.random() * takes.length) | 0; if (takes.length > 1 && i === this.last.get(name)) i = (i + 1) % takes.length; this.last.set(name, i); // never the same take twice running
    const c = this.ctx, b = this.bufs.get(takes[i].f)!, s = c.createBufferSource(), g = c.createGain(), send = c.createGain(), now = c.currentTime + delay; s.buffer = b; s.playbackRate.value = 1 + rand(-pitch, pitch); s.connect(g); const skip = (b as any).skip as number; if ((b as any).lift) volume = Math.min(volume, Math.sqrt(volume)) * (b as any).lift; // nobody talks half as loud again because a scene asked for it
    const v: any = { name, dry, tone: phone === 'tone', at: at ? (follow ? at : at.clone()) : null, volume, had: volume, due: now, g, send, loop, said: !!(b as any).lift, done: false, s, stop(fade = .08) { if (v.done) return; v.over = true; v.volume = 0; /* or the next place() would turn it back up */ g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, fade / 3); try { s.stop(c.currentTime + fade * 2); } catch { /* already over */ } } };
    if (phone && at) { const w = this.line(at); v.at = null; v.wired = true; g.gain.value = volume; g.connect(phone === 'tone' ? w.tone : phone === 'far' ? w.far : w.mic); }
    else if (at) { // three fixed colours, clear, dull and through a wall, that only ever change in loudness, so nothing is modulated while it plays
      const tone = (hz: number, q = .4) => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.Q.value = q; return f; }; v.air = c.createGain(); v.clear = c.createGain(); v.dull = c.createGain(); v.dim = tone(1300); g.connect(v.clear).connect(v.air); g.connect(v.dim).connect(v.dull).connect(v.air); v.spot = new Spot(this.ears, v.air); v.echo = c.createGain(); v.air.connect(v.echo).connect(this.walls!.in); v.air.connect(send);
      v.wall = c.createGain(); v.wall.gain.value = 0; v.thick = tone(700); v.thick2 = tone(1100); g.connect(v.thick).connect(v.thick2).connect(v.wall); v.wall.connect(send); g.gain.value = 1; v.off = new T.Vector3(); this.place(v, true); }
    else if (dry) { g.gain.value = volume; g.connect(this.out); } else { g.gain.value = volume; g.connect(this.out); g.connect(send); send.gain.value = .32; /* his own mouth and hands are much closer than the walls */ v.echo = c.createGain(); v.echo.gain.value = .5; g.connect(v.echo).connect(this.walls!.in); }
    send.connect(this.room); if (loop) { s.loop = true; s.loopStart = skip; s.loopEnd = skip + takes[i].len; } s.start(now, skip); s.onended = () => { v.done = true; this.live.splice(this.live.indexOf(v), 1); g.disconnect(); send.disconnect(); for (const k of ['air', 'clear', 'dull', 'dim', 'wall', 'thick', 'thick2', 'echo']) v[k]?.disconnect(); v.spot?.free(); v.behind?.free(); }; this.live.push(v); v.node = s;
    if (this.log.push({ name, t: performance.now() / 1000, at: at?.toArray().map((n) => +n.toFixed(2)) }) > 400) this.log.shift(); if (at) this.onPlay(name, v.at, volume); return v;
  }
  /** A recorded line as it is: the sound itself, how long it is, and its phrases. null: not here. */ voice(name: string): { data: Float32Array; rate: number; skip: number; seconds: number; says: [number, string][] } | null { const t = this.list[name]?.[0] as { f: string; len: number; says?: [number, string][]; /** The same, word by word. */ words?: [number, string][] } | undefined, b = t && this.bufs.get(t.f); return b ? { data: b.getChannelData(0), rate: b.sampleRate, skip: (b as any).skip ?? 0, seconds: t.len, says: t.words ?? t.says ?? [] } : null; }
  /** How far into it he is, in seconds, NaN if it is not sounding, null while all sound stands still. */ into(name: string): number | null { if (this.ctx.state !== 'running') return null; const v = this.live.find((v: any) => v.name === name && !v.over) as any; return v ? this.ctx.currentTime - (this.ctx.outputLatency || 0) - v.due : NaN; }
  /** What is sounding now, for drawing it: how far in, and how loud the recording itself is at this moment, 0 to 1. */
  heard() { const now = this.ctx.currentTime - (this.ctx.outputLatency || 0); return this.live.filter((v: any) => !v.over && now >= v.due).map((v: any) => { const b = v.s.buffer as AudioBuffer, skip = (b as any).skip ?? 0, t = (now - v.due) * v.s.playbackRate.value, long = v.loop ? v.s.loopEnd - v.s.loopStart : 1e9; return { name: v.name as string, wired: !!v.wired, tone: !!v.tone, dry: !!v.dry, loop: !!v.loop, t, level: () => { const d = b.getChannelData(0), k = Math.round((skip + t % long) * b.sampleRate), n = Math.round(b.sampleRate * .036), rms = (i: number) => { let s = 0, c = 0; for (let j = Math.max(0, i); j < Math.min(d.length, i + n); j += 6) { s += d[j] * d[j]; c++; } return c ? Math.sqrt(s / c) : 0; }; let top = (b as any).top as number; if (!top) { for (let i = 0; i < d.length; i += n) top = Math.max(top || .001, rms(i)); (b as any).top = top; } return Math.min(1, (rms(k - n) / top) ** .8 * Math.sqrt(v.had)); } }; }); }
  /** The curve or captions made with a finished track, in a .json of the same name. */ beside(name: string): Promise<unknown> { const f = this.list[name]?.[0]?.f; return f ? this.assets.json(`sounds/${f}.json`).catch(() => null) : Promise.resolve(null); }
  /** The telephone: everything on the other end goes into one, as it does into hers. Never the room: that made it a cave. Its own gain control brings up what is quiet, so when somebody walks off the background rises. The same chain, step for step, is in /mnt/project-files/sound/call/phoneline.py. */
  private wire: { mic: GainNode; far: AudioNode; tone: GainNode; spot: Spot; out: GainNode; at: T.Vector3; off: T.Vector3 } | null = null;
  private line(at: T.Vector3) {
    if (this.wire) { this.wire.at = at; return this.wire; } const c = this.ctx, f = (type: BiquadFilterType, hz: number, q: number, gain = 0) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = hz; n.Q.value = type === 'peaking' ? q : 20 * Math.log10(q); n.gain.value = gain; return n; }, g = (v: number) => { const n = c.createGain(); n.gain.value = v; return n; };
    const mic = g(1), tone = g(1), out = g(LINE), even = c.createDynamicsCompressor(), tiny = c.createWaveShaper(); even.threshold.value = -30; even.ratio.value = 4; even.knee.value = 0; even.attack.value = .004; even.release.value = .22; tiny.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 1.6) / 1.6); tiny.oversample = '4x';
    const band = f('highpass', 280, .7); mic.connect(f('highpass', 300, .54)).connect(f('highpass', 300, 1.31)).connect(even).connect(tiny).connect(band); tone.connect(band); band.connect(f('peaking', 2100, .9, 6)).connect(f('lowpass', 3300, .52)).connect(f('lowpass', 3300, .6)).connect(f('lowpass', 3300, .9)).connect(f('lowpass', 3300, 2.56)).connect(out);
    const far = f('lowpass', 850, .6); far.connect(mic); this.wire = { mic, far, tone, out, spot: new Spot(this.ears, out), at, off: new T.Vector3() }; this.held(true); return this.wire;
  }
  /** Where he holds it. */
  private held(first = false) { const w = this.wire; if (!w) return; w.off.copy(w.at).sub(this.ear); const d = w.off.length(); if (d < .03) w.off.copy(this.fwd); w.spot.place(w.off.normalize(), .15, first); w.out.gain.setTargetAtTime(LINE * Math.min(1, .6 / Math.max(.1, d)), this.ctx.currentTime, .05); }
  private place(v: any, first = false) {
    const c = this.ctx, straight = this.ear.distanceTo(v.at), ways = straight < .6 || this.open ? [] : this.route(v.at), wall = ways.find((w) => w.wall), air = ways.find((w) => !w.wall) ?? (wall ? null : { at: v.at, dist: straight, lost: 0, dull: 0 }), t = c.currentTime, set = (p: AudioParam, x: number) => first ? p.setValueAtTime(x, t) : p.setTargetAtTime(x, t, .06), loud = (w: Heard) => 10 ** ((HUSH * clamp((w.dist - NEAR) / (FAR - NEAR)) - w.lost) / 20);
    const close = clamp((1.1 - straight) / .9), open = air ? v.volume * loud(air) * (1 + .7 * close) : 0, dull = air ? Math.max(air.dull ?? 0, .4 * clamp((air.dist - 6) / 20)) : 1, thru = wall ? v.volume * loud(wall) : 0, d = Math.min(air?.dist ?? 99, wall?.dist ?? 99);
    set(v.clear.gain, open * (1 - dull)); set(v.dull.gain, open * dull); set(v.wall.gain, thru); set(v.send.gain, 10 ** (-HUSH * .6 * clamp((d - NEAR) / (FAR - NEAR)) / 20) * (1 - .6 * close)); /* a room fills evenly: far off you hear mostly the room, close up mostly the thing */ set(v.echo.gain, lerp(.9, .5, clamp(d / 12)) * (1 - .8 * close)); if (thru && !v.behind) v.behind = new Spot(this.ears, v.wall);
    const to = air?.at ?? v.at, was = v.from; if (!first && was && was !== to) v.off.add(was).sub(to); v.from = to; v.close = close; this.aim(v, first); // a new way round slides there instead of jumping
  }
  /** Where it is from the head, as the head is now. */
  private aim(v: any, first = false, dt = 0) { v.off.multiplyScalar(Math.exp(-9 * dt)); const dir = v.from.clone().add(v.off).sub(this.ear); if (dir.length() < .05) dir.copy(this.fwd); v.spot.place(dir.normalize(), v.close, first); if (v.behind) { const b = v.at.clone().sub(this.ear); if (b.length() < .05) b.copy(this.fwd); v.behind.place(b.normalize(), 0, first || !v.hid); v.hid = true; } }
  private tock = 0;
  /** Every frame: where the head is and which way it faces. */
  listen(cam: T.Camera, dt: number) {
    cam.getWorldPosition(this.ear); if (this.wire) { this.held(); for (const v of this.live) if (v.wired && !v.over) v.g.gain.setTargetAtTime(v.volume, this.ctx.currentTime, .03); } for (const v of this.live) if (!v.at && !v.wired && !v.over && v.volume !== v.had) v.g.gain.setTargetAtTime(v.had = v.volume, this.ctx.currentTime, .03); cam.getWorldDirection(this.fwd); cam.getWorldQuaternion(this.ears.turn).invert();
    if ((this.tock += dt) > .06) { this.tock = 0; for (const v of this.live) if (v.at && !v.left) { this.aim(v, false, dt); this.place(v); } this.walls?.tick((d) => this.far(d)); this.echo?.aim(); } else { for (const v of this.live) if (v.at && !v.left) this.aim(v, false, dt); this.walls?.aim(); this.echo?.aim(); this.air?.aim(); }
    if (this.around && this.echo) { const r = this.inside(); if (r >= 0) this.echo.tick(r, this.around); }
  }
  /** He leaves this place: what goes on by itself fades behind him, whoever talks is cut short gently, and everything else rings out where it was, over the dark and into the next place. */
  part(fade = 1.6) { for (const v of [...this.live] as any[]) { v.left = true; if (v.loop) v.stop(fade); else if (v.said) v.stop(.5); } }
  /** The next place is there: of the steps still to come over the dark, only the nearest are taken. */ arrive(keep = 1.2) { const t = this.ctx.currentTime; for (const v of [...this.live] as any[]) if (v.left && v.due > t + keep) v.stop(0); }
  quiet(fade = .2) { this.undeafen(fade); for (const v of [...this.live]) v.stop(fade); }
}
