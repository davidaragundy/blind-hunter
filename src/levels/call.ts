/** The phone call it begins with, on black. It is one finished track, mixed with every sound on its word; its curve, its captions and its events are in call.json, and the wave draws them. Any key or a tap goes on. What he does four hours later is in road.ts. */
import type { Stage } from '../game/stage'; import { touch } from '../settings';
/** hung: he has put the phone down, or the player has: from here on there is something to see. */
export async function call(s: Stage, hung: (skipped: boolean) => void = () => {}) {
  if (s.used.includes('call')) return hung(true); s.used.push('call'); let skip = false, told = false; const on = () => { skip = true; }, went = s.time, off = () => skip && s.time > went + 1; addEventListener('keydown', on); addEventListener('pointerdown', on);
  void s.wait(2.5).then(() => { if (!skip && !told) s.game.onGoal(touch ? 'Tap to skip the call' : 'Any key skips the call'); }); void s.wait(9).then(() => s.game.onGoal(''));
  /* his room is in the track already */ s.sound.air?.set('house', 0); const v = s.sound.play('call', null, 1, { dry: true, pitch: 0 }); await s.until(() => { if (!told && (v.done || s.sound.heard().some((h) => h.name === 'call' && h.t > 229))) { told = true; s.game.onGoal(''); hung(false); } return v.done || !told && off(); });
  removeEventListener('keydown', on); removeEventListener('pointerdown', on); if (skip && !told) { v.stop(.3); s.sound.quiet(.3); s.talk = s.time; hung(true); } /* four minutes of it are a hundred megabytes */ s.sound.drop('call'); s.game.onGoal(''); await s.wait(.3);
}
