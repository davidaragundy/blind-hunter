"""The gun belt with the .38's holster: python3 tools/gunbelt.py belt.glb raw/gunbelt. Then node tools/gunbelt.mjs packs it. Needs pip's bpy.

The model is somebody else's: "leather belt" by Cyril43, CC BY 4.0, https://sketchfab.com/3d-models/8cba1fb2d0b6442cb0b7aa903025676c
Its bags come off, it is turned round so that the holster sits on the right hip, and it is sized to his waist. In the game he looks along +z with his left at +x; nought is the middle of the belt."""
import bpy, os, sys, numpy as np
from mathutils import Matrix, Vector
SRC, OUT = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'raw/gunbelt'; os.makedirs(OUT, exist_ok=True); SIZE = .000209
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(SRC))
keep = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(('belt', 'buckle', 'holster'))]
belt = next(o for o in keep if o.name.startswith('belt')); c = np.array([belt.matrix_world @ v.co for v in belt.data.vertices]); mid = (c.min(0) + c.max(0)) / 2
b = next(o for o in keep if o.name.startswith('buckle')); mid[2] = np.mean([(b.matrix_world @ v.co).z for v in b.data.vertices])
# its front is +x and its left +y: front becomes Blender's -y (the game's +z), and left and right change places
to = Matrix(((0, -SIZE, 0, 0), (-SIZE, 0, 0, 0), (0, 0, SIZE, 0), (0, 0, 0, 1))) @ Matrix.Translation(-Vector(mid))
for o in keep:
    o.data.transform(to @ o.matrix_world); o.parent = None; o.matrix_world = Matrix()
    if (to @ Matrix()).determinant() < 0: o.data.flip_normals()
    o.data.shade_smooth() if hasattr(o.data, 'shade_smooth') else None; c = np.array([v.co for v in o.data.vertices]); print(o.name, len(o.data.polygons), 'game x', c[:, 0].min().round(3), c[:, 0].max().round(3), 'y', c[:, 2].min().round(3), c[:, 2].max().round(3), 'z', (-c[:, 1].max()).round(3), (-c[:, 1].min()).round(3))
    if o.name.startswith('holster'):
        for z in np.linspace(c[:, 2].min(), c[:, 2].max(), 8): q = c[abs(c[:, 2] - z) < .012]; print('  at y', z.round(3), 'x', q[:, 0].min().round(3), q[:, 0].max().round(3), 'z', (-q[:, 1].max()).round(3), (-q[:, 1].min()).round(3)) if len(q) else None
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT'); belt.select_set(True); b.select_set(True); bpy.context.view_layer.objects.active = belt; bpy.ops.object.join(); belt.name = 'Belt'; bpy.data.objects[[o.name for o in bpy.data.objects if o.name.startswith('holster')][0]].name = 'Holster'; bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=f'{OUT}/gunbelt.glb', use_selection=True, export_animations=False, export_skins=False)
