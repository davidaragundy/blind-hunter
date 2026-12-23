"""Long wet hair, grown strand by strand: each lock starts on the scalp, falls, and slides over whatever is under it."""
import numpy as np
from scipy.spatial import cKDTree
from human import triangles, normals, unit
from skin import noise, step


def grow(co, tri, nor, eye, locks=1250, steps=8, seed=4, thin=1., cut=None, over=1.):
    """co, tri, nor: the body it lies on. thin: how wide a lock is. cut: the height it was all cut off at. over: how much falls across the face. Returns points, normals, uvs, triangles, and how far each point moves when it hangs upside down."""
    r = np.random.default_rng(seed); E = np.array([0, eye[:, 1].mean(), eye[:, 2].mean()]); mid = co[tri].mean(1); y, z, x = mid[:, 1] - E[1], mid[:, 2] - E[2], np.abs(mid[:, 0])
    line = np.interp(z, [-.15, -.10, -.06, -.03, .0], [-.055, -.02, .03, .062, .075]) - .010 * np.exp(-(x / .02) ** 2); scalp = (y > line) & (y < .2)
    t = tri[scalp]; area = np.linalg.norm(np.cross(co[t[:, 1]] - co[t[:, 0]], co[t[:, 2]] - co[t[:, 0]]), axis=1); front = np.exp(-((mid[scalp][:, 2] - E[2] + .02) / .045) ** 2); p = area * (1 + 1.6 * front + (1.5 * step(-.09, -.13, z[scalp]) * step(.05, .0, y[scalp]) if cut is not None else 0) + 5 * np.exp(-((x[scalp] - .008) / .022) ** 2) * (y[scalp] > .06)); k = t[r.choice(len(t), locks, p=p / p.sum())]
    b = r.dirichlet((1, 1, 1), locks); at = (co[k] * b[..., None]).sum(1); n0 = unit((nor[k] * b[..., None]).sum(1)); tree = cKDTree(co)
    def under(q): # height over the skin and its direction, averaged over the nearest points so strands glide instead of stepping
        far, i = tree.query(q, 8); w = 1 / (far + .002) ** 2; w = (w / w.sum(1, keepdims=True))[..., None]; m = unit((nor[i] * w).sum(1)); return (((q[:, None] - co[i]) * nor[i]).sum(-1, keepdims=True) * w).sum((1, 2)), m, far[:, 0] < .05
    part = .012 + .003 * noise(at * 40); side = np.where(at[:, 0] > part, 1., -1.)
    fore = np.exp(-((at[:, 2] - E[2] + .005) / .035) ** 2) * step(-.12, .22, noise(np.stack([at[:, 0] * 26, 0 * at[:, 0] + 3.3, 0 * at[:, 0]], 1)) + np.where(side > 0, .40, .02) * over - (1 - over) * .5 + .05 * r.normal(size=locks)); layer = r.uniform(.002, .011, locks); long = r.uniform(.26, .44, locks); pick = np.array([0, 1, 2, 3, 5, 7, 10, 14, 20]); fine = 20; seg = long / fine # close together over the skull, wider where it hangs
    wave = r.uniform(0, 50, (locks, 3))
    def drop(way):
        d = np.stack([side * (1 - .55 * fore), -.15 + 0 * side, -.35 + 1.15 * fore], 1); d = unit(d - n0 * (d * n0).sum(1, keepdims=True) + n0 * .06); P, N = [at + n0 * .0008 - np.stack([side * .003, 0 * side, 0 * side], 1)], [n0]; q = at
        for s in range(fine):
            cling = np.interp(q[:, 1] - E[1], [-.14, -.06], [.12, .75]) * (1 - .5 * fore) * (1 if way > 0 else np.interp(q[:, 1] - E[1], [.05, .11], [1, .02]))
            fall = min(1, .10 + .06 * s); lie = layer * min(1, .3 + .1 * s); d = unit(d * (1 - fall * .6) + np.array([0, -1. * way, 0]) * fall + min(.16, .02 * s) * np.stack([noise(q * 9 + wave + c * 7) for c in range(3)], 1)); q = q + d * seg[:, None]
            for _ in range(2): away, m, near = under(q); push = np.where(near, np.where(away < lie, lie - away, (lie - away) * cling), 0); q = q + m * push[:, None]
            d = unit(q - P[-1]); P.append(q); N.append(unit(N[-1] * .45 + m * .55))
        return np.stack(P, 1), np.stack(N, 1)
    P, N = drop(1); H = drop(-1)[0] # H: the same hair when she hangs upside down
    for _ in range(5): H[:, 1:-1] = H[:, 1:-1] * .5 + (H[:, 2:] + H[:, :-2]) * .25
    H = H[:, pick]
    for _ in range(5): P[:, 1:-1] = P[:, 1:-1] * .5 + (P[:, 2:] + P[:, :-2]) * .25 # wet hair bends, it has no corners
    P, N = P[:, pick].copy(), unit(N[:, pick])
    for _ in range(2): f = P[:, 1:].reshape(-1, 3); away, m, near = under(f); low = (layer[:, None] * np.minimum(1, .3 + .1 * pick[1:]) * .6 + .0018).ravel(); P[:, 1:] = (f + m * np.where(near, np.maximum(low - away, 0), 0)[:, None]).reshape(locks, steps, 3) # out of the skull again
    hem = lambda z: np.interp(z - E[2], [-.15, -.10, -.06, -.03, .0], [-.055, -.02, .03, .062, .075]) + E[1]; stray = ((P[:, 1:4, 1] < hem(P[:, 1:4, 2]) + .003) & (np.abs(P[:, 1:4, 0] - .012) < .032)).any(1) # nothing lies across the forehead at the parting
    tame = (np.abs(P[..., 0]).max(1) < .112) & ~stray; P, N, H, n0, locks = P[tame], N[tame], H[tame], n0[tame], int(tame.sum())
    if cut is not None: # nothing hangs across the throat
        ok = ~((np.abs(P[..., 0]) < .030) & (P[..., 1] < E[1] - .11) & (P[..., 2] > E[2] - .085)).any(1); P, N, H, n0, locks = P[ok], N[ok], H[ok], n0[ok], int(ok.sum())
    if cut is not None: # scissors, one straight line
        for k in range(1, steps + 1): low = P[:, k, 1] < cut + .004 * r.normal(size=locks); a, b = P[:, k - 1], P[:, k]; f = np.clip((a[:, 1] - cut) / np.maximum(a[:, 1] - b[:, 1], 1e-5), .02, 1)[:, None]; P[:, k] = np.where(low[:, None], a + (b - a) * f, b); H[:, k] = np.where(low[:, None], H[:, k - 1] + (H[:, k] - H[:, k - 1]) * f, H[:, k])
    D = unit(np.gradient(P, axis=1) + 1e-9 * np.array([0, -1., 0])); W = unit(np.cross(D, N)); N = unit(np.cross(W, D)); N = np.where((N * np.stack([n0] * (steps + 1), 1)).sum(-1, keepdims=True) < -.6, -N, N)
    v = pick / fine; wide = r.uniform(.0018, .0044, locks)[:, None] * thin * np.interp(v, [0, .05, .2, .6, 1], [.12, .7, 1, .8, .2]); L, R = P - W * wide[..., None] / 1, P + W * wide[..., None] / 1; tile = r.integers(0, 4, locks)[:, None] / 4.
    pts = np.stack([L, R], 2).reshape(-1, 3); uv = np.stack([np.stack([tile + .005 + 0 * v, 0 * tile + v], -1), np.stack([tile + .245 + 0 * v, 0 * tile + v], -1)], 2).reshape(-1, 2); edge = (.45 * np.interp(v, [0, .1, .35], [.08, .15, 1]))[:, None]; round_ = np.stack([unit(N - edge * W), unit(N + edge * W)], 2).reshape(-1, 3)
    a = (np.arange(locks)[:, None] * (steps + 1) + np.arange(steps)).ravel() * 2; return pts, round_, uv, np.concatenate([np.stack([a, a + 1, a + 2], 1), np.stack([a + 1, a + 3, a + 2], 1)]), np.repeat((H - P)[:, :, None], 2, 2).reshape(-1, 3)


def sheet(size=(1024, 512), seed=2):
    """Four locks side by side: single hairs with gaps, thinning to the tip. Colour, height and cover."""
    r = np.random.default_rng(seed); w, h = size; tone, top, cover = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32), np.zeros((h, w), np.float32); v = np.linspace(0, 1, h); X = np.arange(w)
    for tile in range(4):
        for _ in range(15):
            c = (tile + .5 + r.uniform(-.44, .44)) * w / 4; bend = r.uniform(-9, 9) * v ** 2 + r.uniform(1, 5) * np.sin(v * r.uniform(3, 9) + r.uniform(0, 6)); x = np.clip(c + bend, tile * w / 4 + 3, (tile + 1) * w / 4 - 4); end = r.uniform(.55, 1.05); thick = r.uniform(5, 12) * np.clip((end - v) / .25, 0, 1); g, up = r.uniform(.45, 1), r.uniform(.3, 1)
            a = np.clip(thick[:, None] + .5 - np.abs(X - x[:, None]), 0, 1); hill = up * np.clip(1 - (np.abs(X - x[:, None]) / np.maximum(thick[:, None], .3)) ** 2, 0, 1); on = a > .3; tone = np.where(on, g, tone); top = np.where(on, np.maximum(hill, top * .4), top); cover = np.maximum(cover, a)
    return tone.astype(np.float32), top.astype(np.float32), cover.astype(np.float32)


def bristles(co, tri, nor, at, along, long, wide, seed=1):
    """Short single hairs (brows, stubble): one thin three-cornered blade each. at: where they stand, along: which way they lie, long: metres each."""
    r = np.random.default_rng(seed); n = len(at); tree = cKDTree(co); mid = co[tri].mean(1); _, f = cKDTree(mid).query(at); a, b, c = (co[tri[f, k]] for k in range(3)); fn = unit(np.cross(b - a, c - a)); p = at - fn * ((at - a) * fn).sum(1, keepdims=True); _, i = tree.query(p); up = nor[i]
    d = along + r.normal(size=(n, 3)) * .22; d = unit(d - up * (d * up).sum(1, keepdims=True) + up * r.uniform(.25, .6, (n, 1))); s = unit(np.cross(d, up)) * wide; pts = np.stack([p - s - up * .0004, p + s - up * .0004, p + d * long[:, None]], 1).reshape(-1, 3); return pts, np.repeat(unit(up + d * .2), 3, 0), np.tile([[0, 0], [1, 0], [.5, 1.]], (n, 1)), np.arange(3 * n).reshape(-1, 3), i
