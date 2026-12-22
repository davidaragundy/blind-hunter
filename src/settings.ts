/** What the player chose, kept in this browser. */
export type Spot = { x: number; y: number; s: number }; // share of the screen, and size
export const LAYOUT: Record<string, Spot> = { move: { x: .13, y: .7, s: 1 }, fire: { x: .87, y: .66, s: 1.25 }, aim: { x: .755, y: .8, s: 1 }, reload: { x: .93, y: .38, s: .85 }, run: { x: .27, y: .86, s: .8 }, use: { x: .62, y: .62, s: .95 } };
const FRESH = { look: 1, touchLook: 1, stickLook: 1, invert: false, volume: 1, /** Which measured pair of ears you listen through. */ ears: 2, quality: 'auto' as 'auto' | 'low' | 'medium' | 'high', hints: false, /** The mark that shows where you shoot. */ sight: 'ring' as 'ring' | 'dot' | 'off', /** Full screen on a computer. */ full: true, aimHold: false, layout: structuredClone(LAYOUT) };
export type Settings = typeof FRESH;
const KEY = 'blind-hunter'; let saved: Partial<Settings> = {}; try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* a private window */ }
export const settings: Settings = { ...FRESH, ...saved, layout: { ...structuredClone(LAYOUT), ...saved.layout } };
const heard = new Set<() => void>(); export const onSettings = (f: () => void) => { heard.add(f); return () => heard.delete(f); };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* same */ } heard.forEach((f) => f()); }
export const touch = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
/** low for older phones, medium for phones, high for computers. */
export const tier = () => settings.quality !== 'auto' ? settings.quality : touch ? ((navigator as any).deviceMemory ?? 8) < 4 ? 'low' : 'medium' : 'high';
