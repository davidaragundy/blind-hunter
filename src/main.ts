import './ui/style.css'; import { Game } from './game/game'; import { UI } from './ui/ui'; import { guard } from './ui/guard'; import { FIRST, PLACES } from './levels'; import { careful } from './engine/assets';
guard();
const game = new Game(document.getElementById('view') as HTMLCanvasElement), ui = new UI(game, document.getElementById('ui')!); Object.assign(window, { game, ui });
/** Add ?fps to the address to see how it runs. */
const meter = location.search.includes('fps') ? document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:fixed;left:50%;bottom:6px;font-size:13px;translate:-50% 0' })) : null; let frames = 0, since = performance.now(), note = '';
let ready = false; game.view.gl.domElement.addEventListener('webglcontextlost', () => { note += ' context lost'; if (!ready) careful.retry(); }); game.view.gl.domElement.addEventListener('webglcontextrestored', () => location.reload()); /* the pictures' own data is long gone; the last checkpoint is kept */
const want = new URLSearchParams(location.search).get('place') ?? ''; if (!want) game.recall(); game.load(want in PLACES ? want : FIRST).then(() => { ready = true; if (meter && location.search.includes('lit')) { game.hunter.lit = 4; game.view.feel.exposure = 2; } if (meter && location.search.includes('flat')) game.view.gl.shadowMap.enabled = false; ui.ready(); }, (e) => { console.error(e); note = String(e?.message ?? e); ui.broke(e instanceof Error ? e : new Error(String(e))); });
if (meter) { addEventListener('error', (e) => { note = e.message + ' ' + String(e.error?.stack).slice(0, 300); }); addEventListener('unhandledrejection', (e) => { note = 'promise ' + String(e.reason?.stack ?? e.reason).slice(0, 300); }); }
let last = performance.now(); const loop = (now: number) => {
  requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now; if ((window as any).manual || game.jumping) return; game.tick(dt); ui.tick(dt);
  if (meter && (frames++, now - since > 1000)) { meter.textContent = `${Math.round(frames * 1000 / (now - since))} fps ${game.view.gl.domElement.width}x${game.view.gl.domElement.height} ${game.sound.ctx.state} ${game.playing ? 'playing ' + game.hunter.tube : 'menu'} ${note}`; frames = 0; since = now; }
}; requestAnimationFrame(loop);
