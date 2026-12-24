"""The far hills and the clouds: a strip of Poly Haven's panorama 'kloetzle_blei' (Andreas Mischok, CC0), wooded ridges in November under a flat grey sky, without its rock, its castle and its town. A third of a turn, joined end to end. The game colours it with each place's own sky. python3 tools/sky.py <kloetzle_blei.jpg>"""
import sys, numpy as np
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); W, H = im.size; X0, X1, FADE = int(.1125 * W), int(.418 * W), int(.030 * W); LOW, HIGH = -5., 50. # what of it, in degrees up
d = H / 180; k = (X1 - X0 - FADE) / (W / 3); a = np.asarray(im.crop((X0, int(H / 2 - HIGH * k * d), X1, int(H / 2 - LOW * k * d))), np.float32) / 255; a = np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
m = a.mean(-1); m = m / m[: m.shape[0] // 2].mean(); crest = np.array([np.argmax(m[:, q: q + 60].mean(1) < .45) for q in range(0, a.shape[1] - 60, 60)]); drop = crest[-3:].mean() - crest[:3].mean(); Y = np.arange(a.shape[0]); w = a.shape[1] // 3 # the ridge meets itself at the same height
for x in range(w): u = 1 - x / w; o = drop * u * u * (3 - 2 * u); a[:, x] = np.stack([np.interp(Y - o, Y, a[:, x, c]) for c in range(3)], 1)
t = np.linspace(0, 1, FADE)[None, :, None]; t = t * t * (3 - 2 * t); n = a.shape[1] - FADE; b = a[:, :n].copy(); b[:, :FADE] = a[:, :FADE] * t + a[:, n:] * (1 - t)
sky = b[: int(b.shape[0] * .6)].reshape(-1, 3).mean(0); b = b / sky * .5 # the clouds are one half on average, whatever their colour
g = b.mean(-1, keepdims=True); b = g + (b - g) * .75; top = np.clip(np.linspace(0, 1, b.shape[0]) / .30, 0, 1)[:, None, None]; b = .5 + (b - .5) * top * top * (3 - 2 * top) # plain overhead
b = np.clip(b, 0, 1); b = np.where(b < .0031308, b * 12.92, 1.055 * b ** (1 / 2.4) - .055); Image.fromarray((b * 255 + .5).astype(np.uint8)).resize((2560, int(2560 * b.shape[0] / b.shape[1])), Image.LANCZOS).save('public/assets/sky.webp', quality=82, method=6)
