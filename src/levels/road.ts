/** Old Route 16, by her car. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import { chase } from '../engine/maths';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
/** How the ground lies: read once off the real thing, a hand's width at a time, because the road is not flat and his feet have to be on it. */
function lie(s: Stage) { const N = 8, seen = new Map<string, number>(), down = V(0, -1, 0), at = (i: number, j: number) => { const k = i + ',' + j; let y = seen.get(k); if (y === undefined) { y = -9; for (const n of ['Road', 'VergeE', 'VergeW', 'FloorE', 'FloorW', 'Drive']) { const m = s.level.named.get(n)!, r = new T.Raycaster(V(i / N, 6, j / N), down, 0, 9); y = Math.max(y, r.intersectObject(m, false)[0]?.point.y ?? -9); } if (y < -8) y = 0; seen.set(k, y); } return y; };
  return (x: number, z: number) => { const a = x * N, b = z * N, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; }; }
/** What paint, glass, chrome and wet tar mirror: the road itself, looked at once from beside her door. */
function mirror(s: Stage) {
  const v = s.game.view, gl = v.gl, L = s.level, shiny = /^(paint|carglass|lens|chrome|shard)/, seen = new Set<T.MeshStandardMaterial>(), hid: T.Object3D[] = []; for (const m of L.still) { const k = m.material as T.MeshStandardMaterial; if (shiny.test(k.name) || /^(Road|Ford|Car|His|Driver|Seat|Leaf)/.test(m.name)) { if (shiny.test(k.name) || /^(Road|Ford)$/.test(m.name) || /^Leaf|Wheel$/.test(m.name)) seen.add(k); if (!/^(Road|Ford|Leaf)/.test(m.name)) { m.visible = false; hid.push(m); } } }
  const size = 128, t = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType }), c = new T.CubeCamera(.1, 80, t); c.position.set(.3, 1.0, .6); v.world.add(c); c.update(gl, v.world); c.removeFromParent(); const p = new T.PMREMGenerator(gl), e = p.fromCubemap(t.texture); p.dispose(); t.dispose(); for (const o of hid) o.visible = true;
  for (const m of seen) { m.envMap = e.texture; m.envMapIntensity = 1; const before = m.onBeforeCompile, key = m.customProgramCacheKey(); /* only what it mirrors: the light that falls on it is worked out already */ m.onBeforeCompile = (k, r) => { before.call(m, k, r); k.fragmentShader = k.fragmentShader.replace('#include <lights_fragment_maps>', 'vec3 fallen = irradiance;\n#include <lights_fragment_maps>\nirradiance = fallen;'); }; m.customProgramCacheKey = () => key + '+mirror'; m.needsUpdate = true; }
}
async function story(s: Stage) {
  const you = s.you, ground = lie(s); mirror(s); you.rise = ground(you.pos.x, you.pos.z); void s.each((dt) => { if (you.held && you.rise > ground(you.pos.x, you.pos.z) + .3) return; you.rise = chase(you.rise, ground(you.pos.x, you.pos.z), 14, dt); });
}
export const road: Place = { file: 'road.json', made: 'open', unarmed: true, carries: true, people: [], next: 'yard', sounds: [], story };
