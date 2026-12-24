"""What can be seen from every half metre somebody can stand on. Called by see.mjs. Rays go from many heads in a square to many spots on each piece; doors, glass, cloth and whatever moves hide nothing."""
import sys, json, struct, numpy as np
from multiprocessing import get_context
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
src, out = sys.argv[1], sys.argv[2]; meta = json.load(open(src + '.json')); raw = np.frombuffer(open(src + '.bin', 'rb').read(), 'f4').reshape(-1, 3, 3); SPOTS = 768; LOOKS = 120000; HEADS = (.35, 2.15); M = meta['pieces']
rng = np.random.default_rng(3); tri = []; at = 0; blocks = []; box = []
for m in M: t = raw[at:at + m['t']]; at += m['t']; tri.append(t); box.append((t.reshape(-1, 3).min(0), t.reshape(-1, 3).max(0)))
solid = np.concatenate([t for t, m in zip(tri, M) if m['blocks']]); W = np.array(meta['walk'], 'f4'); x0, z0 = W[:, 0].min(), W[:, 1].min(); STEP = .5 if ((W[:, 2] - W[:, 0]) * (W[:, 3] - W[:, 1])).sum() < 230 else .8 if ((W[:, 2] - W[:, 0]) * (W[:, 3] - W[:, 1])).sum() < 420 else 1. # big places in bigger squares
nx, nz = int(np.ceil((W[:, 2].max() - x0) / STEP)), int(np.ceil((W[:, 3].max() - z0) / STEP))
# spots on each piece, spread over its surface, with the way that surface looks
P = np.zeros((len(M), SPOTS, 3), 'f4'); N = np.zeros((len(M), SPOTS, 3), 'f4')
for i, (t, m) in enumerate(zip(tri, M)):
    c = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); a = np.linalg.norm(c, axis=1); w = a + a.mean() * .3 + 1e-12; k = rng.choice(len(t), SPOTS, p=w / w.sum()); r = np.sqrt(rng.random(SPOTS)); s = rng.random(SPOTS); u, v = 1 - r, r * (1 - s); P[i] = t[k, 0] * u[:, None] + t[k, 1] * v[:, None] + t[k, 2] * (1 - u - v)[:, None]
    if not m['both']: N[i] = c[k] / np.maximum(a[k], 1e-12)[:, None]
    if m['moves']: lo, hi = box[i]; e = np.maximum((hi - lo).max() * .9, .15); h = SPOTS // 2; P[i, :h] = rng.uniform(lo - [e, .05, e], hi + [e, .05, e], (h, 3)) # wherever it could swing or slide to
cells = {}; heads = []
for j in range(nz):
    for i in range(nx):
        a, b = x0 + i * STEP, z0 + j * STEP; rs = [(max(a, r[0]), max(b, r[1]), min(a + STEP, r[2]), min(b + STEP, r[3])) for r in W]; rs = [r for r in rs if r[2] - r[0] > .01 and r[3] - r[1] > .01]
        if rs: cells[(i, j)] = len(heads); heads.append(rs)
C = len(heads); print(len(M), 'pieces,', C, 'squares')
def ways(k): return np.concatenate([np.zeros((m['t'], 3), 'f4') if m['both'] else np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) for t, m in zip(tri, M) if k(m)])
SN = ways(lambda m: m['blocks']); FN = ways(lambda m: m['blocks'] or (not m['moves'] and not m['both']))
scene = full = None; still = np.concatenate([t for t, m in zip(tri, M) if m['blocks'] or (not m['moves'] and not m['both'])]); whose = np.concatenate([np.full(m['t'], i) for i, m in enumerate(M) if m['blocks'] or (not m['moves'] and not m['both'])])
def setup():
    global scene, full
    scene = rtcs.EmbreeScene(); TriangleMesh(scene, solid); full = rtcs.EmbreeScene(); TriangleMesh(full, still)
def stand(c, n, rng):
    rs = np.array(heads[c]); k = rng.integers(len(rs), size=n); q = rs[k]; h = rng.uniform(*HEADS, n); h[: n // 3] = rng.uniform(1.5, 1.75, n // 3)
    return np.stack([rng.uniform(q[:, 0], q[:, 2]), h, rng.uniform(q[:, 1], q[:, 3])], 1).astype('f4')
def free(o, t):
    d = t - o; r = np.linalg.norm(d, axis=1); d /= np.maximum(r, 1e-5)[:, None]; return meets(scene, SN, o, d.astype('f4'))[1] > r - .012 - .002 * r
def meets(where, normal, o, d):
    # a wall is not drawn from behind, so a ray that comes at the back of one goes on
    n = len(o); hit = np.full(n, -1); far = np.full(n, 1e9, 'f4'); gone = np.zeros(n, 'f4'); q = np.arange(n)
    for _ in range(12):
        h = where.run((o[q] + d[q] * gone[q, None]).astype('f4'), d[q], output=1); f = h['primID']; got = f >= 0; back = np.zeros(len(q), bool); back[got] = np.einsum('ij,ij->i', normal[f[got]], d[q[got]]) > 0; end = got & ~back; hit[q[end]] = f[end]; far[q[end]] = gone[q[end]] + h['tfar'][end]
        gone[q[back]] += h['tfar'][back] + .0008; q = q[back]
        if not len(q): break
    return hit, far
def cell(c):
    rng = np.random.default_rng(c); got = np.zeros(len(M), bool)
    for a, b in ((0, 96), (96, 320), (320, SPOTS)): # most are found soon; the rest get a closer look
        left = np.where(~got)[0]; n = b - a
        if not len(left): break
        o = stand(c, len(left) * n, rng); t = P[left, a:b].reshape(-1, 3); nn = N[left, a:b].reshape(-1, 3); ok = np.einsum('ij,ij->i', nn, o - t) >= 0; ok[ok] = free(o[ok], t[ok]); got[left] = ok.reshape(-1, n).any(1)
    # and the other way round: looks everywhere and notes what it meets, so nothing big is ever missed
    o = stand(c, LOOKS, rng); d = rng.normal(size=(LOOKS, 3)); d[:, 1] *= .7; d /= np.linalg.norm(d, axis=1)[:, None]; h = meets(full, FN, o, d.astype('f4'))[0]; got[np.unique(whose[h[h >= 0]])] = True
    K = 32; o = stand(c, C * K, rng); t = np.concatenate([stand(k, K, rng) for k in range(C)]); return got, free(o, t).reshape(C, K).any(1)
if __name__ == '__main__':
    with get_context('fork').Pool(None, setup) as pool: res = pool.map(cell, range(C), 4)
    see = np.array([r[0] for r in res]); far = np.array([r[1] for r in res]); far |= far.T; far |= np.eye(C, dtype=bool); wide = see.copy(); reach = far.copy()
    for (i, j), c in cells.items(): # he leans, and rays miss a little: what his neighbours see, he sees, unless a wall stands between
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                k = cells.get((i + a, j + b))
                if k is not None and far[c, k]: wide[c] |= see[k]; reach[c] |= far[k]
    of = np.full(nx * nz, 65535, 'u2')
    for (i, j), c in cells.items(): of[j * nx + i] = c
    pack = lambda m: np.packbits(m, axis=1, bitorder='little'); body = np.concatenate([pack(wide), pack(reach)], 1); T = np.array([m['t'] for m in M]); s = (wide * T).sum(1)
    open(out, 'wb').write(struct.pack('<4sIIIfffII', b'BHV1', meta['mark'], len(M), C, x0, z0, STEP, nx, nz) + of.tobytes() + body.tobytes()); print('triangles:', T.sum() // 1000, 'k in all, drawn from a square:', int(np.median(s)) // 1000, 'k usually,', s.max() // 1000, 'k at most; pieces', int(np.median(wide.sum(1))), 'of', len(M))
