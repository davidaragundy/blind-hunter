"""Builds the people of the house: python3 tools/enemy/build.py <out folder> [dead crawler pa mimic]. Needs numpy, scipy, numba and pillow, MAKEHUMAN set to the MakeHuman data folder, and MOTION to the folder with the two Quaternius libraries. Then node tools/enemy/pack.mjs."""
import sys, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import human as H
from human import Human, bones, triangles, normals, smooth, unit, HOME
from skin import raster, noise, fbm, step, mix, blur, spread, slopes
from glb import Glb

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
    # What is left of someone who has been down there longest: skin and bone, no eyes.
    'crawler': dict(shape={'macrodetails/caucasian-male-old': 1, 'macrodetails/universal-male-old-minmuscle-minweight': 1.12, 'lr:cheek/*-cheek-volume-decr': 1.2, 'lr:cheek/*-cheek-inner-decr': 1.2, 'lr:cheek/*-cheek-bones-incr': 1, 'head/head-fat-decr': 1.2, 'head/head-age-incr': 1, 'forehead/forehead-temple-decr': 1.3, 'lr:eyes/*-eye-push1-in': 1, 'lr:eyes/*-eye-push2-in': 1, 'nose/nose-volume-decr': 1, 'nose/nose-scale-depth-decr': 1.7, 'nose/nose-scale-horiz-decr': .5, 'nose/nose-base-up': .6, 'neck/neck-scale-horiz-decr': .8, 'mouth/mouth-scale-horiz-incr': .9, 'mouth/mouth-upperlip-middle-up': 1, 'mouth/mouth-lowerlip-middle-down': 1, 'mouth/mouth-upperlip-volume-decr': 1, 'mouth/mouth-lowerlip-volume-decr': 1, 'stomach/stomach-tone-decr': .3, 'hip/hip-scale-horiz-decr': .5, 'torso/torso-muscle-pectoral-decr': 1,
        'lr:armslegs/*-hand-fingers-length-incr': 1.1, 'lr:armslegs/*-hand-fingers-diameter-decr': 1, 'lr:armslegs/*-lowerarm-scale-vert-incr': .8, 'lr:armslegs/*-upperarm-fat-decr': .8, 'lr:armslegs/*-lowerarm-fat-decr': .6, 'lr:armslegs/*-upperleg-fat-decr': 1, 'lr:armslegs/*-lowerleg-fat-decr': .8, 'asym/asym-jaw-1-l': 1, 'asym/asym-brown-2-l': .8, 'asym/asym-cheek-1-l': 1},
        skin='middleage_lightskinned_male_diffuse2', suit='male_casualsuit01', only='rags', shoes=None, seed=11., rot=1., sores=.05, ribs=1., blind=True, crawls=True, pale=1.),
    # What calls to you in Nora's voice: a young woman's build, soaked dress, wet hair over most of a face.
    'mimic': dict(shape={'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-minmuscle-minweight': 1.05, 'macrodetails/height/female-young-minmuscle-minweight-maxheight': .35, 'lr:cheek/*-cheek-volume-decr': 1, 'lr:cheek/*-cheek-inner-decr': .9, 'lr:cheek/*-cheek-bones-incr': .5, 'head/head-fat-decr': .8, 'lr:eyes/*-eye-push1-in': .8, 'lr:eyes/*-eye-push2-in': .8, 'lr:eyes/*-eye-scale-incr': .5, 'mouth/mouth-scale-horiz-incr': 1.6, 'mouth/mouth-angles-up': .9, 'mouth/mouth-upperlip-volume-decr': .6, 'mouth/mouth-lowerlip-volume-decr': .6, 'neck/neck-scale-vert-incr': .9, 'neck/neck-scale-horiz-decr': .5,
        'lr:armslegs/*-hand-fingers-length-incr': 1.3, 'lr:armslegs/*-hand-fingers-diameter-decr': .8, 'lr:armslegs/*-lowerarm-scale-vert-incr': .5},
        skin='young_lightskinned_female_diffuse', suit='female_elegantsuit01', shoes=None, hair=True, eyes=('brown', .10, .062), brows=80, seed=31., rot=.75, pale=1.3, sores=-.10, bright=.74, plain=True, cloth=(.56, .54, .49)),
    # Pa: big once, still broad, in the overalls he was buried in.
    'pa': dict(shape={'macrodetails/caucasian-male-old': 1, 'macrodetails/universal-male-old-averagemuscle-averageweight': .5, 'macrodetails/universal-male-old-maxmuscle-averageweight': .3, 'macrodetails/universal-male-old-averagemuscle-maxweight': .2, 'macrodetails/height/male-old-averagemuscle-averageweight-maxheight': .5, 'head/head-age-incr': 1, 'head/head-square': .5, 'lr:cheek/*-cheek-volume-decr': .7, 'lr:cheek/*-cheek-bones-incr': .5, 'lr:eyes/*-eye-push1-in': .7, 'lr:eyes/*-eye-bag-out': .8, 'lr:eyes/*-eye-eyefold-down': .8, 'eyebrows/eyebrows-trans-forward': .8, 'eyebrows/eyebrows-angle-down': .7, 'eyebrows/eyebrows-trans-down': .6, 'nose/nose-volume-incr': .4, 'nose/nose-hump-incr': .6, 'mouth/mouth-angles-down': .8, 'mouth/mouth-laugh-lines-in': .9, 'neck/neck-double-incr': .5, 'chin/chin-prominent-incr': .4, 'forehead/forehead-temple-decr': .4, 'asym/asym-brown-1-l': .7, 'lr:armslegs/*-hand-scale-incr': .5},
        skin='old_lightskinned_male_diffuse', suit='male_worksuit01', shoes='shoes03', eyes=('brownlight', .38, .0), brow=(.42, .40, .36), brows=210, beard=1500, seed=23., rot=.8, pale=.7, sores=-.05, cloth=(.36, .33, .29)),
}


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


def near(P, at, r): return np.exp(-((P - at) ** 2).sum(-1) / (r * r))


def body(who, out):
    look = PEOPLE[who]; h = Human(look['shape']); h.place(); R = h.rest(); names = h.names; par = [-1] + [names.index(v[0]) for v in bones().values()]
    suit = h.wear('clothes', look['suit']) if look.get('suit') else None; shoes = h.wear('clothes', look['shoes']) if look.get('shoes') else None; eyes = h.wear('eyes', 'high-poly'); teeth = h.wear('teeth', look.get('teeth', 'teeth_base')); tongue = h.wear('tongue', 'tongue01')
    from scipy.spatial import cKDTree
    if look.get('only') == 'rags': # what is left of the trousers: below the belt, torn off above the knee
        c = suit['co']; part = pieces(len(c), suit['fv']); legs = np.array([c[part == p][:, 1].min() < .4 for p in range(part.max() + 1)])[part]; ragged = h.head_at['calf_l'][1] + .07 + .09 * noise(c * 23) + .05 * noise(c * 60); ok = (legs & (c[:, 1] > ragged) & (c[:, 1] < h.head_at['pelvis'][1] + .05))[suit['fv']].all(1); suit['fv'], suit['fu'] = suit['fv'][ok], suit['fu'][ok]; near_ = cKDTree(c[np.unique(suit['fv'])]).query(h.co)[0]; suit['hide'] = np.array([v for v in suit['hide'] if near_[v] < .022 and h.co[v, 1] > ragged.max() + .0], int)
    for d in (suit, shoes): # skin never pokes through cloth
        if d is None: continue
        used = np.unique(d['fv']); t, _ = triangles(d['fv'], d['fu']); cn = normals(d['co'], t)[used]; far, k = cKDTree(d['co'][used]).query(h.co); o = ((h.co - d['co'][used][k]) * cn[k]).sum(1); body_ = np.zeros(len(h.co), bool); body_[np.unique(h.fv[h.group == 0])] = True; push = body_ & (far < .03) & (o > -.007) & (h.weights[:, h.names.index('head')] < .3); h.co[push] -= cn[k][push] * (o[push] + .007)[:, None]
    if look.get('blind'): # the sockets are holes
        for S in 'LR': k = h.joint(f'eye.{S}____head') + [0, 0, .012]; d = h.co - k; r = np.sqrt((d[:, 0] / .0175) ** 2 + (d[:, 1] / .0135) ** 2); on = (r < 1) & (np.abs(d[:, 2]) < .03) & (h.group_of_body()); h.co[on, 2] -= .019 * (1 - r[on] ** 2)
    fv, fu = h.fv[h.group == 0], h.fu[h.group == 0]; hide = set(np.concatenate([d['hide'] for d in (suit, shoes) if d is not None] + [np.zeros(0, int)]).tolist()); show = ~np.array([all(int(v) in hide for v in f) for f in fv]); tri_all, _ = triangles(fv, fu); nor = normals(h.co, tri_all); tri, tu = triangles(fv[show], fu[show]); uv = h.uv * [1, -1] + [0, 1]
    ffv, ffu, fuv, fco, fw = smooth(fv[show], fu[show], uv, h.co, h.weights); f_tri, f_tu = triangles(ffv, ffu); fno = normals(fco, f_tri); fmid = fuv[f_tu].mean(1); f_head = (fmid[:, 0] > HEAD[0]) & (fmid[:, 1] > HEAD[1]) & (fmid[:, 1] < HEAD[3])
    mid = uv[tu].mean(1); on_head = (mid[:, 0] > HEAD[0]) & (mid[:, 1] > HEAD[1]) & (mid[:, 1] < HEAD[3])
    g = Glb(); W = np.zeros((len(names), 4, 4)); W[:, 3, 3] = 1
    for i, n in enumerate(names): W[i, :3, :3] = R[n]; W[i, :3, 3] = h.head_at[n]
    L = np.array([W[i] if par[i] < 0 else np.linalg.inv(W[par[i]]) @ W[i] for i in range(len(names))]); from motion import quat; g.skeleton(names, par, quat(L[:, :3, :3]), L[:, :3, 3], W)
    eye = [h.joint(f'eye.{S}____head') for S in 'LR']; mouth = h.co[np.unique(h.fv[h.group == h.groups.index('helper-upper-teeth')])].mean(0)
    def put(name, mat, co, no, uvs, w, t, t2):
        key, idx = np.unique(np.stack([t.reshape(-1), t2.reshape(-1)], 1), axis=0, return_inverse=True); g.mesh(name, mat, co[key[:, 0]], no[key[:, 0]], uvs[key[:, 1]], w[key[:, 0]], idx.reshape(-1, 3))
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
        c, hh, r, cav = paint(sheet, P, N, m, per, look, marks); n = slopes(np.where(m, hh, 0), per); n[~m] = (0, 0, 1)
        orm = np.stack([cav, r, np.zeros_like(r)], -1); mat = g.material(part, u8(spread(c.astype(np.float32), m) ** (1 / 1.0)), u8(n * .5 + .5), u8(spread(orm.astype(np.float32), m))); put(part, mat, fco, fno, to(fuv), fw, f_tri[fine], f_tu[fine])
    size = look.get('size', 1024); skin('Head', tri[on_head], tu[on_head], f_head, HEAD, (size, size)); skin('Male_Body', tri[~on_head], tu[~on_head], ~f_head, (0, 0, 1, 1), (size, size))
    for name, d, tint in (('Shirt', suit, look.get('cloth', (.55, .52, .46))), ('Shoes', shoes, (.30, .26, .22))):
        if d is None: continue
        t, t2 = triangles(d['fv'], d['fu']); no = normals(d['co'], t); uvs = d['uv'] * [1, -1] + [0, 1]; S = (size, size) if name == 'Shirt' else (512, 512); (P, N), m = raster(uvs % 1 if uvs.max() > 1.01 else uvs, t2, S, [d['co'][t], no[t]]); base = os.path.basename(d['dir']); c = photo(f"{d['dir']}/{base}_diffuse.png", S)
        nf = f"{d['dir']}/{base}_normal.png"; nm = photo(nf, S) * 2 - 1 if os.path.exists(nf) else np.zeros(P.shape) + [0, 0, 1]; ao = photo(f"{d['dir']}/{base}_ao.png", S)[..., 0] if os.path.exists(f"{d['dir']}/{base}_ao.png") else np.ones(P.shape[:2], np.float32)
        if look.get('plain') and name == 'Shirt': c = np.repeat((.62 + .5 * (grey(c) - blur(grey(c), 6)))[..., None], 3, -1).astype(np.float32) * ao[..., None]
        Q = P + look['seed']; k = grey(c); c = mix(c, np.repeat(k[..., None], 3, -1), .6) * rgb(*tint) * 1.5; warp = np.stack([fbm(Q * 7 + i * 13, 3) for i in range(3)], -1)
        damp = fbm(Q * 4 + warp * .7, 5); c = mix(c, c * rgb(.42, .37, .29), step(-.1, .4, damp) * .9); mud = step(.1, .5, fbm(Q * 14 + 50, 5) + .9 * step(.55, .05, P[..., 1]) - .1); c = mix(c, rgb(.050, .036, .024) * (1 + .6 * fbm(Q * 90, 2)[..., None]), mud * .8)
        chest = np.array([.02, h.head_at['spine_05'][1] - .02, .12]); bl = step(.40, .62, .95 * near(P, chest, .17) + .55 * near(P, chest + [-.06, -.27, 0], .16) + .55 * fbm(Q * np.array([30, 7, 30]) + warp, 4) + .2 * fbm(Q * 80, 2) - .05) if name == 'Shirt' else np.zeros_like(k)
        c = mix(c, rgb(.062, .012, .009), bl * .92); hh = fbm(Q * 160, 2) * .00018 + mud * .0007 * (.6 + fbm(Q * 70, 3)) + bl * .0002; nn = slopes(hh, (.0011, .0011)); n = unit(np.stack([nm[..., 0] * 1.25 + nn[..., 0], nm[..., 1] * 1.25 + nn[..., 1], nm[..., 2]], -1)); r = .93 - .35 * bl * step(0, .4, fbm(Q * 20, 3)) - .12 * step(.1, .5, damp)
        extra = {}; mat = g.material(name, u8(spread(c.astype(np.float32), m)), u8(n * .5 + .5), u8(np.stack([ao, r, np.zeros_like(r)], -1)), doubleSided=True, **extra); cv, cu, cuv, cco, cw = smooth(d['fv'], d['fu'], uvs, d['co'], d['w']); t, t2 = triangles(cv, cu); put(name, mat, cco, normals(cco, t), cuv, cw, t, t2)
    # clouded eyes, bad teeth
    if not look.get('blind'):
     t, t2 = triangles(eyes['fv'], eyes['fu']); flat = eyes['uv'] * [1, -1] + [0, 1]; ok = ~(flat[t2].mean(1) > .86).all(1); t, t2 = t[ok], t2[ok]; no = normals(eyes['co'], t); # without the clear shell over the iris
     colour, film, wide = look.get('eyes', ('ice', .5, .0)); im = photo(f'{HOME}/eyes/materials/{colour}_eye.png', (512, 512)); Y, X = np.mgrid[:512, :512] / 512.; far = np.minimum(np.hypot(X - .2925, Y - .7025), np.hypot(X - .705, Y - .295)).astype(np.float32)
     y = np.stack([X * 12, Y * 12, 0 * X + 1], -1); im = mix(np.repeat(grey(im)[..., None], 3, -1), im, .45); im = mix(im, rgb(.010, .009, .008), step(wide + .006, wide - .006, far) if wide else 0 * far) # the pupil
     iris = step(.125, .105, far); im = mix(im, rgb(.46, .47, .43) * (1 + .25 * fbm(y * 1.5, 4)[..., None]), iris * film * (.75 + .5 * fbm(y * .6 + 3, 3))); ball = 1 - iris; im = mix(im, im * rgb(.78, .70, .52), ball); red = 1 - step(.0, .05, np.abs(noise(y * 1.6 + fbm(y * 2, 3)[..., None]))); im = mix(im, rgb(.30, .035, .025), ball * (red * .55 + step(.17, .29, far) * .6) * step(.12, .2, far)); im = im * (1 - .55 * step(.15, .30, far))[..., None] * .8
     put('Eyes', g.material('Eyes', u8(im), None, u8(np.zeros((8, 8, 3)) + [1, .10, 0])), eyes['co'], no, eyes['uv'] * [1, -1] + [0, 1], eyes['w'], t, t2)
     import hair; r = np.random.default_rng(int(look['seed'])); pts, way, size_ = [], [], []
     for k, sg in ((eye[0], np.sign(eye[0][0])), (eye[1], np.sign(eye[1][0]))): # brows
        n = look.get('brows', 150); u = r.beta(1.1, 1.3, n); pts.append(np.stack([k[0] + sg * (-.019 + .046 * u), k[1] + .0165 + .003 * np.sin(np.pi * u ** 1.3) - .007 * u ** 3 + r.normal(size=n) * .0022 * (1.1 - u), np.full(n, k[2] + .03)], 1)); way.append(np.stack([sg * (.35 + 1.2 * u), .9 - 1.5 * u, 0 * u], 1)); size_.append(r.uniform(.006, .012, n))
     if look.get('beard'): # an old man's stubble, in patches
        front = tri[(np.abs(h.co[tri].mean(1)[:, 0]) < .075) & (h.co[tri].mean(1)[:, 1] < mouth[1] + .022) & (h.co[tri].mean(1)[:, 1] > mouth[1] - .085) & (h.co[tri].mean(1)[:, 2] > mouth[2] - .095)]; at = (h.co[front[r.integers(0, len(front), look['beard'])]] * r.dirichlet((1, 1, 1), look['beard'])[..., None]).sum(1); at = at[(noise(at * 34) > -.25) & (np.linalg.norm((at - mouth) * [1, 2.6, .5], axis=1) > .031)]; pts.append(at); way.append(np.tile([0, -1., .1], (len(at), 1))); size_.append(r.uniform(.004, .011, len(at)))
     co, no, uvs, t, i = hair.bristles(fco, f_tri[f_head], fno, np.concatenate(pts), np.concatenate(way), np.concatenate(size_), .00032); put('Brows', g.material('Brows', u8(np.zeros((8, 8, 3)) + np.array(look.get('brow', (.07, .06, .05)))), None, u8(np.zeros((8, 8, 3)) + [1, .6, 0]), doubleSided=True), co, no, uvs, np.repeat(fw[i], 3, 0), t, t)
    for name, d, f in (('Teeth', teeth, f'{HOME}/teeth/materials'), ('Tongue', tongue, f"{HOME}/tongue/tongue01")):
        t, t2 = triangles(d['fv'], d['fu']); no = normals(d['co'], t); tex = sorted(x for x in os.listdir(f) if x.endswith('.png')); im = photo(f'{f}/{tex[0]}', (512, 512)); y = np.stack([*np.meshgrid(np.arange(512) / 60, np.arange(512) / 60), np.ones((512, 512))], -1); im = im * rgb(.95, .80, .52) if name == 'Teeth' else im * rgb(.35, .24, .24); im = mix(im, im * rgb(.25, .13, .09), step(-.15, .5, fbm(y * 1.7, 4)) * .85)
        put(name, g.material(name, u8(im), None, u8(np.zeros((8, 8, 3)) + [1, .38, 0])), d['co'], no, d['uv'] * [1, -1] + [0, 1], d['w'], t, t2)
    if look.get('hair'): # wet and dark, fallen forward over the face
        import hair; shell, st = (np.concatenate([fco, suit['co']]), np.concatenate([f_tri, triangles(suit['fv'], suit['fu'])[0] + len(fco)])); st = st[(np.abs(shell[st][..., 0]) < .15).all(1)]; used = np.unique(st); back = np.full(len(shell), -1); back[used] = np.arange(len(used)); shell, st = shell[used], back[st]; co, no, uvs, t = hair.grow(shell, st, normals(shell, st), np.array(eye))
        top, low = h.head_at['neck_02'][1] - .02, h.head_at['spine_05'][1] + .02; k = step(low, top, co[:, 1])[:, None]; w = np.zeros((len(co), len(names))); w[:, names.index('head')] = k[:, 0]; w[:, names.index('spine_05')] = 1 - k[:, 0]
        tone, up, cover = hair.sheet(); c = (tone * (.45 + .55 * up))[..., None] * rgb(.020, .016, .014); put('Hair', g.material('Hair', u8(np.concatenate([c, cover[..., None]], -1)), None, u8(np.zeros((8, 8, 3)) + [1, .52, 0]), doubleSided=True, alphaMode='MASK', alphaCutoff=.4), co, no, uvs, w, t, t)
    import motion; motion.add(g, h, R, par, who, look); g.save(f'{out}/{who}.glb'); print(who, 'triangles', sum(g.j['accessors'][p['indices']]['count'] // 3 for m in g.j['meshes'] for p in m['primitives']))


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True); os.environ['OUT'] = sys.argv[1]
    for w in sys.argv[2:] or PEOPLE: body(w, sys.argv[1])
