"""Moves for people who are already built, laid on the very bones in their game file, so nothing of how they look is touched and MakeHuman isn't needed: MOTION=<folder with the two Quaternius libraries> python3 tools/enemy/moves.py <out folder> [names]. Then node tools/enemy/moves.mjs <out folder> puts them into public/assets/people."""
import json, os, struct, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import motion as M
from motion import X, Y, Z, Body, Clip, Library, blend, bones, ease, gait, ground, jerk, matrix, only, path, quat, slerp, soften, turn, unit, wobble
from glb import Glb


class Built:
    """Where the joints are, and how they are turned, in a finished file."""
    def __init__(self, file):
        b = open(file, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n])['nodes']; up = {c: i for i, k in enumerate(J) for c in k.get('children', [])}; at = {}
        def world(i):
            if i in at: return at[i]
            k = J[i]; m = np.eye(4); m[:3, :3] = matrix(k.get('rotation', [0, 0, 0, 1])); m[:3, 3] = k.get('translation', [0, 0, 0]); at[i] = world(up[i]) @ m if i in up else m; return at[i]
        self.R, self.head_at = {}, {}
        for i, k in enumerate(J):
            if k.get('name') in bones() or k.get('name') == 'root': m = world(i); self.R[k['name']] = m[:3, :3]; self.head_at[k['name']] = m[:3, 3]
        self.tail_at = self.head_at; self.names = [n for n in self.R]


# how a fist sits on a stock: this much of the way to its knuckles points to the muzzle, and this much of the way to its thumb
GRIP_ = (.80, .60)


class Actor:
    def __init__(self, who, one, two):
        self.h = Built(f'public/assets/people/{who}.glb'); self.b = Body(self.h, self.h.R); self.who, self.one, self.two, self.info = who, one, two, {}; h = self.h; names = ['root'] + self.b.names; par = [-1] + [names.index(self.b.par[n]) for n in self.b.names]; self.g = Glb(); W = np.zeros((len(names), 4, 4)); W[:, 3, 3] = 1
        for i, n in enumerate(names): W[i, :3, :3] = h.R[n]; W[i, :3, 3] = h.head_at[n]
        L = np.array([W[i] if par[i] < 0 else np.linalg.inv(W[par[i]]) @ W[i] for i in range(len(names))]); self.g.skeleton(names, par, quat(L[:, :3, :3]), L[:, :3, 3], W)

    def get(self, lib, name, seconds, loops=1, start=0., end=None, still=1.):
        """A borrowed clip, stretched to so many seconds. still: how much of its movement is left."""
        n = int(round(seconds * M.FPS)); d = lib.length(name) if end is None else end; k = np.linspace(0, loops, n + 1); u = np.where(k < loops, k % 1, 1.); c = self.b.borrow(lib, name, start + u * (d - start)); c.t = np.linspace(0, seconds, n + 1); c.travel = np.zeros_like(c.hips)
        if still < 1: c.w = {q: slerp(np.repeat(m[:1], n + 1, 0), m, np.full((n + 1, 1), still)) for q, m in c.w.items()}; c.hips = c.hips[:1] * (1 - still) + c.hips * still
        return c

    def warp(self, lib, name, t, keys):
        """A borrowed clip whose own seconds are given at certain moments of ours."""
        c = self.b.borrow(lib, name, np.interp(t, *zip(*keys))); c.t = t; c.travel = np.zeros_like(c.hips); return c

    def out(self, name, c, **more): c.write(self.g, name); self.info[name] = {'seconds': round(float(c.t[-1]), 3), **more}

    def walk(self, name, c, back=False):
        hits, speed = gait(c); self.out(name, c, lands=[round(a, 3) for a, _ in hits], feet=''.join(s for _, s in hits), speed=round(abs(speed), 3))

    def stand(self, c, w=.1, open_=9., split=.03):
        """Both feet flat where they are, whatever the hips do."""
        p = c.joints(); n = len(c.t)
        for s, m in (('l', 1), ('r', -1)):
            c.limb(f'thigh_{s}', np.repeat([[m * w, self.b.at[f'foot_{s}'][1], split if s == 'l' else -split]], n, 0), [m * .12, 0, 1.], None); [c.w.__setitem__(q, np.repeat((turn(Y, m * open_) @ self.b.R[q])[None], n, 0)) for q in (f'foot_{s}', f'ball_{s}')]
        return c

    def hand(self, c, s, at, way, up, pole=None, curl=None, spread=0):
        """at: where the wrist is; way: where the knuckles point; up: where the palm looks."""
        m = 1 if s == 'l' else -1; c.limb(f'upperarm_{s}', np.asarray(at, float) + 0 * c.hips, pole if pole is not None else [m * .8, -.6, -.4], (way, up))
        if curl is not None: c.open(s).curl(s, curl, spread)
        return c

    def gun(self, c, at, way, top, left=.36, elbow=None, off=None):
        """A long gun in both hands. at: where his right fist is on the stock, way: the muzzle, top: its upper side; left: how far along the other hand holds it, None for one hand. off: that hand comes away by so much, 0 to 1 (it is then where the clip had it)."""
        n = len(c.t); full = lambda v: np.broadcast_to(np.asarray(v, float), (n, 3)); at, d = full(at), unit(full(way)); u = full(top); u = unit(u - (u * d).sum(1, keepdims=True) * d); side = np.cross(u, d); w, palm = GRIP_[0] * d - GRIP_[1] * u, side
        self_ = c.limb('upperarm_r', at - w * .088 - palm * .030, elbow if elbow is not None else [-.55, -.45, -.75], (w, palm)); c.open('r').curl('r', (46, 60, 44)); c.wring()
        # where the gun is by then, from the hand that has it
        p, q, l = self.held(c); d, u = q[:, :, 1], q[:, :, 2]; side = np.cross(u, d)
        if left is not None:
            was = Clip(self.b, dict(c.w), c.hips, c.t, c.travel); w = unit(.62 * d - .72 * side); palm = unit(u + .25 * side); c.limb('upperarm_l', p + d * left + u * .022 - w * .078 - palm * .024, [.6, -.8, -.1], (w, palm)); c.open('l').curl('l', (30, 50, 38))
            if off is not None: k = arc(c, was, 'l', 1 - np.asarray(off, float)); c.w = k.w
        return c

    def held(self, c):
        """The gun in his right hand: where, how it is turned (columns: his right, the muzzle, the top), and the same as his hand sees it."""
        h = c.joints()['hand_r']; B = self.b; e = B.at['hand_r']; k = unit(B.at['middle_01_r'] - e); pl = np.cross(B.at['index_01_r'] - e, B.at['pinky_01_r'] - e); pl = unit(pl - (pl @ k) * k); R = B.R['hand_r'].T; w, palm = c.w['hand_r'] @ (R @ k), c.w['hand_r'] @ (R @ pl); t = np.cross(w, palm)
        d = GRIP_[0] * w + GRIP_[1] * t; u = GRIP_[0] * t - GRIP_[1] * w; q = np.stack([np.cross(d, u), d, u], -1); p = h + w * .088 + palm * .030; l = np.swapaxes(c.w['hand_r'], -1, -2); self.fist = (np.einsum('nij,nj->ni', l, p - h)[0], quat(l @ q)[0]); return p, q, l

    def save(self, out):
        if hasattr(self, 'fist'): self.info['gun'] = {'at': [round(float(x), 5) for x in self.fist[0]], 'turn': [round(float(x), 5) for x in self.fist[1]]}
        self.g.save(f'{out}/{self.who}.glb'); open(f'{out}/{self.who}.json', 'w').write(json.dumps(self.info)); print(self.who, ', '.join(f'{k} {v["seconds"]}s' for k, v in self.info.items() if 'seconds' in v))


def bragg(a):
    """Deputy Bragg, a big easy man in his own county: his thumbs live in his belt."""
    one, two, b = a.one, a.two, a.b; hip = b.at['pelvis']; belt = lambda c, s, m: a.hand(c, s, c.hips + np.array([m * .185, .075, .085]), [m * -.55, -.62, .56], [m * -.70, .0, -.70], [m * .9, -.25, -.55], (20, 34, 24), 3)
    def easy(T, seed, still=.5):
        c = a.get(one, 'Idle_Loop', T, still=still); t = c.t; sway = wobble(t, T, seed, 1, 2); c.hips = c.hips + np.stack([.016 * sway, -.006 * np.abs(sway), .006 * wobble(t, T, seed + 1, 1, 2)], 1); a.stand(c, .125, 14, .02); c.bend('spine_01', Z, 1.6 * sway); c.bend('spine_01', X, -3); c.bend('spine_03', Y, 3 * wobble(t, T, seed + 2, 1, 2)); c.bend('head', Y, 9 * wobble(t, T, seed + 3, 1, 2)); c.bend('head', Z, 3 * wobble(t, T, seed + 4, 1, 3)); c.bend('head', X, 2 * wobble(t, T, seed + 5, 1, 3)); return c
    T = 8.; c = easy(T, 11); belt(c, 'l', 1); belt(c, 'r', -1); a.out('Idle_A', c)
    # the light held up by his shoulder, the way they all do
    lamp = lambda c, k=0.: a.hand(c, 'r', c.joints()['upperarm_r'] + np.array([-.075, .030, .165]) + np.stack([.004 * wobble(c.t, c.t[-1], 21, 1, 3), .005 * wobble(c.t, c.t[-1], 22, 1, 3), 0 * c.t], 1), [.10, .97, .20], [1., -.08, .12], [-.55, -.85, -.1], (62, 74, 46))
    T = 8.; c = easy(T, 31); belt(c, 'l', 1); lamp(c); a.out('Idle_Torch', c)
    # a hand up: evening
    T = 3.; c = easy(T, 51, .3); t = c.t; belt(c, 'l', 1); belt(c, 'r', -1); base = c.joints()['hand_r'].copy(); r = easy(T, 51, .3); belt(r, 'l', 1); p = r.joints(); w = np.sin(2 * np.pi * 1.5 * (t - .8)) * path(t, [(0, 0.), (.75, 0.), (.95, 1.), (1.6, .7), (1.95, 0.), (3, 0.)]); a.hand(r, 'r', p['upperarm_r'] + np.array([-.17, -.015, .27]) + np.stack([-.022 * w, 0 * t, 0 * t], 1), np.stack([-.10 - .22 * w, 1. + 0 * t, .16 + 0 * t], 1), [.18, -.12, 1.], [-.8, -.75, -.1], (8, 14, 9), 4); k = path(t, [(0, 0.), (.12, 0.), (.72, 1.), (1.95, 1.), (2.75, 0.), (3, 0.)]); r = arc(r, c, 'r', k); r.bend('head', X, path(t, [(0, 0.), (.6, 0.), (.85, 6.), (1.2, -1.), (3, 0.)])); a.out('Wave', r)
    # over there: a loose arm, two fingers, his eyes on you
    T = 3.4; c = easy(T, 71, .3); t = c.t; belt(c, 'l', 1); belt(c, 'r', -1); r = easy(T, 71, .3); belt(r, 'l', 1); p = r.joints(); beat = path(t, [(0, 0.), (.95, 0.), (1.15, 1.), (1.4, .0), (1.6, .7), (1.9, 0.), (3.4, 0.)]); a.hand(r, 'r', p['upperarm_r'] + np.array([-.25, -.05, .38]) + beat[:, None] * np.array([-.02, .015, .05]), [-.52, .10, .85], [.50, -.82, .32], [-.6, -.9, -.2], (52, 66, 40)); [r.bend(f'index_0{j}_r', ax(r, 'r'), -d) for j, d in ((1, 50), (2, 60), (3, 36))]; k = path(t, [(0, 0.), (.1, 0.), (.75, 1.), (2.2, 1.), (3.1, 0.), (3.4, 0.)]); r = arc(r, c, 'r', k); r.bend('head', Y, -26 * path(t, [(0, 0.), (.3, 0.), (.8, 1.), (1.5, 1.), (2., 0.), (3.4, 0.)])); r.bend('spine_03', Y, -7 * k); a.out('Point', r)
    c = a.get(one, 'Walk_Loop', 4., 3); t = c.t; c.bend('spine_01', X, -3); c.bend('spine_03', Z, 2 * np.sin(2 * np.pi * 3 * t / 4)); [c.open(s).curl(s, (18, 26, 15)) for s in 'lr']; ground(c); a.walk('Walk_B', c); a.walk('Walk_C', c)
    # palms out, two steps back
    T = 2.4; n = int(T * M.FPS); t = np.arange(n + 1) / M.FPS; L = one.length('Walk_Loop'); c = a.warp(one, 'Walk_Loop', t, [(0, L * .5), (T, -L * .5 + L)] if False else [(0, L), (2.0, .0), (T, .0)]); base = easy(T, 91, .3); belt(base, 'l', 1); belt(base, 'r', -1); step_ = path(t, [(0, 0.), (.3, 1.), (1.75, 1.), (2.15, 0.), (T, 0.)]); c = blend(base, c, step_); ground(c); p = c.joints(); k = path(t, [(0, 0.), (.42, 1.), (T, 1.)])
    r = Clip(b, dict(c.w), c.hips.copy(), t); [a.hand(r, s, p[f'upperarm_{s}'] + np.array([m * .10, -.10, .36]) + np.array([0, .012, 0]) * wobble(t, T, 95, 2, 5)[:, None], [m * .10, .92, .30], [m * -.10, -.22, 1.], [m * .8, -.8, -.1], (10, 16, 10), 5) for s, m in (('l', 1), ('r', -1))]; h = c
    for s in 'lr': r = arc(r, h, s, k)
    r.bend('spine_03', X, -6 * k); r.bend('head', X, 5 * k); a.out('Back_Off', r, moves=.95, over=1.9)
    # Shot in the chest from the front, hands still up: it folds him, he goes back on his heels, one step, another, and there is no floor under the third. From `over` on he belongs to the physics: enemy.drop().
    T = 1.3; n = int(T * M.FPS); t = np.arange(n + 1) / M.FPS; last = lambda c: Clip(b, {q: np.repeat(m[-1:], n + 1, 0) for q, m in c.w.items()}, np.repeat(c.hips[-1:], n + 1, 0), t); c = last(r); feet = c.joints(); hit = path(t, [(0, 0.), (.06, 1.), (.32, .55), (.7, .1), (T, 0.)]); back = path(t, [(0, 0.), (.12, .06), (.45, .36), (.8, .66), (T, 1.02)]); fall = path(t, [(0, 0.), (.5, 0.), (T, 1.)])
    c.hips = c.hips + np.stack([.02 * hit, -.07 * hit - .10 * fall, -back], 1); c.bend('pelvis', X, 10 * hit - 34 * fall); c.bend('pelvis', Y, -9 * hit); c.bend('spine_01', X, 16 * hit - 6 * fall); c.bend('spine_03', X, 17 * hit - 6 * fall); c.bend('spine_03', Y, -16 * hit); c.bend('neck_01', X, path(t, [(0, 0.), (.07, -8.), (.16, 20.), (.5, 14.), (.9, -4.), (T, 16.)])); c.bend('head', X, path(t, [(0, 0.), (.07, -10.), (.18, 16.), (.5, 8.), (.9, -6.), (T, 10.)])); c.bend('head', Z, 9 * hit)
    for s, m, keys in (('r', -1, [(0, 0.), (.08, 0.), (.36, -.50), (.80, -.50), (1.12, -1.16), (T, -1.24)]), ('l', 1, [(0, 0.), (.42, 0.), (.76, -.92), (T, -.92)])): # which foot catches him, and when
        z = path(t, keys); go = np.gradient(z, t); f = feet[f'foot_{s}'] + np.stack([m * .03 * np.minimum(1, -z * 3), np.minimum(.13, .032 * np.abs(go)), z], 1); c.limb(f'thigh_{s}', f, [m * .2, .1, 1.], None); pitch = np.where(np.abs(go) > .2, 14., 0.); pitch = np.convolve(np.pad(pitch, 3, mode='edge'), np.hanning(9)[1:-1] / np.hanning(9).sum(), 'valid'); [c.w.__setitem__(q, turn(X, pitch) @ np.repeat((turn(Y, m * 12.) @ b.R[q])[None], n + 1, 0)) for q in (f'foot_{s}', f'ball_{s}')]
    p = c.joints(); was = Clip(b, dict(c.w), c.hips, t); chest = p['spine_04']; clutch = Clip(b, dict(c.w), c.hips, t)
    a.hand(clutch, 'r', chest + np.array([-.085, -.03, .205]), [.95, .16, .02], [-.05, -.05, -1.], [-.8, -.6, .1], (26, 34, 20)); a.hand(clutch, 'l', p['upperarm_l'] + np.stack([.34 + .1 * fall, -.10 + .30 * fall, .22 - .05 * fall], 1), [.55, .55, .45], [.1, -.45, .85], [.6, -.6, -.6], (14, 18, 12), 6); c = clutch
    for s, u in (('r', path(t, [(0, 0.), (.05, 0.), (.36, 1.), (T, 1.)])), ('l', path(t, [(0, 0.), (.04, 0.), (.42, 1.), (T, 1.)]))): c = arc(c, was, s, u)
    soften(c, ('upperarm_r', 'upperarm_l'), 1); c.bend('jaw', X, path(t, [(0, 0.), (.08, 14.), (.6, 9.), (T, 12.)])); a.out('Shot', c, over=1.0, moves=1.0)


def randy(a):
    """Randy and the double barrel. He has had it since he was nine."""
    one, two, b = a.one, a.two, a.b; hy = b.at['pelvis'][1]
    def base(T, seed, still=.5, w=.13, split=.10):
        c = a.get(one, 'Idle_Loop', T, still=still); t = c.t; c.hips = c.hips + np.stack([.008 * wobble(t, T, seed, 1, 2), 0 * t - .02, 0 * t], 1); a.stand(c, w, 16, split); c.bend('spine_01', X, 4); c.bend('spine_03', X, 6); c.bend('spine_03', Y, -14); c.bend('neck_01', X, 5); c.bend('neck_01', Y, 7); c.bend('head', X, -9 + 1.5 * wobble(t, T, seed + 1, 1, 3)); c.bend('head', Y, 6 + 1.5 * wobble(t, T, seed + 2, 1, 2)); return c
    def hip(c, seed, amount=1.):
        """At his hip, on your ribs."""
        t = c.t; T = float(t[-1]); k = amount * np.stack([.004 * wobble(t, T, seed, 1, 4), .006 * wobble(t, T, seed + 1, 1, 3), 0 * t], 1); return c.hips + np.array([-.185, .165, .115]) + k, np.stack([.13 + .012 * wobble(t, T, seed + 2, 1, 4), .06 + .012 * wobble(t, T, seed + 3, 1, 4), 1. + 0 * t], 1)
    T = 6.; c = base(T, 11); p, d = hip(c, 21); a.gun(c, p, d, Y); a.out('Aim_Idle', c)
    # one barrel
    T = .9; c = base(T, 11, 0.); t = c.t; kick = path(t, [(0, 0.), (.045, 1.), (.16, .72), (.5, .1), (T, 0.)]); c.bend('spine_01', X, -4 * kick); c.bend('spine_03', X, -5 * kick); c.bend('spine_03', Y, -7 * kick); c.bend('head', X, 7 * kick); p, d = hip(c, 21, 0.); d = d + kick[:, None] * np.array([-.05, .24, 0]); a.gun(c, p + kick[:, None] * np.array([-.01, .022, -.075]), d, Y); a.out('Aim_Fire', c)
    c = a.get(one, 'Walk_Loop', 4., 3); t = c.t; c.bend('spine_01', X, 5); c.bend('spine_03', X, 6); c.bend('spine_03', Y, -12); c.bend('neck_01', X, 4); c.bend('head', X, -9); c.bend('head', Y, 12); p, d = hip(c, 41, 1.6); ground(c); p[:, 1] = p[:, 1].mean() + .6 * (p[:, 1] - p[:, 1].mean()); a.gun(c, p, d, Y); a.walk('Aim_Walk', c)
    # it sinks, one hand lets go of it, and it hangs from the other
    hang = lambda c: (c.joints()['upperarm_r'] + np.array([-.085, -.545, .055]), np.array([.06, -1., .16]), np.array([.25, .1, 1.]))
    def low(c, k):
        p, d = hip(c, 21, 0.); q, e, f = hang(c); k = k[:, None]; way = unit(unit(d) * (1 - k) + unit(e) * k); return p * (1 - k) + q * k + np.array([-.03, 0, .05]) * np.sin(np.pi * k), way, Y * (1 - k) + f * k
    def bowed(c, k, seed):
        t = c.t; T = float(t[-1]); c.bend('spine_01', X, 5 * k); c.bend('spine_03', X, 9 * k); c.bend('spine_03', Y, 12 * k); c.bend('neck_01', X, 12 * k); c.bend('head', X, 13 * k); c.bend('head', Y, -10 * k); return c
    T = 2.2; c = base(T, 11, 0.); t = c.t; k = path(t, [(0, 0.), (.25, 0.), (1.5, 1.), (T, 1.)]); bowed(c, path(t, [(0, 0.), (.6, .1), (T, 1.)]), 0); free = c.joints()['upperarm_l'] + np.array([.10, -.53, .06]); c.limb('upperarm_l', free, [.6, -.3, -.8], ([.02, -1., .12], [-.95, 0, -.2])); c.open('l').curl('l', (20, 28, 16)); p, d, u = low(c, k); a.gun(c, p, d, u, off=path(t, [(0, 0.), (.75, 0.), (1.7, 1.), (T, 1.)])); soften(c, ('upperarm_l',), 2); a.out('Lower', c)
    # he wipes his face with the back of his wrist, and it doesn't help
    T = 6.; c = base(T, 11, 0.); t = c.t; sob = lambda at: np.exp(-((t - at) / .09) ** 2); s = .8 * sob(.7) + sob(.98) + .7 * sob(1.24) + .9 * sob(3.6) + sob(3.86) + .5 * sob(4.1); bowed(c, 1 + 0 * t, 0); c.bend('spine_03', X, 3.5 * s + 2 * wobble(t, T, 5, 1, 2)); c.bend('clavicle_l', Z, 5 * s); c.bend('clavicle_r', Z, -5 * s); c.bend('head', X, 4 * s + 3 * wobble(t, T, 6, 1, 2)); c.bend('head', Y, 5 * wobble(t, T, 7, 1, 2))
    p = c.joints(); free = p['upperarm_l'] + np.array([.10, -.53, .06]); c.limb('upperarm_l', free, [.6, -.3, -.8], ([.02, -1., .12], [-.95, 0, -.2])); c.open('l').curl('l', (20, 28, 16)); was = Clip(b, dict(c.w), c.hips, t); face = np.einsum('nij,j->ni', c.w['head'] @ b.R['head'].T, np.array([.030, .055, .135])) + p['head']; rub = path(t, [(0, 0.), (1.75, 0.), (2.05, 1.), (2.35, -.6), (2.7, .8), (3.0, 0.), (T, 0.)]); wipe = Clip(b, dict(c.w), c.hips, t); wipe.limb('upperarm_l', face + rub[:, None] * np.array([.045, .012, -.01]) + np.array([.012, -.012, .012]), [.8, -.75, .3], ([-.80, .42, .10], [-.10, -.10, 1.])); wipe.open('l').curl('l', (34, 46, 28)); k = path(t, [(0, 0.), (1.0, 0.), (1.75, 1.), (3.0, 1.), (3.9, 0.), (T, 0.)]); c = arc(wipe, was, 'l', k); c.bend('jaw', X, 3 + 5 * s); p, d, u = hang(c); a.gun(c, p + .004 * s[:, None] * Y, d, u, None); soften(c, ('upperarm_l',), 2); a.out('Cry', c)
    # Shot. The wall is right behind him: .24 m from his root. He slides down it and stays there.
    WALL = -.24; T = 3.2; c = base(T, 11, 0.); t = c.t; n = len(t); hit = path(t, [(0, 0.), (.07, 1.), (.5, .35), (1.2, 0.), (T, 0.)]); slide = np.clip((t - .75) / 1.45, 0, 1) ** 1.7; slide = np.where(slide >= 1, 1, slide); land = np.exp(-((t - 2.24) / .10) ** 2); y0 = c.hips[0, 1]
    def slump(c, slide, hit, lean, w0=0.):
        """Down the wall: slide 0 standing against it, 1 sitting."""
        n = len(c.t); k = np.broadcast_to(slide, n); sit = Clip(b, {q: np.repeat(b.R[q][None], n, 0) for q in c.w}, c.hips.copy(), c.t); stood = Clip(b, dict(c.w), c.hips, c.t); sit.bend('pelvis', X, -16); sit.bend('spine_01', X, 7); sit.bend('spine_02', X, 7); sit.bend('spine_03', X, 6); sit.bend('neck_01', X, 7); sit.bend('neck_01', Z, -6); sit.bend('head', X, 6); sit.bend('head', Z, -9); r = blend(stood, sit, np.clip(k * 1.6 + lean, 0, 1)); r.hips = np.stack([c.hips[:, 0], y0 * (1 - k) + .115 * k, (c.hips[:, 2]) * (1 - lean) + (WALL + .115 + .035 * k) * lean], 1) if np.ndim(lean) == 0 else np.stack([c.hips[:, 0], y0 * (1 - k) + .115 * k, c.hips[:, 2] * (1 - lean) + (WALL + .115 + .035 * k) * lean], 1)
        for s_, m, z, x in (('l', 1, .80, .20), ('r', -1, .60, .16)):
            f0 = np.array([m * .13, b.at[f'foot_{s_}'][1], .10 if s_ == 'l' else -.06]); f1 = np.array([m * x, .075 if s_ == 'l' else b.at[f'foot_{s_}'][1], WALL + z]); g = ease(np.clip(k * 1.15, 0, 1)); r.limb(f'thigh_{s_}', f0 + (f1 - f0) * g[:, None], [m * (.12 + .3 * (s_ == 'r')), .6, .8], None); toe = turn(Y, m * (16 + 12 * g)) @ turn(X, (-48 if s_ == 'l' else -4) * g); [r.w.__setitem__(q, toe @ b.R[q]) for q in (f'foot_{s_}', f'ball_{s_}')]
        return r
    lean = path(t, [(0, 0.), (.05, .1), (.26, 1.), (T, 1.)]); r = slump(c, slide, hit, lean); r.bend('spine_01', X, 9 * hit); r.bend('spine_03', X, 13 * hit - 3 * land); r.bend('head', X, path(t, [(0, 0.), (.08, 10.), (.27, -20.), (.6, 6.), (2.15, 4.), (2.26, 16.), (2.6, 6.), (T, 0.)])); r.bend('head', Z, 5 * np.sin(np.pi * slide)); r.bend('jaw', X, path(t, [(0, 0.), (.08, 15.), (.7, 7.), (T, 5.)]))
    def hands(r, tl=0.):
        p = r.joints(); belly = p['spine_02'] + np.array([0, 0, .0]); q = Clip(b, dict(r.w), r.hips, r.t); a.hand(q, 'r', belly + np.array([-.115, -.005, .212]), [.93, .02, .10], [.05, .0, -1.], [-.85, -.6, .0], (26, 34, 20)); low = np.minimum(1, np.maximum(0, (r.hips[:, 1:2] - .115) / (y0 - .115))); a.hand(q, 'l', np.concatenate([p['upperarm_l'][:, :1] + .16, np.maximum(.05, r.hips[:, 1:2] - .14 + .10 * low), np.maximum(WALL + .10, r.hips[:, 2:3] + .10)], 1), np.stack([.45 + 0 * r.t, -.95 * low[:, 0] - .05, .85 - .5 * low[:, 0]], 1), np.stack([0 * r.t - .1, low[:, 0] * -.1 - (1 - low[:, 0]), -low[:, 0]], 1), [.7, .3, -.6], (12, 18, 12), 4); return q
    q = hands(r); start = base(T, 11, 0.); p, d = hip(start, 21, 0.); a.gun(start, p, d, Y); r2 = arc(q, start, 'r', path(t, [(0, 0.), (.10, 0.), (.62, 1.), (T, 1.)])); r2 = arc(r2, start, 'l', path(t, [(0, 0.), (.06, 0.), (.5, 1.), (T, 1.)])); [r2.w.__setitem__(k, m) for k, m in r2.w.items()]; soften(r2, ('upperarm_l', 'upperarm_r'), 2); a.out('Slide_Wall', r2, drops=.14, wall=.265, over=2.3)
    T = 6.; c = base(T, 11, 0.); t = c.t; r = slump(c, 1. + 0 * t, 0 * t, 1. + 0 * t); br = np.sin(2 * np.pi * t * 3 / T); r.bend('spine_01', X, 1.3 * br); r.bend('spine_03', X, 2.2 * br); r.bend('head', X, -7 + 4 * wobble(t, T, 5, 1, 2) - 1.5 * br); r.bend('head', Y, 5 * wobble(t, T, 6, 1, 2)); r.bend('jaw', X, 5 + 2 * br); a.out('Slump', hands(r), wall=.265)


def ax(c, s):
    """The axis its fingers fold about."""
    B = c.b; h = c.w[f'hand_{s}']; e = B.at[f'hand_{s}']; d = unit(B.at[f'middle_01_{s}'] - e); u = unit(np.cross(B.at[f'index_01_{s}'] - e, B.at[f'pinky_01_{s}'] - e)) * (1 if s == 'r' else -1); return np.einsum('nij,j->ni', h, B.R[f'hand_{s}'].T @ np.cross(d, u))


def arc(to, was, s, k):
    """One arm from what it does in the second clip to what it does in the first, turning at every joint together, as arms do."""
    return only(was, to, (f'clavicle_{s}',), 1.) if np.ndim(k) == 0 else mix(to, was, f'clavicle_{s}', k)


def mix(to, was, top, k):
    w = dict(to.w); B = to.b; under = {top}; k = np.broadcast_to(k, to.t.shape)[:, None]
    for n in B.names:
        if n != top and B.par[n] not in under: continue
        under.add(n); q = B.par[n]; w[n] = w[q] @ slerp(np.swapaxes(was.w[q], -1, -2) @ was.w[n], np.swapaxes(to.w[q], -1, -2) @ to.w[n], k)
    return Clip(B, w, to.hips, to.t, to.travel)


WHO = {'bragg': bragg, 'randy': randy}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); base = os.environ.get('MOTION', 'raw/motion'); import glob
    libs = [Library(glob.glob(f'{base}/**/{f}', recursive=True)[0]) for f in ('AnimationLibrary_Godot_Standard.glb', 'UAL2_Standard.glb')]
    for who in sys.argv[2:] or WHO: a = Actor(who, *libs); WHO[who](a); a.save(out)
