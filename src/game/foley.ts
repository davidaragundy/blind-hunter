/** What his own body and hands sound like, beyond a step: which sound a thing makes when he picks it up, and how he moves on hands and knees. Owned by the sound designer. */
import * as T from 'three'; import type { Sound, Voice } from '../engine/audio'; import type { Feet, Level } from './level';
const TAKEN: Record<string, string> = { shells: 'takeShells', lastshell: 'takeShells' };
for (const [sound, ids] of [['takeKey', 'housekeys ringkeys gunkey padkey cagekey truckkeys'], ['takePaper', 'poster dellanote ruthletter bible deputybook ledger card'], ['takeCloth', 'backpack bandage bandaid wallet'], ['takePills', 'pills'], ['takeMetal', 'revolver flashlight lighter lockpick spray glasses'], ['takeGlass', 'fuse']] as const) for (const id of ids.split(' ')) TAKEN[id] = sound;
/** The sound of this in his fingers as it leaves where it lay. */ export const taken = (id: string) => TAKEN[id] ?? 'palm';
/** Always there, wherever he is. */ export const FOLEY = ['crawl', 'packOff', 'packOpen', 'packShut', 'packOn', 'gunbeltOn', 'holsterOut', 'holsterIn', 'slingOn', 'slingOff', 'takeKey', 'takePills'];
/** One hand and the knee across from it. The floor is heard under them, softly: no boot comes down. */
export function crawl(sound: Sound, level: Level, at: T.Vector3, v: number) {
  const on = level.underfoot(at); sound.play('crawl', at, .5 + .6 * v, { pitch: .06 }); if (/^(gravel|grass|leaves|splash)$/.test(on)) sound.play(on, at, .4 + .3 * v, { pitch: .08 }); else if (/^(boards|stairs)$/.test(on) && level.loose(at)) sound.play('floorCreak', at, .3, { pitch: .06, delay: .05 }); return on;
}
/** What somebody's steps need loaded, by what is on his feet. */ export const STEPS = ['wetSock', 'shuffle', 'sockStep', 'boards', 'boardsHard', 'stairs', 'floorCreak'];
const GAIT: Record<Feet, [stride: number, speed: number, volume: number]> = { shoes: [.72, 1.15, .75], wet: [.66, 1, 1.15], shuffle: [.34, .42, .9], socks: [.6, .9, .7], bare: [.58, .9, .8] };
/** Somebody on his way where you can't see him: every step falls where his foot really is, along the way he really takes, so he can be followed through walls and ceilings. Boards creak only under him, and always the same ones. Call tick every frame until it says true; at is where he stands. */
export class Trip {
  at: T.Vector3; done = false; private gone = 0; private next = 0; private left = false; private long: number; private lens: number[];
  constructor(private level: Level, private way: T.Vector3[], private feet: Feet, private o: { speed?: number; volume?: number; /** The floor, where this place has none of its own. */ on?: string } = {}) { this.at = way[0].clone(); this.lens = way.slice(1).map((p, i) => p.distanceTo(way[i])); this.long = this.lens.reduce((a, b) => a + b, 0); }
  tick(dt: number) {
    if (this.done) return true; const [stride, speed, volume] = GAIT[this.feet], k = this.o.speed ?? 1; this.gone = Math.min(this.long, this.gone + dt * speed * k); let i = 0, d = this.gone; while (i < this.lens.length - 1 && d > this.lens[i]) d -= this.lens[i++];
    const a = this.way[i], b = this.way[i + 1] ?? a, dir = b.clone().sub(a); this.at.copy(a).addScaledVector(dir, this.lens[i] ? d / this.lens[i] : 0);
    if (this.gone >= this.next || this.gone >= this.long) { this.next = this.gone + stride * (.94 + Math.random() * .12) * Math.sqrt(k); this.left = !this.left; const w = this.left ? .11 : -.11, n = Math.hypot(dir.x, dir.z) || 1; this.level.footfall(new T.Vector3(this.at.x - dir.z / n * w, this.at.y + .02, this.at.z + dir.x / n * w), volume * (this.o.volume ?? 1) * (this.left ? 1 : .92), this.feet, false, this.o.on); }
    return this.done = this.gone >= this.long;
  }
}
/** Kayla on the water pipe: two knocks, heard all over the house because the pipe goes all over the house. pipes: points along it; it rings at the one nearest him, and more softly at the next. strength: 1 when she hits it hard, down to 0 when she can hardly lift her hand. Then the second one comes later and is weaker than the first. once: she only manages one. Needs 'pipeKnock'. */
export function knock(sound: Sound, ear: T.Vector3, pipes: T.Vector3[], strength = 1, once = false) {
  const near = [...pipes].sort((a, b) => a.distanceToSquared(ear) - b.distanceToSquared(ear)).slice(0, 2), v = .22 + .75 * strength, gap = .62 + .9 * (1 - strength);
  for (let i = 0; i < (once ? 1 : 2); i++) near.forEach((p, k) => sound.play('pipeKnock', p, v * (k ? .4 : 1) * (i ? .65 + .3 * strength : 1), { pitch: .012, delay: i * gap + k * .012 }));
}
/** Randy's tractor behind the house: one engine, from one recording, so that starting, running and stopping are the same machine. While it runs he is out there; what it does when it doesn't is the story's business. Needs 'tractorStart', 'tractor' and 'tractorStop'. */
export class Tractor {
  on = false; private run: Voice | null = null; private first: Voice | null = null;
  constructor(private sound: Sound, private at: T.Vector3, /** Loud enough to be heard in every room, and still under a razor. */ private volume = 3) {}
  /** cold: he has to crank it. Otherwise it has been running all along. */
  start(cold = true) { if (this.on) return; this.on = true; const S = this.sound; if (cold) this.first = S.play('tractorStart', this.at, this.volume, { pitch: 0 }); this.run = S.play('tractor', this.at, this.volume, { loop: true, pitch: 0, delay: cold ? S.length('tractorStart') - 1.4 : 0 }); }
  /** It coughs and dies, and then it is quiet out there. */
  stop() { if (!this.on) return; this.on = false; this.sound.play('tractorStop', this.at, this.volume, { pitch: 0 }); this.run?.stop(.5); this.first?.stop(.5); this.run = this.first = null; }
}
