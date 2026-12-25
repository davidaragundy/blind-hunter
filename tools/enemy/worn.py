"""Finished clothes from other people's models, laid on our bodies: Lindsey's dress and the deputy's hat. Each keeps its own cut and folds."""
import os
import numpy as np
from scipy.spatial import cKDTree
from sculpt import Sculpture, normals, unit

at_ = lambda name: f"{os.environ.get('SCULPTS', 'raw/objaverse')}/{name}.glb"
ramp = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))


def dress(h, tri, old):
    """'Dress with shoes' by Hadimhmd. old: the dress this body wore before, for how a skirt follows the legs. Same shape as Human.wear()."""
    s = Sculpture(at_('8a0867c751334f0f8993e2fcabb59e85'), 0); H = h.head_at; key, w = np.unique(s.co.round(4), axis=0, return_inverse=True); w = w.ravel(); T = w[s.tri]
    waist, neck = (H['spine_02'][1] + H['spine_01'][1]) / 2 + .02, H['neck_01'][1] - .012; k = (neck - waist) / (12.1 - 7.0); y = waist + (key[:, 1] - 7.0) * k; body = h.co[np.unique(tri)]; body = body[np.abs(body[:, 0]) < .16]
    mid = lambda y0, r=.03: (lambda q: (q[:, 2].min() + q[:, 2].max()) / 2)(body[np.abs(body[:, 1] - y0) < r]); zs = np.interp(y, [waist - .1, waist, H['spine_05'][1] - .06], [mid(waist - .06), mid(waist), mid(H['spine_05'][1] - .06)]); theirs = np.interp(key[:, 1], [4, 7, 10], [-.86, -.85, -.74]); wide = H['upperarm_l'][0] / 2.05; p = np.stack([(key[:, 0] + .08) * wide, y, zs + (key[:, 2] - theirs) * k * .96], 1)
    for sg, q in ((1, 'l'), (-1, 'r')): # the sleeves: straight down the arm, then bent with the elbow
        a, e, f = H[f'upperarm_{q}'], H[f'lowerarm_{q}'], H[f'hand_{q}']; A = np.array([sg * 2.05, 11.55, -.95]); B = np.array([sg * 5.0, 8.15, -.95]); d0 = unit(B - A); d1, d2 = unit(e - a), unit(f - e); v = key - A; t = v @ d0; off = v - t[:, None] * d0; on = ramp(-.15, .85, t) * (key[:, 0] * sg > 1.0) * ramp(1.6, 1.2, np.linalg.norm(off, axis=1))
        n0 = unit(np.cross(d0, [0, 0, 1.])); m0 = np.cross(d0, n0); L = np.linalg.norm(e - a)
        def frame(d): n = unit(np.cross(d, [0, 0, 1.])); return n, np.cross(d, n)
        r = t * k; bend = ramp(L - .05, L + .05, r); n1, m1 = frame(d1); n2, m2 = frame(d2); x, z = off @ n0 * k * .95, off @ m0 * k * .95; up = a + r[:, None] * d1 + x[:, None] * n1 + z[:, None] * m1; down = e + (r - L)[:, None] * d2 + x[:, None] * n2 + z[:, None] * m2; p = p + ((up * (1 - bend[:, None]) + down * bend[:, None]) - p) * on[:, None]
    # nothing of the body shows through it
    use = np.unique(tri); limb = np.array([i for i, n in enumerate(h.names) if n[:-2] in ('hand', 'thumb_01', 'index_01')]); nor = normals(h.co, tri); tree = cKDTree(h.co[use]); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); count = np.bincount(e[:, 0], minlength=len(p))[:, None]
    for turn in range(14):
        far, i = tree.query(p, 5); c, n = h.co[use][i], nor[use][i]; q = 1 / (far + .003) ** 2; q /= q.sum(1, keepdims=True); high = (((p[:, None] - c) * n).sum(-1) * q).sum(1); go = unit((n * q[..., None]).sum(1)) * (np.clip(.0075 - high, 0, .02) * (far[:, 0] < .05))[:, None]
        for _ in range(3): m = np.zeros_like(go); np.add.at(m, e[:, 0], go[e[:, 1]]); go = np.maximum(np.abs(go), np.abs(m / count) * .8) * np.sign(go + m / count * 1e-3 + 1e-12)
        p = p + go
    far, i = tree.query(p, 10); q = 1 / (far + .008) ** 2; q /= q.sum(1, keepdims=True); W = (h.weights[use][i] * q[..., None]).sum(1); far, i = cKDTree(old['co']).query(p, 12); q = 1 / (far + .01) ** 2; q /= q.sum(1, keepdims=True); skirt = ramp(H['pelvis'][1] + .06, H['pelvis'][1] - .06, p[:, 1])[:, None]; W = W * (1 - skirt) + (old['w'][i] * q[..., None]).sum(1) * skirt
    for _ in range(4): m = np.zeros_like(W); np.add.at(m, e[:, 0], W[e[:, 1]]); W = W * .5 + m / count * .5
    W /= W.sum(1, keepdims=True); n = normals(p, T); far, i = cKDTree(p).query(h.co, 3); deep = (((h.co[:, None] - p[i]) * n[i]).sum(-1)).max(1); hide = np.where((deep < -.002) & (far[:, 0] < .05) & (h.co[:, 1] < neck - .03) & (h.co[:, 1] > p[:, 1].min() + .05))[0]
    for q in 'lr': # and no arm inside the sleeve
        a, e, f = H[f'upperarm_{q}'], H[f'lowerarm_{q}'], H[f'hand_{q}']; own = h.weights[:, [h.names.index(f'lowerarm_{q}')]].sum(1); up = h.weights[:, [h.names.index(f'upperarm_{q}')]].sum(1); hide = np.union1d(hide, np.where(((up > .5) & ((h.co - a) @ unit(e - a) > .03)) | ((own > .5) & ((h.co - e) @ unit(f - e) < 4.6 * k - np.linalg.norm(e - a) - .035)))[0])
    fl = s.colour; r, g, b = fl[..., 0], fl[..., 1], fl[..., 2]; lum = fl.mean(-1); lum = np.where(lum > .97, .8, lum); c = np.zeros_like(fl) + np.array([.115, .185, .315], np.float32)
    for on, to in ((np.clip((np.minimum(r, g) - b - .35) * 3, 0, 1), (.20, .30, .47)), (np.clip((b - r - .15) * 5, 0, 1), (.30, .40, .55)), (np.clip((.42 - lum) * 5, 0, 1), (.045, .075, .15)), (np.clip((r - b - .28) * 5, 0, 1) * (g < .78) * (lum > .42), (.155, .235, .385))): c = c + (np.array(to, np.float32) - c) * on[..., None]
    belt = np.zeros(lum.shape, bool); belt[285:512, 145:430] = True; c[belt] = (fl[belt] * .55 + .008)
    return dict(co=p, fv=np.c_[T, T[:, 2]], fu=np.c_[s.tri, s.tri[:, 2]], uv=s.uv * [1, -1] + [0, 1], w=W, hide=hide, dir=old['dir'], picture=c)


def four(W):
    """Only four bones can hold a point. The fifth strongest is taken off all of them, so that one lets go where the next takes over, without a jump."""
    W = np.maximum(W - np.sort(W, 1)[:, -5:-4], 0) + 1e-9 * W; return W / W.sum(1, keepdims=True)


def outer(s):
    """Its cloth is two skins with a gap between them: only the one that faces the world. The two were written one after the other, triangle for triangle."""
    e = s.co[s.tri]; n = unit(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0])); m = e.mean(1); j = cKDTree(m).query(m, 30)[1]; op = (n[j] * n[:, None]).sum(-1) < -.7; mate = np.where(op.any(1), j[np.arange(len(m)), op.argmax(1)], -1); i = np.where(mate >= 0)[0]; off, c = np.unique(np.abs(mate[i] - i), return_counts=True); K = off[c.argmax()]
    best = [i[mate[i] - i == q] for q in (K, -K)]; mid = s.co.mean(0); score = [(n[b] * (m[b] - mid)).sum() for b in best]; lay_ = best[int(np.argmax(score))]; a, b = lay_.min(), lay_.max(); return s.tri[a:b + 1]


def sewn(key, w, T, part):
    """Panels that only lie edge to edge are joined: each point of a rim meets the nearest one of the next panel's rim, both ways."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    t = w[T]; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); who = np.tile(np.unique(part + np.where(part == 'front', np.where(key[t].mean(1)[:, 0] > 0, 'l', 'r'), ''), return_inverse=True)[1], 3); u, i, c = np.unique(e, axis=0, return_index=True, return_counts=True); rim = c == 1; own = np.full(len(key), -1); own[u[rim].ravel()] = np.repeat(who[i[rim]], 2); v = np.where((own >= 0) & ~np.isin(np.arange(len(key)), t[part == 'button']))[0]; pairs = []
    for a in np.unique(own[v]): A, B = v[own[v] == a], v[own[v] != a]; d, j = cKDTree(key[B]).query(key[A]); near = (d < 5) & ~((np.abs(key[A][:, 0]) < 13) & (key[A][:, 2] > 5)); pairs.append(np.stack([A[near], B[j[near]]], 1)); print('sewn', a, len(A), near.sum())
    pairs = np.concatenate(pairs); n, l = connected_components(coo_matrix((np.ones(len(pairs)), pairs.T), (len(key),) * 2), directed=False); m = np.zeros((n, 3)); np.add.at(m, l, key); return m / np.bincount(l)[:, None], l[w]


def shirt(h, tri, old):
    """'Men's casual Shirt' by DineshThennarasan: collar, placket, yoke, cuffs and buttons as they were sewn. old: the shirt and trousers this body wore before; the trousers stay. Same shape as Human.wear(), with the first triangle of the new shirt under 'cut'."""
    from build import pieces
    f = '996c8d78905f433183ac368086580f82'; PIECES = {3: 'back', 4: 'yoke', 6: 'collar', 8: 'front', 10: 'collar', 13: 'front', 11: 'r', 2: 'r', 14: 'l', 7: 'l', **{i: 'button' for i in (0, 1, 5, 9, 12, 15, 16)}}; H = h.head_at; co, uv, T, part, side, o = [], [], [], [], [], 0
    for i, n in PIECES.items(): s = Sculpture(at_(f), i); s.tri = s.tri if n == 'button' else outer(s); co.append(s.co); uv.append(s.uv); T.append(s.tri + o); part += [n] * len(s.tri); o += len(s.co); side.append(np.full(len(s.co), {'r': -1, 'l': 1}.get(n, 0)))
    co, uv, T, part, side = np.concatenate(co), np.concatenate(uv), np.concatenate(T), np.array(part), np.concatenate(side)
    is_b = np.zeros(len(co)); is_b[np.unique(T[part == 'button'])] = 1; key, w = np.unique(np.c_[co.round(1), is_b], axis=0, return_inverse=True); key, w = key[:, :3], w.ravel(); key, w = sewn(key, w, T, part); arm = np.zeros(len(key)); arm[w] = side; body = h.co[np.unique(tri)]; belly = body[np.abs(body[:, 0]) < .15]
    # the trunk: hem under the belt, shoulder seam on the shoulder
    hem, top = 50., 302.; y0, y1 = H['pelvis'][1] - .02, body[np.abs(np.abs(body[:, 0]) - H['upperarm_l'][0] + .005) < .01][:, 1].max() + .008; k = (y1 - y0) / (top - hem); mid = lambda y, r=.03: (lambda q: (q[:, 2].min() + q[:, 2].max()) / 2)(belly[np.abs(belly[:, 1] - y) < r]); ys = np.linspace(y0, H['spine_05'][1] - .03, 9); zs = np.array([mid(y) for y in ys]); trunk = key[(np.abs(arm) < .5)]
    ts = np.array([(lambda q: (q[:, 2].min() + q[:, 2].max()) / 2)(trunk[np.abs(trunk[:, 1] - (hem + (y - y0) / k)) < 8]) for y in ys]); wide = (H['upperarm_l'][0] + .012) / 78.; neck = H['neck_01']; y = y0 + (key[:, 1] - hem) * k; p = np.stack([key[:, 0] * wide, y, np.interp(y, ys, zs) + (key[:, 2] - np.interp(y, ys, ts)) * k * 1.04], 1)
    col = ramp(300, 322, key[:, 1]) * (np.abs(key[:, 0]) < 36); sk = body[(np.abs(body[:, 1] - neck[1] - .055) < .015) & (np.abs(body[:, 0]) < .08)]; q = key[(key[:, 1] > 318) & (np.abs(key[:, 0]) < 36)]; at = np.stack([key[:, 0] * wide * .97, p[:, 1], sk[:, 2].min() - .012 + (key[:, 2] - q[:, 2].min()) * k * 1.12], 1); p = p + (at - p) * col[:, None]
    # the sleeves: slice by slice along their own middle line, laid along his arm
    for sg, n in ((1, 'l'), (-1, 'r')):
        on = np.where(arm * sg > .5)[0]; v = key[on]; a, e, f_ = H[f'upperarm_{n}'], H[f'lowerarm_{n}'], H[f'hand_{n}']; A, B = np.array([sg * 82., 278., -22.]), np.array([sg * 118., 72., 44.]); line = np.linspace(0, 1, 15)[:, None] * (B - A) + A
        for _ in range(12): # finds the middle line
            d = unit(np.gradient(line, axis=0)); new = line.copy()
            for i in range(1, 15): t = (v - line[i]) @ d[i]; near = v[(np.abs(t) < 9)]; new[i] = (near.min(0) + near.max(0)) / 2 if len(near) > 20 else line[i]
            line = new; line[1:-1] = line[1:-1] * .5 + (line[2:] + line[:-2]) * .25; u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; g = np.linspace(0, u[-1], 15); line = np.stack([np.interp(g, u, line[:, j]) for j in range(3)], 1)
        L = g[-1]; fine = np.linspace(0, L, 200); F = np.stack([np.interp(fine, g, line[:, j]) for j in range(3)], 1); D = unit(np.stack([np.interp(fine, g, unit(np.gradient(line, axis=0))[:, j]) for j in range(3)], 1)); i = cKDTree(F).query(v)[1]; t = fine[i] + ((v - F[i]) * D[i]).sum(1); off = v - F[i] - ((v - F[i]) * D[i]).sum(1)[:, None] * D[i]
        l1, l2 = np.linalg.norm(e - a), np.linalg.norm(f_ - e); full = l1 + l2 + .012; r = t / L * full; d1, d2 = unit(e - a), unit(f_ - e); bend = ramp(l1 - .06, l1 + .06, r)[:, None]; way = unit(d1 * (1 - bend) + d2 * bend); along = np.where(r[:, None] < l1, a + r[:, None] * d1, e + (r[:, None] - l1) * d2); s_ = np.linspace(-.3, full + .1, 400); b_ = ramp(l1 - .06, l1 + .06, s_)[:, None]; w_ = unit(d1 * (1 - b_) + d2 * b_); path = np.cumsum(w_ * (s_[1] - s_[0]), 0); i0 = np.argmin(np.abs(s_)); path += a - path[i0]; path += (f_ - np.array([np.interp(l1 + l2, s_, path[:, j]) for j in range(3)])) * ramp(0, l1 + l2, s_)[:, None]; along = np.stack([np.interp(r, s_, path[:, j]) for j in range(3)], 1)
        out = lambda d: unit(np.array([[sg, 0, 0.]]) - (d[:, :1] * sg) * d); o0 = out(D[i]); m0 = np.cross(D[i], o0); o1 = out(way); m1 = np.cross(way, o1); q = along + ((off * o0).sum(1) * k * .98)[:, None] * o1 + ((off * m0).sum(1) * k * .98)[:, None] * m1; mix_ = ramp(-14, 46, t)[:, None]; p[on] = p[on] * (1 - mix_) + q * mix_
    TT = w[T]; ok = (TT[:, 0] != TT[:, 1]) & (TT[:, 1] != TT[:, 2]) & (TT[:, 0] != TT[:, 2]); T, TT, part = T[ok], TT[ok], part[ok]; btn = np.zeros(len(p), bool); btn[np.unique(TT[part == 'button'])] = True; collar = np.zeros(len(p), bool); collar[np.unique(TT[part == 'collar'])] = True
    # no skin through it, and no lumps where it was pushed off the skin
    use = np.unique(tri); use = use[h.co[use, 1] > y0 - .1]; nor = normals(h.co, tri); tree = cKDTree(h.co[use]); e = np.concatenate([TT[:, [0, 1]], TT[:, [1, 2]], TT[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); count = np.maximum(np.bincount(e[:, 0], minlength=len(p)), 1)[:, None]
    spread = lambda x: (lambda m: (np.add.at(m, e[:, 0], x[e[:, 1]]), m / count)[1])(np.zeros_like(x)); first = p.copy()
    for turn in range(16):
        far, i = tree.query(p, 5); c, n = h.co[use][i], nor[use][i]; q = 1 / (far + .003) ** 2; q /= q.sum(1, keepdims=True); high = (((p[:, None] - c) * n).sum(-1) * q).sum(1); go = unit((n * q[..., None]).sum(1)) * (np.clip(np.where(collar, .006, .008) - high, 0, .02) * (far[:, 0] < .06) * .8)[:, None]
        for _ in range(4): go = np.where(np.linalg.norm(go, axis=1, keepdims=True) > .0002, go, spread(go) * .97)
        p = p + go
    d = p - first
    for _ in range(10): d = d * .4 + spread(d) * .6
    p = np.where(btn[:, None], p, first + d * 1.04); body_ = np.where(~btn & ~collar)[0]; first_, i = cKDTree(first[body_]).query(first[btn]); p[btn] = first[btn] + (p[body_] - first[body_])[i]; ids = pieces(len(p), np.c_[TT, TT[:, 2]])
    far, i = tree.query(p, 10); q = 1 / (far + .008) ** 2; q /= q.sum(1, keepdims=True); W = (h.weights[use][i] * q[..., None]).sum(1)
    for _ in range(6): W = W * .5 + spread(W) * .5
    head = [h.names.index(j) for j in ('head', 'jaw') if j in h.names]; nk = h.names.index('neck_01'); W[:, nk] += W[:, head].sum(1); W[:, head] = 0; W /= W.sum(1, keepdims=True); i = cKDTree(p[body_]).query(p[btn])[1]; W[btn] = W[body_][i]; nb = normals(p, TT)
    for q in np.unique(ids[btn]): b = np.where(btn & (ids == q))[0]; j = cKDTree(p[body_]).query(p[b].mean(0), 12)[1]; n = unit(nb[body_][j].mean(0)[None])[0]; n = n * np.sign(n[2]); flat = (key[b] - key[b].mean(0)) * k; own = np.linalg.svd(flat - flat.mean(0))[2][2]; own = own * np.sign(own[2]); ax = np.cross(own, n); c_ = own @ n; K_ = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); p[b] = p[body_][j].mean(0) + n * .0036 + flat @ (np.eye(3) + K_ + K_ @ K_ / (1 + c_)).T; W[b] = W[b].mean(0)
    W = four(W)
    # his old shirt goes, his trousers stay
    c = old['co']; loose = pieces(len(c), old['fv']); low = np.array([c[loose == q][:, 1].min() < .4 for q in range(loose.max() + 1)])[loose]; keep = low[old['fv']].all(1); n0, m0 = len(c), len(old['uv']); T4 = np.c_[TT, TT[:, 2]] + n0; cloth = part != 'button'; order = np.r_[np.where(cloth)[0], np.where(~cloth)[0]]
    ny = normals(p, TT); far, i = cKDTree(p[body_]).query(h.co, 3); under = (((h.co[:, None] - p[body_][i]) * ny[body_][i]).sum(-1)).max(1); wrist = np.zeros(len(h.co), bool); nk_ = neck[1] + .005
    for n in 'lr': a, e_ = H[f'lowerarm_{n}'], H[f'hand_{n}']; on = h.weights[:, [h.names.index(f'lowerarm_{n}'), h.names.index(f'hand_{n}')]].sum(1) > .5; wrist |= on & ((h.co - a) @ unit(e_ - a) > np.linalg.norm(e_ - a) - .03)
    hide = np.where((under < -.003) & (far[:, 0] < .07) & (h.co[:, 1] < nk_ - .02) & (h.co[:, 1] > y0 + .04) & ~wrist)[0]; legs = [v for v in old['hide'] if h.co[v, 1] < nk_ - .03 and not wrist[v]]
    return dict(co=np.r_[c, p], fv=np.r_[old['fv'][keep], T4[order]], fu=np.r_[old['fu'][keep], (np.c_[T, T[:, 2]] + m0)[order]], uv=np.r_[old['uv'], uv * 695 * k / .115], w=np.r_[old['w'], W], hide=np.union1d(hide, legs).astype(int), dir=old['dir'], plain=np.r_[np.ones(len(c), bool), ~btn & ~collar], cut=int(keep.sum()), buttons=int(keep.sum() + cloth.sum()))


def flannel(size=1024):
    """Its cloth, photographed: two checks by two of the maker's black and white one, dyed the old man's mustard and brown. Colour and height."""
    from PIL import Image
    c = Sculpture(at_('996c8d78905f433183ac368086580f82'), 3).colour; c = c[23:351, 71:365]; im = np.asarray(Image.fromarray((c * 255).astype('u1')).resize((size, size), Image.BICUBIC), np.float32) / 255; l = im.mean(-1); red = np.clip((im[..., 0] - im[..., 1:].max(-1) - .12) * 5, 0, 1)[..., None]; Y, X = np.mgrid[:size, :size] / size; N = 128; warp, weft = np.sin(X * 2 * np.pi * N), np.sin(Y * 2 * np.pi * N); twill = .5 + .5 * np.sin((X + Y) * 2 * np.pi * N); k = np.clip(l * 1.12, 0, 1)[..., None] ** 1.1
    dark, pale, rust = (np.array(v) for v in ((.235, .165, .095), (.62, .47, .235), (.38, .15, .09))); out = dark + (pale - dark) * k; out = out * (1 - red) + rust * red; return (out * (.86 + .22 * twill)[..., None]).astype(np.float32), (twill * .00012 + .00005 * warp * weft).astype(np.float32)


def hat(h, face, skin):
    """'Cowboy Hat' by wolfgar74, as a county deputy's: brown felt with the rain in it. skin: points of the head. Returns points, normals, uvs, triangles, its pictures and how high its brim sits."""
    s = Sculpture(at_('bd968c68d7b74629a7e062af0842082b'), 0); E = face.E; y0 = E[1] + .036; k = skin[np.abs(skin[:, 1] - y0 - .012) < .012]; hw, z0, z1 = np.percentile(np.abs(k[:, 0]), 99), *np.percentile(k[:, 2], [1, 99]); ring = s.co[(s.co[:, 1] > .5) & (s.co[:, 1] < 3.2) & (np.hypot(s.co[:, 0], s.co[:, 2]) < 13)]; a, b = np.percentile(np.abs(ring[:, 0]), 50), np.percentile(np.abs(ring[:, 2]), 90); print('hat ring', a, b, 'head', hw, (z1 - z0) / 2)
    size = max((hw + .010) / np.percentile(np.abs(ring[:, 0]), 90), ((z1 - z0) / 2 + .010) / b); p = s.co * size; t = np.radians(-5); R = np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); mid = np.array([0, y0, (z0 + z1) / 2]); p = p @ R.T + mid
    def tuck(co): # hair pressed flat by the hat: nothing of it stands outside the crown
        q = (co - mid) @ R; out = np.hypot(q[:, 0] / (hw + .006), q[:, 2] / ((z1 - z0) / 2 + .006)); k = np.clip((q[:, 1] + .022) / .020, 0, 1); f = np.where(out > 1, 1 - k * (1 - 1 / np.maximum(out, 1)), 1); q = q * np.stack([f, 1 + 0 * f, f], 1); q[:, 1] = np.minimum(q[:, 1], .045); return q @ R.T + mid
    _, one = np.unique(np.round(s.co * 200).astype(int), axis=0, return_inverse=True); one = one.ravel(); sm = np.zeros((one.max() + 1, 3)); np.add.at(sm, one, s.no); no = sm[one]; no = no / np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-6); no = np.where((no * s.no).sum(1, keepdims=True) > .3, no, s.no)
    return p, no @ R.T, s.uv, s.tri, s.colour, s.bump, tuck
