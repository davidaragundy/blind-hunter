// A sound behind a shut door is duller than the same sound once the door stands open.
await begin(); const g = game, h = g.hunter, d = g.doors[0], V = h.pos.constructor; g.enemies.length = 0; h.pos.set(5.6, 0, 2.53); h.yaw = 0; await step(.2); const at = new V(9.5, 1.5, 2.53), dull = () => g.sound.route(at).find((w) => !w.wall)?.dull ?? 0, s = dull(); g.input.fire = true; await step(8); h.pos.set(5.6, 0, 2.53); await step(.1); const o = dull();
if (!(s > o + .2)) throw new Error(`a shut door does not muffle: shut ${s} open ${o}`); log('muffle ok: shut', s.toFixed(2), 'open', o.toFixed(2));
