/** Turns what tools/items.js printed into public/assets/items/<id>.webp: the same thing on black and on white, and whatever differs is see-through. */
import fs from 'node:fs'; import sharp from 'sharp';
const out = process.argv[3] ?? 'public/assets/items', shots = {}; fs.mkdirSync(out, { recursive: true }); let sum = 0;
for (const [, id, k, d] of fs.readFileSync(process.argv[2], 'utf8').matchAll(/^(\w+)~(\d) data:image\/png;base64,(\S+)/gm)) (shots[id] ??= [])[k] = await sharp(Buffer.from(d, 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
for (const [id, [b, w]] of Object.entries(shots)) {
  const n = b.info.width * b.info.height, p = Buffer.alloc(n * 4); for (let i = 0; i < n; i++) { const a = 255 - (w.data[i * 3] + w.data[i * 3 + 1] + w.data[i * 3 + 2] - b.data[i * 3] - b.data[i * 3 + 1] - b.data[i * 3 + 2]) / 3; if (a < 4) continue; for (let c = 0; c < 3; c++) p[i * 4 + c] = Math.min(255, b.data[i * 3 + c] * 255 / a); p[i * 4 + 3] = a; }
  sum += (await sharp(p, { raw: { width: b.info.width, height: b.info.height, channels: 4 } }).resize(512).webp({ quality: 84, alphaQuality: 90 }).toFile(`${out}/${id}.webp`)).size;
} console.log(sum / 1024 | 0, 'KB');
