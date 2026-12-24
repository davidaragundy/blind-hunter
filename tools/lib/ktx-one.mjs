// Encodes one picture to KTX2: node ktx-one.mjs <in> <out> <json options>
import sharp from 'sharp'; import fs from 'node:fs'; import { encodeToKTX2 } from 'ktx2-encoder';
const [, , src, out, o] = process.argv, opt = JSON.parse(o), size = opt.size ?? 1024;
const imageDecoder = async (b) => {
  const im = sharp(Buffer.from(b)), m = await im.metadata(), s = Math.min(size, m.width, m.height) & ~3; // a browser refuses a side that four does not divide
  let p = im.resize(s, s, { kernel: 'lanczos3', fit: 'fill' }); if (opt.brightness) p = p.linear(opt.brightness, 0);
  const { data, info } = await p.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const srgb = opt.kind === 'color', normal = opt.kind === 'normal';
const r = await encodeToKTX2(new Uint8Array(fs.readFileSync(src)), {
  imageDecoder, generateMipmap: true, isKTX2File: true, isPerceptual: srgb, isSetKTX2SRGBTransferFunc: srgb, isNormalMap: normal,
  ...(opt.fine ? { isUASTC: true, needSupercompression: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 1.5 } : { isUASTC: false, qualityLevel: opt.q ?? (normal ? 230 : 170), compressionLevel: 2 }),
});
fs.writeFileSync(out, r);
