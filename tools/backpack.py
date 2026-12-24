"""Kayla's backpack, from the scan named in CREDITS.md. backpack.py <light.glb, from tools/backpack.mjs light> <out dir>
Takes the brand off, fades the cloth, and cuts it along its own zip: Body, Lid (its origin is where it folds) and Lining (the inside of the same cloth). Then tools/backpack.mjs packs it."""
import bpy, bmesh, sys, os, math
from mathutils.bvhtree import BVHTree
import numpy as np
from mathutils import Matrix, Vector
SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); SIZE = .372; ZIP = lambda z: .079 + .022 * (z + .10) / .55; LOW = -.095  # where the zip runs, seen from the side, and how far down it goes
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC); o = next(o for o in bpy.data.objects if o.type == 'MESH'); bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# the pictures: the brand is found by its place in the roughness picture, and covered with cloth from beside it
def px(i): return np.array(i.pixels[:], dtype=np.float32).reshape(i.size[1], i.size[0], 4)
c, r, nm = (bpy.data.images[f'Image_{i}'] for i in range(3)); C, R, N = px(c), px(r), px(nm); print('roughness', R[..., :3].reshape(-1, 3).mean(0)); brand = (R[..., 2] > .3)
def grow(m, n):
    for _ in range(n): m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    return m
brand = grow(brand, 5); brand[1024 - 66:1024 - 40, 180:232] = True  # and its label between the straps
weave = lambda A: A[434:524, 160:210]  # a clean piece of the front
for A in (C, R, N):
    left = brand.copy(); A[left] = 0; w = (~left).astype(np.float32)
    for _ in range(60): # the colours round it run together
        if not left.any(): break
        S = sum(np.roll(A * w[..., None], d, a) for d in (1, -1) for a in (0, 1)); W = sum(np.roll(w, d, a) for d in (1, -1) for a in (0, 1)); ok = left & (W > 0); A[ok] = S[ok] / W[ok][:, None]; w[ok] = 1; left &= ~ok
    q = weave(A) - weave(A).mean((0, 1)); q = np.tile(q, (12, 21, 1))[:1024, :1024]; A[brand] = np.clip(A[brand] + q[brand], 0, 1)  # and the threads go on over them
print('brand', brand.sum(), 'left', left.sum())
lin = C[..., :3]; grey = lin.mean(-1, keepdims=True); lin = grey + (lin - grey) * .9; C[..., :3] = np.clip(1 - np.exp(-(lin * 2.9 + .012)), 0, 1)  # years of sun and washing
for i, a in ((c, C), (r, R), (nm, N)): i.pixels[:] = a.ravel(); i.update(); i.filepath_raw = f'{OUT}/{i.name}.png'; i.file_format = 'PNG'; i.save()
for t in o.data.materials[0].node_tree.nodes:
    if t.type == 'TEX_IMAGE' and t.image in (c, r, nm): k = t.image.colorspace_settings.name; t.image = bpy.data.images.load(f'{OUT}/{t.image.name}.png'); t.image.colorspace_settings.name = k
# one skin again, so that the light runs smoothly over it
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
o.name = 'Body'
whole = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
# cut along the zip, and straight across where it ends
b = bmesh.new(); b.from_mesh(o.data); up = Vector((ZIP(1) - ZIP(0), 0, 1)).normalized(); n = Vector((up.z, 0, -up.x))
def geom(f): fs = [q for q in b.faces if f(q)]; return fs + list({e for q in fs for e in q.edges}) + list({v for q in fs for v in q.verts})
bmesh.ops.bisect_plane(b, geom=geom(lambda q: any(v.co.z > LOW for v in q.verts)), plane_co=(ZIP(0), 0, 0), plane_no=n); bmesh.ops.bisect_plane(b, geom=geom(lambda q: any(v.co.x > ZIP(LOW) for v in q.verts)), plane_co=(0, 0, LOW), plane_no=(0, 0, 1))
mid = lambda q: q.calc_center_median(); front = [q for q in b.faces if mid(q).z > LOW and mid(q).x > ZIP(mid(q).z)]; print('lid', len(front), 'of', len(b.faces))
lid = b.copy(); keep = {q.index for q in front}; b.faces.index_update(); keep = {q.index for q in front}; lid.free(); lid = b.copy(); lid.faces.ensure_lookup_table()
bmesh.ops.delete(lid, geom=[q for q in lid.faces if q.index not in keep], context='FACES'); bmesh.ops.delete(b, geom=front, context='FACES')
def made(name, m): d = bpy.data.meshes.new(name); m.to_mesh(d); q = bpy.data.objects.new(name, d); d.materials.append(o.data.materials[0]); bpy.context.collection.objects.link(q); return q
L = made('Lid', lid); b.to_mesh(o.data)
# the inside: rays from the middle find the cloth all round, and the lining lies a little in front of it
inner = bmesh.new(); ROWS, COLS, TOP = 22, 72, .455; axis = lambda z: Vector((.0 if z > LOW else .03, 0, z)); grid = []; last = [.2] * COLS
for i in range(ROWS):
    z = -.575 + (TOP + .575) * i / (ROWS - 1); row = []; far = []
    for j in range(COLS):
        a = j / COLS * 2 * math.pi; d = Vector((math.cos(a), math.sin(a), 0)); hit = whole.ray_cast(axis(z), d)[3]; far.append(min(hit or last[j], last[j] * 1.25 if i else 9))
    last = [sum(sorted(far[(j + k) % COLS] for k in (-2, -1, 0, 1, 2))[1:4]) / 3 for j in range(COLS)]
    for j in range(COLS):
        a = j / COLS * 2 * math.pi; d = Vector((math.cos(a), math.sin(a), 0)); p = axis(z) + d * max(.03, last[j] - .014); over = z > LOW and p.x > ZIP(z)
        if over: p = axis(z) + d * ((ZIP(z) - axis(z).x) / d.x)
        row.append((inner.verts.new(p), over))
    grid.append(row)
for i in range(ROWS - 1):
    for j in range(COLS):
        q = [grid[i][j], grid[i][(j + 1) % COLS], grid[i + 1][(j + 1) % COLS], grid[i + 1][j]]
        if not any(o_ for _, o_ in q): inner.faces.new([v for v, _ in reversed(q)])
for row in (grid[0],):
    c0 = inner.verts.new(sum((v.co for v, _ in row), Vector()) / COLS)
    for j in range(COLS): t = [row[j][0], row[(j + 1) % COLS][0], c0]; inner.faces.new(t)
bmesh.ops.delete(inner, geom=[v for v in inner.verts if not v.link_faces], context='VERTS'); inner.loops.layers.uv.new('UVMap'); I = made('Lining', inner); hinge = Vector((max(v.co.x for v in L.data.vertices if v.co.z < LOW + .03) - .02, 0, LOW)); print('hinge', hinge)
low = min(v.co.z for v in o.data.vertices); cx = .03
for q in (o, L, I):
    q.data.transform(Matrix.Translation(-Vector((cx, 0, low)))); q.data.transform(Matrix.Rotation(-1.5707963, 4, 'Z')); q.data.transform(Matrix.Scale(SIZE, 4))  # its front looks at -y, which is +z in the game
h = Matrix.Scale(SIZE, 4) @ Matrix.Rotation(-1.5707963, 4, 'Z') @ (hinge - Vector((cx, 0, low))); L.data.transform(Matrix.Translation(-h)); L.location = h
u = I.data.uv_layers.active.data  # one even piece of cloth for all of it
for l in I.data.loops: q = I.data.vertices[l.vertex_index].co; u[l.index].uv = (.578 + q.x * .42 + q.y * .12, .46 + (q.z - .2) * .42)
m2 = o.data.materials[0].copy(); m2.name = 'lining'; o.data.materials[0].name = 'cloth'; I.data.materials.clear(); I.data.materials.append(m2)
for q in (o, L, I):
    q.select_set(True); q.data.shade_smooth() if hasattr(q.data, 'shade_smooth') else None; P = [q.matrix_world @ v.co for v in q.data.vertices]; print(q.name, len(q.data.polygons), [tuple(round(f(p[i] for p in P), 3) for i in range(3)) for f in (min, max)])
bpy.ops.export_scene.gltf(filepath=f'{OUT}/backpack.glb', use_selection=True, export_tangents=False, export_animations=False); print('ok')
