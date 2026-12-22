// --place=porch. Holding W and never firing a shot must still get you from the gate down to the cellar: nobody can be stuck here.
window.blind=true;
await begin(); const g = game, h = g.hunter, s = g.stage; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
let n = 0; while (!s.gone && n++ < 60 * 100) { await step(1 / 60); if (n % 60 === 0) await new Promise((r) => setTimeout(r)); } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }));
if (!s.gone) throw new Error('stuck at ' + h.pos.x.toFixed(1) + ', ' + h.pos.z.toFixed(1)); if (h.shots) throw new Error('it fired'); log('porch ok: through without a shot in', s.time.toFixed(0), 's');
