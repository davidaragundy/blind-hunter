/** A chained door. One shot anywhere near it breaks the chain; then it opens by itself, or something throws it open first. */
import * as T from 'three'; import { GROUP } from '../engine/physics'; import type { Level, LevelData } from './level'; import { Hinge } from './knocks'; import type { Sound } from '../engine/audio'; import { clamp, DEG, flat, heading, turnTo, yawOf } from '../engine/maths'; import type { Collider } from '@dimforge/rapier3d-compat';
export class Door {
  broken = false; /** Only the story opens it. Shooting it is still noticed, in tried. */ locked = false; tried = 0; yaw = 0; private since = 0; private burst = false; private spin = 0; private creaked = false; private sings: Hinge | null = null; private pivot = new T.Group(); private guard: Collider | null; private chain?: T.Mesh; middle: T.Vector3; name: string; private along: T.Vector3; private side: T.Vector3;
  constructor(private d: LevelData['doors'][0], private level: Level, private sound: Sound) {
    const [x, z] = d.hinge; this.name = d.leaf; this.along = heading(d.toward ?? 90); this.side = heading((d.toward ?? 90) + 90 * (d.swing ?? 1)); const a = this.along, s = this.side, far = (t: number, o: number) => new T.Vector3(x + a.x * t + s.x * o, 0, z + a.z * t + s.z * o), leaf = level.named.get(d.leaf)!; this.pivot.position.set(x, 0, z); level.root.add(this.pivot); this.pivot.add(leaf); leaf.position.set(0, 0, 0); this.middle = far(d.width / 2, 0).setY(1.1); this.chain = d.chain ? level.named.get(d.chain) : undefined; if (this.chain) this.chain.position.copy(far(d.width / 2, .115)).setY(1.02);
    const placed = (m: T.Mesh, local: T.Vector3) => { const c = m.geometry.boundingBox!.getCenter(new T.Vector3()); return flat(c, this.middle) < flat(c, local); }; if (placed(leaf, this.middle.clone().sub(this.pivot.position))) leaf.position.set(-x, 0, -z); if (this.chain && placed(this.chain, new T.Vector3())) this.chain.position.set(0, 0, 0); // some are drawn in place, some around their own hinge
    const p = far(-.06, .05), q = far(d.width + .06, -.12); this.guard = level.phys.box(Math.min(p.x, q.x), 0, Math.min(p.z, q.z), Math.max(p.x, q.x), d.height, Math.max(p.z, q.z), d.bars ? GROUP.bars : GROUP.shut); this.locked = !!d.locked;
  }
  /** Pointing at it is enough, even with a post in the way: a locked door must never be a riddle. */
  aimed(from: T.Vector3, yaw: number) { const dx = this.middle.x - from.x, dz = this.middle.z - from.z, n = Math.hypot(dx, dz); return !this.broken && n < 9 && Math.abs(from.y - this.middle.y) < 2.2 && Math.abs(turnTo(yaw, yawOf({ x: dx, z: dz }))) < Math.atan2(.6, n) / DEG + 5 && this.level.phys.clear(from, this.middle); }
  /** Opens it without a shot, for the story. */ unlock() { if (!this.broken) { this.broken = true; this.since = 1.6; } }
  break() {
    if (this.broken) return; this.sound.play('lock', this.middle, this.locked ? .6 : 1); if (this.locked) { this.tried++; return; } this.broken = true; this.since = 0; const c = this.chain; if (!c) return; this.sound.play('chains', this.middle, .9, { delay: .03 }); const s = this.side;
    const g = new T.Group(), b = c.geometry.boundingBox!.getCenter(new T.Vector3()); c.geometry = c.geometry.clone().translate(-b.x, -b.y, -b.z); g.position.copy(b).add(c.position); g.position.addScaledVector(s, .16); this.level.root.add(g); c.position.set(0, 0, 0); g.add(c); const l = this.level.phys.add([c], g, 'chain', 4, 'none', GROUP.chain); l.body.wakeUp(); l.live = true; l.body.setLinvel({ x: s.x * .85, y: .4, z: s.z * .85 }, true); l.body.setAngvel({ x: .4, y: 0, z: 2.4 }, true);
  }
  get open() { return this.yaw > 55; }
  /** walkers: living things, for anything that comes through it at speed. */
  tick(dt: number, walkers: T.Vector3[]) {
    if (!this.broken) return; this.since += dt; const full = this.d.open;
    if (!this.burst && this.yaw < full * .8) for (const w of walkers) { const dx = w.x - this.middle.x, dz = w.z - this.middle.z, x = -(dx * this.side.x + dz * this.side.z); if (x > 0 && x < 1.4 && Math.abs(dx * this.along.x + dz * this.along.z) < .75) { this.burst = true; this.sings?.turn(0, 1); this.spin = 620; this.sound.play('doorSlam', this.middle, 1); break; } }
    if (this.burst) { if (Math.abs(this.spin) > 4) { this.yaw += this.spin * dt; this.spin *= Math.exp(-1.6 * dt); if (this.yaw > full + 6) { this.yaw = full + 6; this.spin *= -.16; } if (this.spin < 0 && this.yaw < full - 6) this.spin = 0; } }
    else { const t = clamp((this.since - 1.6) / 3.2); if (t > 0 && !this.creaked) { this.creaked = true; if (this.d.creak && this.d.creak !== 'doorCreak') this.sound.play(this.d.creak, this.middle, .9); else this.sings = new Hinge(this.sound, 'doorCreak', () => this.middle, 1); } const was = this.yaw; this.yaw = full * (t < .5 ? .5 * (2 * t) ** 2.2 : 1 - .5 * (2 - 2 * t) ** 2.2); this.sings?.turn(dt ? (this.yaw - was) / dt : 0, dt); }
    this.pivot.rotation.y = -this.yaw * DEG * (this.d.swing ?? 1); if (this.open && this.guard) { this.level.phys.world.removeCollider(this.guard, true); this.guard = null; }
  }
}
