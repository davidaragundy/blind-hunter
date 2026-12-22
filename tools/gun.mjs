/** Arms and shotgun with their four takes (CC BY, see CREDITS.md): public/assets/gun.glb. */
import fs from 'node:fs'; import sharp from 'sharp'; import { io, squeeze } from './lib/kit.mjs'; import { ktx } from './lib/ktx.mjs'; import { prune, dedup, resample } from '@gltf-transform/functions'; import { KHRTextureBasisu } from '@gltf-transform/extensions';
const T = 'raw/sketchfab/arms/textures/', d = await io().read('raw/gun.glb'), root = d.getRoot(), grey = (f, s) => f ? sharp(T + f).resize(s, s).greyscale().raw().toBuffer() : null;
const arm = async (s, ao, r, m) => { const [a, b, c] = await Promise.all([grey(ao, s), grey(r, s), grey(m, s)]), o = Buffer.alloc(s * s * 3); for (let i = 0; i < s * s; i++) { o[i * 3] = a ? a[i] : 255; o[i * 3 + 1] = b[i]; o[i * 3 + 2] = c ? c[i] : 0; } return sharp(o, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(); };
const normal = async (f, s, dx) => { const { data } = await sharp(T + f).resize(s, s).removeAlpha().raw().toBuffer({ resolveWithObject: true }); if (dx) for (let i = 1; i < data.length; i += 3) data[i] = 255 - data[i]; return sharp(data, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(); };
const L = { remington: [2048, 'remington_Base_Color.jpg', 'remington_Normal_DirectX.jpg', 1, 'remington_Mixed_AO.jpg', 'remington_Roughness.jpg', 'remington_Metallic.jpg'], '12ge': [512, '12ge_Base_Color.png', '12ge_Normal_DirectX.png', 1, '12ge_Mixed_AO.png', '12ge_Roughness.png', '12ge_Metallic.png'], Mat: [2048, 'armCcolor.png', 'armCNormal.png', 0, null, 'armcRoughness.png', null] };
d.createExtension(KHRTextureBasisu).setRequired(true);
await Promise.all(root.listMaterials().map(async (m) => {
  const k = Object.keys(L).find((k) => m.getName().startsWith(k)), [s, c, n, dx, ao, r, me] = L[k], tex = async (nm, src, o) => d.createTexture(k + nm).setImage(await ktx(src, o)).setMimeType('image/ktx2');
  const [a, b, e] = await Promise.all([tex('_c', T + c, { kind: 'color', size: s, q: 220 }), tex('_n', await normal(n, s, dx), { kind: 'normal', size: s, fine: k !== 'Mat', q: 255 }), tex('_a', await arm(s / 2, ao, r, me), { kind: 'data', size: s / 2, q: 200 })]);
  m.setBaseColorTexture(a).setNormalTexture(b).setMetallicRoughnessTexture(e).setRoughnessFactor(1).setMetallicFactor(1).setBaseColorFactor(k === 'Mat' ? [.42, .39, .35, 1] : [1, 1, 1, 1]); if (ao) m.setOcclusionTexture(e);
}));
for (const a of root.listAnimations()) a.setName(a.getName().match(/SG_FPS_(\w+?)(_|$)/)[1]);
await d.transform(prune(), dedup(), resample(), ...squeeze()); await io().write('public/assets/gun.glb', d);
console.log('gun', (fs.statSync('public/assets/gun.glb').size / 1024) | 0, 'KB', root.listAnimations().map((a) => a.getName()).join(' '));
