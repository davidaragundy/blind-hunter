/** The phone call it begins with, on black: the only time you hear her laugh. Any key or a tap goes on. */
import type { Stage } from '../game/stage'; import { touch } from '../settings';
type Line = (id: string, text: string, at: null, o?: { volume?: number }) => Promise<void>;
const CALL: [string, string][] = [['N1', 'Dad. Dad! You hung up on my solo.'], ['N2', 'Yes, I took 16. It’s all trees. If I get eaten by a bear, that’s on you.'], ['D1', 'It saves you the tolls. Call me when you hit Charleston, Bug.'], ['N3', 'Whoa! Oh, no. No, no, no. Flat tire. Of course.'], ['D2', 'You okay? Stay in the car. I’ll come get you.'], ['N4', 'No, wait. Somebody’s stopping. It’s fine, Dad, it’s some old guy. He’s sweet.'], ['A1', 'You hungry, sweetheart? You look half froze.'], ['N5', 'I’m okay, thank you, sir. I’m just... I’m on with my dad.'], ['A2', 'Your dad? No. No, honey. I’m right here.'], ['N6', 'Dad?'], ['D3', 'Kayla? Kayla! KAYLA!']];
export async function call(s: Stage, line: Line) {
  if (s.used.includes('call')) return; s.used.push('call'); let skip = false; const on = () => { skip = true; }, went = s.time; addEventListener('keydown', on); addEventListener('pointerdown', on);
  void s.wait(2.5).then(() => { if (!skip) s.game.onGoal(touch ? 'Tap to skip the call' : 'Any key skips the call'); }); for (const [id, text] of CALL) { if (skip) break; const l = line(id, text, null, { volume: id === 'A1' ? .4 : id === 'A2' ? .7 : 1 }); await Promise.race([l, s.until(() => skip && s.time > went + 1)]); }
  removeEventListener('keydown', on); removeEventListener('pointerdown', on); if (skip) { s.sound.quiet(.3); s.talk = s.time; } s.game.onGoal(''); await s.wait(1.4); await line('D4', 'Four hours. I told you to take this road. I told you to.', null); await s.wait(.5);
}
