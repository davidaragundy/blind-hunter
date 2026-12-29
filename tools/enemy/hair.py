"""Long wet hair, grown strand by strand: each lock starts on the scalp, falls, and slides over whatever is under it."""
import numpy as np
from scipy.spatial import cKDTree
from human import triangles, normals, unit
from skin import noise, step


def grow(co, tri, nor, eye, locks=1250, steps=8, seed=4, thin=1., cut=None, over=1., loose=0.):
    """co, tri, nor: the body it lies on. thin: how wide a lock is. cut: the height it was all cut off at. over: how much falls across the face. loose: the share of single hairs that stand off the rest, without which it is a hood. Returns points, normals, uvs, triangles, and how far each point moves when it hangs upside down."""
    r = np.random.default_rng(seed); E = np.array([0, eye[:, 1].mean(), eye[:, 2].mean()]); mid = co[tri].mean(1); y, z, x = mid[:, 1] - E[1], mid[:, 2] - E[2], np.abs(mid[:, 0])
    line = np.interp(z, [-.15, -.10, -.06, -.03, .0], [-.055, -.02, .03, .062, .075]) - .010 * np.exp(-(x / .02) ** 2); scalp = (y > line) & (y < .2)
    t = tri[scalp]; area = np.linalg.norm(np.cross(co[t[:, 1]] - co[t[:, 0]], co[t[:, 2]] - co[t[:, 0]]), axis=1); front = np.exp(-((mid[scalp][:, 2] - E[2] + .02) / .045) ** 2); p = area * (1 + 1.6 * front + (1.5 * step(-.09, -.13, z[scalp]) * step(.05, .0, y[scalp]) if cut is not None else 0) + 5 * np.exp(-((x[scalp] - .008) / .022) ** 2) * (y[scalp] > .06)); k = t[r.choice(len(t), locks, p=p / p.sum())]
    b = r.dirichlet((1, 1, 1), locks); at = (co[k] * b[..., None]).sum(1); n0 = unit((nor[k] * b[..., None]).sum(1)); tree = cKDTree(co)
    def under(q): # height over the skin and its direction, averaged over the nearest points so strands glide instead of stepping
        far, i = tree.query(q, 8); w = 1 / (far + .002) ** 2; w = (w / w.sum(1, keepdims=True))[..., None]; m = unit((nor[i] * w).sum(1)); return (((q[:, None] - co[i]) * nor[i]).sum(-1, keepdims=True) * w).sum((1, 2)), m, far[:, 0] < .05
    part = .012 + .003 * noise(at * 40); side = np.where(at[:, 0] > part, 1., -1.)
    fore = np.exp(-((at[:, 2] - E[2] + .005) / .035) ** 2) * step(-.12, .22, noise(np.stack([at[:, 0] * 26, 0 * at[:, 0] + 3.3, 0 * at[:, 0]], 1)) + np.where(side > 0, .40, .02) * over - (1 - over) * .5 + .05 * r.normal(size=locks)); layer = r.uniform(.002, .011, locks) if not loose else np.where(np.arange(locks) < loose * locks, r.uniform(.0076, .0145, locks), r.uniform(.0012, .0072, locks)); hairs = np.where(layer > .0075, .30, 1.) if loose else np.ones(locks); long = r.uniform(.26, .44, locks); pick = np.array([0, 1, 2, 3, 5, 7, 10, 14, 20]); fine = 20; seg = long / fine # close together over the skull, wider where it hangs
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
    tame = (np.abs(P[..., 0]).max(1) < .112) & ~stray; P, N, H, n0, hairs, locks = P[tame], N[tame], H[tame], n0[tame], hairs[tame], int(tame.sum())
    if cut is not None: # nothing hangs across the throat
        ok = ~((np.abs(P[..., 0]) < .030) & (P[..., 1] < E[1] - .11) & (P[..., 2] > E[2] - .085)).any(1); P, N, H, n0, hairs, locks = P[ok], N[ok], H[ok], n0[ok], hairs[ok], int(ok.sum())
    if cut is not None: # scissors, one straight line
        for k in range(1, steps + 1): low = P[:, k, 1] < cut + .004 * r.normal(size=locks); a, b = P[:, k - 1], P[:, k]; f = np.clip((a[:, 1] - cut) / np.maximum(a[:, 1] - b[:, 1], 1e-5), .02, 1)[:, None]; P[:, k] = np.where(low[:, None], a + (b - a) * f, b); H[:, k] = np.where(low[:, None], H[:, k - 1] + (H[:, k] - H[:, k - 1]) * f, H[:, k])
    D = unit(np.gradient(P, axis=1) + 1e-9 * np.array([0, -1., 0])); W = unit(np.cross(D, N)); N = unit(np.cross(W, D)); N = np.where((N * np.stack([n0] * (steps + 1), 1)).sum(-1, keepdims=True) < -.6, -N, N)
    v = pick / fine; wide = (r.uniform(.0018, .0044, locks) * hairs)[:, None] * thin * np.interp(v, [0, .05, .2, .6, 1], [.12, .7, 1, .8, .2]); L, R = P - W * wide[..., None] / 1, P + W * wide[..., None] / 1; tile = r.integers(0, 4, locks)[:, None] / 4.
    pts = np.stack([L, R], 2).reshape(-1, 3); uv = np.stack([np.stack([tile + .005 + 0 * v, 0 * tile + v], -1), np.stack([tile + .245 + 0 * v, 0 * tile + v], -1)], 2).reshape(-1, 2); edge = (.45 * np.interp(v, [0, .1, .35], [.08, .15, 1]))[:, None]; round_ = np.stack([unit(N - edge * W), unit(N + edge * W)], 2).reshape(-1, 3)
    a = (np.arange(locks)[:, None] * (steps + 1) + np.arange(steps)).ravel() * 2; return pts, round_, uv, np.concatenate([np.stack([a, a + 1, a + 2], 1), np.stack([a + 1, a + 3, a + 2], 1)]), np.repeat((H - P)[:, :, None], 2, 2).reshape(-1, 3)


HAIRLINE = ([-.15, -.112, -.095, -.080, -.068, -.056, -.044, -.030, -.014, .0], [-.060, -.050, -.028, -.024, -.016, .000, .018, .036, .051, .058])  # a woman's, from the nape to the forehead: how far behind the eyes, how high


def tied(co, tri, nor, eye, seed=9):
    """Hair pulled back into a tail that has been slept on: over the skull to the band, down behind, and whatever got away. co, tri, nor: head and clothes. Returns points, normals, uvs, triangles, and the band's middle and direction."""
    r = np.random.default_rng(seed); E = np.array([0, eye[:, 1].mean(), eye[:, 2].mean()]); mid = co[tri].mean(1); y, z, x = mid[:, 1] - E[1], mid[:, 2] - E[2], np.abs(mid[:, 0]); tree = cKDTree(co)
    line = np.interp(z, HAIRLINE[0], HAIRLINE[1]) + .003 * noise(mid * 70); scalp = (y > line) & (y < .2); t = tri[scalp]; area = np.linalg.norm(np.cross(co[t[:, 1]] - co[t[:, 0]], co[t[:, 2]] - co[t[:, 0]]), axis=1); edge = step(.022, .0, (y - line)[scalp])
    def under(q): far, i = tree.query(q, 8); w = 1 / (far + .002) ** 2; w = (w / w.sum(1, keepdims=True))[..., None]; m = unit((nor[i] * w).sum(1)); return (((q[:, None] - co[i]) * nor[i]).sum(-1, keepdims=True) * w).sum((1, 2)), m
    b = mid[(x < .02) & (np.abs(y - .012) < .01) & (z < -.08)]; tie = np.array([0, E[1] + .012, b[:, 2].min() - .013]); way = unit(np.array([.10, .10, -1.])); sets = []
    def sow(p, n): k = t[r.choice(len(t), n, p=p / p.sum())]; b = r.dirichlet((1, 1, 1), n); return (co[k] * b[..., None]).sum(1), unit((nor[k] * b[..., None]).sum(1))
    def inside(at): return at[:, 1] - E[1] > np.interp(at[:, 2] - E[2], *HAIRLINE) + .004 * noise(at * 90) + .003 * noise(at * 330)
    # over the skull
    at, n0 = sow(area * (1 + 2.6 * edge), 3000); ok = inside(at); at, n0 = at[ok], n0[ok]; n = len(at); rim = step(.014, .002, at[:, 1] - E[1] - np.interp(at[:, 2] - E[2], *HAIRLINE)); fine = 14; q = at.copy(); P, N = [at - n0 * .0004], [n0]; layer = r.uniform(.0012, .0085, n); goal = tie + r.normal(size=(n, 3)) * [.0055, .0055, .003] - way * .004; swirl = r.uniform(0, 50, (n, 1)); sag = np.stack([0 * at[:, 0], -.10 * np.sin(np.pi * np.clip((E[1] + .10 - at[:, 1]) / .12, 0, 1)), 0 * at[:, 0]], 1)
    for s in range(fine):
        left = fine - s; d = goal - q; L = np.linalg.norm(d, axis=1, keepdims=True); away, m = under(q); d = unit(d + sag * L * (left / fine)); d = unit(d - m * (d * m).sum(1, keepdims=True) * (1 if left > 3 else left / 4)); q = q + d * L / left * (1.10 if left > 2 else 1); q = q + .0011 * np.stack([noise(q * 45 + swirl + c * 7) for c in range(3)], 1) * (left > 2); away, m = under(q); u = (s + 1) / fine; want = layer * min(1, .25 + 2.2 * u) + .004 * u ** 2; q = q + m * ((want - away) * (1 if left > 2 else 0))[:, None]; q = goal if left == 1 else q; P.append(q); N.append(m)
    P, N = np.stack(P, 1), np.stack(N, 1)
    for _ in range(3): P[:, 1:-1] = P[:, 1:-1] * .5 + (P[:, 2:] + P[:, :-2]) * .25
    P, N = P[:, ::2].copy(), unit(N[:, ::2]); low = (layer[:, None] * np.minimum(1, .35 + .35 * np.arange(1, 7)) + .0016).ravel()
    for _ in range(3): f = P[:, 1:-1].reshape(-1, 3); away, m = under(f); P[:, 1:-1] = (f + m * np.maximum(low - away, 0)[:, None]).reshape(n, -1, 3)
    sets.append((P, N, r.uniform(.0020, .0042, n) * (1 - .6 * rim), (.03, .55), [.12, .8, 1, 1, 1, 1, .8, .7]))
    def hang(q, d, long, steps, gap, pull, wild, seed_, w=None):
        P, N = [q], [under(q)[1]]; w = r.uniform(0, 50, (len(q), 1)) if w is None else w; seg = (long / steps)[:, None]
        for s in range(steps): d = unit(d + np.array([0, -1., 0]) * pull + wild * np.stack([noise(q * 16 + w + c * 7) for c in range(3)], 1)); q = q + d * seg; away, m = under(q); q = q + m * np.maximum(gap - away, 0)[:, None]; P.append(q); N.append(unit(m + .4 * d[:, [0, 2, 1]]))
        P, N = np.stack(P, 1), np.stack(N, 1)
        for _ in range(2): P[:, 1:-1] = P[:, 1:-1] * .5 + (P[:, 2:] + P[:, :-2]) * .25
        return P, N
    # the tail
    n = 460; a = r.uniform(0, 2 * np.pi, n); rad = np.sqrt(r.uniform(0, 1, n)); s1 = unit(np.cross(way, [0, 1., 0])); s2 = np.cross(s1, way); out = s1 * np.cos(a)[:, None] + s2 * np.sin(a)[:, None]; P, N = hang(tie + out * (rad * .0085)[:, None], unit(way + out * (rad * .55)[:, None]), r.uniform(.15, .25, n), 12, .0045 + .012 * rad, .34, .16, 0); mid_ = P.mean(0, keepdims=True); N = unit(N * .25 + unit(P - mid_ + 1e-6)); sets.append((P, N, r.uniform(.0022, .0048, n), (.05, 1), [.7, 1, 1, .9, .7, .35]))
    # what got away: at the temples, at the neck, and standing up off the top
    temple = area * step(.018, .002, (y - line)[scalp]) * step(.030, .042, x[scalp]) * step(-.080, -.066, z[scalp]) * step(-.046, -.058, z[scalp]) * step(-.030, -.018, y[scalp]); side = mid[scalp][:, 0]; q = np.concatenate([sow(temple * (side * k > 0) + 1e-12, 3)[0] for k in (1, -1)]); many = 20; lock = np.repeat(np.arange(6), many); q = q[lock] + r.normal(size=(len(lock), 3)) * [.0008, .0036, .0036]; sg = np.sign(q[:, 0]); n = len(q); P, N = hang(q, unit(np.stack([sg * .45, -.45 + 0 * sg, .10 + 0 * sg], 1) + r.normal(size=(n, 3)) * .07), np.array([.15, .09, .12, .13, .10, .16])[lock] * r.uniform(.6, 1.05, n), 14, .0015 + .004 * r.uniform(size=n) ** 2, .30, .22, 1, r.uniform(0, 50, (6, 1))[lock] + r.uniform(0, .5, (n, 1))); sets.append((P, N, r.uniform(.0003, .0010, n), (.02, 1), [.6, 1, .9, .7, .3]))
    nape = area * step(.02, .002, (y - line)[scalp]) * step(-.085, -.10, z[scalp]); q, n0 = sow(nape + 1e-12, 60); P, N = hang(q, unit(n0 * .3 + [0, -1., 0]), r.uniform(.03, .10, 60), 12, .002 + .004 * r.uniform(size=60), .25, .28, 2); sets.append((P, N, r.uniform(.0005, .0012, 60), (.02, 1), [.6, 1, .9, .7, .3]))
    q, n0 = sow(area, 240); d = tie - q; d = unit(unit(d - n0 * (d * n0).sum(1, keepdims=True)) + n0 * r.uniform(.1, .45, (240, 1)) + r.normal(size=(240, 3)) * .15); P, N = hang(q + n0 * .003, d, r.uniform(.015, .045, 240), 6, .004, .16, .30, 3); sets.append((P, N, r.uniform(.00012, .00028, 240), (.1, 1), [1, 1, .8, .3]))
    out_ = [[], [], [], []]; base = 0
    for P, N, wide, (v0, v1), taper in sets:
        n, m = P.shape[:2]; D = unit(np.gradient(P, axis=1) + 1e-9); W = unit(np.cross(D, N)); N = unit(np.cross(W, D)); v = np.linspace(0, 1, m); hw = wide[:, None] * np.interp(v, np.linspace(0, 1, len(taper)), taper); L, R = P - W * hw[..., None], P + W * hw[..., None]; tile = r.integers(0, 4, n)[:, None] / 4.; vv = v0 + (v1 - v0) * v; k = np.repeat(np.minimum(vv, 1)[None], n, 0)
        out_[0].append(np.stack([L, R], 2).reshape(-1, 3)); out_[1].append(np.stack([unit(N - .4 * W), unit(N + .4 * W)], 2).reshape(-1, 3)); out_[2].append(np.stack([np.stack([tile + .005 + 0 * k, k], -1), np.stack([tile + .245 + 0 * k, k], -1)], 2).reshape(-1, 2)); a = (np.arange(n)[:, None] * m + np.arange(m - 1)).ravel() * 2; out_[3].append(np.concatenate([np.stack([a, a + 1, a + 2], 1), np.stack([a + 1, a + 3, a + 2], 1)]) + base); base += n * m * 2
    return [np.concatenate(o) for o in out_], tie, way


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


def cards(file, head, eye, shell, shell_no, keep=1., long=1., cut=None, rough=.0, rows=9, seed=1):
    """A finished head of hair made of strand cards (Marc Sawyer's), laid on this skull: fewer rows in each card, pushed clear of skin and clothes, made longer or cut off.
    head: points of the skin of the head. Returns points, normals, uvs, triangles; three quarters of its sheet are three shades of a lock, the last the loose single hairs that lie over everything."""
    from sculpt import Sculpture
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    r = np.random.default_rng(seed); E = np.mean(eye, 0); k = head[(head[:, 1] > E[1] + .035)]; band = k[np.abs(k[:, 1] - E[1] - .05) < .012]; half = np.percentile(np.abs(band[:, 0]), 98); z0, z1 = np.percentile(band[:, 2], [1, 99]); size = np.array([half / 7.5, 0, (z1 - z0) / 2 / 8.2]); size[1] = (size[0] + size[2]) / 2; top = k[:, 1].max(); mid = np.array([0, top, (z0 + z1) / 2]); P, U, V, F = [], [], [], []; o = 0; tree = cKDTree(shell)
    even = np.linspace(0, 1, rows) ** 1.45 # closer together over the crown, where a lock bends
    for m in range(5):
        s = Sculpture(file, m); T = s.tri; n = len(s.co); lab = connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 0]], np.r_[T[:, 1], T[:, 2]])), (n, n)), False)[1]; order = np.argsort(lab, kind='stable'); cards_ = np.split(order, np.flatnonzero(np.diff(lab[order])) + 1); u0, u1 = s.uv[:, 0].min(), s.uv[:, 0].max()
        for c in cards_:
            if r.uniform() > (keep * .25 if m == 0 else keep * .5 if m == 1 else keep if m < 4 else 1): continue
            cols = []; u = (s.uv[c, 0] - u0) / (u1 - u0)
            for w in (0, .5, 1):
                q = c[np.abs(u - w) < .2]; q = q[np.argsort(-s.uv[q, 1])]; v = (.95 - s.uv[q, 1]) / .91; t = v.min() + (v.max() - v.min()) * even; cols.append(np.stack([np.interp(t, v, s.co[q, a]) for a in range(3)], 1))
            p = (np.stack(cols, 1) - [0, 169.9, -5.2]) * size; low = np.minimum(p[..., 1] + .115, 0); p[..., 1] += low * (long - 1); p = p + mid
            if cut is not None: # shorter cards rather than cut ones, each at a length of its own
                end = cut + r.normal() * rough; y = p[:, 1, 1]
                if y.min() < end:
                    t = even; hit = np.argmax(y < end); at = 0 if hit == 0 else t[hit - 1] + (t[hit] - t[hit - 1]) * (y[hit - 1] - end) / max(y[hit - 1] - y[hit], 1e-6)
                    if at < .15: continue
                    p = np.stack([np.stack([np.interp(t * at, t, p[:, a, b]) for b in range(3)], 1) for a in range(3)], 1)
            q = p[rows // 3, 1] - mid; shade = int(np.clip(1.5 + 1.2 * noise(np.array([[np.arctan2(q[0], q[2]) * 5.5, 2.2 * q[1] / .1, 7.]]))[0] + .4 * r.normal(), 0, 2.99)) if m < 4 else 3; P.append(p); # a lock is one colour, not every card its own
            U.append(np.stack(np.broadcast_arrays((shade + .02 + .96 * np.array([0, .5, 1])[None]) / 4, even[:, None]), -1)); a = (np.arange(rows - 1)[:, None] * 3 + np.arange(2)).ravel() + o; F.append(np.concatenate([np.stack([a, a + 3, a + 4], 1), np.stack([a, a + 4, a + 1], 1)])); o += rows * 3
    P = np.stack(P); wide = (P[:, :, 2:] - P[:, :, :1]); face_ = np.cross(wide, np.gradient(P, axis=1)[:, :, 1:2]); turned = (face_ * (P[:, :, 1:2] - (mid - [0, .085, 0]))).sum((1, 2, 3)) < 0; F = [f if t else f[:, ::-1] for f, t in zip(F, turned)] # seen from outside each card shows its front
    # who lies on top stays on top: how high a card lay among its neighbours in the finished head of hair is how high it lies here, and every root is tucked in under the rest
    C = P[:, rows // 2, 1]; deep = np.linalg.norm(P - (mid - [0, .085, 0]), axis=-1).mean((1, 2)); near_ = cKDTree(C).query(C, 14)[1]; rank = (deep[near_] < deep[:, None]).mean(1); lift = (.0014 + .0052 * rank + r.uniform(0, .0006, len(P)))[:, None, None] * np.interp(even, [0, .22], [.15, 1])[None, :, None]; down = -.02 * np.interp(even, [0, .3], [1, 0])[None, :, None] # and pressed onto the scalp at its start
    for _ in range(4):
        d, i = tree.query(P.reshape(-1, 3), 6); w = 1 / (d + .002) ** 2; w = (w / w.sum(1, keepdims=True))[..., None]; no = unit((shell_no[i] * w).sum(1)); high = (((P.reshape(-1, 3)[:, None] - shell[i]) * shell_no[i]).sum(-1, keepdims=True) * w).sum((1, 2)).reshape(P.shape[:3]); go = np.clip(lift - high, down, .02) * (d[:, 0].reshape(P.shape[:3]) < .04); go[:, 1:-1] = np.maximum(go[:, 1:-1], .5 * (go[:, 2:] + go[:, :-2])); P = P + no.reshape(P.shape) * go[..., None]
    # over the crown nothing stands off the skull like a tent: what is higher than its place in the pile is laid down
    d, i = tree.query(P.reshape(-1, 3), 6); w = 1 / (d + .002) ** 2; w = (w / w.sum(1, keepdims=True))[..., None]; no = unit((shell_no[i] * w).sum(1)); high = (((P.reshape(-1, 3)[:, None] - shell[i]) * shell_no[i]).sum(-1, keepdims=True) * w).sum((1, 2)).reshape(P.shape[:3]); over = np.clip((P[..., 1] - E[1] - .055) / .025, 0, 1); P = P - no.reshape(P.shape) * (np.maximum(high - lift - .0045, 0) * over)[..., None]
    core = mid - [0, .085, 0]; P[:, 1:-1] = P[:, 1:-1] * .5 + (P[:, 2:] + P[:, :-2]) * .25; out = P - core; out[..., 1] = np.maximum(out[..., 1], 0); D = unit(np.gradient(P, axis=1)); no = unit(out); no = unit(no - (no * D).sum(-1, keepdims=True) * D); X = unit(P[:, :, 2:] - P[:, :, :1]); no = unit(no + X * np.array([-.16, 0, .16])[None, None, :, None]); return P.reshape(-1, 3), no.reshape(-1, 3), np.concatenate([u.reshape(-1, 2) for u in U]), np.concatenate(F)


def strand_sheet(file, dark, pale, size=1024):
    """The sheet for cards(): its locks in three shades of one head of hair, darker at the root, and the thin tapering strands of its top layer. Colour with cover, and how high each strand stands."""
    from PIL import Image
    import io, json, struct
    b = open(file, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]; w = size // 4; y = np.linspace(0, 1, size)[:, None]; out, high = [], []; r = np.random.default_rng(3)
    def strip(k, left, right):
        v = J['bufferViews'][J['images'][k]['bufferView']]; o = v.get('byteOffset', 0); im = Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGBA'); W, H = im.size; im = np.asarray(im.crop((int(left * W), int(.035 * H), int(right * W), int(.955 * H))).transpose(Image.FLIP_TOP_BOTTOM).resize((w, size), Image.LANCZOS), np.float32) / 255
        a = im[..., 3]; g = im[..., :3].mean(-1); on = a > .4; lo, hi = np.percentile(g[on], [4, 97]); g = np.where(a > .1, np.clip((g - lo) / (hi - lo), 0, 1), .5)
        start = np.repeat(r.uniform(0, 1, w // 3 + 1) ** 1.6, 3)[:w] * .085; side = np.minimum(np.arange(w) + .5, w - .5 - np.arange(w)) / w; frayed = np.clip((side - .10 * np.repeat(r.uniform(0, 1, w // 4 + 1), 4)[:w]) * 40, 0, 1) if k == 0 else 1 # every strand starts where it likes, and the sides are frayed: no card shows a straight edge
        return a * np.clip((y - start) * 60, 0, 1) * frayed, g
    lock, loose = strip(0, .75, .95), strip(3, .545, .705)
    for (a, g), k in ((lock, .04), (lock, .13), (lock, .22), (loose, .20)): c = np.array(dark) + (np.array(pale) - np.array(dark)) * np.clip(g[..., None] * .50 + k + .05, 0, 1); c = c * (.80 + .20 * np.clip(y[..., None] * 4, 0, 1)) * (1 + .22 * np.clip(y[..., None] - .5, 0, 1)); out.append(np.concatenate([c, a[..., None]], -1)); high.append(g)
    return np.concatenate(out, 1).astype(np.float32), np.concatenate(high, 1).astype(np.float32)
