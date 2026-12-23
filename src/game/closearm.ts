/** Arlie's right arm in full detail (people/arm.glb), worn in place of his own when it is a hand's width from your eyes. Same bones, so it follows whatever clip he plays. */
import * as T from 'three'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'; import { softSkin } from './face';
const ARM = /^(lowerarm|hand|thumb|index|middle|ring|pinky)_.*r$/;
export class CloseArm {
  private mine: T.SkinnedMesh[] = []; private cut: { o: T.SkinnedMesh; whole: T.BufferGeometry; less: T.BufferGeometry }[] = [];
  constructor(g: GLTF, body: T.SkinnedMesh[], bones: Map<string, T.Object3D>, root: T.Object3D) {
    g.scene.updateMatrixWorld(true); g.scene.traverse((o: any) => { if (!o.isSkinnedMesh) return; const s = o as T.SkinnedMesh, m = new T.SkinnedMesh(s.geometry, s.material); m.name = s.name; m.frustumCulled = false; m.castShadow = s.name !== 'Hairs'; m.receiveShadow = true; for (const k of [s.material].flat()) if (k.name === 'Male_Body') softSkin(k); root.add(m); m.bind(new T.Skeleton(s.skeleton.bones.map((b) => bones.get(b.name) as T.Bone), s.skeleton.boneInverses), s.bindMatrix); this.mine.push(m); });
    for (const o of body) if (o.name === 'Male_Body' || o.name === 'Shirt') this.cut.push({ o, whole: o.geometry, less: without(o) }); this.show(true);
  }
  show(on: boolean) { for (const m of this.mine) m.visible = on; for (const c of this.cut) c.o.geometry = on ? c.less : c.whole; }
  dispose() { this.show(false); for (const m of this.mine) m.removeFromParent(); for (const c of this.cut) c.less.setIndex(null); }
}
/** The same mesh without the right arm from the middle of the upper arm down. */
function without(o: T.SkinnedMesh) {
  const g = o.geometry, B = o.skeleton.bones, up = B.findIndex((b) => b.name === 'upperarm_r'), low = B.find((b) => b.name === 'lowerarm_r')!, side = low.position.clone().normalize(), far = low.position.length() * .5, M = o.skeleton.boneInverses[up].clone().multiply(o.bindMatrix);
  const P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), I = g.index!, v = new T.Vector3(), gone = new Uint8Array(P.count), keep: number[] = [];
  for (let i = 0; i < P.count; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > w) { w = W.getComponent(i, k); b = J.getComponent(i, k); } gone[i] = ARM.test(B[b].name) || (b === up && v.fromBufferAttribute(P, i).applyMatrix4(M).dot(side) > far) ? 1 : 0; }
  for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (!(gone[a] && gone[b] && gone[c])) keep.push(a, b, c); }
  const n = new T.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.morphAttributes = g.morphAttributes; n.morphTargetsRelative = g.morphTargetsRelative; n.boundingSphere = g.boundingSphere; n.boundingBox = g.boundingBox; n.setIndex(keep); return n;
}
