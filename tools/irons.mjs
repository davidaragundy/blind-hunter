/** Packs his lug wrench and the bolt cutters, which tools/irons.py made ready, into public/assets. */
import fs from 'node:fs'; import sharp from 'sharp'; import { io, squeeze } from './lib/kit.mjs'; import { ktx } from './lib/ktx.mjs'; import { prune, dedup, weld, simplify } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'; import { KHRTextureBasisu } from '@gltf-transform/extensions';
const count = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0); await MeshoptSimplifier.ready;
for (const [name, most] of [['wrench', 1500], ['cutters', 4500], ['razor', 2000]]) {
  const d = await io().read(`raw/irons/${name}.glb`), root = d.getRoot(); d.createExtension(KHRTextureBasisu).setRequired(true); await d.transform(prune(), dedup(), weld()); if (count(d) > most) await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: most / count(d), error: .004 }));
  const use = new Map(); for (const m of root.listMaterials()) { m.setDoubleSided(false).setAlphaMode('OPAQUE'); for (const [t, kind] of [[m.getNormalTexture(), 'normal'], [m.getMetallicRoughnessTexture(), 'data'], [m.getBaseColorTexture(), 'color']]) if (t) use.set(t, kind); }
  for (const [t, kind] of use) t.setImage(await ktx(await sharp(t.getImage()).removeAlpha().resize(512, 512).png().toBuffer(), { kind, fine: kind === 'normal' })).setMimeType('image/ktx2');
  await d.transform(prune(), ...squeeze()); await io().write(`public/assets/${name}.glb`, d); console.log(name, fs.statSync(`public/assets/${name}.glb`).size / 1024 | 0, 'KB', count(d), 'triangles', root.listNodes().map((n) => n.getName()).join(' '));
}
