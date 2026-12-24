/** The gun belt that came with the .38: where the gun sits in it, and how it lies when nobody wears it. */
import * as T from 'three'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'; import { Revolver } from './revolver';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
/** Nought is the middle of the belt, his left +x, ahead +z. The .38 in its holster: the grip up and back, the barrel down. */ export const HOLSTER = { p: V(-.150, .028, .080), q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(...(() => { const x = V(-.049, -.221, .005).normalize(), z = x.clone().cross(V(0, 0, 1)).normalize(); return [x, z.clone().cross(x), z] as [T.Vector3, T.Vector3, T.Vector3]; })())) };
/** Folded flat with the gun in it, its holster up (+z). */
export function folded(belt: GLTF, gun: GLTF, rounds: number) {
  const o = new T.Group(), turned = new T.Group(), top = new T.Group(), under = new T.Group(), r = new Revolver(gun); r.fill(rounds); r.tick(0); r.root.position.copy(HOLSTER.p); r.root.quaternion.copy(HOLSTER.q); for (const k of belt.scene.clone(true).children.slice()) (k.name === 'Holster' ? top : under).add(k); top.add(r.root);
  for (const g of [top, under]) { g.rotation.y = Math.PI / 2; const f = new T.Group(); f.add(g); o.add(f); } under.parent!.scale.set(.55, 1, .12); under.parent!.position.x = .06; top.parent!.position.z = -.105; o.traverse((k: any) => { if (k.isMesh) k.castShadow = k.receiveShadow = true; }); turned.add(o); { const c = new T.Box3().setFromObject(o).getCenter(V()); o.position.set(-c.x, -c.y, 0); } return turned;
}
