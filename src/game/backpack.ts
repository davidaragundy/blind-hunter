/** Kayla's school backpack: a scanned one (tools/backpack.py), cut along its own zip. Its front is +z, its straps are at -z, and it stands on y = 0. */
import { Group, Mesh, type Object3D, type Vector3 } from 'three'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
/** Where the front folds. */ const FOLD = [0, .194, .057] as const;
/** How far the front falls, in radians, when it is unzipped. */ const WIDE = 1.95;
export function backpack(g: GLTF): Object3D { const o = g.scene, leaf = o.getObjectByName('Lid')!, lid = new Group(); leaf.name = 'Leaf'; lid.name = 'Lid'; lid.position.set(...FOLD); o.add(lid); o.updateMatrixWorld(true); lid.attach(leaf); o.traverse((m) => { if (m instanceof Mesh) m.castShadow = m.receiveShadow = true; }); gape(o, 0); return o; }
/** k: 0 shut, 1 the front hanging open. */
export function gape(o: Object3D, k: number) { o.getObjectByName('Lid')!.rotation.x = WIDE * k; o.getObjectByName('Lining')!.visible = k > .01; }
/** Where the zip is, s: 0 at his left when it faces him, over the top, to 1 at his right. */
export function zipped(s: number, to: Vector3) { const a = Math.PI * 1.32 * (1 - s) - Math.PI * .16, n = Math.sin(a); return to.set(n < 0 ? Math.sign(Math.cos(a)) * .136 : Math.cos(a) * .136, .275 + n * (n < 0 ? .15 : .142), .032); }
