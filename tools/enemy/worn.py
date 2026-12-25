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
    trunk = sum(h.weights[:, h.names.index(b)] for b in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'spine_04', 'spine_05') if b in h.names); hide = np.union1d(hide, np.where((trunk > .6) & (h.co[:, 1] < neck - .10) & (h.co[:, 1] > H['pelvis'][1]))[0]) # her trunk is never seen, so it is not there
    for q in 'lr': # and no arm inside the sleeve
        a, e, f = H[f'upperarm_{q}'], H[f'lowerarm_{q}'], H[f'hand_{q}']; own = h.weights[:, [h.names.index(f'lowerarm_{q}')]].sum(1); up = h.weights[:, [h.names.index(f'upperarm_{q}')]].sum(1); hide = np.union1d(hide, np.where(((up > .5) & ((h.co - a) @ unit(e - a) > .03)) | ((own > .5) & ((h.co - e) @ unit(f - e) < 4.6 * k - np.linalg.norm(e - a) - .035)))[0])
    # Sunday gingham, photographed: Poly Haven's 'Gingham Check' (raw/cloth/gingham_check.jpg, the 1k colour picture), its green threads dyed blue. The model's own flowers are as big as hands. Its sewing pieces lie flat in the picture, so the checks run with the cloth
    from PIL import Image
    fl = s.colour; g = np.asarray(Image.open('raw/cloth/gingham_check.jpg').convert('L'), np.float32) / 255; lo, hi = np.percentile(g, [4, 96]); g = np.clip((g - lo) / (hi - lo), -.05, 1.05); M = 2048; metres = 19.6 * k / M; f = 1024 / .150 * metres; tile = np.asarray(Image.fromarray(g).resize((round(1024 / f),) * 2, Image.LANCZOS)); i = np.arange(M) % len(tile); g = tile[np.ix_(i, i)][..., None]
    c = np.array([.085, .15, .30], np.float32) * (1 - g) + np.array([.60, .61, .59], np.float32) * g; belt = np.zeros((M, M), bool); belt[570:1024, 290:860] = True; big = np.asarray(Image.fromarray((fl * 255).clip(0, 255).astype(np.uint8)).resize((M, M), Image.LANCZOS), np.float32) / 255; c[belt] = big[belt] * .55 + .008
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


def boots(h, old, suit, kind):
    """Shoes scanned from real ones: 'Priest Karol Wojtyla's sports shoes' by Virtual Museums of Malopolska (laced ankle boots) or 'Worn Hugo Boss Sneaker' by inciprocal, one shoe, mirrored for the other foot; its maker's name is painted out. old: the shoes this body wore before, for where the feet stand. Same shape as Human.wear()."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    file, dye, grey = {'brown': ('boots_kw', (.80, .77, .74), .12), 'tan': ('boots_kw', (1.0, .88, .72), .25), 'black': ('boots_kw', (.34, .34, .36), .9), 'sneaker': ('sneaker_ip', (1.1, 1.1, 1.15), .5)}[kind]; s = Sculpture(at_(file), 0)
    key, w = np.unique(s.co.round(4), axis=0, return_inverse=True); w = w.ravel(); T = w[s.tri]; ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); T, F = T[ok], s.tri[ok]
    l = connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (len(key),) * 2), False)[1]; big = np.argsort(-np.bincount(l))[:2 if file == 'boots_kw' else 1]; near = np.stack([cKDTree(key[l == b]).query(key)[0] for b in big], 1).argmin(1)
    def stand(p, front=None): # its heel, the way it points, how long it is
        y0 = p[:, 1].min(); H_ = np.ptp(p[:, 1]); q = p[p[:, 1] < y0 + .22 * H_][:, [0, 2]]; c = (q.min(0) + q.max(0)) / 2; d = np.linalg.svd(q - q.mean(0), full_matrices=False)[2][0]; t = (p[:, [0, 2]] - c) @ d; ends = [p[t > np.percentile(t, 92)][:, 1].max(), p[t < np.percentile(t, 8)][:, 1].max()]
        if (front is None and ends[0] > ends[1]) or (front is not None and d @ front < 0): d = -d
        t = p[:, [0, 2]] @ d; side = np.array([d[1], -d[0]]); u = p[:, [0, 2]] @ side; L = np.ptp(t); low = p[:, 1] < y0 + .3 * H_; part = lambda a, b: (lambda m: (u[m].min() + u[m].max()) / 2)(low & (t >= t.min() + a * L) & (t <= t.min() + b * L)); heel, ball, tip = part(0, .25), part(.6, .75), part(.96, 1)
        return dict(y=y0, d=d, side=side, t=t - t.min(), u=u - (heel + ball) / 2, t0=t.min(), u0=(heel + ball) / 2, L=L, lean=tip - ball - (ball - heel) * .55, wide=np.ptp(u[low]))
    mine = []
    for b in range(len(big)): v = np.where(near == b)[0]; mine.append((v, stand(key[v]))); print('shoe', kind, b, {k: np.round(x, 3) for k, x in mine[-1][1].items() if np.ndim(x) == 0})
    co, fv, fu, o = [], [], [], 0; worn_ = np.unique(old['fv'])
    for q, sg in (('l', 1), ('r', -1)):
        c = old['co'][worn_]; c = c[c[:, 0] * sg > 0]; a = stand(c, np.array([0, 1.])); a['y'] = max(a['y'], -.004); # on the floor, not in it
        print('foot', q, {k: np.round(x, 3) for k, x in a.items() if np.ndim(x) == 0})
        # the big toe is on the inner side: that tells left from right
        inner = np.sign(-sg * a['side'][0]); b = next((m for m in mine if np.sign(m[1]['lean']) == inner), None); flip = b is None; v, m = b or mine[0]; k = a['L'] * 1.03 / m['L']; u = m['u'] * k * (-1 if flip else 1); t = m['t'] * k - .015 * a['L']
        p = (a['t0'] + t)[:, None] * a['d'] + (a['u0'] + u)[:, None] * a['side']; p = np.stack([p[:, 0], a['y'] + (key[v][:, 1] - m['y']) * k, p[:, 1]], 1); top = np.ptp(p[:, 1]); at = np.full(len(key), -1); at[v] = np.arange(len(v)); f = np.where((at[T] >= 0).all(1))[0]; tt = at[T[f]]; ff = F[f]
        turn = np.linalg.det(np.stack([[a['d'][0], 0, a['d'][1]], [0, 1, 0], [a['side'][0], 0, a['side'][1]]])) * np.linalg.det(np.stack([[m['d'][0], 0, m['d'][1]], [0, 1, 0], [m['side'][0], 0, m['side'][1]]])) * (-1 if flip else 1)
        if turn < 0: tt, ff = tt[:, ::-1], ff[:, ::-1]
        # the shaft leans with the shin and stays inside the trouser leg
        foot, knee = h.head_at[f'foot_{q}'], h.head_at[f'calf_{q}']; up = ramp(a['y'] + .06, a['y'] + top, p[:, 1]); d = unit(knee - foot); ring = p[p[:, 1] > a['y'] + top * .85]; mid = (ring.min(0) + ring.max(0)) / 2; want = foot + d * (mid[1] - foot[1]) / d[1]; print('shaft moves', np.round(want - mid, 3)); p = p + ((want - mid) * [1, 0, 1])[None] * up[:, None] * (.8 if file == 'boots_kw' else 0)
        if suit is not None:
            use = np.unique(suit['fv']); use = use[(suit['co'][use, 1] < .4) & (suit['co'][use, 0] * sg > 0)]
            if len(use):
                sn = normals(suit['co'], np.r_[suit['fv'][:, :3], suit['fv'][:, [0, 2, 3]]])[use]; leg = cKDTree(suit['co'][use]); hem = suit['co'][use][:, 1].min(); by = cKDTree(p).query(p, 24)[1]
                for turn in range(4):
                    far, i = leg.query(p); out = ((p - suit['co'][use][i]) * sn[i]).sum(1); go = sn[i] * [1, 0, 1] * (np.clip(out + .007, 0, .03) * (out < .04) * ramp(hem - .018, hem + .004, p[:, 1]))[:, None]
                    if turn < 2: # laces, tongue and leather go together
                        for _ in range(3): go = go[by].mean(1)
                    p = p - go
        co.append(p); fv.append(tt + o); fu.append(ff); o += len(p)
    p, tt, ff = np.concatenate(co), np.concatenate(fv), np.concatenate(fu); body = np.unique(h.fv[h.group == 0]); body = body[h.co[body, 1] < p[:, 1].max() + .1]; ends = {q: p[p[:, 0] * sg > 0] for q, sg in (('l', 1), ('r', -1))}
    far, i = cKDTree(h.co[body]).query(p, 8); q = 1 / (far + .008) ** 2; q /= q.sum(1, keepdims=True); W = (h.weights[body][i] * q[..., None]).sum(1); e = np.concatenate([tt[:, [0, 1]], tt[:, [1, 2]], tt[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); count = np.maximum(np.bincount(e[:, 0], minlength=len(p)), 1)[:, None]
    for _ in range(6): m = np.zeros_like(W); np.add.at(m, e[:, 0], W[e[:, 1]]); W = W * .5 + m / count * .5
    hide = np.union1d(old['hide'], body[h.co[body, 1] < p[:, 1].max() - .035]).astype(int); c = s.colour.copy()
    if kind == 'sneaker':
        N = len(c) / 700
        for x0, y0, x1, y1 in ((255, 365, 292, 415), (560, 490, 592, 548), (165, 578, 232, 632)): a, b, d, e_ = (int(v * N) for v in (x0, y0, x1, y1)); c[b:e_, a:d] = (.03, .03, .032)
        c = np.clip(c, 0, 1) ** .72
    g = c.mean(-1, keepdims=True); c = np.clip((c + (g - c) * grey) * np.array(dye, np.float32), 0, 1); return dict(co=p, fv=np.c_[tt, tt[:, 2]], fu=np.c_[ff, ff[:, 2]], uv=s.uv * [1, -1] + [0, 1], w=four(W), hide=hide, dir=old['dir'], picture=c, scan=True)


def jeans(h, old, dye, grey):
    """'Male jeans' by assetfactory: pockets, belt loops, yoke, seams and folds as they were sewn, in place of the trousers of this suit. Slice by slice each leg takes the place and the width of the old one. Returns them in the shape of Human.wear(), and the suit without its trousers."""
    from build import pieces
    f = '42c9ae9b6b724735851cb72417c296c5'; co, uv, T, o = [], [], [], 0
    for i in range(11): s = Sculpture(at_(f), i); co.append(s.co); uv.append(s.uv); T.append(s.tri + o); o += len(s.co); s0 = s if i == 0 else s0
    co, uv, T = np.concatenate(co), np.concatenate(uv), np.concatenate(T); key, w = np.unique(co.round(4), axis=0, return_inverse=True); w = w.ravel(); F = w[T]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, T = F[ok], T[ok]
    c = old['co']; part = pieces(len(c), old['fv']); low = np.array([c[part == q][:, 1].min() < .4 for q in range(part.max() + 1)])[part]; leg = low[old['fv']].all(1); q0 = old['fv'][leg]; ring = np.concatenate([c[q0[:, a]] * (1 - t) + c[q0[:, (a + 1) % 4]] * t for a in range(4) for t in (0, .25, .5, .75)]) # points along its edges, so that no slice is empty
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); mine = np.concatenate([key[e[:, 0]] * (1 - t) + key[e[:, 1]] * t for t in (0, .5)]); body = mine
    def crotch(p): y0, y1 = p[:, 1].min(), p[:, 1].max(); ys = np.linspace(y0 + .4 * (y1 - y0), y1, 160); d = (ys[1] - ys[0]) * 1.5; gap = np.array([np.abs(p[np.abs(p[:, 1] - y) < d][:, 0]).min() for y in ys]); return ys[np.where(gap > .022 * (y1 - y0))[0].max()]
    a, b = [np.array([p[:, 1].min(), crotch(p), p[:, 1].max()]) for p in (body, ring)]; print('jeans: hem, crotch, waist', a.round(3), b.round(3)); g = np.linspace(0, 2, 81); ya, yb = np.interp(g, range(3), a), np.interp(g, range(3), b)
    def slices(p, ys, sg):
        out = []; d = np.gradient(ys) * 1.3
        for y, r in zip(ys, d): q = p[(np.abs(p[:, 1] - y) < r) & (p[:, 0] * sg > -1e-6)]; out.append([np.abs(q[:, 0]).min(), np.abs(q[:, 0]).max(), q[:, 2].min(), q[:, 2].max()] if len(q) > 5 else [np.nan] * 4)
        out = np.array(out); good = ~np.isnan(out[:, 0]); out = np.stack([np.interp(g, g[good], out[good, j]) for j in range(4)], 1)
        for _ in range(3): out[1:-1] = out[1:-1] * .5 + (out[2:] + out[:-2]) * .25
        return out
    p = np.zeros_like(key)
    for sg in (1, -1):
        v = np.where(key[:, 0] * sg >= 0 if sg == 1 else key[:, 0] < 0)[0]; A, B = slices(body, ya, sg), slices(ring, yb, sg); B[:, 1:2] += .002; B[:, 2] -= .002; B[:, 3] += .002; t = np.interp(key[v][:, 1], ya, g); at = lambda M, j: np.interp(t, g, M[:, j])
        x = at(B, 0) + (np.abs(key[v][:, 0]) - at(A, 0)) / (at(A, 1) - at(A, 0)) * (at(B, 1) - at(B, 0)); z = at(B, 2) + (key[v][:, 2] - at(A, 2)) / (at(A, 3) - at(A, 2)) * (at(B, 3) - at(B, 2)); p[v] = np.stack([sg * x, np.interp(t, g, yb), z], 1)
    # nothing of the legs shows through
    use = np.unique(h.fv[h.group == 0]); use = use[h.co[use, 1] < b[2] + .1]; use = use[np.abs(h.co[use, 0]) < .3]; from build import triangles; nor = normals(h.co, triangles(h.fv[h.group == 0], h.fu[h.group == 0])[0]); tree = cKDTree(h.co[use]); far, i = tree.query(p, 4); high = ((p[:, None] - h.co[use][i]) * nor[use][i]).sum(-1).mean(1); go = nor[use][i[:, 0]] * (np.clip(.004 - high, 0, .02) * (far[:, 0] < .05))[:, None]; by = cKDTree(p).query(p, 12)[1]
    for _ in range(2): go = go[by].mean(1)
    p = p + go; v = np.unique(q0); far, i = cKDTree(c[v]).query(p, 8); k = 1 / (far + .008) ** 2; k /= k.sum(1, keepdims=True); W = (old['w'][v][i] * k[..., None]).sum(1)
    for _ in range(2): W = W * .5 + W[by].mean(1) * .5
    q = s0.colour; l = q.mean(-1, keepdims=True); q = np.clip((q + (l - q) * grey) * np.array(dye, np.float32), 0, 1); pants = dict(co=p, fv=np.c_[F, F[:, 2]], fu=np.c_[T, T[:, 2]], uv=uv * [1, -1] + [0, 1], w=four(W), hide=old['hide'], dir=old['dir'], picture=q, bump=s0.bump, scan='cloth'); i = cKDTree(p).query(c[v])[1]; c, w0 = c.copy(), old['w'].copy(); c[v], w0[v] = p[i], pants['w'][i] # what is tied round a leg goes by the new ones
    return pants, {**old, 'co': np.r_[c, p], 'w': np.r_[w0, pants['w']], 'fv': old['fv'][~leg], 'fu': old['fu'][~leg]}


def under(d, suit):
    """Trousers stay inside what hangs over them."""
    use = np.unique(suit['fv']); n = normals(suit['co'], np.r_[suit['fv'][:, :3], suit['fv'][:, [0, 2, 3]]])[use]; c = suit['co'][use]; tree = cKDTree(c); p = d['co']; by = cKDTree(p).query(p, 16)[1]
    for turn in range(6):
        far, i = tree.query(p, 3); out = ((p[:, None] - c[i]) * n[i]).sum(-1).max(1); go = n[i[:, 0]] * (np.clip(out + .007, 0, .03) * (far[:, 0] < .05) * (p[:, 1] > c[:, 1].min() + .005))[:, None]
        if turn < 4: go = np.where((np.linalg.norm(go, axis=1) > 0)[:, None], go, go[by].mean(1))
        p = p - go
    d['co'] = p
