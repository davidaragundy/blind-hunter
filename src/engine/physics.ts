/** Rapier, with what the game needs around it: solid places, loose things that make noise when they land, and rays. */
import R from '@dimforge/rapier3d-compat'; import * as T from 'three';
export { R }; export const STEP = 1 / 60;
const g = (member: number, meets: number) => (member << 16) | meets;
/** 1 walls, 64 furniture, 2 loose things, 4 you, 8 bodies that walk, 16 ragdolls, 32 doors held shut, 128 barred doors held shut, which sound and sight pass */
export const GROUP = { place: g(1, 0xffff), thing: g(64, 0xffff), loose: g(2, 65 | 2 | 4 | 8 | 16), you: g(4, 65 | 2 | 8 | 32 | 128), walker: g(8, 65 | 4 | 32 | 128), limp: g(16, 65 | 2 | 16), chain: g(2, 65 | 2), shut: g(32, 4 | 8), bars: g(128, 4 | 8), see: g(4, 65 | 32), wall: g(4, 1), door: g(4, 32), solid: g(4, 65) };
export type Loose = { body: R.RigidBody; mesh: T.Object3D; name: string; kilos: number; sound: string; a: T.Vector3; b: T.Vector3; qa: T.Quaternion; qb: T.Quaternion; fast: number; quiet: number; live: boolean };
export class Physics {
  world = new R.World({ x: 0, y: -9.81, z: 0 }); loose: Loose[] = []; private bank = 0; alpha = 0; onHit: (l: Loose, hard: number) => void = () => {}; onStep: ((dt: number) => void)[] = [];
  constructor() { this.world.timestep = STEP; }
  static ready = () => R.init();
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, groups = GROUP.place) { return this.world.createCollider(R.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setCollisionGroups(groups).setFriction(.8)); }
  hull(ms: T.Mesh[], s = 1) { const p: number[] = []; for (const m of ms) { const a = m.geometry.getAttribute('position'), k = Math.max(1, Math.floor(a.count / 700)); for (let i = 0; i < a.count; i += k) p.push(a.getX(i) * s, a.getY(i) * s, a.getZ(i) * s); } return R.ColliderDesc.convexHull(new Float32Array(p)); }
  still(ms: T.Mesh[], o: T.Object3D) { const d = this.hull(ms, o.scale.x); if (d) this.world.createCollider(d.setTranslation(o.position.x, o.position.y, o.position.z).setRotation(o.quaternion).setCollisionGroups(GROUP.thing).setFriction(.7)); }
  add(ms: T.Mesh[], o: T.Object3D, name: string, kilos: number, sound: string, groups = GROUP.loose) {
    const b = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(o.position.x, o.position.y, o.position.z).setRotation(o.quaternion).setLinearDamping(.15).setAngularDamping(.6).setCcdEnabled(kilos < 1).setSleeping(true)), d = this.hull(ms, o.scale.x);
    if (d) this.world.createCollider(d.setMass(kilos).setCollisionGroups(groups).setFriction(.75).setRestitution(sound === 'metal' ? .18 : .06), b);
    const l: Loose = { body: b, mesh: o, name, kilos, sound, a: o.position.clone(), b: o.position.clone(), qa: o.quaternion.clone(), qb: o.quaternion.clone(), fast: 0, quiet: .4, live: false }; this.loose.push(l); return l;
  }
  drop(l: Loose) { this.world.removeRigidBody(l.body); this.loose.splice(this.loose.indexOf(l), 1); l.mesh.removeFromParent(); }
  /** Fixed steps, so a thrown can lands the same on every machine. */
  tick(dt: number) {
    this.bank = Math.min(this.bank + dt, STEP * 5); while (this.bank >= STEP) { this.bank -= STEP; for (const f of this.onStep) f(STEP); this.world.step(); for (const l of this.loose) this.after(l); } this.alpha = this.bank / STEP;
    for (const l of this.loose) if (l.live) { l.mesh.position.lerpVectors(l.a, l.b, this.alpha); l.mesh.quaternion.slerpQuaternions(l.qa, l.qb, this.alpha); }
  }
  private after(l: Loose) {
    l.a.copy(l.b); l.qa.copy(l.qb); if (l.body.isSleeping()) { l.fast = 0; if (l.live && l.a.equals(l.b)) l.live = false; return; } l.live = true; l.b.copy(l.body.translation() as any); l.qb.copy(l.body.rotation() as any);
    const v = l.body.linvel(), s = Math.hypot(v.x, v.y, v.z), lost = l.fast - s; l.quiet -= STEP; if (lost > .55 && l.quiet <= 0) { l.quiet = .11; this.onHit(l, lost); } l.fast = s; // losing speed all at once is what an impact is
  }
  ray(from: T.Vector3, dir: T.Vector3, max: number, groups = GROUP.see) { const h = this.world.castRay(new R.Ray(from, dir), max, true, undefined, groups); return h ? h.timeOfImpact : max; }
  /** How far a ball of this size gets. */
  sweep(from: T.Vector3, dir: T.Vector3, r: number, max: number, groups = GROUP.see) { const h = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, new R.Ball(r), 0, max, true, undefined, groups); return h ? h.time_of_impact : max; }
  clear(a: T.Vector3, b: T.Vector3) { const d = b.clone().sub(a), n = d.length(); return this.ray(a, d.multiplyScalar(1 / n), n) > n - .06; }
}
