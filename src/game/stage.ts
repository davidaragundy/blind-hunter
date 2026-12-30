/** What a place's story is written with. Every wait is a promise that belongs to one try: start over and the old ones simply never come. */
import { Object3D, Vector3 } from 'three'; import type { Made } from '../engine/echo'; import type { Grip } from './hands'; import type { Ending, Game, On, Saved } from './game'; import type { Enemy, Kind } from './enemy'; import type { Thing } from './things'; import type { Voice } from '../engine/audio'; import { flat, turnTo, yawOf } from '../engine/maths';
export type Place = { /** In public/assets. */ file: string; /** Sounds this place needs besides the usual ones. */ sounds?: string[]; /** Everybody who can turn up here, in the scares too: nobody else is in memory. */ people?: Kind[]; /** Who of them is not needed, after what he did before. */ skips?: (had: (place: string, id: string) => boolean) => Kind[]; /** Props that things here carry, so they are ready. */ props?: string[]; /** What it is built of, which is what its echo sounds like. A house unless given. */ made?: Made; /** Over once everything that hunts you is dead. */ arena?: boolean; /** You bring your own light: a lighter, a candle, a flashlight. Without this the gun has a lamp on it. */ carries?: boolean; /** He has no gun when he gets here. */ unarmed?: boolean; /** He may not have her backpack yet, or not any more: the story gives it. Anywhere else he always has it. */ bagless?: boolean; /** Fetched quietly while you play this one. */ next?: string; /** What is in his pockets if the game begins here. */ pockets?: [string, number][]; /** What happens here, in order. */ story?: (s: Stage) => Promise<void> | void };
export type Waypoint = { at: Vector3; label?: string };
type Offer = { at: Vector3; reach: number; label: string; done: () => void };
export class Stage {
  time = 0; private waits: { test: () => boolean; done: () => void }[] = []; private offers: Offer[] = []; /** What you could use right now. */ offer: Offer | null = null; /** Close enough to notice, not to touch. */ hint: Offer | null = null; /** The thing under your eyes that your hands could act on. */ touch: { label: string; at: Vector3 } | null = null; gone = false; /** Until when somebody is talking. */ talk = 0;
  private guider: (() => Waypoint | Vector3 | null) | null = null;
  /** Register a dynamic, inventory- and route-aware waypoint resolver for this place. */
  guide(fn: (() => Waypoint | Vector3 | null) | null) { this.guider = fn; }
  /** Active story objective waypoint (position + optional short label), adapting to the player's chosen route. */
  get waypoint(): Waypoint | null {
    if (this.guider) {
      const g = this.guider();
      if (g) return g instanceof Vector3 ? { at: g } : g;
    }
    const p = this.you.pos;
    if (this.offers.length) {
      const minor = /^(Read|Try the flashlight|Look in)/i;
      const primary = this.offers.filter((o) => !minor.test(o.label));
      const list = primary.length ? primary : this.offers;
      let best = list[0], dist = best.at.distanceToSquared(p);
      for (let i = 1; i < list.length; i++) { const d = list[i].at.distanceToSquared(p); if (d < dist) { dist = d; best = list[i]; } }
      return { at: best.at, label: best.label };
    }
    let best: Thing | null = null, dist = Infinity;
    for (const t of this.game.things.all.values()) {
      if (t.off || t.taken || t.broken || t.d.kind === 'slide') continue;
      if (t.d.kind === 'turn' && t.k > .4) continue;
      const d = t.at.distanceToSquared(p);
      if (d < dist) { dist = d; best = t; }
    }
    return best ? { at: best.at, label: best.d.label } : null;
  }
  /** World position of the active story objective, for the minimalist waypoint pin. */
  get target(): Vector3 | null { return this.waypoint?.at ?? null; }
  private taken: string[]; /** The small frights this place has, by name, so that a check can start one. */ frights: Record<string, () => boolean> = {}; /** Small frights that already happened: they never come twice. */ used: string[]; constructor(public game: Game, private kept: Saved) { this.taken = [...kept.taken]; this.used = kept.used ??= []; for (const t of game.things.all.values()) this.mind(t); }
  /** Something taken stays taken, once a checkpoint has passed. */
  private mind(t: Thing) { if (t.d.kind === 'glass') t.on.push((w) => { if (w === 'break') this.taken.push(t.d.id); }); if (t.d.kind !== 'take') return; if (this.taken.includes(t.d.id)) t.gone(); else t.on.push((w) => { if (w === 'take') this.taken.push(t.d.id); }); }
  /** Puts something he can carry on whatever is under this point. Comes back once he has it, and never if he already did. */
  find(id: string, count: number, at: Vector3, label?: string, turn = 0, more: Partial<Thing['d']> = {}) { const t = this.game.things.add({ id: `${id} ${at.x.toFixed(2)} ${at.z.toFixed(2)}`, kind: 'take', parts: [], at: at.toArray(), item: { id, count }, label, turn, ...more }); this.mind(t); return new Promise<void>((done) => { if (!t.taken) t.on.push((w) => { if (w === 'take') done(); }); }); }
  /** Where in the story this try starts: the name of a checkpoint, or nothing for the start. */ get from() { return this.kept.from; } /** How he got in, from the last place. */ get way() { return this.kept.way ?? ''; }
  /** The window he broke to get in stays broken, and its glass lies on the floor inside. */ broken(id: string) { if (this.kept.past?.yard?.includes('dinpane')) { const t = this.thing(id), c = t.box.getCenter(new Vector3()); t.smash(c, new Vector3(-1, 0, 0), true); } }
  /** Something that isn't an item of its own was used up, such as what was in a pocket. It stays used, like anything taken. */ mark(id: string) { if (!this.taken.includes(id)) this.taken.push(id); } marked(id: string) { return this.taken.includes(id); }
  /** He took or marked this in another place, on his way here. */ had(place: string, id: string) { return !!this.kept.past?.[place]?.includes(id); }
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
  /** Somebody who means him no harm stands before him while something is said: nobody shuts a door on that. */ private get spokenTo() { const h = this.you; return this.time < this.talk + 2.5 && this.game.enemies.some((e) => e.alive && !e.off && e.K.friend && flat(e.pos, h.pos) < 3.4 && Math.abs(turnTo(h.yaw, yawOf({ x: e.pos.x - h.pos.x, z: e.pos.z - h.pos.z }))) < 50); }
  /** Until you use the thing here. The label is what the button says, such as Open. */
  use(at: Vector3, label: string, reach = 1.5, grip?: Grip) { return new Promise<void>((done) => { this.offers.push({ at, label, reach, done: grip ? () => this.handle(at, grip, done) : done }); }); }
  /** Sends his hand to the first solid thing on the way to that point, and goes on once it takes hold. */
  private handle(at: Vector3, grip: Grip, done: () => void) {
    const e = this.you.eye, o = new Object3D(), way = at.clone().sub(e), n = way.length(); way.normalize(); const d = this.level.phys.ray(e, way, n + .25), down = grip === 'grab' || grip === 'pinch'; o.position.copy(e).addScaledVector(way, Math.abs(d - n) < .5 ? d : n); const flatWay = new Vector3(way.x, down ? -.9 : 0, way.z).normalize(); o.up.set(0, 1, 0); o.lookAt(o.position.clone().sub(flatWay)); const from = o.position.clone();
    void this.game.hands.act({ grip, at: o, seconds: grip === 'lever' ? .45 : .3, held: done, move: (k) => { if (grip === 'lever') o.position.y = from.y - .1 * k * k; } });
  }
  /** Words on screen for something said or thought. */
  say(text: string, seconds = 3, /** The recording it belongs to, so that his name can stand before it. */ id = '') { this.game.onSay(text, seconds, id); if (id && text) this.game.acting.say(id, text); }
  /** Something new to be afraid of. Null when the model is missing, so a story must cope without it. */
  spawn(x: number, z: number, yaw = 0, kind?: Kind) { return this.game.spawn([x, z], yaw, kind); }
  /** Runs every frame until it returns true. */
  each = (f: (dt: number) => boolean | void): Promise<void> => { let was = this.time; return this.until(() => { const dt = this.time - was; was = this.time; return !!f(dt); }); };
  /** A sound that goes on by itself until it is stopped. It swells in, so it never starts with a click. */
  loop(name: string, at: Vector3, volume = 1): Voice & { volume: number } { const v = this.sound.play(name, at, 0, { loop: true, pitch: 0 }) as Voice & { volume: number }; void this.each((dt) => (v.volume = Math.min(volume, v.volume + dt * volume / 1.5)) >= volume); return v; }
  /** Somebody speaks from a place in the world, once whoever is talking has finished. knock: two knocks first. Comes back when the line is over. */
  async speak(name: string, text: string, at: Vector3, { knock = false, volume = 1 } = {}) {
    while (this.time < this.talk) await this.until(() => this.time >= this.talk); const long = (knock ? this.sound.length('pipe') + .2 : 0) + this.sound.length(name); this.talk = this.time + long + .35; if (knock) { this.sound.play('pipe', at, volume, { pitch: 0 }); await this.wait(this.sound.length('pipe') + .2); } this.sound.play(name, at, volume, { pitch: 0 }); this.say(text, this.sound.length(name) + .7, name); await this.wait(this.sound.length(name) + .3);
  }
  /** Somebody walks to a place, by the story's orders. Comes back when he is there, or can no longer walk. */
  walk(e: Enemy, x: number, z: number, speed?: number, look: { x: number; z: number } | null = null) { e.walk(x, z, speed, look); return this.until(() => e.arrived || !e.alive || e.state !== 'led'); }
  /** Moves you, smoothly: rise is metres off your normal height. You stay held; the story lets you go. Your feet are heard when you walk; climb: metres forward from one stair he treads on to the next. */
  glide(to: { x?: number; z?: number; rise?: number; yaw?: number; pitch?: number }, seconds: number, climb = 0) { const h = this.you, a = { x: h.pos.x, z: h.pos.z, rise: h.rise, yaw: h.yaw, pitch: h.pitch }, t0 = this.time, turn = to.yaw === undefined ? 0 : turnTo(a.yaw, to.yaw); h.held = true; const far = Math.hypot((to.x ?? a.x) - a.x, (to.z ?? a.z) - a.z), low = Math.min(a.rise, to.rise ?? a.rise), pace = climb || .62, walks = climb > 0 || far > .5 && low > -.3 && Math.max(a.rise, to.rise ?? a.rise) < .15; let trod = 0; return this.until(() => { const k = Math.min(1, (this.time - t0) / Math.max(seconds, .01)), e = k * k * (3 - 2 * k), m = (p: number, q?: number) => q === undefined ? p : p + (q - p) * e; h.pos.x = m(a.x, to.x); h.pos.z = m(a.z, to.z); h.rise = m(a.rise, to.rise); if (to.yaw !== undefined) h.yaw = a.yaw + turn * e; if (to.pitch !== undefined) h.pitch = m(a.pitch, to.pitch); if (walks && Math.floor(far * e / pace + .5) > trod) { trod++; const at = new Vector3(h.pos.x, (climb ? h.rise : 0) + .02, h.pos.z); if (climb) this.sound.play('stairs', at, climb > .4 ? .9 : .6); else this.level.footfall(at, seconds < far / 2 ? .8 : .42, 'shoes', true); } return k >= 1; }); }
  /** His next steps, heard over the dark while the next place is made ready. names: what each foot comes down on; first: seconds until the first, gap: between them. */
  carry(names: string[], gap: number, volume = .5, first = .95) { const p = this.you.pos, r = this.you.rise; names.forEach((n, i) => { if (this.sound.has(n)) this.sound.play(n, new Vector3(p.x + (i % 2 ? .12 : -.12), r + .1, p.z), volume, { delay: first + i * gap, pitch: .04 }); }); }
  /** What he wants now, in general words: how to get there is for the player to work out. more: a nudge, kept until he has found nothing new for a while or asks for it (src/ui/goal.ts). Which button to press is shown at once; a key goes in brackets, '[C] Get down', and a phone leaves it out. Empty only while he can't act. */
  /** A long recording as one line with a few peaks, 0 to 1 along it: he drags his thumb to them in any order, the last one opens when he has heard the rest, and it comes back after that one. */ tape(peaks: { at: number; play: () => Promise<unknown>; /** How loud it looks, up to 1. */ loud?: number }[], hours = 4) { return this.game.jumping ? Promise.resolve() : this.game.onTape(peaks, hours); }
  /** What he could answer, in his own words, one or the other: from 0, or -1 if he keeps quiet that long. Put the question up with say() first. */ answer(lines: string[], seconds = 8) { return this.game.jumping ? Promise.resolve(0) : this.game.onAsked(lines, seconds); }
  goal(text: string, more = '') { this.game.goal = text; this.game.more = more; this.game.onGoal(text, more); } /** The same again: something he pressed needs that done first. */ again() { this.game.onGoal(''); this.game.onGoal(this.game.goal, this.game.more); }
  /** He found something, or did something that helps: the nudge goes, and waits again. more: what he may think of from here on, if that changed. */ found(more = this.game.more) { this.game.more = more; this.game.onFound(more); }
  /** Dying from here on starts from here, with what he has now. */
  checkpoint(name: string) { const h = this.you; if (h.health <= 0) return; this.kept.from = name; const armed = h.owns('shotgun'); this.kept.weapon = h.weapon; this.kept.slung = h.slung; this.kept.belt = h.belt; this.kept.iron = h.iron; this.kept.rounds = h.rounds; this.kept.tube = armed ? h.tube : 0; this.kept.reserve = h.reserve; this.kept.light = this.game.light.kind; this.kept.taken = [...this.taken]; this.kept.bag = h.bag.list(); this.game.save(this.kept); }
  /** On to the next place, with the shells and wounds you have. */
  leave(place: string, way?: string, /** How he walks on meanwhile: the player goes with him, and never looks at nothing. */ on?: On) { if (this.gone) return; this.gone = true; if (on && this.game.walks) void this.game.cross(on).then(() => this.game.leave(place, way)); else this.game.leave(place, way); }
  /** At the start of a story: nothing is seen until show(), while people and things are put in their places. */ cover() { this.game.covered = true; if (!this.game.onward.on) this.game.view.feel.fade = 1; }
  /** Now it is seen. Comes back at that moment: whatever he should be doing by then begins right after. */ show() { return this.game.show(); }
  /** Time passes, or he is taken somewhere, in the same place. The player goes along these points, or stays with the last picture; what `change` does is not seen. Then the new picture comes through. */
  async cut(on: On, change: () => Promise<unknown> | void) { if (this.game.walks) await this.game.cross(on); else this.cover(); await change(); await this.show(); }
  /** He comes in walking: straight at his pace, and slows to a stop there. */
  async come(to: { x?: number; z?: number; /** or how high he is at that z, on stairs */ rise?: number | ((z: number) => number); yaw?: number; pitch?: number }, seconds: number, feet = '', gap = .55) { const h = this.you, a = { x: h.pos.x, z: h.pos.z, rise: h.rise, yaw: h.yaw, pitch: h.pitch }, t0 = this.time, turn = to.yaw === undefined ? 0 : turnTo(a.yaw, to.yaw); let trod = .3; h.held = true; await this.until(() => { const t = this.time - t0, k = Math.min(1, t / seconds), e = 1 - (1 - k) ** 2, m = (p: number, q?: number) => q === undefined ? p : p + (q - p) * e; h.pos.x = m(a.x, to.x); h.pos.z = m(a.z, to.z); h.rise = typeof to.rise === 'function' ? to.rise(h.pos.z) : m(a.rise, to.rise); h.yaw = a.yaw + turn * e; h.pitch = m(a.pitch, to.pitch); if (t > trod && k < .85) { trod += gap * (1 + k * .6); const at = new Vector3(h.pos.x, h.rise + .02, h.pos.z); if (feet) this.sound.play(feet, at, .6); else this.level.footfall(at, .5, 'shoes', true); } return k >= 1; }); }
  win(how?: Ending) { if (!this.gone && this.you.health > 0) { this.gone = true; this.game.win(how); } }
  private held1: Thing | null = null; private early: { on: Thing; t: number } | null = null;
  tick(dt: number, use: boolean) { if (!this.time) this.sound.arrive();
    this.time += dt; for (const w of [...this.waits]) if (w.test()) { this.waits.splice(this.waits.indexOf(w), 1); w.done(); }
    const h = this.you, near: [number, Offer][] = [], far: [number, Offer][] = []; for (const o of this.offers) { const d = flat(h.pos, o.at), a = Math.abs(turnTo(h.yaw, yawOf({ x: o.at.x - h.pos.x, z: o.at.z - h.pos.z }))); if (d < o.reach && (d < .3 || a < 55 || d < .5 && a < 100)) near.push([d + /* two things side by side: the one he looks at */ .9 * o.at.clone().sub(h.eye).angleTo(h.ahead), o]); else if (d < o.reach + 1.6 && a < 50 && h.eye.distanceTo(o.at) < 5) far.push([d, o]); } /* and only what his eyes can reach */ const first = (l: typeof near) => l.sort((a, b) => a[0] - b[0])  .find(([, o]) => flat(h.pos, o.at) < .3 || this.level.sight(h.eye, o.at, .45))?.[1] ?? null; this.offer = first(near); this.hint = first(far);
    /* pressed a moment too soon, with his hands still on the last thing: it counts as soon as they are free */ { const n = this.game.things.best?.thing; if (use && this.game.hands.busy && n && n !== this.held1) this.early = { on: n, t: this.time }; else if (this.early && !this.game.hands.busy) { if (n === this.early.on && this.time - this.early.t < .6) use = true; this.early = null; } }
    const t = this.game.things.best; if (t && !(t.offer.label === 'Close' && this.spokenTo) && !this.game.hands.busy && h.health > 0 && !h.held && (!this.offer || t.offer.at.distanceTo(h.eye) < this.offer.at.distanceTo(h.eye))) { this.offer = null; this.touch = t.offer; if (use) { this.held1 = t.thing; void t.thing.use(this.game.hands); use = false; } } else this.touch = null;
    if (use && this.offer && h.health > 0) { const o = this.offer; this.offers.splice(this.offers.indexOf(o), 1); this.offer = null; o.done(); }
  }
}
