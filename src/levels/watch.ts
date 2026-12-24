/** Somebody who lives here. He goes about his evening from room to room; he hears, he sees what has been changed, he comes to look; he follows, searches where he lost you, and goes back to what he was doing. He never knows more than he could. */
import * as T from 'three'; import type { Stage } from '../game/stage'; import type { Enemy } from '../game/enemy'; import type { Thing } from '../game/things'; import { Nav, type P2 } from '../engine/nav'; import { clamp, flat, turnTo, yawOf } from '../engine/maths';
/** Somewhere he goes, what he looks at there, and for how long. what: something he does there. */
export type Stop = { x: number; z: number; look?: P2; stay?: number; what?: (e: Enemy) => Promise<unknown> | void };
/** Somewhere to hide. in: you are in it, and out of sight. at: where he stands to look into it. open: what he does to look, such as opening the door. */
export type Hide = { id: string; in: () => boolean; at: P2; look: P2; open?: () => Promise<unknown> };
export type Mood = 'round' | 'heed' | 'chase' | 'search' | 'told';
export type Habits = {
  /** His evening, over and over. */ rounds: Stop[]; hides?: Hide[]; /** Metres a second, on his rounds and after you. */ pace?: number; fast?: number;
  /** How far he makes you out in the dark when you stand up, 4.5 unless given. A flame in your hand is seen from anywhere he has a line to. */ sight?: number; /** How much of a noise reaches him: 1 is a good ear. */ ear?: number;
  /** What he says or does. Each is asked for once in a while, never on top of another. */ heed?: (e: Enemy) => unknown; found?: (e: Enemy) => unknown; lost?: (e: Enemy) => unknown; /** A door stands otherwise than he left it. */ door?: (e: Enemy, t: Thing) => unknown;
  /** He has got to you. n: 1 the first time. He waits until this is over, and then goes back to his rounds. */ caught: (e: Enemy, n: number) => Promise<unknown>;
};
export class Watch {
  mood: Mood = 'round'; /** 0 to 1: how sure he is that somebody is there. */ doubt = 0; caught = 0; over = false; private i = 0; private stay = 0; private there = false; /** Where he thinks you are. */ private last = new T.Vector3(); private seenAt = -99; private saw = -99; private list: { p: P2; look?: P2; hide?: Hide; stay: number }[] = []; private spoke = -99; private sent = new T.Vector3(1e9, 0, 0); private left = new Map<Thing, boolean>(); private hidIn: Hide | null = null; /** He saw you get in there. */ private knows = false; private busy = false; private loud = -99; private resent = 0;
  constructor(private s: Stage, public e: Enemy, public o: Habits) {
    e.hear = (at, r) => this.hear(at, r); e.quiet = true; for (const t of s.game.things.all.values()) if (t.d.blocks && t.d.kind === 'turn') this.left.set(t, t.k > .5);
    void s.each((dt) => { if (this.over || !e.alive || s.you.health <= 0) return true; if (!this.busy && this.mood !== 'told') this.tick(dt); return false; });
  }
  /** Under the story's orders until back(). */ tell() { this.mood = 'told'; return this.e; } /** Back to his evening. i: which stop. */ back(i = this.i) { this.mood = 'round'; this.i = i; this.there = false; this.doubt = 0; this.send(1e9, 0, 0); } /** For good. */ stop() { this.over = true; }
  /** Sends him to look at this, as if he had heard it. */ look(at: P2) { this.last.set(at.x, 0, at.z); this.heed(1); }
  get hidden() { return (this.o.hides ?? []).find((h) => h.in()) ?? null; }
  /** Nothing between his eyes and yours, in front of him, and near enough for the light there is. */
  sees() {
    const { s, e } = this, you = s.you, d = flat(e.pos, you.pos), h = this.hidden, lit = s.game.light.flaming || s.game.light.beam > .5; if (h && !(lit && d < 2.5)) return false; const off = Math.abs(turnTo(e.yaw, yawOf({ x: you.pos.x - e.pos.x, z: you.pos.z - e.pos.z })));
    if (d > 1.1 && off > (d < 2 ? 85 : 66)) return false; const reach = (lit ? 14 : (this.o.sight ?? 4.5) + (e.lamp ? 1.5 : 0)) * (you.eye.y < 1.1 ? .55 : 1) * (this.mood === 'chase' ? 1.5 : 1); return d < reach && e.sees(you.eye);
  }
  private hear(at: T.Vector3, radius: number) {
    const { s, e } = this; if (this.over || this.busy || this.mood === 'told' || !e.alive) return; const way = s.level.nav.path(e.pos, at), far = way ? Nav.length(e.pos, way) : flat(e.pos, at) * 1.6, loud = radius * (this.o.ear ?? 1) - far; if (loud <= 0) return; this.loud = s.time;
    /* near enough to be sure: he goes there. Barely: he stops and listens. */ if (this.mood === 'chase') { if (s.time - this.seenAt > 1) this.last.copy(at); return; } this.last.copy(at); this.doubt = Math.min(1, this.doubt + clamp(loud / 5, .12, .8)); if (this.doubt > .3) this.heed(this.doubt);
  }
  private say(f?: (e: Enemy) => unknown, gap = 7) { if (!f || this.s.time - this.spoke < gap) return; this.spoke = this.s.time; void f(this.e); }
  private send(x: number, z: number, speed: number, look: P2 | null = null) { if (x > 1e8) { this.sent.set(1e9, 0, 0); return; } if (Math.hypot(this.sent.x - x, this.sent.z - z) < .35 && this.sent.y === speed) return; this.sent.set(x, speed, z); this.e.walk(x, z, speed, look); }
  private heed(k: number) { if (this.mood === 'chase') return; const fresh = this.mood !== 'heed'; this.mood = 'heed'; this.doubt = Math.max(this.doubt, k); if (fresh) { this.stay = this.s.time + 1.3; this.there = false; this.send(1e9, 0, 0); this.e.stand(this.last.clone()); this.say(this.o.heed); } }
  /** Round here: first the spot itself, then what is close to it that a man fits into. */
  private search(at: P2) { const near = (this.o.hides ?? []).map((h) => ({ h, d: flat(h.at, at) })).filter((q) => q.d < 5.5).sort((a, b) => a.d - b.d).slice(0, 2); this.mood = 'search'; this.list = [{ p: at, stay: 1.6 }, ...near.map(({ h }) => ({ p: h.at, look: h.look, hide: h, stay: 2.6 }))]; this.there = false; this.send(1e9, 0, 0); }
  private async get() { const { s, e } = this; this.busy = true; e.stand(s.you.pos); this.caught++; await this.o.caught(e, this.caught); this.busy = false; this.knows = false; this.seenAt = -99; if (this.over) return; if (this.mood !== 'told') this.back(); }
  private tick(dt: number) {
    const { s, e, o } = this, you = s.you, see = this.sees(), d = flat(e.pos, you.pos), h = this.hidden, pace = o.pace ?? .85, fast = o.fast ?? 1.9;
    if (h && !this.hidIn) this.knows = s.time - this.saw < 1.1; if (!h) this.knows = false; this.hidIn = h; if (see) { this.saw = s.time; this.last.copy(you.pos); }
    if (see) { this.doubt += dt * clamp(3.4 / Math.max(d, .6), .7, 5) * (you.eye.y < 1.1 ? .6 : 1); if (this.doubt > .25 && this.mood === 'round') this.heed(this.doubt); } else if (this.mood === 'round') this.doubt = Math.max(0, this.doubt - dt * .12);
    if (this.doubt >= 1 && see && this.mood !== 'chase') { this.mood = 'chase'; this.seenAt = s.time; this.send(1e9, 0, 0); this.say(o.found, 2); }
    this.doors(); if (this.mood === 'chase') { if (see) this.seenAt = s.time; if (see && d < 1.05) { void this.get(); return; }
      if (this.knows && h) { if (flat(e.pos, h.at) < .4) { this.busy = true; e.stand(h.look); void Promise.resolve(h.open?.()).then(() => this.get()); return; } this.send(h.at.x, h.at.z, fast, h.look); return; }
      if (s.time - this.seenAt < 1.6) this.last.copy(you.pos); /* he guesses the next corner right */ if ((this.resent -= dt) < 0) { this.resent = .25; this.send(this.last.x, this.last.z, fast); } if (s.time - this.seenAt > 1.6 && (e.arrived || flat(e.pos, this.last) < .7)) { this.doubt = .7; this.say(o.lost, 3); this.search({ x: this.last.x, z: this.last.z }); } return; }
    if (this.mood === 'heed') { if (s.time < this.stay) return; if (!this.there) { this.send(this.last.x, this.last.z, pace * 1.25); if (e.arrived || flat(e.pos, this.last) < .8) { this.there = true; this.search({ x: this.last.x, z: this.last.z }); } } return; }
    if (this.mood === 'search') { const q = this.list[0]; if (!q) { this.doubt = 0; this.back(); return; } if (!this.there) { this.send(q.p.x, q.p.z, pace, q.look ?? null); if (e.arrived) { this.there = true; this.stay = s.time + q.stay; } } else { /* he holds still and listens: a breath is not heard, a step is */ if (q.hide && q.hide === h && (this.loud > this.stay - q.stay || s.game.light.flaming)) { this.busy = true; void Promise.resolve(q.hide.open?.()).then(() => this.get()); return; } if (s.time > this.stay) { this.list.shift(); this.there = false; } } return; }
    const r = o.rounds[this.i % o.rounds.length]; if (!r) return; if (!this.there) { this.send(r.x, r.z, pace, r.look ?? null); if (e.arrived) { this.there = true; this.stay = s.time + (r.stay ?? 3); if (r.what) { const p = r.what(e); if (p) { const i = this.i; this.stay = 1e9; void Promise.resolve(p).then(() => { if (this.i === i && this.mood === 'round') this.stay = s.time + .6; }); } } } } else if (s.time > this.stay) { this.i++; this.there = false; }
  }
  /** What he left shut and finds open, or the other way round. He walked through some of them himself. */
  private doors() { const { e } = this; for (const [t, was] of this.left) { const now = t.k > .5, c = t.box.getCenter(new T.Vector3()), d = flat(c, e.pos); if (now === was) continue; if (d < 1.2 || this.mood === 'chase') { this.left.set(t, now); continue; } if (d > 4 || Math.abs(turnTo(e.yaw, yawOf({ x: c.x - e.pos.x, z: c.z - e.pos.z }))) > 60 || !this.s.level.phys.clear(e.mouth, c.clone().setY(2.2))) continue; this.left.set(t, now); this.say((q) => this.o.door?.(q, t), 14); this.last.set(c.x, 0, c.z); if (this.mood === 'round') this.heed(.5); } }
}
