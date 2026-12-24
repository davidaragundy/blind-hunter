"""The skin of slow water: small waves out of many directions, mostly along the stream, as slopes. python3 tools/water.py -> public/assets/surfaces/water_n.webp, 4 m a side, meets itself on every side."""
import numpy as np
from PIL import Image
N = 512; r = np.random.default_rng(5); f = np.fft.fftfreq(N, 1 / N); X, Y = np.meshgrid(f, f); k = np.hypot(X, Y) + 1e-6
A = k ** -2.1 * (k > 2.5) * np.exp(-(k / 70) ** 2) * (.35 + np.abs(X / k) ** 2); h = np.fft.ifft2(A * np.exp(2j * np.pi * r.random((N, N)))).real; h /= h.std()
gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)), (np.roll(h, -1, 0) - np.roll(h, 1, 0)); s = .16 / np.hypot(gx, gy).std() / 1.6; n = np.stack([-gx * s, -gy * s, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(((n * .5 + .5) * 255 + .5).astype(np.uint8)).save('public/assets/surfaces/water_n.webp', quality=90)
