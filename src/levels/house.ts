/** What every floor of the old man's house needs: people who speak in turn, doors that give way, a flame that is blown out and lit again. */
import * as T from 'three'; import type { Stage } from '../game/stage'; import type { Enemy, Kind } from '../game/enemy'; import type { Voice } from '../engine/audio'; import { flat } from '../engine/maths'; import { beat } from '../game/beats';
export type Play = (n: string, at: T.Vector3 | null, v?: number, o?: object) => Voice;
/** The line that is being spoken. */ const now = new WeakMap<Stage, { v: Voice | null; end: number; beats: Voice[] }>();
export function tell(s: Stage) {
  const sound = s.sound, light = s.game.light, you = s.you, play: Play = (n, at, v = 1, o = {}) => sound.play(n, at, v, o);
  /** Somebody says it, or, until it is recorded, it is only read. */
  const line = async (id: string, text: string, at: T.Vector3 | null, { volume = 1, follow = false, phone = false as boolean | 'far', least = 1.2 + text.length * .055 } = {}) => { while (s.time < s.talk) await s.until(() => s.time >= s.talk); /* two who waited for the same gap: the second waits again */ const long = sound.length(id) || least, was = now.get(s); if (was && s.time < was.end) { was.v?.stop(.12); for (const b of was.beats) b.stop(.12); } /* talk was set to 0: he is cut off */ s.talk = s.time + long + .3; now.set(s, { v: sound.length(id) ? sound.play(id, at, volume, { pitch: 0, follow, phone }) : null, end: s.time + long, beats: beat(sound, id, at) }); s.say(text, long + .5, id); await s.wait(long + .3); };
  const think = (id: string, text: string) => line(id, text, null);
  /** Doors give way to whoever walks through them. */
  const doors = () => { const busy = new Set<string>(), on = (e: Enemy, c: T.Vector3) => { /* it stands across the way he is going, and he is nearly there */ let a: { x: number; z: number } = e.pos, far = 0; const reach = 1.1 + .55 * e.pace; for (const b of e.route) { const l = flat(a, b) || .001; for (let k = 0; k <= l && far + k < reach; k += .1) if (Math.hypot(a.x + (b.x - a.x) * k / l - c.x, a.z + (b.z - a.z) * k / l - c.z) < .5) return true; far += l; a = b; if (far > reach) break; } return false; };
    void s.each(() => { for (const e of s.game.enemies) if (e.alive && !e.off && e.walking) for (const t of s.game.things.all.values()) if (t.d.blocks && t.d.kind === 'turn' && t.k < .97 && !t.locked && !t.off && !busy.has(t.d.id)) { const c = t.box.getCenter(new T.Vector3()); if (flat(c, e.pos) < 2.8 && on(e, c)) { busy.add(t.d.id); if (t.k < .5) play('doorOpen', c, .8); void t.swing(1, .9, s.each).then(() => busy.delete(t.d.id)); } } }); };
  /** Somebody blows out what he carries. He lights it again: both hands, three seconds. */
  const blow = (after = 2.6) => { const had = light.kind; if (!light.flaming) return; light.take('none'); play('blow', you.eye.clone().addScaledVector(you.ahead, -.35), .9); void s.wait(after).then(() => s.until(() => !s.game.hands.busy)).then(() => { if (light.kind === 'none') light.take(had); }); };
  return { play, line, think, doors, blow };
}
export type Cast = { /** On stage, here, facing that way. */ on: (kind: Kind, x: number, z: number, yaw: number, floor?: number) => Enemy; /** Off it. */ off: (kind: Kind) => void; get: (kind: Kind) => Enemy; /** On the stage. */ here: (kind: Kind) => boolean };
/** Everybody who can come in is there from the start, out of sight: a new face or a new lamp in the middle of a scene would make the picture stop. The story moves them; none of them hits or hunts by himself. lit: who carries a lantern. */
export async function cast(s: Stage, kinds: Kind[], lit: Kind[] = []): Promise<Cast> {
  const all = new Map<Kind, Enemy>(); const lamp = (e: Enemy, on: boolean) => { if (!e.lamp) return; e.lamp.power = on ? 1 : 1e-4; e.lamp.light.intensity = 0; e.lamp.o.traverse((o) => { if ((o as T.Mesh).isMesh) o.visible = on; }); };
  const off = (k: Kind) => { const e = all.get(k)!; e.stand(); e.off = true; e.root.visible = false; e.raise.k = 0; e.place(6.6, -60); lamp(e, false); };
  for (const k of kinds) { const e = s.spawn(6.6, 1.6, 90, k); if (!e) throw new Error('nobody: ' + k); e.tool?.removeFromParent(); e.tool = null; e.K = { ...e.K, friend: true, hound: false }; e.quiet = true; e.health = 1e5; all.set(k, e); if (lit.includes(k)) await s.game.lantern(e); off(k); }
  return { get: (k) => all.get(k)!, here: (k) => !all.get(k)!.off, off, on: (k, x, z, yaw, floor = 0) => { const e = all.get(k)!; e.off = false; e.floor = floor; e.pos.y = floor; e.place(x, z); e.yaw = yaw; e.stand(); lamp(e, true); return e; } };
}
/** Whatever is in his hands goes over his shoulder or through his belt, before anybody sees him. */
export function sling(you: Stage['you']) { const g = you.weapon; if (g === 'none') return; you.weapon = 'none'; if (g !== 'wrench') you.slung = g; }

/** Colours a thing that stands in a tinted light, so it still reads as what it is. Always worked from its own colour, however often it is called. Returns what puts it back. */
export function dye(o: T.Object3D | undefined, r: number, g: number, b: number) { const all: T.MeshStandardMaterial[] = []; o?.traverse((m) => { const w = (m as T.Mesh).material as T.MeshStandardMaterial | undefined; if (!w?.color) return; const raw: T.Color = (w.userData.raw ??= w.color.clone()); w.color.setRGB(raw.r * r, raw.g * g, raw.b * b, T.ColorManagement.workingColorSpace); all.push(w); }); return () => { for (const w of all) w.color.copy(w.userData.raw); }; }
