/** Lets every loose thing in a place come to rest, and writes down where: node tools/settle.mjs <place>... Needs pnpm dev running. Run it after a place's level script. It also finds small things that stand on something and makes them loose, so they can be knocked off. It names what would fall, which a person should look at. */
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const place of process.argv.slice(2)) {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log(place, 'PAGE', e.message)); await p.goto(`http://localhost:5180/?place=${place}&unlit`); await p.waitForFunction(() => window.game?.level?.still.length && !window.game.busy && document.querySelector('#go'), null, { timeout: 90000 });
  const { fell, rest } = await p.evaluate(() => { window.manual = true; return game.level.loosen(); }), f = `public/assets/${place}.json`, d = JSON.parse(fs.readFileSync(f)); await p.close();
  for (const [i, at, q, kilos, sound] of rest) { const o = d.props[i]; o.p = at; o.q = q; o.kilos = kilos; o.sound = sound; delete o.ghost; } fs.writeFileSync(f, JSON.stringify(d).replace(/},{"(n|id)"/g, '},\n{"$1"')); console.log(place + ':', rest.length, 'loose things at rest'); for (const n of fell) console.log('  would not stay:', n);
} await b.close();
