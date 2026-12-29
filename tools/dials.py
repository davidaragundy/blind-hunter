"""The three dials in the dashboard of his truck, cut out of the instruments of "General Lee - 1969 Dodge Challenger" by SINNIK (Sketchfab, CC BY 4.0): fuel, speed, oil, side by side, without the makers' names. The painted needles come out; fuel and oil get theirs back where they belong after four hours on the road, the speed's is a piece of its own (src/levels/drive.ts).
python3 tools/dials.py raw/objaverse/35935f56f101417abe30ccf4afb5e4c5.glb public/assets/plates/dials.webp"""
import io, json, math, struct, sys
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw, ImageFilter, ImageFont
d = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
m = next(m for m in j['materials'] if m['name'] == 'INSTRUMENTS'); v = j['bufferViews'][j['images'][j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0)
im = Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGB'); S = 512
def cut(a, b, c, e): return im.crop((a, b, c, e)).resize((S, S), Image.LANCZOS).transpose(Image.FLIP_TOP_BOTTOM).rotate(90)
def heal(p, shapes):
    """What lies under the shapes, grown in from around them, with the grain of the rest."""
    k = Image.new('L', (S, S)); g = ImageDraw.Draw(k)
    for s in shapes: (g.line(s[:4], 255, s[4]) if len(s) == 5 else g.rectangle(s, fill=255))
    M = np.asarray(k) > 0; A = np.asarray(p, float); W = (~M).astype(float); out = A * W[..., None]; w = W.copy()
    for r in (3, 6, 12, 24, 48):
        f = lambda x: gaussian_filter(x, r)
        ww = f(W); c = np.stack([f(A[..., i] * W) for i in range(3)], -1) / np.maximum(ww, 1e-6)[..., None]; use = (w == 0) & (ww > .06); out[use] = c[use]; w[use] = 1
    s = Image.fromarray(out.clip(0, 255).astype('u1')); s.paste(s.filter(ImageFilter.GaussianBlur(3)), mask=k); N = np.asarray(s, float) + np.random.default_rng(1).normal(0, 2, (S, S, 1)) * M[..., None]; return Image.fromarray(N.clip(0, 255).astype('u1'))
def words(p, l):
    g = ImageDraw.Draw(p)
    for t, x, y, z in l: g.text((x, y), t, (226, 228, 224), font=ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', z), anchor='mm')
def needle(p, x, y, deg, r, back=14):
    k = Image.new('RGBA', (S * 3, S * 3)); g = ImageDraw.Draw(k); a = math.radians(deg); u, w = (math.sin(a), -math.cos(a)), (math.cos(a), math.sin(a)); q = lambda t, h: ((x + u[0] * t + w[0] * h) * 3, (y + u[1] * t + w[1] * h) * 3)
    s = Image.new('L', (S, S)); ImageDraw.Draw(s).line([tuple(c / 3 + 5 for c in q(-back, 0)), tuple(c / 3 + 5 for c in q(r, 0))], 130, 9); p.paste((0, 0, 0), mask=s.filter(ImageFilter.GaussianBlur(4)))
    g.polygon([q(-back, 6), q(r, 2.4), q(r, -2.4), q(-back, -6)], (232, 226, 210, 255)); g.ellipse([(x - 17) * 3, (y - 17) * 3, (x + 17) * 3, (y + 17) * 3], (26, 26, 27, 255)); k = k.resize((S, S), Image.LANCZOS); p.paste(k, mask=k)
dark = lambda p, k: Image.fromarray(((np.asarray(p, float) - k).clip(0) * 255 / (255 - k)).astype('u1'))
speed, fuel, oil = [dark(cut(*c[:4]), c[4]) for c in ((6, 563, 244, 757, 26), (141, 427, 250, 515, 44), (140, 156, 249, 247, 26))]
K = S / 500; t = lambda *a: tuple(round(v * K) for v in a)
speed = heal(speed, [t(100, 404, 326, 174, 46), t(86, 362, 134, 412)]); words(speed, [('0', 112 * K, 386 * K, 38)])
fuel = heal(fuel, [t(50, 372, 282, 78, 40), t(190, 144, 300, 186), t(155, 446, 335, 484), t(165, 34, 335, 68), t(85, 300, 125, 345)]); words(fuel, [('E', 108 * K, 322 * K, 40)]); ang = lambda a, b: math.degrees(math.atan2(b[0] - a[0], a[1] - b[1]))
needle(fuel, 250 * K, 84 * K, ang((250, 84), (180, 380)), 300 * K)
oil = heal(oil, [t(76, 424, 220, 275, 40), t(165, 415, 315, 492), t(108, 350, 148, 398)]); words(oil, [('0', 128 * K, 374 * K, 40)]); needle(oil, 238 * K, 255 * K, ang((238, 255), (147, 70)), 178 * K)
out = Image.new('RGB', (S * 3, S), (9, 9, 9))
for i, p in enumerate((fuel, speed, oil)): out.paste(p, (S * i, 0))
out.save(sys.argv[2], quality=88)
