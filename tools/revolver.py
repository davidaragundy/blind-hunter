"""Drema's old .38, made from nothing: python3 tools/revolver.py raw/revolver [size]. Then node tools/revolver.mjs packs it. Needs pip's bpy.

Metres. The bore is the x axis and the muzzle is ahead; y is up and z to the gun's left... in Blender's own space z is up and y to the left, and the exporter turns it. x = 0 is the back of the drum."""
import bpy, math, os, sys
from mathutils import Vector
OUT = sys.argv[1] if len(sys.argv) > 1 else 'raw/revolver'; SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 1024; K = .001; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = S.collection
AXIS = -10.4  # the drum turns about this height


def add(name, me, parent=None):
    o = bpy.data.objects.new(name, me); C.objects.link(o); o.parent = parent; return o


def plate(name, loops, thick, bevel=.8, res=3, z=0, smooth=True):
    """A flat piece cut from sheet: loops of (x, height), the first the outline and the rest holes. A point may carry a third number, how round its corner is."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.bevel_depth = bevel * K; cu.bevel_resolution = res; cu.offset = -bevel * K; cu.extrude = (thick / 2 - bevel) * K
    for l in loops:
        pts = []
        for i, p in enumerate(l):
            r = p[2] if len(p) > 2 else 0; q = Vector(p[:2])
            if not r: pts.append(q); continue
            a, b = Vector(l[i - 1][:2]) - q, Vector(l[(i + 1) % len(l)][:2]) - q; ra, rb = min(r, a.length * .49), min(r, b.length * .49); A, B = q + a.normalized() * ra, q + b.normalized() * rb
            for k in range(9): t = k / 8; pts.append(A * (1 - t) ** 2 + q * 2 * t * (1 - t) + B * t * t)
        s = cu.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for a, b in zip(s.points, pts): a.co = (b.x * K, b.y * K, 0, 1)
    o = add(name, cu); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); me.transform(((1, 0, 0, 0), (0, 0, -1, z * K), (0, 1, 0, 0), (0, 0, 0, 1)) and __import__('mathutils').Matrix(((1, 0, 0, 0), (0, 0, -1, z * K), (0, 1, 0, 0), (0, 0, 0, 1)))); return add(name, me)


def lathe(name, prof, y=0, n=64, z=0):
    """Turned about a line along the barrel: (x, radius) from back to front."""
    vs, fs = [], []; m = len(prof)
    for i in range(n):
        a = i / n * 2 * math.pi
        for x, r in prof: vs.append((x * K, (z + r * math.cos(a)) * K, (y + r * math.sin(a)) * K))
    for i in range(n):
        for j in range(m - 1): a, b = i * m + j, (i + 1) % n * m + j; fs.append((a, b, b + 1, a + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); o = add(name, me); mod = o.modifiers.new('w', 'WELD'); mod.merge_threshold = 1e-6; return o


def cut(o, tool, how='DIFFERENCE', keep=False):
    m = o.modifiers.new('b', 'BOOLEAN'); m.object = tool; m.operation = how; m.solver = 'EXACT'; bake(o)
    if not keep: bpy.data.objects.remove(tool)
    return o


def bake(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; return o


def rod(x0, x1, y, r, z=0, n=32, c=.3): return lathe('rod', [(x0, 0), (x0, r - c), (x0 + c, r), (x1 - c, r), (x1, r - c), (x1, 0)], y, n, z)


# The frame: top strap, window for the drum, and the neck the grip sits on.
frame = plate('Frame', [[(63, 9.2, 3), (60, 13.2, 3), (8, 13.6, 4), (-3, 12.6, 3), (-9, 6.5, 5), (-21, -2.5, 6), (-23.5, -12, 6), (-22, -25, 12), (-31, -52, 20), (-43, -76, 4), (-26, -84, 4), (-12, -56, 16), (-7, -41, 5), (-2, -36.5, 4), (40, -36.5, 5), (60, -27, 6), (63, -14, 3)],
                         [(43.6, 9.0, 1), (43.6, -30.5, 3), (-.2, -30.5, 3), (-.2, 9.0, 1)]], 14.6, 1.1)
cut(frame, plate('slot', [[(-2, 20), (-30, 20), (-30, -6), (-13, -8), (-8, -3)]], 7.2, .2)) # for the hammer
shield = lathe('shield', [(-.4, 0), (-.4, 17.2), (-1.2, 18.1), (-5.5, 18.0), (-9.5, 15.0), (-12.5, 10.5), (-13.6, 6), (-13.8, 0)], AXIS, 80); cut(shield, plate('sl', [[(-30, 30), (5, 30), (5, -2.5), (-30, -8)]], 60, .1)); cut(frame, shield, 'UNION')
cut(frame, rod(30, 66, 0, 5.2)); cut(frame, plate('rear', [[(-2, 15), (12, 15), (12, 12.4), (-2, 12.0)]], 2.6, .1)) # rear sight: a groove along the strap
guard = plate('Guard', [[(41, -35, 2), (39.5, -47, 7), (30, -57.5, 9), (14, -60.5, 9), (0, -56.5, 7), (-8, -45, 5), (-6, -37, 2), (-2.5, -37, 2), (-3.6, -45.5, 5), (3, -53.6, 6), (15, -57.4, 8), (28, -54.6, 8), (36, -46, 6), (36.6, -35, 2)]], 9.4, 1.0); cut(frame, guard, 'UNION')
for x, y, r in ((-12, -21, 2.4), (30, -33.4, 1.7), (-2, -33.2, 1.9), (56, -20.5, 1.9)): s = rod(-1, .55, 0, r, n=28, c=.35); cut(s, plate('n', [[(0, .45), (2, .45), (2, -.45), (0, -.45)]], 20, .02)) if 0 else None; s.rotation_euler = (0, 0, -math.pi / 2); s.location = (x * K, -7.25 * K, y * K); bpy.context.view_layer.update(); s.data.transform(s.matrix_world); s.matrix_world.identity(); nick = add('nick', bpy.data.meshes.new('nick')); bpy.data.objects.remove(nick); cut(frame, s, 'UNION')
latch = plate('Latch', [[(-3, -9.5, 2), (-13, -8, 2), (-14.5, -14, 2), (-5, -16.5, 2)]], 3.4, .8, z=-8.6); cut(frame, latch, 'UNION')
# The barrel, its sight and the lug that holds the rod.
barrel = lathe('Barrel', [(44.2, 4.6), (44.2, 7.4), (62, 7.6), (63.2, 9.3), (66, 9.6), (72, 8.9), (134, 7.9), (136.2, 7.3), (137, 6.2), (136.6, 5.0), (135.4, 4.55), (110, 4.5), (44.2, 4.5)], 0, 72)
lug = plate('lug', [[(112, -5, 1), (111, -14.6, 2.5), (118, -15.2, 3), (127, -5, 1)]], 7.2, 1.2); cut(barrel, lug, 'UNION'); sight = plate('sight', [[(106, 6), (112, 9.5, 3), (126, 15.4, 2.2), (130.5, 15.2, 1.2), (131.5, 6)]], 3.2, .5); cut(barrel, sight, 'UNION')
# The drum, on its arm. Six holes, six flutes, six notches.
drum = lathe('Drum', [(.4, 0), (.4, 16.6), (1.4, 17.9), (36.5, 17.9), (40.5, 16.9), (41.8, 15.2), (42, 0)], AXIS, 144)
for i in range(6):
    a = i / 6 * 2 * math.pi + math.pi / 2; r = 10.4; cut(drum, rod(-3, 50, AXIS + r * math.sin(a), 4.85, r * math.cos(a), 40, .1)); f = a + math.pi / 6; q = 20.6
    fl = lathe('fl', [(13, 0), (14.2, 2.6), (17, 4.4), (21, 5.0), (50, 5.0), (50, 0)], AXIS + q * math.sin(f), 40, q * math.cos(f)); cut(drum, fl); n = rod(4.6, 8.8, AXIS + 18.4 * math.sin(f), 1.7, 18.4 * math.cos(f), 16, .3); cut(drum, n)
star = lathe('star', [(-.35, 0), (-.35, 4.8), (.1, 5.2), (1, 5.2), (1, 0)], AXIS, 36); cut(drum, star, 'UNION')
ejector = lathe('Rod', [(41, 0), (41, 6.6), (44.4, 6.4), (44.6, 3.2), (103, 3.1), (103.6, 4.2), (110.2, 4.2), (110.8, 3.6), (110.8, 0)], AXIS, 40)
crane = plate('Crane', [[(44.4, -14, 2), (44.4, -29, 3), (59, -26.5, 4), (61.5, -14, 2)]], 13.4, 1.2)
# Three live rounds and three spent, seen from behind and in front.
def cartridge(i):
    a = i / 6 * 2 * math.pi + math.pi / 2; y, z = AXIS + 10.4 * math.sin(a), 10.4 * math.cos(a); b = lathe(f'Brass{i}', [(-1.1, 0), (-1.1, 1.9), (-1.0, 2.1), (-1.15, 2.3), (-1.15, 5.0), (-.9, 5.45), (.1, 5.45), (.3, 4.72), (28, 4.72), (28, 3.6)], y, 32, z); l = lathe(f'Lead{i}', [(27.5, 4.5), (31, 4.4), (35, 3.6), (37.4, 2.0), (38, 0)], y, 28, z); return b, l
rounds = [cartridge(i) for i in range(6)]
trigger = plate('Trigger', [[(21.5, -33, 2), (13, -33, 2), (12.6, -40, 5), (15.4, -48, 6), (21.6, -53.6, 1.2), (22.4, -52.6, 1), (18.6, -46, 7), (18.2, -40, 4)]], 6.6, 1.5, 4)
hammer = plate('Hammer', [[(-1.8, 3.5, 1), (-4.5, 11.5, 2), (-9.5, 13, 2), (-17, 17.4, 2), (-25, 17.6, 1.6), (-26, 15.2, 1.4), (-19.5, 12.4, 4), (-15.6, 6, 5), (-13.4, -8, 4), (-6, -14, 4), (-2.6, -4, 4)]], 6.4, .9)
spur = plate('sp', [[(-16, 16.6, 1), (-25, 17.9, 1.4), (-25.8, 15.6, 1), (-18, 13.6, 1)]], 9.4, 1.0); cut(hammer, spur, 'UNION')
# The grip: a fat rounded pair of walnut halves.
def loft(name, rows, n=56, e=2.7):
    """Rounded slices stacked down the grip: (height, front, back, half its width)."""
    from math import cos, sin, copysign as cs; vs, fs = [], []; m = len(rows)
    for y, a, b, w in rows:
        for i in range(n): t = i / n * 2 * math.pi; c, d = cos(t), sin(t); vs.append((((a + b) / 2 + (a - b) / 2 * cs(abs(c) ** (2 / e), c)) * K, w * cs(abs(d) ** (2 / e), d) * K, y * K))
    for j in range(m - 1):
        for i in range(n): k = (i + 1) % n; fs.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    fs += [tuple(range(n)), tuple(range((m - 1) * n, m * n))[::-1]]; me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); return add(name, me)
import numpy as np
knots = np.array([(-13, -6.5, -20.5, 8.6), (-20, -6.6, -23.4, 10.6), (-30, -7.6, -25.2, 12.6), (-42, -8.6, -28.6, 13.9), (-52, -10.8, -32.8, 14.3), (-64, -15.0, -38.4, 14.8), (-76, -19.4, -43.6, 15.4), (-86, -23.0, -47.0, 15.2)], float)
ys = np.linspace(-13, -86, 40); from scipy.interpolate import PchipInterpolator as P_; f = P_(knots[::-1, 0], knots[::-1, 1:]); rows = [(y, *f(y)) for y in ys]
def ends(row, sg):
    y, a, b, w = row; c = (a + b) / 2; return [(y + sg * 2.6 * math.sin(t), c + (a - c) * k, c + (b - c) * k, w * k) for t in np.linspace(.25, 1.45, 6) for k in [1 - .30 * (1 - math.cos(t)) ** 1.3]]
grip = loft('Grip', ends(rows[0], 1)[::-1] + rows + ends(rows[-1], -1)); med = lathe('Medal', [(0, 0), (0, 5.2), (.7, 5.0), (.9, 4.2), (.75, 0)], 0, 40)
for sd in (-1, 1):
    m = med if sd > 0 else med.copy()
    if sd < 0: m.data = med.data.copy(); C.objects.link(m); other = m
    m.data.transform(__import__('mathutils').Matrix.Translation((-15 * K, sd * 10.9 * K, -22 * K)) @ __import__('mathutils').Matrix.Rotation(sd * math.pi / 2, 4, 'Z')); m.name = f'Medal{sd}'
parts = {'Frame': [frame, barrel], 'Drum': [drum], 'Crane': [crane, ejector], 'Trigger': [trigger], 'Hammer': [hammer], 'Grip': [grip, med, other], **{f'Round{i}': list(rounds[i]) for i in range(6)}}


def material(kind):
    """Painted by rules, then baked: worn where hands and the holster rub, dirty where nothing reaches."""
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear()
    def node(k, inp={}, **kw):
        n = N.new(k)
        for a, b in kw.items(): setattr(n, a, b)
        for a, b in inp.items():
            if isinstance(b, bpy.types.NodeSocket): L.new(b, n.inputs[a])
            else: n.inputs[a].default_value = b
        return n
    math_ = lambda op, a, b=0., c=0.: node('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op).outputs[0]; ramp = lambda x, lo, hi: node('ShaderNodeMapRange', {'Value': x, 'From Min': lo, 'From Max': hi}, clamp=True).outputs[0]; mix = lambda a, b, k: node('ShaderNodeMix', {0: k, 6: a, 7: b}, data_type='RGBA').outputs[2]; rgb = lambda *c: (*c, 1); mixf = lambda a, b, k: math_('ADD', math_('MULTIPLY', a, math_('SUBTRACT', 1., k)), math_('MULTIPLY', b, k))
    co = node('ShaderNodeTexCoord').outputs['Object']; noise = lambda s, d=4., sc=(1, 1, 1), w=0.: node('ShaderNodeTexNoise', {'Vector': node('ShaderNodeMapping', {'Vector': co, 'Scale': sc, 'Location': (w, w, w)}).outputs[0], 'Scale': s, 'Detail': d, 'Roughness': .6}).outputs[0]
    geo = node('ShaderNodeNewGeometry').outputs['Normal']; soft = node('ShaderNodeBevel', {'Radius': .0011}, samples=8).outputs[0]; edge = math_('SUBTRACT', 1., node('ShaderNodeVectorMath', {0: geo, 1: soft}, operation='DOT_PRODUCT').outputs[1]); ao = node('ShaderNodeAmbientOcclusion', {'Distance': .006}, samples=12).outputs['AO']
    if kind == 'steel':
        rub = ramp(math_('ADD', math_('MULTIPLY', edge, 5.), math_('MULTIPLY', math_('SUBTRACT', noise(220), .5), .9)), .10, .42); wide = math_('MULTIPLY', ramp(noise(38, 5, w=3), .53, .70), .5); rub = math_('MAXIMUM', rub, math_('MULTIPLY', wide, ao)); scr = math_('MULTIPLY', ramp(noise(300, 2, (.05, 1, 1), 7), .66, .72), .5); rub = math_('MAXIMUM', rub, scr)
        rust = math_('MULTIPLY', ramp(noise(70, 8, w=11), .60, .68), ramp(noise(520, 3, w=5), .32, .55)); rust = math_('MAXIMUM', rust, math_('MULTIPLY', ramp(ao, .62, .2), ramp(noise(150, 4), .4, .6)))
        col = mix(mix(rgb(.035, .040, .052), rgb(.055, .050, .050), noise(60)), rgb(.30, .285, .265), rub); col = mix(col, mix(rgb(.075, .030, .013), rgb(.16, .066, .025), noise(300)), rust); rough = mixf(mixf(math_('ADD', .27, math_('MULTIPLY', noise(130, 6), .22)), .40, rub), .88, rust); metal = math_('SUBTRACT', 1., math_('MULTIPLY', rust, .85)); high = math_('ADD', math_('MULTIPLY', rust, noise(700, 3)), math_('MULTIPLY', noise(900, 2, (.08, 1, 1)), .12)); deep = .00012
    elif kind == 'wood':
        wob = noise(55, 3, (.5, 1, .35)); g = node('ShaderNodeTexNoise', {'Vector': node('ShaderNodeVectorMath', {0: node('ShaderNodeMapping', {'Vector': co, 'Rotation': (0, .32, 0), 'Scale': (330, 330, 26)}).outputs[0], 1: node('ShaderNodeCombineXYZ', {0: math_('MULTIPLY', wob, 5.), 1: math_('MULTIPLY', wob, 5.)}).outputs[0]}, operation='ADD').outputs[0], 'Scale': 1., 'Detail': 6.}).outputs[0]
        col = mix(rgb(.050, .019, .008), rgb(.135, .056, .023), ramp(g, .3, .7)); col = mix(col, rgb(.030, .013, .007), math_('MULTIPLY', ramp(noise(700, 2, (1, 1, .06)), .6, .7), .7)); worn = math_('MULTIPLY', ramp(math_('ADD', math_('MULTIPLY', edge, 3.), math_('SUBTRACT', noise(90), .5)), .05, .5), .7); col = mix(col, rgb(.20, .10, .048), worn); col = mix(col, rgb(.02, .012, .008), math_('MULTIPLY', ramp(ao, .7, .25), .85)); rough = mixf(math_('ADD', .34, math_('MULTIPLY', noise(160), .2)), .62, worn); metal = math_('MULTIPLY', edge, 0.); high = math_('ADD', math_('MULTIPLY', g, .5), noise(400, 3)); deep = .00010
    else:
        base = {'brass': rgb(.42, .27, .09), 'lead': rgb(.13, .13, .135), 'silver': rgb(.46, .43, .38)}[kind]; col = mix(base, rgb(.07, .045, .02), math_('MULTIPLY', ramp(noise(300, 5), .45, .75), .75)); col = mix(col, rgb(.02, .015, .01), ramp(ao, .6, .15)); rough = math_('ADD', .34, math_('MULTIPLY', noise(200), .3)); metal = 1. if kind != 'lead' else .6; high = noise(500); deep = .00003
    bump = node('ShaderNodeBump', {'Height': high, 'Distance': deep, 'Strength': 1., 'Normal': soft}).outputs[0]; occ = ramp(ao, 0., 1.); orm = node('ShaderNodeCombineColor', {0: occ, 1: rough, 2: metal}).outputs[0]; col = mix(col, rgb(0, 0, 0), math_('MULTIPLY', math_('SUBTRACT', 1., occ), .35)); out = node('ShaderNodeOutputMaterial'); m['c'], m['o'] = '', ''; em = {k: node('ShaderNodeEmission', {'Color': v}, name=k) for k, v in (('c', col), ('o', orm))}; bs = node('ShaderNodeBsdfPrincipled', {'Normal': bump}, name='n'); img = node('ShaderNodeTexImage', name='target'); N.active = img; return m, out, img, L


kinds = {k: material(k) for k in ('steel', 'wood', 'brass', 'lead', 'silver')}; every = []
for name, os_ in parts.items():
    for o in os_:
        if o.modifiers: bake(o)
        k = 'wood' if o.name.startswith('Grip') else 'silver' if o.name.startswith('Medal') else 'brass' if o.name.startswith('Brass') else 'lead' if o.name.startswith('Lead') else 'steel'; o.data.materials.clear(); o.data.materials.append(kinds[k][0]); every.append(o)
        for p in o.data.polygons: p.use_smooth = True; p.material_index = 0
bpy.ops.object.select_all(action='DESELECT')
for o in every: o.select_set(True)
bpy.context.view_layer.objects.active = frame; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=2e-6); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=.0025, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.003); bpy.ops.object.mode_set(mode='OBJECT')
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 6; S.render.bake.margin = 6
for kind, how in (('c', 'EMIT'), ('o', 'EMIT'), ('n', 'NORMAL')):
    im = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind == 'c' else 'Non-Color'
    for m, out, img, L in kinds.values(): img.image = im; L.new(m.node_tree.nodes[kind].outputs[0], out.inputs[0])
    S.cycles.samples = 6 if kind != 'n' else 12; bpy.ops.object.bake(type=how, use_clear=True, margin=6); im.filepath_raw = f'{OUT}/{kind}.png'; im.file_format = 'PNG'; im.save()
for name, os_ in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    os_[0].name = name
one = bpy.data.materials.new('Revolver'); origin = {'Drum': (0, AXIS), 'Crane': (50, -26), 'Trigger': (17.5, -34), 'Hammer': (-8.5, -9)}
for name, os_ in parts.items():
    o = os_[0]; o.data.materials.clear(); o.data.materials.append(one)
    if name in origin or name.startswith('Round'): x, y = origin.get(name, (0, AXIS)); o.data.transform(__import__('mathutils').Matrix.Translation((-x * K, 0, -y * K))); o.location = (x * K, 0, y * K)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/revolver.glb', use_selection=True, export_apply=True, export_tangents=False, export_materials='EXPORT'); print('triangles', sum(len(p.vertices) - 2 for o in S.objects for p in o.data.polygons)); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'{OUT}/r.blend'))
