/** A hand that swings, punches or holds something ready: a way through a few poses, with no stop in between. */
import { Vector3 } from 'three';
/** One pose, seen from his eyes: where the fist is (x out to its own side, y up, z back, metres), which way the thumb side points, and which way the knuckles do. */
export type Pose9 = readonly [number, number, number, number, number, number, number, number, number];
/** The pose and the second it is reached. */ export type Key = readonly [number, Pose9];
export class Stroke {
  now: number[]; private v = new Array<number>(9).fill(0); private keys: { t: number; p: number[]; m: number[] }[] = []; t = 0;
  constructor(at: Pose9) { this.now = [...at]; }
  /** Goes through these, from wherever it is and however it moves. */
  play(keys: readonly Key[]) { const K = [{ t: 0, p: [...this.now] }, ...keys.map(([t, p]) => ({ t, p: [...p] }))]; this.t = 0; this.keys = K.map((k, i) => ({ ...k, m: i === 0 ? [...this.v] : i === K.length - 1 ? k.p.map(() => 0) : k.p.map((_, j) => { const a = (k.p[j] - K[i - 1].p[j]) / (k.t - K[i - 1].t), b = (K[i + 1].p[j] - k.p[j]) / (K[i + 1].t - k.t); /* no further than either side of it */ return a * b <= 0 ? 0 : 2 * a * b / (a + b); }) })); }
  get busy() { return this.keys.length > 0; }
  tick(dt: number) {
    if (!this.busy) return; this.t += dt; const K = this.keys, i = K.findIndex((k) => k.t > this.t), was = this.now; if (i < 0) { this.now = [...K[K.length - 1].p]; this.keys = []; this.v.fill(0); return; }
    const a = K[i - 1], b = K[i], h = b.t - a.t, s = (this.t - a.t) / h, s2 = s * s, s3 = s2 * s; this.now = a.p.map((p, j) => p * (2 * s3 - 3 * s2 + 1) + a.m[j] * h * (s3 - 2 * s2 + s) + b.p[j] * (3 * s2 - 2 * s3) + b.m[j] * h * (s3 - s2)); if (dt > 0) this.v = this.now.map((p, j) => (p - was[j]) / dt);
  }
  part(from: 0 | 3 | 6, side: number) { return new Vector3(this.now[from] * side, this.now[from + 1], this.now[from + 2]); }
}
/** The wrench, held low and ready. */ export const READY: Pose9 = [.215, -.235, -.40, -.18, .80, -.52, -.30, -.30, -.90];
/** From over his shoulder down across, the way anybody hits with a bar. */ export const DOWN: Key[] = [[.17, [.285, .005, -.205, .30, .80, .52, .05, .55, -.80]], [.295, [.105, -.075, -.50, -.16, .42, -.90, -.55, -.62, -.42]], [.40, [-.135, -.285, -.40, -.88, -.18, -.42, -.35, -.85, .05]], [.52, [-.15, -.33, -.31, -.90, -.28, -.20, -.30, -.88, .20]], [.86, READY]];
/** And back again from the left, with the back of the hand. */ export const BACK: Key[] = [[.15, [-.12, -.10, -.30, -.90, .38, .22, -.25, .20, -.90]], [.28, [.10, -.10, -.51, -.62, .10, -.78, .45, -.10, -.62]], [.38, [.31, -.20, -.46, .45, .02, -.88, .85, -.10, .10]], [.50, [.33, -.32, -.42, .60, .10, -.70, .75, -.25, .20]], [.84, READY]];
/** It met a wall: thrown back the way it came. */ export const SPRUNG: Key[] = [[.10, [.20, -.06, -.36, .10, .85, -.25, -.20, .20, -.95]], [.42, READY]];
/** Through a pane of glass, from the side. */ export const THROUGH: Key[] = [[.21, [.31, -.10, -.21, .45, .70, .40, .20, .30, -.90]], [.325, [.10, -.10, -.55, -.35, .10, -.95, -.65, -.30, -.40]], [.43, [-.02, -.17, -.52, -.75, -.05, -.70, -.60, -.50, -.10]], [.95, READY]];
/** Fists up. */ export const GUARD: Pose9 = [.145, -.125, -.365, -.62, .60, -.20, -.04, .62, -.78];
/** Straight out from the shoulder, turning over on the way. */ export const JAB: Key[] = [[.045, [.135, -.18, -.31, -.55, .60, -.30, .02, .70, -.70]], [.145, [.030, -.085, -.64, -.96, .05, -.10, -.02, .05, -1]], [.20, [.034, -.090, -.625, -.94, .08, -.12, -.02, .07, -1]], [.44, GUARD]];
export const CROSS: Key[] = [[.085, [.17, -.165, -.235, -.45, .72, -.20, .0, .62, -.78]], [.205, [.012, -.080, -.67, -.96, -.08, -.10, -.06, .02, -1]], [.265, [.018, -.090, -.65, -.94, -.02, -.12, -.06, .04, -1]], [.56, GUARD]];
/** Both palms, with his weight behind them. */ export const SHOVE: Key[] = [[.10, [.125, -.17, -.255, -.55, .60, -.30, .10, .90, -.35]], [.24, [.100, -.095, -.60, -.70, .30, -.10, .10, .97, -.30]], [.34, [.102, -.105, -.585, -.70, .32, -.12, .10, .96, -.30]], [.70, GUARD]];
