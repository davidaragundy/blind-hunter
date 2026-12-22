/** Puts props on the floor plan. x east, y down the plan, z up, in centimetres; angles in degrees. Writes what the game reads: metres, three.js axes. */
import fs from 'node:fs'; const man = JSON.parse(fs.readFileSync('public/assets/props/props.json'));
const quat = (roll, pitch, yaw) => { const h = Math.PI / 360, [sp, sy, sr] = [pitch, yaw, roll].map((a) => Math.sin(a * h)), [cp, cy, cr] = [pitch, yaw, roll].map((a) => Math.cos(a * h)); return [-(cr * sp * sy - sr * cp * cy), -(cr * cp * sy - sr * sp * cy), -(-cr * sp * cy - sr * cp * sy), cr * cp * cy + sr * sp * sy]; };
const turn = ([x, y, z, w], [a, b, c]) => { const t = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)]; return [a + w * t[0] + y * t[2] - z * t[1], b + w * t[1] + z * t[0] - x * t[2], c + w * t[2] + x * t[1] - y * t[0]]; };
export class Plan {
  props = [];
  /** Rests a prop on height z with its middle at x, y, whatever its own origin is. Returns the height of its top. */
  put(name, x, y, z = 0, yaw = 0, { roll = 0, pitch = 0, s = 1, center = false, ...more } = {}) {
    const m = man[name]; if (!m) throw new Error('no prop ' + name); const q = quat(roll, pitch, yaw), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) turn(q, [i & 1 ? m.max[0] : m.min[0], i & 2 ? m.max[1] : m.min[1], i & 4 ? m.max[2] : m.min[2]].map((v) => v * s)).forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
    const at = [x / 100 - (lo[0] + hi[0]) / 2, z / 100 - (center ? (lo[1] + hi[1]) / 2 : lo[1]), y / 100 - (lo[2] + hi[2]) / 2], r = (v) => +v.toFixed(4); this.props.push({ n: name, p: at.map(r), q: q.map(r), ...(s !== 1 && { s }), ...more }); return (at[1] + hi[1]) * 100;
  }
  /** The same, but it can be knocked over, kicked or shot. sound: wood, metal or soft. */
  loose(name, x, y, z = 0, yaw = 0, { kilos = 1, sound = 'wood', ...o } = {}) { return this.put(name, x, y, z + .3, yaw, { ...o, kilos, sound }); }
}
