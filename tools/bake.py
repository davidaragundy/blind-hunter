"""Works out the light of a place. Every corner of every surface looks around in many directions: sky, flames, and the light other surfaces throw back. Called by bake.mjs."""
import sys, json, struct, numpy as np
from multiprocessing import get_context
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
src, out, rays = sys.argv[1], sys.argv[2], int(sys.argv[3])
meta = json.load(open(src + '.json')); raw = open(src + '.bin', 'rb').read(); P = []; N = []; A = []; F = []; E = []; at = 0; base = 0; counts = []; solid = []
for m in meta['meshes']:
    n, t = m['v'], m['t']; P.append(np.frombuffer(raw, 'f4', n * 3, at).reshape(-1, 3)); at += n * 12; N.append(np.frombuffer(raw, 'f4', n * 3, at).reshape(-1, 3)); at += n * 12; f = np.frombuffer(raw, 'u4', t * 3, at).reshape(-1, 3); at += t * 12
    A.append(np.tile(np.array(m['albedo'], 'f4'), (n, 1))); counts.append(n)
    if not m.get('clear'): F.append(f + base)
    base += n
P, N, A, F = np.concatenate(P).astype('f4'), np.concatenate(N).astype('f4'), np.concatenate(A), np.concatenate(F).astype('i4'); A = np.minimum(A, .8); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
sky, lamps = meta.get('sky'), meta.get('lamps', []); lum = np.array([.2126, .7152, .0722], 'f4')
def heaven(d):
    if not sky: return np.zeros((len(d), 3), 'f4')
    y = np.sqrt(np.maximum(d[:, 1:2], 0)); z, h = np.array(sky['zenith'], 'f4'), np.array(sky['horizon'], 'f4'); c = h + (z - h) * y; g = sky.get('glow')
    if g: v = np.array(g['dir'], 'f4'); v /= np.linalg.norm(v); c = c + np.array(g['color'], 'f4') * np.exp(-g['tight'] * (1 - d @ v))[:, None]
    c = c * .9; c[d[:, 1] < 0] = h * .25; return (c * sky.get('gain', 1)).astype('f4')
scene = None
def setup():
    global scene
    scene = rtcs.EmbreeScene(); TriangleMesh(scene, P[F])
def basis(n):
    s = np.where(n[:, 2:3] >= 0, 1., -1.); a = -1. / (s + n[:, 2:3]); b = n[:, 0:1] * n[:, 1:2] * a
    return np.concatenate([1. + s * n[:, 0:1] ** 2 * a, s * b, -s * n[:, 0:1]], 1), np.concatenate([b, s + n[:, 1:2] ** 2 * a, -n[:, 1:2]], 1)
def direct(ij, group):
    p, n = P[ij] + N[ij] * .006, N[ij]; E = np.zeros((len(ij), 3), 'f4'); W = np.zeros((len(ij), 3), 'f4'); rng = np.random.default_rng(int(ij[0]) + 5)
    for l in lamps:
        if l.get('group', 0) != group: continue
        k = l.get('samples', 8); c = np.array(l['color'], 'f4') * l['power']; aim = l.get('dir')
        for _ in range(k):
            o = rng.normal(size=(len(ij), 3)).astype('f4'); o *= l.get('r', .02) / np.linalg.norm(o, axis=1, keepdims=True); d = np.array(l['p'], 'f4') + o - p; r = np.linalg.norm(d, axis=1); d /= r[:, None]; cos = np.einsum('ij,ij->i', d, n); on = (cos > 0) & (r < l.get('far', 14)); q = np.where(on)[0]
            if not len(q): continue
            h = scene.run(p[q].astype('f4'), d[q].astype('f4'), output=1); free = (h['primID'] < 0) | (h['tfar'] > r[q] - l.get('skip', .05)); q = q[free]; e = cos[q] / (r[q] ** 2 + l.get('soft', .0025)) / k
            if aim: v = np.array(aim, 'f4'); v /= np.linalg.norm(v); e = e * np.clip((-(d[q] @ v) - l.get('edge', .5)) / .25, 0, 1)
            E[q] += c * e[:, None]; W[q] += d[q] * (e / np.maximum(cos[q], .05) * (c @ lum))[:, None]
    return E, W
def air(job):
    p, k, lights = job; m = len(p); rng = np.random.default_rng(int(abs(p[0]).sum() * 1000)); out = np.zeros((m, 16), 'f4'); i = np.arange(k) + .5; y = 1 - 2 * i / k; a = 2.39996323 * i; r = np.sqrt(1 - y * y); D = np.stack([r * np.cos(a), y, r * np.sin(a)], 1).astype('f4'); back = np.zeros(m, 'f4')
    for g in (0, 1):
        E = np.zeros((m, 3), 'f4'); W = np.zeros((m, 3), 'f4')
        for d in D:
            dd = np.tile(d, (m, 1)); h = scene.run(p, dd, output=1); f = h['primID']; hit = f >= 0; L = np.zeros((m, 3), 'f4')
            if g == 0: L[~hit] = heaven(dd[~hit])
            t = F[f[hit]]; u, v = h['u'][hit][:, None], h['v'][hit][:, None]; nn = N[t[:, 0]] * (1 - u - v) + N[t[:, 1]] * u + N[t[:, 2]] * v; b = nn @ d > .1; R = lights[g][t[:, 0]] * (1 - u - v) + lights[g][t[:, 1]] * u + lights[g][t[:, 2]] * v; R[b] = 0; L[hit] = R
            if g == 0: q = np.zeros(m, 'f4'); q[hit] = b & (h['tfar'][hit] < 1); back += q / k
            E += L * (np.pi / k); W += (L @ lum)[:, None] * d * (np.pi / k)
        for l in lamps:
            if l.get('group', 0) != g: continue
            d = np.array(l['p'], 'f4') - p; r = np.linalg.norm(d, axis=1); d /= np.maximum(r, .01)[:, None]; h = scene.run(p, d.astype('f4'), output=1); free = ((h['primID'] < 0) | (h['tfar'] > r - l.get('skip', .05) - .02)) & (r < l.get('far', 14)); e = free / (r ** 2 + max(l.get('soft', 0), .04)) / 4; c = np.array(l['color'], 'f4') * l['power']
            if l.get('dir'): v = np.array(l['dir'], 'f4'); v /= np.linalg.norm(v); e = e * np.clip((-(d @ v) - l.get('edge', .5)) / .25, 0, 1)
            E += c * e[:, None]; W += d * (e * (c @ lum))[:, None]
        out[:, g * 8:g * 8 + 3] = E; out[:, g * 8 + 4:g * 8 + 7] = W / np.maximum(E @ lum, 1e-6)[:, None]
    return out, back
def gather(job):
    ij, k, light, first = job; E = np.zeros((len(ij), 3), 'f4'); W = np.zeros((len(ij), 3), 'f4'); S = np.zeros(len(ij), 'f4'); back = np.zeros(len(ij), 'f4'); p, n = P[ij] + N[ij] * .006, N[ij]; T, B = basis(n); rng = np.random.default_rng(int(ij[0]) + 1); turn = rng.random((len(ij), 2))
    for s in range(k):
        u = (s + .5 + 0 * turn[:, 0] + turn[:, 0] - .5) / k % 1; v = (s * .6180339887 + turn[:, 1]) % 1; r = np.sqrt(u); a = 6.2831853 * v; x, y, z = r * np.cos(a), r * np.sin(a), np.sqrt(np.maximum(1 - u, 1e-4)); d = (T * x[:, None] + B * y[:, None] + n * z[:, None]).astype('f4')
        h = scene.run(p.astype('f4'), d, output=1); f = h['primID']; miss = f < 0; L = np.zeros((len(ij), 3), 'f4'); hit = ~miss
        if first and miss.any(): L[miss] = heaven(d[miss])
        if hit.any():
            t = F[f[hit]]; a0, b0 = h['u'][hit][:, None], h['v'][hit][:, None]; nn = N[t[:, 0]] * (1 - a0 - b0) + N[t[:, 1]] * a0 + N[t[:, 2]] * b0; behind = np.einsum('ij,ij->i', nn, d[hit]) > .15; R = (light[t[:, 0]] * (1 - a0 - b0) + light[t[:, 1]] * a0 + light[t[:, 2]] * b0); R[behind] = 0; L[hit] = R; bb = np.zeros(len(ij), 'f4'); bb[hit] = behind & (h['tfar'][hit] < 1.5); back += bb / k
        E += L * (np.pi / k); l = L @ lum; W += d * (l * np.pi / k / np.maximum(z, .08))[:, None]; S += l * np.pi / k
    return E, W, back
if __name__ == '__main__':
    ctx = get_context('fork'); setup(); n = len(P); parts = np.array_split(np.arange(n), max(8, n // 12000)); print(n, 'corners', len(F), 'triangles', flush=True); res = []
    def run(f, jobs):
        with ctx.Pool(4) as pool: o = pool.map(f, jobs, chunksize=1)
        return [np.concatenate([x[i] for x in o]) for i in range(len(o[0]))]
    global_dir = {}
    def one(ij, g): return direct(ij, g)
    # neighbours, to mend corners that are buried inside something: identical places first, then along edges
    from scipy import sparse
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); _, same = np.unique(np.concatenate([np.round(P * 500), np.round(N * 3)], 1).astype('i4'), axis=0, return_inverse=True); same = same.ravel();
    def agree(X, ok): c = np.bincount(same, ok); return np.stack([np.bincount(same, X[:, j] * ok) / np.maximum(c, 1e-9) for j in range(3)], 1)[same].astype('f4'), c[same] > 0 # corners of different panels that meet in one spot and face the same way get one light: each on its own grain is what makes a wall look like patchwork
    G = sparse.coo_matrix((np.ones(len(e) * 2, 'f4'), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    for g in (0, 1):
        with ctx.Pool(4) as pool: o = pool.starmap(direct, [(ij, g) for ij in parts], chunksize=1)
        D = np.concatenate([x[0] for x in o]); DW = np.concatenate([x[1] for x in o]); I = np.zeros_like(D); IW = np.zeros_like(D); passes = [max(24, rays // 8)] * 3 + [rays]
        if not D.any() and (g or not sky): res.append((D, DW)); continue
        for i, k in enumerate(passes): I, IW, back = run(gather, [(ij, k, (D + I) * A / np.pi, g == 0) for ij in parts]); print('set', g, 'pass', i, 'mean', float((D + I).mean()), flush=True)
        E, W = D + I, DW + IW; bad = back > .35; ok = (~bad).astype('f4')
        (E, some), (W, _) = agree(E, ok), agree(W, ok); bad &= ~some; ok = (~bad).astype('f4')
        for _ in range(12):
            if not bad.any(): break
            w = G @ ok; fill = bad & (w > 0); X = (G @ (E * ok[:, None]))[fill] / w[fill][:, None]; Y = (G @ (W * ok[:, None]))[fill] / w[fill][:, None]; E[fill], W[fill] = X, Y; ok[fill] = 1; bad = bad & ~fill
        # a panel whose every corner is tucked under a moulding has no lit neighbour along its edges: it takes the light of the nearest free corners that face the same way
        if bad.any() and not bad.all():
            from scipy.spatial import cKDTree
            free, lost = np.where(~bad)[0], np.where(bad)[0]; far, near = cKDTree(P[free] + N[free] * .5).query(P[lost] + N[lost] * .5, k=6, distance_upper_bound=.45, workers=4); near = np.minimum(near, len(free) - 1); w = np.where(np.isfinite(far), 1 / (far + .02), 0) * (np.einsum('ij,ikj->ik', N[lost], N[free[near]]) > .8); t = w.sum(1); hit = t > 0; w = (w / np.maximum(t, 1e-9)[:, None])[..., None]; E[lost[hit]] = (E[free[near]] * w).sum(1)[hit]; W[lost[hit]] = (W[free[near]] * w).sum(1)[hit]; print('tucked away', len(lost), 'mended', int(hit.sum()), flush=True)
        # take the grain out: a corner shares with its neighbours when they face the same way
        w = G @ np.ones(n, 'f4') + 2; one = np.ones(n, 'f4')
        for _ in range(2): E = agree(((G @ E) + 2 * E) / w[:, None], one)[0]; W = agree(((G @ W) + 2 * W) / w[:, None], one)[0]
        res.append((E, W))
    # light in the air, for whatever moves: a grid over the ground you can walk
    lights = [(E * A / np.pi).astype('f4') for E, _ in res]; r = np.array(meta['walk'], 'f4'); step = meta.get('step', .4); x0, z0, x1, z1 = r[:, 0].min() - .2, r[:, 1].min() - .2, r[:, 2].max() + .2, r[:, 3].max() + .2; nx, nz = int(np.ceil((x1 - x0) / step)) + 1, int(np.ceil((z1 - z0) / step)) + 1; ys = [.15, .7, 1.25, 1.8, 2.35]; ny = len(ys)
    Z, Y, X = np.meshgrid(z0 + np.arange(nz) * step, ys, x0 + np.arange(nx) * step, indexing='ij'); Q = np.stack([X, Y, Z], -1).reshape(-1, 3).astype('f4')
    with ctx.Pool(4) as pool: o = pool.map(air, [(q, 160, lights) for q in np.array_split(Q, max(4, len(Q) // 1500))], chunksize=1)
    G3 = np.concatenate([x[0] for x in o]).reshape(nz, ny, nx, 16); ok = (np.concatenate([x[1] for x in o]) < .25).reshape(nz, ny, nx).astype('f4')
    for _ in range(6): # inside a wall or a cupboard: what is next to it
        S, C = np.zeros_like(G3), np.zeros_like(ok)
        for ax in (0, 1, 2):
            for sh in (1, -1): S += np.roll(G3 * ok[..., None], sh, ax); C += np.roll(ok, sh, ax)
        f = (ok == 0) & (C > 0); G3[f] = S[f] / C[f][:, None]; ok[f] = 1
    print('air', nx, ny, nz, flush=True)
    with open(out, 'wb') as f:
        f.write(b'BHL1' + struct.pack('<I', len(counts)) + np.array(counts, '<u4').tobytes())
        for E, W in res:
            l = np.zeros((n, 4), '<u2'); E = np.where(E < 2e-5, 0, E); l[:, :3] = np.round(np.clip(np.sqrt(np.clip(E / 16, 0, 1)) * 65535, 0, 65535) / 48) * 48; W = np.where(E.any(1)[:, None], W, 0); f.write(l.tobytes()); tot = np.maximum(E @ lum, 1e-5)[:, None]
            # W is light times direction without the cosine; next to all light from everywhere it gives how one-sided the light is
            d = W / np.maximum(np.linalg.norm(W, axis=1, keepdims=True), 1e-9); a = np.clip(np.linalg.norm(W, axis=1, keepdims=True) / (tot / np.maximum(np.einsum('ij,ij->i', d, N), .2)[:, None]), 0, 1); w = np.zeros((n, 4), 'i1'); w[:, :3] = np.round(d * a * 21) * 6; f.write(w.tobytes())
        f.write(struct.pack('<3I5f', nx, ny, nz, x0, z0, step, ys[0], ys[1] - ys[0])); f.write(G3.astype('<f2').tobytes())
    print('done', out)
