/** Drema's old .38: the drum, the hammer and the trigger, and where a hand holds it. */
import * as T from 'three'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'; import { clamp, DEG, ease } from '../engine/maths';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
/** The muzzle is its +x, up is +y. */ export const MUZZLE = V(.114, 0, 0), GRIP = V(-.0185, -.040, 0);
/** What each moving part turns about. */ const PIVOT: Record<string, [number, number, number]> = { Drum: [.0126, -.0125, 0], Crane: [.0737, -.0382, -.0038], Trigger: [.0176, -.04, 0], Hammer: [-.0075, -.0264, 0] };
export class Revolver {
  root = new T.Group(); private part = new Map<string, T.Object3D>(); private yoke = new T.Group(); private turn = 0; private to = 0; /** How far the drum is swung out. */ out = 0; /** The trigger, 0 to 1. */ pull = 0; /** The hammer, 0 to 1. */ cock = 0; private bullets: T.Object3D[] = []; private kick = 0; private speed = 0;
  constructor(g: GLTF) {
    const s = g.scene.clone(true); s.updateMatrixWorld(true); const all: T.Mesh[] = []; s.traverse((o: any) => { if (o.isMesh) { all.push(o); const m = o.material as T.MeshStandardMaterial; o.castShadow = o.receiveShadow = true; if (!m.userData.oiled) { m.userData.oiled = true; m.envMapIntensity = 14; m.metalness = .7; if ((o.name + o.parent?.name).includes('Round')) { /* brass catches whatever light there is: how many are left has to be seen at a glance */ m.envMapIntensity = 20; m.metalness = .6; m.color.setRGB(1.75, 1.4, .9); } } } });
    for (const n of ['Frame', 'Drum', 'Crane', 'Trigger', 'Hammer', ...[0, 1, 2, 3, 4, 5].map((i) => 'Round' + i)]) { const o = all.find((m) => m.name === n || m.parent?.name === n); if (!o) throw new Error('revolver: no ' + n); const p = V(), q = new T.Quaternion(), k = V(); o.matrixWorld.decompose(p, q, k); const h = new T.Group(); h.position.set(...(PIVOT[n] ?? (n.startsWith('Round') ? PIVOT.Drum : [0, 0, 0]))); o.removeFromParent(); o.position.copy(p).sub(h.position); o.quaternion.copy(q); o.scale.copy(k); h.add(o); this.part.set(n, h); if (n !== 'Drum' && n !== 'Crane' && !n.startsWith('Round')) this.root.add(h); }
    const c = this.part.get('Crane')!, d = this.part.get('Drum')!; this.yoke.position.copy(c.position); this.root.add(this.yoke); for (const o of [c, d]) { o.position.sub(this.yoke.position); this.yoke.add(o); } for (let i = 0; i < 6; i++) { const r = this.part.get('Round' + i)!; r.position.set(0, 0, 0); d.add(r); this.bullets.push(r); }
  }
  /** That many rounds left, the next ones to come up. */ fill(n: number) { this.bullets.forEach((r, i) => { r.visible = i >= 1 && i <= n; }); this.turn = this.to = 0; }
  /** The drum moves on by one, as far as the trigger has come. */ index(k: number) { this.turn = this.to + k * 60; } next() { this.to = this.turn = this.to + 60; }
  /** A jolt: up and back. */ jolt(k = 1) { this.speed += 25 * k; }
  get lift() { return this.kick; }
  tick(dt: number) { this.speed += (-this.kick * 260 - this.speed * 21) * dt; this.kick = clamp(this.kick + this.speed * dt, -.1, 1); this.yoke.rotation.x = -ease(this.out) * 82 * DEG; this.part.get('Drum')!.rotation.x = -this.turn * DEG; this.part.get('Trigger')!.rotation.z = -this.pull * 17 * DEG; this.part.get('Hammer')!.rotation.z = this.cock * 38 * DEG; }
  world(p: T.Vector3) { return this.root.localToWorld(p.clone()); }
}
