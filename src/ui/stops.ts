/** The list of places, stages and goals to start from. Only for testing: it shows once the game has been opened with ?test, and ?test=off hides it again. */
import type { Game } from '../game/game'; import { Jump } from '../game/jump'; import { PARTS } from '../levels/stops';
const ON = 'blind-hunter-test', LAST = 'blind-hunter-test-at', keep = (k: string, v?: string | null) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* a private window */ } return null; };
const asked = new URLSearchParams(location.search).get('test'); if (asked !== null) keep(ON, asked === 'off' ? null : '1');
/** Is this somebody testing? */ export const testing = asked !== null ? asked !== 'off' : !!keep(ON);
/** Opened from the link itself, not remembered. */ export const straight = asked !== null && testing;
export const stopsPage = () => { const last = keep(LAST); return `<div class="sheet wide stops"><header><h2>Test a stage</h2><button id="back">Back</button></header>${PARTS.map((p) => `<section><h3>${p.name}</h3><div class="all">${p.stops.map((s) => `<button data-stop="${s.id}"${s.id === last ? ' class="last" aria-current="true"' : ''}>${s.name}</button>`).join('')}</div></section>`).join('')}</div>`; };
/** Comes back when he stands there. */ export const jump = (game: Game, id: string) => { keep(LAST, id); return new Jump(game).run(id); };
/** Every stage, in order. */ export const stopIds = () => PARTS.flatMap((p) => p.stops.map((s) => s.id));
