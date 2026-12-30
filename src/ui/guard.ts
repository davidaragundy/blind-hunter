/** Keeps the browser's own gestures out of the game: selecting, the magnifier, zoom, long-press menus, dragging the page, swiping back. iPhones ignore most of the CSS for this, and only listen when the touch itself is refused. */
const TAPS = 'button, input, label, a';
export function guard() {
  const no = (e: Event) => { if (e.cancelable) e.preventDefault(); }, at = (e: Event) => e.target instanceof Element ? e.target : null, opts = { passive: false, capture: true };
  /** A menu too tall for the screen may still be dragged with one finger. */ const scrolls = (e: Event) => { const s = at(e)?.closest('.screen, .reading, .aloud, .grid'); return !!s && s.scrollHeight > s.clientHeight + 1; };
  let last = 0;
  // Refusing a touch also refuses its click, so things you press keep theirs. A second quick tap elsewhere is what brings up the magnifier.
  document.addEventListener('touchstart', (e) => { if (at(e)?.closest(TAPS)) return; const quick = e.timeStamp - last < 400; last = e.timeStamp; if (e.touches.length > 1 || quick || !scrolls(e)) no(e); }, opts);
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !(at(e)?.closest('input[type=range]') || scrolls(e))) no(e); }, opts);
  for (const k of ['gesturestart', 'gesturechange', 'gestureend', 'selectstart', 'dragstart', 'dblclick', 'contextmenu']) document.addEventListener(k, no, opts);
  // Turning the phone, or its bars coming and going, can leave the page a little off.
  const home = () => { if (scrollX || scrollY) scrollTo(0, 0); }; addEventListener('scroll', home); addEventListener('resize', home); addEventListener('orientationchange', () => setTimeout(home, 300));
}
