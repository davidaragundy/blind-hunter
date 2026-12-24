/** People far off are drawn with about a third of their triangles. The points stay the same, only fewer are joined up, so skin, clothes and faces move exactly as they do close by. */
import * as T from 'three'; import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
type Pair = { g: T.BufferGeometry; full: T.BufferAttribute; lean: T.BufferAttribute };
/** Lets the game draw a frame when work done in the background has held it up for a few milliseconds. */ let since = 0; export async function breath() { const t = performance.now(); if (t - since < 5) return; if (t - since < 200) await new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); since = performance.now(); }
const all = new WeakMap<T.Object3D, { pairs: Pair[]; on: boolean }>();
/** Works out the lighter version, about 50 ms for one person, once when they are loaded. */
export async function thin(root: T.Object3D) {
  await S.ready; const pairs: Pair[] = [], ms: any[] = []; root.traverse((o) => { ms.push(o); }); for (const o of ms) { await breath();
    const g = o.geometry as T.BufferGeometry, full = g?.index; if (!full || full.count < 1500) continue; const a = g.getAttribute('position'), P = new Float32Array(a.count * 3), ix = new Uint32Array(full.count); for (let i = 0; i < a.count; i++) { P[i * 3] = a.getX(i); P[i * 3 + 1] = a.getY(i); P[i * 3 + 2] = a.getZ(i); } for (let i = 0; i < ix.length; i++) ix[i] = full.getX(i);
    const layer = !/Head|Hair|Beard/.test(o.material.name), [r] = S.simplify(ix, P, 3, Math.floor(ix.length / (layer ? 6 : 12)) * 3, layer ? .002 : .01); /* what is worn over something else stays closer to its shape, or the skin would come through */ if (r.length < ix.length * .7) pairs.push({ g, full, lean: new T.BufferAttribute(a.count > 65535 ? r : new Uint16Array(r), 1) });
  } all.set(root, { pairs, on: false });
}
/** d: how far off the nearest one of them is, as large as it looks. from: where the lighter version takes over. */
export function lean(root: T.Object3D, d: number, from: number) { const t = all.get(root); if (!t) return; const on = d > (t.on ? from - .4 : from); if (on === t.on) return; t.on = on; for (const p of t.pairs) p.g.setIndex(on ? p.lean : p.full); }
