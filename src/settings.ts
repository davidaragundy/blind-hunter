/** What the player chose, kept in this browser. */
export type Spot = { x: number; y: number; s: number }; // share of the screen, and size
export const LAYOUT: Record<string, Spot> = { move: { x: .13, y: .7, s: 1 }, fire: { x: .87, y: .66, s: 1.25 }, aim: { x: .755, y: .8, s: 1 }, reload: { x: .93, y: .38, s: .85 }, run: { x: .27, y: .86, s: .8 }, use: { x: .62, y: .62, s: .95 }, heal: { x: .8, y: .36, s: .85 }, crouch: { x: .625, y: .88, s: .78 }, jump: { x: .955, y: .89, s: .78 }, gun: { x: .7, y: .47, s: .75 } };
/** The same, for a phone held upright. */ export const TALL: Record<string, Spot> = { move: { x: .21, y: .76, s: 1 }, fire: { x: .8, y: .66, s: 1.2 }, aim: { x: .65, y: .84, s: 1 }, reload: { x: .87, y: .49, s: .85 }, run: { x: .4, y: .91, s: .8 }, use: { x: .5, y: .67, s: .95 }, heal: { x: .87, y: .36, s: .85 }, crouch: { x: .87, y: .92, s: .78 }, jump: { x: .87, y: .8, s: .78 }, gun: { x: .87, y: .245, s: .75 } };
const FRESH = { look: 1, touchLook: 1, stickLook: 1, invert: false, volume: 1, /** Which measured pair of ears you listen through. */ ears: 2, quality: 'auto' as 'auto' | 'low' | 'medium' | 'high', hints: false, /** The mark that shows where you shoot. */ sight: 'ring' as 'ring' | 'dot' | 'off', /** Full screen on a computer. */ full: true, aimHold: false, layout: structuredClone(LAYOUT), tall: structuredClone(TALL) };
export type Settings = typeof FRESH;
const KEY = 'blind-hunter'; let saved: Partial<Settings> = {}; try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* a private window */ }
export const settings: Settings = { ...FRESH, ...saved, layout: { ...structuredClone(LAYOUT), ...saved.layout }, tall: { ...structuredClone(TALL), ...saved.tall } };
/** Where the buttons are, the way the phone is held now. */ export const spots = () => innerWidth < innerHeight ? settings.tall : settings.layout;
/** Back to where they began, for this way of holding it. */ export const freshSpots = () => { if (innerWidth < innerHeight) settings.tall = structuredClone(TALL); else settings.layout = structuredClone(LAYOUT); };
const heard = new Set<() => void>(); export const onSettings = (f: () => void) => { heard.add(f); return () => heard.delete(f); };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* same */ } heard.forEach((f) => f()); }
export const touch = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
/** low for older phones, medium for phones, high for computers. */
export const tier = () => settings.quality !== 'auto' ? settings.quality : touch ? ((navigator as any).deviceMemory ?? 8) < 4 ? 'low' : 'medium' : 'high';
/** How far down Auto had to go on this machine, so the next visit starts smooth. */
export const weak = { at(t: string): number | null { try { const n = JSON.parse(localStorage.getItem('blind-hunter-pace') ?? '{}')[t]; return typeof n === 'number' ? n : null; } catch { return null; } }, keep(t: string, n: number) { try { localStorage.setItem('blind-hunter-pace', JSON.stringify({ ...JSON.parse(localStorage.getItem('blind-hunter-pace') ?? '{}'), [t]: n })); } catch { /* a private window */ } }, /** So weak that half-size pictures are all it can use. */ get very() { return settings.quality === 'auto' && (this.at(tier()) ?? 0) >= 4; } };
