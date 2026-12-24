"""How they move. The walks, blows and falls are Quaternius's (CC0), laid on our own bones and then bent out of shape; the crawling is made here."""
import glob, json, os, struct
import numpy as np
from human import bones, unit

FPS = 30
X, Y, Z = np.eye(3)


def quat(m):
    """Rotation matrices to x y z w."""
    m = np.asarray(m, float); t = np.stack([1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2], 1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]], -1); k = t.argmax(-1); a, b, c = m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1]; d, e, f = m[..., 0, 1] + m[..., 1, 0], m[..., 0, 2] + m[..., 2, 0], m[..., 1, 2] + m[..., 2, 1]
    q = np.stack([np.stack([t[..., 0], d, e, a], -1), np.stack([d, t[..., 1], f, b], -1), np.stack([e, f, t[..., 2], c], -1), np.stack([a, b, c, t[..., 3]], -1)], -2); q = np.take_along_axis(q, k[..., None, None], -2)[..., 0, :]; return q / np.linalg.norm(q, axis=-1, keepdims=True)


def matrix(q):
    x, y, z, w = np.moveaxis(np.asarray(q, float), -1, 0); return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def turn(axis, deg):
    """Rotation about an axis, for one angle or a row of them."""
    a = np.radians(np.asarray(deg, float)) / 2; return matrix(np.concatenate([np.sin(a)[..., None] * np.asarray(axis, float), np.cos(a)[..., None]], -1))


def slerp(a, b, k):
    a, b = quat(a), quat(b); b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); q = a * (1 - k) + b * k; return matrix(q / np.linalg.norm(q, axis=-1, keepdims=True))


def between(a, b):
    """The shortest turn from one direction to another."""
    a, b = unit(a), unit(b); q = np.append(np.cross(a, b), 1 + a @ b); return matrix(q / np.linalg.norm(q))


OLD = {'hips': 'pelvis', 'spine.001': 'spine_01', 'spine.002': 'spine_02', 'spine.003': 'spine_03', 'neck': 'neck_01', 'head': 'head', 'shoulder': 'clavicle', 'upper_arm': 'upperarm', 'forearm': 'lowerarm', 'thigh': 'thigh', 'shin': 'calf', 'foot': 'foot', 'toe': 'ball', 'hand': 'hand'}


def plain(n):
    """Both libraries' bone names, as ours."""
    if not n.startswith('DEF-'): return n.lower()
    n = n[4:]; s = ''
    if n[-2:] in ('.L', '.R'): s = '_' + n[-1].lower(); n = n[:-2]
    n = n.replace('f_', ''); return (OLD[n] if n in OLD else n.replace('.', '_')) + s


class Library:
    def __init__(self, file):
        b = open(file, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; self.j = json.loads(b[20:20 + n]); self.b = b[28 + n:]; J = self.j; self.par = {c: i for i, k in enumerate(J['nodes']) for c in k.get('children', [])}; self.bone = {plain(J['nodes'][i]['name']): i for i in J['skins'][0]['joints']}
        self.order = []; seen = lambda i: ([] if i not in self.par else seen(self.par[i])) + [i]
        for i in J['skins'][0]['joints']: self.order += [k for k in seen(i) if k not in self.order]
        self.clips = {a['name']: a for a in J['animations']}; self.rest_r, self.rest_p = self.pose({}, 1); self.rest_r, self.rest_p = {k: v[0] for k, v in self.rest_r.items()}, {k: v[0] for k, v in self.rest_p.items()}

    def data(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = {5126: '<f4', 5120: 'i1', 5122: '<i2'}[a['componentType']]; d = np.frombuffer(self.b, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c).astype(float); return d / {5126: 1, 5120: 127, 5122: 32767}[a['componentType']]

    def pose(self, ch, n):
        r, p = {}, {}
        for i in self.order:
            k = self.j['nodes'][i]; q = ch.get((i, 'rotation'), np.tile(k.get('rotation', [0, 0, 0, 1]), (n, 1))); t = ch.get((i, 'translation'), np.tile(k.get('translation', [0, 0, 0]), (n, 1))); m = matrix(q); s = self.par.get(i)
            r[i], p[i] = (m, np.asarray(t, float)) if s is None else (r[s] @ m, p[s] + np.einsum('nij,nj->ni', r[s], t))
        return r, p

    def sample(self, name, times):
        a = self.clips[name]; ch = {}
        for c in a['channels']:
            s = a['samplers'][c['sampler']]; t, v = self.data(s['input'])[:, 0], self.data(s['output'])
            if c['target']['path'] == 'scale': continue
            if len(v) == 3 * len(t): v = v[1::3]
            k = np.clip(np.searchsorted(t, times) - 1, 0, max(len(t) - 2, 0)); e = np.minimum(k + 1, len(t) - 1); f = np.clip((times - t[k]) / np.maximum(t[e] - t[k], 1e-6), 0, 1)[:, None]; A, B = v[k], v[e]
            if c['target']['path'] == 'rotation': B = np.where((A * B).sum(1, keepdims=True) < 0, -B, B); q = A * (1 - f) + B * f; ch[c['target']['node'], 'rotation'] = q / np.linalg.norm(q, axis=1, keepdims=True)
            else: ch[c['target']['node'], 'translation'] = A * (1 - f) + B * f
        r, p = self.pose(ch, len(times)); return {n: r[i] for n, i in self.bone.items()}, {n: p[i] for n, i in self.bone.items()}

    def length(self, name): return max(self.data(s['input'])[-1, 0] for s in self.clips[name]['samplers'])


# which bone of theirs each of ours follows, and how far along to the next
FOLLOW = {'spine_01': ('spine_01', 'spine_01', 0), 'spine_02': ('spine_01', 'spine_02', .5), 'spine_03': ('spine_02', 'spine_02', 0), 'spine_04': ('spine_02', 'spine_03', .5), 'spine_05': ('spine_03', 'spine_03', 0), 'neck_01': ('neck_01', 'neck_01', 0), 'neck_02': ('neck_01', 'head', .5), 'head': ('head', 'head', 0)}
NEXT = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'hand': 'middle_01', 'thigh': 'calf', 'calf': 'foot', 'foot': 'ball'}


class Body:
    """The target skeleton: rest turns and joints, and clips held as each bone's turn in the world, frame by frame."""
    def __init__(self, h, R):
        self.R, self.at, self.end = R, h.head_at, h.tail_at; self.par = {n: v[0] for n, v in bones().items()}; self.names = list(self.par); self.off = {n: R[p].T @ (self.at[n] - self.at[p]) for n, p in self.par.items()}; self.legs = np.linalg.norm(self.at['thigh_l'] - self.at['calf_l']) + np.linalg.norm(self.at['calf_l'] - self.at['foot_l']) + self.at['foot_l'][1]

    def borrow(self, lib, name, times):
        r, p = lib.sample(name, times); n = len(times); w = {'root': np.tile(np.eye(3), (n, 1, 1))}; rp = lib.rest_p; rr = lib.rest_r; ids = lib.bone
        for b in self.names:
            a, c, k = FOLLOW.get(b, (b, b, 0))
            if a not in ids: w[b] = None; continue
            d = r[a] @ rr[ids[a]].T; d = d if a == c else slerp(d, r[c] @ rr[ids[c]].T, k); stem = b[:-2]; fix = np.eye(3)
            if stem in NEXT: nx = NEXT[stem] + b[-2:]; fix = between(self.at[nx] - self.at[b], rp[ids[nx]] - rp[ids[b]])
            elif b[-1] in 'lr' and '_0' in b and int(b[-3]) < 3: nx = b[:-3] + str(int(b[-3]) + 1) + b[-2:]; fix = between(self.at[nx] - self.at[b], rp[ids[nx]] - rp[ids[b]])
            elif b[-1] in 'lr' and '_03_' in b: nx = b.replace('_03_', '_02_'); fix = between(self.at[b] - self.at[nx], rp[ids[b]] - rp[ids[nx]])
            w[b] = d @ (fix @ self.R[b])
        for b in self.names:
            if w[b] is None: q = self.par[b]; w[b] = w[q] @ (self.R[q].T @ self.R[b])
        s = self.at['pelvis'][1] / rp[ids['pelvis']][1]; root = p['root'] - rp[ids['root']]; hips = self.at['pelvis'] + (p['pelvis'] - rp[ids['pelvis']] - root * [1, 0, 1]) * s; return Clip(self, w, hips, times, root * s)


class Clip:
    def __init__(self, body, w, hips, times, travel=None): self.b, self.w, self.hips, self.t = body, w, hips.copy(), np.asarray(times, float); self.travel = np.zeros_like(hips) if travel is None else travel

    def bend(self, bone, axis, deg):
        """Turns a bone and all it carries, about an axis of the body (x left, y up, z ahead)."""
        q = turn(axis, np.broadcast_to(deg, self.t.shape)); self.w = dict(self.w); under = {bone}
        for n in self.b.names:
            if n == bone or self.b.par[n] in under: under.add(n); self.w[n] = q @ self.w[n]
        return self

    def joints(self):
        p = {'root': np.zeros_like(self.hips)}
        for n in self.b.names: p[n] = self.hips if n == 'pelvis' else p[self.b.par[n]] + np.einsum('nij,j->ni', self.w[self.b.par[n]], self.b.off[n])
        return p

    def limb(self, top, target, pole, hold=None):
        """Bends a two-bone limb so its end meets the target, elbow or knee towards the pole. hold: (direction, up) for the hand or foot."""
        s = top[-2:]; a, m, e = (('upperarm', 'lowerarm', 'hand') if 'arm' in top else ('thigh', 'calf', 'foot')); a, m, e = a + s, m + s, e + s; B = self.b; p = self.joints()[a]; la, lb = np.linalg.norm(B.at[m] - B.at[a]), np.linalg.norm(B.at[e] - B.at[m]); d = target - p; L = np.clip(np.linalg.norm(d, axis=1, keepdims=True), abs(la - lb) + .01, (la + lb) * .995); d = unit(d); pole = np.broadcast_to(pole, d.shape); q = unit(pole - (pole * d).sum(1, keepdims=True) * d); c = (la * la + L * L - lb * lb) / (2 * la * L); knee = p + d * la * c + q * la * np.sqrt(np.maximum(1 - c * c, 0)); end = p + d * L
        n = unit(np.cross(knee - p, end - knee)); a0, b0 = B.at[m] - B.at[a], B.at[e] - B.at[m]; n0 = unit(np.cross(a0, b0)) if 'arm' in top else X
        self.w = dict(self.w); old = self.w[e]
        for bone, d1, d0 in ((a, knee - p, a0), (m, end - knee, b0)): self.w[bone] = frame(d1, n) @ frame(d0, n0).T @ B.R[bone]
        if hold is not None:
            k = B.at[('middle_01' if 'arm' in top else 'ball') + s] - B.at[e]; up0 = np.cross(B.at['index_01' + s] - B.at[e], B.at['pinky_01' + s] - B.at[e]) * (1 if s == '_r' else -1) if 'arm' in top else Y; self.w[e] = frame(np.broadcast_to(hold[0], d.shape), np.broadcast_to(hold[1], d.shape)) @ frame(k, up0).T @ B.R[e]
        self.carry(e, old); return self

    def curl(self, s, degs, spread=0):
        """Fingers towards the palm, joint by joint."""
        h = self.w[f'hand_{s}']; R = self.b.R[f'hand_{s}']; B = self.b; e = B.at[f'hand_{s}']; d = unit(B.at[f'middle_01_{s}'] - e); u = unit(np.cross(B.at[f'index_01_{s}'] - e, B.at[f'pinky_01_{s}'] - e)) * (1 if s == 'r' else -1); side = np.cross(d, u); axis = np.einsum('nij,j->ni', h, R.T @ side); back = np.einsum('nij,j->ni', h, R.T @ u)
        for i, f in enumerate(('index', 'middle', 'ring', 'pinky')):
            for j in (1, 2, 3): self.bend(f'{f}_0{j}_{s}', axis, degs[j - 1] * (1 + .12 * ((i * 7 + j * 3) % 5 - 2)))
            if spread: self.bend(f'{f}_01_{s}', back, (i - 1.4) * spread * (1 if s == 'r' else -1))
        for j in (2, 3): self.bend(f'thumb_0{j}_{s}', axis, 14)
        return self

    def open(self, s):
        """The hand as it is at rest, whatever the borrowed clip did with it."""
        self.w = dict(self.w); k = self.w[f'hand_{s}'] @ self.b.R[f'hand_{s}'].T
        for n in self.b.names:
            if n.endswith('_' + s) and n.split('_')[0] in ('thumb', 'index', 'middle', 'ring', 'pinky'): self.w[n] = k @ self.b.R[n]
        return self

    def carry(self, bone, old):
        """What hangs from a bone follows it."""
        k = self.w[bone] @ np.swapaxes(old, -1, -2); under = {bone}
        for n in self.b.names:
            if self.b.par[n] in under: under.add(n); self.w[n] = k @ self.w[n]

    def wring(self, most_bent=75):
        """A hand turns over with the whole forearm. Whatever the wrist was asked to twist is shared evenly with the elbow, or the skin between them closes up like a sweet wrapper."""
        B = self.b; self.w = dict(self.w)
        for s in 'lr':
            a, m, e = (f'{k}_{s}' for k in ('upperarm', 'lowerarm', 'hand')); axis = B.R[m].T @ unit(B.at[e] - B.at[m]); T_ = lambda k: np.swapaxes(k, -1, -2)
            def twist(d): q = quat(d); k = 2 * np.arctan2(q[:, :3] @ axis, q[:, 3]); mid = np.angle(np.median(np.cos(k)) + 1j * np.median(np.sin(k))); return mid + (k - mid + np.pi) % (2 * np.pi) - np.pi
            wrist = twist(T_(self.w[m]) @ self.w[e] @ (B.R[m].T @ B.R[e]).T); elbow = twist((B.R[a].T @ B.R[m]).T @ T_(self.w[a]) @ self.w[m]); far = np.degrees(np.abs(wrist + elbow)); most = np.where(far > 110, 110 + 40 * np.tanh((far - 110) / 40), far); less = np.radians(most - far) * np.sign(wrist + elbow) # nobody's arm turns further than about 150
            old = self.w[e]; self.w[e] = self.w[m] @ turn(axis, np.degrees(less)) @ T_(self.w[m]) @ old; self.carry(e, old); self.w[m] = self.w[m] @ turn(axis, np.degrees((wrist + less - elbow) / 2))
            rest = B.R[m].T @ B.R[e]; q = quat(T_(self.w[m]) @ self.w[e] @ rest.T); q = q * np.where(q[:, 3:] < 0, -1, 1); k = np.arctan2(q[:, :3] @ axis, q[:, 3]); own = turn(axis, np.degrees(2 * k)); q = quat(matrix(q) @ T_(own)); q = q * np.where(q[:, 3:] < 0, -1, 1); bent = np.degrees(2 * np.arccos(np.clip(q[:, 3], 0, 1))); most = np.where(bent > most_bent - 20, most_bent - 20 + 20 * np.tanh((bent - most_bent + 20) / 20), bent) # nor does a wrist fold flat against the arm
            old = self.w[e]; self.w[e] = self.w[m] @ matrix(np.concatenate([unit(q[:, :3] + 1e-12) * np.sin(np.radians(most) / 2)[:, None], np.cos(np.radians(most) / 2)[:, None]], 1)) @ own @ rest; self.carry(e, old)
        return self

    def write(self, g, name, times=None):
        self.wring(48 if name.startswith(('Attack', 'Burst')) else 75); q, last = {}, None
        for n in self.b.names:
            m = quat(np.swapaxes(self.w[self.b.par[n]], -1, -2) @ self.w[n])
            for i in range(1, len(m)):
                if m[i] @ m[i - 1] < 0: m[i] *= -1
            q[n] = m
        t = self.t - self.t[0] if times is None else times; g.clip(name, t, q, {'pelvis': self.hips, 'root': self.travel})


def frame(d, n):
    d = unit(np.asarray(d, float)); y = unit(np.asarray(n, float) - (np.asarray(n, float) * d).sum(-1, keepdims=True) * d); return np.stack([d, y, np.cross(d, y)], -1)


def wobble(t, period, seed, lo=1, hi=4):
    """A slow, uneven sway from -1 to 1 that joins up with itself after a period."""
    r = np.random.default_rng(seed); s = sum(r.normal() / k ** .7 * np.sin(2 * np.pi * k * t / period + r.uniform(0, 6.28)) for k in range(lo, hi + 1)); return s / max(np.abs(s).max(), 1e-6)


def jerk(t, period, at, rise=.05, fall=.22):
    """A spasm: up in an instant, slower back."""
    d = (t - at) % period; return np.where(d < rise, d / rise, np.exp(-(d - rise) / fall)) * (d < period * .7)


ease = lambda x: (lambda k: k * k * (3 - 2 * k))(np.clip(x, 0, 1))


def path(t, keys):
    """Through (time, value) points, easing in and out of each."""
    out = np.zeros((len(t),) + np.shape(keys[0][1])); out[:] = keys[0][1]
    for (a, u), (b, v) in zip(keys, keys[1:]):
        k = ease((t - a) / (b - a)); on = t >= a; u, v = np.asarray(u, float), np.asarray(v, float); out[on] = (u + (v - u) * k.reshape((-1,) + (1,) * u.ndim))[on]
    return out


def blend(a, b, k):
    """From one clip to another, frame by frame."""
    k = np.broadcast_to(k, a.t.shape); return Clip(a.b, {n: slerp(a.w[n], b.w[n], k[:, None]) for n in a.w}, a.hips * (1 - k[:, None]) + b.hips * k[:, None], a.t, a.travel)


def only(a, b, names, k=1.):
    """The first clip, with these bones (and what hangs from them) as they are in the second, seen from the chest."""
    w = dict(a.w)
    for n in a.b.names:
        m = n
        while m and m not in names: m = a.b.par.get(m)
        if not m: continue
        own = slerp(np.swapaxes(a.w[a.b.par[n]], -1, -2) @ a.w[n], np.swapaxes(b.w[a.b.par[n]], -1, -2) @ b.w[n], np.full((len(a.t), 1), k)); w[n] = w[a.b.par[n]] @ own
    return Clip(a.b, w, a.hips, a.t, a.travel)


def onto(hit, base):
    """The jolt of one clip on the stance of another."""
    return Clip(base.b, {n: hit.w[n] @ np.swapaxes(hit.w[n][:1], -1, -2) @ base.w[n] for n in base.w}, base.hips + hit.hips - hit.hips[:1], base.t)


def ground(c, steady=False):
    """Lifts or lowers the whole body so its feet are where the floor is: by one amount for a stride, moment by moment (smoothed) for a stance."""
    p = c.joints(); low = np.min([p[n][:, 1] - c.b.at[n][1] for n in ('foot_l', 'foot_r', 'ball_l', 'ball_r')], 0); n = len(low)
    if steady: up = np.full(n, -np.percentile(low, 4))
    else: k = np.hanning(9)[1:-1]; up = -np.convolve(np.pad(low, 3, mode='edge'), k / k.sum(), 'valid')
    c.hips = c.hips + up[:, None] * Y; return c


def soften(c, tops, r=3, loop=False):
    """Averages these limbs over a few frames, so no joint snaps round."""
    k = np.hanning(2 * r + 3)[1:-1]; k /= k.sum(); under = set(tops); c.w = dict(c.w)
    for n in c.b.names:
        if n not in under and c.b.par[n] not in under: continue
        under.add(n); q = quat(c.w[n])
        for i in range(1, len(q)): q[i] *= 1 if q[i] @ q[i - 1] >= 0 else -1
        q = np.stack([np.convolve((np.concatenate([q[-r - 1:-1, a] * (1 if q[-1] @ q[0] > 0 else -1), q[:, a], q[1:r + 1, a] * (1 if q[-1] @ q[0] > 0 else -1)]) if loop else np.pad(q[:, a], r, mode='edge')), k, 'valid') for a in range(4)], 1); c.w[n] = matrix(q / np.linalg.norm(q, axis=1, keepdims=True))
    return c


def alive(c, seed, sides='lr', amount=1.):
    """Fingers that never rest: slow curling, each hand on its own."""
    T = float(c.t[-1] - c.t[0])
    for k, s in enumerate(sides): c.curl(s, [amount * (a + b * wobble(c.t, T, seed + 7 * k + j, 1, 3)) for j, (a, b) in enumerate(((2, 9), (6, 12), (4, 9)))])
    return c


ARMS, FEET = ('clavicle_l', 'clavicle_r'), ('foot_l', 'foot_r')


def plant(c, lift=0.):
    """Makes each foot that is down go straight back at the speed of the ground, by bending the leg, so nothing slides. lift: metres the other foot is raised on its way forward."""
    n = len(c.t) - 1; dt = c.t[1] - c.t[0]; _, speed = gait(c); p = c.joints(); goal = {}
    for s in 'lr':
        f = p[f'foot_{s}'][:n]; y = np.minimum(f[:, 1] - c.b.at[f'foot_{s}'][1], p[f'ball_{s}'][:n, 1] - c.b.at[f'ball_{s}'][1]); vz = (np.roll(f[:, 2], -1) - np.roll(f[:, 2], 1)) / (2 * dt); down = (y < y.min() + .035) & (vz < -.25 * speed); start = [i for i in range(n) if down[i] and not down[i - 1]]; fix = np.full((n, 2), np.nan)
        for i in start:
            k = [i]
            while down[(k[-1] + 1) % n] and len(k) < n: k.append((k[-1] + 1) % n)
            if len(k) < 4: continue
            u = np.arange(len(k)) * dt; z = f[k, 2]; fix[k, 1] = (z + speed * u).mean() - speed * u - z; fix[k, 0] = f[k, 0].mean() - f[k, 0]
        ok = np.where(~np.isnan(fix[:, 0]))[0]
        if not len(ok): continue
        for a in (0, 1): fix[:, a] = np.interp(np.arange(n), np.concatenate([ok - n, ok, ok + n]), np.tile(fix[ok, a], 3))
        for a in (0, 1): e = np.concatenate([fix[-2:, a], fix[:, a], fix[:2, a]]); fix[:, a] = np.convolve(e, [.1, .2, .4, .2, .1], 'valid')
        up = np.zeros(n)
        for a, b in zip(ok, np.append(ok[1:], ok[0] + n)):
            if b - a > 2: k = np.arange(a, b + 1); up[k % n] = np.sin(np.pi * (k - a) / (b - a)) ** 2 * lift
        g = p[f'foot_{s}'].copy(); g[:, 1] += np.append(up, up[0]); fix = np.concatenate([fix, fix[:1]]); g[:, 0] += fix[:, 0]; g[:, 2] += fix[:, 1]; goal[s] = g
    for s, g in goal.items(): c.limb(f'thigh_{s}', g, p[f'calf_{s}'] - (p[f'thigh_{s}'] + p[f'foot_{s}']) / 2 + np.array([0, 0, .03]))
    return c


def gait(c):
    """When each foot lands (right, left in turn) and how fast the ground goes by, from the feet themselves."""
    p = c.joints(); z = {s: p[f'foot_{s}'][:, 2] - c.hips[:, 2] for s in 'lr'}; n = len(c.t) - 1; hits = []
    for s in 'rl':
        v = z[s][:n]; m = v.mean() + .55 * (v.max() - v.mean())
        hits += [(float(c.t[i] - c.t[0]), s) for i in range(n) if v[i] >= v[i - 1] and v[i] > v[(i + 1) % n] and v[i] > m]
    dt = c.t[1] - c.t[0]; low = {s: p[f'ball_{s}'][:, 1] for s in 'lr'}; v = np.concatenate([-(np.diff(p[f'ball_{s}'][:, 2]) / dt)[(low[s] < low[s].min() + .03)[1:]] for s in 'lr']); return sorted(hits), float(np.median(v))


def add(g, h, R, par, who, look):
    base = os.environ.get('MOTION', 'raw/motion'); one, two = (Library(glob.glob(f'{base}/**/{f}', recursive=True)[0]) for f in ('AnimationLibrary_Godot_Standard.glb', 'UAL2_Standard.glb')); b = Body(h, R); info = {}; LIBS[:] = [one, two]
    def get(lib, name, seconds, loops=1, start=0., end=None):
        """A borrowed clip, stretched to so many seconds."""
        n = int(round(seconds * FPS)); d = lib.length(name) if end is None else end; k = np.linspace(0, loops, n + 1); u = np.where(k < loops, k % 1, 1.); c = b.borrow(lib, name, start + u * (d - start)); c.t = np.linspace(0, seconds, n + 1); c.travel = np.zeros_like(c.hips); return c
    jaw = lambda c, deg: c.bend('jaw', X, deg)
    def out(name, c, **more): c.write(g, name); info[name] = {'seconds': round(float(c.t[-1]), 3), **more}
    def walk(name, c, lift=0.):
        hits, speed = gait(c)
        if not look.get('human') and name != 'Walk_C': plant(c, lift)
        out(name, c, lands=[round(a, 3) for a, _ in hits], feet=''.join(s for _, s in hits), speed=round(speed, 3))
    def idle(T):
        c = get(two, 'Zombie_Idle_Loop', T); t = c.t; j = jerk(t, T, T * .62) - .7 * jerk(t, T, T * .67)
        c.bend('spine_03', Z, 4 * wobble(t, T, 1, 1, 2)); c.bend('neck_01', Z, 16 + 7 * wobble(t, T, 2, 1, 3) + 20 * j); c.bend('head', X, -26 + 5 * wobble(t, T, 3, 1, 3) - 12 * j); c.bend('head', Y, 9 * wobble(t, T, 4, 1, 3) + 16 * j); c.bend('upperarm_r', X, 9 * j); return ground(jaw(alive(c, 60), 9 + 5 * wobble(t, T, 5, 1, 3) + 6 * j))
    if look.get('still'): quiet(b, get, out, jaw, look['still']); return finish(info, who)
    if look.get('crawls'): return crawl(b, out, info, look, who)
    if look.get('well'): daughter(b, get, out, walk, jaw, one, two); return finish(info, who)
    stand = idle(4.)
    if not look.get('human'):
        out('Idle_A', stand)
        c = get(two, 'Zombie_Walk_Fwd_Loop', 4., 2); t = c.t; j = jerk(t, 4., 2.55); c.bend('spine_02', X, -9); c.bend('neck_01', Z, 15 + 6 * wobble(t, 4., 7, 1, 3) + 18 * j); c.bend('head', X, -22 + 4 * wobble(t, 4., 8, 1, 4)); c.bend('head', Y, 12 * wobble(t, 4., 9, 1, 2)); c.bend('upperarm_r', X, -14 - 14 * j); c.bend('upperarm_l', Z, 3 * wobble(t, 4., 6, 1, 3)); jaw(c, 11 + 5 * wobble(t, 4., 5, 1, 4)); ground(alive(c, 61), True); walk('Walk_B', c); walk('Walk_C', c)
        # Running: the same broken stride far too fast, arms thrown ahead of him.
        S = 3.; c = get(two, 'Zombie_Walk_Fwd_Loop', S, 4); t = c.t; c.bend('spine_01', X, 2); c.bend('spine_03', X, 2 + 3 * wobble(t, S, 3, 2, 6)); c.bend('spine_03', Z, 5 * wobble(t, S, 4, 1, 4)); c.bend('neck_01', X, -12); c.bend('head', X, -20 + 5 * wobble(t, S, 9, 2, 7)); c.bend('head', Z, 13 + 9 * wobble(t, S, 5, 1, 5)); p = c.joints(); k = 2 * np.pi * 4 * t / S
        for s, m in (('l', 1), ('r', -1)):
            reach = p[f'upperarm_{s}'] + np.stack([m * (.03 + .05 * wobble(t, S, 20 + m, 1, 5)), (-.10 if s == 'l' else -.24) + .09 * np.sin(k + m) + .05 * wobble(t, S, 30 + m, 2, 6), .43 + .07 * np.sin(k + 1.5 + m)], 1); c.limb(f'upperarm_{s}', reach, [m * .75, -.75, -.1], ([m * -.05, -.05, 1.], [m * -.25, -1., 0]))
        jaw(c, 22 + 5 * wobble(t, S, 6, 2, 7)); ground(alive(c, 62, amount=1.4), True); walk('Run_A', c, .07)
        # A claw across you, then both hands and the teeth.
        def strike(length, hit, name):
            n = int(length * FPS); t = np.arange(n + 1) / FPS; L = two.length('Zombie_Scratch'); warp = np.interp(t, [0, hit, hit + .35, length], [0, .36 * L, .62 * L, L]); c = b.borrow(two, 'Zombie_Scratch', warp); c.t = t; c.travel = np.zeros_like(c.hips); r = Clip(b, {q: np.repeat(m[:1], n + 1, 0) for q, m in stand.w.items()}, np.repeat(stand.hips[:1], n + 1, 0), t); return c, r, t
        c, r, t = strike(2., .55, 'D'); up = path(t, [(0, 0.), (.4, 6.), (.62, 24.), (1.2, 27.), (2, 4.)]); c.bend('spine_01', X, -up); c.bend('spine_03', X, -.8 * up); c.bend('head', X, -16 + .4 * up); c.bend('head', Z, 14 * np.ones_like(t)); jaw(c, path(t, [(0, 10.), (.45, 30.), (.9, 24.), (2, 10.)])); ground(c); c.travel = path(t, [(0, [0, 0, 0.]), (.25, [0, 0, .03]), (.7, [0, 0, .42]), (2, [0, 0, .46])]); out('Attack_D', c, hit=.55)
        c, r, t = strike(3., .95, 'B'); r.hips = r.hips + path(t, [(0, [0, 0, 0.]), (.55, [0, -.05, -.09]), (.95, [0, -.03, .16]), (1.7, [0, -.05, .14]), (3, [0, 0, 0])]); feet = stand.joints(); r.bend('spine_01', X, path(t, [(0, 0.), (.6, -26.), (.95, -6.), (1.8, -3.), (3, 0.)])); r.bend('spine_03', X, path(t, [(0, 0.), (.6, -14.), (.95, -8.), (1.8, -5.), (3, 0.)])); r.bend('neck_01', X, path(t, [(0, 0.), (.6, 6.), (.98, -14.), (1.2, 12.), (1.45, -12.), (1.7, 10.), (3, 0.)])); r.bend('head', Z, path(t, [(0, 0.), (.6, -20.), (1.0, 8.), (1.25, -14.), (1.5, 10.), (3, 0.)])); p = r.joints(); went = ease(t / .5) * (1 - ease((t - 2.1) / .7))
        for s, m in (('l', 1), ('r', -1)):
            a = p[f'upperarm_{s}']; free = p[f'hand_{s}']; grab = a + path(t, [(0, [m * .2, -.1, .2]), (.55, [m * .20, -.02, .30]), (.95, [m * -.06, .06, .52]), (1.7, [m * -.08, .0, .42]), (3, [m * .1, -.3, .2])]); r.limb(f'upperarm_{s}', free * (1 - went[:, None]) + grab * went[:, None], [m * .9, -.5, -.2], ([m * -.25, .1, 1.], [m * -.7, -.8, .1])); r.limb(f'thigh_{s}', np.repeat(feet[f'foot_{s}'][:1], len(t), 0), [m * .12, 0, 1.], None)
        keep = {q: np.repeat(stand.w[q][:1], len(t), 0) for q in stand.w if q.startswith(('foot', 'ball'))}; r.w.update(keep); [r.curl(q, [path(t, [(0, 0.), (.55, -a * .3), (.95, a), (1.9, a), (3, 0.)]) for a in (24., 34., 26.)]) for q in 'lr']; jaw(r, path(t, [(0, 0.), (.6, 22.), (.95, 34.), (1.15, 6.), (1.4, 34.), (1.65, 8.), (3, 0.)])); r.travel = path(t, [(0, [0, 0, 0.]), (.6, [0, 0, 0.]), (1.0, [0, 0, .42]), (3, [0, 0, .42])]); out('Attack_B', r, hit=.95)
    else:
        if look.get('light'): # Lindsey: small steps, and the lantern always held out ahead of her
            def lamp(c, T):
                p = c.joints(); w = wobble(c.t, T, 12, 1, 2); c.limb('upperarm_r', p['upperarm_r'] + np.stack([.02 + .008 * w, -.21 + .008 * wobble(c.t, T, 13, 1, 3), .33 + 0 * w], 1), [-.75, -.65, -.25], ([.12, .06, 1.], [.25, -1., 0])); c.curl('r', (58, 62, 40)); return c
            def close(c, w): # feet nearly together
                p = c.joints()
                for s, m in (('l', 1), ('r', -1)): f = p[f'foot_{s}'].copy(); f[:, 0] = m * w; f[:, 2] = c.hips[:, 2] + (-.02 if s == 'l' else .03); c.limb(f'thigh_{s}', f, [m * .12, 0, 1.], None); c.w[f'foot_{s}'] = np.repeat((turn(Y, m * 9.) @ b.R[f'foot_{s}'])[None], len(c.t), 0); c.w[f'ball_{s}'] = np.repeat((turn(Y, m * 9.) @ b.R[f'ball_{s}'])[None], len(c.t), 0)
                return c
            T = 6.; c = get(one, 'Idle_Loop', T); t = c.t; c.w = {q: slerp(np.repeat(m[:1], len(t), 0), m, np.full((len(t), 1), .35)) for q, m in c.w.items()}; c.hips = c.hips[:1] * .65 + c.hips * .35; j = jerk(t, T, 3.9, .05, .3); c.bend('spine_03', X, 7); c.bend('neck_01', X, 5); c.bend('head', X, -4); c.bend('head', Z, 11 * wobble(t, T, 3, 1, 1) + 9 * j); c.bend('head', Y, 5 * j); close(c, .065); lamp(c, T); c.bend('upperarm_l', X, 5 + 5 * j); jaw(c, 2.5 + 2 * wobble(t, T, 5, 1, 2)); ground(alive(c, 64, 'l', .7)); stand = c; out('Idle_A', c)
            for names, src, T, n, fast in ((('Walk_B', 'Walk_C'), 'Walk_Loop', 4., 3, 0), (('Run_A',), 'Walk_Loop', 3., 4, 1), (('Run_B',), 'Jog_Fwd_Loop', 2.8, 3, 1)): # Run_A is a walk far too quick; Run_B really runs
                c = get(one, src, T, n); t = c.t; c.bend('spine_03', X, 6 + 3 * fast); c.bend('head', X, -7); c.bend('head', Z, 8 * wobble(t, T, 9, 1, 2)); lamp(c, T); jaw(c, 3 + 2 * wobble(t, T, 5, 1, 2)); ground(alive(c, 65, 'l', .7), not fast)
                for q in names: walk(q, c)
        elif look.get('giant'): stand = giant(b, get, out, walk, jaw)
        else: # Arlie: a tall man's slow stride, stooped, one arm hung behind him with the weight of the shovel
            c = get(one, 'Walk_Loop', 4., 2); t = c.t; c.bend('spine_01', X, 3); c.bend('spine_03', X, 6); c.bend('spine_03', Z, -5 + 3 * np.sin(2 * np.pi * t / 2)); c.bend('neck_01', X, 6); c.bend('head', X, -9 + 3 * wobble(t, 4., 8, 1, 3)); c.bend('head', Z, 9 + 4 * wobble(t, 4., 9, 1, 2)); p = c.joints(); c.limb('upperarm_r', p['upperarm_r'] + np.stack([-.10 + 0 * t, -.47 + .012 * np.sin(2 * np.pi * t), -.19 + .02 * np.sin(np.pi * t)], 1), [-.8, .1, -.8], ([-.05, -1., -.15], [1., 0, -.2])); c.bend('upperarm_l', X, 8); jaw(c, 5 + 2 * wobble(t, 4., 5, 1, 3)); ground(alive(c, 63, 'l'), True); walk('Walk_C', c); walk('Walk_B', c)
            if not look.get('brothers'): walk('Run_A', c)
            else: # they do run: bent low, the tool trailing, one leg worse than the other
                S = 2.8; c = get(one, 'Jog_Fwd_Loop', S, 4); t = c.t; beat = np.sin(2 * np.pi * t / .7); c.bend('spine_01', X, 9); c.bend('spine_03', X, 11 + 2 * wobble(t, S, 3, 1, 4)); c.bend('spine_03', Z, 5 * beat); c.bend('neck_01', X, -6); c.bend('head', X, -17 + 3 * wobble(t, S, 9, 2, 6)); c.bend('head', Z, 9 + 4 * wobble(t, S, 5, 1, 4)); p = c.joints(); c.limb('upperarm_r', p['upperarm_r'] + np.stack([-.12 + 0 * t, -.45 + .02 * beat, -.20 + .05 * beat], 1), [-.8, .1, -.8], ([-.05, -1., -.15], [1., 0, -.2])); jaw(c, 13 + 4 * wobble(t, S, 6, 2, 5)); ground(alive(c, 62, 'l', 1.2), True); walk('Run_A', c)
            calm = get(one, 'Idle_Loop', 4.); calm.bend('spine_01', X, 3); calm.bend('spine_03', X, 6); calm.bend('neck_01', X, 6); calm.bend('head', X, -9); calm.bend('head', Z, 9 + 5 * wobble(calm.t, 4., 3, 1, 2)); p = calm.joints(); calm.limb('upperarm_r', p['upperarm_r'] + np.array([-.10, -.47, -.19]), [-.8, .1, -.8], ([-.05, -1., -.15], [1., 0, -.2])); jaw(calm, 5 + 3 * wobble(calm.t, 4., 5, 1, 2)); ground(alive(calm, 64, 'l')); stand = calm; out('Idle_A', calm)
        # The shovel: up over his shoulder, held a moment, and down.
        def swing(length, hit, side):
            n = int(length * FPS); t = np.arange(n + 1) / FPS; r = Clip(b, {q: np.repeat(m[:1], n + 1, 0) for q, m in stand.w.items()}, np.repeat(stand.hips[:1], n + 1, 0), t); feet = stand.joints(); up, dn = hit * .62, hit
            r.hips = r.hips + path(t, [(0, [0, 0, 0.]), (up, [-.03, .0, -.08]), (dn, [.03, -.10, .15]), (dn + .5, [.03, -.12, .16]), (length, [0, 0, 0])]); r.bend('spine_01', X, path(t, [(0, 0.), (up, -16.), (dn, 22.), (dn + .5, 26.), (length, 0.)])); r.bend('spine_03', X, path(t, [(0, 0.), (up, -20.), (dn, 16.), (dn + .5, 18.), (length, 0.)])); r.bend('spine_02', Y, side * path(t, [(0, 0.), (up, -34.), (dn, 26.), (dn + .5, 30.), (length, 0.)])); r.bend('head', X, path(t, [(0, 0.), (up, 18.), (dn, -30.), (dn + .5, -30.), (length, 0.)])); p = r.joints(); a = p['upperarm_r']; away = ease(t / (up * .7)) * (1 - ease((t - length + .8) / .7))
            hand = a + path(t, [(0, [-.1, -.45, -.18]), (up * .5, [-.34, -.05, -.12]), (up, [-.16, .42, -.12] if side > 0 else [-.44, .20, -.14]), ((up + dn) / 2, [-.10, .34, .34] if side > 0 else [-.38, .12, .32]), (dn, [.10, -.12, .50] if side > 0 else [.16, -.05, .48]), (dn + .5, [.14, -.34, .38] if side > 0 else [.30, -.12, .32]), (length, [-.1, -.45, -.18])]); free = p['hand_r']; aim = path(t, [(0, [-.05, -1., -.15]), (up * .5, [-.5, .3, -.5]), (up, [0, .5, -.8]), ((up + dn) / 2, [0, .7, .7]), (dn, [.1, -.45, .9]), (dn + .5, [.1, -.8, .6]), (length, [-.05, -1., -.15])]); r.limb('upperarm_r', free * (1 - away[:, None]) + hand * away[:, None], path(t, [(0, [-.5, .1, -.9]), (up * .5, [-.1, -.6, -.9]), (up, [-.8, -.3, .4]), (dn, [-.8, -.6, 0]), (dn + .5, [-.8, -.4, -.2]), (length, [-.5, .1, -.9])]), (aim, [1., 0.05, .05]))
            both = p['upperarm_l'] + path(t, [(0, [.1, -.45, .05]), (up, [.02, .12, .36]), (dn, [-.06, -.18, .46]), (dn + .5, [-.02, -.34, .34]), (length, [.1, -.45, .05])]); free = p['hand_l']; r.limb('upperarm_l', free * (1 - away[:, None]) + both * away[:, None], [.9, -.5, 0], None); old = r.w['hand_l']; r.w['hand_l'] = r.w['lowerarm_l'] @ (stand.w['lowerarm_l'][0].T @ stand.w['hand_l'][0]); r.carry('hand_l', old)
            for s, m in (('l', 1), ('r', -1)): r.limb(f'thigh_{s}', np.repeat(feet[f'foot_{s}'][:1], len(t), 0), [m * .15, 0, 1.], None)
            r.w.update({q: np.repeat(stand.w[q][:1], len(t), 0) for q in stand.w if q.startswith(('foot', 'ball'))}); soften(r, ('upperarm_l', 'upperarm_r')); jaw(r, path(t, [(0, 0.), (up, 10.), (dn, 20.), (length, 0.)])); r.travel = path(t, [(0, [0, 0, 0.]), (up, [0, 0, 0.]), (dn, [0, 0, .34]), (length, [0, 0, .36])]); return r
        if not look.get('giant'): out('Attack_B', swing(3., .95, 1), hit=.95); out('Attack_D', swing(2.3, .75, -1), hit=.75)
    if look.get('human'): supper(b, get, out, jaw, look)
    if look.get('braces'): takes(b, get, out, jaw)
    for name, src, sec, k in (('Taking_Damage_A', 'Hit_Head', .7, 1), ('Taking_Damage_D', 'Hit_Chest', 1.0, 1), ('Taking_Damage_E', 'Hit_Head', 1.1, -1)):
        c = get(one, src, sec); s = Clip(b, {q: np.repeat(m[:1], len(c.t), 0) for q, m in stand.w.items()}, np.repeat(stand.hips[:1], len(c.t), 0), c.t); r = onto(c, s); u = path(c.t, [(0, 0.), (.09, 1.), (sec * .5, .45), (sec, 0.)]); r.bend('spine_02', X, -16 * u); r.bend('spine_04', Y, 20 * k * u); r.bend('head', X, -14 * u); jaw(r, 16 * u); out(name, r)
    # Played backwards by the game: from standing to flat on his back.
    c = get(two, 'LayToIdle', 1.0); c.w = {q: m[::-1] for q, m in c.w.items()}; c.hips = c.hips[::-1]; s = Clip(b, {q: np.repeat(m[:1], len(c.t), 0) for q, m in stand.w.items()}, np.repeat(stand.hips[:1], len(c.t), 0), c.t); out('Burst_A', blend(s, c, ease(c.t / .4)))
    finish(info, who)


LIBS = []
SEAT, TABLE, EDGE = .47, .77, .30 # metres: chair, table top, and how far its edge is ahead of the hips


def supper(b, get, out, jaw, look):
    """Sitting at the table: still, eating with the hands, and for her, leaning over to look underneath."""
    from numpy import stack
    one = 'Sitting_Idle_Loop'
    def sit(T, calm=.4):
        c = get(LIBS[0], one, T); n = len(c.t); c.w = {q: slerp(np.repeat(m[:1], n, 0), m, np.full((n, 1), calm)) for q, m in c.w.items()}; c.hips = np.repeat(c.hips[:1], n, 0); c.hips[:, 1] = SEAT + .095; c.hips[:, [0, 2]] = 0; p = c.joints()
        for s, m in (('l', 1), ('r', -1)): k = b.at[f'foot_{s}'][1]; f = np.repeat([[m * .11, k, .40 if s == 'l' else .34]], n, 0); c.limb(f'thigh_{s}', f, [m * .10, .8, 1.], None); c.w[f'foot_{s}'] = np.repeat((turn(Y, m * 8.) @ b.R[f'foot_{s}'])[None], n, 0); c.w[f'ball_{s}'] = np.repeat((turn(Y, m * 8.) @ b.R[f'ball_{s}'])[None], n, 0)
        return c
    old = 1. if not look.get('light') else .5
    def rest(c, s, m, x=.13, z=.12, y=.0): # a hand on the table
        p = c.joints(); at = np.repeat([[m * x, TABLE + .035 + y, EDGE + z]], len(c.t), 0); c.limb(f'upperarm_{s}', at, [m * .8, -.6, -.35], ([m * -.35, -.10, 1.], [m * -.12, -1., .05])); c.curl(s, (12, 20, 12)); return c
    T = 6.; c = sit(T); t = c.t; j = jerk(t, T, 4.3); c.bend('spine_02', X, 7 + 5 * old); c.bend('spine_04', X, 5 * old); c.bend('neck_01', X, 9); c.bend('head', X, 7 + 2 * wobble(t, T, 3, 1, 2)); c.bend('head', Z, 6 * wobble(t, T, 4, 1, 2) + 8 * j); [rest(c, s, m) for s, m in (('l', 1), ('r', -1))]; jaw(c, 2 + 0 * t); out('Sit_A', c)
    # Into the bowl, up, in, and chewing. The head comes down to meet the hand, like somebody who is afraid it will be taken away.
    T = 8.; c = sit(T); t = c.t; keys = lambda d, u, m: path(t, [(0, d), (.6, d), (1.5, u), (2.0, u), (2.9, d), (4.3, d), (5.1, u), (5.6, u), (6.5, d), (8, d)]); up = keys(0., 1., 0); c.bend('spine_01', X, 5 + 5 * up); c.bend('spine_03', X, 9 + 7 * up); c.bend('neck_01', X, 8 + 5 * up); c.bend('head', X, 9 - 13 * up); c.bend('head', Z, 5 * wobble(t, T, 6, 1, 3)); rest(c, 'l', 1, .17, .10); p = c.joints(); face = p['head'] + np.einsum('nij,j->ni', c.w['head'] @ b.R['head'].T, b.at['jaw'] - b.at['head'] + np.array([0, -.035, .085])); bowl = np.repeat([[-.05, TABLE + .075, EDGE + .16]], len(t), 0); bowl[:, 0] += .015 * np.sin(2 * np.pi * t * 1.5) * (1 - up); bowl[:, 1] += .010 * np.sin(2 * np.pi * t * 2 + 1) * (1 - up); hand = .135; to = face + np.array([-.02, -.02, .0]); k = up[:, None]; aim = unit(np.array([.25, -.62, .75]) * (1 - k) + np.array([.62, .50, -.60]) * k); back = unit(np.array([.35, -.60, -.70]) * (1 - k) + np.array([.35, .55, -.75]) * k); tip = bowl * (1 - k) + to * k + np.array([-.05, -.03, .06]) * np.sin(np.pi * k); c.limb('upperarm_r', tip - aim * hand, [-.75, -.75, -.1], (aim, back)); c.curl('r', (30, 34, 18)); chew = (1 - up) * path(t, [(0, 1.), (.9, .1), (1.7, 0.), (2.3, 1.), (4.4, .2), (5.2, 0.), (5.9, 1.), (8, 1.)]); jaw(c, 19 * ease((up - .55) / .4) + 5 * chew * (1 + np.sin(2 * np.pi * t * 1.75)) / 1.2); soften(c, ('upperarm_r',), 2, True); out('Sit_Eat', c)
    # Every spoon stops: heads up, nobody breathes.
    T = 4.; c = sit(T, 0.); t = c.t; u = ease(t / .25); c.bend('spine_02', X, 12 - 10 * u); c.bend('head', X, 12 - 13 * u); [rest(c, s, m) for s, m in (('l', 1), ('r', -1))]; jaw(c, 3 + 0 * t); out('Sit_Stop', c)
    if look.get('light'): # over the side of the chair until her face hangs upside down below the cloth, looking straight at you
        T = 5.; c = sit(T, .2); t = c.t; u = path(t, [(0, 0.), (.5, 0.), (2.6, .93), (3.4, 1.), (5, 1.)]); rest(c, 'l', 1, .17, .06); held = c.joints()['hand_l'].copy()
        c.hips = c.hips + np.stack([-.10 * u, .0 * u, .02 * u], 1)
        for n, a in (('pelvis', 24), ('spine_01', 27), ('spine_02', 27), ('spine_03', 25), ('spine_04', 22), ('neck_01', 24), ('neck_02', 18), ('head', 24)): c.bend(n, Z, a * u)
        for s, m in (('l', 1), ('r', -1)): f = np.repeat([[m * .11, b.at[f'foot_{s}'][1], .40 if s == 'l' else .34]], len(t), 0); c.limb(f'thigh_{s}', f, [m * .10, .8, 1.], None); c.w[f'foot_{s}'] = np.repeat((turn(Y, m * 8.) @ b.R[f'foot_{s}'])[None], len(t), 0); c.w[f'ball_{s}'] = np.repeat((turn(Y, m * 8.) @ b.R[f'ball_{s}'])[None], len(t), 0)
        p = c.joints(); k = u[:, None]; c.limb('upperarm_l', held * (1 - k) + (np.array([.05, SEAT + .06, .30])) * k, [.3, .8, .5], None); floor = np.repeat([[-.62, .05, .30]], len(t), 0); free = p['hand_r']; c.limb('upperarm_r', free * (1 - k) + floor * k, [-1., .3, -.3], (unit(np.array([-.3, -.3, 1.]) * k + np.array([.3, -.1, 1.]) * (1 - k)), [0, -1., -.1])); jaw(c, 2 + 9 * path(t, [(0, 0.), (3.3, 0.), (4.2, 1.), (5, 1.)])); out('Sit_Under', c)


GUN = (.06, 1.30, .37)  # where his hand closes round yours, from the floor between his feet: x to his left, y up, z ahead of him
HOLE, BOLT = (-.17, 1.38, .30), (-.36, 1.23, .345)  # the broken panel and the bolt on your side of the door


def quiet(b, get, out, jaw, where):
    """The two who never move. One pose each."""
    c = get(LIBS[0], 'Idle_Loop', 1.); n = len(c.t); c.w = {q: np.repeat(b.R[q][None], n, 0) for q in c.w}; one = lambda *v: np.repeat([v], n, 0).astype(float)
    if where == 'wall': # his back against it, legs out, chin down on one side, supper in his lap
        c.hips = one(0, .105, .14); c.bend('pelvis', X, -20); c.bend('spine_01', X, 6); c.bend('spine_02', X, 9); c.bend('spine_03', X, 9); c.bend('spine_03', Z, -4); c.bend('spine_04', X, 6); c.bend('neck_01', X, 5); c.bend('neck_01', Z, -13); c.bend('head', X, 0); c.bend('head', Z, -19); c.bend('head', Y, -7)
        for s, m, x, z, out_ in (('l', 1, .19, .96, 34.), ('r', -1, .13, .90, 22.)): c.limb(f'thigh_{s}', one(m * x, .075, z), [m * .5, 1., 0], None); [c.w.__setitem__(q, np.repeat((turn(Y, m * out_) @ turn(X, -62.) @ b.R[q])[None], n, 0)) for q in (f'foot_{s}', f'ball_{s}')]
        c.limb('upperarm_l', one(.36, .035, .20), [.8, .1, -.7], ([.35, -.10, 1.], [0, -1., 0])); c.curl('l', (24, 34, 20)); c.limb('upperarm_r', one(-.135, .315, .31), [-1., -.25, -.35], ([.62, -.16, .76], [.05, 1., -.1])); c.curl('r', (30, 34, 18)); jaw(c, 4.5); out('Sit_Wall', c)
    else: # on her back, hands together, tucked in
        c.bend('pelvis', X, -90); c.hips = one(0, .085, 0); c.bend('neck_01', X, 7); c.bend('head', X, 7); c.bend('head', Z, 4)
        for s, m in (('l', 1), ('r', -1)): c.limb(f'upperarm_{s}', one(m * .105, .205 + (.030 if s == 'l' else 0), -.02 + (.0 if s == 'l' else .035)), [m * .95, -.1, .2], ([m * -.80, -.10, .58], [m * .05, -1., -.08])); c.open(s).curl(s, (26, 38, 22) if s == 'r' else (10, 16, 9))
        jaw(c, 2); out('Lie', c)


def giant(b, get, out, walk, jaw):
    """Jeremy: two metres, cannot see. One hand reads the wall beside him, the other the dark ahead."""
    one, k = LIBS[0], np.linalg.norm(b.at['hand_l'] - b.at['upperarm_l']) / .56
    def feel(c, T, fast=0.):
        t = c.t; p = c.joints(); w = lambda s, lo=1, hi=3: wobble(t, T, s, lo, hi); pat = np.clip(w(31, 2, 5), 0, 1)
        c.limb('upperarm_l', p['upperarm_l'] + k * np.stack([.40 - .05 * pat, -.05 + .05 * w(32), .20 + .06 * w(33)], 1), [.4, -.85, -.35], ([.35, .30, .90], [.95, .05, -.25])); c.open('l').curl('l', (4, 9, 6))
        c.limb('upperarm_r', p['upperarm_r'] + k * np.stack([-.02 + .10 * w(34), -.17 + .06 * w(35) + .08 * fast, .40 + .05 * w(36) + .05 * fast], 1), [-.8, -.6, -.2], ([.12, .22, 1.], [.15, -.85, .5])); c.open('r').curl('r', (8, 16, 10)); return c
    T = 6.; c = get(one, 'Idle_Loop', T); t = c.t; c.bend('spine_01', X, 5); c.bend('spine_03', X, 10); c.bend('neck_01', X, 9); sniff = path(t, [(0, 0.), (2.2, 0.), (2.8, 1.), (3.9, 1.), (4.6, 0.), (6, 0.)]) if T == 6. else 0; c.bend('head', X, -6 - 13 * sniff + 2 * sniff * np.sin(2 * np.pi * t * 2.5)); c.bend('head', Y, 16 * wobble(t, T, 3, 1, 2)); c.bend('head', Z, 8 + 6 * wobble(t, T, 4, 1, 2)); feel(c, T); jaw(c, 5 + 3 * wobble(t, T, 5, 1, 3)); ground(c); stand = c; out('Idle_A', c)
    for names, src, S, loops, fast in ((('Walk_B', 'Walk_C'), 'Walk_Loop', 4.8, 2, 0), (('Run_A',), 'Walk_Loop', 3.3, 3, 1)):
        c = get(one, src, S, loops); t = c.t; beat = np.sin(2 * np.pi * loops * t / S); c.bend('spine_01', X, 5 + 6 * fast); c.bend('spine_03', X, 9 + 6 * fast); c.bend('spine_03', Z, 5 * beat); c.bend('neck_01', X, 7); c.bend('head', X, -10 - 6 * fast); c.bend('head', Y, 13 * wobble(t, S, 3, 1, 2)); c.bend('head', Z, 8 - 3 * beat); feel(c, S, fast); jaw(c, 6 + 9 * fast + 3 * wobble(t, S, 5, 1, 3)); ground(c, True); [walk(q, c) for q in names]
    def seize(L, hit, wide): # both arms round the dark in front of him, shut, and squeeze
        n = int(L * FPS); t = np.arange(n + 1) / FPS; r = Clip(b, {q: np.repeat(m[:1], n + 1, 0) for q, m in stand.w.items()}, np.repeat(stand.hips[:1], n + 1, 0), t); feet = stand.joints(); u = path(t, [(0, 0.), (hit * .55, -.55), (hit, 1.), (hit + .8, 1.), (L, 0.)]); r.hips = r.hips + np.stack([0 * u, -.05 * np.abs(u), .17 * u], 1); r.bend('spine_01', X, 11 * u); r.bend('spine_03', X, 13 * u); r.bend('head', X, -12 * u); shake = .012 * wobble(t, L, 9, 8, 16) * path(t, [(0, 0.), (hit, 0.), (hit + .15, 1.), (hit + .7, 1.), (hit + .9, 0.), (L, 0.)]); p = r.joints(); went = path(t, [(0, 0.), (hit * .4, 1.), (L - .7, 1.), (L, 0.)])[:, None]
        for s, m in (('l', 1), ('r', -1)):
            a = p[f'upperarm_{s}']; free = p[f'hand_{s}']; g_ = a + k * path(t, [(0, [m * .25, -.1, .2]), (hit * .55, [m * .40 * wide, .10, .22]), (hit, [m * -.09, .02, .47]), (hit + .8, [m * -.12, -.05, .38]), (L, [m * .1, -.2, .3])]) + shake[:, None] * [1, .4, .3]; r.limb(f'upperarm_{s}', free * (1 - went) + g_ * went, [m * .95, -.35, -.1], ([m * -.45, .08, 1.], [m * -.95, -.1, -.25])); r.open(s).curl(s, [path(t, [(0, a_ * .3), (hit * .6, 2.), (hit, a_), (hit + .8, a_), (L, a_ * .3)]) for a_ in (30., 40., 26.)])
            r.limb(f'thigh_{s}', np.repeat(feet[f'foot_{s}'][:1], len(t), 0), [m * .15, 0, 1.], None)
        r.w.update({q: np.repeat(stand.w[q][:1], len(t), 0) for q in stand.w if q.startswith(('foot', 'ball'))}); soften(r, ('upperarm_l', 'upperarm_r')); jaw(r, path(t, [(0, 0.), (hit * .6, 20.), (hit, 28.), (hit + .8, 14.), (L, 0.)])); r.travel = path(t, [(0, [0, 0, 0.]), (hit * .55, [0, 0, 0.]), (hit, [0, 0, .42]), (L, [0, 0, .45])]); return r
    out('Attack_B', seize(3., 1.05, 1.), hit=1.05); out('Attack_D', seize(2.4, .8, .6), hit=.8); return stand


def takes(b, get, out, jaw):
    """What Arlie does with his right hand when it is all you can see: he takes the revolver from you, and he feels for the bolt."""
    def still(T, calm=.3): c = get(LIBS[0], 'Idle_Loop', T); n = len(c.t); c.w = {q: slerp(np.repeat(m[:1], n, 0), m, np.full((n, 1), calm)) for q, m in c.w.items()}; c.hips = c.hips[:1] * (1 - calm) + c.hips * calm; return c
    row = lambda t, keys: path(t, [(a, np.array(v, float)) for a, v in keys])
    def fingers(c, t, keys): k = row(t, keys); c.open('r').curl('r', (k[:, 0], k[:, 1], k[:, 2]))
    gun = np.array(GUN)
    # He is not angry. He closes his hand round yours, waits, turns it out of your fingers and looks at it.
    T = 5.; c = still(T); t = c.t; lean = path(t, [(0, 0.), (.3, 0.), (1.3, 1.), (2.6, 1.), (3.5, .25), (5, .2)]); look_ = path(t, [(0, 0.), (3.1, 0.), (3.9, 1.), (5, 1.)]); shake = .0022 * wobble(t, T, 8, 14, 22) * path(t, [(0, .3), (1.4, 1.), (2.6, 1.), (3.4, .4), (5, .4)])
    c.bend('spine_01', X, 3 + 5 * lean); c.bend('spine_03', X, 7 + 6 * lean); c.bend('neck_01', X, 8 + 6 * look_); c.bend('head', X, -9 - 5 * lean + 22 * look_); c.bend('head', Z, 11 * path(t, [(0, 0.), (1.4, .2), (2.2, 1.), (3.2, .6), (5, .9)])); c.bend('head', Y, -8 * look_); side = c.joints()['hand_r'].copy()
    at = row(t, [(0, side[0]), (.25, side[0]), (.8, [-.10, 1.20, .27]), (1.25, gun + [-.045, .050, -.075]), (1.55, gun + [-.04, .036, -.06]), (2.55, gun + [-.04, .034, -.06]), (2.85, gun + [-.05, .055, -.085]), (3.5, [-.10, 1.22, .24]), (5, [-.12, 1.16, .24])]) + np.stack([shake, .6 * shake, 0 * t], 1)
    aim = row(t, [(0, [-.1, -1., .2]), (.25, [-.1, -1., .2]), (.8, [.25, .05, 1.]), (1.25, [.62, -.10, .78]), (2.55, [.62, -.14, .78]), (2.95, [.60, .15, .75]), (3.5, [.75, .05, .60]), (5, [.75, -.05, .60])]); palm = row(t, [(0, [1., -.1, -.1]), (.25, [1., -.1, -.1]), (.8, [.35, -1., .0]), (1.25, [.25, -1., .10]), (2.55, [.25, -1., .10]), (2.95, [.70, -.60, -.2]), (3.5, [.15, .95, -.1]), (5, [.1, 1., .05])])
    c.limb('upperarm_r', at, [-.75, -.75, -.1], (aim, palm)); fingers(c, t, [(0, (16, 22, 14)), (.5, (10, 14, 8)), (1.2, (12, 22, 10)), (1.65, (46, 52, 26)), (2.5, (52, 58, 30)), (5, (50, 56, 30))]); jaw(c, 3 + 2 * wobble(t, T, 5, 1, 3)); soften(c, ('upperarm_r',), 2); out('Take_Gun', c, hold=1.6, pull=2.55, at=list(GUN))
    # and then, with no warning at all, the flat of the other hand in your chest
    T = 1.5; c = still(T); t = c.t; u = path(t, [(0, 0.), (.16, -.25), (.30, 1.), (.46, 1.), (1.5, 0.)]); c.bend('spine_03', X, 7 + 13 * u); c.bend('spine_03', Y, -24 * u); c.bend('head', X, -9 - 8 * u); p = c.joints(); free = p['hand_l'].copy(); k = np.clip(u, 0, 1)[:, None]; aim = unit(np.array([.1, 1., .35]) * k + np.array([.1, -1., .2]) * (1 - k) + np.array([0, 0, .6]) * np.sin(np.pi * k)); c.limb('upperarm_l', free * (1 - k) + np.array([.03, 1.30, .60]) * k, [.8, -.6, 0], (aim, unit(np.array([0, -.3, 1.]) * k + np.array([-1., 0, 0]) * (1 - k)))); c.open('l').curl('l', (6, 12, 10), 5); jaw(c, 6 + 16 * np.clip(u, 0, 1)); out('Shove', c, hit=.30)
    # Through the broken panel: he pats the wood on the wrong side first. He knows this door.
    T = 12.; c = still(T, .2); t = c.t; push = path(t, [(0, 0.), (.9, 1.), (10.5, 1.), (11.6, 0.), (12, 0.)]); c.bend('spine_03', X, 6 * push); c.bend('spine_03', Y, 16 * push); c.bend('neck_01', X, 6); c.bend('head', Z, 14 * push); c.bend('head', Y, 24 * push); hole, bolt = np.array(HOLE), np.array(BOLT); p = c.joints(); side = p['hand_r'].copy(); w = lambda s, lo=2, hi=9: wobble(t, T, s, lo, hi)
    at = row(t, [(0, [-.19, 1.30, .02]), (.5, hole + [0, 0, .06]), (1.1, hole + [.02, .02, .22]), (1.9, hole + [.10, .0, .165]), (2.6, hole + [.13, -.05, .150]), (3.1, hole + [.09, -.01, .170]), (3.7, hole + [-.03, .02, .185]), (4.4, hole + [-.07, -.02, .150]), (5.2, bolt + [.06, .13, .075]), (5.9, bolt + [.03, .115, .070]), (6.6, bolt + [.03, .115, .070]), (7.1, bolt + [.045, .115, .072]), (7.5, bolt + [.03, .115, .070]), (8.4, bolt + [.03, .115, .070]), (9.1, bolt + [.075, .115, .070]), (10.2, bolt + [.075, .115, .070]), (10.7, hole + [-.02, .0, .13]), (11.2, hole + [0, 0, .02]), (12, [-.19, 1.26, -.02])])
    pat = np.abs(np.sin(2 * np.pi * t * 1.9)) * path(t, [(0, 0.), (1.7, 0.), (2.0, 1.), (3.0, 1.), (3.2, 0.), (4.2, 0.), (4.6, 1.), (5.5, 1.), (5.8, 0.), (12, 0.)]); at = at + np.stack([.004 * w(3), .004 * w(4), .003 * w(5) + .022 * pat], 1)
    aim = row(t, [(0, [0, .1, 1.]), (1.1, [.05, .1, 1.]), (1.9, [.95, -.25, -.05]), (3.1, [.95, -.45, -.05]), (3.7, [-.1, .35, .9]), (4.4, [-.70, -.6, -.05]), (5.2, [-.45, -1., -.12]), (5.9, [-.22, -1., -.18]), (9.1, [-.40, -1., -.18]), (10.2, [-.40, -1., -.18]), (10.7, [0, -.1, 1.]), (12, [0, .1, 1.])]); palm = row(t, [(0, [.2, -1., 0]), (1.1, [.3, -1., .1]), (1.9, [.0, -.05, -1.]), (3.1, [.0, -.05, -1.]), (3.7, [-.4, -.9, .1]), (4.4, [0, .05, -1.]), (9.1, [.1, .05, -1.]), (10.2, [.1, .05, -1.]), (10.7, [.2, -1., 0]), (12, [.2, -1., 0])])
    c.limb('upperarm_r', at, [-.55, -.8, -.2], (aim, palm)); d = 9 * w(9, 10, 26) * path(t, [(0, .3), (1.6, 1.), (5.6, 1.), (6, .15), (10, .1), (12, .3)]); k = row(t, [(0, (22, 30, 18)), (.9, (20, 26, 14)), (1.3, (2, 4, 4)), (1.9, (4, 8, 6)), (3.1, (6, 12, 8)), (3.7, (0, 4, 4)), (4.6, (6, 12, 8)), (5.9, (8, 22, 14)), (6.5, (26, 46, 26)), (7.1, (30, 50, 28)), (7.6, (20, 40, 22)), (8.3, (34, 54, 30)), (10.1, (34, 54, 30)), (10.6, (16, 22, 12)), (12, (20, 28, 16))]); c.open('r').curl('r', (k[:, 0] + d, k[:, 1] - .6 * d, k[:, 2]), 3); jaw(c, 3 + 0 * t); soften(c, ('upperarm_r',), 2); q = c.joints(); f = (hole[2] - q['lowerarm_r'][:, 2]) / (q['hand_r'][:, 2] - q['lowerarm_r'][:, 2]); on = (t > 1.2) & (t < 10.3); x = (q['lowerarm_r'] + (q['hand_r'] - q['lowerarm_r']) * f[:, None] - hole)[on]; print('arm crosses the door', x.min(0).round(3), x.max(0).round(3), 'from the middle of the hole'); out('Reach_Bolt', c, found=5.9, slip=7.2, slide=[8.4, 9.1], hole=list(HOLE), bolt=list(BOLT))


BARS = .30  # how far the bars are ahead of her


def daughter(b, get, out, walk, jaw, one, two):
    """Kayla: cold, quick, and looking straight at you."""
    cold = lambda t, T, k=1.: k * .55 * wobble(t, T, 77, int(7 * T), int(11 * T)) * (.35 + .65 * np.clip(wobble(t, T, 78, 1, 3) + .3, 0, 1))
    def calm(lib, name, T, k): c = get(lib, name, T); n = len(c.t); c.w = {q: slerp(np.repeat(m[:1], n, 0), m, np.full((n, 1), k)) for q, m in c.w.items()}; c.hips = c.hips[:1] * (1 - k) + c.hips * k; return c
    def close(c, w=.085):
        p = c.joints()
        for s, m in (('l', 1), ('r', -1)): f = np.repeat([[m * w, b.at[f'foot_{s}'][1], (.03 if s == 'r' else -.02)]], len(c.t), 0); c.limb(f'thigh_{s}', f, [m * .1, 0, 1.], None); [c.w.__setitem__(q, np.repeat((turn(Y, m * 9.) @ b.R[q])[None], len(c.t), 0)) for q in (f'foot_{s}', f'ball_{s}')]
        return c
    shiver = lambda c, T, k=1.: [c.bend('spine_03', X, cold(c.t, T, k)), c.bend('head', Z, .8 * cold(c.t, T, k))] and c
    # arms wrapped round herself
    T = 6.; c = close(calm(one, 'Idle_Loop', T, .5)); t = c.t; c.bend('spine_01', X, 3); c.bend('spine_03', X, 7); c.bend('neck_01', X, 3); c.bend('head', X, -9 + 2 * wobble(t, T, 5, 1, 2)); c.bend('head', Y, 7 * wobble(t, T, 6, 1, 2)); shiver(c, T); p = c.joints(); chest = p['spine_05']; rub = .012 * np.sin(2 * np.pi * t * .5)
    c.limb('upperarm_l', chest + np.stack([-.055 + 0 * t, -.150 + rub, .175 + 0 * t], 1), [.75, -.8, .15], ([-.92, .22, -.18], [-.15, -.1, -1.])); c.limb('upperarm_r', chest + np.stack([.050 + 0 * t, -.105 - rub, .215 + 0 * t], 1), [-.75, -.8, .15], ([.92, .25, -.22], [.15, -.1, -1.])); [c.open(s).curl(s, (18, 26, 16)) for s in 'lr']; jaw(c, .6 + .5 * np.abs(cold(t, T))); out('Idle_A', c)
    T = 6.; c = close(calm(one, 'Idle_Loop', T, .7)); t = c.t; c.bend('spine_03', X, 3); c.bend('head', X, -4); c.bend('head', Y, 6 * wobble(t, T, 6, 1, 2)); c.bend('head', Z, 3 * wobble(t, T, 7, 1, 2)); [c.open(s).curl(s, (14, 20, 12)) for s in 'lr']; jaw(c, 0 * t); out('Idle_B', c)
    for names, src, T, n in ((('Walk_B', 'Walk_C'), 'Walk_Loop', 4., 3), (('Run_A',), 'Jog_Fwd_Loop', 2.8, 3)):
        c = get(one, src, T, n); t = c.t; c.bend('spine_03', X, 4); c.bend('spine_01', Z, 2.0 * np.sin(2 * np.pi * n * t / T)); c.bend('head', X, -5); c.bend('head', Y, 6 * wobble(t, T, 9, 1, 2)); [c.open(s).curl(s, (16, 24, 14)) for s in 'lr']; jaw(c, (4 if n == 3 and T < 3 else 1) + 0 * t); ground(c)
        for q in names: walk(q, c)
    # at the bars
    def hold(c, s, m, x=.115, y=1.24): n = len(c.t); c.limb(f'upperarm_{s}', np.repeat([[m * x, y - .055, BARS - .035]], n, 0), [m * .8, -.7, -.3], ([m * -.35, .85, .30], [m * -.35, -.15, 1.])); c.open(s).curl(s, (52, 62, 40)); return c
    def stood(T, near=1.): c = close(calm(one, 'Idle_Loop', T, .5)); c.bend('spine_01', X, 4 * near); c.bend('spine_03', X, 5 * near); c.bend('neck_01', X, 3 * near); c.bend('head', X, -11 * near); return c
    T = 6.; c = stood(T); t = c.t; c.bend('head', Z, 4 * wobble(t, T, 7, 1, 2)); c.bend('head', Y, 4 * wobble(t, T, 8, 1, 2)); shiver(c, T); [hold(c, s, m) for s, m in (('l', 1), ('r', -1))]; jaw(c, 1. + .5 * np.abs(cold(t, T))); out('Bars_A', c, bars=BARS)
    # her hand comes through to you and stays there; with a shell in it, Give opens the fingers
    for name, T, up in (('Bars_Reach', 5., 0), ('Give', 4., 1)):
        c = stood(T, 1. - .4 * up); t = c.t; k = path(t, [(0, 0.), (.2, 0.), (1.1, 1.), (T, 1.)]); u = k[:, None]; p = c.joints(); rest = p['hand_r'] if up else np.repeat([[-.115, 1.185, BARS - .035]], len(t), 0); far = np.array([-.05, 1.17, .50]) + np.stack([.004 * wobble(t, T, 3, 2, 6), .005 * wobble(t, T, 4, 2, 6), .004 * wobble(t, T, 5, 2, 6)], 1); a0, p0 = (np.array([-.1, -1., .2]), np.array([1., 0, 0])) if up else (np.array([.35, .85, .30]), np.array([.35, -.15, 1.])); a1, p1 = np.array([.12, .10 if up else .02, 1.]), np.array([.25, 1., .05]) if up else np.array([.9, .35, 0])
        c.bend('spine_03', Y, 10 * k); c.bend('head', Y, -9 * k); c.limb('upperarm_r', rest * (1 - u) + far * u + np.array([-.05, .02, 0]) * np.sin(np.pi * u), [-.7, -.8, -.1], (unit(a0 * (1 - u) + a1 * u), unit(p0 * (1 - u) + p1 * u))); f = path(t, [(0, 60.), (1.2, 62.), (1.9, 12.), (T, 12.)]) if up else path(t, [(0, 52.), (.45, 8.), (1.2, 6.), (T, 8.)]); c.open('r').curl('r', (f, 1.1 * f + 4, .7 * f + 3), 3)
        if not up: hold(c, 'l', 1)
        else: c.open('l').curl('l', (14, 20, 12))
        jaw(c, 1.5 + 0 * t); soften(c, ('upperarm_r',), 2); out(name, c, there=1.1)
    # two knocks
    T = 2.; c = stood(T); t = c.t; hits = (.55, .92); r = sum(np.exp(-((t - h) / .075) ** 2) for h in hits); u = path(t, [(0, 0.), (.35, 1.), (1.15, 1.), (1.9, 0.), (2, 0.)])[:, None]; at = np.array([-.17, 1.33, BARS - .115]) + np.stack([0 * t, 0 * t, -.085 + .085 * r], 1); hold(c, 'l', 1); c.limb('upperarm_r', np.array([-.115, 1.185, BARS - .035]) * (1 - u) + at * u, [-.8, -.7, -.2], (unit(np.array([.35, .85, .30]) * (1 - u) + np.array([.1, .35, 1.]) * u), unit(np.array([.35, -.15, 1.]) * (1 - u) + np.array([.6, -.8, .2]) * u))); c.open('r').curl('r', (62, 72, 48)); c.bend('head', Y, 10 * u[:, 0]); jaw(c, 0 * t); out('Knock', c, hits=list(hits))
    # on the floor of the cage, knees drawn up
    T = 6.; c = calm(one, 'Sitting_Idle_Loop', T, .3); t = c.t; n = len(t); c.hips = np.repeat([[0, .125, 0.]], n, 0); c.bend('spine_01', X, 10); c.bend('spine_03', X, 12); c.bend('neck_01', X, 6); c.bend('head', X, -14 + 3 * wobble(t, T, 5, 1, 2)); c.bend('head', Z, 6 * wobble(t, T, 6, 1, 2)); shiver(c, T)
    for s, m in (('l', 1), ('r', -1)): c.limb(f'thigh_{s}', np.repeat([[m * .085, b.at[f'foot_{s}'][1], .40 + (.03 if s == 'l' else 0)]], n, 0), [m * .05, 1., .2], None); [c.w.__setitem__(q, np.repeat((turn(Y, m * 8.) @ b.R[q])[None], n, 0)) for q in (f'foot_{s}', f'ball_{s}')]
    knees = c.joints(); [c.limb(f'upperarm_{s}', (knees['calf_l'] + knees['calf_r']) / 2 + np.array([m * .10, -.11 + .03 * m, .075 + .02 * m]), [m * .9, -.3, .1], ([m * -1., -.1, .12], [0, -.25, -1.])) for s, m in (('l', 1), ('r', -1))]; [c.open(s).curl(s, (22, 30, 18)) for s in 'lr']; jaw(c, .6 + .5 * np.abs(cold(t, T))); out('Sit_Floor', c)


def finish(info, who): open(os.path.join(os.environ['OUT'], who + '.json'), 'w').write(json.dumps(info))


HEAVE = .7


def crawl(b, out, info, look, who):
    """Face down, legs dead behind it, pulled along by the hands."""
    def prone(t, chest, hips=.115):
        c = Clip(b, {n: np.repeat((turn(X, 84) @ b.R.get(n, np.eye(3)))[None], len(t), 0) if n != 'root' else np.repeat(np.eye(3)[None], len(t), 0) for n in ['root'] + b.names}, np.repeat([[0, hips, -.38]], len(t), 0), t); up = np.broadcast_to(chest, t.shape)
        for n, k in (('spine_01', .30), ('spine_02', .25), ('spine_03', .2), ('spine_04', .15), ('spine_05', .1)): c.bend(n, X, -up * k)
        return c
    def legs(c, push, sway):
        """The left one is broken and drags; the right one is drawn up under one arm's pull and pushes with the other's."""
        p = c.joints()
        for s, m in (('l', 1), ('r', -1)):
            k = push if s == 'r' else push * 0; hip = p[f'thigh_{s}']; far = np.stack([hip[:, 0] + m * (.06 + .20 * k) + sway, .062 + 0 * k, hip[:, 2] - b.legs * (.95 - .46 * k)], 1); c.limb(f'thigh_{s}', far, np.stack([m * (.7 + k), -.45 + .25 * k, .2 * k], 1), (np.stack([m * .35 + 0 * k, -.12 + 0 * k, -1 + 0 * k], 1), [m * .55, -.85, 0]))
    def pull(name, T, seed, wild, chest=34, nose=0):
        """He goes in heaves, one to each arm: slowest as the next hand comes down, fastest halfway through its pull. The game moves him the same way (HEAVE in enemy.ts), so a hand on the floor stays there."""
        went = lambda x: x - HEAVE * np.sin(4 * np.pi * x / T) / (4 * np.pi / T)
        n = int(T * FPS); t = np.arange(n + 1) / FPS; w = 2 * np.pi * t / T; speed, duty = .3 * 3 / T, .54; c = prone(t, chest + chest * .15 * np.cos(2 * w) + 3 * wild * wobble(t, T, seed, 1, 4)); c.hips[:, 1] += .010 * np.cos(2 * w + 1); c.hips[:, 0] += .022 * np.sin(w); c.hips[:, 2] += .018 * np.sin(2 * w)
        c.bend('pelvis', Y, -5 * np.sin(w)); c.bend('spine_02', Y, 11 * np.sin(w)); c.bend('spine_04', Z, 10 * np.sin(w + .4)); c.bend('neck_01', X, -30 + nose + 6 * np.cos(2 * w + 2.2)); c.bend('head', X, -30 + nose + 9 * np.cos(2 * w + 2.6)); c.bend('neck_01', Y, -9 * np.sin(w)); j = wild * (jerk(t, T, T * .3, .2) - .8 * jerk(t, T, T * .42, .2)); c.bend('head', Z, 16 + 10 * wobble(t, T, seed + 1, 1, 4) + 20 * j); p = c.joints(); beat = (t / T + .5) % 1; legs(c, ease(np.clip((beat - .10) / .36, 0, 1)) * (1 - ease(np.clip((beat - .54) / .30, 0, 1))), .02 * np.sin(w))
        for s, m, o in (('l', 1, 0.), ('r', -1, .5)):
            u = (t / T + o) % 1; hold = u < duty; a = p[f'upperarm_{s}'].mean(0); z1 = .47; z0 = z1 - speed * duty * T; k = np.clip((u - duty) / (1 - duty), 0, 1); z0 = z1 - speed * went(duty * T); z = np.where(hold, z1 - speed * went(u * T), z0 + (z1 - z0) * ease(k)); y = .062 + np.where(hold, 0, .13 * np.sin(np.pi * k) ** 1.6); x = a[0] + m * (.10 + np.where(hold, .02 * u, .13 * np.sin(np.pi * k)))
            tip = np.where(hold, 0, np.sin(np.pi * k)); c.limb(f'upperarm_{s}', np.stack([x, y, a[2] + z], 1), np.stack([m * .95 + 0 * u, 1.05 + 0 * u, -.45 + 0 * u], 1), (np.stack([m * -.12 + 0 * u, -.10 - .6 * tip, 1 - .3 * tip], 1), [0, -1., -.1])); c.curl(s, (-14 + 6 * wobble(t, T, seed + 40 + m, 1, 3), np.where(hold, 36 + 14 * u, 36 + 14 * (1 - k)), 30), 9)
        c.bend('jaw', X, 15 + 7 * wobble(t, T, seed + 2, 1, 4) + 12 * np.maximum(j, 0)); soften(c, ('upperarm_l', 'upperarm_r', 'head'), 2, True); out(name, c, speed=round(speed, 3), lands=[0.0, round(T / 2, 3)])
    pull('Belly_Crawling_A', 3., 5, .5); pull('Belly_Crawling_B', 3., 15, 1.); pull('Belly_Crawling_Low', 3., 5, .5, 13, 6)
    T = 6.; t = np.arange(int(T * FPS) + 1) / FPS; br = np.sin(2 * np.pi * t * 2 / T); c = prone(t, 11 + 2.5 * br); j = jerk(t, T, 4.1) - .6 * jerk(t, T, 4.22); c.bend('neck_01', X, -12 - 3 * br - 16 * j); c.bend('head', X, -12 - 14 * j); c.bend('head', Y, 30 + 8 * wobble(t, T, 2, 1, 2) - 26 * j); p = c.joints(); legs(c, 0 * t + .1, 0 * t)
    for s, m in (('l', 1), ('r', -1)): a = p[f'upperarm_{s}'].mean(0); c.limb(f'upperarm_{s}', a * [1, 0, 1] + np.stack([m * .16 + 0 * t, 0.058 + 0 * t, (.30 if s == 'l' else .16) + .012 * j], 1), [m * 1., .7, -.4], ([m * -.25, -.10, 1.], [0, -1., -.05])); c.curl(s, (-12, 34, 30), 7)
    c.bend('jaw', X, 9 + 3 * br + 12 * np.maximum(j, 0)); out('Laying_Idle_A', c)
    # In the air: both arms out, everything open.
    T = 1.2; t = np.arange(int(T * FPS) + 1) / FPS; w = 2 * np.pi * t / T; c = prone(t, 40 + 4 * np.sin(w), .2); c.bend('neck_01', X, -30); c.bend('head', X, -34 + 6 * np.sin(2 * w)); c.bend('head', Z, 12 * np.sin(w + 1)); p = c.joints(); legs(c, .5 + .5 * np.sin(2 * w), .02 * np.sin(w))
    for s, m in (('l', 1), ('r', -1)): c.limb(f'upperarm_{s}', p[f'upperarm_{s}'] + np.stack([m * (.10 + .04 * np.sin(2 * w + m)), .06 + .07 * np.sin(2 * w + m * 1.5), .47 + .03 * np.cos(2 * w + m)], 1), [m * .9, .2, -.5], ([m * -.15, .15, 1.], [0, -.9, .5])); c.curl(s, (4, 30, 26), 12)
    c.bend('jaw', X, 34 + 4 * np.sin(2 * w)); out('Leap_A', c); finish(info, who)


def arm(g, h, R, who, look):
    """Arlie's arm on its own. Pose: how it is held at rest, with the hand open ahead of him."""
    base = os.environ.get('MOTION', 'raw/motion'); b = Body(h, R); info = {}
    n = 1; w = {k: np.tile(R[k], (2, 1, 1)) for k in b.names}; w['root'] = np.tile(np.eye(3), (2, 1, 1)); c = Clip(b, w, np.tile(b.at['pelvis'], (2, 1)), [0, 1.]); c.write(g, 'Rest')
    json.dump(info, open(f"{os.environ['OUT']}/{who}.json", 'w'))
