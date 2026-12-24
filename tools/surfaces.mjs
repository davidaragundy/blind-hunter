/** Wall, floor and wood scans: public/assets/surfaces/<name>_{c,n,a}.ktx2, plus the grime map every surface shares. */
import fs from 'node:fs'; import sharp from 'sharp'; import { ktx } from './lib/ktx.mjs';
const R = 'raw/materials', O = 'public/assets/surfaces'; fs.mkdirSync(O, { recursive: true });
const only = process.argv.slice(2);
await Promise.all(fs.readdirSync(R).filter((n) => !only.length || only.includes(n)).flatMap((n) => [['c', 'Diffuse', 'color'], ['n', 'nor_dx', 'normal'], ['a', 'arm', 'data']].map(async ([k, f, kind]) => {
  const b = await ktx(`${R}/${n}/${n}_${f}.jpg`, { kind, size: n === 'brown_leather' ? 512 : 1024, fine: kind === 'normal' }); fs.writeFileSync(`${O}/${n}_${k}.ktx2`, b); console.log(n, k, (b.length / 1024) | 0, 'KB');
})));
if (fs.existsSync(`${R}/concrete_floor_damaged_01`)) await sharp(`${R}/concrete_floor_damaged_01/concrete_floor_damaged_01_Displacement.jpg`).resize(512).greyscale().jpeg({ quality: 82 }).toFile(`${O}/grime.jpg`);
