/** The dead man (Fab, Standard License: fine inside the game, never on its own). Written scrambled and kept out of git, because the repository is public. */
import fs from 'node:fs'; import { io, squeeze } from './lib/kit.mjs'; import { ktx } from './lib/ktx.mjs'; import { mergeDocuments, prune, dedup, resample, unpartition } from '@gltf-transform/functions'; import { KHRTextureBasisu } from '@gltf-transform/extensions';
const M = 'raw/unreal/mesh/SKM_ZombieM_Male_', X = 'raw/unreal/tex/', d = await io().read(M + 'WholeBody.glb'), root = d.getRoot();
const body = root.listNodes().find((n) => n.getMesh()), skin = body.getSkin(), J = new Map(root.listNodes().map((n) => [n.getName(), n])), order = skin.listJoints().map((j) => j.getName()).join();
for (const f of ['Trousers', 'Shirt_Open']) {
  const e = await io().read(M + f + '.glb'), had = new Set([...root.listNodes(), ...root.listScenes()]); mergeDocuments(d, e); const n = root.listNodes().find((k) => !had.has(k) && k.getMesh());
  if (n.getSkin().listJoints().map((j) => j.getName()).join() !== order) throw new Error(f + ' has other bones'); for (const c of n.listChildren()) n.removeChild(c); n.setSkin(skin).setName(f); body.getParentNode() ? body.getParentNode().addChild(n) : root.listScenes()[0].addChild(n); for (const s of root.listScenes()) if (!had.has(s)) s.dispose();
}
const clips = 'Idle_A Walk_A Walk_B Walk_C Run_A Attack_A Attack_B Attack_C Attack_D Taking_Damage_A Taking_Damage_D Taking_Damage_E Belly_Crawling_A Belly_Crawling_B Laying_Idle_A Burst_A'.split(' ');
for (const c of clips) {
  const had = new Set(root.listAnimations()), old = new Set(root.listScenes()); mergeDocuments(d, await io().read(`raw/unreal/anim/anim_${c}.glb`)); for (const s of root.listScenes()) if (!old.has(s)) s.dispose();
  for (const a of root.listAnimations()) if (!had.has(a)) { a.setName(c); for (const ch of a.listChannels()) { const n = ch.getTargetNode()?.getName(), p = ch.getTargetPath(), to = J.get(n); if (!to || p === 'scale' || /^ik_|interaction|center_of_mass/.test(n) || (p === 'translation' && n !== 'pelvis' && n !== 'root')) { ch.getSampler()?.dispose(); ch.dispose(); } else ch.setTargetNode(to); } }
}
const keep = new Set(); const mark = (n) => { keep.add(n); n.listChildren().forEach(mark); }; root.listScenes()[0].listChildren().forEach(mark); for (const n of root.listNodes()) if (!keep.has(n)) n.dispose();
const L = { Head: ['T_ZombieMan_Head_MAT', '_V2', '_V2', '_V2'], Male_Body: ['T_ZombieMan_Head_MAT', '_V7_1', '_V7_3', '_V7_2'], LowerBody: ['T_ZombieMan_LowerBody_MAT', '_V7', '_V7', '_V7'], Shirt: ['T_ZombieMan_Shirt_MAT', '_V7', '_V7', '_V7'], Eyes: ['T_Zombie_Eyes_MAT', '_V5', '_V1', '_V1'] }, memo = {};
d.createExtension(KHRTextureBasisu).setRequired(true); const { default: sharp } = await import('sharp');
const gl = async (f) => { const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }); for (let i = 1; i < data.length; i += 3) data[i] = 255 - data[i]; return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer(); };
await Promise.all(root.listMaterials().map(async (m) => {
  const k = Object.keys(L).find((k) => m.getName().includes(k)), [b, c, n, a] = L[k], s = k === 'Eyes' ? 256 : 1024; if (!k) throw new Error(m.getName());
  const t = await (memo[k] ??= Promise.all([ktx(`${X}${b}_BC${c}.png`, { kind: 'color', size: s, q: 220 }), gl(`${X}${b}_N${n}.png`).then((p) => ktx(p, { kind: 'normal', size: s, fine: true })), ktx(`${X}${b}_AO_R_M${a}.png`, { kind: 'data', size: s, q: 180 })]).then((r) => r.map((im, i) => d.createTexture(k + i).setImage(im).setMimeType('image/ktx2'))));
  m.setName(k).setBaseColorTexture(t[0]).setNormalTexture(t[1]).setMetallicRoughnessTexture(t[2]).setOcclusionTexture(t[2]).setRoughnessFactor(1).setMetallicFactor(1);
}));
// four bones a point is all the browser reads
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const W = p.getAttribute('WEIGHTS_0'); p.setAttribute('JOINTS_1', null).setAttribute('WEIGHTS_1', null).setAttribute('TANGENT', null); for (let i = 0; i < W.getCount(); i++) { const w = W.getElement(i, []), s = w[0] + w[1] + w[2] + w[3] || 1; W.setElement(i, w.map((v) => v / s)); } }
await d.transform(prune(), dedup(), resample(), unpartition(), ...squeeze()); const b = Buffer.from(await io().writeBinary(d)); let k = 0x5f3759df; for (let i = 0; i < b.length; i++) { k = (Math.imul(k, 1664525) + 1013904223) | 0; b[i] ^= k >>> 24; }
fs.writeFileSync('public/assets/enemy.bin', b); console.log('enemy', (b.length / 1024) | 0, 'KB', root.listAnimations().length, 'clips', root.listNodes().length, 'nodes');
