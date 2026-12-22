/** KTX2 pictures stay compressed in the graphics card, which is what lets a phone hold a whole room. Results are cached by content. */
import { execFile } from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const CACHE = 'node_modules/.cache/ktx', ONE = new URL('./ktx-one.mjs', import.meta.url).pathname, MAX = Math.max(2, Math.min(6, os.cpus().length - 4));
fs.mkdirSync(CACHE, { recursive: true }); let busy = 0; const line = [];
const slot = () => busy < MAX ? (busy++, Promise.resolve()) : new Promise((r) => line.push(r)), free = () => { const n = line.shift(); n ? n() : busy--; };
/** kind: color | normal | data. fine: sharper and heavier, for what is held close to the eye. */
export async function ktx(src, opt) {
  const buf = typeof src === 'string' ? fs.readFileSync(src) : Buffer.from(src), key = crypto.createHash('sha1').update(buf).update(JSON.stringify(opt)).digest('hex'), out = path.join(CACHE, key + '.ktx2');
  if (!fs.existsSync(out)) {
    await slot();
    try { let f = src; if (typeof src !== 'string') { f = path.join(CACHE, key + '.src'); fs.writeFileSync(f, buf); }
      await new Promise((ok, no) => execFile(process.execPath, [ONE, f, out + '.tmp', JSON.stringify(opt)], { maxBuffer: 1e8 }, (e, a, b) => e ? no(new Error(`${f}: ${b || e}`)) : ok())); fs.renameSync(out + '.tmp', out); if (f !== src) fs.unlinkSync(f);
    } finally { free(); }
  }
  return new Uint8Array(fs.readFileSync(out));
}
