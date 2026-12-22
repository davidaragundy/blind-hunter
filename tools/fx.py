"""Draws the smoke and the muzzle fire. Writes smoke.webp and flame.webp, four pictures in each, and grain.webp, the skin of leather, to public/assets/fx. python3 tools/fx.py (numpy, scipy, pillow)
smoke: red is how thick it is, green how bright lit from the front, blue how bright lit from behind. flame: three bursts and a streak for sparks."""
import os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, zoom
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'fx')
def noise(rng, n, cells):
    k = max(2, n // cells); a = zoom(rng.normal(size=(cells + 3,) * 3), k, order=3)[k:k + n, k:k + n, k:k + n]; return (a - a.mean()) / a.std()
def smoke(seed, n=128):
    rng = np.random.default_rng(seed); z, y, x = np.mgrid[0:n, 0:n, 0:n] / (n / 2) - 1; big = noise(rng, n, 4)
    fbm = big * .5 + noise(rng, n, 8) * .3 + (.6 - np.abs(noise(rng, n, 16))) * .34 + (.6 - np.abs(noise(rng, n, 32))) * .18
    r = np.sqrt((x * 1.05) ** 2 + y ** 2 + z ** 2); d = np.clip((.5 - r) * 1.5 + fbm * .85, 0, 1.5) ** 1.3 * np.clip((.97 - r) * 5, 0, 1)
    s = d * (4.2 / n); through = np.cumsum(s, 0); front = np.exp(-(through - s)); shade = front ** 2.2; back = np.exp(-(through[-1] - through) * 2.2)
    # what is seen: light that came in from the front, or from behind, times what is left on the way to the eye
    a = 1 - np.exp(-through[-1]); lit = (shade * np.exp(-np.cumsum(s, 1) * .9) * s * front).sum(0) / np.maximum(a, 1e-3); rim = (back * s * front).sum(0) / np.maximum(a, 1e-3)
    return np.dstack([a, np.clip(lit * 1.25, 0, 1), np.clip(rim * 1.25, 0, 1)])
def flame(seed, n=256):
    rng = np.random.default_rng(seed); y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1
    def cloud(s): k = G(rng.normal(size=(n, n)), s, mode='wrap'); return (k - k.mean()) / k.std()
    X, Y = x + cloud(26) * .1 + cloud(11) * .05 + cloud(5) * .022, y + cloud(26) * .1 + cloud(11) * .05 + cloud(5) * .022; R, A = np.hypot(X, Y), np.arctan2(Y, X)
    arms = sum(rng.uniform(.4, 1) * np.clip(np.cos((A - rng.uniform(0, 6.28)) / 2), 0, 1) ** rng.uniform(40, 120) for _ in range(9)); edge = .56 + .36 * np.clip(arms, 0, 1.4)
    ball = np.clip(1 - R / edge, 0, 1); f = ball ** .75 * np.clip(.72 + .3 * (cloud(9) * .6 + cloud(4) * .4), .1, 1.4) + np.exp(-(np.hypot(x, y) / .2) ** 2) * .8
    f = G(np.clip(f, 0, 1.4), 1.1) * np.clip((1 - np.hypot(x, y)) * 5, 0, 1); return np.dstack([np.clip(f * 1.5, 0, 1), np.clip(f ** 1.75 * 1.05, 0, 1), np.clip(f ** 3.3 * .85, 0, 1)])
def streak(n=256):
    y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; f = np.exp(-(y / .2) ** 2) * np.clip(1 - x ** 2, 0, 1) ** 1.5; return np.dstack([f, f * .72, f * .38])
def grain(n=256, k=560):
    # leather: a scatter of little pillows with creases between them, repeating at the edges
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(4); p = rng.uniform(0, n, (k, 2)); 
    for _ in range(6): # spread them out evenly
        q = np.vstack([p + (i * n, j * n) for i in (-1, 0, 1) for j in (-1, 0, 1)]); d, w = cKDTree(q).query(p, 2); away = p - q[w[:, 1]]; p = (p + away / np.maximum(d[:, 1:], 1e-3) * np.clip(9 - d[:, 1:], 0, 3)) % n
    q = np.vstack([p + (i * n, j * n) for i in (-1, 0, 1) for j in (-1, 0, 1)]); g = np.stack(np.mgrid[0:n, 0:n], -1).reshape(-1, 2) + G(rng.normal(size=(n, n, 2)), (5, 5, 0), mode='wrap').reshape(-1, 2) * 22; d = cKDTree(q).query(g, 2)[0]
    h = G(np.clip((d[:, 1] - d[:, 0]) / 5, 0, 1).reshape(n, n) ** .6, .9, mode='wrap') + G(rng.normal(size=(n, n)), 1.2, mode='wrap') * .12; dx, dy = (np.roll(h, -1, a) - np.roll(h, 1, a) for a in (1, 0)); return np.dstack([.5 - dx * .5, .5 + dy * .5, h * .8])
def sheet(a, name, size): t = np.vstack([np.hstack(a[:2]), np.hstack(a[2:])]); Image.fromarray((np.clip(t, 0, 1) * 255).astype('uint8')).resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), quality=88, method=6)
sheet([smoke(s) for s in (3, 8, 21, 34)], 'smoke.webp', 512); sheet([flame(5), flame(12), flame(27), streak()], 'flame.webp', 512)
Image.fromarray((np.clip(grain(), 0, 1) * 255).astype('uint8')).save(os.path.join(OUT, 'grain.webp'), quality=90, method=6)
