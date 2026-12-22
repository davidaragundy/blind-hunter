"""Reads MakeHuman's open human (base body, shape changes, clothes, joints, skin weights) and shapes one person out of it. All of that data is CC0."""
import json, os
import numpy as np

HOME = os.environ.get('MAKEHUMAN', 'raw/makehuman/usr/share/makehuman/data')
SIDES = (('l', 'L'), ('r', 'R'))
FINGERS = {'thumb': 1, 'index': 2, 'middle': 3, 'ring': 4, 'pinky': 5}


def bones():
    """name -> (parent, MakeHuman bones that move with it, joint it starts at, joint it points to). Names follow the Unreal mannequin, which the game expects."""
    b = {
        'pelvis': ('root', ['root', 'spine05'], 'spine05____head', 'spine04____head'),
        'spine_01': ('pelvis', ['spine04'], 'spine04____head', 'spine03____head'),
        'spine_02': ('spine_01', ['spine03'], 'spine03____head', 'spine02____head'),
        'spine_03': ('spine_02', ['spine02'], 'spine02____head', 'spine01____head'),
        'spine_04': ('spine_03', ['spine01'], 'spine01____head', 'neck01____head'),
        'spine_05': ('spine_04', [], None, 'neck01____head'),
        'neck_01': ('spine_05', ['neck01', 'neck02'], 'neck01____head', 'neck03____head'),
        'neck_02': ('neck_01', ['neck03'], 'neck03____head', 'head____head'),
        'head': ('neck_02', ['head'], 'head____head', 'head____tail'),
        'jaw': ('head', ['jaw'], 'jaw____head', 'jaw____tail'),
    }
    for s, S in SIDES:
        b[f'clavicle_{s}'] = ('spine_05', [f'clavicle.{S}', f'shoulder01.{S}'], f'clavicle.{S}____head', f'upperarm01.{S}____head')
        b[f'upperarm_{s}'] = (f'clavicle_{s}', [f'upperarm01.{S}', f'upperarm02.{S}'], f'upperarm01.{S}____head', f'lowerarm01.{S}____head')
        b[f'lowerarm_{s}'] = (f'upperarm_{s}', [f'lowerarm01.{S}', f'lowerarm02.{S}'], f'lowerarm01.{S}____head', f'wrist.{S}____head')
        b[f'hand_{s}'] = (f'lowerarm_{s}', [f'wrist.{S}'] + [f'metacarpal{i}.{S}' for i in range(1, 5)], f'wrist.{S}____head', f'finger3-1.{S}____head')
        for f, i in FINGERS.items():
            for k in (1, 2, 3):
                b[f'{f}_0{k}_{s}'] = (f'hand_{s}' if k == 1 else f'{f}_0{k - 1}_{s}', [f'finger{i}-{k}.{S}'], f'finger{i}-{k}.{S}____head', f'finger{i}-{k}.{S}____tail')
        b[f'thigh_{s}'] = ('pelvis', [f'pelvis.{S}', f'upperleg01.{S}', f'upperleg02.{S}'], f'upperleg01.{S}____head', f'lowerleg01.{S}____head')
        b[f'calf_{s}'] = (f'thigh_{s}', [f'lowerleg01.{S}', f'lowerleg02.{S}'], f'lowerleg01.{S}____head', f'foot.{S}____head')
        b[f'foot_{s}'] = (f'calf_{s}', [f'foot.{S}'], f'foot.{S}____head', f'toe1-1.{S}____head')
        b[f'ball_{s}'] = (f'foot_{s}', [f'toe{i}-{k}.{S}' for i in range(1, 6) for k in (1, 2, 3)], f'toe1-1.{S}____head', f'toe1-2.{S}____tail')
    return b


unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Human:
    def __init__(self, shape):
        """shape: {target path: amount}. A leading 'lr:' does both sides."""
        z = np.load(f'{HOME}/3dobjs/base.npz')
        self.co = z['coord'].astype(np.float64).copy(); self.uv = z['texco']; self.fv = z['fvert'].astype(int); self.fu = z['fuvs'].astype(int); self.group = z['group']
        s, ix = z['fgstr'].tobytes().decode(), list(z['fgidx']); self.groups = [s[a:(ix[k + 1] if k + 1 < len(ix) else None)] for k, a in enumerate(ix)]
        T = np.load(f'{HOME}/targets.npz')
        for k, a in shape.items():
            for name in ([k[3:].replace('*', 'l'), k[3:].replace('*', 'r')] if k.startswith('lr:') else [k]):
                np.add.at(self.co, T[f'targets/{name}.index'].astype(int), T[f'targets/{name}.vector'].astype(np.float64) * 1e-3 * a)
        self.skel = json.load(open(f'{HOME}/rigs/default.mhskel')); W = json.load(open(f'{HOME}/rigs/default_weights.mhw'))['weights']
        self.names = ['root'] + list(bones()); self.weights = np.zeros((len(self.co), len(self.names))); used = {}
        for n, (_, src, *_r) in bones().items():
            for m in src: used[m] = n
        def owner(m):
            while m and m not in used: m = self.skel['bones'][m]['parent']
            return used.get(m, 'spine_04')
        for m, w in W.items():
            if not w: continue
            w = np.array(w); i = w[:, 0].astype(int); self.weights[i, self.names.index(owner(m))] += w[:, 1]
        self.weights /= np.maximum(self.weights.sum(1, keepdims=True), 1e-9)

    joint = lambda self, n: self.co[self.skel['joints'][n]].mean(0)

    def group_of_body(self): m = np.zeros(len(self.co), bool); m[np.unique(self.fv[self.group == 0])] = True; return m

    def place(self):
        """Decimetres to metres, feet on the floor, and the joints that go with that."""
        body = np.unique(self.fv[self.group == self.groups.index('body')]); self.floor = self.co[body, 1].min()
        self.co[:, 1] -= self.floor; self.co *= .1; self.co[:, 2] -= self.joint('spine05____head')[2]
        self.head_at, self.tail_at = {'root': np.zeros(3)}, {'root': np.array([0, .1, 0])}
        for n, (_, _s, h, t) in bones().items():
            if h: self.head_at[n] = self.joint(h)
            self.tail_at[n] = self.joint(t)
        a, b = self.head_at['spine_04'], self.tail_at['spine_04']; mid = a * .45 + b * .55; self.tail_at['spine_04'] = mid; self.head_at['spine_05'] = mid
        # the top of the chest is one bone in MakeHuman and two here: shared by height
        i4, i5 = self.names.index('spine_04'), self.names.index('spine_05'); k = np.clip((self.co[:, 1] - (mid[1] - .06)) / .12, 0, 1); k = k * k * (3 - 2 * k); w = self.weights[:, i4].copy(); self.weights[:, i4] = w * (1 - k); self.weights[:, i5] = w * k

    def wear(self, folder, name):
        """A piece of clothing (or teeth, or hair) laid on this body: points, uvs, faces, weights and the skin it hides."""
        f = f'{HOME}/{folder}/{name}'; z = np.load(f'{f}/{name}.npz'); refs, offs, hide, scale, mode = [], [], [], [1, 1, 1], ''
        for line in open(f'{f}/{name}.mhclo'):
            p = line.split()
            if not p or p[0].startswith('#'): continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): a = 'xyz'.index(p[0][0]); scale[a] = abs(self.co[int(p[1]), a] - self.co[int(p[2]), a]) / float(p[3]); continue
            if p[0] == 'verts': mode = 'v'; continue
            if p[0] == 'delete_verts': mode = 'd'; continue
            if mode == 'v':
                if not p[0].lstrip('-').isdigit(): mode = '' if refs else 'v'; continue
                if len(p) == 1: refs.append(([int(p[0])] * 3, [1, 0, 0])); offs.append([0, 0, 0])
                else: refs.append(([int(x) for x in p[:3]], [float(x) for x in p[3:6]])); offs.append([float(x) for x in p[6:9]] if len(p) > 8 else [0, 0, 0])
            elif mode == 'd':
                k = 0
                while k < len(p):
                    if k + 2 < len(p) and p[k + 1] == '-': hide += range(int(p[k]), int(p[k + 2]) + 1); k += 3
                    else: hide.append(int(p[k])); k += 1
        i = np.array([r[0] for r in refs]); w = np.array([r[1] for r in refs]); co = (self.co[i] * w[..., None]).sum(1) + np.array(offs) * np.array(scale)
        W = np.clip((self.weights[i] * w[..., None]).sum(1), 0, None); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
        return {'co': co, 'uv': z['texco'], 'fv': z['fvert'].astype(int), 'fu': z['fuvs'].astype(int), 'w': W, 'hide': np.array(sorted(set(hide)), int), 'dir': f}

    def rest(self):
        """Every bone's turn at rest, the same way round as the mannequin's: x along the bone (against it for the left leg and right arm), z forward."""
        R = {'root': np.eye(3)}; fwd = np.array([0, 0, 1.])
        for n in bones():
            d = unit(self.tail_at[n] - self.head_at[n]); flip = n.endswith('_r') and not n.startswith(('thigh', 'calf', 'foot', 'ball')) or n.endswith('_l') and n.startswith(('thigh', 'calf', 'foot')); x = -d if flip else d
            f = np.array([0, 1., 0]) if n.startswith(('ball', 'jaw')) else fwd; f = -f if n.endswith('_r') else f
            y = unit(np.cross(f, x)); R[n] = np.stack([x, y, np.cross(x, y)], 1)
        return R


def triangles(fv, fu):
    """Quads to triangles; MakeHuman writes a triangle as a quad with a corner twice."""
    a = np.concatenate([fv[:, [0, 1, 2]], fv[:, [0, 2, 3]]]); b = np.concatenate([fu[:, [0, 1, 2]], fu[:, [0, 2, 3]]]); ok = (a[:, 0] != a[:, 1]) & (a[:, 1] != a[:, 2]) & (a[:, 0] != a[:, 2]); return a[ok], b[ok]


def normals(co, tri):
    n = np.zeros_like(co); c = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
    for k in range(3): np.add.at(n, tri[:, k], c)
    return unit(n)


def smooth(fv, fu, uv, *data):
    """One round of Catmull-Clark: each face becomes four and the surface rounds off. uv is only split, so textures painted on the coarse body still fit. Returns faces, uv faces, uvs, then each of data (one row per point)."""
    n, m = [len(d) for d in data][0], len(fv); X = np.concatenate([np.asarray(d, float).reshape(n, -1) for d in data], 1); F = X[fv].mean(1)
    def edges(f, count):
        a, b = f, np.roll(f, -1, 1); key = np.minimum(a, b) * count + np.maximum(a, b); u, i = np.unique(key, return_inverse=True); return np.stack([u // count, u % count], 1), i.reshape(f.shape)
    e, ei = edges(fv, n); near = np.zeros((len(e), X.shape[1])); used = np.zeros(len(e)); np.add.at(near, ei.ravel(), np.repeat(F, 4, 0)); np.add.at(used, ei.ravel(), 1); half = X[e].mean(1); inner = (used == 2)[:, None]; E = np.where(inner, (X[e].sum(1) + near) / 4, half)
    own = np.zeros(n); fs = np.zeros_like(X); np.add.at(own, fv.ravel(), 1); np.add.at(fs, fv.ravel(), np.repeat(F, 4, 0)); real = e[:, 0] != e[:, 1]; c = np.zeros(n); ms = np.zeros_like(X); rim = np.zeros(n); rs = np.zeros_like(X)
    for k in (0, 1): np.add.at(c, e[real, k], 1); np.add.at(ms, e[real, k], half[real]); o = real & (used == 1); np.add.at(rim, e[o, k], 1); np.add.at(rs, e[o, k], half[o])
    o, k = np.maximum(own, 1)[:, None], np.maximum(c, 3)[:, None]; V = (fs / o + 2 * ms / np.maximum(c, 1)[:, None] + (k - 3) * X) / k; V = np.where((rim == 2)[:, None], X * .5 + rs * .25, V); V = np.where(((own == 0) | (rim > 2) | (rim == 1))[:, None], X, V)
    ue, ui = edges(fu, len(uv)); U = np.concatenate([uv, uv[ue].mean(1), uv[fu].mean(1)]); Y = np.concatenate([V, E, F])
    def split(f, i, count, ends): q = np.arange(m) + count + ends; return np.concatenate([np.stack([f[:, k], count + i[:, k], q, count + i[:, k - 1]], 1) for k in range(4)])
    out, at = [], 0
    for d in data: w = np.asarray(d).reshape(n, -1).shape[1]; out.append(Y[:, at:at + w]); at += w
    return (split(fv, ei, n, len(e)), split(fu, ui, len(uv), len(ue)), U, *out)
