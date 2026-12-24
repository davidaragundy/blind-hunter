/** Puts the clips that tools/enemy/moves.py made into the people the game loads: node tools/enemy/moves.mjs <folder> [names]. A clip of the same name is replaced; bodies, faces and pictures stay as they are. */
import fs from 'node:fs'; import { Document } from '@gltf-transform/core'; import { io } from '../lib/kit.mjs'; import { resample } from '@gltf-transform/functions';
const from = process.argv[2], to = 'public/assets/people', who = process.argv[3] ? process.argv.slice(3) : fs.readdirSync(from).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)), kept = `${to}/people.json`, all = JSON.parse(fs.readFileSync(kept));
for (const n of who) {
  const d = await io().read(`${to}/${n}.glb`), s = await io().read(`${from}/${n}.glb`), r = d.getRoot(), node = new Map(r.listNodes().map((k) => [k.getName(), k])), was = fs.statSync(`${to}/${n}.glb`).size; await s.transform(resample({ tolerance: 2e-4 })); const buffer = r.listBuffers()[0], copies = new Map(), copy = (a) => copies.get(a) ?? copies.set(a, d.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buffer)).get(a);
  for (const a of s.getRoot().listAnimations()) {
    for (const old of r.listAnimations()) if (old.getName() === a.getName()) { const mine = old.listSamplers(); for (const q of [...old.listChannels(), ...mine]) q.dispose(); old.dispose(); }
    const b = d.createAnimation(a.getName()); for (const c of a.listChannels()) { const q = c.getSampler(), k = d.createAnimationSampler().setInput(copy(q.getInput())).setOutput(copy(q.getOutput())).setInterpolation(q.getInterpolation()), at = node.get(c.getTargetNode().getName()); if (!at) throw new Error(`${n} has no ${c.getTargetNode().getName()}`); b.addSampler(k).addChannel(d.createAnimationChannel().setTargetNode(at).setTargetPath(c.getTargetPath()).setSampler(k)); }
  }
  for (const a of r.listAccessors()) if (a.listParents().every((p) => p === r)) a.dispose();
  const b = await io().writeBinary(d); fs.writeFileSync(`${to}/${n}.glb`, b); all[n] = { ...all[n], ...JSON.parse(fs.readFileSync(`${from}/${n}.json`)) }; console.log(n, (was / 1024) | 0, '->', (b.length / 1024) | 0, 'KB', r.listAnimations().map((a) => a.getName()).join(' '));
}
fs.writeFileSync(kept, JSON.stringify(all));
