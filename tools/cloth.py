"""The crumpled blanket on the cot: a scan of a blanket thrown over a flowered sheet, seen from one side. Only the blanket is kept (the sheet is green, pink and black, the blanket beige) and it is laid flat on its back.
python3.13 tools/cloth.py in.glb out.glb"""
import bpy, sys, os, numpy as np
src, out = sys.argv[1:3]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); C = bpy.context
all = [x for x in bpy.data.objects if x.type == 'MESH' and not x.name.startswith('Ico')]; o = all[0]
for x in all: m = x.matrix_world.copy(); x.parent = None; x.matrix_world = m
for x in bpy.data.objects: x.select_set(x in all)
C.view_layer.objects.active = o; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.join() if len(all) > 1 else None
C.view_layer.objects.active = o; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); D = o.data; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=max(o.dimensions) * 1e-5); bpy.ops.object.mode_set(mode='OBJECT')
pics = []
for i, old in enumerate(list(D.materials)):
    im = next(n.image for n in old.node_tree.nodes if n.type == 'TEX_IMAGE'); M = bpy.data.materials.new(f'Wool{i}'); M.use_nodes = True; T = M.node_tree; P = next(x for x in T.nodes if x.type == 'BSDF_PRINCIPLED'); t = T.nodes.new('ShaderNodeTexImage'); t.image = im; T.links.new(t.outputs[0], P.inputs['Base Color']); P.inputs['Roughness'].default_value = .95; D.materials[i] = M
    W, H = im.size; px = np.empty(W * H * 4, 'f4'); im.pixels.foreach_get(px); pics.append(px.reshape(H, W, 4)[..., :3])
uv = np.empty(len(D.loops) * 2, 'f4'); D.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) % 1; vi = np.empty(len(D.loops), 'i4'); D.loops.foreach_get('vertex_index', vi)
mi = np.empty(len(D.polygons), 'i4'); D.polygons.foreach_get('material_index', mi); lt = np.empty(len(D.polygons), 'i4'); D.polygons.foreach_get('loop_total', lt); mi = np.repeat(mi, lt); c = np.zeros((len(uv), 3), 'f4')
for i, px in enumerate(pics): j = mi == i; H, W = px.shape[:2]; c[j] = px[(uv[j, 1] * (H - 1)).astype(int), (uv[j, 0] * (W - 1)).astype(int)]
r, g, b = c.T; good = (r > g * 1.02) & (r < g * 1.42) & (r > .12)
n = len(D.vertices); s, k = np.zeros(n), np.zeros(n); np.add.at(s, vi, good); np.add.at(k, vi, 1); v = s / np.maximum(k, 1); e = np.empty(len(D.edges) * 2, 'i4'); D.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
for _ in range(40): # a vote among neighbours, so shadows in its folds stay and specks of the sheet go
    s, k = v * 1., np.ones(n); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); np.add.at(k, e.ravel(), 1); v = s / k
co = np.empty(n * 3, 'f4'); D.vertices.foreach_get('co', co); co = co.reshape(-1, 3); keep = v > .5; q = co[keep]; mid = q.mean(0); _, _, V = np.linalg.svd((q - mid)[::7], full_matrices=False); no = np.empty(n * 3, 'f4'); D.vertices.foreach_get('normal', no); up = V[2] * np.sign(no.reshape(-1, 3)[keep].mean(0) @ V[2]); X = V[0]; Y = np.cross(up, X); co = (co - mid) @ np.stack([X, Y, up], 1); D.vertices.foreach_set('co', co.astype('f4').ravel())
import bmesh
B = bmesh.new(); B.from_mesh(D); B.verts.ensure_lookup_table(); bmesh.ops.delete(B, geom=[x for x in B.verts if not keep[x.index]], context='VERTS')
seen = set(); best = [] # the largest piece
for x in B.verts:
    if x in seen: continue
    st, g = [x], []; seen.add(x)
    while st:
        y = st.pop(); g.append(y)
        for l in y.link_edges:
            z = l.other_vert(y)
            if z not in seen: seen.add(z); st.append(z)
    if len(g) > len(best): best = g
S = set(best); bmesh.ops.delete(B, geom=[x for x in B.verts if x not in S], context='VERTS'); B.to_mesh(D); D.update(); print(len(D.polygons), [round(x, 2) for x in o.dimensions])
if 'custom_normal' in D.attributes: bpy.ops.mesh.customdata_custom_splitnormals_clear()
os.makedirs(os.path.dirname(out), exist_ok=True); bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format='GLB'); print('wrote', out)
