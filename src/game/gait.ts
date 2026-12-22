/** What the clips cannot know: a body has weight, feet stay where they are put, and the head goes first. Runs on top of whatever clip is playing. */
import * as T from 'three'; import { chase, clamp, DEG, turnTo, yawOf } from '../engine/maths';
type Limb = { top: T.Bone; mid: T.Bone; end: T.Bone; /** Where it is held, or null while it swings. */ held: T.Vector3 | null; /** From where the clip has it to where it is drawn. */ off: T.Vector3; was: T.Vector3; low: number; step: number; yaw: number; turned: number };
const UP = new T.Vector3(0, 1, 0), v = () => new T.Vector3();
const a = v(), b = v(), c = v(), t = v(), u = v(), w = v(), axis = v(), q = new T.Quaternion(), p = new T.Quaternion();
/** Turns a bone by q as seen from the world, whatever its parents do. */
function spin(o: T.Object3D, by: T.Quaternion) { o.parent!.getWorldQuaternion(p); o.quaternion.premultiply(p.clone().invert().multiply(by).multiply(p)); o.updateMatrixWorld(true); }
const angle = (x: number, y: number, z: number) => Math.acos(clamp((x * x + y * y - z * z) / (2 * x * y), -1, 1));

export class Gait {
  /** Degrees a second it is turning at. */ rate = 0; private limbs: Limb[]; private lean = 0; private pitch = 0; private look = 0; private speed = 0; private first = true; private life = Math.random() * 9; private jolt = 0; private next = 3 + Math.random() * 5; private side = 1;
  constructor(private bones: Map<string, T.Bone>, private size: number, private crawls: boolean) {
    const limb = (n: string[]): Limb => ({ top: bones.get(n[0])!, mid: bones.get(n[1])!, end: bones.get(n[2])!, held: null, off: v(), was: v(), low: 9, step: 0, yaw: 0, turned: 0 });
    this.limbs = ['_l', '_r'].map((s) => limb((crawls ? ['upperarm', 'lowerarm', 'hand'] : ['thigh', 'calf', 'foot']).map((n) => n + s)));
  }
  /** Turning takes a moment to start and a moment to stop. */
  turn(yaw: number, aim: number, max: number, quick: number, dt: number) { const off = turnTo(yaw, aim), want = Math.sign(off) * Math.min(max, Math.abs(off) * 7, Math.sqrt(2 * quick * .7 * Math.abs(off))); this.rate += clamp(want - this.rate, -quick * dt, quick * dt); return yaw + this.rate * dt; }
  /** After a jump, a fall or a cut: nothing is held any more. */
  reset() { this.first = true; this.rate = 0; for (const l of this.limbs) { l.held = null; l.off.set(0, 0, 0); l.turned = 0; } }
  /** at: what it is listening to, or null. */
  tick(dt: number, root: T.Object3D, yaw: number, real: number, at: { x: number; z: number } | null, floor: number, feet: boolean, alive = true) {
    const push = clamp((real - this.speed) / Math.max(dt, .001), -6, 6); this.speed = chase(this.speed, real, 9, dt); root.updateMatrixWorld(true); const f = v().set(Math.cos(yaw * DEG), 0, Math.sin(yaw * DEG)), bone = (n: string) => this.bones.get(n)!;
    // The body goes into a turn, and tips when it sets off or stops.
    this.lean = chase(this.lean, clamp(this.rate * DEG * this.speed * 3.2, -9, 9), 6, dt); this.pitch = chase(this.pitch, clamp(push * 1.6, -7, 7), 5, dt);
    if (alive && !this.crawls) { this.life += dt; const s = Math.sin(this.life * 1.35) * .9, sway = Math.sin(this.life * .61) * 1.1; axis.crossVectors(UP, f); for (const n of ['spine_01', 'spine_03']) { q.setFromAxisAngle(f, (this.lean + sway) / 2 * DEG); spin(bone(n), q); q.setFromAxisAngle(axis, (this.pitch + s) / 2 * DEG); spin(bone(n), q); } }
    // It hears first and walks second: the head finds the sound, and the rest follows.
    let want = 0; if (at && alive) { const h = root.position; if (Math.hypot(at.x - h.x, at.z - h.z) > .3) want = clamp(turnTo(yaw, yawOf({ x: at.x - h.x, z: at.z - h.z })), -62, 62); } this.look = chase(this.look, want, 5.5, dt);
    if (alive && (this.next -= dt) < 0) { this.next = 4 + Math.random() * 7; this.jolt = 1; this.side = Math.random() < .5 ? -1 : 1; } this.jolt = Math.max(0, this.jolt - dt / .34); const cock = Math.sin(this.jolt * Math.PI) * 11 * this.side + this.look * .16;
    if (alive) for (const [n, k] of [['spine_05', .2], ['neck_01', .35], ['head', .45]] as const) { q.setFromAxisAngle(UP, -this.look * k * DEG); spin(bone(n), q); if (n !== 'spine_05') { q.setFromAxisAngle(f, cock * .5 * DEG); spin(bone(n), q); } }
    for (const l of this.limbs) this.plant(l, dt, yaw, floor, feet); this.first = false;
  }
  private plant(l: Limb, dt: number, yaw: number, floor: number, feet: boolean) {
    const at = l.end.getWorldPosition(v()), pace = this.first ? 9 : Math.hypot(at.x - l.was.x, at.z - l.was.z) / Math.max(dt, .001), y = at.y - floor; l.was.copy(at); l.low = this.first ? y : Math.min(y, l.low + dt * .02); const near = y < l.low + (l.held ? .05 : .03) * this.size, S = this.size;
    if (l.held) { const far = Math.hypot(at.x - l.held.x, at.z - l.held.z); if (!feet || !near || far > .17 * S || pace > 2.2 || Math.abs(turnTo(l.yaw, yaw)) > 32) { if (near && feet && (far > .05 || Math.abs(turnTo(l.yaw, yaw)) > 25)) l.step = 1; l.held = null; } }
    else if (feet && near && pace < .85 && l.step < .35 && !this.first && !(this.limbs.some((o) => o !== l && o.step > .5))) { l.held = at.clone().add(l.off).setY(at.y); l.yaw = yaw - l.turned; }
    l.step = Math.max(0, l.step - dt / .3); if (l.held) { l.off.set(l.held.x - at.x, 0, l.held.z - at.z); l.turned = turnTo(l.yaw, yaw); } else { const k = Math.exp(-(l.step > 0 ? 9 : 14) * dt); l.off.multiplyScalar(k); l.turned *= k; }
    const lift = Math.sin(clamp(l.step) * Math.PI) * .05 * S; if (l.off.lengthSq() < 1e-7 && lift < .001 && Math.abs(l.turned) < .1) return;
    const keep = l.end.getWorldQuaternion(new T.Quaternion()); this.reach(l, t.copy(at).add(l.off).setY(at.y + lift)); q.setFromAxisAngle(UP, l.turned * DEG); keep.premultiply(q); l.mid.getWorldQuaternion(p); l.end.quaternion.copy(p.invert().multiply(keep)); l.end.updateMatrixWorld(true);
  }
  /** Bends hip and knee, or shoulder and elbow, so the end lands on the spot. */
  private reach(l: Limb, to: T.Vector3) {
    l.top.getWorldPosition(a); l.mid.getWorldPosition(b); l.end.getWorldPosition(c); const A = a.distanceTo(b), B = b.distanceTo(c), old = clamp(a.distanceTo(c), .01, A + B - 1e-4), d = clamp(a.distanceTo(to), Math.abs(A - B) + .02, Math.max(old, (A + B) * .995));
    axis.crossVectors(u.subVectors(b, a), w.subVectors(c, b)); if (axis.lengthSq() > 1e-8) { axis.normalize(); const hip = angle(A, old, B) - angle(A, Math.min(d, A + B - 1e-4), B), knee = angle(A, B, old) - angle(A, B, Math.min(d, A + B - 1e-4)); q.setFromAxisAngle(axis, hip); spin(l.top, q); q.setFromAxisAngle(axis, knee); spin(l.mid, q); }
    l.end.getWorldPosition(c); q.setFromUnitVectors(u.subVectors(c, a).normalize(), w.subVectors(to, a).normalize()); spin(l.top, q);
  }
}
