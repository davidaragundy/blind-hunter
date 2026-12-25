/** People far off are drawn with about a third of their triangles. The points stay the same, only fewer are joined up, so skin, clothes and faces move exactly as they do close by. */
import * as T from 'three'; import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
type Pair = { g: T.BufferGeometry; full: T.BufferAttribute; lean: T.BufferAttribute };
/** Lets the game draw a frame when work done in the background has held it up for a few milliseconds. */ let since = 0; export async function breath() { const t = performance.now(); if (t - since < 5) return; if (t - since < 200) await new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); since = performance.now(); }
/** The lighter version by shape. Shadows are always drawn with it: a flame in the hand draws everybody six times over, and nobody sees the difference in a shadow. */ const light = new WeakMap<T.BufferGeometry, T.BufferAttribute>(), nothing = new T.BufferAttribute(new Uint16Array(0), 1);
const M = new T.Matrix4(), F = new T.Frustum(), ball = new T.Sphere(new T.Vector3(), 1.9); /** Bodies move out of their own measured box, so three draws them wherever they are. This looks where they really stand. */
const away = (o: T.SkinnedMesh, cam: T.Camera) => { const e = o.skeleton.bones[0]?.matrixWorld.elements; if (!e) return false; ball.center.set(e[12], e[13] + .5, e[14]); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); return !F.intersectsSphere(ball); };
let was: T.BufferAttribute | null = null; const swap = (g: T.BufferGeometry, to: T.BufferAttribute) => { was = g.index; g.index = to; }, back = (g: T.BufferGeometry) => { if (was) { g.index = was; was = null; } };
Object.assign(T.SkinnedMesh.prototype, {
  onBeforeShadow(this: T.SkinnedMesh, _r: unknown, _o: unknown, _c: unknown, cam: T.Camera, g: T.BufferGeometry) { const l = light.get(g); if (l) swap(g, away(this, cam) ? nothing : l); }, onAfterShadow(_r: unknown, _o: unknown, _c: unknown, _s: unknown, g: T.BufferGeometry) { back(g); },
  onBeforeRender(this: T.SkinnedMesh, _r: unknown, _s: unknown, cam: T.Camera, g: T.BufferGeometry) { if (light.has(g) && !this.name.match(/_[LR]$/) && away(this, cam)) swap(g, nothing); }, onAfterRender(_r: unknown, _s: unknown, _c: unknown, g: T.BufferGeometry) { back(g); },
});
const all = new WeakMap<T.Object3D, { pairs: Pair[]; on: boolean }>();
/** Works out the lighter version, about 50 ms for one person, once when they are loaded. */
export async function thin(root: T.Object3D) {
  await S.ready; const pairs: Pair[] = [], ms: any[] = []; root.traverse((o) => { ms.push(o); }); for (const o of ms) { await breath();
    const g = o.geometry as T.BufferGeometry, full = g?.index; if (!full || full.count < 1500) continue; const a = g.getAttribute('position'), P = new Float32Array(a.count * 3), ix = new Uint32Array(full.count); for (let i = 0; i < a.count; i++) { P[i * 3] = a.getX(i); P[i * 3 + 1] = a.getY(i); P[i * 3 + 2] = a.getZ(i); } for (let i = 0; i < ix.length; i++) ix[i] = full.getX(i);
    const layer = !/Head|Hair|Beard/.test(o.material.name), [r] = S.simplify(ix, P, 3, Math.floor(ix.length / (layer ? 6 : 12)) * 3, layer ? .002 : .01); /* what is worn over something else stays closer to its shape, or the skin would come through */ if (r.length < ix.length * .7) { const lean = new T.BufferAttribute(a.count > 65535 ? r : new Uint16Array(r), 1); pairs.push({ g, full, lean }); light.set(g, lean); }
  } all.set(root, { pairs, on: false });
}
/** d: how far off the nearest one of them is, as large as it looks. from: where the lighter version takes over. */
export function lean(root: T.Object3D, d: number, from: number) { const t = all.get(root); if (!t) return; const on = d > (t.on ? from - .4 : from); if (on === t.on) return; t.on = on; for (const p of t.pairs) p.g.setIndex(on ? p.lean : p.full); }
