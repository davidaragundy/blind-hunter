/** Poly Haven's dining table wears one picture for everything, and under the top it is only a smear of cloth. This gives the wood and the cloth scanned surfaces in their true size: node tools/table.mjs [gingham]. Bake every place that has the table afterwards. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import sharp from 'sharp'; import { dequantize, prune, unpartition } from '@gltf-transform/functions'; import { io, squeeze, SIZE } from './lib/kit.mjs'; import { ktx } from './lib/ktx.mjs';
const F = 'public/assets/props/dining_table.glb', WOOD = 'wood_cabinet_worn_long', CLOTH = 'gingham_red';
if (process.argv.includes('gingham')) { /* Gingham Check (Poly Haven, CC0), green there: here an old red one, washed often */
  const S = 'raw/materials/gingham_check/gingham_check_', { data, info } = await sharp(S + 'Diffuse.jpg').resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += info.channels) { const v = Math.min(1, Math.max(0, (data[i] - 26) / 212)), w = v ** 1.15; data[i] = 104 + (205 - 104) * w; data[i + 1] = 34 + (188 - 34) * w; data[i + 2] = 30 + (156 - 30) * w; }
  const c = await sharp(data, { raw: info }).jpeg({ quality: 96 }).toBuffer(); for (const [k, src, kind, size] of [['c', c, 'color', 1024], ['n', S + 'nor_dx.jpg', 'normal', 512], ['a', S + 'arm.jpg', 'data', 512]]) { const b = await ktx(src, { kind, size, fine: k === 'n' }); fs.writeFileSync(`public/assets/surfaces/${CLOTH}_${k}.ktx2`, b); console.log(CLOTH, k, (b.length / 1024) | 0, 'KB'); }
}
const d = await io().read(F), root = d.getRoot(); if (root.listMaterials().some((m) => m.getName().includes('@'))) { console.log('dressed already'); process.exit(); }
await d.transform(dequantize()); const acc = (type, a) => d.createAccessor().setType(type).setArray(a).setBuffer(root.listBuffers()[0]);
for (const n of root.listNodes()) {
  if (!n.getMesh()) continue; const cloth = /cloth/.test(n.getName()), s = n.getWorldScale(), size = SIZE[cloth ? CLOTH : WOOD], mat = d.createMaterial(cloth ? CLOTH + '@.8,.75,.66' : WOOD + '@1.05,.8,.62');
  for (const p of n.getMesh().listPrimitives()) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), tex = p.getAttribute('TEXCOORD_0'), I = [...p.getIndices().getArray()], P = [...Array(pos.getCount())].map((_, i) => pos.getElement(i, []).map((v, k) => v * s[k]));
    let from = [], UV = [], idx = [];
    if (cloth) { const f = path.join(os.tmpdir(), `cloth${process.pid}.json`); fs.writeFileSync(f, JSON.stringify({ P, UV: P.map((_, i) => tex.getElement(i, [])), I })); console.log(execFileSync('python3.13', ['tools/tablecloth.py', f]).toString().match(/piece.*/g).join('\n')); const r = JSON.parse(fs.readFileSync(f)); fs.rmSync(f); from = r.from; UV = r.UV.map((v) => v.map((x) => x / size)); idx = r.I; }
    else for (let t = 0; t < I.length; t += 3) { /* every face from its own side, the grain along the board: legs upwards, everything else along the table */
      const T = [0, 1, 2].map((k) => P[I[t + k]]), e = (k) => T[k].map((v, i) => v - T[0][i]), [a, b] = [e(1), e(2)], N = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map(Math.abs), leg = Math.min(...T.map((v) => v[1])) + n.getWorldTranslation()[1] < .3, x = N.indexOf(Math.max(...N));
      const at = (v) => leg ? [x === 0 ? v[2] : v[0], v[1]] : x === 1 ? [v[2], v[0]] : x === 2 ? [v[1], v[0]] : [v[1], v[2]], c = leg ? [Math.sign(T[0][0]) * .31 + Math.sign(T[0][2]) * .23 + x * .17, .5] : [x * .37, x * .29];
      for (let k = 0; k < 3; k++) { idx.push(from.length); from.push(I[t + k]); UV.push(at(T[k]).map((v, i) => (v + c[i]) / size)); }
    }
    const take = (a) => new Float32Array(from.flatMap((i) => a.getElement(i, [])));
    p.setAttribute('POSITION', acc('VEC3', take(pos))).setAttribute('NORMAL', acc('VEC3', take(nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(UV.flat()))).setIndices(acc('SCALAR', new Uint16Array(idx))).setMaterial(mat);
  }
}
await d.transform(prune({ keepAttributes: true }), unpartition(), ...squeeze()); await io().write(F, d); console.log((fs.statSync(F).size / 1024) | 0, 'KB');
