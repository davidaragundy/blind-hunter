/** The front porch as one still piece, for looking out at it from inside the hall: the yard's own boards, posts, railing, steps and eaves. node tools/levels/yard.mjs first, then node tools/porch.mjs */
import fs from 'node:fs'; import { Shell } from './lib/kit.mjs'; import { borrow } from './lib/borrow.mjs';
const k = new Shell(), file = 'public/assets/props/porch_front.glb';
// what only the yard has is painted wood; in here it wears a wood that the ground floor has loaded anyway
await borrow(k, 'yard', { box: [2.2, 10.47, -.3, 11, 13.6, 3.2], only: /^(Porch(Floor|Grey|Ceiling)|Trim)$/, small: (n) => n === 'Trim' ? .006 : 0, mat: (m, n) => n === 'Trim' ? 'weathered_brown_planks@1.15,1.12,1.05' : m, join: 'porch' });
await k.write(file); const { io } = await import('./lib/kit.mjs'), d = await io().read(file), root = d.getRoot(), scene = root.listScenes()[0], own = d.createNode('porch_front'); for (const n of scene.listChildren()) { scene.removeChild(n); own.addChild(n); } scene.addChild(own); await io().write(file, d);
const p = 'public/assets/props/props.json', t = fs.readFileSync(p, 'utf8'); if (!t.includes('"porch_front"')) fs.writeFileSync(p, t.replace('{', '{"porch_front":{"file":"porch_front","min":[2.6,0,10.3],"max":[10.6,2.9,13.1]},\n')); console.log(fs.statSync(file).size >> 10, 'KB');
