/** Minimalist world-space objective waypoint pin: a crisp white diamond and distance when the player asks for their goal or wanders. */
import * as T from 'three';
import { clamp } from '../engine/maths';

const P = new T.Vector3(), FWD = new T.Vector3();

export class Pin {
  el: HTMLElement;
  private distEl: HTMLElement;
  private left = 0;
  private idle = 0;
  private shown = false;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'pin';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = '<i></i><span></span>';
    this.distEl = this.el.querySelector('span')!;
  }

  /** Show the waypoint pin for a few seconds (e.g. when pressing G / Goal). */
  ping(seconds = 8) { this.left = Math.max(this.left, seconds); }
  /** Progress was made: reset idle timer. */
  found() { this.idle = 0; }

  tick(dt: number, cam: T.Camera, waypoint: { at: T.Vector3; label?: string } | null, active: boolean, goalVisible: boolean) {
    if (!active || !waypoint) {
      if (this.shown) { this.shown = false; this.el.classList.remove('on'); }
      return;
    }
    const target = waypoint.at;
    this.left = Math.max(0, this.left - dt);
    this.idle += dt;

    const d = cam.position.distanceTo(target);
    const want = d > 2.4 && (this.left > 0 || (goalVisible && d > 3.8) || this.idle > 16);
    if (!want) {
      if (this.shown) { this.shown = false; this.el.classList.remove('on'); }
      return;
    }

    P.copy(target).project(cam);
    cam.getWorldDirection(FWD);
    const behind = target.clone().sub(cam.position).dot(FWD) < 0;
    let x = (P.x * .5 + .5) * 100, y = (-P.y * .5 + .5) * 100;
    if (behind) { x = 100 - x; y = y < 50 ? 92 : 8; }
    const edge = behind || x < 7 || x > 93 || y < 10 || y > 88;
    x = clamp(x, 6, 94);
    y = clamp(y, 10, 88);

    const meters = `${Math.max(1, Math.round(d))} m`;
    const short = waypoint.label ? (waypoint.label.length > 26 ? waypoint.label.slice(0, 25) + '…' : waypoint.label) : '';
    const text = short ? `${short} · ${meters}` : meters;
    if (this.distEl.textContent !== text) this.distEl.textContent = text;
    this.el.style.left = `${x.toFixed(1)}%`;
    this.el.style.top = `${y.toFixed(1)}%`;
    this.el.classList.toggle('edge', edge);
    if (!this.shown) { this.shown = true; this.el.classList.add('on'); }
  }
}
