"""His lug wrench and the bolt cutters, from the downloaded models in raw/irons. python3.13 tools/irons.py, then node tools/irons.mjs.
wrench: +y along the bar with the socket at the top, which points to -z; the origin is where his fist closes. The rubber end gets the flat steel tip such a wrench has: a piece of its own bar, pressed thin.
cutters: +y to the jaws, flat in x; every part is a node that turns about its own bolt, see src/game/irons.ts."""
import bpy, mathutils as M
V = M.Vector
def fresh(p): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=p); bpy.context.view_layer.update()
def meshes(): return [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Ico')]
def flat(o):
    """The mesh as it stands, without its bones and parents."""
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = bpy.data.meshes.new_from_object(e); m.transform(o.matrix_world); n = bpy.data.objects.new(o.name + '_', m); return n
def keep(objs, out):
    for o in list(bpy.data.objects):
        if o not in objs: bpy.data.objects.remove(o)
    for o in objs: bpy.context.scene.collection.objects.link(o)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_yup=True)
# --- wrench: 2 units long, socket towards -x or +x at the top (z = 1)
fresh('raw/irons/tire-iron.glb'); o = flat(meshes()[0]); m = o.data; xs = [v.co.x for v in m.vertices if v.co.z > .8]; bar = sum(v.co.x for v in m.vertices if v.co.z < 0) / sum(1 for v in m.vertices if v.co.z < 0); way = 1 if max(xs) - bar > bar - min(xs) else -1
S = .205; import bmesh; b = bmesh.new(); b.from_mesh(m)
geo = b.verts[:] + b.edges[:] + b.faces[:]; d = bmesh.ops.duplicate(b, geom=geo)['geom']; new = [g for g in d if isinstance(g, bmesh.types.BMVert)]
for co, no in ((V((0, 0, .06)), V((0, 0, -1))), (V((0, 0, .50)), V((0, 0, 1)))):
    live = [g for g in d if g.is_valid]; r = bmesh.ops.bisect_plane(b, geom=live, plane_co=co, plane_no=no, clear_outer=True); d = r['geom']
new = [g for g in d if g.is_valid and isinstance(g, bmesh.types.BMVert)]; ring = [e for e in b.edges if e.is_boundary and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4 and all(v in set(new) for v in e.verts)]
bmesh.ops.holes_fill(b, edges=ring, sides=0)
cuts = [g for g in b.faces if all(v in set(new) for v in g.verts)]
for z in (.14, .20, .26, .32, .38, .44): live = [f for f in b.faces if all(.05 < v.co.z < .51 for v in f.verts) and all(v in set(new) for v in f.verts)]; r = bmesh.ops.bisect_plane(b, geom=live + list({e for f in live for e in f.edges}) + list({v for f in live for v in f.verts}), plane_co=V((0, 0, z)), plane_no=V((0, 0, 1))); new += [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert) and g not in new]
for v in new:
    if not v.is_valid: continue
    k = max(0, min(1, (.50 - v.co.z) / .44)); e = k * k * (3 - 2 * k); x = v.co.x - bar; v.co.x = bar + x * (.86 - .72 * e); v.co.y *= .86 + .62 * e; v.co.z += -1.42
b.to_mesh(m); b.free(); m.update()
for v in m.vertices: x, y, z = v.co; v.co = V((y * S, way * (x - bar) * S, (z + .62) * S))
for p in m.polygons: p.use_smooth = True
o.name = 'Wrench'; keep([o], 'raw/irons/wrench.glb'); print('wrench', [round(x, 3) for x in o.dimensions], len(m.polygons))
# --- cutters: his jaws lie towards -x, flat in y. Its bones say where each part turns; its bolts come in a third of their size, and away from their holes
fresh('raw/irons/bolt-cutter.glb'); A = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); at = {b.name: (A.matrix_world @ b.matrix).translation.copy() for b in A.pose.bones}
c = at['left_cutter_01_05']; jaw = {1: at['right_clamp_04'], -1: at['left_clamp_08']}; link = {1: at['right_cuttter_02_02'], -1: at['left_cutter_02_06']}; new = {}
def turn(v): return V((v.z - c.z, v.y, -v.x))
def part(name, objs, pivot):
    """One node: these meshes, with its origin on the bolt it turns about."""
    ms = []
    for o, move in objs:
        n = flat(o); 
        if move: k = sum((v.co for v in n.data.vertices), V()) / len(n.data.vertices); [setattr(v, 'co', (v.co - k) * 3 + move) for v in n.data.vertices]
        for v in n.data.vertices: v.co = turn(v.co) - turn(pivot)
        ms.append(n)
    for n in ms: bpy.context.scene.collection.objects.link(n)
    bpy.ops.object.select_all(action='DESELECT'); [n.select_set(True) for n in ms]; bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    ms[0].name = name; ms[0].location = turn(pivot); bpy.context.scene.collection.objects.unlink(ms[0]); new[name] = ms[0]
O = {o.name.split('.')[0]: o for o in meshes()}
part('Clip', [(O['Object_28'], None), (O['Object_36'], jaw[1]), (O['Object_38'], jaw[-1])], (jaw[1] + jaw[-1]) / 2)
part('JawR', [(O['Object_20'], None), (O['Object_32'], link[1])], jaw[1]); part('JawL', [(O['Object_22'], None), (O['Object_34'], link[-1])], jaw[-1])
part('ArmR', [(O['Object_24'], None), (O['Object_30'], c)], c); part('ArmL', [(O['Object_26'], None)], c)
for k in ('right_cuttter_02_02', 'left_cutter_02_06', 'right_clamp_04', 'left_clamp_08'): print(k, [round(x, 4) for x in turn(at[k])])
print('middle', [round(x, 4) for x in turn(c)]); keep(list(new.values()), 'raw/irons/cutters.glb')
# --- razor: 769 long with its tail. +y to the end of the blade, the edge towards -z, flat in x; the origin is where he pinches the shank. The scales turn about their pin, see src/game/irons.ts
import numpy as np
fresh('raw/irons/razor-src.glb'); parts = {n: flat(next(o for o in meshes() if k in o.name)) for n, k in (('Blade', 'Blade'), ('Scales', 'Handle'), ('Pin', 'bolt'))}
P = np.array([v.co for v in parts['Blade'].data.vertices]); c = P.mean(0); ax = np.linalg.svd(P - c, full_matrices=False)[2]; y = V(ax[0]); w = V(ax[1]); wide = lambda q: np.ptp(((P - c) @ np.array(w))[((P - c) @ np.array(y)) * q > 200])
y = y if wide(1) > wide(-1) else -y; pin = sum((v.co for v in parts['Pin'].data.vertices), V()) / len(parts['Pin'].data.vertices); s = (P - c) @ np.array(w); at = (P - c) @ np.array(y);
w = w if s[np.abs(at) < 150].max() > -s[np.abs(at) < 150].min() else -w; z = -w; x = y.cross(z); z = x.cross(y); o0 = pin + y * 95; o0 -= w * (o0 - V(c)).dot(w); K = .155 / np.ptp(at)
turn = M.Matrix((x, y, z)); out = []
def fewer(o, n):
    bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('w', 'WELD'); m.merge_threshold = .01; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(o.data.polygons); f = flat(o); bpy.data.objects.remove(o); return f
parts['Pin'] = fewer(parts['Pin'], 260)
for n, o in parts.items():
    for v in o.data.vertices: v.co = turn @ (v.co - o0) * K
    if n == 'Blade': # hollow ground: thick at its back, nothing at the edge
        for v in o.data.vertices:
            if v.co.y > .004: v.co.x *= max(.06, min(1., .10 + .9 * ((v.co.z + .0125) / .024))) * 1.5
    o.name = n; out.append(o)
p1 = turn @ (pin - o0) * K; print('razor: pin at', [round(v, 5) for v in p1], {n: ([round(min(v.co[i] for v in o.data.vertices), 4) for i in range(3)], [round(max(v.co[i] for v in o.data.vertices), 4) for i in range(3)]) for n, o in parts.items()})
for o in out: o.data.transform(M.Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
keep(out, 'raw/irons/razor.glb')
