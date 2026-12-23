/** His work coat, for one job: over a window sill full of glass. It hangs from two hands, then lies where it was laid. */
import * as T from 'three'; import { lit } from '../engine/baked'; import { clamp, DEG, ease } from '../engine/maths';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), NU = 36, NV = 40, WIDE = .74, LONG = .92;
/** Brown duck canvas: seams, a row of buttons, two pocket flaps, a corduroy collar, and years of work. */
function canvas() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 640 }), g = c.getContext('2d')!; let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647; g.fillStyle = '#5a4630'; g.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 640, s = 14 + r() * 70, d = r() < .5; const h = g.createRadialGradient(x, y, 0, x, y, s); h.addColorStop(0, d ? 'rgba(28,20,12,.10)' : 'rgba(150,122,86,.07)'); h.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = h; g.fillRect(x - s, y - s, s * 2, s * 2); }
  for (let y = 0; y < 640; y += 2) { g.fillStyle = `rgba(0,0,0,${.03 + r() * .07})`; g.fillRect(0, y, 512, 1); } for (let x = 0; x < 512; x += 2) { g.fillStyle = `rgba(255,235,200,${r() * .045})`; g.fillRect(x, 0, 1, 640); }
  const seam = (a: number[], b: number[]) => { g.strokeStyle = 'rgba(20,13,7,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.strokeStyle = 'rgba(190,160,110,.5)'; g.lineWidth = 1; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(a[0] + 5, a[1] + 4); g.lineTo(b[0] + 5, b[1] + 4); g.stroke(); g.setLineDash([]); };
  g.fillStyle = '#33271a'; g.fillRect(0, 0, 512, 44); for (let x = 0; x < 512; x += 5) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, 0, 2, 44); } seam([240, 44], [240, 640]); seam([276, 44], [276, 640]); seam([0, 612], [512, 612]); for (const x of [84, 428]) seam([x, 44], [x, 640]); for (const x of [112, 312]) { seam([x, 330], [x + 104, 330]); seam([x, 366], [x + 104, 366]); seam([x, 330], [x, 470]); seam([x + 104, 330], [x + 104, 470]); seam([x, 470], [x + 104, 470]); }
  for (let y = 90; y < 600; y += 92) { g.fillStyle = '#191410'; g.beginPath(); g.arc(258, y, 7, 0, 7); g.fill(); g.fillStyle = 'rgba(170,150,120,.5)'; g.beginPath(); g.arc(256, y - 2, 2.5, 0, 7); g.fill(); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
export class Coat {
  mesh: T.Mesh; private P: T.BufferAttribute;
  constructor() {
    const g = new T.PlaneGeometry(1, 1, NU, NV); this.P = g.getAttribute('position') as T.BufferAttribute; const map = canvas(); this.mesh = new T.Mesh(g, lit(new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.2, roughness: .95, side: T.DoubleSide, envMapIntensity: .5 }))); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  /** a, b: where his left and right hand hold the collar. sill: its middle, -z the way in. k: 0 hanging from the hands, 1 lying over the sill. */
  set(a: T.Vector3, b: T.Vector3, sill: T.Object3D, k: number) {
    const along = b.clone().sub(a), far = a.distanceTo(b), over = V(), hang = V(), drape = V(), M = sill.matrixWorld, down = V(0, -1, 0), out = along.clone().cross(down).normalize(), back = M.clone().invert(), la = a.clone().applyMatrix4(back), lb = b.clone().applyMatrix4(back), IN = .16, NEAR = .20, TOP = .15 + NEAR;
    for (let j = 0, i = 0; j <= NV; j++) for (let n = 0; n <= NU; n++, i++) {
      const u = n / NU, v = j / NV, w = v * LONG, x = (u - .5) * WIDE, fold = Math.sin(u * 21 + 1.3 * Math.sin(v * 3)) * .6 + Math.sin(u * 47 + v * 5) * .25;
      hang.copy(a).addScaledVector(along, u + (WIDE / Math.max(far, .1) - 1) * (u - .5) * Math.min(1, v * 1.5)).addScaledVector(down, w - .05 * (1 - Math.min(1, v * 5)) * 4 * u * (1 - u) * -1).addScaledVector(out, .028 * fold * Math.min(1, v * 3) + .02 * Math.sin(v * 5)- w * .22);
      // once his hands are out past the ledge, it runs from them to the ledge's near edge and hangs from there
      const hz = la.z + (lb.z - la.z) * u, hy = la.y + (lb.y - la.y) * u, reach = clamp((NEAR - hz) / .12); if (reach > 0) {
        const d = Math.hypot(NEAR - hz, hy - .02), f = Math.min(1, w / d), past = Math.max(0, w - d), wide = la.x + (lb.x - la.x) * u + (x - (la.x + (lb.x - la.x) * u)) * Math.min(1, v * 1.5); drape.set(wide, hy + (.03 - hy) * f - .03 * Math.sin(Math.PI * f) * Math.min(1, d * 3) * (hy > .08 ? 1 : 0) - past, hz + (NEAR - hz) * f + (past ? .02 + .012 * (fold + 1) * Math.min(1, past * 8) : 0)).applyMatrix4(M); hang.lerp(drape, ease(reach));
      }
      // inside, over the top, and down the wall; it bunches a little and never lies quite flat
      const lift = .014 + .010 * (fold + 1) * (.5 + .5 * Math.sin(v * 17 + u * 6)), y0 = w < IN ? -(IN - w) : w < IN + TOP ? 0 : -(w - IN - TOP), z0 = w < IN ? NEAR - TOP : w < IN + TOP ? NEAR - TOP + (w - IN) : NEAR, side = w < IN ? -1 : w > IN + TOP ? 1 : 0, bend = Math.min(1, Math.abs(y0) / .03);
      over.set(x * (1 + .03 * Math.sin(v * 9)) + .02 * Math.sin(v * 7 + 1) , y0 + lift * (1 - bend), z0 + side * lift * bend * 1.2 + side * .02 * bend).applyMatrix4(M);
      const e = ease(clamp(k * 1.5 - .5 * (1 - v))); hang.lerp(over, e); this.P.setXYZ(i, hang.x, hang.y, hang.z);
    }
    this.P.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}
/** Two halves of a wiper's steel, held by their ends. set(l, r, a): the ends in the world and how far each half dips, degrees. */
export function steel(long: number) {
  const m = lit(new T.MeshStandardMaterial({ color: 0x8b8d8e, metalness: 1, roughness: .42 })), half = (k: number) => { const g = new T.Group(), o = new T.Mesh(new T.BoxGeometry(long / 2, .0042, .0014), m); o.position.x = -k * long / 4; o.castShadow = true; g.add(o); return g; }; return { l: half(-1), r: half(1), deg: DEG };
}
