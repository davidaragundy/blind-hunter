/** Light straight in the eyes: the head turns off it, the left arm comes up and the back of the hand covers the eyes. Laid over whatever the body is doing. */
import * as T from 'three';
const UP = new T.Vector3(0, 1, 0), at = (o: T.Object3D) => o.getWorldPosition(new T.Vector3());
/** Turns a bone in the world's terms, and brings everything below it along. */
function swing(b: T.Object3D, q: T.Quaternion) { const p = b.parent!.getWorldQuaternion(new T.Quaternion()); b.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); b.updateWorldMatrix(false, true); }
const part = (q: T.Quaternion, w: number) => new T.Quaternion().slerp(q, w), frame = (d: T.Vector3, n: T.Vector3) => { const s = new T.Vector3().crossVectors(n, d).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(s, new T.Vector3().crossVectors(d, s), d)); };
export function shield(bone: (n: string) => T.Object3D, light: T.Vector3, w: number, size: number, arm = true) {
  const head = bone('head'); head.updateWorldMatrix(true, true); const to = light.clone().sub(at(head)).setY(0).normalize(), left = new T.Vector3().crossVectors(UP, to);
  for (const [n, y, x] of [['spine_04', 7, 4], ['neck_01', 11, 6], ['head', 17, 11]] as const) swing(bone(n), new T.Quaternion().setFromAxisAngle(UP, -y * w * Math.PI / 180).multiply(new T.Quaternion().setFromAxisAngle(left, x * w * Math.PI / 180)));
  if (!arm) return;
  const a = bone('upperarm_l'), m = bone('lowerarm_l'), e = bone('hand_l'), m4 = head.matrixWorld.elements, eyes = at(head).add(new T.Vector3(m4[0], m4[1], m4[2]).normalize().multiplyScalar(.07 * size)).add(new T.Vector3(m4[8], m4[9], m4[10]).normalize().multiplyScalar(.09 * size));
  const A = at(a), M = at(m), E = at(e), goal = eyes.clone().addScaledVector(to, .10 * size).addScaledVector(left, .085 * size).addScaledVector(UP, -.035 * size), k = E.clone().lerp(goal, w).addScaledVector(to, .10 * Math.sin(Math.PI * w)); // out and up, not through the chest
  const la = A.distanceTo(M), lb = M.distanceTo(E), d = k.clone().sub(A), L = Math.min(d.length(), (la + lb) * .99); d.normalize(); const c = (la * la + L * L - lb * lb) / (2 * L), h = Math.sqrt(Math.max(0, la * la - c * c)), now = M.clone().sub(A), pole = now.addScaledVector(d, -now.dot(d)).normalize().lerp(left.clone().multiplyScalar(.8).addScaledVector(UP, -.75).addScaledVector(to, .25), w); pole.addScaledVector(d, -pole.dot(d)).normalize();
  const elbow = A.clone().addScaledVector(d, c).addScaledVector(pole, h), hand = A.clone().addScaledVector(d, L); swing(a, new T.Quaternion().setFromUnitVectors(M.clone().sub(A).normalize(), elbow.clone().sub(A).normalize())); const M2 = at(m); swing(m, new T.Quaternion().setFromUnitVectors(at(e).sub(M2).normalize(), hand.clone().sub(M2).normalize()));
  const E2 = at(e), i = at(bone('index_01_l')).sub(E2), p = at(bone('pinky_01_l')).sub(E2), f = at(bone('middle_01_l')).sub(E2).normalize(), palm = i.cross(p).normalize(), want = left.clone().multiplyScalar(-.9).addScaledVector(UP, .42).normalize(), out = to.clone().addScaledVector(want, -to.dot(want)).normalize();
  swing(e, part(frame(want, out).multiply(frame(f, palm.addScaledVector(f, -palm.dot(f)).normalize()).invert()), w));
}
/** The right hand up to a point in the world, elbow low, with whatever hangs from it. */
export function lift(bone: (n: string) => T.Object3D, goal: T.Vector3, w: number) {
  const a = bone('upperarm_r'), m = bone('lowerarm_r'), e = bone('hand_r'); a.updateWorldMatrix(true, true); const A = at(a), M = at(m), E = at(e), k = E.clone().lerp(goal, w), la = A.distanceTo(M), lb = M.distanceTo(E), d = k.sub(A), L = Math.min(d.length(), (la + lb) * .985); d.normalize(); const c = (la * la + L * L - lb * lb) / (2 * L), h = Math.sqrt(Math.max(0, la * la - c * c)), pole = M.clone().sub(A); pole.addScaledVector(d, -pole.dot(d)).normalize().lerp(new T.Vector3(0, -1, 0), w); pole.addScaledVector(d, -pole.dot(d)).normalize();
  const elbow = A.clone().addScaledVector(d, c).addScaledVector(pole, h), hand = A.clone().addScaledVector(d, L); swing(a, new T.Quaternion().setFromUnitVectors(M.clone().sub(A).normalize(), elbow.sub(A).normalize())); const M2 = at(m); swing(m, new T.Quaternion().setFromUnitVectors(at(e).sub(M2).normalize(), hand.sub(M2).normalize()));
}
/** Where something lies in his right hand: the middle of his fingers, y out of the palm, x along the fingers. */
export function inHand(bone: (n: string) => T.Object3D, up = .016) {
  const E = at(bone('hand_r')), f = at(bone('middle_01_r')).sub(E).normalize(), n = at(bone('index_01_r')).sub(E).cross(at(bone('pinky_01_r')).sub(E)).normalize(), tip = at(bone('middle_02_r')); n.addScaledVector(f, -n.dot(f)).normalize();
  return { p: tip.addScaledVector(n, up), q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(f, n, new T.Vector3().crossVectors(f, n))), f, n };
}
/** After lift: he holds the open hand out to somebody, palm up. way: where the fingers point. */
export function offer(bone: (n: string) => T.Object3D, way: T.Vector3, w: number, down = false) {
  const h = inHand(bone), to = way.clone().normalize(), up = UP.clone().addScaledVector(to, -to.y).normalize().multiplyScalar(down ? -1 : 1); swing(bone('hand_r'), part(frame(up, to).multiply(frame(h.n, h.f).invert()), w));
}
