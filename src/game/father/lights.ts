/** Held lights: flashlight, chest lamp, lighter, candle, kerosene lantern, and flame physics. */
import * as T from 'three';
import { chase, clamp, DEG, ease, lerp } from '../../engine/maths';
import { litAll } from '../../engine/baked';
import type { Flame } from '../hands';
import { BEND, type Spot } from '../limbs';
import { flip, model, WICK } from '../items';
import type { Father } from '../father';
import type { Hand } from './hand';
import { V, Q, double, fist, flame, FORWARD, PALM, type Where } from './math';

export function shelter(this: Father, dt: number) {
    const c = this.lit?.kind === 'candle' && !this.doing && this.lit.on > .5 ? this.lit : null, v = Math.hypot(this.hunter.vel.x, this.hunter.vel.z), h = this.right; this.walked = clamp(this.walked + (v > .9 ? dt : -dt * .7), 0, .8); const want = !!c && this.walked > .3; if (want && !this.guard && h.idle) { this.guard = 1; const w: Where = Object.assign(() => { const q = h.seen(0, 0, 0, 74, -8, 118)().q, m = V(-.004, .118, .024).applyQuaternion(q); return { p: (this.lit?.at ?? V()).clone().add(V(.05, .004, -.045).applyQuaternion(this.view.cam.quaternion)).sub(m), q }; }, { ahead: V(.08, -.15, -.38) }); void h.go(w, 'shelter', .42); }
    else if (this.guard && !want) { this.guard = 0; if (!this.doing) void h.home(.45); } this.gust = chase(this.gust, c ? clamp(v / 2.2) * (this.guard && h.near ? .12 : 1) : 0, 5, dt);
  }

/** Where the hand is when the foot of its candle is here. */
  export function standing(this: Father, l: NonNullable<Father['lit']>, at: T.Vector3, over = 0): Where {
    const h = l.hand, box = new T.Box3().setFromObject(model('candle')), foot = V(l.wick.x, box.min.y, 0), hold = h.seen(0, 0, 0, 10, 56, 34);
    return () => { const e = new T.Euler().setFromQuaternion(this.view.cam.quaternion, 'YXZ'), level = new T.Quaternion().setFromEuler(new T.Euler(0, e.y, 0)), q = level.multiply(this.view.cam.quaternion.clone().invert()).multiply(hold().q), ring = l.o.position.clone().multiply(l.o.parent!.getWorldScale(V())).applyQuaternion(l.hand.limb.wrist.o.getWorldQuaternion(new T.Quaternion())).applyQuaternion(h.now.q.clone().invert()).applyQuaternion(q), turn = Q(0, e.y / DEG + (h.side * 2.3) / DEG, 0); return { p: at.clone().add(V(0, over, 0)).sub(foot.clone().applyQuaternion(turn)).sub(ring), q }; };
  }

export async function lay(this: Father, at: T.Vector3, held: () => void) {
    const l = this.lit; if (l?.kind !== 'candle' && l?.kind !== 'lamp') return; const lamp = l.kind === 'lamp', way = (over: number) => lamp ? this.stands(l.hand, at, over) : this.standing(l, at, over), hold = lamp ? 'bar' : 'key'; const n = ++this.n, H = this.hunter, h = l.hand; this.clear(); this.drop(); this.doing = true; if (!await this.stoop(at, n)) return;
    await h.go(way(.05), hold, .5); if (n !== this.n) return; const down = way(0); await h.go(down, hold, .22); if (n !== this.n) return; const left = h.now; h.keep(() => left); if (lamp) this.hear('takeMetal', h, .5); this.douse(); held(); h.shape('open', .14); if (!await this.wait(.16, n)) return; H.guide = null; await h.home(.42); if (n !== this.n) return; H.put = 0; this.doing = false;
  }

export async function lift(this: Father, at: T.Vector3, held: () => void, what: 'candle' | 'lamp' = 'candle') {
    const lamp = what === 'lamp'; if (lamp) await this.fetchLamp(); else await this.fetchFlames();
    const n = ++this.n, H = this.hunter, L = this.left; this.clear(); this.drop(); this.douse(); this.doing = true; H.put = 1; if (H.armed) await this.each(() => H.away > .55 || n !== this.n); if (n !== this.n || !await this.stoop(at, n)) return;
    const l = this.lit = this.take(what, L); l.o.visible = false; await L.go(lamp ? this.stands(L, at, .05) : this.standing(l, at, .04), 'open', .5); if (n !== this.n) return; const there = lamp ? this.stands(L, at) : this.standing(l, at); await L.go(there, lamp ? 'bar' : 'key', .2); if (n !== this.n) return; L.keep(there); l.o.visible = true; l.on = l.want = 1; held(); if (!await this.wait(.08, n)) return; H.guide = null; if (lamp) await L.go(this.carried1(L), 'bar', .6); else await L.go(L.seen(.21, -.20, -.38, 24, 56, 34), 'key', .55); if (n === this.n) this.doing = false;
  }

/** Where his hand is when the lighter in it stands here. */
  export function foot(this: Father, l: NonNullable<Father['lit']>, at: T.Vector3, over = 0): Where { const h = l.hand, back = h.now.q.clone().invert(), o = l.o, p = V(), q = new T.Quaternion(); o.updateWorldMatrix(true, false); o.matrixWorld.decompose(p, q, V()); const rp = p.sub(h.now.p).applyQuaternion(back), rq = back.multiply(q), y = new T.Euler().setFromQuaternion(q, 'YXZ').y, up = new T.Quaternion().setFromEuler(new T.Euler(0, y, 0)), low = new T.Box3().setFromObject(this.zip!).min.y, hand = up.clone().multiply(rq.invert()), wrist = at.clone().add(V(0, over - low, 0)).sub(rp.applyQuaternion(hand)); return () => ({ p: wrist.clone(), q: hand.clone() }); }

/** Stands the burning lighter down here. He is still at it when this ends. */
  export async function standLighter(this: Father, at: T.Vector3, n: number) { const l = this.lit!, h = l.hand, H = this.hunter; H.deep = .1; if (!await this.stoop(at, n, .95)) return false; const over = this.foot(l, at, .04), there = this.foot(l, at); await h.go(over, 'stick', .42); if (n !== this.n) return false; await h.go(there, 'stick', .18); if (n !== this.n) return false; h.keep(there); this.hear('takeMetal', h, .25); { const p = V(), q = new T.Quaternion(), back = h.now.q.clone().invert(); l.o.updateWorldMatrix(true, false); l.o.matrixWorld.decompose(p, q, V()); this.stoodIn = { p: p.sub(h.now.p).applyQuaternion(back), q: back.clone().multiply(q) }; } this.view.world.attach(l.o); this.loose = true; this.stood = { l, at: at.clone() }; h.shape('around', .12); H.deep = 0; return this.wait(.12, n); }

/** And has it back in his hand. */
  export async function takeLighter(this: Father, n: number) {
    const s = this.stood, H = this.hunter; if (!s || this.lit !== s.l) { this.stood = null; return n === this.n; } const { l, at } = s, h = l.hand; H.stretch = 0; H.deep = .1; if (!await this.stoop(at, n, .95)) return false;
    /* the same grip that let go of it */ const m = l.o.matrixWorld.clone(), hold = this.stoodIn!, q = new T.Quaternion(), p = V(); m.decompose(p, q, V()); const hand = q.clone().multiply(hold.q.clone().invert()), wrist = p.clone().sub(hold.p.clone().applyQuaternion(hand)), there: Where = () => ({ p: wrist.clone(), q: hand.clone() }), over: Where = () => ({ p: wrist.clone().add(V(0, .012, 0)).addScaledVector(H.ahead.clone().setY(0).normalize(), -.055), q: hand.clone() });
    /* his fingers are nearly round it when they get there: open, it would float over his palm */ await h.go(over, 'around', .42, V(0, .04, 0)); if (n !== this.n) return false; await h.go(there, 'stick', .15); if (n !== this.n) return false; h.keep(there); this.stood = null; this.loose = false; h.hold(l.o, 'stick', 'wrap', Q(0, h.side * 90, 0).premultiply(Q(0, 0, -90 * h.side)), V(h.side * .012, 0, -.004)); this.hear('takeMetal', h, .25); H.guide = null; H.deep = 0; await h.go(h.seen(.13, -.17, -.40, 26, 72, 30), 'stick', .55); return n === this.n;
  }

export function lamp(this: Father, hand: Hand, id = 'flashlight') { const o = double(model(id)), glass: T.MeshStandardMaterial[] = []; o.traverse((k: any) => { if (k.isMesh) { k.castShadow = false; if (k.material.emissive?.getHex()) { k.material = k.material.clone(); k.material.userData.full = k.material.emissiveIntensity; glass.push(k.material); } } }); return { o, hand, glass, up: null as Where | null }; }

export function torchUp(this: Father): Where { const r = Q(0, -14, 0).multiply(Q(0, 0, 72)).multiply(Q(-14, 0, 0)).multiply(FORWARD); return Object.assign(() => { const back = this.short, e = new T.Euler().setFromQuaternion(this.view.cam.quaternion, 'YXZ'), low = clamp(.48 - e.x * .35); /* forearm enters naturally from bottom-left pointing forward, wrist straight */ return ({ p: V(-.21 + .03 * back + .02 * low, -.22 - .20 * back - .04 * low, -.40 + .07 * back - .03 * low).applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(e.x * (e.x < 0 ? .55 : 1), e.y, e.z, 'YXZ'))).add(this.view.cam.position).add(this.left.room), q: this.view.cam.quaternion.clone().multiply(r), give: { at: PALM, frame: this.view.cam.quaternion, turn: [8 + 12 * back, 6, 6] as [number, number, number] } }); }, { ahead: V(-.21, -.22, -.40) }); }

/** Where the flashlight is while nothing else wants his hands: along the barrel, or up in his left. */
  export function carryLamp(this: Father, dt: number) {
    this.short = chase(this.short, this.hunter.holds ? 1 : 1 - clamp((this.hunter.near - .55) / .2), 6, dt); const on = this.beam > .01, H = this.hunter, gun = H.weapon === 'shotgun'; H.arms.strap(on && gun && !this.inHand ? this.beam : null, () => model('flashlight').clone()); const t = this.torch; if (t) for (const m of t.glass) m.emissiveIntensity = m.userData.full * this.beam; H.lamped = !!t && !this.inHand && this.left.at(t.up); if (this.inHand) return;
    if (on && !gun && !this.lit && this.left.idle && !this.doing) { if (!t) { const l = this.torch = this.lamp(this.left), L = this.left, up = this.torchUp(); l.up = up; L.hold(l.o, 'bar', 'wrap', Q(0, 0, -56).multiply(Q(0, 180, 0)), V(-.014, .006, .010)); l.o.traverse((k: any) => { if (k.isMesh) k.castShadow = false; }); void this.left.go(up, 'bar', .35); } }
    else if (t && (!on || gun || this.lit || (this.doing && !this.left.at(t.up)))) { t.o.removeFromParent(); this.torch = null; if (this.left.at(t.up)) void this.left.home(.3); }
  }

/** The left of his chest, where a pocket flap would be: it turns with him and not with his eyes. */
  export function breast(this: Father): Spot { if (this.hunter.breast) return this.hunter.breast; const c = this.view.cam, y = new T.Euler().setFromQuaternion(c.quaternion, 'YXZ').y, q = Q(0, y / DEG, 0); return { p: V(-.115, -.335, -.045).applyQuaternion(q).add(c.position), q }; }

export function chestLamp(this: Father) {
    if (this.chest < 0) { if (this.cap?.hung) { this.cap.o.removeFromParent(); this.cap = null; } return; } if (!this.cap) { this.cap = { ...this.lamp(this.left, 'chestlamp'), hung: true }; this.view.world.add(this.cap.o); } const c = this.cap; for (const m of c.glass) m.emissiveIntensity = m.userData.full * Math.max(.002, this.chest); if (c.hung) { const b = this.breast(); c.o.position.copy(b.p); c.o.quaternion.copy(b.q); }
  }

export async function clip(this: Father, first: boolean, now: () => void) {
    if (this.lit) await this.show(null); if (this.doing) return; const n = ++this.n, H = this.hunter, L = this.left; this.clear(); this.drop(); this.doing = true; H.put = 1; if (H.weapon === 'shotgun') await this.each(() => H.away > .5 || n !== this.n); if (n !== this.n) return;
    const up = L.seen(.04, -.15, -.33, 24, 58, 40), on = (back = 0): Where => () => { const b = this.breast(), y = V(.80, .42, .36).normalize(), z = V(0, -.1, 1), x = y.clone().cross(z.addScaledVector(y, -z.dot(y)).normalize()), q = b.q.clone().multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))); return { p: V(0, .02, -.03 - back).applyQuaternion(b.q).add(b.p).sub(L.limb.mark('pinch').applyQuaternion(q)), q, give: { at: L.limb.mark('pinch'), frame: q, turn: [60, 60, 60] } }; };
    if (first) { const c: NonNullable<Father['cap']> = this.cap = { ...this.lamp(L, 'chestlamp'), hung: false }; L.hold(c.o, 'grab', 'wrap', Q(0, 200, -70)); this.hear('takeMetal', L, .5); await L.go(up, 'grab', .5, V(0, -.03, 0)); if (n !== this.n) { this.uncap(c); return; } L.shape('strike', .16); if (!await this.wait(.22, n)) { this.uncap(c); return; } this.hear('lighterOpen', L, .45); now(); L.shape('grab', .14); if (!await this.wait(.5, n)) { c.hung = true; this.view.world.attach(c.o); return; } await L.go(on(), 'grab', .46, V(-.02, 0, -.05)); this.view.world.attach(c.o); c.hung = true; this.hear('lighterShut', L, .3); if (n !== this.n) return; void this.wait(.05, n); L.shape('open', .12); }
    else { await L.go(on(), 'pinch', .36, V(-.03, 0, -.04)); if (n !== this.n) return; L.shape('strike', .1); this.hear('lighterOpen', L, .45); now(); if (!await this.wait(.14, n)) return; }
    void L.home(.36); if (!await this.wait(.12, n)) return; H.put = 0; this.doing = false;
  }

/** Interrupted before it hung there. */ export function uncap(this: Father, c: { o: T.Object3D }) { c.o.removeFromParent(); if (this.cap?.o === c.o) this.cap = null; }

export async function wake(this: Father, lying: T.Object3D | null, on: (blow: number) => void) {
    if (this.lighting) await this.lighting; const n = ++this.n, H = this.hunter, cam = this.view.cam; this.clear(); this.drop(); this.doing = true; H.put = 1; if (!await this.stow(n)) return; const glassTo = (o: T.Object3D) => V(1, 0, 0).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())), right = V(1, 0, 0).applyQuaternion(cam.quaternion);
    lying?.updateWorldMatrix(true, true); const flame = this.lit; const h = flame ? this.free : lying && glassTo(lying).dot(right) > 0 ? this.left : this.right, other = h === this.left ? this.right : this.left, t = this.torch = this.lamp(h); this.inHand = true; const end = () => { this.inHand = false; t.o.removeFromParent(); if (this.torch === t) this.torch = null; };
        h.limb.bend(BEND.grab); const m = h.limb.mark('wrap'); h.limb.bend(h.bent); const over = (p: T.Vector3, q: T.Quaternion, back = 0): Where => () => ({ p: p.clone().sub(m.clone().add(V(0, 0, back)).applyQuaternion(q)), q });
    if (lying) { const p = lying.getWorldPosition(V()), d = glassTo(lying), a = V(-d.z, 0, d.x); if (a.length() < .5) a.copy(H.ahead).setY(0).normalize(); /* it stands up: from the front */ if (a.dot(H.ahead) < 0) a.negate(); if (!await this.stoop(p, n, .82)) { end(); return; } const q = fist(d, a.addScaledVector(V(0, 1, 0), -.22), h.side); await h.go(over(p, q, .07), 'open', .5, V(0, .04, 0)); if (n !== this.n) { end(); return; } await h.go(over(p, q), 'grab', .22); if (n !== this.n) { end(); return; } lying.visible = false; this.hear('takeMetal', h, .6); }
    { h.limb.bend(BEND.grab); const s = h.limb.spot(); h.limb.bend(h.bent); this.view.world.add(t.o); t.o.quaternion.copy(s.q).multiply(h.side > 0 ? new T.Quaternion() : Q(0, 180, 0)); t.o.position.copy(m.clone().applyQuaternion(s.q).add(s.p)); t.o.updateMatrixWorld(true); h.limb.wrist.o.attach(t.o); }
    H.guide = null; const s = h.side, held: Where = () => { const q = cam.quaternion.clone().multiply(fist(V(-.84 * s, .12, -.48), V(-.30 * s, .50, -.62), s)); return { p: V(.105 * s, -.125, -.40).applyQuaternion(cam.quaternion).add(cam.position).sub(m.clone().applyQuaternion(q)), q }; }; H.holds = true; if (!lying) h.shape('grab', .01); await h.go(held, 'grab', .62, V(0, -.03, 0)); const stop = () => { H.holds = false; end(); }; if (n !== this.n) { stop(); return; }
    // one light at a time: the flame goes out, and for a moment there is none
    if (flame && this.lit === flame) { flame.want = 0; if (flame.kind === 'lighter') { this.hear('lighterShut', other, .6); await this.wait(.14, n, (k) => { flip(flame.o, 1 - ease(k)); }); } else { this.hear('candleOut', other, .5); await this.wait(.18, n); } if (n !== this.n) { stop(); return; } await other.home(.4); if (this.lit === flame) this.douse(); if (n !== this.n || !await this.wait(.25, n)) { stop(); return; } }
    // the flat of the other hand, twice
    let jolt = 0; h.keep(() => { const w = held(); w.p.add(V(.022 * s * jolt, -.012 * jolt, 0).applyQuaternion(cam.quaternion)); return w; }); void this.each((dt) => { jolt *= Math.exp(-13 * dt); return n !== this.n || !this.inHand; });
    const tip = V(-.165 * s, .025, -.10), slap = (away: number): Where => { const w = other.seen(0, 0, 0, 34, 6, 38), c = other.limb.mark('palm').clone(); return () => { const q = w().q, p = V(.105 * s, -.125, -.40).add(tip).add(V(-away * s, .01, .02)).applyQuaternion(cam.quaternion).add(cam.position); return { p: p.sub(c.clone().applyQuaternion(q)), q }; }; }, near = slap(0), far = slap(.13); await other.go(far, 'flat', .4); for (let i = 1; i < 3; i++) { if (n !== this.n) { stop(); return; } await other.go(near, 'flat', i === 1 ? .12 : .09); if (n !== this.n) { stop(); return; } jolt = i === 1 ? .8 : 1.2; on(i); await other.go(far, 'open', .24); if (!await this.wait(i === 1 ? .32 : .1, n)) { stop(); return; } }
    void other.home(.4); if (!await this.wait(.7, n)) { stop(); return; } await h.home(.42); stop(); if (n !== this.n) return; H.put = 0; this.doing = false; await this.draw(n);
  }

export async function spill(this: Father, floor: number, landed: (at: T.Vector3) => void) {
    if (this.lit?.kind !== 'lighter') await this.show('lighter'); if (this.lit?.kind !== 'lighter') return; const n = ++this.n, H = this.hunter, l = this.lit, h = l.hand; this.doing = true; H.put = 1; await h.go(h.seen(.03, -.10, -.50, 22, 66, 26), 'stick', .7); if (!await this.wait(.55, n)) return; h.shape('open', .16); if (!await this.wait(.07, n)) return;
    this.view.world.attach(l.o); this.loose = true; const v = this.hunter.vel.clone().add(V(0, 0, -.5).applyQuaternion(this.view.cam.quaternion)), spin = V(1.5, .6, 2.2); let bounced = 0; void this.wait(.5, n).then((on) => { if (on) void h.home(.5); }); await this.each((dt) => { if (this.lit !== l) return true; v.y -= 9.81 * dt; l.o.position.addScaledVector(v, dt); l.o.rotation.x += spin.x * dt; l.o.rotation.z += spin.z * dt; if (l.o.position.y < floor + .012) { l.o.position.y = floor + .012; this.hunter.play('lighterShut', l.o.position, .7); if (++bounced > 1) return true; v.y = Math.abs(v.y) * .22; v.x *= .4; v.z *= .4; spin.multiplyScalar(.4); } return false; });
    if (this.lit !== l) return; landed(l.o.position.clone()); if (n !== this.n) return; await this.each(() => h.idle || n !== this.n); if (n !== this.n) return; H.put = 0; this.doing = false;
  }

export function douse(this: Father) { this.loose = false; this.stood = null; const l = this.lit; if (!l) return; l.o.removeFromParent(); l.flame.removeFromParent(); this.lit = null; }

export function lantern(this: Father) { const o = new T.Group(), m = this.tin!.clone(), box = new T.Box3().setFromObject(m), c = box.getCenter(V()), H = this.hang; H.tall = box.max.y - box.min.y; H.warm = []; H.fresh = true; H.x = H.z = H.vx = H.vz = 0; m.position.sub(V(c.x, box.max.y, c.z)); m.traverse((k: any) => { if (!k.isMesh) return; k.castShadow = false; k.receiveShadow = true; k.frustumCulled = false; const w = k.material = k.material.clone(); if (w.transparent) k.renderOrder = 2; w.emissive = new T.Color(0xff8a35); w.emissiveMap = w.map; w.emissiveIntensity = 0; H.warm.push(w); }); o.add(m); this.view.world.add(o); return o; }

/** His fist over the wire, thumb to the middle, seen from his eyes; it goes up and down with them only by half, and the lamp never drags on the floor. */
  export function hangs(this: Father, h: Hand, x: number, y: number, z: number, low = 0): Where { const was = h.bent; h.limb.bend(BEND.bar); const mark = h.limb.mark('wrap'); h.limb.bend(was); return Object.assign(() => { const c = this.view.cam, e = new T.Euler().setFromQuaternion(c.quaternion, 'YXZ'), q = new T.Quaternion().setFromEuler(new T.Euler(e.x * .5, e.y, 0, 'YXZ')), f = fist(V(-h.side, 0, .12).applyQuaternion(q), V(0, .30, -1).applyQuaternion(q), h.side), g = V(h.side * x, y - low * this.easy, z).applyQuaternion(q).add(c.position).add(h.room); g.y = Math.max(g.y, this.hunter.rise + this.hang.tall + .012); return { p: g.sub(mark.clone().applyQuaternion(f)), q: f, give: { at: mark, frame: f, turn: [30, 24, 16] as [number, number, number] } }; }, { ahead: V(h.side * x, y, z) }); }

export function makeCarried1(this: Father): (h: Hand) => Where {
  return (h: Hand) => this.hangs(h, .245, -.045, -.50, .05);
}

export function dangle(this: Father, l: NonNullable<Father['lit']>, dt: number) {
    const H = this.hang, g = l.hand.limb.spot(), p = l.hand.limb.mark('wrap').applyQuaternion(g.q).add(g.p), y = new T.Euler().setFromQuaternion(this.view.cam.quaternion, 'YXZ').y; if (H.fresh || p.distanceTo(H.was) > .5) { H.was.copy(p); H.v.set(0, 0, 0); H.yaw = y; H.fresh = false; }
    const v = p.clone().sub(H.was).divideScalar(Math.max(dt, .004)), a = v.clone().sub(H.v).divideScalar(Math.max(dt, .004)).clampLength(0, 9); H.v.lerp(v, 1 - Math.exp(-30 * dt)); H.was.copy(p); const n = Math.ceil(dt / .008), s = dt / n; for (let i = 0; i < n; i++) { H.vx += (-H.x * 44 - H.vx * 2.6 - a.x * 1.5) * s; H.vz += (-H.z * 44 - H.vz * 2.6 - a.z * 1.5) * s; H.x = clamp(H.x + H.vx * s, -.55, .55); H.z = clamp(H.z + H.vz * s, -.55, .55); } let d = y - H.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); H.yaw += d * (1 - Math.exp(-6 * dt));
    l.o.position.copy(p); l.o.quaternion.setFromEuler(new T.Euler(-H.z, 0, H.x)).multiply(Q(0, H.yaw / DEG, 0)); for (const m of H.warm) m.emissiveIntensity = l.on * (m.transparent ? 2.2 : .14) * (1 + .05 * Math.sin(this.burn * 9));
  }

/** Standing on something: where his fist is when its foot is here. */ export function stands(this: Father, h: Hand, at: T.Vector3, over = 0): Where { const was = h.bent; h.limb.bend(BEND.bar); const mark = h.limb.mark('wrap'); h.limb.bend(was); return () => { const y = new T.Euler().setFromQuaternion(this.view.cam.quaternion, 'YXZ').y, q = Q(0, y / DEG, 0), f = fist(V(-h.side, 0, .12).applyQuaternion(q), V(0, .30, -1).applyQuaternion(q), h.side); return { p: at.clone().add(V(0, this.hang.tall + over, 0)).sub(mark.clone().applyQuaternion(f)), q: f, give: { at: mark, frame: f, turn: [30, 24, 16] } }; }; }

export async function fetchLamp(this: Father) { this.tin ??= (await this.load('props/Lantern_01.glb')).scene; }

/** By his hip, where the unlit lamp hangs. */ export function makeSide1(this: Father): (h: Hand) => Where {
  return (h: Hand) => h.seen(.30, -.64, .04, 12, 60);
}

export async function fetchFlames(this: Father) {
    const z = this.zip ? null : await this.load('props/vintage_lighter.glb');
    if (z && !this.zip) { const f = z.scene.clone(), g = new T.Group(), lid = new T.Group(), top = f.getObjectByName('vintage_lighter_hinge')!, shut = Q(0, 0, -132); lid.name = 'lid'; lid.position.set(-.0198, .0065, 0); top.position.sub(lid.position).applyQuaternion(shut); top.quaternion.premultiply(shut); lid.add(top); g.add(f, lid); g.traverse((k: any) => { if (k.isMesh) { k.frustumCulled = false; k.castShadow = false; } }); litAll(g); this.zip = g; }
  }

export function take(this: Father, kind: Flame['kind'], hand: Hand) { if (kind === 'lamp') { const f = flame(); this.view.world.add(f); const o = this.lantern(); return { kind, hand, o, flame: f, wick: V(0, -this.hang.tall + .088, 0), on: 0, want: 0, at: V() }; } const o = (kind === 'lighter' ? this.zip! : model(kind)).clone(), f = flame(); this.view.world.add(f); if (kind === 'lighter') hand.hold(o, 'stick', 'wrap', Q(0, hand.side * 90, 0).premultiply(Q(0, 0, -90 * hand.side)), V(hand.side * .018, 0, -.002)); else hand.hold(o, 'key', 'pinch'); return { kind, hand, o, flame: f, wick: kind === 'lighter' ? V(-.0015, .021, 0) : WICK.clone(), on: 0, want: 0, at: V() }; }

/** Lid back with the thumb, a turn of the wheel, and a flame, the second time if not the first. */
  export async function flick(this: Father, l: NonNullable<Father['lit']>, n: number) {
    const h = l.hand, turn = async (s: number, f: (k: number) => void = () => {}) => { let t = 0; await this.each((dt) => { t += dt; f(clamp(t / s)); return t >= s || n !== this.n; }); return n === this.n; };
    this.hear('lighterOpen', h, .6); h.shape('grab', .1); if (!await turn(.13, (k) => flip(l.o, ease(k))) || !await turn(.1)) return false;
    for (let i = Math.random() < .35 ? 0 : 1; i < 2; i++) { h.shape('strike', .1); if (!await turn(.11)) return false; this.hear('lighterStrike', h, .6); h.shape('stick', .07); if (i === 0 && !await turn(.26)) return false; } l.want = 1; return turn(.18);
  }

/** The burning lighter goes from his right hand into his left, which has the other one free for something else. */
  export async function other(this: Father, n: number) {
    const l = this.lit!, R = this.right, L = this.left; await Promise.all([R.go(R.seen(.075, -.155, -.40, 26, 72, 20), 'stick', .36), L.go(L.seen(.085, -.215, -.375, 40, 78, 24), 'open', .40)]); if (n !== this.n || this.lit !== l) return false;
    /* the left takes it low down while the right still has it; only then does the right let go, and it settles in its new grip on the way out */ await L.go(L.seen(.042, -.190, -.390, 34, 74, 26), 'stick', .16); if (n !== this.n || this.lit !== l) return false; l.o.updateWorldMatrix(true, false); const w = l.o.matrixWorld.clone();
    const m = this.lit = this.take('lighter', L); m.on = m.want = l.want; flip(m.o, 1); l.o.removeFromParent(); l.flame.removeFromParent(); const p1 = m.o.position.clone(), q1 = m.o.quaternion.clone(), p0 = V(), q0 = new T.Quaternion(); m.o.parent!.updateWorldMatrix(true, false); m.o.parent!.matrixWorld.clone().invert().multiply(w).decompose(p0, q0, V()); let t = 0; const settle = (dt: number) => { t += dt; const k = ease(clamp((t - .06) / .34)); m.o.position.lerpVectors(p0, p1, k); m.o.quaternion.slerpQuaternions(q0, q1, k); return t >= .40 || this.lit !== m; }; settle(0); void this.each(settle);
    R.shape('open', .12); if (!await this.wait(.1, n)) return false; void R.go(R.seen(.19, -.21, -.38, 16, 60, 14), 'loose', .4); if (!await this.wait(.08, n)) return false; void L.go(L.seen(.15, -.17, -.40, 26, 72, 30), 'stick', .4); return n === this.n;
  }

export async function show(this: Father, kind: Flame['kind'] | null) { const p = this.lighting = this.shown(kind); try { await p; } finally { if (this.lighting === p) this.lighting = null; } }

export async function shown(this: Father, kind: Flame['kind'] | null) {
    const was = this.lit; if ((was?.kind ?? null) === kind) return; const n = ++this.n, H = this.hunter; this.spare = null; this.clear(); this.drop(); this.doing = true; H.put = 1; H.guide = null; H.close = false; const still = () => n === this.n;
    if (kind === 'lamp') await this.fetchLamp(); if (kind) { await this.fetchFlames(); if (!still()) return; }
    if (was && this.stood && !await this.takeLighter(n)) return;
    if (was?.kind === 'lamp') { /* up to his mouth, one breath, and back to his hip */ const L = was.hand; void L.go(this.hangs(L, .05, .075, -.33), 'bar', .34); if (!await this.wait(.40, n)) return; this.hear('candleOut', L, .7); if (!await this.wait(.09, n)) return; was.want = 0; if (!await this.wait(.22, n)) return; await L.go(this.side1(L), 'bar', .42); if (!still()) return; this.douse(); void L.home(.35); }
    else if (was) { was.want = 0; if (was.kind === 'lighter') { this.hear('lighterShut', was.hand, .6); let t = 0; await this.each((dt) => { t += dt; flip(was.o, 1 - ease(clamp(t / .09))); return t > .14; }); } else { this.hear('candleOut', was.hand, .5); let t = 0; await this.each((dt) => (t += dt) > .18); } if (!still()) return; await was.hand.home(.4); if (!still()) return; if (this.lit === was) this.douse(); }
    if (!kind) { H.put = 0; this.doing = false; return; } if (H.armed) await this.each(() => H.away > .55 || !still()); if (!still()) return; if (H.weapon === 'shotgun') H.sling(); /* it takes both hands, and one now holds a flame */
    const R = this.gun && kind === 'lighter' ? this.left : this.right, L = this.left; if (kind !== 'lighter' && !await this.stow(n)) return; const up = R.seen(.13, -.17, -.40, 26, 72, 30); if (kind === 'lighter') { const l = this.lit = this.take('lighter', R); l.o.traverse((k: any) => { if (k.isMesh) { k.castShadow = false; k.frustumCulled = false; } }); await R.go(up, 'stick', .46); if (!still() || !await this.flick(l, n)) return; }
    else {
      if (kind === 'lamp') { await L.go(this.side1(L), 'bar', .28); if (!still()) return; }
      const lamp = kind === 'lamp', c = this.lit = this.take(kind, L), l = this.take('lighter', R); this.using.push(l.o, l.flame); H.tending = true; if (lamp) void L.go(this.hangs(L, .09, .045, -.42), 'bar', .5); else void L.go(L.seen(.21, -.20, -.38, 24, 56, 34), 'key', .5); await R.go(R.seen(.1, -.15, -.36, 26, 72, 34), 'stick', .5); this.spare = l; if (!still() || !await this.flick(l, n)) return;
      const q = up; await R.go(() => { const s = q(), f = l.wick.clone().applyMatrix4(l.o.matrixWorld).sub(R.now.p), w = c.at.clone(); if (lamp) w.add(V(.040, .012, .012).applyQuaternion(this.view.cam.quaternion)); return { p: w.sub(f).add(V(.006, -.004, .004).applyQuaternion(this.view.cam.quaternion)), q: s.q }; }, 'stick', .42); if (!still()) return; let t = 0; await this.each((dt) => { t += dt; if (t > .3) c.want = 1; return t > .7 || !still(); }); if (!still()) return; l.want = 0; this.hear('lighterShut', R, .5); t = 0; await this.each((dt) => { t += dt; flip(l.o, 1 - ease(clamp(t / .1))); return t > .1; }); if (!still()) return; H.tending = false; if (lamp) void L.go(this.carried1(L), 'bar', .6); await R.home(.4); if (!still()) return; this.spare = null; this.clear(); if (!await this.draw(n)) return;
    }
    this.doing = false;
  }

/** Flames stand up whatever the hand does, lean back when he moves, and shiver. */
  export function flames(this: Father, dt: number) {
    this.burn += dt; for (const l of [this.lit, this.spare]) { if (!l) continue; if (l.kind === 'lamp') this.dangle(l, dt); if (l.kind === 'candle') { /* he keeps it level */ const q = l.hand.limb.wrist.o.getWorldQuaternion(new T.Quaternion()).invert(), y = new T.Euler().setFromQuaternion(this.view.cam.quaternion, 'YXZ').y; l.o.quaternion.copy(q.multiply(new T.Quaternion().setFromEuler(new T.Euler(0, y + l.hand.side * 2.3, 0)))); } l.o.updateWorldMatrix(true, false); l.at.copy(l.wick).applyMatrix4(l.o.matrixWorld); const goal = l.kind === 'candle' ? l.want * (1 - .5 * this.gust * (.7 + .3 * Math.sin(this.burn * 23))) : l.want; l.on += clamp(goal - l.on, -dt * 9, dt * (l.kind === 'candle' ? 2.2 : 7)); const f = l.flame, v = this.hunter.vel, big = l.kind === 'candle' ? 1 : l.kind === 'lamp' ? .85 : 1.15; f.visible = l.on > .02; f.position.copy(l.at); f.scale.set(big, big * l.on, big); (f.material as any).uniforms.t.value = this.burn; (f.material as any).uniforms.lean.value.set(-v.x, -v.z).multiplyScalar(.0045 * (l.kind === 'lamp' ? .12 : l.kind === 'candle' && this.guard ? .35 : 1)); }
  }
