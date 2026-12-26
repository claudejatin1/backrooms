import { Game } from './Game.js';

const ui = document.getElementById('ui'), fail = (t) => { ui.innerHTML = '<div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center;background:#0a0906;padding:24px"><h2 style="font-weight:400">The building could not be opened</h2><p id="why"></p></div>'; document.getElementById('why').textContent = t; };
// touch pages must not scroll, zoom or select while playing
for (const e of ['gesturestart', 'dblclick']) document.addEventListener(e, (v) => v.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.screen')) e.preventDefault(); }, { passive: false });
if (!document.createElement('canvas').getContext('webgl2')) fail('This game needs WebGL 2. Update your browser, or turn on hardware acceleration in its settings.');
else { try { const g = new Game(document.getElementById('view'), ui); if (location.hash === '#dev') window.game = g; g.start().catch((e) => { console.error(e); fail('Something went wrong while starting. Reloading usually fixes it.'); }); } catch (e) { console.error(e); fail('Graphics could not be started on this device.'); } }
