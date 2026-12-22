/** Builds a place out of its JSON: walls, furniture, loose things, doors, ways to walk. See tools/levels/room.mjs for how one is made. */
import * as T from 'three'; import { plain, type Assets } from '../engine/assets'; import { GROUP, Physics, R } from '../engine/physics'; import { Nav, type P2 } from '../engine/nav'; import type { Sound } from '../engine/audio'; import { clamp } from '../engine/maths';
export type PropAt = { n: string; p: number[]; q: number[]; s?: number; kilos?: number; sound?: string };
export type LevelData = { shell: string; walk: number[][]; height: number; wet: string[]; start: { p: number[]; yaw: number }; /** toward: which way the shut leaf runs from its hinge, 90 unless given. It opens to the right of that, or to the left with swing -1. locked: only the story opens it. */ doors: { leaf: string; chain?: string; hinge: number[]; width: number; height: number; open: number; toward?: number; swing?: number; locked?: boolean }[]; /** Posts too thin for the walk rectangles: x0, z0, x1, z1. */ posts?: number[][]; /** What steps sound like in a rectangle: x0, z0, x1, z1, sound. The last one you stand in counts; elsewhere it is pstep. */ ground?: [number, number, number, number, string][]; /** Fences and rails, which stop bodies but not sound: x0, z0, x1, z1, height. */ solid?: number[][]; enemies: { p: number[]; yaw: number }[]; props: PropAt[] };
export class Level {
  phys = new Physics(); root = new T.Group(); nav: Nav; /** What a bullet can hit, and how to find the thing it belongs to. */ targets: T.Mesh[] = []; named = new Map<string, T.Mesh>(); private caster = new T.Raycaster();
  private constructor(public data: LevelData, private scene: T.Scene, private sound: Sound) { scene.add(this.root); }
  static async fetch(file: string, assets: Assets) { assets.props = await assets.json('props/props.json'); const d: LevelData = await assets.json(file); await Promise.all([assets.model(d.shell), ...[...new Set(d.props.map((p) => p.n))].map((n) => assets.prop(n))]); }
  static async load(file: string, assets: Assets, scene: T.Scene, sound: Sound) {
    assets.props = await assets.json('props/props.json'); const data: LevelData = await assets.json(file), l = new Level(data, scene, sound), [shell] = await Promise.all([assets.model(data.shell), ...[...new Set(data.props.map((p) => p.n))].map((n) => assets.prop(n))]);
    const parts: T.Mesh[] = []; shell.scene.updateMatrixWorld(true); shell.scene.traverse((o: any) => { if (o.isMesh) parts.push(o); });
    for (const o of parts) {
      const name = o.name || o.parent!.name; if (!o.userData.plain) { o.userData.plain = plain(o.geometry, o.matrixWorld); o.userData.mat = (o.material as T.Material).name; } const m = new T.Mesh(o.userData.plain, await assets.surface(o.userData.mat, data.wet.includes(name))); m.name = name; m.receiveShadow = true; m.castShadow = /Timbers|Door|Chain|Post/.test(name); l.root.add(m); l.targets.push(m); l.named.set(name, m);
    }
    for (const p of data.props) {
      const o = new T.Group(), ms = await assets.prop(p.n); o.name = p.n; o.position.fromArray(p.p); o.quaternion.fromArray(p.q); o.scale.setScalar(p.s ?? 1); for (const m of ms) { m.castShadow = m.receiveShadow = true; o.add(m); l.targets.push(m); } l.root.add(o); o.updateMatrixWorld(true);
      if (p.kilos) { const b = l.phys.add(ms, o, p.n, p.kilos, p.sound ?? 'wood'); for (const m of ms) m.userData.loose = b; } else { l.phys.still(ms, o); o.traverse((k) => { k.matrixAutoUpdate = false; }); }
    }
    l.walls(); l.phys.onHit = (b, hard) => { const v = clamp(hard / 5, .06, 1), at = b.mesh.position; if (b.sound === 'metal') sound.play(b.kilos < 1 ? 'casing' : 'pipe', at, v * (b.kilos < 1 ? .7 : .5), { pitch: .12 }); else if (b.sound === 'soft') sound.play('bump', at, v * .5, { pitch: .15 }); else if (b.sound === 'wood') sound.play('woodHit', at, v * .7, { pitch: .12 }); l.noise(at, 1.5 + hard); };
    sound.route = (from) => l.hear(from); sound.far = (d) => l.phys.ray(new T.Vector3(l.ear.x, l.ear.y, l.ear.z), d, 15, GROUP.see); return l;
  }
  /** Everything outside the walkable rectangles is solid. Boxes, so nothing ever catches on the relief of a wall. */
  private walls() {
    const r = this.data.walk, H = 3, xs = [...new Set([...r.flatMap((a) => [a[0], a[2]]), Math.min(...r.map((a) => a[0])) - .6, Math.max(...r.map((a) => a[2])) + .6])].sort((a, b) => a - b), zs = [...new Set([...r.flatMap((a) => [a[1], a[3]]), Math.min(...r.map((a) => a[1])) - .6, Math.max(...r.map((a) => a[3])) + .6])].sort((a, b) => a - b);
    this.phys.box(xs[0], -.5, zs[0], xs.at(-1)!, 0, zs.at(-1)!); for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2; if (!r.some((a) => x > a[0] && x < a[2] && z > a[1] && z < a[3])) this.phys.box(xs[i], 0, zs[j], xs[i + 1], H, zs[j + 1]); }
    for (const p of this.data.posts ?? []) this.phys.box(p[0], 0, p[1], p[2], H, p[3]);
    for (const p of this.data.solid ?? []) this.phys.box(p[0], 0, p[1], p[2], p[4], p[3], GROUP.thing);
    this.phys.world.step(); const body = new R.Capsule(.5, .27); this.nav = new Nav(r, (x, z) => !!this.phys.world.intersectionWithShape({ x, y: .85, z }, { x: 0, y: 0, z: 0, w: 1 }, body, undefined, GROUP.solid, undefined, undefined, (c) => !c.parent()));
  }
  ear: P2 & { y: number } = { x: 0, y: 1.6, z: 0 }; /** Told about every noise, so things that hunt can hear it. */ onNoise: (at: T.Vector3, radius: number) => void = () => {}; noise(at: T.Vector3, radius: number) { this.onNoise(at, radius); }
  underfoot(p: P2) { return this.data.ground?.filter((g) => p.x > g[0] && p.x < g[2] && p.z > g[1] && p.z < g[3]).at(-1)?.[4] ?? 'pstep'; }
  private hear(from: T.Vector3) {
    const e = new T.Vector3(this.ear.x, this.ear.y, this.ear.z), d = e.distanceTo(from); if (d < .3) return null; const straight = from.clone().sub(e).normalize(), shut = (a: T.Vector3, b: T.Vector3) => { const v = b.clone().sub(a), n = v.length(); return n > .1 && this.phys.ray(a, v.multiplyScalar(1 / n), n, GROUP.door) < n - .05; };
    if (this.phys.ray(e, straight, d, GROUP.wall) > d - .35) return shut(e, from) ? { at: from, dist: d, through: .6 } : null; const way = this.nav.path(this.ear, from); if (!way || way.length < 2) return { at: from, dist: d, through: way ? .35 : 1 };
    const len = Nav.length(this.ear, way), c = way[0], dir = new T.Vector3(c.x - e.x, from.y - e.y, c.z - e.z), real = straight, closed = way.some((p, i) => shut(new T.Vector3(i ? way[i - 1].x : e.x, 1.2, i ? way[i - 1].z : e.z), new T.Vector3(p.x, 1.2, p.z))), bent = clamp((len - d) / 1.2); return { at: e.clone().add(dir.normalize().lerp(real, .45 * (1 - bent))), dist: len, through: Math.min(1, .3 + .5 * bent + (closed ? .35 : 0)) }; // round a corner it dulls; the more it bends, the more
  }
  /** What a line hits, on the real surface rather than on the rough shape physics uses. */
  shoot(from: T.Vector3, dir: T.Vector3, max = 30) { this.caster.set(from, dir); this.caster.far = max; (this.caster as any).firstHitOnly = true; const h = this.caster.intersectObjects(this.targets, false)[0]; if (!h) return null; return { point: h.point, normal: h.face!.normal.clone().transformDirection(h.object.matrixWorld), mesh: h.object as T.Mesh, distance: h.distance }; }
  close() { this.root.traverse((o: any) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); this.root.removeFromParent(); this.phys.world.free(); this.sound.route = () => null; }
}
