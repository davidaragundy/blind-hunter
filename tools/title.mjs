/** Turns what tools/title.js printed into public/assets/title.webp. */
import fs from 'node:fs'; import sharp from 'sharp';
const png = fs.readFileSync(process.argv[2], 'utf8').match(/data:image\/png;base64,(\S+)/)[1]; console.log((await sharp(Buffer.from(png, 'base64')).webp({ quality: 80 }).toFile('public/assets/title.webp')).size, 'bytes');
