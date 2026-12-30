/** How a room answers, worked out from the room itself. Lines are sent out from where you stand and bounce off its real walls, floor, ceiling and furniture until nothing is left of them; what comes back, when, how dark and from which side becomes the echo that every sound in that room goes through. So a voice, a step and a door in one room all belong to it, and a tunnel answers from down the tunnel. */
import { Vector3 } from 'three'; import type { Ears } from './ears'; import { Spot } from './ears'; import { clamp, lerp } from './maths';
/** How much each surface swallows: low, middle, high. */ type Soak = [number, number, number];
export type Stuff = { wall: Soak; floor: Soak; ceil: Soak; /** Everything that stands in it. */ thing: Soak; /** How rough: 0 a mirror, 1 scatters everything. */ rough: number };
const PLASTER: Soak = [.16, .09, .1], WOOD: Soak = [.16, .11, .12], ROCK: Soak = [.04, .06, .11], CONCRETE: Soak = [.03, .04, .07], SKY: Soak = [1, 1, 1];
/** What a place is made of. */
export const STUFF = { house: { wall: PLASTER, floor: WOOD, ceil: PLASTER, thing: [.22, .3, .4], rough: .6 }, concrete: { wall: CONCRETE, floor: [.05, .07, .1], ceil: [.1, .08, .12], thing: [.12, .16, .22], rough: .5 }, rock: { wall: ROCK, floor: [.1, .13, .2], ceil: ROCK, thing: [.2, .2, .28], rough: .9 }, open: { wall: [.45, .55, .65], floor: [.35, .5, .6], ceil: SKY, thing: [.4, .5, .6], rough: .8 } } satisfies Record<string, Stuff>;
export type Made = keyof typeof STUFF;
/** The first thing in the way. */ export type Hit = { far: number; n: Vector3; what: 'wall' | 'floor' | 'ceil' | 'thing' } | null;
const RAYS = 512, BIN = .002, C = 343, SIDES = 4, LONG = 2.4, AIR = [.0008, .002, .012]; // what a metre of air takes, low to high
const flat = [new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(-1, 0, 0)];
/** One room being worked out, a few lines each frame so nobody notices. */
export class Trace {
  /** side, colour, time. */ heat = [...Array(SIDES * 3)].map(() => new Float32Array(LONG / BIN | 0)); private i = 0; private o = new Vector3(); done = false;
  constructor(at: Vector3, private stuff: Stuff, private hit: (from: Vector3, dir: Vector3) => Hit) { this.o.copy(at); }
  /** n more lines. */
  step(n: number) {
    const p = new Vector3(), d = new Vector3(), back = new Vector3();
    for (; n-- > 0 && this.i < RAYS; this.i++) {
      const y = 1 - 2 * (this.i + .5) / RAYS, r = Math.sqrt(1 - y * y), a = this.i * 2.39996323; d.set(Math.cos(a) * r, y, Math.sin(a) * r); p.copy(this.o); const e = [1 / RAYS, 1 / RAYS, 1 / RAYS]; let gone = 0;
      for (let b = 0; b < 48; b++) {
        const h = this.hit(p, d); if (!h) break; p.addScaledVector(d, h.far); gone += h.far; const soak = this.stuff[h.what]; let most = 0; for (let k = 0; k < 3; k++) { e[k] *= (1 - soak[k]) * Math.exp(-AIR[k] * h.far); most = Math.max(most, e[k]); } if (most * RAYS < 1e-6) break; p.addScaledVector(h.n, .01);
        // What this spot sends back to you: what it caught, spread out, less the further it is.
        back.subVectors(p, this.o); const far = Math.max(.7, back.length()), t = (gone + far) / C, j = t / BIN | 0, face = Math.max(.12, -back.dot(h.n) / Math.max(.01, back.length())); if (t >= LONG) break; const share = 4 * face / (far * far), az = back.set(back.x, 0, back.z).lengthSq() > .02 ? back.normalize() : null;
        for (let s = 0; s < SIDES; s++) { const w = az ? lerp(.1, 1, Math.max(0, az.dot(flat[s])) ** 2) / 1.3 : .25; for (let k = 0; k < 3; k++) this.heat[s * 3 + k][j] += e[k] * share * w; }
        // and on it goes, half like a mirror and half anywhere
        const mirror = -2 * d.dot(h.n); d.addScaledVector(h.n, mirror); if (Math.random() < this.stuff.rough) { const z = Math.random() * 2 - 1, q = Math.random() * Math.PI * 2, u = Math.sqrt(1 - z * z); d.set(Math.cos(q) * u, z, Math.sin(q) * u).add(h.n); if (d.lengthSq() < 1e-4) d.copy(h.n); } d.normalize();
      }
    }
    this.done = this.i >= RAYS; return this.done;
  }
  /** Loudness of the whole answer against the sound itself a metre away, and seconds until it is 60 dB down, from its first 20. */
  measure() { const T = this.heat[0].length, all = new Float32Array(T); let sum = 0; for (let j = 0; j < T; j++) { for (let s = 0; s < SIDES; s++) all[j] += this.heat[s * 3 + 1][j]; sum += all[j]; } let left = sum, a = 0, b = 0; for (let j = 0; j < T; j++) { left -= all[j]; if (!a && left < sum * 10 ** -.5) a = j; if (!b && left < sum * 10 ** -2.5) b = j; } return { db: 10 * Math.log10(sum + 1e-9), rt: (b - a) * BIN * 3 }; }
}
/** Four sides of the room, each with its own answer, standing still in the world while your head turns. */
export class Echo {
  /** Everything heard in the room goes in here. */ in: GainNode; private sides: { spot: Spot; bus: GainNode }[]; private now: { v: ConvolverNode[]; g: GainNode[] } | null = null; private grain: Float32Array[] = []; private rooms = new Map<number, AudioBuffer[]>(); private at = -99; private job: { room: number; trace: Trace } | null = null; /** For the checks: what each room measured. */ found = new Map<number, { db: number; rt: number }>();
  constructor(private ears: Ears) {
    const c = ears.ctx; this.in = c.createGain(); this.sides = flat.map((d) => { const bus = c.createGain(), spot = new Spot(ears, bus); spot.place(d, 0, true); return { spot, bus }; });
    // The fine grain of every echo: noise in three colours, different on each side.
    const n = LONG * c.sampleRate | 0, lo = 1 - Math.exp(-2 * Math.PI * 450 / c.sampleRate), hi = 1 - Math.exp(-2 * Math.PI * 2600 / c.sampleRate); for (let s = 0; s < SIDES; s++) { const g = [0, 1, 2].map(() => new Float32Array(n)); let a = 0, a2 = 0, b = 0, b2 = 0; for (let i = 0; i < n; i++) { const x = Math.random() * 2 - 1; a += (x - a) * lo; a2 += (a - a2) * lo; b += (x - b) * hi; b2 += (b - b2) * hi; g[0][i] = a2; g[1][i] = b2 - a2; g[2][i] = x - b2; } for (const d of g) { for (let i = 0; i < n; i++) d[i] *= 1.73; this.grain.push(d); } }
  }
  /** Another place: nothing known yet. The last echo stays until the first room is ready. */ clear() { this.rooms.clear(); this.found.clear(); this.job = null; this.at = -99; }
  /** Every so often: which room you are in, and how to look around it. */
  tick(room: number, start: () => Trace) {
    if (room === this.at) { if (this.job && this.job.room !== room) this.job = null; } else { const known = this.rooms.get(room); if (known) { this.at = room; this.job = null; this.put(known); } else if (this.job?.room !== room) this.job = { room, trace: start() }; }
    const j = this.job; if (!j || !j.trace.step(this.now ? 24 : RAYS)) return; this.job = null; const b = this.build(j.trace); this.rooms.set(j.room, b); this.found.set(j.room, j.trace.measure()); this.at = j.room; this.put(b);
  }
  private build(t: Trace) {
    const c = this.ears.ctx, r = c.sampleRate, per = BIN * r; let top = 0, end = 0; const T = t.heat[0].length; for (let s = 0; s < SIDES; s++) for (let j = 0; j < T; j++) top = Math.max(top, t.heat[s * 3 + 1][j]); for (let s = 0; s < SIDES; s++) for (let k = 0; k < 2; k++) for (let j = 0; j < T; j++) if (t.heat[s * 3 + k][j] > top * 1e-6) end = Math.max(end, j); const n = Math.min(LONG * r, (end + 8) * per) | 0;
    return flat.map((_, s) => { const b = c.createBuffer(1, n, r), d = b.getChannelData(0); for (let k = 0; k < 3; k++) { const h = t.heat[s * 3 + k], g = this.grain[s * 3 + k], env = new Float32Array(T); for (let j = 0; j < T; j++) { /* the later, the smoother */ const m = Math.min(12, j / 12 | 0); let e = 0; for (let q = -m; q <= m; q++) e += h[clamp(j + q, 0, T - 1)]; env[j] = Math.sqrt(e / (2 * m + 1) / per); } for (let i = 0; i < n; i++) { const x = i / per - .5, j = Math.max(0, x | 0), f = clamp(x - j); d[i] += g[i] * lerp(env[j], env[Math.min(T - 1, j + 1)], f); } } const o = Math.min(n, r * .05 | 0); for (let i = 0; i < o; i++) d[n - 1 - i] *= i / o; return b; });
  }
  /** The next room fades in over the last one. */
  private put(b: AudioBuffer[]) {
    const c = this.ears.ctx, t = c.currentTime, old = this.now, g = b.map(() => c.createGain()), v = b.map((x, s) => { const k = c.createConvolver(); k.normalize = false; k.buffer = x; this.in.connect(k).connect(g[s]).connect(this.sides[s].bus); return k; }); this.now = { v, g }; if (!old) return;
    for (const k of g) { k.gain.cancelScheduledValues(t); k.gain.setValueAtTime(0, t); k.gain.setTargetAtTime(1, t, .13); } for (const k of old.g) { k.gain.cancelScheduledValues(t); k.gain.setValueAtTime(k.gain.value, t); k.gain.setTargetAtTime(0, t, .15); } setTimeout(() => { for (const k of old.v) { this.in.disconnect(k); k.disconnect(); } for (const k of old.g) k.disconnect(); }, 1200);
  }
  /** Keeps the sides where they are as the head turns. */ aim() { this.sides.forEach((s, i) => s.spot.place(flat[i])); }
}
