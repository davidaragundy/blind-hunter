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

    def save(self, out): self.g.save(f'{out}/{self.who}.glb'); open(f'{out}/{self.who}.json', 'w').write(json.dumps(self.info)); print(self.who, ', '.join(f'{k} {v["seconds"]}s' for k, v in self.info.items()))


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


WHO = {'bragg': bragg}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); base = os.environ.get('MOTION', 'raw/motion'); import glob
    libs = [Library(glob.glob(f'{base}/**/{f}', recursive=True)[0]) for f in ('AnimationLibrary_Godot_Standard.glb', 'UAL2_Standard.glb')]
    for who in sys.argv[2:] or WHO: a = Actor(who, *libs); WHO[who](a); a.save(out)
