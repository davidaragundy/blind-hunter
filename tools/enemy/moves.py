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
    c = a.get(one, 'Walk_Loop', 4., 3); t = c.t; c.bend('spine_01', X, -3); c.bend('spine_03', Z, 2 * np.sin(2 * np.pi * 3 * t / 4)); [c.open(s).curl(s, (34, 46, 30)) for s in 'lr']; ground(c); a.walk('Walk_B', c); a.walk('Walk_C', c)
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


def randy(a, old=0.):
    """Randy and the double barrel. He has had it since he was nine."""
    one, two, b = a.one, a.two, a.b; hy = b.at['pelvis'][1]; shake = lambda t, T, seed: old * wobble(t, T, seed, int(4 * T), int(6 * T)) # his father's hands: they don't keep still, but they know where it points
    def base(T, seed, still=.5, w=.13, split=.10):
        c = a.get(one, 'Idle_Loop', T, still=still); t = c.t; c.hips = c.hips + np.stack([.008 * wobble(t, T, seed, 1, 2), 0 * t - .02, 0 * t], 1); a.stand(c, w, 16, split); c.bend('spine_01', X, 4); c.bend('spine_03', X, 6); c.bend('spine_03', Y, -14); c.bend('neck_01', X, 5); c.bend('neck_01', Y, 7); c.bend('head', X, -9 + 1.5 * wobble(t, T, seed + 1, 1, 3)); c.bend('head', Y, 6 + 1.5 * wobble(t, T, seed + 2, 1, 2)); c.hips[:, 1] -= .025 * old; c.bend('spine_01', X, 6 * old); c.bend('spine_03', X, 9 * old); c.bend('neck_01', X, 5 * old); c.bend('neck_01', X, -10 * old); c.bend('head', X, -21 * old + .7 * shake(t, T, seed + 5)); return c
    def hip(c, seed, amount=1.):
        """At his hip, on your ribs."""
        t = c.t; T = float(t[-1]); w = .0035 * shake(t, T, seed + 7); k = np.stack([.6 * w, w + .035 * old, .03 * old + 0 * t], 1) + amount * np.stack([.004 * wobble(t, T, seed, 1, 4), .006 * wobble(t, T, seed + 1, 1, 3), 0 * t], 1); return c.hips + np.array([-.185, .165, .115]) + k, np.stack([.13 + .012 * wobble(t, T, seed + 2, 1, 4), .06 + .012 * wobble(t, T, seed + 3, 1, 4) + .016 * shake(t, T, seed + 9), 1. + 0 * t], 1)
    T = 6.; c = base(T, 11); p, d = hip(c, 21); a.gun(c, p, d, Y); a.out('Aim_Idle', c)
    # one barrel
    T = .9; c = base(T, 11, 0.); t = c.t; kick = path(t, [(0, 0.), (.045, 1.), (.16, .72), (.5, .1), (T, 0.)]); c.bend('spine_01', X, -4 * kick); c.bend('spine_03', X, -5 * kick); c.bend('spine_03', Y, -7 * kick); c.bend('head', X, 7 * kick); p, d = hip(c, 21, 0.); d = d + kick[:, None] * np.array([-.05, .24, 0]); a.gun(c, p + kick[:, None] * np.array([-.01, .022, -.075]), d, Y); a.out('Aim_Fire', c)
    c = a.get(one, 'Walk_Loop', 6. if old else 4., 3, still=1. - .35 * old); t = c.t; c.hips[:, 1] -= .02 * old; c.bend('spine_01', X, 5 + 5 * old); c.bend('spine_03', X, 6 + 8 * old); c.bend('spine_03', Y, -12); c.bend('neck_01', X, 4 - 6 * old); c.bend('head', X, -9 - 15 * old); c.bend('head', Y, 12); p, d = hip(c, 41, 1.6); ground(c); p[:, 1] = p[:, 1].mean() + .6 * (p[:, 1] - p[:, 1].mean()); a.gun(c, p, d, Y); a.walk('Aim_Walk', c)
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
    # Both palms in the back while he stands over the man he shot: his chest goes, his head stays, his feet run after it and don't get there. From `over` on he belongs to the physics.
    T = 1.0; c = base(T, 11, 0.); t = c.t; n = len(t) - 1; feet = c.joints(); hit = path(t, [(0, 0.), (.07, 1.), (.3, .4), (.6, 0.), (T, 0.)]); go = path(t, [(0, 0.), (.10, .10), (.40, .52), (.75, 1.02), (T, 1.34)]); fall = path(t, [(0, 0.), (.12, .2), (.45, .5), (.75, .8), (T, 1.)])
    c.hips = c.hips + np.stack([0 * t, .01 * hit - .16 * fall, go + .05 * hit], 1); c.bend('pelvis', X, 40 * fall - 5 * hit); c.bend('spine_01', X, 8 * fall - 9 * hit); c.bend('spine_03', X, 6 * fall - 12 * hit); c.bend('spine_03', Y, 14 * fall); c.bend('neck_01', X, -16 * hit - 12 * fall); c.bend('head', X, -14 * hit - 16 * fall); c.bend('jaw', X, 12 * hit + 6 * fall)
    for s_, m, keys in (('l', 1, [(0, 0.), (.06, 0.), (.30, .66), (.62, .66), (.92, 1.30), (T, 1.36)]), ('r', -1, [(0, 0.), (.28, 0.), (.58, 1.04), (.9, 1.04), (T, 1.20)])):
        z = path(t, keys); v = np.gradient(z, t); f = feet[f'foot_{s_}'] + np.stack([m * .02 * z, np.minimum(.12, .030 * np.abs(v)), z], 1); c.limb(f'thigh_{s_}', f, [m * .15, .1, 1.], None); pitch = np.where(np.abs(v) > .3, 24., 0.); pitch = np.convolve(np.pad(pitch, 3, mode='edge'), np.hanning(9)[1:-1] / np.hanning(9).sum(), 'valid'); [c.w.__setitem__(q, turn(X, pitch) @ np.repeat((turn(Y, m * 12.) @ b.R[q])[None], n + 1, 0)) for q in (f'foot_{s_}', f'ball_{s_}')]
    p = c.joints(); held = Clip(b, dict(c.w), c.hips, t); g = c.hips + np.array([-.185, .165, .115]); a.gun(held, g, np.array([.13, .06, 1.]) + 0 * c.hips, Y); r = Clip(b, dict(c.w), c.hips, t); a.hand(r, 'l', p['upperarm_l'] + np.stack([.30 + 0 * t, -.05 - .20 * fall, .22 + .24 * fall], 1), [.45, -.10, .9], [.1, -.8, .5], [.7, .2, -.6], (8, 12, 8), 6); a.hand(r, 'r', p['upperarm_r'] + np.stack([-.32 + 0 * t, -.02 - .22 * fall, .14 + .30 * fall], 1), [-.45, -.10, .9], [-.1, -.8, .5], [-.7, .2, -.6], (8, 12, 8), 6)
    c = arc(r, held, 'r', path(t, [(0, 0.), (.14, 0.), (.42, 1.), (T, 1.)])); c = arc(c, held, 'l', path(t, [(0, 0.), (.04, 0.), (.30, 1.), (T, 1.)])); soften(c, ('upperarm_l', 'upperarm_r'), 2); a.out('Shoved', c, drops=.18, over=.62, moves=1.34)
    # Shot. The wall is right behind him: .24 m from his root. He slides down it and stays there.
    WALL = -.24; T = 3.2; c = base(T, 11, 0.); t = c.t; n = len(t); hit = path(t, [(0, 0.), (.07, 1.), (.5, .35), (1.2, 0.), (T, 0.)]); slide = np.clip((t - .75) / 1.45, 0, 1) ** 1.7; slide = np.where(slide >= 1, 1, slide); land = np.exp(-((t - 2.24) / .10) ** 2); y0 = c.hips[0, 1]
    def slump(c, slide, hit, lean, w0=0.):
        """Down the wall: slide 0 standing against it, 1 sitting."""
        n = len(c.t); k = np.broadcast_to(slide, n); sit = Clip(b, {q: np.repeat(b.R[q][None], n, 0) for q in c.w}, c.hips.copy(), c.t); stood = Clip(b, dict(c.w), c.hips, c.t); sit.bend('pelvis', X, -16); sit.bend('spine_01', X, 7); sit.bend('spine_02', X, 7); sit.bend('spine_03', X, 6); sit.bend('neck_01', X, 7); sit.bend('neck_01', Z, -6); sit.bend('head', X, 6); sit.bend('head', Z, -9); r = blend(stood, sit, np.clip(k * 1.6 + lean, 0, 1)); r.hips = np.stack([c.hips[:, 0], y0 * (1 - k) + .115 * k, (c.hips[:, 2]) * (1 - lean) + (WALL + .115 + .035 * k) * lean], 1) if np.ndim(lean) == 0 else np.stack([c.hips[:, 0], y0 * (1 - k) + .115 * k, c.hips[:, 2] * (1 - lean) + (WALL + .115 + .035 * k) * lean], 1)
        for s_, m, z, x in (('l', 1, .80, .20), ('r', -1, .60, .16)):
            f0 = np.array([m * .13, b.at[f'foot_{s_}'][1], .10 if s_ == 'l' else -.06]); f1 = np.array([m * x, .075 if s_ == 'l' else b.at[f'foot_{s_}'][1], WALL + z]); g = ease(np.clip(k * 1.15, 0, 1)); r.limb(f'thigh_{s_}', f0 + (f1 - f0) * g[:, None], [m * (.12 + .3 * (s_ == 'r')), .6, .8], None); toe = turn(Y, m * (16 + 12 * g)) @ turn(X, (-48 if s_ == 'l' else -4) * g); [r.w.__setitem__(q, toe @ b.R[q]) for q in (f'foot_{s_}', f'ball_{s_}')]
        return r
    lean = path(t, [(0, 0.), (.05, .1), (.26, 1.), (T, 1.)]); r = slump(c, slide, hit, lean); r.bend('spine_01', X, 9 * hit); r.bend('spine_03', X, 13 * hit - 3 * land); r.bend('head', X, path(t, [(0, 0.), (.08, 10.), (.27, -20.), (.6, 6.), (2.15, 4.), (2.26, 16.), (2.6, 6.), (T, 0.)])); r.bend('head', Z, 5 * np.sin(np.pi * slide)); r.bend('jaw', X, path(t, [(0, 0.), (.08, 15.), (.7, 7.), (T, 5.)]))
    # Randy's coat hangs a hand's breadth in front of him: his hand lies on it, not in it
    def hands(r, tl=0.):
        p = r.joints(); belly = p['spine_02'] + np.array([0, 0, .0]); q = Clip(b, dict(r.w), r.hips, r.t); a.hand(q, 'r', belly + np.array([-.115, -.005, .212 if a.who != 'randy' else .282]), [.93, .02, .10], [.05, .0, -1.], [-.85, -.6, .0], (26, 34, 20)); low = np.minimum(1, np.maximum(0, (r.hips[:, 1:2] - .115) / (y0 - .115))); a.hand(q, 'l', np.concatenate([p['upperarm_l'][:, :1] + .16, np.maximum(.05, r.hips[:, 1:2] - .14 + .10 * low), np.maximum(WALL + .10, r.hips[:, 2:3] + .10)], 1), np.stack([.45 + 0 * r.t, -.95 * low[:, 0] - .05, .85 - .5 * low[:, 0]], 1), np.stack([0 * r.t - .1, low[:, 0] * -.1 - (1 - low[:, 0]), -low[:, 0]], 1), [.7, .3, -.6], (12, 18, 12), 4); return q
    q = hands(r); start = base(T, 11, 0.); p, d = hip(start, 21, 0.); a.gun(start, p, d, Y); r2 = arc(q, start, 'r', path(t, [(0, 0.), (.10, 0.), (.62, 1.), (T, 1.)])); r2 = arc(r2, start, 'l', path(t, [(0, 0.), (.06, 0.), (.5, 1.), (T, 1.)])); [r2.w.__setitem__(k, m) for k, m in r2.w.items()]; soften(r2, ('upperarm_l', 'upperarm_r'), 2); a.out('Slide_Wall', r2, drops=.14, wall=.265, over=2.3)
    T = 6.; c = base(T, 11, 0.); t = c.t; r = slump(c, 1. + 0 * t, 0 * t, 1. + 0 * t); br = np.sin(2 * np.pi * t * 3 / T); r.bend('spine_01', X, 1.3 * br); r.bend('spine_03', X, 2.2 * br); r.bend('head', X, -7 + 4 * wobble(t, T, 5, 1, 2) - 1.5 * br); r.bend('head', Y, 5 * wobble(t, T, 6, 1, 2)); r.bend('jaw', X, 5 + 2 * br); r = hands(r); a.out('Slump', r, wall=.265, face=[round(float(x), 3) for x in (r.joints()['head'][0] + np.array([0, .03, .10]))])


def rest_pose(a, T, y, z=0.):
    """Everybody straight, hips at that height: for those who lie or sit on the floor."""
    b = a.b; n = int(round(T * M.FPS)); t = np.arange(n + 1) / M.FPS; return Clip(b, {q: np.repeat(b.R[q][None], n + 1, 0) for q in b.names} | {'root': np.tile(np.eye(3), (n + 1, 1, 1))}, np.repeat([[0., y, z]], n + 1, 0), t)


def foot(c, s, at, pole, how):
    """A foot there, turned like that (from how it stands at rest)."""
    c.limb(f'thigh_{s}', np.asarray(at, float) + 0 * c.hips, pole, None); [c.w.__setitem__(q, np.broadcast_to(how @ c.b.R[q], (len(c.t), 3, 3)).copy()) for q in (f'foot_{s}', f'ball_{s}')]


def lindsey(a):
    """Lindsey, with all of her small weight against the steel door. The door is DOOR ahead of her."""
    one, b = a.one, a.b; DOOR = .40; T = 6.
    def held(T, seed, lean=1.):
        c = a.get(one, 'Idle_Loop', T, still=.4); t = c.t; sh = .5 * wobble(t, T, seed, int(6 * T), int(9 * T)); c.hips = c.hips + np.stack([-.03 + .006 * wobble(t, T, seed + 1, 1, 3), -.075 * lean + .004 * wobble(t, T, seed + 2, 1, 3), .02 + 0 * t], 1); c.bend('pelvis', X, 9 * lean); c.bend('spine_01', X, 7 * lean); c.bend('spine_03', X, 3 * lean + sh); c.bend('spine_03', Y, -22 * lean); c.bend('neck_01', Y, 22 * lean); c.bend('neck_01', X, 6 * lean); c.bend('head', Y, 34 * lean + 3 * wobble(t, T, seed + 3, 1, 2)); c.bend('head', X, 4 * lean + sh)
        foot(c, 'l', [.10, b.at['foot_l'][1], .02], [.15, 0, 1.], turn(Y, 12)); foot(c, 'r', [-.10, b.at['foot_r'][1] + .035, -.47], [-.05, -.1, 1.], turn(Y, -14) @ turn(X, 22)); p = c.joints()
        for s, m, x, y in (('l', 1, .23, .13), ('r', -1, -.10, .24)): a.hand(c, s, np.stack([p[f'upperarm_{s}'][:, 0] * .4 + x * .6 + (0 if m > 0 else -.02), p[f'upperarm_{s}'][:, 1] + y - .08, DOOR - .072 + 0 * t], 1), [m * -.12, .97, .0], [m * .05, -.06, 1.], [m * .75, -.75, -.1], (5, 8, 6), 5)
        return c
    c = held(T, 11); c.bend('jaw', X, 2 + 2 * wobble(c.t, T, 16, 1, 3)); a.out('Hold_Door', c, door=DOOR)
    # the door jumps against her, and she throws herself back at it
    T = 1.; c = held(T, 11); t = c.t; j = path(t, [(0, 0.), (.05, 1.), (.17, .85), (.38, -.18), (.6, 0.), (T, 0.)]); q = held(T, 11); q.hips = q.hips + j[:, None] * np.array([.01, .012, -.055]); q.bend('spine_03', X, -7 * j); q.bend('head', X, path(t, [(0, 0.), (.05, 9.), (.15, -14.), (.4, 5.), (T, 0.)])); p = q.joints(); feet = c.joints(); foot(q, 'l', feet['foot_l'], [.15, 0, 1.], turn(Y, 12)); foot(q, 'r', feet['foot_r'], [-.05, -.1, 1.], turn(Y, -14) @ turn(X, 22)); [a.hand(q, s, feet[f'hand_{s}'] + j[:, None] * np.array([0, .004, -.038]), [m * -.12, .97, .0], [m * .05, -.06, 1.], [m * .75, -.75, -.1], (5, 8, 6), 5) for s, m in (('l', 1), ('r', -1))]; a.out('Door_Shake', q, door=DOOR)
    # she takes her hands off it, looks at them, and steps back
    T = 3.4; c = held(T, 11); t = c.t; u = a.get(one, 'Idle_Loop', T, still=.3); u.hips = u.hips + np.array([0, -.012, -.27]); u.bend('spine_03', X, 8); u.bend('neck_01', X, 9); u.bend('head', X, 9); k = path(t, [(0, 0.), (.5, 0.), (2.1, 1.), (T, 1.)]); r = blend(c, u, k); z = lambda f0, f1, t0, t1, up: np.stack([np.interp(t, [t0, t1], [f0[0], f1[0]]), np.interp(t, [t0, t1], [f0[1], f1[1]]) + up * np.sin(np.pi * np.clip((t - t0) / (t1 - t0), 0, 1)), np.interp(t, [t0, t1], [f0[2], f1[2]])], 1); y = b.at['foot_l'][1]
    r.limb('thigh_r', z([-.10, y + .035, -.47], [-.085, y, -.30], .9, 1.5, .03), [-.05, 0, 1.], None); r.limb('thigh_l', z([.10, y, .02], [.075, y, -.25], 1.5, 2.1, .05), [.15, 0, 1.], None); g = ease((t - .9) / .6)[:, None, None]
    for f in ('foot_r', 'ball_r'): r.w[f] = slerp(np.repeat((turn(Y, -14) @ turn(X, 22) @ b.R[f])[None], len(t), 0), np.repeat((turn(Y, -9) @ b.R[f])[None], len(t), 0), g[:, 0])
    for f in ('foot_l', 'ball_l'): r.w[f] = np.repeat((turn(Y, 11) @ b.R[f])[None], len(t), 0)
    p = r.joints(); h0 = c.joints(); k2 = path(t, [(0, 0.), (.25, 0.), (1.7, 1.), (T, 1.)])[:, None]; m2 = np.sin(np.pi * k2)
    for s, m in (('l', 1), ('r', -1)): to = p['spine_04'] + np.array([m * .085, -.055 + .02 * m, .235]); mixd = lambda u0, u1: unit(np.array(u0) * (1 - k2) + np.array(u1) * k2); a.hand(r, s, h0[f'hand_{s}'] * (1 - k2) + to * k2 + m2 * np.array([m * .02, 0, -.03]), mixd([m * -.12, .97, .0], [m * -.52, .62, .42]), mixd([m * .05, -.06, 1.], [m * -.25, .55, -.80]), [m * .75, -.85, -.1], tuple(5 + (d - 5) * k2[:, 0] for d in (26, 34, 20)), 3)
    a.out('Step_Off', r, door=DOOR, over=2.2)


def kayla(a):
    """Kayla, after an hour of bad air."""
    one, b = a.one, a.b; fy = b.at['foot_l'][1]; brk = lambda t, T, n: np.sin(2 * np.pi * n * t / T)
    # on her left side, knees drawn up, the way she fell asleep
    T = 6.; c = rest_pose(a, T, .115); t = c.t; c.bend('pelvis', Z, 90); br = brk(t, T, 2)
    for q, d in (('spine_01', 12), ('spine_03', 14), ('neck_01', 14), ('head', 6)): c.bend(q, Y, d)
    c.bend('spine_03', Y, 1.2 * br); c.bend('neck_01', Z, 9); c.bend('head', Z, 7)
    foot(c, 'l', [-.62, .045, .28], [.1, 0, 1.], turn(Z, 82) @ turn(X, 30)); foot(c, 'r', [-.52, .10, .20], [.1, .25, 1.], turn(Z, 78) @ turn(X, 34)); p = c.joints(); a.hand(c, 'l', p['head'] + np.array([.03, 0, .20]) * 1 - np.array([0, p['head'][0, 1] - .035, 0]), [.55, -.02, -.60], [.0, 1., .1], [-.3, -.1, 1.], (22, 34, 24)); a.hand(c, 'r', np.stack([p['spine_03'][:, 0] + .03, 0 * t + .060, p['spine_03'][:, 2] + .36], 1), [.45, -.12, .80], [-.1, -1., -.1], [-.7, .5, .6], (20, 30, 18)); c.bend('jaw', X, 4 + .8 * br); a.out('Lie_Side', c)
    # pulled backwards by the arms: her head and shoulders off the floor, her heels last. One heave each cycle.
    T = 1.5; c = rest_pose(a, T, .13); t = c.t; h = .5 - .5 * np.cos(2 * np.pi * t / T); jolt = np.sin(2 * np.pi * t / T); c.hips = np.stack([.012 * jolt, .118 + .030 * h, -.02 * jolt], 1); c.bend('pelvis', X, -66 + 4 * h); c.bend('spine_01', X, 9); c.bend('spine_02', X, 7); c.bend('spine_03', X, 7); c.bend('spine_01', Z, 4 * jolt); c.bend('neck_01', X, -10 - 5 * h); c.bend('head', X, -15 - 7 * h); c.bend('head', Z, 14 + 5 * jolt); c.bend('head', Y, 9)
    foot(c, 'l', np.stack([.13 + .01 * jolt, .065 + 0 * t, .82 - .02 * jolt], 1), [.25, 1., 0], turn(Y, 34) @ turn(X, -58)); foot(c, 'r', np.stack([-.07 + .01 * jolt, .065 + 0 * t, .84 - .015 * jolt], 1), [-.12, 1., 0], turn(Y, -22) @ turn(X, -64)); p = c.joints()
    for s, m in (('l', 1), ('r', -1)): a.hand(c, s, p[f'upperarm_{s}'] + np.stack([m * .21 + .012 * jolt, -.33 + .02 * h + 0 * t, .22 + .02 * jolt], 1), [m * .15, -.62, .75], [m * -.3, -.75, -.6], [m * .9, -.1, -.4], (20, 30, 18)); 
    c.bend('jaw', X, 9 + 2 * h); a.out('Be_Dragged', c, heave=.75)
    # the same where nobody can sit up: flat on her back, pulled along by the shoulders of her sweater, her head rolling
    T = 1.5; c = rest_pose(a, T, .105); t = c.t; h = .5 - .5 * np.cos(2 * np.pi * t / T); jolt = np.sin(2 * np.pi * t / T); c.hips = np.stack([.010 * jolt, .105 + .008 * h, -.018 * jolt], 1); c.bend('pelvis', X, -87); c.bend('spine_01', X, 9 + 2 * h); c.bend('spine_03', X, 10 + 4 * h); c.bend('spine_01', Z, 3 * jolt); c.bend('neck_01', X, -17 - 4 * h); c.bend('head', X, -25 - 6 * h); c.bend('head', Z, 9 + 6 * jolt); c.bend('head', Y, 10 + 4 * jolt)
    foot(c, 'l', np.stack([.12 + .01 * jolt, .065 + 0 * t, .84 - .02 * jolt], 1), [.35, 1., 0], turn(Y, 32) @ turn(X, -62)); foot(c, 'r', np.stack([-.09 + .01 * jolt, .065 + 0 * t, .80 - .015 * jolt], 1), [-.30, 1., 0], turn(Y, -26) @ turn(X, -64)); p = c.joints()
    a.hand(c, 'l', np.stack([p['upperarm_l'][:, 0] + .20 + .010 * jolt, 0 * t + .050, p['upperarm_l'][:, 2] + .42 + .02 * jolt], 1), [.30, -.10, .95], [-.1, 1., .1], [1., -.1, -.2], (24, 34, 22)); a.hand(c, 'r', p['spine_01'] + np.stack([-.03 + 0 * t, .125 + .006 * h, .02 + 0 * t], 1), [.80, -.10, .55], [.1, -1., 0], [-1., .1, .1], (18, 26, 16)); c.bend('jaw', X, 9 + 2 * h); a.out('Dragged_Low', c, heave=.75)
    # sitting where he set her down, coughing it out
    def sat(T, seed, down=1.):
        c = rest_pose(a, T, .115, 0.); t = c.t; c.bend('pelvis', X, -12); c.bend('spine_01', X, 13); c.bend('spine_02', X, 6); c.bend('spine_03', X, 14); c.bend('neck_01', X, 12 * down); c.bend('head', X, 10 * down + 2 * wobble(t, T, seed, 1, 2)); c.bend('head', Z, 6 + 3 * wobble(t, T, seed + 1, 1, 2)); return c
    T = 6.; c = sat(T, 31); t = c.t; bark = lambda at, k=1.: k * path(t, [(0, 0.), (at, 0.), (at + .055, 1.), (at + .26, 0.), (T, 0.)]); hits = [(.5, .7), (.86, 1.), (1.2, .9), (1.62, .6), (3.5, .8), (3.86, 1.)]; k = sum(bark(*u) for u in hits); breath = path(t, [(0, 0.), (.4, -.5), (.5, 0.), (2.0, 0.), (2.7, -1.), (3.4, -.5), (3.5, 0.), (4.3, 0.), (5.1, -.7), (T, 0.)]); c.bend('spine_01', X, 5 * k + 3 * breath); c.bend('spine_03', X, 9 * k + 5 * breath); c.bend('head', X, 8 * k + 7 * breath); c.bend('clavicle_l', Z, 4 * k); c.bend('clavicle_r', Z, -4 * k); c.hips = c.hips + (.008 * k)[:, None] * Y
    foot(c, 'l', [.15, fy, .43], [.12, 1., .2], turn(Y, 12)); foot(c, 'r', [-.20, .055, .62], [-.5, 1., .1], turn(Y, -34) @ turn(X, -38)); p = c.joints(); a.hand(c, 'l', np.stack([0 * t + .27, 0 * t + .045, 0 * t + .03], 1), [.35, -.10, .92], [.05, -1., .05], [.8, .4, -.5], (6, 8, 6), 5); mouth = np.einsum('nij,j->ni', c.w['head'] @ b.R['head'].T, np.array([-.055, -.025, .135])) + p['head']; lap = p['calf_r'] + np.array([.02, .05, -.10]); u = path(t, [(0, 1.), (2.0, 1.), (2.7, 0.), (3.1, 0.), (3.5, 1.), (4.4, 1.), (5.1, .35), (T, 1.)])[:, None]; w = lambda x, y: unit(np.array(x) * (1 - u) + np.array(y) * u); a.hand(c, 'r', lap * (1 - u) + mouth * u, w([.35, -.3, .85], [.62, .72, -.15]), w([.1, -1., -.3], [-.1, .2, -1.]), [-.75, -.75, .1], (34, 46, 32)); c.bend('jaw', X, 4 + 15 * k - 5 * breath); soften(c, ('upperarm_r',), 1); a.out('Sit_Cough', c, coughs=[x for x, _ in hits])
    # half carried: her right arm over his shoulders, he is on her right
    HIS = np.array([-.47, 1.43, .02])
    def over(c, w=1.):
        t = c.t; T = float(t[-1]); p = c.joints(); at = np.stack([HIS[0] + (c.hips[:, 0]) * .3, HIS[1] + .35 * (p['upperarm_r'][:, 1] - p['upperarm_r'][:, 1].mean()), HIS[2] + 0 * t + .5 * c.hips[:, 2]], 1); at[:, 1] = np.minimum(at[:, 1], p['upperarm_r'][:, 1] + .20); a.hand(c, 'r', at, [-.55, -.62, .55], [.55, -.75, .1], [-.2, .2, -1.], (24, 34, 22)); return c
    def droop(c, T, seed): t = c.t; c.bend('pelvis', Z, 5); c.bend('spine_01', Z, 6); c.bend('spine_01', X, 6); c.bend('spine_03', X, 11 + 2 * wobble(t, T, seed, 1, 3)); c.bend('neck_01', X, 13); c.bend('neck_01', Z, 9); c.bend('head', X, 9 + 5 * wobble(t, T, seed + 1, 1, 3)); c.bend('head', Z, 8 + 5 * wobble(t, T, seed + 2, 1, 2)); return c
    T = 6.; c = a.get(one, 'Walk_Loop', T, 3, still=1.); t = c.t; m = rest_pose(a, T, c.hips[:, 1].mean()); c = blend(m, c, .62 + 0 * t); c.hips[:, 1] -= .035; droop(c, T, 41); c.hips[:, 0] += .014 * np.sin(2 * np.pi * 3 * t / T); c.open('l').curl('l', (18, 26, 16)); ground(c); over(c); c.bend('jaw', X, 5 + 2 * wobble(t, T, 44, 1, 3)); a.walk('Walk_Weak', c)
    T = 6.; c = a.get(one, 'Idle_Loop', T, still=.6); t = c.t; c.hips = c.hips + np.stack([-.012 + .014 * wobble(t, T, 51, 1, 2), -.045 + .008 * wobble(t, T, 52, 1, 2), 0 * t], 1); droop(c, T, 53); a.stand(c, .085, 6, .05); c.open('l').curl('l', (18, 26, 16)); over(c); c.bend('jaw', X, 5 + 2 * wobble(t, T, 54, 1, 3)); a.out('Idle_Weak', c)
    # in his chair, not daring to move while he combs her
    SEAT = .50; T = 8.; c = rest_pose(a, T, SEAT + .085); t = c.t; br = brk(t, T, 4); sh = .5 * wobble(t, T, 61, 60, 90); c.bend('pelvis', X, -4); c.bend('spine_01', X, 2 + .6 * br); c.bend('spine_03', X, 2 + 1.1 * br + sh); c.bend('neck_01', X, 2 + .4 * sh); c.bend('head', X, 2 + 1.5 * wobble(t, T, 62, 1, 2) + .5 * sh); c.bend('head', Y, 2 * wobble(t, T, 63, 1, 2)); reach = b.at['thigh_l'][1] - b.at['calf_l'][1]
    foot(c, 'l', [.075, fy, reach + .03], [.05, 1., .3], turn(Y, 3)); foot(c, 'r', [-.075, fy, reach - .02], [-.05, 1., .3], turn(Y, -3)); p = c.joints(); knee = (p['calf_l'] + p['calf_r']) / 2; [a.hand(c, s, knee + np.array([m * .055, .085 + .024 * (m > 0), -.16 + .012 * m]), [m * -.72, -.12, .62], [m * -.15, -1., -.1], [m * .75, -.5, -.6], (30 + sh, 40 + sh, 26)) for s, m in (('l', 1), ('r', -1))]; c.bend('jaw', X, 1 + .8 * np.abs(sh)); a.out('Sit_Still', c, seat=SEAT)


def arlie(a):
    """Arlie, when he is somebody's father."""
    one, b = a.one, a.b; HEAD = np.array([0, 1.155, .613]) # the back of her head, sitting in front of him
    T = 7.5; c = a.get(one, 'Idle_Loop', T, still=.4); t = c.t; c.hips = c.hips + np.stack([.01 * wobble(t, T, 11, 1, 2), -.02 + 0 * t, -.03 + 0 * t], 1); a.stand(c, .12, 14, .07); c.bend('spine_01', X, 9); c.bend('spine_03', X, 19 + 1.2 * wobble(t, T, 12, 1, 3)); c.bend('neck_01', X, 12); c.bend('head', X, 9 + 2 * wobble(t, T, 13, 1, 2)); c.bend('head', Z, -9 + 3 * wobble(t, T, 14, 1, 2)); p = c.joints()
    # three strokes: from the crown down to where her hair ends, and up again through the air
    ph = (t / T * 3) % 1; ph[-1] = 0; go = ease(ph / .62) * (ph < .62) + (1 - ease((ph - .62) / .38)) * (ph >= .62); air = np.sin(np.pi * np.clip((ph - .62) / .38, 0, 1)) * (ph >= .62); crown, ends = HEAD + np.array([-.045, .150, -.010]), HEAD + np.array([-.055, -.215, -.155]); tip = crown + (ends - crown) * go[:, None] + np.stack([-.03 * air, .02 * air, -.075 * air - .045 * np.sin(np.pi * go) * (1 - (air > 0))], 1)
    way = unit(np.stack([.42 + 0 * t, -.10 - .55 * go, .80 - .1 * go], 1)); palm = unit(np.stack([.55 + 0 * t, -.62 + .25 * go, -.35 + 0 * t], 1)); a.hand(c, 'r', tip - way * .135 - palm * .02, way, palm, [-.85, -.25, -.45], (36, 48, 30)); smooth = wobble(t, T, 21, 1, 3); w2 = unit(np.array([-.30, -.05, .95])); a.hand(c, 'l', HEAD + np.stack([.118 + .008 * smooth, .105 - .035 * np.roll(go, 9), -.13 + 0 * t], 1), [-.20, .16, .92], [-.72, -.62, .10], [.85, -.35, -.4], (16, 22, 14), 3); soften(c, ('upperarm_r',), 2, loop=True); c.bend('jaw', X, 3 + 1.5 * wobble(t, T, 15, 1, 3)); a.out('Comb', c, head=[0, 1.155, .613], strokes=3)
    # down on his knees beside his boy. The boy sits against the wall in front of him: his face is there
    FACE = np.array([-.02, .70, .60]); T = 8.; c = rest_pose(a, T, .39, -.22); t = c.t; rock = np.sin(2 * np.pi * 2 * t / T); c.hips = c.hips + np.stack([0 * t, .008 * rock, .022 * rock], 1); c.bend('pelvis', X, 10 + 1.5 * rock); c.bend('spine_01', X, 12 + 2 * rock); c.bend('spine_03', X, 16 + 1.5 * rock); c.bend('neck_01', X, 10); c.bend('head', X, 4 + 3 * wobble(t, T, 31, 1, 2)); c.bend('head', Z, 12 + 4 * wobble(t, T, 32, 1, 2))
    for s, m in (('l', 1), ('r', -1)): foot(c, s, [m * .10, .074, -.34], [m * .16, -.55, 1.], turn(Y, m * -6.) @ turn(X, 158.))
    pat = .5 - .5 * np.cos(2 * np.pi * 2 * t / T); a.hand(c, 'r', FACE + np.stack([-.105 + 0 * t, -.105 - .03 * pat, -.045 - .012 * pat], 1), [.32, .72, .62], [.90, -.10, -.10], [-.8, -.65, -.1], (14, 20, 12), 3); a.hand(c, 'l', FACE + np.stack([.12 + 0 * t, -.30 + .008 * rock, -.115 + 0 * t], 1), [-.42, .15, .90], [-.35, -.35, .87], [.8, -.6, -.2], (12, 18, 11), 4); c.bend('jaw', X, 5 + 3 * wobble(t, T, 33, 1, 4)); a.out('Kneel_Son', c, face=[-.02, .70, .60])


def fetched(a):
    """Arlie on the edge of her cot, watching the stove, and how he is helped up. His feet stay where they are, at the middle of the clip; he sits behind them."""
    one, b = a.one, a.b; fy, reach, SEAT = b.at['foot_l'][1], b.at['thigh_l'][1] - b.at['calf_l'][1], .46; low, back = SEAT + .085, -reach - .02
    def feet(c): [foot(c, s, [m * .115, fy, .02 * m], [m * .22, .25, 1.], turn(Y, m * 11)) for s, m in (('l', 1), ('r', -1))]
    def laps(c, s, m, k=1.):
        """A hand hanging off his knee; k: how much of that is left."""
        p = c.joints(); knee = p[f'calf_{s}']; return knee + np.array([m * -.045, .055, -.10]), [m * -.35, -.42, .84], [m * -.20, -1., -.30]
    T = 8.; c = rest_pose(a, T, low, back); t = c.t; br = np.sin(2 * np.pi * 2 * t / T); c.bend('pelvis', X, 8); c.bend('spine_01', X, 11 + .6 * br); c.bend('spine_03', X, 15 + 1.1 * br); c.bend('neck_01', X, 7); c.bend('head', X, -9 + 2 * wobble(t, T, 41, 1, 2)); c.bend('head', Z, 5 * wobble(t, T, 42, 1, 2)); feet(c)
    for s, m in (('l', 1), ('r', -1)): at, way, up = laps(c, s, m); a.hand(c, s, at, way, up, [m * .8, -.2, -.6], (20 + 3 * wobble(t, T, 43, 1, 3), 28, 18), 2)
    c.bend('jaw', X, 3 + 1.5 * wobble(t, T, 44, 1, 3)); a.out('Sit_Fire', c, seat=round(SEAT * 1.06, 3), behind=round(-back * 1.06, 3))
    # up: he rocks forward until his weight is over his feet, then his knees straighten, then his back
    T = 3.6; c = rest_pose(a, T, low, back); t = c.t; end = a.get(one, 'Idle_Loop', T, still=.3); end.hips = end.hips + np.array([0, -.03, -.03]); k = path(t, [(0, 0.), (.5, 0.), (1.35, .06), (2.9, 1.), (T, 1.)]); f = path(t, [(0, 0.), (.35, 0.), (1.45, 1.), (2.0, .9), (3.3, 0.), (T, 0.)]); z = path(t, [(0, back), (.7, back), (1.7, back * .42), (2.8, -.03), (T, -.03)]); c.hips[:, 1] = low + (end.hips[:, 1] - low) * k; c.hips[:, 2] = z
    c.bend('pelvis', X, 8 + 13 * f - 6 * k); c.bend('spine_01', X, 11 + 3 * f - 5 * k); c.bend('spine_03', X, 15 - 4 * k); c.bend('neck_01', X, 7 - 6 * f); c.bend('head', X, -9 - 12 * f + 8 * k); c.bend('spine_02', Z, 3 * np.sin(np.pi * k)); feet(c); hang = np.array(c.joints()['upperarm_l'])
    p = c.joints(); u = ease(np.clip((k - .35) / .5, 0, 1))[:, None]; at, way, up = laps(c, 'l', 1); side = np.stack([p['upperarm_l'][:, 0] + .07, p['upperarm_l'][:, 1] - .50, p['upperarm_l'][:, 2] + .07], 1); a.hand(c, 'l', at * (1 - u) + side * u, unit(np.array(way) * (1 - u) + np.array([-.05, -1., .15]) * u), unit(np.array(up) * (1 - u) + np.array([-1., 0, -.2]) * u), [.8, -.1, -.7], (14, 20, 12), 2)
    at, way, up = laps(c, 'r', -1); side = np.stack([p['upperarm_r'][:, 0] - .06, p['upperarm_r'][:, 1] - .36, p['upperarm_r'][:, 2] + .24], 1); a.hand(c, 'r', at * (1 - u) + side * u, unit(np.array(way) * (1 - u) + np.array([.1, -.2, 1.]) * u), unit(np.array(up) * (1 - u) + np.array([.6, -.8, 0]) * u), [-.8, -.5, -.4], (26, 36, 22), 2)
    c.bend('jaw', X, 3 + 9 * f); soften(c, ('upperarm_l', 'upperarm_r'), 2); a.out('Get_Up', c, over=3.1)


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


def strides(a, heavy=0.):
    """How they walk, and how they run: at the speed they really go in the game (Traits in enemy.ts), so the clip never plays slow. Not a sprinter's stride: short steps, feet close to the ground. heavy: a big man, stooped, who lands hard."""
    one, b = a.one, a.b
    if heavy:
        S = 3.2; c = a.get(one, 'Walk_Loop', S, 2, still=.86); t = c.t; beat = np.sin(2 * np.pi * 2 * t / S); c.bend('spine_01', X, 3); c.bend('spine_03', X, 7); c.bend('spine_03', Z, 2.4 * beat); c.hips[:, 0] += .012 * beat; c.bend('neck_01', X, 5); c.bend('head', X, -9 + 2 * wobble(t, S, 8, 1, 2)); c.bend('head', Y, 5 * wobble(t, S, 9, 1, 2)); c.open('l').curl('l', (30, 42, 26)); c.open('r').curl('r', (62, 78, 52)); c.bend('jaw', X, 3 + 1.5 * wobble(t, S, 5, 1, 2)); M.plant(ground(c, True)); a.walk('Walk_B', c); a.walk('Walk_C', c)
    else:
        S = 4.; c = a.get(one, 'Walk_Loop', S, 3, still=.92); t = c.t; c.bend('spine_03', X, 4); c.bend('neck_01', X, 3); c.bend('head', X, -5 + 2 * wobble(t, S, 8, 1, 2)); c.bend('head', Y, 6 * wobble(t, S, 9, 1, 2)); [c.open(s).curl(s, (30, 42, 28)) for s in 'lr']; M.plant(ground(c, True)); a.walk('Walk_B', c); a.walk('Walk_C', c)
    n = 4; S = n * (.72 if heavy else .66); c = a.get(one, 'Jog_Fwd_Loop', S, n); t = c.t; w = 2 * np.pi * n * t / S; m = a.get(one, 'Idle_Loop', S, still=0.); m.hips[:, 1] -= .035; k = .30 if heavy else .42; legs = blend(m, c, k); legs.hips = m.hips * [1, 0, 1] + np.stack([0 * t, m.hips[:, 1] + .55 * (c.hips[:, 1] - c.hips[:, 1].mean()), 0 * t], 1)
    r = only(legs, c, ('clavicle_l', 'clavicle_r'), .72 if heavy else .9); c = Clip(b, r.w, legs.hips, t, legs.travel); lean = 12 if heavy else 9; c.bend('spine_01', X, lean * .45); c.bend('spine_03', X, lean * .55 + 1.5 * wobble(t, S, 3, 1, 4)); c.bend('spine_03', Y, (7 if heavy else 9) * np.sin(w)); c.bend('neck_01', X, -.3 * lean); c.bend('head', X, -.6 * lean + 2 * wobble(t, S, 9, 2, 6)); c.bend('head', Z, 3 * wobble(t, S, 6, 1, 4))
    [c.open(s).curl(s, ((62, 78, 52) if s == 'r' else (44, 58, 36)) if heavy else (30, 42, 26)) for s in 'lr']; c.bend('jaw', X, (9 if heavy else 7) + 4 * wobble(t, S, 7, 2, 5)); ground(c, True); M.plant(c, .03); a.walk('Run_A', c); print(a.who, {k: v.get('speed') for k, v in a.info.items() if 'speed' in v}, a.info['Run_A']['feet'])


def gunman(a):
    """Arlie with his son's gun. The same moves as Randy's, in an old man's body."""
    keep, out = {'Aim_Idle', 'Aim_Fire', 'Aim_Walk', 'Lower', 'Slide_Wall', 'Slump'}, a.out; a.out = lambda name, c, **more: out(name, c, **more) if name in keep else None
    randy(a, 1.); a.out = out


def cody(a):
    keep, out = {'Belly_Crawling_A', 'Belly_Crawling_B', 'Belly_Crawling_Low'}, a.out; M.finish = lambda *_: None
    M.crawl(a.b, lambda name, c, **more: out(name, c, **more) if name in keep else None, {}, {}, 'cody')


WHO = {'cody': cody, 'bragg': bragg, 'randy': lambda a: (randy(a), strides(a, 1.)), 'ricky': lambda a: strides(a, 1.), 'lindsey': lindsey, 'kayla': lambda a: (kayla(a), strides(a)), 'arlie': lambda a: (arlie(a), gunman(a), fetched(a))}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); base = os.environ.get('MOTION', 'raw/motion'); import glob
    libs = [Library(glob.glob(f'{base}/**/{f}', recursive=True)[0]) for f in ('AnimationLibrary_Godot_Standard.glb', 'UAL2_Standard.glb')]
    for who in sys.argv[2:] or WHO: a = Actor(who, *libs); WHO[who](a); a.save(out)
