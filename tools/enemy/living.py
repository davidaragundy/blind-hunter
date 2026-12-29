"""Living skin, wrinkles, hair and glasses for the people who are still alive, more or less."""
import numpy as np
from scipy.spatial import cKDTree
from human import unit, triangles, normals
from skin import noise, fbm, step, mix, blur, slopes

from hair import HAIRLINE
rgb = lambda *c: np.array(c, np.float32)
gauss = lambda d, w: np.exp(-(d / w) ** 2)
FACE = 'expression/units/caucasian/'
# What a face can do on top of the bones. Each is a change of shape the game fades in and out.
MOODS = {
    'blink': {'eye-left-closure': 1, 'eye-right-closure': 1},
    'grin': {'mouth-corner-puller': .9, 'mouth-retraction': .5, 'mouth-upward-retraction': .35, 'eye-left-slit': .35, 'eye-right-slit': .35},
    'snarl': {'nose-left-elevation': 1, 'nose-right-elevation': 1, 'eyebrows-left-down': 1, 'eyebrows-right-down': 1, 'mouth-elevation': .7, 'mouth-retraction': .7, 'nose-left-dilatation': .8, 'nose-right-dilatation': .8, 'neck-platysma': .8},
    'cry': {'eyebrows-left-inner-up': 1, 'eyebrows-right-inner-up': 1, 'mouth-depression-retraction': .8, 'mouth-depression': .5, 'eye-left-slit': .45, 'eye-right-slit': .45, 'neck-platysma': .4},
    'wide': {'eye-left-opened-up': 1, 'eye-right-opened-up': 1, 'eyebrows-left-up': .8, 'eyebrows-right-up': .8},
}


def before(tris, X, Y):
    """How far out towards the front a surface stands before each spot of a grid, -1 where it is not."""
    out = np.full(X.shape, -1.)
    for a, b, c in tris:
        D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(D) < 1e-12: continue
        p = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / D; q = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / D; w = 1 - p - q; on = (p >= -1e-6) & (q >= -1e-6) & (w >= -1e-6); out = np.where(on, np.maximum(out, p * a[2] + q * b[2] + w * c[2]), out)
    return out


def lids(co, tri, eyes, faces):
    """Shuts the eyes of a face with an opening of its own: where the eyeball shows is measured from the front, and the lids are led round it until they meet. co, tri: the head. Returns how far each point moves."""
    from scipy import ndimage
    out = np.zeros_like(co); ft = np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]]) if faces.shape[1] == 4 else faces
    for sg in (1, -1):
        ball = eyes[eyes[:, 0] * sg > 0]; mid = (ball.min(0) + ball.max(0)) / 2; R = (ball[:, 1].max() - ball[:, 1].min()) / 2; mid[2] = ball[:, 2].max() - R; n = 90; g = np.linspace(-R * 1.1, R * 1.1, n); X, Y = np.meshgrid(g, g)
        v = co - mid; T = tri[(np.linalg.norm(v[tri].mean(1), axis=1) < R * 3) & (v[tri][..., 2].mean(1) > 0)]; e = eyes - mid; skin = before(v[T], X, Y); eye = before(e[ft[(eyes[ft][..., 0] * sg > 0).all(1)]], X, Y); parts, _ = ndimage.label(ndimage.binary_opening((eye > skin) & (eye > R * .2))); bare = parts == np.bincount(parts[parts > 0]).argmax()
        cols = np.flatnonzero(bare.sum(0) > 1); xs = g[cols]; top = g[[np.flatnonzero(bare[:, k]).max() for k in cols]]; low = g[[np.flatnonzero(bare[:, k]).min() for k in cols]]; print('eye opens', round((xs[-1] - xs[0]) * 1000, 1), 'mm wide,', round((top - low).max() * 1000, 1), 'high')
        near = np.flatnonzero((np.linalg.norm(v, axis=1) < R * 2.6) & (v[:, 2] > 0)); x, y, z = v[near].T; side = np.clip(1 - np.maximum(np.maximum(xs[0] - x, x - xs[-1]), 0) / .004, 0, 1); a, b = np.interp(x, xs, top), np.interp(x, xs, low); seam = b + (a - b) * .14; up = y > (a + b) / 2
        f = np.where(up, np.clip(1 - (y - a) / .0085, 0, 1), np.clip(1 - (b - y) / .006, 0, 1)); f = f * f * (3 - 2 * f) * side; y2 = y + np.where(up, seam - .0008 - a, seam + .0003 - b) * f # the edge goes all the way, the skin above it less and less
        smooth = np.where(eye > 0, eye, np.nan); fill = ndimage.distance_transform_edt(np.isnan(smooth), return_distances=False, return_indices=True); smooth = ndimage.gaussian_filter(smooth[tuple(fill)], 2); at = np.stack([y2 - g[0], x - g[0]]) / (g[1] - g[0]); over = ndimage.map_coordinates(smooth, at, order=1, mode='nearest') + .0014
        out[near] = np.stack([0 * x, y2 - y, np.maximum(over - z, 0) * f], 1)
    return out


def moods(targets, n):
    """How far each point of the body moves for each of them, in metres."""
    out = {}
    for name, parts in MOODS.items():
        d = np.zeros((n, 3))
        for t, a in parts.items(): np.add.at(d, targets[f'targets/{FACE}{t}.index'].astype(int), targets[f'targets/{FACE}{t}.vector'].astype(np.float64) * 1e-4 * a)
        out[name] = d
    return out


class Face:
    """Where things are on this head, and creases drawn over it."""
    def __init__(self, co, tri, nor, eye, mouth):
        self.eye = eye[np.argsort([e[0] for e in eye])]; self.E = self.eye.mean(0); self.M = mouth; self.co, self.nor = co, nor
        self.front = np.where((nor[:, 2] > .05) & (co[:, 1] > mouth[1] - .12) & (co[:, 2] > self.E[2] - .09))[0]; self.xy = cKDTree(co[self.front][:, :2])
        side = np.where((np.abs(co[:, 1] - self.E[1] + .015) < .02) & (co[:, 2] < self.E[2] - .06) & (co[:, 2] > self.E[2] - .14))[0]; self.ear = [co[side[np.argmin(co[side, 0])]], co[side[np.argmax(co[side, 0])]]]

    def on(self, xy):
        """Points in front view, laid on the face."""
        far, i = self.xy.query(xy, 4); w = 1 / (far + 5e-4) ** 2; w /= w.sum(1, keepdims=True); return np.concatenate([xy, (self.co[self.front[i], 2] * w).sum(1, keepdims=True)], 1)

    def creases(self, seed, old=1.):
        """(points along it, depth, width) for each line an old face has."""
        r = np.random.default_rng(seed); E, M = self.E, self.M; out = []
        def line(pts, depth, width, jitter=.0008):
            p = np.array(pts, float); t = np.linspace(0, 1, len(p)); s = np.linspace(0, 1, 90); from_ = np.stack([np.interp(s, t, p[:, k]) for k in (0, 1)], 1)
            for _ in range(12): from_[1:-1] = from_[1:-1] * .5 + (from_[2:] + from_[:-2]) * .25
            q = np.stack([s * 7 + r.uniform(0, 99), 0 * s, 0 * s], 1); from_ += np.stack([noise(q), noise(q + 31)], 1) * jitter; ends = np.sin(np.pi * np.clip(s, .02, .98)) ** .6 * (.75 + .5 * noise(q * 1.7 + 5)); lay = self.on(from_)
            for _ in range(60): lay[1:-1, 2] = lay[1:-1, 2] * .5 + (lay[2:, 2] + lay[:-2, 2]) * .25
            out.append((lay * [1, 1, .4], depth * ends * old, width))
        for k in range(6): # forehead
            y = E[1] + .036 + .0085 * k; a, b = r.uniform(-.05, -.034), r.uniform(.034, .05); line([(a, y - .004), (a * .5, y + .002), (0, y - .0015), (b * .5, y + .0025), (b, y - .003)], .0011 * (1 - .09 * k), .0011)
            if k < 5: a = r.uniform(-.04, .01); line([(a, y + .004), (a + .03, y + .005)], .0004, .0007)
        for sg in (-1, 1):
            e = self.eye[0 if sg < 0 else 1]; X = lambda x: sg * x
            line([(X(.0075), E[1] + .010), (X(.0065), E[1] + .024), (X(.009), E[1] + .036)], .0007, .0017)
            for a in np.linspace(38, -42, 7) + r.normal(size=7) * 4: a = np.radians(a); L = r.uniform(.014, .027); o = np.array([abs(e[0]) + .0195, e[1] - .001]); line([(X(o[0]), o[1] + .003 * np.sin(a)), (X(o[0] + L * .5 * np.cos(a)), o[1] + L * .5 * np.sin(a)), (X(o[0] + L * np.cos(a)), o[1] + L * np.sin(a) - .002)], .0008, .0008)
            for dy, d, w in ((.0125, .0005, .0013), (.0235, .0007, .0018)): line([(X(abs(e[0]) - .017), e[1] - dy * .55), (X(abs(e[0]) - .006), e[1] - dy), (X(abs(e[0]) + .009), e[1] - dy * .98), (X(abs(e[0]) + .021), e[1] - dy * .5)], d, w)
            line([(X(abs(e[0]) - .013), e[1] + .009), (X(abs(e[0])), e[1] + .0125), (X(abs(e[0]) + .018), e[1] + .005)], .0010, .0009)
            line([(X(.0185), M[1] + .036), (X(.027), M[1] + .024), (X(.034), M[1] + .006), (X(.0355), M[1] - .010)], .0021, .0017)
            line([(X(.0275), M[1] - .002), (X(.0315), M[1] - .014), (X(.0315), M[1] - .032)], .0014, .0014)
            for k in range(9): o = .008 + .0055 * k; line([(X(.032 + o * .9), M[1] + .040 - .3 * o + r.uniform(-.006, .006)), (X(.040 + o), M[1] + .014), (X(.039 + o), M[1] - r.uniform(.006, .03))], r.uniform(.0003, .0008), .0009, .0016)
            for k in range(3): line([(X(.002), E[1] - .004 - .004 * k), (X(.009), E[1] - .001 - .004 * k)], .0005, .0007)
        for k in range(9): x = -.02 + .005 * k + r.normal() * .0008; line([(x, M[1] + .009), (x * 1.08, M[1] + .017)], .0004, .0006, .0003)
        return out

    def crease(self, P, seed, old=1.):
        """Depth of every line at each texel, and how deep in a fold it is (0 to 1)."""
        far = P.reshape(-1, 3); near = np.where((np.abs(far[:, 1] - self.E[1]) < .16) & (far[:, 2] > self.E[2] - .10))[0]; q = far[near]; w_ = .0002 * noise(q * 900); q = q * [1, 1, .4]; h = np.zeros(len(q)); dark = np.zeros(len(q))
        for pts, depth, width in self.creases(seed, old):
            lo, hi = pts.min(0) - .008, pts.max(0) + .008; k = np.where(((q > lo) & (q < hi)).all(1))[0]
            if not len(k): continue
            d, i = cKDTree(pts).query(q[k]); d = d + w_[k]; D = depth[i]; h[k] += D * (.45 * gauss(d, width * 3.2) - 1.15 * gauss(d, width)); dark[k] = np.maximum(dark[k], gauss(d, width * 1.1) * np.minimum(D / .0012, 1.3))
        H, K = np.zeros(len(far), np.float32), np.zeros(len(far), np.float32); H[near] = h; K[near] = dark; return H.reshape(P.shape[:2]), K.reshape(P.shape[:2])


def spots(P, seed, count, small, big):
    """Liver spots and moles: scattered, never quite round."""
    m = np.zeros(P.shape[:2], np.float32); f = P.reshape(-1, 3); r = np.random.default_rng(seed); ok = np.where(np.abs(f).sum(1) > 0)[0]; at = f[r.choice(ok, count)]; size = small + (big - small) * r.uniform(size=count) ** 2.5; deep = r.uniform(.35, 1, count); wob = 1 + .45 * noise(P * 420) + .25 * noise(P * 1100); d, i = cKDTree(at).query(f, 3); d = d.reshape(*m.shape, 3); i = i.reshape(*m.shape, 3)
    for k in range(3): m = np.maximum(m, step(1.15, .72, d[..., k] / size[i[..., k]] * wob) * deep[i[..., k]])
    return m


def glass(c, P, marks):
    """Small cuts from broken glass, a day old: a thin dry line, thick where it went in, with the skin a little pink around it. marks: middle, direction, length. Returns the colour and how high the dry line stands."""
    line, sore = np.zeros(P.shape[:2], np.float32), np.zeros(P.shape[:2], np.float32)
    for a, d, L in marks:
        q = P - a; d = unit(d); k = (q @ d) / L; off = np.linalg.norm(q - (q @ d)[..., None] * d, axis=-1) + .0004 * noise(q * 240 + L * 1e4); w = .00052 * np.clip(1.15 - np.abs(k + .25) * 1.1, .25, 1); on = step(.56, .44, np.abs(k))
        line = np.maximum(line, on * gauss(off, w) * step(-.55, -.1, noise(q * 700 + 3))); sore = np.maximum(sore, step(.75, .35, np.abs(k)) * gauss(off, .0021))
    return mix(mix(c, c * rgb(1.02, .72, .66), sore * .55), rgb(.20, .062, .042), line * .9), line


grey_ = lambda c: c @ rgb(.3, .59, .11)


def flesh(sheet, P, N, look, face, head, tips=(), carved=None):
    """Old skin with blood still in it. Returns colour, height, roughness and how open to light each texel is."""
    well = look.get('well'); s = look['seed']; Q = P + s; g = sheet @ rgb(.3, .59, .11); E, M = face.E, face.M; warp = np.stack([fbm(Q * 9 + k * 31, 3) for k in range(3)], -1); X = np.abs(P[..., 0]); up, out = P[..., 1] - E[1], P[..., 2] - E[2]
    pores = g - blur(g, 4); lines = blur(g, 1.5) - blur(g, 12)
    tone = np.array(look.get('tone', (.645, .56, .455)), np.float32)
    # the photo's stubbled scalp goes; its cheeks, lids and lips stay
    scalp = (np.maximum(np.maximum(step(.036, .056, up), step(-.035, -.062, out)), step(.045, .058, X) * step(-.045, -.02, up)) if head else np.zeros_like(g)); low = blur(sheet, 16); ref = np.median(low[(up < .05) & (up > .02) & (X < .03) & (out > 0)], 0) if head else np.median(sheet[np.abs(P).sum(-1) > 0], 0)
    c = sheet / ref * tone; plain = tone * (1 + .45 * pores[..., None]); c = mix(c, plain, scalp); c = mix(c, np.repeat((c @ rgb(.3, .59, .11))[..., None], 3, -1) * rgb(1.07, 1.0, .90), .06 if well else .28); pores = pores * (1 - .85 * scalp); lines = lines * (1 - .9 * scalp)
    own = 1.
    if carved: # the colour a sculptor gave it, brought to this one's own tone
        C, _, K = carved; own = 1 - K; lines = lines * (1 - .85 * K)
    if carved and C is not None: K = K * (1 - scalp) if look.get('wig') or look.get('locks') else K; f = C / np.median(C[K > .5], 0); l = (f @ rgb(.3, .59, .11))[..., None]; f = (l + (f - l) * .55) * tone * (1 + .5 * pores[..., None]); c = mix(c, f, K)
    if carved: c = mix(c, tone * (.95 if well or look.get('clean') else .72) + 0 * c, step(1.6, 2.0, c[..., 0] / np.maximum(c[..., 1], .02)))
    # blood close under it in some places, gone from others
    red = .30 * step(-.1, .5, fbm(Q * 14 + warp, 4)); white = step(.05, .5, fbm(Q * 8 + 60, 4)); dark = np.zeros_like(g)
    if head:
        nose = gauss(np.linalg.norm(P - (E + [0, -.040, .030]), axis=-1), .020); cheek = sum(gauss(np.linalg.norm(P - (E + [k * .046, -.036, -.004]), axis=-1), .024) for k in (-1, 1)); ears = sum(gauss(np.linalg.norm(P - e, axis=-1), .030) for e in face.ear); lids = sum(gauss(np.linalg.norm((P - e - [0, -.002, .012]) * [1, 1.25, .6], axis=-1), .0175) for e in face.eye); rims = sum(gauss(np.linalg.norm((P - e - [0, -.001, .012]) * [.8, 1.5, .5], axis=-1), .0125) for e in face.eye)
        thread = 1 - step(0, .07, np.abs(noise(Q * 160 + warp * 6))); red = red * .3 + .32 * nose + .50 * cheek + .5 * ears + .40 * rims * .5 if well else red + .85 * nose + .55 * cheek + .6 * ears + (nose + cheek) * thread * .7 + .9 * rims; dark = lids * (.03 if well else .75) + (.12 if well else 1) * sum(gauss(np.linalg.norm((P - e - [0, -.017, .010]) * [.75, 1.4, .5], axis=-1), .015) for e in face.eye) * .55; lips = gauss(np.linalg.norm((P - M - [0, 0, .012]) * [.55, 1.5, .5], axis=-1), .0125)
    c = mix(c, c * rgb(1.13, .74, .64), np.clip(red, 0, 1) * (.22 + .40 * own)); c = mix(c, c * rgb(1.02, 1.03, .98) + .015, white * (.15 if well else .5)); c = mix(c, c * rgb(.60, .47, .46), np.clip(dark, 0, 1) * (.15 + .57 * own))
    vein = (1 - step(0, .06, np.minimum(np.abs(noise(Q * 22 + warp * 2)), 1.4 * np.abs(noise(Q * 41 + warp * 2 + 9))))) * step(-.05, .4, fbm(Q * 7 + 40, 3)); vein = blur(vein.astype(np.float32), 2); where = (step(.035, .06, X) * step(-.01, .02, up) * .45 + .3 * scalp + step(-.09, -.13, up) * .7) if head else .9; c = mix(c, c * rgb(.66, .70, .74), vein * where * (.10 if well else .55))
    sp = spots(P, int(s) + 3, look.get('spots', 320) if head else 1100, .0006, .0034); area = np.clip(.25 + scalp + step(.02, .05, up), 0, 1) if head else 1.; c = mix(c, c * rgb(.62, .47, .35), sp * area * (.6 if head else .4))
    H, fold = face.crease(P, int(s), look.get('old', 1.)) if head else (np.zeros_like(g), np.zeros_like(g)); H, fold = H * own, fold * own; c = mix(c, c * rgb(.66, .53, .45), np.clip(fold, 0, 1) * .26)
    if well and head: rest = sum(np.maximum(gauss(np.linalg.norm((P - e - [0, .006, .012]) * [.75, 1, .5], axis=-1), .017), 1.6 * gauss(np.linalg.norm((P - e - [0, .015, .012]) * [.6, 1, .5], axis=-1), .012)) for e in face.eye); c = mix(c, (tone * rgb(1.0, .93, .90)) * (1 + .5 * pores[..., None]), np.clip(rest, 0, 1) * (.84 if carved else .62)) # no make-up on the lids, and no brow painted under her own
    if well: # freckles, thick over the nose and cheeks, thinning out
        for k, (n_, lo_, hi_, a_) in enumerate(((9000, .0003, .0007, .34), (1500, .0004, .0010, .30))): f_ = spots(P, int(s) + 31 + k, n_, lo_, hi_); c = mix(c, c * rgb(.74, .56, .42), f_ * a_ * ((np.clip(1.1 * nose + .8 * cheek + .12 * step(.0, .05, up) + .06, 0, 1) * (1 - np.clip(1.6 * lips, 0, 1)) * (1 - .7 * lids)) if head else .35))
        if head: c = mix(c, c * rgb(1.04, .66, .62), np.clip(lips * 1.15, 0, 1) * .55)
    # it burns, so they scratch: rows of nail marks, some fresh
    r = np.random.default_rng(int(s) + 9); on = P.reshape(-1, 3); ok = np.where((on[:, 1] > E[1] - .20 if head else on[:, 1] > .5) & (np.abs(on).sum(1) > 0) & ((np.abs(on[:, 0]) > .035) if head else True))[0]; nail = np.zeros_like(g)
    for k in range(look.get('scratches', 9)):
        a = on[r.choice(ok)]; d = unit(r.normal(size=3) * [.5, 1, .5]); n = unit(np.cross(d, r.normal(size=3))); L = r.uniform(.012, .03); q = P - a; near_ = np.linalg.norm(q, axis=-1) < L * 1.4; along = (q @ d) / L; across = (q @ n) + .0008 * noise(q * 90 + k); row = np.abs((across / .0052 + 100.5) % 1 - .5) * .0052; nail = np.maximum(nail, near_ * (np.abs(across) < .0105) * step(1., .6, np.abs(along)) * gauss(row, .00045) * r.uniform(.4, 1))
    c = mix(c, c * rgb(1.0, .62, .55), blur(nail.astype(np.float32), 2) * .8); c = mix(c, rgb(.30, .085, .06), nail * step(-.2, .3, noise(Q * 160)) * .8)
    # ergot: the ends of the fingers dry out and go black
    dead = np.zeros_like(g)
    for a, b in tips: t = np.clip(((P - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1.3); dead = np.maximum(dead, step(.018, .010, np.linalg.norm(P - (a + (b - a) * t[..., None]), axis=-1)) * step(-.15, .75, ((P - a) @ (b - a)) / ((b - a) @ (b - a)) + .22 * noise(Q * 130)))
    # he has not washed: dirt sits in the folds, on the neck and the hands, and picked scabs on top
    grime = step(.05, .55, fbm(Q * 13 + 200, 5) + look.get('dirt', 0) + (.5 * fold + .35 * step(-.08, -.14, up) if head else 0)); c = mix(c, c * rgb(.50, .41, .31), grime * (.62 if head else .72)); c = mix(c, c * rgb(.55, .44, .34), step(.02, .10, -pores * 1.2) * .35)
    if head and (look.get('hair') or look.get('crop')): c = mix(c, np.array(look.get('roots', (.055, .042, .034)), np.float32), (.86 * step(-.004, .009, up - np.interp(out, *HAIRLINE) + .004 * noise(P * 90) + .003 * noise(P * 420)) if look.get('hair') == 'tied' else (.92 if look.get('hair') else .72) * step(-.004, .012, up - np.interp(out, [-.15, -.10, -.06, -.03, .0], [-.055, -.02, .03, .062, .075]) + .012 * noise(P * 60))))
    if head and look.get('beard', 1): y = P[..., 1] - M[1]; under = step(.004, -.006, y - np.interp(X, [0, .02, .034, .05, .064, .078], [-.014, -.014, -.002, .008, .022, .052])) * step(-.085, -.055, y) * step(E[2] - .1, E[2] - .08, P[..., 2]) * step(.75, 1.15, np.hypot(X / .031, (y + .007) / .0095)); side = step(.060, .025, up) * step(-.075, -.05, up) * step(-.05, -.07, out); tash = gauss(y - .0040 + .35 * np.maximum(X - .012, 0), .0055) * (X < .036) * (out > -.03); c = mix(c, c * (rgb(.70, .68, .67) if carved else rgb(.52, .47, .43)), np.clip(np.maximum(np.maximum(under, side * .9), tash) * (.75 + .4 * fbm(Q * 45, 3)), 0, 1))
    f = fbm(Q * 21 + warp * .8 + 70, 4) + look.get('scabs', -.06) + (.10 * scalp if head else 0)
    if not head and look.get('knuckles'):  # skinned on the bars, and red with cold
        raw = np.zeros_like(g)
        for a, n in look['knuckles']: q = P - a; raw = np.maximum(raw, gauss(np.linalg.norm(q - (q @ n)[..., None] * n, axis=-1), .0062) * step(.15, .6, N @ n) * (np.linalg.norm(q, axis=-1) < .03))
        cold = np.zeros_like(g)
        for a, n in look['knuckles']: cold = np.maximum(cold, gauss(np.linalg.norm(P - a, axis=-1), .022))
        c = mix(c, c * rgb(.93, .66, .58), cold * .75); c = mix(c, c * rgb(.62, .52, .42), cold * step(-.1, .4, fbm(Q * 38 + 12, 4)) * .7); graze = raw * step(-.25, .25, noise(Q * np.array([900, 260, 900])) + .5 * noise(Q * 420 + 7)); c = mix(c, rgb(.34, .085, .06), graze * .75); f = f + raw * (.36 + max(0, -look.get('scabs', -.06))) + raw * .22 * noise(Q * 520)
    if head and look.get('glass'): skin_ = P.reshape(-1, 3); near_ = lambda x: skin_[np.argmin(np.linalg.norm(skin_ - x, axis=1))]; ends = [(near_(E + np.array(a)), near_(E + np.array(b))) for a, b in look['glass']]; c, dry = glass(c, P, [((a + b) / 2, b - a, np.linalg.norm(b - a) * 1.1) for a, b in ends])
    else: dry = 0.
    scab = step(.43, .47, f); rim = step(.36, .43, f) * (1 - scab); c = mix(c, c * rgb(.95, .62, .55), rim * .5); c = mix(c, rgb(.17, .055, .035) * (1 + .7 * fbm(Q * 240, 2)[..., None]), scab * .93)
    c = mix(c, c * rgb(.52, .44, .46), step(.02, .45, dead)); c = mix(c, rgb(.040, .034, .032) * (1 + .9 * fbm(Q * 300, 3)[..., None]), step(.35, .8, dead) * .95)
    if look.get('dry'):  # weeks or years after: the colour goes first, then the water
        k_ = look['dry']; c = mix(c, np.repeat(grey_(c)[..., None], 3, -1) * rgb(1.10, 1.0, .80), .45 + .25 * k_); c = c * mix(rgb(1, 1, 1), rgb(.90, .84, .70), k_); blot = step(-.05, .45, fbm(Q * 16 + 3, 5)); c = mix(c, c * mix(rgb(.76, .66, .68), rgb(.70, .56, .42), k_), blot * .6)
        if head: c = mix(c, c * rgb(.52, .40, .38), np.clip(lips * 1.1, 0, 1) * .8); c = mix(c, c * rgb(.55, .46, .44), np.clip(lids, 0, 1) * .4)
    if look.get('coal'):  # thirty years of it: solid to the elbows, tattooed into every crease, and wiped across the face by those hands
        black = fbm(Q * 26 + 5, 4)
        if head: soot = step(.02, .60, black + .55 * step(-.03, -.10, up) + .45 * fold + .30 * step(.03, .07, X) - .22); c = mix(c, c * rgb(.30, .28, .27), soot * .72); c = mix(c, rgb(.035, .032, .030), step(.25, .9, soot) * step(.1, .5, fbm(Q * 110, 3)) * .5)
        else:
            solid = np.zeros_like(g)
            for a, b in look['arms']: k_ = ((P - a) @ (b - a)) / ((b - a) @ (b - a)); solid = np.maximum(solid, step(-.35, .12, k_ + .22 * black) * (np.linalg.norm(P - a - np.clip(k_, 0, 1.9)[..., None] * (b - a), axis=-1) < .16))
            c = mix(c, rgb(.042, .038, .036) * (1 + .5 * fbm(Q * 200, 3) + 2.2 * np.clip(pores, 0, .3))[..., None] + c * .09, solid * (.90 + .1 * black))
    mot = fbm(Q * 130, 3); c = c * (1 + .10 * mot[..., None]) * (1 + 1.3 * lines[..., None])
    fine = np.abs(noise(Q * np.array([520, 300, 520]) + warp * 8)) * (.00005 if well else .00009) + np.abs(noise(Q * np.array([300, 560, 300]) + 40 + warp * 8)) * .00009
    h = pores * (.0008 if carved else .0012 if well else .0022) + lines * (.0030 if well else .0075) + H + fine + fbm(Q * 90 + warp * 3, 3) * (.00010 if carved else .00030) + vein * where * .00035 + scab * .0007 * (1 + noise(Q * 500)) + dry * .00012 + rim * .0003 + sp * .00010 - nail * .0002 - step(.4, .9, dead) * np.abs(noise(Q * np.array([420, 200, 420]) + warp * 6)) * .0006
    oil = (.55 * gauss(np.linalg.norm(P - (E + [0, -.030, .030]), axis=-1), .026) + (.12 if well else .55) * step(.02, .05, up) + .3 * cheek + .5 * rims + .6 * lips if head else 0.); rough = .60 - .20 * oil * (.7 + .6 * fbm(Q * 40, 3)) + .07 * noise(Q * 700) + .14 * grime - .06 * white
    
    if head: # tears that never stop
        wet = np.zeros_like(g)
        for e in face.eye:
            for o, w_ in ((-.009, .0024), (.007, .0017)): x_ = P[..., 0] - e[0] - np.sign(e[0]) * o - .0022 * noise(np.stack([P[..., 1] * 55, 0 * X + e[0] * 90 + o * 900, 0 * X], -1)) - np.sign(e[0]) * .10 * np.maximum(e[1] - .012 - P[..., 1], 0); wet = np.maximum(wet, gauss(x_, w_) * step(-.007, -.012, up) * step(-.095, -.06, up) * (out > -.03))
        wet = wet * look.get('tears', 1); rough = mix(rough, .13, np.clip(wet * 1.3, 0, 1)); h = h + wet * .0005 + step(.4, .7, wet) * .0002; c = c * (1 - .16 * wet)[..., None]
    cav = np.clip(1 + (blur(h, 3) - blur(h, 14)) * 420, .4, 1) * (1 - .35 * np.clip(fold, 0, 1)); return c, h, np.clip(rough, .12, .95), cav


def strands(co, tri, nor, root, along, long, wide, parts, seed=2, lift=.25, sag=.5, clump=.5, tone=(0, 1), gap=.0012):
    """Single hairs as thin tapering ribbons that bend over the skin. root: where, along: which way. Returns points, normals, uvs, triangles and the skin point each hair grows from."""
    r = np.random.default_rng(seed); n = len(root); tree = cKDTree(co); _, i = tree.query(root); p = root.copy(); up = nor[i]; swirl = np.stack([noise(root * 110 + k * 9) for k in range(3)], 1); d = unit(along + clump * swirl + r.normal(size=(n, 3)) * .16); d = unit(d - up * (d * up).sum(1, keepdims=True) + up * lift * r.uniform(.5, 1.6, (n, 1))); P = [p - up * .0006]; curl = r.normal(size=(n, 3)) * .3 + .6 * np.stack([noise(root * 60 + 50 + k * 9) for k in range(3)], 1)
    for k in range(parts):
        p = p + d * (long / parts)[:, None]; far, j = tree.query(p, 4); w = 1 / (far + .001) ** 2; w = (w / w.sum(1, keepdims=True))[..., None]; m = unit((nor[j] * w).sum(1)); high = (((p[:, None] - co[j]) * nor[j]).sum(-1, keepdims=True) * w).sum((1, 2)); p = p + m * np.maximum(gap * (.4 + .6 * r.uniform(size=n)) - high, 0)[:, None]; P.append(p); d = unit(d + np.array([0, -1., 0]) * sag / parts + curl / parts + clump * .5 * swirl / parts)
    P = np.stack(P, 1); D = unit(np.gradient(P, axis=1)); W = unit(np.cross(D, np.repeat((up + r.normal(size=(n, 3)) * .5)[:, None], parts + 1, 1))); v = np.linspace(0, 1, parts + 1); half = wide[:, None] * np.interp(v, [0, .6, 1], [1, .8, .12]); L, R_ = P - W * half[..., None], P + W * half[..., None]; no = unit(np.repeat(up[:, None], parts + 1, 1) + .55 * np.cross(W, D) + D * .15)
    t = r.uniform(*tone, n); t = np.clip(t, .02, .98); pts = np.stack([L, R_], 2).reshape(-1, 3); uv = np.stack([np.repeat(t[:, None], parts + 1, 1), np.repeat(v[None], n, 0)], -1); uv = np.stack([uv, uv], 2).reshape(-1, 2); a = (np.arange(n)[:, None] * (parts + 1) + np.arange(parts)).ravel() * 2; T = np.concatenate([np.stack([a, a + 1, a + 2], 1), np.stack([a + 1, a + 3, a + 2], 1)]); last = (np.arange(n) * (parts + 1) + parts) * 2 + 1; T = T[~np.isin(T[:, 1], last) | (T[:, 0] + 2 == T[:, 2])]
    return pts, np.stack([no, no], 2).reshape(-1, 3), uv, T, np.repeat(i, 2 * (parts + 1))


def old_hair(co, tri, nor, face, seed):
    """An old man's: a beard nobody trims, brows, a dirty fringe round a bald head and a few long wisps over it."""
    r = np.random.default_rng(seed); E, M = face.E, face.M; mid = co[tri].mean(1); area = np.linalg.norm(np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]]), axis=1); sets = []
    def sow(density, n):
        p = area * density; k = tri[r.choice(len(tri), n, p=p / p.sum())]; return (co[k] * r.dirichlet((1, 1, 1), n)[..., None]).sum(1)
    x, y, z = np.abs(mid[:, 0]), mid[:, 1] - M[1], mid[:, 2]; no = normals_of(co, tri); lip = np.hypot(x / .031, (y + .007) / .0095) < 1; patch = step(-.55, .15, noise(mid * 45)); outer = no[:, 2] > -.75
    top = np.interp(x, [0, .02, .034, .05, .064, .078], [-.014, -.014, -.002, .008, .022, .052]); beard = step(.004, -.006, y - top) * step(-.085, -.055, y) * step(E[2] - .100, E[2] - .080, z) * ~lip * outer * (.35 + .65 * patch)
    p = sow(beard, 2300); px, py = p[:, 0], p[:, 1] - M[1]; chin = gauss(px, .032) * step(.0, -.02, py); L = (.010 + .024 * chin) * r.uniform(.5, 1.35, len(p)); sets.append((p, np.stack([px * 5, -1 + 0 * px, .25 + .5 * chin], 1), L, 2, dict(lift=.38, sag=.9, clump=.65, tone=(.05, .8))))
    tash = gauss(y - .0040 + .35 * np.maximum(x - .012, 0), .0052) * (x < .036) * (no[:, 2] > .1) * ~lip; p = sow(tash, 700); sets.append((p, np.stack([np.sign(p[:, 0]) * .55 + p[:, 0] * 10, -1 + 0 * p[:, 0], .3 + 0 * p[:, 0]], 1), r.uniform(.008, .017, len(p)), 2, dict(lift=.35, sag=.8, clump=.4, tone=(.0, .7))))
    for e in face.eye: # brows gone wild
        n = 300; sg = np.sign(e[0]); u = r.beta(1.1, 1.25, n); q = np.stack([e[0] + sg * (-.021 + .048 * u), e[1] + .0155 + .0045 * np.sin(np.pi * u ** 1.2) - .008 * u ** 3 + r.normal(size=n) * .0026 * (1.1 - .6 * u)], 1); sets.append((face.on(q), np.stack([sg * (.3 + 1.3 * u), .8 - 1.3 * u, .35 + 0 * u], 1), r.uniform(.006, .016, n), 2, dict(lift=.6, sag=.45, clump=.5, tone=(.25, .95))))
    y, back = mid[:, 1] - E[1], z - E[2]; ear = min(e[2] for e in face.ear) - E[2]; rim = np.interp(back, [-.2, -.13, -.08, -.045], [.046, .058, .046, .030]); fringe = step(rim + .012, rim - .012, y + .010 * noise(mid * 60)) * step(-.075, -.05, y) * step(-.052, -.068, back) * (np.linalg.norm(mid[:, None] - np.array(face.ear)[None], axis=-1).min(1) > .022) * (.3 + .7 * patch)
    p = sow(fringe, 1500); sets.append((p, np.stack([p[:, 0] * 3, -.8 + 0 * p[:, 0], -.75 + 0 * p[:, 0]], 1), r.uniform(.014, .034, len(p)), 3, dict(lift=.22, sag=1.1, clump=.9, tone=(.2, .95), gap=.004)))
    crown = step(.045, .07, y) * step(-.02, -.06, back); p = sow(crown, 170); sets.append((p, np.stack([.8 + 0 * p[:, 0], .1 + 0 * p[:, 0], -.6 + 0 * p[:, 0]], 1), r.uniform(.02, .050, len(p)), 4, dict(lift=.05, sag=.55, clump=.7, tone=(.5, 1), gap=.002)))
    out = [[], [], [], [], []]; base = 0
    for k, (p, d, L, parts, o) in enumerate(sets): a = strands(co, tri, nor, p, d.astype(float), L, r.uniform(.00026, .00050, len(p)), parts, seed + k, **o); out[0].append(a[0]); out[1].append(a[1]); out[2].append(a[2]); out[3].append(a[3] + base); out[4].append(a[4]); base += len(a[0])
    return [np.concatenate(o) for o in out]


def short_hair(co, tri, nor, face, seed, style, stubble=0):
    """A man's hair, cut at home. style: 'messy', or 'flat' where somebody has wetted it and combed it to one side."""
    r = np.random.default_rng(seed); E, M = face.E, face.M; mid = co[tri].mean(1); area = np.linalg.norm(np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]]), axis=1); y, back, x = mid[:, 1] - E[1], mid[:, 2] - E[2], np.abs(mid[:, 0]); line = np.interp(back, [-.2, -.13, -.09, -.055, -.03, .0], [-.05, -.055, -.01, .012, .052, .072]) + (.012 * np.exp(-((x - .038) / .014) ** 2) if style == 'flat' else 0); ear = np.linalg.norm(mid[:, None] - np.array(face.ear)[None], axis=-1).min(1); scalp = step(line - .002, line + .008, y) * (ear > .020); sets = []
    def sow(density, n): p = area * density; k = tri[r.choice(len(tri), n, p=p / p.sum())]; return (co[k] * r.dirichlet((1, 1, 1), n)[..., None]).sum(1)
    p = sow(scalp * (1 + 1.2 * step(-.07, -.02, back) + (7 * np.exp(-((mid[:, 0] - .030) / .007) ** 2) * (y > .03) if style == 'flat' else 0)), 900 if style == 'wig' else 3600); q = p - E; n = len(p); crown = step(-.075, -.115, q[:, 2]); side = np.where(p[:, 0] > (.030 + r.normal(size=n) * (.0022 + .014 * crown) + .0025 * noise(p * 60) - .02 * crown if style == 'flat' else .004 + .02 * noise(p * 30)), 1., -1.)
    if style == 'flat': d = np.stack([side * 1.0, -.25 - .5 * step(.03, .07, np.abs(q[:, 0])), -.55 + 0 * side], 1); d = d * (1 - .75 * crown)[:, None] + np.array([0, -1., -.2]) * crown[:, None]; o = dict(lift=.05, sag=.45, clump=.10, tone=(.0, .75), gap=.0022); L = r.uniform(.035, .06, n)
    else: d = np.stack([side * .5 + 1.2 * noise(p * 22), -.35 + .3 * noise(p * 22 + 9), .55 * step(-.10, .0, q[:, 2]) - .35 + .8 * noise(p * 22 + 5)], 1); o = dict(lift=.17, sag=.95, clump=.8, tone=(.0, .85), gap=.0045); L = r.uniform(.022, .050, n)
    if style == 'wig': o = dict(lift=.16, sag=.7, clump=.35, tone=(.2, 1), gap=.009); L = r.uniform(.014, .026, n) # loose ones over a finished head of hair
    sets.append((p, d, L * np.where(q[:, 1] < .02, .45, 1), 3, o, (.00016, .00030) if style == 'wig' else (.00042, .00072)))
    if stubble:
        yy = mid[:, 1] - M[1]; jaw = step(.004, -.004, yy - np.interp(x, [0, .02, .034, .05, .064, .078], [.004, .002, .004, .012, .024, .05])) * step(-.085, -.06, yy) * step(-.10, -.08, back); tash = np.exp(-((yy - .0055) / .005) ** 2) * (x < .03) * (back > -.03); lip = np.hypot(x / .029, (yy + .007) / .0095) < 1; p = sow((jaw * (.4 + .6 * step(-.4, .2, noise(mid * 40))) + tash) * ~lip, stubble); sets.append((p, np.tile([0, -1., .15], (len(p), 1)), r.uniform(.0025, .006, len(p)), 1, dict(lift=.5, sag=.1, clump=.3, tone=(.1, .9)), (.00012, .0002)))
    out = [[], [], [], [], []]; base = 0
    for k, (p, d, L, parts, o, wide) in enumerate(sets): a = strands(co, tri, nor, p, d.astype(float), L, r.uniform(*wide, len(p)), parts, seed + k, **o); out[0].append(a[0]); out[1].append(a[1]); out[2].append(a[2]); out[3].append(a[3] + base); out[4].append(a[4]); base += len(a[0])
    return [np.concatenate(o) for o in out]


def normals_of(co, tri): return unit(np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]]))


def shades(dark, pale, size=32):
    u, v = np.meshgrid(np.linspace(0, 1, size), np.linspace(0, 1, size)); return (mix_(np.array(dark, np.float32), np.array(pale, np.float32), u[..., None]) * (.6 + .4 * np.clip(v * 1.6, 0, 1))[..., None]).astype(np.float32)


def greys(size=32):
    """Each column is one hair's colour from root to tip: dirty brown through yellowed grey to white."""
    u, v = np.meshgrid(np.linspace(0, 1, size), np.linspace(0, 1, size)); r = np.random.default_rng(3); k = np.clip(u + r.normal(size=size) * .07, 0, 1)[..., None]; c = np.where(k < .4, mix_(rgb(.13, .10, .075), rgb(.33, .28, .22), k / .4), mix_(rgb(.33, .28, .22), rgb(.66, .62, .54), (k - .4) / .6)); return c * (.62 + .38 * np.clip(v * 2.2, 0, 1))[..., None]


mix_ = lambda a, b, k: a + (b - a) * k


def tube(path, radius, sides=6, closed=False):
    p = np.asarray(path, float); d = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0)); a = unit(np.cross(d, np.where(np.abs(d[:, 1:2]) < .8, [[0, 1., 0]], [[0, 0, 1.]]))); b = np.cross(d, a); t = np.arange(sides) / sides * 2 * np.pi; n = a[:, None] * np.cos(t)[:, None] + b[:, None] * np.sin(t)[:, None]; co = (p[:, None] + n * radius).reshape(-1, 3); m = len(p); i, j = np.meshgrid(np.arange(m if closed else m - 1), np.arange(sides), indexing='ij'); q = lambda i, j: (i % m) * sides + j % sides; A, B, C, D = q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1); return co, n.reshape(-1, 3), np.concatenate([np.stack([A, D, B], -1).reshape(-1, 3), np.stack([B, D, C], -1).reshape(-1, 3)])


def glasses(face, r=.0235, wire=.00125):
    """Round wire glasses, bent, a little too far down the nose. Returns frame and lenses: points, normals, uvs, triangles."""
    e = face.eye + np.array([0, -.0065, .0275]); e[:, 1] -= .003 * (wire > .0015); t = np.linspace(0, 2 * np.pi, 40, endpoint=False); e[:, 2] = max([e[:, 2].mean()] + ([(face.on(np.stack([k[0] + r * np.cos(t), k[1] + r * np.sin(t)], 1))[:, 2] + .10 * r * np.abs(np.cos(t))).max() + wire + .0008 for k in e] if wire > .0015 else [])); parts = []; lens = []
    for k in (0, 1):
        sg = (-1, 1)[k]; wrap = lambda x: -.10 * np.abs(x) ; ring = np.stack([e[k, 0] + r * np.cos(t), e[k, 1] + r * np.sin(t), e[k, 2] + wrap(r * np.cos(t) * sg + .0) ], 1); parts.append(tube(ring, wire, closed=True))
        s = np.array([e[k, 0] + sg * r, e[k, 1] + .004, e[k, 2] - .10 * r]); ear = face.ear[k]; a = np.array([sg * max(abs(ear[0]) - .006, abs(s[0]) + .002), ear[1] + .019, ear[2] + .010]); hinge = s + [sg * .004, 0, -.001]; parts.append(tube([s, hinge, hinge * .97 + a * .03, hinge * .5 + a * .5 + [sg * .003, 0, 0], a, a + [-sg * .001, -.012, -.012], a + [-sg * .003, -.026, -.017]], wire * .88))
        R, A = np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 2 * np.pi, 33), indexing='ij'); q = np.stack([e[k, 0] + r * R * np.cos(A), e[k, 1] + r * R * np.sin(A), e[k, 2] + .0042 * (1 - R ** 2) - .10 * np.abs(r * R * np.cos(A))], -1).reshape(-1, 3); n = unit(np.stack([.35 * R * np.cos(A), .35 * R * np.sin(A), 1 + 0 * R], -1)).reshape(-1, 3); uv = np.stack([(.25 + .5 * k) + .24 * R * np.cos(A), .5 - .48 * R * np.sin(A)], -1).reshape(-1, 2); i, j = np.meshgrid(np.arange(4), np.arange(32), indexing='ij'); g = i * 33 + j; lens.append((q, n, uv, np.concatenate([np.stack([g, g + 33, g + 34], -1).reshape(-1, 3), np.stack([g, g + 34, g + 1], -1).reshape(-1, 3)])))
    b = np.linspace(-1, 1, 9)[:, None]; L, R_ = e[0] + [r * .93, .006, 0], e[1] + [-r * .93, .006, 0]; parts.append(tube((L + R_) / 2 + (R_ - L) / 2 * b + (1 - b ** 2) * [0, .0045, .003], wire))
    def join(ps): o = 0; out = []; T = []; [(out.append(p[:-1]), T.append(p[-1] + o), o := o + len(p[0])) for p in ps]; return [np.concatenate(x) for x in zip(*out)], np.concatenate(T)
    (fc, fn), ft = join(parts); (lc, ln, lu), lt = join(lens); c = np.radians(2.6); T = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]]); o = e.mean(0); turn = lambda p: (p - o) @ T.T + o; return (turn(fc), fn @ T.T, ft), (turn(lc), ln @ T.T, lu, lt)


def lens_sheet(size=(1024, 512), seed=5):
    """Grease and dust on both lenses, a crack across the second. Colour and cover."""
    w, h = size; Y, X = np.mgrid[:h, :w].astype(np.float32); p = np.stack([X / h * 2, Y / h * 2, 0 * X + 3.7], -1); smear = step(-.1, .7, fbm(p * np.array([1.2, 2.6, 1]) + fbm(p * 2, 3)[..., None], 5)); dust = step(.42, .7, noise(p * 70)); a = .035 + .15 * smear + .22 * dust * step(-.2, .5, fbm(p * 3, 3)); r = np.random.default_rng(seed); c = np.array([w * .80, h * .36]); crack = np.zeros((h, w), np.float32)
    for k in range(7):
        an = k / 7 * 6.28 + r.uniform(-.3, .3); q = [c]
        for _ in range(14): an += r.normal() * .22; q.append(q[-1] + 22 * np.array([np.cos(an), np.sin(an)]))
        q = np.array(q); s = np.linspace(0, len(q) - 1, 600); f = np.stack([np.interp(s, np.arange(len(q)), q[:, j]) for j in (0, 1)], 1); d = cKDTree(f).query(np.stack([X, Y], -1).reshape(-1, 2), distance_upper_bound=6)[0].reshape(h, w); crack = np.maximum(crack, np.clip(1.6 - d * .9, 0, 1) * (.95 if k < 4 else .5))
    crack = crack * (X > w * .5); a = np.maximum(a, crack * .75); col = np.zeros((h, w, 3), np.float32) + rgb(.62, .58, .48); col = mix(col, rgb(.9, .92, .92), crack); return np.concatenate([col, a[..., None]], -1)


def woven(P, joints, sleeve=0.):
    """Which way the cloth runs: round and along the body, or round and along a sleeve, in metres."""
    s = np.sign(P[..., 0]); a, b = joints['upperarm_l'], joints['hand_l']; d = unit(b - a); q = P * np.stack([s, 0 * s + 1, 0 * s + 1], -1) - a; along = q @ d; off = q - along[..., None] * d; arm = np.zeros(P.shape[:2]) + sleeve; ring = np.arctan2(off[..., 2], off[..., 1]) * .055; round_ = np.arctan2(P[..., 0], P[..., 2] + .01) * .15
    return np.where(arm > .5, ring, round_), np.where(arm > .5, along, P[..., 1])


def check(P, joints, sleeve=0.):
    """A faded mustard check, woven round the body and down each sleeve. Returns colour."""
    u, v = woven(P, joints, sleeve); w = np.stack([u, v], -1) + .0012 * np.stack([noise(P * 40), noise(P * 40 + 7)], -1); band = lambda x, T, lo, hi: (lambda k: step(lo - .03, lo, k) * step(hi + .03, hi, k))((x / T) % 1)
    T = .052; c = np.zeros(P.shape, np.float32) + rgb(.60, .435, .155); dark, pale = rgb(.27, .17, .075), rgb(.78, .69, .47)
    for x in (w[..., 0], w[..., 1]): c = mix(c, dark, band(x, T, .10, .34) * .52); c = mix(c, pale, band(x, T, .66, .71) * .55); c = mix(c, dark, band(x, T, .80, .83) * .5)
    thread = .5 + .5 * np.sin(2 * np.pi * u / .0011) * np.sin(2 * np.pi * v / .0011); return c * (.93 + .1 * thread)[..., None] * (1 + .12 * fbm(P * 25, 4)[..., None])


def sock(co, tri, w, heel, ball, tip, rise=.17):
    """A thick sock over one bare foot: its outline without the gaps between the toes. Returns points and triangles (into co)."""
    use = np.unique(tri[(co[tri][..., 1] < rise).all(1)]); own = np.full(len(co), -1); own[use] = np.arange(len(use)); t = own[tri[(co[tri][..., 1] < rise).all(1)]]; p = co[use].copy(); f = unit((tip - heel) * [1, 0, 1]); side = np.cross([0, 1, 0], f); z = (p - ball) @ f; toe = z > -.03
    x, y = (p - ball) @ side, p[:, 1]; ang = np.linspace(-np.pi, np.pi, 33)
    from scipy.spatial import ConvexHull
    for k in np.where(toe)[0]:
        near = np.abs(z - z[k]) < .012; near &= toe; pts = np.stack([x[near], y[near]], 1)
        if near.sum() < 5 or np.ptp(pts[:, 0]) < 1e-4: continue
        h = ConvexHull(pts, qhull_options='QJ'); c = np.array([(pts[:, 0].min() + pts[:, 0].max()) / 2, (pts[:, 1].min() + pts[:, 1].max()) / 2]); d = np.array([x[k], y[k]]) - c; L = np.linalg.norm(d); d = d / max(L, 1e-6); e = h.equations; den = e[:, :2] @ d; r = np.where(den > 1e-6, -(e[:, :2] @ c + e[:, 2]) / np.maximum(den, 1e-6), 9).min(); q = c + d * r; p[k] = p[k] + side * (q[0] - x[k]) + np.array([0, q[1] - y[k], 0])
    n = len(p); from scipy.sparse import coo_matrix; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A.data[:] = 1; deg = np.maximum(np.asarray(A.sum(1)), 1); soft = np.clip((z + .05) / .04, 0, 1)[:, None]
    for _ in range(9): p = p * (1 - .6 * soft) + (A @ p / deg) * .6 * soft
    p = p + normals(p, t) * .0045; p[:, 1] = np.maximum(p[:, 1], .001); return p, t, use


def canvas(P, joints, sleeve=0.):
    """Work jacket canvas, photographed: Poly Haven's 'Denim Fabric 04' (raw/cloth/denim_fabric_04.jpg, the 1k colour picture), only its threads and slubs, for our own dye."""
    from PIL import Image
    im = np.asarray(Image.open('raw/cloth/denim_fabric_04.jpg').convert('L').resize((512, 512), Image.LANCZOS), np.float32) / 255; soft = np.asarray(Image.fromarray(im).resize((16, 16), Image.BOX).resize((512, 512), Image.BICUBIC)); im = np.clip(1 + (im / soft - 1) * 2, .5, 1.5); a, b = woven(P, joints, sleeve); q = lambda u: (u / .62 % 1 * 512).astype(int) % 512
    return rgb(.36, .355, .34) * (.80 * im[q(b), q(a)] * (1 + .22 * fbm(P * 26 + 4, 4)))[..., None]


def wool(P, seed):
    """Grey ribbed knitting, darned at the heel. Colour and height."""
    Q = P + seed; y = P[..., 1] * .75 + P[..., 2] * .6; a = np.arctan2(P[..., 0] - np.sign(P[..., 0]) * .1, P[..., 2]) * .05 + P[..., 0]; rib = .5 + .5 * np.sin(2 * np.pi * a / .0042); row = .5 + .5 * np.sin(2 * np.pi * y / .0030 + 3 * np.abs(((a / .0042) % 1) - .5)); h = rib * .0007 + row * .0004 * rib + fbm(Q * 300, 2) * .0003; c = rgb(.36, .355, .34) * (.55 + .5 * rib * (.6 + .4 * row))[..., None] * (1 + .25 * fbm(Q * 30, 4))[..., None]; return mix(c, c * rgb(.55, .47, .37), step(.03, .004, P[..., 1] + .012 * noise(Q * 40)) * .8), h


def faded(P, joints, sleeve):
    """A blue summer dress, washed until it is nearly grey, small white flowers, and two patches sewn on by hand."""
    w = np.stack(woven(P, joints, sleeve), -1); c = np.zeros(P.shape, np.float32) + rgb(.33, .43, .54); T = .021; cell = np.floor(w / T); r = np.sin(cell @ np.array([127.1, 311.7])) * 43758.5; r = r - np.floor(r); q = (w / T - cell) - (.5 + .55 * np.stack([r - .5, (r * 7.3) % 1 - .5], -1)); t = np.arctan2(q[..., 1], q[..., 0]); d = np.linalg.norm(q, axis=-1); petal = step(.05, .0, d - .13 - .035 * np.cos(5 * t + 6.28 * r)); c = mix(c, rgb(.80, .79, .72), petal * .42 * (.5 + .5 * ((r * 3.1) % 1))); c = mix(c, rgb(.62, .50, .26), step(.07, .05, d) * .4)
    for at, size in ((np.array([.055, 1.02]), .034), (np.array([-.10, .74]), .045)):
        e = np.abs(w - at).max(-1) + .002 * noise(P * 60); c = mix(c, mix(rgb(.42, .40, .36) + 0 * c, rgb(.36, .33, .30) + 0 * c, (np.sin(w[..., 0] * 900) > 0).astype(np.float32)), step(size, size - .0008, e)); c = mix(c, rgb(.75, .72, .66), step(.0012, .0006, np.abs(e - size + .003)) * (np.sin((w[..., 0] + w[..., 1]) * 1400) > 0) * .9)
    c = c * (1 + .14 * fbm(P * 22, 4) + .05 * np.sin(w[..., 0] * 5600))[..., None]; return mix(c, np.repeat((c @ rgb(.3, .59, .11))[..., None], 3, -1) * rgb(1.02, 1.01, .97) + .05, .35) * 1.2


def sweater(P, joints, sleeve, letters=''):
    """A college sweatshirt gone thin at the elbows, with what is left of the letters."""
    from PIL import Image, ImageDraw, ImageFont
    u, v = woven(P, joints, sleeve); c = np.zeros(P.shape, np.float32) + rgb(.29, .30, .315); fleck = noise(np.stack([u * 1400, v * 500, 0 * u], -1)); c = c * (1 + .16 * fleck + .12 * fbm(P * 18, 4))[..., None]; d = joints['spine_05'][1] - .055
    if letters:
        im = Image.new('L', (512, 160)); f = ImageFont.load_default(120); w = ImageDraw.Draw(im); b = w.textbbox((0, 0), letters, font=f, stroke_width=4); w.text((256 - (b[0] + b[2]) / 2, 80 - (b[1] + b[3]) / 2), letters, 255, font=f, stroke_width=4); t = np.asarray(im, np.float32) / 255; X, Y = (P[..., 0] / .30 + .5) * 512, (d - P[..., 1]) / .094 * 160 + 80; ok = (X > 1) & (X < 510) & (Y > 1) & (Y < 158) & (P[..., 2] > .02) & (sleeve < .5); m = np.where(ok, t[np.clip(Y, 0, 159).astype(int), np.clip(X, 0, 511).astype(int)], 0); c = mix(c, rgb(.60, .50, .27), m * step(-.42, -.05, fbm(P * 85, 4)) * .85)
    k = joints['spine_02'][1]; pocket = np.maximum(np.abs(P[..., 0]) / .125, np.abs(P[..., 1] - k + .03) / .085); c = c * (1 - .4 * gauss((pocket - 1) * .1, .0022) * (P[..., 2] > 0) * (sleeve < .5))[..., None]; return mix(c, c * rgb(.62, .54, .44), step(.0, .5, fbm(P * 9 + 3, 4)) * .55)


def jumper(P, joints, sleeve):
    """A big hand-knitted jumper, oatmeal with two bands, ribbed at the bottom and the wrists. Returns colour and height."""
    u, v = woven(P, joints, sleeve); u = np.where(np.abs(P[..., 0]) >= 0, u, u); W, T = .0085, .0066; a = u / W + .05 * noise(P * 60); f = np.abs(a % 1 - .5) * 2; b = v / T + .62 * f + .06 * noise(P * 90); st = np.abs(np.sin(np.pi * b)) ** .6 * (1 - .75 * step(.72, 1., f)) * (1 - .55 * step(.22, .0, f)); hem = joints['spine_01'][1] - .02; wrist = np.linalg.norm(joints['hand_l'] - joints['upperarm_l']); arm = np.zeros(P.shape[:2]) + sleeve; rib = np.where(arm > .5, step(wrist - .085, wrist - .080, v), step(hem + .055, hem + .050, v)); ribs = .5 + .5 * np.sin(2 * np.pi * u / .0125)
    h = st * (1 - rib) + rib * (.35 * st + .9 * ribs); c = np.zeros(P.shape, np.float32) + rgb(.60, .515, .40); chest = joints['spine_05'][1] - .01; way = np.where(arm > .5, v - .16, chest - v)
    for lo, hi, k in ((.0, .022, rgb(.30, .115, .085)), (.034, .046, rgb(.13, .17, .185)), (.058, .080, rgb(.30, .115, .085))): r_ = np.floor(b) * T; way_ = np.where(arm > .5, r_ - .16, chest - r_); c = mix(c, k, (step(lo - .001, lo, way_) * step(hi + .001, hi, way_)))
    c = c * (.42 + .62 * np.clip(h, 0, 1) ** .8)[..., None] * (1 + .10 * fbm(P * 300, 2) + .10 * fbm(P * 14, 4))[..., None]; return c, h


def uniform(P, joints, sleeve):
    """A deputy's tan shirt: creases down the front, dark tabs on the shoulders, a patch on the sleeve, two pockets."""
    u, v = woven(P, joints, sleeve); c = np.zeros(P.shape, np.float32) + rgb(.52, .445, .315); c = c * (1 + .07 * fbm(P * 18, 4) + .05 * np.sin((u + v) * 2 * np.pi / .0016))[..., None]; top = joints['spine_05'][1] - .035; body_ = np.asarray(sleeve) < .5; front = body_ & (P[..., 2] > joints['neck_01'][2])
    for sg in (1, -1): b = np.maximum(np.abs(P[..., 0] - sg * .082) / .050, np.abs(P[..., 1] - top + .070) / .055); c = c * (1 - .45 * gauss((b - 1) * .05, .0012) * front)[..., None]; flap = (np.abs(P[..., 0] - sg * .082) < .050) & (np.abs(P[..., 1] - top + .028) < .013) & front; c = mix(c, rgb(.23, .17, .11), flap * .9)
    tab = body_ & (np.abs(P[..., 2] - joints['upperarm_l'][2]) < .020) & (np.abs(P[..., 0]) > .075) & (P[..., 1] > joints['upperarm_l'][1]); c = mix(c, rgb(.23, .17, .11), tab * .9); d = np.hypot(v - .10, u * .9); patch = step(.036, .035, d) * (~body_); c = mix(c, mix(rgb(.14, .19, .13) + 0 * c, rgb(.70, .56, .26), step(.030, .031, d) + step(.013, .012, d)), patch * .95); return mix(c, c * rgb(.62, .53, .42), step(.05, .5, fbm(P * 8 + 3, 4)) * .5)


def uniform_legs(P, joints):
    c = np.zeros(P.shape, np.float32) + rgb(.155, .12, .085); c = c * (1 + .08 * noise(P * 260) + .10 * fbm(P * 12, 4))[..., None]; stripe = step(.012, .011, np.abs(P[..., 2] - joints['thigh_l'][2])) * (np.abs(P[..., 0]) > .10) * (P[..., 1] < joints['thigh_l'][1]); c = mix(c, rgb(.33, .27, .18), stripe * .7); w = joints['spine_01'][1] - .058; belt = step(.024, .022, np.abs(P[..., 1] - w)); c = mix(c, rgb(.022, .020, .018), belt); return mix(c, rgb(.62, .50, .25), belt * (np.abs(P[..., 0]) < .024) * (P[..., 2] > 0))


def patch(words, size=(1024, 410)):
    """A sewn-on patch: twill, a stitched edge and stitched letters, worn and washed for years. Colour with its cover, and height."""
    from PIL import Image, ImageDraw, ImageFont
    w, h = size; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); f = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'; k = 200
    while d.textlength(words, ImageFont.truetype(f, k)) > w * .84: k -= 4
    d.text((w / 2, h / 2), words, 255, font=ImageFont.truetype(f, k), anchor='mm'); word = np.asarray(im, np.float32) / 255; Y, X = np.mgrid[:h, :w].astype(np.float32); p = np.stack([X / 90, Y / 90, 0 * X + 2], -1); q = np.maximum(np.abs(X - w / 2) - (w / 2 - h * .42), 0); r = np.hypot(q, np.maximum(np.abs(Y - h / 2) - h * .06, 0)); edge = h * .36 - r + 5 * noise(p * 6); cover = step(0, 2, edge); rim = cover * step(26, 22, edge); twill = .5 + .5 * np.sin((X + Y) * .55); thread = .5 + .5 * np.sin(Y * 1.1 + 2 * noise(p * 5))
    worn = step(.1, .7, fbm(p * 2.2, 5)); c = mix_(rgb(.60, .53, .39) * (.86 + .14 * twill)[..., None], rgb(.13, .075, .055) * (.7 + .5 * thread)[..., None], np.maximum(word, rim)[..., None]); c = c * (1 - .38 * step(-.1, .5, fbm(p * .8 + 9, 5)))[..., None]; c = mix_(c, rgb(.36, .30, .22) + 0 * c, (worn * .45)[..., None]); return np.concatenate([c, cover[..., None]], -1).astype(np.float32), (np.maximum(word, rim) * (.0007 + .0003 * thread) + twill * .0001).astype(np.float32)


def plate(text, size=(256, 56)):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new('L', size); f = ImageFont.load_default(38); w = ImageDraw.Draw(im); b = w.textbbox((0, 0), text, font=f); w.text((size[0] / 2 - (b[0] + b[2]) / 2, size[1] / 2 - (b[1] + b[3]) / 2), text, 255, font=f); t = np.asarray(im, np.float32) / 255; Y, X = np.mgrid[:size[1], :size[0]] / 40.; c = np.zeros((size[1], size[0], 3), np.float32) + rgb(.80, .62, .30); c = mix(c, c * .55, step(-.1, .5, fbm(np.stack([X, Y, 0 * X], -1) * 2, 4)) * .6); return mix(c, rgb(.03, .025, .02), t)


def gown(P, joints, sleeve):
    """White flannel, washed every week for thirty-eight years, a row of small buttons and a narrow blue ribbon."""
    u, v = woven(P, joints, sleeve); c = np.zeros(P.shape, np.float32) + rgb(.66, .635, .57); c = c * (1 + .05 * fbm(P * 24, 4) + .04 * np.sin(u * 2 * np.pi / .0016) * np.sin(v * 2 * np.pi / .0016))[..., None]; front = (P[..., 2] > joints['neck_01'][2]) & (np.asarray(sleeve) < .5); top = joints['spine_05'][1]; c = c * (1 - .25 * gauss(P[..., 0] - .012, .0011) * front)[..., None]
    for k in range(5): d = np.hypot(P[..., 0], P[..., 1] - (top - .012 - .045 * k)); c = mix(c, rgb(.80, .77, .68), step(.0048, .0042, d) * front); c = c * (1 - .4 * gauss(d - .0052, .0007) * front)[..., None]
    ribbon = step(.0045, .0040, np.abs(P[..., 1] - joints['spine_03'][1] - .012 - .002 * np.sin(P[..., 0] * 90))) * (np.asarray(sleeve) < .5); return mix(c, rgb(.32, .42, .52), ribbon * .9)


def linen(size=512):
    """A cloth napkin with two red lines, ironed once, with everything he has eaten since."""
    Y, X = np.mgrid[:size, :size] / size; q = np.stack([X * 6, Y * 6, 0 * X + 3], -1); c = np.zeros((size, size, 3), np.float32) + rgb(.62, .585, .50); edge = np.minimum(Y, 1); c = c * (1 + .06 * np.sin(X * 900) * np.sin(Y * 900) + .06 * fbm(q * 3, 3))[..., None]
    for at, w in ((.075, .011), (.115, .005)): line = step(w, w * .8, np.abs((1 - Y) - at - .75 * np.abs(X - .5))); c = mix(c, rgb(.36, .075, .06), line * .8)
    s = step(.02, .38, fbm(q * .55 + 9, 5) + .28 * (1 - Y) - .06); c = mix(c, c * rgb(.46, .34, .22), s * .85); s = step(.22, .40, fbm(q * 1.1 + 31, 5)); c = mix(c, rgb(.10, .055, .035), s * .8); return c, fbm(q * 1.5, 4) * .004 + np.sin(X * 900) * .00006


def denim(P):
    a = np.arctan2(P[..., 0] - np.sign(P[..., 0]) * .1, P[..., 2]) * .08; c = np.zeros(P.shape, np.float32) + rgb(.15, .19, .26); worn = step(-.2, .5, fbm(P * 12, 4)); return mix(c, rgb(.33, .37, .42), worn * .45) * (1 + .07 * noise(P * np.array([420, 90, 420])) + .06 * noise(P * 160))[..., None]


def cap(points, end, up, seed=0):
    """A leather cup over the end of a leg. points: the trouser leg it goes over. end: middle of the closed end, up: along the leg. Returns points, uvs, triangles."""
    up = unit(up); a = unit(np.cross(up, [1, 0, 0])); b = np.cross(up, a); d = points - end; h = d @ up; ring = 28; T = np.linspace(0, 2 * np.pi, ring + 1); rows = []
    band = (h > .03) & (h < .10); c = (d[band] @ a).mean(), (d[band] @ b).mean(); R = np.percentile(np.hypot(d[band] @ a - c[0], d[band] @ b - c[1]), 90) + .004
    for t in (-1, -.97, -.8, -.5, -.15, .012, .035, .06, .085, .088, .082):
        k = .84 * np.sqrt(1 - t * t) ** .8 if t < 0 else .85 + 1.7 * t + (.04 if t == .088 else 0) - (.10 if t == .082 else 0); z = t * .030 + .004 if t < 0 else t; fold = 1 + (.018 * np.sin(5 * T + seed) + .012 * np.sin(9 * T + 2)) * max(t, 0) / .08; rows.append(end + up * z + (c[0] + R * k * fold * np.cos(T))[:, None] * a + (c[1] + R * k * fold * np.sin(T))[:, None] * b)
    p = np.concatenate(rows); m = len(rows); i, j = np.meshgrid(np.arange(m - 1), np.arange(ring), indexing='ij'); g = i * (ring + 1) + j; t = np.concatenate([np.stack([g, g + 1, g + ring + 2], -1).reshape(-1, 3), np.stack([g, g + ring + 2, g + ring + 1], -1).reshape(-1, 3)]); uv = np.stack(np.meshgrid(np.linspace(0, 1, ring + 1), np.linspace(1, 0, m)), -1).reshape(-1, 2); return p, uv, t


def leather(size=(512, 256)):
    """Brown, handled for years, one laced seam and a row of careful stitches. Colour and height."""
    w, h = size; Y, X = np.mgrid[:h, :w].astype(np.float32); u, v = X / w, 1 - Y / h; p = np.stack([np.cos(u * 6.283), np.sin(u * 6.283), v * 2], -1); g = fbm(p * 3, 5); c = mix(np.zeros((h, w, 3), np.float32) + rgb(.20, .115, .065), rgb(.37, .235, .14), step(-.3, .5, g)); hh = np.abs(noise(p * 34)) * .0004 + np.abs(noise(p * 14)) * .0003; c = mix(c, rgb(.09, .055, .035), step(.5, .1, v) * .5)
    seam = gauss(u - .5, .004); c = c * (1 - .7 * seam)[..., None]; hh = hh - seam * .001; k = (v * 12) % 1; lace = gauss((np.abs(u - .5) - .026 * np.abs(k - .5) * 2), .0045) * (v > .35); c = mix(c, rgb(.50, .42, .30), lace * .9); hh = hh + lace * .001
    for at in (.9, .42): st = gauss(v - at, .008) * (np.sin(u * 6.283 * 34) > -.2); c = mix(c, rgb(.62, .55, .42), st * .8); hh = hh + st * .0005
    return c, hh


def shirting(P, joints, sleeve):
    """Thin grey-green work cloth, washed for years, turned at the collar, one patch at the elbow."""
    u, v = woven(P, joints, sleeve); c = np.zeros(P.shape, np.float32) + rgb(.36, .385, .34); c = c * (1 + .10 * fbm(P * 20, 4) + .05 * np.sin((u + v) * 2 * np.pi / .0018))[..., None]; e = np.maximum(np.abs(v - .27), np.abs(u + .1)) + .002 * noise(P * 50); patch = step(.045, .044, e) * (sleeve > .5); c = mix(c, rgb(.40, .33, .25), patch * .9); return mix(c, rgb(.68, .64, .54), step(.0012, .0006, np.abs(e - .041)) * (np.sin((u + v) * 1500) > 0) * (sleeve > .5) * .9)
