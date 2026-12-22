import { Quaternion, Vector3 } from 'three';
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** Moves a towards b at the same pace whatever the frame rate. */
export const chase = (a: number, b: number, speed: number, dt: number) => lerp(a, b, 1 - Math.exp(-speed * dt));
export const map = (v: number, a: number, b: number, c: number, d: number) => lerp(c, d, clamp((v - a) / (b - a)));
/** A shove that rises to 1 after 1/w seconds and settles by itself. */
export const shove = (age: number, w: number) => age < 0 ? 0 : 2.71828 * w * age * Math.exp(-w * age);
export const DEG = Math.PI / 180, rand = (a = 0, b = 1) => a + Math.random() * (b - a), pick = <T>(a: T[]) => a[(Math.random() * a.length) | 0];
/** Turns are plan degrees: 0 looks along +x, 90 along +z. */
export const heading = (yaw: number, out = new Vector3()) => out.set(Math.cos(yaw * DEG), 0, Math.sin(yaw * DEG)), yawOf = (v: { x: number; z: number }) => Math.atan2(v.z, v.x) / DEG;
export const turnTo = (from: number, to: number) => ((to - from + 540) % 360 + 360) % 360 - 180;
export const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const wobble = (dir: Vector3, angle: number, out = new Vector3()) => { const u = out.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).cross(dir).normalize(); return u.multiplyScalar(Math.tan(angle * Math.sqrt(Math.random()))).add(dir).normalize(); };
export const V = () => new Vector3(), Q = () => new Quaternion();
