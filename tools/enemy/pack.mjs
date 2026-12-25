/** The people of the house, from tools/enemy/build.py's folder to what the game loads: node tools/enemy/pack.mjs <folder> [names]. Fewer triangles where nobody looks, small textures, short clips. */
import fs from 'node:fs'; import { io, squeeze } from '../lib/kit.mjs'; import { ktx } from '../lib/ktx.mjs'; import { dedup, prune, resample, unpartition, weld } from '@gltf-transform/functions'; import { KHRTextureBasisu } from '@gltf-transform/extensions'; import { MeshoptSimplifier } from 'meshoptimizer';
const from = process.argv[2], who = (process.argv[3] ? process.argv.slice(3) : ['randy', 'ricky', 'cody', 'lindsey', 'arlie', 'dustin', 'kayla', 'jeremy', 'bragg', 'drema', 'arm', 'eric']).filter((n) => fs.existsSync(`${from}/${n}.glb`)), to = 'public/assets/people'; fs.mkdirSync(to, { recursive: true }); await MeshoptSimplifier.ready;
const MOST = { Head: 10500, Hands: 7000, Male_Body: 4500, Shirt: 6500, Pants: 3000, Buttons: 640, Shoes: 1900, Hair: 6200, Beard: 3000, Eyes: 900, Teeth: 1800, Tongue: 140, Front: 500, Sock_l: 900, Sock_r: 900, Skin: 24000, Sleeve: 4200, Cuff: 5200, Clothes: 11000, Boots: 3600 }, FINE = { arlie: { Head: 11500, Male_Body: 2400, Shirt: 7600, Pants: 2200, Buttons: 420, Beard: 5000 }, lindsey: { Head: 11000, Male_Body: 5500, Shirt: 7500 }, cody: { Male_Body: 5000, Shoes: 1300, Shirt: 5000, Pants: 2800 }, dustin: { Head: 12000, Male_Body: 8500, Shirt: 9000 }, randy: { Head: 11500, Shirt: 6200, Pants: 3000 }, ricky: { Head: 12000, Male_Body: 5000, Shirt: 6400, Pants: 3000 }, jeremy: { Head: 12000, Male_Body: 6500, Shirt: 9000 }, bragg: { Shirt: 7500 }, drema: { Head: 11000 }, kayla: { Head: 11000, Male_Body: 3000, Hands: 5000, Shirt: 5000, Pants: 2800, Shoes: 1300 } }, about = {};
/** Fewer triangles, minding how the picture and the light run over them, so a pattern doesn't smear. */
const fewer = (p, most, error) => {
  const ix = new Uint32Array(p.getIndices().getArray()), P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), n = P.getCount(), a = new Float32Array(n * 5), v = []; if (ix.length <= most * 3) return;
  for (let i = 0; i < n; i++) { a.set(N.getElement(i, v), i * 5); a.set(U.getElement(i, v).slice(0, 2), i * 5 + 3); }
  const [r] = MeshoptSimplifier.simplifyWithAttributes(ix, new Float32Array(P.getArray()), 3, a, 5, [.25, .25, .25, 1, 1], null, Math.floor(most) * 3, error * 4, []); p.setIndices(p.getIndices().clone().setArray(r));
};
/** Fewer single hairs, each whole: the ones left out are spread evenly over the rest. */
const thin = (p, most) => {
  const ix = p.getIndices(), a = ix.getArray(), up = new Int32Array(p.getAttribute('POSITION').getCount()).map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; if (a.length <= most * 3) return;
  for (let i = 0; i < a.length; i += 3) { up[top(a[i])] = top(a[i + 1]); up[top(a[i + 1])] = top(a[i + 2]); }
  const no = new Map(), share = most * 3 / a.length, out = []; for (let i = 0; i < a.length; i += 3) { const t = top(a[i]); if (!no.has(t)) no.set(t, no.size); const k = no.get(t); if (Math.floor((k + 1) * share) > Math.floor(k * share)) out.push(a[i], a[i + 1], a[i + 2]); }
  ix.setArray(new a.constructor(out));
};
for (const n of who) {
  const d = await io().read(`${from}/${n}.glb`), r = d.getRoot(); await d.transform(weld()); let tris = 0;
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { if (m.getName() === 'Beard') thin(p, FINE[n]?.Beard ?? MOST.Beard); else if (MOST[m.getName()]) fewer(p, FINE[n]?.[m.getName()] ?? MOST[m.getName()], { Teeth: .015, Hair: .012 }[m.getName()] ?? .006); tris += p.getIndices().getCount() / 3; }
  d.createExtension(KHRTextureBasisu).setRequired(true); const jobs = new Map();
  for (const m of r.listMaterials()) for (const [t, kind] of [[m.getBaseColorTexture(), 'color'], [m.getNormalTexture(), 'normal'], [m.getMetallicRoughnessTexture(), 'data']]) if (t && !jobs.has(t)) jobs.set(t, { kind, size: kind === 'data' ? Math.min(m.getName() === 'Head' ? 1024 : 512, t.getSize()[0]) : t.getSize()[0], fine: kind === 'normal' && m.getName() === 'Head' && t.getSize()[0] < 2048, ...(m.getName() === 'Hair' && { size: 512 }), q: { color: 215, normal: t.getSize()[0] > 1024 ? 255 : 230, data: 160 }[kind] });
  await Promise.all([...jobs].map(async ([t, o]) => t.setImage(await ktx(t.getImage(), o)).setMimeType('image/ktx2')));
  await d.transform(resample({ tolerance: 2e-4 }), dedup(), prune(), unpartition(), ...squeeze()); const b = await io().writeBinary(d); fs.writeFileSync(`${to}/${n}.glb`, b); console.log(n, (b.length / 1024) | 0, 'KB', tris | 0, 'triangles', r.listAnimations().length, 'clips');
}
for (const f of fs.readdirSync(from).filter((f) => f.endsWith('.json'))) about[f.slice(0, -5)] = JSON.parse(fs.readFileSync(`${from}/${f}`));
const kept = `${to}/people.json`; if (Object.keys(about).length) fs.writeFileSync(kept, JSON.stringify({ ...(fs.existsSync(kept) && JSON.parse(fs.readFileSync(kept))), ...about }));
