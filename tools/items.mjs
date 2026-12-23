/** Turns what tools/items.js printed into public/assets/items/<id>.webp. */
import fs from 'node:fs'; import sharp from 'sharp';
const out = process.argv[3] ?? 'public/assets/items'; fs.mkdirSync(out, { recursive: true }); let sum = 0;
for (const [, id, d] of fs.readFileSync(process.argv[2], 'utf8').matchAll(/^(\w+) data:image\/png;base64,(\S+)/gm)) sum += (await sharp(Buffer.from(d, 'base64')).resize(512).webp({ quality: 84, alphaQuality: 90 }).toFile(`${out}/${id}.webp`)).size; console.log(sum / 1024 | 0, 'KB');
