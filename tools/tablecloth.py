"""Lays a cloth flat again, in metres, so that a woven surface sits on it unstretched: python3.13 tools/tablecloth.py mesh.json. Reads and rewrites {P, UV, I}; called by tools/table.mjs."""
import bpy, sys, json, numpy as np
f = sys.argv[1]; g = json.load(open(f)); P = np.array(g['P']); I = np.array(g['I']).reshape(-1, 3); old = np.array(g['UV'])
# corners in the same place are one corner to Blender; where their old pictures disagree is a seam
key = {}; one = np.array([key.setdefault(tuple(np.round(p, 5)), len(key)) for p in P]); V = np.zeros((len(key), 3)); V[one] = P; F = one[I]
ok = np.array([len(set(t)) == 3 for t in F]); I, F = I[ok], F[ok]
m = bpy.data.meshes.new('c'); m.from_pydata(V.tolist(), [], F.tolist()); m.update(); o = bpy.data.objects.new('c', m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
assert len(m.polygons) == len(F); uv = m.uv_layers.new(name='UVMap')
side = {}
for a, b in zip(I, F):
    for k in range(3): i, j = k, (k + 1) % 3; e = (b[i], b[j]); side.setdefault(tuple(sorted(e)), []).append({b[i]: tuple(old[a[i]]), b[j]: tuple(old[a[j]])})
for e in m.edges:
    s = side[tuple(sorted(e.vertices))]; e.use_seam = len(s) != 2 or any(np.hypot(*np.subtract(s[0][v], s[1][v])) > 1e-4 for v in e.vertices)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', iterations=60, margin=0); bpy.ops.object.mode_set(mode='OBJECT')
new = np.zeros(len(F) * 6); m.uv_layers['UVMap'].data.foreach_get('uv', new); new = new.reshape(-1, 3, 2)
# islands: true to size, and turned as the old weave ran
par = list(range(len(F)))
def root(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
seam = {tuple(sorted(e.vertices)) for e in m.edges if e.use_seam}; last = {}
for t, b in enumerate(F):
    for k in range(3):
        e = tuple(sorted((b[k], b[(k + 1) % 3])))
        if e in seam: continue
        if e in last: par[root(t)] = root(last[e])
        last[e] = t
own = np.array([root(i) for i in range(len(F))]); cr = lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]
for r in set(own):
    q = own == r; T = V[F[q]]; A3 = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum(); n = new[q]; A2 = abs(cr(n[:, 1] - n[:, 0], n[:, 2] - n[:, 0])).sum(); n = n * np.sqrt(A3 / A2)
    a, b = n.reshape(-1, 2), old[I[q]].reshape(-1, 2); a = a - a.mean(0); b = b - b.mean(0); u, _, w = np.linalg.svd(a.T @ b); new[q] = (a @ u @ w).reshape(-1, 3, 2); print('piece', int(q.sum()), 'triangles', round(A3 / 2, 2), 'm2')
# corners again, one for every place and picture
seen, idx, out, uvs = {}, [], [], []
for a, n in zip(I, new):
    for c, w in zip(a, n):
        k = (int(c), round(w[0], 5), round(w[1], 5))
        if k not in seen: seen[k] = len(out); out.append(int(c)); uvs.append([float(w[0]), float(w[1])])
        idx.append(seen[k])
json.dump({'from': out, 'UV': uvs, 'I': idx}, open(f, 'w'))
