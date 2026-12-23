/** What every floor of the old man's house needs: people who speak in turn, doors that give way, a flame that is blown out and lit again. */
import * as T from 'three'; import type { Stage } from '../game/stage'; import type { Voice } from '../engine/audio'; import { flat } from '../engine/maths';
export type Play = (n: string, at: T.Vector3 | null, v?: number, o?: object) => Voice;
export function tell(s: Stage) {
  const sound = s.sound, light = s.game.light, you = s.you, play: Play = (n, at, v = 1, o = {}) => sound.play(n, at, v, o);
  /** Somebody says it, or, until it is recorded, it is only read. */
  const line = async (id: string, text: string, at: T.Vector3 | null, { volume = 1, follow = false, phone = false, least = 1.2 + text.length * .055 } = {}) => { await s.until(() => s.time >= s.talk); const long = sound.length(id) || least; s.talk = s.time + long + .3; if (sound.length(id)) sound.play(id, at, volume, { pitch: 0, follow, phone }); s.say(text, long + .5); await s.wait(long + .3); };
  const think = (id: string, text: string) => line(id, text, null);
  /** Doors give way to whoever walks through them. */
  const doors = () => { const busy = new Set<string>(); void s.each(() => { for (const e of s.game.enemies) if (e.alive) for (const t of s.game.things.all.values()) if (t.d.blocks && t.d.kind === 'turn' && t.k < .85 && !t.locked && !t.off && !busy.has(t.d.id)) { const c = t.box.getCenter(new T.Vector3()); if (flat(c, e.pos) < 1) { busy.add(t.d.id); play('doorOpen', c, .8); void t.swing(1, .9, s.each).then(() => busy.delete(t.d.id)); } } }); };
  /** Somebody blows out what he carries. He lights it again: both hands, three seconds. */
  const blow = (after = 2.6) => { const had = light.kind; if (!light.flaming) return; light.take('none'); play('blow', you.eye.clone().addScaledVector(you.ahead, -.35), .9); void s.wait(after).then(() => s.until(() => !s.game.hands.busy)).then(() => { if (light.kind === 'none') light.take(had); }); };
  return { play, line, think, doors, blow };
}
