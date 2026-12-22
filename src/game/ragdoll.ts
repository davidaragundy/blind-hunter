/** A real body falling: fourteen pieces held together at the joints, started from the pose and speed it died in. */
import * as T from 'three'; import { GROUP, R, type Physics } from '../engine/physics'; import { clamp } from '../engine/maths';
type Part = { bone: string; to?: string; r: number; kilos: number; joint?: string; bend?: [number, number]; long?: number };
const P: Part[] = [{ bone: 'pelvis', to: 'spine_02', r: .12, kilos: 14 }, { bone: 'spine_02', to: 'spine_05', r: .125, kilos: 14, joint: 'pelvis', bend: [28, 9] }, { bone: 'spine_05', to: 'neck_01', r: .135, kilos: 16, joint: 'spine_02', bend: [30, 9] }, { bone: 'head', r: .1, kilos: 5, joint: 'spine_05', bend: [9, 1.2], long: .13 },
  ...['l', 'r'].flatMap((s) => [{ bone: `upperarm_${s}`, to: `lowerarm_${s}`, r: .05, kilos: 2.6, joint: 'spine_05', bend: [2.2, .5] }, { bone: `lowerarm_${s}`, to: `hand_${s}`, r: .042, kilos: 1.8, joint: `upperarm_${s}`, bend: [2.4, .35] }, { bone: `hand_${s}`, r: .04, kilos: .7, joint: `lowerarm_${s}`, bend: [.8, .08], long: .1 }, { bone: `thigh_${s}`, to: `calf_${s}`, r: .078, kilos: 8, joint: 'pelvis', bend: [9, 1.6] }, { bone: `calf_${s}`, to: `foot_${s}`, r: .058, kilos: 4.5, joint: `thigh_${s}`, bend: [7, 1] }, { bone: `foot_${s}`, to: `ball_${s}`, r: .045, kilos: 1.2, joint: `calf_${s}`, bend: [3, .25] }] as Part[])];
export class Ragdoll {
  private parts: { bone: T.Object3D; body: R.RigidBody; name: string; off: T.Vector3; a: T.Vector3; qa: T.Quaternion }[] = []; private bones: Map<string, T.Object3D>; age = 0; private step: () => void; asleep = false;
  constructor(private phys: Physics, bones: Map<string, T.Object3D>, was: Map<string, T.Vector3>, dt: number) {
    this.bones = bones; const pos = (n: string) => bones.get(n)!.getWorldPosition(new T.Vector3()), W = phys.world, by = new Map<string, R.RigidBody>();
    for (const p of P) {
      const b = bones.get(p.bone)!, at = pos(p.bone), q = b.getWorldQuaternion(new T.Quaternion()), end = p.to ? pos(p.to) : at.clone().add(at.clone().sub(b.parent!.getWorldPosition(new T.Vector3())).setLength(p.long!)), inv = q.clone().invert(), local = end.clone().sub(at).applyQuaternion(inv), len = local.length();
      const v = was.has(p.bone) ? at.clone().sub(was.get(p.bone)!).multiplyScalar(1 / Math.max(dt, .004)).clampLength(0, 4) : new T.Vector3(), body = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(q).setLinvel(v.x, v.y, v.z).setLinearDamping(.08).setAngularDamping(1.1).setAdditionalSolverIterations(6));
      W.createCollider(R.ColliderDesc.capsule(Math.max(.01, len / 2 - p.r * .35), p.r).setTranslation(local.x / 2, local.y / 2, local.z / 2).setRotation(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), local.clone().normalize())).setMass(p.kilos).setFriction(1).setRestitution(0).setCollisionGroups(GROUP.limp), body);
      if (p.joint) { const o = by.get(p.joint)!, oq = new T.Quaternion().copy(o.rotation() as any), a = at.clone().sub(o.translation() as any).applyQuaternion(oq.clone().invert()), j = W.createImpulseJoint(R.JointData.spherical(a, { x: 0, y: 0, z: 0 }), o, body, true); j.setContactsEnabled(false); (j as any).rest = oq.invert().multiply(q); this.limits.push({ a: o, b: body, rest: (j as any).rest, k: p.bend![0], d: p.bend![1], hinge: /calf|lowerarm/.test(p.bone) }); }
      by.set(p.bone, body); this.parts.push({ bone: b, body, name: p.bone, off: local, a: at.clone(), qa: q.clone() });
    }
    this.step = () => { this.hold(); for (const p of this.parts) { p.a.copy(p.body.translation() as any); p.qa.copy(p.body.rotation() as any); } }; phys.onStep.push(this.step);
  }
  private limits: { a: R.RigidBody; b: R.RigidBody; rest: T.Quaternion; k: number; d: number; hinge: boolean }[] = [];
  /** Joints do not turn past what a body allows: a soft pull back that grows once they go too far, and drag all along. */
  private hold() {
    const h = 1 / 60, q = new T.Quaternion(), aq = new T.Quaternion(); this.age += h; const stiff = Math.max(0, 1 - this.age * 1.3); // muscle lets go over the first second
    for (const l of this.limits) { aq.copy(l.a.rotation() as any); q.copy(aq).multiply(l.rest).invert(); q.premultiply(new T.Quaternion().copy(l.b.rotation() as any)); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const ang = 2 * Math.acos(clamp(q.w, -1, 1)), s = Math.sin(ang / 2) || 1, max = l.hinge ? 1.3 : .75, over = Math.max(0, ang - max), t = -(over * l.k * 9 + ang * l.k * .6 * stiff) * h, wa = l.a.angvel(), wb = l.b.angvel(), d = -l.d * h * 1.6; const x = q.x / s * t + (wb.x - wa.x) * d, y = q.y / s * t + (wb.y - wa.y) * d, z = q.z / s * t + (wb.z - wa.z) * d; const cap = Math.min(1, l.k * .12 / (Math.hypot(x, y, z) || 1)); l.b.applyTorqueImpulse({ x: x * cap, y: y * cap, z: z * cap }, false); l.a.applyTorqueImpulse({ x: -x * cap, y: -y * cap, z: -z * cap }, false); }
  }
  /** Which piece a bone belongs to. */
  private near(bone: T.Object3D | null) { while (bone) { const p = this.parts.find((k) => k.bone === bone); if (p) return p; bone = bone.parent; } return this.parts[2]; }
  push(bone: T.Object3D, at: T.Vector3, impulse: T.Vector3) { this.near(bone).body.applyImpulseAtPoint(impulse, at, true); }
  get hips() { return this.parts[0].body.translation(); } get speed() { const v = this.parts[0].body.linvel(); return Math.hypot(v.x, v.y, v.z); }
  /** Puts the skeleton where the pieces are. Parents go first. */
  pose() {
    const pq = new T.Quaternion(), p = new T.Vector3(), q = new T.Quaternion(), a = this.phys.alpha; this.asleep = this.parts.every((k) => k.body.isSleeping()); if (this.asleep) return;
    for (const k of this.parts) { p.copy(k.a).lerp(k.body.translation() as any, a); q.copy(k.qa).slerp(new T.Quaternion().copy(k.body.rotation() as any), a); const up = k.bone.parent!; up.updateWorldMatrix(true, false); up.getWorldQuaternion(pq); k.bone.quaternion.copy(pq.invert().multiply(q)); if (k.name === 'pelvis') k.bone.position.copy(up.worldToLocal(p)); k.bone.updateMatrix(); }
  }
  /** Takes the pieces out of the world, for a body that gets up again. */ gone(W: R.World) { this.free(); for (const p of this.parts) W.removeRigidBody(p.body); }
  free() { const i = this.phys.onStep.indexOf(this.step); if (i >= 0) this.phys.onStep.splice(i, 1); }
}
