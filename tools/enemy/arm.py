"""Arlie's right arm on its own, for when it is a hand's width from your eyes: skin at four times the detail, tendons, veins, nails, and a rolled cuff."""
import numpy as np
from scipy.spatial import cKDTree
from human import triangles, normals, smooth, unit, HOME
from skin import raster, noise, fbm, step, mix, blur, spread, slopes
import living
from living import gauss, rgb, glass

FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')


class Hand:
    """Where a point lies on a hand, right unless q is l: which finger, how far along, back or palm."""
    def __init__(self, h, q='r'):
        a, z = h.head_at, h.tail_at; self.wrist = a[f'hand_{q}']; self.elbow = a[f'lowerarm_{q}']; self.shoulder = a[f'upperarm_{q}']; self.dorsal = (-1 if q == 'r' else 1) * unit(np.cross(a[f'index_01_{q}'] - self.wrist, a[f'pinky_01_{q}'] - self.wrist)); self.down = unit(self.wrist - self.elbow); self.knuckle = [a[f'{f}_01_{q}'] for f in FINGERS]; self.a, self.z = a, z
        self.bones = [(f, k, a[f'{f}_0{k}_{q}'], z[f'{f}_0{k}_{q}']) for f in range(5) for k in (1, 2, 3)] if False else [(i, k, a[f'{f}_0{k}_{q}'], z[f'{f}_0{k}_{q}']) for i, f in enumerate(FINGERS) for k in (1, 2, 3)]
        palm = unit(a[f'middle_01_{q}'] - self.wrist); self.back = []
        for i, f in enumerate(FINGERS): # which way each finger's nail faces: across its own bend
            d = unit(z[f'{f}_03_{q}'] - a[f'{f}_01_{q}']); up = self.dorsal if i else unit(self.dorsal * .55 + unit(np.cross(self.dorsal, palm)) * np.sign(np.cross(self.dorsal, palm) @ (a[f'thumb_03_{q}'] - a[f'middle_01_{q}'])) * .85); self.back.append(unit(up - d * (up @ d)))

    def height(self, P, N):
        """Tendons, the wasted hollows between them, knuckles and the veins that stand up on an old hand. Metres."""
        up = step(.15, .65, N @ self.dorsal); H = np.zeros(P.shape[:-1])
        along = (P - self.wrist) @ unit(self.knuckle[2] - self.wrist); reach = step(.012, .035, along)
        for k in self.knuckle[1:]: a = self.wrist + (k - self.wrist) * .05; d = k - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1.0); far = np.linalg.norm(P - (a + d * t[..., None]) - ((P - (a + d * t[..., None])) @ self.dorsal)[..., None] * self.dorsal, axis=-1); H = np.maximum(H, gauss(far, .0021) * .0013 * step(1.05, .9, t) * reach); H = H + .0013 * gauss(np.linalg.norm(P - k - self.dorsal * .010, axis=-1), .0085)
        for a, b in zip(self.knuckle[1:-1], self.knuckle[2:]): m = (a + b) / 2; s = self.wrist + (m - self.wrist) * .42; d = m - s; t = np.clip(((P - s) @ d) / (d @ d), 0, 1); q = P - (s + d * t[..., None]); q = q - (q @ self.dorsal)[..., None] * self.dorsal; H = H - .0021 * gauss(np.linalg.norm(q, axis=-1), .0055)
        return (H + self.vein(P) * .0011 * (1 - .6 * step(.0, .02, ((P - self.knuckle[2]) @ self.down)))) * up

    def vein(self, P):
        q = P * 1.; warp = np.stack([noise(q * 38 + k * 13) for k in range(3)], -1) * .16; side = unit(np.cross(self.down, self.dorsal)); s = np.stack([(P @ side) * 62, (P @ self.down) * 21, 0 * P[..., 0] + 4.4], -1); v = np.abs(noise(s + warp)); return gauss(v, .085) * step(-.45, .1, noise(P * 17 + 60))

    def lines(self, P, N, seed, ridge=1.):
        """Folds of skin over the joints, deep on the back, single on the palm side. Returns height and how deep in shadow."""
        H = np.zeros(P.shape[:-1]); dark = np.zeros_like(H); nail = np.zeros_like(H); rim = np.zeros_like(H); along = np.zeros_like(H); best = np.full(H.shape, 9.)
        for i, k, a, z in self.bones:
            d = z - a; L = np.linalg.norm(d); d = d / L; t = (P - a) @ d; own = np.linalg.norm(P - a - np.clip(t, 0, L)[..., None] * d, axis=-1); near = step(.0155, .012, own); up = N @ self.back[i]
            if k > 1: # the joint at this bone's head
                back = step(.0, .55, up); w = noise(P * 260 + i * 7) * .0009 + noise(P * 90 + i) * .0011; s = t + w; rows = np.abs(((s + .5) / .0021) % 1 - .5); e = gauss(t, .0062 if k == 2 else .0040); cut = gauss(rows, .13) * e * back * near * (.5 + .5 * step(-.3, .3, noise(P * 120 + 9))); H -= cut * .00042; dark = np.maximum(dark, cut); H += .0006 * gauss(t, .0075) * back * near
                p = step(-.0, -.5, up) * near * np.maximum(gauss(t + w * .5, .0006), .7 * gauss(t - .003 + w * .5, .0005) * (k == 2)); H -= p * .00055; dark = np.maximum(dark, p)
            if k == 3:
                side = unit(np.cross(d, self.back[i])); x = (P - a) @ side; w = .0082 if i == 0 else .0066 if i < 4 else .0054; base, tip = L * (.40 if i else .38), L * 1.04; u = (t - base) / (tip - base); edge = np.maximum(np.abs(x) / w, np.abs(u * 2 - 1) ** 1.0) ; r = np.abs(x / w) ** 2.6 + np.abs(np.clip(1 - u * 2.0, 0, 9)) ** 2.4; on = step(1.06, .96, r) * (u > -.1) * step(.25, .5, up) * near; nail = np.maximum(nail, on); rim = np.maximum(rim, gauss(r - 1.05, .10) * step(.1, .4, up) * near * (u > -.2) * (u < .95)); along = np.where(on > .1, u, along)
                H += on * (.00035 + .00010 * ridge * np.sin(x * 2 * np.pi / .0013 + 2 * noise(P * 200))) - rim * .0004
        return H, dark, nail, rim, along


def islands(uv, t2, co, t, size):
    """Gives every separate patch of the skin sheet its own share of a square texture, turned upright and sized by the skin it covers."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n = len(uv); a = np.concatenate([t2[:, 0], t2[:, 1]]); b = np.concatenate([t2[:, 1], t2[:, 2]]); part = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (n, n)), False)[1]; mine = part[t2[:, 0]]; boxes = []
    for q in np.unique(mine):
        on = mine == q; e = co[t[on]]; a3 = np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1).sum(); use = np.unique(t2[on]); f = uv[use]; c = f.mean(0); _, _, v = np.linalg.svd(f - c, full_matrices=False); g = (f - c) @ v.T; k = uv[t2[on]]; a2 = np.abs((k[:, 1, 0] - k[:, 0, 0]) * (k[:, 2, 1] - k[:, 0, 1]) - (k[:, 1, 1] - k[:, 0, 1]) * (k[:, 2, 0] - k[:, 0, 0])).sum(); g = (g - g.min(0)) * np.sqrt(a3 / a2); 
        if np.linalg.det(v) < 0: g[:, 1] = g[:, 1].max() - g[:, 1]
        boxes.append((use, g, *g.max(0)))
    boxes.sort(key=lambda b: -b[3]); lo, hi = .05, 3.
    def lay(width): # shelves
        x = y = row = 0; at = []
        for _, _, w_, h_ in boxes:
            if x + w_ > width and x: y += row; x = row = 0
            at.append((x, y)); x += w_ + width * .006; row = max(row, h_ + width * .006)
        return at, y + row
    for _ in range(40): mid = (lo + hi) / 2; ok = max(b[2] for b in boxes) <= mid and lay(mid)[1] <= mid; lo, hi = (lo, mid) if ok else (mid, hi)
    out = np.zeros_like(uv); print('patches', [(round(b[2], 3), round(b[3], 3)) for b in boxes], 'sheet', round(hi, 3), 'm')
    for (use, g, *_), (x, y) in zip(boxes, lay(hi)[0]): out[use] = (g + [x, y]) / hi * .994 + .003
    return out, hi


def build(h, look, g, put, material, u8, photo):
    """The arm from the middle of the upper arm down, skinned to the same bones as the rest of him."""
    names = h.names; H = Hand(h); arm = [i for i, n in enumerate(names) if n.endswith('_r') and n.split('_')[0] in ('upperarm', 'lowerarm', 'hand', *FINGERS)]; body = np.where(h.group == 0)[0]; fv, fu = h.fv[body], h.fu[body]; top = (h.co - H.shoulder) @ unit(H.elbow - H.shoulder) / np.linalg.norm(H.elbow - H.shoulder); own = (h.weights[:, arm].sum(1) > .6) & (top > .45) & (h.co[:, 0] < 0); keep = own[fv].all(1); fv, fu = fv[keep], fu[keep]
    uv = h.uv * [1, -1] + [0, 1]; co, w = h.co, h.weights
    for _ in range(2): fv, fu, uv, co, w = smooth(fv, fu, uv, co, w)
    t, t2 = triangles(fv, fu); used, t = np.unique(t, return_inverse=True); t = t.reshape(-1, 3); co, w = co[used], np.clip(w[used], 0, None); no = normals(co, t); shape = H.height(co, no); co = co + no * shape[:, None]; no = normals(co, t); whole = (co, w); shown = ((co - H.elbow) @ H.down)[t].min(1) > .035; t, t2 = t[shown], t2[shown]
    size = (2048, 2048); to, wide = islands(uv, t2, co, t, size); (P, N, O), m = raster(to, t2, size, [co[t], no[t], uv[t2]]); per = (wide / 2048,) * 2; print('covered', m.mean(), 'one texel is', per[0] * 1000, 'mm', len(t), 'triangles')
    from scipy.ndimage import map_coordinates; full = photo(f"{HOME}/skins/textures/{look['skin']}.png", (4096, 4096)); sheet = np.stack([map_coordinates(full[..., k], [O[..., 1] * 4096 - .5, O[..., 0] * 4096 - .5], order=1, mode='nearest') for k in range(3)], -1)
    seed = look['seed']; Q = P + seed; N = unit(N); up = N @ H.dorsal; back = step(-.1, .45, up); hand = step(-.02, .02, (P - H.wrist) @ H.down); g_ = sheet @ rgb(.3, .59, .11); fine = np.clip(g_ - blur(g_, 6), -.06, .06); warp = np.stack([fbm(Q * 9 + k * 31, 3) for k in range(3)], -1)
    tone = rgb(*look.get('tone', (.645, .56, .455))); c = np.zeros((*g_.shape, 3), np.float32) + tone; c = c * (1 + .9 * fine)[..., None]
    c = mix(c, c * rgb(1.10, .80, .72), step(-.1, .45, fbm(Q * 16 + warp, 4)) * .55); c = mix(c, c * rgb(1.10, .74, .66), (1 - back) * hand * .22); c = mix(c, c * rgb(.97, 1.0, .92) + .02, step(0, .5, fbm(Q * 11 + 60, 4)) * .5)
    v = H.vein(P) * back; c = mix(c, c * rgb(.60, .68, .78), blur(v.astype(np.float32), 5) * .62)
    # blood under skin like paper: the purple patches old people carry on the backs of their arms
    f = fbm(Q * 17 + warp * .7 + 130, 5); pur = step(.20, .30, f) * back; c = mix(c, c * rgb(.60, .30, .36), pur * (.50 + .3 * fbm(Q * 60, 3))); c = mix(c, c * rgb(.86, .66, .42), step(.10, .20, f) * (1 - pur) * back * .5)
    sp = living.spots(P, int(seed) + 3, 900, .0007, .0045); c = mix(c, c * rgb(.56, .40, .28), sp * (.25 + .75 * back) * .62); fleck = living.spots(P, int(seed) + 5, 1500, .0003, .0010); c = mix(c, c * rgb(.60, .44, .33), fleck * back * .5)
    hh, fold, nail, rim, along = H.lines(P, N, seed); c = mix(c, c * rgb(.62, .42, .36), np.clip(fold, 0, 1) * .55); knuck = sum(gauss(np.linalg.norm(P - k - H.dorsal * .010, axis=-1), .011) for k in H.knuckle[1:]); c = mix(c, c * rgb(1.12, .70, .62), knuck * back * .5)
    # skin like crepe: a net of fine lines that runs round the arm and loosens over the hand
    side = unit(np.cross(H.down, H.dorsal)); S = np.stack([(P @ side), (P @ H.down), P @ H.dorsal], -1); net = np.abs(noise(S * np.array([330, 900, 330]) + warp * 5)) * .6 + np.abs(noise(S * np.array([800, 420, 800]) + warp * 5 + 9)) * .5 + np.abs(noise(S * np.array([140, 420, 140]) + warp * 4 + 30)) * 1.1; crepe = net * .00011 * (.45 + .55 * back); sag = np.abs(noise(S * np.array([28, 120, 28]) + warp * 2.4)) ** .8 * .00055 * back * (1 - .5 * hand)
    c = c * (.86 + .20 * np.clip(net / 1.1, 0, 1))[..., None]
    r = np.random.default_rng(5); on = P[m]; scr = np.zeros_like(g_) # he scratches: it burns
    for k in range(16):
        a = on[r.integers(len(on))]; d = unit(H.down * r.uniform(.5, 1) + side * r.normal() * .7); n = unit(np.cross(d, H.dorsal)); L = r.uniform(.010, .026); q = P - a; al = (q @ d) / L; ac = (q @ n) + .0007 * noise(q * 90 + k); row = np.abs((ac / .0048 + 100.5) % 1 - .5) * .0048; scr = np.maximum(scr, (np.linalg.norm(q, axis=-1) < L * 1.4) * (np.abs(ac) < .0098) * step(1., .5, np.abs(al)) * gauss(row, .00032) * r.uniform(.4, 1) * back)
    c = mix(c, c * rgb(1.0, .60, .54), blur(scr.astype(np.float32), 5) * .9); c = mix(c, rgb(.26, .07, .05), scr * step(-.25, .3, noise(Q * 190)) * .85)
    # ergot: dry black ends, with a red line where the living part stops
    t_ = np.full(g_.shape, -9., np.float32)
    for i, k, a, z in H.bones:
        if k == 3: d = z - a; u = ((P - a) @ d) / (d @ d); far = np.linalg.norm(P - (a + d * np.clip(u, 0, 1.2)[..., None]), axis=-1); t_ = np.where(far < .0145, np.maximum(t_, u), t_)
    u = t_ + .30 * noise(Q * 105) + .10 * noise(Q * 320); dead = step(-.12, .34, u); edge = gauss(u + .16, .16) * (t_ > -5); c = mix(c, c * rgb(.92, .46, .42), edge * .75); c = mix(c, c * rgb(.42, .32, .34), step(-.35, .15, u) * .8); c = mix(c, rgb(.050, .040, .037) * (1 + .9 * fbm(Q * 330, 3)[..., None]), dead * .96); crack = np.abs(noise(Q * np.array([260, 260, 260]) + warp * 5)); hh = hh - gauss(crack, .05) * dead * .00030; c = mix(c, rgb(.20, .055, .04), gauss(crack, .035) * dead * .5)
    horn = mix(rgb(.30, .235, .135), rgb(.105, .080, .055), np.clip(step(.35, .95, along) * .7 + .5 * step(-.2, .5, noise(Q * 180)), 0, 1)); horn = horn * (1 + .10 * np.sin((P @ side) * 2 * np.pi / .0013 + 3 * noise(Q * 160)))[..., None]; c = mix(c, horn, nail); c = mix(c, rgb(.030, .024, .020), np.clip(rim * .75 + nail * step(.86, .97, along), 0, 1) * .9)
    grime = step(.10, .6, fbm(Q * 15 + 200, 5) + .55 * fold + .25 * hand); c = mix(c, c * rgb(.50, .41, .31), grime * .55); c = mix(c, c * .62, gauss(np.abs(noise(S * np.array([330, 900, 330]) + warp * 5)), .06) * .30 * hand); c = c * (1 + .08 * fbm(Q * 170, 3))[..., None]
    hh = hh + crepe + sag + blur(v.astype(np.float32), 4) * .00012 + sp * .00005 - scr * .00016 + fbm(Q * 90, 3) * .00016 + fine * .0010
    rough = .56 + .06 * noise(Q * 500) + .12 * grime - .10 * pur - .05 * (1 - back) * hand; rough = mix(rough, .74, dead); rough = mix(rough, .36 + .10 * noise(Q * 300), nail); cav = np.clip(1 + (blur(hh, 4) - blur(hh, 18)) * 700, .45, 1) * (1 - .35 * np.clip(fold, 0, 1)) * (1 - .5 * rim)
    n = slopes(np.where(m, hh, 0), per); n[~m] = (0, 0, 1); orm = np.stack([cav, np.clip(rough, .2, .95), 0 * cav], -1); put('Skin', g.material('Male_Body', u8(spread(c.astype(np.float32), m, 12)), u8(n * .5 + .5), u8(spread(orm.astype(np.float32), m, 12))), co, no, to, w, t, t2)
    # white hairs
    r = np.random.default_rng(8); mid = co[t].mean(1); mn = no[t].mean(1); area = np.linalg.norm(np.cross(co[t[:, 1]] - co[t[:, 0]], co[t[:, 2]] - co[t[:, 0]]), axis=1); far = (mid - H.wrist) @ H.down; p = area * step(-.1, .5, mn @ H.dorsal) * (step(.075, -.03, far) * .9 + .1 * (far < .07)) * step(-.5, .3, noise(mid * 50)); k = t[r.choice(len(t), 620, p=p / p.sum())]; root = (co[k] * r.dirichlet((1, 1, 1), len(k))[..., None]).sum(1); a = living.strands(co, t, no, root, np.repeat((H.down * .8 + side * .6)[None], len(root), 0), r.uniform(.006, .017, len(root)), r.uniform(.00005, .00009, len(root)), 3, 8, lift=.35, sag=.25, clump=.5, gap=.0006); put('Hairs', g.material('Hairs', u8(np.zeros((8, 8, 3)) + [.74, .70, .62]), None, u8(np.zeros((8, 8, 3)) + [1, .42, 0]), doubleSided=True), a[0], a[1], a[2], w[a[4]], a[3], a[3])
    cuff(h, H, *whole, look, put, material, r)


def hands(h, look, g, put, u8, photo, co, no, uv, w, t, t2):
    """Both hands on a sheet of their own, for people who touch you. Everything given is the finished body; t, t2: the triangles of the hands."""
    size = (2048, 2048); to, wide = islands(uv, t2, co, t, size); (P, N, O), m = raster(to, t2, size, [co[t], no[t], uv[t2]]); per = (wide / 2048,) * 2; N = unit(N); left = P[..., 0] > 0
    from scipy.ndimage import map_coordinates; full = photo(f"{HOME}/skins/textures/{look['skin']}.png", (4096, 4096)); g_ = np.stack([map_coordinates(full[..., k], [O[..., 1] * 4096 - .5, O[..., 0] * 4096 - .5], order=1, mode='nearest') for k in range(3)], -1) @ rgb(.3, .59, .11); fine = np.clip(g_ - blur(g_, 6), -.06, .06)
    parts = []
    for q in 'lr': H = Hand(h, q); up = N @ H.dorsal; tall = H.height(P, N); a = H.lines(P, N, look['seed'], .3); knuck = sum(gauss(np.linalg.norm(P - k - H.dorsal * .010, axis=-1), .009) for k in H.knuckle[1:]); joints = sum(gauss(np.linalg.norm(P - H.a[f'{f}_02_{q}'] - H.back[i] * .007, axis=-1), .006) for i, f in enumerate(FINGERS)); tips = sum(gauss(np.linalg.norm(P - H.z[f'{f}_03_{q}'] + H.back[i] * .004, axis=-1), .009) for i, f in enumerate(FINGERS)); vein = H.vein(P) * step(-.1, .45, up); parts.append((up, tall, *a, knuck, joints, tips, vein, (P - H.wrist) @ H.down, P @ unit(np.cross(H.down, H.dorsal)), P @ H.down, P @ H.dorsal))
    up, tall, hh, fold, nail, rim, along, knuck, joints, tips, vein, past, sx, sy, sz = (np.where(left, a, b) for a, b in zip(*parts)); back = step(-.1, .45, up); hand = step(-.02, .03, past)
    young = .38 if look.get('well') else 1.; hh = np.where(nail > .1, hh, hh * young); fold = fold * young; tall = tall * young; Q = P + look['seed']; warp = np.stack([fbm(Q * 9 + k * 31, 3) for k in range(3)], -1); S = np.stack([sx, sy, sz], -1); c = np.zeros((*g_.shape, 3), np.float32) + rgb(*look['tone']); c = c * (1 + .9 * fine)[..., None]
    c = mix(c, c * rgb(1.08, .78, .70), step(-.1, .45, fbm(Q * 16 + warp, 4)) * .5); c = mix(c, c * rgb(1.10, .74, .66), (1 - back) * hand * .3); c = mix(c, c * rgb(1.08, .66, .58), np.clip(knuck + joints + .6 * tips, 0, 1) * .55); c = mix(c, c * rgb(.66, .72, .80), blur(vein.astype(np.float32), 5) * .4)
    net = np.abs(noise(S * np.array([330, 900, 330]) + warp * 5)) * .6 + np.abs(noise(S * np.array([800, 420, 800]) + warp * 5 + 9)) * .5 + np.abs(noise(S * np.array([140, 420, 140]) + warp * 4 + 30)) * 1.1; pit = np.clip(1 - net / .55, 0, 1); c = c * (1 - .16 * young + .22 * young * np.clip(net / 1.1, 0, 1))[..., None]; c = mix(c, c * rgb(.62, .42, .36), np.clip(fold, 0, 1) * .5)
    r = np.random.default_rng(int(look['seed'])); on = P[m]; cut = np.zeros_like(g_) # small cuts, healed blue where coal got in
    for k in range(26): a = on[r.integers(len(on))]; d = unit(r.normal(size=3)); n = unit(np.cross(d, r.normal(size=3))); L = r.uniform(.003, .012); q = P - a; near = np.linalg.norm(q, axis=-1) < L * 1.2; cut = np.maximum(cut, near * gauss((q @ n) + .0006 * noise(q * 160), .00035) * step(1., .5, np.abs(q @ d) / L))
    if look.get('coal'): # solid at the wrist, worn off wherever the hand works, and never out of the lines
        rub = np.clip(.75 * knuck + .7 * joints + .8 * tips + .38 * (1 - back) + .30 * fbm(Q * 34 + warp, 4) + .35 * noise(S * np.array([60, 14, 60]) + 5) - .05, 0, 1) * hand; coal = np.clip(.93 - .62 * rub + .55 * pit * (1 - .4 * rub) + .9 * fold, 0, .97); c = mix(c, rgb(.062, .056, .053) * (1 + .5 * fbm(Q * 200, 3))[..., None] + c * .06, coal); c = mix(c, rgb(.12, .13, .17), cut * .7)
    else: coal = step(.10, .6, fbm(Q * 15 + 200, 5) + .55 * fold + look.get('dirt', 0)) * .5; c = mix(c, c * rgb(.50, .41, .31), coal); c = mix(c, rgb(.30, .10, .07), cut * .6)
    if look.get('glass'): # dragged out over a broken window: the backs of the wrists and forearms took it
        marks = []
        for side in (left, ~left):
            ok = P[m & side & (up > .55) & (past < .035)]; down = unit(P[m & side & (past > .06)].mean(0) - ok.mean(0)); marks += [(ok[r.integers(len(ok))], down + .55 * r.normal(size=3), r.uniform(.007, .019)) for _ in range(5)]
        c, dry = glass(c, P, marks); hh = hh + dry * .00012
    horn = rgb(*((.70, .50, .43) if look.get('well') else (.34, .27, .20))) * (1 + .04 * np.sin(sx * 2 * np.pi / .0013 + 3 * noise(Q * 160)))[..., None] * (1 - (.12 if look.get('well') else .5) * step(-.3, .4, noise(Q * 170)))[..., None]; c = mix(c, horn, nail); c = mix(c, rgb(.018, .016, .015), np.clip(rim + nail * step(.80, .95, along), 0, 1) * (.35 if look.get('well') else .95))
    hh = hh + tall * .55 + net * .00013 * young + fine * .0010 + blur(vein.astype(np.float32), 4) * .00012 + fbm(Q * 90, 3) * .00016 - cut * .00018; rough = .66 + .06 * noise(Q * 500) + .16 * coal - .10 * np.clip(knuck + joints + tips, 0, 1); rough = mix(rough, .42, nail); cav = np.clip(1 + (blur(hh, 4) - blur(hh, 18)) * 700, .4, 1) * (1 - .35 * np.clip(fold, 0, 1)) * (1 - .5 * rim)
    n = slopes(np.where(m, hh, 0), per); n[~m] = (0, 0, 1); orm = np.stack([cav, np.clip(rough, .3, .97), 0 * cav], -1); put('Hands', g.material('Hands', u8(spread(c.astype(np.float32), m, 12)), u8(n * .5 + .5), u8(spread(orm.astype(np.float32), m, 12))), co, no, to, w, t, t2)


def cuff(h, H, co, w, look, put, material, r):
    """The sleeve, and his cuff turned back three times just under the elbow."""
    names = h.names; A = H.shoulder + (H.elbow - H.shoulder) * .40; L1, L2 = np.linalg.norm(H.elbow - A), .062; total = L1 + L2; stops = np.linspace(0, total, 44); rings = 72; ang = np.linspace(0, 2 * np.pi, rings, endpoint=False); d1, d2 = unit(H.elbow - A), H.down; ref = unit(H.dorsal - d1 * (H.dorsal @ d1)); tree = cKDTree(co)
    def frame(s): k = step(L1 - .05, L1 + .05, s); d = unit(d1 * (1 - k) + d2 * k); c = A + d1 * min(s, L1) + d2 * max(s - L1, 0); x = unit(ref - d * (ref @ d)); return c, d, x, np.cross(d, x)
    def skin(s): # how far out the arm is, all round
        c, d, x, y = frame(s); q = co - c; on = np.abs(q @ d) < .009; a = np.arctan2(q[on] @ y, q[on] @ x); f = np.hypot(q[on] @ x, q[on] @ y); k = np.exp(-(((ang[:, None] - a[None] + np.pi) % (2 * np.pi) - np.pi) / .22) ** 2); return (k * f).sum(1) / k.sum(1)
    P, U = [], []; base = np.array([skin(max(s, .012)) for s in stops]); base = (np.roll(base, 1, 1) + base + np.roll(base, -1, 1)) / 3
    for s, f in zip(stops, base): c, d, x, y = frame(s); q0 = c + np.outer(np.cos(ang), x) + np.outer(np.sin(ang), y); ruck = .0045 * np.abs(noise(q0 * [3, 3, 3] + [0, s * 34, 0])) + .004 * np.abs(noise(np.stack([np.cos(ang) * 1.2, np.sin(ang) * 1.2, 0 * ang + s * 55], 1))); out = f + .0055 + ruck - .009 * step(.045, .0, s); P.append(c + (np.outer(np.cos(ang), x) + np.outer(np.sin(ang), y)) * out[:, None]); U.append(np.full(rings, s))
    # the roll: out over itself, in three soft steps, each a little further back
    end = total; prof = [(-.004, .0070), (.004, .0072), (.012, .0088), (.014, .0112), (.010, .0136), (.002, .0142), (-.008, .0140), (-.018, .0142), (-.026, .0134), (-.0275, .0118), (-.0262, .0138), (-.022, .0166), (-.012, .0176), (-.002, .0172), (.008, .0166), (.0135, .0146), (.0145, .0120), (.013, .0085), (.008, .0052), (.0, .0038), (-.012, .0034)]
    prof = np.array(prof); u = np.linspace(0, len(prof) - 1, 60); prof = np.stack([np.interp(u, np.arange(len(prof)), prof[:, k]) for k in (0, 1)], 1)
    for _ in range(2): prof[1:-1] = prof[1:-1] * .5 + (prof[2:] + prof[:-2]) * .25
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; roll = []
    for (o, up), v in zip(prof, run): s = end + o * 1.35; lean = .0035 * np.sin(ang + .8) + .002 * noise(np.stack([np.cos(ang) * 1.5, np.sin(ang) * 1.5, 0 * ang + v * 25], 1)); c, d, x, y = frame(s); f = skin(s) + up * 1.05 + .0011 * noise(np.stack([np.cos(ang) * 3, np.sin(ang) * 3, 0 * ang + v * 60], 1)) * (up > .005); roll.append(c + d * lean[:, None] + (np.outer(np.cos(ang), x) + np.outer(np.sin(ang), y)) * f[:, None])
    for name, rows, v in (('Sleeve', P, stops), ('Cuff', roll, run)):
        n = len(rows); p = np.array(rows); p = np.concatenate([p, p[:, :1]], 1).reshape(-1, 3); W = rings + 1; i = (np.arange(n - 1)[:, None] * W + np.arange(rings)).ravel(); t = np.concatenate([np.stack([i, i + W, i + 1], 1), np.stack([i + 1, i + W, i + W + 1], 1)]); round_ = np.tile(np.linspace(0, 1, W), n); uvs = np.stack([round_, np.repeat(v / v[-1], W)], 1); no = normals(p, t); e = np.arange(n) * W; no[e] = no[e + rings] = unit(no[e] + no[e + rings])
        c0 = p.reshape(n, W, 3).mean(1); 
        if (no.reshape(n, W, 3)[2] * (p.reshape(n, W, 3)[2] - c0[2])).sum() < 0: t = t[:, ::-1]; no = -no
        size = (1024, 512); X, Y = np.meshgrid((np.arange(1024) + .5) / 1024, (np.arange(512) + .5) / 512); girth = .30; V = Y * v[-1] + (0 if name == 'Sleeve' else .31); T = .0520; q = np.stack([np.cos(X * 2 * np.pi) * .05, np.sin(X * 2 * np.pi) * .05, V], -1); a, b = X * round(girth / T) * T, V; wob = .0010 * noise(q * 40); band = lambda x, lo, hi: (lambda k: step(lo - .02, lo, k) * step(hi + .02, hi, k))(((x + wob) / T) % 1); c = np.zeros((512, 1024, 3), np.float32) + rgb(.60, .435, .155)
        for x in (a, b): c = mix(c, rgb(.27, .17, .075), band(x, .10, .34) * .52); c = mix(c, rgb(.78, .69, .47), band(x, .66, .71) * .55); c = mix(c, rgb(.27, .17, .075), band(x, .80, .83) * .5)
        thread = np.sin(2 * np.pi * a / .0013) * np.sin(2 * np.pi * b / .0013); c = c * (.92 + .12 * thread)[..., None] * (1 + .14 * fbm(q * 26, 4))[..., None] * 1.12; damp = fbm(q * 14 + 5, 5); c = mix(c, c * rgb(.46, .38, .28), step(.0, .45, damp) * .5); hh = thread * .00006 + fbm(q * 45, 4) * .0014 + np.abs(noise(q * np.array([22, 22, 60]))) * .0016
        if look.get('shirt') == 'good': # the cloth of his real shirt
            import worn; from scipy.ndimage import map_coordinates; f_, h_ = worn.flannel(); at_ = [(b / .115 % 1) * 1023, (X * round(girth / .0575) * .5 % 1) * 1023]; c = np.stack([map_coordinates(f_[..., k], at_, order=1) for k in range(3)], -1) * (1 + .10 * fbm(q * 26, 4))[..., None]; c = mix(c, c * rgb(.46, .38, .28), step(.0, .45, damp) * .3); hh = hh - thread * .00006 + map_coordinates(h_, at_, order=1)
        if name == 'Cuff':
            for s in (.0, .5): # stitching near the hem, and the line of dirt on every fold
                pass
            hem = v[-1] * 0; fray = gauss(Y - .335, .010); c = mix(c, rgb(.30, .20, .10), fray * .5); st_ = gauss(np.abs(Y - .30), .0035) * (np.sin(a * 2 * np.pi / .0026) > -.2); c = mix(c, rgb(.80, .70, .46), st_ * .7); hh = hh - gauss(np.abs(Y - .30), .006) * .0004 + st_ * .0003
        near, k = tree.query(p, 6); kk = 1 / (near + .004) ** 2; kk /= kk.sum(1, keepdims=True); W4 = (w[k] * kk[..., None]).sum(1); W4[:, [i for i, m_ in enumerate(names) if m_.split('_')[0] in FINGERS]] = 0
        put(name, material(name, c, hh, .92, (girth / 1024, v[-1] / 512)), p, no, uvs, W4, t, t)
