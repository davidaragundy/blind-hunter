/** What rooms are made of: walls that carry the scan's real relief, and boards with their own grain. Metres. x east, y down the plan, z up; written out as three.js wants it (x, z, y). */
import fs from 'node:fs'; import sharp from 'sharp'; import { Document, NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { meshopt, reorder } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
export const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
export const squeeze = () => [reorder({ encoder: MeshoptEncoder }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })];
/** How many metres one repeat of each scan covers. */
export const SIZE = new Proxy({ glass: 1, wax: 1, plain: 1, glow: 1, weathered_plank_siding: 1.57, withered_grass: 2, dry_decay_leaves: 2, old_wooden_floor_02: 2.03, old_linoleum_flooring_01: 1.99, corrugated_iron_02: 2.7, worn_planks: 1.4, rustic_stone_wall: 1.52, grass_path_2: 2, grass_ground: 2.6, brown_mud_03: 1.7, rough_linen: .5, wood_cabinet_worn_long: 1, painted_plaster_wall: 2, distressed_painted_planks: 1.6, paper_sage: 1.6, paper_rose: 1.6, broken_brick_wall: 1.8, concrete_floor_damaged_01: 5, concrete_wall_006: 2, damaged_plaster: 1.85, dark_wooden_planks: 2, old_planks_02: 2, rough_plaster_brick_02: 1.5, rough_plaster_broken: 1.5, rusty_metal_02: 1, weathered_brown_planks: 1.8, wood_peeling_paint_weathered: 2, worn_tile_floor: 2, rock_face_04: 2, rocky_trail_02: 2, clapboard_white: .84, brick_old: 1.05, gingham_red: .29 }, { get: (t, k) => t[k] ?? 1 });
let seed = 7; export const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const gauss = (s) => s * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.28318 * rnd());
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const scan = (n) => n.split('@')[0].replace(/^fade\|[\d.,]+\|/, ''), maps = {};
async function height(n) { n = scan(n); if (n === 'glass' || n === 'wax' || n === 'plain' || n.startsWith('glow') || n === 'water' || /^(text|image|cut|haze|far|pic)\|/.test(n)) return () => 0;
  if (maps[n]) return maps[n]; const { data, info } = await sharp(`tools/relief/${n}.png`).resize(1024, 1024).greyscale().raw().toBuffer({ resolveWithObject: true });
  const s = Uint8Array.from(data).sort(), mid = s[s.length >> 1]; return (maps[n] = (u, v) => { const w = info.width, x = (u - Math.floor(u)) * w, y = (v - Math.floor(v)) * w, i = x | 0, j = y | 0, f = x - i, g = y - j, at = (a, b) => (data[(b % w) * w * info.channels + (a % w) * info.channels] - mid) / 255; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; });
}
export class Shell {
  parts = [];
  /** A w by h surface from O along U and V, facing N, pushed in and out by the scan. holes: [u0, u1, v0, v1]. */
  async slab(name, mat, O, U, V, N, w, h, amp, { res = .04, holes = [], off = [0, 0], wave = 0 } = {}) {
    const H = await height(mat), nu = Math.ceil(w / res) + 1, nv = Math.ceil(h / res) + 1, s = SIZE[scan(mat)], P = [], UV = [], F = [], cu = [...Array(nu)].map((_, i) => w * i / (nu - 1)), cv = [...Array(nv)].map((_, i) => h * i / (nv - 1));
    for (const [a, b, c, d] of holes) { for (const k of [a, b]) if (k > 0 && k < w) cu[Math.round(k / w * (nu - 1))] = k; for (const k of [c, d]) if (k > 0 && k < h) cv[Math.round(k / h * (nv - 1))] = k; } // the grid meets the edges of every opening
    for (const v of cv) for (const u of cu) { const a = u / s + off[0], b = -(v / s + off[1]); let d = H(a, b) * amp; if (wave) d += wave * (Math.sin(u * 1.7 + off[0] * 9) * Math.cos(v * 2.1 + off[1] * 7) + .5 * Math.sin(u * 4.1 + v * 3.3)); P.push(add(add(add(O, U, u), V, v), N, d)); UV.push([a, b]); }
    const flip = dot(cross(U, V), N) < 0;
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const u = (cu[i] + cu[i + 1]) / 2, v = (cv[j] + cv[j + 1]) / 2; if (holes.some(([a, b, c, d]) => u > a && u < b && v > c && v < d)) continue; const q = j * nu + i, f = [q, q + 1, q + nu + 1, q + nu]; F.push(flip ? [f[3], f[2], f[1], f[0]] : f); }
    this.parts.push({ name, mat, P, UV, F });
  }
  pile(name, mat, origin = [0, 0, 0]) { const p = new Pile(name, mat, origin); this.parts.push(p); return p; }
  async write(file) {
    this.parts = this.parts.filter((p) => p.F.length); for (const p of this.parts) if (p.N && p.N.length !== p.P.length) throw new Error(`${p.name}: ${p.P.length} corners, ${p.N.length} normals`);
    const d = new Document(), b = d.createBuffer(), sc = d.createScene(), mats = {};
    for (const { name, mat, P, UV, F, N, origin = [0, 0, 0] } of this.parts) {
      const n = P.map(() => [0, 0, 0]), T = []; for (const f of F) for (let k = 2; k < f.length; k++) { const t = [f[0], f[k - 1], f[k]], c = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])); T.push(t); for (const i of t) n[i] = add(n[i], c); }
      const out = (a) => new Float32Array(a.flatMap(([x, y, z]) => [x, z, y])), acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(b);
      const pr = d.createPrimitive().setAttribute('POSITION', acc('VEC3', out(P.map((p) => sub(p, origin))))).setAttribute('NORMAL', acc('VEC3', out(N ?? n.map(unit)))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(UV.flat()))).setIndices(acc('SCALAR', new Uint32Array(T.flatMap(([a, c, e]) => [a, e, c])))).setMaterial(mats[mat] ??= d.createMaterial(mat));
      sc.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(pr)));
    }
    await d.transform(...squeeze()); await io().write(file, d); console.log(file, (fs.statSync(file).size / 1024) | 0, 'KB', this.parts.reduce((a, p) => a + p.F.length * 2, 0), 'triangles');
  }
}
/** Boards, posts and bars gathered into one mesh. The grain runs along each board, and every board gets its own piece of the scan. */
export class Pile {
  P = []; F = []; UV = [];
  constructor(name, mat, origin) { Object.assign(this, { name, mat, origin }); }
  board(a, b, w, t, { up = [0, 0, 1], rough = .004, grain = 'u', step = .12 /* metres between corners; light only changes there */ } = {}) {
    const L = Math.hypot(...sub(b, a)), D = unit(sub(b, a)), S = unit(cross(up, D)), A = cross(D, S), n = Math.max(2, Math.ceil(L / step)), sz = SIZE[scan(this.mat)], o = [rnd(), rnd()], c = Math.min(.006, t * .2), one = scan(this.mat) === 'clapboard_white' ? .025 + (rnd() * 6 | 0) / 6 : 0 /* that scan is six boards side by side: a painted board gets one of them, never a joint */, bow = [gauss(rough * .8), gauss(rough * .8)];
    const across = Math.max(1, Math.round((w - 2 * c) / step)), wide = [...Array(across + 1)].map((_, i) => -w / 2 + c + (w - 2 * c) * i / across), ring = [...wide.map((x) => [x, -t / 2]), [w / 2, -t / 2 + c], [w / 2, t / 2 - c], ...wide.toReversed().map((x) => [x, t / 2]), [-w / 2, t / 2 - c], [-w / 2, -t / 2 + c]], R = ring.length; // broad boards have corners across them too, so light can change over them
    // each side is its own strip, so edges stay crisp and light does not smear around them
    const jit = [...Array(n + 1)].map(() => ring.map(() => 1 + gauss(rough / Math.max(w, t)))), at = (i, j) => { const f = i / n, [x, y] = ring[j % R], r = jit[i][j % R], s = Math.sin(f * Math.PI); return add(add(add(a, D, L * f), S, x * r + bow[0] * s), A, y * r + bow[1] * s); };
    let peri = 0; for (let j = 0; j < R; j++) { const l = Math.hypot(ring[j][0] - ring[(j + 1) % R][0], ring[j][1] - ring[(j + 1) % R][1]), q = this.P.length; for (let i = 0; i <= n; i++) for (const k of [0, 1]) { this.P.push(at(i, j + k)); const q = ring[(j + k) % R], uv = [i / n * L / sz + o[0], one ? one + ((Math.abs(ring[j][0] - ring[(j + 1) % R][0]) > 1e-4 ? q[0] / Math.max(w, .15) : q[1] / Math.max(t, .15)) * .92) / 6 : (peri + k * l) / sz + o[1]]; this.UV.push(grain === 'u' || one ? uv : [uv[1], uv[0]]); } for (let i = 0; i < n; i++) this.F.push([q + i * 2, q + i * 2 + 1, q + i * 2 + 3, q + i * 2 + 2]); peri += l; }
    for (const [i, flip] of [[0, 0], [n, 1]]) { const q = this.P.length; for (let j = 0; j < R; j++) { this.P.push(at(i, j)); this.UV.push([ring[j][0] / sz + o[0], ring[j][1] / sz + o[1]]); } const f = ring.map((_, k) => q + k); this.F.push(flip ? f.reverse() : f); }
    return this;
  }
  /** A round bar. */
  bar(a, b, r = .011, q = 10) {
    const D = unit(sub(b, a)), L = Math.hypot(...sub(b, a)), u = unit(cross(D, Math.abs(D[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), w = cross(D, u), sz = SIZE[scan(this.mat)], o = [rnd(), rnd()], k0 = this.P.length;
    for (const i of [0, 1]) for (let j = 0; j <= q; j++) { const h = 6.28318 * j / q; this.P.push(add(add(add(a, D, L * i), u, Math.cos(h) * r), w, Math.sin(h) * r)); this.UV.push([o[0] + j * 6.28 * r / q / sz, o[1] + L * i / sz]); }
    for (let j = 0; j < q; j++) this.F.push([k0 + j, k0 + j + 1, k0 + q + j + 2, k0 + q + j + 1]); return this;
  }
  /** Something turned on a lathe: profile is [height, radius] from the bottom, standing on c. */
  lathe(c, profile, q = 20, axis = [0, 0, 1]) { const D = unit(axis), u = unit(cross(D, Math.abs(D[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), w = cross(D, u), sz = SIZE[scan(this.mat)], k0 = this.P.length; let run = 0; profile.forEach(([h, r], i) => { if (i) run += Math.hypot(h - profile[i - 1][0], r - profile[i - 1][1]); for (let j = 0; j <= q; j++) { const a = 6.283185 * j / q; this.P.push(add(add(add(c, D, h), u, Math.cos(a) * r), w, Math.sin(a) * r)); this.UV.push([j / q * 6.283 * .1 / sz, run / sz]); } }); for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < q; j++) { const a = k0 + i * (q + 1) + j; this.F.push([a, a + 1, a + q + 2, a + q + 1]); } return this; }
  /** A flat picture: middle, the way to its right, the way up, width, height. Its UVs run from 0 to 1. */
  card(c, U, V, w, h) { const k = this.P.length; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.P.push(add(add(c, U, a * w / 2), V, b * h / 2)); this.UV.push([(a + 1) / 2, (1 - b) / 2]); } this.F.push([k + 3, k + 2, k + 1, k]); return this; }
  /** Cloth or any bent sheet: f(a, b) with a and b from 0 to 1 gives the place. both: it has a back too. */
  sheet(f, na, nb, w, h, both = true) { const sz = SIZE[scan(this.mat)], o = [rnd(), rnd()]; for (const side of both ? [0, 1] : [0]) { const k = this.P.length; for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { this.P.push(f(i / na, j / nb)); this.UV.push([i / na * w / sz + o[0], j / nb * h / sz + o[1]]); } for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const a = k + j * (na + 1) + i, q = [a, a + 1, a + na + 2, a + na + 1]; this.F.push(side ? q.reverse() : q); } } return this; }
  /** Interlocked links hanging from a to b. */
  chain(a, b, sag, { l = .047, r = .0052, w = .0125 } = {}) {
    const n = Math.floor((Math.hypot(...sub(b, a)) + sag) / (l - 2.5 * r)), at = (i) => { const f = i / n; return add([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], [0, 0, -sag * 4 * f * (1 - f)]); };
    for (let i = 0; i < n; i++) {
      const c = add(at(i), sub(at(i + 1), at(i)), .5), X = unit(sub(at(i + 1), at(i))), Y0 = unit(cross(Math.abs(X[2]) < .9 ? [0, 0, 1] : [1, 0, 0], X)), Z0 = cross(X, Y0), t = Math.PI / 2 * (i % 2) + (rnd() - .5) * .5, Y = add(Y0.map((v) => v * Math.cos(t)), Z0, Math.sin(t)), Z = cross(X, Y), path = [], q = 6, base = this.P.length;
      for (let k = 0; k <= 6; k++) { const h = Math.PI * k / 6; path.push([l / 2 - w + w * Math.sin(h), w * Math.cos(h)]); } for (let k = 0; k <= 6; k++) { const h = Math.PI * k / 6; path.push([-(l / 2 - w) - w * Math.sin(h), -w * Math.cos(h)]); }
      path.forEach((p, k) => { const nx = path[(k + 1) % path.length], pv = path.at(k - 1), T = unit([nx[0] - pv[0], nx[1] - pv[1], 0]); for (let j = 0; j < q; j++) { const h = 6.28318 * j / q, e = [p[0] - T[1] * r * Math.cos(h), p[1] + T[0] * r * Math.cos(h)]; this.P.push(add(add(add(c, X, e[0]), Y, e[1]), Z, r * Math.sin(h))); this.UV.push([k * .012 + i * .1, j * .004]); } });
      const m = path.length; for (let k = 0; k < m; k++) for (let j = 0; j < q; j++) this.F.push([base + k * q + j, base + k * q + (j + 1) % q, base + ((k + 1) % m) * q + (j + 1) % q, base + ((k + 1) % m) * q + j]);
    } return this;
  }
}
