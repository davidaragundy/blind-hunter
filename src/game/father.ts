/** His hands at work: whatever he touches, a hand goes there, takes hold, moves with it and lets go. They live in the world, so a door frame can hide them and the light falls on them. */
import * as T from 'three'; import { clone } from 'three/addons/utils/SkeletonUtils.js'; import type { View } from '../engine/view'; import type { Hunter } from './hunter'; import type { Act, Flame, Grip, Hands } from './hands'; import { BEND, Limb, mixBend, type Bend, type Side, type Spot } from './limbs'; import { GRIP, MUZZLE, Revolver } from './revolver'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'; import { worn } from './skin'; import { flip, model, strip } from './items'; import { clamp, DEG, ease } from '../engine/maths';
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
let puff: T.Texture | null = null; /** A soft round smudge. */ const haze = () => { if (puff) return puff; const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return puff = new T.CanvasTexture(c); };
/** A small flame, 3 cm tall, standing on its wick: always seen from the front, blue at the root, bright in the middle. */
const flame = () => { const m = new T.Mesh(new T.PlaneGeometry(.022, .040, 1, 12).translate(0, .017, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, lean: { value: new T.Vector2() } },
  vertexShader: 'uniform float t; uniform vec2 lean; varying vec2 v; void main() { v = uv; vec3 o = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, s = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.), r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); float h = uv.y * uv.y; vec3 p = o + r * position.x * s.x + vec3(0., position.y * s.y * (1. + .07 * sin(t * 13.) * sin(t * 5.1)), 0.); p.xz += lean * h + h * .0016 * vec2(sin(t * 9. + uv.y * 4.), cos(t * 7.3 + uv.y * 3.)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
  fragmentShader: 'varying vec2 v; void main() { float y = (v.y - .07) / .86, x = (v.x - .5) * 2.; float w = .36 * pow(max(y, 0.), .42) * pow(max(1. - y, 0.), .62) * 1.75; float d = w > 0. ? abs(x) / w : 9.; float body = smoothstep(1.05, .35, d) * step(0., y) * step(y, 1.); vec3 hot = mix(vec3(1., .42, .09), vec3(1., .80, .42), smoothstep(.9, .1, d)); hot = mix(vec3(.10, .22, .9) * .5, hot, smoothstep(.02, .30, y)); float dark = 1. - .55 * smoothstep(.5, 0., d) * smoothstep(.34, .12, y); float glow = exp(-dot(vec2(x * 1.3, (y - .42) * 1.7), vec2(x * 1.3, (y - .42) * 1.7)) * 3.2) * .05; gl_FragColor = vec4(hot * (body * dark * 5.5 + glow), 1.); }' })); m.frustumCulled = false; m.renderOrder = 5; return m; };
/** From a to b by k, then to c by l. */ const lerp3 = (a: number, b: number, c: number, k: number, l: number) => { const m = a + (b - a) * k; return m + (c - m) * l; };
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
  /** From here on it goes along with this, without a journey. */ keep(to: Where) { this.b = to; this.k = 1; }
  /** Puts a thing in this hand: where on the hand, seen from the wrist, and turned how. up: its top points to the thumb. */
  hold(o: T.Object3D, bend: string, mark: Parameters<Limb['mark']>[0], turn = Q(0, 0, -90 * this.side), off = V()) { const was = this.bent; this.limb.bend(BEND[bend]); const m = this.limb.mark(mark).add(off), s = this.limb.spot(); this.limb.bend(was); this.view.world.add(o); o.position.copy(m.applyQuaternion(s.q).add(s.p)); o.quaternion.copy(s.q).multiply(turn); o.updateMatrixWorld(true); o.traverse((k: any) => { k.castShadow = k.isMesh; }); this.limb.wrist.o.attach(o); return o; }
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
  root: T.Object3D; left: Hand; right: Hand; private at = V(); private pulse: { f: (dt: number) => boolean; done: () => void }[] = []; private n = 0; private doing = false; private carried: T.Object3D | null = null; private using: T.Object3D[] = []; private undo: (() => void) | null = null;
  constructor(g: any, private view: View, private hunter: Hunter, /** What he is treating himself with, until something stops him. */ private treating: () => string, private load: (file: string) => Promise<GLTF>, /** A round leaves the barrel. */ private bang: () => void) {
    const s = this.root = clone(g.scene); const drop: T.Object3D[] = []; s.traverse((o: any) => { if (o.isMesh && !/_(L|R)$/.test(o.name)) drop.push(o); }); for (const o of drop) o.removeFromParent(); s.position.set(0, 0, 0); s.rotation.set(0, 0, 0); s.traverse((o: any) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; } }); s.updateMatrixWorld(true);
    this.left = new Hand(s, -1, view); this.right = new Hand(s, 1, view); view.world.add(s);
  }
  get busy() { return this.doing; }
  /** The free hand, the one that acts. */ get free() { return this.lit ? (this.lit.hand === this.left ? this.right : this.left) : this.hunter.armed ? this.left : this.right; }
  reset() { this.douse(); this.gun?.root.removeFromParent(); this.gun = null; this.pulling = -1; this.shiver = this.look = 0; this.undo?.(); this.undo = null; worn.Wrap.value = worn.Strip.value = 0; this.clear(); this.n++; this.doing = false; this.pulse = []; this.left.stop(); this.right.stop(); this.drop(); this.hunter.put = 0; this.hunter.tending = false; this.hunter.guide = null; }
  private drop() { this.carried?.removeFromParent(); this.carried = null; }
  /** Runs every frame until it says true. */ private each(f: (dt: number) => boolean) { return new Promise<void>((done) => { this.pulse.push({ f, done }); }); }
  async act(a: Act) {
    const n = ++this.n, h = this.free; this.drop(); const H = this.hunter, how = HOW[a.grip]; this.doing = true; H.put = 1; const spot = () => { a.at.updateWorldMatrix(true, false); return this.at.setFromMatrixPosition(a.at.matrixWorld).clone(); }; H.guide = spot();
    const busy = h === this.right && !!this.gun; if (busy && !await this.stow(n)) return; if (H.armed) await this.each(() => H.away > .55); if (n !== this.n) return; const far = () => H.eye.distanceTo(spot()); let late = 0; await this.each((dt) => { late += dt; H.guide = spot(); return far() < 1.0 || late > .9; }); if (n !== this.n) return;
    await h.go(h.on(a.at, a.grip, 1), how.ready ?? 'open', clamp(.26 + far() * .24, .36, .52), V(.02 * h.side, .035, 0)); if (n !== this.n) return; h.go(h.on(a.at, a.grip), a.grip, .16); await this.each(() => h.near); if (n !== this.n) return;
    let taken: T.Object3D | null = null; if (a.carry) { a.carry.updateWorldMatrix(true, true); taken = double(a.carry); a.carry.matrixWorld.decompose(taken.position, taken.quaternion, taken.scale); taken.traverse((o) => { o.visible = true; }); } a.held?.(); if (taken) { this.drop(); this.carried = taken; this.view.world.add(taken); this.view.world.updateMatrixWorld(); h.limb.wrist.o.attach(taken); }
    let t = 0, off = false; const end = Math.max(a.seconds, .01); await this.each((dt) => { t += dt; a.move(clamp(t / end)); const p = spot(); if (!off) H.guide = taken ? null : p; const away = p.distanceTo(H.eye) > 1.12 || p.clone().sub(H.eye).normalize().dot(H.ahead) < .25; if (!off && !taken && away && t < end) { off = true; H.guide = null; void h.home(.5); } return t >= end; }); if (n !== this.n) return;
    H.guide = null; this.doing = false; /* free for the next thing while the hand comes back */ if (!off) { if (!taken) { h.shape('open', .12); } await h.home(taken ? .5 : .42); } else await this.each(() => h.idle); if (n !== this.n) return; this.drop(); H.put = this.lit ? 1 : 0; this.doing = false; if (busy) await this.draw(n);
  }
  /** Something heard from where a hand is. */ private hear(n: string, h: Hand, v = .7) { this.hunter.play(n, h.now.p, v); }
  private clear() { for (const o of this.using) o.removeFromParent(); this.using = []; }
  /** Seconds that pass, told as they go from 0 to 1. False once something stopped him. */
  private async over(seconds: number, f: (k: number) => void = () => {}) { let t = 0, on = true; const n = this.n; await this.each((dt) => { t += dt; if (n !== this.n || !this.treating()) { on = false; return true; } f(clamp(t / seconds)); return t >= seconds; }); return on; }
  async treat(id: string) {
    const n = ++this.n, H = this.hunter; this.drop(); this.doing = true; H.put = 1; const lit = this.light?.kind; if (!await this.stow(n)) return; if (lit) { await this.show(null); if (n !== this.n - 1) return; this.n = n; this.doing = true; H.put = 1; } H.tending = true; const before = [worn.Wrap.value, worn.Strip.value]; this.undo = () => { [worn.Wrap.value, worn.Strip.value] = before; }; const way = { bandage: () => this.gauze(), bandaid: () => this.plaster(), pills: () => this.pills(), spray: () => this.mist() }[id]; if (H.armed) await this.over(.2);
    const done = way ? await way() : false; if (n !== this.n) return; H.tending = false; if (!done) this.undo?.(); this.undo = null; void this.away(n, lit);
  }
  /** Both hands down, and back to what he held before. */
  private async away(n: number, lit?: Flame['kind']) {
    const H = this.hunter; await Promise.all([this.left, this.right].map((h) => h.idle ? null : h.home(.38))); if (n !== this.n) return; this.clear(); H.put = 0; if (!await this.draw(n)) return; this.doing = false; if (lit) await this.show(lit);
  }
  /** Round and round the left palm, then the end tucked in and the hand closed on it. */
  private async gauze() {
    const L = this.left, R = this.right, roll = R.hold(model('bandage'), 'grab', 'wrap'); this.using.push(roll); let a = 0; const palm = L.seen(.13, -.13, -.33, 12, -28, 62); worn.Wrap.value = 0;
    const cloth = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 1), (roll.children[0] as any).material); this.using.push(cloth); this.view.world.add(cloth); cloth.visible = false; cloth.frustumCulled = false;
    /** Where the roll is as it goes round: a turn is a loop about the hand, further out under it than over it. */
    const at = (): Spot => { const s = L.now, c = Math.cos(a), k = Math.sin(a), y = .02 + .05 * worn.Wrap.value, p = V(c * .085, y, k * .075).applyQuaternion(s.q).add(s.p), q = R.seen(0, 0, 0, 26, 30, 50)().q, m = R.limb.mark('wrap'); return { p: p.sub(m.applyQuaternion(q)), q }; };
    void L.go(palm, 'open', .42); void R.go(at, 'grab', .46); if (!await this.over(.5)) return false; R.keep(at); cloth.visible = true; this.hear('bandage', L);
    if (!await this.over(2.4, (k) => { const t = k + .02 * Math.sin(k * 8 * Math.PI); a = t * 4 * 2 * Math.PI; worn.Wrap.value = clamp(k); this.ribbon(cloth, a, roll); })) return false; cloth.visible = false; roll.visible = false;
    void R.go(() => { const s = L.now, q = R.seen(0, 0, 0, 6, 14, 52)().q; return { p: V(0, .05, -.02).applyQuaternion(s.q).add(s.p).sub(R.limb.mark('pinch').applyQuaternion(q)), q }; }, 'pinch', .22); if (!await this.over(.36)) return false; void R.home(.36); L.shape('fist', .3); if (!await this.over(.34)) return false; L.shape('loose', .25); return this.over(.12);
  }
  /** The loose stretch of gauze between the hand and the roll. */
  private ribbon(m: T.Mesh, a: number, roll: T.Object3D) { const s = this.left.now, w = .03, y = .02 + .05 * worn.Wrap.value, from = V(Math.cos(a - .9) * .042, y, Math.sin(a - .9) * .02).applyQuaternion(s.q).add(s.p), to = roll.getWorldPosition(V()), u = V(0, w, 0).applyQuaternion(s.q), r = V(0, w, 0).applyQuaternion(roll.getWorldQuaternion(new T.Quaternion())); if (r.dot(u) < 0) r.negate(); const p = m.geometry.getAttribute('position'); [from.clone().add(u), to.clone().add(r), from.clone().sub(u), to.clone().sub(r)].forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z)); p.needsUpdate = true; m.geometry.computeVertexNormals(); }
  /** A strip pressed on the inside of the forearm and smoothed down with the thumb. */
  private async plaster() {
    const L = this.left, R = this.right, s = strip(); R.hold(s, 'pinch', 'pinch', Q(0, 0, 0)); this.using.push(s); let x = 0; worn.Strip.value = 0; void L.go(L.seen(.04, -.10, -.38, 26, 74, 52), 'loose', .42);
    const at = (): Spot => { const o = L.now, q = R.seen(0, 0, 0, 8, 6, 56)().q; return { p: V(-.03, -.09 , .01 + .03 * x).applyQuaternion(o.q).add(o.p).sub(R.limb.mark('pinch').applyQuaternion(q)), q }; };
    void R.go(R.seen(.12, -.10, -.30, -10, 10, 30), 'pinch', .5); if (!await this.over(.7)) return false; void R.go(at, 'pinch', .4); if (!await this.over(.42)) return false; R.keep(at); s.visible = false; this.hear('takePaper', R, .4); if (!await this.over(.3, (k) => { worn.Strip.value = k; x = k; }) || !await this.over(.22, (k) => { x = 1 - k; }) ) return false; void R.home(.32); return this.over(.55);
  }
  /** Cap off, bottle to his mouth, head back. */
  private async pills() {
    const L = this.left, R = this.right, b = model('pills').clone(); L.hold(b, 'grab', 'wrap', undefined, V(L.side * .024, 0, 0)); this.using.push(b); const cap = [b.children[3], b.children[4]]; void L.go(L.seen(.07, -.16, -.34, 24, 74, 34), 'grab', .42);
    const at = (): Spot => { const o = L.now, q = R.seen(0, 0, 0, 16, 0, 55)().q; return { p: V(L.side * .062, 0, 0).applyQuaternion(o.q).add(o.p).add(L.limb.mark('wrap').applyQuaternion(o.q)).sub(R.limb.mark('pads').applyQuaternion(q)), q }; };
    void R.go(at, 'knob', .46); if (!await this.over(.52)) return false; R.keep(at); this.hear('pills', L); if (!await this.over(.34, (k) => { for (const c of cap) c.rotation.y = -k * 2.2; })) return false; for (const c of cap) R.limb.wrist.o.attach(c); this.using.push(...cap); void R.go(R.seen(.2, -.22, -.3, 0, 20, 20), 'knob', .3);
    void L.go(L.seen(-.02, -.10, -.13, 60, 60, 40), 'grab', .42); if (!await this.over(.46) || !await this.over(.3)) return false; void L.go(L.seen(.1, -.3, -.3, 6, 70, 20), 'grab', .36); return this.over(.4);
  }
  /** A cold cloud along the forearm. */
  private async mist() {
    const L = this.left, R = this.right, c = R.hold(model('spray').clone(), 'grab', 'wrap'); this.using.push(c); let x = 0; void L.go(L.seen(.07, -.13, -.38, 22, 70, 50), 'loose', .42); const at = R.seen(.19, -.05, -.34, 26, 66, 40); void R.go(() => { const s = at(); s.p.add(V(-.06 * x, 0, 0).applyQuaternion(this.view.cam.quaternion)); return s; }, 'grab', .46);
    if (!await this.over(.62)) return false; const cloud = Array.from({ length: 18 }, () => { const m = new T.Sprite(new T.SpriteMaterial({ map: haze(), transparent: true, depthWrite: false, opacity: 0, color: 0x8d8c88 })); this.using.push(m); this.view.world.add(m); return m; }); this.hear('spray', R);
    return await this.over(1.7, (k) => { x = Math.sin(k * Math.PI * 3) * .5 + .5; const out = c.localToWorld(V(0, .078, .01)), way = L.now.p.clone().add(V(0, -.015, 0).applyQuaternion(L.now.q)).sub(out); cloud.forEach((m, i) => { const t = (k * 4.2 + i / 18) % 1, on = clamp(k * 20) * clamp((1 - k) * 9); m.position.copy(out).addScaledVector(way, t); m.scale.setScalar(.014 + .085 * t); m.material.opacity = on * .34 * (1 - t) ** 1.3; }); }) && this.over(.3);
  }
  /** The revolver in his right hand. */ private gun: Revolver | null = null; private pulling = -1; private up = 0; private two = 0;
  /** The gun as it sits in the hand: pointing along the fingers, its top towards the thumb. */ private static SEAT = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0, 1, 0), V(1, 0, 0), V(0, 0, -1))).multiply(new T.Quaternion().setFromEuler(new T.Euler(-5.8 * DEG, 10.4 * DEG, -1.5 * DEG, 'YZX')));
  get held() { return this.gun ? this.gun.world(GRIP) : null; }
  /** Where the hand is for the gun to be there, seen from his eyes. */
  private point: Where = () => {
    const c = this.view.cam, H = this.hunter, g = this.gun!, a = ease(H.aimT), sw = Math.sin(this.time * 1.3) * .0022 + Math.sin(this.time * 2.9) * .0009, open = ease(this.look), k = g.lift, w = clamp(1 - H.level.phys.sweep(H.eye, H.ahead, .04, .7) / .7) * (1 - open);
    const p = V(lerp3(Math.min(.115, .145 * c.aspect), 0, .03, a, open) + sw * .7, lerp3(-.135, -.0265, -.07, a, open) + sw - .012 * a * k, lerp3(-.36, -.43, -.25, a, open) + .035 * k + .16 * w), e = new T.Euler((lerp3(2, 0, 16, a, open) + 13 * k + 34 * w) * DEG, lerp3(5, 0, -12, a, open) * DEG, lerp3(-4, 0, -80, a, open) * DEG, 'YXZ'); if (this.shiver) { const s = this.shiver * .004; p.add(V(Math.sin(this.time * 37) * s, Math.sin(this.time * 43 + 1) * s, 0)); }
    const q = c.quaternion.clone().multiply(new T.Quaternion().setFromEuler(e)).multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2)), at = p.applyQuaternion(c.quaternion).add(c.position), hand = q.clone().multiply(Father.SEAT.clone().invert()); return { p: at.sub(this.seat.clone().applyQuaternion(hand)), q: hand };
  }; private seat = V(); private look = 0; private shiver = 0; private time = 0;
  /** The other hand under the first, when he aims. */
  private under: Where = () => { const s = this.right.now; return { p: V(-.0287, .0227, .0897).applyQuaternion(s.q).add(s.p), q: s.q.clone().multiply(new T.Quaternion(.0578, .9864, -.0185, .1529).normalize()) }; };
  private async wait(s: number, n: number, f: (k: number) => void = () => {}) { let t = 0; await this.each((dt) => { t += dt; f(clamp(t / s)); return t >= s || n !== this.n; }); return n === this.n; }
  /** The revolver goes under his belt while he needs that hand, and comes back. */ private async stow(n: number) { if (!this.gun) return true; await this.right.home(.35); if (n !== this.n) return false; this.gun.root.visible = false; return true; }
  private async draw(n: number) { if (!this.gun) return true; this.gun.root.visible = true; await this.right.go(this.point, 'pistol', .4); if (n !== this.n) return false; this.right.keep(this.point); return true; }
  /** Puts it in the hand, out of sight. */
  private async grip() { const g = new Revolver(await this.load('revolver.glb')), R = this.right; R.limb.bend(BEND.pistol); this.seat.set(.009, .1078, .0338).sub(GRIP.clone().applyQuaternion(Father.SEAT)); const s = R.limb.spot(); this.view.world.add(g.root); g.root.position.copy(this.seat).applyQuaternion(s.q).add(s.p); g.root.quaternion.copy(s.q).multiply(Father.SEAT); g.root.updateMatrixWorld(true); R.limb.wrist.o.attach(g.root); g.fill(this.hunter.rounds); return this.gun = g; }
  async arm(what: 'none' | 'revolver' | 'shotgun', { rounds = this.hunter.rounds, look = false } = {}) {
    const n = ++this.n, H = this.hunter, R = this.right, L = this.left; this.doing = true; if (this.gun && what !== 'revolver') { H.weapon = 'none'; await R.home(.4); if (n !== this.n) return; this.gun.root.removeFromParent(); this.gun = null; }
    if (what !== 'revolver') { H.weapon = what; this.doing = false; return; } const was = H.weapon; H.weapon = 'revolver'; H.rounds = rounds; if (was === 'shotgun') await this.each(() => H.away > .9 || n !== this.n); if (n !== this.n) return; const g = this.gun ?? await this.grip(); if (n !== this.n) return; g.fill(rounds); await R.go(this.point, 'pistol', .5); if (n !== this.n) return; R.keep(this.point); if (look && !await this.count(n)) return; this.doing = false;
  }
  /** He swings the drum out, looks at what is there, and shuts it. */
  private async count(n: number) {
    const g = this.gun!, R = this.right, L = this.left, H = this.hunter; H.tending = true; void this.wait(.5, n, (k) => { this.look = k; }); if (!await this.wait(.25, n)) return false;
    let back = 0; const side: Where = () => { const q = L.seen(0, 0, 0, 34, 40, 56)().q; return { p: g.world(V(.022, -.012 - .012 * g.out, -.022 - .034 * g.out)).sub(L.limb.mark('pads').applyQuaternion(q)).add(V(-.13 * back, -.09 * back, .03 * back).applyQuaternion(this.view.cam.quaternion)), q }; };
    await L.go(side, 'edge', .4); if (n !== this.n) return false; L.keep(side); R.shape('check', .2); this.hear('revolverOpen', L); if (!await this.wait(.24, n, (k) => { g.out = k; }) || !await this.wait(.35, n, (k) => { back = ease(k); }) || !await this.wait(1.1, n) || !await this.wait(.28, n, (k) => { back = 1 - ease(k); })) return false; R.shape('pistol', .25); if (!await this.wait(.17, n, (k) => { g.out = 1 - k * k; })) return false; this.hear('revolverShut', L); g.jolt(.2); if (!await this.wait(.1, n)) return false; H.tending = false; void L.home(.4); return this.wait(.45, n, (k) => { this.look = 1 - k; });
  }
  trigger() { if (this.gun && this.pulling < 0 && !this.doing && this.right.near) { this.pulling = 0; this.right.shape('squeeze', .2); this.fell = false; } } private fell = false;
  async taken(him: T.Object3D, bone: T.Object3D, at: [number, number, number], reach: number, hold: number, pull: number) {
    const n = ++this.n, g = this.gun, R = this.right, H = this.hunter; if (!g) return; this.doing = true; this.pulling = -1; void this.left.home(.3); let k = 0, tied: T.Matrix4 | null = null; const one = V(1, 1, 1), held = (p: T.Vector3, q: T.Quaternion): Spot => { const hand = q.clone().multiply(Father.SEAT.clone().invert()); return { p: p.clone().sub(this.seat.clone().applyQuaternion(hand)), q: hand }; };
    // where the hands meet: the barrel towards him, or on his hand once that has closed
    const met = (): Spot => { if (tied) { const p = V(), q = new T.Quaternion(); bone.updateWorldMatrix(true, false); tied.clone().premultiply(bone.matrixWorld).decompose(p, q, V()); return held(p, q); } him.updateWorldMatrix(true, false); const x = V(0, 0, -1).transformDirection(him.matrixWorld), y = V(0, 1, 0), q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y))), c = him.localToWorld(V(...at)); return held(c.sub(GRIP.clone().applyQuaternion(q)), q); };
    R.keep(() => { const a = this.point(), b = met(), s = this.shiver * .005, t = this.time; return { p: a.p.lerp(b.p, k).add(V(Math.sin(t * 37) * s, Math.sin(t * 43 + 1) * s, Math.sin(t * 31 + 2) * s)), q: a.q.slerp(b.q, k) }; });
    if (!await this.wait(reach, n, (j) => { k = ease(j); this.shiver = .2 + .8 * j; }) || !await this.wait(hold - reach, n)) return; R.limb.wrist.o.updateWorldMatrix(true, true); bone.updateWorldMatrix(true, false); const w = g.root.matrixWorld.clone(), p = V(), q = new T.Quaternion(); w.decompose(p, q, V()); tied = new T.Matrix4().compose(p, q, one).premultiply(bone.matrixWorld.clone().invert());
    if (!await this.wait(pull - hold, n)) return; g.tick(.016); bone.attach(g.root); { const s = R.now; R.keep(() => s); } this.gun = null; H.weapon = 'none'; H.rounds = 0; R.shape('loose', .16); if (!await this.wait(.1, n)) return; const c = this.view.cam, back = c.quaternion.clone().invert(), was = { p: R.now.p.clone().sub(c.position).applyQuaternion(back), q: back.multiply(R.now.q) }; /* empty, and still held out for a moment */
    await R.go(() => ({ p: was.p.clone().add(V(0, -.025, .04)).applyQuaternion(c.quaternion).add(c.position), q: c.quaternion.clone().multiply(was.q) }), 'open', .3); if (!await this.wait(.5, n)) return; this.shiver = 0; await R.home(.6); if (n === this.n) this.doing = false;
  }
  /** The heavy pull: the drum turns and the hammer rises with the finger, then falls. */
  private shoot(dt: number) {
    const g = this.gun; if (!g) return; const H = this.hunter; if (this.pulling >= 0) { this.pulling += dt; const k = clamp(this.pulling / .2); if (!this.fell) { g.pull = k; g.cock = k * k; g.index(ease(k)); if (k >= 1) { this.fell = true; g.next(); g.cock = 0; if (H.rounds > 0) { H.rounds--; this.hunter.play('revolverFire', g.world(MUZZLE)); this.bang(); g.jolt(); this.fire(); } else this.hunter.play('revolverClick', g.world(V())); this.right.shape('pistol', .22); } } else { g.pull = 1 - clamp((this.pulling - .24) / .16); if (this.pulling > .46) this.pulling = -1; } }
    g.tick(dt); const aim = H.aimT > .35 && !this.doing && !this.lit && this.look <= 0; if (aim && this.left.idle) { void this.left.go(this.under, 'cup', .26); this.two = 1; } else if (!aim && this.two) { this.two = 0; if (!this.doing && !this.lit) void this.left.home(.3); }
  }
  /** Fire and smoke are drawn through the longer lens, so its mouth is moved to where that lens would see it. */
  private fire() { const c = this.view.cam, k = Math.tan(this.view.near.fov * DEG / 2) / Math.tan(c.fov * DEG / 2), p = this.gun!.world(MUZZLE).applyMatrix4(c.matrixWorldInverse); p.x *= k; p.y *= k; this.hunter.fx.muzzle(p.applyMatrix4(c.matrixWorld), this.hunter.ahead.clone(), .5); }
  /** The light he holds: what it is, in which hand, and its flame. */ private lit: { kind: Flame['kind']; hand: Hand; o: T.Object3D; flame: T.Mesh; wick: T.Vector3; on: number; want: number; at: T.Vector3 } | null = null; private burn = 0;
  get light(): Flame | null { const l = this.lit; return l && l.on > .02 ? { kind: l.kind, at: l.at, strength: l.on * (.94 + .06 * Math.sin(this.burn * 11) * Math.sin(this.burn * 6.3 + 1)) } : null; }
  private douse() { const l = this.lit; if (!l) return; l.o.removeFromParent(); l.flame.removeFromParent(); this.lit = null; }
  private take(kind: Flame['kind'], hand: Hand) { const o = model(kind).clone(), f = flame(); this.view.world.add(f); if (kind === 'lighter') hand.hold(o, 'stick', 'wrap', Q(0, hand.side * 90, 0).premultiply(Q(0, 0, -90 * hand.side)), V(hand.side * .012, 0, -.004)); else hand.hold(o, 'key', 'pinch'); return { kind, hand, o, flame: f, wick: kind === 'lighter' ? V(-.0035, .024, 0) : V(-.0548, .064, 0), on: 0, want: 0, at: V() }; }
  /** Lid back with the thumb, a turn of the wheel, and a flame, the second time if not the first. */
  private async flick(l: NonNullable<Father['lit']>, n: number) {
    const h = l.hand, turn = async (s: number, f: (k: number) => void = () => {}) => { let t = 0; await this.each((dt) => { t += dt; f(clamp(t / s)); return t >= s || n !== this.n; }); return n === this.n; };
    this.hear('lighterOpen', h, .6); h.shape('grab', .1); if (!await turn(.13, (k) => flip(l.o, ease(k))) || !await turn(.1)) return false;
    for (let i = Math.random() < .35 ? 0 : 1; i < 2; i++) { h.shape('strike', .1); if (!await turn(.11)) return false; this.hear('lighterStrike', h, .6); h.shape('stick', .07); if (i === 0 && !await turn(.26)) return false; } l.want = 1; return turn(.18);
  }
  async show(kind: Flame['kind'] | null) {
    const was = this.lit; if ((was?.kind ?? null) === kind) return; const n = ++this.n, H = this.hunter; this.spare = null; this.clear(); this.drop(); this.doing = true; H.put = 1; const still = () => n === this.n;
    if (was) { was.want = 0; if (was.kind === 'lighter') { this.hear('lighterShut', was.hand, .6); let t = 0; await this.each((dt) => { t += dt; flip(was.o, 1 - ease(clamp(t / .09))); return t > .14; }); } else { this.hear('blow', was.hand, .5); let t = 0; await this.each((dt) => (t += dt) > .18); } if (!still()) return; await was.hand.home(.4); if (!still()) return; if (this.lit === was) this.douse(); }
    if (!kind) { H.put = 0; this.doing = false; return; } if (H.armed) await this.each(() => H.away > .55 || !still()); if (!still()) return;
    const R = this.gun && kind === 'lighter' ? this.left : this.right, L = this.left; if (kind === 'candle' && !await this.stow(n)) return; const up = R.seen(.13, -.17, -.40, 26, 72, 30); if (kind === 'lighter') { const l = this.lit = this.take('lighter', R); await R.go(up, 'stick', .46); if (!still() || !await this.flick(l, n)) return; }
    else {
      const c = this.lit = this.take('candle', L), l = this.take('lighter', R); this.using.push(l.o, l.flame); H.tending = true; void L.go(L.seen(.21, -.20, -.38, 24, 56, 34), 'key', .5); await R.go(R.seen(.1, -.15, -.36, 26, 72, 34), 'stick', .5); this.spare = l; if (!still() || !await this.flick(l, n)) return;
      const q = up; await R.go(() => { const s = q(), f = l.wick.clone().applyMatrix4(l.o.matrixWorld).sub(R.now.p), w = c.at.clone(); return { p: w.sub(f).add(V(.006, -.004, .004).applyQuaternion(this.view.cam.quaternion)), q: s.q }; }, 'stick', .42); if (!still()) return; let t = 0; await this.each((dt) => { t += dt; if (t > .3) c.want = 1; return t > .7 || !still(); }); if (!still()) return; l.want = 0; this.hear('lighterShut', R, .5); t = 0; await this.each((dt) => { t += dt; flip(l.o, 1 - ease(clamp(t / .1))); return t > .1; }); if (!still()) return; H.tending = false; await R.home(.4); if (!still()) return; this.spare = null; this.clear(); if (!await this.draw(n)) return;
    }
    this.doing = false;
  }
  private spare: Father['lit'] = null;
  /** Flames stand up whatever the hand does, lean back when he moves, and shiver. */
  private flames(dt: number) {
    this.burn += dt; for (const l of [this.lit, this.spare]) { if (!l) continue; if (l.kind === 'candle') { /* he keeps it level */ const q = l.hand.limb.wrist.o.getWorldQuaternion(new T.Quaternion()).invert(), y = new T.Euler().setFromQuaternion(this.view.cam.quaternion, 'YXZ').y; l.o.quaternion.copy(q.multiply(new T.Quaternion().setFromEuler(new T.Euler(0, y + l.hand.side * 2.3, 0)))); } l.o.updateWorldMatrix(true, false); l.at.copy(l.wick).applyMatrix4(l.o.matrixWorld); l.on += clamp(l.want - l.on, -dt * 9, dt * (l.kind === 'candle' ? 2.2 : 7)); const f = l.flame, v = this.hunter.vel, big = l.kind === 'candle' ? 1 : 1.15; f.visible = l.on > .02; f.position.copy(l.at); f.scale.set(big, big * l.on, big); (f.material as any).uniforms.t.value = this.burn; (f.material as any).uniforms.lean.value.set(-v.x, -v.z).multiplyScalar(.0045); }
  }
  tick(dt: number) { for (const p of [...this.pulse]) if (p.f(dt)) { this.pulse.splice(this.pulse.indexOf(p), 1); p.done(); } const sway = this.hunter.swing; this.root.updateMatrixWorld(true); this.left.tick(dt, sway); this.right.tick(dt, sway); this.flames(dt); this.time += dt; this.shoot(dt); }
}
