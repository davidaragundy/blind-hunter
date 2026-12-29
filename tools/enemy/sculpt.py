"""Lays our own head on a finished sculpture of a head, so that a real artist's face moves with our bones and moods.
Points of the face are found on pictures of both heads by MediaPipe's face landmarks (pip install mediapipe, LANDMARKS = its face_landmarker.task); the rest is drawn in from the nearest surface, a little at a time, every point pulling on its neighbours."""
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree

unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Sculpture:
    """One mesh of a .glb with its pictures."""
    def __init__(self, file, mesh):
        b = open(file, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]
        def acc(i): a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}[a['componentType']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or np.dtype(t).itemsize * w; return np.stack([np.frombuffer(B, t, w, o + s * k) for k in range(a['count'])]) if s != np.dtype(t).itemsize * w else np.frombuffer(B, t, a['count'] * w, o).reshape(-1, w)
        def pic(i, linear=False): v = J['bufferViews'][J['images'][J['textures'][i]['source']]['bufferView']]; im = np.asarray(Image.open(io.BytesIO(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB'), np.float32) / 255; return im
        up = {c: i for i, k in enumerate(J['nodes']) for c in k.get('children', [])}
        def world(i):
            k = J['nodes'][i]; m = np.array(k['matrix']).reshape(4, 4).T if 'matrix' in k else np.eye(4)
            if 'matrix' not in k: x, y, z, w = k.get('rotation', [0, 0, 0, 1]); m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(k.get('scale', [1, 1, 1])); m[:3, 3] = k.get('translation', [0, 0, 0])
            return world(up[i]) @ m if i in up else m
        at = next(i for i, k in enumerate(J['nodes']) if k.get('mesh') == mesh); W = world(at); p = J['meshes'][mesh]['primitives'][0]; A = p['attributes']; m = J['materials'][p['material']]
        self.co = acc(A['POSITION']) @ W[:3, :3].T + W[:3, 3]; R = np.linalg.inv(W[:3, :3]).T; self.no = unit(acc(A['NORMAL']) @ R.T); self.uv = acc(A['TEXCOORD_0']).astype(float); self.tri = acc(p['indices']).reshape(-1, 3).astype(int)
        base = m.get('pbrMetallicRoughness', {}); old = m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness', {}); at_ = base.get('baseColorTexture') or old.get('diffuseTexture'); self.colour = pic(at_['index']) if at_ else np.zeros((4, 4, 3), np.float32) + np.array((base.get('baseColorFactor') or old.get('diffuseFactor') or [.8, .8, .8])[:3], np.float32); self.painted = bool(at_); self.more = []; self.tan = np.zeros_like(self.no); self.hand = np.ones((len(self.no), 1)); self.bump = None
        if 'TANGENT' in A and 'normalTexture' in m: t = acc(A['TANGENT']); self.tan = unit(t[:, :3] @ W[:3, :3].T); self.hand = t[:, 3:]; self.bump = pic(m['normalTexture']['index']) * 2 - 1

    def shown(self): c = self.colour; return c[np.clip((self.uv[:, 1] % 1 * len(c)).astype(int), 0, len(c) - 1), np.clip((self.uv[:, 0] % 1 * c.shape[1]).astype(int), 0, c.shape[1] - 1)]

    def move(self, s, R, t): self.co = s * self.co @ R.T + t; self.no = self.no @ R.T; self.tan = self.tan @ R.T; return self


def normals(p, T):
    n = np.zeros_like(p); f = np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], f)
    return unit(n)


def near_on(co, tri, q, k=12):
    """The nearest place on a surface to each point: triangle, its three shares, distance."""
    mid = co[tri].mean(1); _, cand = cKDTree(mid).query(q, k); best = np.full(len(q), 9e9); T = np.zeros(len(q), int); S = np.zeros((len(q), 3))
    for j in range(k):
        t = cand[:, j]; a, b, c = (co[tri[t, i]] for i in range(3)); ab, ac = b - a, c - a; ap = q - a; d1, d2, d3, d4, d5 = (ab * ab).sum(1), (ab * ac).sum(1), (ac * ac).sum(1), (ap * ab).sum(1), (ap * ac).sum(1); den = np.maximum(d1 * d3 - d2 * d2, 1e-20); v = (d3 * d4 - d2 * d5) / den; w = (d1 * d5 - d2 * d4) / den; s = np.stack([1 - v - w, v, w], 1)
        s = np.clip(s, 0, None); s /= s.sum(1, keepdims=True); p = s[:, :1] * a + s[:, 1:2] * b + s[:, 2:] * c; d = np.linalg.norm(p - q, axis=1); on = d < best; best[on] = d[on]; T[on] = t[on]; S[on] = s[on]
    return T, S, best


def look(co, tri, colour, turn, mid, size, W=900):
    """A picture straight on from one side, and which place on the surface each pixel shows."""
    a = np.radians(turn); R = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]); p = (co - mid) @ R.T; s = W / size; xy = np.stack([W / 2 + p[:, 0] * s, W / 2 - p[:, 1] * s], 1); depth = np.full((W, W), -9e9); at = np.full((W, W), -1); im = np.full((W, W, 3), .33, np.float32); sh = np.zeros((W, W, 3)); n = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]); vn = np.zeros_like(p)
    for k in range(3): np.add.at(vn, tri[:, k], n)
    vn = unit(vn)
    for f in np.where(n[:, 2] > 0)[0]:
        q = xy[tri[f]]; lo = np.maximum(np.floor(q.min(0)).astype(int), 0); hi = np.minimum(np.ceil(q.max(0)).astype(int) + 1, W)
        if (hi <= lo).any(): continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); (x0, y0), (x1, y1), (x2, y2) = q; d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(d) < 1e-9: continue
        u = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / d; v = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / d; w = 1 - u - v; ok = (u >= -1e-6) & (v >= -1e-6) & (w >= -1e-6); z = u * p[tri[f, 0], 2] + v * p[tri[f, 1], 2] + w * p[tri[f, 2], 2]; ok &= z > depth[Y, X]
        if not ok.any(): continue
        y_, x_ = Y[ok], X[ok]; depth[y_, x_] = z[ok]; at[y_, x_] = f; b = np.stack([u[ok], v[ok], w[ok]], 1); sh[y_, x_] = b; nn = unit(b @ vn[tri[f]]); im[y_, x_] = (b @ colour[tri[f]]) * (.35 + .75 * np.clip(nn @ unit(np.array([.25, .45, .85])), 0, 1))[:, None]
    return np.clip(im, 0, 1), at, sh, p


def marks(co, tri, colour, mid, size, save=None, more=()):
    """The 478 points of the face, on the surface, as seen from three sides."""
    import cv2  # noqa: F401
    import mediapipe as mp
    from mediapipe.tasks import python as t; from mediapipe.tasks.python import vision as v
    find = v.FaceLandmarker.create_from_options(v.FaceLandmarkerOptions(base_options=t.BaseOptions(model_asset_path=os.environ['LANDMARKS']), num_faces=1, min_face_detection_confidence=.15, min_face_presence_confidence=.15)); total, weight = np.zeros((478, 3)), np.zeros(478); real = len(tri); at_ = len(co)
    for c2, t2, k2 in more: tri = np.concatenate([tri, t2 + at_]); co = np.concatenate([co, c2]); colour = np.concatenate([colour, k2]); at_ += len(c2)
    for turn in (0, 32, -32):
        im, at, sh, p = look(co, tri, colour, turn, mid, size); pic = (im ** (1 / 1.1) * 255).astype(np.uint8); r = find.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(pic)))
        if not r.face_landmarks: print('no face at', turn); continue
        q = np.array([[k.x, k.y] for k in r.face_landmarks[0]]) * len(im); xi = np.clip(q.round().astype(int), 0, len(im) - 1); f = at[xi[:, 1], xi[:, 0]]; ok = (f >= 0) & (f < real); pos = (co[tri[f]] * sh[xi[:, 1], xi[:, 0]][..., None]).sum(1); n = unit(np.cross(p[tri[f, 1]] - p[tri[f, 0]], p[tri[f, 2]] - p[tri[f, 0]])); w = ok * np.clip(n[:, 2] - .35, 0, 1) ** 2 * (1.6 if turn == 0 else 1); total += pos * w[:, None]; weight += w
        if save:
            for x, y in xi: pic[max(y - 1, 0):y + 2, max(x - 1, 0):x + 2] = (0, 255, 0)
            Image.fromarray(pic).save(f'{save}{turn}.jpg')
    return total / np.maximum(weight, 1e-9)[:, None], weight


def similar(a, b, w):
    """Size, turn and shift that bring a onto b."""
    w = w / w.sum(); ma, mb = w @ a, w @ b; A, B = a - ma, b - mb; U, S, V = np.linalg.svd((B * w[:, None]).T @ A); D = np.diag([1, 1, np.sign(np.linalg.det(U @ V))]); R = U @ D @ V; s = np.trace(np.diag(S) @ D) / (w @ (A * A).sum(1)); return s, R, mb - s * R @ ma


def fit(h, colour, work, sculpt, eye, amount=1., save=None, more=(), out=.0007):
    """Moves the points of h's head (h.co) onto the sculpture. work: triangles of the visible head. Returns how well each point lies on it, 0 to 1."""
    mid = (eye[0] + eye[1]) / 2 + [0, -.035, -.05]; a, wa = marks(h.co, work, colour, mid, .34, save and save + 'ours', more); sm = sculpt.middle; b, wb = marks(sculpt.co, sculpt.tri, sculpt.shown(), np.array(sm[0]), sm[1], save and save + 'theirs', sculpt.more)
    ok = (wa > .02) & (wb > .02); w = np.clip(np.sqrt(wa * wb) * 4, 0, 1) * ok; print('points of the face on both', ok.sum()); s, R, t = similar(b, a, w); sculpt.move(s, R, t); b = s * b @ R.T + t; print('size', s, 'left over mm', 1000 * np.sqrt((w * ((a - b) ** 2).sum(1)).sum() / w.sum()))
    x = sculpt.co[np.abs(sculpt.co[:, 1] - np.mean([k[1] for k in h.ears])) < .035]; x = x[np.abs(x[:, 2] - np.mean([k[2] for k in h.ears])) < .045]; far = [x[x[:, 0] * k > np.percentile(x[:, 0] * k, 97)].mean(0) for k in (1, -1)]; a, b, w = np.concatenate([a, h.ears]), np.concatenate([b, far]), np.r_[w, 1.5, 1.5]
    def tip(co): c = co[(np.abs(co[:, 0]) < .012) & (np.abs(co[:, 1] - mid[1]) < .05)]; i = np.argsort(-c[:, 2])[:max(3, len(c) // 200)]; return c[i].mean(0)
    na, nb = tip(h.co[np.unique(work)]), tip(sculpt.co); w[np.linalg.norm(a - na, axis=1) < .012] = 0; print('nose', na.round(4), nb.round(4)); a, b, w = np.concatenate([a, na[None]]), np.concatenate([b, nb[None]]), np.r_[w, 4]
    # which of our points take part, and how firmly
    used = np.unique(work); n = len(used); back = np.full(len(h.co), -1); back[used] = np.arange(n); T = back[work]; P0 = h.co[used].copy(); e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); L = coo_matrix((np.concatenate([-np.ones(len(e) * 2), np.zeros(0)]), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); L = diags(-np.asarray(L.sum(1)).ravel()) + L
    ti, ts, _ = near_on(P0, T, a); M = coo_matrix((ts.ravel(), (np.repeat(np.arange(len(a)), 3), T[ti].ravel())), (len(a), n)).tocsr(); ramp = lambda x: (lambda k: k * k * (3 - 2 * k))(np.clip(x, 0, 1)); root = h.head_at['neck_01'][1]; free = ramp((P0[:, 1] - root - .005) / .035); neck = ramp((P0[:, 1] - (mid[1] - .082 + .30 * np.clip(mid[2] - P0[:, 2], 0, .12))) / .03); per = np.stack([np.exp(-(np.linalg.norm((P0 - k + [np.sign(k[0]) * .004, 0, 0]) * [1.5, .8, 1], axis=1) / .034) ** 6) for k in h.ears], 1); ear = per.max(1); own = per[:, :, None] * np.array([q_ - k for q_, k in zip(far, h.ears)])[None]; own = own.sum(1); seen_ = np.zeros(len(T))
    for turn in (0, 45, -45, 90, -90, 150, -150): _, at, sh, _ = look(P0, T, np.ones((n, 3)), turn, mid, .34, 500); seen_ = seen_ + np.bincount(at[at >= 0], minlength=len(T))
    flat = np.linalg.norm(np.cross(P0[T[:, 1]] - P0[T[:, 0]], P0[T[:, 2]] - P0[T[:, 0]]), axis=1) / 2 / (.34 / 500) ** 2; k = np.zeros((2, n)); [np.add.at(k[c], T[:, a_], v) for c, v in enumerate((seen_, flat)) for a_ in range(3)]; seen = ((k[0] > .45 * k[1]) | (ear > .05)) * 1.  # not the inside of the nose and the lips, of which only a glimpse shows
    d = np.zeros((n, 3)); score = np.zeros(n); Mw = M.T @ diags(w)
    for soft, pull, reach in ((3, 0, 0), (1, 0, 0), (.4, 0, 0), (1, .1, .03), (.5, .4, .025), (.3, 1, .02), (.2, 1, .016), (.12, 1, .02), (.05, 1, .02), (.02, 1, .02), (.01, 1, .02), (.005, 1, .02), (.003, 1, .02), (.002, 1, .015), (.002, 1, .012)):
        p = P0 + d; vn = normals(p, T); K = soft * .3 * L + L @ diags((soft * 1.5 + 3 * ear + (1 - neck)) * seen) @ L; A = K + Mw @ M * (3 if soft > .4 else .5 if soft > .15 else .03) + diags(1e-3 + (1 - free) * 40); rhs = K @ d + 1e-3 * d + Mw @ (b - a) * (3 if soft > .4 else .5 if soft > .15 else .03)
        if pull:
            t_, s_, far = near_on(sculpt.co, sculpt.tri, p); q = (sculpt.co[sculpt.tri[t_]] * s_[..., None]).sum(1); vn_ = sculpt.no[sculpt.tri[t_]]; off = ((q[:, None] - sculpt.co[sculpt.tri[t_]]) * vn_).sum(2, keepdims=True); q = q * .3 + .7 * ((q[:, None] - off * vn_) * s_[..., None]).sum(1); qn = unit((sculpt.no[sculpt.tri[t_]] * s_[..., None]).sum(1)); score = np.clip(1 - far / reach, 0, 1) * np.clip(((vn * qn).sum(1) + .1) / .5, 0, 1) * neck * (1 - ear) * seen; W = diags(score * pull); A = A + W; rhs = rhs + W @ (q - P0)
        F = splu(A.tocsc()); d = np.stack([F.solve(np.asarray(rhs[:, k]).ravel()) for k in range(3)], 1)
    # the inside of mouth and nose follows the skin nearest to it, smoothly
    hid = np.where(seen == 0)[0]; on = np.where(seen > 0)[0]; dist, i = cKDTree(P0[on]).query(P0[hid], 16); q = 1 / (dist + .002) ** 2; q /= q.sum(1, keepdims=True); d[hid] = (d[on][i] * q[..., None]).sum(1); mean = diags(1 / np.maximum(-(L - diags(L.diagonal())).sum(1).A1 if hasattr((L - diags(L.diagonal())).sum(1), 'A1') else -np.asarray((L - diags(L.diagonal())).sum(1)).ravel(), 1)) @ (diags(L.diagonal()) - L)
    for _ in range(6): d[hid] = (mean @ d)[hid]
    # and stays as deep under the skin as it was, so that no cheek shows it
    now = P0 + d; n0, n1 = normals(P0, T), normals(now, T); k = on[cKDTree(now[on]).query(now[hid], 12)[1]]; deep = ((now[hid][:, None] - now[k]) * n1[k]).sum(2).max(1); was = ((P0[hid][:, None] - P0[k]) * n0[k]).sum(2).max(1); d[hid] -= n1[k].mean(1) * np.maximum(deep - np.minimum(was, -.002), 0)[:, None]
    t_, s_, far = near_on(sculpt.co, sculpt.tri, P0 + d); print('on it, mm: half within', 1000 * np.median(far[neck > .9]), 'most within', 1000 * np.percentile(far[(neck > .9) & (ear < .3)], 90))
    # everything that is not skin (eyes, teeth, joints) goes along with the skin around it
    low = h.co[:, 1] > h.head_at['neck_01'][1] - .03; rest = low.copy(); rest[used] = False; h.co[used] += d * amount; dist, i = cKDTree(P0).query(h.co[rest], 24); q = 1 / (dist + .004) ** 2; q /= q.sum(1, keepdims=True); go = (d[i] * q[..., None]).sum(1); at = h.co[rest]
    for k in eye: # an eyeball stays round: it moves as one piece, with its lids
        ball = np.linalg.norm(at - k, axis=1) < .0175; lids = (np.linalg.norm(P0 - k, axis=1) < .0215) & (seen > 0) & (P0[:, 2] > k[2]); print('eye moves mm', (d[lids].mean(0) * 1000).round(1), lids.sum(), ball.sum()); go[ball] = d[lids].mean(0) + [0, 0, out]
    h.co[rest] += go * amount
    return sculpt


def skin(sculpt, P, N, m):
    """What the sculpture shows at each texel of ours: colour, normal in the world, and how far to trust it."""
    q = P[m]; t, s, far = near_on(sculpt.co, sculpt.tri, q, 8); T = sculpt.tri[t]; of = lambda a: (a[T] * s[..., None]).sum(1); uv = of(sculpt.uv); n = unit(of(sculpt.no)); tan = of(sculpt.tan); tan = unit(tan - (tan * n).sum(1, keepdims=True) * n); bit = np.cross(n, tan) * of(sculpt.hand)
    def pick(im):
        H, W = im.shape[:2]; x, y = uv[:, 0] % 1 * W - .5, uv[:, 1] % 1 * H - .5; x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[:, None], (y - y0)[:, None]; g = lambda i, j: im[np.clip(j, 0, H - 1), np.clip(i, 0, W - 1)]; return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
    b = pick(sculpt.bump) if sculpt.bump is not None else None; real = n if b is None else unit(tan * b[:, :1] + bit * b[:, 1:2] + n * b[:, 2:]); trust = np.clip((.0075 - far) / .004, 0, 1) * np.clip(((n * N[m]).sum(1) - .35) / .3, 0, 1); C, G, K = np.zeros(P.shape, np.float32), np.array(N, np.float32), np.zeros(P.shape[:2], np.float32); C[m] = pick(sculpt.colour); G[m] = real; K[m] = trust; return C if sculpt.painted else None, G, K


HEADS = {  # file, the mesh with the skin, its eyes, the middle of its face and how tall a picture must be to hold it
    'free': ('d56a7cdda5e9452b847a8139d939b4d3', 2, (0, 1), ((0, .15, 0), 4.6)),
    'man': ('2d5ce9ee4b82406ea0fef3dad562e4c8', 2, (1,), ((0, 1.74, 0), .36)),
    'plain': ('c613f570ecda43628018e78ef932b89d', 0, (), ((0, 1.68, 0), .36)),
    'girl': ('3f0007b44b3e4b8d851c4395b60f4a42', 0, (1,), ((0, 1.1, .1), 3.6)),
    'woman': ('78a6f34a23824eab8ab0bb0ff7a89983', 0, (1, 2), ((0, 4., 0), 25.)),
    'young': ('27f75fa94c384000bb6a79a3000f8e80', 2, (3,), ((0, 380., 110), 130.)),
    'bust': ('482befbbdb7342e1bad930d59f95abb1', 2, (6, 7), ((0, .02, 0), 1.5)),
}


def read(name, folder=None):
    file, mesh, eyes, middle = HEADS[name]; f = f"{folder or os.environ.get('SCULPTS', 'raw/objaverse')}/{file}.glb"; a = Sculpture(f, mesh); a.middle = middle
    for k in eyes: e = Sculpture(f, k); a.more.append((e.co, e.tri, e.shown()))
    return a


def onto(h, look, sheet, eyes, triangles, save=None):
    """The whole of it for one person: h is placed, sheet is the photo of the skin (1, 1 = the whole of it), eyes is what h wears."""
    fv, fu = h.fv[h.group == 0], h.fu[h.group == 0]; t, tu = triangles(fv, fu); eye = np.array([h.joint(f'eye.{S}____head') for S in 'LR']); uv = np.zeros((len(h.co), 2)); uv[t] = h.uv[tu] * [1, -1] + [0, 1]; H, W = sheet.shape[:2]; colour = sheet[np.clip((uv[:, 1] * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * W).astype(int), 0, W - 1)]; near_ = (h.weights[:, [h.names.index(k) for k in ('head', 'jaw', 'neck_02', 'neck_01')]].sum(1) > .02) & (h.co[:, 1] > h.head_at['neck_01'][1] - .02); work = t[near_[t].all(1)]
    x = h.co[near_ & h.group_of_body()]; x = x[np.abs(x[:, 1] - eye[0, 1] + .015) < .03]; h.ears = [x[x[:, 0] * k > np.percentile(x[:, 0] * k, 97)].mean(0) for k in (1, -1)]; et, _ = triangles(eyes['fv'], eyes['fu']); dark = np.ones((len(eyes['co']), 3)) * .75; dark[np.min([np.hypot(*(eyes['co'] - e)[:, :2].T) for e in eye], 0) < .0055] = .08
    s = read(look['sculpt']); return fit(h, colour, work, s, eye, look.get('as', 1.), save, [(eyes['co'], et, dark)], look.get('eyes_out', .0007))
