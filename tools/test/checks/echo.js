// Every room answers with its own echo, worked out from its walls. Run with any --place.
await begin(); window.blind = true; const g = game, L = g.level, S = g.sound, h = g.hunter, out = []; h.held = true;
for (let k = 0; k < L.data.walk.length; k++) { const r = L.data.walk[k], w = r[2] - r[0], d = r[3] - r[1]; if (w * d < 1.6) continue; h.pos.x = (r[0] + r[2]) / 2; h.pos.z = (r[1] + r[3]) / 2; const t0 = performance.now(); let n = 0; while (!S.echo.found.has(k) && n++ < 200) await step(.05); const f = S.echo.found.get(k); out.push(`${k} ${w.toFixed(1)}x${d.toFixed(1)}: ${f ? `${f.db.toFixed(1)} dB, ${f.rt.toFixed(2)} s` : 'NOTHING'} (${(performance.now() - t0 | 0)} ms)`); }
{ const r = L.data.walk[0], c = L.around(), t = performance.now(); c.step(512); log('one room', (performance.now() - t).toFixed(0), 'ms of work'); }
for (const o of out) log(o); if (out.some((o) => o.includes('NOTHING'))) throw new Error('a room without an echo'); log('echo ok');
