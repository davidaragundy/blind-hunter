/** Takes to MP3: public/assets/sounds/<name>_NN.mp3 and sounds.json, which says how long each really is and where its first sound starts, so nothing plays late. */
import fs from 'node:fs'; import { Mp3Encoder } from '@breezystack/lamejs';
const I = 'raw/sounds_timed', O = 'public/assets/sounds'; fs.mkdirSync(O, { recursive: true }); let sum = 0;
/** Real recordings that live only as MP3s here: never rebuilt from raw. */ const KEEP = ['casing', 'swing', 'splash', 'lock', 'chime', 'clank'], old = fs.existsSync(`${O}/sounds.json`) ? JSON.parse(fs.readFileSync(`${O}/sounds.json`)) : {}, out = Object.fromEntries(KEEP.filter((k) => old[k]).map((k) => [k, old[k]]));
for (const f of fs.readdirSync(I).filter((f) => f.endsWith('.wav') && !KEEP.includes(f.replace(/_\d+\.wav$/, ''))).sort()) {
  const b = fs.readFileSync(`${I}/${f}`); let p = 12, rate, ch, bits, data; while (p < b.length - 8) { const id = b.toString('ascii', p, p + 4), n = b.readUInt32LE(p + 4); if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); } if (id === 'data') data = b.subarray(p + 8, p + 8 + n); p += 8 + n + (n & 1); }
  if (bits !== 16) throw new Error(`${f} is ${bits} bit`); const n = data.length / 2 / ch | 0, m = new Int16Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += data.readInt16LE((i * ch + c) * 2); m[i] = s / ch; }
  let peak = 0; for (const v of m) peak = Math.max(peak, Math.abs(v)); let first = 0; while (first < n && Math.abs(m[first]) < peak * .05) first++;
  const long = n / rate > 5, e = new Mp3Encoder(1, rate, long ? 96 : 128), q = []; for (let i = 0; i < n; i += 1152) q.push(Buffer.from(e.encodeBuffer(m.subarray(i, i + 1152)))); q.push(Buffer.from(e.flush())); const r = Buffer.concat(q); fs.writeFileSync(`${O}/${f.replace('.wav', '.mp3')}`, r); sum += r.length;
  const [, name] = f.match(/^(.+)_\d+\.wav$/); (out[name] ??= []).push({ f: f.replace('.wav', ''), len: +(n / rate).toFixed(4), first: +(first / rate).toFixed(4) });
}
fs.writeFileSync(`${O}/sounds.json`, JSON.stringify(out).replace(/\],/g, '],\n')); console.log('sounds', Object.keys(out).length, (sum / 1024) | 0, 'KB');
