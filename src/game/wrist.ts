/** What a real arm can do. A hand is put somewhere for the sake of the thing it holds; this finds the elbow, the shoulder and the turn of the hand that a person would use for it, so that no joint goes past what a body allows. */
import * as T from 'three'; import { DEG } from '../engine/maths'; import type { Side } from './limbs';
/** What may give, and how readily. at: the point of the hand that has to stay where it is, seen from the wrist. frame: the thing's own directions. turn: how far the hand may turn on it, about each of those, in degrees; big numbers give easily. */
export type Give = { at: T.Vector3; frame: T.Quaternion; turn: [number, number, number] };
/** Where the joints are, in degrees. bend: towards the palm, negative towards the back of the hand. side: away from the thumb, negative towards it. roll: palm up, negative palm down; 0 is thumb up. */
export type Joints = { bend: number; side: number; roll: number };
/** From where it starts to feel wrong. */ const EASY = { palm: 20, back: 32, little: 11, thumb: 7, down: 72, up: 68 };
/** How far a shoulder can be moved, in metres. Without an end to it, it once went past the hand and stood in front of his eyes: a grey ball in the picture. */ const ROOM = .15;
const V = () => new T.Vector3(), N = 7, past = (v: number, low: number, high: number) => v > high ? v - high : v < -low ? v + low : 0;
export class Pose {
  /** The answer: elbow round the line from shoulder to hand, shoulder moved, hand turned. */ x = new Float64Array(N); joints: Joints = { bend: 0, side: 0, roll: 0 }; /** Degrees past easy that nothing could take away. */ strain = 0; private fresh = true; private alt: Float64Array | null = null; private due = Math.random() * .2;
  private d = V(); private n = V(); private E = V(); private u = V(); private v = V(); private f = V(); private h = V(); private z = V(); private S = V(); private r = V(); private q = new T.Quaternion(); private i = new T.Quaternion(); private p = V(); /** Which way his chest faces: the shoulder moves with it. */ private chest = new T.Quaternion();
  constructor(private side: Side, private a: number, private b: number) {}
  forget() { this.x.fill(0); this.fresh = true; this.alt = null; }
  /** The same turn, told in other directions. */ reframe(from: T.Quaternion, to: T.Quaternion) { const r = V().set(this.x[4], this.x[5], this.x[6]).applyQuaternion(from).applyQuaternion(to.clone().invert()); this.x[4] = r.x; this.x[5] = r.y; this.x[6] = r.z; this.alt = null; }
  /** The hand after turning by x, about the point that stays. */
  private turned(p: T.Vector3, q: T.Quaternion, g: Give, x: ArrayLike<number>) { const r = this.r.set(x[4], x[5], x[6]), l = r.length(); this.q.identity(); if (l > 1e-6) this.q.setFromAxisAngle(r.divideScalar(l), l); this.q.premultiply(g.frame).multiply(this.i.copy(g.frame).invert()).multiply(q); return this.p.copy(g.at).applyQuaternion(q).add(p).sub(this.f.copy(g.at).applyQuaternion(this.q)); }
  private look(p: T.Vector3, q: T.Quaternion, from: T.Vector3, pole: T.Vector3, g: Give, x: ArrayLike<number>): Joints {
    const { a, b, d, n, E, u, v, f, h, z } = this, H = this.turned(p, q, g, x), S = this.S.set(x[1], x[2], x[3]).applyQuaternion(this.chest).add(from); d.copy(H).sub(S); let L = d.length(); d.divideScalar(L || 1); L = Math.min(Math.max(L, Math.abs(a - b) + .16), (a + b) * .985); S.copy(H).addScaledVector(d, -L);
    const k = (a * a - b * b + L * L) / (2 * L), hi = Math.sqrt(Math.max(1e-6, a * a - k * k)); n.copy(pole).addScaledVector(d, -pole.dot(d)).normalize().applyAxisAngle(d, x[0] * this.side); E.copy(S).addScaledVector(d, k).addScaledVector(n, hi); u.copy(E).sub(S).normalize(); v.copy(H).sub(E).normalize();
    f.copy(v).applyQuaternion(this.i.copy(this.q).invert()); h.copy(u).cross(v).normalize().multiplyScalar(-this.side); z.set(0, 0, 1).applyQuaternion(this.q); z.addScaledVector(v, -z.dot(v)).normalize(); const c = h.dot(z), s = u.copy(h).cross(z).dot(v);
    return { bend: -Math.atan2(f.z, f.y) / DEG, side: Math.asin(Math.min(1, Math.max(-1, f.x))) / DEG * this.side, roll: Math.atan2(s, c) / DEG * this.side };
  }
  private cost(j: Joints, g: Give, x: ArrayLike<number>, out: Float64Array) {
    out[0] = past(j.bend, EASY.back, EASY.palm) / 5; out[1] = j.bend / 45; out[2] = past(j.side, EASY.thumb, EASY.little) / 4; out[3] = j.side / 28; out[4] = past(j.roll, EASY.down, EASY.up) / 7; out[5] = (j.roll + 20) / 160;
    out[6] = x[0] / (x[0] < 0 ? .45 : .85); for (let i = 1; i < 4; i++) out[6 + i] = x[i] / .05; for (let i = 0; i < 3; i++) out[10 + i] = x[4 + i] / (g.turn[i] * DEG); let s = 0; for (let i = 0; i < 13; i++) s += out[i] * out[i]; return s;
  }
  private R = new Float64Array(13); private Q = new Float64Array(13); private y = new Float64Array(N);
  private improve(x: Float64Array, p: T.Vector3, q: T.Quaternion, from: T.Vector3, pole: T.Vector3, g: Give, rounds: number) {
    const { R, Q, y } = this; let best = this.cost(this.look(p, q, from, pole, g, x), g, x, R), damp = .02; const J = Array.from({ length: N }, () => new Float64Array(13));
    for (let r = 0; r < rounds; r++) {
      for (let k = 0; k < N; k++) { y.set(x); const e = k && k < 4 ? .002 : .01; y[k] += e; this.cost(this.look(p, q, from, pole, g, y), g, y, Q); for (let i = 0; i < 13; i++) J[k][i] = (Q[i] - R[i]) / e; }
      let won = false; for (let t = 0; t < 4 && !won; t++) {
        const A = J.map((a, i) => { const row = J.map((b) => { let s = 0; for (let m = 0; m < 13; m++) s += a[m] * b[m]; return s; }); row[i] *= 1 + damp; let s = 0; for (let m = 0; m < 13; m++) s -= a[m] * R[m]; row.push(s); return row; });
        for (let i = 0; i < N; i++) { let w = i; for (let j = i + 1; j < N; j++) if (Math.abs(A[j][i]) > Math.abs(A[w][i])) w = j; [A[i], A[w]] = [A[w], A[i]]; for (let j = i + 1; j < N; j++) { const m = A[j][i] / A[i][i]; for (let k = i; k <= N; k++) A[j][k] -= m * A[i][k]; } }
        const s = new Array(N).fill(0); for (let i = N - 1; i >= 0; i--) { let v = A[i][N]; for (let k = i + 1; k < N; k++) v -= A[i][k] * s[k]; s[i] = v / A[i][i]; } const big = Math.max(...s.map(Math.abs)), cut = big > .5 ? .5 / big : 1;
        for (let i = 0; i < N; i++) y[i] = i && i < 4 ? Math.max(-ROOM, Math.min(ROOM, x[i] + s[i] * cut)) : x[i] + s[i] * cut; const c = this.cost(this.look(p, q, from, pole, g, y), g, y, Q); if (c < best) { won = true; const gain = best - c; x.set(y); R.set(Q); best = c; damp *= .4; if (gain < 1e-4) return best; } else damp = damp * 6 + .01;
      } if (!won) break;
    } return best;
  }
  /** Turns p and q into where the hand really goes, and gives the shoulder and the way the elbow points. dt keeps it from jumping. */
  solve(p: T.Vector3, q: T.Quaternion, from: T.Vector3, pole: T.Vector3, g: Give, chest: T.Quaternion, dt: number): { from: T.Vector3; pole: T.Vector3 } {
    this.chest.copy(chest); if (this.fresh) { this.fresh = false; let best = 1e9; for (const s of [0, .7, 1.4, -.5]) { const x = new Float64Array(N); x[0] = s; const c = this.improve(x, p, q, from, pole, g, 14); if (c < best - .01) { best = c; this.x.set(x); } } }
    else { const x = this.alt ?? this.x.slice(), c = this.improve(x, p, q, from, pole, g, 4);
      /* pushed far out of its way, by a wall beside him, an arm finds a way to bend that nobody would choose, and it would never leave it by small steps: every now and then he looks whether the plain way is better, and goes over to it */ if (this.alt) { let far = 0; for (let i = 0; i < N; i++) far = Math.max(far, Math.abs(x[i] - this.x[i]) * (i && i < 4 ? 8 : 1)); if (far < .04) this.alt = null; } else if ((this.due -= dt) < 0) { this.due = .22; const y = new Float64Array(N); if (this.improve(y, p, q, from, pole, g, 9) < c * .85 - .04) { this.alt = y; x.set(y); } } /* thrown about, he catches up faster */ const rush = 1 + this.strain / 12; for (let i = 0; i < N; i++) { const most = (i && i < 4 ? .9 : 9) * dt * rush, s = (x[i] - this.x[i]) * (1 - Math.exp(-30 * dt)); this.x[i] += Math.max(-most, Math.min(most, s)); } }
    this.joints = this.look(p, q, from, pole, g, this.x); const j = this.joints; this.strain = Math.hypot(past(j.bend, EASY.back, EASY.palm), past(j.side, EASY.thumb, EASY.little), past(j.roll, EASY.down, EASY.up));
    const H = this.turned(p, q, g, this.x).clone(); q.copy(this.q); p.copy(H); const S = from.clone().add(V().set(this.x[1], this.x[2], this.x[3]).applyQuaternion(chest)), d = H.sub(S).normalize(); return { from: S, pole: pole.clone().addScaledVector(d, -pole.dot(d)).normalize().applyAxisAngle(d, this.x[0] * this.side) };
  }
}
