/** The phone calls it begins with, on black: the only time you hear her laugh, and then the police, two hours away. Any key or a tap goes on. */
import type { Vector3 } from 'three'; import type { Stage } from '../game/stage'; import { touch } from '../settings'; import { Phone } from './phone';
type Line = (id: string, text: string, at: Vector3 | null, o?: { volume?: number; phone?: boolean }) => Promise<void>;
const CALL: [string, string][] = [['N1', 'Dad. Dad! You hung up on my solo.'], ['N2', 'Yes, I took 16. It’s all trees. If I get eaten by a bear, that’s on you.'], ['D1', 'It saves you the tolls. Call me when you hit Charleston, Bug.'], ['N3', 'Whoa! Oh, no. No, no, no. Flat tire. Of course.'], ['D2', 'You okay? Stay in the car. I’ll come get you.'], ['N4', 'No, wait. Somebody’s stopping. It’s fine, Dad, it’s some old guy. He’s sweet.'], ['A1', 'You hungry, sweetheart? You look half froze.'], ['N5', 'I’m okay, thank you, sir. I’m just... I’m on with my dad.'], ['A2', 'Your dad? No. No, honey. I’m right here.'], ['N6', 'Dad?'], ['D3', 'Kayla? Kayla! KAYLA!']];
export async function call(s: Stage, line: Line) {
  if (s.used.includes('call')) return; s.used.push('call'); let skip = false; const on = () => { skip = true; }, went = s.time, off = () => skip && s.time > went + 1; addEventListener('keydown', on); addEventListener('pointerdown', on);
  void s.wait(2.5).then(() => { if (!skip) s.game.onGoal(touch ? 'Tap to skip the call' : 'Any key skips the call'); });
  /* his own voice is in his head, everybody else is on the line */ const say = (p: Phone, id: string, text: string) => Promise.race([line(id, text, id[0] === 'D' ? null : p.ear, { phone: id[0] !== 'D', volume: id === 'A1' ? .4 : id === 'A2' ? .7 : 1 }), s.until(off)]);
  s.sound.air?.set('house', .5); /* he is at home */ const her = new Phone(s, off); await her.dial(1); if (!off()) her.behind('carInside', .5, .15);
  for (const [id, text] of CALL) { if (off()) break; if (id === 'D3') { her.fall(); await s.wait(.5); await her.lost(); } await say(her, id, text); if (id === 'N3') { her.behind('carInside', 0, 2.2); her.behind('airOut', .5, 2.5); } }
  her.hangUp();
  // Four hours later, by her car, with three percent left.
  if (!off()) { s.sound.air?.set('open', 3); await s.until(() => off() || s.time > s.talk + 1.4); if (!off()) await Promise.race([line('D4', 'Four hours. I told you to take this road. I told you to.', null), s.until(off)]); }
  if (!off() && s.sound.length('O1')) { const them = new Phone(s, off); await them.dial(1); if (!off()) await say(them, 'O1', 'Sir, the ford’s under water. A deputy can be there in two hours. Do not go up there. Sir?'); if (!off()) await say(them, 'D6', 'She’s up there. I can see her. She’s right there!'); if (off()) them.hangUp(); else await them.lost(); }
  removeEventListener('keydown', on); removeEventListener('pointerdown', on); s.sound.air?.set('open', 1.5); if (skip) { s.sound.quiet(.3); s.talk = s.time; } s.game.onGoal(''); await s.wait(skip ? 1.4 : .8);
}
