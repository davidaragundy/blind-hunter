/** Arms and shotgun with their four takes (CC BY, see CREDITS.md): public/assets/gun.glb. */
import fs from 'node:fs'; import sharp from 'sharp'; import { io, squeeze } from './lib/kit.mjs'; import { ktx } from './lib/ktx.mjs'; import { prune, dedup, resample } from '@gltf-transform/functions'; import { round } from './lib/round.mjs'; import { KHRTextureBasisu } from '@gltf-transform/extensions';
const T = 'raw/sketchfab/arms/textures/', d = await io().read('raw/gun.glb'), root = d.getRoot(), grey = (f, s) => f ? sharp(typeof f === 'string' ? T + f : f).resize(s, s).greyscale().raw().toBuffer() : null;
const arm = async (s, ao, r, m) => { const [a, b, c] = await Promise.all([grey(ao, s), grey(r, s), grey(m, s)]), o = Buffer.alloc(s * s * 3); for (let i = 0; i < s * s; i++) { o[i * 3] = a ? a[i] : 255; o[i * 3 + 1] = b[i]; o[i * 3 + 2] = c ? c[i] : 0; } return sharp(o, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(); };
const normal = async (f, s, dx) => { const { data } = await sharp(T + f).resize(s, s).removeAlpha().raw().toBuffer({ resolveWithObject: true }); if (dx) for (let i = 1; i < data.length; i += 3) data[i] = 255 - data[i]; return sharp(data, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(); };
/** The arms, regraded: worn brown leather instead of black rubber, and skin that has blood, dirt and hair in it instead of flat orange. Rubbed places are lighter, seams darker. */
const worn = async () => {
  const S = 2048, px = (f) => sharp(T + f).resize(S, S).removeAlpha().raw().toBuffer(), c = await px('armCcolor.png'), r = await grey('armcRoughness.png', S), o = Buffer.alloc(S * S * 3), q = Buffer.alloc(S * S), wide = await sharp(r, { raw: { width: S, height: S, channels: 1 } }).blur(9).greyscale().raw().toBuffer(); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const field = async (n) => sharp(Buffer.from(Array.from({ length: n * n }, () => rnd() * 255 | 0)), { raw: { width: n, height: n, channels: 1 } }).resize(S, S, { kernel: 'cubic' }).greyscale().raw().toBuffer(), [big, mid, fine] = await Promise.all([field(24), field(110), field(700)]);
  for (let i = 0; i < S * S; i++) { const R = c[i * 3], G = c[i * 3 + 1], B = c[i * 3 + 2], l = (R + G + B) / 765, b = big[i] / 255, m = mid[i] / 255, f = fine[i] / 255, skin = Math.min(1, Math.max(0, (R - B * 1.35 - 12) / 30)), hide = r[i] < 165 ? 1 : 0; let k;
    const flesh = [.60, .43, .345].map((x, j) => x * (.62 + l * .55) * (1 - .16 * (1 - m) * [.5, 1, 1.1][j]) * (.93 + .12 * f) * (1 - .3 * Math.max(0, b - .55)));
    if (hide) { const rub = Math.min(1, Math.max(0, (r[i] - wide[i]) / 60 + .3 + (b - .5) * .7)), e = l * 6.5; k = [.125 + .13 * rub, .083 + .085 * rub, .058 + .055 * rub].map((x) => x * (.45 + e * .62) * (.86 + .26 * m)); } else { const e = .8 + .4 * b; k = [R / 255 * 1.22 * e, G / 255 * 1.1 * e, B / 255 * 1.0 * e].map((x) => x * (.92 + .14 * m)); }
    for (let j = 0; j < 3; j++) o[i * 3 + j] = Math.max(0, Math.min(255, 255 * (k[j] * (1 - skin) + flesh[j] * skin))); q[i] = skin > .5 ? 196 + 24 * m : hide ? Math.min(255, r[i] * .9 + 48 + 26 * (b - .5)) : r[i]; }
  const png = (b, n) => sharp(b, { raw: { width: S, height: S, channels: n } }).png().toBuffer(); return [await png(o, 3), await png(q, 1)];
}, [HIDE, ROUGH] = await worn();
const L = { remington: [2048, 'remington_Base_Color.jpg', 'remington_Normal_DirectX.jpg', 1, 'remington_Mixed_AO.jpg', 'remington_Roughness.jpg', 'remington_Metallic.jpg'], '12ge': [512, '12ge_Base_Color.png', '12ge_Normal_DirectX.png', 1, '12ge_Mixed_AO.png', '12ge_Roughness.png', '12ge_Metallic.png'], Mat: [2048, 'armCcolor.png', 'armCNormal.png', 0, null, 'armcRoughness.png', null] };
d.createExtension(KHRTextureBasisu).setRequired(true);
await Promise.all(root.listMaterials().map(async (m) => {
  const k = Object.keys(L).find((k) => m.getName().startsWith(k)), [s, c, n, dx, ao, r, me] = L[k], tex = async (nm, src, o) => d.createTexture(k + nm).setImage(await ktx(src, o)).setMimeType('image/ktx2');
  const [a, b, e] = await Promise.all([tex('_c', k === 'Mat' ? HIDE : T + c, { kind: 'color', size: s, q: 255 }), tex('_n', await normal(n, s, dx), { kind: 'normal', size: s, fine: k !== 'Mat', q: 255 }), tex('_a', await arm(s / 2, ao, k === 'Mat' ? ROUGH : r, me), { kind: 'data', size: s / 2, q: 200 })]);
  m.setBaseColorTexture(a).setNormalTexture(b).setMetallicRoughnessTexture(e).setRoughnessFactor(1).setMetallicFactor(1).setBaseColorFactor([1, 1, 1, 1]); if (ao) m.setOcclusionTexture(e);
}));
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) if (p.getMaterial()?.getName().startsWith('Mat')) round(p, d);
for (const a of root.listAnimations()) a.setName(a.getName().match(/SG_FPS_(\w+?)(_|$)/)[1]);
await d.transform(prune(), dedup(), resample(), ...squeeze()); await io().write('public/assets/gun.glb', d);
console.log('gun', (fs.statSync('public/assets/gun.glb').size / 1024) | 0, 'KB', root.listAnimations().map((a) => a.getName()).join(' '));
