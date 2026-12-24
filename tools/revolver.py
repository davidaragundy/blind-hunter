"""Drema's old .38, cut into its moving parts: python3 tools/revolver.py detectivespecial46.blend raw/revolver. Then node tools/revolver.mjs packs it. Needs pip's bpy.

The model is somebody else's: "Detective Special Revolver", CC0, https://opengameart.org/content/detective-special-revolver
Metres. In the game the bore is the x axis with the muzzle ahead, y is up and z to the gun's right."""
import bpy, math, os, sys
from mathutils import Matrix, Vector
SRC, OUT = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'raw/revolver'; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(SRC), load_ui=False, use_scripts=False)
whole = bpy.data.objects['Revolver']; bones = whole.parent; BORE, FORE = .0484, .0235
pivot = {b.name: bones.matrix_world @ b.head_local for b in bones.data.bones}; print({k: tuple(round(x, 4) for x in v) for k, v in pivot.items()})
for i in bpy.data.images:
    if i.packed_file and i.name != 'stamp.png': i.filepath_raw = f"{OUT}/{i.name.split('.')[0]}.png"; i.file_format = 'PNG'; i.save()
whole.modifiers.clear(); whole.parent = None; group = {g.index: g.name for g in whole.vertex_groups}; me = whole.data
bpy.ops.object.select_all(action='DESELECT'); whole.select_set(True); bpy.context.view_layer.objects.active = whole
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
parts = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    names = [group[g.group] for v in o.data.vertices for g in v.groups if g.weight > .01]; n = max(set(names), key=names.count) if names else 'Frame'
    mid = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
    if n == 'Cylinder' and o.data.materials[o.data.polygons[0].material_index].name == 'Bullet':
        n = f'Round{round(math.degrees(math.atan2(mid.x, mid.z - pivot["Cylinder"].z)) / 60) % 6}'  # 0 is under the hammer, and the next to come up is on its right
    parts.setdefault({'Cylinder': 'Drum', 'Hinge': 'Crane'}.get(n, n), []).append(o)
at = {'Drum': pivot['Cylinder'], 'Crane': pivot['Hinge'], 'Trigger': pivot['Trigger'], 'Hammer': pivot['Hammer']}
for name, os_ in parts.items():
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    o = os_[0]; o.name = name; o.vertex_groups.clear(); p = at.get(name, at['Drum'] if name.startswith('Round') else Vector((0, 0, 0))).copy(); p = Vector((0 if name in ('Drum', 'Trigger', 'Hammer') or name[:5] == 'Round' else p.x, p.y, p.z))
    if name == 'Frame': p = Vector((0, -FORE, BORE))
    o.data.transform(Matrix.Translation(-p)); q = Vector((p.y + FORE, -p.x, p.z - BORE)); o.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'Z')); o.location = q; print(name, len(o.data.polygons), 'in the game at', round(q.x, 4), round(q.z, 4), round(-q.y, 4))
bpy.ops.object.select_all(action='DESELECT'); [os_[0].select_set(True) for os_ in parts.values()]
bpy.ops.export_scene.gltf(filepath=f'{OUT}/revolver.glb', use_selection=True, export_apply=True, export_tangents=False, export_skins=False, export_animations=False, export_image_format='NONE')
