/** The shave: Arlie bends over somebody in his chair. His hands shake until the steel is on the skin, and then they stop. Everything follows the head it is done to, so a move of the view is a move under the blade. */
import * as T from 'three'; import type { Enemy } from './enemy'; import { Arm, FLAT, LOOSE, flat, lean, type Bend, type Pose } from './manner'; import { razor } from './irons'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), chase = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Thumb under the shank, two fingers over it, the little one on the tail. */ const PINCH: Bend = [[22, 14, 18], [38, 42, 22], [42, 44, 24], [46, 46, 26], [40, 40, 24]], SHEET: Bend = [[26, 18, 12], [48, 36, 20], [52, 44, 24], [56, 48, 26], [60, 50, 28]], CHIN: Bend = [[2, 8, 6], [22, 26, 16], [26, 30, 18], [30, 34, 20], [32, 36, 22]];
/** Where the shank and the blade are, seen from the eyes: right, up, towards the back of the head. b: along the blade, e: where its edge looks. */ type Blade = { p: T.Vector3; b: T.Vector3; e: T.Vector3; /** Seen from his own chest instead. */ own?: boolean };
/** Held up in front of himself, so that you see it. */ const SHOWN: Blade = { p: V(.17, -.02, -.34), b: V(-.45, .86, .1), e: V(-.7, -.4, -.5), own: true }, DOWN: Blade = { p: V(.26, -.42, -.10), b: V(-.2, .3, -.9), e: V(0, -1, 0), own: true };
const NEAR: Blade = { p: V(.16, -.055, -.29), b: V(-.80, .22, .50), e: V(-.2, -.95, .1) }, THROAT: Blade = { p: V(.135, -.105, -.185), b: V(-.78, -.16, .60), e: V(-.1, .95, .2) }, OFF: Blade = { p: V(.26, -.10, -.34), b: V(-.7, .45, .5), e: V(-.2, -.9, .3) };
/** One stroke after the other: from, to. Up the throat against the grain, along the jaw, down the cheek. */ const STROKES: [Blade, Blade][] = [
  [THROAT, { p: V(.13, -.075, -.195), b: V(-.76, -.14, .62), e: V(-.1, .95, .2) }],
  [{ p: V(.145, -.095, -.165), b: V(-.5, -.12, .86), e: V(-.2, .95, .1) }, { p: V(.138, -.062, -.18), b: V(-.5, -.08, .86), e: V(-.2, .95, .1) }],
  [{ p: V(.145, -.03, -.165), b: V(-.42, .0, .9), e: V(-.3, -.95, 0) }, { p: V(.14, -.085, -.17), b: V(-.42, -.05, .9), e: V(-.3, -.95, 0) }],
  [{ p: V(.135, -.04, -.19), b: V(-.6, .0, .8), e: V(-.3, -.95, 0) }, { p: V(.13, -.09, -.195), b: V(-.6, -.05, .8), e: V(-.3, -.95, 0) }] ];
export class Barber {
  readonly blade: T.Group; private r: Arm; private l: Arm; private bend = 0; private stoop = 0; private t = 0; /** On the skin. */ on = false; private wait: { f: () => boolean; r: () => void }[] = []; private tip = V(); private held: T.Quaternion | null = null; /** A stroke begins, there. */ scrape: ((at: T.Vector3) => void) | null = null;
  constructor(private e: Enemy, private cam: T.Camera, g: GLTF, world: T.Object3D) {
    const rest = flat(e.skeleton), k = e.K.size; this.r = new Arm(e.bones, rest, 'r', k); this.l = new Arm(e.bones, rest, 'l', k); this.r.grip.set(.088, .030, .034); this.l.grip.set(.15, .02, .01); this.blade = razor(g) as T.Group; this.blade.visible = false; world.add(this.blade); e.craft = this;
  }
  private at(v: T.Vector3, own = false) { return v.clone().applyMatrix4(own ? this.self() : this.cam.matrixWorld); } private way(v: T.Vector3, own = false) { return v.clone().transformDirection(own ? this.self() : this.cam.matrixWorld); }
  /** His chest, looked out of like a head: right, up, back. */ private self() { const f = V(0, 0, 1).applyQuaternion(this.e.bones.get('spine_05')!.getWorldQuaternion(new T.Quaternion())), z = f.setY(f.y * .4).normalize().negate(), x = V(0, 1, 0).cross(z).normalize(); return new T.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(this.e.bones.get('spine_05')!.getWorldPosition(V())); }
  /** The hand that goes with a blade: it lies across the fingers, the thumb towards its end, the fingers up whichever way he cuts. */
  private hold(b: () => Blade): () => Pose { return () => { const k = b(), y = k.b.clone().normalize(), e = k.e.clone().addScaledVector(y, -k.e.dot(y)).normalize(), n = V().crossVectors(e, y); if (n.x > 0) n.negate(); const f = V().crossVectors(y, n); if (f.y < 0) f.negate(); return { p: this.at(k.p, k.own), f: this.way(f, k.own), n: this.way(n, k.own), e: this.way(V(.75, -.75, -.35), k.own) }; }; }
  private async till(f: () => boolean) { if (!f()) await new Promise<void>((r) => { this.wait.push({ f, r }); }); }
  private cut: () => Blade = () => NEAR; private send(b: () => Blade, s: number, lift = .02) { this.cut = b; this.r.go(this.hold(b), s, lift); return this.till(() => this.r.there); }
  /** Where he stands: to the right of the chair and a little in front. yaw: where the one in it looks. */ static stand(eye: T.Vector3, yaw: number) { const a = yaw * Math.PI / 180, f = V(Math.cos(a), 0, Math.sin(a)), r = V(-f.z, 0, f.x), p = eye.clone().addScaledVector(r, .30).addScaledVector(f, .68); return { x: p.x, z: p.z }; }
  /** Bends over him with the razor open. The blade shakes a hand's width from his eye. */
  async come() { this.bend = 1; this.blade.visible = true; this.r.shape(PINCH, .3); this.l.shape(LOOSE, .3); await this.send(() => NEAR, 1.5, .05); }
  /** Two fingers under the chin, and up it goes. The view itself is hunter.chair. */
  async chin() { this.l.shape(CHIN, .6); this.l.go(() => ({ p: this.at(V(.015, -.115, -.12)), f: this.way(V(-.55, .55, .60)), n: this.way(V(-.2, .75, .55)), e: this.way(V(.8, -.6, -.2)) }), .95, .03); await this.till(() => this.l.there); }
  /** That hand goes to the side of the head, over the ear, and stays there: his face stays in sight. */
  async brow() { this.l.shape(FLAT, .5); this.l.go(() => ({ p: this.at(V(.100, .02, .045)), f: this.way(V(-.25, .72, .65)), n: this.way(V(-.96, -.10, -.20)), e: this.way(V(1, -.12, .35)) }), .8, .05); await this.till(() => this.l.there); }
  /** Steel on the throat. In that instant the shaking is gone. */
  async touch() { await this.send(() => THROAT, 1.25, 0); this.on = true; this.steady(true); }
  private steady(on: boolean) { const t = this.e.tremor; if (t) { t.still.r = on ? 0 : 1; t.still.l = on ? .1 : 1; } }
  /** One slow stroke. Puts the steel on the skin first if it isn't. */ private n = 0;
  async stroke() {
    if (!this.on) await this.touch(); const [a, b] = STROKES[this.n++ % STROKES.length]; await this.send(() => a, .6, 0); this.scrape?.(this.tip.clone()); let k = 0; const from = this.t, long = 1.25 + .35 * Math.random(); const cut = this.cut = () => { k = Math.min(1, (this.t - from) / long); const e = k * k * (3 - 2 * k); return { p: a.p.clone().lerp(b.p, e), b: a.b.clone().lerp(b.b, e), e: a.e }; }; this.r.go(this.hold(cut), .1, 0); await this.till(() => { cut(); return k >= 1 || this.cut !== cut; });
  }
  /** Stands there with it open in his hand. */ async show() { this.blade.visible = true; this.r.shape(PINCH, .3); await this.send(() => SHOWN, 1.1, .03); }
  /** Both hands off him, the razor away, and a letter out of his shirt pocket: held up to read, in both hands. paper: lies in its own x and y, its front towards +z. */
  async read(paper: T.Object3D, world: T.Object3D) {
    this.on = false; this.steady(false); this.bend = .97; void this.l.go(this.edge(-1), 1.4, .02); await this.send(() => DOWN, .7, 0); this.blade.visible = false; this.r.shape(CHIN, .3); this.r.go(() => ({ p: this.at(V(-.05, -.27, -.13)), f: this.way(V(-.55, -.55, .6)), n: this.way(V(-.3, -.6, -.7)), e: this.way(V(.8, -.5, -.3)) }), .8, .02); await this.till(() => this.r.there);
    this.sheet = paper; world.add(paper); paper.traverse((o) => { o.matrixAutoUpdate = true; o.frustumCulled = false; }); this.r.shape(SHEET, .4); this.l.shape(SHEET, .5); this.r.go(this.edge(1), 1.0, .03); await this.till(() => this.r.there && this.l.there);
  }
  private sheet: T.Object3D | null = null; private over = 0; private side = 0; /** So that you can read it too. */ async turn() { this.side = 1; await this.till(() => this.over > .98); this.side = 1; }
  private edge(s: number): () => Pose { return () => ({ p: this.at(V(.06 - s * .066, -.115, -.37)), f: this.way(V(s * .34, .88, .22)), n: this.way(V(s * .62, -.1, -.70)), e: this.way(V(-s * .7, -.7, -.2)) }); }
  /** Back where it was, and the razor out again. */ async give() { const p = this.sheet; this.side = 0; void this.l.free(.9); this.r.go(() => ({ p: this.at(V(-.05, -.27, -.13)), f: this.way(V(-.55, -.55, .6)), n: this.way(V(-.3, -.6, -.7)), e: this.way(V(.8, -.5, -.3)) }), .9, .03); await this.till(() => this.r.there); this.sheet = null; p?.removeFromParent(); this.bend = 1; await this.send(() => DOWN, .6, 0); this.r.shape(PINCH, .2); this.blade.visible = true; await this.send(() => NEAR, 1, .02); }
  /** The blade jumps: he moved. */ async slip() { const a = this.cut(); await this.send(() => ({ p: a.p.clone().add(V(-.012, .02, .012)), b: a.b, e: a.e }), .07, 0); this.on = false; await this.send(() => OFF, .28, 0); this.steady(false); }
  /** Takes it off the skin, and the shaking comes back. */ async off() { await this.send(() => OFF, .9, .03); this.on = false; this.steady(false); }
  /** Straightens up and lets go of him. */ async done() { this.on = false; this.steady(false); this.bend = 0; this.r.free(1.1); this.l.free(1); await this.till(() => this.r.there && this.l.there); }
  /** It is over, and the razor is out of his hand. */ end() { this.blade.removeFromParent(); if (this.e.craft === this) this.e.craft = null; for (const w of this.wait.splice(0)) w.r(); this.steady(false); }
  /** Where he stands, right up against the chair, whatever would push him off. */ spot: { x: number; z: number } | null = null; private me: { x: number; z: number } | null = null;
  private road: { x: number; z: number }[] = []; private pace = .6;
  /** Out from between the chair and the furniture, which no walker fits through: he goes sideways and slowly along these points, and from the last one on he walks by himself. */
  async leave(points: [number, number][], speed = .6) { this.me ??= { x: this.e.pos.x, z: this.e.pos.z }; this.spot = null; this.pace = speed; this.road = points.map(([x, z]) => ({ x, z })); await this.till(() => !this.road.length); this.me = null; }
  tick(dt: number) {
    if (this.road.length && this.me) { const p = this.me, to = this.road[0], d = Math.hypot(to.x - p.x, to.z - p.z), go = Math.min(d, this.pace * dt); if (d > .001) { p.x += (to.x - p.x) / d * go; p.z += (to.z - p.z) / d * go; } if (d < .02) this.road.shift(); this.e.place(p.x, p.z); this.e.root.updateMatrixWorld(true); } else if (this.spot) { const p = this.me ??= { x: this.e.pos.x, z: this.e.pos.z }, k = 1 - Math.exp(-3 * dt); p.x += (this.spot.x - p.x) * k; p.z += (this.spot.z - p.z) * k; this.e.place(p.x, p.z); this.e.root.updateMatrixWorld(true); } else this.me = null; this.cam.updateMatrixWorld(); this.t += dt; const e = this.e, y = (90 - e.yaw) * Math.PI / 180, left = V(Math.cos(y), 0, -Math.sin(y)); this.stoop = chase(this.stoop, this.bend, 2.6, dt); const s = this.stoop;
    /* he breathes, and looks at what he is doing */ if (s > .002) lean(e.bones, left, (64 + 1.1 * Math.sin(this.t * 1.5)) * s, this.at(V(.03, -.06, -.02)), s); this.r.tick(dt); this.l.tick(dt); if (this.blade.visible) this.carry(dt); if (this.sheet) this.page(dt);
    for (const w of this.wait.slice()) if (w.f()) { this.wait.splice(this.wait.indexOf(w), 1); w.r(); }
  }
  /** It hangs between his two hands, or from the one that has it. */
  private page(dt: number) { const o = this.sheet!, m = this.e.K.size, hand = (n: 'l' | 'r') => { const h = this.e.bones.get('hand_' + n)!, q = h.getWorldQuaternion(new T.Quaternion()), s = n === 'l' ? 1 : -1; h.updateWorldMatrix(true, false); return V(s * .115 * m, -s * .035 * m, s * .02 * m).applyQuaternion(q).add(h.getWorldPosition(V())); }; this.over = chase(this.over, this.side, 4, dt); const R1 = hand('r'), L1 = hand('l'), two = R1.distanceTo(L1) < .24, up = this.way(V(0, 1, .22)).normalize(), x = two ? R1.clone().sub(L1).normalize() : this.way(V(-1, 0, 0)), z = x.clone().cross(up).normalize(), y = z.clone().cross(x), at = two ? R1.clone().lerp(L1, .5) : R1.clone().addScaledVector(x, -.06); o.position.copy(at).addScaledVector(y, .075); o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)).multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI * this.over)); o.updateMatrixWorld(true); }
  /** The blade is in his fingers: where they are, it is. When he turns the edge over, he rolls it between them. */
  private carry(dt: number) {
    const h = this.e.bones.get('hand_r')!, k = this.cut(), P = this.hold(this.cut)(), b = this.way(k.b, k.own).normalize(), d = this.way(k.e, k.own), z = d.addScaledVector(b, -d.dot(b)).normalize().negate(), want = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(b.clone().cross(z), b, z)), x = P.f.clone().negate(), hand = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, P.n, x.clone().cross(P.n))), q = hand.invert().multiply(want);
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
