"""A small glTF writer: skinned meshes, their textures, one skeleton and its clips."""
import io, json, struct
import numpy as np
from PIL import Image


class Glb:
    def __init__(self): self.bin = bytearray(); self.j = dict(asset={'version': '2.0', 'generator': 'blind-hunter'}, scene=0, scenes=[{'nodes': []}], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[], textures=[], images=[], samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], skins=[], animations=[])

    def view(self, b, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(b)}; v.update({'target': target} if target else {}); self.bin += b; self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1

    def acc(self, a, kind, target=None, bounds=False):
        a = np.ascontiguousarray(a); t = {'float32': 5126, 'uint16': 5123, 'uint32': 5125, 'uint8': 5121}[a.dtype.name]; d = {'bufferView': self.view(a.tobytes(), target), 'componentType': t, 'count': len(a), 'type': kind}
        if bounds: d['min'] = np.atleast_1d(a.min(0)).tolist(); d['max'] = np.atleast_1d(a.max(0)).tolist()
        self.j['accessors'].append(d); return len(self.j['accessors']) - 1

    def texture(self, im):
        b = io.BytesIO(); Image.fromarray(im).save(b, 'PNG', compress_level=1); self.j['images'].append({'bufferView': self.view(b.getvalue()), 'mimeType': 'image/png'}); self.j['textures'].append({'source': len(self.j['images']) - 1, 'sampler': 0}); return {'index': len(self.j['textures']) - 1}

    def material(self, name, color, normal=None, orm=None, **more):
        m = {'name': name, 'pbrMetallicRoughness': {'baseColorTexture': self.texture(color), 'metallicFactor': 0 if orm is None else 1, 'roughnessFactor': 1}}
        if normal is not None: m['normalTexture'] = self.texture(normal)
        if orm is not None: t = self.texture(orm); m['pbrMetallicRoughness']['metallicRoughnessTexture'] = t; m['occlusionTexture'] = t
        m.update(more); self.j['materials'].append(m); return len(self.j['materials']) - 1

    def skeleton(self, names, parents, local_q, local_p, world):
        """world: rest matrices, joints by 4 by 4."""
        base = len(self.j['nodes']); self.joint = {n: base + i for i, n in enumerate(names)}
        for i, n in enumerate(names): self.j['nodes'].append({'name': n, 'rotation': local_q[i].tolist(), 'translation': local_p[i].tolist()})
        for i, p in enumerate(parents):
            if p >= 0: self.j['nodes'][base + p].setdefault('children', []).append(base + i)
        self.j['scenes'][0]['nodes'].append(base); inv = np.linalg.inv(world).transpose(0, 2, 1).astype(np.float32); self.j['skins'].append({'joints': [base + i for i in range(len(names))], 'skeleton': base, 'inverseBindMatrices': self.acc(inv.reshape(-1, 16), 'MAT4')})

    def mesh(self, name, material, pos, nor, uv, w, tri, moods={}):
        """w: points by joints; the four heaviest stay. moods: name -> how far each point and its normal move when it is fully on."""
        i = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, i, 1); v = v / v.sum(1, keepdims=True); i = np.where(v > 0, i, 0); F = np.float32
        at = {'POSITION': self.acc(pos.astype(F), 'VEC3', 34962, True), 'NORMAL': self.acc(nor.astype(F), 'VEC3', 34962), 'TEXCOORD_0': self.acc(uv.astype(F), 'VEC2', 34962), 'JOINTS_0': self.acc(i.astype(np.uint8), 'VEC4', 34962), 'WEIGHTS_0': self.acc(v.astype(F), 'VEC4', 34962)}
        m = {'name': name, 'primitives': [{'attributes': at, 'indices': self.acc(tri.reshape(-1).astype(np.uint32), 'SCALAR', 34963), 'material': material}]}
        if moods: m['primitives'][0]['targets'] = [{'POSITION': self.acc(d.astype(F), 'VEC3', 34962, True), 'NORMAL': self.acc((nor * 0 if n is None else n).astype(F), 'VEC3', 34962)} for d, n in moods.values()]; m['extras'] = {'targetNames': list(moods)}; m['weights'] = [0] * len(moods)
        self.j['meshes'].append(m); self.j['nodes'].append({'name': name, 'mesh': len(self.j['meshes']) - 1, 'skin': 0}); self.j['scenes'][0]['nodes'].append(len(self.j['nodes']) - 1)

    def clip(self, name, times, turns, moves):
        """turns: {bone: frames by 4}, moves: {bone: frames by 3}."""
        t = self.acc(times.astype(np.float32), 'SCALAR', bounds=True); a = {'name': name, 'samplers': [], 'channels': []}
        for path, kind, d in (('rotation', 'VEC4', turns), ('translation', 'VEC3', moves)):
            for n, v in d.items(): a['samplers'].append({'input': t, 'output': self.acc(v.astype(np.float32), kind), 'interpolation': 'LINEAR'}); a['channels'].append({'sampler': len(a['samplers']) - 1, 'target': {'node': self.joint[n], 'path': path}})
        self.j['animations'].append(a)

    def save(self, file):
        for k in [k for k, v in self.j.items() if v == []]: del self.j[k]
        self.j['buffers'] = [{'byteLength': len(self.bin)}]; j = json.dumps(self.j).encode(); j += b' ' * (-len(j) % 4); self.bin += b'\0' * (-len(self.bin) % 4)
        open(file, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(self.bin)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(self.bin), b'BIN\0') + self.bin)
