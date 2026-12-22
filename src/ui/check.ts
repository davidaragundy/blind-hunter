/** The sound check: puts a voice at each place around your head, so you can hear whether it feels real, and pick the ears that suit you. */
import { Vector3 } from 'three'; import type { Game } from '../game/game'; import type { Voice } from '../engine/audio';
/** right, up and ahead, in metres from the middle of your head */
export const PLACES: [string, string, number[]][] = [['earL', 'At your left ear', [-.2, 0, -.02]], ['front', 'In front', [0, 0, 1.3]], ['earR', 'At your right ear', [.2, 0, -.02]], ['left', 'Left', [-1.5, 0, 0]], ['walk', 'Walk around me', []], ['right', 'Right', [1.5, 0, 0]], ['far', 'Far away', [1.5, 0, 11]], ['behind', 'Behind', [0, 0, -1.1]], ['above', 'Upstairs', [.4, 2.6, .6]]];
export class Check {
  private on = true; private voice: Voice | null = null; private walk = -1; private last = 0; private foot = 0; ready: Promise<void>; onStill: () => void = () => {};
  constructor(private game: Game) { const s = game.sound; s.wake(); s.pause(false); s.quiet(); s.open = true; this.ready = s.load(['noraHere', 'boot']); const loop = (now: number) => { if (!this.on) return; requestAnimationFrame(loop); this.tick(Math.min(.05, (now - (this.last || now)) / 1000)); this.last = now; }; requestAnimationFrame(loop); }
  private at([x, y, z]: number[]) { const c = this.game.view.cam, e = c.getWorldPosition(new Vector3()), f = c.getWorldDirection(new Vector3()).setY(0).normalize(), r = new Vector3(-f.z, 0, f.x); return e.addScaledVector(r, x).addScaledVector(f, z).add(new Vector3(0, y, 0)); }
  async play(id: string) { await this.ready; if (!this.on) return; this.voice?.stop(.05); this.walk = -1; if (id === 'walk') { this.walk = this.foot = 0; return; } const p = PLACES.find((p) => p[0] === id)![2]; this.voice = this.game.sound.play('noraHere', this.at(p), id === 'far' ? 1.6 : 1, { pitch: 0 }); }
  tick(dt: number) { const cam = this.game.view.cam; cam.rotation.x = cam.rotation.z = 0; cam.updateMatrixWorld(); if (this.walk >= 0) { this.walk += dt; this.foot -= dt; const a = this.walk * .75; if (this.foot <= 0) { this.foot = .62; this.game.sound.play('boot', this.at([Math.sin(a) * 1.5, -1.6, Math.cos(a) * 1.5]), 1); } if (a > 2 * Math.PI) { this.walk = -1; this.onStill(); } } this.game.sound.listen(cam, dt); }
  close() { this.on = false; this.game.sound.quiet(.05); this.game.sound.open = false; }
}
