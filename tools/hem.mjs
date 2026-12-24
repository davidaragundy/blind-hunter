/** Lets the tablecloth of Poly Haven's dining table down to a hand above the floor, so that somebody can lie under it unseen: node tools/hem.mjs. Once is enough; it does nothing to a cloth that is long already. */
import fs from 'node:fs'; import { dequantize } from '@gltf-transform/functions'; import { io, squeeze } from './lib/kit.mjs';
const F = 'public/assets/props/dining_table.glb', J = 'public/assets/props/props.json', man = JSON.parse(fs.readFileSync(J)), me = man.dining_table_cloth, EDGE = .77, LOW = .17;
if (me.min[1] < .3) console.log('long already'); else {
  const d = await io().read(F), k = (EDGE - LOW) / (EDGE - me.min[1]); await d.transform(dequantize());
  for (const n of d.getRoot().listNodes()) if (/cloth/.test(n.getName()) && n.getMesh()) { const s = n.getWorldScale(), t = n.getWorldTranslation(), v = [], seen = new Set(); for (const p of n.getMesh().listPrimitives()) { const a = p.getAttribute('POSITION'); if (seen.has(a)) continue; seen.add(a); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const y = v[1] * s[1] + t[1]; if (y < EDGE) { v[1] = (EDGE - (EDGE - y) * k - t[1]) / s[1]; a.setElement(i, v); } } } console.log(n.getName(), n.getWorldRotation(), k.toFixed(2)); }
  await d.transform(...squeeze()); await io().write(F, d); me.min[1] = LOW; fs.writeFileSync(J, JSON.stringify(Object.fromEntries(Object.entries(man).sort()), null, 0).replace(/},/g, '},\n'));
}
