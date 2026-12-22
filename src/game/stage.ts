/** What a place's story is written with. Every wait is a promise that belongs to one try: start over and the old ones simply never come. */
import { Vector3 } from 'three'; import type { Game } from './game'; import { flat, turnTo, yawOf } from '../engine/maths';
export type Place = { /** In public/assets. */ file: string; /** Sounds this place needs besides the usual ones. */ sounds?: string[]; /** Over once everything that hunts you is dead. */ arena?: boolean; /** Fetched quietly while you play this one. */ next?: string; /** What happens here, in order. */ story?: (s: Stage) => Promise<void> | void };
type Offer = { at: Vector3; reach: number; label: string; done: () => void };
export class Stage {
  time = 0; private waits: { test: () => boolean; done: () => void }[] = []; private offers: Offer[] = []; /** What you could use right now. */ offer: Offer | null = null; gone = false;
  constructor(public game: Game) {}
  get you() { return this.game.hunter; } get level() { return this.game.level; } get sound() { return this.game.sound; } door(leaf: string) { const d = this.game.doors.find((d) => d.name === leaf); if (!d) throw new Error('no door ' + leaf); return d; }
  until(test: () => boolean) { return new Promise<void>((done) => { this.waits.push({ test, done }); }); }
  wait(seconds: number) { const t = this.time + seconds; return this.until(() => this.time >= t); }
  /** Until you stand in this rectangle: x0, z0, x1, z1. */
  enter(r: number[]) { return this.until(() => { const p = this.you.pos; return p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3]; }); }
  /** Until you are this close, in metres. */
  near(x: number, z: number, metres: number) { return this.until(() => flat(this.you.pos, { x, z }) < metres); }
  /** Until you use the thing here. The label is what the button says, such as Open. */
  use(at: Vector3, label: string, reach = 1.5) { return new Promise<void>((done) => { this.offers.push({ at, label, reach, done }); }); }
  /** Words on screen for something said or thought. */
  say(text: string, seconds = 3) { this.game.onSay(text, seconds); }
  /** Something new to be afraid of. Null when the model is missing, so a story must cope without it. */
  spawn(x: number, z: number, yaw = 0) { return this.game.spawn([x, z], yaw); }
  /** On to the next place, with the shells and wounds you have. */
  leave(place: string) { if (!this.gone) { this.gone = true; this.game.leave(place); } }
  win() { if (!this.gone) { this.gone = true; this.game.win(); } }
  tick(dt: number, use: boolean) {
    this.time += dt; for (const w of [...this.waits]) if (w.test()) { this.waits.splice(this.waits.indexOf(w), 1); w.done(); }
    const h = this.you; let best = 1e9; this.offer = null; for (const o of this.offers) { const d = flat(h.pos, o.at), a = Math.abs(turnTo(h.yaw, yawOf({ x: o.at.x - h.pos.x, z: o.at.z - h.pos.z }))); if (d < o.reach && (a < 60 || d < .5) && d < best) { best = d; this.offer = o; } }
    if (use && this.offer) { const o = this.offer; this.offers.splice(this.offers.indexOf(o), 1); this.offer = null; o.done(); }
  }
}
