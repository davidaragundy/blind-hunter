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


def hat(h, face, skin):
    """'Cowboy Hat' by wolfgar74, as a county deputy's: brown felt with the rain in it. skin: points of the head. Returns points, normals, uvs, triangles, its pictures and how high its brim sits."""
    s = Sculpture(at_('bd968c68d7b74629a7e062af0842082b'), 0); E = face.E; y0 = E[1] + .036; k = skin[np.abs(skin[:, 1] - y0 - .012) < .012]; hw, z0, z1 = np.percentile(np.abs(k[:, 0]), 99), *np.percentile(k[:, 2], [1, 99]); ring = s.co[(s.co[:, 1] > .5) & (s.co[:, 1] < 3.2) & (np.hypot(s.co[:, 0], s.co[:, 2]) < 13)]; a, b = np.percentile(np.abs(ring[:, 0]), 50), np.percentile(np.abs(ring[:, 2]), 90); print('hat ring', a, b, 'head', hw, (z1 - z0) / 2)
    size = max((hw + .010) / np.percentile(np.abs(ring[:, 0]), 90), ((z1 - z0) / 2 + .010) / b); p = s.co * size; t = np.radians(-5); R = np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); mid = np.array([0, y0, (z0 + z1) / 2]); p = p @ R.T + mid
    def tuck(co): # hair pressed flat by the hat: nothing of it stands outside the crown
        q = (co - mid) @ R; out = np.hypot(q[:, 0] / (hw + .006), q[:, 2] / ((z1 - z0) / 2 + .006)); k = np.clip((q[:, 1] + .022) / .020, 0, 1); f = np.where(out > 1, 1 - k * (1 - 1 / np.maximum(out, 1)), 1); q = q * np.stack([f, 1 + 0 * f, f], 1); q[:, 1] = np.minimum(q[:, 1], .045); return q @ R.T + mid
    _, one = np.unique(np.round(s.co * 200).astype(int), axis=0, return_inverse=True); one = one.ravel(); sm = np.zeros((one.max() + 1, 3)); np.add.at(sm, one, s.no); no = sm[one]; no = no / np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-6); no = np.where((no * s.no).sum(1, keepdims=True) > .3, no, s.no)
    return p, no @ R.T, s.uv, s.tri, s.colour, s.bump, tuck
