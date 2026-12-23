/** Everything in a place that opens, slides, breaks or can be taken. They are listed in the place's JSON under `things`; this moves them. */
import * as T from 'three'; import { GROUP, R } from '../engine/physics'; import type { Level } from './level'; import type { Sound } from '../engine/audio'; import type { Grip, Hands } from './hands'; import type { Bag } from './bag'; import { ITEMS } from './bag'; import { lay } from './items'; import { shatter } from './glass'; import { clamp, DEG, ease } from '../engine/maths';
export type ThingAt = {
  id: string; /** turn: doors, lids, casement windows. slide: drawers, sash windows, bolts. take: goes into the bag. glass: breaks. press: a switch, a bell. */ kind: 'turn' | 'slide' | 'take' | 'glass' | 'press';
  /** Pieces of the shell by name, or props by id, that move together. */ parts: string[]; /** The hinge, or anywhere on the line it slides along. */ at?: number[]; axis?: number[]; /** Degrees for turn, metres for slide. */ open?: number; /** Already open this much when you arrive, 0 to 1. */ ajar?: number;
  /** p: where the hand goes, dir: the way it reaches, up: the back of the hand. */ grip?: { kind: Grip; p: number[]; dir: number[]; up?: number[]; /** The same handle on the other side, this many metres back along dir. */ both?: number }; /** Turns first, by itself: a knob or lever. */ knob?: { part: string; at: number[]; axis: number[]; turn: number };
  /** What the button says. Doors say Open and Close by themselves. */ label?: string; seconds?: number; /** Cannot be shut again. */ once?: boolean; /** key: an item that opens it. pick: can be picked. says: what he thinks when it will not open. */ lock?: { key?: string; pick?: boolean; says?: string };
  /** Out of reach until that other thing is open. */ behind?: string; sound?: { open?: string; shut?: string; locked?: string; loud?: number }; /** Things that ride inside it and can only be taken once it is open. */ inside?: string[]; /** For take. With no parts it brings its own model, set down at `at` and turned by `turn` degrees. */ item?: { id: string; count?: number }; turn?: number; /** Bodies and sound stop here while it is shut. */ blocks?: boolean;
};
/** These come from the hinge, not from the hand. */ const HINGED = new Set(['doorHinge', 'doorCreak', 'cupboardOpen', 'steelOpen']);
export type Offer = { label: string; at: T.Vector3 };
const V = (a: number[]) => new T.Vector3().fromArray(a);
export class Thing {
  k = 0; locked: boolean; broken = false; taken = false; /** Only when the story says so. */ off = false; tried = 0; pivot = new T.Group(); hand = new T.Object3D(); in: Thing | null = null; back: Thing | null = null; private far: T.Object3D | null = null; private near = new T.Object3D(); private knob: T.Group | null = null; private guard: R.Collider | null = null; private body: R.RigidBody | null = null; private axis: T.Vector3; private meshes: T.Mesh[] = []; box = new T.Box3(); private moving = false;
  /** Taken hold of in a way of its own. held: call it when he has it. */ by: ((hands: Hands, held: () => void) => Promise<void>) | null = null; /** Told when it opens, shuts, breaks, is taken or refuses. */ on: ((what: 'open' | 'shut' | 'break' | 'take' | 'locked' | 'press') => void)[] = [];
  constructor(public d: ThingAt, private level: Level, private sound: Sound, private bag: Bag) {
    if (d.kind === 'take' && !d.parts.length) { const o = lay(d.item!.id, d.item!.count), p = d.at ?? d.grip?.p ?? [0, 0, 0]; o.position.fromArray(p); o.rotation.y = (d.turn ?? 0) * DEG; level.root.add(o); level.items.set(d.id, o); const h = new T.Box3().setFromObject(o).max.y; this.d = d = { ...d, parts: [d.id], label: d.label ?? 'Take ' + ITEMS[d.item!.id].name.toLowerCase(), grip: d.grip ?? { kind: 'pinch', p: [p[0], h, p[2]], dir: [0, -1, 0], up: [0, 0, 1] } }; }
    this.locked = !!d.lock; this.axis = V(d.axis ?? [0, 1, 0]).normalize(); const at = V(d.at ?? d.grip?.p ?? [0, 0, 0]); this.pivot.position.copy(at); this.pivot.name = d.id; level.root.add(this.pivot); this.pivot.updateMatrixWorld(true);
    const adopt = (n: string, to: T.Group) => { const o = level.named.get(n) ?? level.items.get(n); if (!o) throw new Error(`thing ${d.id}: no part ${n}`); o.traverse((k) => { k.matrixAutoUpdate = true; if ((k as T.Mesh).isMesh) { this.meshes.push(k as T.Mesh); k.castShadow = d.kind !== 'glass'; k.userData.thing = this; } }); o.updateMatrixWorld(true); to.attach(o); };
    for (const n of d.parts) adopt(n, this.pivot); if (d.knob) { this.knob = new T.Group(); this.knob.position.copy(V(d.knob.at).sub(at)); this.pivot.add(this.knob); this.knob.updateMatrixWorld(true); adopt(d.knob.part, this.knob); }
    if (d.grip) { this.hand.position.copy(V(d.grip.p)); this.hand.up.copy(V(d.grip.up ?? [0, 1, 0])); const m = new T.Matrix4().lookAt(new T.Vector3(), V(d.grip.dir), this.hand.up); this.hand.quaternion.setFromRotationMatrix(m); level.root.add(this.hand); this.hand.updateMatrixWorld(true); (this.knob ?? this.pivot).attach(this.hand); this.near = this.hand; if (d.grip.both) { const f = this.far = new T.Object3D(), back = V(d.grip.dir); f.position.copy(V(d.grip.p)).addScaledVector(back, d.grip.both); f.up.copy(this.hand.up); f.quaternion.setFromRotationMatrix(m.lookAt(new T.Vector3(), back.negate(), f.up)); level.root.add(f); f.updateMatrixWorld(true); (this.knob ?? this.pivot).attach(f); } }
    this.pivot.updateMatrixWorld(true); for (const m of this.meshes) this.box.expandByObject(m); if (d.blocks) { const c = this.box.getCenter(new T.Vector3()), s = this.box.getSize(new T.Vector3()).multiplyScalar(.5), W = level.phys.world, /* the leaf, without its knobs */ thin = (v: number) => v < .11 ? Math.min(Math.max(v, .02), .035) : v; this.body = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y, at.z)); this.guard = W.createCollider(R.ColliderDesc.cuboid(thin(s.x), s.y, thin(s.z)).setTranslation(c.x - at.x, c.y - at.y, c.z - at.z).setCollisionGroups(GROUP.shut).setFriction(.6), this.body); }
    if (d.ajar) this.set(d.ajar);
  }
  get open() { return this.k > .5; } get at() { return this.hand.getWorldPosition(new T.Vector3()); }
  /** What you could do with it right now. */
  offer(): string | null {
    const d = this.d; if (this.off || this.taken || this.moving || !d.grip || (this.in && !this.in.open) || (this.back && !this.back.open)) return null; if (d.kind === 'glass') return this.broken ? null : d.label ?? null; if (d.kind === 'take') return d.label ?? 'Take'; if (d.kind === 'press') return d.label ?? 'Press';
    if (this.locked && d.lock?.key && this.bag.count(d.lock.key)) return 'Unlock'; return this.open ? (d.once ? null : 'Close') : d.label ?? 'Open';
  }
  private tell(w: Parameters<Thing['on'][0]>[0]) { for (const f of [...this.on]) f(w); } private noise(n: string | undefined, v = .8, far = 4) { if (n) { this.sound.play(n, HINGED.has(n) ? this.hinge : this.at, v); this.level.noise(this.at, far); } }
  /** Where it turns, as high as the hand. */ private get hinge() { const h = this.pivot.getWorldPosition(new T.Vector3()); return this.d.kind === 'turn' && Math.abs(this.axis.y) > .7 ? h.setY(this.at.y) : h; }
  /** Not here any more: he has it. */ gone() { this.taken = true; this.pivot.visible = false; }
  /** How far open, 0 to 1. */
  set(k: number) { this.k = k; const d = this.d, a = (d.open ?? 90) * k; if (d.kind === 'turn') this.pivot.quaternion.setFromAxisAngle(this.axis, a * DEG); else if (d.kind === 'slide') this.pivot.position.copy(V(d.at ?? d.grip!.p)).addScaledVector(this.axis, a); this.pivot.updateMatrixWorld(true); if (this.body) { this.body.setNextKinematicTranslation(this.pivot.position); this.body.setNextKinematicRotation(this.pivot.quaternion); } }
  /** Put where a hand has it. The story moves it, so it is nobody else's until a swing ends it. */ pose(k: number) { this.moving = true; if (this.guard) this.guard.setCollisionGroups(0); this.set(k); }
  /** With your hands. */
  async use(hands: Hands) {
    const d = this.d, S = d.sound ?? {}, twist = (k: number) => { if (this.knob && d.knob) this.knob.quaternion.setFromAxisAngle(V(d.knob.axis).normalize(), d.knob.turn * DEG * k); }, base = { grip: d.grip!.kind, at: this.hand }; this.moving = true;
    try {
      if (d.kind === 'take') { const { id, count = 1 } = d.item!; if (this.bag.count(id) >= ITEMS[id].most) return; const show = this.meshes[0]?.parent ?? undefined; await hands.act({ ...base, seconds: .12, move: () => {}, carry: show ?? undefined, held: () => { this.bag.add(id, count); this.gone(); this.noise(S.open ?? 'palm', .4, 1.5); this.tell('take'); } }); return; }
      if (d.kind === 'glass' || d.kind === 'press') { const held = () => { this.noise(S.open, .8); this.tell('press'); }; if (this.by) { await this.by(hands, held); return; } await hands.act({ ...base, seconds: d.seconds ?? .15, move: () => {}, held }); return; }
      if (this.locked && !(d.lock?.key && this.bag.count(d.lock.key))) { this.tried++; await hands.act({ ...base, seconds: .55, held: () => this.noise(S.locked ?? 'doorLocked', .5, 5), move: (k) => { twist(Math.sin(k * Math.PI * 3) * .3); this.set(Math.abs(Math.sin(k * Math.PI * 4)) * .006 * (1 - k)); } }); this.set(0); twist(0); this.tell('locked'); return; }
      if (this.locked) { this.locked = false; this.noise('key', .8, 3); } const from = this.k, to = this.open ? 0 : 1, part = this.knob && to ? .22 : 0; if (this.guard) this.guard.setCollisionGroups(GROUP.door & 0xffff0000);
      const full = d.seconds ?? (d.kind === 'turn' ? 1.5 : .8), part1 = to ? this.lets : 1; let t = 0; await hands.act({ ...base, seconds: full * part1, held: () => { if (to) this.noise(S.open, .8, S.loud ?? 5); if (S.open === 'doorOpen') this.sound.play('doorHinge', this.hinge, to ? .8 : .45, { delay: part * (d.seconds ?? 1.5) }); }, move: (k) => { t = k * part1; twist(clamp(t / .16) * (1 - ease(clamp((t - .5) / .3)))); this.set(from + (to - from) * ease(clamp((t - part) / (1 - part)))); if (k >= 1 && part1 < 1) this.coast = { from: this.k, to, t: 0, s: full * (1 - part1) * 1.5 }; } }); twist(0); if (!to) this.noise(S.shut, .8, 4); this.tell(to ? 'open' : 'shut');
    } finally { this.moving = false; }
  }
  /** Opened by somebody else, or by the story: at once, or over some seconds. */
  async swing(to: number, seconds: number, wait: (f: (dt: number) => boolean) => Promise<void>) { const from = this.k; let t = 0; this.moving = true; if (this.guard) this.guard.setCollisionGroups(0); await wait((dt) => { t += dt; this.set(from + (to - from) * ease(clamp(t / Math.max(seconds, .01)))); return t >= seconds; }); this.moving = false; this.tell(to > .5 ? 'open' : 'shut'); }
  /** from: where it was hit, dir: which way the blow went. */
  /** quiet: it was already broken when he got here. */ smash(point: T.Vector3, dir: T.Vector3, quiet = false) { if (this.d.kind !== 'glass' || this.broken) return; this.broken = true; for (const m of this.meshes) { m.visible = false; const i = this.level.targets.indexOf(m); if (i >= 0) this.level.targets.splice(i, 1); } if (this.guard) this.guard.setCollisionGroups(0); shatter(this.level, this.box, (this.meshes[0].material as T.Material), point, dir); if (quiet) return; this.sound.play(this.d.sound?.open ?? 'glass', point, 1); this.level.noise(point, 14); this.tell('break'); }
  /** Half open, and you walk into it: it swings out of your way, whichever way that is. */
  private lean(you: T.Vector3, dt: number) {
    if (this.d.kind !== 'turn' || this.moving || this.locked || this.k < .03) return; const at = this.pivot.position, far = (k: number) => { const p = you.clone().setY(1).sub(at).applyAxisAngle(this.axis, -(this.d.open ?? 90) * k * DEG).add(at); return this.box.distanceToPoint(p); }; if (far(this.k) > .37) return;
    const to = clamp(this.k + (far(this.k + .02) >= far(this.k - .02) ? 1 : -1) * dt * 1.7, .04, 1); if (this.creak <= 0) { this.creak = 1.6; this.noise(this.d.sound?.open, .3, 2); } this.set(to);
  }
  /** How far into the pull he lets go, 0 to 1: the rest it swings by itself. */ lets = 1; private coast: { from: number; to: number; t: number; s: number } | null = null;
  private creak = 0;
  tick(you: T.Vector3, dt = 0) { this.creak -= dt; if (this.coast) { const c = this.coast; c.t += dt; const k = clamp(c.t / c.s); this.set(c.from + (c.to - c.from) * (1 - (1 - k) ** 2.4)); if (k >= 1) this.coast = null; } if (this.guard) this.lean(you, dt);
    if (this.far && !this.moving) { const a = new T.Vector3(), flat = (o: T.Object3D) => { o.getWorldPosition(a); return Math.hypot(a.x - you.x, a.z - you.z); }; this.hand = flat(this.far) < flat(this.near) ? this.far : this.near; }
    if (!this.guard || this.broken || this.moving) return; // a leaf in the way of your body waits until you have stepped aside
    const shut = this.k < .02, want = shut ? GROUP.shut : GROUP.bars; if (this.guard.collisionGroups() === want) return; const b = new T.Box3(); for (const m of this.meshes) b.expandByObject(m); if (b.distanceToPoint(you.clone().setY(1)) > .34) this.guard.setCollisionGroups(want);
  }
}
/** All of them, and which one you are looking at. */
export class Things {
  all = new Map<string, Thing>(); /** What E would act on. */ best: { thing: Thing; offer: Offer } | null = null; /** One you can see from here but not reach yet: it only gets a mark. */ hint: Offer | null = null;
  constructor(list: ThingAt[], private level: Level, private sound: Sound, private bag: Bag) { for (const d of list) this.all.set(d.id, new Thing(d, level, sound, bag)); for (const t of this.all.values()) for (const id of t.d.inside ?? []) { const c = this.get(id); c.in = t; t.pivot.attach(c.pivot); } for (const t of this.all.values()) if (t.d.behind) t.back = this.get(t.d.behind); }
  /** One more, after the place was built. */ add(d: ThingAt) { const t = new Thing(d, this.level, this.sound, this.bag); this.all.set(d.id, t); return t; }
  get(id: string) { const t = this.all.get(id); if (!t) throw new Error('no thing called ' + id); return t; }
  /** The nearest to the middle of your view, within an arm's length and a step. */
  tick(eye: T.Vector3, ahead: T.Vector3, you: T.Vector3, dt = 0) {
    let score = .62, far = .5; this.best = this.hint = null; for (const t of this.all.values()) { t.tick(you, dt); const label = t.offer(); if (!label) continue; const at = t.at, to = at.clone().sub(eye), d = to.length(); if (d > 3.6) continue; const off = Math.acos(clamp(to.dot(ahead) / Math.max(d, .01), -1, 1)), s = off + d * .08; if (d > 1.75) { if (off < far && this.level.phys.clear(eye, at.clone().lerp(eye, .12))) { far = off; this.hint = { label, at }; } continue; } if (s < score) { score = s; this.best = { thing: t, offer: { label, at } }; } }
  }
}
