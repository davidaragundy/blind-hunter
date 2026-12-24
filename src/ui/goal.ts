/** What he is after, in a few words. It shows when it changes and then leaves him alone; G, or the button on a phone, brings it back. A nudge is kept for somebody who asks twice, or has been at it for a while. */
const SHOWN = 7, STUCK = 90, LOST = 210;
/** How to work something, not where to go: he can't guess a button, so that is said at once. */ const HOW = /\[|^(Click|Press|Hold|Tap|Aim|Swipe|Push)\b/;
export class Goal {
  el = document.createElement('div'); private text = ''; private more = ''; private left = 0; private since = 0; private help = false; private told = 0; private last = ''; private when = -9; private time = 0;
  constructor(private keyed: (t: string) => string) { this.el.className = 'goal'; this.el.setAttribute('role', 'status'); }
  /** The story says what there is to do. The same again means he tried something that needs this first. */
  set(text: string, more = '') {
    if (!text) { this.last = this.text; this.when = this.time; this.text = this.more = ''; this.left = 0; this.draw(); return; }
    const again = text === this.last && this.time - this.when < .05, fresh = text !== this.text && !again; this.text = text; this.more = more; if (fresh) { this.since = this.told = 0; this.help = false; } if (again) this.help = true; if (fresh || again || HOW.test(more)) this.show();
  }
  /** Puts it up, or, if it is up already, says more. */ ask() { if (!this.text) return false; if (this.left > 0 && this.more) this.help = true; this.show(); return true; }
  private show(seconds = SHOWN) { this.left = seconds; this.draw(); }
  /** He got somewhere: the nudge goes, and the wait starts again. */ found(more = this.more) { this.more = more; this.since = this.told = 0; if (this.help) { this.help = false; if (this.left > SHOWN) this.left = 0; this.draw(); } }
  /** For the pause page: as much as he has been told. */ get now(): [string, string] { return [this.text, this.help || HOW.test(this.more) ? this.more : '']; }
  tick(dt: number) {
    this.time += dt; if (!this.text) return; this.since += dt; if (this.told === 0 && this.since > STUCK) { this.told = 1; this.help = true; this.show(12); } else if (this.told === 1 && this.since > LOST) { this.told = 2; this.show(1e9); }
    if (this.left > 0 && (this.left -= dt) <= 0) this.draw();
  }
  private was = ''; private draw() { const [t, m] = this.now, on = this.left > 0 && !!t; this.el.classList.toggle('on', on); if (!on) return; const now = t + '\n' + m; if (now === this.was) return; this.was = now; this.el.innerHTML = `<b>${t}</b>${m ? `<span>${this.keyed(m)}</span>` : ''}`; }
}
