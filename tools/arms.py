"""The father's bare arms and rolled shirt sleeves, fitted to the skeleton that already holds the shotgun: python3 tools/arms.py <out folder> [size]. Needs numpy, scipy, numba and pillow, and MAKEHUMAN set to the MakeHuman data folder. Reads raw/gun.json (node tools/gun.mjs rig) and writes the meshes and pictures that tools/gun.mjs packs."""
import json, os, sys
import numba
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'enemy'))
import human as H
from human import Human, normals, smooth, triangles, unit
from skin import blur, fbm, mix, noise, raster, slopes, spread, step

OUT = sys.argv[1]; SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
rgb = lambda *c: np.array(c, np.float32); u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); grey = lambda c: c @ rgb(.3, .59, .11)
#: A man in his forties who works with his hands, but not for a living.
SHAPE = {'macrodetails/caucasian-male-young': .55, 'macrodetails/caucasian-male-old': .45, 'macrodetails/universal-male-young-averagemuscle-averageweight': .4, 'macrodetails/universal-male-old-averagemuscle-averageweight': .4, 'macrodetails/universal-male-young-maxmuscle-averageweight': .2, 'lr:armslegs/*-hand-fingers-diameter-incr': .25}
#: finger -> (MakeHuman's number, the gun skeleton's three bones, its bone in the palm)
FINGERS = {'thumb': (1, (20, 21, 22), None), 'index': (2, (5, 6, 7), 4), 'middle': (3, (9, 10, 11), 8), 'ring': (4, (13, 14, 15), 12), 'pinky': (5, (17, 18, 19), 16)}
bone = lambda k: f'Bone_L.{k:03d}'


def turn(d, x):
    """A frame with y along the bone and x across it."""
    y = unit(d); z = unit(np.cross(x, y)); return np.stack([np.cross(y, z), y, z], 1)


def frames(J):
    """J: joints by name. Every bone's start, end and turn, worked out the same way for both skeletons so that they can be laid on each other."""
    out = {}; w = J['wrist']; knuckle = {f: J[f][0] for f in FINGERS}; palm = unit(np.cross(knuckle['index'] - w, knuckle['pinky'] - w)); palm = palm if palm @ (J['middle'][3] - J['middle'][0]) > 0 else -palm; across = unit(np.cross(knuckle['middle'] - w, palm))
    out['hand'] = (w, knuckle['middle'], turn(knuckle['middle'] - w, across))
    for f in FINGERS:
        p = J[f]; n = unit(np.cross(p[1] - p[0], p[3] - p[1])) if f == 'thumb' else unit(np.cross(p[1] - w, p[3] - p[1])); n = n if f == 'thumb' and n @ np.cross(p[1] - p[0], p[3] - p[1]) > 0 or n @ across > 0 else -n
        for k in range(3): out[f, k] = (p[k], p[k + 1], turn(p[k + 1] - p[k], n))
        if f != 'thumb': out[f, 'palm'] = (w, p[0], turn(p[0] - w, across))
    hinge = unit(np.cross(J['elbow'] - J['shoulder'], w - J['elbow'])); out['elbow'] = (J['elbow'], w, turn(w - J['elbow'], hinge)); out['fore'] = (J['elbow'], w, turn(w - J['elbow'], across)); out['upper'] = (J['shoulder'], J['elbow'], turn(J['elbow'] - J['shoulder'], hinge)); return out


def rig():
    """The gun skeleton as it was bound, left arm only; the right is its mirror image."""
    at = {j['n']: np.linalg.inv(np.array(j['ib']).reshape(4, 4).T)[:3, 3] for j in json.load(open('raw/gun.json'))}; J = {'shoulder': at['UpArm_L'], 'elbow': at['Forearm_L'], 'wrist': at['Hand_L']}
    for f, (_, b, _p) in FINGERS.items(): J[f] = [at[bone(k)] for k in b] + [at[bone(b[2]) + '_end']]
    return J


def human():
    h = Human(SHAPE); h.place(); J = {'shoulder': h.joint('upperarm01.L____head'), 'elbow': h.joint('lowerarm01.L____head'), 'wrist': h.joint('wrist.L____head')}
    for f, (i, *_r) in FINGERS.items(): J[f] = [h.joint(f'finger{i}-{k}.L____head') for k in (1, 2, 3)] + [h.joint(f'finger{i}-3.L____tail')]
    W = {}; raw = json.load(open(f'{H.HOME}/rigs/default_weights.mhw'))['weights']; part = {'upperarm01.L': 'upper', 'upperarm02.L': 'upper', 'lowerarm01.L': 'elbow', 'lowerarm02.L': 'fore', 'wrist.L': 'hand'}
    for f, (i, *_r) in FINGERS.items():
        for k in range(3): part[f'finger{i}-{k + 1}.L'] = (f, k)
        if f != 'thumb': part[f'metacarpal{i - 1}.L'] = (f, 'palm')
    for m, b in part.items(): w = np.array(raw[m]); W.setdefault(b, np.zeros(len(h.co)))[w[:, 0].astype(int)] += w[:, 1]
    return h, J, W


def fit(co, W, a, b, wide):
    """Carries each point along with its bones from one skeleton to the other. Along a bone it stretches to the new length; across it grows by `wide`."""
    out, total = np.zeros_like(co), np.zeros(len(co))
    for k, w in W.items():
        (p, q, R), (s, t, Q) = a[k], b[k]; long = np.linalg.norm(t - s) / np.linalg.norm(q - p); g = wide(k); out += w[:, None] * (((co - p) @ R * [g, long, g]) @ Q.T + s); total += w
    return out / np.maximum(total, 1e-9)[:, None]


def names(W, co, J):
    """Weights on the gun skeleton's own bones. The forearm turns in three steps, so a turned wrist does not wring it."""
    d = J['wrist'] - J['elbow']; t = (co - J['elbow']) @ d / (d @ d); out = {'UpArm_L': W['upper']}; fore = W['elbow'] + W['fore']; a, b = step(.18, .46, t), step(.5, .85, t)
    out['BoneTwist_03.L'] = fore * (1 - a); out['BoneTwist_02.L'] = fore * a * (1 - b); out['BoneTwist_01.L'] = fore * a * b; out['Hand_L'] = W['hand']
    for f, (_, bs, p) in FINGERS.items():
        for k in range(3): out[bone(bs[k])] = W[f, k]
        if p: out[bone(p)] = W[f, 'palm']
    return out


@numba.njit(parallel=True, fastmath=True, cache=True)
def _cells(p, G):
    a, b = np.empty(len(p), np.float32), np.empty(len(p), np.float32)
    for n in numba.prange(len(p)):
        i, j, k = int(np.floor(p[n, 0])), int(np.floor(p[n, 1])), int(np.floor(p[n, 2])); f, s = 9., 9.
        for x in range(-1, 2):
            for y in range(-1, 2):
                for z in range(-1, 2):
                    q = ((i + x) * 73856093 ^ (j + y) * 19349663 ^ (k + z) * 83492791) & 4095; d = np.sqrt((i + x + G[q, 0] - p[n, 0]) ** 2 + (j + y + G[q, 1] - p[n, 1]) ** 2 + (k + z + G[q, 2] - p[n, 2]) ** 2)
                    if d < f: s = f; f = d
                    elif d < s: s = d
        a[n] = f; b[n] = s
    return a, b
_at = np.random.default_rng(3).random((4096, 3)).astype(np.float32)
def cells(p):
    """How far each point is from the edge between its two nearest seeds: 0 on the edge. This is what the fine net of lines in skin looks like."""
    a, b = _cells(np.asarray(p, np.float32).reshape(-1, 3), _at); return (b - a).reshape(p.shape[:-1])


over = lambda a, b, k: a + (b - a) * k
bump = lambda x, w: np.exp(-(x / w) ** 2)
#: Where the two pieces of skin lie on the picture. The hand is MakeHuman's own layout blown up; the forearm is laid on its side below it.
def layout(uv, fu, hand):
    lay = np.zeros((len(uv), 2)); H_ = np.unique(fu[hand]); A_ = np.unique(fu[~hand]); lo, hi = uv[H_].min(0), uv[H_].max(0); k = 1430 / 2048 / (hi - lo).max(); lay[H_] = (uv[H_] - lo) * k + 8 / 2048
    q = uv[A_][:, ::-1] * [1, 1]; lo, hi = q.min(0), q.max(0); lay[A_] = (q - lo) / (hi - lo) * [1.0 * 2000 / 2048, 590 / 2048] + [24 / 2048, 1450 / 2048]; return lay


def skin(co, tri, tu, uvs, W, B, photo, puv):
    """Paints the skin. co in metres on the finished arm, B its bones' frames, photo MakeHuman's skin sheet read through its own uvs."""
    S = (SIZE, SIZE); t, _ = tri, None; no = normals(co, tri); keys = list(W); w = np.stack([W[k] for k in keys], 1); (P, N, U, K), m = raster(uvs, tu, S, [co[tri], no[tri], puv[tu], w[tri]]); K = np.clip(K, 0, None); K = K / np.maximum(K.sum(-1, keepdims=True), 1e-6)
    on = np.nonzero(m); R = rgb; full = lambda v, e=0.: (lambda o: (o.__setitem__(on, v), o)[1])(np.full(m.shape + np.shape(v)[1:], e, np.float32)); p, n = P[on].astype(np.float64), N[on]; n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6); k = {b: K[on][:, i] for i, b in enumerate(keys)}
    # the photo, for its blotches and creases; its colour differs between islands, so only what varies is kept
    im = np.asarray(photo, np.float32) / 255; from scipy.ndimage import map_coordinates; c0 = full(np.stack([map_coordinates(im[..., i], [U[on][:, 1] * im.shape[0] - .5, U[on][:, 0] * im.shape[1] - .5], order=3, mode='nearest') for i in range(3)], 1)); solid = blur(m.astype(np.float32), 40 * SIZE // 2048); low = np.stack([blur(c0[..., i], 40 * SIZE // 2048) for i in range(3)], -1) / np.maximum(solid, 1e-3)[..., None]
    vary = over(1, (c0 / np.maximum(low, .05))[on], step(.55, .95, solid[on])[:, None]); g = full(grey(c0[on])); fine = ((g - blur(g, 5 * SIZE // 2048)) * m)[on]
    fingers = sum(v for b, v in k.items() if isinstance(b, tuple) and b[1] != 'palm'); arm = k['elbow'] + k['fore'] + k['upper']; hand = 1 - arm
    # which way the skin faces: the back of the hand, or the palm. Fingers each have their own
    face = np.zeros(len(p)); loc = {}
    for b in keys:
        if b in ('upper',): continue
        q, _, F = B[b]; loc[b] = (p - q) @ F; face += k[b] * (n @ F[:, 2])
    back = step(.25, -.35, face); palm = 1 - back; h = np.zeros(len(p)); red = np.zeros(len(p)); dark = np.zeros(len(p)); smooth_ = np.zeros(len(p)); nail = np.zeros(len(p)); tip = np.zeros(len(p)); moon = np.zeros(len(p)); line = np.zeros(len(p)); wob = noise(p * 260); wob2 = fbm(p * 90, 3)
    for f in FINGERS:
        for j in range(3):
            x, y, z = loc[f, j].T; L = np.linalg.norm(B[f, j][1] - B[f, j][0]); r = .0085 if f != 'thumb' else .0105; mine = k[f, j] + (k[f, j - 1] if j else k.get((f, 'palm'), k['hand']))
            if j or f == 'thumb': # the folds over a bent joint, and the lines it makes on the inside
                s = y + .10 * x * x / r + wob * .0007; fold = bump(y + .0005, .0052 if j == 1 else .0036) * bump(x, r * .85) * back * mine; h += -.00030 * fold * (np.abs(np.sin(np.pi * s / .00185 + wob2 * 2.2)) ** 3 * 1.2 - .2); red += .55 * fold; dark += .28 * fold * np.abs(np.sin(np.pi * s / .00185 + wob2 * 2.2)) ** 4
                for off in ((-.0011, .0013) if j == 1 else (0,)): e = bump(y - off - .0016 + .05 * x * x / r + wob * .0004, .00055) * palm * mine; h -= .00042 * e; line += .8 * e; red += .35 * e
            elif f != 'thumb':
                big = bump(y + .002, .0105) * bump(x, .0095) * back * mine; h += .0011 * big; red += .75 * big; s = y + .05 * x * x / .01 + wob * .001; w_ = np.abs(np.sin(np.pi * s / .0021 + wob2 * 3)); h -= .00011 * big * w_ ** 3; dark += .10 * big * w_ ** 4; e = bump(y - L * .45 + .04 * x * x / r + wob * .0005, .0007) * palm * k[f, 0]; h -= .0005 * e; line += e
            if j == 2: # the nail: a hard plate with a groove round it, a pale moon and a white edge with dirt under it
                wide, a, b_ = {'thumb': (.0072, .40, 1.06), 'index': (.0056, .40, 1.05), 'middle': (.0058, .42, 1.05), 'ring': (.0055, .42, 1.05), 'pinky': (.0046, .42, 1.05)}[f]; mid, half = L * (a + b_) / 2, L * (b_ - a) / 2; X, Y = np.abs(x) / wide, (y - mid) / half; d = (np.maximum(np.where(Y < 0, (X ** 2.6 + np.abs(Y) ** 2.6) ** (1 / 2.6), np.maximum(X, Y)), 0) - 1) * wide
                own = (k[f, 2] > .2) & (z < .0015); on_ = own * step(.00018, -.00018, d); nail = np.maximum(nail, on_); rim = own * bump(d - .0001, .00035); h -= .00035 * rim * (Y < .8); h += own * .00028 * bump(d - .0013, .0009) * (Y < .6); dark += .5 * rim; red += .5 * own * bump(d - .001, .0012); tip = np.maximum(tip, on_ * step(half * .80, half * .86, y - mid + .0004 * wob - .06 * x * x / wide)); moon = np.maximum(moon, on_ * step(.0, -.0008, np.hypot(x / 1.5, y - mid + half * 1.05) - half * .42)); h += on_ * .000012 * np.sin(x * 9000 + 2 * noise(x[:, None] * [900, 0, 0]))
    h = h * (1 - nail * .9) + 0
    # tendons fan out from the wrist to the knuckles; veins wander over them
    for f in ('index', 'middle', 'ring', 'pinky'): x, y, z = loc[f, 'palm'].T; L = np.linalg.norm(B[f, 'palm'][1] - B[f, 'palm'][0]); t_ = y / L; h += .00085 * bump(x + .0015 * np.sin(t_ * 3), .0026) * step(.12, .45, t_) * step(1.02, .86, t_) * back * hand
    A = B['fore'][2]; q = (p - B['fore'][0]) @ A; warp = np.stack([fbm(p * 28 + 9 * i, 3) for i in range(3)], 1); v1 = np.abs(noise(q * [62, 21, 62] + warp * 1.3 + 4.2)); v2 = np.abs(noise(q * [48, 34, 48] + warp * 1.8 + 31)); near_ = back * (1 - fingers) + .45 * palm * step(.3, .9, arm); where = step(-.25, .25, fbm(p * 17 + 3, 2)); vein = np.maximum(step(.17, .02, v1) * where, .7 * step(.13, .02, v2)) * near_; vein = blur(full(vein), 3 * SIZE // 2048)[on]; h += .00075 * vein
    # the net of lines, coarse on the back, almost gone where the skin is thick or stretched
    c1 = cells(q * [980, 1250, 980] + warp * 2); c2 = cells(q * [2300, 2300, 2300] + warp * 3); net = step(.0, .30, c1); net2 = step(0, .35, c2); soft = (1 - nail) * (.35 + .65 * back); h += soft * (.000055 * net + .000022 * net2 + .00005 * fbm(p * 420, 2)) + .0016 * fine * (1 - nail) * (.35 + .65 * palm); h += .00030 * fbm(p * 130 + warp, 3) * (1 - nail)
    # colour: tanned back, pinker palm and joints, blood close under the fingertips
    lum = fbm(p * 22 + 7, 4); mot = fbm(p * 75 + warp, 4); c = over(R(.715, .525, .425), R(.785, .575, .485), palm[:, None] * .85); c = c * (1 + .055 * lum + .05 * mot)[:, None]; c = c * np.clip(vary, .72, 1.25) ** 1.15; tips = sum(k[f, 2] for f in FINGERS); flush = np.clip(red * .5 + tips * .42 * (.6 + .4 * palm) + step(.15, .6, mot) * .12, 0, 1)[:, None]; c = over(c, c * R(1.07, .80, .77), flush); c = over(c, c * R(.86, .93, .97), (vein * .5)[:, None]); c = over(c, c * R(.97, .90, .80), (step(.0, .5, lum) * back * .35)[:, None])
    spots = step(.56, .66, fbm(p * 210 + 60, 2)) * back * step(-.2, .5, fbm(p * 30 + 5, 2)); c = over(c, c * R(.74, .60, .50), (spots * .55)[:, None]); c = c * (1 - .16 * (1 - net) * soft - .05 * (1 - net2) * soft)[:, None]; c = over(c, c * R(.62, .42, .36), np.clip(dark + .55 * line, 0, 1)[:, None])
    plate = over(R(.765, .555, .480), R(.82, .68, .61), moon[:, None] * .55) * (1 + .06 * lum + .05 * mot)[:, None]; plate = over(plate, R(.80, .69, .59), tip[:, None]); c = over(c, plate, nail[:, None])
    # a night outside: earth in the folds and under the nails, two scrapes
    dirt = step(.02, .55, fbm(p * 34 + 120, 5) + .45 * line + .5 * dark + .25 * (1 - net) - .16) * (.16 + .22 * fingers) * (1 - nail * .7); c = over(c, c * R(.55, .45, .36), dirt[:, None]); c = over(c, R(.30, .22, .16), (bump(tip - .5, .3) * nail * .5)[:, None])
    rough = .56 - .06 * palm + .05 * fbm(p * 60, 3) + .05 * mot - .05 * tips; rough = rough + .10 * (1 - net) * soft + .2 * dirt; rough = over(rough, .34 + .06 * wob2, nail)
    HH = full(h); step_ = lambda ax: np.clip(np.linalg.norm(np.roll(P, -1, ax) - np.roll(P, 1, ax), axis=-1) / 2, 5e-5, 1e-3); per = [np.where(m, blur(step_(1), 6), 2e-4), np.where(m, blur(step_(0), 6), 2e-4)]; edge = np.zeros_like(m)
    HH = spread(HH, m); nm = slopes(HH, per); nm[~m] = (0, 0, 1); cav = np.clip(1 + (blur(HH, 2) - blur(HH, 9 * SIZE // 2048)) * 900, .5, 1)
    C = full(c.astype(np.float32)); C = hairs(C, P, m, full(back * (step(-.25, .35, noise(p * 40)) * .35 * arm + arm * .5 * step(1.02, .55, q[:, 1] / .28) + (1 - fingers) * .24 * hand + .16 * (k['index', 0] + k['middle', 0] + k['ring', 0] + k['pinky', 0])) + .12 * palm * step(.5, 1, arm)), full(arm), A)
    return C, nm, np.stack([cav, np.where(m, full(rough), .6), np.zeros_like(cav)], -1), m


def hairs(C, P, m, dens, arm, A, seed=5):
    """Short dark hairs lying along the arm, thickest on the forearm. Drawn four times finer than the picture, then shrunk."""
    from PIL import ImageDraw
    r = np.random.default_rng(seed); S = SIZE; X = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) / 2; Y = (np.roll(P, -1, 0) - np.roll(P, 1, 0)) / 2; per = np.linalg.norm(X, axis=-1) * np.linalg.norm(Y, axis=-1); ys, xs = np.nonzero(m); w = dens[ys, xs] * np.clip(per[ys, xs], 0, 4e-7); n = int(w.sum() * 1e4 * 26); pick = r.choice(len(ys), n, p=np.clip(w, 0, None) / np.clip(w, 0, None).sum()); im = Image.new('L', (S * 2, S * 2)); d = ImageDraw.Draw(im)
    for i in pick:
        y, x = float(ys[i]), float(xs[i]); a = arm[ys[i], xs[i]]; L = (r.uniform(.005, .012) if a > .5 else r.uniform(.002, .005)); lean = r.normal(.5, .28); curl = r.normal(.1, .35); pts = [(x, y)]
        for s in range(5):
            j, k = int(y) % S, int(x) % S
            if not m[j, k]: break
            v = A @ np.array([np.sin(lean + curl * s / 5), np.cos(lean + curl * s / 5), 0]) * L / 5; M = np.stack([X[j, k], Y[j, k]], 1); g = M.T @ M + np.eye(2) * 1e-12; e = np.linalg.solve(g, M.T @ v)
            if np.abs(e).max() > 30: break
            x += e[0]; y += e[1]; pts.append((x, y))
        if len(pts) > 2: d.line([(2 * a_, 2 * b_) for a_, b_ in pts], fill=int(r.uniform(70, 190) * (1 if a > .5 else .6)), width=1)
    a = np.asarray(im.resize((S, S), Image.BOX), np.float32) / 255; return mix(C, np.broadcast_to(rgb(.13, .085, .06), C.shape), np.clip(a * 1.35, 0, .75))


class Limb:
    """The arm as a bent tube: a smooth line from wrist to shoulder with the skin's radius all round it. Clothes are cut from this."""
    def __init__(self, co, J, B):
        s, e, w = J['shoulder'], J['elbow'], J['wrist']; L1, L2 = np.linalg.norm(e - w), np.linalg.norm(s - e); a = np.linspace(0, L1 + L2, 400); P = np.where(a[:, None] < L1, w + (e - w) * (a / L1)[:, None], e + (s - e) * ((a - L1) / L2)[:, None])
        from scipy.ndimage import gaussian_filter1d as g; self.a, self.long, self.C = a, L1 + L2, g(P, 26, axis=0, mode='nearest'); self.C[:60] = np.where((a[:60] < .05)[:, None], P[:60], self.C[:60]); D = unit(np.gradient(self.C, axis=0)); top = -B['fore'][2][:, 2]; X = unit(top - (D * top).sum(1, keepdims=True) * D); self.D, self.X, self.Y = D, X, np.cross(D, X)
        self.n = 96; self.rad = np.zeros((400, self.n)); ang = np.arange(self.n) / self.n * 2 * np.pi
        for i in range(0, 400):
            d = co - self.C[i]; near = np.abs(d @ D[i]) < .012; d = d[near]; r = np.hypot(d @ X[i], d @ self.Y[i]); ok = r < .09; t = np.arctan2(d @ self.Y[i], d @ X[i])[ok] % (2 * np.pi); r = r[ok]
            if len(r) < 8: self.rad[i] = self.rad[i - 1]; continue
            o = np.argsort(t); self.rad[i] = np.interp(ang, np.concatenate([t[o] - 2 * np.pi, t[o], t[o] + 2 * np.pi]), np.tile(r[o], 3))
        self.rad = g(g(self.rad, 5, axis=0, mode='nearest'), 2.5, axis=1, mode='wrap')
    def at(self, along, turn, out):
        """along: metres from the wrist; turn: 0 on the back of the arm, 0 to 1 round it; out: metres above the skin."""
        i = np.clip(along / self.long * 399, 0, 399); f = lambda A: (lambda j, k: A[j] * (1 - k) + A[np.minimum(j + 1, 399)] * k)(i.astype(int), (i % 1)[..., None]); t = turn * self.n % self.n; j = t.astype(int); k = t % 1; rows = lambda q: self.rad[np.clip(np.round(i).astype(int), 0, 399), q % self.n]; r = rows(j) * (1 - k) + rows(j + 1) * k + out
        X, Y = f(self.X), f(self.Y); X, Y = unit(X), unit(Y); a = turn * 2 * np.pi; return f(self.C) + X * (r * np.cos(a))[..., None] + Y * (r * np.sin(a))[..., None]


def grid(n, m, closed=True):
    """Triangles over n rows of m columns. Rows run up the arm, columns go round; the last column repeats the first, for the picture's seam."""
    i = np.arange((n - 1) * m).reshape(n - 1, m)[:, :-1].ravel(); return np.concatenate([np.stack([i, i + 1, i + m], 1), np.stack([i + 1, i + m + 1, i + m], 1)])


def sleeve(limb):
    """A grey work shirt with its sleeve turned up twice. Returns points, faces and uvs (metres), and how deep in a fold each point is."""
    start = .145; prof = [(.028, .0012), (.012, .0016), (.002, .0024), (-.0012, .0050), (.0005, .0078), (.006, .0092), (.018, .0094), (.030, .0092), (.041, .0090), (.0455, .0082), (.0462, .0064), (.0440, .0052)]; ups = np.linspace(.047, limb.long - start - .01, 74); prof += [(u, .0050 + .0045 * step(.047, .10, u) + .003 * step(.12, .25, u)) for u in ups]
    m = 97; al, ou = np.array(prof).T; rows = np.cumsum(np.concatenate([[0], np.hypot(np.diff(al), np.diff(ou))])); T, A = np.meshgrid(np.linspace(0, 1, m), start + al); O = ou[:, None] * np.ones_like(T); V_ = rows[:, None] * np.ones_like(T); roll = (np.arange(len(al)) < 11)[:, None]
    ring = np.stack([np.cos(T * 2 * np.pi), np.sin(T * 2 * np.pi)], -1); wide = .052; q = np.stack([ring[..., 0] * wide, ring[..., 1] * wide, A], -1); elbow = np.exp(-((A - .285) / .055) ** 2)
    slant = noise(np.stack([q[..., 0] * 13, q[..., 1] * 13, A * 46 + 1.4 * np.sin(T * 2 * np.pi + 1)], -1)); small = noise(q * [30, 30, 62] + 7); long_ = noise(q * [34, 34, 7] + 3); under = .5 - .5 * ring[..., 0]
    fold = np.where(roll, .0009 * long_ + .0006 * noise(q * [20, 20, 90]), (.0032 + .0046 * elbow) * (1 - np.abs(slant)) ** 2 * step(.045, .075, A - start) + .0018 * small * step(.05, .08, A - start) + .0010 * long_)
    sag = under * .004 * step(.05, .12, A - start) + np.where(roll, under * .0012, 0); body = np.arange(len(al))[:, None] >= 3; O = O + (fold + sag) * body; co = limb.at(A, T, O); dome = np.linspace(0, np.pi / 2, 9)[1:]; top = co[-1]; mid = top[:-1].mean(0); on = limb.D[-1] * .06; co = np.concatenate([co, np.stack([mid + (top - mid) * np.cos(a) + on * np.sin(a) for a in dome])]); extra = len(dome); rows = np.concatenate([rows, rows[-1] + dome * .055]); T = np.repeat(T[:1], len(rows), 0); V_ = rows[:, None] * np.ones_like(T); tri = grid(len(rows), m); co[:, -1] = co[:, 0]
    return co.reshape(-1, 3), tri, np.stack([T, V_], -1).reshape(-1, 2), rows[-1], roll[:, 0], rows


def cloth(co, tri, uv, long, W=1024):
    """Paints the shirt: washed grey cotton with a fine fleck, two rows of stitching on the cuff, darker where it is dirty or damp."""
    uvs = uv / [1, long]; (P,), m = raster(uvs, tri, (W, W), [co[tri]]); y = (np.arange(W) + .5)[:, None] / W * long * np.ones((1, W)); x = np.ones((W, 1)) * (np.arange(W) + .5)[None] / W; r = np.random.default_rng(2); fleck = r.normal(size=(W, W)).astype(np.float32); warp_ = blur(fleck, 1) * .6 + np.repeat(r.normal(size=(1, W)), W, 0) * .10 + np.repeat(r.normal(size=(W, 1)), W, 1) * .12
    c = np.ones((W, W, 3), np.float32) * rgb(.385, .395, .405) * (1 + .11 * warp_ + .07 * fbm(P * 26, 4))[..., None]; inside = step(.030, .022, y); c = c * (1 + .10 * step(.02, .05, y) * step(.078, .07, y))[..., None]
    h = .00008 * warp_ + .00045 * fbm(P * np.array([70, 70, 70]) + 4, 3) * .6; dash = (np.sin(x * 2 * np.pi * 96) > -.35).astype(np.float32)
    for row in (.0415, .0660): s = bump(y - row, .0005) * dash; h = h - .0005 * bump(y - row, .0016) + .0005 * s; c = mix(c, c * 1.35, s * .8); c = c * (1 - .18 * bump(y - row, .002))[..., None]
    dirt = step(.05, .6, fbm(P * 13 + 80, 5) + .35 * bump(y - .036, .01) + .1); c = mix(c, c * rgb(.62, .55, .46), dirt * .6); damp = step(.1, .35, fbm(P * 8 + 200, 4)); c = c * (1 - .16 * damp)[..., None]; c = c * (1 - .55 * inside)[..., None]
    n = slopes(h.astype(np.float32), (.30 / W, long / W)); rough = .90 - .10 * damp; edge = step(.0785, .0835, y) * step(.092, .0845, y); ao = 1 - .5 * edge - .45 * inside; return c, n, np.stack([ao, rough, 0 * rough], -1)


def ring(co, W, B):
    """A plain gold band on the ring finger."""
    p, q, R = B['ring', 0]; d = (co - p) @ R; near = (np.abs(d[:, 1] - .024) < .005) & (W['ring', 0] > .5); d = d[near]; c = d.mean(0); a, b = np.ptp(d[:, 0]) / 2, np.ptp(d[:, 2]) / 2; c[0], c[2] = (d[:, 0].min() + d[:, 0].max()) / 2, (d[:, 2].min() + d[:, 2].max()) / 2
    prof = [(-.0024, .0000), (-.0025, .0010), (-.0018, .00165), (0, .0019), (.0018, .00165), (.0025, .0010), (.0024, .0000)]; T = np.linspace(0, 1, 41) * 2 * np.pi; P = np.stack([[np.stack([(a + o) * np.cos(t), s, (b + o) * np.sin(t)]) for t in T] for s, o in prof]); P[:, -1] = P[:, 0]; P += c; return (P @ R.T + p).reshape(-1, 3), grid(len(prof), len(T))[:, ::-1]


def watch(limb):
    """A cheap digital watch: strap, case, and a face whose own picture the game draws."""
    at = .032; m = 65; prof = [(-.0088, .0004), (-.0090, .0026), (-.0078, .0033), (0, .0035), (.0078, .0033), (.0090, .0026), (.0088, .0004)]; T, A = np.meshgrid(np.linspace(0, 1, m), [at + a for a, _ in prof]); O = np.array([o for _, o in prof])[:, None] * np.ones_like(T); strap = limb.at(A, T, O); strap[:, -1] = strap[:, 0]; S = (strap.reshape(-1, 3), grid(len(prof), m))
    i = int(at / limb.long * 399); C = limb.at(np.array(at), np.array(0.), np.array(.0)); X, Y, D = limb.X[i], limb.Y[i], limb.D[i]; k = 48; a = np.arange(k + 1) / k * 2 * np.pi; sq = lambda w, l, n: np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / n) * w, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / n) * l], 1)
    rows = [(.0150, .0165, -.0035), (.0165, .0182, .0008), (.0165, .0182, .0046), (.0158, .0174, .0060), (.0148, .0163, .0064), (.0146, .0161, .0062)]; pts = np.stack([C + sq(w, l, 7)[:, :1] * Y + sq(w, l, 7)[:, 1:] * D + X * z for w, l, z in rows]); pts[:, -1] = pts[:, 0]; case = (pts.reshape(-1, 3), grid(len(rows), k + 1))
    w, l, z = .0146, .0161, .0062; q = sq(w, l, 7)[:-1]; face = np.concatenate([[C + X * z], C + q[:, :1] * Y + q[:, 1:] * D + X * z]); fuv = np.concatenate([[[.5, .5]], .5 + q / [2 * w, 2 * l]]); ft = np.array([[0, 1 + j, 1 + (j + 1) % k] for j in range(k)]); return S, case, (face, ft, fuv)


def tube(d, ys, n, r=.006):
    """Something wound tightly round points d (y along it): a smooth line from its middle and a radius all round, bridging the hollows as cloth does."""
    from scipy.ndimage import gaussian_filter1d as g, maximum_filter1d as most; ang = np.arange(n) / n * 2 * np.pi; C, R = np.zeros((len(ys), 2)), np.zeros((len(ys), n))
    for i, y in enumerate(ys):
        q = d[np.abs(d[:, 1] - y) < r][:, [0, 2]]; C[i] = d[:, [0, 2]][(d[:, 1] > .01) & (d[:, 1] < .07)].mean(0) * .5 + (q.min(0) + q.max(0)) / 4; q = q - C[i]; far = (q @ np.stack([np.cos(ang), np.sin(ang)])).max(0) # how far it reaches each way; the tight line round it follows from that
        den = np.cos(ang[None] - ang[:, None]); R[i] = np.where(den > .2, far[None] / np.maximum(den, .2), 9).min(1)
    return C, g(g(most(R, 5, axis=0, mode='nearest'), 2.2, axis=0, mode='nearest'), 1.2, axis=1, mode='wrap')


def wrap(co, W, B, turns=4):
    """Gauze round the left palm, from the wrist to just short of the knuckles. v runs along the hand and u round it, so the game can wind it on turn by turn."""
    p, q, M = B['hand']; d = (co - p) @ M; thumb = W['thumb', 0] + W['thumb', 1] + W['thumb', 2]; long = np.linalg.norm(q - p); fingers = sum(W[f, k] for f in FINGERS if f != 'thumb' for k in range(3)); d = d[(thumb < .55) & (fingers < .6) & (d[:, 1] > -.03) & (d[:, 1] < long * 1.05)]; n, m = 56, 81; ys = np.linspace(-.012, long * .80, n); C, R = tube(d, ys, m - 1); R = np.concatenate([R, R[:, :1]], 1); u = np.linspace(0, 1, m); v = np.linspace(0, 1, n); U, V = np.meshgrid(u, v); a = U * 2 * np.pi
    k = (V * turns - U) % 1; out = .0012 + .0006 * np.minimum(k / .8, (1 - k) / .2) + .0004 * np.sin(V * 41 + 3 * np.sin(a)) * np.sin(a * 2 + V * 9); out[0] = out[-1] = -.0012; r = R + out; P = np.stack([C[:, :1] + r * np.cos(a), np.repeat(ys[:, None], m, 1), C[:, 1:] + r * np.sin(a)], -1); P[:, -1] = P[:, 0]; c = P.reshape(-1, 3) @ M.T + p; tr = grid(n, m); f = np.cross(c[tr[:, 1]] - c[tr[:, 0]], c[tr[:, 2]] - c[tr[:, 0]]); mid = (np.stack([C[:, 0], ys, C[:, 1]], 1) @ M.T + p)[tr[:, 0] // m]
    return c, tr if ((c[tr[:, 0]] - mid) * f).sum() > 0 else tr[:, ::-1], np.stack([U, V], -1).reshape(-1, 2)


def strip(limb, B):
    """A band-aid on the thumb side of the left forearm, lying the way the arm does not bend."""
    n, m = 9, 33; U, V = np.meshgrid(np.linspace(0, 1, m), np.linspace(0, 1, n)); lip = np.minimum(np.minimum(U, 1 - U) * 26, np.minimum(V, 1 - V) * 7).clip(0, 1); side = np.sign(limb.Y[int(.085 / limb.long * 399)] @ (B['index', 0][0] - B['pinky', 0][0])); c = limb.at(.085 + (V - .5) * .019 + (U - .5) * .012, .27 * side % 1 + (U - .5) * .37, -.0002 + .0011 * lip).reshape(-1, 3); tr = grid(n, m); f = np.cross(c[tr[:, 1]] - c[tr[:, 0]], c[tr[:, 2]] - c[tr[:, 0]]); mid = limb.C[int(.085 / limb.long * 399)]
    return c, tr if ((c[tr[:, 0]] - mid) * f).sum() > 0 else tr[:, ::-1], np.stack([U, V], -1).reshape(-1, 2)


def main():
    os.makedirs(OUT, exist_ok=True); h, JM, W = human(); J = rig(); B = frames(J); co = fit(h.co, W, frames(JM), B, lambda k: 1.13); d = J['wrist'] - J['elbow']; t = (co - J['elbow']) @ d / (d @ d); mine = (sum(W.values()) > .5)[h.fv].all(1) & (h.group == 0); limb = Limb(co[np.unique(h.fv[mine])], J, B)
    f = mine & (t[h.fv] > .30).all(1); fv, fu = h.fv[f], h.fu[f]; uv = h.uv * [1, -1] + [0, 1]; lay = layout(uv, fu, uv[fu][:, :, 1].mean(1) > .5); tri, tu = triangles(fv, fu); keys = list(W)
    picture = lambda n, C, N, O: [Image.fromarray(u8(i)).save(f'{OUT}/{n}_{k}.png') for k, i in (('c', C), ('n', N * .5 + .5), ('o', O))]
    if '-m' not in sys.argv: C, N, O, m = skin(co, tri, tu, lay, W, B, Image.open(f'{H.HOME}/skins/textures/middleage_lightskinned_male_diffuse.png').convert('RGB'), uv); picture('skin', spread(C, m), N, O)
    weights = lambda c, w: names({k: w[:, i] for i, k in enumerate(keys)}, c, J); cv, cu, cuv, cc, cw = smooth(fv, fu, lay, co, np.stack([W[k] for k in keys], 1)); T, T2 = triangles(cv, cu); parts = {}
    def put(name, c, tr, u=None, tr2=None, w=None, no=None):
        no = normals(c, tr) if no is None else no; key, idx = np.unique(np.stack([tr.reshape(-1), (tr if tr2 is None else tr2).reshape(-1)], 1), axis=0, return_inverse=True); ws = weights(c, w); b = list(ws); M = np.stack([ws[x] for x in b], 1)[key[:, 0]]; o = np.argsort(-M, 1)[:, :4]; v = np.take_along_axis(M, o, 1); v /= np.maximum(v.sum(1, keepdims=True), 1e-9)
        parts[name] = dict(bones=b, p=c[key[:, 0]].round(6).ravel().tolist(), n=no[key[:, 0]].round(4).ravel().tolist(), u=(np.zeros((len(key), 2)) if u is None else u[key[:, 1]]).round(5).ravel().tolist(), j=o.ravel().tolist(), w=v.round(4).ravel().tolist(), i=idx.ravel().tolist())
    def seam(c, tr): # the first and last column are the same line, so they must share their light
        n = np.zeros_like(c); k = np.round(c * 1e6).astype(int); _, at = np.unique(k, axis=0, return_inverse=True); at = at.ravel(); f_ = np.cross(c[tr[:, 1]] - c[tr[:, 0]], c[tr[:, 2]] - c[tr[:, 0]]); s = np.zeros((at.max() + 1, 3))
        for i in range(3): np.add.at(s, at[tr[:, i]], f_)
        return unit(s[at])
    from scipy.spatial import cKDTree; near = cKDTree(co[np.unique(h.fv[mine])]); src = np.stack([W[k] for k in keys], 1)[np.unique(h.fv[mine])]
    def follow(c): e, i = near.query(c, 12); q = 1 / (e + .004) ** 2; w = (src[i] * q[..., None]).sum(1); w[:, [i for i, k in enumerate(keys) if isinstance(k, tuple)]] = 0; return w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    put('Skin', cc, T, cuv, T2, cw); c, tr, u, long, roll, rows = sleeve(limb); picture('shirt', *cloth(c, tr, u, long)); put('Shirt', c, tr, u / [1, long], None, follow(c), seam(c, tr))
    only = lambda c, k: (lambda w: (w.__setitem__((slice(None), keys.index(k)), 1), w)[1])(np.zeros((len(c), len(keys)))); c, tr = ring(cc, dict(zip(keys, cw.T)), B); put('Ring', c, tr, None, None, only(c, ('ring', 0)), seam(c, tr)); strap, case, face = watch(limb)
    c = np.concatenate([strap[0], case[0]]); tr = np.concatenate([strap[1], case[1] + len(strap[0])]); put('Watch', c, tr, None, None, only(c, 'fore'), seam(c, tr)); put('WatchFace', face[0], face[1], face[2], None, only(face[0], 'fore'))
    c, tr, u = wrap(co, W, B); put('Wrap', c, tr, u, None, only(c, 'hand')); c, tr, u = strip(limb, B); put('Strip', c, tr, u, None, only(c, 'fore'))
    json.dump(parts, open(f'{OUT}/arms.json', 'w')); print({k: len(v['i']) // 3 for k, v in parts.items()})


if __name__ == '__main__': main()
