/** Gets to any point of the story quickly, for testing. It starts the place in the state the player would have, and then lets the real story run in the dark, many times faster, doing his part for him. So doors, things and goals are never a copy that can go stale. */
import { Vector3 } from 'three'; import type { Game } from './game'; import { DEG, flat, yawOf } from '../engine/maths'; import { PARTS, type Stop } from '../levels/stops';
const ALL = PARTS.flatMap((p) => p.stops), STEP = 1 / 30, channel = new MessageChannel();
/** Lets everything the story waits on run before the next moment. */ const turn = () => new Promise<void>((go) => { channel.port1.onmessage = () => go(); channel.port2.postMessage(0); });
/** Silence that can be used like a sound. */ const hush = () => ({ stop() {}, at: null, done: true, volume: 0 });
export class Jump {
  constructor(readonly game: Game) {}
  get you() { return this.game.hunter; }
  has(id: string) { return this.you.bag.has(id); }
  /** By its id, or by how it begins: what the story lays down has its place in its name. */
  thing(id: string) { const all = this.game.things.all, t = all.get(id) ?? [...all].find(([k]) => k.startsWith(id + ' '))?.[1]; if (!t) throw new Error('no thing called ' + id); return t; }
  /** Stands him somewhere. yaw: 0 looks along +x, 90 along +z. */
  to(x: number, z: number, yaw = this.you.yaw) { const h = this.you; h.pos.x = x; h.pos.z = z; h.yaw = yaw; h.pitch = 0; h.vel.set(0, 0, 0); }
  look(at: Vector3) { const h = this.you; h.yaw = yawOf({ x: at.x - h.pos.x, z: at.z - h.pos.z }); h.pitch = Math.atan2(at.y - h.eye.y, flat(at, h.pos)) / DEG; }
  private async moment() { const g = this.game; while (g.busy) await new Promise((r) => setTimeout(r, 15)); this.you.health = 100; g.playing = true; g.tick(STEP); g.playing = false; await turn(); }
  /** A goal, or a test. Gives up after so many seconds of the story. */
  async until(what: Stop['here'], seconds = 60) { const s = this.game.stage, end = s.time + seconds, met = () => what instanceof RegExp ? what.test(this.game.goal + '\n' + this.game.more) : what(this); while (!met()) { if (this.game.stage !== s || s.time > end) throw new Error(`still at “${this.game.goal}”, waiting for ${what}`); await this.moment(); } }
  /** With his hands: opens it, takes it, tries it. */
  async use(id: string) { const h = this.game.hands; await this.until(() => !h.busy); const t = this.thing(id); this.look(t.at); let done = false; void t.use(h).then(() => { done = true; }); await this.until(() => done || t.taken); /* what he takes can start a scene that needs his hands at once */ }
  /** What the button would say. */
  async press(label: string) { type Offer = { at: Vector3; label: string; done: () => void }; const s = this.game.stage, all = (s as unknown as { offers: Offer[] }).offers, near = () => all.filter((o) => o.label === label).sort((a, b) => flat(a.at, this.you.pos) - flat(b.at, this.you.pos))[0]; await this.until(() => !!near() && !this.game.hands.busy); const o = near(); this.look(o.at); await this.moment(); all.splice(all.indexOf(o), 1); o.done(); await this.moment(); }
  async shoot([x, y, z]: number[]) { this.look(new Vector3(x, y, z)); await this.moment(); this.look(new Vector3(x, y, z)); this.game.input.fire = true; await this.moment(); }

  /** Goes there. It comes back with the game standing still at that point, and an answer if it could not get all the way. */
  async run(id: string): Promise<string> {
    const g = this.game, i = ALL.findIndex((s) => s.id === id); if (i < 0) throw new Error('no stop called ' + id); let a = i; while (!ALL[a].start) a--; const from = ALL[a].start!, v = g.view, S = g.sound, say = g.onSay, show = g.onGoal, end = g.onEnd; g.testing = true;
    g.saved = { from: '', tube: 0, reserve: 0, taken: [], ...structuredClone(from), came: structuredClone(from.bag) };
    g.onSay('', 0); const h = g.hunter, was = { play: S.play, render: v.render, pace: v.pace }; g.jumping = true; g.playing = false; g.onSay = g.onGoal = () => {}; g.onEnd = () => {}; let lost = '';
    try {
      const load = g.start(true); /* a first picture has to be drawn once, or the first real one would stutter */ await load; h.tube = from.tube ?? 0; h.reserve = from.reserve ?? 0; S.pause(true); S.play = (n, at, volume, o) => o?.loop ? was.play.call(S, n, at, volume, o) : hush(); v.render = () => {}; v.pace = () => {};
      for (let k = a; k <= i; k++) { const s = ALL[k]; await s.go?.(this); await this.until(s.here); }
    } catch (e) { lost = e instanceof Error ? e.message : String(e); console.warn('stop', id, lost); }
    finally { S.play = was.play; v.render = was.render; v.pace = was.pace; g.onSay = say; g.onGoal = show; g.onEnd = end; g.jumping = false; g.input.let(); }
    if (h.health > 0) h.health = 100; if (!g.goal && ALL[i].goal) { g.goal = ALL[i].goal!; g.more = ''; } show(g.goal, g.more); return lost;
  }
}
