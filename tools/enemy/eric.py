"""The father from the neck down, for when he looks at himself: python3 tools/enemy/eric.py <out folder>, then node tools/enemy/pack.mjs <out folder> eric. His arms are not here (tools/arms.py makes those), and nothing moves by itself: src/game/body.ts puts his feet where he steps. Needs what build.py needs, without MOTION."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import blur, bones, fbm, grey, lay, mix, normals, photo, pieces, raster, rgb, skeleton, slopes, spread, step, triangles, u8, unit
from human import Human, smooth
from skin import noise

SHAPE = {'macrodetails/caucasian-male-young': .5, 'macrodetails/caucasian-male-old': .5, 'macrodetails/universal-male-young-averagemuscle-averageweight': .6, 'macrodetails/universal-male-old-averagemuscle-averageweight': .4}


def eric(out):
    h = Human(SHAPE); h.place(); R = h.rest(); names = h.names; par = [-1] + [names.index(v[0]) for v in bones().values()]; g = skeleton(h, R, names, par)
    for name, d in (('Clothes', h.wear('clothes', 'male_casualsuit01')), ('Boots', h.wear('clothes', 'shoes04'))):
        c = d['co']; arm = d['w'][:, [names.index(f'{b}_{q}') for b in ('upperarm', 'lowerarm', 'hand') for q in 'lr']].sum(1)
        if name == 'Clothes': ok = (arm < .55)[d['fv']].all(1) & (c[d['fv']][..., 1].mean(1) > .09); d['fv'], d['fu'] = d['fv'][ok], d['fu'][ok]
        t, t2 = triangles(d['fv'], d['fu']); no = normals(c, t); uv = d['uv'] * [1, -1] + [0, 1]; S = (2048, 2048) if name == 'Clothes' else (1024, 1024); base = os.path.basename(d['dir']); belt = h.head_at['spine_01'][1] - .02
        low = np.zeros(len(c)); part = pieces(len(c), d['fv'])
        for p in np.unique(part[np.unique(d['fv'])]): on = part == p; low[on] = c[on][:, 1].min() < .4
        (P, N, L), m = raster(uv % 1 if uv.max() > 1.01 else uv, t2, S, [c[t], no[t], np.repeat(low[t][..., None], 3, -1).astype(float)]); L = L[..., :1]
        photo_ = photo(f"{d['dir']}/{base}_diffuse.png", S); f = f"{d['dir']}/{base}_ao.png"; ao = photo(f, S)[..., 0] if os.path.exists(f) else np.ones(S, np.float32); f = f"{d['dir']}/{base}_normal.png"; nm = photo(f, S) * 2 - 1 if os.path.exists(f) else np.zeros(P.shape) + [0, 0, 1]
        Q = P + 5.; warp = np.stack([fbm(Q * 9 + k * 31, 3) for k in range(3)], -1); k = grey(photo_)
        if name == 'Clothes':
            shirt = rgb(.385, .395, .405) * (1 + .9 * (k - blur(k, 24)) + .10 * fbm(P * 26, 4) + .05 * noise(P * 700))[..., None]; jeans = mix(np.repeat(k[..., None], 3, -1), photo_, .8) * rgb(1.12, 1.16, 1.24) * (1 + .10 * noise(P * np.array([900, 260, 900])))[..., None]
            knees = sum(np.exp(-((P - h.head_at[f'calf_{q}'] - [0, .01, .05]) ** 2 / [.006, .010, .006]).sum(-1)) for q in 'lr'); hem = step(.30, .10, P[..., 1]); mud = step(.18, .60, fbm(Q * 12 + 50, 5) + .75 * hem + .55 * knees)
            col = mix(shirt, jeans, L); r = .94 - .10 * step(.1, .5, fbm(Q * 5, 4)); folds = (np.abs(noise(Q * np.array([7, 15, 7]) + warp * 1.2)) + .4 * np.abs(noise(Q * np.array([16, 30, 16]) + warp * 1.6 + 9))) ** .7; high = folds * .0040 * (1 - .75 * L[..., 0])
        else: col = np.repeat(np.clip(.6 + 1.5 * (k - blur(k, 12)), .2, 1.2)[..., None], 3, -1) * rgb(.20, .135, .085); mud = step(.05, .55, fbm(Q * 22 + 50, 5) + .9 * step(.05, .0, P[..., 1])); r = .70 + .12 * fbm(Q * 40, 3); high = fbm(Q * 130, 3) * .0004
        col = mix(col, rgb(.095, .070, .048) * (1 + .5 * fbm(Q * 90, 2)[..., None]), mud * .72); col = mix(col, col * rgb(.60, .56, .50), step(.0, .5, fbm(Q * 5 + 90, 5)) * .35); high = high + fbm(Q * 160, 2) * .00015 + mud * .0006 * (.6 + fbm(Q * 70, 3)); r = mix(r, .97, mud)
        nn = slopes(np.where(m, high, 0), (.0008, .0008)); n = unit(np.stack([nm[..., 0] * 1.1 + nn[..., 0], nm[..., 1] * 1.1 + nn[..., 1], nm[..., 2]], -1))
        material = g.material(name, u8(spread(col.astype(np.float32), m)), u8(spread(n.astype(np.float32), m) * .5 + .5), u8(spread(np.stack([ao, r, np.zeros_like(r)], -1).astype(np.float32), m)), doubleSided=True)
        cv, cu, cuv, cco, cw = smooth(d['fv'], d['fu'], uv, c, d['w']); t, t2 = triangles(cv, cu); lay(g, name, material, cco, normals(cco, t), cuv, cw, t, t2)
    os.makedirs(out, exist_ok=True); g.save(f'{out}/eric.glb'); print('eric', {k: np.round(v, 3).tolist() for k, v in h.head_at.items() if k in ('pelvis', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'neck_01', 'upperarm_l', 'head')}, 'triangles', sum(g.j['accessors'][p['indices']]['count'] // 3 for m in g.j['meshes'] for p in m['primitives']))


if __name__ == '__main__': eric(sys.argv[1])
