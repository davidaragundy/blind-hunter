/** What can be seen from where. tools/see.mjs works it out beforehand for every half metre he can stand on, with all doors open; here only that is drawn. Big pieces are cut into lumps first, so a wall round the whole house is not drawn for one corner of it. */
import * as T from 'three';
/** Triangles in a lump, about. */ const LUMP = 2600;
/** Pieces of a mesh that lie together, as [first triangle, how many]. The search tree already sorted them so. */
function lumps(g: T.BufferGeometry): [number, number][] {
  const all: { depth: number; from: number; n: number }[] = []; (g as any).boundsTree.traverse((depth: number, leaf: boolean, _: unknown, from: number, n: number) => { all.push({ depth, from: leaf ? from : -1, n: leaf ? n : 0 }); });
  const out: [number, number][] = []; let i = 0; const walk = (): [number, number] => { const me = all[i++]; if (me.from >= 0) return [me.from, me.n]; const kept: [number, number][] = []; while (i < all.length && all[i].depth > me.depth) kept.push(walk()); const n = kept.reduce((a, k) => a + k[1], 0); if (n <= LUMP && kept.every((k) => k[1])) /* only what lies side by side: with a neighbour already cut off, the rest is not one run */ return [kept.find((k) => k[1])?.[0] ?? 0, n]; for (const k of kept) if (k[1]) out.push(k); return [0, 0]; };
  const last = walk(); if (last[1]) out.push(last); return out.sort((a, b) => a[0] - b[0]);
}
/** Everything that gets drawn by itself: whole meshes, and lumps of the big ones. The lumps hang on their mesh, look like it and go where it goes; the mesh itself is kept for shots and for light, but not drawn. */
export function split(meshes: T.Mesh[], whole: (m: T.Mesh) => boolean) {
  const out: T.Mesh[] = [], size = new T.Vector3();
  for (const m of meshes) {
    const g = m.geometry, n = g.index!.count / 3; if (n < LUMP * 1.6 || Math.max(...g.boundingBox!.getSize(size).toArray()) < 2.4 || whole(m)) { out.push(m); continue; }
    const parts = lumps(g); if (parts.length < 2) { out.push(m); continue; } const ix = g.index!.array, P = g.getAttribute('position'), v = new T.Vector3();
    for (const [from, count] of parts) {
      const k = new T.BufferGeometry(); for (const a in g.attributes) k.setAttribute(a, g.attributes[a]); k.setIndex(new T.BufferAttribute((ix as Uint32Array).slice(from * 3, (from + count) * 3), 1)); const box = k.boundingBox = new T.Box3(); for (let i = 0; i < count * 3; i++) box.expandByPoint(v.fromBufferAttribute(P, k.index!.array[i])); k.boundingSphere = box.getBoundingSphere(new T.Sphere());
      const o = new T.Mesh(k); for (const p of ['material', 'castShadow', 'receiveShadow', 'renderOrder'] as const) Object.defineProperty(o, p, { get: () => m[p], set: () => {}, configurable: true }); o.name = ''; o.raycast = () => {}; o.userData.lump = true; o.matrixAutoUpdate = false; m.add(o); o.updateMatrixWorld(true); out.push(o);
    }
    m.layers.set(HID);
  }
  return out;
}
/** A layer no camera looks at. Not `visible`, which the story uses for its own ends. */ export const HID = 1; /** What he can't see but a light can: it throws shadows and is not drawn. */ export const LIT = 2; const BOX = new T.Box3();
/** So that a file made for another version of the place is never used. */
export const mark = (pieces: T.Mesh[]) => { let h = 2166136261; for (const m of pieces) h = Math.imul(h ^ m.geometry.index!.count, 16777619) >>> 0; return h; };
/** The file: "BHV1", mark, pieces, cells, x0, z0, step, columns, rows; which cell each square is (65535 none); then for each cell a bit for every piece, and a bit for every cell. */
export class Seen {
  private n: number; private cells: number; private x0: number; private z0: number; private step: number; private nx: number; private nz: number; private of: Uint16Array; private bits: Uint8Array; private wide: number; private far: number; private now = -2; private also = -2; /** Where each piece was when this was worked out. */ private home: Float32Array; private moved: Uint8Array;
  private constructor(b: ArrayBuffer, private pieces: T.Mesh[]) { const d = new DataView(b), u = (i: number) => d.getUint32(i * 4, true), f = (i: number) => d.getFloat32(i * 4, true); this.n = u(2); this.cells = u(3); this.x0 = f(4); this.z0 = f(5); this.step = f(6); this.nx = u(7); this.nz = u(8); this.of = new Uint16Array(b, 36, this.nx * this.nz); this.bits = new Uint8Array(b, 36 + this.nx * this.nz * 2); this.wide = this.n + 7 >> 3; this.far = this.cells + 7 >> 3; this.home = new Float32Array(this.n * 3); this.moved = new Uint8Array(this.n); pieces.forEach((o, i) => { o.updateWorldMatrix(true, false); this.home.set([12, 13, 14].map((k) => o.matrixWorld.elements[k]), i * 3); }); }
  static make(b: ArrayBuffer | null, pieces: T.Mesh[]) { if (!b || b.byteLength < 36) return null; const d = new DataView(b); if (d.getUint32(0, true) !== 0x31564842) return null; if (d.getUint32(4, true) !== mark(pieces)) { console.warn('what can be seen was worked out for another version of this place'); return null; } return new Seen(b, pieces); }
  private cell(p: { x: number; z: number }) { const i = Math.floor((p.x - this.x0) / this.step), j = Math.floor((p.z - this.z0) / this.step); if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1; const c = this.of[j * this.nx + i]; return c === 65535 ? -1 : c; }
  /** Draws what can be seen from here, and what a light that stands somewhere else can shine on. Off the map, everything. What has been carried off is asked for where it is now. */
  look(p: { x: number; z: number } | null, light: { x: number; z: number } | null, root: T.Object3D) {
    const a = p ? this.cell(p) : -1, b = light ? this.cell(light) : a, w = this.far + this.wide, fresh = a !== this.now || b !== this.also; this.now = a; this.also = b;
    const maskFor = (i: number) => { const o = this.pieces[i]; if (o.userData.alwaysSeen || o.parent?.userData.alwaysSeen) return 1; const k = i >> 3, m = 1 << (i & 7); return a < 0 || this.bits[a * w + k] & m ? 1 : b < 0 || this.bits[b * w + k] & m ? 1 << LIT : 1 << HID; };
    if (fresh) for (let i = 0; i < this.n; i++) this.pieces[i].layers.mask = maskFor(i);
    for (let i = 0; i < this.n; i++) { const o = this.pieces[i], e = o.matrixWorld.elements, h = this.home; if (o.userData.alwaysSeen || o.parent?.userData.alwaysSeen) { o.layers.mask = 1; continue; } if (Math.abs(e[12] - h[i * 3]) + Math.abs(e[13] - h[i * 3 + 1]) + Math.abs(e[14] - h[i * 3 + 2]) < .2) { if (this.moved[i]) { this.moved[i] = 0; o.layers.mask = maskFor(i); } continue; } this.moved[i] = 1; let r: T.Object3D | null = o; while (r && r !== root) r = r.parent; if (!r || a < 0) { o.layers.mask = 1; continue; } /* by its box and not by where its corners are counted from: a door or a lid is drawn in the place's own measures, and turned, that point is somewhere else altogether */ const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); BOX.copy(g.boundingBox!).applyMatrix4(o.matrixWorld); const { min: u, max: v } = BOX; o.layers.mask = this.there({ x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 }) || this.there({ x: u.x, z: u.z }) || this.there({ x: v.x, z: v.z }) || this.there({ x: u.x, z: v.z }) || this.there({ x: v.x, z: u.z }) ? 1 : 1 << HID; }
  }
  /** Can anything that stands there be seen from where he last looked? */
  there(p: { x: number; z: number }) { const c = this.cell(p); if (c < 0 || this.now < 0) return true; const at = this.now * (this.far + this.wide) + this.wide; return !!(this.bits[at + (c >> 3)] & 1 << (c & 7)); }
}
