/** Where feet can go, as a fine grid, and the short way between two points. Also used to work out which doorway a sound comes through. */
import { Vector3 } from 'three';
export type P2 = { x: number; z: number };
export class Nav {
  private w: number; private h: number; private free: Uint8Array; private x0: number; private z0: number; private g: Float64Array; private from: Int32Array; private seen: Int32Array; private round = 0;
  constructor(rects: number[][], blocked: (x: number, z: number) => boolean, private cell = .12) {
    this.x0 = Math.min(...rects.map((r) => r[0])); this.z0 = Math.min(...rects.map((r) => r[1])); this.w = Math.ceil((Math.max(...rects.map((r) => r[2])) - this.x0) / cell); this.h = Math.ceil((Math.max(...rects.map((r) => r[3])) - this.z0) / cell);
    const n = this.w * this.h; this.free = new Uint8Array(n); this.g = new Float64Array(n); this.from = new Int32Array(n); this.seen = new Int32Array(n);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const x = this.x0 + (i + .5) * cell, z = this.z0 + (j + .5) * cell; if (rects.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]) && !blocked(x, z)) this.free[j * this.w + i] = 1; }
  }
  private at = (p: P2) => { const i = Math.floor((p.x - this.x0) / this.cell), j = Math.floor((p.z - this.z0) / this.cell); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; };
  private mid = (c: number): P2 => ({ x: this.x0 + (c % this.w + .5) * this.cell, z: this.z0 + (Math.floor(c / this.w) + .5) * this.cell });
  open = (p: P2) => { const c = this.at(p); return c >= 0 && this.free[c] === 1; };
  /** The nearest place a body fits, within a metre and a half. */
  near(p: P2) { const c = this.at(p); if (c >= 0 && this.free[c]) return c; for (let r = 1; r < 1.5 / this.cell; r++) { let best = -1, d = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) { const q = { x: p.x + i * this.cell, z: p.z + j * this.cell }, k = this.at(q); if (k >= 0 && this.free[k] && Math.hypot(i, j) < d) { d = Math.hypot(i, j); best = k; } } if (best >= 0) return best; } return -1; }
  /** Straight line, nothing in the way. */
  line(a: P2, b: P2) { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.cell * .5)); for (let i = 1; i < n; i++) if (!this.open({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n })) return false; return true; }
  path(a: P2, b: P2): P2[] | null {
    const s = this.near(a), e = this.near(b); if (s < 0 || e < 0) return null; if (this.line(this.mid(s), this.mid(e))) return [this.mid(e)]; const W = this.w, ex = e % W, ey = (e / W) | 0, id = ++this.round, heap: [number, number][] = [], push = (f: number, c: number) => { let i = heap.push([f, c]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= heap[i][0]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return t; };
    this.seen[s] = id; this.g[s] = 0; this.from[s] = -1; push(0, s); let hit = false;
    while (heap.length) { const [, c] = pop(); if (c === e) { hit = true; break; } const x = c % W, y = (c / W) | 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const nx = x + i, ny = y + j; if (nx < 0 || ny < 0 || nx >= W || ny >= this.h) continue; const k = ny * W + nx; if (!this.free[k] || (i && j && (!this.free[y * W + nx] || !this.free[ny * W + x]))) continue; const d = this.g[c] + (i && j ? 1.414 : 1); if (this.seen[k] === id && this.g[k] <= d) continue; this.seen[k] = id; this.g[k] = d; this.from[k] = c; push(d + Math.hypot(nx - ex, ny - ey), k); } }
    if (!hit) return null; const way: P2[] = []; for (let c = e; c >= 0; c = this.from[c]) way.push(this.mid(c)); way.reverse(); const out: P2[] = []; let i = 0; // pull the string tight
    while (i < way.length - 1) { let k = way.length - 1; while (k > i + 1 && !this.line(way[i], way[k])) k = i + 1 + Math.floor((k - i - 1) * .75); out.push(way[k]); i = k; } return out;
  }
  static length(a: P2, way: P2[]) { let n = 0; for (const p of way) { n += Math.hypot(p.x - a.x, p.z - a.z); a = p; } return n; }
  static v = (p: P2, y = 0) => new Vector3(p.x, y, p.z);
}
