// Player preferences, kept in localStorage and merged over defaults.
const KEY = 'unlet.settings.v1';
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
export const DEFAULTS = () => ({
  gfx: { preset: 'auto', auto: 'medium', adaptive: true, bright: 1, fov: coarse ? 72 : 76, grain: 1, bob: 1, fps: false },
  audio: { master: 0.9, music: 0.75, env: 0.85, sfx: 0.9 },
  ctrl: { sens: 1, touchSens: 1, invert: false, size: 1, alpha: 0.7, left: false, toggleSprint: false, toggleCrouch: true, autoRun: true, pos: {} },
  game: { difficulty: 'normal', subs: true, hints: true, guide: true, flashes: true }
});
export class Settings {
  constructor() { Object.assign(this, DEFAULTS()); try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in s) if (this[k]) Object.assign(this[k], s[k]); } catch { /* private mode: defaults */ } }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ gfx: this.gfx, audio: this.audio, ctrl: this.ctrl, game: this.game })); } catch { /* storage full or blocked */ } }
}
