/** What a place's story is written with. Every wait is a promise that belongs to one try: start over and the old ones simply never come. */
import { Object3D, Vector3 } from 'three'; import type { Made } from '../engine/echo'; import type { Grip } from './hands'; import type { Ending, Game, Saved } from './game'; import type { Enemy, Kind } from './enemy'; import type { Thing } from './things'; import type { Voice } from '../engine/audio'; import { flat, turnTo, yawOf } from '../engine/maths';
export type Place = { /** In public/assets. */ file: string; /** Sounds this place needs besides the usual ones. */ sounds?: string[]; /** Everybody who can turn up here, in the scares too: nobody else is in memory. */ people?: Kind[]; /** Props that things here carry, so they are ready. */ props?: string[]; /** What it is built of, which is what its echo sounds like. A house unless given. */ made?: Made; /** Over once everything that hunts you is dead. */ arena?: boolean; /** You bring your own light: a lighter, a candle, a flashlight. Without this the gun has a lamp on it. */ carries?: boolean; /** He has no gun when he gets here. */ unarmed?: boolean; /** Fetched quietly while you play this one. */ next?: string; /** What is in his pockets if the game begins here. */ pockets?: [string, number][]; /** What happens here, in order. */ story?: (s: Stage) => Promise<void> | void };
type Offer = { at: Vector3; reach: number; label: string; done: () => void };
export class Stage {
  time = 0; private waits: { test: () => boolean; done: () => void }[] = []; private offers: Offer[] = []; /** What you could use right now. */ offer: Offer | null = null; /** Close enough to notice, not to touch. */ hint: Offer | null = null; /** The thing under your eyes that your hands could act on. */ touch: { label: string; at: Vector3 } | null = null; gone = false; private goalAt = 0; /** Until when somebody is talking. */ talk = 0;
  private taken: string[]; /** The small frights this place has, by name, so that a check can start one. */ frights: Record<string, () => boolean> = {}; /** Small frights that already happened: they never come twice. */ used: string[]; constructor(public game: Game, private kept: Saved) { this.taken = [...kept.taken]; this.used = kept.used ??= []; for (const t of game.things.all.values()) this.mind(t); }
  /** Something taken stays taken, once a checkpoint has passed. */
  private mind(t: Thing) { if (t.d.kind === 'glass') t.on.push((w) => { if (w === 'break') this.taken.push(t.d.id); }); if (t.d.kind !== 'take') return; if (this.taken.includes(t.d.id)) t.gone(); else t.on.push((w) => { if (w === 'take') this.taken.push(t.d.id); }); }
  /** Puts something he can carry on whatever is under this point. Comes back once he has it, and never if he already did. */
  find(id: string, count: number, at: Vector3, label?: string, turn = 0, more: Partial<Thing['d']> = {}) { const t = this.game.things.add({ id: `${id} ${at.x.toFixed(2)} ${at.z.toFixed(2)}`, kind: 'take', parts: [], at: at.toArray(), item: { id, count }, label, turn, ...more }); this.mind(t); return new Promise<void>((done) => { if (!t.taken) t.on.push((w) => { if (w === 'take') done(); }); }); }
  /** Where in the story this try starts: the name of a checkpoint, or nothing for the start. */ get from() { return this.kept.from; } /** How he got in, from the last place. */ get way() { return this.kept.way ?? ''; }
  /** The window he broke to get in stays broken, and its glass lies on the floor inside. */ broken(id: string) { if (this.kept.past?.yard?.includes('dinpane')) { const t = this.thing(id), c = t.box.getCenter(new Vector3()); t.smash(c, new Vector3(-1, 0, 0), true); } }
  /** Something that isn't an item of its own was used up, such as what was in a pocket. It stays used, like anything taken. */ mark(id: string) { if (!this.taken.includes(id)) this.taken.push(id); } marked(id: string) { return this.taken.includes(id); }
  /** He has it in front of him: this close, near the middle of the screen, and with nothing in between. Only then may he say something about it. */
  looks(p: Vector3, reach = 3.2, wide = 24) { const e = this.you.eye, to = p.clone().sub(e), d = to.length(); return d < reach && (d < .3 || to.divideScalar(d).dot(this.you.ahead) > Math.cos(wide * Math.PI / 180)) && this.level.phys.clear(e, p.clone().lerp(e, Math.min(.5, .2 / Math.max(d, .2)))); }
  /** Until he has looked at it for a moment, not only swept past it. */ seen(p: Vector3, reach?: number, wide?: number, still: () => boolean = () => true) { let t = 0; return this.each((dt) => { t = this.looks(p, reach, wide) ? t + dt : 0; return t > .25 || !still(); }); }
  /** Everything he took here, saved or not yet. */ get picked() { return [...this.taken]; }
  get you() { return this.game.hunter; } get level() { return this.game.level; } get sound() { return this.game.sound; } door(leaf: string) { const d = this.game.doors.find((d) => d.name === leaf); if (!d) throw new Error('no door ' + leaf); return d; }
  /** Something that opens, breaks or can be taken, by its id. */ thing(id: string) { return this.game.things.get(id); }
  /** Until this happens to it: opened, broken, taken, tried while locked. */ when(id: string, what: 'open' | 'shut' | 'break' | 'take' | 'locked' | 'press') { let hit = false; this.thing(id).on.push((w) => { hit ||= w === what; }); return this.until(() => hit); }
  until(test: () => boolean) { return new Promise<void>((done) => { this.waits.push({ test, done }); }); }
  wait(seconds: number) { const t = this.time + seconds; return this.until(() => this.time >= t); }
  /** Until you stand in this rectangle: x0, z0, x1, z1. */
  enter(r: number[]) { return this.until(() => { const p = this.you.pos; return p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3]; }); }
  /** Until you are this close, in metres. */
  near(x: number, z: number, metres: number) { return this.until(() => flat(this.you.pos, { x, z }) < metres); }
  /** Until you use the thing here. The label is what the button says, such as Open. */
  use(at: Vector3, label: string, reach = 1.5, grip?: Grip) { return new Promise<void>((done) => { this.offers.push({ at, label, reach, done: grip ? () => this.handle(at, grip, done) : done }); }); }
  /** Sends his hand to the first solid thing on the way to that point, and goes on once it takes hold. */
  private handle(at: Vector3, grip: Grip, done: () => void) {
    const e = this.you.eye, o = new Object3D(), way = at.clone().sub(e), n = way.length(); way.normalize(); const d = this.level.phys.ray(e, way, n + .25), down = grip === 'grab' || grip === 'pinch'; o.position.copy(e).addScaledVector(way, Math.abs(d - n) < .5 ? d : n); const flatWay = new Vector3(way.x, down ? -.9 : 0, way.z).normalize(); o.up.set(0, 1, 0); o.lookAt(o.position.clone().sub(flatWay)); const from = o.position.clone();
    void this.game.hands.act({ grip, at: o, seconds: grip === 'lever' ? .45 : .3, held: done, move: (k) => { if (grip === 'lever') o.position.y = from.y - .1 * k * k; } });
  }
  /** Words on screen for something said or thought. */
  say(text: string, seconds = 3) { this.game.onSay(text, seconds); }
  /** Something new to be afraid of. Null when the model is missing, so a story must cope without it. */
  spawn(x: number, z: number, yaw = 0, kind?: Kind) { return this.game.spawn([x, z], yaw, kind); }
  /** Runs every frame until it returns true. */
  each = (f: (dt: number) => boolean | void): Promise<void> => { let was = this.time; return this.until(() => { const dt = this.time - was; was = this.time; return !!f(dt); }); };
  /** A sound that goes on by itself until it is stopped. It swells in, so it never starts with a click. */
  loop(name: string, at: Vector3, volume = 1): Voice & { volume: number } { const v = this.sound.play(name, at, 0, { loop: true, pitch: 0 }) as Voice & { volume: number }; void this.each((dt) => (v.volume = Math.min(volume, v.volume + dt * volume / 1.5)) >= volume); return v; }
  /** Somebody speaks from a place in the world, once whoever is talking has finished. knock: two knocks first. Comes back when the line is over. */
  async speak(name: string, text: string, at: Vector3, { knock = false, volume = 1 } = {}) {
    await this.until(() => this.time >= this.talk); const long = (knock ? this.sound.length('pipe') + .2 : 0) + this.sound.length(name); this.talk = this.time + long + .35; if (knock) { this.sound.play('pipe', at, volume, { pitch: 0 }); await this.wait(this.sound.length('pipe') + .2); } this.sound.play(name, at, volume, { pitch: 0 }); this.say(text, this.sound.length(name) + .7); await this.wait(this.sound.length(name) + .3);
  }
  /** Somebody walks to a place, by the story's orders. Comes back when he is there, or can no longer walk. */
  walk(e: Enemy, x: number, z: number, speed?: number, look: { x: number; z: number } | null = null) { e.walk(x, z, speed, look); return this.until(() => e.arrived || !e.alive || e.state !== 'led'); }
  /** Moves you, smoothly: rise is metres off your normal height. You stay held; the story lets you go. Your feet are heard when you walk; climb: metres forward from one stair he treads on to the next. */
  glide(to: { x?: number; z?: number; rise?: number; yaw?: number; pitch?: number }, seconds: number, climb = 0) { const h = this.you, a = { x: h.pos.x, z: h.pos.z, rise: h.rise, yaw: h.yaw, pitch: h.pitch }, t0 = this.time, turn = to.yaw === undefined ? 0 : turnTo(a.yaw, to.yaw); h.held = true; const far = Math.hypot((to.x ?? a.x) - a.x, (to.z ?? a.z) - a.z), low = Math.min(a.rise, to.rise ?? a.rise), pace = climb || .62, walks = climb > 0 || far > .5 && low > -.3 && Math.max(a.rise, to.rise ?? a.rise) < .15; let trod = 0; return this.until(() => { const k = Math.min(1, (this.time - t0) / Math.max(seconds, .01)), e = k * k * (3 - 2 * k), m = (p: number, q?: number) => q === undefined ? p : p + (q - p) * e; h.pos.x = m(a.x, to.x); h.pos.z = m(a.z, to.z); h.rise = m(a.rise, to.rise); if (to.yaw !== undefined) h.yaw = a.yaw + turn * e; if (to.pitch !== undefined) h.pitch = m(a.pitch, to.pitch); if (walks && Math.floor(far * e / pace + .5) > trod) { trod++; const at = new Vector3(h.pos.x, (climb ? h.rise : 0) + .02, h.pos.z); if (climb) this.sound.play('stairs', at, climb > .4 ? .9 : .6); else this.level.footfall(at, seconds < far / 2 ? .8 : .42, 'shoes', true); } return k >= 1; }); }
  /** His next steps, heard over the dark while the next place is made ready. names: what each foot comes down on; first: seconds until the first, gap: between them. */
  carry(names: string[], gap: number, volume = .5, first = .95) { const p = this.you.pos, r = this.you.rise; names.forEach((n, i) => { if (this.sound.has(n)) this.sound.play(n, new Vector3(p.x + (i % 2 ? .12 : -.12), r + .1, p.z), volume, { delay: first + i * gap, pitch: .04 }); }); }
  /** What to do now. It comes back by itself when you have been at it for a while. */
  /** how: where it is or what to use, a second line under it. */ goal(text: string, how = '') { this.game.goal = text; this.game.how = how; this.game.onGoal(text, how); this.goalAt = this.time; } /** What there is to do, said again: something he pressed needs it done first. */ again() { this.goal(this.game.goal, this.game.how); }
  /** Dying from here on starts from here. You are given a few shells if you have almost none. */
  checkpoint(name: string) { const h = this.you; if (h.health <= 0) return; this.kept.from = name; const armed = h.weapon === 'shotgun'; this.kept.weapon = h.weapon; this.kept.rounds = h.rounds; this.kept.tube = armed ? Math.max(h.tube, 3) : 0; this.kept.reserve = armed ? Math.max(h.reserve, 6) : h.reserve; this.kept.light = this.game.light.kind; this.kept.taken = [...this.taken]; this.kept.bag = h.bag.list(); this.game.save(this.kept); }
  /** On to the next place, with the shells and wounds you have. */
  leave(place: string, way?: string) { if (!this.gone) { this.gone = true; this.game.leave(place, way); } }
  win(how?: Ending) { if (!this.gone && this.you.health > 0) { this.gone = true; this.game.win(how); } }
  tick(dt: number, use: boolean) { if (!this.time) this.sound.arrive();
    this.time += dt; for (const w of [...this.waits]) if (w.test()) { this.waits.splice(this.waits.indexOf(w), 1); w.done(); }
    if (this.game.goal && this.time > this.goalAt + 50) { this.goalAt = this.time; this.game.onGoal(this.game.goal, this.game.how); }
    const h = this.you; let best = 1e9, next = 1e9; this.offer = this.hint = null; for (const o of this.offers) { const d = flat(h.pos, o.at), a = Math.abs(turnTo(h.yaw, yawOf({ x: o.at.x - h.pos.x, z: o.at.z - h.pos.z }))); if (d < o.reach && (a < 60 || d < .5) && d < best) { best = d; this.offer = o; } else if (d < o.reach + 1.6 && a < 50 && d < next && h.eye.distanceTo(o.at) < 5 && this.level.phys.clear(h.eye, o.at.clone().lerp(h.eye, .2))) { next = d; this.hint = o; } }
    const t = this.game.things.best; if (t && !this.game.hands.busy && h.health > 0 && !h.held && (!this.offer || t.offer.at.distanceTo(h.eye) < this.offer.at.distanceTo(h.eye))) { this.offer = null; this.touch = t.offer; if (use) { void t.thing.use(this.game.hands); use = false; } } else this.touch = null;
    if (use && this.offer) { const o = this.offer; this.offers.splice(this.offers.indexOf(o), 1); this.offer = null; o.done(); }
  }
}
