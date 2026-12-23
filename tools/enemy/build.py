"""Builds the people of the house: python3 tools/enemy/build.py <out folder> [dead cody lindsey arlie dustin]. Needs numpy, scipy, numba and pillow, MAKEHUMAN set to the MakeHuman data folder, and MOTION to the folder with the two Quaternius libraries. Then node tools/enemy/pack.mjs."""
import sys, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import human as H
from human import Human, bones, triangles, normals, smooth, unit, HOME
from skin import raster, noise, fbm, step, mix, blur, spread, slopes
from glb import Glb
import living

HEAD = (.625, .165, 1., .865)  # where the head sits on MakeHuman's skin sheet
rgb = lambda *c: np.array(c, np.float32)
photo = lambda f, size, box=None: np.asarray((lambda im: im.resize(size, Image.LANCZOS, box=None if box is None else tuple(np.array(box) * [im.width, im.height] * 1.) if len(box) == 2 else (box[0] * im.width, box[1] * im.height, box[2] * im.width, box[3] * im.height)))(Image.open(f).convert('RGB')), np.float32) / 255
grey = lambda c: c @ rgb(.3, .59, .11)
u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)

PEOPLE = {
    # A neighbour: work shirt, jeans, years in the ground.
    'dead': dict(shape={'macrodetails/caucasian-male-old': 1, 'macrodetails/universal-male-old-averagemuscle-minweight': .75, 'macrodetails/universal-male-old-averagemuscle-averageweight': .25, 'macrodetails/height/male-old-averagemuscle-minweight-maxheight': .35,
        'lr:cheek/*-cheek-volume-decr': 1, 'lr:cheek/*-cheek-inner-decr': .8, 'lr:cheek/*-cheek-bones-incr': .7, 'head/head-fat-decr': .8, 'head/head-age-incr': .8, 'forehead/forehead-temple-decr': .9, 'lr:eyes/*-eye-push1-in': .8, 'lr:eyes/*-eye-push2-in': .7, 'lr:eyes/*-eye-bag-in': .6, 'nose/nose-volume-decr': .6, 'nose/nose-scale-depth-decr': .7, 'nose/nose-hump-incr': .5, 'neck/neck-scale-horiz-decr': .4, 'mouth/mouth-upperlip-volume-decr': .9, 'mouth/mouth-lowerlip-volume-decr': .9,
        'asym/asym-jaw-2-l': .8, 'asym/asym-brown-1-l': .6, 'lr:armslegs/*-hand-fingers-length-incr': .5, 'lr:armslegs/*-hand-fingers-diameter-decr': .6},
        skin='old_lightskinned_male_diffuse2', suit='male_casualsuit01', shoes='shoes04', eyes=('ice', .6, .0), seed=3., rot=1., pale=.6, sores=.03, cloth=(.44, .41, .36)),
    # Cody: twenty-eight, taken at twenty-one. A boy's face, a swimmer's arms, both feet gone, and leather caps he made himself.
    'cody': dict(human=True, crawls=True, shape={'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-averagemuscle-minweight': .55, 'macrodetails/universal-male-young-maxmuscle-minweight': .45, 'lr:cheek/*-cheek-volume-decr': .55, 'lr:cheek/*-cheek-inner-decr': .4, 'lr:cheek/*-cheek-bones-incr': .3, 'head/head-fat-decr': .4, 'head/head-oval': .3, 'forehead/forehead-temple-decr': .3, 'lr:eyes/*-eye-push1-in': .3, 'lr:eyes/*-eye-push2-in': .25, 'lr:eyes/*-eye-scale-incr': .6, 'lr:eyes/*-eye-bag-out': .4, 'chin/chin-prominent-decr': .3, 'chin/chin-width-decr': .3, 'nose/nose-scale-vert-decr': .3, 'eyebrows/eyebrows-angle-up': .5, 'lr:armslegs/*-upperleg-fat-decr': .8, 'lr:armslegs/*-lowerleg-fat-decr': .6, 'asym/asym-jaw-2-l': .4, 'asym/asym-eye-2-l': .5, 'asym/asym-nose-2-l': .5},
        skin='young_lightskinned_male_diffuse2', suit='male_casualsuit02', shoes=None, living=True, crop='messy', roots=(.13, .09, .06), hairs=((.10, .065, .042), (.34, .23, .145)), stubble=1500, beard=0, old=.22, tears=1., spots=90, scratches=16, dirt=.02, scabs=-.12, tone=(.66, .575, .485), eyes=('green', .03, .086), brows=190, brow=(.17, .115, .075), seed=11., sweater='STATE', caps=True, size=2048, bodysize=1024),
    # Dustin: forty-one, fifteen years in the house. Does what he is told. Somebody else combs his hair.
    'dustin': dict(human=True, shape={'macrodetails/caucasian-male-young': .35, 'macrodetails/caucasian-male-old': .65, 'macrodetails/universal-male-young-minmuscle-minweight': .35, 'macrodetails/universal-male-old-averagemuscle-minweight': .65, 'lr:cheek/*-cheek-volume-decr': 1.1, 'lr:cheek/*-cheek-inner-decr': .8, 'lr:cheek/*-cheek-bones-incr': .5, 'head/head-fat-decr': .7, 'head/head-rectangular': .4, 'forehead/forehead-temple-decr': .6, 'lr:eyes/*-eye-push1-in': .6, 'lr:eyes/*-eye-push2-in': .4, 'lr:eyes/*-eye-eyefold-down': .5, 'lr:eyes/*-eye-bag-out': .7, 'lr:eyes/*-eye-corner2-down': .5, 'nose/nose-base-down': .4, 'nose/nose-scale-horiz-incr': .3, 'lr:ears/*-ear-wing-incr': 1, 'mouth/mouth-upperlip-volume-decr': .7, 'mouth/mouth-angles-down': .5, 'chin/chin-prominent-incr': .4, 'chin/chin-height-incr': .3, 'neck/neck-scale-horiz-decr': .5, 'asym/asym-mouth-2-l': .5, 'asym/asym-brown-1-l': .6},
        skin='middleage_lightskinned_male_diffuse', suit='male_casualsuit01', shoes=None, living=True, crop='flat', roots=(.10, .085, .07), hairs=((.075, .06, .045), (.24, .205, .165)), stubble=2600, beard=0, old=.62, tears=0, spots=170, scratches=18, dirt=.03, scabs=-.13, tone=(.625, .55, .45), eyes=('brown', .06, .086), brows=230, brow=(.12, .09, .065), seed=71., work=True, toes=True, size=2048, bodysize=1024),
    # Lindsey: eleven years in the house. Gaunt, barefoot, somebody else's hair and somebody else's dress.
    'lindsey': dict(human=True, light=True, shape={'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-minmuscle-minweight': 1.0, 'macrodetails/height/female-young-minmuscle-minweight-maxheight': .15, 'lr:cheek/*-cheek-volume-decr': 1.1, 'lr:cheek/*-cheek-inner-decr': .8, 'lr:cheek/*-cheek-bones-incr': .7, 'head/head-fat-decr': .9, 'head/head-age-incr': .25, 'forehead/forehead-temple-decr': .7, 'lr:eyes/*-eye-push1-in': .45, 'lr:eyes/*-eye-push2-in': .4, 'lr:eyes/*-eye-scale-incr': .75, 'lr:eyes/*-eye-bag-out': .5, 'nose/nose-scale-horiz-decr': .35, 'nose/nose-scale-vert-decr': .55, 'nose/nose-scale-depth-decr': .35, 'chin/chin-height-decr': .5, 'chin/chin-width-decr': .3, 'chin/chin-jaw-drop-decr': .4, 'mouth/mouth-scale-horiz-incr': .1, 'mouth/mouth-upperlip-volume-decr': .4, 'mouth/mouth-angles-down': .3, 'neck/neck-scale-vert-incr': .5, 'neck/neck-scale-horiz-decr': .6, 'asym/asym-eye-3-l': .4, 'asym/asym-jaw-2-l': .4, 'asym/asym-brown-1-l': .4, 'lr:armslegs/*-hand-fingers-length-incr': .5, 'lr:armslegs/*-hand-fingers-diameter-decr': .6},
        skin='young_lightskinned_female_diffuse', suit='female_elegantsuit01', shoes=None, living=True, hair=True, beard=0, old=.32, tears=.25, spots=60, scratches=14, dirt=-.10, scabs=-.17, tone=(.645, .585, .505), eyes=('brown', .04, .088), brows=170, brow=(.12, .085, .065), seed=31., plain=True, dress=True, size=2048, bodysize=1024),
    # Arlie: a father, eighty-two, sick from his own bread. Clean shirt, no shoes, crying and smiling.
    'arlie': dict(human=True, shape={'macrodetails/caucasian-male-old': 1, 'macrodetails/universal-male-old-averagemuscle-minweight': .7, 'macrodetails/universal-male-old-averagemuscle-averageweight': .3, 'macrodetails/height/male-old-averagemuscle-minweight-maxheight': .55,
        'head/head-age-incr': 1.1, 'head/head-fat-decr': .7, 'head/head-scale-horiz-decr': .25, 'forehead/forehead-temple-decr': 1, 'lr:cheek/*-cheek-volume-decr': 1.1, 'lr:cheek/*-cheek-inner-decr': .7, 'lr:cheek/*-cheek-bones-incr': .9, 'lr:eyes/*-eye-push1-in': .5, 'lr:eyes/*-eye-push2-in': .35, 'lr:eyes/*-eye-scale-incr': .7, 'lr:eyes/*-eye-bag-out': 1, 'lr:eyes/*-eye-bag-incr': .8, 'lr:eyes/*-eye-eyefold-down': .5, 'lr:eyes/*-eye-corner2-down': .5, 'eyebrows/eyebrows-trans-forward': .5, 'eyebrows/eyebrows-angle-up': .3,
        'nose/nose-hump-incr': .9, 'nose/nose-scale-vert-incr': .7, 'nose/nose-point-down': .7, 'nose/nose-scale-horiz-decr': .2, 'lr:ears/*-ear-scale-incr': .6, 'lr:ears/*-ear-lobe-incr': .9, 'lr:ears/*-ear-wing-incr': .6, 'mouth/mouth-upperlip-volume-decr': .9, 'mouth/mouth-lowerlip-volume-decr': .6, 'mouth/mouth-laugh-lines-in': .8, 'mouth/mouth-scale-horiz-incr': .5, 'chin/chin-prominent-decr': .4, 'neck/neck-scale-horiz-decr': .5, 'neck/neck-double-incr': .3,
        'asym/asym-jaw-1-l': .6, 'asym/asym-brown-2-l': .7, 'asym/asym-mouth-1-l': .8, 'asym/asym-eye-3-l': .5, 'asym/asym-nose-1-l': .5, 'expression/units/caucasian/mouth-corner-puller': .22, 'lr:armslegs/*-hand-fingers-length-incr': .5, 'lr:armslegs/*-hand-fingers-diameter-decr': .5},
        skin='old_lightskinned_male_diffuse', suit='male_casualsuit03', shoes=None, living=True, check=True, socks=True, braces=True, eyes=('ice', .10, .084), seed=47., dirt=-.06, scabs=-.16, cloth=(.66, .56, .37), size=2048, bodysize=1024),
}

PEOPLE['arm'] = {**PEOPLE['arlie'], 'arm': True}


def paint(sheet, P, N, mask, per, look, marks):
    """sheet: the skin photo. P, N: where each texel sits on the body and faces. Returns colour, normal and occlusion-roughness-metal."""
    s = look['seed']; rot = look['rot']; Q = P + s; g = grey(sheet); soft = blur(g, 14); pores = g - blur(g, 5); wrinkle = blur(g, 2) - soft
    warp = np.stack([fbm(Q * 9 + k * 31, 3) for k in range(3)], -1)
    # dead skin: the photo's own detail, its blood gone, greened, then pooled and blotched
    c = mix(sheet, np.repeat(g[..., None], 3, -1), .72 * rot) * rgb(.80, .80, .66); c = c * (1 + 1.1 * wrinkle[..., None]) * .86
    big = fbm(Q * 5 + warp * .5, 4); c = mix(c, c * rgb(.62, .56, .62), step(-.05, .45, big) * .75 * rot); mid = fbm(Q * 19 + warp, 4); c = mix(c, c * rgb(.72, .82, .58), step(0, .5, mid) * .8 * rot); c = mix(c, c * rgb(1.12, .98, .74), step(.05, .5, -mid) * .5)
    c = c * (1 + .22 * fbm(Q * 120, 3)[..., None])
    if look.get('pale'): c = mix(c, np.repeat(grey(c)[..., None], 3, -1) * rgb(1.06, 1.0, .98), min(1, .5 * look['pale'])) * 1.04 * look.get('bright', 1)
    # veins just under it
    v = np.minimum(np.abs(noise(Q * 15 + warp * 1.6)), np.abs(noise(Q * 31 + warp * 2 + 9)) * 1.5); vein = (1 - step(.0, .055, v)) * step(.0, .5, fbm(Q * 7 + 40, 3)); c = mix(c, c * rgb(.56, .56, .66), blur(vein.astype(np.float32), 2) * .42 * rot)
    # open sores: rim, wet flesh, a dark middle
    f = fbm(Q * 13 + warp * .9 + 70, 5) + marks['sore']; sore = step(.40, .47, f); deep = step(.50, .66, f); rim = step(.32, .40, f) * (1 - sore); meat = .5 + .5 * fbm(Q * np.array([70, 28, 70]) + warp * 4, 3); flesh = mix(rgb(.17, .022, .016), rgb(.30, .060, .036), meat) ; flesh = mix(flesh, rgb(.035, .010, .008), deep * .8)
    c = mix(c, c * rgb(.62, .36, .32), rim * .85); c = mix(c, flesh, sore)
    # old blood that ran down, black where it dried
    B = marks['blood'] + .55 * fbm(Q * np.array([46, 9, 46]) + warp, 4) + .25 * fbm(Q * 90, 2); blood = step(.42, .62, B); wet = step(.75, 1.05, B); c = mix(c, mix(rgb(.075, .018, .012), rgb(.12, .010, .007), wet), blood * .93)
    c = c * marks.get('shade', np.ones_like(g))[..., None]
    dirt = step(.0, .55, fbm(Q * 11 + 200, 5) + marks['dirt']); c = mix(c, c * rgb(.36, .30, .22), dirt * .85); c = mix(c, rgb(.012, .009, .008) * (.35 if look.get('hair') else 1), marks['black'])
    h = pores * .0034 + wrinkle * .012 + blur(vein.astype(np.float32), 2) * .00016 * (1 - sore) + fbm(Q * 260, 2) * .00016 + fbm(Q * np.array([420, 300, 420]), 2) * .00007 + fbm(Q * 75 + warp * 2, 3) * .0006 + rim * .0011 - sore * .0022 - deep * .0030 + sore * (meat - .5) * .0032 + blood * .00030 + marks.get('lift', 0)
    rough = .60 + .10 * fbm(Q * 60, 2) - .10 * step(.2, .9, -mid) ; rough = mix(rough, .33 + .15 * meat, sore); rough = mix(rough, mix(.62, .26, wet), blood); rough = mix(mix(rough, .92, dirt * .8), 1., marks['black']); cav = np.clip(1 + (blur(h, 3) - blur(h, 12)) * 260, .45, 1)
    return c, h, np.clip(rough, .2, 1), cav


def pieces(n, fv):
    """Which loose piece each point belongs to."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    a = np.concatenate([fv[:, 0], fv[:, 1], fv[:, 2]]); b = np.concatenate([fv[:, 1], fv[:, 2], fv[:, 3]]); return connected_components(coo_matrix((np.ones(len(a)), (a, b)), (n, n)), False)[1]


def dress(put, g, look, h, suit, co, tri, nor, w, names):
    from scipy.spatial import cKDTree
    def cloth(name, c, hh, r=.95): n = slopes(hh, (.0009, .0009)); return g.material(name, u8(np.clip(c, 0, 1).astype(np.float32)), u8(n * .5 + .5), u8(np.zeros((8, 8, 3)) + [1, r, 0]), doubleSided=True, **({'alphaMode': 'MASK', 'alphaCutoff': .5} if c.shape[-1] == 4 else {}))
    def flat(p, t, n, size): # its own patch of texture, laid out from the front
        lo, hi = p.min(0) - .004, p.max(0) + .004; uv = np.stack([(p[:, 0] - lo[0]) / (hi[0] - lo[0]), (hi[1] - p[:, 1]) / (hi[1] - lo[1])], 1); (P,), m = raster(uv, t, size, [p[t]]); return uv, P, m
    st, _ = triangles(suit['fv'], suit['fu']); sn = normals(suit['co'], st)
    if look.get('check'): # the shirt is buttoned to the neck: the open collar is filled in
        neck = h.head_at['neck_01']; mid = co[tri].mean(1); at = tri[(np.abs(mid[:, 0]) < .075) & (mid[:, 1] < neck[1] + .055) & (mid[:, 1] > neck[1] - .26) & (mid[:, 2] > neck[2] - .05) & (w[tri][:, :, [names.index('head'), names.index('jaw')]].sum(-1).max(1) < .35)]; use, t = np.unique(at, return_inverse=True); t = t.reshape(-1, 3); p = co[use] + nor[use] * .0052; o = neck[2] - .01; uv = np.stack([np.arctan2(p[:, 0], p[:, 2] - o) / 6.3 + .5, (neck[1] + .075 - p[:, 1]) / .36], 1); t = t[np.ptp(uv[t][..., 0], 1) < .4]; (P,), m = raster(uv, t, (1024, 512), [p[t]]); c = living.check(P, h.head_at) * 1.03; c = c * (1 - .45 * living.gauss(P[..., 0] - .014, .0012))[..., None]
        for k in range(4): d = np.hypot(P[..., 0], P[..., 1] - (neck[1] - .012 - .062 * k)); c = mix(c, rgb(.80, .74, .60) * (1 - .6 * (np.hypot(np.abs(P[..., 0]) - .0014, P[..., 1] - (neck[1] - .012 - .062 * k)) < .0009))[..., None], step(.0056, .0050, d)); c = c * (1 - .5 * living.gauss(d - .0062, .0008))[..., None]
        line = neck[1] + .016 + .30 * (neck[2] - P[..., 2] + .05); c = c * (1 - .5 * living.gauss(P[..., 1] - line + .004, .0009))[..., None]; c = np.concatenate([spread(c.astype(np.float32), m), step(line + .0006, line - .0006, P[..., 1])[..., None] * 1.], -1)
        put('Front', cloth('Front', c, fbm(P * 40, 3) * .0012 + fbm(P * 160, 2) * .0002), p, normals(p, t), uv, w[use], t, t)
    if look.get('socks'):
        for s in 'lr':
            half = tri[(co[tri][..., 0].mean(1) > 0) == (h.head_at[f'foot_{s}'][0] > 0)]; p, t, use = living.sock(co, half, w, h.head_at[f'foot_{s}'], h.head_at[f'ball_{s}'], h.tail_at[f'ball_{s}']); lo, hi = p.min(0) - .002, p.max(0) + .002; k = p.mean(0); uv = np.stack([np.arctan2(p[:, 0] - k[0], .06 - p[:, 1] + 0 * k[1]) / (2 * np.pi) + .5, (p[:, 2] - lo[2]) / (hi[2] - lo[2])], 1); uv = np.stack([(p[:, 0] - lo[0]) / (hi[0] - lo[0]) * .5 + .5 * (normals(p, t)[:, 1] < -.2), ((p[:, 2] - p[:, 1]) - (lo[2] - hi[1])) / (hi[2] - lo[1] - lo[2] + hi[1])], 1); (P,), m = raster(uv, t, (512, 512), [p[t]]); c, hh = living.wool(P, 5.); put(f'Sock_{s}', cloth(f'Sock_{s}', spread(c.astype(np.float32), m), hh), p, normals(p, t), uv, w[use], t, t)
    if look.get('caps'):
        for s in 'lr':
            a, k = h.head_at[f'foot_{s}'], h.head_at[f'calf_{s}']; up = unit(k - a); end = a + up * .035; leg = suit['co'][(suit['co'][:, 1] < .32) & ((suit['co'][:, 0] > 0) == (a[0] > 0)) & np.isin(np.arange(len(suit['co'])), suit['fv'])]; p, uv, t = living.cap(leg, end, up); c, hh = living.leather(); put(f'Cap_{s}', cloth(f'Cap_{s}', c, hh, .62), p, normals(p, t), uv, np.eye(len(names))[np.full(len(p), names.index(f'calf_{s}'))], t, t)
    if look.get('sweater'): # the hood, down, and its strings
        n = h.head_at['neck_01']; an = np.linspace(-2.45, 2.45, 34); f = np.abs(an) / 2.45; path = np.stack([.092 * np.sin(an), n[1] + .008 - .050 * f ** 2 + .010 * np.cos(3 * an), n[2] - .012 - .080 * np.cos(an)], 1); p, nn, t = living.tube(path, 1., 14); m = np.repeat(np.arange(34), 14); ring = p - path[m]; fat = (.012 + .022 * np.cos(f * np.pi / 2) ** .7)[m][:, None]; p = path[m] + ring * fat * np.array([1, 1.25, 1]) + nn * (.004 * noise(path[m] * 60 + nn * 2.2))[:, None]; droop = np.cos(np.clip(f, 0, 1) * np.pi / 2)[m] * np.clip(-ring[:, 1], 0, 1); p[:, 1] -= .055 * droop; p[:, 2] -= .018 * droop
        _, i = cKDTree(suit['co']).query(p); uv = np.stack([np.repeat(np.linspace(0, 3, 34), 14), np.tile(np.arange(14) / 14, 34)], 1); Y, X = np.mgrid[:256, :256] / 256.; q = np.stack([X * 9, Y * 9, 0 * X + 5], -1); c = (np.zeros((256, 256, 3), np.float32) + rgb(.33, .34, .355)) * (1 + .14 * noise(q * 30) + .12 * fbm(q, 4))[..., None]; put('Hood', cloth('Hood', c, fbm(q * 1.2, 4) * .003 + noise(q * 28) * .0002), p, normals(p, t), uv, suit['w'][i], t, t)
        st_co = suit['co']; front = st_co[(st_co[:, 2] > n[2]) & (np.abs(st_co[:, 0]) < .1)]; ft = cKDTree(front[:, :2]); ps, ns, ts, o = [], [], [], 0
        for m_, L in ((-1, .17), (1, .13)): y = np.linspace(n[1] - .045, n[1] - .045 - L, 14); x = m_ * (.034 + .006 * np.sin(np.linspace(0, 5, 14))); z = front[ft.query(np.stack([x, y], 1), 3)[1], 2].max(1) + .006; a = living.tube(np.stack([x, y, z], 1), .0021, 6); ps.append(a[0]); ns.append(a[1]); ts.append(a[2] + o); o += len(a[0])
        p = np.concatenate(ps); _, i = cKDTree(st_co).query(p); put('Strings', g.material('Strings', u8(np.zeros((8, 8, 3)) + [.55, .53, .47]), None, u8(np.zeros((8, 8, 3)) + [1, .9, 0])), p, np.concatenate(ns), p[:, :2] * 0, suit['w'][i], np.concatenate(ts), np.concatenate(ts))
    if look.get('braces'):
        tree = cKDTree(suit['co']); belt = look['waist'] - .022; top = h.head_at['clavicle_l'][1] + .02; parts = []
        for s in (-1, 1):
            y = np.linspace(belt, top + .03, 26); front = np.stack([s * np.interp(y, [belt, top], [.085, .092]), y, 0 * y + .35], 1); over = np.stack([s * (0 * np.arange(9) + .092), 0 * np.arange(9) + top + .20, np.linspace(.08, -.12, 9)], 1); yb = np.linspace(top + .02, belt, 26); back = np.stack([s * np.interp(yb, [belt, top], [.018, .085]), yb, 0 * yb - .35], 1); q = []
            for line, d in ((front, [0, 0, -1.]), (over, [0, -1., 0]), (back, [0, 0, 1.])): # dropped onto the shirt
                d = np.array(d); side = ((sn @ -d) > .25) & (np.abs(suit['co'][:, 0]) < .19); near = suit['co'][side]; a = [k for k in range(3) if abs(d[k]) < .5]; far, i = cKDTree(near[:, a]).query(line[:, a], 6); wt = 1 / (far + .003) ** 2; wt /= wt.sum(1, keepdims=True); k = int(np.argmax(np.abs(d))); p = line.copy(); p[:, k] = (near[i, k] * wt).sum(1); q.append(p)
            keep = np.concatenate(q); step_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(keep, axis=0), axis=1))]; u = np.linspace(0, step_[-1], 60); keep = np.stack([np.interp(u, step_, keep[:, k]) for k in range(3)], 1)
            for _ in range(6): keep[1:-1] = keep[1:-1] * .5 + (keep[2:] + keep[:-2]) * .25
            far, i = tree.query(keep, 8); n = unit(sn[i].mean(1))
            for _ in range(8): n[1:-1] = unit(n[1:-1] * .5 + (n[2:] + n[:-2]) * .25)
            keep += n * np.maximum(.0095 - ((keep - suit['co'][i[:, 0]]) * n).sum(1), 0)[:, None]; f = unit(np.gradient(keep, axis=0)); r = unit(np.cross(f, n)) * .0145; W = suit['w'][i].mean(1); lip = -n * .0035; p = np.stack([keep - r + lip, keep - r, keep + r, keep + r + lip], 1).reshape(-1, 3); nn = np.stack([unit(n - r / .0145), unit(n - .3 * r / .0145), unit(n + .3 * r / .0145), unit(n + r / .0145)], 1).reshape(-1, 3); uv = np.stack([np.tile([0, .06, .94, 1], 60), np.repeat(u * 8, 4)], 1); a = (np.arange(59)[:, None] * 4 + np.arange(3)).ravel(); parts.append((p, nn, uv, np.repeat(W, 4, 0), np.concatenate([np.stack([a, a + 1, a + 4], 1), np.stack([a + 1, a + 5, a + 4], 1)])))
        Y, X = np.mgrid[:256, :64] / np.array([256., 64.])[:, None, None]; c = np.zeros((256, 64, 3), np.float32) + rgb(.30, .17, .10); c = mix(c, rgb(.52, .43, .29), ((np.abs(X - .5) > .28) & (np.abs(X - .5) < .36)).astype(np.float32)); hh = .0004 * np.sin(Y * 2 * np.pi * 64) + .0003 * np.sin(X * 2 * np.pi * 16); o = len(parts[0][0]); put('Braces', cloth('Braces', c * (1 + .25 * np.sin(Y * 2 * np.pi * 64))[..., None], hh), *[np.concatenate([a, b]) for a, b in zip(parts[0][:2], parts[1][:2])], np.concatenate([parts[0][2], parts[1][2]]), np.concatenate([parts[0][3], parts[1][3]]), np.concatenate([parts[0][4], parts[1][4] + o]), np.concatenate([parts[0][4], parts[1][4] + o]))


def wear_hair(put, g, look, face, co, tri, nor, w, shift, names):
    c, n, uv, t, i = living.old_hair(co, tri, nor, face, int(look['seed'])); put('Beard', g.material('Beard', u8(living.greys()), None, u8(np.zeros((8, 8, 3)) + [1, .55, 0]), doubleSided=True), c, n, uv, w[i], t, t, {k: (d[i], None) for k, d in shift.items()})
    (fc, fn, ft), (lc, ln, lu, lt) = living.glasses(face); on = lambda m: np.eye(len(names))[np.full(m, names.index('head'))]
    put('Frame', g.material('Frame', u8(np.zeros((8, 8, 3)) + [.50, .43, .30]), None, u8(np.zeros((8, 8, 3)) + [1, .36, .9])), fc, fn, fc[:, :2] * 0, on(len(fc)), ft, ft); put('Lens', g.material('Lens', u8(living.lens_sheet()), None, u8(np.zeros((8, 8, 3)) + [1, .05, 0]), alphaMode='BLEND', doubleSided=True), lc, ln, lu, on(len(lc)), lt, lt)


def near(P, at, r): return np.exp(-((P - at) ** 2).sum(-1) / (r * r))


def skeleton(h, R, names, par):
    from motion import quat
    g = Glb(); W = np.zeros((len(names), 4, 4)); W[:, 3, 3] = 1
    for i, n in enumerate(names): W[i, :3, :3] = R[n]; W[i, :3, 3] = h.head_at[n]
    L = np.array([W[i] if par[i] < 0 else np.linalg.inv(W[par[i]]) @ W[i] for i in range(len(names))]); g.skeleton(names, par, quat(L[:, :3, :3]), L[:, :3, 3], W); return g


def lay(g, name, mat, co, no, uvs, w, t, t2, moods={}):
    """Adds a mesh whose texture corners are counted apart from its points."""
    key, idx = np.unique(np.stack([t.reshape(-1), t2.reshape(-1)], 1), axis=0, return_inverse=True); k = key[:, 0]; g.mesh(name, mat, co[k], no[k], uvs[key[:, 1]], w[k], idx.reshape(-1, 3), {m: (d[k], None if n is None else n[k]) for m, (d, n) in moods.items()})


def body(who, out):
    look = PEOPLE[who]; h = Human(look['shape']); h.place(); R = h.rest(); names = h.names; par = [-1] + [names.index(v[0]) for v in bones().values()]
    suit = h.wear('clothes', look['suit']) if look.get('suit') else None; shoes = h.wear('clothes', look['shoes']) if look.get('shoes') else None; eyes = h.wear('eyes', 'high-poly'); teeth = h.wear('teeth', look.get('teeth', 'teeth_base')); tongue = h.wear('tongue', 'tongue01')
    from scipy.spatial import cKDTree
    if look.get('only') == 'rags': # what is left of the trousers: below the belt, torn off above the knee
        c = suit['co']; part = pieces(len(c), suit['fv']); legs = np.array([c[part == p][:, 1].min() < .4 for p in range(part.max() + 1)])[part]; ragged = h.head_at['calf_l'][1] + .07 + .09 * noise(c * 23) + .05 * noise(c * 60); ok = (legs & (c[:, 1] > ragged) & (c[:, 1] < h.head_at['pelvis'][1] + .05))[suit['fv']].all(1); suit['fv'], suit['fu'] = suit['fv'][ok], suit['fu'][ok]; near_ = cKDTree(c[np.unique(suit['fv'])]).query(h.co)[0]; suit['hide'] = np.array([v for v in suit['hide'] if near_[v] < .022 and h.co[v, 1] > ragged.max() + .0], int)
    if look.get('arm'): # only his right arm, for very close up
        import arm, motion; g = skeleton(h, R, names, par); put = lambda *a: lay(g, *a); arm.build(h, look, g, put, lambda name, c, hh, r, per: g.material(name, u8(np.clip(c, 0, 1).astype(np.float32)), u8(slopes(hh, per) * .5 + .5), u8(np.zeros((8, 8, 3)) + [1, r, 0]), doubleSided=True), u8, photo); motion.arm(g, h, R, who, look); g.save(f'{out}/{who}.glb'); print(who, 'triangles', sum(g.j['accessors'][p['indices']]['count'] // 3 for m in g.j['meshes'] for p in m['primitives'])); return
    for d in (suit, shoes): # skin never pokes through cloth
        if d is None: continue
        used = np.unique(d['fv']); t, _ = triangles(d['fv'], d['fu']); cn = normals(d['co'], t)[used]; far, k = cKDTree(d['co'][used]).query(h.co); o = ((h.co - d['co'][used][k]) * cn[k]).sum(1); body_ = np.zeros(len(h.co), bool); body_[np.unique(h.fv[h.group == 0])] = True; push = body_ & (far < .03) & (o > -.007) & (h.weights[:, [h.names.index(q) for q in ('head', 'jaw', 'neck_02')]].sum(1) < .3); h.co[push] -= cn[k][push] * (o[push] + .007)[:, None]
    if look.get('toes'): # two toes of the left foot are gone, long healed
        f = h.fv[h.group == 0]; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]); e = np.concatenate([e, e[:, ::-1]]); count = np.maximum(np.bincount(e[:, 0], minlength=len(h.co)), 1)[:, None]; mine = h.group_of_body(); gone = np.zeros(len(h.co))
        for k in (4, 5): # everything joined to the tip, down to where the toe leaves the foot
            a, b = h.joint(f'toe{k}-1.L____head'), h.joint(f'toe{k}-3.L____tail'); d = unit(b - a); along = (h.co - a) @ d; far = np.linalg.norm(h.co - b, axis=1); far[~mine] = 9; on = np.zeros(len(h.co), bool); on[far.argmin()] = True
            for base in np.arange(.006, .024, .002):
                on[:] = False; on[far.argmin()] = True
                for _ in range(60): on[e[on[e[:, 0]], 1]] = True; on &= along > base
                if on.sum() and np.linalg.norm((h.co[on] - a) - ((h.co[on] - a) @ d)[:, None] * d, axis=1).max() < .0135: break
            print('toe', k, 'cut at', base, on.sum(), 'points'); h.co[on] -= (along[on] - base)[:, None] * d * .96; gone = np.maximum(gone, on | (np.linalg.norm(h.co - (a + d * base), axis=1) < .011) & mine)
        for _ in range(14): m = np.zeros_like(h.co); np.add.at(m, e[:, 0], h.co[e[:, 1]]); h.co += (m / count - h.co) * .7 * gone[:, None]
    if look.get('caps'): # trousers end where he does
        c = suit['co']
        for s in 'lr': a, k = h.head_at[f'foot_{s}'], h.head_at[f'calf_{s}']; up = unit(k - a); on = (c[:, 1] < .36) & ((c[:, 0] > 0) == (a[0] > 0)); d = c[on] - a; z = d @ up; out_ = d - z[:, None] * up; mid = out_[z < .15].mean(0); c[on] = a + z[:, None] * up + mid + (out_ - mid) * (1 - .30 * step(.26, .10, z))[:, None] # drawn in under the leather
        ok = (c[:, 1] > .115)[suit['fv']].all(1); suit['fv'], suit['fu'] = suit['fv'][ok], suit['fu'][ok]
    if look.get('blind'): # the sockets are holes
        for S in 'LR': k = h.joint(f'eye.{S}____head') + [0, 0, .012]; d = h.co - k; r = np.sqrt((d[:, 0] / .0175) ** 2 + (d[:, 1] / .0135) ** 2); on = (r < 1) & (np.abs(d[:, 2]) < .03) & (h.group_of_body()); h.co[on, 2] -= .019 * (1 - r[on] ** 2)
    if look.get('braces'): # the shirt is tucked in
        loose = pieces(len(suit['co']), suit['fv']); c = suit['co']; low = np.array([c[loose == q][:, 1].min() < .4 for q in range(loose.max() + 1)])[loose]; t, _ = triangles(suit['fv'], suit['fu']); n = normals(c, t); waist = np.percentile(c[low][:, 1], 98); print('trousers to', waist, 'shirt from', c[~low][:, 1].min()); arm = suit['w'][:, [names.index(f'{b}_{q}') for b in ('lowerarm', 'hand') for q in 'lr']].sum(1) > .3; k = ~low & ~arm; n[:, 1] = 0; c[k] -= unit(n[k]) * (.034 * step(waist + .012, waist - .006, c[k, 1]))[:, None]; look['waist'] = waist
    fv, fu = h.fv[h.group == 0], h.fu[h.group == 0]; hide = set(np.concatenate([d['hide'] for d in (suit, shoes) if d is not None] + [np.zeros(0, int)]).tolist()); show = ~np.array([all(int(v) in hide for v in f) for f in fv]); tri_all, _ = triangles(fv, fu); nor = normals(h.co, tri_all); tri, tu = triangles(fv[show], fu[show]); uv = h.uv * [1, -1] + [0, 1]
    alive = look.get('living'); shift = living.moods(np.load(f'{HOME}/targets.npz'), len(h.co)) if alive else {}; ffv, ffu, fuv, fco, fw, *fs = smooth(fv[show], fu[show], uv, h.co, h.weights, *shift.values()); fs = dict(zip(shift, fs)); f_tri, f_tu = triangles(ffv, ffu); fno = normals(fco, f_tri); fmid = fuv[f_tu].mean(1); bare = ~(fco[f_tri][..., 1] < .13).any(1) if look.get('caps') else ~(fco[f_tri][..., 1] < .13).all(1) if look.get('socks') else np.ones(len(f_tri), bool); f_head = (fmid[:, 0] > HEAD[0]) & (fmid[:, 1] > HEAD[1]) & (fmid[:, 1] < HEAD[3])
    mid = uv[tu].mean(1); on_head = (mid[:, 0] > HEAD[0]) & (mid[:, 1] > HEAD[1]) & (mid[:, 1] < HEAD[3])
    g = skeleton(h, R, names, par)
    eye = [h.joint(f'eye.{S}____head') for S in 'LR']; mouth = h.co[np.unique(h.fv[h.group == h.groups.index('helper-upper-teeth')])].mean(0)
    put = lambda *a: lay(g, *a)
    face = living.Face(h.co, tri_all, nor, np.array(eye), mouth) if alive else None
    def skin(part, t, t2, fine, box, size):
        to = lambda a: (a - [box[0], box[1]]) / [box[2] - box[0], box[3] - box[1]]; uvs = to(uv); (P, N), m = raster(uvs, t2, size, [h.co[t], nor[t]]); sheet = photo(f"{HOME}/skins/textures/{look['skin']}.png", size, box)
        e = h.co[t]; a3 = np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1).sum(); q = uvs[t2] * size; a2 = np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])).sum(); scale = np.sqrt(a3 / a2); sx = np.sqrt((size[1] * (box[2] - box[0])) / (size[0] * (box[3] - box[1]))); per = (scale * sx, scale / sx)
        z = np.zeros(P.shape[:2], np.float32); marks = dict(sore=z + look.get('sores', -.02), blood=z - .2, dirt=z - .1, black=z.copy())
        if part == 'Head':
            for k in eye: d = P - k; marks['blood'] += 1.0 * near(P, k + [0, -.004, .02], .020) + .75 * np.exp(-(d[..., 0] / .011) ** 2) * step(.0, -.012, d[..., 1]) * step(-.12, -.02, d[..., 1]) * (P[..., 2] > .03); marks['black'] = np.maximum(marks['black'], .75 * near(P, k + [0, 0, .010], .0155))
            marks['blood'] += .95 * near(P * [1, .8, 1], (mouth + [0, -.012, .02]) * [1, .8, 1], .033) + .5 * np.exp(-(P[..., 0] / .028) ** 2) * step(mouth[1], mouth[1] - .03, P[..., 1]) * (P[..., 2] > .02); marks['sore'] += .16 * near(P, mouth + [.045, .02, -.01], .035) + .12 * near(P, eye[1] + [-.01, .055, 0], .03)
            if look.get('hair'): E = (eye[0] + eye[1]) / 2; marks['black'] = np.maximum(marks['black'], .99 * step(-.006, .010, P[..., 1] - E[1] - np.interp(P[..., 2] - E[2], [-.15, -.10, -.06, -.03, .0], [-.055, -.02, .03, .062, .075]) + .012 * noise(P * 60)))
            if look.get('blind'):
                for k in eye: marks['black'] = np.maximum(marks['black'], step(1.15, .75, np.linalg.norm((P - (k + [0, 0, .012])) / [.0165, .0125, .03], axis=-1)))
        else:
            if look.get('ribs'):
                top, low = h.head_at['clavicle_l'][1] - .02, h.head_at['spine_02'][1] + .02; X_ = np.abs(P[..., 0]); front = step(-.05, .03, P[..., 2]); y = P[..., 1] + X_ * np.where(front > .5, .42, -.25) ; wave = .5 + .5 * np.sin(2 * np.pi * y / .029 + 1.5 * noise(P * 11)); area = step(-.7, .25, noise(P * 8 + 3)) * step(low - .03, low + .03, P[..., 1]) * step(top, top - .05, P[..., 1]) * step(.022, .05, X_) * step(.25, .19, X_) * step(low - .10, low + .06, P[..., 1] - .35 * (.12 - X_) * front); marks['lift'] = (wave ** .7 - .5) * .0036 * area; marks['shade'] = 1 - .42 * (1 - wave) * area
                back = step(-.02, -.05, P[..., 2]) * np.exp(-(P[..., 0] / .011) ** 2) * step(.75, .9, P[..., 1]); bump = .5 + .5 * np.sin(2 * np.pi * P[..., 1] / .034); marks['lift'] = marks['lift'] + back * bump * .006; marks['shade'] = marks['shade'] * (1 - .35 * np.exp(-((np.abs(P[..., 0]) - .022) / .012) ** 2) * step(-.02, -.05, P[..., 2]) * step(.75, .9, P[..., 1]))
            for s_ in 'lr': a = h.head_at[f'hand_{s_}']; marks['blood'] += .62 * near(P, a + (h.tail_at[f'middle_03_{s_}'] - a) * .7, .10); marks['dirt'] += .5 * near(P, h.tail_at[f'middle_03_{s_}'], .06)
        c, hh, r, cav = living.flesh(sheet, P, N, look, face, part == 'Head', [(h.head_at[f'{f}_03_{q}'], h.tail_at[f'{f}_03_{q}']) for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for q in 'lr'] + [(h.head_at[f'ball_{q}'] + (h.tail_at[f'ball_{q}'] - h.head_at[f'ball_{q}']) * .55 + [k * .011, 0, -abs(k) * .004], h.tail_at[f'ball_{q}'] + [k * .013, 0, -abs(k) * .006 + .012]) for q in 'lr' for k in (range(-1, 5) if q == 'l' else range(-4, 2)) if not look.get('socks')] if part != 'Head' else ()) if alive else paint(sheet, P, N, m, per, look, marks); n = slopes(np.where(m, hh, 0), per); n[~m] = (0, 0, 1)
        orm = np.stack([cav, r, np.zeros_like(r)], -1); mat = g.material(part, u8(spread(c.astype(np.float32), m) ** (1 / 1.0)), u8(n * .5 + .5), u8(spread(orm.astype(np.float32), m))); put(part, mat, fco, fno, to(fuv), fw, f_tri[fine], f_tu[fine], {k: (d, normals(fco + d, f_tri) - fno) for k, d in fs.items()} if part == 'Head' else {})
    size = look.get('size', 1024); skin('Head', tri[on_head], tu[on_head], f_head, HEAD, (size, size)); skin('Male_Body', tri[~on_head], tu[~on_head], ~f_head & bare, (0, 0, 1, 1), (look.get('bodysize', size),) * 2)
    for name, d, tint in (('Shirt', suit, look.get('cloth', (.55, .52, .46))), ('Shoes', shoes, (.30, .26, .22))):
        if d is None: continue
        t, t2 = triangles(d['fv'], d['fu']); no = normals(d['co'], t); uvs = d['uv'] * [1, -1] + [0, 1]; S = (min(size, 1024),) * 2 if name == 'Shirt' else (512, 512); at = [d['co'][t], no[t]]
        if alive: loose = pieces(len(d['co']), d['fv']); low = np.array([d['co'][loose == q][:, 1].min() < .4 for q in range(loose.max() + 1)])[loose]; low = d['co'][:, 1] < h.head_at['spine_01'][1] - .035 if low.mean() > .95 and look.get('work') else low; arm = d['w'][:, [names.index(f'{b}_{q}') for b in ('upperarm', 'lowerarm', 'hand') for q in 'lr']].sum(1); at.append(np.stack([low[t].astype(float), arm[t]], -1))
        (P, N, *legs), m = raster(uvs % 1 if uvs.max() > 1.01 else uvs, t2, S, at); sleeve = (legs[0][..., 1] > .5) * 1. if legs else 0; legs = legs[0][..., 0] if legs else 0; base = os.path.basename(d['dir']); c = photo(f"{d['dir']}/{base}_diffuse.png", S)
        nf = f"{d['dir']}/{base}_normal.png"; nm = photo(nf, S) * 2 - 1 if os.path.exists(nf) and not (look.get('sweater') and name == 'Shirt') else np.zeros(P.shape) + [0, 0, 1]; ao = photo(f"{d['dir']}/{base}_ao.png", S)[..., 0] if os.path.exists(f"{d['dir']}/{base}_ao.png") else np.ones(P.shape[:2], np.float32)
        if look.get('plain') and name == 'Shirt': c = np.repeat((.62 + .5 * (grey(c) - blur(grey(c), 6)))[..., None], 3, -1).astype(np.float32) * ao[..., None]
        Q = P + look['seed']; k = grey(c); k = .55 + (.75 * (0 if look.get('check') or look.get('sweater') else 1)) * (k - k.mean()) if alive and name == 'Shirt' else k; c = np.repeat(k[..., None], 3, -1) * mix(living.faded(P, h.head_at, sleeve) if look.get('dress') else living.sweater(P, h.head_at, sleeve, look['sweater']) * 1.2 if look.get('sweater') else living.shirting(P, h.head_at, sleeve) * 1.2 if look.get('work') else living.check(P, h.head_at, sleeve) * 1.25 if look.get('check') else rgb(*tint), living.denim(P) if look.get('sweater') else rgb(.27, .225, .18), legs) * 1.5 if alive and name == 'Shirt' else c * 0 + mix(c, np.repeat(k[..., None], 3, -1), .6) * rgb(*tint) * 1.5; warp = np.stack([fbm(Q * 7 + i * 13, 3) for i in range(3)], -1)
        damp = fbm(Q * 4 + warp * .7, 5); c = mix(c, c * rgb(.42, .37, .29), step(-.1, .4, damp) * (.42 if alive else .9)); mud = step(.1, .5, fbm(Q * 14 + 50, 5) + .9 * step(.55, .05, P[..., 1]) - .1); c = mix(c, rgb(.050, .036, .024) * (1 + .6 * fbm(Q * 90, 2)[..., None]), mud * (.35 if alive else .8))
        chest = np.array([.02, h.head_at['spine_05'][1] - .02, .12]); bl = step(.40, .62, .95 * near(P, chest, .17) + .55 * near(P, chest + [-.06, -.27, 0], .16) + .55 * fbm(Q * np.array([30, 7, 30]) + warp, 4) + .2 * fbm(Q * 80, 2) - (9 if alive else .05)) if name == 'Shirt' else np.zeros_like(k)
        c = mix(c, rgb(.062, .012, .009), bl * .92); folds = (np.abs(noise(Q * np.array([7, 15, 7]) + warp * 1.2)) + .4 * np.abs(noise(Q * np.array([16, 30, 16]) + warp * 1.6 + 9))) ** .7 if alive and name == 'Shirt' else np.zeros_like(k); c = c * (1 - (.20 - .26 * np.clip(folds, 0, 1)) * (1 - .6 * legs))[..., None] if alive and name == 'Shirt' else c; hh = folds * .0042 * (1 - .62 * legs) + fbm(Q * 160, 2) * .00018 + mud * .0007 * (.6 + fbm(Q * 70, 3)) + bl * .0002; nn = slopes(hh, (.0011, .0011)); n = unit(np.stack([nm[..., 0] * 1.25 + nn[..., 0], nm[..., 1] * 1.25 + nn[..., 1], nm[..., 2]], -1)); r = .93 - .35 * bl * step(0, .4, fbm(Q * 20, 3)) - .12 * step(.1, .5, damp)
        extra = {}; mat = g.material(name, u8(spread(c.astype(np.float32), m)), u8(n * .5 + .5), u8(np.stack([ao, r, np.zeros_like(r)], -1)), doubleSided=True, **extra); cv, cu, cuv, cco, cw = smooth(d['fv'], d['fu'], uvs, d['co'], d['w']); t, t2 = triangles(cv, cu); put(name, mat, cco, normals(cco, t), cuv, cw, t, t2)
    if alive: dress(put, g, look, h, suit, fco, f_tri, fno, fw, names)
    # clouded eyes, bad teeth
    if not look.get('blind'):
     t, t2 = triangles(eyes['fv'], eyes['fu']); flat = eyes['uv'] * [1, -1] + [0, 1]; ok = ~(flat[t2].mean(1) > .86).all(1); t, t2 = t[ok], t2[ok]; no = normals(eyes['co'], t); # without the clear shell over the iris
     colour, film, wide = look.get('eyes', ('ice', .5, .0)); im = photo(f'{HOME}/eyes/materials/{colour}_eye.png', (512, 512)); Y, X = np.mgrid[:512, :512] / 512.; far = np.minimum(np.hypot(X - .2925, Y - .7025), np.hypot(X - .705, Y - .295)).astype(np.float32)
     y = np.stack([X * 12, Y * 12, 0 * X + 1], -1); im = mix(np.repeat(grey(im)[..., None], 3, -1), im, .45); im = mix(im, rgb(.010, .009, .008), step(wide + .006, wide - .006, far) if wide else 0 * far) # the pupil
     iris = step(.125, .105, far); im = mix(im, np.repeat(grey(im)[..., None], 3, -1) * rgb(.80, .84, .80), iris * .7) if alive else im; im = mix(im, rgb(.46, .47, .43) * (1 + .25 * fbm(y * 1.5, 4)[..., None]), iris * film * (.75 + .5 * fbm(y * .6 + 3, 3))); ball = 1 - iris; im = mix(im, im * rgb(.78, .70, .52), ball); red = 1 - step(.0, .05, np.abs(noise(y * 1.6 + fbm(y * 2, 3)[..., None]))); im = mix(im, rgb(.30, .035, .025), ball * (red * .55 + step(.17, .29, far) * .6) * step(.12, .2, far)); im = im * (1 - .55 * step(.15, .30, far))[..., None] * .8
     put('Eyes', g.material('Eyes', u8(im), None, u8(np.zeros((8, 8, 3)) + [1, .10, 0])), eyes['co'], no, eyes['uv'] * [1, -1] + [0, 1], eyes['w'], t, t2)
     if look.get('crop'):
         c, n, uv, t, i = living.short_hair(fco, f_tri[f_head], fno, face, int(look['seed']), look['crop'], look.get('stubble', 0)); put('Beard', g.material('Beard', u8(living.shades(*look['hairs'])), None, u8(np.zeros((8, 8, 3)) + [1, .5 if look['crop'] == 'messy' else .34, 0]), doubleSided=True), c, n, uv, fw[i], t, t, {k: (d[i], None) for k, d in fs.items()})
     if alive and not look.get('hair') and not look.get('crop'): wear_hair(put, g, look, face, fco, f_tri[f_head], fno, fw, fs, names)
     else:
      import hair; r = np.random.default_rng(int(look['seed'])); pts, way, size_ = [], [], []
      for k, sg in ((eye[0], np.sign(eye[0][0])), (eye[1], np.sign(eye[1][0]))): # brows
         n = look.get('brows', 150); u = r.beta(1.1, 1.3, n); pts.append(np.stack([k[0] + sg * (-.019 + .046 * u), k[1] + .0165 + .003 * np.sin(np.pi * u ** 1.3) - .007 * u ** 3 + r.normal(size=n) * .0022 * (1.1 - u), np.full(n, k[2] + .03)], 1)); way.append(np.stack([sg * (.35 + 1.2 * u), .9 - 1.5 * u, 0 * u], 1)); size_.append(r.uniform(.006, .012, n))
      if look.get('beard'): # an old man's stubble, in patches
         front = tri[(np.abs(h.co[tri].mean(1)[:, 0]) < .075) & (h.co[tri].mean(1)[:, 1] < mouth[1] + .022) & (h.co[tri].mean(1)[:, 1] > mouth[1] - .085) & (h.co[tri].mean(1)[:, 2] > mouth[2] - .095)]; at = (h.co[front[r.integers(0, len(front), look['beard'])]] * r.dirichlet((1, 1, 1), look['beard'])[..., None]).sum(1); at = at[(noise(at * 34) > -.25) & (np.linalg.norm((at - mouth) * [1, 2.6, .5], axis=1) > .031)]; pts.append(at); way.append(np.tile([0, -1., .1], (len(at), 1))); size_.append(r.uniform(.004, .011, len(at)))
      co, no, uvs, t, i = hair.bristles(fco, f_tri[f_head], fno, np.concatenate(pts), np.concatenate(way), np.concatenate(size_), .00032); put('Brows', g.material('Brows', u8(np.zeros((8, 8, 3)) + np.array(look.get('brow', (.07, .06, .05)))), None, u8(np.zeros((8, 8, 3)) + [1, .6, 0]), doubleSided=True), co, no, uvs, np.repeat(fw[i], 3, 0), t, t, {k: (np.repeat(d[i], 3, 0), None) for k, d in fs.items()})
    for name, d, f in (('Teeth', teeth, f'{HOME}/teeth/materials'), ('Tongue', tongue, f"{HOME}/tongue/tongue01")):
        t, t2 = triangles(d['fv'], d['fu']); no = normals(d['co'], t); tex = sorted(x for x in os.listdir(f) if x.endswith('.png')); im = photo(f'{f}/{tex[0]}', (512, 512)); y = np.stack([*np.meshgrid(np.arange(512) / 60, np.arange(512) / 60), np.ones((512, 512))], -1); im = im * rgb(.95, .80, .52) if name == 'Teeth' else im * rgb(.35, .24, .24); im = mix(im, im * rgb(.25, .13, .09), step(-.15, .5, fbm(y * 1.7, 4)) * .85)
        put(name, g.material(name, u8(im), None, u8(np.zeros((8, 8, 3)) + [1, .38, 0])), d['co'], no, d['uv'] * [1, -1] + [0, 1], d['w'], t, t2)
    if look.get('hair'): # wet and dark, fallen forward over the face
        import hair; shell, st = (np.concatenate([fco, suit['co']]), np.concatenate([f_tri, triangles(suit['fv'], suit['fu'])[0] + len(fco)])); st = st[(np.abs(shell[st][..., 0]) < .15).all(1)]; used = np.unique(st); back = np.full(len(shell), -1); back[used] = np.arange(len(used)); shell, st = shell[used], back[st]; co, no, uvs, t, hang = hair.grow(shell, st, normals(shell, st), np.array(eye), **(dict(locks=3000, thin=.55, cut=h.head_at['spine_05'][1] - .02, over=.55) if alive else {}))
        top, low = h.head_at['neck_02'][1] - .02, h.head_at['spine_05'][1] + .02; k = step(low, top, co[:, 1])[:, None]; w = np.zeros((len(co), len(names))); w[:, names.index('head')] = k[:, 0]; w[:, names.index('spine_05')] = 1 - k[:, 0]
        tone, up, cover = hair.sheet(); c = (tone * (.45 + .55 * up))[..., None] * (rgb(.060, .040, .028) if alive else rgb(.020, .016, .014)); put('Hair', g.material('Hair', u8(np.concatenate([c, cover[..., None]], -1)), None, u8(np.zeros((8, 8, 3)) + [1, .52, 0]), doubleSided=True, alphaMode='MASK', alphaCutoff=.4), co, no, uvs, w, t, t, {'hang': (hang, None)} if alive else {})
    import motion; motion.add(g, h, R, par, who, look); g.save(f'{out}/{who}.glb'); print(who, 'triangles', sum(g.j['accessors'][p['indices']]['count'] // 3 for m in g.j['meshes'] for p in m['primitives']))


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True); os.environ['OUT'] = sys.argv[1]
    for w in sys.argv[2:] or PEOPLE: body(w, sys.argv[1])
