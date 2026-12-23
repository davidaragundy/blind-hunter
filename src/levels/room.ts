/** The cellar: one chained door, one dead man behind it, and the way further down at the end of his hall. */
import { Vector3 } from 'three'; import type { Place, Stage } from '../game/stage'; import { flat, turnTo, yawOf } from '../engine/maths';
const HATCH = new Vector3(11.3, .1, 2.53);
async function story(s: Stage) {
  const you = s.you, door = s.door('DoorLeaf'), calm = () => s.game.enemies.every((e) => !e.alive); let down = false;
  // A door you have not shot after a while is explained, and so is the way to it.
  void (async () => { await s.wait(14); while (!door.broken) { const a = turnTo(you.yaw, yawOf({ x: door.middle.x - you.pos.x, z: door.middle.z - you.pos.z })); s.say(`There is a chained door ${Math.abs(a) < 30 ? 'in front of me' : Math.abs(a) > 140 ? 'behind me' : a > 0 ? 'to my right' : 'to my left'}. One shot will open it.`, 5); await s.wait(20); } })();
  void s.find('bandage', 1, new Vector3(2.78, .8035, 4.3)); // among the tools, for cut hands
  // Once it is quiet, she knocks, from under the floor at the far end of the hall.
  await s.until(() => door.open && calm()); await s.wait(3.2); s.goal('Two knocks, under the hall. Go to them.'); let told = false;
  void (async () => { while (!down) { s.sound.play('pipe', HATCH.clone().setY(-1.2), 1.3, { pitch: 0 }); const t = s.time + 6; await s.until(() => s.time > t || down); } })();
  void s.until(() => flat(you.pos, HATCH) < 1.6).then(() => { if (!told && !down) { told = true; s.say('A hatch in the floor. She is down there.', 3.5); } });
  await s.use(HATCH, 'Open the hatch', 1.5, 'pull'); down = true; s.goal(''); you.held = true; s.sound.play('doorCreak', HATCH, 1); await s.wait(2.6); let dark = 0; void s.each((dt) => { dark = Math.min(1, dark + dt / .8); s.game.view.feel.fade = Math.max(s.game.view.feel.fade, dark); }); await s.wait(.5); s.sound.play('stairsRun', new Vector3(you.pos.x, .2, you.pos.z), .9); await s.wait(5); you.reserve = Math.max(you.reserve, 10); s.leave('basement');
}
export const room: Place = { file: 'room.json', next: 'basement', sounds: ['splash', 'stairsRun', 'pipe'], story };
