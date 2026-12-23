/** Scanned props (Poly Haven, CC0) made light enough for the web: public/assets/props/<file>.glb, and props.json with where each named piece lives and its size.
 *  node tools/props.mjs [name…] */
import fs from 'node:fs'; import { io, squeeze } from './lib/kit.mjs'; import { ktx } from './lib/ktx.mjs'; import { dedup, prune, weld, simplify, flatten, join, transformMesh, clearNodeParent } from '@gltf-transform/functions'; import { KHRTextureBasisu } from '@gltf-transform/extensions'; import { MeshoptSimplifier } from 'meshoptimizer';
const R = 'raw/polyhaven', O = 'public/assets/props'; fs.mkdirSync(O, { recursive: true });
const SETS = /^modular_|^mounted_|^industrial_|^rubber_boots|^vintage_crutches|^gate_latch|^large_iron/; // a box of separate pieces: each keeps its own name
const CAP = { street_rat: 7000, old_bed_frame: 14000, wheelchair_01: 16000, caged_hanging_light: 7000, power_box_01: 6000, cardboard_box_01: 3000, rubber_boots: 3500, large_iron_gate: 14000 };
const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(R), man = fs.existsSync(`${O}/props.json`) ? JSON.parse(fs.readFileSync(`${O}/props.json`)) : {};
await Promise.all(names.map(async (n) => {
  const done = new Set(); const d = await io().read(`${R}/${n}/${n}.gltf`), root = d.getRoot(), set = SETS.test(n);
  for (const a of root.listAnimations()) a.dispose(); for (const s of root.listSkins()) s.dispose();
  for (const k of root.listNodes()) if (/_pvc$|_flame$/.test(k.getName())) k.dispose();
  // joining moves pieces into one mesh, so remember where the named body sat: levels place things by it
  if (!set) await d.transform(flatten(), join({ keepNamed: false }));
  await d.transform(prune(), dedup(), weld());
  for (const m of root.listMeshes()) { const t = m.listPrimitives().reduce((a, p) => a + p.getIndices().getCount() / 3, 0), cap = CAP[n] ?? 8000; if (t > cap) for (const p of m.listPrimitives()) { const { simplifyPrimitive } = await import('@gltf-transform/functions'); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: cap / t, error: .01 }); } }
  const pics = root.listTextures(), use = new Map(); for (const m of root.listMaterials()) { use.set(m.getNormalTexture(), 'normal'); use.set(m.getMetallicRoughnessTexture(), 'data'); use.set(m.getOcclusionTexture(), 'data'); use.set(m.getBaseColorTexture(), 'color'); m.setDoubleSided(false); if (m.getAlphaMode() !== 'BLEND') m.setExtension('KHR_materials_transmission', null); /* the lantern's brass is marked see-through by mistake */ }
  await Promise.all(pics.map(async (t) => { const kind = use.get(t); if (!kind) return; t.setImage(await ktx(t.getImage(), { kind, size: /^(can_|mousetrap|rusted_hack|gate_)/.test(n) ? 512 : 1024 })).setMimeType('image/ktx2'); })); d.createExtension(KHRTextureBasisu).setRequired(true);
  for (const k of root.listNodes()) if (k.getMesh()) {
    if (!set) { transformMesh(k.getMesh(), k.getWorldMatrix()); clearNodeParent(k); k.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]); }
    const name = set ? k.getName() : n, seen = !set && done.has(n), lo = seen ? [...man[n].min] : [1e9, 1e9, 1e9], hi = seen ? [...man[n].max] : [-1e9, -1e9, -1e9]; done.add(name); k.setName(name); for (const p of k.getMesh().listPrimitives()) { const a = p.getAttribute('POSITION'), x = a.getMinNormalized([]), y = a.getMaxNormalized([]); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], x[i]); hi[i] = Math.max(hi[i], y[i]); } }
    if (set) k.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]); man[name] = { file: n, min: lo.map((v) => +v.toFixed(4)), max: hi.map((v) => +v.toFixed(4)) };
  }
  await d.transform(prune(), ...squeeze()); await io().write(`${O}/${n}.glb`, d); console.log(n, (fs.statSync(`${O}/${n}.glb`).size / 1024) | 0, 'KB', root.listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + p.getIndices().getCount() / 3, 0), 0) | 0);
}));
fs.writeFileSync(`${O}/props.json`, JSON.stringify(Object.fromEntries(Object.entries(man).sort()), null, 0).replace(/},/g, '},\n'));
