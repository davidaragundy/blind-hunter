/** Works out what can be seen from where, so the game draws nothing else: node tools/see.mjs <place…>. Needs pnpm dev running, and python3 with numpy and embreex. Run it after settle and bake, whenever something in the place moved; without it, or with an old one, the place draws everything. */
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import zlib from 'node:zlib'; import { spawnSync } from 'node:child_process';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const place of process.argv.slice(2)) {
  const tmp = '/tmp/see-' + place, p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGE', e.message)); await p.goto(`http://localhost:5180/?place=${place}&unseen`); await p.waitForFunction(() => window.game?.level?.pieces.length && !window.game.busy && document.querySelector('#go'), null, { timeout: 90000 });
  fs.writeFileSync(tmp + '.bin', ''); await p.exposeFunction('put', (s) => fs.appendFileSync(tmp + '.bin', Buffer.from(s, 'base64')));
  const meta = await p.evaluate(async () => {
    window.manual = true; const { mark } = await import('/src/game/seen.ts'), l = game.level, out = [], doors = new Set(l.data.doors.flatMap((d) => [d.leaf, d.chain])), lift = /Lift|Hoist|Cage|Gate|Leaf|Door|Pane|Curtain|Sheet|Quilt|Cloth|Chain|Rope|Bulb|Board(?!s)|Hole|Blades|Grass|Leaves/, enc = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
    for (const m of l.pieces) {
      m.updateWorldMatrix(true, false); const g = m.geometry, P = g.getAttribute('position'), ix = g.index.array, v = m.position.clone(), p = new Float32Array(ix.length * 3), whole = m.userData.lump ? m.parent : m, n = whole.name || whole.parent.name, mat = m.material, moves = !!(m.userData.thing || m.userData.loose || doors.has(n) || (whole.parent !== l.root && l.items.size && [...l.items.values()].includes(whole.parent))); for (let i = 0; i < ix.length; i++) v.fromBufferAttribute(P, ix[i]).applyMatrix4(m.matrixWorld).toArray(p, i * 3);
      await put(enc(p)); out.push({ n, t: ix.length / 3, moves, both: mat.side === 2 || !!mat.transparent || mat.alphaTest > 0 || moves, blocks: !moves && whole.parent === l.root && !mat.transparent && !(mat.alphaTest > 0) && !lift.test(n) && !m.userData.extra });
    }
    return { mark: mark(l.pieces), pieces: out, walk: l.data.walk, open: l.made === 'open' };
  }); await p.close(); fs.writeFileSync(tmp + '.json', JSON.stringify(meta)); const out = `public/assets/${place}.seen`, r = spawnSync('python3', [new URL('./see.py', import.meta.url).pathname, tmp, out], { stdio: 'inherit' }); if (r.status !== 0) { process.exitCode = 1; continue; }
  const z = zlib.gzipSync(fs.readFileSync(out), { level: 9 }); fs.writeFileSync(out, z); const f = `public/assets/${place}.json`, d = JSON.parse(fs.readFileSync(f)); if (d.seen !== place + '.seen') { const s = fs.readFileSync(f, 'utf8').replace(/^\{/, `{"seen":"${place}.seen",`); JSON.parse(s); fs.writeFileSync(f, s); } console.log(place, (z.length / 1024) | 0, 'KB');
}
await b.close();
