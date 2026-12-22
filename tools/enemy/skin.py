"""Painting in texture space: where every texel sits on the body, seamless 3D noise there, and normal maps from height."""
import numba
import numpy as np


def raster(uv, tri, size, attrs):
    """Fills each attribute (one row per triangle corner: tri count, 3, n) over the texture. Returns the images and which texels are covered."""
    w, h = size; out = [np.zeros((h, w, a.shape[-1]), np.float32) for a in attrs]; mask = np.zeros((h, w), bool); P = uv * [w, h] - .5
    for t in range(len(tri)):
        a, b, c = P[tri[t]]; x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 2; x1 = min(x1, w); y1 = min(y1, h)
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if x0 >= x1 or y0 >= y1 or abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; s = 1 - u - v
        e = 1.2 / max(np.sqrt(abs(d)), 1); inside = (u >= -e) & (v >= -e) & (s >= -e); hard = (u >= -1e-6) & (v >= -1e-6) & (s >= -1e-6); put = inside & (hard | ~mask[y0:y1, x0:x1])
        if not put.any(): continue
        yy, xx = Y[put], X[put]; k = np.stack([u[put], v[put], s[put]], 1)
        for o, at in zip(out, attrs): o[yy, xx] = k @ at[t]
        mask[yy, xx] = True
    return out, mask


_p = np.random.default_rng(11).permutation(256); _p = np.concatenate([_p, _p, _p]).astype(np.int32); _g = np.random.default_rng(5).normal(size=(256, 3)).astype(np.float32); _g /= np.linalg.norm(_g, axis=1, keepdims=True)


@numba.njit(parallel=True, fastmath=True, cache=True)
def _noise(p, P, G):
    out = np.empty(len(p), np.float32)
    for n in numba.prange(len(p)):
        i0, i1, i2 = int(np.floor(p[n, 0])), int(np.floor(p[n, 1])), int(np.floor(p[n, 2])); f0, f1, f2 = p[n, 0] - i0, p[n, 1] - i1, p[n, 2] - i2; i0 &= 255; i1 &= 255; i2 &= 255; r = 0.
        u0, u1, u2 = f0 * f0 * f0 * (f0 * (f0 * 6 - 15) + 10), f1 * f1 * f1 * (f1 * (f1 * 6 - 15) + 10), f2 * f2 * f2 * (f2 * (f2 * 6 - 15) + 10)
        for c in range(8):
            a, b, d = c & 1, c >> 1 & 1, c >> 2 & 1; g = G[P[P[P[i0 + a] + i1 + b] + i2 + d]]; r += (u0 if a else 1 - u0) * (u1 if b else 1 - u1) * (u2 if d else 1 - u2) * ((f0 - a) * g[0] + (f1 - b) * g[1] + (f2 - d) * g[2])
        out[n] = r * 1.6
    return out


def noise(p):
    """Gradient noise, about -1 to 1."""
    p = np.asarray(p, np.float32); return _noise(p.reshape(-1, 3), _p, _g).reshape(p.shape[:-1])


def fbm(p, octaves=4, gain=.5):
    a, s, t = 1., 0, 0
    for k in range(octaves): s = s + a * noise(p * 2 ** k + 17.3 * k); t += a; a *= gain
    return s / t


step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, k: a + (b - a) * (k[..., None] if np.ndim(k) == 2 and max(np.ndim(a), np.ndim(b)) in (1, 3) else k)


def blur(im, r):
    """Three box passes, close to a gaussian."""
    n = max(1, int(round(r)));
    for ax in (0, 1):
        for _ in range(3):
            c = np.cumsum(np.concatenate([np.repeat(im.take([0], ax), n + 1, ax), im, np.repeat(im.take([-1], ax), n, ax)], ax), ax, dtype=np.float64); L = im.shape[ax]; im = ((c.take(range(2 * n + 1, 2 * n + 1 + L), ax) - c.take(range(0, L), ax)) / (2 * n + 1)).astype(np.float32)
    return im


def spread(im, mask, n=8):
    """Pushes colour past the edge of each island, so distant copies of the texture do not bleed the background in."""
    im, m = im.copy(), mask.copy()
    for _ in range(n):
        s, c = np.zeros_like(im), np.zeros(m.shape, np.float32)
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            q = np.roll(m, (dy, dx), (0, 1)); s += np.roll(im, (dy, dx), (0, 1)) * (q[..., None] if im.ndim == 3 else q); c += q
        new = ~m & (c > 0); im[new] = s[new] / (c[new][:, None] if im.ndim == 3 else c[new]); m |= new
    return im


def slopes(height, per):
    """Tangent-space normals from a height in metres. per: metres one texel covers across and down (images)."""
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * per[0]); gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * per[1]); n = np.stack([-gx, gy, np.ones_like(gx)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
