/** Takes a downloaded building apart into its boards, beams and sheets, and gives every one its own piece of a scan in place of its single stretched picture. The shape is the modeller's; the surface is as sharp as the walls indoors. x east, y down the plan, z up. */
import { open } from '../models.mjs'; import { rnd, SIZE } from './kit.mjs'; const { hypot, abs, min, max } = Math;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };
/** Every loose piece of the model, already standing in the place. put: from the model's own [x, y up, z] to [east, south, up]. Each has P, F, its box lo and hi, N (the way its broad side looks), L (the way its grain runs) and thick. */
export async function pieces(id, put) {
  const out = []; for (const m of await open(id)) {
    const P = m.P.map(put), key = new Map(), w = P.map((p, i) => { const k = p.map((v) => v.toFixed(3)).join(); if (!key.has(k)) key.set(k, i); return key.get(k); }), f = P.map((_, i) => i), root = (i) => { while (f[i] !== i) i = f[i] = f[f[i]]; return i; }; for (const t of m.T) { const a = root(w[t[0]]); f[root(w[t[1]])] = a; f[root(w[t[2]])] = a; }
    const all = new Map(); for (const t of m.T) { const r = root(w[t[0]]); if (!all.has(r)) all.set(r, []); all.get(r).push(t); }
    // which way round the corners must go so that faces look outward: the model's own normals say
    let s = 0; for (const t of m.T) { const n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])), g = put(m.N[t[0]].map((v, i) => v + m.P[t[0]][i])); s += Math.sign(dot(n, sub(g, P[t[0]]))); }
    for (const T of all.values()) {
      const q = { P: [], F: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }; for (const t of T) { const k = q.P.length; for (const i of s < 0 ? [t[0], t[2], t[1]] : t) { q.P.push(P[i]); for (let j = 0; j < 3; j++) { q.lo[j] = min(q.lo[j], P[i][j]); q.hi[j] = max(q.hi[j], P[i][j]); } } q.F.push([k, k + 1, k + 2]); }
      const D = []; let area = 0; for (const [a, b, c] of q.F) { const n = cross(sub(q.P[b], q.P[a]), sub(q.P[c], q.P[a])), l = hypot(...n); if (l < 1e-9) continue; area += l / 2; const u = n.map((v) => v / l), d = D.find((e) => abs(dot(e.n, u)) > .97); if (d) d.a += l; else D.push({ n: u, a: l }); } D.sort((x, y) => y.a - x.a); q.N = D[0]?.n ?? [0, 0, 1]; q.area = area;
      let far = 0, L = [1, 0, 0]; const A = q.P[0], B = q.P.reduce((b, p) => hypot(...sub(p, A)) > hypot(...sub(b, A)) ? p : b, A); for (const p of q.P) { const d = sub(p, B), l = hypot(...d); if (l > far) { far = l; L = d; } } q.L = unit(sub(L, q.N.map((v) => v * dot(L, q.N)))); q.long = far; const e = q.P.map((p) => dot(p, q.N)); q.thick = max(...e) - min(...e); const W = cross(q.N, q.L), g = q.P.map((p) => dot(p, W)); q.wide = max(...g) - min(...g); out.push(q);
    }
  } return out;
}
/** Lays one piece into a pile. grain: the way the boards run, if not along it. fine: no edge longer than this, since light only changes at corners. both: thin as a sheet, so it needs an underside. */
export function lay(pile, q, { grain, fine = .7, turn = false, both = false } = {}) {
  const sz = SIZE[pile.mat.replace(/^.*\|/, '').split('@')[0]], N = q.N, L = unit(sub(grain ?? q.L, N.map((v) => v * dot(grain ?? q.L, N)))), W = unit(cross(N, L)), o = [rnd(), rnd()], cut = (t) => { const e = [0, 1, 2].map((i) => hypot(...sub(t[i], t[(i + 1) % 3]))), i = e.indexOf(max(...e)); if (e[i] <= fine) return [t]; const [a, b, c] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]], m = a.map((v, j) => (v + b[j]) / 2); return [...cut([a, m, c]), ...cut([m, b, c])]; };
  const seen = new Map(), corner = (p, n, g) => { const id = [...p, ...n, ...g].map((v) => v.toFixed(3)).join(); if (!seen.has(id)) { seen.set(id, pile.P.length); pile.P.push(p); pile.N.push(n); pile.UV.push(g); } return seen.get(id); }; // corners are shared, so light runs smoothly over a board
  pile.N ??= []; for (const f of q.F) for (const t of cut(f.map((i) => q.P[i]))) { const n = unit(cross(sub(t[1], t[0]), sub(t[2], t[0]))), a = abs(dot(n, N)), b = abs(dot(n, W)); if (!isFinite(n[0])) continue; const at = (p) => { const u = dot(p, abs(dot(n, L)) > .8 ? N : L), v = dot(p, a >= b ? W : N), g = [u / sz + o[0], v / sz + o[1]]; return turn ? [g[1], g[0]] : g; }; pile.F.push(t.map((p) => corner(p, n, at(p)))); if (both) pile.F.push([t[0], t[2], t[1]].map((p) => corner(p.map((v, j) => v - n[j] * .004), n.map((v) => -v), at(p)))); }
  return pile;
}
