/** One arm of his: put the hand anywhere and the elbow, forearm and shoulder follow. Also how the fingers are bent for each kind of grip. */
import * as T from 'three'; import { clamp, DEG } from '../engine/maths';
export type Side = 1 | -1;
/** Where a hand is: the wrist, and which way it faces. In it y runs from the wrist to the knuckles, z out of the palm, x across. */
export type Spot = { p: T.Vector3; q: T.Quaternion };
/** Degrees each joint bends beyond a loose, half open hand. f: index, middle, ring, little finger, each at the knuckle, the middle joint and the last. t: thumb across the palm, thumb away from it, its middle joint, its last. */
export type Bend = { f: number[][]; t: number[] };
const all = (a: number, b: number, c: number, t: number[], more = 0): Bend => ({ f: [0, 1, 2, 3].map((i) => [a + more * i, b + more * i, c]), t });
export const BEND: Record<string, Bend> = {
  loose: all(6, 8, 6, [0, 0, 4, 6], 3), open: all(-14, -12, -8, [-6, 14, 0, 0], 1), flat: all(-16, -26, -18, [0, 10, 0, 0]), push: all(-20, -22, -12, [-8, 18, -4, -4]),
  knob: all(13, 33, 24, [0, -3, 14, 48], 1), lever: all(16, 26, 18, [4, 0, 10, 22], 2), pull: all(12, 30, 26, [6, 0, 12, 24], 3), edge: all(4, 10, 10, [10, 0, 10, 14], 1), lid: all(8, 22, 18, [0, 4, 8, 10], 1), grab: all(22, 40, 28, [0, -4, 11, 60], 3),
  pinch: { f: [[30, 38, 20], [38, 50, 26], [46, 58, 30], [50, 62, 32]], t: [23, 20, 18, 2] }, key: { f: [[34, 58, 30], [44, 66, 36], [50, 70, 38], [52, 72, 38]], t: [26, 3, 8, -12] }, strike: { f: [[42, 62, 40], [44, 64, 40], [46, 66, 40], [48, 68, 40]], t: [32, -12, 10, 20] }, stick: { f: [[42, 62, 40], [44, 64, 40], [46, 66, 40], [48, 68, 40]], t: [16, -2, 13, 48] }, fist: all(52, 80, 50, [22, 20, 20, 4]),
};
export const mixBend = (a: Bend, b: Bend, k: number): Bend => ({ f: a.f.map((x, i) => x.map((v, j) => v + (b.f[i][j] - v) * k)), t: a.t.map((v, i) => v + (b.t[i] - v) * k) });
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), basis = (y: T.Vector3, x: T.Vector3) => { const Y = y.clone().normalize(), Z = x.clone().cross(Y).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(Y.clone().cross(Z), Y, Z)); };
type Bone = { o: T.Object3D; q: T.Quaternion; p: T.Vector3; /** Its turn against the bone above it when nothing is bent. */ l: T.Quaternion; /** For fingers, in the bone's own directions: along it, the way it folds, and the hinge between. */ d?: T.Vector3; m?: T.Vector3; h?: T.Vector3 };
export class Limb {
  private up: Bone; private fore: Bone[]; wrist: Bone; fingers: Bone[][]; private palms: Bone[]; thumb: Bone[]; private L1: number; private L2: number; private at: number[]; private Fu: T.Quaternion; private Ff: T.Quaternion; private face: T.Quaternion; elbow = V();
  constructor(root: T.Object3D, public side: Side) {
    const S = side < 0 ? 'L' : 'R', skin: T.SkinnedMesh[] = []; root.traverse((o: any) => { if (o.isSkinnedMesh) skin.push(o); }); const K = skin[0].skeleton, still = K.boneInverses[K.bones.findIndex((b) => b.name === 'Root')], /* packing the file moved and shrank the mesh and hid that in here; this bone sat at nought, so it undoes it */ get = (n: string): Bone => { const name = n.replace('.', ''), i = K.bones.findIndex((b) => b.name.replace('.', '') === name); if (i < 0) throw new Error('no bone ' + n); const m = K.boneInverses[i].clone().invert().premultiply(still), p = V(), q = new T.Quaternion(), s = V(); m.decompose(p, q, s); return { o: K.bones[i], p, q, l: q.clone() }; };
    const f = (n: number) => { const b = get(`Bone_${S}.${String(n).padStart(3, '0')}`); return b; }; this.up = get('UpArm_' + S); this.fore = ['Forearm_' + S, `BoneTwist_03.${S}`, `BoneTwist_02.${S}`, `BoneTwist_01.${S}`].map(get); this.wrist = get('Hand_' + S); this.palms = [4, 8, 12, 16].map(f); this.fingers = [5, 9, 13, 17].map((n) => [f(n), f(n + 1), f(n + 2)]); this.thumb = [20, 21, 22].map(f);
    const under = (b: Bone, a: Bone) => { b.l = a.q.clone().invert().multiply(b.q); }; this.palms.forEach((b, i) => { under(b, this.wrist); under(this.fingers[i][0], b); under(this.fingers[i][1], this.fingers[i][0]); under(this.fingers[i][2], this.fingers[i][1]); }); under(this.thumb[0], this.wrist); under(this.thumb[1], this.thumb[0]); under(this.thumb[2], this.thumb[1]);
    const ends = [7, 11, 15, 19, 22].map((n) => get(`Bone_${S}.${String(n).padStart(3, '0')}_end`).p); [...this.fingers, this.thumb].forEach((f, i) => { const P = [...f.map((b) => b.p), ends[i]], start = i < 4 ? this.wrist.p : P[0], fold = P[1].clone().sub(start).cross(P[3].clone().sub(P[1])).normalize(); f.forEach((b, j) => { const d = P[j + 1].clone().sub(P[j]).normalize(), h = fold.clone().addScaledVector(d, -fold.dot(d)).normalize(), back = b.q.clone().invert(); b.h = h.clone().applyQuaternion(back); b.d = d.clone().applyQuaternion(back); b.m = h.clone().cross(d).applyQuaternion(back); }); });
    const s = this.up.p, e = this.fore[0].p, w = this.wrist.p, u = e.clone().sub(s), v = w.clone().sub(e); this.L1 = u.length(); this.L2 = v.length(); const hinge = u.clone().cross(v); this.Fu = basis(u, hinge).invert(); this.Ff = basis(v, hinge).invert(); this.at = this.fore.map((b) => b.p.clone().sub(e).dot(v) / this.L2);
    const mid = this.fingers[1][0].p.clone().sub(w), a = this.fingers[0][0].p.clone().sub(w), z = this.fingers[3][0].p.clone().sub(w), n = a.cross(z); if (n.dot(this.fingers[1][2].p.clone().sub(this.fingers[1][0].p)) < 0) n.negate(); this.face = this.wrist.q.clone().invert().multiply(basis(mid, mid.clone().cross(n))).invert();
  }
  private put(b: Bone, p: T.Vector3, q: T.Quaternion) { const P = b.o.parent!, m = P.matrixWorld.clone().invert().multiply(new T.Matrix4().compose(p, q, V(1, 1, 1))); m.decompose(b.o.position, b.o.quaternion, b.o.scale); b.o.updateMatrix(); b.o.matrixWorld.multiplyMatrices(P.matrixWorld, b.o.matrix); }
  /** From shoulder to wrist, held straight. */ get long() { return (this.L1 + this.L2) * .985; }
  /** Where the hand is now. */ spot(): Spot { this.wrist.o.updateWorldMatrix(true, false); const p = V(), q = new T.Quaternion(); this.wrist.o.matrixWorld.decompose(p, q, V()); return { p, q: q.multiply(this.face.clone().invert()) }; }
  /** Puts the hand there. from: the shoulder, which gives a little when the arm is too short. pole: which way the elbow points. */
  reach(s: Spot, from: T.Vector3, pole: T.Vector3) { this.arm(s.p, s.q.clone().multiply(this.face), from, pole); }
  arm(H: T.Vector3, hq: T.Quaternion, from: T.Vector3, pole: T.Vector3) {
    const S = from.clone(), d = H.clone().sub(S), a = this.L1, b = this.L2; let L = d.length(); d.divideScalar(L || 1); const most = (a + b) * .985; if (L > most) { S.addScaledVector(d, L - most); L = most; } const least = Math.abs(a - b) + .16; if (L < least) { S.addScaledVector(d, L - least); L = least; }
    const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(1e-6, a * a - x * x)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, x).addScaledVector(n, h), u = E.clone().sub(S).normalize(), v = H.clone().sub(E).normalize(), hinge = u.clone().cross(v).normalize(); this.elbow.copy(E);
    this.put(this.up, S, basis(u, hinge).multiply(this.Fu).multiply(this.up.q)); const D = basis(v, hinge).multiply(this.Ff), rel = hq.clone().multiply(this.wrist.q.clone().invert()).multiply(D.clone().invert()); let t = 2 * Math.atan2(rel.x * v.x + rel.y * v.y + rel.z * v.z, rel.w); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; const part = [0, .06, .45, .84];
    this.fore.forEach((f, i) => this.put(f, E.clone().addScaledVector(v, this.at[i]), new T.Quaternion().setFromAxisAngle(v, t * part[i]).multiply(D).multiply(f.q))); this.put(this.wrist, H, hq);
  }
  bend(b: Bend) {
    const turn = (k: Bone, x: number, out = 0) => { k.o.quaternion.copy(k.l); if (out) k.o.quaternion.multiply(new T.Quaternion().setFromAxisAngle(k.m!, out * DEG * -this.side)); k.o.quaternion.multiply(new T.Quaternion().setFromAxisAngle(k.h!, x * DEG)); }; for (const p of this.palms) p.o.quaternion.copy(p.l);
    this.fingers.forEach((f, i) => f.forEach((k, j) => turn(k, clamp(b.f[i][j], -40, 95)))); turn(this.thumb[0], b.t[0], b.t[1]); turn(this.thumb[1], b.t[2]); turn(this.thumb[2], b.t[3]); this.wrist.o.updateMatrixWorld(true);
  }
  /** A place on the hand, seen from the wrist: under the fingertips, between finger and thumb, or in the palm. Bend it first. */
  mark(what: 'pads' | 'pinch' | 'palm' | 'wrap'): T.Vector3 {
    const w = this.spot(), to = (v: T.Vector3) => v.sub(w.p).applyQuaternion(w.q.clone().invert()), tip = (b: Bone, l: number, out: number) => { const p = V(), q = new T.Quaternion(); b.o.matrixWorld.decompose(p, q, V()); return to(p.add(b.d!.clone().multiplyScalar(l).addScaledVector(b.m!, out).applyQuaternion(q))); }, mean = (...a: T.Vector3[]) => a.reduce((s, v) => s.add(v), V()).divideScalar(a.length);
    if (what === 'pads') return mean(...[0, 1, 2].map((i) => tip(this.fingers[i][2], .006, .0135))); if (what === 'pinch') return mean(tip(this.fingers[0][2], .018, .0075), tip(this.thumb[2], .020, .009)); const palm = (y: number, z: number) => V(0, y, z).add(to(this.fingers[1][0].o.getWorldPosition(V())).multiply(V(1, 1, 0))); return what === 'palm' ? palm(-.03, .021) : palm(.006, .05);
  }
}
