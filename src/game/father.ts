/** His hands at work: whatever he touches, a hand goes there, takes hold, moves with it and lets go. They live in the world, so a door frame can hide them and the light falls on them. */
import * as T from 'three'; import { clone } from 'three/addons/utils/SkeletonUtils.js'; import type { View } from '../engine/view'; import type { Hunter } from './hunter'; import type { Act, Grip, Hands } from './hands'; import { BEND, Limb, mixBend, type Bend, type Side, type Spot } from './limbs'; import { clamp, DEG, ease } from '../engine/maths';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x * DEG, y * DEG, z * DEG, 'ZYX'));
/** Fingers pointing the way the hand reaches, back of the hand up. */ const FORWARD = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, -1), V(0, -1, 0)));
/** Starts and stops like a real arm does. */ const glide = (t: number) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
/** How each grip meets its thing. up: fingers lifted towards the sky, degrees. roll: turned towards the thumb. turn: pointing inwards, in line with the forearm. mark: the part of the hand that belongs on the spot. off: metres further, in the thing's own directions. from: metres it backs away before closing in. */
const HOW: Record<Grip, { up: number; roll: number; turn?: number; mark: Parameters<Limb['mark']>[0]; off?: number[]; from?: number[]; ready?: string }> = {
  knob: { up: 38, roll: 10, mark: 'wrap', from: [0, .01, .08] }, lever: { up: -8, roll: 6, mark: 'pads', from: [0, .05, .04] }, pull: { up: -26, roll: 4, mark: 'pads', from: [0, .05, .03] }, edge: { up: 40, roll: 0, mark: 'pads', from: [0, 0, .07], ready: 'flat' }, lid: { up: -20, roll: 180, turn: 14, mark: 'pads', from: [0, -.02, .06] },
  key: { up: 4, roll: 62, mark: 'pinch', from: [0, 0, .06] }, grab: { up: 6, roll: 34, mark: 'wrap', from: [0, .05, .06] }, pinch: { up: -14, roll: 14, mark: 'pinch', from: [0, .05, .04] }, push: { up: 66, roll: 6, mark: 'palm', from: [0, 0, .08] }, strike: { up: 8, roll: 40, mark: 'pinch' },
};
/** The same thing again, without the notes that others keep on it: some point back at it, and copying those fails. */
const double = (o: T.Object3D) => { const kept: [T.Object3D, any][] = []; o.traverse((k) => { kept.push([k, k.userData]); k.userData = {}; }); const c = o.clone(true); for (const [k, u] of kept) k.userData = u; return c; };
type Where = () => Spot;
/** One hand and what it is doing. */
export class Hand {
  limb: Limb; group: T.Object3D[] = []; private a: Where; private b: Where; private k = 1; private T = 1; private arc = V(); private pa: Bend = BEND.loose; private pb: Bend = BEND.loose; private pk = 1; private pT = .2; now: Spot = { p: V(), q: new T.Quaternion() }; bent: Bend = BEND.loose; private done: (() => void) | null = null; /** Out of sight, with nothing to do. */ idle = true; shake = 0; private t = Math.random() * 9;
  constructor(root: T.Object3D, public side: Side, private view: View) { this.limb = new Limb(root, side); root.traverse((o: any) => { if (o.isMesh && o.name.endsWith(side < 0 ? '_L' : '_R')) this.group.push(o); }); this.a = this.b = this.rest; this.show(false); }
  show(on: boolean) { for (const o of this.group) o.visible = on; }
  /** A place that goes where you look. x is out to this hand's own side. */
  seen(x: number, y: number, z: number, up = 0, roll = 0, turn = 0): Where { const p = V(x * this.side, y, z), q = Q(up, 0, 0); q.premultiply(Q(0, 0, -roll * this.side)).premultiply(Q(0, turn * this.side, 0)).multiply(FORWARD); return () => { const c = this.view.cam; return { p: p.clone().applyQuaternion(c.quaternion).add(c.position), q: c.quaternion.clone().multiply(q) }; }; }
  rest: Where = () => this.seen(.2, -.62, -.16, 24, 20)();
  /** Where the hand must be so that its mark sits on the thing. */
  on(at: T.Object3D, grip: Grip, back = 0): Where {
    const h = HOW[grip], was = this.bent; this.limb.bend(BEND[grip]); const m = this.limb.mark(h.mark); this.limb.bend(was); const turn = Q(0, (h.turn ?? 18) * this.side, 0).multiply(Q(0, 0, -h.roll * this.side)).multiply(Q(h.up, 0, 0)).multiply(FORWARD), off = V(...((h.off ?? [0, 0, 0]) as [number, number, number])).addScaledVector(V(...((h.from ?? [0, 0, .06]) as [number, number, number])), back);
    return () => { const p = V(), q = new T.Quaternion(); at.updateWorldMatrix(true, false); at.matrixWorld.decompose(p, q, V()); const w = q.clone().multiply(turn); return { p: p.add(off.clone().applyQuaternion(q)).sub(m.clone().applyQuaternion(w)), q: w }; };
  }
  /** Sends the hand somewhere. Comes back when it is there. */
  go(to: Where, bend: Bend | string, seconds: number, arc = V()) {
    const c = this.view.cam; if (this.idle) { this.a = this.rest; this.idle = false; this.now = this.rest(); this.bent = this.pa = this.pb = BEND.loose; } else { const inv = c.quaternion.clone().invert(), p = this.now.p.clone().sub(c.position).applyQuaternion(inv), q = inv.multiply(this.now.q); this.a = () => ({ p: p.clone().applyQuaternion(c.quaternion).add(c.position), q: c.quaternion.clone().multiply(q) }); }
    this.b = to; this.k = 0; this.T = Math.max(.01, seconds); this.arc = arc; this.shape(bend, seconds * .8); this.show(true); return new Promise<void>((r) => { this.done = r; });
  }
  shape(bend: Bend | string, seconds = .15) { this.pa = this.bent; this.pb = typeof bend === 'string' ? BEND[bend] : bend; this.pk = 0; this.pT = Math.max(.01, seconds); }
  /** Down and out of the picture. */ async home(seconds = .42) { await this.go(this.rest, 'loose', seconds); this.idle = true; this.show(false); }
  /** There, or as good as. */ get near() { return this.k > .85; }
  stop() { this.idle = true; this.done = null; this.k = 1; this.show(false); }
  tick(dt: number, sway: T.Vector3) {
    if (this.idle) return; this.t += dt; this.k = Math.min(1, this.k + dt / this.T); this.pk = Math.min(1, this.pk + dt / this.pT); const s = glide(this.k), A = this.a(), B = this.b(), c = this.view.cam, live = 1 - s * .75; this.now = { p: A.p.lerp(B.p, s).addScaledVector(this.arc.clone().applyQuaternion(c.quaternion), Math.sin(Math.PI * s)), q: A.q.slerp(B.q, ease(this.k * 1.12)) };
    const n = (f: number, o: number) => Math.sin(this.t * f + o) * .6 + Math.sin(this.t * f * 1.73 + o * 2) * .4, e = .0009 + .004 * this.shake; this.now.p.add(V(n(2.1, 1) * .0011 + n(31, 2) * e * this.shake, n(1.7, 3) * .0011 + n(27, 1) * e * this.shake, n(23, 5) * e * this.shake).applyQuaternion(c.quaternion)).addScaledVector(sway, live);
    this.bent = mixBend(this.pa, this.pb, ease(this.pk)); const from = V(.17 * this.side, -.235, .06).applyQuaternion(this.flat()).add(c.position), pole = V(.62 * this.side, -1, .35).applyQuaternion(this.flat()); { /* too far: the hand stops short, or his shoulder would come into the picture */ const d = this.now.p.clone().sub(from), most = this.limb.long + .13; if (d.length() > most) this.now.p.copy(from).add(d.setLength(most)); } this.limb.reach(this.now, from, pole); this.limb.bend(this.bent); if (this.k >= 1 && this.done) { const d = this.done; this.done = null; d(); }
  }
  /** Shoulders turn with your head and lean in when you look down, but only nod a little when you look up. */
  private flat() { const e = new T.Euler().setFromQuaternion(this.view.cam.quaternion, 'YXZ'); return new T.Quaternion().setFromEuler(new T.Euler(e.x * (e.x < 0 ? .9 : .35), e.y, 0, 'YXZ')); }
}
export class Father implements Hands {
  root: T.Object3D; left: Hand; right: Hand; private at = V(); private pulse: { f: (dt: number) => boolean; done: () => void }[] = []; private n = 0; private doing = false; private carried: T.Object3D | null = null;
  constructor(g: any, private view: View, private hunter: Hunter) {
    const s = this.root = clone(g.scene); const drop: T.Object3D[] = []; s.traverse((o: any) => { if (o.isMesh && !/_(L|R)$/.test(o.name)) drop.push(o); }); for (const o of drop) o.removeFromParent(); s.position.set(0, 0, 0); s.rotation.set(0, 0, 0); s.traverse((o: any) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; } }); s.updateMatrixWorld(true);
    this.left = new Hand(s, -1, view); this.right = new Hand(s, 1, view); view.world.add(s);
  }
  get busy() { return this.doing; }
  /** The free hand, the one that acts. */ get free() { return this.hunter.armed ? this.left : this.right; }
  reset() { this.n++; this.doing = false; this.pulse = []; this.left.stop(); this.right.stop(); this.drop(); this.hunter.put = 0; this.hunter.guide = null; }
  private drop() { this.carried?.removeFromParent(); this.carried = null; }
  /** Runs every frame until it says true. */ private each(f: (dt: number) => boolean) { return new Promise<void>((done) => { this.pulse.push({ f, done }); }); }
  async act(a: Act) {
    const n = ++this.n, h = this.free; this.drop(); const H = this.hunter, how = HOW[a.grip]; this.doing = true; H.put = 1; const spot = () => { a.at.updateWorldMatrix(true, false); return this.at.setFromMatrixPosition(a.at.matrixWorld).clone(); }; H.guide = spot();
    if (H.armed) await this.each(() => H.away > .55); if (n !== this.n) return; const far = () => H.eye.distanceTo(spot()); let late = 0; await this.each((dt) => { late += dt; H.guide = spot(); return far() < 1.0 || late > .9; }); if (n !== this.n) return;
    await h.go(h.on(a.at, a.grip, 1), how.ready ?? 'open', clamp(.26 + far() * .24, .36, .52), V(.02 * h.side, .035, 0)); if (n !== this.n) return; h.go(h.on(a.at, a.grip), a.grip, .16); await this.each(() => h.near); if (n !== this.n) return;
    let taken: T.Object3D | null = null; if (a.carry) { a.carry.updateWorldMatrix(true, true); taken = double(a.carry); a.carry.matrixWorld.decompose(taken.position, taken.quaternion, taken.scale); taken.traverse((o) => { o.visible = true; }); } a.held?.(); if (taken) { this.drop(); this.carried = taken; this.view.world.add(taken); this.view.world.updateMatrixWorld(); h.limb.wrist.o.attach(taken); }
    let t = 0, off = false; const end = Math.max(a.seconds, .01); await this.each((dt) => { t += dt; a.move(clamp(t / end)); const p = spot(); if (!off) H.guide = taken ? null : p; const away = p.distanceTo(H.eye) > 1.12 || p.clone().sub(H.eye).normalize().dot(H.ahead) < .25; if (!off && !taken && away && t < end) { off = true; H.guide = null; void h.home(.5); } return t >= end; }); if (n !== this.n) return;
    H.guide = null; this.doing = false; /* free for the next thing while the hand comes back */ if (!off) { if (!taken) { h.shape('open', .12); } await h.home(taken ? .5 : .42); } else await this.each(() => h.idle); if (n !== this.n) return; this.drop(); H.put = 0; this.doing = false;
  }
  tick(dt: number) { for (const p of [...this.pulse]) if (p.f(dt)) { this.pulse.splice(this.pulse.indexOf(p), 1); p.done(); } const sway = this.hunter.swing; this.root.updateMatrixWorld(true); this.left.tick(dt, sway); this.right.tick(dt, sway); }
}
