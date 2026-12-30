/** What loose things sound like: when they meet something, and while they slide or roll. The physics says what touched what, where and how fast; here it gets its sound. */
import type * as T from 'three'; import type { Sound, Voice } from '../engine/audio'; import type { Contact, Loose } from '../engine/physics'; import type { Level } from './level'; import { clamp } from '../engine/maths';
type Kind = { /** One single hit. */ hit: string; /** How loud a good knock is. */ v?: number; roll?: string; drag?: string };
const CAN: Kind = { hit: 'canHit', roll: 'canRoll', drag: 'canRoll' }, POT: Kind = { hit: 'potHit', drag: 'metalDrag' }, TOOL: Kind = { hit: 'clank', drag: 'metalDrag' }, CUP: Kind = { hit: 'cupHit', roll: 'bottleRoll' }, PLANK: Kind = { hit: 'plankHit', drag: 'woodDrag' }, CHAIR: Kind = { hit: 'chairHit', drag: 'chairScrape' }, SOFT: Kind = { hit: 'bump', v: .6 }, NONE: Kind = { hit: '' };
const KINDS: [RegExp, Kind][] = [[/^shell$/, { hit: 'casing', v: .8 }], [/^chain$/, NONE], [/^shard$/, { hit: 'shardTick' }], [/^stone$/, { hit: 'pebble', v: 1.3 }], [/^tool$/, { hit: 'clank', drag: 'metalDrag' }], [/can_rusted/, CAN], [/hacksaw|pipe|vice|knife|hammer|wrench|spoon|axe/, TOOL], [/_pan|pot_|metal_jug|candleholder|lamp|Lantern|ammo_box|toolbox|kettle/, POT], [/cup|mug|jug|bottle|jar_|vase|tea_set/, CUP], [/chair|crate|bench/, CHAIR], [/jerrycan/, { hit: 'plasticHit' }], [/cardboard/, { hit: 'boxHit', drag: 'boxDrag' }], [/book/, { hit: 'bookHit' }], [/trashbag|cement/, { hit: 'bagHit' }], [/boot|tyre|pillow|rat$|basket/, SOFT]];
const BY: Record<string, Kind> = { metal: POT, glass: CUP, soft: SOFT, none: NONE };
const kind = (name: string, sound: string) => KINDS.find(([re]) => re.test(name))?.[1] ?? BY[sound] ?? PLANK;
/** Every sound these things can make, so they are ready before you walk in. */
export function knocks(props: { n: string; kilos?: number; sound?: string }[], glass: boolean) { const n = new Set<string>(); for (const p of props) if (p.kilos) for (const s of (({ hit, roll, drag }) => [hit, roll, drag])(kind(p.n, p.sound ?? 'wood'))) if (s) n.add(s); if (glass) n.add('shardTick'); return [...n]; }
/** Ground that swallows a knock. */ const QUIET = /grass|leaves|linen|rug|carpet|dirt|soil|mud|straw/i, HOLLOW = /plank|wood|floor_02/i;
/** What still finds its place as you walk in is not heard. */ const SETTLED = 2.5;
export class Knocks {
  private rubs = new Map<Loose, { v: Voice; name: string; loud: number; last: number }>(); private lately: { n: string; t: number; v: number }[] = []; private born = new WeakMap<Loose, number>();
  constructor(private level: Level, private sound: Sound) { const P = level.phys; P.onHit = (c) => this.hit(c); P.onRub = (c, rolls) => this.rub(c, rolls); P.onStep.push(() => this.fade()); }
  private hit(c: Contact) {
    const { a, b, at, into } = c, S = this.sound, k = kind(a.name, a.sound), now = this.level.phys.time; if (a.sound !== 'none' && into > .6) this.level.noise(at, 1.5 + into); // the chain that falls off a door calls nobody
    if (!k.hit || now < SETTLED) return; if (a.name === 'shard') { /* its fall is in the sound of the breaking; after that every piece speaks for itself */ if (!this.born.has(a)) this.born.set(a, now); if (now - this.born.get(a)! < 1.5) return; }
    const on = b ? '' : this.level.under(c), soft = QUIET.test(on) || b?.sound === 'soft', v = clamp(into / 3, .04, 1.15) ** .85; if (v * (soft ? .4 : 1) < .06) return;
    // a pile coming down is a few clear knocks, not forty at once
    this.lately = this.lately.filter((l) => now - l.t < .09); if (this.lately.length > 5 || this.lately.some((l) => l.n === k.hit && now - l.t < .03 && l.v > v)) return; this.lately.push({ n: k.hit, t: now, v });
    if (S.has(k.hit)) S.play(k.hit, at, v * (k.v ?? 1) * (soft ? .4 : 1), { pitch: .06 }); const heavy = clamp(a.kilos / 6); /* the weight of it goes into the floor */ if (k.hit !== 'bump' && (soft || (heavy > .15 && HOLLOW.test(on)))) S.play('bump', at, v * (soft ? .25 + .5 * heavy : .7 * heavy), { pitch: .1 });
    if (b && !soft) { const o = kind(b.name, b.sound); if (o.hit && o.hit !== k.hit && b.name !== 'shard' && S.has(o.hit)) S.play(o.hit, at, v * (o.v ?? 1) * .6, { pitch: .06 }); }
  }
  private rub(c: Contact, rolls: boolean) {
    const a = c.a, k = kind(a.name, a.sound), name = rolls ? k.roll : k.drag; if (!name || !this.sound.has(name) || this.level.phys.time < SETTLED) return; const go = Math.hypot(a.v.x, a.v.z), fast = rolls ? go : Math.min(c.along, go * 1.5) /* a bowl that rocks on the spot scrapes nothing */, now = this.level.phys.time; let r = this.rubs.get(a); if (!r && fast < .22) return; const soft = QUIET.test(r ? '' : this.level.under(c)), loud = clamp(fast / 1.4, 0, 1.1) ** .8;
    if (!r || r.v.done || r.name !== name) { r?.v.stop(.1); const part = r && r.name === name ? r.loud : soft ? .3 : 1; r = { name, loud: part, last: now, v: this.sound.play(name, a.b, loud * part, { follow: true, pitch: .06 }) }; this.rubs.set(a, r); } r.last = now; r.v.volume = loud * r.loud;
  }
  /** It lies still, or it is in the air: nothing rubs. */
  private fade() { const now = this.level.phys.time; for (const [l, r] of this.rubs) if (r.v.done || now - r.last > .12) { if (!r.v.done) r.v.stop(.12); this.rubs.delete(l); } }
}
/** A dry hinge. It sings as long as something turns in it, louder the faster, and stops when that stops. */
export class Hinge {
  private v: Voice | null = null; private still = 0;
  constructor(private sound: Sound, private name: string, private at: () => T.Vector3, private loud = .8) {}
  /** Every frame it turns, or 0 when it doesn't. speed: degrees a second. */
  turn(speed: number, dt: number) {
    const w = Math.abs(speed); if (w < 3) { this.still += dt; if (this.v && this.still > .05) { this.v.stop(.12); this.v = null; } return; } this.still = 0; const loud = this.loud * (.3 + .7 * clamp(w / 75) ** .8);
    if (!this.v || this.v.done) { if (w < 14 || !this.sound.has(this.name)) return; this.v = this.sound.play(this.name, this.at(), loud, { pitch: .05 }); } this.v.volume = loud;
  }
}
