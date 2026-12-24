/** The yard, with frost on the grass. You are holding her hand, and somebody behind you says Dad. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import { worn } from '../game/skin'; import { tell } from './house'; import { Phone, PHONE } from './phone'; import { flat, heading, turnTo, yawOf } from '../engine/maths';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), SHE = V(-1.6, 0, 14.6);
/** Eleven were taken. Six of them were still alive last night. */
const NAMES = ['Kim Sowards', 'Amanda Farley', 'Tim Adkins', 'Mike Lockard', 'Chris Dillon', 'Jeremy Kovach', 'Randy Estep', 'Ricky Estep', 'Dustin Meadows', 'Cody Ratliff', 'Lindsey Breeden'];

/** The same yard with frost on everything that was open to the sky. */
function frost(s: Stage) { const seen = new Map<T.Material, T.Material>(), W = new T.Color(1.35, 1.5, 1.72); s.level.root.traverse((o: any) => { if (!o.isMesh || !/^(Grass|Blades|Field\d|Leaves\d|Litter|Walk|Drive|RoofS|RoofN|BarnRoof.*|Round.*)$/.test(o.name)) return; let m = seen.get(o.material) as T.MeshStandardMaterial | undefined; if (!m) { m = o.material.clone() as T.MeshStandardMaterial; m.onBeforeCompile = o.material.onBeforeCompile; m.customProgramCacheKey = o.material.customProgramCacheKey; const k = /Grass|Blades|Field/.test(o.name) ? 1 : .55; m.color.r *= 1 + (W.r - 1) * k; m.color.g *= 1 + (W.g - 1) * k * 1.15; m.color.b *= 1 + (W.b - 1) * k * 1.5; seen.set(o.material, m); } o.material = m; }); }

async function story(s: Stage) {
  frost(s); s.broken('dinpane');
  const you = s.you, { play, line, think } = tell(s), shot = s.way === 'shot'; you.weapon = 'none'; you.tube = you.reserve = 0; worn.Wrap.value = shot ? 0 : 1; /* the same wind and the same chime as last night */ for (const [n, p, v] of [['wind', V(-6.4, 5.5, 17.2), .5], ['wind', V(16.2, 6, 15.8), .5], ['chime', V(8, 2.1, 12.2), .45], ['dawnBirds', V(12, 4, 17), 1.6], ['dawnBirds', V(-3, 5, 19), 1.2]] as const) s.loop(n, p, v); you.pos.set(6.6, 0, 11.5); you.yaw = 90; you.pitch = -2; void play;
  await s.game.meet('kayla'); const kid = s.spawn(7.2, 11.6, 90, 'kayla'); if (!kid) { s.win(); return; } kid.place(7.2, 11.6); let with_you = true;
  void (async () => { while (with_you) { await s.wait(.3); if (!with_you) return; const r = heading(you.yaw + 90), f = heading(you.yaw), v = Math.hypot(you.vel.x, you.vel.z), x = you.pos.x + r.x * .62 + f.x * (.25 + v * .5), z = you.pos.z + r.z * .62 + f.z * (.25 + v * .5), d = flat(kid.pos, { x, z }); if (d > .4) kid.walk(x, z, Math.max(.8, Math.min(2.4, v + d * .8)), { x: you.pos.x + f.x * 20, z: you.pos.z + f.z * 20 }); } })();
  await s.wait(1.5); s.goal('Walk Kayla to the gate'); await s.until(() => you.pos.z > 16.6); s.goal('');
  if (!shot) {
    await s.game.meet('mimic'); const it = s.spawn(SHE.x, SHE.z, 0, 'mimic'); if (it) { it.K = { ...it.K, friend: true }; it.place(SHE.x, SHE.z); it.stand(you.pos); it.spared = 1e9; const lamp = await s.game.lantern(it); lamp.power = .5; }
    const mouth = V(SHE.x, 1.55, SHE.z); s.talk = s.time; await line('J8', 'Dad?', mouth, { volume: 2 }); with_you = false; kid.stand(SHE); const face = () => yawOf({ x: SHE.x - you.pos.x, z: SHE.z - you.pos.z }), t = s.time; await s.until(() => Math.abs(turnTo(you.yaw, face())) < 24 || s.time > t + 4); you.held = true; await s.glide({ yaw: face(), pitch: -2 }, Math.abs(turnTo(you.yaw, face())) > 24 ? 1.3 : .5);
    await s.wait(2.6); await line('J9', 'Lindsey. My name... is Lindsey.', mouth, { volume: 2 }); await s.wait(.8); kid.act('Give', false); await line('N29', 'Come on, Lindsey. Come on.', kid.mouth, { follow: true, volume: 1.2 }); if (it) it.walk(you.pos.x - 1.3, you.pos.z - .6, .75, you.pos); await s.wait(4.5);
  } else { await s.wait(1); you.held = true; await s.glide({ yaw: yawOf({ x: SHE.x - you.pos.x, z: SHE.z - you.pos.z }), pitch: 0 }, 1.6); await think('D81', 'Nobody. There’s nobody there. I’m sorry. I’m so sorry.'); }
  // Over black: how many people are in the house?
  with_you = false; const t0 = s.time; void s.each(() => { s.game.view.feel.fade = Math.min(1, (s.time - t0) / 2.4); return false; }); await s.wait(3.4); const them = new Phone(s); await them.dial(1); await line('O2', 'Emergency services. Sir? Sir, how many people are in the house?', them.ear, { volume: .9, follow: true, phone: true }); await s.wait(1.6); if (shot) await think('D51', 'Two. There’s two of us coming out.'); else await think('D50', 'Three. There’s three of us coming out.'); await s.wait(1); them.hangUp(); await s.wait(.8);
  for (const n of NAMES) { s.say(n, 1.5); await s.wait(1.6); }
  // The present from her car: paper, her card, and a click.
  await s.wait(1); play('takePaper', you.eye, .9); await s.wait(1); play('takePaper', you.eye, .8); s.say('Happy birthday, old man. So you can finally see what you’re fixing. Love, Bug.', 6); await s.wait(6.4); play('torchClick', you.eye, 1); await s.wait(1.8); s.win({ title: 'You brought her home', text: 'The day before Thanksgiving, she hung up on you. You went and got her anyway.' });
}
export const morning: Place = { bagless: true, file: 'morning.json', made: 'open', unarmed: true, people: ['kayla', 'mimic'], props: ['Lantern_01'], story, sounds: [...PHONE, 'takePaper', 'torchClick', 'dawnBirds', 'wind', 'chime', 'pwood', 'grass', 'boards', 'gravel', 'bareStep', ...'J8 J9 N29 O2 D50 D51'.split(' ')] };
