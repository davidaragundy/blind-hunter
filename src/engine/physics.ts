/** Rapier, with what the game needs around it: solid places, loose things that make noise when they land, and rays. */
import R from '@dimforge/rapier3d-compat'; import * as T from 'three';
export { R }; export const STEP = 1 / 60;
const g = (member: number, meets: number) => (member << 16) | meets;
/** 1 walls, 64 furniture as people bump into it, 1024 posts, 2 loose things, 4 you, 8 bodies that walk, 16 ragdolls, 32 doors held shut, 128 doors standing open or barred, which sound and sight pass, 256 the surfaces you see, 512 doors and drawers as you see them, 4096 the floor people walk on, 2048 what lies just under it, 8192 loose things too small to stop anybody: shins kick them aside. Things meet what you see; people, standing or fallen, meet simpler shapes, so nobody catches on a nail and a body costs little. */
const ROUGH = 1 | 64 | 1024 | 4096, SEEN = 1 | 256 | 512 | 2048;
export const GROUP = { place: g(1, 0xffff), thing: g(64, 0xffff), post: g(1024, 0xffff), floor: g(4096, 0xffff), fixed: g(64 | 256, 0xffff), under: g(2048, 2 | 16 | 8192), real: g(256, 2 | 8192), leaf: g(512, 2 | 8192), loose: g(2, SEEN | 2 | 4 | 8 | 16 | 8192), light: g(8192, SEEN | 2 | 8 | 16 | 8192), you: g(4, ROUGH | 2 | 8 | 32 | 128), walker: g(8, ROUGH | 4 | 32 | 128), limp: g(16, ROUGH | 32 | 128 | 2048 | 2 | 16 | 8 | 8192), /** A limb that is through a wall already. */ stuck: g(16, 4096 | 2048), chain: g(8192, SEEN | 2 | 8 | 16 | 8192), shins: g(8, 2 | 16 | 8192), shut: g(32, 4 | 8 | 16), bars: g(128, 4 | 8 | 16), see: g(4, ROUGH | 32), wall: g(4, 1 | 1024 | 4096), door: g(4, 32), /** What nobody sees or reaches through. */ walled: g(4, 1 | 32), solid: g(4, ROUGH) };
export type Loose = { body: R.RigidBody; mesh: T.Object3D; name: string; kilos: number; sound: string; /** From its middle to its furthest corner. */ r: number; a: T.Vector3; b: T.Vector3; qa: T.Quaternion; qb: T.Quaternion; live: boolean; /** Where it was when it last really moved, and how long ago. */ sat: T.Vector3; how: T.Quaternion; calm: number; slow: number; held: boolean; /** Speed before this step. */ v: T.Vector3; w: T.Vector3; /** What it is touching, and since when it was last heard. */ on: Map<number, { seen: number; heard: number }> };
/** One thing meeting another. into: metres a second straight into the surface just before, along: sliding over it. */
export type Contact = { a: Loose; /** The other one, if that is loose too. */ b: Loose | null; at: T.Vector3; /** Out of the surface it hit. */ n: T.Vector3; into: number; along: number };
/** Something that stands still, for the shapes things land on. */
export type Surface = { mesh: T.Mesh; box: T.Box3 };
const IDENTITY = new T.Matrix4(), CELL = 1, HOLLOW = /bowl|cup|_pan|pot_enamel|bucket|tyre/, REST = .08, TOUCH = .006, AROUND = [...Array(49)].map((_, i) => [i % 7 - 3, Math.floor(i / 7) - 3]).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])).slice(0, 29);
export class Physics {
  world = new R.World({ x: 0, y: -9.81, z: 0 }); loose: Loose[] = []; private bank = 0; alpha = 0; time = 0; onStep: ((dt: number) => void)[] = []; /** A new contact: once when they meet, and again only after they have been apart. */ onHit: (c: Contact) => void = () => {}; /** Every step that something slides or rolls over something else. rolls: it turns with the surface instead of scraping it. */ onRub: (c: Contact, rolls: boolean) => void = () => {};
  /** Everything that stands still, as it looks. Turned into shapes a metre at a time, only where something falls. */ surfaces: Surface[] = []; private cells = new Set<string>(); private by = new Map<number, Loose>(); /** Nothing is heard: things are only finding their places. */ private hush = false; /** Doors and drawers, which get their real shape when something loose comes near. */ movers: { reach: T.Box3; make: () => void }[] = [];
  constructor() { this.world.timestep = STEP; }
  static ready = () => R.init();
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, groups = GROUP.place) { return this.world.createCollider(R.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setCollisionGroups(groups).setFriction(.8)); }
  hull(ms: T.Mesh[], s = 1) { const p: number[] = []; for (const m of ms) { const a = m.geometry.getAttribute('position'), k = Math.max(1, Math.floor(a.count / 700)); for (let i = 0; i < a.count; i += k) p.push(a.getX(i) * s, a.getY(i) * s, a.getZ(i) * s); } return R.ColliderDesc.convexHull(new Float32Array(p)); }
  /** Bowls, cups, buckets and tyres: a bottom and a wall in eight pieces, so that what is inside is inside. */
  private hollow(ms: T.Mesh[], s: number) {
    const P: T.Vector3[] = [], box = new T.Box3(), seen = new Set<string>(); for (const m of ms) { const a = m.geometry.getAttribute('position'); for (let i = 0; i < a.count; i++) { const v = new T.Vector3().fromBufferAttribute(a, i).multiplyScalar(s), k = v.toArray().map((x) => Math.round(x * 500)).join(); if (!seen.has(k)) { seen.add(k); P.push(v); box.expandByPoint(v); } } }
    const c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()), R0 = Math.min(size.x, size.z) / 2, far = (v: T.Vector3) => Math.hypot(v.x - c.x, v.z - c.z), low = box.min.y + size.y * .3, sets: T.Vector3[][] = [P.filter((v) => far(v) < R0 * .75 && v.y < low)]; for (let i = 0; i < 8; i++) sets.push(P.filter((v) => { const a = ((Math.atan2(v.z - c.z, v.x - c.x) / Math.PI * 4 - i) % 8 + 8) % 8; return a < 1.15 && far(v) > R0 * .5; }));
    return sets.filter((q) => q.length > 5).flatMap((q) => { const d = R.ColliderDesc.convexHull(new Float32Array(q.flatMap((v) => v.toArray()))); return d ? [d] : []; });
  }
  /** A table is a top and legs, with room below for whoever crawls. */
  private table(ms: T.Mesh[], o: T.Object3D, groups: number) {
    const s = o.scale.x, P: T.Vector3[] = [], all = new T.Box3(); for (const m of ms) { const a = m.geometry.getAttribute('position'); for (let i = 0; i < a.count; i++) { const v = new T.Vector3().fromBufferAttribute(a, i).multiplyScalar(s); P.push(v); all.expandByPoint(v); } } const cloth = /cloth/.test(o.name), c = all.getCenter(new T.Vector3()), put = (b: T.Box3) => { const m = b.getCenter(new T.Vector3()).applyQuaternion(o.quaternion).add(o.position), h = b.getSize(new T.Vector3()).multiplyScalar(.5); this.world.createCollider(R.ColliderDesc.cuboid(Math.max(h.x, .01), Math.max(h.y, .01), Math.max(h.z, .01)).setTranslation(m.x, m.y, m.z).setRotation(o.quaternion).setCollisionGroups(groups).setFriction(.7)); };
    const top = all.clone(); top.min.y = all.max.y - (cloth ? .015 : .08); put(top); if (cloth) return; for (const x of [-1, 1]) for (const z of [-1, 1]) { const b = new T.Box3(); for (const v of P) if (v.y < all.max.y * .45 && (v.x - c.x) * x >= 0 && (v.z - c.z) * z >= 0) b.expandByPoint(v); if (!b.isEmpty()) { b.max.y = top.min.y; put(b); } }
  }
  still(ms: T.Mesh[], o: T.Object3D, groups = GROUP.thing) { if (/^(dining_table|wooden_table_02)/.test(o.name)) return this.table(ms, o, groups); const d = this.hull(ms, o.scale.x); if (d) this.world.createCollider(d.setTranslation(o.position.x, o.position.y, o.position.z).setRotation(o.quaternion).setCollisionGroups(groups).setFriction(.7)); }
  /** The real surfaces within r of here. Costs a millisecond or so the first time, nothing after that. */
  near(p: { x: number; y: number; z: number }, r: number) {
    for (let i = this.movers.length - 1; i >= 0; i--) if (this.movers[i].reach.distanceToPoint(p as T.Vector3) < r + .3) this.movers.splice(i, 1)[0].make();
    const c = (v: number) => Math.floor(v / CELL); for (let x = c(p.x - r); x <= c(p.x + r); x++) for (let y = c(p.y - r); y <= c(p.y + r); y++) for (let z = c(p.z - r); z <= c(p.z + r); z++) { const k = x + ',' + y + ',' + z; if (this.cells.has(k)) continue; this.cells.add(k); this.patch(new T.Box3(new T.Vector3(x, y, z).multiplyScalar(CELL), new T.Vector3(x + 1, y + 1, z + 1).multiplyScalar(CELL))); }
  }
  /** One more piece of floor or shelf made ready where you are, so nothing stutters when it is needed. Call it every frame. */
  ahead(you: T.Vector3) {
    const c = (v: number) => Math.floor(v / CELL), go = (x: number, y: number, z: number) => { if (this.cells.has(x + ',' + y + ',' + z)) return false; this.near({ x: x + .5, y: y + .5, z: z + .5 }, .4); return true; }, X = c(you.x), Z = c(you.z);
    for (const [i, k] of AROUND) for (const y of [0, -1, 1]) if (go(X + i, y, Z + k)) return;
  }
  private patch(box: T.Box3) {
    const p: number[] = [], v = new T.Vector3(), inv = new T.Matrix4(), local = new T.Box3(); for (const s of this.surfaces) {
      if (!s.box.intersectsBox(box) || !(s.mesh.geometry as any).boundsTree) continue; /* the story may have taken it down or cut it anew */ const m = s.mesh, still = m.matrixWorld.equals(IDENTITY); local.copy(box); if (!still) local.applyMatrix4(inv.copy(m.matrixWorld).invert());
      (m.geometry as any).boundsTree.shapecast({ intersectsBounds: (b: T.Box3) => b.intersectsBox(local), intersectsTriangle: (t: any) => { if (local.intersectsTriangle(t)) for (const q of [t.a, t.b, t.c]) { v.copy(q); if (!still) v.applyMatrix4(m.matrixWorld); p.push(v.x, v.y, v.z); } return false; } });
    }
    if (p.length) this.world.createCollider(R.ColliderDesc.trimesh(new Float32Array(p), Uint32Array.from({ length: p.length / 3 }, (_, i) => i)).setCollisionGroups(GROUP.real).setFriction(.8));
  }
  /** A door or drawer as it looks, on the body that carries it. */
  leaf(ms: T.Mesh[], pivot: T.Object3D, body: R.RigidBody) {
    const p: number[] = [], ix: number[] = [], v = new T.Vector3(), inv = pivot.matrixWorld.clone().invert(); for (const m of ms) { m.updateWorldMatrix(true, false); const k = inv.clone().multiply(m.matrixWorld), a = m.geometry.getAttribute('position'), i = m.geometry.index!, n = p.length / 3; for (let j = 0; j < a.count; j++) { v.fromBufferAttribute(a, j).applyMatrix4(k); p.push(v.x, v.y, v.z); } for (let j = 0; j < i.count; j++) ix.push(i.getX(j) + n); }
    this.world.createCollider(R.ColliderDesc.trimesh(new Float32Array(p), new Uint32Array(ix)).setCollisionGroups(GROUP.leaf).setFriction(.6), body);
  }
  /** shape: a better one than the skin pulled tight round it, for round things. */
  add(ms: T.Mesh[], o: T.Object3D, name: string, kilos: number, sound: string, groups = kilos < 3.5 ? GROUP.light : GROUP.loose, shape = HOLLOW.test(name) ? this.hollow(ms, o.scale.x) : undefined) {
    const b = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(o.position.x, o.position.y, o.position.z).setRotation(o.quaternion).setLinearDamping(.05).setAngularDamping(.5).setCcdEnabled(kilos < 1.5).setSleeping(true)), hull = shape ? null : this.hull(ms, o.scale.x), ds = shape ?? (hull ? [hull] : []), l: Loose = { body: b, mesh: o, name, kilos, sound, r: Math.max(.02, ...ms.map((m) => { const s = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere!); return (s.center.length() + s.radius) * o.scale.x; })), a: o.position.clone(), b: o.position.clone(), qa: o.quaternion.clone(), qb: o.quaternion.clone(), live: false, sat: o.position.clone(), how: o.quaternion.clone(), calm: 0, slow: 0, held: false, v: new T.Vector3(), w: new T.Vector3(), on: new Map() };
    for (const d of ds) { const c = this.world.createCollider(d.setMass(kilos / ds.length).setCollisionGroups(groups).setFriction(sound === 'metal' || sound === 'glass' ? .5 : .75).setRestitution(({ metal: .22, glass: .2, soft: .02 } as Record<string, number>)[sound] ?? .1), b); this.by.set(c.handle, l); } this.loose.push(l); return l;
  }
  drop(l: Loose) { for (let i = 0; i < l.body.numColliders(); i++) this.by.delete(l.body.collider(i).handle); this.world.removeRigidBody(l.body); this.loose.splice(this.loose.indexOf(l), 1); l.mesh.removeFromParent(); }
  /** Lets everything find the place it really rests in, before anybody looks: up to this many seconds. What would fall further than a hand's breadth goes back where it was, and is named. */
  settle(seconds: number, far: (l: Loose) => number = () => .12) { const fell: Loose[] = [];
    this.hush = true; const was = this.loose.map((l) => ({ l, p: l.b.clone(), q: l.qb.clone() })); for (const l of this.loose) l.body.wakeUp(); for (let t = 0; t < seconds; t += STEP) { this.step(); if (this.loose.every((l) => l.body.isSleeping())) break; }
    for (const { l, p, q } of was) { l.b.copy(l.body.translation() as any); l.qb.copy(l.body.rotation() as any); if (!(l.b.distanceTo(p) < far(l))) { fell.push(l); l.b.copy(p); l.qb.copy(q); l.body.setTranslation(p, false); l.body.setRotation(q, false); } l.body.setLinvel({ x: 0, y: 0, z: 0 }, false); l.body.setAngvel({ x: 0, y: 0, z: 0 }, false); l.body.sleep(); l.a.copy(l.b); l.qa.copy(l.qb); l.mesh.position.copy(l.b); l.mesh.quaternion.copy(l.qb); l.live = false; l.on.clear(); } this.hush = false; return fell;
  }
  private step() {
    this.time += STEP; for (const l of this.loose) if (!l.body.isSleeping()) { const v = l.v.copy(l.body.linvel() as any); l.w.copy(l.body.angvel() as any); this.near(l.b, l.r + v.length() * STEP * 2 + .02); } this.world.step(); for (const l of this.loose) this.after(l);
  }
  /** Fixed steps, so a thrown can lands the same on every machine. */
  tick(dt: number) {
    this.bank = Math.min(this.bank + dt, STEP * 5); while (this.bank >= STEP) { this.bank -= STEP; for (const f of this.onStep) f(STEP); this.step(); } this.alpha = this.bank / STEP;
    for (const l of this.loose) if (l.live && !l.held /* the picture of it does not tremble along */) { l.mesh.position.lerpVectors(l.a, l.b, this.alpha); l.mesh.quaternion.slerpQuaternions(l.qa, l.qb, this.alpha); }
  }
  /** So hard to move that it soon sleeps by itself, until something moves it. */ private hold(l: Loose, on: boolean) { l.held = on; l.calm = l.slow = 0; l.body.setLinearDamping(on ? 25 : .05); l.body.setAngularDamping(on ? 40 : .5); }
  private after(l: Loose) {
    l.a.copy(l.b); l.qa.copy(l.qb); if (l.body.isSleeping()) { if (l.live && l.a.equals(l.b)) l.live = false; l.on.clear(); return; } l.live = true; l.b.copy(l.body.translation() as any); l.qb.copy(l.body.rotation() as any); if (!this.hush) this.touch(l);
    if (l.sat.distanceToSquared(l.b) > 2.5e-5 || Math.abs(l.how.dot(l.qb)) < .9997) { l.sat.copy(l.b); l.how.copy(l.qb); l.calm = 0; } else l.calm += STEP; l.slow = l.v.lengthSq() < .04 && l.w.lengthSq() < 3 ? l.slow + STEP : 0; if (!l.held && (l.calm > .5 || l.slow > 1.8)) this.hold(l, true); else if (l.held && l.v.lengthSq() + l.w.lengthSq() * .002 > .05) this.hold(l, false); // trembling on the spot is lying still. Never body.sleep(): this Rapier lets go of what lies under a body put to sleep by hand, and it sinks through the floor
  }
  /** What it met in this step, and how. */
  private touch(l: Loose) {
    let rub: Contact | null = null, rolls = false; for (let i = 0; i < l.body.numColliders(); i++) { const c = l.body.collider(i); this.world.contactPairsWith(c, (o) => { const other = this.by.get(o.handle) ?? null; if (other === l) return; let best: Contact | null = null;
      this.world.contactPair(c, o, (m, flipped) => { const n = new T.Vector3().copy(m.normal() as any).multiplyScalar(flipped ? 1 : -1); for (let k = 0; k < m.numContacts(); k++) { if (m.contactDist(k) > TOUCH) continue; const at = new T.Vector3().copy((flipped ? m.localContactPoint2(k) : m.localContactPoint1(k)) as any).applyQuaternion(l.qb).add(l.b), v = l.w.clone().cross(at.clone().sub(l.b)).add(l.v); if (other) v.sub(other.w.clone().cross(at.clone().sub(other.b)).add(other.v)); const into = Math.max(0, -v.dot(n)), along = v.addScaledVector(n, into).length(); if (!best || into > best.into) best = { a: l, b: other, at, n, into, along }; } });
      const hit = best as Contact | null; if (!hit) return; const key = other ? 1e9 + this.loose.indexOf(other) : 0 /* one floor, however many pieces it is made of */, e = l.on.get(key); l.on.set(key, { seen: this.time, heard: e?.heard ?? -1 }); if ((!e || this.time - e.seen > REST / 2) && hit.into > .15) { const now = l.on.get(key)!; if (this.time - now.heard >= REST && !(other && other.on.get(1e9 + this.loose.indexOf(l))?.heard === this.time)) { now.heard = this.time; this.onHit(hit); } }
      if (!rub || hit.along > rub.along) { rub = hit; const go = Math.hypot(l.v.x, l.v.z); rolls = go > .1 && hit.along < go * .4; } }); }
    const r = rub as Contact | null; if (r && (r.along > .12 || rolls)) this.onRub(r, rolls);
  }
  ray(from: T.Vector3, dir: T.Vector3, max: number, groups = GROUP.see) { const h = this.world.castRay(new R.Ray(from, dir), max, true, undefined, groups); return h ? h.timeOfImpact : max; }
  /** How far a ball of this size gets. */
  sweep(from: T.Vector3, dir: T.Vector3, r: number, max: number, groups = GROUP.see) { const h = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, new R.Ball(r), 0, max, true, undefined, groups); return h ? h.time_of_impact : max; }
  clear(a: T.Vector3, b: T.Vector3) { const d = b.clone().sub(a), n = d.length(); return this.ray(a, d.multiplyScalar(1 / n), n) > n - .06; }
}
