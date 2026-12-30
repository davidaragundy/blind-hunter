/** What a person's hands do on top of whatever the body is doing: they shake, or they do something exact. Everything here is laid over the clip each frame, after Player.update, which starts from the clean clip again. */
import * as T from 'three';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0), DEG = Math.PI / 180, at = (o: T.Object3D) => o.getWorldPosition(V());
export type Side = 'l' | 'r'; export type Bones = Map<string, T.Object3D>;
/** From one place to another as an arm does it: off gently, and gently there. */ const glide = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * k * (10 + k * (6 * k - 15)); };
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
const _mP = new T.Quaternion(), _mPi = new T.Quaternion(), _mT = new T.Quaternion(), _mM = new T.Matrix4(), _mV1 = V(), _mV2 = V(), _mV3 = V(), _mV4 = V(), _mV5 = V(), _mV6 = V(), _mV7 = V(), _mQ1 = new T.Quaternion(), _mQ2 = new T.Quaternion(), _mE = new T.Euler();
/** Turns a bone in the world's terms. */ function swing(b: T.Object3D, q: T.Quaternion) { b.parent!.getWorldQuaternion(_mP); _mPi.copy(_mP).invert(); b.quaternion.premultiply(_mPi.multiply(q).multiply(_mP)); b.updateWorldMatrix(false, true); }
/** An old man's hands. Five beats a second, worse for a while and then better, the thumb rubbing on the first finger. It stops the moment he does the one thing they never forgot. */
export class Tremor {
  /** How much, 0 to 1. */ k = 1; /** For each hand by itself: 0 is as still as a stone. */ still: Record<Side, number> = { l: 1, r: 1 }; private now: Record<Side, number> = { l: 1, r: 1 }; private phase: Record<Side, number> = { l: Math.random() * 60, r: Math.random() * 60 }; private t = Math.random() * 60;
  constructor(private bones: Bones) {}
  tick(dt: number) {
    this.t += dt; const t = this.t;
    for (const s of ['l', 'r'] as const) {
      /* stops at once, comes back slowly */ const goal = this.k * this.still[s]; this.now[s] += (goal - this.now[s]) * (1 - Math.exp(-(goal < this.now[s] ? 30 : 1.6) * dt)); const o = s === 'r' ? 0 : 7.3, swell = .55 + .3 * Math.sin(t * .71 + o) + .25 * Math.sin(t * 1.9 + o * 2.1), a = this.now[s] * Math.max(.15, swell);
      const w = 2 * Math.PI * (4.9 + .25 * Math.sin(t * .37 + o)), ph = (this.phase[s] += dt * w); if (a < .004) continue;
      const beat = Math.sin(ph + o), late = Math.sin(ph + o - 1.1), lazy = Math.sin(ph * .5 + o), add = (n: string, x: number, y: number, z: number) => { this.bones.get(n + '_' + s)!.quaternion.multiply(_mQ1.setFromEuler(_mE.set(x * DEG * a, y * DEG * a, z * DEG * a))); };
      add('upperarm', 0, .5 * lazy, .6 * beat); add('lowerarm', 3.2 * beat, .4 * late, .9 * beat); add('hand', 1.6 * late, 1.6 * beat, 3.8 * late); for (const [i, f] of FINGERS.entries()) { const m = i < 2 ? 1 : .55; add(f + '_01', 0, 0, (i ? 5.5 : 4) * m * Math.sin(ph + o - .5 * i)); add(f + '_02', 0, 0, 5 * m * Math.sin(ph + o - .5 * i - .4)); }
    }
  }
}
/** Where a hand goes. p: where the point it holds with should be; f: which way the fingers point; n: which way the palm faces; e: which way the elbow hangs. */ export type Pose = { p: T.Vector3; f: T.Vector3; n: T.Vector3; e?: T.Vector3 };
/** How far each finger is bent at its three joints, thumb first, in degrees from a flat hand. */ export type Bend = readonly (readonly [number, number, number])[];
export const LOOSE: Bend = [[5, 10, 8], [18, 22, 12], [24, 28, 14], [28, 32, 16], [30, 34, 18]], FLAT: Bend = [[0, 4, 4], [4, 6, 4], [3, 6, 4], [4, 7, 5], [6, 8, 6]];
/** An arm that is sent places, whatever the clip wants of it. */
export class Arm {
  /** 0: the clip's own, 1: all his. */ w = 0; private from: Pose | null = null; private to: (() => Pose) | null = null; private t = 1; private T = 1; private over0 = 0; private lift = 0; private now: Pose | null = null; private bend: Bend = LOOSE; private was: Bend = LOOSE; private b = 1; private B = 1; /** The point it holds with, from the wrist: out along the fingers, out of the palm, towards the thumb. */ grip = V(.09, .03, .02);
  constructor(private bones: Bones, private rest: Map<string, T.Quaternion>, readonly side: Side, private size: number) {}
  /** Goes there in that many seconds, over a little rise. */ go(to: () => Pose, seconds: number, lift = .03) { this.from = this.now; this.to = to; this.t = 0; this.T = seconds; this.over0 = this.w; this.lift = lift; }
  /** Back to whatever the clip does. */ free(seconds: number) { this.to = null; this.over0 = this.w; this.t = 0; this.T = seconds; }
  shape(b: Bend, seconds: number) { this.was = this.mix(); this.bend = b; this.b = 0; this.B = seconds; } private mix() { const e = glide(this.b); return this.bend.map((f, i) => f.map((v, j) => this.was[i][j] + (v - this.was[i][j]) * e)) as unknown as Bend; }
  get there() { return this.t >= 1; }
  tick(dt: number) {
    this.t = Math.min(1, this.t + dt / this.T); this.b = Math.min(1, this.b + dt / this.B); const e = glide(this.t); this.w = this.to ? this.over0 + (1 - this.over0) * e : this.over0 * (1 - e); if (this.w < .001) { this.now = null; return; }
    if (this.to) { const g = this.to(); if (this.from) { const a = this.from; g.p = a.p.clone().lerp(g.p, e).add(_mV1.set(0, this.lift * Math.sin(Math.PI * e), 0)); g.f = a.f.clone().lerp(g.f, e).normalize(); g.n = a.n.clone().lerp(g.n, e).normalize(); if (a.e && g.e) g.e = a.e.clone().lerp(g.e, e); } this.now = { p: g.p.clone(), f: g.f.clone(), n: g.n.clone(), e: g.e?.clone() }; }
    const N = this.now; if (!N) return; const s = this.side, m = s === 'l' ? 1 : -1, w = this.w, U = this.bones.get('upperarm_' + s)!, L = this.bones.get('lowerarm_' + s)!, H = this.bones.get('hand_' + s)!; U.updateWorldMatrix(true, true);
    /* fingers along x, palm along y, thumb along z: that is how the hand is built, mirrored on the other side */ const f = _mV1.copy(N.f).normalize(), n = _mV2.copy(N.n).addScaledVector(f, -N.n.dot(f)).normalize(), th = _mV3.crossVectors(f, n).multiplyScalar(-1 * m), x = _mV4.copy(f).multiplyScalar(m), y = _mV5.copy(n).multiplyScalar(-m), turn = _mT.setFromRotationMatrix(_mM.makeBasis(x, y, _mV6.crossVectors(x, y)));
    const wrist = _mV6.copy(N.p).addScaledVector(f, -this.grip.x * this.size).addScaledVector(n, -this.grip.y * this.size).addScaledVector(th, -this.grip.z * this.size), A = U.getWorldPosition(_mV1), M = L.getWorldPosition(_mV2), E = H.getWorldPosition(_mV3), goal = _mV4.copy(E).lerp(wrist, w), la = A.distanceTo(M), lb = M.distanceTo(E), d = goal.sub(A), D = Math.min(d.length(), (la + lb) * .985); d.normalize();
    const c = (la * la + D * D - lb * lb) / (2 * D), h = Math.sqrt(Math.max(0, la * la - c * c)), pole = _mV5.copy(M).sub(A); pole.addScaledVector(d, -pole.dot(d)).normalize(); if (N.e) pole.lerp(N.e, w); pole.addScaledVector(d, -pole.dot(d)).normalize(); const elbow = _mV6.copy(A).addScaledVector(d, c).addScaledVector(pole, h), hand = _mV7.copy(A).addScaledVector(d, D);
    swing(U, _mQ1.setFromUnitVectors(M.sub(A).normalize(), elbow.sub(A).normalize())); const M2 = L.getWorldPosition(_mV2); swing(L, _mQ1.setFromUnitVectors(H.getWorldPosition(_mV3).sub(M2).normalize(), hand.sub(M2).normalize()));
    /* the forearm takes most of the turn, as a real one does */ { const now = H.getWorldQuaternion(_mQ1), need = _mQ2.copy(_mT).multiply(now.invert()), ax = H.getWorldPosition(_mV3).sub(L.getWorldPosition(_mV2)).normalize(); let a = 2 * Math.atan2(need.x * ax.x + need.y * ax.y + need.z * ax.z, need.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; swing(L, _mQ1.setFromAxisAngle(ax, a * .62 * w)); }
    const now = H.getWorldQuaternion(_mQ1); swing(H, _mQ2.copy(now).slerp(_mT, w).multiply(now.invert())); const b = this.mix();
    for (const [i, g] of FINGERS.entries()) for (let j = 0; j < 3; j++) { const k = `${g}_0${j + 1}_${s}`, o = this.bones.get(k)!; o.quaternion.slerp(_mQ1.copy(this.rest.get(k)!).multiply(_mQ2.setFromAxisAngle(_mV1.set(0, 0, 1), -b[i][j] * DEG)), w); } H.updateWorldMatrix(false, true);
  }
}
/** The hand as it was built, flat, before any clip. */
export function flat(sk: T.Skeleton) { const r = new Map<string, T.Quaternion>(), ix = new Map(sk.bones.map((b, i) => [b, i])); sk.bones.forEach((b, i) => { const p = ix.get(b.parent as T.Bone); if (p === undefined || !/^(thumb|index|middle|ring|pinky)/.test(b.name)) return; const q = new T.Quaternion(); sk.boneInverses[p].clone().multiply(sk.boneInverses[i].clone().invert()).decompose(V(), q, V()); r.set(b.name, q); }); return r; }
/** Leans the back, a little from every joint, and turns the face to a point. */
export function lean(bones: Bones, axis: T.Vector3, deg: number, face: T.Vector3 | null, w: number) {
  for (const [n, k] of [['spine_01', .16], ['spine_02', .22], ['spine_03', .24], ['spine_04', .24], ['spine_05', .14]] as const) { const b = bones.get(n)!; b.updateWorldMatrix(true, false); swing(b, new T.Quaternion().setFromAxisAngle(axis, deg * k * DEG)); }
  if (face) for (const [n, k] of [['neck_01', .5], ['head', 1]] as const) { const b = bones.get(n)!; b.updateWorldMatrix(true, false); const look = V(0, 0, 1).applyQuaternion(b.getWorldQuaternion(new T.Quaternion())), q = new T.Quaternion().setFromUnitVectors(look, face.clone().sub(at(b)).normalize()); swing(b, new T.Quaternion().slerp(q, k * w)); }
}
export { UP, glide, swing };
