/** The shave: Arlie bends over somebody in his chair. His hands shake until the steel is on the skin, and then they stop. Everything follows the head it is done to, so a move of the view is a move under the blade. */
import * as T from 'three'; import type { Enemy } from './enemy'; import { Arm, FLAT, LOOSE, flat, lean, type Bend, type Pose } from './manner'; import { razor } from './irons'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), chase = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Thumb under the shank, two fingers over it, the little one on the tail. */ const PINCH: Bend = [[22, 14, 18], [38, 42, 22], [42, 44, 24], [46, 46, 26], [40, 40, 24]], CHIN: Bend = [[2, 8, 6], [22, 26, 16], [26, 30, 18], [30, 34, 20], [32, 36, 22]];
/** Where the shank and the blade are, seen from the eyes: right, up, towards the back of the head. b: along the blade, e: where its edge looks. */ type Blade = { p: T.Vector3; b: T.Vector3; e: T.Vector3 };
const NEAR: Blade = { p: V(.16, -.055, -.29), b: V(-.80, .22, .50), e: V(-.2, -.95, .1) }, THROAT: Blade = { p: V(.135, -.105, -.185), b: V(-.78, -.16, .60), e: V(-.1, .95, .2) }, OFF: Blade = { p: V(.26, -.10, -.34), b: V(-.7, .45, .5), e: V(-.2, -.9, .3) };
/** One stroke after the other: from, to. Up the throat against the grain, along the jaw, down the cheek. */ const STROKES: [Blade, Blade][] = [
  [THROAT, { p: V(.13, -.075, -.195), b: V(-.76, -.14, .62), e: V(-.1, .95, .2) }],
  [{ p: V(.145, -.095, -.165), b: V(-.5, -.12, .86), e: V(-.2, .95, .1) }, { p: V(.138, -.062, -.18), b: V(-.5, -.08, .86), e: V(-.2, .95, .1) }],
  [{ p: V(.145, -.03, -.165), b: V(-.42, .0, .9), e: V(-.3, -.95, 0) }, { p: V(.14, -.085, -.17), b: V(-.42, -.05, .9), e: V(-.3, -.95, 0) }],
  [{ p: V(.135, -.04, -.19), b: V(-.6, .0, .8), e: V(-.3, -.95, 0) }, { p: V(.13, -.09, -.195), b: V(-.6, -.05, .8), e: V(-.3, -.95, 0) }] ];
export class Barber {
  readonly blade: T.Group; private r: Arm; private l: Arm; private bend = 0; private stoop = 0; private t = 0; /** On the skin. */ on = false; /** Shaving, one slow stroke after the other. */ busy = false; private wait: { f: () => boolean; r: () => void }[] = []; private tip = V(); private held: T.Quaternion | null = null; /** A stroke begins, there. */ scrape: ((at: T.Vector3) => void) | null = null;
  constructor(private e: Enemy, private cam: T.Camera, g: GLTF, world: T.Object3D) {
    const rest = flat(e.skeleton), k = e.K.size; this.r = new Arm(e.bones, rest, 'r', k); this.l = new Arm(e.bones, rest, 'l', k); this.r.grip.set(.088, .030, .034); this.l.grip.set(.15, .02, .01); this.blade = razor(g) as T.Group; this.blade.visible = false; world.add(this.blade); e.craft = this;
  }
  private at(v: T.Vector3) { return v.clone().applyMatrix4(this.cam.matrixWorld); } private way(v: T.Vector3) { return v.clone().transformDirection(this.cam.matrixWorld); }
  /** The hand that goes with a blade: it lies across the fingers, the thumb towards its end, the fingers up whichever way he cuts. */
  private hold(b: () => Blade): () => Pose { return () => { const k = b(), y = k.b.clone().normalize(), e = k.e.clone().addScaledVector(y, -k.e.dot(y)).normalize(), n = V().crossVectors(e, y); if (n.x > 0) n.negate(); const f = V().crossVectors(y, n); if (f.y < 0) f.negate(); return { p: this.at(k.p), f: this.way(f), n: this.way(n), e: this.way(V(.75, -.75, -.35)) }; }; }
  private async till(f: () => boolean) { if (!f()) await new Promise<void>((r) => { this.wait.push({ f, r }); }); }
  private cut: () => Blade = () => NEAR; private send(b: () => Blade, s: number, lift = .02) { this.cut = b; this.r.go(this.hold(b), s, lift); return this.till(() => this.r.there); }
  /** Where he stands: to the right of the chair and a little in front. yaw: where the one in it looks. */ static stand(eye: T.Vector3, yaw: number) { const a = yaw * Math.PI / 180, f = V(Math.cos(a), 0, Math.sin(a)), r = V(-f.z, 0, f.x), p = eye.clone().addScaledVector(r, .44).addScaledVector(f, .42); return { x: p.x, z: p.z }; }
  /** Bends over him with the razor open. The blade shakes a hand's width from his eye. */
  async come() { this.bend = 1; this.blade.visible = true; this.r.shape(PINCH, .3); this.l.shape(LOOSE, .3); await this.send(() => NEAR, 1.5, .05); }
  /** Two fingers under the chin, and up it goes. The view itself is hunter.chair. */
  async chin() { this.l.shape(CHIN, .6); this.l.go(() => ({ p: this.at(V(.015, -.115, -.12)), f: this.way(V(-.55, .55, .60)), n: this.way(V(-.2, .75, .55)), e: this.way(V(.8, -.6, -.2)) }), .95, .03); await this.till(() => this.l.there); }
  /** That hand goes to the forehead and stays there. */
  async brow() { this.l.shape(FLAT, .5); this.l.go(() => ({ p: this.at(V(.0, .088, -.045)), f: this.way(V(-.93, -.12, -.22)), n: this.way(V(-.05, -.55, .83)), e: this.way(V(.6, .5, .5)) }), .8, .05); await this.till(() => this.l.there); }
  /** Steel on the throat. In that instant the shaking is gone. */
  async touch() { await this.send(() => THROAT, 1.25, 0); this.on = true; this.steady(true); }
  private steady(on: boolean) { const t = this.e.tremor; if (t) { t.still.r = on ? 0 : 1; t.still.l = on ? .1 : 1; } }
  /** Shaves until busy is false. */
  async shave() {
    this.busy = true;
    for (let i = 0; this.busy; i++) { const [a, b] = STROKES[i % STROKES.length]; if (i) await this.send(() => a, .75, 0); if (!this.busy) break; this.scrape?.(this.tip.clone()); let k = 0; const from = this.t, long = 1.5 + .4 * Math.random(); this.cut = () => { k = Math.min(1, (this.t - from) / long); const e = k * k * (3 - 2 * k); return { p: a.p.clone().lerp(b.p, e), b: a.b.clone().lerp(b.b, e), e: a.e }; }; this.r.go(this.hold(this.cut), .1, 0); await this.till(() => k >= 1); const t = this.t + .25; await this.till(() => this.t >= t); }
  }
  /** The blade jumps: he moved. */ async slip() { this.busy = false; const a = this.cut(); await this.send(() => ({ p: a.p.clone().add(V(-.012, .02, .012)), b: a.b, e: a.e }), .07, 0); this.on = false; await this.send(() => OFF, .28, 0); this.steady(false); }
  /** Takes it off the skin, and the shaking comes back. */ async off() { this.busy = false; await this.send(() => OFF, .9, .03); this.on = false; this.steady(false); }
  /** Straightens up and lets go of him. */ async done() { this.busy = this.on = false; this.steady(false); this.bend = 0; this.r.free(1.1); this.l.free(1); await this.till(() => this.r.there && this.l.there); }
  /** It is over, and the razor is out of his hand. */ end() { this.blade.removeFromParent(); if (this.e.craft === this) this.e.craft = null; for (const w of this.wait.splice(0)) w.r(); this.steady(false); }
  tick(dt: number) {
    this.cam.updateMatrixWorld(); this.t += dt; const e = this.e, y = (90 - e.yaw) * Math.PI / 180, left = V(Math.cos(y), 0, -Math.sin(y)); this.stoop = chase(this.stoop, this.bend, 2.6, dt); const s = this.stoop;
    /* he breathes, and looks at what he is doing */ if (s > .002) lean(e.bones, left, (42 + 1.1 * Math.sin(this.t * 1.5)) * s, this.at(V(.03, -.06, -.02)), s); this.r.tick(dt); this.l.tick(dt); if (this.blade.visible) this.carry(dt);
    for (const w of this.wait.slice()) if (w.f()) { this.wait.splice(this.wait.indexOf(w), 1); w.r(); }
  }
  /** The blade is in his fingers: where they are, it is. When he turns the edge over, he rolls it between them. */
  private carry(dt: number) {
    const h = this.e.bones.get('hand_r')!, k = this.cut(), P = this.hold(this.cut)(), b = this.way(k.b).normalize(), d = this.way(k.e), z = d.addScaledVector(b, -d.dot(b)).normalize().negate(), want = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(b.clone().cross(z), b, z)), x = P.f.clone().negate(), hand = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, P.n, x.clone().cross(P.n))), q = hand.invert().multiply(want);
    if (this.held) this.held.slerp(q, 1 - Math.exp(-9 * dt)); else this.held = q; h.updateWorldMatrix(true, false); const hq = h.getWorldQuaternion(new T.Quaternion()), g = this.r.grip, m = this.e.K.size;
    this.blade.quaternion.copy(hq).multiply(this.held); this.blade.position.set(-g.x * m, g.y * m, -g.z * m).applyQuaternion(hq).add(h.getWorldPosition(V())); this.tip.set(0, .07, 0).applyQuaternion(this.blade.quaternion).add(this.blade.position); this.blade.updateMatrixWorld(true);
  }
}
/** Something on a cord round a neck. It lies on the chest, and swings free when he bends over. */
export class Cord {
  private p: T.Vector3 | null = null; private v = V(); private lines: T.Mesh[]; private group = new T.Group();
  constructor(private e: Enemy, readonly key: T.Object3D, world: T.Object3D, private long = .34) { const m = new T.MeshStandardMaterial({ color: 0x2a211a, roughness: .95 }), g = new T.CylinderGeometry(.0011, .0011, 1, 5, 1).translate(0, -.5, 0); this.lines = [0, 1].map(() => new T.Mesh(g, m)); this.group.add(key, ...this.lines); this.group.traverse((o) => { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; }); world.add(this.group); e.cord = this; }
  /** Off his neck: the key is somebody else's now. */ off() { this.group.removeFromParent(); if (this.e.cord === this) this.e.cord = null; }
  tick(dt: number) {
    const k = this.e.K.size, B = this.e.bones, neck = B.get('neck_01')!, chest = B.get('spine_04')!; neck.updateWorldMatrix(true, false); const q = neck.getWorldQuaternion(new T.Quaternion()), n = neck.getWorldPosition(V()), cq = chest.getWorldQuaternion(new T.Quaternion()), out = V(0, 0, 1).applyQuaternion(cq), c = chest.getWorldPosition(V()), a = n.clone().addScaledVector(V(0, 0, 1).applyQuaternion(q), .055 * k), side = V(0, 1, 0).applyQuaternion(q), L = this.long * k;
    this.p ??= a.clone().add(V(0, -L, 0)); const steps = Math.max(1, Math.ceil(dt * 90)), h = Math.min(dt, .1) / steps;
    for (let i = 0; i < steps; i++) { this.v.y -= 9.8 * h; this.v.multiplyScalar(Math.exp(-.35 * h)); const was = this.p.clone(); this.p.addScaledVector(this.v, h); const d = this.p.clone().sub(a); if (d.length() > L) this.p.copy(a).addScaledVector(d.normalize(), L); /* his chest is in the way */ const deep = .150 * k - this.p.clone().sub(c).dot(out); if (deep > 0) this.p.addScaledVector(out, deep); this.v.copy(this.p).sub(was).divideScalar(h); if (deep > 0) this.v.multiplyScalar(Math.exp(-9 * h)); if (this.v.length() > 4) this.v.setLength(4); }
    const down = this.p.clone().sub(a).normalize(), z = out.clone().addScaledVector(down, -out.dot(down)).normalize(), y = down.clone().negate(); this.key.position.copy(this.p); this.key.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z));
    this.lines.forEach((l, i) => { const from = n.clone().addScaledVector(side, (i ? 1 : -1) * .055 * k).addScaledVector(V(0, 0, 1).applyQuaternion(q), .035 * k), d = this.p!.clone().sub(from); l.position.copy(from); l.scale.set(1, d.length(), 1); l.quaternion.setFromUnitVectors(V(0, -1, 0), d.normalize()); }); this.group.updateMatrixWorld(true);
  }
}
