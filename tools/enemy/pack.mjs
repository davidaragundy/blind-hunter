/** The people of the house, from tools/enemy/build.py's folder to what the game loads: node tools/enemy/pack.mjs <folder> [names]. Fewer triangles where nobody looks, small textures, short clips. */
import fs from 'node:fs'; import { io, squeeze } from '../lib/kit.mjs'; import { ktx } from '../lib/ktx.mjs'; import { dedup, prune, resample, simplifyPrimitive, unpartition, weld } from '@gltf-transform/functions'; import { KHRTextureBasisu } from '@gltf-transform/extensions'; import { MeshoptSimplifier } from 'meshoptimizer';
const from = process.argv[2], who = (process.argv[3] ? process.argv.slice(3) : ['dead', 'crawler', 'lindsey', 'arlie']).filter((n) => fs.existsSync(`${from}/${n}.glb`)), to = 'public/assets/people'; fs.mkdirSync(to, { recursive: true }); await MeshoptSimplifier.ready;
const MOST = { Head: 8200, Male_Body: 6500, Shirt: 5200, Shoes: 1300, Eyes: 900, Teeth: 1800, Tongue: 140, Front: 500, Sock_l: 1100, Sock_r: 1100 }, FINE = { arlie: { Head: 14000, Male_Body: 4200, Shirt: 7500 }, lindsey: { Head: 12000 } }, about = {};
for (const n of who) {
  const d = await io().read(`${from}/${n}.glb`), r = d.getRoot(); await d.transform(weld()); let tris = 0;
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { if (MOST[m.getName()]) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: Math.min(1, (n === 'crawler' && m.getName() === 'Male_Body' ? 10000 : FINE[n]?.[m.getName()] ?? MOST[m.getName()]) * 3 / p.getIndices().getCount()), error: .004 }); tris += p.getIndices().getCount() / 3; }
  d.createExtension(KHRTextureBasisu).setRequired(true); const jobs = new Map();
  for (const m of r.listMaterials()) for (const [t, kind] of [[m.getBaseColorTexture(), 'color'], [m.getNormalTexture(), 'normal'], [m.getMetallicRoughnessTexture(), 'data']]) if (t && !jobs.has(t)) jobs.set(t, { kind, size: kind === 'data' ? Math.min(m.getName() === 'Head' ? 1024 : 512, t.getSize()[0]) : t.getSize()[0], fine: kind === 'normal' && m.getName() === 'Head' && t.getSize()[0] < 2048, ...(m.getName() === 'Hair' && { size: 512 }), q: { color: 215, normal: t.getSize()[0] > 1024 ? 255 : 230, data: 160 }[kind] });
  await Promise.all([...jobs].map(async ([t, o]) => t.setImage(await ktx(t.getImage(), o)).setMimeType('image/ktx2')));
  await d.transform(resample({ tolerance: 2e-4 }), dedup(), prune(), unpartition(), ...squeeze()); const b = await io().writeBinary(d); fs.writeFileSync(`${to}/${n}.glb`, b); console.log(n, (b.length / 1024) | 0, 'KB', tris | 0, 'triangles', r.listAnimations().length, 'clips');
}
for (const f of fs.readdirSync(from).filter((f) => f.endsWith('.json'))) about[f.slice(0, -5)] = JSON.parse(fs.readFileSync(`${from}/${f}`));
fs.writeFileSync(`${to}/people.json`, JSON.stringify(about));
