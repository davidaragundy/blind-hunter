"""A scan of hundreds of thousands of triangles made light without shredding its paint: the shape is thinned out as one skin, gets a new, tidy unwrapping, and colour, dents and shine are baked over from the original.
python3.13 tools/rebake.py in.glb out.glb triangles picture-size [reach in shares of its size] [which pieces, by name]. Called by models.mjs for recipes with `rebake`."""
import bpy, sys, os, re, tempfile, numpy as np
src, out, tris, size = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); reach = float(sys.argv[5]) if len(sys.argv) > 5 else .004; part = re.compile(sys.argv[6]) if len(sys.argv) > 6 else None
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); C = bpy.context
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not o.name.startswith('Ico'): m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m
    else: o.select_set(False)
hi = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Ico') and (not part or part.search(o.name))]
for o in bpy.data.objects: o.select_set(o in hi)
C.view_layer.objects.active = hi[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(hi) > 1: bpy.ops.object.join()
H = C.view_layer.objects.active; big = max(H.dimensions); print('original', len(H.data.polygons), 'faces', [round(v, 3) for v in H.dimensions], flush=True)
L = H.copy(); L.data = H.data.copy(); C.collection.objects.link(L)
for o in bpy.data.objects: o.select_set(o is L)
C.view_layer.objects.active = L
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=big * 2e-5); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
if 'custom_normal' in L.data.attributes: bpy.ops.mesh.customdata_custom_splitnormals_clear()
n = len(L.data.polygons)
if n > tris: d = L.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d')
if tris < 200: # a carpet: one flat sheet a little inside its fringe, the picture filling all of it
    co = np.array([v.co for v in H.data.vertices]); a, b = co.min(0), co.max(0); ax = [0, 1, 2]; up = int(np.argmin(b - a)); u, v = [i for i in ax if i != up]; t = .012 * big; q = []
    for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)): c = [0, 0, 0]; c[u] = (a[u] + t, b[u] - t)[du]; c[v] = (a[v] + t, b[v] - t)[dv]; c[up] = b[up]; q.append(c)
    k = np.cross(np.subtract(q[1], q[0]), np.subtract(q[3], q[0]))[up] > 0; f = (0, 1, 2, 3) if k else (3, 2, 1, 0); M = bpy.data.meshes.new('sheet'); M.from_pydata(q, [], [f]); M.uv_layers.new(name='UVMap'); w = ((0, 0), (1, 0), (1, 1), (0, 1))
    for i, j in enumerate(f): M.uv_layers[0].data[i].uv = w[j]
    L.data = M; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.subdivide(number_cuts=7); bpy.ops.object.mode_set(mode='OBJECT')
    for x in L.data.vertices: # its rim lies on the boards
        if min(abs(x.co[u] - a[u] - t), abs(x.co[u] - b[u] + t), abs(x.co[v] - a[v] - t), abs(x.co[v] - b[v] + t)) < big * 1e-4: x.co[up] = a[up]
else:
    while len(L.data.uv_layers): L.data.uv_layers.remove(L.data.uv_layers[0])
    L.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0025, area_weight=.3, correct_aspect=True); bpy.ops.uv.pack_islands(margin=.0025, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.shade_smooth_by_angle(angle=.9); print('light', len(L.data.polygons), flush=True)
S = C.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; S.cycles.use_denoising = False; b = S.render.bake; b.use_selected_to_active = True; b.cage_extrusion = big * reach; b.max_ray_distance = big * reach * 2.5; b.margin = 8; b.use_clear = True
mat = bpy.data.materials.new('Scan'); mat.use_nodes = True; T = mat.node_tree; L.data.materials.clear(); L.data.materials.append(mat); pics = {}
def target(kind):
    im = bpy.data.images.new(kind, size, size, alpha=False, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind == 'color' else 'Non-Color'; t = T.nodes.new('ShaderNodeTexImage'); t.image = im; T.nodes.active = t; pics[kind] = t; return t
def glow(kind):
    """The originals shine with what is to be copied."""
    for m in H.data.materials:
        if not m or not m.use_nodes: continue
        N = m.node_tree; p = next((x for x in N.nodes if x.type == 'BSDF_PRINCIPLED'), None); o = next((x for x in N.nodes if x.type == 'OUTPUT_MATERIAL'), None)
        if not p: continue
        e = N.nodes.get('glow') or N.nodes.new('ShaderNodeEmission'); e.name = 'glow'; s = p.inputs['Base Color' if kind == 'color' else 'Roughness']
        for l in list(e.inputs['Color'].links): N.links.remove(l)
        if s.is_linked: N.links.new(s.links[0].from_socket, e.inputs['Color'])
        else: v = s.default_value; e.inputs['Color'].default_value = tuple(v) if kind == 'color' else (v, v, v, 1)
        N.links.new(e.outputs[0], o.inputs[0])
for o in bpy.data.objects: o.select_set(o in (H, L))
C.view_layer.objects.active = L
target('normal'); bpy.ops.object.bake(type='NORMAL')
S.cycles.samples = 2
for kind in ('color', 'rough'): target(kind); glow(kind); bpy.ops.object.bake(type='EMIT')
p = next(x for x in T.nodes if x.type == 'BSDF_PRINCIPLED'); T.links.new(pics['color'].outputs[0], p.inputs['Base Color']); nm = T.nodes.new('ShaderNodeNormalMap'); T.links.new(pics['normal'].outputs[0], nm.inputs['Color']); T.links.new(nm.outputs[0], p.inputs['Normal'])
im = pics['rough'].image; a = np.empty(size * size * 4, 'f4'); im.pixels.foreach_get(a); a = a.reshape(-1, 4); a[:, 1] = a[:, 0]; a[:, 0] = 1; a[:, 2] = 0; im.pixels.foreach_set(a.ravel()); im.update(); sp = T.nodes.new('ShaderNodeSeparateColor'); T.links.new(pics['rough'].outputs[0], sp.inputs[0]); T.links.new(sp.outputs['Green'], p.inputs['Roughness']); T.links.new(sp.outputs['Blue'], p.inputs['Metallic'])
for o in bpy.data.objects: o.select_set(o is L)
os.makedirs(os.path.dirname(out) or '.', exist_ok=True); bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format='GLB', export_image_format='AUTO'); print('wrote', out, os.path.getsize(out) // 1024, 'KB', flush=True)
