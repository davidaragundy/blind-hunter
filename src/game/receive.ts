/** Somebody is handed a jar through a hatch: both hands are there for it, one round it and one under it, it goes to the chest and is carried there until it is thrown. */
import * as T from 'three'; import type { Enemy } from './enemy'; import { Arm, flat, type Bend, type Pose } from './manner'; import { ease } from '../engine/maths';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
/** Round a jar as thick as a forearm. */ const ROUND: Bend = [[18, 20, 14], [34, 38, 20], [36, 40, 22], [38, 42, 24], [40, 44, 26]], READY: Bend = [[2, 10, 8], [14, 18, 12], [16, 20, 12], [18, 22, 14], [22, 24, 14]], UNDER: Bend = [[4, 8, 6], [10, 14, 8], [12, 14, 8], [14, 16, 10], [18, 18, 10]];
export class Receive {
  private r: Arm; private l: Arm; private jar: T.Object3D | null = null; private foot = V(); private from = V(); private turn = new T.Quaternion(); private k = 0; private open = 1;
  constructor(private e: Enemy) { const rest = flat(e.skeleton), s = e.K.size; this.r = new Arm(e.bones, rest, 'r', s); this.l = new Arm(e.bones, rest, 'l', s); this.r.grip.set(.082, .044, .012); this.l.grip.set(.085, .014, 0); e.craft = this; }
  /** Ahead of the body and to its left, level. */ private way() { const a = (90 - this.e.yaw) * Math.PI / 180, f = V(Math.sin(a), 0, Math.cos(a)); return { f, left: V(0, 1, 0).cross(f) }; }
  private right = (): Pose => { const { f, left } = this.way(); return { p: this.foot.clone().add(V(0, .070, 0)).addScaledVector(left, -.05 * this.open), f: f.clone().addScaledVector(left, .30).normalize(), n: left.clone().addScaledVector(f, -.30).normalize(), e: V(0, -1, 0).addScaledVector(left, -.45) }; };
  private under = (): Pose => { const { f, left } = this.way(); return { p: this.foot.clone().add(V(0, -.004 - .035 * this.open, 0)), f: f.clone().multiplyScalar(.75).addScaledVector(left, -.65).normalize(), n: V(0, 1, 0), e: V(0, -1, 0).addScaledVector(left, .5) }; };
  /** at: where the foot of the jar will be when it is let go. */ reach(at: T.Vector3, seconds = .6) { this.foot.copy(at); this.open = 1; this.r.shape(READY, .4); this.l.shape(UNDER, .4); this.r.go(this.right, seconds, .02); this.l.go(this.under, seconds + .08, .02); }
  /** They close on it, a moment before the other hand opens. */ private near = 0; close() { this.near = 1; this.r.shape(ROUND, .22); }
  /** It is hers from here on. */ take(jar: T.Object3D, world: T.Object3D) { world.attach(jar); this.jar = jar; this.from.copy(jar.position); this.turn.copy(jar.quaternion); this.k = 0; this.near = 1; }
  /** Thrown with the right: it goes where the clip takes that hand. */ fling() { if (this.jar) { this.e.bone('hand_r').attach(this.jar); this.jar = null; } this.r.free(.28); this.l.free(.3); }
  end() { if (this.e.craft === this) this.e.craft = null; }
  tick(dt: number) {
    this.open += ((this.near ? 0 : 1) - this.open) * (1 - Math.exp(-14 * dt)); const j = this.jar;
    if (j) { this.k = Math.min(1, this.k + dt / .7); const { f, left } = this.way(), home = this.e.chest().addScaledVector(f, .235 * this.e.K.size).addScaledVector(left, -.03).add(V(0, -.20 * this.e.K.size, 0)), e = ease(this.k); j.position.copy(this.from).lerp(home, e).add(V(0, .015 * Math.sin(Math.PI * e), 0)); j.updateMatrixWorld(true); this.foot.copy(j.position); }
    this.r.tick(dt); this.l.tick(dt);
  }
}
