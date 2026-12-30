/** What your hand could do: a small mark on the thing itself, which opens into the key and the action once it is in reach. */
import { Vector3 } from 'three'; import type { Game } from '../game/game'; import { clamp } from '../engine/maths';
const EDGE = 90;
export class Prompt {
  el = document.createElement('div'); private word = document.createElement('span'); private at = new Vector3(); private was = ''; private lastOn = false; private lastOpen = false; private lastTransform = '';
  constructor(touch: boolean) { this.el.className = 'prompt'; this.el.innerHTML = touch ? '<i></i>' : '<i></i><kbd>E</kbd>'; this.el.append(this.word); }
  private setOn(v: boolean) { if (v !== this.lastOn) { this.lastOn = v; this.el.classList.toggle('on', v); } }
  tick(g: Game, on: boolean) {
    const s = g.stage, near = on ? s?.offer ?? s?.touch ?? null : null, o = near ?? (on ? g.things.hint ?? s?.hint ?? null : null), open = !!near; if (open !== this.lastOpen) { this.lastOpen = open; this.el.classList.toggle('open', open); } if (!o) { this.setOn(false); return ''; } if (o.label !== this.was) this.word.textContent = this.was = o.label;
    const c = g.view.cam, v = this.at.copy(o.at).applyMatrix4(c.matrixWorldInverse), W = innerWidth, H = innerHeight; let x = W / 2, y = H * .62; const ahead = v.z < -.05; if (ahead) { v.applyMatrix4(c.projectionMatrix); x = (v.x * .5 + .5) * W; y = (.5 - v.y * .5) * H; }
    // A mark for something out of the picture says nothing, so it waits; what you can use is always named, at the edge if need be.
    const out = !ahead || x < 0 || x > W || y < 0 || y > H; this.setOn(near ? true : !out); x = clamp(ahead ? x : W / 2, EDGE, W - EDGE); y = clamp(near ? y + 40 : y, H * .2, H * .7); // under the thing, so it can still be seen
    if (near && Math.hypot(x - W / 2, y - H / 2) < 74) y = H / 2 + 74; // never over the crosshair
    const tr = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; if (tr !== this.lastTransform) { this.lastTransform = tr; this.el.style.transform = tr; } return near?.label ?? '';
  }
}
