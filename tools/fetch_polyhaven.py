#!/usr/bin/env python3
"""Downloads the CC0 scanned models and materials the game uses from polyhaven.com into raw/ and checks each file's md5.
usage: fetch_polyhaven.py [2k|4k]"""
import json, os, sys, hashlib, urllib.request
from concurrent.futures import ThreadPoolExecutor
RES = sys.argv[1] if len(sys.argv) > 1 else '2k'
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'raw', 'polyhaven')
MODELS = '''worn_metal_rack wooden_crate_01 wooden_crate_02 wooden_bookshelf_worn old_bed_frame wheelchair_01 vintage_crutches_01 rusted_spade_01
rusted_hacksaw metal_tool_chest metal_toolbox bench_vice_01 caged_hanging_light industrial_caged_sconce mounted_fluorescent_lights modular_pipes
modular_industrial_pipes_01 modular_electric_cables modular_airduct_rectangular_01 power_box_01 utility_box_02 barrel_03 Barrel_01 barrel_stove
wooden_bucket_01 can_rusted old_tyre trashbag cardboard_box_01 wooden_ladder painted_wooden_chair_01 wooden_table_02 vintage_oil_lamp Lantern_01
vintage_wooden_drawer_01 Rockingchair_01 street_rat gate_latch_01 large_iron_gate ammo_box vintage_flashlight sledgehammer_01 rubber_boots plastic_jerrycan mousetrap television_02'''.split()
TEXTURES = '''concrete_floor_damaged_01 concrete_wall_006 rough_plaster_brick_02 broken_brick_wall rough_plaster_broken dark_wooden_planks weathered_brown_planks
old_planks_02 rusty_metal_02 wood_peeling_paint_weathered worn_tile_floor damaged_plaster'''.split()
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=90).read()
def save(url, path, md5):
    if os.path.exists(path) and hashlib.md5(open(path, 'rb').read()).hexdigest() == md5: return 0
    b = get(url)
    if hashlib.md5(b).hexdigest() != md5: raise IOError('md5 mismatch ' + url)
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(b); return len(b)
def model(n):
    try:
        f = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['gltf']; r = f.get(RES) or f[sorted(f)[0]]; g = r['gltf']; d = os.path.join(ROOT, n)
        jobs = [(g['url'], os.path.join(d, n + '.gltf'), g['md5'])]
        for rel, x in g.get('include', {}).items():
            p = os.path.normpath(os.path.join(d, rel))
            if not p.startswith(d + os.sep): raise IOError('bad path ' + rel)
            jobs.append((x['url'], p, x['md5']))
        return n, sum(save(*j) for j in jobs), None
    except Exception as e: return n, 0, repr(e)
def texture(n):
    try:
        f = json.loads(get(f'https://api.polyhaven.com/files/{n}')); b = 0
        for k in ('Diffuse', 'nor_dx', 'arm', 'Displacement'):
            if k in f: x = f[k][RES]['jpg']; b += save(x['url'], os.path.join(os.path.dirname(ROOT), 'materials', n, f'{n}_{k}.jpg'), x['md5'])
        return n, b, None
    except Exception as e: return n, 0, repr(e)
if __name__ == '__main__':
    tot = 0
    with ThreadPoolExecutor(6) as ex:
        for n, b, e in list(ex.map(model, MODELS)) + list(ex.map(texture, TEXTURES)):
            tot += b
            if e: print('FAILED', n, e)
    print(len(MODELS), 'models,', len(TEXTURES), 'materials,', tot // 1_000_000, 'MB new')
