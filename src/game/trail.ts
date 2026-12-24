/** Somebody weak behind him, holding on to his belt: she goes where he went, never beside or through him, and her hand stays on him whichever way he turns. */
import * as T from 'three'; import type { Hunter } from './hunter'; import type { Enemy } from './enemy'; import type { Level } from './level'; import { chase, clamp, turnTo, yawOf } from '../engine/maths';
/** How far behind him she walks, how near he can back into her, and how fast he goes with her, metres and m/s. */ const LONG = .66, NEAR = .50, PACE = .78;
export class Trail {
  private hold = 0; private want = 1; private walking = false; private v = 0; private still = 0; private jerk = 0; private at = new T.Vector3();
  constructor(private him: Hunter, private her: Enemy, private level: Level) { her.stand(); her.act(her.K.idle, true, .6); }
  /** She has hold of him. */ get on() { return this.hold > .9; }
  /** She lets go and stays where she is. Go on calling tick until it says true. */ let() { this.want = 0; this.him.slowed = 0; }
  /** Coughing: it shakes her, and he feels it at his belt. */ cough() { this.jerk = 1; }
  /** True once she has let go. */
  tick(dt: number) {
    const H = this.him, e = this.her, to = new T.Vector3(e.pos.x - H.pos.x, 0, e.pos.z - H.pos.z), d = to.length() || .001, was = e.pos.clone(); to.divideScalar(d); let v = 0;
    if (this.want) {
      /* too far off, she comes to him by herself first */ let far = d; if (d > LONG + .5) far = Math.max(LONG, d - 1.0 * dt); else if (d > LONG) far = lerpTo(d, LONG, 18, dt); else if (d < NEAR) far = lerpTo(d, NEAR, 12, dt);
      const x = H.pos.x + to.x * far, z = H.pos.z + to.z * far; if (Math.abs(far - d) > 1e-5 && (d > LONG || this.level.nav.open({ x, z }))) e.place(x, z);
      v = Math.hypot(e.pos.x - was.x, e.pos.z - was.z) / Math.max(dt, .001); H.slowed = d < LONG + .5 ? PACE : 0;
    }
    this.v = chase(this.v, Math.min(v, 1.2), 7, dt); this.still = this.v < .10 ? this.still + dt : 0; const go = this.v > .16 || (this.walking && this.still < .25); if (go !== this.walking) { this.walking = go; e.act(go ? e.K.walk : e.K.idle, true, .45); } e.rate(go ? clamp(this.v / .976, .45, 1.25) : 1);
    e.turn(e.yaw + turnTo(e.yaw, yawOf({ x: -to.x, z: -to.z })) * (1 - Math.exp(-6 * dt)));
    this.jerk = Math.max(0, this.jerk - dt * 1.4); const shake = this.jerk * Math.sin(this.jerk * 24); e.bow = chase(e.bow, this.want ? 15 + 9 * this.jerk : 8, 3, dt); if (this.jerk > .9) H.jolt(-2, 0, 1.5);
    /* the nearest side of his belt */ const near = clamp((LONG + .34 - d) * 6), grip = this.want * near; this.hold = chase(this.hold, grip, grip ? 4 : 6, dt); if (!this.want && this.hold < .02) this.hold = 0;
    const low = H.eye.y - .64; this.at.set(H.pos.x + to.x * .235, low + .012 * shake, H.pos.z + to.z * .235); e.raise.at.copy(this.at); e.raise.k = this.hold; return !this.want && this.hold === 0;
  }
}
const lerpTo = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
