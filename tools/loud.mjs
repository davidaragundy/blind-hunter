/** Loud red and orange paint on a prop's colour picture fades to an old brown, as on the flames of the soup pot, which candlelight made pink. node tools/loud.mjs <prop> */
import fs from 'node:fs'; import sharp from 'sharp'; import { io } from './lib/kit.mjs'; import { ktx } from './lib/ktx.mjs'; import { unktx } from './lib/unktx.mjs';
const [name] = process.argv.slice(2), f = `public/assets/props/${name}.glb`, d = await io().read(f);
for (const t of new Set(d.getRoot().listMaterials().map((m) => m.getBaseColorTexture()))) if (t) {
  const { data, info } = await sharp(await unktx(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let n = 0;
  for (let i = 0; i < data.length; i += 3) { const [r, g, b] = data.subarray(i, i + 3), k = Math.min(1, Math.max(0, (r - Math.min(g, b) - 75) / 50)); if (!k) continue; n++; const v = Math.max(r, g); for (const [j, c] of [.40, .25, .17].entries()) data[i + j] += (v * c - data[i + j]) * k; }
  console.log(t.getName(), info.width, 'changed', (n / data.length * 300).toFixed(1), '%'); t.setImage(await ktx(await sharp(data, { raw: info }).png().toBuffer(), { kind: 'color', size: info.width }));
}
await io().write(f, d); console.log(name, fs.statSync(f).size >> 10, 'KB');
