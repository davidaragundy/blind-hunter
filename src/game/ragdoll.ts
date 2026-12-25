/** A real body falling: fourteen pieces held together at the joints, started from the pose and speed it died in. Elbows and knees are real hinges, which fold one way only; every other joint turns as far from the way he was made as a body lets it. */
import * as T from 'three'; import { GROUP, R, STEP, type Physics } from '../engine/physics'; import { clamp } from '../engine/maths';
const PI = Math.PI; type Part = { bone: string; to?: string; r: number; kilos: number; joint?: string; bend?: [number, number]; long?: number; /** For a hinge: how far it opens and folds, from straight. */ fold?: [number, number]; /** For the rest: how far it turns, and how far forward the middle of that is. */ turn?: [number, number] };
const P: Part[] = [{ bone: 'pelvis', to: 'spine_02', r: .12, kilos: 14 }, { bone: 'spine_02', to: 'spine_05', r: .125, kilos: 14, joint: 'pelvis', bend: [28, 9], turn: [.5, -.15] }, { bone: 'spine_05', to: 'neck_01', r: .135, kilos: 16, joint: 'spine_02', bend: [30, 9], turn: [.5, -.1] }, { bone: 'head', r: .1, kilos: 5, joint: 'spine_05', bend: [9, 1.2], turn: [.8, -.1], long: .13 },
  ...['l', 'r'].flatMap((s) => [{ bone: `upperarm_${s}`, to: `lowerarm_${s}`, r: .05, kilos: 2.6, joint: 'spine_05', bend: [2.2, .5], turn: [1.7, 0] }, { bone: `lowerarm_${s}`, to: `hand_${s}`, r: .042, kilos: 1.8, joint: `upperarm_${s}`, bend: [2.4, .35], fold: [-.05, 2.45] }, { bone: `hand_${s}`, r: .04, kilos: .7, joint: `lowerarm_${s}`, bend: [.8, .08], turn: [1, 0], long: .1 }, { bone: `thigh_${s}`, to: `calf_${s}`, r: .078, kilos: 8, joint: 'pelvis', bend: [9, 1.6], turn: [1.15, .65] }, { bone: `calf_${s}`, to: `foot_${s}`, r: .058, kilos: 4.5, joint: `thigh_${s}`, bend: [7, 1], fold: [-.03, 2] }, { bone: `foot_${s}`, to: `ball_${s}`, r: .045, kilos: 1.2, joint: `calf_${s}`, bend: [3, .25], turn: [.6, 0] }] as Part[])];
export class Ragdoll {
  private parts: { bone: T.Object3D; body: R.RigidBody; /** From the piece to its bone. */ on: T.Quaternion; turn: number; name: string; off: T.Vector3; a: T.Vector3; qa: T.Quaternion }[] = []; private bones: Map<string, T.Object3D>; age = 0; private step: () => void; asleep = false;
  constructor(private phys: Physics, bones: Map<string, T.Object3D>, was: Map<string, T.Vector3>, dt: number, skin: T.Skeleton) {
    this.bones = bones; const pos = (n: string) => bones.get(n)!.getWorldPosition(new T.Vector3()), W = phys.world, by = new Map<string, R.RigidBody>(), one = new T.Vector3(), rest = new Map<string, { p: T.Vector3; q: T.Quaternion }>();
    skin.bones.forEach((b, i) => { const m = skin.boneInverses[i].clone().invert(), e = { p: new T.Vector3(), q: new T.Quaternion() }; m.decompose(e.p, e.q, one); rest.set(b.name, e); }); // the way he was made: standing straight, arms out
    const R0 = (n: string) => rest.get(bones.get(n)!.name)!, ahead = R0('ball_l').p.clone().sub(R0('foot_l').p).add(R0('ball_r').p).sub(R0('foot_r').p), tall = R0('neck_01').p.clone().sub(R0('pelvis').p).normalize(), across = new T.Vector3(); ahead.addScaledVector(tall, -ahead.dot(tall)).normalize(); across.crossVectors(ahead, tall);
    for (const p of P) {
      const b = bones.get(p.bone)!, at = pos(p.bone), q = b.getWorldQuaternion(new T.Quaternion()), end = p.to ? pos(p.to) : at.clone().add(at.clone().sub(b.parent!.getWorldPosition(new T.Vector3())).setLength(p.long!)), inv = q.clone().invert(), local = end.clone().sub(at).applyQuaternion(inv), len = local.length();
      const v = was.has(p.bone) ? at.clone().sub(was.get(p.bone)!).multiplyScalar(1 / Math.max(dt, .004)).clampLength(0, 4) : new T.Vector3(); let bq = q.clone(), axis: T.Vector3 | null = null, now = 0;
      const mum = p.joint ? this.parts.find((k) => k.name === p.joint)! : null, made = mum ? R0(p.joint!).q.clone().invert().multiply(R0(p.bone).q) : null;
      if (p.fold) { // the part of the bend that a hinge can do becomes the hinge; the little that is left stays between piece and bone
        const arm = p.bone.startsWith('lower'), d = R0(p.to!).p.clone().sub(R0(p.bone).p).normalize(); axis = d.cross(ahead).multiplyScalar(arm ? 1 : -1).normalize().applyQuaternion(R0(p.joint!).q.clone().invert());
        const mq = mum!.bone.getWorldQuaternion(new T.Quaternion()), b = mq.clone().invert().multiply(q).multiply(made!.clone().invert()), s = b.x * axis.x + b.y * axis.y + b.z * axis.z; now = 2 * Math.atan2(s, b.w); if (now > PI) now -= 2 * PI; if (now < -PI) now += 2 * PI; bq = mq.multiply(new T.Quaternion().setFromAxisAngle(axis, now)); local.applyQuaternion(q).applyQuaternion(bq.clone().invert());
      }
      const turn = Math.max(.006, p.kilos * (len * len / 12 + p.r * p.r * .5)), body = /* as slow to spin round its own length as end over end, or thin arms would shiver */ W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(bq).setLinvel(v.x, v.y, v.z).setLinearDamping(.08).setAngularDamping(1.1).setAdditionalSolverIterations(6).setCcdEnabled(p.r < .06).setAdditionalMassProperties(p.kilos, local.clone().multiplyScalar(.5), { x: turn, y: turn, z: turn }, { x: 0, y: 0, z: 0, w: 1 }));
      W.createCollider(R.ColliderDesc.capsule(Math.max(.01, len / 2 - p.r * .35), p.r).setTranslation(local.x / 2, local.y / 2, local.z / 2).setRotation(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), local.clone().normalize())).setDensity(0).setFriction(1).setRestitution(0).setCollisionGroups(GROUP.limp), body);
      const on = bq.clone().invert().multiply(q);
      if (mum) {
        const o = mum.body, oq = new T.Quaternion().copy(o.rotation() as any).invert(), a = at.clone().sub(o.translation() as any).applyQuaternion(oq), rel = oq.clone().multiply(bq); let mid = rel, max = 9, data = R.JointData.spherical(a, { x: 0, y: 0, z: 0 });
        if (axis) { data = R.JointData.revolute(a, { x: 0, y: 0, z: 0 }, axis); data.limitsEnabled = true; data.limits = [Math.min(p.fold![0], now), Math.max(p.fold![1], now)]; }
        else { mid = made!.clone(); const lean = across.clone().applyQuaternion(R0(p.joint!).q.clone().invert()); mid.premultiply(new T.Quaternion().setFromAxisAngle(lean, p.turn![1])).multiply(on.clone().invert()).premultiply(mum.on); max = Math.max(p.turn![0], mid.angleTo(rel)); }
        const j = W.createImpulseJoint(data, o, body, true); j.setContactsEnabled(false); this.limits.push({ a: o, b: body, rest: rel, mid, max, turn: mum.turn * turn / (mum.turn + turn), k: p.bend![0], d: p.bend![1], hinge: !!axis, trunk: /^(spine|thigh)/.test(p.bone) });
      }
      by.set(p.bone, body); this.parts.push({ bone: b, body, on, turn, name: p.bone, off: local, a: at.clone(), qa: bq.clone() });
    }
    // a leg that was already through a wall when he fell stays there: pulled from both sides he would thrash
    const heart = new T.Vector3().copy(this.parts[2].body.translation() as any), out = new T.Vector3(); for (const p of this.parts) { const c = p.body.collider(0); out.copy(c.translation() as any).sub(heart); const far = out.length(); if (far > .05 && phys.ray(heart, out.divideScalar(far), far + .03, GROUP.wall) < far + .02) c.setCollisionGroups(GROUP.stuck); }
    // pieces that begin inside each other, like an arm he lies on, are left to pass: a joint that holds nothing tells them not to touch
    const o = { x: 0, y: 0, z: 0 }; for (let i = 0; i < this.parts.length; i++) for (let j = i + 1; j < this.parts.length; j++) { const a = this.parts[i].body, b = this.parts[j].body, c = a.collider(0).contactCollider(b.collider(0), 0); if (c && c.distance < -.008) W.createImpulseJoint(R.JointData.generic(o, o, { x: 1, y: 0, z: 0 }, 0 as any), a, b, false).setContactsEnabled(false); }
    this.step = () => { if (this.lies) return; this.rest(); this.hold(); for (const p of this.parts) { p.a.copy(p.body.translation() as any); p.qa.copy(p.body.rotation() as any); } }; phys.onStep.push(this.step);
  }
  private limits: { a: R.RigidBody; b: R.RigidBody; /** How it was when he fell. */ rest: T.Quaternion; /** The middle of what it can do, and how far it goes from there. */ mid: T.Quaternion; max: number; /** How hard the two are to turn against each other, so nothing is ever pulled further than it had to go. */ turn: number; k: number; d: number; hinge: boolean; trunk: boolean }[] = [];
  /** Joints do not turn past what a body allows: a soft pull back that grows once they go too far, and drag all along. */
  private hold() {
    const h = 1 / 60, q = new T.Quaternion(), aq = new T.Quaternion(); this.age += h; const limp = Math.max(0, 1 - this.age * 1.3), trunk = clamp(1.9 - this.age * 1.5); // muscle lets go over the first second, back and hips last, or he would fold up over his own knees
    for (const l of this.limits) {
      aq.copy(l.a.rotation() as any); const wa = l.a.angvel(), wb = l.b.angvel(), d = -Math.min(l.d * h * 1.6, l.turn * .3), t = new T.Vector3(wb.x - wa.x, wb.y - wa.y, wb.z - wa.z).multiplyScalar(d);
      const pull = (to: T.Quaternion, f: (ang: number) => number) => { q.copy(aq).multiply(to).invert(); q.premultiply(new T.Quaternion().copy(l.b.rotation() as any)); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const ang = 2 * Math.acos(clamp(q.w, -1, 1)), s = Math.sin(ang / 2); if (s > 1e-4) t.addScaledVector(new T.Vector3(q.x, q.y, q.z), -f(ang) * h / s); };
      const stiff = l.trunk ? trunk : limp; if (stiff) pull(l.rest, (a) => a * Math.min(l.k * .6, l.turn * .05 / h / h) * stiff); if (!l.hinge) pull(l.mid, (a) => Math.max(0, a - l.max) * Math.min(l.k * 9, l.turn * .12 / h / h));
      t.clampLength(0, l.k * .12); l.b.applyTorqueImpulse(t, false); l.a.applyTorqueImpulse(t.negate(), false);
    }
  }
  private calm = 0; private since = 0; /** He has come to rest, and costs nothing until something hits him. */ lies = false;
  private hard(on: boolean) { if (this.lies === on) return; this.lies = on; this.calm = this.since = 0; for (const { body } of this.parts) body.setBodyType(on ? R.RigidBodyType.Fixed : R.RigidBodyType.Dynamic, !on); }
  /** Once all of him has all but stopped he lies still, instead of creeping for seconds. */
  private rest() {
    let v = 0; for (const { body } of this.parts) { const a = body.linvel(), b = body.angvel(), p = Math.hypot(a.x, a.y, a.z), q = Math.hypot(b.x, b.y, b.z); v = Math.max(v, p, q * .12); if (p > 7) body.setLinvel({ x: a.x * 7 / p, y: a.y * 7 / p, z: a.z * 7 / p }, false); if (q > 16) body.setAngvel({ x: b.x * 16 / q, y: b.y * 16 / q, z: b.z * 16 / q }, false); } /* never faster than a fall: a limb that began inside a wall would be flung out */
    this.since += STEP; this.calm = v < .22 + Math.max(0, this.since - 2) * .25 ? this.calm + STEP : 0; const drag = this.calm > .15 ? 6 : 0; for (const { body } of this.parts) { body.setLinearDamping(.08 + drag); body.setAngularDamping(1.1 + drag); }
    if (this.calm > .7) this.hard(true);
  }
  /** Which piece a bone belongs to. */
  private near(bone: T.Object3D | null) { while (bone) { const p = this.parts.find((k) => k.bone === bone); if (p) return p; bone = bone.parent; } return this.parts[2]; }
  push(bone: T.Object3D, at: T.Vector3, impulse: T.Vector3) { this.hard(false); this.near(bone).body.applyImpulseAtPoint(impulse, at, true); }
  /** Goes over the way he was hit, all of him turning about his feet, instead of sinking straight down onto them. way: level, 1 long; v: how fast his head goes, m/s. */
  topple(way: T.Vector3, v = 1.7) { const y0 = Math.min(...this.parts.map((p) => p.body.translation().y)); for (const { body } of this.parts) { const k = clamp((body.translation().y - y0) / 1.5, 0, 1.1) * v, o = body.linvel(); body.setLinvel({ x: o.x + way.x * k, y: o.y, z: o.z + way.z * k }, true); body.setAngvel({ x: way.z * v / 1.5, y: 0, z: -way.x * v / 1.5 }, true); } }
  get hips() { return this.parts[0].body.translation(); } get speed() { const v = this.parts[0].body.linvel(); return Math.hypot(v.x, v.y, v.z); }
  /** Puts the skeleton where the pieces are. Parents go first. */
  pose() {
    const pq = new T.Quaternion(), p = new T.Vector3(), q = new T.Quaternion(), a = this.phys.alpha, still = this.lies; if (still && this.asleep) return; this.asleep = still; // the last picture is of how he came to rest
    for (const k of this.parts) { p.copy(k.a).lerp(k.body.translation() as any, a); q.copy(k.qa).slerp(new T.Quaternion().copy(k.body.rotation() as any), a).multiply(k.on); const up = k.bone.parent!; up.updateWorldMatrix(true, false); up.getWorldQuaternion(pq); k.bone.quaternion.copy(pq.invert().multiply(q)); if (k.name === 'pelvis') k.bone.position.copy(up.worldToLocal(p)); k.bone.updateMatrix(); }
  }
  /** Takes the pieces out of the world, for a body that gets up again. */ gone(W: R.World) { this.free(); for (const p of this.parts) W.removeRigidBody(p.body); }
  free() { const i = this.phys.onStep.indexOf(this.step); if (i >= 0) this.phys.onStep.splice(i, 1); }
}
