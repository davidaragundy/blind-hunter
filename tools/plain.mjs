/** Old Sketchfab files keep their picture where Blender does not find it (specular and glossiness), and some glow. This writes the same model in many pieces as one plain one: node tools/plain.mjs <id in raw/objaverse> <new name>, then tools/models.mjs with id: '<new name>'. */
import { metalRough, prune, weld, join, flatten } from '@gltf-transform/functions'; import { io } from './lib/kit.mjs';
const [id, name] = process.argv.slice(2), d = await io().read(`raw/objaverse/${id}.glb`); await d.transform(metalRough());
for (const m of d.getRoot().listMaterials()) { m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]).setMetallicFactor(0).setRoughnessFactor(.9).setMetallicRoughnessTexture(null).setOcclusionTexture(null); for (const e of m.listExtensions()) m.setExtension(e.extensionName, null); }
await d.transform(prune(), flatten(), join(), weld()); await io().write(`raw/objaverse/${name}.glb`, d);
